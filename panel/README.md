# 🖥️ ONYX MD එක VPS එකක, panel එකක් එක්ක

එක command එකකින් [Pterodactyl](https://pterodactyl.io) panel එකයි ONYX MD එකයි ඔයාගේ VPS එකට දානවා.

## ඕන දේවල්
- **KVM VPS** එකක්: Ubuntu 22.04 / 24.04 හෝ Debian 12, RAM අඩුම 2 GB (bots කීපයකට 4 GB)
- Domain එකක්, එහෙමත් නැත්නම් subdomain එකක් (උදා: `panel.example.com`), **A record** එකෙන් VPS එකේ IP එකට. Cloudflare නම් අළු වළාකුළ (DNS only).
- Ports: 80, 443, 8080, 2022, 8100-8130

හිස් VPS එකක දාන්න. වෙන website එකක්, panel එකක් තියෙන VPS එකක නෙවෙයි.

## Install
VPS එකට root විදිහට login වෙලා:
```bash
bash <(curl -fsSL https://raw.githubusercontent.com/aroshsamuditha/ONYX-MD-V2/main/panel/install.sh)
```
Domain එකයි email එකයි අහනවා. අන්තිමට panel link එකයි password එකයි පෙන්නනවා (පස්සේ බලන්න: `cat /root/onyx-panel.txt`). මැදින් නැවතුණොත් හදලා ඒ command එකම ආයෙ run කරන්න.

## Bot එක on කරන්න
1. Panel එකට login වෙලා password එක මාරු කරන්න, 2FA on කරන්න.
2. **ONYX MD → Startup** එකේ `SESSION_ID` සහ `Owner number` දාන්න. `SESSION_ID` එක GitHub එකට දාන්න එපා.
3. **Console → Start**.

## PC එකේ settings සහ mini bots ගේන්න
1. PC එකේ bot එක නවත්තන්න. එකම `SESSION_ID` එක තැන් දෙකක run කරන්න බෑ.
2. PC එකේ bot folder එකේ `auth` සහ `data` folders දෙක එකට zip කරන්න.
3. Panel එකේ **Files** එකට ඒ zip එක upload කරලා **Unarchive** කරන්න, zip එක මකන්න.
4. Start කරන්න.

## තව bots
**Admin → Servers → Create New**. Nest එක `WhatsApp Bots`, egg එක `ONYX MD` හෝ `Node.js Bot`. අනිත් කෙනෙක්ට නම් කලින් **Admin → Users** එකෙන් එයාට account එකක් හදලා owner විදිහට දාන්න.

## Update
Bot එක start වෙන හැම පාරම GitHub එකෙන් අලුත් version එක ගන්නවා. ඒක ඕන නැත්නම් Startup එකේ `Auto update` එක `0` කරන්න.

Files: `install.sh` (VPS එක), `setup.php` (panel එක පුරවනවා), `egg-install.sh` + `start.sh` (bot එක), `build-egg.mjs` (eggs හදනවා).
