// Turns speech into short captions and draws them on the video.
import fs from 'node:fs/promises';
import path from 'node:path';
import { ask } from './gemini.js';
import { ffmpeg } from './media.js';
import { UserError, exec, withTemp } from './util.js';

export const MAX_SECONDS = 90;
const seconds = (v) => { if (typeof v === 'number') return v; const p = String(v).split(':').map(Number); return p.some(Number.isNaN) ? NaN : p.reduce((a, b) => a * 60 + b, 0); };
const stamp = (t) => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}`;
/** Makes the AI's lines safe: in order, inside the video, never on top of each other. */
export function cleanLines(list, length) {
  const out = [];
  for (const x of (Array.isArray(list) ? list : []).map((k) => ({ from: seconds(k?.start), to: seconds(k?.end), text: String(k?.text || '').replace(/[{}\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) })).filter((k) => k.text && k.from >= 0 && k.from < length).sort((a, b) => a.from - b.from)) {
    const prev = out.at(-1); if (prev && prev.to > x.from) prev.to = x.from;
    out.push({ ...x, to: Math.min(length, x.to > x.from ? x.to : x.from + 1.5) });
  }
  return out.filter((x) => x.to - x.from >= 0.15);
}
export function ass(lines, w, h, font = process.platform === 'win32' ? 'Nirmala UI' : 'Noto Sans Sinhala') {
  const size = Math.round(Math.min(w, h) * 0.065);
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: ${w}\nPlayResY: ${h}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: S,${font},${size},&H00FFFFFF,&H00000000,&H80000000,-1,1,${Math.max(2, Math.round(size / 12))},1,2,${Math.round(w * 0.07)},${Math.round(w * 0.07)},${Math.round(h * 0.13)},1\n\n[Events]\nFormat: Layer, Start, End, Style, Text\n${lines.map((x) => `Dialogue: 0,${stamp(x.from)},${stamp(x.to)},S,${x.text}`).join('\n')}\n`;
}
export async function probe(file) {
  const { streams, format } = JSON.parse(await exec('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:stream_side_data=rotation:format=duration', '-of', 'json', file]));
  const v = streams.find((s) => s.codec_type === 'video'); const turned = Math.abs(v?.side_data_list?.find((x) => x.rotation)?.rotation || 0) % 180 === 90;
  return { width: turned ? v.height : v?.width, height: turned ? v.width : v?.height, seconds: Number(format.duration), audio: streams.some((s) => s.codec_type === 'audio') };
}
export async function listenTo(video, length, lang) {
  const audio = await ffmpeg(video, ['-vn', '-ac', '1', '-ar', '16000', '-b:a', '64k'], 'mp3');
  const text = await ask(`Write captions for this ${length.toFixed(1)} second recording. ${lang === 'en' ? 'Translate everything to simple English.' : 'Write exactly what is said, in the language spoken. Write Sinhala in Sinhala script; keep English words that are said in English.'} Each caption is 2 to 6 words. start and end are seconds from the beginning, with decimals. Do not invent speech; return an empty list if nobody speaks.`, {
    media: { buffer: audio, mime: 'audio/mpeg' }, json: true, patience: 25000,
    schema: { type: 'ARRAY', items: { type: 'OBJECT', properties: { start: { type: 'NUMBER' }, end: { type: 'NUMBER' }, text: { type: 'STRING' } }, required: ['start', 'end', 'text'] } },
  });
  try { return cleanLines(JSON.parse(text), length); } catch { throw new UserError('AI එකෙන් captions හරියට ආවේ නෑ. ආයෙ try කරන්න.'); }
}
export const burn = (video, lines) => withTemp(async (dir) => {
  await fs.writeFile(path.join(dir, 'in.mp4'), video); const { width, height } = await probe(path.join(dir, 'in.mp4'));
  await fs.writeFile(path.join(dir, 's.ass'), ass(lines, width, height));
  // Run inside the folder, so no path (with ":" or "\" on Windows) has to go through the filter's own rules.
  await exec('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', 'in.mp4', '-vf', 'ass=s.ass', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', 'out.mp4'], { cwd: dir, timeout: 300000 });
  return fs.readFile(path.join(dir, 'out.mp4'));
});
