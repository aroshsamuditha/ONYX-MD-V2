// Sri Lanka time: always UTC+5:30, with no daylight saving.
const OFFSET = 330 * 60_000; const DAY = 864e5;
export const local = (t = Date.now()) => { const d = new Date(t + OFFSET); return { h: d.getUTCHours(), m: d.getUTCMinutes(), day: d.getUTCDay(), date: d.toISOString().slice(0, 10) }; };
export const startOfDay = (t) => Math.floor((t + OFFSET) / DAY) * DAY - OFFSET;

/** "8am", "8:30pm", "20:15", "8.30 am" → { h, m, rest } */
export function parseClock(text) {
  const x = String(text).match(/^\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?(?=\s|$)\s*([\s\S]*)$/i);
  if (!x || (!x[2] && !x[3])) return null;
  let h = Number(x[1]); const m = Number(x[2] || 0); const ap = x[3]?.toLowerCase();
  if (m > 59 || (ap ? h < 1 || h > 12 : h > 23)) return null;
  if (ap) h = (h % 12) + (ap === 'pm' ? 12 : 0);
  return { h, m, rest: x[4].trim() };
}
export const showClock = (h, m) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;

/** The next time after `now`. days: list of weekdays (0 = Sunday), or null for any day. */
export function nextTime(h, m, days = null, now = Date.now()) {
  for (let i = 0; i <= 7; i += 1) {
    const t = startOfDay(now) + i * DAY + (h * 60 + m) * 60_000;
    if (t > now && (!days || days.includes(local(t).day))) return t;
  }
  return null;
}
