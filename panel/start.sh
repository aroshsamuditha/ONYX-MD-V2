#!/bin/bash
# The Pterodactyl panel starts the bot with this file (see panel/README.md).
cd "$(dirname "$0")/.." || exit 1

# An empty box in the panel means "not set", so a value in .env still counts.
for name in SESSION_ID OWNER_NUM PREFIX MODE GEMINI_API_KEY DOWNLOAD_API_KEY OMDB_API_KEY MAX_MINI_BOTS MAX_FILE_MB; do
  [ -n "${!name}" ] || unset "$name"
done

if [ "${AUTO_UPDATE:-1}" = 1 ] && [ -d .git ]; then
  echo "🔄 Update check..."
  timeout 60 git pull --ff-only --quiet || echo "⚠️ Update එක ගන්න බැරි වුණා, තියෙන එකෙන් start කරනවා."
fi

lock=$(sha256sum package-lock.json | cut -d' ' -f1)
if [ ! -d node_modules ] || [ "$(cat node_modules/.onyx-lock 2>/dev/null)" != "$lock" ]; then
  echo "📦 Packages install වෙනවා..."
  npm ci --omit=dev --no-audit --no-fund || { echo "❌ npm install fail. Internet එකයි disk එකයි බලන්න."; exit 1; }
  echo "$lock" > node_modules/.onyx-lock
fi
# For .removebg. The bot works without it, so an error here is not fatal.
if [ ! -d node_modules/onnxruntime-node ]; then
  echo "✂️ removebg install වෙනවා..."
  ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm install --no-save --no-audit --no-fund onnxruntime-node@1.31.1 >/dev/null 2>&1 || echo "⚠️ removebg install වුණේ නෑ."
fi

mkdir -p bin tmp data auth
rm -rf tmp/onyx-*
# YouTube changes often, so the downloader is refreshed once a week.
if [ ! -s bin/yt-dlp ] || [ -n "$(find bin/yt-dlp -mtime +7)" ]; then
  curl -fsSL --max-time 90 -o bin/yt-dlp.new https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
    && chmod 755 bin/yt-dlp.new && mv bin/yt-dlp.new bin/yt-dlp || echo "⚠️ yt-dlp update එක ගන්න බැරි වුණා."
fi
fc-cache -f >/dev/null 2>&1

export PATH="$PWD/bin:$PATH" TMPDIR="$PWD/tmp" TZ=Asia/Colombo NODE_ENV=production
export PORT="${SERVER_PORT:-8000}"
[ -n "$PANEL_HOST" ] && export PUBLIC_URL="http://$PANEL_HOST:$PORT"
if [ "${SERVER_MEMORY:-0}" -gt 0 ]; then export NODE_OPTIONS="--max-old-space-size=$((SERVER_MEMORY * 60 / 100))"; fi

if [ -z "$SESSION_ID" ] && [ ! -f auth/creds.json ] && ! grep -qs '^SESSION_ID=.' .env; then
  echo "❌ SESSION_ID නෑ. Panel එකේ Startup tab එකට ගිහින් SESSION_ID එක දාලා ආයෙ Start කරන්න."
  exit 1
fi
exec node index.js
