import { listen } from '../lib/commands.js';
import { toVoice } from '../lib/media.js';
import { replies } from '../lib/replies.js';
import { getBuffer } from '../lib/util.js';

const last = new Map();
listen(async (c) => {
  if (c.m.fromMe || c.isCommand) return;
  const hit = replies.get(c.text.trim().toLowerCase());
  if (!hit) return;
  // The same word gets one answer a minute in each chat, so two bots cannot talk to each other forever.
  const key = `${c.m.me}|${c.chat}|${c.text.trim().toLowerCase()}`; const now = Date.now();
  if (now - (last.get(key) || 0) < 60_000) return;
  if (last.size > 2000) last.clear();
  last.set(key, now);
  if (hit.react && c.setting('autoReact')) await c.react(hit.react);
  if (hit.text && c.setting('autoReply')) await c.reply(hit.text);
  if (hit.sticker && c.setting('autoSticker')) await c.send({ sticker: { url: hit.sticker } }).catch((e) => console.error('[sticker]', e.message));
  if (hit.voice && c.setting('autoVoice')) {
    await getBuffer(hit.voice, { maxMb: 5 }).then(({ buffer }) => toVoice(buffer))
      .then((audio) => c.send({ audio, mimetype: 'audio/ogg; codecs=opus', ptt: true })).catch((e) => console.error('[voice]', e.message));
  }
  return true;
}, 60);
