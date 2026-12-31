// Facts about Sri Lanka from public sources. Each answer is kept for a while, so many chats make one request.
import { fetchNews, sameStory } from './news.js';
import { UserError, getJson, request } from './util.js';

const kept = new Map();
async function keep(key, ms, load) {
  const hit = kept.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.value;
  const value = await load();
  kept.set(key, { at: Date.now(), value });
  return value;
}
export const clearKept = () => kept.clear();
const num = (n, d = 0) => n.toLocaleString('en', { minimumFractionDigits: d, maximumFractionDigits: d });

// ---- Fuel: the prices Ceypetco shows on its own page
const FUEL = [['Lanka Petrol 92 Octane', '⛽ Petrol 92'], ['Lanka Petrol 95 Octane Euro 4', '⛽ Petrol 95'], ['Lanka Auto Diesel', '🚚 Auto Diesel'], ['Lanka Super Diesel 4 Star Euro 4', '🚙 Super Diesel'], ['Lanka Kerosene', '🪔 භූමිතෙල්']];
export function parseFuel(json) {
  const rows = (json?.data || []).filter((x) => x.status === 'active' && x.price > 0);
  return FUEL.map(([product, name]) => { const x = rows.find((r) => r.product === product); return x && { product, name, price: x.price, from: String(x.effectiveDate || '').slice(0, 10) }; }).filter(Boolean);
}
export const fuel = () => keep('fuel', 30 * 60_000, async () => {
  const list = parseFuel(await getJson('https://api.ceypetco.gov.lk/api/admin/fuel-prices/active?limit=100'));
  if (!list.length) throw new UserError('තෙල් මිල දැන් ගන්න බැරි වුණා.');
  return list;
});
export const fuelText = (list, old = {}) => `⛽ *තෙල් මිල (Ceypetco)*\n\n${list.map((x) => { const d = old[x.product] ? x.price - old[x.product] : 0; return `${x.name}: *රු. ${num(x.price)}*${d ? `  ${d > 0 ? '🔺' : '🔻'} ${num(Math.abs(d))}` : ''}`; }).join('\n')}\n\n_අන්තිම වෙනස: ${list.map((x) => x.from).sort().at(-1)}_`;

// ---- Gold: the world price in rupees
export const usd = () => keep('usd', 60 * 60_000, async () => (await getJson('https://open.er-api.com/v6/latest/USD')).rates.LKR);
export function goldPrices(ounceUsd, rate) { const gram = (ounceUsd * rate) / 31.1034768; return { pawn24: gram * 8, pawn22: gram * 8 * (22 / 24), gram24: gram, gram22: gram * (22 / 24) }; }
export const gold = () => keep('gold', 10 * 60_000, async () => {
  const [{ price }, rate] = await Promise.all([getJson('https://api.gold-api.com/price/XAU'), usd()]);
  if (!(price > 0) || !(rate > 0)) throw new UserError('රත්තරන් මිල දැන් ගන්න බැරි වුණා.');
  return { ...goldPrices(price, rate), ounce: price };
});
export const goldText = (g) => `🥇 *රත්තරන් මිල (ලෝක මිලෙන් ගණන් හදපු)*\n\n24K පවුම: *රු. ${num(g.pawn24)}*\n22K පවුම: *රු. ${num(g.pawn22)}*\n\n24K ග්‍රෑම් 1: රු. ${num(g.gram24)}\n22K ග්‍රෑම් 1: රු. ${num(g.gram22)}\n🌍 අවුන්සය: $${num(g.ounce, 2)}\n\n_කඩේ මිල මීට වෙනස්: හදන ගාස්තු, බදු එකතු වෙනවා. ගන්න කලින් කඩෙන් අහන්න._`;

