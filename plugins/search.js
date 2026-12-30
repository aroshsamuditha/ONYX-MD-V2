import { cmd } from '../lib/commands.js';
import { UserError, getJson, getText } from '../lib/util.js';
import { search } from '../lib/ytdlp.js';

const need = (c, text) => { if (!c.q) throw new UserError(text); return encodeURIComponent(c.q); };

cmd({ name: 'yts', alias: ['ytsearch'], react: '🔎', category: 'search', cooldown: 5, desc: 'YouTube search', usage: 'yts <නම>' }, async (c) => {
  need(c, 'හොයන්න ඕන දේ දෙන්න.');
  const videos = await search(c.q);
  if (!videos.length) throw new UserError('මුකුත් හම්බවුණේ නෑ.');
  return c.reply(`🔎 *${c.q}*\n\n${videos.map((v, i) => `*${i + 1}. ${v.title}*\n⏰ ${v.timestamp || 'LIVE'}  •  👁 ${v.views.toLocaleString('en')}\n${v.url}`).join('\n\n')}`);
});

const decode = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&(lt|gt|quot|apos|nbsp);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[n]).replace(/&amp;/g, '&').trim();
export function parseRss(xml, max = 6) {
  const get = (item, t) => decode(item.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] || '');
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].slice(0, max).map(([item]) => ({ title: get(item, 'title'), link: get(item, 'link') }));
}
const FEEDS = { si: ['BBC සිංහල', 'https://feeds.bbci.co.uk/sinhala/rss.xml'], en: ['Ada Derana', 'https://www.adaderana.lk/rss.php'] };
cmd({ name: 'news', alias: ['lankanews', 'puwath'], react: '📰', category: 'search', cooldown: 10, desc: 'අලුත්ම news (සිංහල / English)', usage: 'news | news en' }, async (c) => {
  const [name, url] = FEEDS[c.args[0] === 'en' ? 'en' : 'si'];
  const items = parseRss(await getText(url));
  if (!items.length) throw new UserError('News ගන්න බැරි වුණා.');
  return c.reply(`📰 *${name}*\n\n${items.map((x) => `▫️ *${x.title}*\n${x.link}`).join('\n\n')}`);
});

cmd({ name: 'wiki', alias: ['wikipedia'], react: '📚', category: 'search', desc: 'Wikipedia (සිංහල, නැත්නම් English)', usage: 'wiki සීගිරිය' }, async (c) => {
  const q = need(c, 'මාතෘකාවක් දෙන්න.');
  for (const lang of /[\u0D80-\u0DFF]/.test(c.q) ? ['si', 'en'] : ['en', 'si']) {
    const d = await getJson(`https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${q}&gsrlimit=1&prop=extracts|info&inprop=url&exintro=1&explaintext=1&format=json`);
    const page = Object.values(d.query?.pages || {})[0];
    if (page?.extract) return c.reply(`📚 *${page.title}*\n\n${page.extract.slice(0, 1400)}${page.extract.length > 1400 ? '…' : ''}\n\n🔗 ${page.fullurl}`);
  }
  throw new UserError('මුකුත් හම්බවුණේ නෑ.');
});

const SKY = [[0, '☀️ පැහැදිලියි'], [3, '⛅ වලාකුළු'], [48, '🌫️ මීදුම'], [57, '🌦️ පොද වැස්ස'], [67, '🌧️ වැස්ස'], [77, '❄️ හිම'], [82, '🌧️ තද වැස්ස'], [86, '❄️ හිම'], [99, '⛈️ අකුණු සහිත වැස්ස']];
export const sky = (code) => SKY.find(([max]) => code <= max)?.[1] || '—';
cmd({ name: 'weather', alias: ['kalaguna'], react: '🌦️', category: 'search', desc: 'නගරයක කාලගුණය, දවස් 3කට', usage: 'weather Kandy' }, async (c) => {
  const q = need(c, 'නගරයක් දෙන්න. උදා: weather Kandy');
  const place = (await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=1`)).results?.[0];
  if (!place) throw new UserError('නගරය හම්බවුණේ නෑ. English වලින් ගහලා බලන්න.');
  const w = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3&timezone=auto`)
    .catch((e) => { throw e.status === 429 ? new UserError('අද weather limit එක පිරිලා. පස්සේ try කරන්න.') : e; });
  const n = w.current; const d = w.daily;
  return c.reply(`🌦️ *${place.name}, ${place.country}*\n\n${sky(n.weather_code)}  *${n.temperature_2m}°C*\n🤒 දැනෙන්නේ ${n.apparent_temperature}°C\n💧 ${n.relative_humidity_2m}%  •  💨 ${n.wind_speed_10m} km/h\n\n${d.time.map((t, i) => `📅 ${t}: ${sky(d.weather_code[i])} ${d.temperature_2m_min[i]}–${d.temperature_2m_max[i]}°C ☔ ${d.precipitation_probability_max[i]}%`).join('\n')}`);
});

