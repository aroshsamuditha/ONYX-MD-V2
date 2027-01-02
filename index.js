import http from 'node:http';
import path from 'node:path';
import { config } from './lib/config.js';
import { loadPlugins } from './lib/commands.js';
import { Db } from './lib/db.js';
import { createState } from './lib/state.js';
import { prepareAuth, startClient } from './lib/client.js';
import { Minis } from './lib/minis.js';
import { startLife } from './lib/life.js';
import { startNews } from './lib/news.js';
import { startSchedules } from './lib/schedule.js';
import { createWeb } from './lib/web.js';
import { startReminders } from './lib/reminders.js';

if (!config.owners.length) console.warn('⚠️ OWNER_NUM නෑ. Owner commands වැඩ කරන්නේ bot එකේම number එකෙන් විතරයි.');
const db = new Db(path.resolve('data/db.json'));
const state = createState();
console.log(`🌀 ONYX MD: ${await loadPlugins()} commands loaded`);

// The settings page. Hosts also call this address to check that the bot is alive.
http.createServer(createWeb({ db, state, config })).listen(config.port, '0.0.0.0', () => console.log(`Settings page: http://localhost:${config.port}`));

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { db.flush(); process.exit(0); });
process.on('unhandledRejection', (e) => console.error('Unhandled:', e?.message || e));

try { prepareAuth(); } catch (e) {
  console.error(`❌ SESSION_ID එක වැරදියි: ${e.message}. පරණ (Mega) Session ID දැන් වැඩ කරන්නේ නෑ, pair site එකෙන් අලුත් එකක් ගන්න.`);
  process.exit(1);
}
startReminders({ db, state });
startNews({ db, state });
startSchedules({ db, state });
startLife({ db, state });
const minis = new Minis({ main: state });
state.minis = minis;
process.on('exit', () => minis.flush());
await startClient({ db, state });
const count = minis.startAll();
if (count) console.log(`🤖 Mini bots: ${count}`);

// In the Pterodactyl console the owner can type "check".
if (process.env.SERVER_PORT) {
  let busy = false;
  process.stdin.on('data', async (d) => {
    if (busy || String(d).trim().toLowerCase() !== 'check') return;
    busy = true; console.log('🩺 Check කරනවා...');
    try { const { report, selftest } = await import('./lib/selftest.js'); console.log(report(await selftest()).replace(/\*/g, '')); } catch (e) { console.error(e.message); } finally { busy = false; }
  });
}
