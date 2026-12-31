import QRCode from 'qrcode';
import { askButtons } from '../lib/buttons.js';
import { cmd } from '../lib/commands.js';
import { logo, styles } from '../lib/logo.js';
import { addExif, toMp3, toPng, toSticker, toVoice } from '../lib/media.js';
import { UserError, getBuffer, getJson, heavy } from '../lib/util.js';

const source = (c, kinds, hint) => {
  const m = [c.m, c.m.quoted].find((x) => x && (kinds.includes(x.media)));
  if (!m) throw new UserError(hint);
  return m;
};

cmd({ name: 'sticker', alias: ['s', 'stick'], react: '🏷️', category: 'convert', cooldown: 5, desc: 'Photo / video / GIF එකක් sticker කරන්න', usage: 'sticker (photo එකකට reply)' }, async (c) => {
  const m = source(c, ['image', 'video'], 'Photo එකකට හරි තත්පර 8ක video එකකට හරි reply කරන්න.');
  const sticker = await heavy(async () => toSticker(await m.download(20), { animated: m.media === 'video', ...(c.q && { pack: c.q.slice(0, 40) }) }));
  await c.send({ sticker }, { quoted: c.m.msg });
});
cmd({ name: 'take', alias: ['steal'], category: 'convert', desc: 'Sticker එකේ නම මාරු කරන්න', usage: 'take <නම> (sticker එකකට reply)' }, async (c) => {
  const m = source(c, ['sticker'], 'Sticker එකකට reply කරන්න.');
  await c.send({ sticker: await addExif(await m.download(5), c.q.slice(0, 40) || 'ONYX MD', c.name) }, { quoted: c.m.msg });
});
cmd({ name: 'toimg', alias: ['photo'], react: '🖼️', category: 'convert', cooldown: 5, desc: 'Sticker එකක් photo කරන්න', usage: 'toimg (sticker එකකට reply)' }, async (c) => {
  const m = source(c, ['sticker'], 'Sticker එකකට reply කරන්න.');
  if (m.node.isAnimated) throw new UserError('Animated stickers photo කරන්න බෑ.');
  await c.send({ image: await heavy(async () => toPng(await m.download(5))), caption: c.config.footer }, { quoted: c.m.msg });
});
cmd({ name: 'tomp3', alias: ['toaudio'], react: '🎧', category: 'convert', cooldown: 8, desc: 'Video එකක සද්දේ MP3 කරන්න', usage: 'tomp3 (video එකකට reply)' }, async (c) => {
  const m = source(c, ['video', 'audio'], 'Video එකකට reply කරන්න.');
  await c.send({ audio: await heavy(async () => toMp3(await m.download())), mimetype: 'audio/mpeg' }, { quoted: c.m.msg });
});
cmd({ name: 'tovoice', alias: ['ptt'], react: '🎙️', category: 'convert', cooldown: 8, desc: 'Audio එකක් voice message කරන්න', usage: 'tovoice (audio එකකට reply)' }, async (c) => {
  const m = source(c, ['audio', 'video'], 'Audio එකකට reply කරන්න.');
  await c.send({ audio: await heavy(async () => toVoice(await m.download())), mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: c.m.msg });
});

/** Google's voice accepts about 200 letters at a time. */
export function splitText(text, max = 180) {
  const out = []; let line = '';
  for (const word of text.split(/\s+/).flatMap((w) => w.match(new RegExp(`.{1,${max}}`, 'gu')) || [])) {
    if (`${line} ${word}`.trim().length > max) { out.push(line); line = word; } else line = `${line} ${word}`.trim();
  }
  return line ? [...out, line] : out;
}
/** Text → one voice message (Google's voice). */
export async function speak(text, lang) {
  const parts = [];
  for (const p of splitText(text)) parts.push((await getBuffer(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${encodeURIComponent(p)}`, { maxMb: 5 })).buffer);
  return toVoice(Buffer.concat(parts));
}
cmd({ name: 'tts', alias: ['say'], react: '🗣️', category: 'convert', cooldown: 6, desc: 'අකුරු කතාවක් කරන්න', usage: 'tts ආයුබෝවන් | tts en hello' }, async (c) => {
  let words = c.args.length ? c.args : (c.m.quoted?.text || '').split(/\s+/).filter(Boolean);
  if (!words.length) throw new UserError('කියවන්න ඕන දේ දෙන්න.');
  let lang;
  if (/^(si|en|ta|hi|es|fr|ja|ko|de|it|ru|ar)$/.test(words[0]) && words.length > 1) { [lang] = words; words = words.slice(1); }
  const text = words.join(' ').slice(0, 700);
  lang ||= /[\u0D80-\u0DFF]/.test(text) ? 'si' : /[\u0B80-\u0BFF]/.test(text) ? 'ta' : 'en';
  await c.send({ audio: await speak(text, lang), mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: c.m.msg });
});
cmd({ name: 'tr', alias: ['translate'], react: '🌐', category: 'convert', desc: 'Translate (default සිංහල). Codes: si ta en hi es fr ja ko', usage: 'tr en මට බඩගිනියි' }, async (c) => {
  let [lang, ...rest] = c.args;
  if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(lang || '')) { rest = c.args; lang = 'si'; }
  const text = (rest.join(' ') || c.m.quoted?.text || '').slice(0, 3000);
  if (!text) throw new UserError(`උදා: ${c.config.prefix}tr en මට බඩගිනියි`);
  const data = await getJson(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${lang}&dt=t&q=${encodeURIComponent(text)}`);
  return c.reply(`🌐 *${data[2]} → ${lang}*\n\n${data[0].map((x) => x[0]).join('')}`);
});
cmd({ name: 'qr', category: 'convert', desc: 'QR code එකක් හදන්න', usage: 'qr <text හෝ link>' }, async (c) => {
  const text = c.q || c.m.quoted?.text;
  if (!text) throw new UserError('Text එකක් හරි link එකක් හරි දෙන්න.');
  if (text.length > 1000) throw new UserError('Text එක දිග වැඩියි.');
  await c.send({ image: await QRCode.toBuffer(text, { width: 700, margin: 2 }) }, { quoted: c.m.msg });
});

async function sendLogo(c, style, text) {
  if (!text) throw new UserError(`උදා: ${c.config.prefix}logo ${style} Arosh`);
  if (text.length > 24) throw new UserError('අකුරු 24ට අඩු නමක් දෙන්න.');
  await c.send({ image: await heavy(() => logo(style, text)), caption: `✨ ${style}\n${c.config.footer}` }, { quoted: c.m.msg });
}
cmd({ name: 'logo', react: '✨', category: 'convert', cooldown: 5, desc: 'නමක් logo එකක් කරන්න. Style එක button එකෙන් තෝරන්න', usage: 'logo Arosh' }, (c) => {
  if (!c.q) throw new UserError(`නමක් දෙන්න. උදා: ${c.config.prefix}logo Arosh`);
  if (styles.includes(c.args[0]) && c.args.length > 1) return sendLogo(c, c.args[0], c.args.slice(1).join(' '));
  const text = c.q; if (text.length > 24) throw new UserError('අකුරු 24ට අඩු නමක් දෙන්න.');
  return askButtons(c, { body: `✨ *${text}*\n\nStyle එකක් තෝරන්න.`, choices: styles.map((s) => ({ text: s, run: (x) => sendLogo(x, s, text) })) });
});
