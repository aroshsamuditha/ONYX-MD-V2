import { randomInt } from 'node:crypto';
import { askButtons } from '../lib/buttons.js';
import { local } from '../lib/clock.js';
import { cmd, listen } from '../lib/commands.js';
import { ask } from '../lib/gemini.js';
import { ffmpeg } from '../lib/media.js';
import { tag } from '../lib/message.js';
import { UserError, heavy, pick } from '../lib/util.js';
import { seed } from './edu.js';
import { live, point, start } from './games.js';

const F = { category: 'games', cooldown: 5 };
const go = (text, name, q = '') => ({ text, run: (x) => x.run(name, q) });
const sharpOf = async () => (await import('sharp').catch(() => { throw new UserError('මේ server එකේ photo හදන්න බෑ (sharp නෑ).'); })).default;
const esc = (t) => t.replace(/[&<>"']/g, (x) => `&#${x.charCodeAt(0)};`);

cmd({ ...F, name: 'fun', alias: ['vihilu'], react: '😂', desc: 'Roast, ship, meme, voice effects, emoji film, හොරා-පොලිස්, කේන්දරේ' }, (c) => { const p = c.config.prefix; return askButtons(c, {
  body: `😂 *ONYX Fun*\n\n🔥 *${p}roast*  •  💞 *${p}ship @a @b*\n🖼️ *${p}meme උඩ | යට* (photo එකකට reply)\n🎙️ *${p}voicefx* (voice එකකට reply)`,
  choices: [go('🎬 Emoji film', 'emojimovie'), go('👮 හොරා-පොලිස්', 'horapolis'), go('🤔 මේකද අරකද', 'wyr'), go('🔮 අද කේන්දරේ', 'fortune'), go('🔥 මාව roast කරන්න', 'roast')] }); });

// ---- Roast: other people only when they said yes themselves
const ROASTS = ['{n} ට "විනාඩි 5කින් එනවා" කියන්නේ කාල යන්ත්‍රයක් හදලා ඉවර වුණාම කියන එකට 😂', '{n} ගේ phone එකේ battery එක වගේ: උදේ 100%, වැඩක් කියපු ගමන් 2% 🔋', '{n} alarm 7ක් තියනවා. නැගිටින්නේ අල්ලපු ගෙදර අය 😴', '{n} "diet එකක් පටන් ගත්තා" කියලා කොත්තුවක් order කරනවා 🍛', '{n} ගේ Wi-Fi password එක වගේ: දිගයි, තේරෙන්නේ නෑ, ඒත් නැතුව බෑ 📶'];
cmd({ ...F, name: 'roast', react: '🔥', cooldown: 10, desc: 'සිංහල විහිළු roast. වෙන කෙනෙක්ව, එයා කැමති නම් විතරයි', usage: 'roast | roast @යාළුවා | roast on | roast off' }, async (c) => {
  const a = c.args[0]?.toLowerCase(); const p = c.config.prefix;
  if (a === 'on' || a === 'off') { const u = c.db.user(c.userId); if (a === 'on') u.roast = true; else delete u.roast; c.db.save(); return c.reply(a === 'on' ? '🔥 හරි, දැන් යාළුවන්ට ඔයාව roast කරන්න පුළුවන්. නවත්තන්න: *.roast off*' : '🛡️ දැන් කාටවත් ඔයාව roast කරන්න බෑ.'); }
  const jid = c.m.mentions[0] || (c.m.quoted && !c.m.ids.has(c.m.quoted.sender) ? c.m.quoted.sender : null); let name = c.name;
  if (jid && !c.m.ids.has(jid)) {
    if ([c.m.me, c.m.meLid].includes(jid)) return c.reply('මාව roast කරන්න? මම දැනටමත් ඔයාගේ messages ඔක්කොම කියවනවා. ඒ ඇති දඬුවම 😌');
    const id = c.findMember(jid)?.phoneNumber?.split('@')[0] || jid.split('@')[0]; const u = c.db.data.users[id] || c.db.data.users[jid];
    if (!u?.roast) return c.send({ text: `🛡️ ${tag(jid)} තාම කැමති වෙලා නෑ. එයා *${p}roast on* ගැහුවොත් පුළුවන්.`, mentions: [jid] }, { quoted: c.m.msg });
    name = tag(jid);
  }
  let text = null;
  if (c.config.geminiKey) text = await ask(`Write one short, funny, friendly roast in spoken Sinhala (2 or 3 sentences, a few emojis), the kind close friends laugh at together. Joke only about harmless habits: being late, sleeping in, phone use, excuses, food, exams. Never about looks, body, skin colour, family, money, religion, race, language, love life, illness or intelligence. No swearing. Call the person exactly NAME. Variety number ${randomInt(1e6)}.`).catch(() => null);
  const safe = text?.includes('NAME') ? text.replaceAll('NAME', () => name) : pick(ROASTS).replaceAll('{n}', () => name);
  return c.send({ text: `🔥 ${safe}\n\n_විහිළුවක් 😄_`, mentions: jid ? [jid] : [] }, { quoted: c.m.msg });
});

// ---- Ship: always the same answer for the same two people
export const shipScore = (a, b) => seed('ship', ...[a, b].sort()) % 101;
async function shipPicture(n) {
  const sharp = await sharpOf(); const level = 330 - n * 2.4;
  const heart = 'M400 350C330 300 230 235 230 160c0-55 42-90 88-90 34 0 64 18 82 50 18-32 48-50 82-50 46 0 88 35 88 90 0 75-100 140-170 190z';
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="420"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#2a1140"/><stop offset="1" stop-color="#7a1f4d"/></linearGradient><clipPath id="h"><path d="${heart}"/></clipPath></defs><rect width="800" height="420" fill="url(#g)"/><path d="${heart}" fill="#ffffff22"/><rect clip-path="url(#h)" x="200" y="${level}" width="400" height="400" fill="#ff4f7b"/><path d="${heart}" fill="none" stroke="#ffd3df" stroke-width="6"/><text x="400" y="225" text-anchor="middle" font-family="DejaVu Sans, Segoe UI, sans-serif" font-weight="800" font-size="84" fill="#fff">${n}%</text></svg>`)).png().toBuffer();
}
cmd({ ...F, name: 'ship', alias: ['match'], react: '💞', desc: 'දෙන්නෙක් කොච්චර ගැළපෙනවද? (විහිළුවට)', usage: 'ship @a @b' }, async (c) => {
  const two = [...new Set(c.m.mentions)]; if (two.length === 1) two.unshift(c.sender); if (two.length !== 2) throw new UserError(`දෙන්නෙක්ව mention කරන්න: ${c.config.prefix}ship @නිමල් @කමලා`);
  const n = shipScore(...two.map((j) => c.findMember(j)?.id || j)); const say = n >= 90 ? 'පරිප්පුයි පොල් සම්බෝලයි වගේ! 💯' : n >= 70 ? 'කිරිබතුයි ලුණු මිරිසුයි 🤝' : n >= 45 ? 'තේ එකට සීනි අඩුයි, ඒත් බොන්න පුළුවන් ☕' : n >= 20 ? 'කොත්තුවට ජෑම් වගේ 😬' : 'උතුරු ධ්‍රැවයයි දකුණු ධ්‍රැවයයි 🥶';
  return c.send({ image: await heavy(() => shipPicture(n)), caption: `💞 ${tag(two[0])} + ${tag(two[1])} = *${n}%*\n${say}\n\n_විහිළුවක් විතරයි 😄_`, mentions: two }, { quoted: c.m.msg });
});

// ---- Meme
export async function meme(photo, top, bottom) {
  const sharp = await sharpOf(); const { data, info } = await sharp(photo).rotate().resize(1080, 1350, { fit: 'inside' }).jpeg().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info; const layers = [];
  for (const [text, where] of [[top, 'top'], [bottom, 'bottom']]) {
    if (!text) continue;
    const draw = (color) => sharp({ text: { text: `<span foreground="${color}" weight="800">${esc(text)}</span>`, font: 'Noto Sans Sinhala, Nirmala UI, Iskoola Pota, sans', width: Math.round(W * 0.9), height: Math.round(H * ([...text].length > 45 ? 0.26 : [...text].length > 18 ? 0.19 : 0.12)), align: 'centre', rgba: true, wrap: 'word-char' } }).png().toBuffer({ resolveWithObject: true });
    const [white, black] = [await draw('#ffffff'), await draw('#000000')]; const left = Math.round((W - white.info.width) / 2); const y = where === 'top' ? Math.round(H * 0.035) : H - white.info.height - Math.round(H * 0.035); const o = Math.max(3, Math.round(W / 220));
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) layers.push({ input: black.data, left: Math.max(0, left + Math.round(dx * o)), top: Math.max(0, y + Math.round(dy * o)) });
    layers.push({ input: white.data, left, top: y });
  }
  return sharp(data).composite(layers).jpeg({ quality: 88 }).toBuffer();
}
cmd({ ...F, name: 'meme', react: '🖼️', desc: 'Photo එකකට උඩින් යටින් අකුරු', usage: 'meme උඩ අකුරු | යට අකුරු (photo එකකට reply)' }, async (c) => {
  const photo = [c.m, c.m.quoted].find((x) => x?.media === 'image'); if (!photo) throw new UserError(`Photo එකකට reply කරලා: ${c.config.prefix}meme උඩ අකුරු | යට අකුරු`);
  const [top = '', bottom = ''] = c.q.split('|').map((x) => x.trim().slice(0, 90)); if (!top && !bottom) throw new UserError('අකුරුත් දෙන්න: උඩ | යට');
  return c.send({ image: await heavy(async () => meme(await photo.download(15), top, bottom)), caption: c.config.footer }, { quoted: c.m.msg });
});

// ---- Voice effects
export const EFFECTS = {
  '🐿️ Chipmunk': 'asetrate=48000*1.5,aresample=48000,atempo=0.8', '🐻 බර කටහඬ': 'asetrate=48000*0.72,aresample=48000,atempo=1.25',
  '🤖 Robot': "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75,volume=3.5", '👻 බූතයා': 'asetrate=48000*0.85,aresample=48000,aecho=0.8:0.8:90|180|320:0.5|0.35|0.25,tremolo=f=5:d=0.4',
  '🕳️ ගුහාව': 'aecho=0.8:0.9:500|900:0.4|0.25', '📻 පරණ radio': 'highpass=f=500,lowpass=f=2600,acrusher=bits=8:mix=0.35,volume=1.6',
  '🌊 වතුර යට': 'lowpass=f=450,vibrato=f=4:d=0.5,volume=2', '⏪ ආපස්සට': 'areverse', '⚡ වේගෙන්': 'atempo=1.6', '🐌 හෙමින්': 'atempo=0.65',
};
export const voiceEffect = (data, filter) => ffmpeg(data, ['-vn', '-t', '180', '-af', `aresample=48000,${filter}`, '-c:a', 'libopus', '-b:a', '48k', '-ac', '1', '-ar', '48000'], 'ogg');
cmd({ ...F, name: 'voicefx', alias: ['vfx', 'voicechange'], react: '🎙️', desc: 'Voice එක chipmunk, robot, බූතයා වගේ කරනවා', usage: 'voicefx (voice / audio එකකට reply)' }, (c) => {
  const src = [c.m.quoted, c.m].find((x) => ['audio', 'video'].includes(x?.media)); if (!src) throw new UserError('Voice එකකට reply කරන්න.');
  if (Number(src.node.seconds || 0) > 180) throw new UserError('විනාඩි 3කට අඩු එකක් දෙන්න.');
  return askButtons(c, { body: '🎙️ *Voice effects*\n\nපළවෙනි විනාඩි 3 විතරයි.', choices: Object.entries(EFFECTS).map(([text, f]) => ({ text, loading: '🎙️ Voice එක හදනවා', run: async (x) => x.send({ audio: await heavy(async () => voiceEffect(await src.download(20), f)), mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: x.m.msg }) })) });
});

// ---- Emoji film
export const FILMS = [['☀️🌳', 'සූරිය අරණ', 'suriya arana'], ['💰🔎', 'නිධානය', 'nidhanaya'], ['🏘️🔄', 'ගම්පෙරළිය', 'gamperaliya'], ['🌕🌑', 'පුර හඳ කළුවර', 'purahanda kaluwara'], ['☀️🕛', 'ඉර මැදියම', 'ira madiyama'], ['🔥🥵', 'අග්නි දාහය', 'agni dahaya'], ['☁️🌸', 'ආකාස කුසුම්', 'akasa kusum'], ['🐝🚶', 'බඹරු ඇවිත්', 'bambaru awith'], ['🎭🤡', 'වෙස් ගත්තෝ', 'wes gaththo'], ['🏹🌵', 'දඩබිම', 'dadabima'], ['🌙🧚‍♂️', 'සඳ කිඳුරු', 'sanda kinduru'], ['👹❤️👸', 'කුස පබා', 'kusa paba'], ['🤴🐘⚔️', 'මහරජ ගැමුණු', 'maharaja gemunu'], ['🥇👗', 'රන් සළු', 'ran salu'], ['🌍↔️🌏', 'දෙලොවක් අතර', 'delovak athara'], ['4️⃣💪', 'හතර දෙනාම සූරයෝ', 'hathara denama surayo'], ['7️⃣🌊', 'සත් සමුදුර', 'sath samudura'], ['3️⃣🛣️', 'තුංමං හන්දිය', 'thunman handiya'], ['5️⃣🌾', 'අක්කර පහ', 'akkara paha'], ['🤐❤️', 'ගොළු හදවත', 'golu hadawatha'], ['🥇🦪🏝️', 'රන්මුතු දූව', 'ranmuthu duwa'], ['✉️🏇', 'සන්දේශය', 'sandeshaya'], ['🤾‍♂️🇩🇪😅', 'මච්චං', 'machan'], ['🦢😢', 'හංස විලක්', 'hansa vilak'], ['👀😢', 'දෑස නිසා', 'desa nisa']];
/** Spelling differences that sound the same do not matter. */
export const plainName = (t) => t.toLowerCase().replace(/[\u200d\u200c\s.,!?'"“”()-]/g, '').replace(/ණ/g, 'න').replace(/ළ/g, 'ල').replace(/[ශෂ]/g, 'ස').replace(/ඳ/g, 'ද').replace(/ඹ/g, 'බ').replace(/න්ද/g, 'ද').replace(/ම්බ/g, 'බ').replace(/th/g, 't').replace(/dh/g, 'd').replace(/w/g, 'v').replace(/aa/g, 'a').replace(/ee|ii/g, 'i').replace(/oo|uu/g, 'u');
cmd({ ...F, name: 'emojimovie', alias: ['emojifilm', 'efilm'], react: '🎬', desc: 'Emojis වලින් සිංහල film එක හොයන්න', usage: 'emojimovie | emojimovie hint | emojimovie skip' }, (c) => {
  const g = live(c); const a = c.args[0]?.toLowerCase();
  if (g?.type === 'film' && a === 'hint') { g.at = Date.now(); const words = g.film[1].split(' '); return c.reply(`💡 වචන ${words.length}යි. පටන් ගන්නේ *${[...new Intl.Segmenter('si', { granularity: 'grapheme' }).segment(words[0])][0].segment}...*`); }
  if (g?.type === 'film' && (a === 'skip' || !a)) { c.state.games.delete(c.chat); if (a === 'skip') return c.reply(`⏭️ උත්තරය: *${g.film[1]}*`); }
  const used = (c.state.filmsUsed ??= new Map()); let seen = used.get(c.chat) || []; if (seen.length >= FILMS.length) seen = []; const i = pick(FILMS.map((_, k) => k).filter((k) => !seen.includes(k))); used.set(c.chat, [...seen, i]);
  start(c, { type: 'film', film: FILMS[i] }); const p = c.config.prefix; return c.reply(`🎬 *මේ සිංහල film එක මොකක්ද?*\n\n${FILMS[i][0]}\n\nනම සිංහලෙන් හරි Singlish වලින් හරි ගහන්න.\n💡 *${p}emojimovie hint*  •  ⏭️ *${p}emojimovie skip*`);
});
listen(async (c) => {
  if (c.isCommand || !c.text) return; const g = live(c); if (g?.type !== 'film') return;
  const t = plainName(c.text); if (![g.film[1], g.film[2]].some((x) => plainName(x) === t)) return; // ordinary chat goes on
  c.state.games.delete(c.chat); await c.reply(`🎉 හරි ${c.name}! *${g.film[1]}* ${g.film[0]}\n🏆 ලකුණු: ${point(c)}\n\nතව එකක්: *${c.config.prefix}emojimovie*`); return true;
}, 28);

// ---- රජා, ඇමති, පොලිස්, හොරා
const ROLES = [['raja', '👑 රජා', 1000], ['amathi', '🎩 ඇමති', 800], ['police', '👮 පොලිස්', 500], ['hora', '🦹 හොරා', 0]];
export function deal(ids, random = randomInt) { const left = [...ids]; return Object.fromEntries(ROLES.map(([role]) => [role, left.splice(random(left.length), 1)[0]])); }
cmd({ ...F, name: 'horapolis', alias: ['mafia', 'hora', 'rajaamathi'], group: true, react: '👮', desc: 'රජා, ඇමති, හොරා, පොලිස්. හතර දෙනෙක් ඕන', usage: 'horapolis' }, (c) => {
  start(c, { type: 'hora', stage: 'join', people: new Map(), round: 0 }); const g = c.state.games.get(c.chat);
  const begin = async (x) => {
    g.stage = 'guess'; g.at = Date.now(); const roles = deal([...g.people.keys()]); const who = (r) => g.people.get(roles[r]); const suspects = [...g.people.keys()].filter((id) => ![roles.police, roles.raja].includes(id)).sort(() => Math.random() - 0.5);
    let missed = 0;
    for (const [r, name] of ROLES) await x.sock.sendMessage(who(r).jid, { text: `🤫 *${x.meta?.subject || 'Group'}* එකේ ඔයා *${name}*!${r === 'hora' ? '\nපොලිසියට අහුවෙන්න එපා 😎' : r === 'police' ? '\nGroup එකට ගිහින් හොරාව අල්ලන්න.' : '\nපොලිසියට කියන්න එපා.'}` }).catch(() => { missed += 1; });
    if (missed) { x.state.games.delete(x.chat); return x.reply('❌ Inbox messages යවන්න බැරි වුණා, ඒ නිසා game එක නැවැත්තුවා.'); }
    const { police, raja } = roles;
    return askButtons(x, { open: true, body: `👑 රජා: ${tag(who('raja').jid)}\n👮 පොලිස්: ${tag(who('police').jid)}\n\n*${g.people.get(police).name}*, හොරා කවුද? 🕵️\n_තෝරන්න පුළුවන් පොලිසියට විතරයි._`, choices: suspects.map((id) => ({ text: `🦹 ${g.people.get(id).name}`, run: (y) => {
      if (x.state.games.get(x.chat) !== g || g.stage !== 'guess') return y.react('⌛'); if (y.userId !== police) return y.react('🙈');
      g.stage = 'done'; x.state.games.delete(x.chat); const caught = id === roles.hora;
      const points = ROLES.map(([r, name, n]) => [r, name, r === 'police' ? (caught ? 500 : 0) : r === 'hora' ? (caught ? 0 : 500) : n]);
      for (const [r, , n] of points) if (n) { const u = y.db.user(roles[r]); u.score = (u.score || 0) + n / 500; u.name = who(r).name; } y.db.save();
      return y.send({ text: `${caught ? '🚔 *හොරාව අල්ලගත්තා!*' : '🏃💨 *හොරා පැන්නා!* වැරදි කෙනා අල්ලගත්තේ.'}\n\n${points.map(([r, name, n]) => `${name}: ${tag(who(r).jid)} • ${n}`).join('\n')}\n\nආයෙ: *${y.config.prefix}horapolis*`, mentions: Object.values(roles).map((k) => g.people.get(k).jid) });
    } })), });
  };
  return askButtons(c, { open: true, body: '👮 *රජා, ඇමති, හොරා, පොලිස්*\n\nහතර දෙනෙක් ඕන. එකතු වුණාම කවුද කියලා bot එක inbox එකට කියනවා. පොලිසිය හොරාව හොයාගන්න ඕන!', choices: [
    { text: '🙋 මාත් එනවා', run: async (x) => {
      if (x.state.games.get(x.chat) !== g || g.stage !== 'join') return x.react('⌛'); if (g.people.has(x.userId)) return x.react('✅');
      g.people.set(x.userId, { jid: x.sender, name: x.name.slice(0, 25) }); g.at = Date.now(); if (g.people.size < 4) return x.reply(`🙋 *${x.name}* ආවා! තව ${4 - g.people.size} දෙනයි.`); return begin(x);
    } },
    { text: '🛑 නවත්තන්න', run: (x) => { if (x.userId !== c.userId && !x.isAdmin) return x.react('🙈'); if (x.state.games.get(x.chat) === g) x.state.games.delete(x.chat); return x.reply('🏁 නැවැත්තුවා.'); } },
  ] });
});

// ---- This or that: an ordinary WhatsApp poll, so WhatsApp counts the votes
export const WYR = [['හැමදාම කොත්තු', 'හැමදාම බත්'], ['Phone එක නැතුව සතියක්', 'යාළුවෝ නැතුව සතියක්'], ['අතීතෙට යන්න', 'අනාගතේට යන්න'], ['පියාඹන්න පුළුවන්', 'නොපෙනී ඉන්න පුළුවන්'], ['මුහුද', 'කන්ද'], ['උදේ 4ට නැගිටින්න', 'රෑ 4ට නිදාගන්න'], ['WhatsApp නැතුව', 'YouTube නැතුව'], ['හැමදාම වැස්ස', 'හැමදාම අව්ව'], ['හැම භාෂාවක්ම දන්නවා', 'හැම සංගීත භාණ්ඩයක්ම වාදනය කරනවා'], ['ලක්ෂයක් දැන්', 'අවුරුද්දකින් ලක්ෂ 5ක්'], ['තේ', 'කෝපි'], ['සිංහල film එකක්', 'Series එකක් season එකම'], ['විභාගේ ප්‍රශ්න කලින් දැනගන්න', 'ආයෙ විභාග නැති වෙන්න'], ['Teleport වෙන්න', 'හිත කියවන්න'], ['සින්දු නැතුව', 'Films නැතුව'], ['පැය 24ක් නිදාගන්න', 'පැය 24ක් කන්න'], ['පොල් සම්බෝල', 'ලුණු මිරිස්'], ['ප්‍රසිද්ධ වෙන්න', 'ධනවත් වෙන්න'], ['Train එකේ දොර ළඟ', 'Bus එකේ window seat එක'], ['1990 ගණන්වල ජීවත් වෙන්න', '2100 දී ජීවත් වෙන්න']];
cmd({ ...F, name: 'wyr', alias: ['mekada', 'thisorthat'], react: '🤔', desc: '"මේකද අරකද?" poll එකක්', usage: 'wyr | wyr තේ | කෝපි' }, (c) => {
  const mine = (c.q || '').split('|').map((x) => x.trim().slice(0, 80)).filter(Boolean); if (c.q && (mine.length !== 2 || mine[0] === mine[1])) throw new UserError(`දෙකක් දෙන්න: ${c.config.prefix}wyr තේ | කෝපි`);
  return c.send({ poll: { name: '🤔 මේකද අරකද?', values: mine.length ? mine : pick(WYR), selectableCount: 1 } });
});

// ---- A silly horoscope: the same all day for one person
const PART = [['අද ඔයාගේ phone එකේ battery එක පැය දෙකක් වැඩියෙන් තියෙයි', 'අද කවුරුහරි ඔයාට තේ එකක් හදලා දෙයි', 'අද ඔයා යන bus එකේ seat එකක් හම්බවෙයි. ඇත්තමයි', 'අද ඔයාගේ විහිළුවට දෙන්නෙක් හිනා වෙයි. එක්කෙනෙක් ඔයා', 'අද නැති වුණු පෑනක් සාක්කුවෙන්ම හම්බවෙයි', 'අද group එකේ ඔයාගේ message එකට කවුරුහරි reply කරයි'], ['ඒත් remote එකෙන් පරිස්සමෙන් ඉන්න', 'හැබැයි "විනාඩියකින් එනවා" කියන අයව විශ්වාස කරන්න එපා', 'ඒත් ෆ්‍රිජ් එක 5 වතාවක් ඇරියත් අලුත් දෙයක් නෑ', 'හැබැයි අවසාන බිස්කට් එක ගැන යුද්ධයක් ළඟයි', 'ඒත් alarm එක snooze කළොත් ග්‍රහයෝ තරහා වෙයි', 'හැබැයි Wi-Fi ග්‍රහයා නීචයි']];
const FOOD = ['කොත්තු 🍛', 'කිරිබත් 🍚', 'පොල් රොටී 🫓', 'වඩේ 🍩', 'තේ ☕', 'අච්චාරු 🥭', 'ආප්ප 🥞'];
export function fortune(id, date) { const s = (k, n) => seed(date, id, k) % n; return `${PART[0][s('a', PART[0].length)]}, ${PART[1][s('b', PART[1].length)]}.\n\n🍀 වාසනාව: ${'⭐'.repeat(1 + s('c', 5))}\n🔢 වාසනාවන්ත අංකය: ${1 + s('d', 99)}\n🍽️ වාසනාවන්ත කෑම: ${FOOD[s('e', FOOD.length)]}`; }
cmd({ ...F, name: 'fortune', alias: ['kendare', 'lagna'], react: '🔮', desc: 'විහිළු කේන්දරේ' }, (c) => c.reply(`🔮 *${c.name} ගේ අද කේන්දරේ*\n\n${fortune(c.userId, local().date)}\n\n_ග්‍රහයෝ නෙවෙයි, bot එකක් කිව්වේ 😂_`));
