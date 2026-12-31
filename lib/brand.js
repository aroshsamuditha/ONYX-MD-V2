// Pictures and videos for a page: covers, new shapes and watermarks.
import fs from 'node:fs/promises';
import path from 'node:path';
import { probe } from './subtitle.js';
import { UserError, exec, withTemp } from './util.js';

export const FONT = 'Noto Sans Sinhala, Nirmala UI, Iskoola Pota, sans';
export const sharpOf = async () => (await import('sharp').catch(() => { throw new UserError('මේ server එකේ photo හදන්න බෑ (sharp නෑ).'); })).default;
const esc = (t) => t.replace(/[&<>"']/g, (x) => `&#${x.charCodeAt(0)};`);
const words = async (text, width, height, color, extra = 'weight="800"') => (await sharpOf())({ text: { text: `<span foreground="${color}" ${extra}>${esc(text)}</span>`, font: FONT, width, height, align: 'centre', rgba: true, wrap: 'word-char' } }).png().toBuffer({ resolveWithObject: true });

/** A 1080x1920 cover. The title stays in the middle, because the page grid cuts off the top and bottom. */
export async function cover(photo, title, color = '#ffd23f') {
  const sharp = await sharpOf(); const [W, H] = [1080, 1920]; const long = [...title].length;
  const front = await words(title, 940, long > 40 ? 520 : long > 16 ? 400 : 220, '#ffffff'); const back = await words(title, 940, long > 40 ? 520 : long > 16 ? 400 : 220, '#000000');
  const left = Math.round((W - front.info.width) / 2); const top = Math.round(1500 - front.info.height); const around = [[-6, 0], [6, 0], [0, -6], [0, 6], [-4, -4], [4, -4], [-4, 4], [4, 4], [0, 12]];
  const shade = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x2="0" y2="1"><stop offset=".4" stop-color="#000" stop-opacity="0"/><stop offset=".72" stop-color="#000" stop-opacity=".78"/><stop offset="1" stop-color="#000" stop-opacity=".9"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/><rect x="${W / 2 - 110}" y="1535" width="220" height="14" rx="7" fill="${color}"/></svg>`;
  return sharp(photo).rotate().resize(W, H, { fit: 'cover', position: 'attention' }).composite([{ input: Buffer.from(shade) }, ...around.map(([x, y]) => ({ input: back.data, left: left + x, top: top + y })), { input: front.data, left, top }]).jpeg({ quality: 90 }).toBuffer();
}

export const SHAPES = { '📱 9:16 (Reel, Story)': [1080, 1920], '⬛ 1:1 (Square)': [1080, 1080], '🖼️ 4:5 (Feed)': [1080, 1350], '🖥️ 16:9 (YouTube)': [1920, 1080] };
/** The whole photo is kept; the empty part is a blurred copy of it. */
export async function resizePhoto(photo, [w, h]) {
  const sharp = await sharpOf(); const whole = await sharp(photo).rotate().toBuffer();
  const front = await sharp(whole).resize(w, h, { fit: 'inside' }).toBuffer();
  return sharp(whole).resize(w, h, { fit: 'cover' }).blur(28).modulate({ brightness: 0.7 }).composite([{ input: front, gravity: 'centre' }]).jpeg({ quality: 90 }).toBuffer();
}
const X264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
const onVideo = (video, args) => withTemp(async (dir) => {
  await fs.writeFile(path.join(dir, 'in.mp4'), video); const about = await probe(path.join(dir, 'in.mp4')); if (!about.width) throw new UserError('මේ video එක කියවන්න බෑ.'); if (about.seconds > 181) throw new UserError('විනාඩි 3කට අඩු video එකක් දෙන්න.');
  await exec('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', 'in.mp4', ...await args(dir, about), 'out.mp4'], { cwd: dir, timeout: 420000 });
  return fs.readFile(path.join(dir, 'out.mp4'));
});
export const resizeVideo = (video, [w, h]) => {
  // 720 wide is enough for a phone, and much faster on a home computer.
  const k = 720 / Math.min(w, h); const [W, H] = [w, h].map((n) => Math.round((n * k) / 2) * 2);
  return onVideo(video, () => ['-filter_complex', `[0:v]split[a][b];[a]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=20:2,eq=brightness=-0.12[bg];[b]scale=${W}:${H}:force_original_aspect_ratio=decrease:force_divisible_by=2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[v]`, '-map', '[v]', '-map', '0:a?', ...X264, '-c:a', 'aac']);
};

export const CORNERS = { br: '↘️ යට දකුණ', bl: '↙️ යට වම', tr: '↗️ උඩ දකුණ', tl: '↖️ උඩ වම' };
/** The mark, ready to lay on a picture of this size. */
async function mark({ logo, text }, W, H) {
  const sharp = await sharpOf(); const size = Math.round(Math.min(W, H) * (logo ? 0.17 : 0.42)); let png;
  if (logo) png = await sharp(logo).resize(size, size, { fit: 'inside' }).ensureAlpha().png().toBuffer();
  else {
    const [a, b] = [await words(text, size, Math.max(18, Math.round(size * 0.14)), '#ffffff', 'weight="700"'), await words(text, size, Math.max(18, Math.round(size * 0.14)), '#000000', 'weight="700"')];
    png = await sharp({ create: { width: a.info.width + 4, height: a.info.height + 4, channels: 4, background: '#00000000' } }).composite([{ input: b.data, left: 3, top: 3 }, { input: a.data, left: 1, top: 1 }]).png().toBuffer();
  }
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true }); for (let i = 3; i < data.length; i += 4) data[i] = Math.round(data[i] * 0.8);
  return sharp(data, { raw: info }).png().toBuffer({ resolveWithObject: true });
}
const place = (corner, W, H, w, h) => { const gap = Math.round(Math.min(W, H) * 0.035); return { left: corner[1] === 'r' ? W - w - gap : gap, top: corner[0] === 'b' ? H - h - gap : gap }; };
export async function markPhoto(photo, brand, corner) {
  const sharp = await sharpOf(); const { data, info } = await sharp(photo).rotate().toBuffer({ resolveWithObject: true }); const m = await mark(brand, info.width, info.height);
  return sharp(data).composite([{ input: m.data, ...place(corner, info.width, info.height, m.info.width, m.info.height) }]).jpeg({ quality: 92 }).toBuffer();
}
export const markVideo = (video, brand, corner) => onVideo(video, async (dir, { width, height }) => {
  const m = await mark(brand, width, height); await fs.writeFile(path.join(dir, 'mark.png'), m.data); const at = place(corner, width, height, m.info.width, m.info.height);
  return ['-i', 'mark.png', '-filter_complex', `[0:v][1:v]overlay=${at.left}:${at.top},crop=trunc(iw/2)*2:trunc(ih/2)*2[v]`, '-map', '[v]', '-map', '0:a?', ...X264, '-c:a', 'aac'];
});
