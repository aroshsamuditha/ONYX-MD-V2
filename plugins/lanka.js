import { askButtons } from '../lib/buttons.js';
import { local, nextTime, parseClock, showClock } from '../lib/clock.js';
import { cmd } from '../lib/commands.js';
import * as lanka from '../lib/lanka.js';
import { buildToday, store } from '../lib/life.js';
import { UserError } from '../lib/util.js';

/** Things that make the bot write by itself: group admins in a group, the owner in an inbox. */
export const mayAutomate = (c) => { if (c.isGroup ? !c.isAdmin && !c.isOwner : !c.isOwner) throw new UserError(c.isGroup ? 'මේක on/off කරන්න group admins ලට විතරයි.' : 'Inbox එකේ මේක on/off කරන්න owner ට විතරයි.'); };
const S = { category: 'lanka', cooldown: 5 };
const go = (text, name, q = '') => ({ text, run: (x) => x.run(name, q) });

cmd({ ...S, name: 'lanka', alias: ['srilanka', 'sl'], react: '🇱🇰', desc: 'උදේ message, cricket, තෙල්, රත්තරන්, නිවාඩු, අනතුරු ඇඟවීම්' }, (c) => askButtons(c, { body: '🇱🇰 *ONYX Lanka*', choices: [
  go('🌅 අද දවස', 'today'), go('🏏 Cricket', 'cricket'), go('🔔 Cricket auto on', 'cricket', 'auto'), go('⛽ තෙල් මිල', 'fuel'), go('🥇 රත්තරන් මිල', 'gold'), go('🗓️ නිවාඩු / පෝය', 'holiday'), go('⚠️ අනතුරු ඇඟවීම්', 'alert'), go('🔔 ඉබේ එන alerts', 'alerts'), go('📰 News', 'news'),
] }));

cmd({ ...S, name: 'today', alias: ['ada'], react: '🌅', desc: 'කාලගුණය, news, dollar, තෙල්, අද reminders එකම message එකෙන්. හැමදාම ඉබේ එවන්නත් පුළුවන්', usage: 'today | today on 6:30am Kandy | today off' }, async (c) => {
  const { today } = store(c.db); const mine = today[c.chat]; const [a, ...rest] = c.args;
  if (a === 'off') { mayAutomate(c); delete today[c.chat]; c.db.save(); return c.reply('🛑 උදේ message එක off.'); }
  if (a === 'on') {
    mayAutomate(c); const text = rest.join(' '); const t = parseClock(text); if (/^\d/.test(text) && !t) throw new UserError('වෙලාව තේරුණේ නෑ. උදා: 6:30am');
    const h = t ? t.h : 6; const m = t ? t.m : 30; const city = ((t ? t.rest : text) || mine?.city || 'Colombo').slice(0, 40);
    today[c.chat] = { h, m, city, at: nextTime(h, m) }; c.db.save();
    return c.reply(`✅ හැමදාම *${showClock(h, m)}* ට එවන්නම්.\n🌦️ නගරය: *${city}*\n\nනවත්තන්න: *${c.config.prefix}today off*`);
  }
  return c.reply(`${await buildToday({ db: c.db, chat: c.chat, city: c.q || mine?.city || 'Colombo' })}\n\n${mine ? `🔔 හැමදාම ${showClock(mine.h, mine.m)}` : `💡 හැමදාම එන්න: *${c.config.prefix}today on 6:30am Colombo*`}`);
});

cmd({ ...S, name: 'fuel', alias: ['petrol', 'thel'], react: '⛽', desc: 'Ceypetco තෙල් මිල' }, async (c) => c.reply(`${lanka.fuelText(await lanka.fuel())}\n\n🔔 වෙනස් වුණාම දැනගන්න: *${c.config.prefix}alerts*`));
cmd({ ...S, name: 'gold', alias: ['raththaran'], react: '🥇', desc: 'රත්තරන් පවුමක මිල (ලෝක මිලෙන්)' }, async (c) => c.reply(lanka.goldText(await lanka.gold())));
cmd({ ...S, name: 'holiday', alias: ['poya', 'holidays'], react: '🗓️', desc: 'ඊළඟ පෝය සහ නිවාඩු දවස්' }, async (c) => {
  const from = local().date; const list = await lanka.holidays(from, 8);
  if (!list.length) throw new UserError('නිවාඩු list එක ගන්න බැරි වුණා.');
  const far = (d) => Math.round((Date.parse(d) - Date.parse(from)) / 864e5);
  return c.reply(`🗓️ *ඊළඟ නිවාඩු*\n\n${list.map((x) => `${x.poya ? '🌕' : '🎉'} *${x.name}*\n     ${x.date} • ${far(x.date) ? `තව දවස් ${far(x.date)}යි` : 'අද!'}${x.mercantile ? ' • 🏢 Mercantile' : ''}`).join('\n')}\n\n_වැදගත් දේකට කලින් ගැසට් එක බලන්න._`);
});

