import { askButtons } from '../lib/buttons.js';
import { cmd } from '../lib/commands.js';
import { tag } from '../lib/message.js';
import { UserError, sleep } from '../lib/util.js';

/** People named by mention, reply or number. */
function targets(c, { numbers = false } = {}) {
  const list = [...c.m.mentions];
  if (c.m.quoted) list.push(c.m.quoted.sender);
  if (numbers || !list.length) for (const n of c.q.match(/\+?\d[\d ]{7,17}\d/g) || []) list.push(`${n.replace(/\D/g, '').replace(/^0(?=\d{9}$)/, '94')}@s.whatsapp.net`);
  const mine = [c.m.me, c.m.meLid];
  const out = [...new Set(list)].filter((j) => !mine.includes(j));
  if (!out.length) throw new UserError('කෙනෙක්ව mention කරන්න, නැත්නම් එයාගේ message එකකට reply කරන්න.');
  return out;
}
const G = { category: 'group', group: true, admin: true, botAdmin: true };

function change(name, alias, action, react, desc, done) {
  cmd({ ...G, name, alias, react, desc, usage: `${name} @කෙනා` }, async (c) => {
    let list = targets(c);
    if (action !== 'promote') list = list.filter((j) => c.findMember(j)?.admin !== 'superadmin');
    if (action === 'remove') list = list.filter((j) => !c.findMember(j)?.admin);
    if (!list.length) throw new UserError('Admin කෙනෙක්ට මේක කරන්න බෑ.');
    const res = await c.sock.groupParticipantsUpdate(c.chat, list, action);
    const ok = res.filter((r) => String(r.status) === '200').length;
    if (!ok) throw new UserError('WhatsApp එක ඒක කරන්න දුන්නේ නෑ.');
    return c.reply(`${react} ${list.map(tag).join(' ')} ${done}`, { mentions: list });
  });
}
change('kick', ['remove'], 'remove', '🦿', 'Member කෙනෙක් අයින් කරන්න', 'අයින් කළා.');
change('promote', [], 'promote', '⬆️', 'Admin කෙනෙක් කරන්න', 'දැන් admin.');
change('demote', [], 'demote', '⬇️', 'Admin එකෙන් අයින් කරන්න', 'දැන් admin නෙවෙයි.');

cmd({ ...G, name: 'add', react: '➕', cooldown: 15, desc: 'Member කෙනෙක් add කරන්න', usage: 'add 94771234567' }, async (c) => {
  const [jid] = targets(c, { numbers: true });
  const [r] = await c.sock.groupParticipantsUpdate(c.chat, [jid], 'add');
  const status = String(r?.status);
  if (status === '200') return c.reply(`➕ ${tag(jid)} add කළා.`, { mentions: [jid] });
  throw new UserError({ 403: 'එයාගේ privacy settings නිසා add කරන්න බෑ. Group link එක යවන්න.', 408: 'එයා ළඟදි group එකෙන් ගිහින්.', 409: 'එයා දැනටමත් group එකේ ඉන්නවා.' }[status] || 'Add කරන්න බැරි වුණා.');
});
cmd({ ...G, name: 'mute', alias: ['close'], react: '🔒', desc: 'Admins ලට විතරක් message කරන්න' }, async (c) => { await c.sock.groupSettingUpdate(c.chat, 'announcement'); return c.reply('🔒 Group එක වැහුවා. දැන් admins ලට විතරයි.'); });
cmd({ ...G, name: 'unmute', alias: ['open'], react: '🔓', desc: 'හැමෝටම message කරන්න' }, async (c) => { await c.sock.groupSettingUpdate(c.chat, 'not_announcement'); return c.reply('🔓 Group එක ඇරියා.'); });
cmd({ ...G, name: 'setname', desc: 'Group නම මාරු කරන්න', usage: 'setname <නම>' }, async (c) => {
  if (!c.q || c.q.length > 100) throw new UserError('අකුරු 100ට අඩු නමක් දෙන්න.');
  await c.sock.groupUpdateSubject(c.chat, c.q); return c.reply('✅ නම මාරු කළා.');
});
cmd({ ...G, name: 'setdesc', desc: 'Group description එක මාරු කරන්න', usage: 'setdesc <විස්තරය>' }, async (c) => {
  if (!c.q) throw new UserError('Description එක දෙන්න.');
  await c.sock.groupUpdateDescription(c.chat, c.q); return c.reply('✅ Description එක මාරු කළා.');
});
cmd({ ...G, name: 'grouplink', alias: ['invite'], desc: 'Group invite link එක' }, async (c) => c.reply(`🔗 https://chat.whatsapp.com/${await c.sock.groupInviteCode(c.chat)}`));
cmd({ ...G, name: 'revoke', alias: ['resetlink'], desc: 'පරණ invite link එක අවලංගු කරන්න' }, async (c) => { await c.sock.groupRevokeInvite(c.chat); return c.reply('✅ පරණ link එක දැන් වැඩ කරන්නේ නෑ.'); });
cmd({ ...G, name: 'del', alias: ['delete'], desc: 'Message එකක් delete කරන්න (reply)', usage: 'del (message එකකට reply)' }, async (c) => {
  if (!c.m.quoted) throw new UserError('Delete කරන්න ඕන message එකට reply කරන්න.');
  await c.send({ delete: c.m.quoted.key });
});

