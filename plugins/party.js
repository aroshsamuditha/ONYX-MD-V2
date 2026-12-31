// Birthdays, activity ranks, shared costs and giveaways for groups.
import { askButtons } from '../lib/buttons.js';
import { local, showClock } from '../lib/clock.js';
import { cmd, listen } from '../lib/commands.js';
import { finishGiveaway, store } from '../lib/life.js';
import { tag } from '../lib/message.js';
import { UserError, parseDuration } from '../lib/util.js';

const G = { category: 'group', group: true, cooldown: 3 };
const admin = (c) => { if (!c.isAdmin && !c.isOwner) throw new UserError('මේක group admins ලට විතරයි.'); };
const go = (text, name, q = '') => ({ text, run: (x) => x.run(name, q) });
const MONTHS = ['ජනවාරි', 'පෙබරවාරි', 'මාර්තු', 'අප්‍රේල්', 'මැයි', 'ජූනි', 'ජූලි', 'අගෝස්තු', 'සැප්තැම්බර්', 'ඔක්තෝබර්', 'නොවැම්බර්', 'දෙසැම්බර්'];

cmd({ ...G, name: 'groupfun', alias: ['gfun'], react: '🎉', desc: 'Birthdays, rank, වියදම් බෙදීම, giveaway' }, (c) => { const p = c.config.prefix; return askButtons(c, {
  body: `🎉 *Group fun*\n\n🎂 *${p}birthday 05-14*\n🧾 *${p}split @a @b*\n🎁 *${p}giveaway 30m Reload 100*`, choices: [go('🎂 Birthdays', 'birthday'), go('🏅 Rank', 'rank'), go('🧾 වියදම් බෙදන්න', 'split'), go('🎁 Giveaway', 'giveaway')] }); });

// ---- Birthdays: only the day and month are kept
export function parseDay(text) {
  const x = String(text).match(/\b(\d{1,2})[-/.](\d{1,2})\b/); if (!x) return null;
  const [m, d] = [Number(x[1]), Number(x[2])]; const date = new Date(Date.UTC(2024, m - 1, d)); // a leap year, so 29 February is allowed
  return m >= 1 && m <= 12 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
}
const dayText = (day) => `${MONTHS[Number(day.slice(0, 2)) - 1]} ${Number(day.slice(3))}`;
cmd({ ...G, name: 'birthday', alias: ['bday', 'upandina'], react: '🎂', desc: 'උපන්දිනය දාන්න, ඒ දවසේ උදේ 7ට bot wish කරනවා', usage: 'birthday 05-14 (මාසය-දවස) | birthday del' }, (c) => {
  const all = store(c.db).birthdays; const mine = all[c.chat] || {}; const p = c.config.prefix;
  const jid = c.m.mentions[0]; if (jid) admin(c);
  const key = jid ? c.findMember(jid)?.phoneNumber?.split('@')[0] || jid : c.userId;
  if (/^(del|off|remove)$/i.test(c.args[0] || '')) { delete mine[key]; if (!Object.keys(mine).length) delete all[c.chat]; c.db.save(); return c.reply('🗑️ උපන්දිනය මැකුවා.'); }
  if (c.q && !/^@?\d+$/.test(c.q)) {
    const day = parseDay(c.q); if (!day) throw new UserError(`මාසය-දවස විදිහට දෙන්න. මැයි 14 නම්: ${p}birthday 05-14`);
    if (!mine[key] && Object.keys(mine).length >= 300) throw new UserError('List එක පිරිලා.');
    mine[key] = { day, jid: jid || c.sender, name: jid ? `+${key.split('@')[0]}` : c.name.slice(0, 30) }; all[c.chat] = mine; c.db.save();
    return c.reply(`🎂 හරි! *${dayText(day)}* උදේ 7ට මෙතන wish කරනවා.\n_දාගත්තේ මාසයයි දවසයි විතරයි._`);
  }
  const today = local().date.slice(5); const next = Object.values(mine).sort((a, b) => (a.day < today) - (b.day < today) || a.day.localeCompare(b.day)).slice(0, 15);
  return c.reply(`🎂 *ඊළඟ උපන්දින*\n\n${next.map((b) => `▫️ ${dayText(b.day)}: *${b.name}*${b.day === today ? ' 🎉 අද!' : ''}`).join('\n') || 'තාම කවුරුත් දාලා නෑ.'}\n\nඔයාගේ එක දාන්න: *${p}birthday 05-14* (මාසය-දවස)`);
});

