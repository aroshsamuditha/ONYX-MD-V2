import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.OWNER_NUM = '94771111111'; process.env.PREFIX = '.'; process.env.MODE = 'public'; process.env.UI_TYPE = 'button';
const { commands, loadPlugins } = await import('../lib/commands.js');
const { Db } = await import('../lib/db.js');
const { createState } = await import('../lib/state.js');
const { createHandler } = await import('../lib/handler.js');
const { calculate } = await import('../lib/calc.js');
const { linkFrom, parseDuration, createQueue } = await import('../lib/util.js');
const { bestMove, winner } = await import('../lib/ttt.js');
const { startReminders } = await import('../lib/reminders.js');
const { parseDate, parseFeed, startNews, takeNew, newsStore } = await import('../lib/news.js');
const { prepareAuth } = await import('../lib/client.js');
const { encodeSession } = await import('../lib/session-id.js');
const { logoSvg } = await import('../lib/logo.js');

const BOT = '94700000000@s.whatsapp.net'; const GROUP = '1203@g.us';
const OWNER = '94771111111@s.whatsapp.net'; const ADMIN = '111@lid'; const USER = '222@lid';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'onyx-test-'));
let n = 0;

function setup({ botAdmin = true } = {}) {
  const sent = []; const actions = [];
  const sock = {
    user: { id: '94700000000:5@s.whatsapp.net', lid: '999:5@lid' }, logger: {},
    sendMessage: async (to, content) => { sent.push({ to, ...content }); return { key: { id: `s${sent.length}`, remoteJid: to } }; },
    groupMetadata: async () => ({ id: GROUP, subject: 'Test', participants: [
      { id: '999@lid', phoneNumber: BOT, admin: botAdmin ? 'admin' : null }, { id: ADMIN, phoneNumber: '94772222222@s.whatsapp.net', admin: 'admin' },
      { id: USER, phoneNumber: '94773333333@s.whatsapp.net', admin: null }, { id: '333@lid', admin: null }] }),
    groupParticipantsUpdate: async (g, who, action) => { actions.push([action, ...who]); return who.map((jid) => ({ jid, status: '200' })); },
    groupSettingUpdate: async (g, s) => { actions.push([s]); }, sendPresenceUpdate: async () => {}, readMessages: async (k) => { actions.push(['read', k.length]); },
    signalRepository: { lidMapping: { getPNForLID: async () => null } },
  };
  const db = new Db(path.join(dir, `db${n++}.json`)); const state = createState();
  const { handle } = createHandler({ sock, db, state });
  const say = async (text, { from = USER, group = true, ctx, alt, fromMe = false } = {}) => {
    const start = sent.length;
    const key = group ? { remoteJid: GROUP, participant: from, participantAlt: alt, id: `m${n++}`, fromMe } : { remoteJid: from, remoteJidAlt: alt, id: `m${n++}`, fromMe };
    const message = ctx ? { extendedTextMessage: { text, contextInfo: ctx } } : { conversation: text };
    await handle({ key, message, pushName: 'Nimal' });
    return sent.slice(start);
  };
  return { sock, db, state, say, sent, actions, handle };
}
const texts = (list) => list.map((x) => x.text || x.caption || x.interactive?.body || '').join('\n');
const buttons = (list) => list.find((x) => x.interactive)?.interactive.nativeFlow.buttons;

before(async () => { await loadPlugins(); });

