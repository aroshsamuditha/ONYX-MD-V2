import fs from 'node:fs';
import path from 'node:path';
import { jidNormalizedUser } from '@whiskeysockets/baileys';
import { config } from './config.js';
import { startClient } from './client.js';
import { Db } from './db.js';
import { startLife } from './life.js';
import { startNews } from './news.js';
import { startReminders } from './reminders.js';
import { startSchedules } from './schedule.js';
import { createState } from './state.js';
import { UserError } from './util.js';

// Kept inside "auth", which is never uploaded to GitHub or copied into a Docker image.
export const ROOT = path.resolve('auth/minis');
const PAIR_MS = 3 * 60_000;
const PAIR_TRIES = 3; // in an hour
const clean = (phone) => { if (!/^\d{8,15}$/.test(phone)) throw new Error('Bad phone number'); return phone; };

/** A mini bot starts quiet: only its own user can use it, and it does nothing by itself in that person's chats. */
const QUIET = { mode: 'private', autoReadStatus: false, autoReply: false, autoReact: false, autoSticker: false, autoVoice: false };

/** Other people's own WhatsApp numbers running as extra bots in this process. */
export class Minis {
  constructor({ main, root = ROOT, start = startClient, pairMs = PAIR_MS, jobs = true }) {
    Object.assign(this, { main, root, start, pairMs, jobs });
    this.list = new Map(); // phone → { phone, db, state, linked }
    this.tries = new Map();
  }

  dirOf(phone) { return path.join(this.root, clean(phone)); }
  linked() { return [...this.list.values()].filter((x) => x.linked); }

  /** True in the main bot's inbox and in groups the main bot is in, so nobody gets two answers. */
  mainIsHere = (c) => {
    const user = this.main.sock?.user;
    if (!user) return false;
    const ids = new Set([user.id, user.lid].filter(Boolean).map((x) => jidNormalizedUser(x)));
    if (!c.isGroup) return ids.has(c.chat) || [...ids].some((id) => !c.m.fromMe && c.m.ids.has(id));
    return Boolean(c.meta?.participants.some((p) => [p.id, p.lid, p.phoneNumber].some((x) => x && ids.has(x))));
  };

  make(phone) {
    const dir = this.dirOf(phone);
    fs.mkdirSync(path.join(dir, 'auth'), { recursive: true, mode: 0o700 });
    const db = new Db(path.join(dir, 'db.json'));
    db.data.settings = { ...QUIET, ...db.data.settings };
    const state = createState();
    // The person who linked the number is the only owner. The main bot's owner has no rights inside it.
    Object.assign(state, { mini: phone, minis: this, config: { ...config, owners: [phone] }, skip: this.mainIsHere });
    const mini = { phone, dir, db, state, linked: false };
    this.list.set(phone, mini);
    return mini;
  }

  begin(mini, extra = {}) {
    if (this.jobs) for (const run of [startReminders, startNews, startSchedules, startLife]) run({ db: mini.db, state: mini.state });
    return this.start({
      db: mini.db, state: mini.state, dir: path.join(mini.dir, 'auth'), phone: mini.phone,
      onLoggedOut: () => { console.log(`Mini bot ${mini.phone} was logged out`); this.drop(mini); },
      ...extra,
    });
  }

  /** Links a new number. Gives the code to `onCode`; resolves when WhatsApp says it is linked. */
  async link(phone, onCode) {
    clean(phone);
    if (this.list.has(phone)) throw new UserError(this.list.get(phone).linked ? 'ඔයාට දැනටමත් mini bot එකක් තියෙනවා. අයින් කරන්න: .disconnect' : 'Code එකක් දැනටමත් එවලා තියෙන්නේ. ඒක දාන්න, නැත්නම් විනාඩි 3කින් ආයෙ try කරන්න.');
    if (this.list.size >= config.maxMinis) throw new UserError('Mini bots ගාණ පිරිලා. පස්සේ try කරන්න.');
    const now = Date.now(); const tries = (this.tries.get(phone) || []).filter((t) => now - t < 3600_000);
    if (tries.length >= PAIR_TRIES) throw new UserError('Codes වැඩියි. පැයකින් ආයෙ try කරන්න.');
    this.tries.set(phone, [...tries, now]);
    const mini = this.make(phone);
    let timer;
    try {
      await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new UserError('⌛ වෙලාව ඉවරයි. ආයෙ .connect ගහන්න.')), this.pairMs);
        this.begin(mini, {
          pair: true, onCode: (code) => Promise.resolve(onCode(code)).catch(reject), onOpen: resolve,
          onLoggedOut: () => { if (mini.linked) this.drop(mini); else reject(new UserError('Link වුණේ නෑ. ආයෙ .connect ගහන්න.')); },
        }).catch(reject);
      });
      mini.linked = true;
      fs.writeFileSync(path.join(mini.dir, 'linked'), new Date().toISOString());
      mini.db.save();
      return mini;
    } catch (e) {
      this.drop(mini);
      if (e instanceof UserError) throw e;
      console.error('[mini]', e.message);
      throw new UserError('WhatsApp එක මේ number එකට code එකක් දුන්නේ නෑ. ටිකකින් try කරන්න.');
    } finally { clearTimeout(timer); }
  }

  /** Stops a mini bot and deletes its login and data. */
  drop(mini) {
    mini.linked = false;
    mini.state.stopped = true; mini.state.status = 'closed';
    try { mini.state.sock?.end?.(undefined); } catch { /* already closed */ }
    clearTimeout(mini.db.timer); mini.db.closed = true;
    if (this.list.get(mini.phone) === mini) this.list.delete(mini.phone);
    fs.rmSync(mini.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }

  async unlink(phone) {
    const mini = this.list.get(phone);
    if (!mini) return false;
    mini.state.stopped = true;
    // Also removes it from the phone's "Linked devices" list.
    const out = mini.linked && mini.state.status === 'open'
      ? await Promise.race([mini.state.sock.logout().then(() => true), new Promise((r) => { setTimeout(r, 10_000, false).unref?.(); })]).catch(() => false) : false;
    this.drop(mini);
    return out ? 'logged_out' : 'deleted';
  }

  /** Starts the numbers that were linked before a restart. */
  startAll() {
    let names = [];
    try { names = fs.readdirSync(this.root); } catch { return 0; }
    for (const phone of names.filter((x) => /^\d{8,15}$/.test(x))) {
      if (!fs.existsSync(path.join(this.root, phone, 'linked'))) { fs.rmSync(path.join(this.root, phone), { recursive: true, force: true }); continue; }
      if (this.list.size >= config.maxMinis) { console.warn(`Mini bot ${phone} not started: MAX_MINI_BOTS is ${config.maxMinis}`); continue; }
      const mini = this.make(phone); mini.linked = true;
      this.begin(mini).catch((e) => console.error(`Mini bot ${phone}:`, e.message));
    }
    return this.list.size;
  }

  flush() { for (const { db } of this.linked()) db.flush(); }
}