// ---- Rank: only a number of messages is kept, never the messages
export const levelOf = (n) => Math.floor(Math.sqrt(n / 10));
const TITLE = ['🥚 අලුත් කෙනා', '🐣 පැටියා', '🗣️ කතාකාරයා', '🔥 Active', '⭐ Star', '👑 Legend'];
const titleOf = (level) => TITLE[Math.min(TITLE.length - 1, Math.floor(level / 3))];
const last = new Map();
listen((c) => {
  if (!c.isGroup || c.isCommand || !c.text) return;
  const g = c.db.group(c.chat); if (!g.rank) return;
  const key = `${c.m.me}|${c.chat}|${c.userId}`; const now = Date.now();
  if (now - (last.get(key) || 0) < 20_000) return; // a flood of short messages counts once
  if (last.size > 5000) last.clear();
  last.set(key, now);
  const xp = (g.xp ??= {}); const x = (xp[c.userId] ??= { n: 0 });
  const before = levelOf(x.n); Object.assign(x, { n: x.n + 1, name: c.name.slice(0, 30) });
  const ids = Object.keys(xp); if (ids.length > 500) { delete xp[ids.reduce((a, b) => (xp[a].n <= xp[b].n ? a : b))]; }
  c.db.save(); const level = levelOf(x.n);
  if (level > before && level % 3 === 0) c.send({ text: `🎉 ${tag(c.sender)} දැන් *Level ${level}* — ${titleOf(level)}!`, mentions: [c.sender] }).catch(() => {});
}, 20);
cmd({ ...G, name: 'rank', alias: ['level', 'topactive'], react: '🏅', desc: 'Group එකේ වැඩියෙන්ම active අය', usage: 'rank | rank on | rank off | rank reset' }, (c) => {
  const g = c.db.group(c.chat); const a = c.args[0]?.toLowerCase();
  if (['on', 'off', 'reset'].includes(a)) {
    admin(c); if (a === 'reset') g.xp = {}; else g.rank = a === 'on'; c.db.save();
    return c.reply(a === 'on' ? '🏅 Rank *on*. දැන් ඉඳන් messages ගණන් කරනවා. _තියාගන්නේ ගාණ විතරයි, messages නෙවෙයි._' : a === 'off' ? '🏅 Rank *off*.' : '🏅 හැමෝම බිංදුවෙන් පටන් ගන්නවා.');
  }
  if (!g.rank) return c.reply(`🏅 Rank *off*. Admin කෙනෙක් *${c.config.prefix}rank on* ගහන්න.`);
  const list = Object.entries(g.xp || {}).sort((x, y) => y[1].n - x[1].n); const at = list.findIndex(([id]) => id === c.userId);
  return c.reply(`🏅 *Top active*\n\n${list.slice(0, 10).map(([, x], i) => `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} *${x.name}* • Level ${levelOf(x.n)} • ${x.n}`).join('\n') || 'තාම කවුරුත් නෑ.'}${at >= 0 ? `\n\nඔයා: *#${at + 1}* ${titleOf(levelOf(list[at][1].n))} (ඊළඟ level එකට තව ${10 * (levelOf(list[at][1].n) + 1) ** 2 - list[at][1].n})` : ''}`);
});