test('every command has a description and a known category', () => {
  assert.ok(commands.length > 80);
  for (const c of commands) { assert.ok(c.desc, c.name); assert.ok(['main', 'ai', 'edu', 'studio', 'lanka', 'download', 'convert', 'search', 'group', 'games', 'tools', 'owner'].includes(c.category), c.name); }
});
test('menu lists commands and hides owner commands from others', async () => {
  const t = setup();
  const out = texts(await t.say('.menu all'));
  assert.match(out, /\.song/); assert.match(out, /\.protect/); assert.doesNotMatch(out, /settings/);
  assert.match(texts(await t.say('.menu all', { from: '1@lid', alt: OWNER })), /settings/);
  assert.match(texts(await t.say('.menu song', { from: '5@lid' })), /YouTube/);
});
test('owner is matched exactly, not by a part of the number', async () => {
  const t = setup();
  assert.match(texts(await t.say('.mode private', { from: '9477111111@s.whatsapp.net', group: false })), /owner/);
  assert.match(texts(await t.say('.mode private', { from: OWNER, group: false })), /private/);
  assert.equal((await t.say('.ping')).length, 0, 'private mode ignores others');
  assert.ok((await t.say('.ping', { from: '5@lid', group: false, alt: OWNER })).length > 0, 'LID owner still works');
});
test('group commands need an admin, and the bot must be admin', async () => {
  const t = setup();
  assert.match(texts(await t.say('.mute')), /admins/); assert.equal(t.actions.length, 0);
  await t.say('.mute', { from: ADMIN }); assert.deepEqual(t.actions, [['announcement']]);
  const u = setup({ botAdmin: false }); assert.match(texts(await u.say('.mute', { from: ADMIN })), /bot/); assert.equal(u.actions.length, 0);
  assert.match(texts(await t.say('.mute', { from: USER, group: false })), /group/);
});
test('kick refuses admins and removes members', async () => {
  const t = setup();
  await t.say('.kick @111', { from: OWNER, ctx: { mentionedJid: [ADMIN] } }); assert.equal(t.actions.length, 0);
  await t.say('.kick @222', { from: ADMIN, ctx: { mentionedJid: [USER] } }); assert.deepEqual(t.actions, [['remove', USER]]);
});
test('antilink: warns, then removes on the third time; admins are free', async () => {
  const t = setup(); const link = 'join https://chat.whatsapp.com/abcDEF';
  assert.equal((await t.say(link)).length, 0, 'off by default');
  await t.say('.antilink warn', { from: ADMIN });
  assert.equal((await t.say(link, { from: ADMIN })).length, 0);
  for (let i = 1; i <= 3; i += 1) { const out = await t.say(link); assert.ok(out.some((x) => x.delete)); }
  assert.deepEqual(t.actions, [['remove', USER]]);
  assert.ok(t.db.group(GROUP).warns[USER] === undefined);
});
test('antispam and bad words', async () => {
  const t = setup(); await t.say('.antispam on', { from: ADMIN }); await t.say('.antibad on', { from: ADMIN });
  assert.equal((await t.say('wesidi ekak')).length, 0);
  assert.ok((await t.say('oya wesi')).some((x) => x.delete));
  let hit = false; for (let i = 0; i < 8; i += 1) hit ||= (await t.say(`msg ${i}`, { from: '333@lid' })).some((x) => x.delete);
  assert.ok(hit);
});
test('auto reply answers once a minute and never answers itself', async () => {
  const t = setup();
  process.env.X = '1';
  const first = await t.say('Hi', { from: '94775555555@s.whatsapp.net', group: false });
  assert.match(texts(first), /කොහොමද/);
  assert.equal((await t.say('hi', { from: '94775555555@s.whatsapp.net', group: false })).length, 0);
  assert.equal((await t.say('gm', { from: '94776666666@s.whatsapp.net', group: false, fromMe: true })).length, 0);
});
test('status and newsletter messages are never answered', async () => {
  const t = setup();
  await t.handle({ key: { remoteJid: 'status@broadcast', participant: USER, id: 'x' }, message: { conversation: '.menu' } });
  await t.handle({ key: { remoteJid: '1@newsletter', id: 'x' }, message: { conversation: '.menu' } });
  assert.equal(t.sent.length, 0); assert.deepEqual(t.actions, [['read', 1]]);
});
test('ban, cooldown and command errors', async () => {
  const t = setup();
  await t.say('.ban @222', { from: OWNER, ctx: { mentionedJid: [USER] } });
  assert.equal((await t.say('.ping', { alt: '94773333333@s.whatsapp.net' })).length, 0);
  assert.match(texts(await t.say('.calc 2+', { from: '333@lid' })), /❌/);
  assert.equal((await t.say('.calc 1+1', { from: '333@lid' }))[0].react.text, '⏳');
});
test('view once media cannot be saved through other commands', async () => {
  const t = setup();
  const out = await t.say('.sticker', { ctx: { stanzaId: 'q', participant: ADMIN, quotedMessage: { imageMessage: { viewOnce: true, mimetype: 'image/jpeg' } } } });
  assert.match(texts(out), /View once/);
});
test('tic tac toe: the bot never loses and turns are respected', async () => {
  const t = setup();
  await t.say('.ttt', { from: USER }); await t.say('1', { from: '333@lid' });
  assert.equal(t.state.games.get(GROUP).board.filter(Boolean).length, 0);
  await t.say('1'); assert.equal(t.state.games.get(GROUP).board.filter(Boolean).length, 2);
  const play = (b) => { const w = winner(b); if (w) { assert.notEqual(w, 'X'); return; } b.forEach((v, i) => { if (v) return; let x = b.with(i, 'X'); if (!winner(x)) x = x.with(bestMove(x), 'O'); play(x); }); };
  play(Array(9).fill(null));
});
test('calculator', () => {
  for (const [q, a] of [['2+3*4', 14], ['(5+3)*2', 16], ['2^3^2', 512], ['-2^2', -4], ['sqrt(16)+5!', 124], ['50%*200', 100], ['10%3', 1], ['0.1+0.2', 0.3], ['5×4÷2', 10], ['2^-1', 0.5]]) assert.equal(calculate(q), a, q);
  for (const bad of ['process.exit()', 'constructor(1)', '1/0', '', '2+', '(1', '('.repeat(150), '1;2']) assert.throws(() => calculate(bad), undefined, bad);
});
test('links are limited to the right sites', () => {
  assert.equal(linkFrom('see https://www.tiktok.com/@a/video/1', ['tiktok.com']), 'https://www.tiktok.com/@a/video/1');
  for (const bad of ['https://tiktok.com.evil.lk/x', 'https://evil.lk/tiktok.com', 'http://127.0.0.1/', 'https://tiktok.com@evil.lk/']) assert.equal(linkFrom(bad, ['tiktok.com']), null);
});
test('reminders fire once and survive a restart', async () => {
  const t = setup(); await t.say('.remind 1h tea', { from: '333@lid' }); t.db.flush();
  const db = new Db(t.db.file); assert.equal(db.data.reminders.length, 1); db.data.reminders[0].at = 1;
  const state = createState(); state.status = 'open'; state.sock = t.sock; const tick = startReminders({ db, state });
  t.sent.length = 0; await tick(); await tick(); assert.equal(t.sent.length, 1); assert.match(t.sent[0].text, /tea/);
  assert.equal(parseDuration('1h30m'), 5400000); assert.equal(parseDuration('abc'), null);
});
test('session id is written once and replaced only when it changes', () => {
  const d = path.join(dir, 'auth'); const read = () => JSON.parse(fs.readFileSync(path.join(d, 'creds.json')));
  prepareAuth(d, encodeSession('{"a":1}')); fs.writeFileSync(path.join(d, 'creds.json'), '{"a":1,"updated":true}');
  prepareAuth(d, encodeSession('{"a":1}')); assert.equal(read().updated, true);
  prepareAuth(d, encodeSession('{"a":2}')); assert.deepEqual(read(), { a: 2 });
  assert.throws(() => prepareAuth(d, 'abc#mega'));
});
const { Minis } = await import('../lib/minis.js');
test('mini bots: only for the number that asks, private at first, quiet near the main bot, deleted on disconnect', async (tt) => {
  const t = setup(); const root = path.join(dir, 'minis'); const loggedOut = []; let last;
  t.state.sock = t.sock; const NUM = '94773333333'; const PN = `${NUM}@s.whatsapp.net`;
  const mk = () => new Minis({ main: t.state, root, jobs: false, start: async (o) => {
    last = o; const msgs = [];
    const sock = { ...t.sock, user: { id: `${o.phone}:9@s.whatsapp.net`, lid: '222:9@lid' }, sent: msgs, sendMessage: async (to, x) => { msgs.push({ to, ...x }); return { key: { id: `z${msgs.length}` } }; }, logout: async () => { loggedOut.push(o.phone); }, end() {} };
    o.state.sock = sock; if (o.pair) await o.onCode('ABCDEFGH'); o.state.status = 'open'; o.onOpen?.();
  } });
  t.state.minis = mk();
  const ask = async (q = '', opt = {}) => { t.state.cooldowns.clear(); return t.say(`.connect ${q}`, { from: '222@lid', alt: PN, group: false, ...opt }); };
  assert.match(texts(await ask('94779999999')), /message කරන number/, 'cannot link another person');
  assert.match(texts(await ask('', { group: true })), /inbox/); assert.match(texts(await ask('', { fromMe: true, alt: undefined })), /main bot/);
  assert.equal(buttons(await ask('0773333333')).length, 2); assert.equal(t.state.minis.list.size, 0, 'nothing before agreeing');
  const said = texts(await t.say('1', { from: '222@lid', alt: PN, group: false })); assert.match(said, /ABCD-EFGH/); assert.match(said, /Link වුණා/);
  const mini = t.state.minis.list.get(NUM); assert.ok(mini.linked); assert.match(texts(mini.state.sock.sent), /mini bot/);
  assert.match(texts(await t.say('1', { from: '222@lid', alt: PN, group: false })), /දැනටමත්/);

  const h = createHandler({ sock: mini.state.sock, db: mini.db, state: mini.state }).handle; const out = mini.state.sock.sent;
  const say = async (text, key, meta) => { out.length = 0; mini.state.cooldowns.clear(); if (meta) mini.state.groups.set(key.remoteJid, { at: Date.now(), meta: { participants: meta } }); await h({ key: { id: `q${n++}`, ...key }, message: { conversation: text }, pushName: 'x' }); return texts(out); };
  assert.match(await say('.mode', { remoteJid: PN, fromMe: true }), /private/);
  assert.equal(await say('.menu', { remoteJid: '94775555555@s.whatsapp.net' }), '', 'strangers get nothing');
  assert.equal(await say('.mode public', { remoteJid: OWNER }), '', 'the main owner has no rights in it');
  assert.equal(await say('.menu', { remoteJid: BOT, fromMe: true }), '', 'silent in the main bot inbox');
  assert.equal(await say('.menu', { remoteJid: '55@g.us', participant: PN, fromMe: true }, [{ id: PN }, { id: '999@lid', phoneNumber: BOT }]), '', 'silent where the main bot is');
  assert.match(await say('.menu', { remoteJid: '66@g.us', participant: PN, fromMe: true }, [{ id: PN }]), /ONYX/);
  for (const x of ['.restart', '.setreply a | b', '.connect', '.minis']) assert.match(await say(x, { remoteJid: PN, fromMe: true }), /main bot/);

  mini.db.flush(); t.state.minis = mk(); assert.equal(t.state.minis.startAll(), 1); assert.equal(last.pair, undefined, 'comes back after a restart without a new code');
  assert.match(texts(await t.say('.minis', { from: '1@lid', alt: OWNER })), /1\/5/); assert.match(texts(await t.say('.minis')), /owner/);
  assert.match(texts(await t.say('.disconnect', { from: '333@lid' })), /එකක් නෑ/);
  assert.match(texts(await t.say('.disconnect', { from: '222@lid', alt: PN, group: false })), /අයින් කළා/);
  assert.deepEqual(loggedOut, [NUM]); assert.equal(fs.existsSync(path.join(root, NUM)), false);
  t.state.minis = new Minis({ main: t.state, root, jobs: false, pairMs: 30, start: async (o) => { await o.onCode('ABCDEFGH'); } });
  await assert.rejects(t.state.minis.link('94771234567', () => {}), /වෙලාව/); assert.equal(fs.existsSync(path.join(root, '94771234567')), false); assert.equal(t.state.minis.list.size, 0);
});
test('free films: false "public domain" labels are refused, and qualities are sorted', async () => {
  const { isFree, qualities } = await import('../lib/archive.js'); const films = ['feature_films']; const pd = 'http://creativecommons.org/licenses/publicdomain/'; const mark = 'http://creativecommons.org/publicdomain/mark/1.0/';
  const ok = (m) => isFree({ identifier: 'x', collection: films, ...m });
  assert.ok(ok({ title: 'The Tramp', year: '1915' })); assert.ok(ok({ title: 'Night of the Living Dead', year: '1968', licenseurl: pd })); assert.ok(isFree({ identifier: 'Sintel', title: 'Sintel', year: '2010' }));
  assert.ok(!ok({ title: 'Rockstar ( 2011)', year: '2011', licenseurl: pd })); assert.ok(!ok({ title: 'Toy Story (1995)', year: '1920', licenseurl: pd }), 'a false year does not help');
  assert.ok(!ok({ title: 'Something', licenseurl: pd }), 'no year'); assert.ok(!ok({ title: 'Something', year: '1955', licenseurl: mark })); assert.ok(!ok({ title: 'Old', year: '1915', collection: ['opensource_movies'] }));
  const f = (name, size, height, length) => ({ name, size: String(size), height: String(height), length });
  assert.deepEqual(qualities([f('a.mp4', 900, 1080, '5000'), f('b.mp4', 500, 480, '1:23:20'), f('c.mp4', 600, 360, '5000'), f('d.mp4', 200, 240, '4990'), f('clip.mp4', 5, 720, '60'), f('e.mkv', 1, 480, '5000')]).map((x) => x.name), ['a.mp4', 'b.mp4', 'd.mp4']);
});
test('free films: choose, choose the quality, get a document; too big gives the link; daily limit', async (tt) => {
  const real = globalThis.fetch; tt.after(() => { globalThis.fetch = real; }); const { config } = await import('../lib/config.js'); config.maxMovieMb = 1; tt.after(() => { config.maxMovieMb = 1000; });
  const doc = { identifier: 'tramp', title: 'The Tramp', year: '1915', collection: ['silent_films'] }; let cut = false;
  globalThis.fetch = async (u) => {
    u = String(u); if (u.includes('advancedsearch')) return Response.json({ response: { docs: u.includes('tramp') ? [doc, { ...doc, identifier: 'bad', title: 'New (2020)' }] : [] } });
    if (u.includes('/metadata/')) return Response.json({ metadata: { ...doc, description: 'A <b>film</b>' }, files: [{ name: 'big.mp4', size: '5000000', height: '720', length: '100' }, { name: 'my film.mp4', size: '4', height: '480', length: '100' }] });
    assert.match(u, /download\/tramp\/my%20film\.mp4$/); return new Response(cut ? 'DA' : 'DATA');
  };
  const t = setup(); let file; const plainSend = t.sock.sendMessage; t.sock.sendMessage = async (to, x) => { if (x.document) file = fs.readFileSync(x.document.url, 'utf8'); return plainSend(to, x); };
  assert.match(texts(await t.say('.freemovie toy story')), /නිදහස් film එකක් නෑ/); t.state.cooldowns.clear();
  assert.equal(buttons(await t.say('.freemovie tramp')).length, 1); const q = await t.say('1'); assert.match(texts(q), /A film/); const b = buttons(q); assert.match(b[1].text, /480p/);
  const press = async (i) => { t.sent.length = 0; await tap(t, b[i].id, USER); return t.sent; };
  assert.match(texts(await press(0)), /ලොකු වැඩියි[^]*download\/tramp\/big\.mp4/);
  const got = (await press(1)).find((x) => x.document); assert.equal(file, 'DATA'); assert.equal(got.mimetype, 'video/mp4'); assert.match(got.fileName, /^The Tramp 480p\.mp4$/); assert.ok(!fs.existsSync(got.document.url), 'temp file removed');
  cut = true; assert.match(texts(await press(1)), /නතර වුණා[^]*https/); cut = false; await press(1); await press(1); assert.match(texts(await press(1)), /දවසකට films 3/);
});
test('cooldown: a wrong try does not block the next one, and a long wait is said in words', async () => {
  const t = setup(); await t.say('.imagine'); const k = [...t.state.cooldowns.keys()].find((x) => x.endsWith(':imagine')); assert.ok(t.state.cooldowns.get(k) - Date.now() <= 2000);
  t.state.cooldowns.set(k, Date.now() + 20000); const a = await t.say('.imagine cat'); assert.match(texts(a), /තත්පර 20කින්/);
  const b = await t.say('.imagine cat'); assert.equal(texts(b), ''); assert.equal(b[0].react.text, '⏳');
});
test('changing the main login keeps the mini bots', () => {
  const d = path.join(dir, 'auth2'); prepareAuth(d, encodeSession('{"a":1}')); fs.mkdirSync(path.join(d, 'minis/94770000000'), { recursive: true });
  prepareAuth(d, encodeSession('{"a":2}')); assert.ok(fs.existsSync(path.join(d, 'minis/94770000000')));
});
test('queue limits parallel work', async () => {
  const q = createQueue(2); let now = 0; let max = 0;
  await Promise.all(Array.from({ length: 8 }, () => q(async () => { max = Math.max(max, ++now); await new Promise((r) => setTimeout(r, 5)); now -= 1; }))); assert.equal(max, 2);
});
test('logo text is escaped', () => { assert.doesNotMatch(logoSvg('neon', '<script>'), /<script>/); });
test('news feeds: entities, photo, tracking codes and dates', () => {
  const [x] = parseFeed('<rss><item><title><![CDATA[A &amp; B]]></title><link>https://n.lk/1?utm_source=x</link><description>&lt;img src="https://n.lk/a.jpg"&gt;&lt;p&gt;Hello&lt;/p&gt;</description><pubDate>2026-12-30 19:42:00</pubDate></item></rss>');
  assert.equal(x.title, 'A & B'); assert.equal(x.link, 'https://n.lk/1'); assert.equal(x.image, 'https://n.lk/a.jpg'); assert.equal(x.text, 'Hello');
  assert.equal(x.at, Date.parse('2026-12-30T14:12:00Z')); assert.equal(parseDate('nonsense'), null);
});
test('auto news: each new story once, nothing old, survives a restart, stops when off', async () => {
  const t = setup(); const now = Date.now(); const item = (n, age = 0) => ({ title: `t${n}`, link: `https://n.lk/${n}`, text: '', image: null, at: now - age, source: 'S', sourceId: 's' });
  let feed = [item(1)]; const state = createState(); state.status = 'open'; state.sock = t.sock;
  newsStore(t.db).chats[GROUP] = { lang: 'si' };
  const run = (db) => startNews({ db, state, get: async () => feed, gap: 0 });
  let tick = run(t.db); await tick(); assert.equal(t.sent.length, 0, 'first look sends nothing');
  feed = [item(2), item(9, 5 * 3600_000), item(1)]; await tick(); await tick();
  assert.equal(t.sent.length, 1); assert.match(t.sent[0].text, /t2/); assert.equal(t.sent[0].to, GROUP);
  t.db.flush(); const db = new Db(t.db.file); tick = run(db); await tick(); assert.equal(t.sent.length, 1);
  feed = [item(3), ...feed]; await tick(); assert.equal(t.sent.length, 2);
  delete newsStore(db).chats[GROUP]; feed = [item(4), ...feed]; await tick(); assert.equal(t.sent.length, 2);
  assert.equal(takeNew(db, feed).length, 1);
});
test('only admins can turn auto news on or off', async () => {
  const t = setup(); assert.match(texts(await t.say('.newson')), /admins/); assert.equal(Object.keys(newsStore(t.db).chats).length, 0);
  newsStore(t.db).chats[GROUP] = { lang: 'si' }; await t.say('.newsoff', { from: '333@lid' }); assert.ok(newsStore(t.db).chats[GROUP]);
  await t.say('.newsoff', { from: ADMIN }); assert.ok(!newsStore(t.db).chats[GROUP]);
});
const tap = (t, id, from) => t.handle({ key: { remoteJid: GROUP, participant: from, id: `b${n++}` }, message: { templateButtonReplyMessage: { selectedId: id, selectedDisplayText: 'x', selectedIndex: 0 } }, pushName: 'N' });
test('buttons: only the person who asked can tap, a number works too, old buttons expire', async () => {
  const t = setup(); const b = buttons(await t.say('.alive', { from: USER }));
  assert.ok(b.length >= 5 && b.length <= 10); assert.ok(b.every((x) => x.type === 'quick_reply'));
  t.sent.length = 0; await tap(t, b[1].id, '333@lid'); assert.match(texts(t.sent), /විතරයි/);
  t.sent.length = 0; await tap(t, b[1].id, USER); assert.match(texts(t.sent), /ms/);
  assert.match(texts(await t.say('3')), /Uptime/); assert.equal((await t.say('3', { from: '333@lid' })).length, 0);
  t.sent.length = 0; await tap(t, 'onyx:abcdef:0', USER); assert.match(texts(t.sent), /පරණයි/);
  t.sent.length = 0; await tap(t, 'someone-elses-button', USER); assert.equal(t.sent.length, 0);
});
test('buttons on the bot number: hint says to type a number, and every owner number can choose', async () => {
  const t = setup();
  const own = await t.say('.settings', { from: BOT, fromMe: true });
  assert.match(texts(own), /WhatsApp දෙන්නේ නෑ/);
  assert.ok((await t.say('3', { from: BOT, fromMe: true })).length > 0, 'number from the same account works');
  const id = buttons(own)[4].id;
  const press = async (from, alt) => { const start = t.sent.length; await t.handle({ key: { remoteJid: GROUP, participant: from, participantAlt: alt, id: `p${n++}` }, message: { interactiveResponseMessage: { nativeFlowResponseMessage: { name: 'quick_reply', paramsJson: JSON.stringify({ id }) } } } }); return texts(t.sent.slice(start)); };
  assert.match(await press('1@lid', OWNER), /Auto replies/);
  assert.match(await press(USER), /ගහපු කෙනාට විතරයි/);
  assert.doesNotMatch(texts(await t.say('.settings', { from: '1@lid', alt: OWNER })), /WhatsApp දෙන්නේ නෑ/);
});
test('buttons fall back to a numbered text when they cannot be sent', async () => {
  const t = setup(); const real = t.sock.sendMessage; t.sock.sendMessage = async (to, x) => { if (x.interactive) throw new Error('no'); return real(to, x); };
  assert.match(texts(await t.say('.alive')), /\*1\.\*/); assert.match(texts(await t.say('2')), /ms/);
});
test('the library accepts the button messages we build', async () => {
  const { generateWAMessageContent } = await import('@whiskeysockets/baileys'); const t = setup(); const [msg] = (await t.say('.alive')).filter((x) => x.interactive);
  const m = await generateWAMessageContent({ interactive: { body: msg.interactive.body, nativeFlow: msg.interactive.nativeFlow } }, {});
  assert.equal(m.interactiveMessage.nativeFlowMessage.buttons[0].name, 'quick_reply');
});
test('the menu is short, and every shortcut still exists', async () => {
  const { hiddenNames, visible, findCommand } = await import('../lib/commands.js');
  assert.ok(visible().length <= 100, `${visible().length} visible`); for (const h of hiddenNames()) assert.ok(findCommand(h), h);
});
test('news buttons follow the state and check who taps', async () => {
  const t = setup(); let b = buttons(await t.say('.news', { from: USER })); assert.ok(b.some((x) => /Auto news on/.test(x.text)));
  t.sent.length = 0; await tap(t, b.find((x) => /Auto news on/.test(x.text)).id, USER); assert.match(texts(t.sent), /admins/);
  newsStore(t.db).chats[GROUP] = { lang: 'si' }; b = buttons(await t.say('.news', { from: ADMIN })); await tap(t, b.find((x) => /off/.test(x.text)).id, ADMIN); assert.ok(!newsStore(t.db).chats[GROUP]);
});
test('member buttons act on the person from the first message', async () => {
  const t = setup(); assert.match(texts(await t.say('.member @222', { from: '333@lid', ctx: { mentionedJid: [USER] } })), /admins/);
  const b = buttons(await t.say('.member @222', { from: ADMIN, ctx: { mentionedJid: [USER] } })); assert.ok(!b.some((x) => /ban/.test(x.text)));
  await tap(t, b.find((x) => /Kick/.test(x.text)).id, ADMIN); assert.deepEqual(t.actions, [['remove', USER]]);
});
test('a person who lost admin cannot use old buttons', async () => {
  const t = setup(); const b = buttons(await t.say('.protect', { from: ADMIN })); const old = t.sock.groupMetadata;
  t.sock.groupMetadata = async () => { const m = await old(); m.participants[1].admin = null; return m; }; t.state.groups.clear();
  await tap(t, b[0].id, ADMIN); assert.equal(t.db.group(GROUP).antilink, 'off');
});
test('protect, group and settings buttons change the right thing', async () => {
  const t = setup(); let b = buttons(await t.say('.protect', { from: ADMIN })); await tap(t, b[0].id, ADMIN); assert.equal(t.db.group(GROUP).antilink, 'delete');
  b = buttons(await t.say('.group', { from: ADMIN })); await tap(t, b.find((x) => /Welcome on/.test(x.text)).id, ADMIN); assert.equal(t.db.group(GROUP).welcome, true);
  const O = { from: '1@lid', alt: OWNER }; const ownerTap = (id) => t.handle({ key: { remoteJid: GROUP, participant: '1@lid', participantAlt: OWNER, id: `b${n++}` }, message: { templateButtonReplyMessage: { selectedId: id } } });
  assert.match(texts(await t.say('.settings')), /owner/); b = buttons(await t.say('.settings', O)); t.sent.length = 0;
  await ownerTap(b.find((x) => /Auto settings/.test(x.text)).id); b = buttons(t.sent); await ownerTap(b[0].id); assert.equal(t.db.data.settings.autoReply, false);
});
test('dl finds the right site', async () => {
  const t = setup(); assert.match(texts(await t.say('.dl https://fb.watch/abc/')), /Facebook/); assert.match(texts(await t.say('.dl https://youtu.be/jNQXAC9IVRw', { from: '333@lid' })), /YouTube/);
  assert.match(texts(await t.say('.dl hello', { from: '5@lid' })), /Link/);
});
test('every hub opens with 1 to 10 buttons', async () => {
  for (const h of ['.alive', '.news', '.ai', '.group', '.protect', '.game', '.tools', '.settings', '.logo Arosh', '.movie Dark', '.tag hello', '.convert']) {
    const t = setup(); const out = await t.say(h, { from: OWNER, ...(h === '.convert' && { ctx: { stanzaId: 'q', participant: USER, quotedMessage: { videoMessage: { mimetype: 'video/mp4' } } } }) }); const b = buttons(out);
    assert.ok(b && b.length >= 1 && b.length <= 10, `${h} ${texts(out)}`); assert.ok(b.every((x) => x.text.length <= 25), h);
  }
});
const { local, nextTime, parseClock } = await import('../lib/clock.js');
const { startSchedules } = await import('../lib/schedule.js');
const { isSport, lastSlot } = await import('../lib/news.js');
const { parseMcq } = await import('../lib/mcq.js');
const SL = (s) => Date.parse(`${s}+05:30`);
test('clock: times are read and counted in Sri Lanka time', () => {
  assert.deepEqual(parseClock('8am hello there'), { h: 8, m: 0, rest: 'hello there' }); assert.deepEqual(parseClock('12:30 am x'), { h: 0, m: 30, rest: 'x' }); assert.equal(parseClock('12pm x').h, 12); assert.equal(parseClock('18.45').h, 18);
  for (const bad of ['8 hello', '25:00 x', '13pm x', '8:75 x', 'hello', '8amx']) assert.equal(parseClock(bad), null, bad);
  const now = SL('2026-12-30T22:15:00'); assert.equal(nextTime(8, 0, null, now), SL('2026-12-31T08:00:00')); assert.equal(nextTime(23, 0, null, now), SL('2026-12-30T23:00:00'));
  assert.equal(nextTime(8, 0, [1], now), SL('2027-01-04T08:00:00')); assert.equal(local(SL('2026-12-30T00:10:00')).day, 3); assert.equal(nextTime(22, 15, [3], now), SL('2027-01-06T22:15:00'));
});
test('schedule: buttons save it, it is sent once per day, late ones are skipped, delete works', async () => {
  const t = setup(); assert.match(texts(await t.say('.schedule 8am x')), /admins/);
  let b = buttons(await t.say('.schedule 8am සුබ උදෑසනක්', { from: ADMIN })); await tap(t, b[1].id, ADMIN); const [s] = t.db.data.schedules; assert.equal(s.repeat, 'daily');
  t.state.status = 'open'; t.state.sock = t.sock; const run = startSchedules({ db: t.db, state: t.state, gap: 0 }); t.sent.length = 0; const at = s.at;
  await run(at - 1000); assert.equal(t.sent.length, 0); await run(at + 1000); await run(at + 2000); assert.equal(t.sent.length, 1); assert.equal(t.sent[0].text, 'සුබ උදෑසනක්'); assert.equal(s.at, at + 864e5);
  await run(s.at + 3 * 3600_000); assert.equal(t.sent.length, 1, 'three hours late is skipped');
  t.state.cooldowns.clear(); b = buttons(await t.say('.schedule', { from: ADMIN })); await tap(t, b[0].id, USER); assert.equal(t.db.data.schedules.length, 1); await tap(t, b[0].id, ADMIN); assert.equal(t.db.data.schedules.length, 0);
});
test('news filter: sports, night quiet and digest', async () => {
  assert.ok(isSport({ title: 'ශ්‍රී ලංකා ක්‍රිකට් කණ්ඩායම', text: '' })); assert.ok(isSport({ title: 'No Pathum for New Zealand T20Is?', text: '' })); assert.ok(!isSport({ title: 'හිස් ගෑස් ලොරියක් පෙරළෙයි', text: '' })); assert.ok(!isSport({ title: 'Bus fares transported', text: '' }));
  assert.equal(lastSlot(SL('2026-12-30T06:59:00')), SL('2026-12-29T19:00:00')); assert.equal(lastSlot(SL('2026-12-30T19:00:00')), SL('2026-12-30T19:00:00'));
  const t = setup(); let now = SL('2026-12-30T15:00:00'); const item = (n, title) => ({ title, link: `https://n.lk/${n}`, text: '', image: null, at: now, source: 'S', sourceId: 's' }); let feed = [item(0, 'old')];
  t.state.status = 'open'; t.state.sock = t.sock; newsStore(t.db).chats = { 'a@g.us': { lang: 'si', topic: 'sports' }, 'b@g.us': { lang: 'si', when: 'digest', sentAt: now }, 'c@g.us': { lang: 'si', when: 'quiet' } };
  const run = startNews({ db: t.db, state: t.state, get: async () => feed, gap: 0, clock: () => now }); await run();
  feed = [item(1, 'cricket win'), item(2, 'gas lorry'), ...feed]; await run(); const to = (id) => t.sent.filter((x) => x.to === id);
  assert.equal(to('a@g.us').length, 1); assert.equal(to('b@g.us').length, 0); assert.equal(to('c@g.us').length, 2);
  now = SL('2026-12-30T19:01:00'); await run(); await run(); assert.equal(to('b@g.us').length, 1); assert.match(to('b@g.us')[0].text, /cricket win[\s\S]*gas lorry/);
  now = SL('2026-12-30T23:00:00'); feed = [item(3, 'night story'), ...feed]; await run(); assert.equal(to('c@g.us').length, 2); now = SL('2026-12-31T06:01:00'); await run(); assert.equal(to('c@g.us').length, 3); assert.match(to('c@g.us')[2].text, /night story/);
});
test('news settings need an admin', async () => {
  const t = setup(); newsStore(t.db).chats[GROUP] = { lang: 'si' }; await t.say('.newsset sports'); assert.equal(newsStore(t.db).chats[GROUP].topic, undefined);
  await t.say('.newsset sports', { from: ADMIN }); assert.equal(newsStore(t.db).chats[GROUP].topic, 'sports');
});
test('mcq: broken AI replies are dropped and the right answer follows the mixing', () => {
  const good = { q: 'Q', options: ['a', 'b', 'c', 'd'], answer: 2, why: 'w' };
  for (let i = 0; i < 20; i += 1) { const [x] = parseMcq(JSON.stringify([good]), 5); assert.equal(x.options[x.answer], 'c'); }
  assert.equal(parseMcq(JSON.stringify([good, { ...good, answer: 4 }, { ...good, options: ['a', 'a', 'b', 'c'] }, { q: 'x' }]), 5).length, 1); assert.deepEqual(parseMcq('sorry', 5), []); assert.equal(parseMcq('```json\n' + JSON.stringify([good]) + '\n```', 5).length, 1);
});
test('imagine: Gemini first with a daily limit, the free service when it cannot', async (tt) => {
  const { config } = await import('../lib/config.js'); const { allowImages } = await import('../lib/gemini.js'); const real = globalThis.fetch; const urls = []; let mode = 'ok';
  config.geminiKey = 'test'; config.geminiImagesPerDay = 2; tt.after(() => { globalThis.fetch = real; config.geminiKey = ''; config.geminiImagesPerDay = 10; allowImages(); });
  const step = (content) => new Response(JSON.stringify({ steps: [{ type: 'thought' }, { type: 'model_output', content }] }));
  globalThis.fetch = async (u) => {
    urls.push(String(u)); if (!String(u).includes('googleapis')) return new Response('FREE', { headers: { 'content-type': 'image/jpeg' } });
    if (mode === 'ok') return step([{ type: 'image', mime_type: 'image/png', data: Buffer.from('GEM').toString('base64') }]);
    if (mode === 'refuse') return step([{ type: 'text', text: 'no' }]);
    return new Response('{}', { status: 429 });
  };
  const t = setup(); const draw = async () => { t.state.cooldowns.clear(); return t.say('.imagine a cat'); }; const pic = (l) => l.find((x) => x.image)?.image.toString();
  assert.equal(pic(await draw()), 'GEM'); mode = 'refuse'; const no = await draw(); assert.equal(pic(no), undefined); assert.match(texts(no), /හදන්න බෑ/);
  assert.equal(pic(await draw()), 'FREE', 'daily limit reached'); assert.ok(!urls.at(-1).includes('googleapis'));
  const t2 = setup(); mode = 'limit'; const go = async () => { t2.state.cooldowns.clear(); return pic(await t2.say('.imagine a cat')); };
  assert.equal(await go(), 'FREE'); assert.equal(t2.db.data.imageDay.n, 0); const before = urls.length; assert.equal(await go(), 'FREE'); assert.equal(urls.length, before + 1, 'does not ask Google again at once');
});
test('replying to an AI answer continues the talk without a command', async (tt) => {
  const { config } = await import('../lib/config.js'); config.geminiKey = 'test'; const real = globalThis.fetch; const bodies = [];
  globalThis.fetch = async (u, o) => { bodies.push(JSON.parse(o.body)); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: `ANSWER${bodies.length}` }] } }] })); };
  tt.after(() => { globalThis.fetch = real; config.geminiKey = ''; });
  const t = setup(); await t.say('.ai first question', { from: USER });
  const id = `s${t.sent.findIndex((x) => /ANSWER1/.test(x.text)) + 1}`;
  const to = (stanzaId, text) => ({ stanzaId, participant: BOT, quotedMessage: { conversation: text } });
  assert.match(texts(await t.say('and then?', { from: USER, ctx: to(id, 'ANSWER1') })), /ANSWER2/);
  assert.equal(bodies[1].contents.length, 3); assert.equal(bodies[1].contents[2].parts[0].text, 'and then?', 'remembered, so not repeated');
  assert.match(texts(await t.say('2', { from: '333@lid', ctx: to(id, 'ANSWER1') })), /ANSWER3/, 'another person, and a plain number');
  assert.match(bodies[2].contents[0].parts[0].text, /ANSWER1[^]*2$/, 'told what was replied to');
  t.state.cooldowns.clear();
  assert.match(texts(await t.say('mine', { from: BOT, fromMe: true, ctx: to(id, 'ANSWER1') })), /ANSWER4/, 'works from the bot number');
  assert.equal(texts(await t.say('hello there', { from: USER, ctx: to('other', 'not ai') })), '', 'other bot messages are left alone');
  assert.equal(bodies.length, 4);
});
test('study quiz in a group: anyone can answer, one try each, first correct moves on', async (tt) => {
  const { config } = await import('../lib/config.js'); config.geminiKey = 'test'; const real = globalThis.fetch; let sentBody;
  globalThis.fetch = async (u, o) => { sentBody = JSON.parse(o.body); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify([1, 2].map((i) => ({ q: `Q${i}`, options: ['w', 'x', 'y', 'RIGHT'], answer: 3, why: 'because' }))) }] } }] })); };
  tt.after(() => { globalThis.fetch = real; config.geminiKey = ''; });
  const t = setup(); const b = buttons(await t.say(`.study ${'ලොකු සටහනක් '.repeat(12)}`, { from: USER })); t.sent.length = 0; await tap(t, b[0].id, USER);
  assert.equal(sentBody.generationConfig.responseMimeType, 'application/json');
  const game = t.state.games.get(GROUP); const q1 = buttons(t.sent); const wrong = (game.list[0].answer + 1) % 4;
  await tap(t, q1[wrong].id, USER); await tap(t, q1[game.list[0].answer].id, USER); assert.equal(game.i, 0, 'second try does not count');
  t.sent.length = 0; await tap(t, q1[game.list[0].answer].id, '333@lid'); assert.equal(game.i, 1); const q2 = buttons(t.sent);
  await tap(t, q1[0].id, ADMIN); assert.equal(game.i, 1, 'old question is closed');
  t.sent.length = 0; await tap(t, q2[game.list[1].answer].id, '333@lid'); assert.match(texts(t.sent), /2\/2/); assert.equal(t.state.games.has(GROUP), false);
});
test('gemini: moves on when a model is busy, silent or missing, and stops at once for a wrong key', async () => {
  const { race, buildBody } = await import('../lib/gemini.js'); const err = (status) => Object.assign(new Error('x'), { status }); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const run = (plan, o = {}) => { const calls = []; return { calls, p: race(['a', 'b', 'c'], async (m) => { calls.push(m); const step = plan[m]; const s = Array.isArray(step) ? step.shift() : step; if (typeof s === 'function') return s(); if (typeof s === 'number') throw err(s); return `${m}!`; }, { patience: 30, pause: 1, ...o }) }; };
  let r = run({ a: 503 }); assert.equal(await r.p, 'b!'); assert.deepEqual(r.calls, ['a', 'b']);
  r = run({ a: async () => { await wait(300); return 'slow'; } }); const t0 = Date.now(); assert.equal(await r.p, 'b!'); assert.ok(Date.now() - t0 < 200, 'does not wait for the slow model');
  r = run({ a: async () => { await wait(60); return 'a late'; }, b: async () => { await wait(500); return 'b'; }, c: 503 }); assert.equal(await r.p, 'a late', 'the first good answer wins');
  r = run({ a: [503], b: 503, c: 404 }); assert.equal(await r.p, 'a!'); assert.deepEqual(r.calls, ['a', 'b', 'c', 'a']);
  r = run({ a: 503, b: 503, c: 503 }); await assert.rejects(r.p, { status: 503 }); assert.equal(r.calls.length, 6);
  r = run({ a: 429, b: 429, c: 404 }); await assert.rejects(r.p, { status: 429 }); assert.equal(r.calls.length, 3);
  r = run({ a: 403 }); await assert.rejects(r.p, { status: 403 }); assert.equal(r.calls.length, 1);
  assert.equal(buildBody([], {}, 'gemini-3.8-flash').generationConfig.thinkingConfig.thinkingLevel, 'low'); assert.equal(buildBody([], {}, 'gemini-2.5-flash').generationConfig.thinkingConfig, undefined); assert.equal(buildBody([], { json: true }, 'gemini-3.8-flash').generationConfig.responseMimeType, 'application/json');
});
test('mcq: a topic uses general knowledge, a note uses only the note, and missing questions are asked again', async (tt) => {
  const { config } = await import('../lib/config.js'); const { makeMcq } = await import('../lib/mcq.js'); const real = globalThis.fetch; config.geminiKey = 'k'; tt.after(() => { globalThis.fetch = real; config.geminiKey = ''; });
  const bodies = []; let plan; const q = (i) => ({ q: `Q${i}`, options: ['a', 'b', 'c', 'd'], answer: 1, why: '' });
  globalThis.fetch = async (u, o) => { bodies.push(JSON.parse(o.body)); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(plan.shift() ?? []) }] } }] })); };
  plan = [[q(1)], [q(1), q(2), q(3), q(4), q(5)]]; const list = await makeMcq({ text: 'රසායන විද්‍යාව', topic: true }, 5); assert.deepEqual(list.map((x) => x.q), ['Q1', 'Q2', 'Q3', 'Q4']);
  assert.match(bodies[0].systemInstruction.parts[0].text, /syllabus/); assert.doesNotMatch(bodies[0].systemInstruction.parts[0].text, /only facts found/); assert.match(bodies[1].contents[0].parts[0].text, /exactly 4[\s\S]*Q1/); assert.equal(bodies[0].generationConfig.responseSchema.type, 'ARRAY');
  bodies.length = 0; plan = [[q(1), q(2)]]; await makeMcq({ text: 'long note' }, 2); assert.equal(bodies.length, 1); assert.match(bodies[0].systemInstruction.parts[0].text, /only facts found/);
  plan = []; await assert.rejects(makeMcq({ text: 'x', topic: true }, 5), /මාතෘකාවෙන්/);
});

