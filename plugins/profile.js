import { cmd } from '../lib/commands.js';
import { ffmpeg } from '../lib/media.js';
import { UserError, heavy } from '../lib/util.js';

const photo = (c) => {
  const m = [c.m, c.m.quoted].find((x) => x?.media === 'image');
  if (!m) throw new UserError('Photo එකකට reply කරන්න.');
  return m;
};
/** Keeps the photo's own shape, with the long side at 720. */
export function fit({ width, height }, long = 720) {
  if (!(width > 0 && height > 0)) return { width: long, height: long };
  const k = long / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}
/** The whole photo on a blurred square, for when WhatsApp accepts only squares. */
export const square = (buffer) => ffmpeg(buffer, ['-frames:v', '1', '-filter_complex',
  '[0:v]scale=720:720:force_original_aspect_ratio=increase,crop=720:720,boxblur=20[b];[0:v]scale=720:720:force_original_aspect_ratio=decrease[f];[b][f]overlay=(W-w)/2:(H-h)/2'], 'jpg');

const change = (jidOf) => (c) => heavy(async () => {
  const m = photo(c); const data = await m.download(15); const jid = jidOf(c);
  try {
    await c.sock.updateProfilePicture(jid, data, fit(m.node));
    return c.reply('✅ Photo එක crop නොකර දැම්මා.');
  } catch (e) {
    console.error('[profile]', e.message);
    await c.sock.updateProfilePicture(jid, await square(data), { width: 720, height: 720 });
    return c.reply('✅ Photo එක දැම්මා. WhatsApp දිග හැඩය ගත්තේ නැති නිසා වටේට blur එකක් දැම්මා.');
  }
});
cmd({ name: 'setpp', alias: ['fullpp'], owner: true, react: '🖼️', category: 'owner', cooldown: 10, desc: 'Crop නොකර සම්පූර්ණ photo එකම profile photo එකට', usage: 'setpp (photo එකකට reply)' }, change((c) => c.m.me));
cmd({ name: 'setgpp', alias: ['setgicon'], group: true, admin: true, botAdmin: true, react: '🖼️', category: 'group', cooldown: 10, desc: 'Crop නොකර group photo එක දාන්න', usage: 'setgpp (photo එකකට reply)' }, change((c) => c.chat));
