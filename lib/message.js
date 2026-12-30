import { downloadMediaMessage, extractMessageContent, getContentType, getInteractiveResponse, jidNormalizedUser } from '@whiskeysockets/baileys';
import { config } from './config.js';
import { UserError } from './util.js';

const MEDIA = { imageMessage: 'image', videoMessage: 'video', audioMessage: 'audio', stickerMessage: 'sticker', documentMessage: 'document' };
const isViewOnce = (m) => Boolean(m && (m.viewOnceMessage || m.viewOnceMessageV2 || m.viewOnceMessageV2Extension || Object.values(m).some((v) => v?.viewOnce)));

function describe(sock, key, raw) {
  const content = extractMessageContent(raw) || {};
  const type = getContentType(content);
  const node = content[type] || {};
  const text = typeof content.conversation === 'string' && content.conversation
    ? content.conversation
    : node.text || node.caption || node.selectedDisplayText || '';
  const viewOnce = isViewOnce(raw) || isViewOnce(raw?.ephemeralMessage?.message);
  return {
    key, raw, type, node, text,
    media: MEDIA[type] || null,
    mime: node.mimetype || '',
    async download(maxMb = config.maxFileMb) {
      if (viewOnce) throw new UserError('View once message මේ bot එකෙන් save කරන්නේ නෑ.');
      if (Number(node.fileLength || 0) > maxMb * 1048576) throw new UserError(`File එක ලොකු වැඩියි (උපරිමය ${maxMb} MB).`);
      return downloadMediaMessage({ key, message: raw }, 'buffer', {}, { logger: sock.logger, reuploadRequest: sock.updateMediaMessage });
    },
  };
}

export function serialize(sock, msg) {
  const { key } = msg;
  const chat = key.remoteJid;
  const isGroup = chat.endsWith('@g.us');
  const me = jidNormalizedUser(sock.user?.id);
  const meLid = sock.user?.lid ? jidNormalizedUser(sock.user.lid) : null;
  const sender = jidNormalizedUser(key.fromMe ? (isGroup && key.participant) || me : key.participant || chat);
  // WhatsApp now identifies people by a hidden "LID"; the Alt fields hold the phone-number address.
  const alt = key.fromMe ? me : key.participantAlt || key.remoteJidAlt;
  const ids = new Set([sender, alt && jidNormalizedUser(alt)].filter(Boolean));
  if (key.fromMe) for (const id of [me, meLid]) if (id) ids.add(id);

  const m = { ...describe(sock, key, msg.message), msg, chat, isGroup, sender, ids, fromMe: Boolean(key.fromMe), me, meLid, name: msg.pushName || 'friend' };
  try { m.buttonId = getInteractiveResponse(msg.message)?.id || null; } catch { m.buttonId = null; }
  const info = m.node?.contextInfo;
  m.mentions = info?.mentionedJid || [];
  if (info?.quotedMessage) {
    const participant = jidNormalizedUser(info.participant || chat);
    m.quoted = {
      ...describe(sock, { remoteJid: chat, id: info.stanzaId, participant, fromMe: participant === me || participant === meLid }, info.quotedMessage),
      sender: participant,
    };
  }
  return m;
}

export const phoneOf = (ids) => [...ids].find((id) => id.endsWith('@s.whatsapp.net'))?.split('@')[0] || null;
export const tag = (jid) => `@${jid.split('@')[0]}`;
