import { cmd } from '../lib/commands.js';
import { withLoading } from '../lib/loading.js';
import { askButtons } from '../lib/buttons.js';
import { SOURCES, fetchNews, fetchSource, newsStore, sendNews, takeNew } from '../lib/news.js';
import { UserError } from '../lib/util.js';

const langOf = (c) => (c.args.some((a) => /^en(glish)?$/i.test(a)) ? 'en' : 'si');
const names = (lang) => SOURCES[lang].map((s) => s.name).join(', ');

cmd({ name: 'latestnews', alias: ['lankanews', 'puwath'], react: '📰', category: 'search', cooldown: 10, desc: 'අලුත්ම news (සිංහල / English)', usage: 'latestnews | latestnews en' }, async (c) => {
  const [top, ...rest] = await fetchNews(langOf(c));
  await sendNews(c.sock, c.chat, top, { quoted: c.m.msg });
  if (rest.length) await c.reply(`📰 *තවත් news*\n\n${rest.slice(0, 6).map((x) => `▫️ *${x.title}*\n${x.source} • ${x.link}`).join('\n\n')}\n\n💡 ඉබේම news එන්න: *${c.config.prefix}news*`);
});

/** The newest story of one site with its photo, and the next few as a list. */
const showSite = (s) => async (c) => {
  const items = await fetchSource(s).catch((e) => { console.error(`[news ${s.id}]`, e.message); return []; });
  if (!items.length) throw new UserError(`${s.name} එකෙන් news ගන්න බැරි වුණා. ටිකකින් try කරන්න.`);
  const [top, ...rest] = items;
  await sendNews(c.sock, c.chat, top, { quoted: c.m.msg });
  if (rest.length) await c.reply(`🗞️ *${s.name}: කලින් news*\n\n${rest.slice(0, 5).map((x) => `▫️ *${x.title}*\n${x.link}`).join('\n\n')}`);
};
const label = (s) => `📰 ${s.name} අන්තිම news එක ගන්නවා`;
cmd({ name: 'newssite', alias: ['sites', 'newssites'], react: '🗞️', category: 'search', desc: 'එක news site එකක අන්තිම news එක. Site එක poll එකෙන් තෝරන්න', usage: 'newssite' }, (c) => askButtons(c, {
  body: `🗞️ *News sites*\n\nSite එකක් තෝරන්න. එතන අන්තිමට දාපු news එක එවන්නම්.\n\n⚡ කෙලින්ම: ${Object.keys(SITES).map((n) => `*${c.config.prefix}${n}*`).join(' ')}`,
  choices: [...SOURCES.si.map((s) => ({ s, text: `🇱🇰 ${s.name}` })), ...SOURCES.en.map((s) => ({ s, text: `🔤 ${s.name} (English)` }))].map(({ s, text }) => ({ text, loading: label(s), run: showSite(s) })),
}));

/** Typed shortcuts: command → its site in each language. */
export const SITES = { hiru: { si: 'hiru', en: 'hiruen' }, derana: { si: 'deranasi', en: 'derana' }, bbc: { si: 'bbcsi' }, lankadeepa: { si: 'lankadeepa' }, divaina: { si: 'divaina' }, newswire: { en: 'newswire' } };
const ALL = [...SOURCES.si, ...SOURCES.en];
for (const [name, ids] of Object.entries(SITES)) {
  const both = ids.si && ids.en;
  cmd({ name, react: '🗞️', category: 'search', cooldown: 5, desc: `${ALL.find((s) => s.id === (ids.si || ids.en)).name} එකේ අන්තිම news එක`, usage: both ? `${name} | ${name} en` : name }, (c) => {
    const s = ALL.find((x) => x.id === (ids[langOf(c)] || ids.si || ids.en));
    return withLoading(c, label(s), () => showSite(s)(c));
  });
}

