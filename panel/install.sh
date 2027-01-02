#!/bin/bash
# Puts the Pterodactyl panel and the ONYX MD bot on a VPS of your own. Run as root:
#   bash <(curl -fsSL https://raw.githubusercontent.com/aroshsamuditha/ONYX-MD-V2/main/panel/install.sh)
# Steps that are done are skipped, so it is safe to run again after an error.
set -Eeuo pipefail

REPO=https://github.com/aroshsamuditha/ONYX-MD-V2
PANEL_DIR=/var/www/pterodactyl
STATE=/root/.onyx-panel
INFO=/root/onyx-panel.txt
LOG=/var/log/onyx-panel-install.log
export DEBIAN_FRONTEND=noninteractive COMPOSER_ALLOW_SUPERUSER=1 PANEL_DIR

say() { printf '\n\033[1;36m▶ %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31m❌ %s\033[0m\n' "$*" >&2; exit 1; }
exec 3>&2 # the real screen, because each step writes to the log
trap 'printf "\n\033[1;31m❌ මෙතන නැවතුණා (line %s). අන්තිම පේළි:\033[0m\n" "$LINENO" >&3; tail -n 15 "$LOG" >&3 2>/dev/null; echo "ලොකු ලොග් එක: $LOG. හදලා මේ command එකම ආයෙ run කරන්න." >&3' ERR
# Runs a step once; its output goes to the log.
step() { local id=$1 text=$2; shift 2; [ -f "$STATE/$id" ] && return 0; say "$text"; "$@" >>"$LOG" 2>&1; touch "$STATE/$id"; }
secret() { openssl rand -hex "${1:-16}"; }

[ "$(id -u)" = 0 ] || die "root විදිහට run කරන්න (sudo -i)."
. /etc/os-release
case "$ID:$VERSION_ID" in ubuntu:22.04|ubuntu:24.04) PHP=8.3 ;; debian:12) PHP=8.2 ;; *) die "මේ script එක Ubuntu 22.04 / 24.04 හෝ Debian 12 වලට විතරයි. මේකේ තියෙන්නේ $PRETTY_NAME." ;; esac
case "$(systemd-detect-virt || true)" in openvz|lxc*) die "මේ VPS එක OpenVZ/LXC. Panel එකට KVM VPS එකක් ඕන." ;; esac
RAM=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)
[ "$RAM" -ge 1800 ] || die "RAM $RAM MB විතරයි. අඩුම 2 GB ඕන."
mkdir -p "$STATE"; chmod 700 "$STATE"; touch "$LOG"; chmod 600 "$LOG"

if [ ! -f "$STATE/started" ]; then
  [ ! -e "$PANEL_DIR" ] || die "$PANEL_DIR දැනටමත් තියෙනවා. තියෙන panel එකක් උඩින් දාන්නේ නෑ."
  for port in 80 443 8080 2022; do
    busy=$(ss -Hltnp "sport = :$port" | grep -v nginx || true)
    [ -z "$busy" ] || die "Port $port එක වෙන program එකක් පාවිච්චි කරනවා: $busy"
  done
fi