// ---- Holidays
const HOLIDAY = [[/duruthu/i, 'දුරුතු පෝය'], [/navam|nawam/i, 'නවම් පෝය'], [/madin/i, 'මැදින් පෝය'], [/\bbak\b/i, 'බක් පෝය'], [/adhi vesak/i, 'අධි වෙසක් පෝය'], [/following vesak/i, 'වෙසක් පෝයට පසු දවස'], [/vesak/i, 'වෙසක් පෝය'], [/poson/i, 'පොසොන් පෝය'], [/esala/i, 'ඇසළ පෝය'], [/nikini/i, 'නිකිණි පෝය'], [/binara/i, 'බිනර පෝය'], [/\bvap\b/i, 'වප් පෝය'], [/\bil\b/i, 'ඉල් පෝය'], [/unduvap/i, 'උඳුවප් පෝය'], [/pongal/i, 'තෛපොංගල්'], [/independence/i, 'නිදහස් දිනය'], [/sivarathri/i, 'මහා ශිවරාත්‍රී'], [/prior to sinhala/i, 'අලුත් අවුරුද්දට කලින් දවස'], [/new year/i, 'සිංහල හා දෙමළ අලුත් අවුරුද්ද'], [/good friday/i, 'මහ සිකුරාදා'], [/may day/i, 'මැයි දිනය'], [/fitr/i, 'රාමසාන්'], [/alha/i, 'හජ්'], [/milad/i, 'නබි නායකතුමාගේ උපන් දිනය'], [/deepavali/i, 'දීපාවලිය'], [/christmas/i, 'නත්තල']];
export const holidayName = (s) => HOLIDAY.find(([re]) => re.test(s))?.[1] || s;
const year = (y) => keep(`holidays${y}`, 24 * 3600_000, () => getJson(`https://raw.githubusercontent.com/Dilshan-H/srilanka-holidays/main/json/${y}.json`).catch((e) => { if (e.status === 404) return []; throw e; }));
export async function holidays(from, count = 6) {
  const y = Number(from.slice(0, 4));
  const all = [...await year(y), ...await year(y + 1)];
  return all.filter((x) => x.start >= from).sort((a, b) => a.start.localeCompare(b.start)).slice(0, count)
    .map((x) => ({ date: x.start, name: holidayName(x.summary), poya: x.categories.includes('Poya'), public: x.categories.includes('Public'), bank: x.categories.includes('Bank'), mercantile: x.categories.includes('Mercantile') }));
}

// ---- Danger: river levels of the Irrigation Department, and warnings in the news
const LEVEL = { alert: '🟡 අවධානය', minor: '🟠 සුළු ගංවතුර', major: '🔴 මහා ගංවතුර' };
export function parseRivers(md, now = Date.now()) {
  const part = md.split('## Latest by Station')[1]?.split('\n## ')[0] || '';
  return part.split('\n').map((line) => line.split('|').map((x) => x.trim())).filter((x) => /^\d{4}-\d\d-\d\d \d\d:/.test(x[1] || '')).map((x) => {
    const word = x[4].toLowerCase(); const level = word.includes('major') ? 'major' : word.includes('minor') ? 'minor' : word.includes('normal') ? 'normal' : 'alert';
    return { station: x[2], metres: x[3], level, at: Date.parse(`${x[1].slice(0, 19).replace(' ', 'T')}+05:30`) };
  }).filter((x) => now - x.at < 12 * 3600_000);
}
export const rivers = () => keep('rivers', 10 * 60_000, async () => {
  const list = parseRivers(await (await request('https://raw.githubusercontent.com/nuuuwan/lk_irrigation/main/README.md')).text());
  if (!list.length) throw new UserError('ගංගා මට්ටම් දැන් ගන්න බැරි වුණා.');
  return list;
});
const DANGER = /අනතුරු ඇඟ|අනතුරු ඇග|නායයෑම|නාය යෑම|නාය යාම|නායයාම|ගංවතුර|ජල ගැලීම|ජලගැලීම|සුළි කුණාටු|සුළි සුළ|තද වැසි|ප්‍රබල අකුණු|අකුණු සැර|සුනාමි|භූමිකම්පා|රතු නිවේදන/;
const ABROAD = /කාශ්මීර|ඉන්දියා|ඉන්දීය|නේපාල|චීන|ජපාන|ඉන්දුනීසියා|පිලිපීන|පාකිස්තාන|ඇමෙරිකා|බංග්ලාදේශ|වෙනිසුවේලා|තුර්කි|ඇෆ්ගනිස්ථාන|මියන්මාර|තායිලන්ත|වියට්නාම/;
export const isDanger = (x) => DANGER.test(x.title) && (!ABROAD.test(x.title) || /ශ්‍රී ලංකා|ලංකාව|සුනාමි/.test(x.title));
export function dangerNews(items, now = Date.now()) {
  const out = [];
  for (const x of items) if (isDanger(x) && x.at && now - x.at < 24 * 3600_000 && !out.some((y) => sameStory(x.title, y.title))) out.push(x);
  return out;
}
export const warnings = () => keep('warnings', 5 * 60_000, async () => dangerNews(await fetchNews('si')));
export const riverLine = (x) => `${LEVEL[x.level]}: *${x.station}* (${x.metres} m)`;
export const OFFICIAL = '☎️ හදිසි: *117* (ආපදා කළමනාකරණ මධ්‍යස්ථානය)\n🌐 https://meteo.gov.lk  •  https://www.dmc.gov.lk';

