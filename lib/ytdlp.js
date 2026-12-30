import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { UserError, exec, sleep } from './util.js';

const COMMON = () => ['--no-config', '--no-playlist', '--no-warnings', '--js-runtimes', 'node', '--socket-timeout', '20', '--retries', '2',
  ...(config.ytdlpCookies ? ['--cookies', config.ytdlpCookies] : [])];

export function friendly(message) {
  if (/not a bot|sign in to confirm|429/i.test(message)) return 'YouTube මේ server එක block කරලා. Free hosts වල මේක වෙනවා. Phone/PC එකේ run කරන්න, නැත්නම් YTDLP_COOKIES දාන්න.';
  if (/private|login|log in|age.restricted/i.test(message)) return 'මේක private, නැත්නම් login වෙන්න ඕන එකක්.';
  if (/unavailable|not available|404/i.test(message)) return 'මේ video එක නෑ, නැත්නම් මේ රටට දෙන්නේ නෑ.';
  if (/larger than max-filesize|requested format/i.test(message)) return `Video එක ලොකු වැඩියි (උපරිමය ${config.maxFileMb} MB).`;
  return 'Download කරන්න බැරි වුණා. Link එක හරිද බලලා ආයෙ try කරන්න.';
}

/** Downloads into `dir` and returns the file path. */
export async function download(url, dir, { audio = false, height = 480 } = {}) {
  const max = config.maxFileMb;
  const format = audio
    ? ['-f', 'ba[ext=m4a]/ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '128K']
    : ['-f', `bv*[height<=${height}][ext=mp4]+ba[ext=m4a]/b[height<=${height}][ext=mp4]/bv*[height<=${height}]+ba/b[height<=${height}]/b`, '--merge-output-format', 'mp4', '--recode-video', 'mp4'];
  try {
    await exec(config.ytdlp, [...COMMON(), '--max-filesize', `${max}M`, ...format, '-o', path.join(dir, 'file.%(ext)s'), '--', url], { timeout: 240000 });
  } catch (e) {
    if (e instanceof UserError) throw e;
    console.error('[yt-dlp]', e.message);
    throw new UserError(friendly(e.message));
  }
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
    throw new UserError(friendly(e.message));
  }
}
