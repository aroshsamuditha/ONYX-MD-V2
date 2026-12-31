// School things that happen by the clock: exam countdown, daily quiz, words of the day and study timer.
import { local, nextTime } from './clock.js';
import { tag } from './message.js';

export const schoolStore = (db) => (db.data.school ??= { exam: {}, custom: {}, quiz: {}, word: {}, timer: {} });

/** Dates announced by the Department of Examinations in August 2026. */
export const EXAMS = [
  { id: 'grade5', name: '5 ශ්‍රේණිය ශිෂ්‍යත්වය', date: '2027-08-01' },
  { id: 'al', name: 'A/L 2027', date: '2027-08-03' },
  { id: 'git', name: 'GIT 2027', date: '2027-10-24' },
  { id: 'ol', name: 'O/L 2027', date: '2027-12-07' },
];
export const daysTo = (date, now = Date.now()) => Math.round((Date.parse(date) - Date.parse(local(now).date)) / 864e5);
const PUSH = ['අද කරන පොඩි දේ, විභාගෙදි ලොකු දෙයක් වෙනවා. 💪', 'එක පාඩමක් හරි අද ඉවර කරමු. 📚', 'Past paper එකක් අද? ✍️', 'Phone එක පැත්තකින් තියලා විනාඩි 25ක්. ⏳', 'ඊයෙට වඩා ටිකක් හොඳට. ඒ ඇති. 🌱', 'අමාරු පාඩමෙන් පටන් ගන්න, ඉතුරු ටික ලේසියි. 🔥', 'නිදාගන්න එකත් පාඩම් කරනවා වගේම වැදගත්. 😴'];
export function examText(db, chat, now = Date.now(), only = null) {
  const all = [...EXAMS, ...(schoolStore(db).custom[chat] || [])].filter((x) => (!only?.length || only.includes(x.id)) && daysTo(x.date, now) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  if (!all.length) return null;
  return `🎓 *විභාගයට තව...*\n\n${all.map((x) => { const d = daysTo(x.date, now); return `▫️ ${x.name}: *${d ? `දවස් ${d}` : 'අද! 🍀'}*\n     ${x.date}`; }).join('\n')}\n\n${PUSH[Math.floor(Date.parse(local(now).date) / 864e5) % PUSH.length]}`;
}

/** word | part | meaning | example */
export const WORDS = `achieve|v|අත්පත් කරගන්නවා|She worked hard to achieve her goal.
advice|n|උපදෙස්|He gave me good advice.
afford|v|වියදම් දරන්න පුළුවන් වෙනවා|We cannot afford a new car.
ancient|adj|පුරාණ|Anuradhapura is an ancient city.
announce|v|ප්‍රකාශ කරනවා|They will announce the results today.
appreciate|v|අගය කරනවා|I really appreciate your help.
arrange|v|පිළිවෙළට සකස් කරනවා|Please arrange the chairs.
attempt|n/v|උත්සාහය / උත්සාහ කරනවා|It was my first attempt.
avoid|v|මගහරිනවා|Avoid junk food before the match.
benefit|n|වාසිය, ප්‍රයෝජනය|Sleep has many benefits.
borrow|v|ණයට ගන්නවා|Can I borrow your pen?
brave|adj|නිර්භීත|The brave girl saved the dog.
calm|adj|සන්සුන්|Stay calm during the exam.
cancel|v|අවලංගු කරනවා|They had to cancel the trip.
careless|adj|නොසැලකිලිමත්|A careless mistake cost me marks.
celebrate|v|සමරනවා|We celebrate New Year in April.
challenge|n|අභියෝගය|Maths is a challenge for me.
climate|n|දේශගුණය|The climate is changing.
compare|v|සංසන්දනය කරනවා|Compare the two pictures.
complain|v|පැමිණිලි කරනවා|He never complains.
confident|adj|විශ්වාසයෙන් යුතු|Be confident when you speak.
confuse|v|පටලවනවා, අවුල් කරනවා|These words confuse me.
consider|v|සලකා බලනවා|Please consider my idea.
curious|adj|දැනගන්න ආසාවෙන් ඉන්න|Children are curious.
damage|n/v|හානිය / හානි කරනවා|The flood caused great damage.
decide|v|තීරණය කරනවා|I decided to stay home.
delay|n/v|ප්‍රමාදය / පමා කරනවා|The train had a long delay.
describe|v|විස්තර කරනවා|Describe your village.
develop|v|දියුණු කරනවා|Reading develops your mind.
disappear|v|අතුරුදහන් වෙනවා|The moon disappeared behind the clouds.
discover|v|සොයාගන්නවා|Scientists discovered a new frog.
earn|v|උපයනවා|She earns money by teaching.
effort|n|උත්සාහය, වෙහෙස|Success needs effort.
encourage|v|දිරිමත් කරනවා|My teacher encourages me.
environment|n|පරිසරය|We must protect the environment.
equal|adj|සමාන|Cut it into two equal parts.
escape|v|පැන යනවා, බේරෙනවා|The bird escaped from the cage.
experience|n|අත්දැකීම|It was a wonderful experience.
explain|v|පැහැදිලි කරනවා|Can you explain this sum?
failure|n|අසාර්ථකත්වය|Failure teaches us a lot.
famous|adj|ප්‍රසිද්ධ|Sigiriya is a famous place.
favourite|adj|ප්‍රියතම|Kottu is my favourite food.
focus|v|අවධානය යොමු කරනවා|Focus on one subject.
forgive|v|සමාව දෙනවා|Please forgive me.
generous|adj|ත්‍යාගශීලී|He is a generous man.
gradually|adv|ක්‍රමයෙන්|Her English gradually improved.
grateful|adj|කෘතඥ|I am grateful to my parents.
guess|v|අනුමාන කරනවා|Guess the answer.
honest|adj|අවංක|An honest person tells the truth.
ignore|v|නොසලකා හරිනවා|Do not ignore the warning.
imagine|v|හිතින් මවාගන්නවා|Imagine you can fly.
improve|v|වැඩිදියුණු කරනවා|I want to improve my writing.
increase|v|වැඩි කරනවා, වැඩි වෙනවා|Prices increased this year.
independent|adj|ස්වාධීන|Sri Lanka became independent in 1948.
injury|n|තුවාලය|He missed the match with an injury.
invent|v|නිපදවනවා|Who invented the telephone?
journey|n|ගමන|It was a long journey.
knowledge|n|දැනුම|Knowledge is power.
lazy|adj|කම්මැලි|The lazy cat slept all day.
lend|v|ණයට දෙනවා|Can you lend me a book?
memory|n|මතකය|She has a good memory.
necessary|adj|අත්‍යවශ්‍ය|Water is necessary for life.
notice|v|දකිනවා, අවධානය යොමු වෙනවා|Did you notice the change?
obey|v|කීකරු වෙනවා|Drivers must obey the rules.
opportunity|n|අවස්ථාව|This is a great opportunity.
patient|adj|ඉවසිලිවන්ත|Be patient with small children.
peaceful|adj|සාමකාමී|Our village is peaceful.
polite|adj|ආචාරශීලී|Always be polite to others.
popular|adj|ජනප්‍රිය|Cricket is a popular sport.
practise|v|පුහුණු වෙනවා|Practise English every day.
prefer|v|වඩා කැමති වෙනවා|I prefer tea to coffee.
prepare|v|සූදානම් වෙනවා|Prepare well for the exam.
prevent|v|වළක්වනවා|Vaccines prevent disease.
promise|n/v|පොරොන්දුව / පොරොන්දු වෙනවා|He kept his promise.
protect|v|ආරක්ෂා කරනවා|Protect your eyes from the sun.
proud|adj|ආඩම්බර|I am proud of my sister.
quality|n|ගුණාත්මකභාවය|Good quality shoes last long.
realize|v|තේරුම් යනවා|I realized my mistake.
recognize|v|අඳුනාගන්නවා|I did not recognize him.
reduce|v|අඩු කරනවා|Reduce the use of plastic.
refuse|v|ප්‍රතික්ෂේප කරනවා|She refused to go.
regret|v|පසුතැවෙනවා|I regret my words.
rely|v|විශ්වාසය තියනවා|You can rely on me.
repair|v|අලුත්වැඩියා කරනවා|He repaired the bicycle.
respect|n/v|ගෞරවය / ගරු කරනවා|Respect your elders.
responsible|adj|වගකිව යුතු|You are responsible for this.
result|n|ප්‍රතිඵලය|The results were good.
rural|adj|ග්‍රාමීය|He works in a rural school.
search|v|සොයනවා|They searched for the lost child.
similar|adj|සමාන ගතියක් ඇති|The two bags are similar.
solution|n|විසඳුම|There is a solution to every problem.
suddenly|adv|හදිසියේම|Suddenly it started to rain.
suggest|v|යෝජනා කරනවා|I suggest we leave early.
support|n/v|සහාය / සහාය දෙනවා|My friends support me.
surprise|n|පුදුමය|The party was a surprise.
temporary|adj|තාවකාලික|This is a temporary job.
tradition|n|සම්ප්‍රදාය|Kiribath is part of our tradition.
trust|n/v|විශ්වාසය / විශ්වාස කරනවා|I trust my best friend.
useful|adj|ප්‍රයෝජනවත්|This app is useful.
valuable|adj|වටිනා|Time is valuable.
victory|n|ජයග්‍රහණය|It was a great victory.
warn|v|අනතුරු අඟවනවා|He warned us about the dog.
waste|v|නාස්ති කරනවා|Do not waste water.
wisdom|n|ප්‍රඥාව|Grandparents have wisdom.`.split('\n').map((l) => { const [word, part, meaning, example] = l.split('|'); return { word, part, meaning, example }; });
/** Three new words each day, the same for everybody; the list starts again after 34 days or so. */
export function wordsFor(now = Date.now()) { const n = Math.floor(Date.parse(local(now).date) / 864e5); return [0, 1, 2].map((i) => WORDS[(n * 3 + i) * 37 % WORDS.length]); }
export const wordText = (list) => `🔤 *අද English වචන 3*\n\n${list.map((w, i) => `*${i + 1}. ${w.word}* _(${w.part})_\n     ${w.meaning}\n     “${w.example}”`).join('\n\n')}\n\nහැම වචනෙකින්ම තමන්ගේ වාක්‍යයක් ලියලා බලන්න ✍️`;

export const timerText = (t) => (t.phase === 'work' ? `📚 *පාඩම් වෙලාව!* (${t.round}/${t.rounds})\nවිනාඩි ${t.work}ක්. Phone එක පැත්තකින් තියන්න.` : `☕ *විවේකය!*\nවිනාඩි ${t.rest}ක්. නැගිටලා වතුර ටිකක් බොන්න.`);
/** The next step of a timer, or null when it is over. */
export function nextPhase(t, now) {
  if (t.phase === 'work') return t.round >= t.rounds ? null : { ...t, phase: 'rest', at: now + t.rest * 60_000 };
  return { ...t, phase: 'work', round: t.round + 1, at: now + t.work * 60_000 };
}

export const weekOf = (now) => { const d = local(now); return Math.floor((Date.parse(d.date) / 864e5 + 3) / 7); }; // Monday to Sunday
export function boardText(q) {
  const rows = Object.values(q.scores || {}).filter((x) => x.points).sort((a, b) => b.points - a.points).slice(0, 10);
  return `🏆 *සතියේ quiz leaderboard*${q.topic ? `\n📚 ${q.topic}` : ''}\n\n${rows.map((r, i) => `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} ${r.name}: ${r.points}`).join('\n') || 'තාම ලකුණු නෑ.'}`;
}
/** Runs the daily quiz of one chat, and adds the points to the week. */
export async function runQuiz({ db, state, chat, now = Date.now() }) {
  const q = schoolStore(db).quiz[chat]; if (!q) return;
  const { start } = await import('../plugins/study.js'); const { config } = await import('./config.js');
  const { sock } = state; const send = (content, options) => sock.sendMessage(chat, content, options);
  // The quiz normally starts from somebody's message; here there is none, so this stands in for it.
  const c = { sock, db, state, config: state.config || config, chat, isGroup: chat.endsWith('@g.us'), isOwner: false, userId: 'clock', name: 'ONYX', m: { me: sock.user.id.replace(/:\d+@/, '@'), fromMe: false, msg: undefined }, send, reply: (text) => send({ text: String(text) }), react: async () => {}, setting: (k) => db.data.settings[k] ?? (state.config || config)[k] };
  const asked = (q.asked || []).slice(-40);
  await send({ text: `🧠 *දවසේ quiz එක!*\n📚 ${q.topic}` });
  await start(c, async () => ({ topic: true, text: `${q.topic}${asked.length ? `\n(Do not ask these again: ${asked.join(' | ')})` : ''}` }), 5, (rows) => {
    const week = weekOf(now); if (q.week !== week) { q.week = week; q.scores = {}; }
    for (const r of rows) if (r.points) { const s = (q.scores[r.id] ??= { points: 0 }); s.points += r.points; s.name = r.name; }
  });
  q.asked = [...asked, ...(state.games.get(chat)?.list || []).map((x) => x.q.slice(0, 100))].slice(-40); db.save();
}

