import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.OWNER_NUM = '94771111111'; process.env.PREFIX = '.'; process.env.MODE = 'public';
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
  for (const c of commands) { assert.ok(c.desc, c.name); assert.ok(['main', 'ai', 'download', 'convert', 'search', 'group', 'games', 'tools', 'owner'].includes(c.category), c.name); }
});
test('menu lists commands and hides owner commands from others', async () => {
  const t = setup();
  const out = texts(await t.say('.menu all'));
  assert.match(out, /\.song/); assert.match(out, /\.antilink/); assert.doesNotMatch(out, /broadcast/);
  assert.match(texts(await t.say('.menu all', { from: '1@lid', alt: OWNER })), /broadcast/);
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
  const t = setup(); const b = buttons(await t.say('.menu', { from: USER }));
  assert.ok(b.length >= 5 && b.length <= 10); assert.ok(b.every((x) => x.type === 'quick_reply'));
  t.sent.length = 0; await tap(t, b[1].id, '333@lid'); assert.match(texts(t.sent), /විතරයි/);
  t.sent.length = 0; await tap(t, b[1].id, USER); assert.match(texts(t.sent), /\.ai/);
  assert.match(texts(await t.say('3')), /\.song/); assert.equal((await t.say('3', { from: '333@lid' })).length, 0);
  t.sent.length = 0; await tap(t, 'onyx:abcdef:0', USER); assert.match(texts(t.sent), /පරණයි/);
  t.sent.length = 0; await tap(t, 'someone-elses-button', USER); assert.equal(t.sent.length, 0);
});
test('buttons fall back to a numbered text when they cannot be sent', async () => {
  const t = setup(); const real = t.sock.sendMessage; t.sock.sendMessage = async (to, x) => { if (x.interactive) throw new Error('no'); return real(to, x); };
  assert.match(texts(await t.say('.menu')), /\*1\.\*/); assert.match(texts(await t.say('2')), /\.ai/);
});
test('the library accepts the button messages we build', async () => {
  const { generateWAMessageContent } = await import('@whiskeysockets/baileys'); const t = setup(); const [msg] = (await t.say('.menu')).filter((x) => x.interactive);
  const m = await generateWAMessageContent({ interactive: { body: msg.interactive.body, nativeFlow: msg.interactive.nativeFlow } }, {});
  assert.equal(m.interactiveMessage.nativeFlowMessage.buttons[0].name, 'quick_reply');
});
