import { config } from './config.js';
import { tag } from './message.js';

const jidOf = (p) => (typeof p === 'string' ? p : p.id);

export async function onParticipants({ sock, db, update }) {
  const g = db.group(update.id);
  const people = update.participants.map(jidOf);
  const on = (update.action === 'add' && g.welcome) || (update.action === 'remove' && g.goodbye);
  if (!on || people.length === 0) return;
  const { subject, desc, participants } = await sock.groupMetadata(update.id);
  const joined = update.action === 'add';
  const names = people.map(tag).join(' ');
  const template = (joined ? g.welcomeText : g.goodbyeText)
    || (joined ? '👋 සාදරයෙන් පිළිගන්නවා {user}!\n\n*{group}* එකට ආවට ස්තූතියි. දැන් අපි {count} දෙනෙක්.\n\n{desc}' : '👋 ගිහින් එන්න {user}. *{group}*');
  const text = template.replaceAll('{user}', () => names).replaceAll('{group}', () => subject)
    .replaceAll('{count}', () => String(participants.length)).replaceAll('{desc}', () => desc || '').trim();
  const image = `${config.media}IMG/${joined ? 'ONYX%20WELCOME%20GROUP.jpg' : 'ONYX%20GOOD%20BYE.jpg'}`;
  await sock.sendMessage(update.id, { image: { url: image }, caption: text, mentions: people })
    .catch(() => sock.sendMessage(update.id, { text, mentions: people }));
}
