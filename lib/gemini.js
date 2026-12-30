import { config } from './config.js';
import { UserError, getJson } from './util.js';

const memory = new Map(); // chat key → { at, turns }
const KEEP = 12; const TTL = 30 * 60_000;
const SYSTEM = 'You are ONYX, a friendly WhatsApp assistant made by Arosh Samuditha. Reply in the language the person uses; for Singlish (Sinhala in English letters) reply in Sinhala script. Keep answers short and clear for a phone screen. Use WhatsApp formatting only: *bold*, _italic_, lists with -. Never use markdown headings or tables. Say so when you are not sure.';

export function buildBody(turns, system = SYSTEM, json = false) {
  return { systemInstruction: { parts: [{ text: system }] }, contents: turns, ...(json && { generationConfig: { responseMimeType: 'application/json' } }) };
}

async function call(turns, system, json = false) {
  if (!config.geminiKey) throw new UserError('AI වැඩ කරන්න GEMINI_API_KEY එකක් ඕන (free): https://aistudio.google.com/apikey');
  try {
    const data = await getJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent`, {
      method: 'POST', timeout: 90000,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.geminiKey },
      body: JSON.stringify(buildBody(turns, system, json)),
    });
    const text = data.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
    if (!text) throw new UserError('AI එකට මේකට උත්තරයක් දෙන්න බැරි වුණා.');
    if (json) return text;
    return text.replace(/\*\*(.+?)\*\*/g, '*$1*').replace(/^#{1,6}\s*(.+)$/gm, '*$1*');
  } catch (e) {
    if (e.status === 429) throw new UserError('අද AI free limit එක ඉවරයි, නැත්නම් requests වැඩියි. ටිකකින් try කරන්න.');
    if (e.status === 400 || e.status === 401 || e.status === 403) throw new UserError('GEMINI_API_KEY එක වැරදියි, නැත්නම් මේ request එක භාරගන්නේ නෑ.');
    if (e.status === 404) throw new UserError(`"${config.geminiModel}" model එක නෑ. GEMINI_MODEL එක මාරු කරන්න.`);
    throw e;
  }
}

/** One question with no memory. `media` is { buffer, mime }. */
export function ask(prompt, { media, system, json } = {}) {
  const parts = [{ text: prompt }];
  if (media) parts.unshift({ inlineData: { mimeType: media.mime.split(';')[0], data: media.buffer.toString('base64') } });
  return call([{ role: 'user', parts }], system, json);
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