// Polls, loading effect, settings page, profile photo, stickers and delete log
const wa = await import('@whiskeysockets/baileys');
const addon = await import(new URL('../node_modules/@whiskeysockets/baileys/lib/Utils/index.js', import.meta.url).href);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** A bot whose polls are real WhatsApp poll messages, and people who vote with real encrypted votes. */
function pollSetup() {
  const t = setup(); t.db.data.settings.ui = 'poll'; const polls = [];
  const real = t.sock.sendMessage;
  t.sock.sendMessage = async (to, content) => {
    if (!content.poll) return real(to, content);
    t.sent.push({ to, ...content });
    const msg = await wa.generateWAMessage(to, content, { userJid: BOT }); msg.key = { ...msg.key, remoteJid: to, fromMe: true };
    polls.push(msg); return msg;
  };
  const { vote } = createHandler({ sock: t.sock, db: t.db, state: t.state });
  t.vote = async (poll, option, { from = USER, alt, chat = GROUP, fromMe = false } = {}) => {
    const start = t.sent.length; const secret = addon.getMessageSecret(poll.message);
    const target = { remoteJid: chat, id: poll.key.id, fromMe: true };
    const message = addon.buildPollVoteMessage({ key: target, selectedOptions: option ? [option] : [] }, secret, { originalSender: BOT, addonSender: from });
    const key = chat === GROUP ? { remoteJid: chat, participant: from, participantAlt: alt, id: `v${n++}`, fromMe } : { remoteJid: chat, id: `v${n++}`, fromMe };
    const out = await addon.decryptMessageAddon({ key, message }, { me: { id: BOT, lid: '999@lid' }, getParent: addon.makeAddonParentLookup(async (k) => t.state.messages.get(k.id)?.message) });
    assert.ok(out.ok, out.reason);
    await vote({ ...out.targetKey }, [{ pollUpdateMessageKey: key, vote: out.message }]);
    return t.sent.slice(start);
  };
  return { ...t, polls };
}
const names = (poll) => (poll.message.pollCreationMessageV3 || poll.message.pollCreationMessage).options.map((o) => o.optionName);

