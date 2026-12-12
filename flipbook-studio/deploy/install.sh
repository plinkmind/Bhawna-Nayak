#!/usr/bin/env bash
# One-command setup for Plinkmind Flipbook Studio on a fresh Ubuntu server
# (Oracle Cloud Always Free, or any VPS). Run from the unzipped project folder:
#
#   sudo bash deploy/install.sh flipbooks.plinkmind.world you@plinkmind.world
#
# It installs Docker, opens ports 80/443, adds swap on small machines,
# writes .env and the Caddyfile, and starts the studio with automatic HTTPS.
set -euo pipefail

DOMAIN="${1:-}"; EMAIL="${2:-}"
if [[ -z "$DOMAIN" || -z "$EMAIL" ]]; then
  echo "Usage: sudo bash deploy/install.sh <studio-domain> <your-email>"; exit 1
fi
if [[ $EUID -ne 0 ]]; then echo "Run with sudo."; exit 1; fi
cd "$(dirname "$0")/.."

echo "==> Installing Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

echo "==> Opening ports 80 and 443 in the server firewall"
# Oracle's Ubuntu images block these with iptables by default.
if command -v iptables >/dev/null; then
  for p in 80 443; do
    iptables -C INPUT -p tcp --dport $p -j ACCEPT 2>/dev/null || iptables -I INPUT 5 -p tcp --dport $p -j ACCEPT
  done
  if command -v netfilter-persistent >/dev/null; then netfilter-persistent save || true; fi
fi
if command -v ufw >/dev/null && ufw status | grep -q active; then ufw allow 80/tcp; ufw allow 443/tcp; fi

echo "==> Adding swap if memory is small"
MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if [[ $MEM_MB -lt 2048 && ! -f /swapfile ]]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Writing settings"
if [[ ! -f .env ]]; then
  cp .env.example .env
  sed -i "s#^PUBLIC_URL=.*#PUBLIC_URL=https://${DOMAIN}#" .env
  sed -i "s#^SECRET=.*#SECRET=$(openssl rand -hex 32)#" .env
fi
sed -e "s#admin@plinkmind.world#${EMAIL}#" -e "s#^flipbooks.plinkmind.world {#${DOMAIN} {#" deploy/Caddyfile > deploy/Caddyfile.live
sed -i 's#./deploy/Caddyfile:/etc/caddy/Caddyfile:ro#./deploy/Caddyfile.live:/etc/caddy/Caddyfile:ro#' docker-compose.yml

echo "==> Starting the studio"
docker compose up -d --build

IP=$(curl -fsS https://api.ipify.org || echo "your-server-ip")
cat <<MSG

Done. Next:
  1. In your DNS, add an A record:  ${DOMAIN}  ->  ${IP}
  2. Wait a few minutes, then open https://${DOMAIN} and create the owner account.
  3. Optional: add SMTP settings to .env for email codes, then run: sudo docker compose up -d

Logs:     sudo docker compose logs -f
Update:   copy the new files over, then: sudo docker compose up -d --build
Backup:   sudo docker run --rm -v flipbook-server_flipbook-data:/d -v \$PWD:/b alpine tar czf /b/backup.tgz -C /d .
MSG
