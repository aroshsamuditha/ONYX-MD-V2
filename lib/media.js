import fs from 'node:fs/promises';
import path from 'node:path';
import webpmux from 'node-webpmux';
import { exec, withTemp } from './util.js';

export async function ffmpeg(input, args, ext, inExt = 'bin') {
  return withTemp(async (dir) => {
    const src = path.join(dir, `in.${inExt}`); const out = path.join(dir, `out.${ext}`);
    await fs.writeFile(src, input);
    await exec('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', src, ...args, out], { timeout: 120000 });
    return fs.readFile(out);
  });
}

const FIT = 'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000';
export async function toSticker(buffer, { animated = false, pack = 'ONYX MD', author = 'Arosh Samuditha' } = {}) {
  if (animated) {
    // WhatsApp ignores animated stickers over 500 KB, so lower the quality until it fits.
    let out;
    for (const [fps, q, t] of [[12, 40, 8], [10, 20, 6], [8, 8, 5], [6, 1, 4]]) {
      out = await ffmpeg(buffer, ['-t', String(t), '-an', '-vf', `fps=${fps},${FIT}`, '-c:v', 'libwebp_anim', '-loop', '0', '-q:v', String(q), '-compression_level', '5'], 'webp');
      if (out.length < 480_000) break;
    }
    return addExif(out, pack, author);
  }
  const args = ['-frames:v', '1', '-vf', FIT, '-c:v', 'libwebp', '-q:v', '75'];
  return addExif(await ffmpeg(buffer, args, 'webp'), pack, author);
}

export async function addExif(webp, pack, author) {
  const img = new webpmux.Image();
  await img.load(webp);
  const json = Buffer.from(JSON.stringify({ 'sticker-pack-id': 'onyx-md', 'sticker-pack-name': pack, 'sticker-pack-publisher': author, emojis: ['🌀'] }));
  const head = Buffer.from([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x41, 0x57, 7, 0, 0, 0, 0, 0, 0x16, 0, 0, 0]);
  head.writeUIntLE(json.length, 14, 4);
  img.exif = Buffer.concat([head, json]);
  return img.save(null);
}
export const toPng = (webp) => ffmpeg(webp, ['-frames:v', '1'], 'png', 'webp');
export const toMp3 = (media) => ffmpeg(media, ['-vn', '-b:a', '128k'], 'mp3');
export const toVoice = (media) => ffmpeg(media, ['-vn', '-c:a', 'libopus', '-b:a', '48k', '-ac', '1', '-ar', '48000'], 'ogg');
