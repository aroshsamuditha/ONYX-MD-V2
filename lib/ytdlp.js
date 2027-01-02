import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { apiDownload, hasApi } from './dlapi.js';
import { UserError, exec, sleep } from './util.js';

/** Login cookies the owner uploaded (cookies.txt in the bot's folder, or YTDLP_COOKIES). */
export const cookies = () => config.ytdlpCookies || (existsSync('cookies.txt') ? 'cookies.txt' : '');
/** The site wants a login from this server. YouTube does this to most data centres. */
export class BlockedError extends UserError {}
let blockedAt = 0;
/** True for 3 hours after YouTube refused this server, so people do not wait for the same failure again. */
export const youtubeBlocked = () => !cookies() && Date.now() - blockedAt < 3 * 3600_000;
export const setBlocked = (on) => { blockedAt = on ? Date.now() : 0; };

const COMMON = () => ['--no-config', '--no-playlist', '--no-warnings', '--js-runtimes', 'node', '--socket-timeout', '20', '--retries', '2',
  ...(cookies() ? ['--cookies', cookies()] : [])];

const SITES = [[/\[youtube/i, 'YouTube'], [/\[instagram/i, 'Instagram'], [/\[facebook/i, 'Facebook'], [/\[twitter/i, 'X'], [/\[pinterest/i, 'Pinterest'], [/\[soundcloud/i, 'SoundCloud']];
const BLOCK = /not a bot|sign in to confirm|\b429\b|rate.?limit|redirected to the login|login required|requested content is not available|only available for registered users|cookies.{0,40}authentication/i;
export const isBlock = (message) => BLOCK.test(message) && !/private video|members.only/i.test(message);

export function friendly(message) {
  const site = SITES.find(([re]) => re.test(message))?.[1];
  if (isBlock(message)) return site && site !== 'YouTube' ? `${site} එක login නැතුව මේ server එකට මේක දෙන්නේ නෑ.` : 'YouTube එක මේ server එකට videos දෙන්නේ නෑ.';
  if (/DRM/.test(message)) return 'මේක lock කරලා (DRM), download කරන්න බෑ. වෙන එකක් තෝරන්න.';
  if (/no video could be found|no video formats|there is no video|unable to extract.{0,30}video/i.test(message)) return 'මේ post එකේ video එකක් නෑ. Photos ගන්න බෑ.';
  if (/confirm your age|age.restricted/i.test(message)) return 'මේක වයස් සීමාවක් තියෙන එකක්, ගන්න බෑ.';
  if (/private|login|log in|members.only/i.test(message)) return 'මේක private, නැත්නම් login වෙන්න ඕන එකක්.';
  if (/unavailable|not available|404|removed|does not exist/i.test(message)) return 'මේක මකලා, නැත්නම් මේ රටට දෙන්නේ නෑ.';
  if (/larger than max-filesize|requested format/i.test(message)) return `Video එක ලොකු වැඩියි (උපරිමය ${config.maxFileMb} MB).`;
  if (/unsupported url/i.test(message)) return 'මේ link එකෙන් download කරන්න බෑ. Video එකේ කෙලින්ම link එක දෙන්න.';
  if (/timed? ?out|timeout|connection/i.test(message)) return 'Site එක උත්තර දුන්නේ නෑ. ටිකකින් try කරන්න.';
  return 'Download කරන්න බැරි වුණා. Link එක හරිද බලලා ආයෙ try කරන්න.';
}
function fail(message) {
  const blocked = isBlock(message);
  if (blocked && /\[youtube/i.test(message)) setBlocked(true);
  return new (blocked ? BlockedError : UserError)(friendly(message));
}

/** Downloads into `dir` and returns the file path. A link that the site refuses goes to the download service, when there is a key. */
export async function download(url, dir, options = {}) {
  if (hasApi() && /youtu/.test(url) && youtubeBlocked()) return apiDownload(url, dir, options);
  try { return await direct(url, dir, options); } catch (e) {
    if (e instanceof BlockedError && hasApi()) return apiDownload(url, dir, options);
    throw e;
  }
}
async function direct(url, dir, { audio = false, height = 480 } = {}) {
  const max = config.maxFileMb;
  const format = audio
    ? ['-f', 'ba[ext=m4a]/ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '128K']
    : ['-f', `bv*[height<=${height}][ext=mp4]+ba[ext=m4a]/b[height<=${height}][ext=mp4]/bv*[height<=${height}]+ba/b[height<=${height}]/b`, '--merge-output-format', 'mp4', '--recode-video', 'mp4'];
  try {
    await exec(config.ytdlp, [...COMMON(), '--max-filesize', `${max}M`, ...format, '-o', path.join(dir, 'file.%(ext)s'), '--', url], { timeout: 240000 });
  } catch (e) {
    if (e instanceof UserError) throw e;
    console.error('[yt-dlp]', e.message);
    throw fail(e.message);
  }
  if (/youtu/.test(url)) setBlocked(false);
  const file = (await fs.readdir(dir)).find((f) => /\.(mp3|mp4|jpg|jpeg|png|webp)$/.test(f));
  if (!file) throw new UserError(`File එක ලොකු වැඩියි (උපරිමය ${max} MB).`);
  const full = path.join(dir, file);
  if ((await fs.stat(full)).size > max * 1048576) throw new UserError(`File එක ලොකු වැඩියි (උපරිමය ${max} MB).`);
  return full;
}

const clock = (s) => (s == null ? null : [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s % 60)].filter((v, i) => i || v).map((v, i) => (i ? String(v).padStart(2, '0') : v)).join(':'));
export function parseSearch(json) {
  return (JSON.parse(json).entries || []).filter((v) => v?.id?.length === 11).map((v) => ({
    title: v.title, url: `https://www.youtube.com/watch?v=${v.id}`, thumbnail: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
    seconds: v.duration ?? null, timestamp: clock(v.duration), views: v.view_count ?? 0, author: v.channel || v.uploader || '-',
  }));
}
/** Searches YouTube and returns the first `max` videos. */
export async function search(query, max = 8, tries = 2) {
  try {
    return parseSearch(await exec(config.ytdlp, [...COMMON(), '--flat-playlist', '-J', '--', `ytsearch${max}:${query.slice(0, 200)}`], { timeout: 45000 }));
  } catch (e) {
    if (e instanceof UserError) throw e;
    if (tries > 1) { await sleep(1500); return search(query, max, tries - 1); }
    console.error('[yt-search]', e.message);
    throw fail(e.message);
  }
}

const OTHER = ['remix', 'cover', 'karaoke', 'slowed', 'sped', 'reverb', 'nightcore', 'mashup', 'instrumental', 'live'];
const wordsOf = (t) => t.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 1);
/**
 * SoundCloud tracks that can really be downloaded and have every word of `query` in the title: locked (DRM) ones, previews and other songs are left out.
 * `same` marks a track that is as long as the one that was asked for.
 */
export function parseTracks(out, { seconds = null, query = '' } = {}) {
  const words = wordsOf(query);
  return out.split('\n').filter((l) => l.startsWith('{')).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } })
    .filter((t) => t.url && t.duration > 45 && t.duration <= 3600 && words.every((w) => `${t.title} ${t.uploader}`.toLowerCase().includes(w)))
    .map((t) => ({ title: t.title, url: t.url, author: t.uploader || '-', seconds: t.duration, timestamp: clock(t.duration), off: seconds ? Math.abs(t.duration - seconds) : 999 }))
    .map((t, i) => ({ ...t, same: t.off <= 6 && !OTHER.some((w) => t.title.toLowerCase().includes(w) && !query.toLowerCase().includes(w)), i }))
    .sort((a, b) => b.same - a.same || a.i - b.i);
}
export async function searchTracks(query, { seconds = null, max = 8 } = {}) {
  let out;
  try {
    // One locked track makes yt-dlp end with code 1, but the others are still listed.
    out = await exec(config.ytdlp, [...COMMON(), '-i', '-f', 'ba', '--print', '{"title":%(title)j,"uploader":%(uploader)j,"duration":%(duration)j,"url":%(webpage_url)j}', '--', `scsearch${max}:${query.slice(0, 150)}`], { timeout: 60000, ok: [0, 1] });
  } catch (e) {
    if (e instanceof UserError) throw e;
    console.error('[soundcloud]', e.message); throw fail(e.message);
  }
  return parseTracks(out, { seconds, query });
}
