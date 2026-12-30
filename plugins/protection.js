import { listen } from '../lib/commands.js';
import { tag } from '../lib/message.js';

const LINK = /(?:chat\.whatsapp\.com|whatsapp\.com\/channel|t\.me|telegram\.me|discord\.gg|discord\.com\/invite)\/\S+/i;
const BAD = ['හුත්', 'පකයා', 'පොන්නයා', 'වේසි', 'huththa', 'huththi', 'pakaya', 'ponnaya', 'wesi', 'gandu', 'madarchod', 'behenchod', 'bhosdike', 'chutiya', 'fucker'];
const recent = new Map();

export const hasLink = (text) => LINK.test(text);
/** Latin words must match whole words, so "wesi" does not catch "wesidi". */
export function hasBadWord(text, extra = []) {
  const lower = text.toLowerCase();
  const words = new Set(lower.split(/[^\p{L}\p{M}\p{N}\u200d]+/u));
  return [...BAD, ...extra].some((w) => (/^[a-z0-9]+$/.test(w) ? words.has(w) : lower.includes(w)));
}

export async function warn(c, jid, reason) {
  const g = c.db.group(c.chat);
  const n = (g.warns[jid] || 0) + 1;
  g.warns = { ...g.warns, [jid]: n };
  if (n >= 3) {
    delete g.warns[jid]; c.db.save();
    await c.send({ text: `🚫 ${tag(jid)} warnings 3ක් නිසා අයින් කළා.\n📝 ${reason}`, mentions: [jid] });
    await c.sock.groupParticipantsUpdate(c.chat, [jid], 'remove');
    return;
  }
  c.db.save();
  await c.send({ text: `⚠️ ${tag(jid)} Warning ${n}/3\n📝 ${reason}`, mentions: [jid] });
}

listen((c) => { c.warn = (jid, reason) => warn(c, jid, reason); }, 0);

listen(async (c) => {
  if (!c.isGroup || !c.isBotAdmin || c.isAdmin || c.isOwner) return;
  const g = c.db.data.groups[c.chat];
  if (!g) return;
  const remove = () => c.send({ delete: c.m.key }).catch(() => {});

  if (g.antilink !== 'off' && hasLink(c.text)) {
    await remove();
    if (g.antilink === 'warn') await c.warn(c.sender, 'Links දාන්න තහනම්');
    else if (g.antilink === 'kick') await c.sock.groupParticipantsUpdate(c.chat, [c.sender], 'remove');
    else await c.send({ text: `🔗 ${tag(c.sender)} මේ group එකට links දාන්න බෑ.`, mentions: [c.sender] });
    return true;
  }
  if (g.antibad && hasBadWord(c.text, g.badWords)) { await remove(); await c.warn(c.sender, 'නරක වචන'); return true; }
  if (g.antispam) {
    const key = `${c.m.me}|${c.chat}|${c.sender}`; const now = Date.now();
    const times = (recent.get(key) || []).filter((t) => now - t < 8000); times.push(now); recent.set(key, times);
    if (recent.size > 2000) for (const [k, v] of recent) if (now - v.at(-1) > 8000) recent.delete(k);
    if (times.length >= 7) { recent.delete(key); await remove(); await c.warn(c.sender, 'Spam'); return true; }
  }
}, 5);