test('poll menu: a real encrypted vote runs the choice for the right person only', async () => {
  const t = pollSetup(); const out = await t.say('.menu');
  assert.ok(out.some((x) => x.poll)); assert.ok(!out.some((x) => x.interactive)); assert.match(texts(out), /Hello Nimal/);
  const [poll] = t.polls; const opts = names(poll); assert.ok(opts.length > 5 && opts.length <= 12);
  assert.match(texts(await t.vote(poll, opts[1])), /\.ai/);
  assert.match(texts(await t.vote(poll, opts[2])), /\.flashcard/, 'can choose again');
  assert.equal((await t.vote(poll, null)).length, 0, 'taking the vote back does nothing');
  assert.match(texts(await t.vote(poll, opts[1], { from: '333@lid' })), /ගහපු කෙනාට විතරයි/);
  assert.equal((await t.vote(poll, opts[1], { from: '333@lid' })).length, 0, 'told once');
  assert.match(texts(await t.say('2')), /\.ai/, 'a number still works');
});
test('poll menu: works in the own chat of the bot number, and owner choices stay owner only', async () => {
  const t = pollSetup(); await t.say('.settings', { from: BOT, group: false, fromMe: true });
  const opts = names(t.polls[0]); const ui = opts.find((x) => /Poll/.test(x));
  await t.vote(t.polls[0], ui, { from: BOT, chat: BOT, fromMe: true });
  await t.vote(t.polls[1], names(t.polls[1]).find((x) => /අංක/.test(x)), { from: BOT, chat: BOT, fromMe: true });
  assert.equal(t.db.data.settings.ui, 'number');
  const out = await t.say('.menu'); assert.ok(!out.some((x) => x.poll || x.interactive)); assert.match(texts(out), /\*1\.\*/);
});
test('poll menu: banned people and private mode are respected, ordinary polls are ignored, long lists are unique', async () => {
  const t = pollSetup(); await t.say('.menu'); const [poll] = t.polls; const opt = names(poll)[1];
  assert.equal(new Set(names(poll)).size, names(poll).length);
  t.db.user(USER).banned = true; assert.equal((await t.vote(poll, opt)).length, 0); delete t.db.user(USER).banned;
  t.db.data.settings.mode = 'private'; assert.equal((await t.vote(poll, opt)).length, 0);
  const { vote } = createHandler({ sock: t.sock, db: t.db, state: t.state }); const before = t.sent.length;
  await vote({ id: 'other', remoteJid: GROUP }, [{ pollUpdateMessageKey: { id: 'q', remoteJid: GROUP, participant: USER }, vote: { selectedOptions: [Buffer.alloc(32)] } }]); assert.equal(t.sent.length, before);
});
test('poll menu falls back when the poll cannot be sent', async () => {
  const t = setup(); t.db.data.settings.ui = 'poll'; const real = t.sock.sendMessage; t.sock.sendMessage = async (to, x) => { if (x.poll) throw new Error('no'); return real(to, x); };
  assert.ok(buttons(await t.say('.menu')));
});
test('loading effect: one edited message, only for slow work, and it can be off', async () => {
  const { bar, frame, withLoading } = await import('../lib/loading.js');
  const run = async (ms, on = true, fail = false) => { const out = []; const c = { setting: () => on, reply: async (text) => { out.push({ text }); return { key: { id: 'k' } }; }, send: async (x) => { out.push(x); } };
    await withLoading(c, 'A', async () => { c.loader?.step('B'); await wait(ms); if (fail) throw new Error('x'); }, { wait: 20, every: 20 }).catch(() => {}); return out; };
  const slow = await run(120); assert.match(slow[0].text, /B/); assert.ok(slow.length > 3); assert.ok(slow.slice(1).every((x) => x.edit?.id === 'k')); assert.match(slow.at(-1).text, /ඉවරයි/);
  assert.match((await run(80, true, true)).at(-1).text, /බැරි/); assert.equal((await run(1)).length, 0); assert.equal((await run(80, false)).length, 0);
  assert.ok(new Set([0, 1, 2, 3, 4, 5].map(frame)).size > 3); assert.ok(Array.from({ length: 30 }, (_, i) => frame(i)).every((f) => f.length === 8 && f.includes('▰▰▰'))); assert.match(bar(0.5), /▰{5}▱{5} 50%/);
});
test('settings page: code goes to the owner, wrong codes and other sites are refused', async (tt) => {
  const http = await import('node:http'); const { createWeb, addresses } = await import('../lib/web.js'); const { config } = await import('../lib/config.js');
  const t = setup(); t.state.sock = t.sock; let clock = Date.now(); const mini = setup();
  t.state.minis = { list: new Map([['94775555555', { linked: true, db: mini.db, state: { sock: mini.sock, config: { ...config } } }]]) };
  const server = http.createServer(createWeb({ db: t.db, state: t.state, config, now: () => clock })); await new Promise((r) => server.listen(0, '127.0.0.1', r)); tt.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}`; let cookie = '';
  const call = (route, body, headers = { 'Content-Type': 'application/json' }) => fetch(`${url}/api/${route}`, body ? { method: 'POST', headers: { ...headers, cookie }, body: JSON.stringify(body) } : { headers: { cookie } });
  assert.match(await (await fetch(url, { headers: { accept: 'text/html' } })).text(), /ONYX MD Settings/); assert.equal((await (await fetch(`${url}/health`)).json()).service, 'ONYX MD');
  assert.equal((await call('settings')).status, 401);
  assert.equal((await call('code', { number: '94779999999' })).status, 200); assert.equal(t.sent.length, 0, 'strangers get no code');
  assert.equal((await call('code', { number: '94771111111' }, { 'Content-Type': 'text/plain' })).status, 400);
  assert.equal((await call('code', { number: '94771111111' })).status, 200); assert.equal(t.sent[0].to, OWNER); const code = t.sent[0].text.match(/\d{6}/)[0];
  assert.equal((await call('code', { number: '94771111111' })).status, 429);
  assert.equal((await call('login', { number: '94771111111', code: code === '000000' ? '000001' : '000000' })).status, 401);
  const ok = await call('login', { number: '94771111111', code }); assert.equal(ok.status, 200); assert.match(ok.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/); cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('login', { number: '94771111111', code })).status, 401, 'a code works once');
  assert.equal((await call('settings', { mode: 'groups', loading: false })).status, 200); assert.equal(t.db.data.settings.mode, 'groups'); assert.equal((await (await call('settings')).json()).loading, false);
  for (const bad of [{ mode: 'x' }, { owners: ['1'] }, { autoReply: 'yes' }, { constructor: 'x' }]) assert.equal((await call('settings', bad)).status, 400);
  clock += 2 * 3600_000; assert.equal((await call('settings')).status, 401, 'login ends');
  await call('code', { number: '94771111111' }); const c2 = t.sent.at(-1).text.match(/\d{6}/)[0]; for (let i = 0; i < 5; i += 1) await call('login', { number: '94771111111', code: 'abc' }); assert.equal((await call('login', { number: '94771111111', code: c2 })).status, 401, 'locked after 5 tries');
  await call('code', { number: '94775555555' }); assert.equal(mini.sent.length, 1); const m = await call('login', { number: '94775555555', code: mini.sent[0].text.match(/\d{6}/)[0] }); cookie = m.headers.get('set-cookie').split(';')[0];
  await call('settings', { mode: 'inbox' }); assert.equal(mini.db.data.settings.mode, 'inbox'); assert.equal(t.db.data.settings.mode, 'groups', 'a mini bot user changes only their own bot');
  assert.deepEqual(addresses(8000, {}, { a: [{ family: 'IPv4', internal: false, address: '10.1.1.1' }, { family: 'IPv4', internal: false, address: '192.168.1.5' }, { family: 'IPv4', internal: true, address: '127.0.0.1' }] }), ['http://192.168.1.5:8000', 'http://10.1.1.1:8000']);
});
test('delete log: announced, own later texts only, never view once or admin removals', async () => {
  const t = setup(); let id = 0; const T = () => Math.floor(Date.now() / 1000) + 2;
  const post = (message, participant = USER) => { const m = { key: { remoteJid: GROUP, participant, id: `d${id++}` }, message, messageTimestamp: T() }; t.state.remember(m); return m; };
  const del = async (m, by = USER) => { const s = t.sent.length; await t.handle({ key: { remoteJid: GROUP, participant: by, id: `x${id++}` }, message: { protocolMessage: { type: 0, key: m.key } } }); return texts(t.sent.slice(s)); };
  assert.equal(await del(post({ conversation: 'secret' })), '');
  assert.match(texts(await t.say('.deletelog on', { from: USER })), /admins/); assert.match(texts(await t.say('.deletelog on', { from: ADMIN })), /දැන් ඉඳන්/);
  assert.match(await del(post({ conversation: 'hello all' })), /hello all/); assert.equal(await del(post({ conversation: 'rude' }), ADMIN), '');
  assert.equal(await del(post({ viewOnceMessageV2: { message: { imageMessage: { caption: 'once' } } } })), ''); assert.equal(await del(post({ imageMessage: { caption: 'once', viewOnce: true } })), '');
  assert.match(await del(post({ imageMessage: { caption: 'cap' } })), /Photo[\s\S]*cap/);
});
test('profile photo keeps its shape and falls back to a square; sticker names stay in the folder', async () => {
  const { fit, square } = await import('../plugins/profile.js'); const { groupName } = await import('../plugins/stickers.js'); const { ffmpeg } = await import('../lib/media.js');
  assert.deepEqual(fit({ width: 1080, height: 1920 }), { width: 405, height: 720 }); assert.deepEqual(fit({}), { width: 720, height: 720 });
  const tall = await ffmpeg(Buffer.from('P3 2 4 255 ' + '255 0 0 '.repeat(8)), ['-frames:v', '1', '-vf', 'scale=300:600'], 'jpg', 'ppm');
  const { img } = await addon.generateProfilePicture(tall, fit({ width: 300, height: 600 })); const size = async (b) => (await (await import('sharp')).default(b).metadata()); const a = await size(img); assert.deepEqual([a.width, a.height], [360, 720]);
  const s = await size(await square(tall)); assert.deepEqual([s.width, s.height], [720, 720]);
  for (const x of ['../x', 'a/b', '..', '', 'a b']) assert.equal(groupName(x), null); assert.equal(groupName('ආදරේ'), 'ආදරේ');
});
test('hiru news: fields, only real hirunews links, a corrected headline is not news again', async () => {
  const { parseHiru, fetchNews, isSport } = await import('../lib/news.js'); const date = new Date().toISOString();
  const row = (id, o = {}) => ({ id, title: `T${id} &amp; x`, summary: 's', category: 'general', date, image: 'https://cdn.hirunews.lk/a.jpg', link: `https://hirunews.lk/${id}/a`, ...o });
  const json = (rows) => JSON.stringify({ ok: true, data: rows });
  const [a, b, ...none] = parseHiru(json([row(1), row(2, { category: 'sports', image: 'https://evil.lk/a.jpg' }), row(3, { link: 'https://evil-hirunews.lk/3' }), row(4, { link: 'https://hirunews.lk.evil.com/4' }), row(5, { link: 'javascript:1' })]));
  assert.equal(none.length, 0); assert.equal(a.title, 'T1 & x'); assert.ok(a.at); assert.ok(a.image); assert.equal(b.image, null); assert.ok(isSport(b)); assert.ok(!isSport(a));
  const all = await fetchNews('si', async (u) => { if (u.includes('hiruapi')) return json([row(1)]); throw new Error('down'); }); assert.deepEqual(all.map((x) => x.sourceId), ['hiru']);
  const rss = `<item><title>L</title><link>https://l.lk/1</link></item>`; const rest = await fetchNews('si', async (u) => (u.includes('hiruapi') ? '<html>502' : rss)); assert.ok(rest.length && rest.every((x) => x.sourceId !== 'hiru'));
  const t = setup(); newsStore(t.db).seen = { lankadeepa: ['x'] }; const tagHiru = (rows) => parseHiru(json(rows)).map((x) => ({ ...x, sourceId: 'hiru' }));
  assert.equal(takeNew(t.db, tagHiru([row(1)])).length, 0, 'no flood when the source is added'); assert.equal(takeNew(t.db, tagHiru([row(1, { link: 'https://hirunews.lk/1/new' }), row(6)])).length, 1);
});
test('derana: sinhala feed is read to the end, sports are marked, and a busy moment loses nothing', async () => {
  const { SOURCES, fetchNews, isSport } = await import('../lib/news.js'); assert.ok(SOURCES.si.some((x) => x.id === 'deranasi'));
  const item = (i, cat = 'hot-news') => `<item><title>D${i}</title><link>https://sinhala.adaderana.lk/news/${i}</link><category>${cat}</category><description>D${i}</description><pubDate>${new Date(Date.now() - i * 1000).toUTCString()}</pubDate></item>`;
  const xml = Array.from({ length: 25 }, (_, i) => item(i + 1, i > 19 ? 'sports-news' : 'hot-news')).join('');
  const all = await fetchNews('si', async (u) => { if (u.includes('adaderana')) return xml; throw new Error('x'); }); assert.equal(all.length, 25); assert.equal(all.filter(isSport).length, 5);
  const t = setup(); t.state.status = 'open'; t.state.sock = t.sock; newsStore(t.db).chats[GROUP] = { lang: 'si' }; let feed = all.slice(20);
  const tick = startNews({ db: t.db, state: t.state, every: 1e8, gap: 0, get: async () => feed }); await tick(); assert.equal(t.sent.length, 0);
  feed = all.slice(0, 7).map((x) => ({ ...x, image: null })); await tick(); assert.equal(t.sent.length, 5); const out = texts(t.sent); for (let i = 1; i <= 7; i += 1) assert.match(out, new RegExp(`\\*D${i}\\*`));
});
test('news sites: the poll offers every site, and each gives only its own newest story', async (tt) => {
  const { SOURCES } = await import('../lib/news.js'); const { SITES } = await import('../plugins/news.js'); const { findCommand } = await import('../lib/commands.js');
  const ids = [...SOURCES.si, ...SOURCES.en].map((s) => s.id).sort(); assert.deepEqual(Object.values(SITES).flatMap((x) => Object.values(x)).sort(), ids, 'every site has a command'); for (const n of Object.keys(SITES)) assert.ok(findCommand(n));
  const real = globalThis.fetch; tt.after(() => { globalThis.fetch = real; }); let down = false;
  const rss = (h) => [[1, 60], [2, 5], [3, 90]].map(([i, m]) => `<item><title>${h}-${i}</title><link>https://${h}/${i}</link><pubDate>${new Date(Date.now() - m * 60000).toUTCString()}</pubDate></item>`).join('');
  globalThis.fetch = async (u) => { if (down) throw new Error('x'); const { hostname } = new URL(u); return new Response(hostname.includes('hiruapi') ? JSON.stringify({ data: [{ id: 9, title: u.includes('english') ? 'hiru-en' : 'hiru-si', link: 'https://hirunews.lk/9', date: new Date().toISOString() }] }) : rss(hostname)); };
  const t = pollSetup(); await t.say('.newssite'); const opts = names(t.polls[0]); assert.equal(opts.length, ids.length);
  const out = await t.vote(t.polls[0], opts.find((x) => /දෙරණ/.test(x))); assert.match(texts([out[0]]), /sinhala\.adaderana\.lk-2\*/); assert.doesNotMatch(texts(out), /hiru|lankadeepa/); assert.match(texts(out), /lk-1[\s\S]*lk-3/);
  assert.match(texts(await t.say('.hiru', { from: '5@lid' })), /hiru-si/); assert.match(texts(await t.say('.hiru en', { from: '6@lid' })), /hiru-en/); assert.match(texts(await t.say('.newswire', { from: '7@lid' })), /newswire\.lk-2/);
  down = true; assert.match(texts(await t.say('.bbc', { from: '8@lid' })), /BBC සිංහල එකෙන් news ගන්න බැරි/);
});

