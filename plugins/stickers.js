// The owner's own sticker collection, sorted into groups that people pick from a poll.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { askButtons } from '../lib/buttons.js';
import { cmd } from '../lib/commands.js';
import { UserError, sleep } from '../lib/util.js';

const MAX_GROUPS = 10; const MAX_EACH = 30; const AT_ONCE = 5;
const root = (c) => path.join(path.dirname(c.db.file), 'stickers');
const list = (dir) => { try { return fs.readdirSync(dir); } catch { return []; } };
/** Only letters, numbers, - and _ so a name can never point outside the folder. */
export const groupName = (text) => (text || '').toLowerCase().match(/^[\p{L}\p{M}\p{N}_\u200d-]{1,20}$/u)?.[0] || null;

const sendFrom = (name) => async (c) => {
  const dir = path.join(root(c), name);
  const files = list(dir).sort(() => Math.random() - 0.5).slice(0, AT_ONCE);
  if (!files.length) throw new UserError('මේකේ stickers නෑ.');
  for (const f of files) { await c.send({ sticker: fs.readFileSync(path.join(dir, f)) }); await sleep(400); }
};

cmd({ name: 'pstick', alias: ['mystickers', 'spack'], react: '🏷️', category: 'convert', cooldown: 5, desc: 'තමන්ගේ sticker එකතුව. Poll එකෙන් වර්ගය තෝරන්න', usage: 'pstick | pstick add funny | pstick del funny' }, async (c) => {
  const p = c.config.prefix; const [action, word] = [c.args[0]?.toLowerCase(), c.args[1]];
  if (action === 'add' || action === 'del') {
    if (!c.isOwner) throw new UserError('Stickers දාන්න, මකන්න පුළුවන් owner ට විතරයි.');
    const name = groupName(word);
    if (!name) throw new UserError(`වර්ගයේ නම එක වචනයකින් දෙන්න. උදා: ${p}pstick ${action} funny`);
    const dir = path.join(root(c), name);
    if (action === 'del') {
      if (!fs.existsSync(dir)) throw new UserError('එහෙම වර්ගයක් නෑ.');
      fs.rmSync(dir, { recursive: true, force: true }); return c.reply(`🗑️ "${name}" මැකුවා.`);
    }
    if (c.m.quoted?.media !== 'sticker') throw new UserError('Sticker එකකට reply කරලා ගහන්න.');
    if (!fs.existsSync(dir) && list(root(c)).length >= MAX_GROUPS) throw new UserError(`වර්ග ${MAX_GROUPS}ක් විතරයි දාන්න පුළුවන්.`);
    if (list(dir).length >= MAX_EACH) throw new UserError(`එක වර්ගයකට stickers ${MAX_EACH}යි.`);
    const data = await c.m.quoted.download(2);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${createHash('sha256').update(data).digest('hex').slice(0, 16)}.webp`), data);
    return c.reply(`✅ "${name}" එකට දැම්මා. දැන් stickers ${list(dir).length}යි.`);
  }
  const groups = list(root(c)).filter((g) => list(path.join(root(c), g)).length);
  if (!groups.length) throw new UserError(`තාම stickers නෑ. Owner sticker එකකට reply කරලා *${p}pstick add funny* ගහන්න.`);
  return askButtons(c, { body: '🏷️ *ONYX stickers*\n\nවර්ගයක් තෝරන්න.', choices: groups.slice(0, MAX_GROUPS).map((g) => ({ text: `${g} (${list(path.join(root(c), g)).length})`, run: sendFrom(g) })) });
});
