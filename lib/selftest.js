// Tries every outside service and program the bot needs, from the computer it runs on. Used by .check and by typing "check" in the panel console.
import fs from 'node:fs/promises';
import { config } from './config.js';
import { ask } from './gemini.js';
import * as lanka from './lanka.js';
import { toSticker, toVoice } from './media.js';
import { SOURCES, fetchSource } from './news.js';
import { findFilms } from './archive.js';
import { UserError, exec, getBuffer, getJson, getText, withTemp } from './util.js';
import { cookies, download, search, searchTracks } from './ytdlp.js';

const need = (ok, text = 'හිස් උත්තරයක්') => { if (!ok) throw new UserError(text); };
const get = (url, opts) => () => withTemp((dir) => download(url, dir, opts));
const png = () => exec('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=64x64', '-frames:v', '1', '-f', 'null', '-']);

export const TESTS = [
  ['🎵 Downloads', [
    ['YouTube search', async () => need((await search('lelena', 1, 1)).length)],
    ['YouTube download', get('https://www.youtube.com/watch?v=jNQXAC9IVRw', { audio: true })],
    ['SoundCloud (.song)', async () => { const t = await searchTracks('lelena', { max: 4 }); need(t.length); await get(t[0].url, { audio: true })(); }],
    ['TikTok', async () => { const d = await getJson('https://www.tikwm.com/api/?url=https://www.tiktok.com/@tiktok/video/7106594312292453675'); need(d.data?.play, d.msg); await getBuffer(new URL(d.data.play, 'https://www.tikwm.com').href); }],
    ['Facebook', get('https://www.facebook.com/facebook/videos/10153231379946729/', { height: 360 })],
    ['Instagram', get('https://www.instagram.com/reel/CuVvkPbpD3q/', { height: 360 })],
    ['Pinterest', get('https://www.pinterest.com/pin/664281013778109217/', { height: 360 })],
    ['X (Twitter)', get('https://twitter.com/captainamerica/status/719944021058060289', { height: 360 })],
    ['Apps (.apk)', async () => need((await getJson('https://ws75.aptoide.com/api/7/apps/search?query=telegram&limit=1&trusted=true')).datalist?.list?.length)],
    ['Free films', async () => need((await findFilms('chaplin', 1)).length)],
  ]],
  ['📰 News', Object.values(SOURCES).flat().map((s) => [`${s.name}`, async () => need((await fetchSource(s)).length)])],
  ['🇱🇰 Lanka', [
    ['තෙල් මිල', async () => need((await lanka.fuel()).length)], ['රත්තරන්', async () => need((await lanka.gold()).pawn24 > 0)],
    ['නිවාඩු', async () => need((await lanka.holidays('2027-01-01', 2)).length)], ['ගංගා මට්ටම්', async () => need((await lanka.rivers()).length)], ['Cricket', () => lanka.cricket()],
  ]],
  ['🔎 Search / tools', [
    ['Weather', async () => need((await getJson('https://api.open-meteo.com/v1/forecast?latitude=6.9&longitude=79.8&current=temperature_2m')).current)],
    ['Wikipedia', async () => need((await getJson('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=Sigiriya&format=json')).query)],
    ['Currency', async () => need((await getJson('https://open.er-api.com/v6/latest/USD')).rates)],
    ['Translate', async () => need((await getJson('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=si&dt=t&q=hello'))[0])],
    ['Voice (.tts)', async () => need((await getBuffer('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=si&q=hello')).buffer.length > 500)],
    ['Dictionary', async () => need((await getJson('https://api.dictionaryapi.dev/api/v2/entries/en/hello')).length)],
    ['Trivia', async () => need((await getJson('https://opentdb.com/api.php?amount=1&type=multiple&encode=url3986')).results?.length)],
    ['TV series', async () => need((await getJson('https://api.tvmaze.com/singlesearch/shows?q=dark')).name)],
    ['Short link', async () => need(/^https:\/\/is\.gd\//.test((await getText('https://is.gd/create.php?format=simple&url=https%3A%2F%2Fwikipedia.org')).trim()))],
    ['Movie info', async () => { if (!config.omdbKey) throw new UserError('OMDB_API_KEY නෑ'); need((await getJson(`https://www.omdbapi.com/?t=Inception&apikey=${config.omdbKey}`)).Title); }],
  ]],
  ['🤖 AI', [
    ['Gemini', async () => need(/\w/.test(await ask('Reply with the single word OK.')))],
    ['AI photos (free)', async () => { const { buffer } = await getBuffer('https://image.pollinations.ai/prompt/red%20apple?width=256&height=256&nologo=true', { timeout: 60000 }); need(buffer.length > 2000); }],
  ]],
  ['🧰 Server', [
    ['ffmpeg', png],
    ['Stickers', async () => { const { default: sharp } = await import('sharp'); need((await toSticker(await sharp({ create: { width: 64, height: 64, channels: 3, background: 'red' } }).png().toBuffer())).length); }],
    ['Voice messages', () => withTemp(async (dir) => { await exec('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=d=1', `${dir}/a.mp3`]); need((await toVoice(await fs.readFile(`${dir}/a.mp3`))).length); })],
    ['Background remover', async () => { await import('onnxruntime-node').catch(() => { throw new UserError('install කරලා නෑ'); }); }],
    ['Sinhala fonts', async () => { const { default: sharp } = await import('sharp'); const draw = (t) => sharp({ text: { text: t, font: 'Noto Sans Sinhala', dpi: 100 } }).png().toBuffer(); need(!(await draw('ක')).equals(await draw('ම')), 'Font එක නෑ'); }],
  ]],
];

/** Runs all tests, a few at a time. onDone is called after each one. */
export async function selftest({ tests = TESTS, limit = 75_000, onDone = () => {} } = {}) {
  const jobs = tests.flatMap(([group, list]) => list.map(([name, run]) => ({ group, name, run })));
  let next = 0; let done = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next]; next += 1; const from = Date.now(); let timer;
      try {
        await Promise.race([job.run(), new Promise((_, no) => { timer = setTimeout(() => no(new UserError('පරක්කු වැඩියි')), limit); })]);
        job.ok = true;
      } catch (e) { job.ok = false; job.error = String(e?.message || e).split('\n')[0].slice(0, 120); } finally { clearTimeout(timer); }
      job.ms = Date.now() - from; done += 1; onDone(job, done, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: 3 }, worker));
  return jobs;
}

export function report(jobs) {
  const bad = jobs.filter((j) => !j.ok);
  const groups = [...new Set(jobs.map((j) => j.group))];
  return `🩺 *Bot check: ${jobs.length - bad.length}/${jobs.length} ✅*\n\n${groups.map((g) => `*${g}*\n${jobs.filter((j) => j.group === g).map((j) => `${j.ok ? '✅' : '❌'} ${j.name}${j.ok ? '' : `\n     ${j.error}`}`).join('\n')}`).join('\n\n')}${bad.some((j) => /YouTube download|Instagram/.test(j.name)) && !cookies() ? '\n\n💡 YouTube, Instagram මේ server එකට දෙන්නේ නැත්නම් *cookies.txt* එකක් දාන්න පුළුවන්.' : ''}`;
}
