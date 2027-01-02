import fs from 'node:fs/promises';
import { askButtons } from '../lib/buttons.js';
import { cmd } from '../lib/commands.js';
import { hasApi } from '../lib/dlapi.js';
import { toVoice } from '../lib/media.js';
import { UserError, getBuffer, getJson, heavy, linkFrom, mb, withTemp } from '../lib/util.js';
import { BlockedError, download, search, searchTracks, youtubeBlocked } from '../lib/ytdlp.js';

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
  return { ...videos[0], query: c.q || c.m.quoted.text };
}

const info = (v, icon) => `${icon} *${v.title}*\n👤 ${v.author || '-'}\n${v.timestamp ? `⏰ ${v.timestamp}\n` : ''}🔗 ${v.url}`;
const checkLength = (v) => { if (v.seconds > 3600) throw new UserError('පැයකට වඩා දිග ඒවා download කරන්න බෑ.'); };
const docCaption = (c, title) => `📄 ${title}\n\n${c.config.footer}`;

/** When YouTube refuses this server: the same song on SoundCloud. The same recording is sent at once; otherwise the person chooses. */
async function fromSoundCloud(c, v, kind) {
  c.loader?.step('🔎 SoundCloud එකේ හොයනවා');
  const clean = v.title.replace(/[([【][^)\]】]*[)\]】]|\b(official|video|audio|lyrics?|music|hd|4k|mv)\b|[|•]/gi, ' ').replace(/\s+/g, ' ').trim() || v.title;
  const tracks = [...await searchTracks(clean, { seconds: v.seconds })];
  if (!tracks.some((t) => t.same) && v.query && v.query.toLowerCase() !== clean.toLowerCase()) {
    tracks.push(...(await searchTracks(v.query, { seconds: v.seconds })).filter((t) => !tracks.some((x) => x.url === t.url)));
  }
  const same = tracks.find((t) => t.same);
  if (same) return getSong(same, kind)(c);
  if (!tracks.length) throw new UserError(`YouTube එක මේ server එකට මේක දෙන්නේ නෑ, SoundCloud එකෙත් නෑ.\n▶️ ${v.url}`);
  return askButtons(c, { body: `🟠 *${clean}*\n\nYouTube එක මේ server එකට මේක දෙන්නේ නෑ. SoundCloud එකේ තියෙන මේ නමින් එන අනිත් ඒවා:`, choices: tracks.slice(0, 6).map((t) => (
    { text: `${t.timestamp} ${t.title}`.slice(0, 70), react: '⬇️', run: sendSong(t, kind) })) });
}
const isYouTube = (v) => YT.some((h) => v.url.includes(h));

/** kind: audio, document or voice */
function sendSong(v, kind) {
  return async (c) => {
    if (isYouTube(v) && youtubeBlocked() && !hasApi()) return fromSoundCloud(c, v, kind);
    try { return await getSong(v, kind)(c); } catch (e) {
      if (e instanceof BlockedError && isYouTube(v)) return fromSoundCloud(c, v, kind);
      throw e;
    }
  };
}
function getSong(v, kind) {
  return (c) => heavy(() => withTemp(async (dir) => {
    const data = await fs.readFile(await download(v.url, dir, { audio: true }));
    c.loader?.step('📤 WhatsApp එකට යවනවා');
    const quoted = { quoted: c.m.msg };
    if (kind === 'document') return c.send({ document: data, mimetype: 'audio/mpeg', fileName: `${safeName(v.title)}.mp3`, caption: docCaption(c, v.title) }, quoted);
    if (kind === 'voice') return c.send({ audio: await toVoice(data), mimetype: 'audio/ogg; codecs=opus', ptt: true }, quoted);
    return c.send({ audio: data, mimetype: 'audio/mpeg', fileName: `${safeName(v.title)}.mp3` }, quoted);
  }));
}
function sendVideo(v, height, asDocument = false) {
  return async (c) => {
    try {
      if (youtubeBlocked() && !hasApi()) throw new BlockedError();
      return await getVideo(v, height, asDocument)(c);
    } catch (e) {
      if (!(e instanceof BlockedError)) throw e;
      return askButtons(c, { body: `🎬 *${v.title}*\n\n⚠️ YouTube එක මේ server එකට videos දෙන්නේ නෑ. Video එක බලන්න: ${v.url}\n\nසින්දුවක් නම් audio එක SoundCloud එකෙන් හොයන්න පුළුවන්.`, choices: [
        { text: '🎵 Audio එක හොයන්න', react: '🔎', run: (x) => fromSoundCloud(x, v, 'audio') },
        { text: '👌 හරි', run: () => null },
      ] });
    }
  };
}
function getVideo(v, height, asDocument) {
  return (c) => heavy(() => withTemp(async (dir) => {
    const data = await fs.readFile(await download(v.url, dir, { height }));
    c.loader?.step('📤 WhatsApp එකට යවනවා');
    return c.send(asDocument
      ? { document: data, mimetype: 'video/mp4', fileName: `${safeName(v.title)}.mp4`, caption: docCaption(c, v.title) }
      : { video: data, mimetype: 'video/mp4', caption: `🎬 ${v.title}\n\n${c.config.footer}` }, { quoted: c.m.msg });
  }));
}

