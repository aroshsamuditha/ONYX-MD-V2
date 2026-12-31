// The settings page. People sign in with their number and a code the bot sends to their own WhatsApp.
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { phoneOf } from './message.js';

const CODE_MS = 5 * 60_000; const SESSION_MS = 60 * 60_000; const HOUR = 3600_000;
const ON_OFF = ['autoReply', 'autoReact', 'autoSticker', 'autoVoice', 'autoReadStatus', 'loading'];
const CHOICES = { mode: ['public', 'private', 'groups', 'inbox'], ui: ['poll', 'button', 'number'] };
const PAGE = fs.readFileSync(new URL('./web.html', import.meta.url), 'utf8');

/** Addresses where this page opens: the host's public one, or this computer's address on the Wi-Fi. */
export function addresses(port, env = process.env, nets = os.networkInterfaces()) {
  if (env.RENDER_EXTERNAL_URL || env.PUBLIC_URL) return [env.PUBLIC_URL || env.RENDER_EXTERNAL_URL];
  const local = Object.values(nets).flat().filter((x) => x && x.family === 'IPv4' && !x.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(x.address));
  return local.sort((a, b) => b.address.startsWith('192.168') - a.address.startsWith('192.168')).map((x) => `http://${x.address}:${port}`);
}

export function createWeb({ db, state, config, now = Date.now }) {
  const codes = new Map(); // number → { code, at, tries }
  const asked = new Map(); // number → times
  const sessions = new Map(); // token → { number, at }
  let all = [];

  /** The bot this number owns: the main one, or its own mini bot. */
  function account(number) {
    const me = state.sock?.user?.id && phoneOf(new Set([state.sock.user.id.replace(/:\d+@/, '@')]));
    if (config.owners.includes(number) || number === me) return { db, state, conf: config, main: true };
    const mini = state.minis?.list.get(number);
    return mini?.linked ? { db: mini.db, state: mini.state, conf: mini.state.config, main: false } : null;
  }
  const view = (a, number) => Object.fromEntries([['number', number], ['main', a.main], ...[...ON_OFF, ...Object.keys(CHOICES)].map((k) => [k, a.db.data.settings[k] ?? a.conf[k]])]);

  async function sendCode(number) {
    const t = now(); const mine = (asked.get(number) || []).filter((x) => t - x < HOUR); all = all.filter((x) => t - x < HOUR);
    if (mine.length >= 5 || all.length >= 30 || t - (mine.at(-1) || 0) < 60_000) return [429, { error: 'ඉක්මන් වැඩියි. විනාඩියකින් ආයෙ try කරන්න.' }];
    if (asked.size > 500) for (const [k, v] of asked) if (t - v.at(-1) > HOUR) asked.delete(k);
    asked.set(number, [...mine, t]);
    const a = account(number);
    if (a) {
      all.push(t);
      const code = String(randomInt(1_000_000)).padStart(6, '0');
      codes.set(number, { code, at: t, tries: 0 });
      try { await a.state.sock.sendMessage(`${number}@s.whatsapp.net`, { text: `🔐 ONYX settings code: *${code}*\n\nවිනාඩි 5යි. මේක කාටවත් දෙන්න එපා. ඔයා ඉල්ලුවේ නැත්නම් මුකුත් කරන්න එපා.` }); } catch (e) { console.error('[web]', e.message); }
    }
    // The same answer for every number, so the page does not tell who has a bot.
    return [200, { ok: true }];
  }
  function login(number, code) {
    const hit = codes.get(number);
    const bad = [401, { error: 'Code එක වැරදියි, නැත්නම් පරණයි.' }];
    if (!hit || now() - hit.at > CODE_MS || hit.tries >= 5) { codes.delete(number); return bad; }
    hit.tries += 1;
    if (!/^\d{6}$/.test(code) || !timingSafeEqual(Buffer.from(code), Buffer.from(hit.code))) return bad;
    codes.delete(number);
    for (const [k, v] of sessions) if (now() - v.at > SESSION_MS) sessions.delete(k);
    const token = randomBytes(32).toString('hex');
    sessions.set(token, { number, at: now() });
    return [200, { ok: true }, { 'Set-Cookie': `onyx=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}` }];
  }
  function change(a, body) {
    const next = {};
    for (const [k, v] of Object.entries(body)) {
      if (ON_OFF.includes(k) && typeof v === 'boolean') next[k] = v;
      else if (Object.hasOwn(CHOICES, k) && CHOICES[k].includes(v)) next[k] = v;
      else return [400, { error: 'වැරදි setting එකක්.' }];
    }
    Object.assign(a.db.data.settings, next); a.db.save();
    return [200, { ok: true }];
  }
  async function readJson(req) {
    // A page on another site cannot send this type without permission, so it cannot act for the user.
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return null;
    let text = '';
    for await (const x of req) { text += x; if (text.length > 4096) return null; }
    try { const v = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
  }
  async function api(req, route) {
    const token = req.headers.cookie?.match(/(?:^|;\s*)onyx=([0-9a-f]{64})(?:;|$)/)?.[1];
    if (req.method === 'POST' && ['code', 'login'].includes(route)) {
      const body = await readJson(req); const number = String(body?.number || '').replace(/\D/g, '');
      if (!/^\d{8,15}$/.test(number)) return [400, { error: 'Number එක රටේ code එකත් එක්ක දෙන්න. උදා: 94771234567' }];
      return route === 'code' ? sendCode(number) : login(number, String(body.code || '').trim());
    }
    const s = token && sessions.get(token);
    const a = s && now() - s.at < SESSION_MS ? account(s.number) : null;
    if (!a) return [401, { error: 'ආයෙ login වෙන්න.' }];
    if (route === 'settings' && req.method === 'GET') return [200, view(a, s.number)];
    if (route === 'settings' && req.method === 'POST') { const body = await readJson(req); return body ? change(a, body) : [400, { error: 'වැරදි request එකක්.' }]; }
    if (route === 'logout' && req.method === 'POST') { sessions.delete(token); return [200, { ok: true }]; }
    return [404, { error: 'නෑ.' }];
  }

  return async (req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    const base = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' };
    try {
      if (pathname.startsWith('/api/')) {
        const [status, body, extra] = await api(req, pathname.slice(5));
        res.writeHead(status, { ...base, 'Content-Type': 'application/json', ...extra }); return res.end(JSON.stringify(body));
      }
      if (pathname === '/' && /text\/html/.test(req.headers.accept || '')) {
        res.writeHead(200, { ...base, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" });
        return res.end(PAGE);
      }
      // Hosts call any other address to check that the bot is alive.
      res.writeHead(200, { ...base, 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ service: 'ONYX MD', status: state.status, uptime: Math.round(process.uptime()) }));
    } catch (e) {
      console.error('[web]', e.message);
      if (!res.headersSent) res.writeHead(500, base);
      return res.end();
    }
  };
}
