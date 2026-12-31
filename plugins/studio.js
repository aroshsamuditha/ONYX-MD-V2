// Tools for people who make posts: captions, cut-outs, quote pictures and subtitles.
import { askButtons } from '../lib/buttons.js';
import { cmd } from '../lib/commands.js';
import { cutout } from '../lib/cutout.js';
import { ask } from '../lib/gemini.js';
import { withLoading } from '../lib/loading.js';
import { MAX_SECONDS, burn, listenTo, probe } from '../lib/subtitle.js';
import { UserError, heavy, withTemp } from '../lib/util.js';

const C = { category: 'studio', cooldown: 8 };
const find = (c, kind) => [c.m, c.m.quoted].find((x) => x?.media === kind);
cmd({ ...C, name: 'studio', alias: ['create'], react: '🎨', desc: 'Page වැඩ වලට ඕන ඔක්කොම: ideas, script, cover, caption, subtitles' }, (c) => { const p = c.config.prefix; return askButtons(c, {
  body: `🎨 *ONYX Page Studio*\n\n*✍️ ලියන්න*\n${p}hook <මාතෘකාව> • ${p}script <මාතෘකාව> • ${p}caption <විස්තරය>\n${p}answers (comment එකකට reply)\n\n*🖼️ Photo* (photo එකකට reply)\n${p}cover <title> • ${p}resize • ${p}watermark • ${p}removebg • ${p}quote\n\n*🎬 Video* (video එකකට reply)\n${p}subtitle • ${p}resize • ${p}watermark`,
  choices: [{ text: '💡 අද reel ideas 5ක්', run: (x) => x.run('ideas') }, { text: '🗓️ සතියේ post plan එක', run: (x) => x.run('plan') }] }); });

cmd({ ...C, name: 'caption', react: '✍️', desc: 'Post එකකට සිංහල caption එකක් සහ hashtags 5ක්', usage: 'caption <විස්තරය> | caption (photo එකකට reply)' }, async (c) => {
  const photo = find(c, 'image'); const about = [c.q, c.m.quoted?.text].filter(Boolean).join('\n').slice(0, 2000);
  if (!photo && !about) throw new UserError(`Post එක ගැන කියන්න. උදා: ${c.config.prefix}caption වැස්සේ තේ එකක්`);
  const text = await ask(`Write 2 different captions for a Facebook post, in natural spoken Sinhala that Sri Lankans use online. Each: a strong first line, 1 to 3 short lines, a few emojis, then a new line with exactly 5 hashtags. Do not invent facts, names, prices or dates. Separate the two with a line of ———. Return only the captions.\n\nThe post is about: ${about || 'the attached photo'}`, photo ? { media: { buffer: await photo.download(10), mime: photo.mime || 'image/jpeg' } } : {});
  return c.reply(`✍️ ${text}`);
});

cmd({ ...C, name: 'removebg', alias: ['rmbg', 'nobg'], react: '✂️', cooldown: 15, desc: 'Photo එකක background එක අයින් කරන්න', usage: 'removebg (photo එකකට reply)' }, async (c) => {
  const photo = find(c, 'image'); if (!photo) throw new UserError('Photo එකකට reply කරන්න.');
  const png = await heavy(async () => cutout(await photo.download(15)));
  return c.send({ document: png, mimetype: 'image/png', fileName: 'onyx-no-background.png', caption: `✂️ Background එක අයින් කළා.\n_File එකක් විදිහට එවන්නේ, photo එකක් විදිහට ගියොත් WhatsApp background එක කළු/සුදු කරන නිසා._\n\n${c.config.footer}` }, { quoted: c.m.msg });
});

