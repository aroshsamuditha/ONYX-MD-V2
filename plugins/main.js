import os from 'node:os';
import { cmd, commands, findCommand } from '../lib/commands.js';
import { mb, runtime } from '../lib/util.js';

const TITLES = { main: '🔥 MAIN', ai: '🤖 AI', download: '📥 DOWNLOAD', convert: '🔄 CONVERT', search: '🔍 SEARCH', group: '👥 GROUP', games: '🎮 GAMES', tools: '🧰 TOOLS', owner: '👑 OWNER' };

cmd({ name: 'menu', alias: ['help', 'list'], react: '👾', category: 'main', desc: 'හැම command එකක්ම', usage: 'menu | menu song' }, async (c) => {
  const p = c.config.prefix;
  if (c.q) {
    const x = findCommand(c.args[0].replace(p, '').toLowerCase());
    if (!x) return c.reply(`❌ "${c.args[0]}" කියලා command එකක් නෑ. ${p}menu බලන්න.`);
    return c.reply(`*${p}${x.name}*\n${x.desc}\n\n📝 ${p}${x.usage || x.name}${x.alias.length ? `\n🔁 ${x.alias.map((a) => p + a).join(', ')}` : ''}${x.admin ? '\n🛡️ Admins only' : ''}${x.owner ? '\n👑 Owner only' : ''}`);
  }
  let text = `👋 *Hello ${c.name}*\n*🌀 ONYX MD 🔥 V3*\n⏱️ ${runtime(process.uptime())}  •  📦 ${commands.length} commands\n`;
  for (const [key, title] of Object.entries(TITLES)) {
    if (key === 'owner' && !c.isOwner) continue;
    const list = commands.filter((x) => x.category === key);
    if (list.length) text += `\n*${title}*\n${list.map((x) => `▫️ ${p}${x.name}`).join('\n')}\n`;
  }
  text += `\n💡 Command එකක් ගැන දැනගන්න: *${p}menu song*\n${c.config.footer}`;
  await c.send({ image: { url: c.config.image }, caption: text }, { quoted: c.m.msg }).catch(() => c.reply(text));
});

cmd({ name: 'alive', react: '🌀', category: 'main', desc: 'Bot online ද කියලා බලන්න' }, (c) => {
  const caption = `*🌀 ONYX MD 🔥 V3*\n\nමම online 👻\n⏱️ ${runtime(process.uptime())}\n\nOnyx MD කියන්නේ Arosh Samuditha හදපු WhatsApp bot කෙනෙක්.\n📋 ${c.config.prefix}menu\n\n${c.config.footer}`;
  return c.send({ image: { url: c.config.image }, caption }, { quoted: c.m.msg }).catch(() => c.reply(caption));
});

cmd({ name: 'ping', category: 'main', desc: 'Bot එකේ වේගය' }, async (c) => {
  const start = performance.now();
  const sent = await c.reply('🏓 ...');
  await c.send({ text: `🏓 *${Math.round(performance.now() - start)} ms*`, edit: sent.key });
});

cmd({ name: 'system', alias: ['botinfo', 'status'], category: 'main', desc: 'RAM, uptime විස්තර' }, (c) => c.reply(
  `*🖥️ System*\n⏱️ Uptime: ${runtime(process.uptime())}\n📟 RAM: ${mb(process.memoryUsage().rss)} / ${mb(os.totalmem())}\n🟢 Node ${process.version}\n⚙️ Mode: ${c.mode}\n\n${c.config.footer}`));

cmd({ name: 'owner', alias: ['dev'], category: 'main', desc: 'Owner ගේ contact එක' }, (c) => {
  const n = c.config.owners[0] || c.m.me.split('@')[0];
  return c.send({ contacts: { displayName: 'Bot Owner', contacts: [{ vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:ONYX MD Owner\nTEL;type=CELL;waid=${n}:+${n}\nEND:VCARD` }] } }, { quoted: c.m.msg });
});

cmd({ name: 'links', alias: ['channel', 'join'], category: 'main', desc: 'ONYX channel සහ group' }, (c) => c.reply(
  `🔗 *ONYX MD*\n\n📢 Channel:\nhttps://whatsapp.com/channel/0029VaARQM6G3R3bdsoX8U0s\n\n👥 Group:\nhttps://chat.whatsapp.com/EakzHLdzYkn8dpflSMqYr1\n\n🎵 TikTok:\nhttps://www.tiktok.com/@onyxstudio_byarosh`));
