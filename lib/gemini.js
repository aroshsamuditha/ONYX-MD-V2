import { config } from './config.js';
import { UserError, getJson, sleep } from './util.js';

const memory = new Map(); // chat key → { at, turns }
const KEEP = 12; const TTL = 30 * 60_000;
const SYSTEM = 'You are ONYX AI, a WhatsApp AI bot made by Arosh Samuditha (අරෝෂ් සමුදිත). Talk like a warm, natural friend, not a stiff robot, and use a few fitting emojis. If someone asks, say honestly that you are an AI. Reply in the language the person uses; for Singlish (Sinhala in English letters) reply in Sinhala script. Keep answers short and clear for a phone screen. Use WhatsApp formatting only: *bold*, _italic_, lists with -. Never use markdown headings or tables. Say so when you are not sure.';

export function buildBody(turns, { system = SYSTEM, json = false, schema = null, think = 'low' } = {}, model = '') {
  // Less "thinking" means faster answers. Only Gemini 3 and newer understand this setting.
  const levels = /^gemini-([3-9]|\d\d)/.test(model);
  const generationConfig = { ...(json && { responseMimeType: 'application/json', ...(schema && { responseSchema: schema }) }), ...(levels && { thinkingConfig: { thinkingLevel: think } }) };
  return { systemInstruction: { parts: [{ text: system }] }, contents: turns, generationConfig };
}

const textOf = (data) => data.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || '').join('').trim() || '';
// No status means a timeout or a lost connection.
const canRetry = (e) => e.status === undefined || [404, 429, 500, 502, 503, 504].includes(e.status);
const usefulness = (e) => (e.status === 429 ? 3 : e.status >= 500 ? 2 : e.status === undefined ? 1 : 0);

/**
 * Asks the main model first. If it fails, or is still silent after `patience` ms, the next model is asked
 * as well, and the first good answer wins. If all are busy, it goes round once more.
 */
export function race(models, askOne, { patience, rounds = 2, pause = 2000 }) {
  const queue = Array.from({ length: rounds }, () => models).flat();
  return new Promise((resolve, reject) => {
    let started = 0; let running = 0; let done = false; let timer; let worst = null; const missing = new Set();
    const end = (fn, value) => { if (done) return; done = true; clearTimeout(timer); fn(value); };
    const launch = () => {
      clearTimeout(timer);
      if (done) return;
      while (started < queue.length && missing.has(queue[started])) started += 1;
      if (started >= queue.length) { if (!running) end(reject, worst); return; }
      const model = queue[started]; const wait = started > 0 && started % models.length === 0 ? pause : 0; started += 1; running += 1;
      timer = setTimeout(launch, patience + wait);
      sleep(wait).then(() => (done ? null : askOne(model))).then((answer) => end(resolve, answer), (e) => {
        running -= 1;
        if (done) return;
        console.error(`[gemini] ${model}: ${e.status || e.message}`);
        if (!canRetry(e)) { end(reject, e); return; }
        if ([404, 429].includes(e.status)) missing.add(model);
        if (!worst || usefulness(e) > usefulness(worst)) worst = e;
        launch();
      });
    };
    launch();
  });
}

async function call(turns, options = {}) {
  if (!config.geminiKey) throw new UserError('AI වැඩ කරන්න GEMINI_API_KEY එකක් ඕන (free): https://aistudio.google.com/apikey');
  const models = [...new Set([config.geminiModel, ...config.geminiFallbacks])];
  const askOne = async (model) => {
    const data = await getJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', timeout: 60000,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.geminiKey },
      body: JSON.stringify(buildBody(turns, options, model)),
    });
    const text = textOf(data);
    if (!text) throw Object.assign(new UserError('AI එකට මේකට උත්තරයක් දෙන්න බැරි වුණා.'), { status: 0 });
    return text;
  };
  try {
    const text = await race(models, askOne, { patience: options.patience || config.aiPatience, pause: config.retryPause });
    if (options.json) return text;
    return text.replace(/\*\*(.+?)\*\*/g, '*$1*').replace(/^#{1,6}\s*(.+)$/gm, '*$1*');
  } catch (e) {
    if (e.status >= 500 || e.status === undefined) throw new UserError('Google AI එකේ දැන් සෙනඟ වැඩියි. විනාඩියකින් ආයෙ try කරන්න.');
    if (e.status === 429) throw new UserError('අද AI free limit එක ඉවරයි, නැත්නම් requests වැඩියි. ටිකකින් try කරන්න.');
    if ([400, 401, 403].includes(e.status)) throw new UserError('GEMINI_API_KEY එක වැරදියි, නැත්නම් මේ request එක භාරගන්නේ නෑ.');
    if (e.status === 404) throw new UserError('Gemini model එක හම්බවුණේ නෑ. .env එකේ GEMINI_MODEL එක බලන්න.');
    throw e;
  }
}