cmd({ name: 'song', alias: ['play', 'mp3', 'yta'], react: '🎵', category: 'download', cooldown: 8, desc: 'YouTube සින්දු. Audio, document හෝ voice විදිහට button එකෙන් තෝරන්න', usage: 'song <නම හෝ link>' }, async (c) => {
  const v = await findVideo(c); checkLength(v);
  await askButtons(c, { body: info(v, '🎵'), image: v.thumbnail, choices: [
    { text: '🎵 Audio', react: '⬇️', run: sendSong(v, 'audio') },
    { text: '📄 Document', react: '⬇️', run: sendSong(v, 'document') },
    { text: '🎙️ Voice', react: '⬇️', run: sendSong(v, 'voice') },
  ] });
});

cmd({ name: 'video', alias: ['ytv', 'mp4'], react: '🎬', category: 'download', cooldown: 8, desc: 'YouTube video. Quality එක button එකෙන් තෝරන්න', usage: 'video <නම හෝ link>' }, async (c) => {
  const v = await findVideo(c); checkLength(v);
  await askButtons(c, { body: info(v, '🎬'), image: v.thumbnail, choices: [
    { text: '🎬 360p', react: '⬇️', run: sendVideo(v, 360) },
    { text: '🎬 480p', react: '⬇️', run: sendVideo(v, 480) },
    { text: '🎬 720p', react: '⬇️', run: sendVideo(v, 720) },
    { text: '📄 Document (480p)', react: '⬇️', run: sendVideo(v, 480, true) },
    { text: '🎵 Audio විතරක්', react: '⬇️', run: sendSong(v, 'audio') },
  ] });
});

/** Facebook, Instagram, Pinterest and X share the same downloader; only the accepted sites differ. */
function site({ name, alias, hosts, label, react }) {
  cmd({ name, alias, react, category: 'download', cooldown: 15, desc: `${label} video download`, usage: `${name} <link>` }, async (c) => {
    const url = linkFrom(quotedText(c), hosts);
    if (!url) throw new UserError(`${label} link එකක් දෙන්න.`);
    const get = (asDocument) => (x) => heavy(() => withTemp(async (dir) => {
      const file = await download(url, dir, { height: 720 });
      const data = await fs.readFile(file); const isVideo = file.endsWith('.mp4'); const quoted = { quoted: x.m.msg };
      x.loader?.step('📤 WhatsApp එකට යවනවා');
      if (asDocument) return x.send({ document: data, mimetype: isVideo ? 'video/mp4' : 'image/jpeg', fileName: `${name}-onyx.${file.split('.').pop()}`, caption: x.config.footer }, quoted);
      return x.send(isVideo ? { video: data, mimetype: 'video/mp4', caption: x.config.footer } : { image: data, caption: x.config.footer }, quoted);
    }));
    await askButtons(c, { body: `${react} *${label} download*`, choices: [
      { text: '🎬 සාමාන්‍ය', react: '⬇️', run: get(false) },
      { text: '📄 Document', react: '⬇️', run: get(true) },
    ] });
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
  const title = d.title || 'TikTok';
  const caption = `🎬 ${title}\n👤 ${d.author?.nickname || '-'}\n\n${c.config.footer}`;
  if (d.images?.length) {
    return heavy(async () => { for (const [i, img] of d.images.slice(0, 10).entries()) await c.send({ image: (await getBuffer(img, { maxMb: 10 })).buffer, ...(i ? {} : { caption }) }); });
  }
  const video = () => getBuffer(abs(d.play));
  return askButtons(c, { body: `🎬 *${title}*\n👤 ${d.author?.nickname || '-'}`, image: d.cover ? abs(d.cover) : null, choices: [
    { text: '🎬 Video', react: '⬇️', run: (x) => heavy(async () => x.send({ video: (await video()).buffer, mimetype: 'video/mp4', caption }, { quoted: x.m.msg })) },
    { text: '📄 Document', react: '⬇️', run: (x) => heavy(async () => x.send({ document: (await video()).buffer, mimetype: 'video/mp4', fileName: `${safeName(title)}.mp4`, caption }, { quoted: x.m.msg })) },
    ...(d.music ? [{ text: '🎵 Audio', react: '⬇️', run: async (x) => x.send({ audio: (await getBuffer(abs(d.music), { maxMb: 20 })).buffer, mimetype: 'audio/mpeg' }, { quoted: x.m.msg }) }] : []),
  ] });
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