const THEMES = { '🌙 Night': ['#0f1b2d', '#2b3f63', '#ffffff', '#f4c95d'], '🌅 Sunset': ['#7a2048', '#e8743b', '#fff6ec', '#ffd9a0'], '🌿 Leaf': ['#0f3d2e', '#3f8f5f', '#f4fff6', '#c9f29b'], '📜 Paper': ['#f3e9d6', '#e2d0ae', '#33261a', '#8a4b2a'] };
const esc = (t) => t.replace(/[&<>"']/g, (x) => `&#${x.charCodeAt(0)};`);
export async function quotePicture(text, by, theme = '🌙 Night') {
  const sharp = await import('sharp').then((m) => m.default).catch(() => { throw new UserError('මේ server එකේ photo හදන්න බෑ (sharp නෑ).'); });
  const [a, b, ink, mark] = THEMES[theme]; const W = 1080;
  const write = (t, height, color, extra = '') => sharp({ text: { text: `<span foreground="${color}" ${extra}>${esc(t)}</span>`, font: 'Noto Sans Sinhala, Nirmala UI, Iskoola Pota, sans', width: 860, height, align: 'centre', rgba: true, wrap: 'word-char' } }).png().toBuffer({ resolveWithObject: true });
  // Letters grow until the text fills its box, but a short text does not become huge.
  const lines = Math.ceil([...text].length / 24) + text.split('\n').length - 1;
  const body = await write(text, Math.min(620, 110 * Math.max(1, lines)), ink, 'weight="bold"'); const name = by ? await write(`— ${by}`, 48, mark) : null;
  const top = Math.round((W - body.info.height) / 2) - (name ? 30 : 0);
  const bg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="${W}" height="${W}" fill="url(#g)"/><g fill="${mark}"><path d="M110 170c0-50 25-85 70-100l12 24c-26 12-38 30-38 50h36v72h-80z"/><path d="M215 170c0-50 25-85 70-100l12 24c-26 12-38 30-38 50h36v72h-80z"/></g><rect x="470" y="${W - 90}" width="140" height="6" rx="3" fill="${mark}"/></svg>`;
  return sharp(Buffer.from(bg)).composite([{ input: body.data, left: Math.round((W - body.info.width) / 2), top }, ...(name ? [{ input: name.data, left: Math.round((W - name.info.width) / 2), top: top + body.info.height + 50 }] : [])]).png().toBuffer();
}
cmd({ ...C, name: 'quote', alias: ['qphoto'], react: '💬', desc: 'Message එකක් quote photo එකක් කරන්න', usage: 'quote <text> | quote (message එකකට reply)' }, (c) => {
  const text = (c.q || c.m.quoted?.text || '').trim(); if (!text) throw new UserError('Message එකකට reply කරන්න, නැත්නම් text එක දෙන්න.');
  if ([...text].length > 280) throw new UserError('අකුරු 280කට අඩු එකක් දෙන්න.');
  // The name of somebody else is not known from a reply, so it is not guessed.
  const by = c.q ? c.name : null;
  return askButtons(c, { body: '💬 *Quote photo*\n\nපාට තෝරන්න.', choices: Object.keys(THEMES).map((t) => ({ text: t, loading: '🎨 Photo එක හදනවා', run: async (x) => x.send({ image: await heavy(() => quotePicture(text, by, t)), caption: x.config.footer }, { quoted: x.m.msg }) })) });
});

cmd({ ...C, name: 'subtitle', alias: ['subs', 'captionvideo'], react: '🎬', cooldown: 30, desc: `Video එකක කතාව අකුරු කරන්න (තත්පර ${MAX_SECONDS}ක් වෙනකම්)`, usage: 'subtitle (video එකකට reply) | subtitle en' }, async (c) => {
  const v = find(c, 'video'); if (!v) throw new UserError('Video එකකට reply කරන්න.');
  if (Number(v.node.seconds || 0) > MAX_SECONDS) throw new UserError(`තත්පර ${MAX_SECONDS}කට අඩු video එකක් දෙන්න.`);
  await withLoading(c, '🎧 කතාව අහනවා', () => heavy(async () => {
    const video = await v.download(40);
    const about = await withTemp(async (dir) => { const fs = await import('node:fs/promises'); await fs.writeFile(`${dir}/v.mp4`, video); return probe(`${dir}/v.mp4`); });
    if (about.seconds > MAX_SECONDS + 1) throw new UserError(`තත්පර ${MAX_SECONDS}කට අඩු video එකක් දෙන්න.`); if (!about.audio) throw new UserError('මේ video එකේ සද්දයක් නෑ.');
    const lines = await listenTo(video, about.seconds, c.args[0]?.toLowerCase()); if (!lines.length) throw new UserError('කතා කරන සද්දයක් ඇහුණේ නෑ.');
    c.loader?.step('🎬 අකුරු video එකට දානවා');
    await c.send({ video: await burn(video, lines), mimetype: 'video/mp4', caption: `🎬 AI එකෙන් ලිව්වේ, වැරදි තියෙන්න පුළුවන්. දාන්න කලින් බලන්න.\n\n${c.config.footer}` }, { quoted: c.m.msg });
  }));
});