/** One question with no memory. `media` is { buffer, mime }. */
export function ask(prompt, { media, ...options } = {}) {
  const parts = [{ text: prompt }];
  if (media) parts.unshift({ inlineData: { mimeType: media.mime.split(';')[0], data: media.buffer.toString('base64') } });
  return call([{ role: 'user', parts }], options);
}

const start = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 80);

/**
 * A question that remembers the last few turns. `media` is looked at once and not kept.
 * `about` is the older message the person replied to; it is added only when it is not remembered already.
 */
export async function chat(key, prompt, { media, about, name } = {}) {
  for (const [k, v] of memory) if (Date.now() - v.at > TTL) memory.delete(k);
  const old = memory.get(key)?.turns || [];
  const known = !about || old.some((t) => t.role === 'model' && start(t.parts[0].text) === start(about));
  const text0 = known ? prompt : `"${about.slice(0, 3000)}"\n\n${prompt}`;
  const parts = [{ text: text0 }];
  if (media) parts.unshift({ inlineData: { mimeType: media.mime.split(';')[0], data: media.buffer.toString('base64') } });
  const who = String(name || '').replace(/[^\p{L}\p{M}\p{N} .]/gu, '').trim().slice(0, 30);
  const text = await call([...old, { role: 'user', parts }], who ? { system: `${SYSTEM} The person's display name is "${who}"; use it now and then.` } : {});
  const turns = [...old, { role: 'user', parts: [{ text: media ? `[${media.mime.split('/')[0]}] ${text0}` : text0 }] }];
  turns.push({ role: 'model', parts: [{ text }] });
  memory.set(key, { at: Date.now(), turns: turns.slice(-KEEP) });
  return text;
}
let imagesOff = 0; // no paid access or limit reached: do not ask again until this time
/**
 * Makes a photo with Gemini. Returns null when this key cannot make photos now, so the caller can use another service.
 * Google charges for every photo, so there is a limit per day.
 */
export async function drawWithGemini(prompt, db) {
  const max = config.geminiImagesPerDay;
  if (!config.geminiKey || max <= 0 || Date.now() < imagesOff) return null;
  const day = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const used = db.data.imageDay?.day === day ? db.data.imageDay : (db.data.imageDay = { day, n: 0 });
  if (used.n >= max) return null;
  used.n += 1; db.save();
  let data;
  try {
    data = await getJson('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST', timeout: 60000,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.geminiKey },
      body: JSON.stringify({ model: config.geminiImageModel, input: [{ type: 'text', text: prompt }], response_format: { type: 'image', aspect_ratio: '1:1', image_size: '1K' } }),
    });
  } catch (e) {
    console.error('[gemini image]', e.status || '', e.message);
    if (e.status) { used.n -= 1; db.save(); }
    if ([400, 401, 403, 404, 429].includes(e.status)) imagesOff = Date.now() + 30 * 60_000;
    return null;
  }
  const image = (data.steps || []).filter((s) => s.type === 'model_output').flatMap((s) => s.content || []).filter((x) => x.type === 'image' && x.data).at(-1);
  // Google answered but refused to draw it: do not try the same thing elsewhere.
  if (!image) throw new UserError('මේ photo එක හදන්න බෑ. වෙන විදිහකට කියලා බලන්න.');
  return Buffer.from(image.data, 'base64');
}
export const allowImages = () => { imagesOff = 0; };
export const forget = (key) => memory.delete(key);
