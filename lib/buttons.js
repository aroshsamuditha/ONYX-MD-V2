import { createHash, randomBytes } from 'node:crypto';
import { listen } from './commands.js';
import { withLoading } from './loading.js';
import { UserError } from './util.js';

const TTL = 15 * 60_000;
const KEEP = 2 * 60 * 60_000; // an old poll still gets the answer "this is old"
const hash = (text) => createHash('sha256').update(text).digest('base64');
const pending = new Map(); // token → { chat, userId, choices, at, busy }

/**
 * Sends a message with buttons and runs the chosen one.
 * choices: [{ text, run(c) }] (at most 12). Only the person who asked can choose, and can choose again.
 * The owner picks how choices look: a poll, buttons, or numbers only (setting "ui").
 * With `open`, anyone in the chat can choose (used by quizzes).
 * People who cannot see the buttons can answer with the number instead.
 * WhatsApp greys out buttons on messages sent from your own number, so there the number is the way to choose.
 * Buttons the owner asked for work from every owner number.
 */
export async function askButtons(c, { body, image = null, choices, numbers = true, open = false, ttl = TTL }) {
  if (!choices.length || choices.length > 12) throw new Error('1 to 12 choices are allowed');
  for (const [k, v] of pending) if (Date.now() - v.at > Math.max(KEEP, v.ttl)) pending.delete(k);
  const token = randomBytes(6).toString('hex');
  const list = choices.map((x, i) => `*${i + 1}.* ${x.text}`).join('\n');
  const text = numbers ? `${body}\n\n${list}\n\n${c.m.fromMe ? '🔢 අංකයක් ගහන්න (උදා: 1). තමන්ගේම message එකක buttons ඔබන්න WhatsApp දෙන්නේ නෑ.' : '👇 Button එකක් ඔබන්න, නැත්නම් අංකයක් ගහන්න.'}` : body;
  const interactive = { body: text, nativeFlow: { buttons: choices.map((x, i) => ({ type: 'quick_reply', id: `onyx:${token}:${i}`, text: x.text })) } };
  const quoted = { quoted: c.m.msg };
  // WhatsApp shows at most 10 buttons and 12 poll options.
  const wish = c.setting?.('ui') || 'button'; const ui = wish === 'button' && choices.length > 10 ? 'poll' : wish;
  let sent; let error; let bodyId; let options;
  // A poll needs two options.
  if (ui === 'poll' && choices.length > 1) {
    options = choices.map((x, i) => [...`${i + 1}. ${x.text}`].slice(0, 80).join(''));
    const intro = image ? () => c.send({ image: { url: image }, caption: body }, quoted) : () => c.reply(body);
    try {
      bodyId = (await intro().catch((e) => { if (!image) throw e; console.error('[poll]', e.message); return c.reply(body); })).key?.id;
      sent = await c.send({ poll: { name: '👇 එකක් තෝරන්න', values: options, selectableCount: 1 } });
      if (sent?.message) { c.state?.remember(sent); c.state?.pin?.(sent); } // needed to read the votes
    } catch (e) { error = e; options = null; console.error('[poll]', e.message); }
  }
  const attempts = [
    ...(ui !== 'number' && image ? [() => c.send({ interactive: { ...interactive, header: { image: { url: image } } } }, quoted)] : []),
    ...(ui !== 'number' ? [() => c.send({ interactive }, quoted)] : []),
    ...(ui === 'number' && image ? [() => c.send({ image: { url: image }, caption: `${body}\n\n${list}\n\n🔢 අංකයක් ගහන්න.` }, quoted)] : []),
    () => c.reply(`${body}\n\n${list}\n\n🔢 අංකයක් ගහන්න.`),
  ];
  for (const attempt of attempts) { if (sent) break; try { sent = await attempt(); } catch (e) { error = e; console.error('[buttons]', e.message); } }
  if (!sent) throw error;
  // A new question replaces the older ones from the same person in this chat when they answer by number.
  pending.set(token, { bot: c.m.me, chat: c.chat, userId: c.userId, byOwner: c.isOwner, open, ttl, choices, at: Date.now(), busy: new Set(), messageId: sent.key?.id, bodyId, sent, msg: c.m.msg, name: c.name, options: options?.map(hash), told: new Set() });
  return token;
}