cmd({ ...G, botAdmin: false, name: 'tagall', alias: ['everyone', 'mentionall'], react: '📢', cooldown: 60, desc: 'හැමෝම tag කරන්න', usage: 'tagall <message>' }, (c) => {
  const ids = c.meta.participants.map((p) => p.id);
  return c.send({ text: `📢 *${c.q || c.meta.subject}*\n\n${ids.map((j) => `▫️ ${tag(j)}`).join('\n')}`, mentions: ids }, { quoted: c.m.msg });
});
cmd({ ...G, botAdmin: false, name: 'hidetag', alias: ['h', 'notify'], react: '📣', cooldown: 60, desc: 'නම් පෙන්නන්නේ නැතුව හැමෝටම දැනුම් දෙන්න', usage: 'hidetag <message>' }, (c) => {
  const text = c.q || c.m.quoted?.text;
  if (!text) throw new UserError('Message එකක් දෙන්න.');
  return c.send({ text, mentions: c.meta.participants.map((p) => p.id) });
});
cmd({ category: 'group', group: true, name: 'ginfo', alias: ['groupinfo'], react: 'ℹ️', desc: 'Group විස්තර' }, async (c) => {
  const { meta } = c; const admins = meta.participants.filter((p) => p.admin); const g = c.db.group(c.chat);
  const text = `ℹ️ *${meta.subject}*\n\n👥 Members: ${meta.participants.length}\n🛡️ Admins: ${admins.length}\n📅 ${meta.creation ? new Date(meta.creation * 1000).toISOString().slice(0, 10) : '-'}\n\n🔗 Antilink: ${g.antilink}\n🤬 Antibad: ${g.antibad ? 'on' : 'off'}\n🌊 Antispam: ${g.antispam ? 'on' : 'off'}\n👋 Welcome: ${g.welcome ? 'on' : 'off'}\n\n${meta.desc || ''}`;
  const url = await c.sock.profilePictureUrl(c.chat, 'image').catch(() => null);
  return url ? c.send({ image: { url }, caption: text }, { quoted: c.m.msg }) : c.reply(text);
});
cmd({ category: 'group', group: true, name: 'admins', alias: ['listadmins'], desc: 'Admins ලා', cooldown: 60 }, (c) => {
  const ids = c.meta.participants.filter((p) => p.admin).map((p) => p.id);
  return c.reply(`🛡️ *Admins*\n${ids.map((j) => `▫️ ${tag(j)}`).join('\n')}`, { mentions: ids });
});
cmd({ category: 'group', name: 'poll', react: '📊', desc: 'Poll එකක් හදන්න', usage: 'poll ප්‍රශ්නය | උත්තරය 1 | උත්තරය 2' }, (c) => {
  const [name, ...values] = c.q.split('|').map((s) => s.trim()).filter(Boolean);
  if (values.length < 2 || values.length > 12 || new Set(values).size !== values.length) throw new UserError('උදා: poll යමුද? | ඔව් | නෑ  (වෙනස් උත්තර 2ත් 12ත් අතර)');
  return c.send({ poll: { name, values, selectableCount: 1 } });
});

// ── on/off switches
const toggles = [
  ['welcome', 'අලුත් members ලව පිළිගන්න'], ['goodbye', 'යන අයට message එකක්'],
  ['antibad', 'නරක වචන delete කරන්න', true], ['antispam', 'එක දිගට message ගහන අයව නවත්තන්න', true],
  ['updates', 'Owner ගේ broadcast මේ group එකට ගන්න'],
];
for (const [name, desc, needsAdmin] of toggles) {
  cmd({ ...G, botAdmin: Boolean(needsAdmin), name, alias: name === 'antibad' ? ['antibadword'] : [], desc, usage: `${name} on | off${['welcome', 'goodbye'].includes(name) ? ` | ${name} set <text>` : ''}` }, (c) => {
    const g = c.db.group(c.chat); const [v, ...rest] = c.args;
    if (v === 'set' && ['welcome', 'goodbye'].includes(name)) { g[`${name}Text`] = c.q.slice(3).trim().slice(0, 1000); g[name] = true; }
    else if (v === 'on' || v === 'off') g[name] = v === 'on';
    else if (name === 'antibad' && ['add', 'del'].includes(v) && rest.length) {
      const word = rest.join(' ').toLowerCase();
      g.badWords = g.badWords.filter((w) => w !== word); if (v === 'add') g.badWords.push(word);
    } else return c.reply(`*${name}*: ${g[name] ? 'on ✅' : 'off ❌'}\n${c.config.prefix}${name} on | off${name === 'antibad' ? ` | add <වචනය> | del <වචනය>` : ''}${['welcome', 'goodbye'].includes(name) ? `\n${c.config.prefix}${name} set හායි {user}, {group} එකට සාදරයෙන්! ({count})` : ''}`);
    c.db.save();
    return c.reply(`✅ *${name}*: ${g[name] ? 'on' : 'off'}`);
  });
}
cmd({ ...G, name: 'antilink', desc: 'Links නවත්තන්න: off / delete / warn / kick', usage: 'antilink delete' }, (c) => {
  const g = c.db.group(c.chat); let [v] = c.args; if (v === 'on') v = 'delete';
  if (!['off', 'delete', 'warn', 'kick'].includes(v)) return c.reply(`🔗 Antilink: *${g.antilink}*\n${c.config.prefix}antilink off | delete | warn | kick`);
  g.antilink = v; c.db.save(); return c.reply(`✅ Antilink: *${v}*`);
});

