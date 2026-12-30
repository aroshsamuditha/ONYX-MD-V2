import { randomBytes } from 'node:crypto';
import { listen } from './commands.js';
import { UserError } from './util.js';

const TTL = 15 * 60_000;
const pending = new Map(); // token → { chat, userId, choices, at, busy }

/**
 * Sends a message with buttons and runs the chosen one.
 * choices: [{ text, run(c) }] (at most 10). Only the person who asked can choose, and can choose again.
 * With `open`, anyone in the chat can choose (used by quizzes).
 * People who cannot see the buttons can answer with the number instead.
 * WhatsApp greys out buttons on messages sent from your own number, so there the number is the way to choose.
 * Buttons the owner asked for work from every owner number.
 */
export async function askButtons(c, { body, image = null, choices, numbers = true, open = false }) {
  if (!choices.length || choices.length > 10) throw new Error('1 to 10 buttons are allowed');
  for (const [k, v] of pending) if (Date.now() - v.at > TTL) pending.delete(k);
  const token = randomBytes(6).toString('hex');
  const list = choices.map((x, i) => `*${i + 1}.* ${x.text}`).join('\n');
  const text = numbers ? `${body}\n\n${list}\n\n${c.m.fromMe ? '🔢 අංකයක් ගහන්න (උදා: 1). තමන්ගේම message එකක buttons ඔබන්න WhatsApp දෙන්නේ නෑ.' : '👇 Button එකක් ඔබන්න, නැත්නම් අංකයක් ගහන්න.'}` : body;
  const interactive = { body: text, nativeFlow: { buttons: choices.map((x, i) => ({ type: 'quick_reply', id: `onyx:${token}:${i}`, text: x.text })) } };
  const quoted = { quoted: c.m.msg };
  const attempts = [
    ...(image ? [() => c.send({ interactive: { ...interactive, header: { image: { url: image } } } }, quoted)] : []),
    () => c.send({ interactive }, quoted),
    () => c.reply(`${body}\n\n${list}\n\nඅංකයක් ගහන්න.`),
  ];
  let sent; let error;
  for (const attempt of attempts) { try { sent = await attempt(); break; } catch (e) { error = e; console.error('[buttons]', e.message); } }
  if (!sent) throw error;
  // A new question replaces the older ones from the same person in this chat when they answer by number.
  pending.set(token, { bot: c.m.me, chat: c.chat, userId: c.userId, byOwner: c.isOwner, open, choices, at: Date.now(), busy: new Set(), messageId: sent.key?.id });
  return token;
}

const mayChoose = (ask, c) => ask.open || ask.userId === c.userId || Boolean(ask.byOwner && c.isOwner);

function find(c) {
  const id = c.m.buttonId;
  if (id) {
    const [, token, n] = id.match(/^onyx:([0-9a-f]+):(\d+)$/) || [];
    if (!token) return null;
    const ask = pending.get(token);
    if (!ask || Date.now() - ask.at > TTL) return { expired: true };
    return { ask, n: Number(n) };
  }
  if (!/^\d{1,2}$/.test(c.text.trim())) return null;
  const n = Number(c.text.trim()) - 1;
  const quoted = c.m.quoted?.key.id;
  const mine = [...pending.values()].filter((x) => x.bot === c.m.me && x.chat === c.chat && mayChoose(x, c) && Date.now() - x.at < TTL && (!quoted || x.messageId === quoted));
  const ask = mine.at(-1);
  // A plain number counts only for a fresh question, so ordinary chat such as "2" is left alone later on.
  if (!ask || !ask.choices[n] || (!quoted && Date.now() - ask.at > 3 * 60_000)) return null;
  return { ask, n };
}

listen(async (c) => {
  if (c.isCommand) return;
  const hit = find(c);
  if (!hit) return;
  if (hit.expired) { await c.reply('⌛ මේ button එක පරණයි. Command එක ආයෙ ගහන්න.'); return true; }
  const { ask, n } = hit;
  if (ask.bot !== c.m.me || ask.chat !== c.chat || !mayChoose(ask, c)) { await c.reply('🙂 මේ buttons command එක ගහපු කෙනාට විතරයි. ඔයත් command එක ගහන්න.'); return true; }
  const choice = ask.choices[n];
  if (!choice) return true;
  const lock = ask.open ? `${n}|${c.userId}` : n;
  if (ask.busy.has(lock)) { await c.react('⏳'); return true; }
  ask.busy.add(lock);
  try {
    if (choice.react) c.react(choice.react);
    await choice.run(c);
  } catch (e) {
    if (!(e instanceof UserError)) console.error('[button]', e.message);
    await c.reply(e instanceof UserError ? `❌ ${e.message}` : '❌ වැරදීමක් වුණා. ටිකකින් ආයෙ try කරන්න.');
  } finally { ask.busy.delete(lock); }
  return true;
}, 35);
