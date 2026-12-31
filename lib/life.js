// Everything that happens by the clock, apart from news, reminders and schedules:
// the morning message, birthdays, giveaways, price and danger alerts, cricket alerts.
import { randomInt } from 'node:crypto';
import { local, nextTime, showClock } from './clock.js';
import * as lanka from './lanka.js';
import { fetchNews, sameStory } from './news.js';
import { tag } from './message.js';
import { school } from './school.js';
import { getJson, sleep } from './util.js';

export const store = (db) => (db.data.life ??= { today: {}, birthdays: {}, giveaways: {}, watch: {}, cricket: {}, seen: [], last: {} });
const DAYS = ['ඉරිදා', 'සඳුදා', 'අඟහරුවාදා', 'බදාදා', 'බ්‍රහස්පතින්දා', 'සිකුරාදා', 'සෙනසුරාදා'];
const safe = (p) => Promise.resolve(p).catch((e) => { console.error('[life]', e.message); return null; });

/** One headline per event, from different sites where possible. */
export function topStories(items, n = 5) {
  const out = [];
  for (const once of [true, false]) for (const x of items) {
    if (out.length < n && !out.some((y) => (once && y.sourceId === x.sourceId) || y.link === x.link || sameStory(x.title, y.title))) out.push(x);
  }
  return out;
}
async function weather(city, sky) {
  const place = (await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`)).results?.[0];
  if (!place) return null;
  const { daily: d } = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=Asia%2FColombo`);
  return `🌦️ *${place.name}*: ${sky(d.weather_code[0])} ${Math.round(d.temperature_2m_min[0])}–${Math.round(d.temperature_2m_max[0])}°C, වැස්සට ඉඩ ${d.precipitation_probability_max[0]}%`;
}

/** The morning message. A part whose site is down is left out. */
export async function buildToday({ db, chat, city = 'Colombo', now = Date.now() }) {
  const { sky } = await import('../plugins/search.js');
  const t = local(now);
  const [w, news, rate, fuel, days, rivers] = await Promise.all([safe(weather(city, sky)), safe(fetchNews('si')), safe(lanka.usd()), safe(lanka.fuel()), safe(lanka.holidays(t.date, 1)), safe(lanka.rivers())]);
  const end = now - ((t.h * 60 + t.m) * 60_000) + 864e5;
  const mine = db.data.reminders.filter((r) => r.chat === chat && r.at >= now && r.at < end).sort((a, b) => a.at - b.at);
  const births = Object.values(store(db).birthdays[chat] || {}).filter((b) => b.day === t.date.slice(5));
  const [h] = days || []; const danger = (rivers || []).filter((x) => x.level !== 'normal');
  const petrol = fuel?.find((x) => /92/.test(x.product));
  return [
    `${t.h < 12 ? '🌅 *සුබ උදෑසනක්!*' : t.h < 18 ? '☀️ *සුබ දවසක්!*' : '🌙 *සුබ සන්ධ්‍යාවක්!*'}\n📅 ${t.date}, ${DAYS[t.day]}`,
    h && (h.date === t.date ? `🎉 අද *${h.name}*` : `🗓️ ඊළඟ නිවාඩුව: *${h.name}* (${h.date})`),
    w,
    danger.length && `⚠️ *ගංගා මට්ටම්*\n${danger.slice(0, 5).map(lanka.riverLine).join('\n')}`,
    (rate || petrol) && [rate && `💵 USD 1 = රු. ${rate.toFixed(2)}`, petrol && `⛽ Petrol 92: රු. ${petrol.price}`].filter(Boolean).join('  •  '),
    births.length && `🎂 අද උපන්දිනය: ${births.map((b) => b.name).join(', ')}`,
    mine.length && `⏰ *අද මතක් කරන්න තියෙන ඒවා*\n${mine.slice(0, 8).map((r) => { const x = local(r.at); return `▫️ ${showClock(x.h, x.m)} ${r.text}`; }).join('\n')}`,
    news?.length && `📰 *ප්‍රධාන news*\n${topStories(news).map((x) => `▫️ *${x.title}*\n   ${x.source} • ${x.link}`).join('\n')}`,
  ].filter(Boolean).join('\n\n');
}

const WISH = ['🎂 සුබ උපන්දිනයක් {u}! 🎉\nඅද දවස ලස්සනට ගෙවෙන්න කියලා අපි ඔක්කොම පතනවා. 🥳', '🎉 Happy Birthday {u}! 🎂\nකේක් කෑල්ලක් අපිටත් තියන්න හොඳේ 😋', '🥳 {u} අද තමයි ලෝකෙට ආපු දවස! සුබ උපන්දිනයක්! 🎈'];
export const dayText = (d) => `*${d.type}*: ${d.idea}\n🪝 ${d.hook}`;
export const draw = (people, n) => { const left = [...people]; const out = []; while (left.length && out.length < n) out.push(left.splice(randomInt(left.length), 1)[0]); return out; };