// ── warnings
cmd({ ...G, name: 'warn', react: '⚠️', desc: 'Warning එකක් දෙන්න. 3ක් වුණාම අයින් වෙනවා', usage: 'warn @කෙනා <හේතුව>' }, async (c) => {
  const [jid] = targets(c);
  if (c.findMember(jid)?.admin) throw new UserError('Admin කෙනෙක්ට warn කරන්න බෑ.');
  await c.warn(jid, c.q.replace(/@\d+/g, '').trim() || 'group rules කැඩුවා');
});
cmd({ ...G, botAdmin: false, name: 'unwarn', alias: ['resetwarn'], desc: 'Warnings අයින් කරන්න', usage: 'unwarn @කෙනා' }, (c) => {
  const [jid] = targets(c); delete c.db.group(c.chat).warns[jid]; c.db.save(); return c.reply(`✅ ${tag(jid)} ගේ warnings අයින් කළා.`, { mentions: [jid] });
});
cmd({ category: 'group', group: true, name: 'warnings', desc: 'Warnings list එක' }, (c) => {
  const list = Object.entries(c.db.group(c.chat).warns);
  return c.reply(list.length ? `⚠️ *Warnings*\n${list.map(([j, n]) => `▫️ ${tag(j)}: ${n}/3`).join('\n')}` : '✅ කාටවත් warnings නෑ.', { mentions: list.map(([j]) => j) });
});

// ── saved notes
cmd({ category: 'group', group: true, admin: true, name: 'save', desc: 'Note එකක් save කරන්න', usage: 'save rules <text>' }, (c) => {
  const g = c.db.group(c.chat); const [name, ...rest] = c.args; const text = rest.join(' ') ? c.q.slice(name.length).trim() : c.m.quoted?.text;
  if (!name || !text) throw new UserError('උදා: save rules Links දාන්න එපා');
  if (Object.keys(g.notes).length >= 50) throw new UserError('Notes 50ක් තියෙනවා. එකක් අයින් කරන්න.');
  g.notes = { ...g.notes, [name.toLowerCase()]: text.slice(0, 3000) }; c.db.save(); return c.reply(`✅ Save කළා. ${c.config.prefix}note ${name}`);
});
cmd({ category: 'group', group: true, name: 'note', alias: ['notes'], desc: 'Group එකේ save කරපු notes', usage: 'note | note rules | save rules <text>' }, (c) => {
  const { notes } = c.db.group(c.chat); const name = c.args[0]?.toLowerCase();
  const all = Object.keys(notes);
  if (!name) {
    const how = `Save කරන්න: *${c.config.prefix}save rules <text>*\nමකන්න: *${c.config.prefix}delnote rules*`;
    if (!all.length) return c.reply(`📒 Notes නෑ.\n\n${how}`);
    return askButtons(c, { body: `📒 *Notes* (${all.length})${all.length > 10 ? `\n${all.map((n) => `▫️ ${n}`).join('\n')}` : ''}\n\n${how}`, choices: all.slice(0, 10).map((n) => ({ text: n.slice(0, 20), run: (x) => x.run('note', n) })) });
  }
  if (!Object.hasOwn(notes, name)) throw new UserError('එහෙම note එකක් නෑ.');
  return c.reply(notes[name]);
});
cmd({ category: 'group', group: true, admin: true, name: 'delnote', desc: 'Note එකක් අයින් කරන්න', usage: 'delnote rules' }, (c) => { delete c.db.group(c.chat).notes[c.args[0]?.toLowerCase()]; c.db.save(); return c.reply('✅ අයින් කළා.'); });

cmd({ category: 'group', group: true, owner: true, name: 'leave', alias: ['left', 'exit'], desc: 'Bot group එකෙන් යන්න' }, async (c) => { await c.reply('👋 ගිහින් එන්නම්.'); await sleep(1000); await c.sock.groupLeave(c.chat); });
