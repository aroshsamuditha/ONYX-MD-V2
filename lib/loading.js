// The "working on it" message: one message that is edited while a slow job runs.
const WIDTH = 8;
const WAIT = 900; // quick answers need no loading message
/** A block that runs from side to side. It shows that work is going on, not how much is left. */
export function frame(n) {
  const span = WIDTH - 3; const at = span - Math.abs((n % (span * 2)) - span);
  return Array.from({ length: WIDTH }, (_, i) => (i >= at && i < at + 3 ? '▰' : '▱')).join('');
}
/** A real progress bar, for jobs whose size is known. p is 0 to 1. */
export const bar = (p) => { const full = Math.round(Math.min(1, Math.max(0, p)) * 10); return `${'▰'.repeat(full)}${'▱'.repeat(10 - full)} ${Math.round(p * 100)}%`; };

const LABELS = {
  song: '🔎 සින්දුව හොයනවා', video: '🔎 Video එක හොයනවා', yts: '🔎 YouTube එකේ හොයනවා',
  tt: '🎁 TikTok එක බලනවා', ttmp3: '🎶 සද්දේ ගන්නවා', gdrive: '📥 File එක ගන්නවා', apk: '🔎 App එක හොයනවා',
  freemovie: '🎞️ Films හොයනවා', film: '🎬 Movie එක හොයනවා', tv: '📺 Series එක හොයනවා',
  sticker: '🏷️ Sticker එක හදනවා', toimg: '🖼️ Photo එක හදනවා', tomp3: '🎧 MP3 එක හදනවා', tovoice: '🎙️ Voice එක හදනවා', tts: '🗣️ කතාව හදනවා',
  ai: '🤖 හිතනවා', imagine: '🎨 Photo එක අඳිනවා', transcribe: '📝 අහගෙන ලියනවා', summary: '📋 Messages කියවනවා',
  latestnews: '📰 News ගන්නවා', wiki: '📚 Wikipedia එකේ හොයනවා', weather: '🌦️ කාලගුණය බලනවා', roast: '🔥 Roast එක හදනවා', essay: '✍️ රචනාව කියවනවා', explain: '💡 සරලව ලියනවා', flashcard: '🃏 Cards හදනවා', word: '🔤 වචන ගන්නවා', graph: '📈 Graph එක අඳිනවා', meme: '😂 Meme එක හදනවා', ship: '💞 ගණන් හදනවා',
  hook: '🪝 Hooks ලියනවා', script: '📝 Script එක ලියනවා', ideas: '💡 Ideas හොයනවා', answers: '💬 උත්තර ලියනවා', cover: '🖼️ Cover එක හදනවා', watermark: '💧 Watermark එක දානවා',
  check: '🩺 Check කරනවා', setpp: '🖼️ Profile photo එක දානවා', caption: '✍️ Caption එක ලියනවා', removebg: '✂️ Background එක අයින් කරනවා',
  today: '🌅 අද දවස බලනවා', cricket: '🏏 Scores ගන්නවා', fuel: '⛽ තෙල් මිල ගන්නවා', gold: '🥇 රත්තරන් මිල ගන්නවා', holiday: '🗓️ නිවාඩු බලනවා', alert: '⚠️ අනතුරු ඇඟවීම් බලනවා',
};
export const labelFor = (name) => LABELS[name] || null;

export function createLoader(c, label, { wait = WAIT, every = 1500 } = {}) {
  let text = label; let key = null; let n = 0; let timer; let stopped = false; let last = Promise.resolve();
  const show = () => `⏳ *${text}...*\n${frame(n)}`;
  const tick = async () => {
    try {
      if (!key) key = (await c.reply(show())).key;
      else { n += 1; await c.send({ text: show(), edit: key }); }
    } catch { /* the job matters more than the effect */ }
    // Edits are messages too, so a long job is updated less often and then left alone.
    if (!stopped && n < 40) { timer = setTimeout(run, n < 8 ? every : every * 4); timer.unref?.(); }
  };
  const run = () => { last = tick(); };
  timer = setTimeout(run, wait); timer.unref?.();
  return {
    step: (t) => { text = t; },
    async end(ok) {
      stopped = true; clearTimeout(timer);
      await last; clearTimeout(timer);
      if (key) await c.send({ text: ok ? '✅ *ඉවරයි!*' : '❌ *බැරි වුණා*', edit: key }).catch(() => {});
    },
  };
}

/** Runs a job with the effect. A job started inside another one only changes the words of the first. */
export async function withLoading(c, label, job, options) {
  if (!label || !c.setting?.('loading')) return job(c);
  if (c.loader) { c.loader.step(label); return job(c); }
  const loader = createLoader(c, label, options);
  c.loader = loader;
  let ok = false;
  try { const out = await job(c); ok = true; return out; } finally { c.loader = null; await loader.end(ok); }
}