export async function finishGiveaway({ db, sock, chat }) {
  const g = store(db).giveaways[chat]; if (!g) return;
  delete store(db).giveaways[chat]; db.save(); // first, so it can never be drawn twice
  const people = Object.values(g.people); const won = draw(people, g.winners);
  await sock.sendMessage(chat, won.length
    ? { text: `🎁 *${g.prize}*\n\n🏆 ජයග්‍රාහක${won.length > 1 ? 'යෝ' : 'යා'}: ${won.map(tag).join(' ')}\n👥 එකතු වුණේ ${people.length} දෙනෙක්.\n\nසුබ පැතුම්! 🎉`, mentions: won }
    : { text: `🎁 *${g.prize}*\n\nකවුරුත් එකතු වුණේ නෑ 😅` });
}

export function startLife({ db, state, every = 30_000, gap = 1200, clock = Date.now, api = lanka, today = buildToday, lessons = undefined }) {
  let busy = false; let alertsAt = 0; let cricketAt = 0;
  const tick = async () => {
    if (busy || state.status !== 'open') return;
    busy = true;
    const life = store(db); const now = clock(); const { sock } = state; const t = local(now);
    /** Sends to a chat. A chat that fails 10 times in a row (the bot was removed) is forgotten by `forget`. */
    const send = async (chat, content, forget) => {
      try { await sock.sendMessage(chat, content); delete life.last[`fail|${chat}`]; } catch (e) {
        console.error('[life]', e.message); const k = `fail|${chat}`; life.last[k] = (life.last[k] || 0) + 1;
        if (life.last[k] >= 10) { delete life.last[k]; forget?.(); }
      }
      await sleep(gap);
    };
    try {
      for (const [chat, x] of Object.entries(life.today)) {
        if (x.at > now) continue;
        const late = now - x.at > 2 * 3600_000; x.at = nextTime(x.h, x.m, null, now); db.save();
        if (!late) await send(chat, { text: await today({ db, chat, city: x.city, now }) }, () => delete life.today[chat]);
      }
      if (t.h >= 7) for (const [chat, people] of Object.entries(life.birthdays)) for (const b of Object.values(people)) {
        // 29 February is kept on the 28th in other years.
        const leap = new Date(Date.UTC(Number(t.date.slice(0, 4)), 1, 29)).getUTCMonth() === 1; const day = b.day === '02-29' && !leap ? '02-28' : b.day;
        if (day !== t.date.slice(5) || b.wished === t.date) continue;
        b.wished = t.date; db.save();
        await send(chat, { text: WISH[randomInt(WISH.length)].replace('{u}', () => tag(b.jid)), mentions: [b.jid] }, () => delete life.birthdays[chat]);
      }
      for (const [chat, g] of Object.entries(life.giveaways)) if (g.at <= now) await finishGiveaway({ db, sock, chat }).catch((e) => console.error('[giveaway]', e.message));

      for (const [chat, x] of Object.entries(life.plans ??= {})) {
        if (!x.on || x.at > now) continue;
        const late = now - x.at > 3 * 3600_000; x.at = nextTime(x.h, x.m, null, now); db.save(); const day = x.days.find((d) => d.date === t.date);
        if (!late && day) await send(chat, { text: `🎨 *අද post එක*\n\n${dayText(day)}\n\n_Script එක: .script ${day.idea.slice(0, 60)}_` }, () => delete life.plans[chat]);
        else if (!late && t.date > x.days.at(-1).date) { x.on = false; db.save(); await send(chat, { text: '🗓️ සතියේ plan එක ඉවරයි. අලුත් එකක්: *.plan new*' }); }
      }
      await school({ db, state, now, send, api: lessons });

      const watch = Object.entries(life.watch); const who = (kind) => watch.filter(([, w]) => w[kind]).map(([chat]) => chat);
      const tell = async (kind, text) => { for (const chat of who(kind)) await send(chat, { text }, () => delete life.watch[chat]); };
      if (watch.length && now - alertsAt >= 5 * 60_000) {
        alertsAt = now;
        if (who('fuel').length) {
          const list = await safe(api.fuel()); const old = life.last.fuel;
          if (list) {
            life.last.fuel = Object.fromEntries(list.map((x) => [x.product, x.price]));
            if (old && list.some((x) => old[x.product] && old[x.product] !== x.price)) await tell('fuel', `🔔 *තෙල් මිල වෙනස් වුණා!*\n\n${api.fuelText(list, old)}`);
          }
        } else delete life.last.fuel;
        if (who('gold').length) {
          const g = await safe(api.gold()); const old = life.last.gold;
          if (g && !old) life.last.gold = g.pawn24;
          else if (g && Math.abs(g.pawn24 - old) / old >= 0.02) { life.last.gold = g.pawn24; await tell('gold', `🔔 *රත්තරන් මිල ${g.pawn24 > old ? 'වැඩි 🔺' : 'අඩු 🔻'} වුණා* (${(((g.pawn24 - old) / old) * 100).toFixed(1)}%)\n\n${api.goldText(g)}`); }
        } else delete life.last.gold;
        if (who('danger').length) {
          const [rivers, news] = [await safe(api.rivers()), await safe(api.warnings())];
          const order = ['normal', 'alert', 'minor', 'major']; const was = life.last.rivers || {}; const up = (rivers || []).filter((x) => order.indexOf(x.level) > order.indexOf(was[x.station] || 'normal'));
          if (rivers) life.last.rivers = Object.fromEntries(rivers.filter((x) => x.level !== 'normal').map((x) => [x.station, x.level]));
          const fresh = (news || []).filter((x) => !life.seen.some((s) => s === x.link)); const first = !life.last.danger; life.last.danger = true;
          life.seen = [...life.seen, ...fresh.map((x) => x.link)].slice(-200);
          if (up.length) await tell('danger', `⚠️ *ගංගා මට්ටම ඉහළ යනවා*\n\n${up.map(api.riverLine).join('\n')}\n\n${api.OFFICIAL}`);
          if (!first) for (const x of fresh.slice(0, 3)) await tell('danger', `⚠️ *${x.title}*\n\n🗞️ ${x.source}\n🔗 ${x.link}\n\n${api.OFFICIAL}`);
        } else { delete life.last.danger; delete life.last.rivers; life.seen = []; }
        db.save();
      }

      life.cricketAuto ??= {};
      if ((Object.keys(life.cricket).length || Object.keys(life.cricketAuto).length) && now - cricketAt >= 60_000) {
        cricketAt = now; const list = await safe(api.cricket()); const seen = new Map();
        const full = async (m) => { if (!seen.has(m.id)) seen.set(m.id, m.state === 'pre' && m.at - now > 45 * 60_000 ? null : await safe(api.details(m))); return seen.get(m.id); };
        // A chat on auto follows every match of its kind; the matches of the moment it was switched on are not told again.
        if (list) for (const [chat, auto] of Object.entries(life.cricketAuto)) {
          const mine = (life.cricket[chat] ??= {}); const fits = api.SCOPES[auto.scope][1];
          for (const m of list.filter((x) => x.state !== 'post' && fits(x))) {
            if (mine[m.id]?.auto || (!mine[m.id] && Object.keys(mine).length >= 8)) continue;
            const f = api.remember(m, await full(m)); f.seen = now; if (auto.ready) { f.state = 'pre'; f.toss = false; } mine[m.id] = f;
          }
          auto.ready = true;
        }
        for (const [chat, follows] of Object.entries(life.cricket)) {
          for (const [id, f] of Object.entries(follows)) {
            const m = list?.find((x) => x.id === id);
            if (!m) { if (list && now - f.seen > 12 * 3600_000) delete follows[id]; continue; }
            f.seen = now;
            if (f.auto) {
              const text = api.matchNews(m, m.state === 'pre' && m.at - now > 45 * 60_000 ? null : await full(m), f, now); if (m.state === 'post') delete follows[id];
              if (text) await send(chat, { text }, () => { delete life.cricket[chat]; delete life.cricketAuto[chat]; });
              continue;
            }
            const w = api.wickets(m); let head = null;
            if (m.state === 'post') { head = '🏁 *Match එක ඉවරයි!*'; delete follows[id]; } else if (m.state === 'in' && f.state === 'pre') head = '🏏 *Match එක පටන් ගත්තා!*';
            else if (w > f.wickets) head = w - f.wickets > 1 ? `☝️ *Wickets ${w - f.wickets}ක් ගියා!*` : '☝️ *WICKET!*';
            f.state = m.state; f.wickets = Math.max(f.wickets, w);
            if (head) await send(chat, { text: `${head}\n\n${api.matchText(m)}` }, () => delete life.cricket[chat]);
          }
          if (life.cricket[chat] && !Object.keys(life.cricket[chat]).length) delete life.cricket[chat];
        }
        db.save();
      }
    } finally { busy = false; }
  };
  setInterval(() => tick().catch((e) => console.error('[life]', e.message)), every).unref();
  return tick;
}
