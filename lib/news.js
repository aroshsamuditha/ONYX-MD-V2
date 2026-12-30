import { config } from './config.js';
import { UserError, getBuffer, request, sleep } from './util.js';

export const SOURCES = {
  si: [
    { id: 'lankadeepa', name: 'ලංකාදීප', url: 'https://www.lankadeepa.lk/rss/latest_news/1' },
    { id: 'divaina', name: 'දිවයින', url: 'https://divaina.lk/feed/' },
    { id: 'bbcsi', name: 'BBC සිංහල', url: 'https://feeds.bbci.co.uk/sinhala/rss.xml' },
  ],
  en: [
    { id: 'derana', name: 'Ada Derana', url: 'https://www.adaderana.lk/rss.php' },
    { id: 'newswire', name: 'Newswire', url: 'https://www.newswire.lk/feed/' },
  ],
};
const MAX_AGE = 3 * 3600_000;
const PER_ROUND = 4;

const NAMED = { lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', zwj: '\u200d', zwnj: '\u200c' };
const point = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
const entities = (s) => s.replace(/&#x([\da-f]+);/gi, (_, n) => point(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => point(Number(n)))
  .replace(/&([a-z]+);/gi, (all, n) => NAMED[n.toLowerCase()] ?? all).replace(/&amp;/g, '&');
export const plain = (s) => entities(entities(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Feeds without a time zone are written in Sri Lanka time. */
export function parseDate(text) {
  const local = text.match(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d(?::\d\d)?)$/);
  const t = Date.parse(local ? `${local[1]}T${local[2]}+05:30` : text);
  return Number.isNaN(t) ? null : t;
}

export function parseFeed(xml, max = 15) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].slice(0, max).map(([item]) => {
    const raw = (t) => item.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`))?.[1] || '';
    const body = entities(raw('description') + raw('content:encoded'));
    const image = item.match(/<(?:media:content|media:thumbnail|enclosure)[^>]+url=["'](https?:[^"']+)["']/)?.[1] || body.match(/<img[^>]+src=["'](https?:[^"']+)["']/)?.[1] || null;
    return { title: plain(raw('title')), link: plain(raw('link')).replace(/[?&](at_medium|at_campaign|utm_\w+)=[^&]*/g, ''), text: plain(raw('description')).replace(/\s*(Continue Reading)?\s*The post .* appeared first on .*$/, '…').slice(0, 280), image: image && entities(image), at: parseDate(plain(raw('pubDate'))) };
  }).filter((x) => x.title && /^https?:/.test(x.link));
}

/** Reads every source of a language. One broken site does not stop the others. */
export async function fetchNews(lang, load = async (url) => (await request(url)).text()) {
  const lists = await Promise.all(SOURCES[lang].map(async (s) => {
    try { return parseFeed(await load(s.url)).map((x) => ({ ...x, source: s.name, sourceId: s.id })); } catch (e) { console.error(`[news ${s.id}]`, e.message); return []; }
  }));
  const all = lists.flat().sort((a, b) => (b.at || 0) - (a.at || 0));
  if (!all.length) throw new UserError('News ගන්න බැරි වුණා. ටිකකින් try කරන්න.');
  return all;
}

export function caption(x) {
  return `📰 *${x.title}*\n${x.text && x.text !== x.title ? `\n${x.text}${x.text.length >= 280 ? '…' : ''}\n` : ''}\n🗞️ ${x.source}${x.at ? `  •  🕒 ${new Date(x.at).toLocaleTimeString('en-US', { timeZone: 'Asia/Colombo', hour: 'numeric', minute: '2-digit' })}` : ''}\n🔗 ${x.link}\n\n${config.footer}`;
}
export async function sendNews(sock, chat, x, opts) {
  const text = caption(x);
  if (x.image) {
    try { return await sock.sendMessage(chat, { image: (await getBuffer(x.image, { maxMb: 5, timeout: 20000 })).buffer, caption: text }, opts); } catch { /* the photo failed: send the text alone */ }
  }
  return sock.sendMessage(chat, { text }, opts);
}

const store = (db) => (db.data.news ??= { chats: {}, seen: {} });

/** Returns stories that were not seen before, oldest first. The first look at a source only fills the list. */
export function takeNew(db, items, now = Date.now()) {
  const { seen } = store(db); const fresh = []; const first = new Set(items.map((x) => x.sourceId).filter((id) => !seen[id]));
  for (const x of items) {
    const list = (seen[x.sourceId] ??= []);
    if (list.includes(x.link)) continue;
    list.push(x.link); if (list.length > 150) list.shift();
    if (!first.has(x.sourceId) && (!x.at || now - x.at < MAX_AGE)) fresh.push(x);
  }
  db.save();
  return fresh.sort((a, b) => (a.at || 0) - (b.at || 0));
}

export function startNews({ db, state, every = 3 * 60_000, get = fetchNews, gap = 2500 }) {
  let busy = false;
  const tick = async () => {
    const { chats } = store(db);
    if (busy || state.status !== 'open' || !Object.keys(chats).length) return;
    busy = true;
    try {
      for (const lang of ['si', 'en']) {
        const targets = Object.keys(chats).filter((id) => chats[id].lang === lang);
        if (!targets.length) continue;
        const items = await get(lang).catch(() => []);
        for (const x of takeNew(db, items).slice(-PER_ROUND)) {
          for (const id of targets) {
            if (!chats[id]) continue; // turned off meanwhile
            try { await sendNews(state.sock, id, x); chats[id].fails = 0; } catch (e) {
              console.error('[autonews]', e.message);
              chats[id].fails = (chats[id].fails || 0) + 1;
              if (chats[id].fails >= 10) delete chats[id]; // removed from the group, or the group is gone
            }
            await sleep(gap);
          }
        }
      }
    } finally { busy = false; db.save(); }
  };
  setInterval(() => tick().catch((e) => console.error('[autonews]', e.message)), every).unref();
  return tick;
}
export const newsStore = store;
