import { askButtons } from '../lib/buttons.js';
import { cmd, hide } from '../lib/commands.js';
import { UserError, runtime } from '../lib/util.js';

hide('disconnect');
const minisOf = (c) => { if (!c.state.minis) throw new UserError('Mini bots දැන් off.'); return c.state.minis; };
const isOn = (c) => c.config.maxMinis > 0 && c.setting('miniBots') !== false;
const digits = (text) => { const n = text.replace(/\D/g, '').replace(/^00/, ''); return /^0\d{9}$/.test(n) ? `94${n.slice(1)}` : n; };

async function connect(c) {
  const minis = minisOf(c); const p = c.config.prefix;
  if (!isOn(c)) throw new UserError('Mini bots දැන් off.');
  await c.reply('⏳ Code එක ගන්නවා...');
  const mini = await minis.link(c.phone, async (code) => {
    await c.reply(`🔐 *ඔයාගේ code එක පහළ message එකේ*\n\n1. WhatsApp → *Settings* → *Linked devices*\n2. *Link a device*\n3. *Link with phone number instead*\n4. Code එක දාන්න\n\n⌛ විනාඩි 3ක් වලංගුයි.\n🛑 මේ code එක කාටවත් දෙන්න එපා.`);
    await c.send({ text: code.match(/.{1,4}/g).join('-') });
  });
  await c.reply('✅ *Link වුණා!* ඔයාගේ number එකත් දැන් ONYX mini bot කෙනෙක්.\nWhatsApp එකේ *ඔයාගේම chat එක* (Message yourself) බලන්න.');
  const { sock } = mini.state;
  await sock.sendMessage(`${mini.phone}@s.whatsapp.net`, { text: `*🌀 ONYX mini bot ✅*\n\nපටන් ගන්න: *${p}menu*\n\n🔒 දැනට commands වැඩ කරන්නේ *ඔයාට විතරයි*. හැමෝටම දෙන්න: *${p}mode public*\n🔢 Buttons අළු පාටට පේනවා නම් අංකය ගහන්න.\n👥 Main bot ඉන්න groups වල මම නිශ්ශබ්දයි, නැත්නම් උත්තර දෙකක් එනවා.\n🗑️ අයින් කරන්න: *${p}disconnect*, නැත්නම් Linked devices → Log out\n\n${c.config.footer}` })
    .catch((e) => console.error('[mini hello]', e.message));
}

cmd({ name: 'connect', alias: ['minibot', 'getbot'], host: true, react: '🔗', category: 'main', cooldown: 20, desc: 'ඔයාගේ number එකත් mini bot කෙනෙක් කරගන්න (inbox එකේ)', usage: 'connect 94771234567' }, (c) => {
  minisOf(c);
  if (!isOn(c)) throw new UserError('Mini bots දැන් off.');
  if (c.isGroup) throw new UserError('මේක මගේ inbox එකට ඇවිත් ගහන්න. Code එක අනිත් අයට පේන්න හොඳ නෑ.');
  if (!c.phone) throw new UserError('ඔයාගේ number එක මට පේන්නේ නෑ. ටිකකින් ආයෙ try කරන්න.');
  if (c.m.fromMe) throw new UserError('මේ number එක main bot එක. Mini bot එකක් ඕන කෙනා එයාගේ number එකෙන් මට message කරන්න ඕන.');
  if (c.q && digits(c.q) !== c.phone) throw new UserError(`Mini bot එකක් හදන්න පුළුවන් message කරන number එකට විතරයි (ඔයාගේ: ${c.phone}). වෙන number එකකට නම් ඒ number එකෙන් ${c.config.prefix}connect ගහන්න.`);
  return askButtons(c, { body: `🔗 *ONYX mini bot*\nNumber: *${c.phone}*\n\nකලින් මේක දැනගන්න:\n▫️ ඔයාගේ WhatsApp එක මේ bot එක run වෙන computer එකට *linked device* එකක් විදිහට සම්බන්ධ වෙනවා. ඒකට ඔයාගේ messages ලැබෙනවා, ඔයාගේ නමින් messages යවන්නත් පුළුවන්.\n▫️ ඒ නිසා bot owner ව *විශ්වාස නම් විතරක්* කරන්න.\n▫️ WhatsApp එකෙන් bots වලට අවසර නෑ. Number එක block වෙන්න පොඩි අවදානමක් තියෙනවා.\n▫️ ඕන වෙලාවක ${c.config.prefix}disconnect කරන්න පුළුවන්.`, choices: [
    { text: '✅ එකඟයි, code එක එවන්න', run: connect }, { text: '❌ එපා', run: (x) => x.reply('👌 හරි.') },
  ] });
});

cmd({ name: 'disconnect', alias: ['unlink'], react: '🗑️', category: 'main', desc: 'ඔයාගේ mini bot එක අයින් කරන්න' }, async (c) => {
  if (c.state.mini && !c.m.fromMe) return null;
  const minis = minisOf(c); const phone = c.state.mini || c.phone;
  if (!phone || !minis.list.has(phone)) throw new UserError('ඔයාට mini bot එකක් නෑ.');
  if (c.state.mini) await c.reply('👋 Mini bot එක අයින් වෙනවා. ආයෙ ඕන වුණොත් main bot ට connect ගහන්න.');
  const how = await minis.unlink(phone);
  if (!c.state.mini) await c.reply(how === 'logged_out' ? '✅ Mini bot එක අයින් කළා. Login එකත් මැකුවා.' : '✅ Login එක මේ පැත්තෙන් මැකුවා. WhatsApp → Linked devices එකෙනුත් log out කරන්න.');
});

cmd({ name: 'minis', alias: ['minibots'], owner: true, host: true, react: '🤖', category: 'owner', desc: 'Mini bots බලන්න, අයින් කරන්න, on/off' }, (c) => {
  const minis = minisOf(c); const all = minis.linked(); const on = isOn(c);
  const lines = all.map((x) => `▫️ ${x.phone}  ${x.state.status === 'open' ? `🟢 ${runtime((Date.now() - x.state.startedAt) / 1000)}` : '🔴 connect වෙනවා'}`);
  return askButtons(c, { body: `🤖 *Mini bots ${all.length}/${c.config.maxMinis}*\n\n${lines.join('\n') || 'තාම කවුරුත් නෑ.'}\n\nඅලුත් අය: *${on ? 'on ✅' : 'off ❌'}*`, choices: [
    { text: on ? '🔕 අලුත් අයට off' : '🔔 අලුත් අයට on', run: (x) => { x.db.data.settings.miniBots = !on; x.db.save(); return x.reply(`✅ Mini bots: *${on ? 'off' : 'on'}*`); } },
    ...all.slice(0, 9).map((m) => ({ text: `🗑️ ${m.phone}`, run: async (x) => { if (!x.isOwner) return null; await minis.unlink(m.phone); return x.reply(`✅ ${m.phone} අයින් කළා.`); } })),
  ] });
});
