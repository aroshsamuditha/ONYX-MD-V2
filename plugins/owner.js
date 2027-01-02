import fs from 'node:fs';
import { cmd } from '../lib/commands.js';
import { phoneOf } from '../lib/message.js';
import { addresses } from '../lib/web.js';
import { report, selftest } from '../lib/selftest.js';
import { UserError, sleep } from '../lib/util.js';
import { replies, saveReplies } from '../lib/replies.js';

const O = { category: 'owner', owner: true, cooldown: 0 };
cmd({ ...O, name: 'mode', desc: 'public / private / groups / inbox', usage: 'mode private' }, (c) => {
  if (!['public', 'private', 'groups', 'inbox'].includes(c.args[0])) return c.reply(`⚙️ Mode: *${c.mode}*\n${c.config.prefix}mode public | private | groups | inbox`);
  c.db.data.settings.mode = c.args[0]; c.db.save(); return c.reply(`✅ Mode: *${c.args[0]}*`);
});
cmd({ ...O, name: 'web', react: '🌐', desc: 'Settings web page එකේ link එක' }, (c) => {
  const list = addresses(c.config.port);
  if (!list.length) throw new UserError(`Bot PC එකේ browser එකෙන් මේක open කරන්න: http://localhost:${c.config.port}`);
  const home = list[0].startsWith('http:');
  return c.reply(`🌐 *ONYX settings page*\n\n${list.slice(0, 3).join('\n')}\n\nNumber එක දුන්නම WhatsApp එකට code එකක් එනවා.${home ? '\n\n📶 Phone එකයි bot PC එකයි එකම Wi-Fi එකේ තියෙන්න ඕන.' : ''}`);
});
cmd({ ...O, name: 'check', alias: ['checkall', 'selftest'], react: '🩺', cooldown: 60, desc: 'Downloads, news, AI ඔක්කොම වැඩද කියලා check කරන්න' }, async (c) => c.reply(report(await selftest({ onDone: (j, n, all) => c.loader?.step(`🩺 Check කරනවා ${n}/${all}`) }))));
async function person(c) {
  const jid = c.m.mentions[0] || c.m.quoted?.sender || (c.q.replace(/\D/g, '').length > 7 ? `${c.q.replace(/\D/g, '')}@s.whatsapp.net` : !c.isGroup ? c.chat : null);
  if (!jid) throw new UserError('කෙනෙක්ව mention කරන්න, reply කරන්න, නැත්නම් number එක දෙන්න.');
  if ([c.m.me, c.m.meLid].includes(jid)) throw new UserError('ඒ මම 😅');
  const member = c.findMember(jid);
  const pn = jid.endsWith('@lid') ? member?.phoneNumber || await c.sock.signalRepository?.lidMapping?.getPNForLID(jid).catch(() => null) : jid;
  return { jid, id: phoneOf(new Set([pn?.replace(/:\d+@/, '@')].filter(Boolean))) || jid };
}
cmd({ ...O, name: 'ban', desc: 'කෙනෙක්ට bot පාවිච්චි කරන්න බැරි කරන්න', usage: 'ban @කෙනා' }, async (c) => { const p = await person(c); c.db.user(p.id).banned = true; c.db.save(); return c.reply('🚫 Ban කළා.'); });
cmd({ ...O, name: 'unban', desc: 'Ban එක අයින් කරන්න', usage: 'unban @කෙනා' }, async (c) => { const p = await person(c); delete c.db.user(p.id).banned; c.db.save(); return c.reply('✅ Ban එක අයින් කළා.'); });
cmd({ ...O, name: 'block', desc: 'WhatsApp එකෙන් block කරන්න', usage: 'block @කෙනා' }, async (c) => { await c.sock.updateBlockStatus((await person(c)).jid, 'block'); return c.reply('⛔ Block කළා.'); });
cmd({ ...O, name: 'unblock', desc: 'Unblock කරන්න', usage: 'unblock @කෙනා' }, async (c) => { await c.sock.updateBlockStatus((await person(c)).jid, 'unblock'); return c.reply('✅ Unblock කළා.'); });

cmd({ ...O, name: 'broadcast', alias: ['bc'], cooldown: 300, desc: '"updates on" කරපු groups වලට message එකක්', usage: 'broadcast <message>' }, async (c) => {
  if (!c.q) throw new UserError('Message එක දෙන්න.');
  const joined = await c.sock.groupFetchAllParticipating();
  const list = Object.keys(joined).filter((id) => c.db.data.groups[id]?.updates);
  if (!list.length) throw new UserError(`කිසිම group එකක updates on කරලා නෑ. Group admin කෙනෙක් ${c.config.prefix}updates on කරන්න ඕන.`);
  let ok = 0;
  for (const id of list) { try { await c.sock.sendMessage(id, { text: `📢 ${c.q}\n\n${c.config.footer}` }); ok += 1; } catch { /* group may be closed */ } await sleep(3000 + Math.random() * 3000); }
  return c.reply(`📢 Groups ${ok}/${list.length} කට යැව්වා.`);
});

cmd({ ...O, host: true, name: 'setreply', desc: 'Auto reply එකක් දාන්න', usage: 'setreply hi | හායි!' }, (c) => {
  const [word, ...rest] = c.q.split('|'); const text = rest.join('|').trim();
  if (!word?.trim() || !text) throw new UserError('උදා: setreply hi | හායි!');
  const key = word.trim().toLowerCase(); replies.set(key, { ...replies.get(key), text }); saveReplies(); return c.reply(`✅ "${key}" save කළා.`);
});
cmd({ ...O, host: true, name: 'delreply', desc: 'Auto reply එකක් අයින් කරන්න', usage: 'delreply hi' }, (c) => { const ok = replies.delete(c.q.toLowerCase()); if (ok) saveReplies(); return c.reply(ok ? '✅ අයින් කළා.' : 'එහෙම එකක් නෑ.'); });
cmd({ ...O, name: 'replies', desc: 'Auto replies list එක' }, (c) => c.reply(`💬 *Auto replies*\n${[...replies.keys()].join(', ') || '-'}`));
cmd({ ...O, name: 'backup', desc: 'Settings backup file එක (ඔයාගේ inbox එකට)' }, async (c) => {
  c.db.flush();
  await c.sock.sendMessage(c.m.me, { document: fs.readFileSync(c.db.file), mimetype: 'application/json', fileName: 'onyx-backup.json' }); return c.reply('💾 Bot number එකේ තමන්ගේ chat එකට යැව්වා.');
});
cmd({ ...O, host: true, name: 'restart', react: '🔄', desc: 'Bot restart කරන්න' }, async (c) => { await c.reply('🔄 Restart වෙනවා...'); c.db.flush(); await sleep(1500); process.exit(1); });
