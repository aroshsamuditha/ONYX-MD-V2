// Main commands that open a set of buttons. Each button runs one of the smaller commands.
import { askButtons } from '../lib/buttons.js';
import { cmd, hide } from '../lib/commands.js';
import { newsStore } from '../lib/news.js';
import { UserError, linkFrom } from '../lib/util.js';

const go = (text, name, q = '', source = null) => ({ text, run: (x) => x.run(name, q, source) });
const mark = (on) => (on ? 'on ✅' : 'off ❌');

hide(
  'ping', 'system', 'owner', 'links', // .alive
  'aireset', 'transcribe', 'summary', 'chatbot', // .ai
  'tt', 'ttmp3', 'fb', 'insta', 'pin', 'x', 'gdrive', 'yts', // .dl
  'take', 'toimg', 'tomp3', 'tovoice', // .convert
  'latestnews', 'newson', 'newsoff', 'newscheck', 'newsset', // .news
  'film', 'tv', // .movie
  'mute', 'unmute', 'grouplink', 'revoke', 'ginfo', 'admins', 'warnings', 'welcome', 'goodbye', 'updates', 'setname', 'setdesc', 'add', 'leave', // .group
  'antilink', 'antibad', 'antispam', // .protect
  'kick', 'promote', 'demote', 'warn', 'unwarn', 'ban', 'unban', 'block', 'unblock', 'del', // .member
  'tagall', 'hidetag', // .tag
  'save', 'delnote', // .note
  'ttt', 'guess', 'quiz', 'endgame', 'top', 'flip', 'dice', '8ball', 'choose', 'truth', 'dare', 'hack', // .game
  'afk', 'short', 'password', 'id', // .tools
  'mode', 'broadcast', 'setreply', 'delreply', 'replies', 'backup', 'restart', // .settings
);

cmd({ name: 'news', react: '📰', category: 'search', desc: 'අලුත්ම news, Auto news on / off', usage: 'news' }, (c) => {
  if (c.args[0]) return c.run({ on: 'newson', off: 'newsoff' }[c.args[0].toLowerCase()] || 'latestnews', c.args.slice(/^(on|off)$/i.test(c.args[0]) ? 1 : 0).join(' '));
  const auto = newsStore(c.db).chats[c.chat];
  return askButtons(c, { body: `📰 *ONYX News*\n\nAuto news: *${mark(auto)}*${auto ? ` (${auto.lang === 'en' ? 'English' : 'සිංහල'})` : ''}\n_Auto news on කළාම අලුත් news ඉබේම එනවා._`, choices: [
    go('📰 අලුත්ම news', 'latestnews'), go('🗞️ Site එකක් තෝරන්න', 'newssite'), go('🌍 English news', 'latestnews', 'en'),
    ...(auto ? [go('⚙️ මාතෘකාව / වෙලාව', 'newsset'), go('🔕 Auto news off', 'newsoff')] : [go('🔔 Auto news on', 'newson'), go('🔔 Auto on (English)', 'newson', 'en')]),
  ] });
});

const SITES = [['tt', ['tiktok.com']], ['fb', ['facebook.com', 'fb.watch', 'fb.com']], ['insta', ['instagram.com']], ['pin', ['pinterest.com', 'pin.it']], ['x', ['x.com', 'twitter.com']], ['gdrive', ['drive.google.com', 'docs.google.com']]];
cmd({ name: 'dl', alias: ['download', 'get'], react: '📥', category: 'download', desc: 'ඕනම link එකක්: TikTok, Facebook, Instagram, Pinterest, X, Google Drive, YouTube', usage: 'dl <link>' }, (c) => {
  const text = `${c.q} ${c.m.quoted?.text || ''}`;
  for (const [name, hosts] of SITES) { const url = linkFrom(text, hosts); if (url) return c.run(name, url); }
  const yt = linkFrom(text, ['youtube.com', 'youtu.be']);
  if (yt) return askButtons(c, { body: '📥 *YouTube*', choices: [go('🎵 සින්දුවක්', 'song', yt), go('🎬 Video එකක්', 'video', yt)] });
  throw new UserError(`Link එකක් දෙන්න. උදා: ${c.config.prefix}dl https://www.tiktok.com/...\nTikTok, Facebook, Instagram, Pinterest, X, Google Drive, YouTube`);
});