cmd({ name: 'currency', alias: ['fx', 'usd'], react: '💱', category: 'search', desc: 'මුදල් මාරු ගණන්', usage: 'currency 100 USD LKR' }, async (c) => {
  const amount = Number(c.args.find((a) => /^\d+(\.\d+)?$/.test(a)) || 1);
  const [from = 'USD', to = 'LKR'] = c.args.filter((a) => /^[a-z]{3}$/i.test(a)).map((a) => a.toUpperCase());
  const d = await getJson(`https://open.er-api.com/v6/latest/${from}`);
  const rate = d.rates?.[to];
  if (!rate) throw new UserError('Currency code එක වැරදියි. උදා: USD, LKR, INR, EUR');
  return c.reply(`💱 *${amount.toLocaleString('en')} ${from} = ${(amount * rate).toLocaleString('en', { maximumFractionDigits: 2 })} ${to}*\n🕒 ${d.time_last_update_utc.slice(0, 16)}\n_Bank එකේ ගාණ ටිකක් වෙනස් වෙන්න පුළුවන්._`);
});

cmd({ name: 'define', alias: ['dict', 'meaning'], react: '📖', category: 'search', desc: 'English වචනයක තේරුම', usage: 'define serendipity' }, async (c) => {
  const q = need(c, 'English වචනයක් දෙන්න.');
  const [w] = await getJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${q}`).catch((e) => { throw e.status === 404 ? new UserError('වචනය හම්බවුණේ නෑ.') : e; });
  return c.reply(`📖 *${w.word}* ${w.phonetic || ''}\n\n${w.meanings.slice(0, 3).map((m) => `_${m.partOfSpeech}_\n${m.definitions.slice(0, 2).map((x) => `▫️ ${x.definition}`).join('\n')}`).join('\n\n')}`);
});

cmd({ name: 'movie', alias: ['film', 'imdb'], react: '🎬', category: 'search', desc: 'Movie එකක විස්තර සහ rating', usage: 'movie Inception' }, async (c) => {
  const q = need(c, 'Movie එකේ නම දෙන්න.');
  if (!c.config.omdbKey) throw new UserError('මේකට OMDB_API_KEY එකක් ඕන (free): https://www.omdbapi.com/apikey.aspx');
  const m = await getJson(`https://www.omdbapi.com/?t=${q}&apikey=${encodeURIComponent(c.config.omdbKey)}`);
  if (m.Response === 'False') throw new UserError('Movie එක හම්බවුණේ නෑ.');
  const caption = `🎬 *${m.Title}* (${m.Year})\n⭐ ${m.imdbRating}/10  •  ⏰ ${m.Runtime}\n🎭 ${m.Genre}\n🎥 ${m.Director}\n👥 ${m.Actors}\n\n${m.Plot}`;
  return /^https/.test(m.Poster) ? c.send({ image: { url: m.Poster }, caption }, { quoted: c.m.msg }).catch(() => c.reply(caption)) : c.reply(caption);
});
cmd({ name: 'tv', alias: ['series'], react: '📺', category: 'search', desc: 'TV series එකක විස්තර', usage: 'tv Dark' }, async (c) => {
  const q = need(c, 'Series එකේ නම දෙන්න.');
  const s = await getJson(`https://api.tvmaze.com/singlesearch/shows?q=${q}&embed=nextepisode`).catch((e) => { throw e.status === 404 ? new UserError('Series එක හම්බවුණේ නෑ.') : e; });
  const next = s._embedded?.nextepisode;
  return c.reply(`📺 *${s.name}* (${s.premiered?.slice(0, 4) || '?'})\n⭐ ${s.rating?.average ?? '-'}  •  ${s.status}\n🎭 ${s.genres.join(', ') || '-'}\n${next ? `⏭️ ඊළඟ episode: ${next.airdate} (S${next.season}E${next.number})\n` : ''}\n${decode(s.summary || '').slice(0, 800)}\n\n🔗 ${s.url}`);
});
