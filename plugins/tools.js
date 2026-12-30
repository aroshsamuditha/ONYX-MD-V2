import { randomInt } from 'node:crypto';
import { calculate } from '../lib/calc.js';
import { cmd, listen } from '../lib/commands.js';
import { UserError, getText, parseDuration, runtime } from '../lib/util.js';

cmd({ name: 'calc', alias: ['math'], category: 'tools', desc: 'ගණන් හදන්න', usage: 'calc (5+3)*2' }, (c) => c.reply(`🧮 ${c.q} = *${calculate(c.q).toLocaleString('en', { maximumFractionDigits: 10 })}*`));

cmd({ name: 'remind', alias: ['reminder', 'mathak'], react: '⏰', category: 'tools', desc: 'මතක් කරන්න', usage: 'remind 30m තේ බොන්න | remind list | remind clear' }, (c) => {
  const [when, ...rest] = c.args; const all = c.db.data.reminders;
  const mine = all.filter((r) => r.user === c.sender && r.chat === c.chat);
  if (!when || when === 'list') return c.reply(mine.length ? `⏰ *Reminders*\n${mine.map((r) => `▫️ ${r.text} (${runtime((r.at - Date.now()) / 1000)})`).join('\n')}` : `Reminders නෑ.\nදාන්න: *${c.config.prefix}remind 30m තේ බොන්න*`);
  if (when === 'clear') { c.db.data.reminders = all.filter((r) => !mine.includes(r)); c.db.save(); return c.reply('✅ ඔක්කොම අයින් කළා.'); }
  const ms = parseDuration(when); const text = rest.join(' ') || c.m.quoted?.text;
  if (!ms || !text) throw new UserError('උදා: remind 30m තේ බොන්න  (s, m, h, d)');
  if (ms < 10_000 || ms > 90 * 864e5) throw new UserError('තත්පර 10ත් දවස් 90ත් අතර වෙලාවක් දෙන්න.');
  if (mine.length >= 20) throw new UserError('Reminders 20ක් තියෙනවා.');
  all.push({ chat: c.chat, user: c.sender, text: text.slice(0, 500), at: Date.now() + ms }); c.db.save();
  return c.reply(`⏰ හරි, ${runtime(ms / 1000)} කින් මතක් කරන්නම්.`);
});

cmd({ name: 'afk', react: '💤', category: 'tools', desc: 'ඔයා නෑ කියලා කියන්න', usage: 'afk නිදි' }, (c) => {
  c.db.user(c.userId).afk = { at: Date.now(), reason: c.q.slice(0, 200) || 'AFK', ids: [...c.m.ids] }; c.db.save();
  return c.reply(`💤 ${c.name} දැන් AFK: ${c.q || '-'}`);
});
listen(async (c) => {
  const me = c.db.data.users[c.userId];
  if (me?.afk && !c.isCommand && Date.now() - me.afk.at > 3000) {
    const gone = runtime((Date.now() - me.afk.at) / 1000); delete me.afk; c.db.save();
    await c.reply(`👋 Welcome back ${c.name}! ${gone} හිටියේ නෑ.`);
  }
  if (!c.isGroup || c.m.fromMe) return;
  const named = [...c.m.mentions, c.m.quoted?.sender].filter(Boolean);
  if (!named.length) return;
  const away = Object.values(c.db.data.users).find((u) => u.afk?.ids?.some((id) => named.includes(id)));
  if (away) await c.reply(`💤 එයා දැන් නෑ: ${away.afk.reason} (${runtime((Date.now() - away.afk.at) / 1000)})`);
}, 20);

cmd({ name: 'short', alias: ['shorten', 'tinyurl'], category: 'tools', desc: 'Link එකක් කොට කරන්න', usage: 'short <link>' }, async (c) => {
  const url = `${c.q} ${c.m.quoted?.text || ''}`.match(/https?:\/\/\S+/)?.[0];
  if (!url) throw new UserError('Link එකක් දෙන්න.');
  return c.reply(`🔗 ${(await getText(`https://is.gd/create.php?format=simple&url=${encodeURIComponent(url)}`)).trim()}`);
});
cmd({ name: 'password', alias: ['pass'], category: 'tools', desc: 'Strong password එකක් (inbox එකේ විතරයි)', usage: 'password 16' }, (c) => {
  if (c.isGroup) throw new UserError('Password එකක් group එකක හදන්න එපා, inbox එකට එන්න.');
  const n = Math.min(Math.max(parseInt(c.args[0], 10) || 16, 8), 64);
  const set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*?-_';
  return c.reply(Array.from({ length: n }, () => set[randomInt(set.length)]).join(''));
});
cmd({ name: 'id', alias: ['jid'], category: 'tools', desc: 'Chat ID එක' }, (c) => c.reply(`${c.chat}${c.m.quoted ? `\n${c.m.quoted.sender}` : ''}`));
