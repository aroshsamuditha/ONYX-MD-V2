import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const commands = [];
const index = new Map();
export const listeners = [];

/**
 * Adds a command.
 * { name, alias, desc, usage, category, react, group, admin, botAdmin, owner, host (main bot only), cooldown (seconds) }
 */
export function cmd(info, run) {
  const command = { alias: [], desc: '', usage: '', category: 'tools', cooldown: 2, ...info, run };
  for (const key of [command.name, ...command.alias]) {
    if (index.has(key)) throw new Error(`Command "${key}" is defined twice (${index.get(key).name} and ${command.name})`);
    index.set(key, command);
  }
  commands.push(command);
}

/** Runs for every ordinary message (not commands). Return true to stop the other listeners. */
export const listen = (run, order = 50) => { listeners.push({ run, order }); listeners.sort((a, b) => a.order - b.order); };
const shortcuts = new Set();
/** These still work when typed, but the menu shows only the main command that offers them as buttons. */
export const hide = (...names) => names.forEach((n) => shortcuts.add(n));
export const visible = () => commands.filter((x) => !shortcuts.has(x.name));
export const hiddenNames = () => [...shortcuts];
export const findCommand = (name) => index.get(name);

export async function loadPlugins() {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugins');
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()) {
    await import(pathToFileURL(path.join(dir, file)));
  }
  return commands.length;
}