// Sri Lanka tools, morning message, group fun and studio
const lanka = await import('../lib/lanka.js'); const life = await import('../lib/life.js');
test('lanka data: fuel, gold, rivers and cricket are read correctly', () => {
  const f = lanka.parseFuel({ data: [{ product: 'Lanka Petrol 92 Octane', price: 394, status: 'active', effectiveDate: '2026-11-30T00:00:00.000Z' }, { product: 'Lanka Auto Diesel', price: 1, status: 'old' }] });
  assert.equal(f.length, 1); assert.match(lanka.fuelText(f, { 'Lanka Petrol 92 Octane': 400 }), /394\*  🔻 6/); assert.deepEqual(lanka.parseFuel({}), []);
  assert.equal(Math.round(lanka.goldPrices(31.1034768, 100).pawn24), 800); assert.equal(Math.round(lanka.goldPrices(31.1034768, 100).pawn22), 733);
  const at = Date.parse('2026-12-31T18:00:00+05:30'); const md = '# x\n## Latest by Station\n| Measured At | S | L | A | R | |\n| --- |\n| 2026-12-31 17:00:00 | Hanwella (Kelani) | 9.1 | 🟠 Minor Flood | 0.1 | |\n| 2026-12-31 17:00:00 | A (B) | 1 | 🟢 Normal | 0 | |\n| 2026-12-29 17:00:00 | Old (B) | 1 | 🔴 Major Flood | 0 | |\n## Next\n| 2026-12-31 17:00:00 | no | 1 | x | | |';
  assert.deepEqual(lanka.parseRivers(md, at).map((x) => [x.station[0], x.level]), [['H', 'minor'], ['A', 'normal']]);
  const m = (a, b, o = {}) => ({ state: 'in', at: 1, world: false, teams: [{ name: 'A', short: 'A', score: a }, { name: 'B', short: 'B', score: b }], ...o });
  assert.equal(lanka.wickets(m('167/5', '103 (17.4/20 ov, target 168)')), 15); assert.equal(lanka.wickets(m('250 & 45/2', '199/9d')), 21); assert.equal(lanka.wickets(m('', '')), 0);
  const sl = m('', '', { state: 'in', teams: [{ name: 'Sri Lanka', score: '' }] }); assert.equal(lanka.sortCricket([m('', '', { state: 'post' }), m('', ''), sl])[0], sl); assert.deepEqual(lanka.parseCricket({}), []);
  assert.equal(lanka.holidayName('Unduvap Full Moon Poya Day'), 'උඳුවප් පෝය'); assert.equal(lanka.holidayName('Day following Vesak Full Moon Poya Day'), 'වෙසක් පෝයට පසු දවස'); assert.equal(lanka.holidayName('Sinhala & Tamil New Year Day'), 'සිංහල හා දෙමළ අලුත් අවුරුද්ද');
  assert.ok(lanka.isDanger({ title: 'නායයෑම් අනතුරු ඇඟවීම් දීර්ඝ කරයි' })); assert.ok(!lanka.isDanger({ title: 'හිමකඳු නායයාමකින් කාශ්මීරයේ ගම්මානයක් වැළලෙයි' }));
});
test('auto news: chosen sites only, and one story from two sites comes once', async () => {
  const { sameStory, withoutRepeats } = await import('../lib/news.js');
  assert.ok(sameStory('ලෝක වෙළෙඳපොළේ බොරතෙල් මිල 6%කින් ඉහළට', 'බොරතෙල් මිල ලෝක වෙළෙඳපොළේ ඉහළට')); assert.ok(!sameStory('කොළඹ වරායෙන් ඓතිහාසික වාර්තාවක්', 'උසස් පෙළ විභාගය හෙට ආරම්භ වෙයි'));
  const chat = {}; const a = { sourceId: 'hiru', title: 'එකම කතාව ගැන විස්තරය මෙන්න' }; assert.equal(withoutRepeats(chat, [a, { ...a, sourceId: 'bbcsi' }]).length, 1); assert.equal(withoutRepeats(chat, [{ ...a, sourceId: 'deranasi' }]).length, 0);
  const t = pollSetup(); newsStore(t.db).chats[GROUP] = { lang: 'si' }; await t.say('.newsset sites', { from: ADMIN }); const poll = t.polls.at(-1); const pickIt = names(poll).find((x) => /ලංකාදීප/.test(x));
  await t.vote(poll, pickIt, { from: ADMIN }); assert.equal(newsStore(t.db).chats[GROUP].sites.length, 4); assert.ok(!newsStore(t.db).chats[GROUP].sites.includes('lankadeepa'));
  await t.say('.newsset sites', { from: USER }); assert.equal(newsStore(t.db).chats[GROUP].sites.length, 4);
  t.state.status = 'open'; t.state.sock = t.sock; const row = (id, n) => ({ title: `${id} වෙනම කතාව අංක ${n}${n}${n} ${id}${n}`, link: `https://${id}/${n}`, source: id, sourceId: id, at: Date.now(), image: null, text: '' }); let feed = [row('lankadeepa', 1), row('hiru', 1)];
  const tick = startNews({ db: t.db, state: t.state, every: 1e8, gap: 0, get: async () => feed }); await tick(); t.sent.length = 0; feed = [row('lankadeepa', 2), row('hiru', 2)]; await tick(); assert.equal(t.sent.length, 1); assert.match(texts(t.sent), /hiru/);
});
test('clock jobs: morning message once, birthdays once, price, flood and wicket alerts only on change', async () => {
  const t = setup(); t.state.status = 'open'; t.state.sock = t.sock; let now = Date.parse('2027-05-14T06:00:00+05:30'); const s = life.store(t.db);
  s.today[GROUP] = { h: 6, m: 30, city: 'Colombo', at: now + 30 * 60_000 }; s.birthdays[GROUP] = { 1: { day: '05-14', jid: USER, name: 'N' }, 2: { day: '05-15', jid: ADMIN, name: 'A' } }; s.watch[GROUP] = { fuel: true, gold: true, danger: true }; s.cricket[GROUP] = { 7: { state: 'pre', wickets: 0, seen: now } };
  let price = 394; let g = 1000; let level = 'normal'; let news = [{ title: 'old', link: 'o', source: 'x' }]; let match = { id: '7', state: 'pre', league: 'L', teams: [{ name: 'Sri Lanka', short: 'SL', score: '' }, { name: 'India', short: 'IND', score: '' }], summary: '' };
  const api = { ...lanka, fuel: async () => [{ product: 'P', name: 'P', price, from: '2027-01-01' }], gold: async () => ({ pawn24: g, pawn22: g, gram24: 1, gram22: 1, ounce: 1 }), rivers: async () => [{ station: 'Hanwella', metres: '9', level }], warnings: async () => news, cricket: async () => [match] };
  const tick = life.startLife({ db: t.db, state: t.state, every: 1e8, gap: 0, clock: () => now, api, today: async () => 'MORNING' }); const step = async (min) => { now += min * 60_000; t.sent.length = 0; await tick(); return texts(t.sent); };
  assert.equal(await step(0), ''); assert.match(await step(31), /^MORNING$/); assert.equal(await step(10), ''); let out = await step(20); assert.equal(t.sent.length, 1); assert.deepEqual(t.sent[0].mentions, [USER]); assert.equal(await step(10), '');
  price = 400; out = await step(6); assert.match(out, /තෙල් මිල වෙනස්/); assert.match(out, /🔺 6/); assert.equal(await step(6), ''); g = 1010; assert.equal(await step(6), ''); g = 1025; assert.match(await step(6), /රත්තරන් මිල වැඩි/);
  level = 'minor'; assert.match(await step(6), /Hanwella/); assert.equal(await step(6), ''); news = [{ title: 'NEW', link: 'n', source: 'x' }, ...news]; assert.match(await step(6), /NEW/); assert.equal(await step(6), '');
  match = { ...match, state: 'in' }; assert.match(await step(1), /පටන් ගත්තා/); match = { ...match, teams: [{ ...match.teams[0], score: '20/1 (3 ov)' }, match.teams[1]] }; assert.match(await step(1), /WICKET/); assert.equal(await step(1), ''); match = { ...match, state: 'post' }; assert.match(await step(1), /ඉවරයි/); assert.equal(s.cricket[GROUP], undefined);
  s.today[GROUP].at = now - 5 * 3600_000; assert.doesNotMatch(await step(1), /MORNING/, 'a very late one is skipped'); assert.ok(s.today[GROUP].at > now);
  const today = await t.say('.today on 7am Kandy', { from: USER }); assert.match(texts(today), /admins/); assert.match(texts(await t.say('.today on 7am Kandy', { from: ADMIN })), /7:00 AM[\s\S]*Kandy/); assert.equal(s.today[GROUP].h, 7);
});
test('birthdays, rank and split', async () => {
  const { parseDay, settle, levelOf } = await import('../plugins/party.js'); assert.equal(parseDay('5-14'), '05-14'); assert.equal(parseDay('02-29'), '02-29'); assert.equal(parseDay('02-30'), null); assert.equal(parseDay('13-01'), null); assert.equal(levelOf(40), 2);
  const pay = settle(['a', 'b', 'c'], [{ by: 'a', cents: 10000 }, { by: 'b', cents: 2000 }]); assert.deepEqual(pay, [{ from: 'c', to: 'a', cents: 4000 }, { from: 'b', to: 'a', cents: 2000 }]); assert.equal(settle(['a', 'b', 'c'], [{ by: 'a', cents: 100 }]).reduce((n, x) => n + x.cents, 0), 66);
  const t = setup(); assert.match(texts(await t.say('.birthday 05-14')), /මැයි 14/); assert.match(texts(await t.say('.birthday', { from: ADMIN })), /Nimal/); assert.match(texts(await t.say('.birthday 1-1', { from: '333@lid', ctx: { mentionedJid: [USER] } })), /admins/);
  await t.say('hello'); assert.equal(t.db.group(GROUP).xp, undefined); assert.match(texts(await t.say('.rank on', { from: '333@lid' })), /admins/); await t.say('.rank on', { from: ADMIN }); await t.say('hello'); await t.say('again'); assert.equal(Object.values(t.db.group(GROUP).xp)[0].n, 1, 'fast messages count once');
  const s = setup(); await s.say('.split x', { ctx: { mentionedJid: [ADMIN] } }); assert.equal(s.db.group(GROUP).split.members.length, 2); assert.match(texts(await s.say('.split 4,500 කෑම', { from: USER, alt: '94773333333@s.whatsapp.net' })), /2,250/); s.state.cooldowns.clear();
  assert.match(texts(await s.say('.split 10', { from: '333@lid' })), /list එකේ නෑ/); const out = await s.say('.split', { from: ADMIN }); assert.match(texts(out), /@111 ➜ @222: \*රු\. 2,250\*/); s.state.cooldowns.clear(); await s.say('.split end', { from: USER }); assert.equal(s.db.group(GROUP).split, undefined);
});
test('giveaway: joins by poll and by command, one entry each, drawn once', async () => {
  const t = pollSetup(); assert.match(texts(await t.say('.giveaway 30m Reload 100')), /admins/); await t.say('.giveaway 30m 2x Reload 100', { from: ADMIN }); const poll = t.polls[0]; const join = names(poll)[0];
  t.state.messages.clear(); t.state.remember(poll); await t.vote(poll, join); await t.vote(poll, join); await t.say('.giveaway join', { from: '333@lid' }); const g = life.store(t.db).giveaways[GROUP]; assert.equal(Object.keys(g.people).length, 2); assert.equal(g.winners, 2); assert.ok(t.state.polls.has(poll.key.id));
  t.state.status = 'open'; t.state.sock = t.sock; let now = Date.now(); const tick = life.startLife({ db: t.db, state: t.state, every: 1e8, gap: 0, clock: () => now }); t.sent.length = 0; await tick(); assert.equal(t.sent.length, 0); now += 31 * 60_000; await tick(); await tick(); assert.equal(t.sent.length, 1); assert.deepEqual([...t.sent[0].mentions].sort(), ['222@lid', '333@lid']);
  assert.equal(life.draw([1, 2, 3], 5).length, 3); assert.equal(life.draw([], 1).length, 0);
});
test('studio: captions are safe and in order, quote picture is drawn', async () => {
  const { ass, cleanLines } = await import('../lib/subtitle.js'); const { quotePicture } = await import('../plugins/studio.js');
  const l = cleanLines([{ start: 5, end: 4, text: 'b' }, { start: 0, end: 9, text: '{\\pos(1,1)}a\nx' }, { start: 99, end: 100, text: 'late' }, { start: 'x', text: 'bad' }, null], 10); assert.deepEqual(l, [{ from: 0, to: 5, text: 'pos(1,1)a x' }, { from: 5, to: 6.5, text: 'b' }]); assert.deepEqual(cleanLines('no', 5), []);
  assert.match(ass(l, 720, 1280, 'F'), /Dialogue: 0,0:00:05\.00,0:00:06\.50,S,b/); const png = await quotePicture('<hello> & "bye"', 'A'); const { default: sharp } = await import('sharp'); assert.equal((await sharp(png).metadata()).width, 1080);
  const t = setup(); assert.match(texts(await t.say('.removebg')), /reply/); assert.match(texts(await t.say('.subtitle')), /reply/); assert.match(texts(await t.say('.quote', { from: ADMIN })), /reply/);
});

