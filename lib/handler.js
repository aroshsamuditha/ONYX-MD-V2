import { config } from './config.js';
import { pollAsk, takeVote } from './buttons.js';
import { findCommand, listeners } from './commands.js';
import { labelFor, withLoading } from './loading.js';
import { phoneOf, serialize } from './message.js';
import { UserError } from './util.js';

const sameUser = (p, ids) => [p.id, p.lid, p.phoneNumber].some((x) => x && ids.has(x));

export function createHandler({ sock, db, state }) {
  const conf = state.config || config; // a mini bot has its own owner
  const cooldowns = state.cooldowns;

  async function groupMeta(id) {
    const hit = state.groups.get(id);
    if (hit && Date.now() - hit.at < 5 * 60_000) return hit.meta;
    const meta = await sock.groupMetadata(id);
    state.groups.set(id, { meta, at: Date.now() });
    return meta;
  }

  async function buildContext(msg) {
    const m = serialize(sock, msg);
    if (!phoneOf(m.ids) && m.sender.endsWith('@lid')) {
      const pn = await sock.signalRepository?.lidMapping?.getPNForLID(m.sender).catch(() => null);
      if (pn) m.ids.add(pn.replace(/:\d+@/, '@'));
    }
    const phone = phoneOf(m.ids);
    // A vote carries no name, so the last name this person was seen with is used.
    const names = (state.names ??= new Map()); const who = phone || m.sender;
    if (msg.pushName) { if (names.size > 3000) names.clear(); names.set(who, msg.pushName); } else if (names.has(who)) m.name = names.get(who);
    const isOwner = m.fromMe || (phone !== null && conf.owners.includes(phone));
    let meta = null; let isAdmin = false; let isBotAdmin = false;
    if (m.isGroup) {
      meta = await groupMeta(m.chat).catch(() => null);
      const mine = new Set([m.me, m.meLid].filter(Boolean));
      isAdmin = Boolean(meta?.participants.find((p) => sameUser(p, m.ids))?.admin);
      isBotAdmin = Boolean(meta?.participants.find((p) => sameUser(p, mine))?.admin);
    }
    const mode = db.data.settings.mode || conf.mode;
    const send = (content, opts) => sock.sendMessage(m.chat, content, opts);
    const ctx = {
      sock, db, state, config: conf, m, meta, isAdmin, isBotAdmin, isOwner, phone, mode,
      chat: m.chat, sender: m.sender, userId: phone || m.sender, isGroup: m.isGroup, text: m.text, name: m.name,
      send,
      reply: (text, extra = {}) => send({ text: String(text), ...extra }, { quoted: msg }),
      react: (emoji) => send({ react: { text: emoji, key: msg.key } }).catch(() => {}),
      findMember: (jid) => meta?.participants.find((p) => sameUser(p, new Set([jid]))),
      /** A value the owner can change with buttons; the .env value is the default. */
      setting: (key) => db.data.settings[key] ?? conf[key],
      /**
       * Runs another command, for example from a button. Permissions are checked again for the person who tapped.
       * `source` is the first message, so its mentions and the message it replied to are kept.
       */
      run: (name, q = '', source = null) => {
        const m2 = source ? { ...m, mentions: source.mentions, quoted: source.quoted, media: source.media, download: source.download, node: source.node, mime: source.mime } : { ...m, quoted: undefined, mentions: [] };
        return runCommand(findCommand(name), { ...ctx, m: m2, command: name, q, args: q.split(/\s+/).filter(Boolean) });
      },
    };
    return ctx;
  }

  const allowed = (c) => c.isOwner || c.mode === 'public' || (c.mode === 'groups' && c.isGroup) || (c.mode === 'inbox' && !c.isGroup);

  function denial(command, c) {
    if (command.host && state.mini) return '🏠 මේක main bot එකේ විතරයි.';
    if (command.owner && !c.isOwner) return '🔒 මේක owner ට විතරයි.';
    if (command.group && !c.isGroup) return '👥 මේක group එකක විතරයි වැඩ කරන්නේ.';
    if (command.admin && !c.isAdmin && !c.isOwner) return '🛡️ මේක group admins ලට විතරයි.';
    if (command.botAdmin && !c.isBotAdmin) return '⚠️ මුලින්ම bot ව group admin කෙනෙක් කරන්න.';
    return null;
  }

  async function runCommand(command, c) {
    const no = denial(command, c);
    if (no) return c.reply(no);
    const key = `${c.userId}:${command.name}`;
    const now = Date.now();
    const left = Math.ceil(((cooldowns.get(key) || 0) - now) / 1000);
    if (!c.isOwner && left > 0) {
      // Say it once in words when the wait is long; a reaction alone looks as if the bot is working on it.
      if (left < 3 || cooldowns.get(`told|${key}`) > now) return c.react('⏳');
      cooldowns.set(`told|${key}`, now + left * 1000);
      return c.reply(`⏳ ඉක්මන් වැඩියි. තත්පර ${left}කින් ආයෙ ගහන්න.`);
    }
    if (cooldowns.size > 5000) for (const [k, t] of cooldowns) if (t < now) cooldowns.delete(k);
    cooldowns.set(key, now + command.cooldown * 1000);
    if (command.react) c.react(command.react);
    try {
      await withLoading(c, labelFor(command.name), () => command.run(c));
    } catch (e) {
      // Nothing was done, so the person can correct it and try again at once.
      if (e instanceof UserError) cooldowns.set(key, Date.now() + 2000);
      if (!(e instanceof UserError)) console.error(`[${command.name}]`, e.message);
      await c.reply(e instanceof UserError ? `❌ ${e.message}` : '❌ වැරදීමක් වුණා. ටිකකින් ආයෙ try කරන්න.');
    }
  }

  async function handle(msg) {
    if (!msg.message || !msg.key?.remoteJid) return;
    const { remoteJid } = msg.key;
    if (remoteJid === 'status@broadcast') {
      if ((db.data.settings.autoReadStatus ?? config.autoReadStatus) && !msg.key.fromMe) await sock.readMessages([msg.key]);
      return;
    }
    if (/@(newsletter|broadcast)$/.test(remoteJid)) return;
    const c = await buildContext(msg);
    if (state.skip?.(c)) return;
    if (!c.isOwner && db.data.users[c.userId]?.banned) return;

    c.isCommand = c.text.startsWith(config.prefix);
    // Group protection runs first and in every mode; it can remove the message.
    for (const { run, order } of listeners) if (order < 10 && (await run(c)) === true) return;
    if (!allowed(c)) return;

    if (c.isCommand) {
      const [, name = '', rest = ''] = c.text.slice(config.prefix.length).match(/^\s*(\S+)\s*([\s\S]*)$/) || [];
      const command = findCommand(name.toLowerCase());
      if (command) {
        Object.assign(c, { command: name.toLowerCase(), q: rest.trim(), args: rest.trim().split(/\s+/).filter(Boolean) });
        return runCommand(command, c);
      }
    }
    for (const { run, order } of listeners) if (order >= 10 && (await run(c)) === true) return;
  }

  /** Someone chose an option in one of the bot's own polls. The person's rights are checked like for a message. */
  async function vote(key, updates) {
    const ask = pollAsk(key.id);
    if (!ask) return; // an ordinary poll
    for (const { pollUpdateMessageKey, vote: chosen } of updates) {
      if (!chosen?.selectedOptions?.length) continue; // the vote was taken back
      const pushName = state.messages.get(pollUpdateMessageKey.id)?.pushName;
      const c = await buildContext({ key: pollUpdateMessageKey, message: { conversation: '' }, pushName: pushName || undefined });
      if (state.skip?.(c) || (!c.isOwner && db.data.users[c.userId]?.banned) || !allowed(c)) continue;
      await takeVote(c, ask, chosen.selectedOptions);
    }
  }

  return { handle, vote, buildContext, groupMeta };
}
