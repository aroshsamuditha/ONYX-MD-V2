import fs from 'node:fs';
import path from 'node:path';

const EMPTY = () => ({ settings: {}, groups: {}, users: {}, reminders: [], chatbot: {}, aiMessages: [] });
const GROUP = () => ({ antilink: 'off', antibad: false, antispam: false, welcome: false, goodbye: false, updates: false, deleteLog: 0, badWords: [], warns: {}, notes: {} });

/** A small JSON database: changes are written shortly after they happen, through a temp file. */
export class Db {
  constructor(file) {
    this.file = file;
    this.data = EMPTY();
    try { this.data = { ...EMPTY(), ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (e) {
      if (e.code !== 'ENOENT') { fs.copyFileSync(file, `${file}.broken`); console.error('Database was damaged; a copy was kept as .broken'); }
    }
  }
  group(id) { return (this.data.groups[id] = { ...GROUP(), ...this.data.groups[id] }); }
  user(id) { return (this.data.users[id] ??= {}); }
  save() {
    if (this.timer || this.closed) return;
    this.timer = setTimeout(() => this.flush(), 800);
    this.timer.unref?.();
  }
  flush() {
    clearTimeout(this.timer); this.timer = null;
    if (this.closed) return; // deleted on purpose
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data));
    fs.renameSync(`${this.file}.tmp`, this.file);
  }
}