// Fun and education
const school = await import('../lib/school.js'); const edu = await import('../plugins/edu.js'); const fun = await import('../plugins/fun.js');
test('graph maths: x, implied multiplication and gaps; the calculator is unchanged', () => {
  assert.equal(calculate('x^2-3x+1', 2), -1); assert.equal(calculate('2x', 5), 10); assert.equal(calculate('2(x+1)', 1), 4); assert.equal(calculate('x(x+1)', 2), 6); assert.equal(calculate('2sin(x)', 0), 0); assert.ok(Math.abs(calculate('sin(x)', Math.PI / 2) - 1) < 1e-9); assert.equal(calculate('-x^2', 3), -9);
  assert.equal(calculate('sin(90)'), 1); assert.equal(calculate('3 x 4'), 12); assert.throws(() => calculate('x+1')); assert.throws(() => calculate('constructor(x)', 1));
  assert.match(edu.graphSvg(['x^2']), /<path d="M/); assert.doesNotMatch(edu.graphSvg(['tan(x)', '1/x']), /NaN|Infinity/); assert.throws(() => edu.graphSvg(['sqrt(-1-x^2)'])); assert.doesNotMatch(edu.graphSvg(['5']), /NaN/);
});
test('elements and molar mass', async () => {
  assert.equal(edu.findElement('Fe').n, 26); assert.equal(edu.findElement('iron').n, 26); assert.equal(edu.findElement('26').symbol, 'Fe'); assert.equal(edu.findElement('යකඩ').n, 26); assert.equal(edu.findElement('Co').n, 27); assert.equal(edu.findElement('CO').n, 27); assert.equal(edu.findElement('sulphur').symbol, 'S'); assert.equal(edu.findElement('zzz'), null);
  assert.equal(edu.molarMass('H2O').toFixed(2), '18.02'); assert.equal(edu.molarMass('Al2(SO4)3').toFixed(1), '342.1'); assert.equal(edu.molarMass('H₂O').toFixed(2), '18.02'); for (const x of ['(', 'H2)', 'h2o', '', '2']) assert.equal(edu.molarMass(x), null);
  const t = setup(); assert.match(texts(await t.say('.periodic Fe')), /යකඩ[\s\S]*26/); assert.match(texts(await t.say('.periodic NaCl', { from: ADMIN })), /58\.44/);
});
test('school clock: exam, words, daily quiz with weekly board, and study timer', async () => {
  const at = (x) => Date.parse(`${x}+05:30`); assert.equal(school.daysTo('2027-08-03', at('2027-08-01T23:59:00')), 2); assert.equal(school.daysTo('2027-08-03', at('2027-08-03T00:01:00')), 0);
  const t = setup(); t.state.status = 'open'; t.state.sock = t.sock; const s = school.schoolStore(t.db); let now = at('2027-08-01T05:59:00'); assert.match(school.examText(t.db, GROUP, now, ['al']), /A\/L 2027: \*දවස් 2\*/); assert.doesNotMatch(school.examText(t.db, GROUP, now, ['al']), /O\/L/); assert.equal(school.examText(t.db, GROUP, at('2030-01-01T00:00:00')), null);
  s.exam[GROUP] = { h: 6, m: 0, at: now + 60_000, only: [] }; s.word[GROUP] = { h: 7, m: 0, at: now + 61 * 60_000 }; const quizzes = []; s.quiz[GROUP] = { h: 19, m: 0, at: now + 13 * 3600_000 + 60_000, topic: 'T', week: school.weekOf(now), scores: { a: { points: 3, name: 'Kamal' } } };
  const tick = life.startLife({ db: t.db, state: t.state, every: 1e8, gap: 0, clock: () => now, lessons: { quiz: async (x) => { quizzes.push(x.chat); } } }); const step = async (min) => { now += min * 60_000; t.sent.length = 0; await tick(); return texts(t.sent); };
  assert.match(await step(1), /විභාගයට තව/); assert.equal(await step(1), ''); assert.match(await step(60), /English වචන 3/); assert.equal(await step(12 * 60), ''); assert.equal(quizzes.length, 1); assert.doesNotMatch(texts(t.sent), /leaderboard/);
  delete s.exam[GROUP]; delete s.word[GROUP]; assert.match(await step(24 * 60), /leaderboard[\s\S]*Kamal: 3/); assert.equal(quizzes.length, 2); assert.deepEqual(s.quiz[GROUP].scores, {}); assert.equal(school.weekOf(at('2027-08-01T23:00:00')) + 1, school.weekOf(at('2027-08-02T00:30:00')), 'a week starts on Monday');
  delete s.quiz[GROUP]; s.timer[GROUP] = { work: 25, rest: 5, rounds: 2, round: 1, phase: 'work', at: now + 25 * 60_000, by: 'x', people: { x: USER } };
  assert.match(await step(25), /විවේකය/); assert.deepEqual(t.sent[0].mentions, [USER]); assert.match(await step(5), /2\/2/); assert.match(await step(25), /ඉවරයි/); assert.equal(s.timer[GROUP], undefined); assert.equal(await step(5), '');
  assert.equal(new Set(Array.from({ length: 34 }, (_, i) => school.wordsFor(now + i * 864e5).map((w) => w.word)).flat()).size, 102);
});
test('daily quiz: really asks, counts points for the week, and admins control it', async (tt) => {
  const { config } = await import('../lib/config.js'); const real = globalThis.fetch; config.geminiKey = 'k'; tt.after(() => { globalThis.fetch = real; config.geminiKey = ''; });
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify([1, 2, 3, 4, 5].map((i) => ({ q: `Q${i}`, options: ['a', 'b', 'c', 'd'], answer: 1, why: '' }))) }] } }] }));
  const t = pollSetup(); t.state.sock = t.sock; assert.match(texts(await t.say('.dailyquiz on 7pm Science')), /admins/); await t.say('.dailyquiz on 7pm Science', { from: ADMIN }); const q = school.schoolStore(t.db).quiz[GROUP]; assert.equal(q.h, 19); assert.equal(q.topic, 'Science');
  await school.runQuiz({ db: t.db, state: t.state, chat: GROUP }); assert.equal(q.asked.length, 5); const g = t.state.games.get(GROUP);
  for (let i = 0; i < 5; i += 1) { const poll = t.polls.at(-1); await t.vote(poll, names(poll)[g.list[i].answer]); } assert.equal(t.state.games.has(GROUP), false); assert.equal(Object.values(q.scores)[0].points, 5); assert.match(texts(await t.say('.dailyquiz top', { from: '333@lid' })), /Nimal: 5/);
});
test('flashcards: a missed card comes back and is kept', async (tt) => {
  const { config } = await import('../lib/config.js'); const real = globalThis.fetch; config.geminiKey = 'k'; tt.after(() => { globalThis.fetch = real; config.geminiKey = ''; });
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '[{"q":"Q1","a":"A1"},{"q":"Q2","a":"A2"},{"q":""}]' }] } }] })); assert.deepEqual(edu.parseCards('x'), []);
  const t = pollSetup(); await t.say('.flashcard light'); const turn = async (know) => { const p = t.polls.at(-1); const out = await t.vote(p, names(p)[0]); const p2 = t.polls.at(-1); return texts(out) + texts(await t.vote(p2, names(p2)[know ? 0 : 1])); };
  assert.match(await turn(false), /A1[\s\S]*Q2/); assert.match(await turn(true), /A2[\s\S]*Q1/); assert.match(await turn(true), /වැරදුණේ 1යි/); assert.match(texts(await t.say('.flashcard again', { from: USER })), /./);
  const u = Object.values(t.db.data.users).find((x) => x.cards); assert.deepEqual(u.cards, [{ q: 'Q1', a: 'A1' }]);
});
test('fun: roast needs consent, ship and fortune are steady, wyr is a plain poll', async () => {
  const t = setup(); assert.match(texts(await t.say('.roast @x', { ctx: { mentionedJid: [ADMIN] } })), /කැමති වෙලා නෑ/); await t.say('.roast on', { from: ADMIN, alt: '94772222222@s.whatsapp.net' }); t.state.cooldowns.clear(); const r = await t.say('.roast @x', { ctx: { mentionedJid: [ADMIN] } }); assert.match(texts(r), /🔥 [\s\S]*@111|@111/); t.state.cooldowns.clear(); assert.match(texts(await t.say('.roast')), /Nimal/);
  assert.equal(fun.shipScore('a', 'b'), fun.shipScore('b', 'a')); assert.equal(fun.fortune('a', '2027-01-01'), fun.fortune('a', '2027-01-01')); assert.notEqual(fun.fortune('a', '2027-01-01'), fun.fortune('a', '2027-01-02'));
  t.state.cooldowns.clear(); assert.deepEqual((await t.say('.wyr තේ | කෝපි')).find((x) => x.poll).poll.values, ['තේ', 'කෝපි']); assert.match(texts(await t.say('.wyr a', { from: ADMIN })), /දෙකක් දෙන්න/); for (const [a, b] of fun.WYR) assert.notEqual(a, b);
  const s = await t.say('.ship @a @b', { ctx: { mentionedJid: [ADMIN, '333@lid'] } }); assert.ok(s.at(-1).image?.length > 1000); assert.match(s.at(-1).caption, /%/);
});
test('emoji film: Sinhala, Singlish and spelling differences count; chat is left alone', async () => {
  assert.equal(new Set(fun.FILMS.map((f) => f[1])).size, fun.FILMS.length); const t = setup(); await t.say('.emojimovie'); const { film } = t.state.games.get(GROUP); assert.equal((await t.say('මොකක්ද මේ')).length, 0); assert.match(texts(await t.say('.emojimovie hint', { from: ADMIN })), /වචන/); assert.match(texts(await t.say(film[2].toUpperCase())), /හරි Nimal/); assert.equal(t.state.games.has(GROUP), false);
  assert.equal(fun.plainName('සඳ කිඳුරු'), fun.plainName('සද කිදුරු')); assert.equal(fun.plainName('Hathara Denama'), fun.plainName('hatara denama'));
});
test('hora-polis: four players, secret roles, only the police can choose', async () => {
  const t = pollSetup(); await t.say('.horapolis'); const join = t.polls[0]; const yes = names(join)[0]; const people = ['222@lid', '111@lid', '333@lid', '444@lid']; t.sent.length = 0; for (const p of people) await t.vote(join, yes, { from: p });
  const dms = t.sent.filter((x) => x.to !== GROUP); assert.equal(dms.length, 4); const role = (re) => dms.find((x) => re.test(x.text)).to; const police = role(/පොලිස්\*/); const hora = role(/හොරා\*/); const guess = t.polls[1]; assert.equal(names(guess).length, 2);
  const other = people.find((p) => p !== police); await t.vote(guess, names(guess)[0], { from: other }); assert.ok(t.state.games.has(GROUP)); const out = texts(await t.vote(guess, names(guess)[0], { from: police })); assert.match(out, /අල්ලගත්තා|පැන්නා/); assert.equal(t.state.games.has(GROUP), false); assert.ok(out.includes(`හොරා: @${hora.split('@')[0]}`));
});
test('voice effects all work', async () => {
  const { ffmpeg } = await import('../lib/media.js'); const tone = await ffmpeg(Buffer.alloc(96000, 40), ['-c:a', 'pcm_s16le'], 'wav', 'raw').catch(() => null) || Buffer.concat([Buffer.from('RIFF$w\x01\0WAVEfmt \x10\0\0\0\x01\0\x01\0\x80\xbb\0\0\0w\x01\0\x02\0\x10\0data\0w\x01\0', 'latin1'), Buffer.alloc(96000, 40)]);
  assert.ok(Object.keys(fun.EFFECTS).length <= 10); for (const f of Object.values(fun.EFFECTS)) assert.ok((await fun.voiceEffect(tone, f)).length > 100, f);
});

