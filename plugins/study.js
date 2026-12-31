import { askButtons } from '../lib/buttons.js';
import { cmd } from '../lib/commands.js';
import { ask } from '../lib/gemini.js';
import { makeMcq } from '../lib/mcq.js';
import { UserError, heavy } from '../lib/util.js';

const WAIT = 45_000; const LETTERS = 'ABCD';

function finish(c, quiz) {
  clearTimeout(quiz.timer); c.state.games.delete(c.chat);
  const rows = [...quiz.scores.values()].sort((a, b) => b.points - a.points);
  for (const r of rows) if (r.points) { const u = c.db.user(r.id); u.score = (u.score || 0) + r.points; u.name = r.name; }
  quiz.onEnd?.(rows); c.db.save();
  return c.send({ text: `🏁 *Quiz එක ඉවරයි!*\n\n${rows.length ? rows.map((r, i) => `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} ${r.name}: ${r.points}/${quiz.list.length}`).join('\n') : 'කවුරුත් උත්තර දුන්නේ නෑ.'}` });
}
const alive = (c, quiz) => c.state.games.get(c.chat) === quiz;

async function next(c, quiz) {
  if (!alive(c, quiz)) return;
  quiz.i += 1; quiz.at = Date.now(); quiz.tried = new Set();
  const x = quiz.list[quiz.i];
  if (!x) { await finish(c, quiz); return; }
  const { i } = quiz; const reveal = `✅ *${LETTERS[x.answer]}. ${x.options[x.answer]}*${x.why ? `\n💡 ${x.why}` : ''}`;
  const answer = (n) => async (y) => {
    if (!alive(y, quiz) || quiz.i !== i) return y.react('⌛');
    if (quiz.tried.has(y.userId)) return y.react('☝️');
    quiz.tried.add(y.userId);
    const s = quiz.scores.get(y.userId) || { id: y.userId, name: y.name, points: 0 }; quiz.scores.set(y.userId, s);
    const right = n === x.answer;
    if (!right && y.isGroup) return y.react('❌');
    clearTimeout(quiz.timer); quiz.done = i;
    if (right) s.points += 1;
    await y.reply(right ? `🎉 හරි ${y.name}!\n${reveal}` : `❌ වැරදියි.\n${reveal}`);
    return next(y, quiz);
  };
  await askButtons(c, { open: true, body: `📝 *${i + 1}/${quiz.list.length}*\n\n*${x.q}*\n\n${x.options.map((o, k) => `*${LETTERS[k]}.* ${o}`).join('\n')}${c.isGroup ? `\n\n_එක්කෙනෙක්ට එක වාරයයි. තත්පර ${WAIT / 1000}යි._` : ''}`, numbers: false, choices: x.options.map((_, k) => ({ text: LETTERS[k], run: answer(k) })) });
  if (!c.isGroup) return;
  quiz.timer = setTimeout(async () => {
    try { if (!alive(c, quiz) || quiz.i !== i || quiz.done === i) return; quiz.done = i; await c.send({ text: `⏰ වෙලාව ඉවරයි.\n${reveal}` }); await next(c, quiz); } catch (e) { console.error('[mcq]', e.message); }
  }, WAIT);
  quiz.timer.unref?.();
}

export async function start(c, material, count, onEnd = null) {
  const busy = () => { const g = c.state.games.get(c.chat); return g && Date.now() - g.at < 5 * 60_000; };
  if (busy()) throw new UserError(`මේ chat එකේ game එකක් යනවා. ${c.config.prefix}endgame`);
  await c.reply('🧠 ප්‍රශ්න හදනවා...');
  const list = await heavy(async () => makeMcq(await material(), count));
  if (busy()) throw new UserError('මේ අතරේ වෙන game එකක් පටන් ගත්තා.');
  const quiz = { type: 'mcq', list, i: -1, done: -1, at: Date.now(), scores: new Map(), tried: new Set(), timer: null, onEnd };
  c.state.games.set(c.chat, quiz);
  await next(c, quiz);
}

cmd({ name: 'study', alias: ['mcq', 'padam'], react: '🎓', category: 'ai', cooldown: 6, desc: 'Photo, PDF, note එකකට reply කරන්න: MCQ quiz, ගණන් විසඳන්න, photo → text', usage: 'study (photo / PDF / note එකකට reply) | study <මාතෘකාව>' }, (c) => {
  const src = [c.m, c.m.quoted].find((x) => x && (x.media === 'image' || x.mime === 'application/pdf'));
  const note = c.q || c.m.quoted?.text || '';
  if (!src && !note) throw new UserError(`Photo, PDF හෝ note එකකට reply කරලා *${c.config.prefix}study* ගහන්න.\nනැත්නම් මාතෘකාවක් දෙන්න: *${c.config.prefix}study ප්‍රභාසංස්ලේෂණය*`);
  let cached;
  const media = async () => (cached ??= src ? { buffer: await src.download(15), mime: src.mime || 'image/jpeg' } : undefined);
  const topic = !src && note.length < 80;
  const material = async () => ({ text: note, topic, media: await media() });
  const tell = (prompt, title, options = {}) => async (x) => { const m = await media(); return x.reply(`${title}\n\n${await heavy(() => ask(m ? prompt + (note ? `\n\n${note}` : '') : `${prompt}\n\n${note.slice(0, 15000)}`, { media: m, ...options }))}`); };
  return askButtons(c, { body: `🎓 *${src ? (src.media === 'image' ? 'Photo එකෙන්' : 'PDF එකෙන්') : topic ? note : 'Note එකෙන්'}*\n\nමොකද කරන්නේ?`, choices: [
    { text: '📝 MCQ ප්‍රශ්න 5', run: (x) => start(x, material, 5) }, { text: '📝 MCQ ප්‍රශ්න 10', run: (x) => start(x, material, 10) },
    { text: '📖 කෙටි සටහනක්', run: tell(topic ? 'මේ මාතෘකාව ගැන O/L, A/L විභාගෙට ඕන වැදගත්ම කරුණු ටික සිංහලෙන් කෙටි සටහනක් කරන්න.' : 'මේකෙන් විභාගෙට ඕන කරුණු ටික සිංහලෙන් කෙටි සටහනක් කරන්න.', '📖 *කෙටි සටහන*') },
    ...(topic ? [] : [{ text: '🧮 විසඳන්න', run: tell('මේකේ තියෙන ගණන / ප්‍රශ්නය පියවරෙන් පියවර සිංහලෙන් විසඳන්න. අන්තිමට උත්තරය වෙනම ලියලා, ඒක ආයෙ check කරන්න. අකුරු පැහැදිලි නැත්නම් ඒක කියන්න.', '🧮 *විසඳුම*', { think: 'medium', patience: 25_000 }) }]),
    ...(src ? [{ text: '🔤 Photo/PDF → text', run: tell('Copy out all the text you can see, exactly as written, in its own language. Mark unreadable words as [?]. Output only the text.', '🔤') }] : []),
  ] });
});