cmd({ name: 'convert', alias: ['cv'], react: '🔄', category: 'convert', desc: 'Photo, video, audio, sticker එකකට reply කරන්න: sticker, photo, MP3, voice', usage: 'convert (file එකකට reply)' }, (c) => {
  const { m } = c; const kind = m.media || m.quoted?.media;
  const choices = {
    image: [go('🏷️ Sticker', 'sticker', '', m)],
    video: [go('🏷️ Sticker', 'sticker', '', m), go('🎵 MP3', 'tomp3', '', m), go('🎙️ Voice', 'tovoice', '', m)],
    audio: [go('🎵 MP3', 'tomp3', '', m), go('🎙️ Voice', 'tovoice', '', m), go('📝 අකුරු කරන්න', 'transcribe', '', m)],
    sticker: [go('🖼️ Photo', 'toimg', '', m), go('🏷️ මගේ නමින්', 'take', c.name, m)],
  }[kind];
  if (!choices) throw new UserError('Photo, video, audio හෝ sticker එකකට reply කරන්න.');
  return askButtons(c, { body: '🔄 *මොකක් කරන්නද?*', choices });
});

cmd({ name: 'movie', react: '🎬', category: 'search', desc: 'Movie / TV series විස්තර, නිදහස් films download', usage: 'movie Inception' }, (c) => {
  if (!c.q) throw new UserError('නම දෙන්න. උදා: movie Inception');
  return askButtons(c, { body: `🔍 *${c.q}*`, choices: [go('🎬 Movie', 'film', c.q), go('📺 TV series', 'tv', c.q), go('🎞️ නිදහස් films download', 'freemovie', c.q)] });
});

const toggle = (c, name, label) => { const on = Boolean(c.db.group(c.chat)[name]); return go(`${label} ${on ? 'off' : 'on'}`, name, on ? 'off' : 'on'); };
cmd({ name: 'group', alias: ['gc'], group: true, react: '👥', category: 'group', desc: 'Group open/close, link, info, welcome' }, (c) => {
  const g = c.db.group(c.chat); const p = c.config.prefix; const closed = c.meta?.announce;
  return askButtons(c, { body: `👥 *${c.meta?.subject || 'Group'}*\n\n🔒 ${closed ? 'වහලා' : 'ඇරලා'}\n👋 Welcome: *${mark(g.welcome)}*\n🚪 Goodbye: *${mark(g.goodbye)}*\n📢 Bot updates: *${mark(g.updates)}*\n\n✍️ *${p}add 9477...*  •  *${p}setname <නම>*  •  *${p}setdesc <text>*  •  *${p}setgpp* (photo එකකට reply)\n🛡️ Links, spam: *${p}protect*`, choices: [
    closed ? go('🔓 Group open', 'unmute') : go('🔒 Group close', 'mute'),
    go('🔗 Invite link', 'grouplink'), go('♻️ Link reset', 'revoke'), go('ℹ️ Info', 'ginfo'), go('🛡️ Admins', 'admins'), go('⚠️ Warnings', 'warnings'),
    toggle(c, 'welcome', '👋 Welcome'), toggle(c, 'goodbye', '🚪 Goodbye'), toggle(c, 'updates', '📢 Updates'),
    ...(c.isOwner ? [go('👋 Bot leave', 'leave')] : []),
  ] });
});