cmd({ ...S, name: 'alert', alias: ['warning', 'gangathura', 'flood'], react: '⚠️', desc: 'ගංගා මට්ටම්, ගංවතුර, නායයෑම්, කුණාටු අනතුරු ඇඟවීම්' }, async (c) => {
  const [rivers, news] = await Promise.all([lanka.rivers().catch(() => null), lanka.warnings().catch(() => null)]);
  if (!rivers && !news) throw new UserError(`දැන් ගන්න බැරි වුණා. කෙලින්ම බලන්න:\n${lanka.OFFICIAL}`);
  const high = rivers?.filter((x) => x.level !== 'normal') || [];
  return c.reply(`⚠️ *අනතුරු ඇඟවීම්*\n\n🌊 *ගංගා මට්ටම්* (වාරිමාර්ග දෙපාර්තමේන්තුව)\n${!rivers ? 'දැන් ගන්න බැරි වුණා.' : high.length ? high.map(lanka.riverLine).join('\n') : `මැනපු තැන් ${rivers.length}ම සාමාන්‍යයි 🟢`}\n\n📰 *අන්තිම පැය 24 news*\n${!news ? 'දැන් ගන්න බැරි වුණා.' : news.slice(0, 5).map((x) => `▫️ *${x.title}*\n   ${x.source} • ${x.link}`).join('\n') || 'මුකුත් හම්බවුණේ නෑ.'}\n\n_මෙතන නැති අනතුරක් තියෙන්න පුළුවන්. හැමවෙලේම official ඒවා බලන්න._\n${lanka.OFFICIAL}`);
});

const KINDS = { fuel: '⛽ තෙල් මිල', gold: '🥇 රත්තරන් (2%+ වෙනසක්)', danger: '⚠️ ගංවතුර / අනතුරු ඇඟවීම්' };
cmd({ ...S, name: 'alerts', react: '🔔', desc: 'තෙල්, රත්තරන්, අනතුරු ඇඟවීම් වෙනස් වුණාම ඉබේ එවන්න' }, (c) => {
  const now = store(c.db).watch[c.chat] || {};
  const cric = store(c.db).cricketAuto?.[c.chat];
  return askButtons(c, { body: `🔔 *ඉබේ එන alerts*\n\n${Object.entries(KINDS).map(([k, t]) => `${t}: *${now[k] ? 'on ✅' : 'off ❌'}*`).join('\n')}\n🏏 Cricket: *${cric ? 'on ✅' : 'off ❌'}*`, choices: [{ text: `🏏 Cricket ${cric ? 'වෙනස් කරන්න / off' : 'on'}`, run: (x) => x.run('cricket', 'auto') }, ...Object.entries(KINDS).map(([k, t]) => ({ text: `${t} ${now[k] ? 'off' : 'on'}`, run: (x) => {
    mayAutomate(x); const { watch } = store(x.db); const w = { ...watch[x.chat], [k]: !now[k] };
    if (Object.values(w).some(Boolean)) watch[x.chat] = w; else delete watch[x.chat];
    x.db.save(); return x.reply(`✅ ${t}: *${w[k] ? 'on ✅' : 'off ❌'}*${k === 'danger' && w[k] ? '\n\n_Bot එක off නම්, නැත්නම් data පරක්කු නම් alert එකක් එන්නේ නෑ. මේක විතරක් විශ්වාස කරන්න එපා._' : ''}`);
  } }))] });
});

