import { config } from './config.js';
import { UserError, getJson, sleep } from './util.js';

const memory = new Map(); // chat key → { at, turns }
const KEEP = 12; const TTL = 30 * 60_000;
const SYSTEM = 'You are ONYX, a friendly WhatsApp assistant made by Arosh Samuditha. Reply in the language the person uses; for Singlish (Sinhala in English letters) reply in Sinhala script. Keep answers short and clear for a phone screen. Use WhatsApp formatting only: *bold*, _italic_, lists with -. Never use markdown headings or tables. Say so when you are not sure.';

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

/** A question that remembers the last few turns. */
export async function chat(key, prompt) {
  for (const [k, v] of memory) if (Date.now() - v.at > TTL) memory.delete(k);
  const turns = [...(memory.get(key)?.turns || []), { role: 'user', parts: [{ text: prompt }] }];
  const text = await call(turns);
  turns.push({ role: 'model', parts: [{ text }] });
  memory.set(key, { at: Date.now(), turns: turns.slice(-KEEP) });
  return text;
}
export const forget = (key) => memory.delete(key);
