import { cmd, listen } from '../lib/commands.js';
import { tag } from '../lib/message.js';
import { bestMove, draw, winner } from '../lib/ttt.js';
import { UserError, getJson, pick, sleep } from '../lib/util.js';

const TTL = 5 * 60_000;
export const live = (c) => { const g = c.state.games.get(c.chat); if (g && Date.now() - g.at > TTL) { c.state.games.delete(c.chat); return null; } return g || null; };
export const start = (c, game) => { if (live(c)) throw new UserError(`මේ chat එකේ game එකක් යනවා. ${c.config.prefix}endgame`); c.state.games.set(c.chat, { ...game, at: Date.now() }); };
export const point = (c) => { const u = c.db.user(c.userId); u.score = (u.score || 0) + 1; u.name = c.name; c.db.save(); return u.score; };

cmd({ name: 'ttt', alias: ['tictactoe', 'xo'], react: '❌', category: 'games', desc: 'X-O සෙල්ලම: bot එක්ක හරි යාළුවෙක් එක්ක හරි', usage: 'ttt | ttt @යාළුවා' }, (c) => {
  const other = c.m.mentions[0] || c.m.quoted?.sender || null;
  if (other && c.m.ids.has(other)) throw new UserError('තමන් එක්කම සෙල්ලම් කරන්න බෑ 😄');
  const rival = other && ![c.m.me, c.m.meLid].includes(other) ? other : null;
  start(c, { type: 'ttt', board: Array(9).fill(null), x: c.sender, o: rival, turn: 'X' });
  return c.send({ text: `❌ ${tag(c.sender)}  vs  ⭕ ${rival ? tag(rival) : 'ONYX'}\n\n${draw(Array(9).fill(null))}\n\n1-9 අංකයක් ගහන්න.`, mentions: [c.sender, rival].filter(Boolean) });
});
cmd({ name: 'guess', react: '🔢', category: 'games', desc: '1-100 අංකය හොයන්න' }, (c) => { start(c, { type: 'guess', n: 1 + Math.floor(Math.random() * 100), tries: 0 }); return c.reply('🔢 මම 1-100 අතර අංකයක් හිතුවා. හොයන්න!'); });
cmd({ name: 'quiz', alias: ['trivia'], react: '❓', category: 'games', cooldown: 6, desc: 'දැනුම ප්‍රශ්න (English)' }, async (c) => {
  if (live(c)) throw new UserError(`මේ chat එකේ game එකක් යනවා. ${c.config.prefix}endgame`);
  const { results } = await getJson('https://opentdb.com/api.php?amount=1&type=multiple&encode=url3986');
  if (!results?.length) throw new UserError('ප්‍රශ්නයක් ගන්න බැරි වුණා.');
  const q = results[0]; const right = decodeURIComponent(q.correct_answer);
  const options = [right, ...q.incorrect_answers.map(decodeURIComponent)].sort(() => Math.random() - 0.5);
  start(c, { type: 'quiz', answer: options.indexOf(right), right, tried: new Set() });
  return c.send({ text: `❓ *${decodeURIComponent(q.question)}*\n\n${options.map((o, i) => `*${'ABCD'[i]}.* ${o}`).join('\n')}\n\nA, B, C, D එකක් ගහන්න. එක්කෙනෙක්ට එක වාරයයි.` });
});
cmd({ name: 'endgame', category: 'games', desc: 'Game එක නවත්තන්න' }, (c) => { const had = c.state.games.delete(c.chat); return c.reply(had ? '🏁 Game එක ඉවරයි.' : 'Game එකක් නෑ.'); });
cmd({ name: 'top', alias: ['leaderboard'], react: '🏆', category: 'games', desc: 'වැඩියෙන්ම දිනපු අය' }, (c) => {
  const list = Object.values(c.db.data.users).filter((u) => u.score).sort((a, b) => b.score - a.score).slice(0, 10);
  return c.reply(list.length ? `🏆 *Top players*\n${list.map((u, i) => `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} ${u.name}: ${u.score}`).join('\n')}` : 'තාම කවුරුත් දිනලා නෑ.');
});

