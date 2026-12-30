/** Things kept only in memory. Every list has a limit so the bot can run for weeks. */
export function createState({ maxMessages = 1500 } = {}) {
  const messages = new Map();
  return {
    startedAt: Date.now(), status: 'starting', sock: null, greeted: false,
    groups: new Map(), cooldowns: new Map(), games: new Map(), messages,
    remember(msg) {
      messages.set(msg.key.id, msg);
      if (messages.size > maxMessages) messages.delete(messages.keys().next().value);
    },
  };
}
