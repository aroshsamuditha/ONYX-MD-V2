import os from 'node:os';
import { askButtons } from '../lib/buttons.js';
import { cmd, findCommand, visible } from '../lib/commands.js';
import { mb, runtime } from '../lib/util.js';

const TITLES = { main: '🔥 MAIN', ai: '🤖 AI', edu: '🎓 EDUCATION', studio: '🎨 PAGE STUDIO', download: '📥 DOWNLOAD', convert: '🔄 CONVERT', search: '🔍 SEARCH', lanka: '🇱🇰 LANKA', group: '👥 GROUP', games: '🎮 GAMES & FUN', tools: '🧰 TOOLS', owner: '👑 OWNER' };

cmd({ name: 'menu', alias: ['help', 'list'], react: '👾', category: 'main', desc: 'හැම command එකක්ම', usage: 'menu | menu all | menu song' }, async (c) => {
  const p = c.config.prefix;
  if (c.q && c.args[0].toLowerCase() !== 'all') {
    const x = findCommand(c.args[0].replace(p, '').toLowerCase());
    if (!x) return c.reply(`❌ "${c.args[0]}" කියලා command එකක් නෑ. ${p}menu බලන්න.`);
    return c.reply(`*${p}${x.name}*\n${x.desc}\n\n📝 ${p}${x.usage || x.name}${x.alias.length ? `\n🔁 ${x.alias.map((a) => p + a).join(', ')}` : ''}${x.admin ? '\n🛡️ Admins only' : ''}${x.owner ? '\n👑 Owner only' : ''}`);
  }
  const groups = Object.entries(TITLES).filter(([key]) => key !== 'owner' || c.isOwner).map(([key, title]) => [title, visible().filter((x) => x.category === key)]).filter(([, l]) => l.length);
  const head = `👋 *Hello ${c.name}*\n*🌀 ONYX MD 🔥 V3*\n⏱️ ${runtime(process.uptime())}  •  📦 ${visible().length} commands`;
  if (c.q) return c.reply(`${head}\n${groups.map(([title, l]) => `\n*${title}*\n${l.map((x) => `▫️ ${p}${x.name}`).join('\n')}`).join('\n')}\n\n${c.config.footer}`);
  await askButtons(c, {
    image: c.config.image,
    body: `${head}\n\nකොටසක් තෝරන්න. ඔක්කොම එකපාර බලන්න: *${p}menu all*`,
    choices: groups.map(([title, l]) => ({ text: title, run: (x) => x.reply(`*${title}*\n\n${l.map((k) => `▫️ *${p}${k.name}*\n     ${k.desc}`).join('\n')}\n\n💡 විස්තර: *${p}menu ${l[0].name}*\n${x.config.footer}`) })),
  });
});

cmd({ name: 'alive', alias: ['bot'], react: '🌀', category: 'main', desc: 'Bot online ද, වේගය, විස්තර, owner, links' }, (c) => askButtons(c, {
  image: c.config.image,
  body: `*🌀 ONYX MD 🔥 V3*\n\nමම online 👻\n⏱️ ${runtime(process.uptime())}\n\nOnyx MD කියන්නේ Arosh Samuditha හදපු WhatsApp bot කෙනෙක්.`,
  choices: [
    { text: '📋 Menu', run: (x) => x.run('menu') }, { text: '🏓 Ping', run: (x) => x.run('ping') }, { text: '🖥️ System', run: (x) => x.run('system') },
    { text: '👤 Owner', run: (x) => x.run('owner') }, { text: '🔗 Links', run: (x) => x.run('links') },
  ],
}));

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