# Domain and e-mail: asked once, then kept.
if [ -f "$STATE/answers" ]; then . "$STATE/answers"; else
  DOMAIN=${1:-}; EMAIL=${2:-}
  [ -n "$DOMAIN" ] || read -rp "Panel එක open වෙන domain එක (උදා: panel.example.com): " DOMAIN </dev/tty
  [ -n "$EMAIL" ] || read -rp "ඔයාගේ email එක (login එකටයි SSL එකටයි): " EMAIL </dev/tty
  DOMAIN=$(echo "$DOMAIN" | tr 'A-Z' 'a-z' | sed -E 's#^https?://##; s#/.*$##')
  [[ "$DOMAIN" =~ ^([a-z0-9-]+\.)+[a-z0-9-]{2,}$ ]] || die "Domain එක වැරදියි: $DOMAIN"
  [[ "$EMAIL" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || die "Email එක වැරදියි: $EMAIL"
fi
# The panel (443) and Wings (8080) share one name, so one DNS record is enough.
BIND_IP=$(ip -4 route get 1.1.1.1 | grep -oP 'src \K\S+')
PUBLIC_IP=$(curl -4fsS --max-time 10 https://api.ipify.org 2>/dev/null || echo "$BIND_IP")
if [ ! -f "$STATE/cert" ]; then
  at=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)
  [ "$at" = "$PUBLIC_IP" ] || die "$DOMAIN තාම මේ server එකට යොමු වෙලා නෑ (දැන්: ${at:-නෑ}). DNS එකේ A record එකක් $PUBLIC_IP එකට දාන්න (Cloudflare නම් අළු වළාකුළ). විනාඩි කීපයකින් ආයෙ run කරන්න."
fi
if [ ! -f "$STATE/answers" ]; then
  umask 077
  printf 'DOMAIN=%s\nEMAIL=%s\nDB_PASS=%s\nADMIN_PASSWORD=%s\n' "$DOMAIN" "$EMAIL" "$(secret)" "Ox1$(secret 8)" >"$STATE/answers"
  umask 022
  . "$STATE/answers"
fi
touch "$STATE/started"

packages() {
  apt-get update
  apt-get install -y software-properties-common curl ca-certificates gnupg openssl
  if [ "$VERSION_ID" = 22.04 ]; then LC_ALL=C.UTF-8 add-apt-repository -y ppa:ondrej/php; apt-get update; fi
  apt-get install -y php$PHP-{common,cli,gd,mysql,mbstring,bcmath,xml,fpm,curl,zip} mariadb-server nginx tar unzip git redis-server cron certbot
  # Without IPv6 on the VPS, nginx's default page stops nginx from starting.
  [ -e /proc/net/if_inet6 ] || sed -i '/listen \[::\]/d' /etc/nginx/sites-available/default
  systemctl enable --now mariadb redis-server nginx "php$PHP-fpm" cron
  command -v composer || { curl -fsSL https://getcomposer.org/installer -o /tmp/composer-setup.php && "php$PHP" /tmp/composer-setup.php --install-dir=/usr/local/bin --filename=composer && rm /tmp/composer-setup.php; }
}
swap() {
  [ "$(swapon --noheadings --show | wc -l)" = 0 ] || return 0
  { fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >>/etc/fstab; } || { rm -f /swapfile; echo "no swap"; }
}
docker_() { command -v docker || curl -fsSL https://get.docker.com | CHANNEL=stable bash; systemctl enable --now docker; }
files() { rm -rf /opt/onyx-panel; git clone -q --depth 1 "$REPO" /opt/onyx-panel; }
panel() {
  mkdir -p "$PANEL_DIR"; cd "$PANEL_DIR"
  curl -fsSL https://github.com/pterodactyl/panel/releases/latest/download/panel.tar.gz | tar -xz
  chmod -R 755 storage/* bootstrap/cache/
  [ -f .env ] || cp .env.example .env
  chmod 640 .env
  composer install --no-dev --optimize-autoloader --no-interaction
  grep -q '^APP_KEY=.' .env || php artisan key:generate --force
}
database() {
  mariadb -u root <<SQL
CREATE USER IF NOT EXISTS 'pterodactyl'@'127.0.0.1';
ALTER USER 'pterodactyl'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
CREATE DATABASE IF NOT EXISTS panel;
GRANT ALL PRIVILEGES ON panel.* TO 'pterodactyl'@'127.0.0.1';
SQL
  cd "$PANEL_DIR"
  put() { if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else echo "$1=$2" >>.env; fi; }
  put APP_ENV production; put APP_DEBUG false; put APP_URL "https://$DOMAIN"; put APP_TIMEZONE Asia/Colombo; put APP_SERVICE_AUTHOR "$EMAIL"
  put DB_HOST 127.0.0.1; put DB_PORT 3306; put DB_DATABASE panel; put DB_USERNAME pterodactyl; put DB_PASSWORD "$DB_PASS"
  put CACHE_DRIVER redis; put SESSION_DRIVER redis; put QUEUE_CONNECTION redis; put REDIS_HOST 127.0.0.1; put REDIS_PASSWORD null; put REDIS_PORT 6379
  put MAIL_MAILER log; put PTERODACTYL_TELEMETRY_ENABLED false
  grep -q '^HASHIDS_SALT=.' .env || put HASHIDS_SALT "$(secret 10)"
  php artisan config:clear
  php artisan migrate --seed --force
  chown -R www-data:www-data "$PANEL_DIR"
  echo "* * * * * www-data php $PANEL_DIR/artisan schedule:run >> /dev/null 2>&1" >/etc/cron.d/pterodactyl
  cat >/etc/systemd/system/pteroq.service <<UNIT
[Unit]
Description=Pterodactyl Queue Worker
After=redis-server.service
StartLimitIntervalSec=180
StartLimitBurst=30

[Service]
User=www-data
Group=www-data
Restart=always
RestartSec=5s
ExecStart=/usr/bin/php $PANEL_DIR/artisan queue:work --queue=high,standard,low --sleep=3 --tries=3

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload; systemctl enable --now pteroq
}
certificate() {
  mkdir -p /var/www/letsencrypt
  cat >/etc/nginx/sites-available/pterodactyl.conf <<NGINX
server {
    listen 80;
    server_name $DOMAIN;
    location /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
    location / { return 301 https://$DOMAIN\$request_uri; }
}
NGINX
  ln -sf ../sites-available/pterodactyl.conf /etc/nginx/sites-enabled/pterodactyl.conf
  if ufw status 2>/dev/null | grep -q '^Status: active'; then for p in 80 443 8080 2022 8100:8130; do ufw allow "$p/tcp"; done; fi
  nginx -t; systemctl reload-or-restart nginx
  certbot certonly --webroot -w /var/www/letsencrypt -d "$DOMAIN" -m "$EMAIL" --agree-tos --no-eff-email --non-interactive --keep-until-expiring
  mkdir -p /etc/letsencrypt/renewal-hooks/deploy
  printf '#!/bin/sh\nsystemctl reload nginx\nsystemctl try-restart wings\n' >/etc/letsencrypt/renewal-hooks/deploy/onyx-panel.sh
  chmod 755 /etc/letsencrypt/renewal-hooks/deploy/onyx-panel.sh
}
website() {
  cat >>/etc/nginx/sites-available/pterodactyl.conf <<NGINX
server {
    listen 443 ssl http2;
    server_name $DOMAIN;
    root $PANEL_DIR/public;
    index index.php;
    access_log /var/log/nginx/pterodactyl.app-access.log;
    error_log /var/log/nginx/pterodactyl.app-error.log error;
    client_max_body_size 100m;
    client_body_timeout 120s;
    sendfile off;
    ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    add_header X-Content-Type-Options nosniff;
    add_header X-Robots-Tag none;
    add_header Content-Security-Policy "frame-ancestors 'self'";
    add_header X-Frame-Options DENY;
    add_header Referrer-Policy same-origin;
    location / { try_files \$uri \$uri/ /index.php?\$query_string; }
    location ~ \.php\$ {
        fastcgi_split_path_info ^(.+\.php)(/.+)\$;
        fastcgi_pass unix:/run/php/php$PHP-fpm.sock;
        fastcgi_index index.php;
        include fastcgi_params;
        fastcgi_param PHP_VALUE "upload_max_filesize = 100M \n post_max_size=100M";
        fastcgi_param SCRIPT_FILENAME \$document_root\$fastcgi_script_name;
        fastcgi_param HTTP_PROXY "";
        fastcgi_intercept_errors off;
        fastcgi_buffer_size 16k;
        fastcgi_buffers 4 16k;
        fastcgi_read_timeout 300;
    }
    location ~ /\.ht { deny all; }
}
NGINX
  nginx -t; systemctl reload-or-restart nginx
}
wings_() {
  mkdir -p /etc/pterodactyl
  local arch; arch=$([ "$(uname -m)" = x86_64 ] && echo amd64 || echo arm64)
  curl -fsSL -o /usr/local/bin/wings "https://github.com/pterodactyl/wings/releases/latest/download/wings_linux_$arch"
  chmod 755 /usr/local/bin/wings
  export ADMIN_EMAIL=$EMAIL ADMIN_PASSWORD NODE_DOMAIN=$DOMAIN BIND_IP
  export NODE_MEMORY=$((RAM - 1000)) NODE_DISK=$(($(df -Pm / | awk 'NR==2{print $4}') - 5000))
  local node; node=$(php /opt/onyx-panel/panel/setup.php node)
  (umask 077; php "$PANEL_DIR/artisan" p:node:configuration "$node" >/etc/pterodactyl/config.yml)
  # Wings wants 172.18.0.0/16. When another Docker network has it, take the next free one.
  local n=18
  if ! docker network inspect pterodactyl_nw >/dev/null 2>&1; then
    for n in $(seq 18 31); do ip -4 route | grep -q "^172\.$n\." || break; done
    # Without IPv6 on the VPS, Wings cannot make this network by itself.
    [ -e /proc/net/if_inet6 ] || docker network create -d bridge --subnet "172.$n.0.0/16" --gateway "172.$n.0.1" -o com.docker.network.bridge.name=pterodactyl0 pterodactyl_nw
  else
    n=$(docker network inspect pterodactyl_nw -f '{{(index .IPAM.Config 0).Gateway}}' | cut -d. -f2)
  fi
  if [ "$n" != 18 ]; then printf 'docker:\n  network:\n    interface: 172.%s.0.1\n    interfaces:\n      v4:\n        subnet: 172.%s.0.0/16\n        gateway: 172.%s.0.1\n' "$n" "$n" "$n" >>/etc/pterodactyl/config.yml; fi
  cat >/etc/systemd/system/wings.service <<UNIT
[Unit]
Description=Pterodactyl Wings Daemon
After=docker.service
Requires=docker.service
PartOf=docker.service
StartLimitIntervalSec=180
StartLimitBurst=30

[Service]
User=root
WorkingDirectory=/etc/pterodactyl
LimitNOFILE=4096
PIDFile=/var/run/wings/daemon.pid
ExecStart=/usr/local/bin/wings
Restart=on-failure
RestartSec=5s

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload; systemctl reset-failed wings || true; systemctl enable wings; systemctl restart wings
  for _ in $(seq 60); do ss -Hltn 'sport = :8080' | grep -q . && break; sleep 2; done
  ss -Hltn 'sport = :8080' | grep -q . || { journalctl -u wings -n 12 --no-pager; return 1; }
  chown -R www-data:www-data "$PANEL_DIR/storage" "$PANEL_DIR/bootstrap/cache"
}
bot() {
  export NODE_DOMAIN=$DOMAIN
  local free=$((RAM - 1000)) disk=$(($(df -Pm / | awk 'NR==2{print $4}') - 5000))
  export BOT_MEMORY=$((free > 1536 ? 1536 : free)) BOT_DISK=$((disk / 2 > 10240 ? 10240 : disk / 2))
  php /opt/onyx-panel/panel/setup.php server >"$STATE/server-id"
  chown -R www-data:www-data "$PANEL_DIR/storage" "$PANEL_DIR/bootstrap/cache"
}

step packages "1/8 Programs install කරනවා (විනාඩි කීපයක් යයි)" packages
step swap "2/8 Swap" swap
step docker "3/8 Docker" docker_
step files "4/8 Files" files
step panel "5/8 Panel එක" panel
step database "    Database" database
step cert "6/8 SSL" certificate
step website "    Website" website
step wings "7/8 Wings" wings_
step bot "8/8 ONYX MD server එක" bot

(umask 077; cat >"$INFO" <<TXT
Panel:     https://$DOMAIN
Username:  admin
Email:     $EMAIL
Password:  $ADMIN_PASSWORD   (login වෙලා මේක මාරු කරන්න)
Bot:       https://$DOMAIN/server/$(cat "$STATE/server-id")
TXT
)
say "✅ ඉවරයි!"
cat "$INFO"
cat <<TXT

ඊළඟට:
 1. උඩ link එකෙන් login වෙලා password එක මාරු කරන්න, 2FA on කරන්න.
 2. PC එකේ bot එක නවත්තන්න.
 3. ONYX MD → Startup → SESSION_ID සහ Owner number දාන්න.
 4. Console → Start.
මේ විස්තර ආයෙ බලන්න: cat $INFO
TXT