// ---- Shared costs, counted in cents so nothing is lost by rounding
export function settle(members, items) {
  const net = Object.fromEntries(members.map((m) => [m, 0]));
  let total = 0; for (const { by, cents } of items) { net[by] += cents; total += cents; }
  // Rounded once, on the whole sum: a few people pay one cent more when it does not divide.
  const each = Math.floor(total / members.length); const extra = total - each * members.length;
  members.forEach((m, i) => { net[m] -= each + (i < extra ? 1 : 0); });
  const owes = members.filter((m) => net[m] < 0).map((m) => [m, -net[m]]).sort((a, b) => b[1] - a[1]); const gets = members.filter((m) => net[m] > 0).map((m) => [m, net[m]]).sort((a, b) => b[1] - a[1]);
  const out = [];
  for (let i = 0, j = 0; i < owes.length && j < gets.length;) { const x = Math.min(owes[i][1], gets[j][1]); out.push({ from: owes[i][0], to: gets[j][0], cents: x }); owes[i][1] -= x; gets[j][1] -= x; if (!owes[i][1]) i += 1; if (!gets[j][1]) j += 1; }
  return out;
}
const rs = (cents) => `රු. ${(cents / 100).toLocaleString('en', { maximumFractionDigits: 2 })}`;
cmd({ ...G, name: 'split', alias: ['wiyadam'], react: '🧾', desc: 'Trip එකක වියදම් බෙදලා, කවුද කාටද දෙන්න ඕන කියලා කියනවා', usage: 'split @a @b | split 4500 කෑම | split undo | split end' }, (c) => {
  const g = c.db.group(c.chat); const p = c.config.prefix; const a = c.args[0]?.toLowerCase();
  const canon = (jid) => c.findMember(jid)?.id || jid; const me = canon([...c.m.ids].find((id) => c.findMember(id)) || c.sender);
  const how = `වියදමක් දාන්න: *${p}split 4500 කෑම*\nවැරදුණොත්: *${p}split undo*\nඉවර කරන්න: *${p}split end*`;
  if (c.m.mentions.length) {
    if (g.split?.items.length) throw new UserError(`දැනටමත් එකක් තියෙනවා. මුලින් ${p}split end ගහන්න.`);
    const members = [...new Set([me, ...c.m.mentions.map(canon)])].slice(0, 30); if (members.length < 2) throw new UserError('අඩුම තව කෙනෙක්ව mention කරන්න.');
    g.split = { members, items: [], by: me }; c.db.save();
    return c.send({ text: `🧾 *වියදම් බෙදීම පටන් ගත්තා*\n👥 ${members.map(tag).join(' ')}\n\n${how}`, mentions: members }, { quoted: c.m.msg });
  }
  const s = g.split; if (!s) throw new UserError(`යාළුවන්ව mention කරලා පටන් ගන්න: ${p}split @නිමල් @කමල්`);
  if (!s.members.includes(me) && !c.isAdmin && !c.isOwner) throw new UserError('ඔයා මේ list එකේ නෑ.');
  const money = c.q.match(/^(?:rs\.?|රු\.?)?\s*([\d,]+(?:\.\d{1,2})?)\s*([\s\S]*)$/i);
  if (money) {
    const cents = Math.round(Number(money[1].replace(/,/g, '')) * 100); if (!(cents > 0) || cents > 1e10) throw new UserError('ගාණ හරියට දෙන්න.');
    if (!s.members.includes(me)) throw new UserError('ඔයා මේ list එකේ නෑ.'); if (s.items.length >= 100) throw new UserError('වියදම් 100ක් විතරයි.');
    s.items.push({ by: me, cents, what: money[2].trim().slice(0, 40) || 'වියදමක්' }); c.db.save();
    return c.reply(`✅ ${rs(cents)} • ${s.items.at(-1).what}\nඑක්කෙනෙකුට: *${rs(cents / s.members.length)}*\n\nගණන බලන්න: *${p}split*`);
  }
  if (a === 'undo') { const i = s.items.findLastIndex((x) => x.by === me); if (i < 0) throw new UserError('ඔයා දාපු එකක් නෑ.'); const [x] = s.items.splice(i, 1); c.db.save(); return c.reply(`↩️ අයින් කළා: ${rs(x.cents)} • ${x.what}`); }
  if (a === 'end' && s.by !== me) admin(c);
  const total = s.items.reduce((n, x) => n + x.cents, 0); const pay = settle(s.members, s.items);
  const text = `🧾 *මුළු වියදම: ${rs(total)}*\n\n${s.items.slice(-15).map((x) => `▫️ ${rs(x.cents)} • ${x.what} (${tag(x.by)})`).join('\n') || 'තාම වියදම් නෑ.'}${pay.length ? `\n\n💸 *දෙන්න ඕන විදිහ*\n${pay.map((x) => `${tag(x.from)} ➜ ${tag(x.to)}: *${rs(x.cents)}*`).join('\n')}` : ''}\n\n${a === 'end' ? '✅ ඉවරයි.' : how}`;
  if (a === 'end') { delete g.split; c.db.save(); }
  return c.send({ text, mentions: s.members }, { quoted: c.m.msg });
});

