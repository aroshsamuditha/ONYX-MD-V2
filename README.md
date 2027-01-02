# 🌀 ONYX MD V3

![ONYX MD](https://raw.githubusercontent.com/aroshsamuditha/ONYX-MEDIA/refs/heads/main/oNYX%20bOT.jpg)

Arosh Samuditha හදපු WhatsApp bot. Node.js 20+, Baileys 7.

## පටන් ගන්න

1. **Session ID එක ගන්න.** [ONYX-PIER-CODE-2](https://github.com/aroshsamuditha/ONYX-PIER-CODE-2) site එකෙන් link කළාම, ඔයාගේම chat එකට `ONYX~...` එකක් එනවා. V2 එකේ පරණ (Mega) ID වැඩ කරන්නේ නෑ.
2. **Settings දාන්න.** `env.example` එක `.env` කියලා copy කරලා `SESSION_ID` සහ `OWNER_NUM` දාන්න. Host එකක නම් environment variables විදිහට දාන්න.
3. **Run කරන්න.** `npm install`, ඊට පස්සේ `npm start`. PC එකේ `ffmpeg` සහ `yt-dlp` install කරලා තියෙන්න ඕන.

> 🛑 `SESSION_ID`, API keys, `.env`, `auth/` කවදාවත් GitHub එකට දාන්න එපා. `SESSION_ID` එක තියෙන කෙනෙක්ට ඔයාගේ WhatsApp එක පාවිච්චි කරන්න පුළුවන්.

## Commands

මතක තියාගන්න ඕන commands ටිකයි. ඒවා ගැහුවාම ඉතිරි දේවල් **poll** එකකින් තෝරන්න පුළුවන්. අංකයක් (1, 2, 3) ගැහුවත් හරි. Poll වෙනුවට buttons හෝ අංක ඕන නම් `.settings`.

| | |
|---|---|
| 🔥 Main | `menu`, `alive` |
| 🤖 AI | `ai` (photo, voice, PDF, උත්තරයකට reply කරලා කතාව දිගටම, chatbot, chat සාරාංශ), `study` (PDF / photo / note එකකින් MCQ quiz, ගණන් විසඳන්න, photo → text), `imagine` |
| 📥 Download | `freemovie` (copyright නැති films, document විදිහට), `song`, `video`, `dl` (TikTok, Facebook, Instagram, Pinterest, X, Google Drive, YouTube), `apk` |
| 🔄 Convert | `sticker`, `pstick` (තමන්ගේ sticker එකතුව), `convert` (photo, MP3, voice), `tts`, `tr`, `qr`, `logo` |
| 🔍 Search | `news` (site එකක් තෝරන්න, auto news on/off, ක්‍රීඩා විතරක්, උදේ හවස විතරක්), `movie` (movie, TV, නිදහස් films), `wiki`, `weather`, `currency`, `define` |
| 👥 Group | `group` (open/close, link, welcome), `protect` (links, නරක වචන, spam, delete log), `member` (kick, warn, admin), `tag`, `poll`, `note`, `schedule` (වෙලාවට ඉබේ messages) |
| 🇱🇰 Lanka | `lanka`: `today` (උදේ message), `cricket` (auto on කළාම toss, wickets, 50/100, ප්‍රතිඵලය ඉබේම), `fuel`, `gold`, `holiday`, `alert` (ගංවතුර, අනතුරු ඇඟවීම්), `alerts` (ඉබේ එවන්න) |
| 🎉 Group fun | `groupfun`: `birthday`, `rank`, `split` (වියදම් බෙදන්න), `giveaway` |
| 😂 Fun | `fun`: `roast` (කැමති අයව විතරයි), `ship`, `meme`, `voicefx`, `emojimovie`, `horapolis`, `wyr`, `fortune` |
| 🎓 Edu | `edu`: `exam`, `dailyquiz`, `flashcard`, `word`, `essay`, `explain`, `studytimer`, `graph`, `periodic` |
| 🎨 Page studio | `studio`: `hook`, `script`, `caption`, `answers` (comment උත්තර), `ideas`, `plan`, `cover`, `resize`, `watermark`, `removebg`, `quote`, `subtitle` |
| 🎮 Games | `game` (XO, quiz, guess, truth, dare) |
| 🧰 Tools | `tools` (AFK, password, link), `calc`, `remind` |
| 👑 Owner | `settings` (mode, poll / buttons, auto replies, web page, backup, restart), `setpp` (crop නොකර profile photo) |

`.tt`, `.kick`, `.mute`, `.newson`, `.sticker` වගේ පරණ නම් කෙලින්ම ගැහුවත් වැඩ. එක news site එකක අන්තිම news එකට: `.hiru`, `.derana`, `.bbc`, `.lankadeepa`, `.divaina`, `.newswire` (`.hiru en`, `.derana en` English).

## Data එන තැන්

තෙල්: Ceypetco site එක. රත්තරන්: gold-api.com ලෝක මිල × open.er-api.com. නිවාඩු: [Dilshan-H/srilanka-holidays](https://github.com/Dilshan-H/srilanka-holidays). ගංගා මට්ටම්: වාරිමාර්ග දෙපාර්තමේන්තුව, [nuuuwan/lk_irrigation](https://github.com/nuuuwan/lk_irrigation) හරහා. Cricket: ESPN. ඒවා නැවතුණොත් ඒ command එක විතරයි වැඩ නොකරන්නේ. හදිසි අවස්ථාවකදී bot එක විතරක් විශ්වාස කරන්න එපා: 117.

`removebg` එකට `npm install --no-save onnxruntime-node` ඕන (300 MB විතර). Photo එක කිසිම server එකකට යන්නේ නෑ.

## Settings page

`.web` ගැහුවම link එක එනවා. Number එක දීලා WhatsApp එකට එන code එකෙන් login වෙන්න. PC එකේ run වෙනවා නම් phone එකයි PC එකයි එකම Wi-Fi එකේ තියෙන්න ඕන. Mini bot කෙනෙක්ට වෙනස් කරන්න පුළුවන් තමන්ගේ bot එක විතරයි.

## Mini bots

කෙනෙක් main bot ගේ **inbox** එකට ඇවිත් `.connect` ගැහුවම code එකක් එනවා. ඒක WhatsApp → Linked devices එකට දැම්මම එයාගේ number එකත් mini bot කෙනෙක් වෙනවා.

- හදාගන්න පුළුවන් message කරන number එකට විතරයි. Owner වෙන්නේ ඒ කෙනා විතරයි.
- පටන් ගන්නකොට `private`. හැමෝටම දෙන්න `.mode public`.
- අයින් කරන්න `.disconnect`. Main owner ට `.minis`.
- ඔයා ළඟ `auth/minis` එකේ තියෙන්නේ **වෙන අයගේ WhatsApp logins**. ඒ folder එක කාටවත් දෙන්න එපා.

## Environment variables

| නම | විස්තරය |
|---|---|
| `SESSION_ID` | Pair site එකෙන් ගත්ත ID එක |
| `OWNER_NUM` | ඔයාගේ number එක (`94...`). කීපයක් නම් comma එකකින් වෙන් කරන්න |
| `PREFIX` | Default `.` |
| `MODE` | `public`, `private`, `groups`, `inbox` |
| `AUTO_READ_STATUS`, `AUTO_REPLY`, `AUTO_REACT`, `AUTO_STICKER`, `AUTO_VOICE` | `true` / `false` |
| `UI_TYPE` | `poll` (default), `button`, `number` |
| `LOADING` | Loading effect එක. `true` / `false` |
| `PUBLIC_URL` | Optional. Settings page එකේ public address එක, `.web` එකේ පෙන්නන්න |
| `GEMINI_API_KEY` | [Free key](https://aistudio.google.com/apikey). AI commands වලට ඕන |
| `GEMINI_MODEL` | Default `gemini-3.8-flash` |
| `GEMINI_IMAGES_PER_DAY` | `.imagine` එකට දවසකට Gemini photos ගාණ. Default 10, `0` = off. Google එකේ billing on නම් විතරයි වැඩ (photo එකකට $0.034 විතර), නැත්නම් free service එකෙන් හැදෙනවා |
| `GEMINI_IMAGE_MODEL` | Default `gemini-nano-banana-2.1` |
| `GEMINI_FALLBACKS` | ප්‍රධාන model එක busy / හෙමින් නම් පාවිච්චි කරන ඒවා. Default `gemini-3.5-flash-lite,gemini-3.6-flash` |
| `POLLINATIONS_API_KEY` | Optional. `imagine` එකට |
| `OMDB_API_KEY` | Optional. `movie` එකට ([free](https://www.omdbapi.com/apikey.aspx)) |
| `YTDLP_COOKIES` | Optional. YouTube block වුණොත් cookies file එකේ path එක |
| `MAX_FILE_MB` | Default 60 |
| `MAX_MOVIE_MB` | `.freemovie` film එකක උපරිම size එක. Default 1000 |
| `MAX_MINI_BOTS` | Default 5, `0` = off |

## Host කරන්න

**VPS + panel (හොඳම):** එක command එකකින් Pterodactyl panel එකයි bot එකයි දානවා. විස්තර: [panel/README.md](panel/README.md)

**Android phone (Termux):** card එකක් ඕන නෑ, YouTube block වෙන්නෙත් අඩුයි. [F-Droid එකෙන් Termux](https://f-droid.org/packages/com.termux/) දාලා:

```bash
pkg install -y git && git clone https://github.com/aroshsamuditha/ONYX-MD-V2 && cd ONYX-MD-V2 && bash termux.sh
```

Phone එක charge එකේ තියලා, Termux එකේ battery optimization off කරන්න. `logo` command එක Termux එකේ නෑ.

**Docker (VPS / Northflank):** `Dockerfile` එක තියෙනවා. VPS එකක නම් `docker compose up -d`.

**Render:** `render.yaml` එක තියෙනවා. Free plan එක විනාඩි 15ක් traffic නැත්නම් sleep වෙනවා, ඒ වෙලාවට bot එක offline. Restart වෙද්දී group settings, warnings, reminders මැකෙනවා.

එකම `SESSION_ID` එකෙන් තැන් දෙකක run කරන්න එපා.

## අලුත් command එකක් හදන්න

`plugins/` එකේ file එකක් හදන්න:

```js
import { cmd } from '../lib/commands.js';

cmd({ name: 'hello', category: 'tools', desc: 'Hello කියන්න' }, (c) => c.reply(`Hello ${c.name}!`));
```

Buttons එක්ක:

```js
import { askButtons } from '../lib/buttons.js';

cmd({ name: 'colour', category: 'tools', desc: 'පාටක් තෝරන්න' }, (c) => askButtons(c, {
  body: 'පාටක් තෝරන්න',
  choices: [
    { text: 'රතු', run: (x) => x.reply('❤️') },
    { text: 'නිල්', run: (x) => x.reply('💙') },
  ],
}));
```

Test කරන්න `npm test`.

## දැනගන්න

මේක WhatsApp එකේ official API එකක් නෙවෙයි. Spam යැව්වොත් number එක ban වෙන්න පුළුවන්, ඒ නිසා වෙනම number එකක් පාවිච්චි කරන එක හොඳයි. Download කරන දේවල් වල අයිතිය ඒවා හදපු අයට.
