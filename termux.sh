#!/data/data/com.termux/files/usr/bin/bash
# Android phone එකක bot එක run කරන්න: bash termux.sh
set -e
cd "$(dirname "$0")"
pkg update -y
pkg install -y nodejs-lts ffmpeg python git
pip install -U "yt-dlp[default]"
npm install --omit=optional
[ -f .env ] || { cp env.example .env; echo "දැන් 'nano .env' ගහලා SESSION_ID සහ OWNER_NUM දාලා ආයෙ bash termux.sh ගහන්න."; exit 0; }
termux-wake-lock || true
while true; do node index.js || true; echo "තත්පර 5කින් restart වෙනවා (නවත්තන්න Ctrl+C)"; sleep 5; done
