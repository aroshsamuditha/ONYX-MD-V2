import { cmd } from '../lib/commands.js';
import { SOURCES, fetchNews, newsStore, sendNews, takeNew } from '../lib/news.js';
import { UserError } from '../lib/util.js';

const langOf = (c) => (c.args.some((a) => /^en(glish)?$/i.test(a)) ? 'en' : 'si');
const names = (lang) => SOURCES[lang].map((s) => s.name).join(', ');

cmd({ name: 'latestnews', alias: ['lankanews', 'puwath'], react: '📰', category: 'search', cooldown: 10, desc: 'අලුත්ම news (සිංහල / English)', usage: 'latestnews | latestnews en' }, async (c) => {
  const [top, ...rest] = await fetchNews(langOf(c));
  await sendNews(c.sock, c.chat, top, { quoted: c.m.msg });
  if (rest.length) await c.reply(`📰 *තවත් news*\n\n${rest.slice(0, 6).map((x) => `▫️ *${x.title}*\n${x.source} • ${x.link}`).join('\n\n')}\n\n💡 ඉබේම news එන්න: *${c.config.prefix}news*`);
});

/** This chat, or for the owner a WhatsApp channel given by its link. */
async function target(c) {
  const code = c.q.match(/whatsapp\.com\/channel\/([\w-]+)/)?.[1];
  if (code) {
    if (!c.isOwner) throw new UserError('Channel එකකට දාන්න owner ට විතරයි පුළුවන්.');
    const meta = await c.sock.newsletterMetadata('invite', code).catch(() => null);
    if (!meta?.id) throw new UserError('Channel එක හම්බවුණේ නෑ. Link එක හරිද බලන්න.');
    return { id: meta.id, label: 'channel එකට' };
  }
  if (c.isGroup ? !c.isAdmin && !c.isOwner : !c.isOwner) throw new UserError(c.isGroup ? 'මේක group admins ලට විතරයි.' : 'Inbox එකේ මේක owner ට විතරයි. Group එකක admin කෙනෙක් try කරන්න.');
  return { id: c.chat, label: c.isGroup ? 'group එකට' : 'chat එකට' };
}

cmd({ name: 'newson', alias: ['autonews'], react: '📰', category: 'group', cooldown: 10, desc: 'අලුත් news ඉබේම එවන්න. Owner ට channel link එකකුත් දෙන්න පුළුවන්', usage: 'newson | newson en | newson <channel link>' }, async (c) => {
  if (c.args[0] === 'off') return off(c);
  const { id, label } = await target(c); const lang = langOf(c);
  const items = await fetchNews(lang);
  // Everything already out counts as seen, unless other chats are still waiting for those stories.
  if (!Object.values(newsStore(c.db).chats).some((x) => x.lang === lang)) takeNew(c.db, items);
  await sendNews(c.sock, id, items[0]);
  newsStore(c.db).chats[id] = { ...newsStore(c.db).chats[id], lang, on: Date.now() }; c.db.save();
  return c.reply(`✅ *Auto news on* (${lang === 'si' ? 'සිංහල' : 'English'})\n\nඅලුත් news එකක් ආපු ගමන් මේ ${label} එනවා.\n🗞️ ${names(lang)}\n\nනවත්තන්න: *${c.config.prefix}news*`);
});
async function off(c) {
  const { id } = await target(c); const { chats } = newsStore(c.db); const had = Boolean(chats[id]);
  delete chats[id]; c.db.save();
  return c.reply(had ? '🛑 Auto news off.' : 'Auto news මෙතන on කරලා තිබුණේ නෑ.');
}
cmd({ name: 'newsoff', react: '🛑', category: 'group', desc: 'Auto news නවත්තන්න', usage: 'newsoff' }, off);
cmd({ name: 'newscheck', alias: ['newsstatus'], category: 'group', desc: 'Auto news on ද කියලා බලන්න' }, (c) => {
  const x = newsStore(c.db).chats[c.chat];
  return c.reply(x ? `📰 Auto news: *on* (${x.lang === 'si' ? 'සිංහල' : 'English'})\n🗞️ ${names(x.lang)}` : `📰 Auto news: *off*\n${c.config.prefix}newson`);
});

const TOPIC = { all: '📰 ඔක්කොම', sports: '🏏 ක්‍රීඩා විතරක්', nosports: '🚫🏏 ක්‍රීඩා නැතුව' };
const WHEN = { now: '⚡ ආපු ගමන්', quiet: '🌙 රෑ 10-උදේ 6 නවත්තන්න', digest: '🕖 උදේ 7 සහ හවස 7' };
cmd({ name: 'newsset', category: 'group', desc: 'Auto news වල මාතෘකාව සහ වෙලාව', usage: 'newsset sports | newsset digest' }, async (c) => {
  const { id } = await target(c); const chat = newsStore(c.db).chats[id];
  if (!chat) throw new UserError(`මුලින්ම auto news on කරන්න: ${c.config.prefix}news`);
  const v = c.args[0]; const chosen = `${TOPIC[chat.topic || 'all']}\n${WHEN[chat.when || 'now']}`;
  if (Object.hasOwn(TOPIC, v || '')) chat.topic = v;
  else if (Object.hasOwn(WHEN, v || '')) { chat.when = v; chat.sentAt = Date.now(); if (v === 'now') chat.queue = []; } else {
    const { askButtons } = await import('../lib/buttons.js');
    return askButtons(c, { body: `⚙️ *Auto news settings*\n\nදැන්:\n${chosen}`, choices: Object.entries({ ...TOPIC, ...WHEN }).filter(([k]) => k !== (chat.topic || 'all') && k !== (chat.when || 'now')).map(([k, text]) => ({ text, run: (x) => x.run('newsset', k) })) });
  }
  c.db.save();
  return c.reply(`✅ *Auto news*\n${TOPIC[chat.topic || 'all']}\n${WHEN[chat.when || 'now']}`);
});