// Page tools and the menu
const page = await import('../plugins/page.js');
test('menu: every new command is shown in a section, and at most 12 sections are sent', async () => {
  const t = pollSetup(); const all = texts(await t.say('.menu all', { from: BOT, fromMe: true })); for (const x of ['hook', 'script', 'answers', 'ideas', 'plan', 'cover', 'resize', 'watermark', 'caption', 'subtitle', 'today', 'cricket', 'exam', 'graph', 'horapolis', 'voicefx', 'birthday', 'split', 'newssite', 'hiru', 'web']) assert.match(all, new RegExp(`▫️ \\.${x}\\n`), x);
  await t.say('.menu', { from: BOT, fromMe: true }); const opts = names(t.polls.at(-1)); assert.equal(opts.length, 12); assert.match(texts(await t.vote(t.polls.at(-1), opts.find((x) => /PAGE STUDIO/.test(x)), { from: BOT, fromMe: true })), /\.script[\s\S]*\.watermark/);
  const b = setup(); const out = await b.say('.menu', { from: BOT, fromMe: true }); assert.ok(out.some((x) => x.poll), 'more than 10 choices are never sent as buttons'); assert.ok(buttons(await b.say('.alive')));
});
test('page writing: script gets the follow line, no joined nasal letters, and plan is dated', async (tt) => {
  assert.equal(page.simpleSinhala('සඳ හඬ අඹ'), 'සද හඩ අබ'); const { config } = await import('../lib/config.js'); const real = globalThis.fetch; config.geminiKey = 'k'; tt.after(() => { globalThis.fetch = real; config.geminiKey = ''; }); let answer = 'Scene 1 සඳ\n🔎 *Check කරන්න*\n- x'; const asked = [];
  globalThis.fetch = async (u, o) => { if (!String(u).includes('generativelanguage')) throw new Error('offline'); asked.push(o.body); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: answer }] } }] })); };
  const t = pollSetup(); const out = texts(await t.say('.script emu war')); assert.match(out, /Scene 1 සද[\s\S]*Follow කරලා සෙට් වෙන්න![\s\S]*Check/); assert.match(asked[0], /<topic>emu war/); assert.match(texts(await t.say('.hook', { from: ADMIN })), /මාතෘකාව දෙන්න/);
  answer = JSON.stringify(Array.from({ length: 9 }, (_, i) => ({ type: 'Reel', idea: `Idea ${i}`, hook: 'h' }))); assert.match(texts(await t.say('.plan', { from: USER })), /admins/); assert.match(texts(await t.say('.plan', { from: ADMIN })), /Idea 0[\s\S]*Idea 6/); const plan = life.store(t.db).plans[GROUP]; assert.equal(plan.days.length, 7); t.state.cooldowns.clear(); await t.say('.plan on 9am', { from: ADMIN });
  t.state.status = 'open'; t.state.sock = t.sock; let now = plan.at + 1000; plan.days[0].date = new Date(now + 330 * 60_000).toISOString().slice(0, 10); const tick = life.startLife({ db: t.db, state: t.state, every: 1e8, gap: 0, clock: () => now }); t.sent.length = 0; await tick(); await tick(); assert.equal(t.sent.length, 1); assert.match(texts(t.sent), /Idea 0/); now += 30 * 864e5; await tick(); t.sent.length = 0; now += 864e5; await tick(); assert.match(texts(t.sent), /plan එක ඉවරයි/); now += 864e5; await tick(); assert.equal(t.sent.length, 1, 'said once'); assert.deepEqual(page.parsePlan('no'), []);
});
test('page pictures: sizes, watermark and a private brand', async () => {
  const { cover, markPhoto, resizePhoto, resizeVideo } = await import('../lib/brand.js'); const { default: sharp } = await import('sharp'); const { ffmpeg } = await import('../lib/media.js'); const { probe } = await import('../lib/subtitle.js');
  const photo = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#336699' } }).jpeg().toBuffer(); const size = async (b) => { const m = await sharp(b).metadata(); return [m.width, m.height]; };
  assert.deepEqual(await size(await cover(photo, 'ඉතා දිග මාතෘකාවක් '.repeat(4).trim())), [1080, 1920]); assert.deepEqual(await size(await resizePhoto(photo, [1080, 1350])), [1080, 1350]); assert.deepEqual(await size(await markPhoto(photo, { text: 'ONYX & <b>' }, 'tl')), [400, 300]); assert.deepEqual(await size(await markPhoto(photo, { logo: photo }, 'br')), [400, 300]);
  const video = await ffmpeg(photo, ['-loop', '1', '-t', '1', '-r', '10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p'], 'mp4', 'jpg').catch(() => null); if (video) { const f = path.join(dir, 'r.mp4'); fs.writeFileSync(f, await resizeVideo(video, [1080, 1920])); const m = await probe(f); assert.deepEqual([m.width, m.height], [720, 1280]); }
  const t = setup(); assert.match(texts(await t.say('.watermark')), /watermark set/); t.state.cooldowns.clear(); await t.say('.watermark text My Page'); t.state.cooldowns.clear(); assert.match(texts(await t.say('.watermark')), /Photo එකකට/); assert.match(texts(await t.say('.watermark', { from: ADMIN })), /watermark set/);
});
test('cricket auto: button, admins only, everything told once, nothing old when switched on', async () => {
  const t = setup(); t.state.status = 'open'; t.state.sock = t.sock; const s = life.store(t.db); assert.match(texts(await t.say('.cricket auto lanka')), /admins/); await t.say('.cricket auto lanka', { from: ADMIN }); assert.equal(s.cricketAuto[GROUP].scope, 'lanka');
  const T0 = Date.parse('2027-02-01T10:00:00+05:30'); let now = T0; const team = (name, short, score = '') => ({ name, short, score }); const mk = (id, a, o = {}) => ({ id, leagueId: '1', league: 'L', type: 'T20', state: 'pre', at: T0 + 40 * 60_000, world: true, summary: '', teams: [team(a, a.slice(0, 2).toUpperCase()), team('India', 'IND')], ...o });
  let list = [mk('1', 'Sri Lanka'), mk('2', 'England'), mk('3', 'Sri Lanka Women', { state: 'in', teams: [team('Sri Lanka Women', 'SLW', '50/2 (6 ov)'), team('India', 'IND')] })]; const inn = (o = {}) => ({ period: 1, team: 'SL', name: 'Sri Lanka', runs: 0, wickets: 0, overs: 0, target: 0, over: false, best: {}, out: [], batting: ['Nissanka', 'Mendis'], stand: 5, ...o });
  const w = (n, name) => ({ n, name, runs: 10, balls: 8, at: n * 10, over: n }); const data = { 1: { innings: [], toss: '', milestones: [] }, 3: { innings: [inn({ overs: 6, wickets: 2, out: [w(1, 'OLD1'), w(2, 'OLD2')] })], toss: 'X , elected to bat first', milestones: [] } };
  const api = { ...lanka, cricket: async () => list, details: async (m) => { assert.notEqual(m.id, '2', 'other matches are not even looked at'); return structuredClone(data[m.id]); } }; const tick = life.startLife({ db: t.db, state: t.state, every: 1e8, gap: 0, clock: () => now, api }); const step = async (min = 1) => { now += min * 60_000; t.sent.length = 0; await tick(); return texts(t.sent); };
  assert.equal(await step(), ''); assert.match(await step(12), /විනාඩි 27කින්/); assert.equal(await step(), ''); data[1].toss = 'India , elected to field first'; assert.match(await step(), /India\* toss එක දිනලා මුලින් පන්දු/); assert.equal(await step(), '');
  list[0] = { ...list[0], state: 'in' }; data[1].innings = [inn({ overs: 0.3 })]; assert.match(await step(), /පටන් ගත්තා/); data[1].innings = [inn({ overs: 3, wickets: 1, out: [w(1, 'Nissanka')] })]; let out = await step(); assert.match(out, /WICKET!\* Nissanka 10 \(8\)/); assert.doesNotMatch(out, /OLD/); assert.equal(await step(), '');
  data[1].milestones = [{ id: 'm', name: 'Mendis', runs: 100, balls: 50 }]; data[1].innings[0].overs = 10.1; out = await step(); assert.match(out, /💯 \*Mendis 100/); assert.match(out, /Overs 10 /); assert.equal(await step(), '');
  data[1].innings = [inn({ overs: 20, over: true, runs: 180, wickets: 5, best: { runs: ['Mendis 100'] }, out: [w(1, 'Nissanka')] })]; assert.match(await step(), /innings එක ඉවරයි/); assert.equal(await step(), ''); list[0] = { ...list[0], state: 'post', summary: 'Sri Lanka won by 9 runs' }; out = await step(); assert.match(out, /Sri Lanka won by 9 runs/); assert.equal(await step(), '', 'result once');
  list.push(mk('4', 'Sri Lanka A', { state: 'in' })); data[4] = { innings: [inn({ overs: 1 })], toss: '', milestones: [] }; assert.match(await step(), /පටන් ගත්තා/, 'a new match joins by itself'); t.state.cooldowns.clear(); await t.say('.cricket off', { from: ADMIN }); assert.equal(s.cricketAuto[GROUP], undefined); assert.equal(await step(), '');
  assert.equal(lanka.chaseText({ type: 'T20' }, { target: 168, runs: 100, overs: 15.3 }), '🎯 දිනන්න පන්දු 27කින් ලකුණු 68ක් ඕන'); assert.equal(lanka.chaseText({ type: 'T20' }, { target: 0, runs: 1, overs: 1 }), ''); assert.deepEqual(lanka.parseDetails({}), { innings: [], toss: '', milestones: [] });
  assert.match(lanka.matchNews({ ...list[0] }, null, lanka.remember({ ...list[0], state: 'in' }, null)), /ඉවරයි/, 'the result comes even without details');
  const u = pollSetup(); await u.say('.alerts', { from: ADMIN }); assert.ok(names(u.polls[0]).some((x) => /Cricket on/.test(x))); await u.vote(u.polls[0], names(u.polls[0])[0], { from: ADMIN }); await u.vote(u.polls[1], names(u.polls[1])[1], { from: ADMIN }); assert.equal(life.store(u.db).cricketAuto[GROUP].scope, 'world');
});

