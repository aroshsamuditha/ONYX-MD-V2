#!/bin/bash
# Runs once in the installer container. The bot's own folder is /mnt/server.
set -e
apt-get update -qq
apt-get install -y -qq git ca-certificates fonts-noto-core fonts-dejavu-core >/dev/null
mkdir -p /mnt/server && cd /mnt/server
git config --global --add safe.directory /mnt/server
REPO="${GIT_REPO:-https://github.com/aroshsamuditha/ONYX-MD-V2}"
# Works in a folder that already holds auth, data or .env: those are not in the repo, so they stay.
[ -d .git ] || git init -q -b main
git remote remove origin 2>/dev/null || true
git remote add origin "$REPO"
git fetch -q --depth 1 origin main
git reset -q --hard origin/main
git branch -q --set-upstream-to=origin/main main
mkdir -p .fonts
find /usr/share/fonts -name 'NotoSansSinhala-*.ttf' -o -name 'NotoSans-*.ttf' -o -name 'NotoSansTamil-*.ttf' -o -name 'DejaVuSans*.ttf' | xargs -I{} cp {} .fonts/
echo "✅ ONYX MD installed"