export async function school({ db, state, now, send, api = {} }) {
  const s = schoolStore(db); const LATE = 2 * 3600_000; const quiz = api.quiz || runQuiz;
  const due = (x) => { if (x.at > now) return false; const late = now - x.at > LATE; x.at = nextTime(x.h, x.m, null, now); db.save(); return !late; };
  for (const [chat, x] of Object.entries(s.exam)) if (due(x)) { const text = examText(db, chat, now, x.only); if (text) await send(chat, { text }, () => delete s.exam[chat]); else { delete s.exam[chat]; db.save(); } }
  for (const [chat, x] of Object.entries(s.word)) if (due(x)) await send(chat, { text: wordText(wordsFor(now)) }, () => delete s.word[chat]);
  for (const [chat, x] of Object.entries(s.quiz)) {
    // The board of a finished week is shown once, before the first quiz of the new one.
    if (!due(x)) continue;
    if (x.week !== undefined && x.week !== weekOf(now)) { if (Object.keys(x.scores || {}).length) await send(chat, { text: boardText(x) }); x.week = weekOf(now); x.scores = {}; db.save(); }
    // Not awaited: writing the questions takes a while, and other jobs must go on.
    Promise.resolve(quiz({ db, state, chat, now })).catch((e) => { console.error('[dailyquiz]', e.message); return send(chat, { text: '🧠 අද quiz එක හදන්න බැරි වුණා. හෙට හම්බවෙමු.' }); });
  }
  for (const [chat, t] of Object.entries(s.timer)) {
    if (t.at > now) continue;
    const people = Object.values(t.people); const next = now - t.at > 30 * 60_000 ? null : nextPhase(t, now);
    if (next) s.timer[chat] = next; else delete s.timer[chat];
    db.save();
    await send(chat, { text: `${next ? timerText(next) : `🎉 *ඉවරයි!* වාර ${t.round}ක් පාඩම් කළා, විනාඩි ${t.round * t.work}ක්. නියමයි!`}${people.length ? `\n\n${people.map(tag).join(' ')}` : ''}`, mentions: people }, () => delete s.timer[chat]);
  }
}
