import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { config } from './config.js';

/** An error whose text is safe and useful to show in the chat. */
export class UserError extends Error {}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;

export function runtime(seconds) {
  const s = Math.floor(seconds);
  const parts = [[Math.floor(s / 86400), 'd'], [Math.floor(s / 3600) % 24, 'h'], [Math.floor(s / 60) % 60, 'm'], [s % 60, 's']];
  return parts.filter(([n], i) => n || i === 3).map(([n, u]) => n + u).join(' ');
}

/** "10m", "2h30m", "1d" → milliseconds */
export function parseDuration(text) {
  if (!/^(\d+[smhd])+$/i.test(text || '')) return null;
  let total = 0;
  for (const [, n, u] of text.matchAll(/(\d+)([smhd])/gi)) total += n * { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[u.toLowerCase()];
  return total;
}

export async function request(url, { timeout = 30000, headers = {}, ...opts } = {}) {
  let res;
  try {
    res = await fetch(url, { ...opts, headers: { 'User-Agent': /wikipedia\.org/.test(url) ? 'ONYX-MD/3.1 (https://github.com/aroshsamuditha/ONYX-MD-V2)' : 'Mozilla/5.0 (compatible; ONYX-MD/3.0)', ...headers }, signal: AbortSignal.timeout(timeout) });
  } catch (e) {
    throw new UserError(e.name === 'TimeoutError' ? 'Server එක උත්තර දුන්නේ නෑ. ටිකකින් try කරන්න.' : 'Server එකට connect වෙන්න බැරි වුණා.');
  }
  if (!res.ok) { const err = new UserError(`Server එකෙන් error එකක් ආවා (${res.status}).`); err.status = res.status; throw err; }
  return res;
}
export const getJson = async (url, opts) => (await request(url, opts)).json();
export const getText = async (url, opts) => (await request(url, opts)).text();

/** Downloads a file but stops as soon as it goes over the limit, so a huge file cannot fill the memory. */
export async function getBuffer(url, { maxMb = config.maxFileMb, ...opts } = {}) {
  const res = await request(url, { timeout: 120000, ...opts });
  const limit = maxMb * 1048576;
  const chunks = []; let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > limit) { await res.body.cancel?.().catch(() => {}); throw new UserError(`File එක ලොකු වැඩියි (උපරිමය ${maxMb} MB).`); }
    chunks.push(chunk);
  }
  return { buffer: Buffer.concat(chunks), type: res.headers.get('content-type') || '', headers: res.headers };
}

/** Accepts only http(s) links whose host is one of `hosts` or a subdomain of it. */
export function linkFrom(text, hosts) {
  for (const raw of String(text || '').match(/https?:\/\/[^\s<>"]+/gi) || []) {
    try {
      const url = new URL(raw);
      if (hosts.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))) return url.href;
    } catch { /* not a link */ }
  }
  return null;
}

export async function withTemp(run) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'onyx-'));
  try { return await run(dir); } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

/** Runs a program without a shell, so text from a chat can never become a command. */
export function exec(bin, args, { timeout = 180000, cwd, ok = [0] } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], cwd });
    let out = ''; let err = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    child.stdout.on('data', (d) => { if (out.length < 2e6) out += d; });
    child.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    child.on('error', (e) => { clearTimeout(timer); reject(e.code === 'ENOENT' ? new UserError(`මේකට "${bin}" install කරලා තියෙන්න ඕන.`) : e); });
    child.on('close', (code) => { clearTimeout(timer); ok.includes(code) ? resolve(out) : reject(new Error(`${bin} failed (${code}): ${err.slice(-600)}`)); });
  });
}

/** Limits how many heavy jobs run together: free hosts have very little memory. */
export function createQueue(max) {
  let active = 0; const waiting = [];
  return async (job) => {
    if (waiting.length >= 15) throw new UserError('දැන් වැඩ ගොඩයි. විනාඩියකින් try කරන්න.');
    if (active >= max) await new Promise((r) => waiting.push(r)); else active += 1;
    try { return await job(); } finally { const next = waiting.shift(); if (next) next(); else active -= 1; }
  };
}
export const heavy = createQueue(2);
