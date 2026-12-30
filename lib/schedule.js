import { nextTime } from './clock.js';
import { sleep } from './util.js';

export const list = (db) => (db.data.schedules ??= []);
const LATE = 60 * 60_000; // a message more than an hour late is not sent

export function startSchedules({ db, state, every = 15_000, gap = 1500 }) {
  let busy = false;
  const tick = async (now = Date.now()) => {
    if (busy || state.status !== 'open') return;
    busy = true;
    try {
      for (const s of list(db).filter((x) => x.at <= now)) {
        const late = now - s.at > LATE;
        // Move it forward before sending, so a crash can never send the same message again and again.
        s.at = s.repeat === 'once' ? null : nextTime(s.h, s.m, s.days, now);
        db.data.schedules = list(db).filter((x) => x.at); db.save();
        if (late) continue;
        try { await state.sock.sendMessage(s.chat, { text: s.text }); s.fails = 0; } catch (e) {
          console.error('[schedule]', e.message); s.fails = (s.fails || 0) + 1;
          if (s.fails >= 5) { db.data.schedules = list(db).filter((x) => x.id !== s.id); db.save(); }
        }
        await sleep(gap);
      }
    } finally { busy = false; }
  };
  setInterval(() => tick().catch((e) => console.error('[schedule]', e.message)), every).unref();
  return tick;
}
