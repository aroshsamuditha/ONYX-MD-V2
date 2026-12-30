import { randomBytes } from 'node:crypto';
import { askButtons } from '../lib/buttons.js';
import { local, nextTime, parseClock, showClock } from '../lib/clock.js';
import { cmd } from '../lib/commands.js';
import { list } from '../lib/schedule.js';
import { UserError } from '../lib/util.js';

const DAYS = ['ඉරිදා', 'සඳුදා', 'අඟහරුවාදා', 'බදාදා', 'බ්‍රහස්පතින්දා', 'සිකුරාදා', 'සෙනසුරාදා'];
const repeatText = (s) => ({ once: 'එක පාරක්', daily: 'හැමදාම', weekdays: 'සඳුදා-සිකුරාදා', weekly: `හැම ${DAYS[s.days?.[0]]}ම` })[s.repeat];
const when = (t) => { const x = local(t); return `${x.date} ${showClock(x.h, x.m)}`; };
const allow = (c) => { if (c.isGroup ? !c.isAdmin && !c.isOwner : !c.isOwner) throw new UserError(c.isGroup ? 'මේක group admins ලට විතරයි.' : 'Inbox එකේ මේක owner ට විතරයි. තමන්ට මතක් කරන්න .remind පාවිච්චි කරන්න.'); };

cmd({ name: 'schedule', alias: ['sch'], react: '🗓️', category: 'group', desc: 'වෙලාවකට ඉබේ message යවන්න: එක පාරක්, හැමදාම, සතියකට සැරයක්', usage: 'schedule 8am සුබ උදෑසනක්' }, (c) => {
  allow(c); const p = c.config.prefix; const mine = () => list(c.db).filter((s) => s.chat === c.chat);
  if (!c.q) {
    const all = mine(); const how = `දාන්න: *${p}schedule 8am සුබ උදෑසනක්*\n_වෙලාව: 8am, 6:30pm, 18:30_`;
    if (!all.length) return c.reply(`🗓️ Scheduled messages නෑ.\n\n${how}`);
    return askButtons(c, { body: `🗓️ *Scheduled messages*\n\n${all.map((s, i) => `*${i + 1}.* ${showClock(s.h, s.m)} • ${repeatText(s)}\n     ${s.text.slice(0, 80)}`).join('\n')}\n\n${how}\n\n_මකන්න ඕන එක තෝරන්න:_`, choices: all.slice(0, 10).map((s, i) => ({ text: `🗑️ ${i + 1} මකන්න`, run: (x) => { allow(x); x.db.data.schedules = list(x.db).filter((k) => k.id !== s.id); x.db.save(); return x.reply('✅ මැකුවා.'); } })) });
  }
  const t = parseClock(c.q); const text = t?.rest || c.m.quoted?.text;
  if (!t) throw new UserError(`වෙලාව තේරුණේ නෑ. උදා: ${p}schedule 8am සුබ උදෑසනක්`);
  if (!text) throw new UserError('Message එකත් දෙන්න.');
  if (mine().length >= 10) throw new UserError('මේ chat එකේ 10ක් තියෙනවා. එකක් මකන්න.');
  const first = nextTime(t.h, t.m); const { day } = local(first);
  const add = (repeat, days = null) => (x) => {
    allow(x); if (mine().length >= 10) throw new UserError('මේ chat එකේ 10ක් තියෙනවා.');
    const s = { id: randomBytes(4).toString('hex'), chat: x.chat, text: text.slice(0, 3000), h: t.h, m: t.m, repeat, days, at: nextTime(t.h, t.m, days) };
    list(x.db).push(s); x.db.save();
    return x.reply(`✅ *${repeatText(s)}* ${showClock(s.h, s.m)}\nඊළඟට: ${when(s.at)}\n\nබලන්න / මකන්න: *${p}schedule*`);
  };
  return askButtons(c, { body: `🗓️ *${showClock(t.h, t.m)}*\n\n${text.slice(0, 500)}\n\nකොච්චර කාලෙකට සැරයක්ද?`, choices: [
    { text: '1️⃣ එක පාරක්', run: add('once') }, { text: '📅 හැමදාම', run: add('daily') },
    { text: '💼 සඳුදා-සිකුරාදා', run: add('weekdays', [1, 2, 3, 4, 5]) }, { text: `🔁 හැම ${DAYS[day]}ම`, run: add('weekly', [day]) },
  ] });
});