test('a song that YouTube refuses comes from SoundCloud, and errors say what is wrong', async () => {
  const { config } = await import('../lib/config.js'); const y = await import('../lib/ytdlp.js');
  const old = config.ytdlp; const fake = path.join(dir, 'fake-ytdlp');
  fs.writeFileSync(fake, `#!/bin/sh
for last; do :; done
case "$last" in
  ytsearch*) echo '{"entries":[{"id":"aaaaaaaaaaa","title":"Lelena (Official Video)","duration":193,"channel":"X"}]}';;
  scsearch*) echo '{"title":"Lelena remix","uploader":"A","duration":300,"url":"https://soundcloud.com/a/remix"}'; echo '{"title":"Lelena","uploader":"B","duration":192.4,"url":"https://soundcloud.com/b/lelena"}'; echo '{"title":"Lelena preview","uploader":"C","duration":30,"url":"https://soundcloud.com/c/p"}'; echo "ERROR: [soundcloud] 1: This video is DRM protected" >&2; exit 1;;
  *youtube*) echo "ERROR: [youtube] aaaaaaaaaaa: Sign in to confirm you're not a bot." >&2; exit 1;;
  *b/lelena*) while [ "$1" != "-o" ]; do shift; done; echo mp3 > "$(echo "$2" | sed 's/%(ext)s/mp3/')";;
esac
`, { mode: 0o755 });
  config.ytdlp = fake; y.setBlocked(false);
  try {
    const t = setup(); const song = buttons(await t.say('.song lelena'));
    const start = t.sent.length; await tap(t, song[0].id, USER);
    const list = t.sent.slice(start); assert.doesNotMatch(texts(list), /❌/);
    assert.ok(list.some((x) => x.audio), 'the same recording comes at once'); assert.equal(buttons(list), undefined);
    assert.ok(y.youtubeBlocked());
    const video = buttons(await t.say('.video lelena', { from: '7@lid' })); const at = t.sent.length; await tap(t, video[0].id, '7@lid');
    assert.match(texts(t.sent.slice(at)), /YouTube එක මේ server එකට videos දෙන්නේ නෑ/);
  } finally { config.ytdlp = old; y.setBlocked(false); }
  assert.match(y.friendly('ERROR: [twitter] 1: No video could be found in this tweet'), /video එකක් නෑ/);
  assert.match(y.friendly('ERROR: [Instagram] x: redirected to the login page. You have exceeded the rate-limit'), /^Instagram/);
  assert.match(y.friendly('ERROR: [soundcloud] 1: This video is DRM protected'), /lock/);
});

test('the self-check reports each failure and never stops halfway', async () => {
  const { report, selftest } = await import('../lib/selftest.js');
  const jobs = await selftest({ limit: 50, tests: [['G', [['good', async () => {}], ['bad', async () => { throw new Error('boom\nsecret'); }], ['slow', () => new Promise((r) => { setTimeout(r, 500).unref?.(); })]]]] });
  const out = report(jobs); assert.match(out, /1\/3/); assert.match(out, /✅ good/); assert.match(out, /❌ bad\n {5}boom/); assert.doesNotMatch(out, /secret/); assert.match(out, /❌ slow/);
});

test('the download service is used once when a site refuses, and bad answers become clear errors', async () => {
  const { config } = await import('../lib/config.js'); const { apiDownload } = await import('../lib/dlapi.js'); const y = await import('../lib/ytdlp.js');
  const real = globalThis.fetch; const calls = []; const key = config.downloadApiKey; let first = { success: true, progress_url: 'https://p.savenow.to/progress' }; let file = ['audio/mpeg', 'x'.repeat(2000)];
  globalThis.fetch = async (u) => { const s = String(u); calls.push(s); if (s.includes('/download?')) return Response.json(first); if (s.endsWith('/progress')) return Response.json(calls.length < 3 ? { progress: 300 } : { progress: 1000, success: 1, download_url: 'https://cdn.example/f.mp3' }); return new Response(file[1], { headers: { 'content-type': file[0] } }); };
  config.downloadApiKey = 'k'; y.setBlocked(true); const d = fs.mkdtempSync(path.join(dir, 'api-'));
  try {
    const out = await y.download('https://www.youtube.com/watch?v=aaaaaaaaaaa', d, { audio: true, pause: 1 });
    assert.match(out, /file\.mp3$/); assert.equal(calls.filter((c) => c.includes('/download?')).length, 1); assert.match(calls[0], /format=mp3/);
    file = ['text/html', '<html>'.repeat(400)]; await assert.rejects(apiDownload('https://youtu.be/a', d, { pause: 1 }), /බැරි වුණා/);
    first = { success: false, error_code: 'insufficient_balance' }; await assert.rejects(apiDownload('https://youtu.be/a', d, {}), /balance/);
  } finally { globalThis.fetch = real; config.downloadApiKey = key; y.setBlocked(false); }
});
