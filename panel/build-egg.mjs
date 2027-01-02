// Writes the two panel eggs (egg-onyx-md.json, egg-node-bot.json). Run: node panel/build-egg.mjs
import fs from 'node:fs';

const here = (f) => new URL(f, import.meta.url);
const v = (name, env_variable, description, default_value, rules, edit = true) => ({ name, description, env_variable, default_value, user_viewable: edit, user_editable: edit, rules, field_type: 'text' });
const egg = {
  _comment: 'Made by panel/build-egg.mjs',
  meta: { version: 'PTDL_v2', update_url: null },
  exported_at: '2027-01-02T00:00:00+05:30',
  name: 'ONYX MD',
  author: 'onyx@example.com',
  description: 'ONYX MD WhatsApp bot by Arosh Samuditha',
  features: null,
  docker_images: { 'Node.js 22': 'ghcr.io/ptero-eggs/yolks:nodejs_22' },
  file_denylist: [],
  startup: 'bash panel/start.sh',
  config: { files: '{}', startup: JSON.stringify({ done: 'Settings page:' }), logs: '{}', stop: '^C' },
  scripts: { installation: { script: fs.readFileSync(here('egg-install.sh'), 'utf8'), container: 'ghcr.io/ptero-eggs/installers:debian', entrypoint: 'bash' } },
  variables: [
    v('SESSION_ID', 'SESSION_ID', 'Pair site එකෙන් ගත්ත Session ID එක. කාටවත් දෙන්න එපා.', '', 'nullable|string|max:60000'),
    v('Owner number', 'OWNER_NUM', 'ඔයාගේ number එක, 94 එක්ක. උදා: 94771234567. කීපයක් නම් කොමාවෙන්.', '', 'nullable|string|max:200'),
    v('Mode', 'MODE', 'public, private, groups, inbox', 'public', 'required|string|in:public,private,groups,inbox'),
    v('Prefix', 'PREFIX', 'Command එකට කලින් ලකුණ', '.', 'required|string|max:3'),
    v('Gemini API key', 'GEMINI_API_KEY', 'AI commands වලට. Free: https://aistudio.google.com/apikey', '', 'nullable|string|max:200'),
    v('Download API key', 'DOWNLOAD_API_KEY', 'YouTube මේ server එක block කළාම පාවිච්චි වෙන key එක (video-download-api.com). හිස්ව තියන්නත් පුළුවන්.', '', 'nullable|string|max:200'),
    v('Mini bots', 'MAX_MINI_BOTS', '.connect එකෙන් හදන්න පුළුවන් mini bots ගාණ. 0 = off', '5', 'required|integer|min:0|max:50'),
    v('Max file MB', 'MAX_FILE_MB', 'Download එකක උපරිම size එක', '60', 'required|integer|min:5|max:2000'),
    v('Auto update', 'AUTO_UPDATE', '1 = start වෙද්දී GitHub එකෙන් අලුත් version එක ගන්නවා, 0 = නෑ', '1', 'required|boolean'),
    v('Git repo', 'GIT_REPO', 'Bot එක ගන්න GitHub repo එක', 'https://github.com/aroshsamuditha/ONYX-MD-V2', 'required|url', false),
    v('Panel host', 'PANEL_HOST', '.web link එකට පාවිච්චි වෙන node domain එක', '', 'nullable|string|max:200', false),
  ],
};
// Any other Node.js bot: upload its files, or give a public GitHub repo.
const other = {
  ...egg,
  name: 'Node.js Bot',
  description: 'වෙනත් ඕනම Node.js bot එකක්',
  startup: 'if [ -f package.json ] && [ ! -d node_modules ]; then npm install --no-audit --no-fund; fi; node {{MAIN_FILE}}',
  config: { ...egg.config, startup: JSON.stringify({ done: 'Node.js Version' }) },
  scripts: { installation: { ...egg.scripts.installation, script: `#!/bin/bash
set -e
mkdir -p /mnt/server && cd /mnt/server
[ -n "$GIT_REPO" ] || { echo "No repo given: upload the files in the File Manager."; exit 0; }
[ -z "$(ls -A)" ] || { echo "The folder is not empty, so nothing was changed."; exit 0; }
apt-get update -qq && apt-get install -y -qq git ca-certificates >/dev/null
git clone -q --depth 1 -- "$GIT_REPO" .
` } },
  variables: [
    v('Git repo', 'GIT_REPO', 'Public GitHub repo එකක link එක. හිස් නම් files අතින් upload කරන්න.', '', 'nullable|url'),
    v('Main file', 'MAIN_FILE', 'Start වෙන file එක', 'index.js', ['required', 'string', 'regex:/^[\\w.\\/-]+$/'].join('|')),
  ],
};
for (const [file, data] of [['egg-onyx-md.json', egg], ['egg-node-bot.json', other]]) fs.writeFileSync(here(file), `${JSON.stringify(data, null, 4)}\n`);
