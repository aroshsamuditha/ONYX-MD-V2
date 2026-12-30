import fs from 'node:fs/promises';
import { cmd } from '../lib/commands.js';
import { UserError, getBuffer, getJson, heavy, linkFrom, mb, withTemp } from '../lib/util.js';
import { download, search } from '../lib/ytdlp.js';

const YT = ['youtube.com', 'youtu.be'];
const quotedText = (c) => `${c.q} ${c.m.quoted?.text || ''}`;
const safeName = (t) => t.replace(/[\\/:*?"<>|\n]/g, ' ').trim().slice(0, 80) || 'onyx';

async function findVideo(c) {
  if (!c.q && !c.m.quoted?.text) throw new UserError('නමක් හරි YouTube link එකක් හරි දෙන්න 🫠');
  const link = linkFrom(quotedText(c), YT);
  if (link) {
    const id = link.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/)?.[1];
    if (!id) throw new UserError('YouTube link එක වැරදියි.');
    const v = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`).catch(() => null);
    return { title: v?.title || 'YouTube', url: `https://www.youtube.com/watch?v=${id}`, thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, author: v?.author_name };
  }
  const videos = await search(c.q || c.m.quoted.text, 1);
  if (!videos.length) throw new UserError('මුකුත් හම්බවුණේ නෑ. වෙන නමකින් try කරන්න.');
  return videos[0];
}

async function sendInfo(c, v, icon) {
  if (v.seconds > 3600) throw new UserError('පැයකට වඩා දිග ඒවා download කරන්න බෑ.');
  const caption = `${icon} *${v.title}*\n👤 ${v.author || '-'}\n${v.timestamp ? `⏰ ${v.timestamp}\n` : ''}🔗 ${v.url}\n\n⬇️ Download වෙනවා...`;
  await (v.thumbnail ? c.send({ image: { url: v.thumbnail }, caption }, { quoted: c.m.msg }) : c.reply(caption)).catch(() => {});
}

cmd({ name: 'song', alias: ['play', 'mp3', 'yta'], react: '🎵', category: 'download', cooldown: 15, desc: 'YouTube සින්දු MP3', usage: 'song <නම හෝ link>' }, async (c) => {
  const v = await findVideo(c);
  await sendInfo(c, v, '🎵');
  await heavy(() => withTemp(async (dir) => {
    const file = await download(v.url, dir, { audio: true });
    await c.send({ audio: await fs.readFile(file), mimetype: 'audio/mpeg', fileName: `${safeName(v.title)}.mp3` }, { quoted: c.m.msg });
  }));
});

cmd({ name: 'video', alias: ['ytv', 'mp4'], react: '🎬', category: 'download', cooldown: 20, desc: 'YouTube video (480p, නැත්නම් 360/720)', usage: 'video <නම හෝ link> | video 720 <නම>' }, async (c) => {
  let height = 480;
  if (/^(360|480|720)$/.test(c.args[0]) && c.args.length > 1) { height = Number(c.args.shift()); c.q = c.args.join(' '); }
  const v = await findVideo(c);
  await sendInfo(c, v, '🎬');
  await heavy(() => withTemp(async (dir) => {
    const file = await download(v.url, dir, { height });
    await c.send({ video: await fs.readFile(file), mimetype: 'video/mp4', caption: `🎬 ${v.title}\n\n${c.config.footer}` }, { quoted: c.m.msg });
  }));
});

/** Facebook, Instagram, Pinterest and X share the same downloader; only the accepted sites differ. */
function site({ name, alias, hosts, label, react }) {
  cmd({ name, alias, react, category: 'download', cooldown: 15, desc: `${label} video download`, usage: `${name} <link>` }, async (c) => {
    const url = linkFrom(quotedText(c), hosts);
    if (!url) throw new UserError(`${label} link එකක් දෙන්න.`);
    await heavy(() => withTemp(async (dir) => {
      const file = await download(url, dir, { height: 720 });
      const data = await fs.readFile(file);
      await c.send(file.endsWith('.mp4') ? { video: data, mimetype: 'video/mp4', caption: c.config.footer } : { image: data, caption: c.config.footer }, { quoted: c.m.msg });
    }));
  });
}
site({ name: 'fb', alias: ['facebook'], hosts: ['facebook.com', 'fb.watch', 'fb.com'], label: 'Facebook', react: '📘' });
site({ name: 'insta', alias: ['instagram', 'ig'], hosts: ['instagram.com'], label: 'Instagram', react: '📸' });
site({ name: 'pin', alias: ['pinterest'], hosts: ['pinterest.com', 'pin.it'], label: 'Pinterest', react: '📌' });
site({ name: 'x', alias: ['twitter'], hosts: ['x.com', 'twitter.com'], label: 'X (Twitter)', react: '🐦' });

async function tiktok(c) {
  const url = linkFrom(quotedText(c), ['tiktok.com']);
  if (!url) throw new UserError('TikTok link එකක් දෙන්න.');
  const { data, code } = await getJson(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`);
  if (code !== 0 || !data) throw new UserError('මේ TikTok එක ගන්න බැරි වුණා. Link එක හරිද බලන්න.');
  return data;
}
const abs = (u) => new URL(u, 'https://www.tikwm.com').href;

cmd({ name: 'tt', alias: ['tiktok'], react: '🎁', category: 'download', cooldown: 8, desc: 'TikTok video / photos (watermark නැතුව)', usage: 'tt <link>' }, async (c) => {
  const d = await tiktok(c);
  const caption = `🎬 ${d.title || 'TikTok'}\n👤 ${d.author?.nickname || '-'}\n\n${c.config.footer}`;
  await heavy(async () => {
    if (d.images?.length) {
      for (const [i, img] of d.images.slice(0, 10).entries()) await c.send({ image: (await getBuffer(img, { maxMb: 10 })).buffer, ...(i ? {} : { caption }) });
      return;
    }
    await c.send({ video: (await getBuffer(abs(d.play))).buffer, mimetype: 'video/mp4', caption }, { quoted: c.m.msg });
  });
});
cmd({ name: 'ttmp3', alias: ['tiktokmp3'], react: '🎶', category: 'download', cooldown: 8, desc: 'TikTok එකේ සද්දේ විතරක්', usage: 'ttmp3 <link>' }, async (c) => {
  const d = await tiktok(c);
  if (!d.music) throw new UserError('සද්දයක් හම්බවුණේ නෑ.');
  await c.send({ audio: (await getBuffer(abs(d.music), { maxMb: 20 })).buffer, mimetype: 'audio/mpeg' }, { quoted: c.m.msg });
});

export const driveId = (url) => url.match(/\/d\/([\w-]{15,})/)?.[1] || url.match(/[?&]id=([\w-]{15,})/)?.[1];
cmd({ name: 'gdrive', alias: ['gd', 'gdrivedl'], react: '📁', category: 'download', cooldown: 15, desc: 'Google Drive file (public link)', usage: 'gdrive <link>' }, async (c) => {
  const url = linkFrom(quotedText(c), ['drive.google.com', 'docs.google.com', 'drive.usercontent.google.com']);
  const id = url && driveId(url);
  if (!id) throw new UserError('Google Drive file link එකක් දෙන්න.');
  await heavy(async () => {
    const { buffer, type, headers } = await getBuffer(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`);
    if (type.startsWith('text/html')) throw new UserError('File එක public නෑ. "Anyone with the link" දාන්න.');
    const cd = headers.get('content-disposition') || '';
    let name = cd.match(/filename="([^"]+)"/)?.[1] || 'file';
    const encoded = cd.match(/filename\*=UTF-8''([^;]+)/)?.[1];
    if (encoded) try { name = decodeURIComponent(encoded); } catch { /* keep the plain name */ }
    await c.send({ document: buffer, mimetype: type.split(';')[0] || 'application/octet-stream', fileName: safeName(name), caption: `📁 ${mb(buffer.length)}` }, { quoted: c.m.msg });
  });
});

cmd({ name: 'apk', alias: ['app'], react: '📱', category: 'download', cooldown: 8, desc: 'Android app හොයන්න', usage: 'apk <app නම>' }, async (c) => {
  if (!c.q) throw new UserError('App එකේ නම දෙන්න.');
  const { datalist } = await getJson(`https://ws75.aptoide.com/api/7/apps/search?query=${encodeURIComponent(c.q)}&limit=5&trusted=true`);
  if (!datalist?.list?.length) throw new UserError('App එක හම්බවුණේ නෑ.');
  return c.reply(`📱 *${c.q}*\n\n${datalist.list.map((a, i) => `*${i + 1}. ${a.name}*\n📦 ${a.package}\n🔢 ${a.file?.vername}  •  💾 ${mb(a.file?.filesize || 0)}\n🛡️ ${a.file?.malware?.rank || '?'}\n▶️ https://play.google.com/store/apps/details?id=${a.package}\n🌐 https://${a.uname}.en.aptoide.com/app`).join('\n\n')}\n\n⚠️ පුළුවන් තරම් Play Store එකෙන් ගන්න.`);
});
