import fs from 'node:fs';
import path from 'node:path';
import makeWASocket, { Browsers, DisconnectReason, generateMessageIDV2, makeCacheableSignalKeyStore, useMultiFileAuthState } from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import { config } from './config.js';
import { createHandler } from './handler.js';
import { onParticipants } from './participants.js';
import { decodeSession } from './session-id.js';
import { sleep } from './util.js';

const logger = pino({ level: 'silent' });
const AUTH = path.resolve('auth');

/** Uses SESSION_ID when it is new. A changed SESSION_ID replaces the old login. */
export function prepareAuth(dir = AUTH, sessionId = config.sessionId) {
  const creds = path.join(dir, 'creds.json'); const mark = path.join(dir, '.session');
  const id = sessionId.slice(-40);
  const current = fs.existsSync(mark) ? fs.readFileSync(mark, 'utf8') : null;
  if (!sessionId || (fs.existsSync(creds) && current === id)) return;
  const json = decodeSession(sessionId);
  // Mini bots are other people's logins, so they stay when the main login changes.
  if (fs.existsSync(dir)) for (const x of fs.readdirSync(dir)) if (x !== 'minis') fs.rmSync(path.join(dir, x), { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(creds, json, { mode: 0o600 });
  fs.writeFileSync(mark, id, { mode: 0o600 });
}

// Messages sent by any bot in this process. They are never answered, so two bots cannot talk to each other forever.
const ours = new Set();
function markOurs(sock) {
  const send = sock.sendMessage;
  sock.sendMessage = (chat, content, options = {}) => {
    const messageId = options.messageId || generateMessageIDV2(sock.user?.id);
    ours.add(messageId);
    if (ours.size > 3000) ours.delete(ours.values().next().value);
    return send(chat, content, { ...options, messageId });
  };
}

/**
 * Runs one WhatsApp account. The main bot gives only db and state.
 * A mini bot also gives its folder and phone; with `pair` it asks WhatsApp for a linking code.
 */
export function startClient({ db, state, dir = AUTH, phone = null, pair = false, onCode, onOpen, onLoggedOut }) {
  let attempts = 0; let asked = false; let opened = false;
  const label = phone ? `Mini bot ${phone}` : 'ONYX MD';

  async function connect() {
    const { state: auth, saveCreds } = await useMultiFileAuthState(dir);
    if (state.stopped) return;
    const sock = makeWASocket({
      logger,
      browser: Browsers.macOS('Chrome'),
      auth: { creds: auth.creds, keys: makeCacheableSignalKeyStore(auth.keys, logger) },
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      markOnlineOnConnect: false,
      getMessage: async (key) => state.find(key.id)?.message,
      cachedGroupMetadata: async (id) => state.groups.get(id)?.meta,
    });
    markOurs(sock);
    state.sock = sock;
    const { handle, vote } = createHandler({ sock, db, state });
    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async ({ connection, qr, lastDisconnect }) => {
      if (state.sock !== sock || state.stopped) return;
      if (qr && phone) {
        if (!pair || opened) return;
        if (asked) return;
        asked = true;
        try { await onCode(await sock.requestPairingCode(phone)); } catch (e) { console.error('[pairing]', e.message); onLoggedOut?.(); }
        return;
      }
      if (qr) console.log(`${await QRCode.toString(qr, { type: 'terminal', small: true })}\nWhatsApp > Linked devices > Link a device`);
      if (connection === 'open') {
        attempts = 0; state.status = 'open';
        console.log(`✅ ${label} connected`);
        opened = true; onOpen?.();
        if (!state.greeted && !phone) {
          state.greeted = true;
          await sock.sendMessage(sock.user.id.replace(/:\d+@/, '@'), { text: `*🌀 ONYX MD 🔥 online ✅*\n\nPrefix: ${config.prefix}\nMenu: ${config.prefix}menu` }).catch(() => {});
        }
      }
      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode;
        state.status = 'closed';
        if ([DisconnectReason.loggedOut, DisconnectReason.forbidden, DisconnectReason.connectionReplaced].includes(code)) {
          state.status = 'logged_out';
          if (phone) { if (code !== DisconnectReason.connectionReplaced) onLoggedOut?.(); return; }
          console.error(code === DisconnectReason.connectionReplaced
            ? '⚠️ මේ SESSION_ID එකෙන් තව bot එකක් run වෙනවා. එකක් නවත්තන්න.'
            : '❌ Logged out. Pair site එකෙන් අලුත් SESSION_ID එකක් ගන්න.');
          return;
        }
        // Not linked yet: only the restart that WhatsApp asks for after the code is accepted is normal.
        if (pair && !opened && asked && code !== DisconnectReason.restartRequired && !auth.creds.account) { onLoggedOut?.(); return; }
        const wait = code === DisconnectReason.restartRequired ? 500 : Math.min(60_000, 2000 * 2 ** attempts++);
        console.log(`${label}: connection closed (${code ?? 'unknown'}). Reconnecting in ${wait / 1000}s`);
        await sleep(wait);
        connect().catch((e) => console.error('Reconnect failed:', e.message));
      }
    });

    sock.ev.on('messages.upsert', ({ messages, type }) => {
      for (const msg of messages) {
        if (msg.message) state.remember(msg);
        if (type !== 'notify' || state.stopped || ours.has(msg.key?.id)) continue;
        if (Number(msg.messageTimestamp) * 1000 < state.startedAt - 60_000) continue; // skip old messages after a restart
        handle(msg).catch((e) => console.error('Message error:', e.message));
      }
    });
    sock.ev.on('messages.update', (list) => {
      for (const { key, update } of list) {
        if (update?.pollUpdates?.length && !state.stopped) vote(key, update.pollUpdates).catch((e) => console.error('Vote error:', e.message));
      }
    });
    sock.ev.on('groups.update', (list) => list.forEach((g) => state.groups.delete(g.id)));
    sock.ev.on('group-participants.update', (u) => {
      state.groups.delete(u.id);
      onParticipants({ sock, db, update: u }).catch((e) => console.error('Welcome error:', e.message));
    });
  }
  return connect();
}