// ---- Cricket
export function parseCricket(json) {
  return (json?.sports?.[0]?.leagues || []).flatMap((l) => (l.events || []).map((e) => ({
    id: String(e.id), leagueId: String(l.id || ''), league: l.name, name: e.name, state: e.fullStatus?.type?.state || e.status, summary: e.fullStatus?.summary || e.summary || '', at: Date.parse(e.date),
    link: e.link, world: !['0', undefined].includes(e.class?.internationalClassId), type: e.class?.eventType || '',
    teams: (e.competitors || []).map((t) => ({ name: t.displayName, short: t.abbreviation || t.displayName, score: t.score || '' })),
  })));
}
export const isLanka = (m) => m.teams.some((t) => /^sri lanka/i.test(t.name));
/** Live first, then what comes next, then results; Sri Lanka and other national teams come before local games. */
export function sortCricket(list) {
  const rank = (m) => ({ in: 0, pre: 1, post: 2 })[m.state] * 4 + (isLanka(m) ? 0 : m.world ? 1 : 2);
  return [...list].sort((a, b) => rank(a) - rank(b) || a.at - b.at);
}
/** "167/5", "250 & 45/2", "110" (all out) → wickets in the whole match */
export const wickets = (m) => m.teams.flatMap((t) => t.score.replace(/\(.*?\)/g, '').split('&')).reduce((n, s) => { const x = s.trim().match(/^(\d+)(?:\/(\d+))?/); return n + (x ? (x[2] === undefined ? 10 : Number(x[2])) : 0); }, 0);
export const cricket = () => keep('cricket', 40_000, async () => sortCricket(parseCricket(await getJson('https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=cricket&region=lk&lang=en'))));
/** Everything about one match: innings, who got out, who is batting, milestones. */
export function parseDetails(json) {
  const teams = json?.header?.competitions?.[0]?.competitors || []; const notes = json?.notes || []; const best = {};
  for (const t of json?.leaders || []) for (const l of t.linescores || []) for (const k of l.leaders || []) {
    const top = (k.leaders || []).slice(0, 2).map((p) => `${p.athlete?.displayName} ${p.displayValue}`); if (top.length) (best[l.period] ??= {})[k.name] = top;
  }
  const innings = teams.flatMap((t) => (t.linescores || []).filter((x) => x.isBatting).map((x) => {
    const now = (x.partnerships || []).at(-1);
    return {
      period: x.period, team: t.team?.abbreviation || t.team?.displayName || '', name: t.team?.displayName || '', runs: Number(x.runs) || 0, wickets: Number(x.wickets) || 0, overs: Number(x.overs) || 0, target: Number(x.target) || 0,
      over: /complete|all out|declared|forfeit/i.test(x.description || ''), best: best[x.period] || {},
      out: (x.fow || []).filter((w) => w.fowType === 'out').map((w) => ({ n: Number(w.wicketNumber), name: w.athlete?.displayName || '', runs: w.runsScored, balls: w.ballsFaced, at: w.runs, over: w.wicketOver })),
      batting: now && now.fowType !== 'out' ? (now.batsmen || []).map((b) => b.athlete?.displayName).filter(Boolean) : [], stand: now && now.fowType !== 'out' ? now.runs : null,
    };
  })).sort((a, b) => a.period - b.period);
  const toss = notes.find((n) => n.type === 'toss')?.text || '';
  const milestones = notes.filter((n) => n.type === 'matchnote').map((n) => [String(n.id), n.text.match(/^(.+?): (\d+) off (\d+) balls/)]).filter(([, x]) => x && Number(x[2]) >= 50 && Number(x[2]) % 50 === 0).map(([id, x]) => ({ id, name: x[1], runs: Number(x[2]), balls: Number(x[3]) }));
  return { innings, toss, milestones };
}
export const details = (m) => keep(`match${m.id}`, 40_000, async () => parseDetails(await getJson(`https://site.api.espn.com/apis/site/v2/sports/cricket/${m.leagueId}/summary?event=${m.id}`)));
export function tossText(text) { const x = text.match(/^(.+?)\s*,\s*elected to (bat|field|bowl)/i); return x ? `🪙 *${x[1]}* toss එක දිනලා මුලින් ${/bat/i.test(x[2]) ? 'පිතිකරනවා' : 'පන්දු යවනවා'}.` : text ? `🪙 ${text}` : ''; }
const scoreOf = (i) => `*${i.team} ${i.runs}/${i.wickets}* (${i.overs} ov)`;
const bestText = (i) => [i.best.runs && `🏏 ${i.best.runs.join(', ')}`, i.best.wickets && `🎯 ${i.best.wickets.join(', ')}`].filter(Boolean).join('\n');
/** Balls left are only known in limited-overs matches. */
export const oversOf = (m) => (/t20|twenty/i.test(m.type) ? 20 : /odi|one.?day|list a/i.test(m.type) ? 50 : 0);
export function chaseText(m, i) {
  const all = oversOf(m); const need = i.target - i.runs; if (!i.target || need <= 0 || i.over) return '';
  const balls = all ? all * 6 - (Math.floor(i.overs) * 6 + Math.round((i.overs % 1) * 10)) : 0; return balls > 0 ? `🎯 දිනන්න පන්දු ${balls}කින් ලකුණු ${need}ක් ඕන` : `🎯 දිනන්න ලකුණු ${need}ක් ඕන`;
}
const stateNow = (m, i) => [`📊 ${scoreOf(i)}`, i.batting.length ? `🏏 දැන් පිතිකරන්නේ: ${i.batting.join(', ')}${i.stand ? ` (එකට ${i.stand})` : ''}` : '', chaseText(m, i)].filter(Boolean).join('\n');

