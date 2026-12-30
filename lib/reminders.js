export function startReminders({ db, state, every = 15_000 }) {
  const tick = async () => {
    if (state.status !== 'open') return;
    const due = db.data.reminders.filter((r) => r.at <= Date.now());
    if (!due.length) return;
    db.data.reminders = db.data.reminders.filter((r) => r.at > Date.now());
    db.save();
    for (const r of due) {
      await state.sock.sendMessage(r.chat, { text: `⏰ *මතක් කිරීම*\n@${r.user.split('@')[0]} ${r.text}`, mentions: [r.user] })
        .catch((e) => console.error('Reminder failed:', e.message));
    }
  };
  setInterval(() => tick().catch((e) => console.error(e.message)), every).unref();
  return tick;
}