/** This chat, or for the owner a WhatsApp channel given by its link. */
async function target(c) {
  const code = (c.q || '').match(/whatsapp\.com\/channel\/([\w-]+)/)?.[1];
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
  return c.reply(x ? `📰 Auto news: *on* (${x.lang === 'si' ? 'සිංහල' : 'English'})\n🗞️ ${SOURCES[x.lang].filter((s) => !x.sites?.length || x.sites.includes(s.id)).map((s) => s.name).join(', ')}` : `📰 Auto news: *off*\n${c.config.prefix}newson`);
});

/** A poll where each tap turns one site on or off for this chat. */
function sites(c, id) {
  const chat = newsStore(c.db).chats[id]; const all = SOURCES[chat.lang]; const on = (s) => !chat.sites?.length || chat.sites.includes(s.id);
  return askButtons(c, { body: `🗞️ *Auto news එන sites*\n\n${all.map((s) => `${on(s) ? '✅' : '❌'} ${s.name}`).join('\n')}`, choices: [
    ...all.map((s) => ({ text: `${on(s) ? '➖ අයින් කරන්න' : '➕ දාන්න'}: ${s.name}`, run: async (x) => {
      await target(x); const now = newsStore(x.db).chats[id]; if (!now) throw new UserError('Auto news off කරලා.');
      const list = new Set(now.sites?.length ? now.sites : all.map((k) => k.id));
      if (!list.delete(s.id)) list.add(s.id);
      if (!list.size) throw new UserError('අඩුම එක site එකක්වත් තියෙන්න ඕන. ඔක්කොම නවත්තන්න: .newsoff');
      now.sites = list.size === all.length ? [] : [...list]; x.db.save();
      return x.reply(`✅ Auto news එන්නේ: *${all.filter((k) => list.has(k.id)).map((k) => k.name).join(', ')}*`);
    } })),
    { text: '🗞️ ඔක්කොම sites', run: async (x) => { await target(x); const now = newsStore(x.db).chats[id]; if (now) { now.sites = []; x.db.save(); } return x.reply('✅ ඔක්කොම sites වලින් news එනවා.'); } },
  ] });
}

const TOPIC = { all: '📰 ඔක්කොම', sports: '🏏 ක්‍රීඩා විතරක්', nosports: '🚫🏏 ක්‍රීඩා නැතුව' };
const WHEN = { now: '⚡ ආපු ගමන්', quiet: '🌙 රෑ 10-උදේ 6 නවත්තන්න', digest: '🕖 උදේ 7 සහ හවස 7' };
cmd({ name: 'newsset', category: 'group', desc: 'Auto news වල මාතෘකාව සහ වෙලාව', usage: 'newsset sites | newsset sports | newsset digest' }, async (c) => {
  const { id } = await target(c); const chat = newsStore(c.db).chats[id];
  if (!chat) throw new UserError(`මුලින්ම auto news on කරන්න: ${c.config.prefix}news`);
  if (c.args[0] === 'sites') return sites(c, id);
  const v = c.args[0]; const chosen = `${TOPIC[chat.topic || 'all']}\n${WHEN[chat.when || 'now']}`;
  if (Object.hasOwn(TOPIC, v || '')) chat.topic = v;
  else if (Object.hasOwn(WHEN, v || '')) { chat.when = v; chat.sentAt = Date.now(); if (v === 'now') chat.queue = []; } else {
    return askButtons(c, { body: `⚙️ *Auto news settings*\n\nදැන්:\n${chosen}`, choices: [{ text: '🗞️ Sites තෝරන්න', run: (x) => x.run('newsset', 'sites') }, ...Object.entries({ ...TOPIC, ...WHEN }).filter(([k]) => k !== (chat.topic || 'all') && k !== (chat.when || 'now')).map(([k, text]) => ({ text, run: (x) => x.run('newsset', k) }))] });
  }
  c.db.save();
  return c.reply(`✅ *Auto news*\n${TOPIC[chat.topic || 'all']}\n${WHEN[chat.when || 'now']}`);
});