listen(async (c) => {
  if (c.isCommand || !c.text) return;
  const g = live(c); if (!g) return;
  const t = c.text.trim().toLowerCase();
  if (g.type === 'quiz' && /^[a-d]$/.test(t)) {
    if (g.tried.has(c.userId)) return true;
    g.tried.add(c.userId);
    if ('abcd'.indexOf(t) !== g.answer) { await c.react('❌'); if (!c.isGroup) { c.state.games.delete(c.chat); await c.reply(`❌ හරි උත්තරය: *${g.right}*`); } return true; }
    c.state.games.delete(c.chat); await c.reply(`🎉 හරි! *${g.right}*\n🏆 ලකුණු: ${point(c)}`); return true;
  }
  if (g.type === 'guess' && /^\d{1,3}$/.test(t)) {
    g.tries += 1; g.at = Date.now(); const n = Number(t);
    if (n === g.n) { c.state.games.delete(c.chat); await c.reply(`🎉 හරි! ${g.n}. වාර ${g.tries}යි.\n🏆 ලකුණු: ${point(c)}`); } else await c.reply(n < g.n ? '⬆️ තව ලොකුයි' : '⬇️ තව පොඩියි');
    return true;
  }
  if (g.type === 'ttt' && /^[1-9]$/.test(t)) {
    const player = g.turn === 'X' ? g.x : g.o;
    if (!c.m.ids.has(player)) return;
    const i = Number(t) - 1; if (g.board[i]) { await c.reply('ඒ කොටුව පිරිලා.'); return true; }
    g.board[i] = g.turn; g.at = Date.now(); let w = winner(g.board);
    if (!w && !g.o) { g.board[bestMove(g.board)] = 'O'; w = winner(g.board); } else if (!w) g.turn = g.turn === 'X' ? 'O' : 'X';
    let text = draw(g.board); const mentions = [];
    if (w) {
      c.state.games.delete(c.chat);
      if (w === 'draw') text += '\n\n🤝 සමයි!'; else if (w === 'O' && !g.o) text += '\n\n🤖 ONYX දින්නා!'; else { mentions.push(c.sender); text += `\n\n🎉 ${tag(c.sender)} දින්නා!\n🏆 ලකුණු: ${point(c)}`; }
    } else if (g.o) { const next = g.turn === 'X' ? g.x : g.o; mentions.push(next); text += `\n\n${g.turn === 'X' ? '❌' : '⭕'} ${tag(next)} ගේ වාරය`; }
    await c.send({ text, mentions }); return true;
  }
}, 30);

cmd({ name: 'flip', alias: ['coin'], category: 'games', desc: 'කාසියක් උඩ දාන්න' }, (c) => c.reply(pick(['🪙 අගය', '🪙 සිරස'])));
cmd({ name: 'dice', alias: ['roll'], category: 'games', desc: 'දාදු කැටය' }, (c) => c.reply(`🎲 ${1 + Math.floor(Math.random() * 6)}`));
cmd({ name: '8ball', category: 'games', desc: 'ඔව්/නෑ ප්‍රශ්නයක් අහන්න', usage: '8ball මම විභාගේ පාස්ද?' }, (c) => c.reply(`🎱 ${pick(['අනිවාර්යයෙන්ම ඔව්!', 'ඔව් වගේ.', 'හ්ම්... හිතන්න ඕන.', 'පස්සේ අහන්න.', 'නෑ වගේ.', 'කොහෙත්ම නෑ 😅'])}`));
cmd({ name: 'choose', alias: ['pick'], category: 'games', desc: 'එකක් තෝරලා දෙන්න', usage: 'choose කොත්තු | බත් | රොටී' }, (c) => { const l = c.q.split('|').map((s) => s.trim()).filter(Boolean); if (l.length < 2) throw new UserError('උදා: choose කොත්තු | බත්'); return c.reply(`👉 *${pick(l)}*`); });
const TRUTH = ['අන්තිමට ඇඬුවේ ඇයි?', 'කාටවත් කියලා නැති රහසක් කියන්න.', 'මේ group එකේ වැඩියෙන්ම විශ්වාස කරන්නේ කාවද?', 'Phone එකේ අන්තිමට search කළේ මොකක්ද?', 'පොඩි කාලේ කරපු ලොකුම විකාරේ?', 'වැඩියෙන්ම බය මොකටද?'];
const DARE = ['සින්දු කෑල්ලක් voice එකකින් යවන්න 🎤', 'විනාඩි 10කට profile photo එක කාටූන් එකක් කරන්න.', 'අන්තිමට ගත්ත (හොඳ) photo එක දාන්න.', 'ඊළඟ messages 5 කවියෙන් ගහන්න.', 'ළඟ ඉන්න කෙනෙක්ට compliment එකක් දෙන්න.', 'Emoji 5කින් දවස විස්තර කරන්න.'];
cmd({ name: 'truth', category: 'games', desc: 'Truth ප්‍රශ්නයක්' }, (c) => c.reply(`🤫 *Truth:* ${pick(TRUTH)}`));
cmd({ name: 'dare', category: 'games', desc: 'Dare එකක්' }, (c) => c.reply(`🔥 *Dare:* ${pick(DARE)}`));
cmd({ name: 'hack', react: '💻', category: 'games', cooldown: 30, desc: 'බොරු hack විහිළුව 😄' }, async (c) => {
  const sent = await c.reply('💻 *AROSH HACK SERVER...*');
  for (const n of [10, 40, 70, 100]) { await sleep(1200); await c.send({ text: `💻 [${'▓'.repeat(n / 10)}${'▒'.repeat(10 - n / 10)}] ${n}%`, edit: sent.key }); }
  await sleep(1000); await c.send({ text: '✅ Hack complete!\n\n😂 විහිළුවක්. මුකුත් hack වුණේ නෑ.', edit: sent.key });
});