// ---- Giveaways
const DAY = 864e5;
cmd({ ...G, name: 'giveaway', alias: ['raffle'], react: '🎁', desc: 'Poll එකෙන් එකතු වෙන අයගෙන් ජයග්‍රාහකයෙක් තෝරනවා', usage: 'giveaway 30m Reload 100 | giveaway 1h 3x T-shirt | giveaway end' }, async (c) => {
  const life = store(c.db); const now = life.giveaways[c.chat]; const p = c.config.prefix; const a = c.args[0]?.toLowerCase();
  const join = (x) => { const g = store(x.db).giveaways[x.chat]; if (!g) return x.reply('🎁 ඒ giveaway එක ඉවරයි.'); if (g.people[x.userId]) return x.react('✅'); g.people[x.userId] = x.sender; x.db.save(); return x.reply(`🎟️ *${x.name}* එකතු වුණා! දැන් ${Object.keys(g.people).length} දෙනෙක්.`); };
  if (a === 'join') { if (!now) throw new UserError('දැන් giveaway එකක් නෑ.'); return join(c); }
  if (a === 'end' || a === 'cancel') { admin(c); if (!now) throw new UserError('දැන් giveaway එකක් නෑ.'); if (a === 'end') return finishGiveaway({ db: c.db, sock: c.sock, chat: c.chat }); delete life.giveaways[c.chat]; c.db.save(); return c.reply('🛑 Giveaway එක cancel කළා.'); }
  if (now) { const t = local(now.at); return c.reply(`🎁 *${now.prize}*\n👥 ${Object.keys(now.people).length} දෙනෙක්\n⏰ ඉවර වෙන්නේ ${t.date} ${showClock(t.h, t.m)}\n\nඑකතු වෙන්න: *${p}giveaway join*\nදැන්ම අදින්න: *${p}giveaway end*`); }
  admin(c); const ms = parseDuration(c.args[0]); const [, many, prize] = c.args.slice(1).join(' ').match(/^(?:(\d{1,2})x\s+)?([\s\S]+)$/i) || [];
  if (!ms || !prize) throw new UserError(`වෙලාවයි තෑග්ගයි දෙන්න. උදා: ${p}giveaway 30m Reload 100`);
  if (ms < 60_000 || ms > 7 * DAY) throw new UserError('විනාඩි 1ත් දවස් 7ත් අතර වෙලාවක් දෙන්න.');
  const g = { prize: prize.slice(0, 200), winners: Math.min(20, Math.max(1, Number(many) || 1)), at: Date.now() + ms, people: {} }; life.giveaways[c.chat] = g; c.db.save(); const t = local(g.at);
  return askButtons(c, { open: true, ttl: ms, body: `🎁 *GIVEAWAY!*\n\n🏆 *${g.prize}*\n👤 ජයග්‍රාහකයෝ: ${g.winners}\n⏰ ${t.date} ${showClock(t.h, t.m)}\n\n_Poll එක වැඩ නැත්නම්: ${p}giveaway join_`, choices: [{ text: '🎟️ මාත් ඉන්නවා!', run: join }, { text: '👀 කී දෙනෙක් ඉන්නවද?', run: (x) => { const k = store(x.db).giveaways[x.chat]; return x.reply(k ? `👥 ${Object.keys(k.people).length} දෙනෙක්` : 'ඉවරයි.'); } }] });
});
