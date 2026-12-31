import fs from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { UserError, getJson, request } from './util.js';

/**
 * Free films from the Internet Archive.
 * Anyone can upload there and write "public domain" on a new film, so the label alone is not believed:
 *  - up to OLD: the copyright has ended in the USA
 *  - up to MID: only in the reviewed film collection, with the older public-domain mark
 *  - newer: only films whose makers are known to have released them
 */
const OLD = 1930; const MID = 1977;
const PD = 'licenses/publicdomain';
const FILMS = ['feature_films', 'silent_films', 'classic_cartoons'];
const OPEN = 'open-film-trust';
export const RELEASED = ['Sita_Sings_the_Blues', 'Sintel', 'BigBuckBunny_124', 'BigBuckBunny_328', 'StarWreckInThePirkining', 'Decay2012-TheLhcZombieFilmfullFilm'];
const SKIP = /\b(sex|nud\w*|erotic\w*|porn\w*|xxx|adults?|trailer|commentary|rifftrax|review|colou?ri[sz]ed)\b/i;

const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const first = (v) => String(list(v)[0] ?? '');
const quote = (w) => w.replace(/[^\p{L}\p{M}\p{N}]/gu, '');

export function isFree(m) {
  const id = first(m.identifier); const title = first(m.title); const inn = list(m.collection);
  if (SKIP.test(title)) return false;
  if (RELEASED.includes(id) || inn.includes(OPEN)) return true;
  // Every year that is written anywhere must be old enough, not only the one the uploader filled in.
  const years = [first(m.year) || first(m.date), ...(title.match(/\b(18|19|20)\d\d\b/g) || [])].map((x) => parseInt(x, 10)).filter(Boolean);
  if (!years.length || !inn.some((x) => FILMS.includes(x))) return false;
  const year = Math.max(...years);
  return year <= OLD || (year <= MID && inn.includes('feature_films') && first(m.licenseurl).includes(PD));
}

export function searchUrl(text, rows = 60) {
  const words = text.split(/\s+/).map(quote).filter(Boolean).slice(0, 8);
  const any = FILMS.join(' OR ');
  const q = ['mediatype:movies', ...(words.length ? [`title:(${words.map((w) => `"${w}"`).join(' AND ')})`] : []),
    `((collection:(${any}) AND year:[1890 TO ${OLD}]) OR (collection:feature_films AND year:[${OLD + 1} TO ${MID}]) OR collection:${OPEN} OR identifier:(${RELEASED.map((x) => `"${x}"`).join(' OR ')}))`].join(' AND ');
  const p = new URLSearchParams({ q, rows, output: 'json' });
  for (const f of ['identifier', 'title', 'year', 'licenseurl', 'collection']) p.append('fl[]', f);
  p.append('sort[]', 'downloads desc');
  return `https://archive.org/advancedsearch.php?${p}`;
}

export async function findFilms(text, max = 8) {
  const docs = (await getJson(searchUrl(text))).response?.docs || [];
  const seen = new Set(); const out = [];
  for (const d of docs) {
    const title = first(d.title).replace(/\s+/g, ' ').trim(); const key = title.toLowerCase().replace(/\W+/g, '');
    if (!isFree(d) || seen.has(key)) continue;
    seen.add(key); out.push({ id: d.identifier, title, year: first(d.year) });
    if (out.length >= max) break;
  }
  return out;
}

const seconds = (v) => (String(v || '').includes(':') ? String(v).split(':').reduce((a, x) => a * 60 + Number(x), 0) : Number(v) || 0);
const plain = (s) => s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\n{2,}/g, '\n').trim();

/** One MP4 for each quality of the main film, best first. Clips and extra parts are left out. */
export function qualities(files) {
  const all = files.filter((f) => /\.(mp4|m4v)$/i.test(f.name) && Number(f.size) > 0 && f.private !== 'true')
    .map((f) => ({ name: f.name, size: Number(f.size), height: Number(f.height) || 0, seconds: seconds(f.length) }));
  const longest = Math.max(0, ...all.map((f) => f.seconds));
  const main = all.filter((f) => f.seconds >= longest * 0.95).sort((a, b) => b.height - a.height || a.size - b.size);
  // A lower quality is only worth showing when it is also smaller.
  const out = [];
  for (const f of main) if (!out.length || f.size < out.at(-1).size) out.push(f);
  return out;
}

export async function filmDetails(id) {
  const data = await getJson(`https://archive.org/metadata/${encodeURIComponent(id)}`);
  const m = data.metadata;
  if (!m || data.is_dark || !isFree(m)) throw new UserError('මේ film එක දැන් ගන්න බෑ. වෙන එකක් තෝරන්න.');
  const files = qualities(data.files || []);
  return { id, title: first(m.title).trim(), year: first(m.year), about: plain(list(m.description).join('\n')).slice(0, 500), files, seconds: files[0]?.seconds || 0, image: `https://archive.org/services/img/${encodeURIComponent(id)}`, page: `https://archive.org/details/${id}` };
}
export const fileUrl = (id, name) => `https://archive.org/download/${encodeURIComponent(id)}/${name.split('/').map(encodeURIComponent).join('/')}`;

/** Saves straight to disk, so a big film does not fill the memory. */
export async function saveFile(url, to, { size, max, onProgress = () => {} }) {
  const res = await request(url, { timeout: 60 * 60_000 });
  let got = 0;
  const count = new Transform({ transform(chunk, _, next) {
    got += chunk.length;
    if (got > max) { next(new UserError('File එක ලොකු වැඩියි.')); return; }
    onProgress(got / size); next(null, chunk);
  } });
  await pipeline(Readable.fromWeb(res.body), count, fs.createWriteStream(to));
  if (got < size) throw new UserError('Download එක මැදදී නතර වුණා.');
}
