// Shows a deleted text again in the same group. Everyone is told when it starts, and only later messages count.
import { extractMessageContent, getContentType, jidNormalizedUser } from '@whiskeysockets/baileys';
import { cmd, listen } from '../lib/commands.js';
import { tag } from '../lib/message.js';

const KIND = { imageMessage: '🖼️ Photo එකක්', videoMessage: '🎬 Video එකක්', audioMessage: '🎵 Audio එකක්', stickerMessage: '🏷️ Sticker එකක්', documentMessage: '📄 File එකක්' };

cmd({ name: 'deletelog', group: true, admin: true, react: '🗑️', category: 'group', desc: 'Group එකේ මකන messages ආයෙ පෙන්නන්න (හැමෝටම දැනුම් දීලා)', usage: 'deletelog on | off' }, (c) => {
  const g = c.db.group(c.chat); const want = c.args[0]?.toLowerCase();
  if (!['on', 'off'].includes(want)) return c.reply(`🗑️ Delete log: *${g.deleteLog ? 'on ✅' : 'off ❌'}*\n${c.config.prefix}deletelog on | off`);
  g.deleteLog = want === 'on' ? Date.now() : 0; c.db.save();
  return c.send({ text: want === 'on'
    ? '📢 *Delete log on*\n\nමේ group එකේ දැන් ඉඳන් කවුරුහරි තමන්ගේ message එකක් "delete for everyone" කළොත්, ඒකේ අකුරු ටික bot එක ආයෙ මෙතන දානවා. Photos, videos, voice, view once දාන්නේ නෑ.'
    : '📢 *Delete log off.* මකන messages ආයෙ පෙන්නන්නේ නෑ.' });
});

listen(async (c) => {
  if (!c.isGroup || c.m.type !== 'protocolMessage' || Number(c.m.node.type || 0) !== 0 || !c.m.node.key?.id) return;
  const since = c.db.group(c.chat).deleteLog;
  const old = since && c.state.messages.get(c.m.node.key.id);
  if (!old || old.key.fromMe || old.key.remoteJid !== c.chat || Number(old.messageTimestamp) * 1000 < since) return true;
  // An admin (or this bot) removing somebody else's message is moderation, so it stays removed.
  const author = jidNormalizedUser(old.key.participant);
  if (!c.m.ids.has(author) && !c.m.ids.has(jidNormalizedUser(old.key.participantAlt || ''))) return true;
  const content = extractMessageContent(old.message) || {}; const type = getContentType(content); const node = content[type] || {};
  if (/viewOnce/i.test(JSON.stringify(Object.keys(old.message))) || node.viewOnce) return true;
  const text = content.conversation || node.text || node.caption || '';
  if (!text && !KIND[type]) return true;
  await c.send({ text: `🗑️ ${tag(author)} message එකක් මැකුවා${KIND[type] ? ` (${KIND[type]})` : ''}${text ? `:\n\n${text.slice(0, 1500)}` : '.'}\n\n_Delete log on_`, mentions: [author] });
  return true;
}, 8);