cmd({ name: 'protect', alias: ['anti'], group: true, admin: true, react: '🛡️', category: 'group', desc: 'Links, නරක වචන, spam නවත්තන්න' }, (c) => {
  const g = c.db.group(c.chat);
  return askButtons(c, { body: `🛡️ *Group protection*\n\n🔗 Antilink: *${g.antilink}*\n🤬 නරක වචන: *${mark(g.antibad)}*\n🌊 Spam: *${mark(g.antispam)}*\n🗑️ Delete log: *${mark(g.deleteLog)}*\n\n_Bot admin වෙන්න ඕන._`, choices: [
    ...[['delete', '🔗 Links මකන්න'], ['warn', '🔗 Links warn'], ['kick', '🔗 Links kick'], ['off', '🔗 Antilink off']].filter(([v]) => v !== g.antilink).map(([v, t]) => go(t, 'antilink', v)),
    toggle(c, 'antibad', '🤬 නරක වචන'), toggle(c, 'antispam', '🌊 Antispam'),
    go(g.deleteLog ? '🗑️ Delete log off' : '🗑️ Delete log on', 'deletelog', g.deleteLog ? 'off' : 'on'),
  ] });
});

cmd({ name: 'member', alias: ['user', 'mem'], react: '👤', category: 'group', desc: 'කෙනෙක්ව kick, warn, admin කරන්න. Message එකට reply කරන්න', usage: 'member @කෙනා' }, (c) => {
  const { m } = c;
  if (!m.quoted && !m.mentions.length) throw new UserError(`කෙනෙක්ව mention කරන්න, නැත්නම් එයාගේ message එකකට reply කරලා ${c.config.prefix}member ගහන්න.`);
  if (!c.isOwner && !(c.isGroup && c.isAdmin)) throw new UserError('මේක group admins ලට විතරයි.');
  const jid = m.mentions[0] || m.quoted.sender; const isAdmin = Boolean(c.findMember(jid)?.admin);
  const choices = c.isGroup ? [
    ...(isAdmin ? [go('⬇️ Admin අයින් කරන්න', 'demote', '', m)] : [go('🦿 Kick', 'kick', '', m), go('⚠️ Warn', 'warn', '', m), go('✅ Warnings මකන්න', 'unwarn', '', m), go('⬆️ Admin කරන්න', 'promote', '', m)]),
    ...(m.quoted ? [go('🗑️ Message එක මකන්න', 'del', '', m)] : []),
  ] : [];
  if (c.isOwner) choices.push(go('🚫 Bot ban', 'ban', '', m), go('✅ Bot unban', 'unban', '', m), go('⛔ Block', 'block', '', m), go('🔓 Unblock', 'unblock', '', m));
  return askButtons(c, { body: `👤 @${jid.split('@')[0]}\n\nමොකද කරන්නේ?`, choices });
});

cmd({ name: 'tag', group: true, admin: true, react: '📢', category: 'group', desc: 'හැමෝටම දැනුම් දෙන්න', usage: 'tag <message>' }, (c) => {
  const text = c.q || c.m.quoted?.text;
  if (!text) throw new UserError(`Message එක දෙන්න. උදා: ${c.config.prefix}tag හෙට meeting එක 6ට`);
  return askButtons(c, { body: `📢 ${text.slice(0, 500)}`, choices: [go('📣 නම් නැතුව', 'hidetag', text), go('📢 නම් list එකත් එක්ක', 'tagall', text)] });
});

cmd({ name: 'game', alias: ['games'], react: '🎮', category: 'games', desc: 'XO, quiz, guess, truth, dare' }, (c) => askButtons(c, {
  body: `🎮 *ONYX Games*\n\n👫 යාළුවෙක් එක්ක XO: *${c.config.prefix}ttt @කෙනා*\n👉 තෝරවන්න: *${c.config.prefix}choose කොත්තු | බත්*`,
  choices: [go('❌ XO', 'ttt'), go('❓ Quiz', 'quiz'), go('🔢 අංකය හොයන්න', 'guess'), go('🤫 Truth', 'truth'), go('🔥 Dare', 'dare'), go('🎲 දාදු', 'dice'), go('🪙 කාසිය', 'flip'), go('💻 Hack prank', 'hack'), go('🏆 Top players', 'top'), go('🏁 Game එක නවත්තන්න', 'endgame')],
}));