cmd({ ...S, name: 'cricket', alias: ['score', 'cric'], react: '🏏', desc: 'Live cricket scores. Auto on කළාම toss, wickets, 50/100, overs, ප්‍රතිඵලය ඉබේම එනවා', usage: 'cricket | cricket auto | cricket off' }, async (c) => {
  const life = store(c.db);
  const autos = (life.cricketAuto ??= {}); const auto = autos[c.chat]; const p = c.config.prefix;
  const off = (x) => { mayAutomate(x); const s = store(x.db); delete s.cricket[x.chat]; delete s.cricketAuto?.[x.chat]; x.db.save(); return x.reply('🔕 Cricket auto off. මුකුත් ඉබේම එන්නේ නෑ.'); };
  const turnOn = (scope) => (x) => {
    mayAutomate(x); const s = store(x.db); (s.cricketAuto ??= {})[x.chat] = { scope }; delete s.cricket[x.chat]; x.db.save();
    return x.reply(`🔔 *Cricket auto on ✅*\n${lanka.SCOPES[scope][0]}\n\nඉබේම එන දේවල්:\n⏰ පටන් ගන්න විනාඩි 30කට කලින්\n🪙 Toss එක\n☝️ Wickets (කවුද, ලකුණු කීයද)\n🎉 50, 💯 100\n📊 T20 overs 5න් 5ට, ODI 10න් 10ට, Test 20න් 20ට\n🔄 Innings ඉවර වුණාම\n🏁 ප්‍රතිඵලය සහ හොඳම players\n\nනවත්තන්න: *${p}cricket off*`);
  };
  const askAuto = (x) => askButtons(x, { body: `🔔 *Cricket auto*\n\nදැන්: *${auto ? `on ✅ ${lanka.SCOPES[auto.scope][0]}` : 'off ❌'}*\n\nමොන matches ද ඕන?`, choices: [...Object.entries(lanka.SCOPES).map(([k, [text]]) => ({ text, run: turnOn(k) })), ...(auto ? [{ text: '🔕 Auto off', run: off }] : [])] });
  if (c.args[0] === 'off') return off(c);
  if (c.args[0] === 'auto') return Object.hasOwn(lanka.SCOPES, c.args[1] || '') ? turnOn(c.args[1])(c) : askAuto(c);
  const button = { text: auto ? '🔔 Auto on ✅ (වෙනස් කරන්න)' : '🔔 ඔක්කොම විස්තර Auto on', run: askAuto };
  const list = (await lanka.cricket()).slice(0, 9);
  if (!list.length) return askButtons(c, { body: '🏏 දැන් matches නෑ.', choices: [button, { text: '👌 හරි', run: (x) => x.react('👍') }] });
  const icon = { in: '🔴', pre: '🕒', post: '🏁' };
  const show = (m) => (x) => {
    const on = Boolean(store(x.db).cricket[x.chat]?.[m.id]); const text = lanka.matchText(m);
    if (m.state === 'post') return x.reply(text);
    return askButtons(x, { body: text, choices: [
      { text: '🔄 Score එක ආයෙ', loading: '🏏 Score එක ගන්නවා', run: async (y) => { const now = (await lanka.cricket()).find((k) => k.id === m.id) || m; const last = (await lanka.details(now).catch(() => null))?.innings.at(-1); return y.reply(`${lanka.matchText(now)}${last?.batting.length ? `\n🏏 ${last.batting.join(', ')}` : ''}${last && lanka.chaseText(now, last) ? `\n${lanka.chaseText(now, last)}` : ''}`); } },
      { text: on ? '🔕 Alerts off' : '🔔 Wicket alerts on', run: (y) => {
        mayAutomate(y); const { cricket } = store(y.db); const f = (cricket[y.chat] ??= {});
        if (f[m.id]) { delete f[m.id]; if (!Object.keys(f).length) delete cricket[y.chat]; y.db.save(); return y.reply('🔕 Alerts off.'); }
        if (Object.values(f).filter((k) => !k.auto).length >= 3) throw new UserError(`එකපාර matches 3යි. නවත්තන්න: ${y.config.prefix}cricket off`);
        f[m.id] = { state: m.state, wickets: lanka.wickets(m), seen: Date.now() }; y.db.save(); return y.reply(`🔔 *${m.teams.map((t) => t.short).join(' vs ')}*\nMatch එක පටන් ගත්තම, wicket එකක් ගියාම, ඉවර වුණාම කියන්නම්.`);
      } },
    ] });
  };
  return askButtons(c, { body: `🏏 *Cricket*\n\n${list.map((m) => `${icon[m.state] || '▫️'} *${m.teams.map((t) => `${t.short}${t.score ? ` ${t.score.replace(/\s*\(.*\)/, '')}` : ''}`).join(' vs ')}*\n     ${m.league}`).join('\n')}`, choices: [button, ...list.map((m) => ({ text: `${icon[m.state] || ''} ${m.teams.map((t) => t.short).join(' vs ')} • ${m.league}`.slice(0, 75), run: show(m) }))] });
});