const mayChoose = (ask, c) => ask.open || ask.userId === c.userId || Boolean(ask.byOwner && c.isOwner);

function find(c) {
  const id = c.m.buttonId;
  if (id) {
    const [, token, n] = id.match(/^onyx:([0-9a-f]+):(\d+)$/) || [];
    if (!token) return null;
    const ask = pending.get(token);
    if (!ask || Date.now() - ask.at > ask.ttl) return { expired: true };
    return { ask, n: Number(n) };
  }
  if (!/^\d{1,2}$/.test(c.text.trim())) return null;
  const n = Number(c.text.trim()) - 1;
  const quoted = c.m.quoted?.key.id;
  const mine = [...pending.values()].filter((x) => x.bot === c.m.me && x.chat === c.chat && mayChoose(x, c) && Date.now() - x.at < x.ttl && (!quoted || x.messageId === quoted || x.bodyId === quoted));
  const ask = mine.at(-1);
  // A plain number counts only for a fresh question, so ordinary chat such as "2" is left alone later on.
  if (!ask || !ask.choices[n] || (!quoted && Date.now() - ask.at > 3 * 60_000)) return null;
  return { ask, n };
}

async function choose(c, ask, n) {
  const choice = ask.choices[n];
  if (!choice) return;
  const lock = ask.open ? `${n}|${c.userId}` : n;
  if (ask.busy.has(lock)) { await c.react('⏳'); return; }
  ask.busy.add(lock);
  try {
    if (choice.react) c.react(choice.react);
    await withLoading(c, choice.loading ?? (choice.react === '⬇️' ? '📥 Download වෙනවා' : null), () => choice.run(c));
  } catch (e) {
    if (!(e instanceof UserError)) console.error('[button]', e.message);
    await c.reply(e instanceof UserError ? `❌ ${e.message}` : '❌ වැරදීමක් වුණා. ටිකකින් ආයෙ try කරන්න.');
  } finally { ask.busy.delete(lock); }
}

export const pollAsk = (messageId) => [...pending.values()].find((x) => x.options && messageId && x.messageId === messageId);

/** `selected` holds the SHA-256 of the chosen option's text. */
export async function takeVote(c, ask, selected) {
  if (ask.bot !== c.m.me) return;
  const n = ask.options.indexOf(Buffer.from(selected[0]).toString('base64'));
  if (n < 0) return; // an option somebody added
  // A vote is not a message that can be answered, so answers go under the command (or the poll, when anyone may choose).
  const target = ask.open ? ask.sent : ask.msg;
  c.m.msg = target;
  c.reply = (text, extra = {}) => c.send({ text: String(text), ...extra }, { quoted: target });
  c.react = (emoji) => c.send({ react: { text: emoji, key: target.key } }).catch(() => {});
  if (c.name === 'friend' && ask.userId === c.userId) { c.name = ask.name; c.m.name = ask.name; }
  if (!mayChoose(ask, c)) {
    if (ask.told.has(c.userId)) return;
    ask.told.add(c.userId);
    await c.reply('🙂 මේක තෝරන්න පුළුවන් command එක ගහපු කෙනාට විතරයි. ඔයත් command එක ගහන්න.');
    return;
  }
  if (Date.now() - ask.at > ask.ttl) { await c.reply('⌛ මේ poll එක පරණයි. Command එක ආයෙ ගහන්න.'); return; }
  await choose(c, ask, n);
}

listen(async (c) => {
  if (c.isCommand) return;
  const hit = find(c);
  if (!hit) return;
  if (hit.expired) { await c.reply('⌛ මේ button එක පරණයි. Command එක ආයෙ ගහන්න.'); return true; }
  const { ask, n } = hit;
  if (ask.bot !== c.m.me || ask.chat !== c.chat || !mayChoose(ask, c)) { await c.reply('🙂 මේ buttons command එක ගහපු කෙනාට විතරයි. ඔයත් command එක ගහන්න.'); return true; }
  await choose(c, ask, n);
  return true;
}, 35);