/** What an auto chat has already been told about a match. */
export const remember = (m, d, f = {}) => Object.assign(f, {
  auto: true, state: m.state, wickets: wickets(m), toss: Boolean(d?.toss), said: (d?.milestones || []).map((x) => x.id), ended: (d?.innings || []).filter((i) => i.over).map((i) => i.period),
  out: Object.fromEntries((d?.innings || []).map((i) => [i.period, i.out.length])), step: Object.fromEntries((d?.innings || []).map((i) => [i.period, Math.floor(i.overs / stepOf(m))])),
});
export const stepOf = (m) => ({ 20: 5, 50: 10 })[oversOf(m)] || 20;
/** The news in a match since the last look, as lines of text; `f` is brought up to date. */
export function matchNews(m, d, f, now = Date.now()) {
  const out = []; const last = d?.innings.at(-1);
  if (m.state === 'pre' && !f.soon && m.at - now < 31 * 60_000 && m.at > now) { f.soon = true; out.push(`⏰ *තව විනාඩි ${Math.max(1, Math.round((m.at - now) / 60_000))}කින් පටන් ගන්නවා!*`); }
  if (m.state === 'in' && f.state === 'pre') out.push('🏏 *Match එක පටන් ගත්තා!*');
  if (d?.toss && !f.toss) { f.toss = true; out.push(tossText(d.toss)); }
  if (d) for (const i of d.innings) {
    const known = f.out?.[i.period] || 0;
    // A wicket is told once its batter is known; a long gap (the bot was off) is told as the last three.
    const fresh = i.out.slice(known); if (fresh.length > 3) out.push(`☝️ *${i.team}: wickets ${fresh.length}ක් ගියා*`); for (const w of fresh.slice(-3)) out.push(`☝️ *WICKET!* ${w.name} ${w.runs ?? ''}${w.balls ? ` (${w.balls})` : ''}\n     ${i.team} ${w.at}/${w.n} (${w.over} ov)`);
    (f.out ??= {})[i.period] = Math.max(known, i.out.length);
  } else if (wickets(m) > f.wickets) out.push('☝️ *WICKET!*');
  for (const x of d?.milestones || []) if (!(f.said ??= []).includes(x.id)) { f.said.push(x.id); out.push(`${x.runs >= 100 ? '💯' : '🎉'} *${x.name} ${x.runs}!* (පන්දු ${x.balls})`); }
  for (const i of d?.innings || []) if (i.over && !(f.ended ??= []).includes(i.period)) { f.ended.push(i.period); if (m.state !== 'post') out.push(`🔄 *${i.name} innings එක ඉවරයි*\n${scoreOf(i)}\n${bestText(i)}`.trim()); }
  if (last && m.state === 'in' && !last.over) { const s = Math.floor(last.overs / stepOf(m)); if (s > (f.step?.[last.period] || 0)) out.push(`⏱️ *Overs ${s * stepOf(m)} පැන්නා*`); (f.step ??= {})[last.period] = Math.max(s, f.step?.[last.period] || 0); }
  f.state = m.state; f.wickets = Math.max(f.wickets || 0, wickets(m));
  if (m.state === 'post') return `🏁 *Match එක ඉවරයි!*\n\n🏏 *${m.teams.map((t) => t.name).join(' vs ')}*\n${m.league}\n🏆 *${m.summary}*${d?.innings.length ? `\n\n${d.innings.map((i) => `${scoreOf(i)}\n${bestText(i)}`.trim()).join('\n\n')}` : `\n\n${m.teams.map((t) => `${t.short}: *${t.score || '-'}*`).join('\n')}`}`;
  if (!out.length) return null;
  return `🏏 *${m.teams.map((t) => t.short).join(' vs ')}* • ${m.league}\n\n${out.join('\n\n')}${last && m.state === 'in' && !last.over ? `\n\n${stateNow(m, last)}` : m.state === 'pre' ? '' : `\n\n${m.teams.map((t) => `${t.short}: *${t.score || '-'}*`).join('\n')}`}`;
}
export const SCOPES = { lanka: ['🇱🇰 ශ්‍රී ලංකා matches විතරක්', isLanka], world: ['🌍 ජාත්‍යන්තර matches ඔක්කොම', (m) => m.world || isLanka(m)], all: ['🏏 League එක්ක ඔක්කොම', () => true] };
export const matchText = (m) => `🏏 *${m.teams.map((t) => t.name).join(' vs ')}*\n${m.league}\n\n${m.teams.map((t) => `${t.short}: *${t.score || '-'}*`).join('\n')}\n\n${{ in: '🔴 LIVE', pre: '🕒 තාම පටන් ගත්තේ නෑ', post: '🏁 ඉවරයි' }[m.state] || ''}${m.summary ? `\n${m.summary}` : ''}`;
