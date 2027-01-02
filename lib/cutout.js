// Cuts the background out of a photo on this computer. Nothing is uploaded.
// The model (43 MB) comes from the rembg project the first time and is checked before it is used.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { UserError, getBuffer } from './util.js';

const URL_ = 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/silueta.onnx';
const SHA = '75da6c8d2f8096ec743d071951be73b4a8bc7b3e51d9a6625d63644f90ffeedb';
const SIZE = 320; let session = null;

async function load(dir) {
  const ort = await import('onnxruntime-node').then((m) => m.default || m).catch(() => { throw new UserError('මේක තාම install කරලා නෑ. Panel එකේ නම් Restart කරන්න, PC එකේ නම් "4-INSTALL-REMOVEBG.bat" එක run කරන්න.'); });
  const file = path.join(dir, 'silueta.onnx'); const good = (b) => createHash('sha256').update(b).digest('hex') === SHA;
  let data = fs.existsSync(file) ? fs.readFileSync(file) : null;
  if (!data || !good(data)) {
    data = (await getBuffer(URL_, { maxMb: 60, timeout: 300000 })).buffer;
    if (!good(data)) throw new UserError('Model එක හරියට download වුණේ නෑ. ආයෙ try කරන්න.');
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${file}.tmp`, data); fs.renameSync(`${file}.tmp`, file);
  }
  return { ort, model: await ort.InferenceSession.create(data) };
}
export async function cutout(photo, dir = path.resolve('data/models')) {
  const sharp = (await import('sharp')).default;
  session ??= load(dir).catch((e) => { session = null; throw e; });
  const { ort, model } = await session;
  const base = sharp(photo).rotate().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).removeAlpha().toColourspace('srgb');
  const { data: full, info } = await base.png().toBuffer({ resolveWithObject: true });
  const px = await sharp(full).resize(SIZE, SIZE, { fit: 'fill' }).raw().toBuffer();
  let max = 1; for (const v of px) if (v > max) max = v;
  const input = new Float32Array(3 * SIZE * SIZE); const mean = [0.485, 0.456, 0.406]; const std = [0.229, 0.224, 0.225];
  for (let i = 0; i < SIZE * SIZE; i += 1) for (let ch = 0; ch < 3; ch += 1) input[ch * SIZE * SIZE + i] = (px[i * 3 + ch] / max - mean[ch]) / std[ch];
  const out = await model.run({ [model.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
  const raw = out[model.outputNames[0]].data.subarray(0, SIZE * SIZE); let lo = Infinity; let hi = -Infinity; for (const v of raw) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const mask = Buffer.from(Uint8Array.from(raw, (v) => Math.round(((v - lo) / (hi - lo || 1)) * 255)));
  const alpha = await sharp(mask, { raw: { width: SIZE, height: SIZE, channels: 1 } }).resize(info.width, info.height, { fit: 'fill', kernel: 'cubic' }).toColourspace('b-w').raw().toBuffer();
  return sharp(full).joinChannel(alpha, { raw: { width: info.width, height: info.height, channels: 1 } }).png().toBuffer();
}
