/** Things kept only in memory. Every list has a limit so the bot can run for weeks. */
export function createState({ maxMessages = 1500 } = {}) {
  const messages = new Map();
  return {
    startedAt: Date.now(), status: 'starting', sock: null, greeted: false,
    polls: new Map(), groups: new Map(), cooldowns: new Map(), games: new Map(), messages,
    /** The bot's own polls are kept apart, so a busy group cannot push them out while people still vote. */
    pin(msg) { this.polls.set(msg.key.id, msg); if (this.polls.size > 200) this.polls.delete(this.polls.keys().next().value); },
    find(id) { return messages.get(id) || this.polls.get(id); },
    remember(msg) {
      messages.set(msg.key.id, msg);
      if (messages.size > maxMessages) messages.delete(messages.keys().next().value);
    },
  };
}