cmd({ name: 'tools', react: '🧰', category: 'tools', desc: 'AFK, password, link කොට කරන්න, chat ID' }, (c) => {
  const url = `${c.q} ${c.m.quoted?.text || ''}`.match(/https?:\/\/\S+/)?.[0];
  return askButtons(c, { body: `🧰 *Tools*\n\n🔗 Link කොට කරන්න: *${c.config.prefix}short <link>*\n💤 හේතුවක් එක්ක AFK: *${c.config.prefix}afk නිදි*`, choices: [
    ...(url ? [go('🔗 Link එක කොට කරන්න', 'short', url)] : []),
    go('💤 AFK', 'afk'), ...(c.isGroup ? [] : [go('🔑 Password', 'password')]), go('⏰ Reminders', 'remind', 'list'), go('🆔 Chat ID', 'id'),
  ] });
});

const AUTO = [['autoReply', '💬 Auto reply'], ['autoReact', '😍 Auto react'], ['autoSticker', '🏷️ Auto sticker'], ['autoVoice', '🎙️ Auto voice'], ['autoReadStatus', '👀 Status seen'], ['loading', '⏳ Loading effect']];
const UI = { poll: '📊 Poll', button: '🔘 Buttons', number: '🔢 අංක' };
const uiButtons = (c) => askButtons(c, { body: `🎛️ *Menu පේන විදිහ*\n\nදැන්: *${UI[c.setting('ui')]}*`, choices: Object.entries(UI).map(([k, t]) => ({
  text: t, run: (x) => { if (!x.isOwner) return null; x.db.data.settings.ui = k; x.db.save(); return x.reply(`✅ Menu එක දැන්: *${t}*`); },
})) });
const autoButtons = (c) => askButtons(c, { body: `⚙️ *Auto settings*\n\n${AUTO.map(([k, t]) => `${t}: *${mark(c.setting(k))}*`).join('\n')}`, choices: AUTO.map(([k, t]) => {
  const next = !c.setting(k);
  return { text: `${t} ${next ? 'on' : 'off'}`, run: (x) => { if (!x.isOwner) return null; x.db.data.settings[k] = next; x.db.save(); return x.reply(`✅ ${t}: *${mark(next)}*`); } };
}) });
cmd({ name: 'settings', alias: ['setting', 'panel'], owner: true, react: '⚙️', category: 'owner', desc: 'Bot mode, auto replies, backup, restart' }, (c) => {
  const p = c.config.prefix;
  return askButtons(c, { body: `⚙️ *ONYX settings*\n\nMode: *${c.mode}*\n\n💬 *${p}setreply hi | හායි!*  •  *${p}delreply hi*\n📢 *${p}broadcast <message>*`, choices: [
    { text: '🌍 Mode මාරු කරන්න', run: (x) => askButtons(x, { body: `🌍 Mode: *${x.mode}*`, choices: [go('🌍 හැමෝටම', 'mode', 'public'), go('🔒 මට විතරයි', 'mode', 'private'), go('👥 Groups විතරයි', 'mode', 'groups'), go('📥 Inbox විතරයි', 'mode', 'inbox')] }) },
    { text: '🤖 Auto settings', run: autoButtons }, { text: '🎛️ Poll / buttons / අංක', run: uiButtons }, go('🌐 Settings web page', 'web'),
    go('💬 Auto replies list', 'replies'), go('💾 Backup', 'backup'),
    { text: '🔄 Restart', run: (x) => askButtons(x, { body: '🔄 Bot එක restart කරන්නද?', choices: [go('✅ ඔව්', 'restart'), { text: '❌ එපා', run: (y) => y.reply('👌 හරි.') }] }) },
  ] });
});
