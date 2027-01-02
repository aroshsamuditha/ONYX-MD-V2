// A paid download service (video-download-api.com) for links that a site does not give to this server.
// Used only when the owner has put DOWNLOAD_API_KEY in the settings. Each new request costs money, so a job is never sent twice.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { UserError, getBuffer, sleep } from './util.js';

const API = 'https://p.savenow.to/api/v2/download';
export const hasApi = () => Boolean(config.downloadApiKey);

const why = (code, text = '') => (code === 'invalid_api_key' ? 'Download API key එක වැරදියි. Owner ඒක බලන්න.'
  : code === 'insufficient_balance' || /balance/i.test(text) ? 'Download API එකේ balance එක ඉවරයි. Owner ඒක top up කරන්න.'
    : 'මේක download කරන්න බැරි වුණා. මකලා, private, නැත්නම් දිග වැඩි එකක් වෙන්න පුළුවන්.');

export async function apiDownload(url, dir, { audio = false, height = 480, pause = 1500, wait = 200_000 } = {}) {
  const read = async (link) => {
    const res = await fetch(link, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(45_000) }).catch(() => { throw new UserError('Download API එක උත්තර දුන්නේ නෑ. ටිකකින් try කරන්න.'); });
    return res.json().catch(() => ({ success: false, message: `HTTP ${res.status}` }));
  };
  const format = audio ? 'mp3' : String([360, 480, 720, 1080].find((h) => h >= height) || 720);
  let job = await read(`${API}?${new URLSearchParams({ format, url, apikey: config.downloadApiKey, wait: '25' })}`);
  const progress = job.progress_url; const until = Date.now() + wait;
  // The key is in the address, so only the service's own words are logged.
  const fail = (x) => { console.error('[download api]', x.error_code || '', String(x.message || x.text || '').slice(0, 150)); throw new UserError(why(x.error_code, x.message || x.text)); };
  if (!job.success) fail(job);
  while (!job.download_url) {
    if (!/^https:\/\//.test(progress || '') || Date.now() > until) fail({ text: 'no file link in time' });
    await sleep(pause);
    job = await read(progress);
    if (job.progress >= 1000 && !job.download_url) fail(job);
  }
  const { buffer, type } = await getBuffer(job.download_url);
  if (/html|json/.test(type) || buffer.length < 1000) fail({ text: `not a media file (${type})` });
  const file = path.join(dir, audio ? 'file.mp3' : 'file.mp4');
  await fs.writeFile(file, buffer);
  return file;
}
