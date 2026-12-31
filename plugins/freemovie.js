import path from 'node:path';
import { askButtons } from '../lib/buttons.js';
import { cmd } from '../lib/commands.js';
import { bar } from '../lib/loading.js';
import { fileUrl, filmDetails, findFilms, saveFile } from '../lib/archive.js';
import { UserError, createQueue, mb, withTemp } from '../lib/util.js';

const one = createQueue(1); // films are big: one at a time
const jobs = new Map(); // person → { day, n, busy }
const PER_DAY = 3;
const safeName = (t) => t.replace(/[\\/:*?"<>|\n]/g, ' ').trim().slice(0, 80) || 'film';
const length = (s) => (s >= 60 ? `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}h ` : ''}${Math.floor(s / 60) % 60}m` : '');

function book(c) {
  const day = new Date().toDateString(); const old = jobs.get(c.userId);
  const job = old?.day === day ? old : { day, n: 0, busy: old?.busy || false };
  if (jobs.size > 1000) jobs.clear();
  jobs.set(c.userId, job);
  if (job.busy) throw new UserError('ඔයාගේ කලින් film එක තාම එනවා. ඒක ඉවර වෙනකම් ඉන්න.');
  if (!c.isOwner && job.n >= PER_DAY) throw new UserError(`දවසකට films ${PER_DAY}යි. හෙට ආයෙ try කරන්න.`);
  job.busy = true; job.n += 1;
  return job;
}

const send = (film, file) => async (c) => {
  const url = fileUrl(film.id, file.name); const max = c.config.maxMovieMb * 1048576;
  if (file.size > max) return c.reply(`📦 මේක ලොකු වැඩියි (${mb(file.size)}). Link එකෙන් බාගන්න:\n${url}`);
  const job = book(c);
  try {
    const note = await c.reply(`⏳ *${film.title}* (${mb(file.size)}) ගන්නවා. File එක ලොකු නිසා විනාඩි කීපයක් යයි.`);
    await one(() => withTemp(async (dir) => {
      const to = path.join(dir, 'film.mp4'); let said = 0; let at = Date.now();
      await saveFile(url, to, { size: file.size, max, onProgress: (p) => {
        if (p - said < 0.1 || Date.now() - at < 10_000) return;
        said = p; at = Date.now();
        c.send({ text: `⬇️ *${film.title}*\n${bar(p)}`, edit: note.key }).catch(() => {});
      } });
      await c.send({ text: `⬆️ *${film.title}* WhatsApp එකට යවනවා...`, edit: note.key }).catch(() => {});
      await c.send({ document: { url: to }, mimetype: 'video/mp4', fileName: `${safeName(film.title)}${file.height ? ` ${file.height}p` : ''}.mp4`, caption: `🎞️ *${film.title}*${film.year ? ` (${film.year})` : ''}\n📚 Internet Archive\n\n${c.config.footer}` }, { quoted: c.m.msg, mediaUploadTimeoutMs: 60 * 60_000 });
    }));
  } catch (e) {
    job.n -= 1;
    console.error('[freemovie]', e.message);
    await c.reply(`❌ ${e instanceof UserError ? e.message : 'Document එක යවන්න බැරි වුණා.'}\n\nLink එකෙන් බාගන්න:\n${url}`);
  } finally { job.busy = false; }
};

const show = (id) => async (c) => {
  const film = await filmDetails(id);
  if (!film.files.length) throw new UserError('මේකේ MP4 file එකක් නෑ. වෙන එකක් තෝරන්න.');
  const body = `🎞️ *${film.title}*${film.year ? ` (${film.year})` : ''}\n${film.seconds ? `⏰ ${length(film.seconds)}\n` : ''}\n${film.about}\n\n🔗 ${film.page}\n\n📄 Document එකක් විදිහට එවන්නම්. Quality එක තෝරන්න:`;
  await askButtons(c, { body, image: film.image, choices: film.files.slice(0, 5).map((f) => ({ text: `📥 ${f.height ? `${f.height}p` : 'MP4'} • ${mb(f.size)}`, react: '⬇️', loading: false, run: send(film, f) })) });
};

cmd({ name: 'freemovie', alias: ['freefilm', 'oldmovie'], react: '🎞️', category: 'download', cooldown: 8, desc: 'නිදහස් (copyright නැති) films document එකක් විදිහට', usage: 'freemovie charlie chaplin' }, async (c) => {
  const films = await findFilms(c.q);
  if (!films.length) throw new UserError(`"${c.q}" නමින් නිදහස් film එකක් නෑ. අලුත් films මෙතන නෑ, පරණ ඒවා විතරයි. උදා: ${c.config.prefix}freemovie chaplin`);
  await askButtons(c, { body: `🎞️ *${c.q ? `නිදහස් films: ${c.q}` : 'ජනප්‍රිය නිදහස් films'}*\n\nනමකින් හොයන්න: *${c.config.prefix}freemovie zombie*`, choices: films.map((f) => ({ text: `${f.title.slice(0, 45)}${f.year && !f.title.includes(f.year) ? ` (${f.year})` : ''}`, loading: '🎞️ විස්තර ගන්නවා', run: show(f.id) })) });
});
