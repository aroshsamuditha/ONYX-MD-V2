const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const winner = (b) => LINES.find(([x, y, z]) => b[x] && b[x] === b[y] && b[x] === b[z]) ? b[LINES.find(([x, y, z]) => b[x] && b[x] === b[y] && b[x] === b[z])[0]] : b.every(Boolean) ? 'draw' : null;
const NUM = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
export const draw = (b) => [0, 3, 6].map((r) => [0, 1, 2].map((k) => ({ X: '❌', O: '⭕' })[b[r + k]] || NUM[r + k]).join('')).join('\n');
/** Best move for the bot (O), found by checking every game that can follow. */
export function bestMove(b) {
  const score = (board, turn) => {
    const w = winner(board);
    if (w) return w === 'O' ? 1 : w === 'X' ? -1 : 0;
    const s = board.map((v, i) => (v ? null : score(board.with(i, turn), turn === 'O' ? 'X' : 'O'))).filter((v) => v !== null);
    return turn === 'O' ? Math.max(...s) : Math.min(...s);
  };
  const free = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  if (free.length >= 8) return b[4] ? 0 : 4;
  return free.map((i) => [score(b.with(i, 'O'), 'X'), i]).sort((x, y) => y[0] - x[0])[0][1];
}
