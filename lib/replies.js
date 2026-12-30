import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve('data/replies.json');
let data = {};
try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.error('replies.json:', e.message); }
/** word → { text, react, sticker, voice } */
export const replies = new Map(Object.entries(data));
export const saveReplies = () => fs.writeFileSync(file, JSON.stringify(Object.fromEntries(replies), null, 2));
