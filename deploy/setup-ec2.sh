#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(pwd)"
APP_USER="$(id -un)"
NODE_BIN="$(command -v node || true)"
NPM_BIN="$(command -v npm || true)"

if [[ "$(id -u)" -eq 0 ]]; then
  echo "Run this script as your normal EC2 user (for example, ubuntu), not as root. It uses sudo for system changes."
  exit 1
fi
if [[ ! -f "$APP_DIR/package.json" || ! -f "$APP_DIR/server/index.js" ]]; then
  echo "Run this script from the FogWatch project root."
  exit 1
fi
NODE_MAJOR=0
if [[ -n "$NODE_BIN" ]]; then NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"; fi
if [[ -z "$NPM_BIN" ]] || (( NODE_MAJOR < 20 )); then
  echo "Installing Node.js 22 and npm..."
  sudo apt-get update
  sudo apt-get install -y ca-certificates curl
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
  NODE_BIN="$(command -v node)"
  NPM_BIN="$(command -v npm)"
fi

echo "Installing Nginx and building FogWatch..."
sudo apt-get update
sudo apt-get install -y nginx
cd "$APP_DIR"
npm install
npm run build

echo "Installing FogWatch systemd service..."
sudo tee /etc/systemd/system/fogwatch.service >/dev/null <<EOF
[Unit]
Description=FogWatch route and weather API
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$APP_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=PORT=3000
ExecStart=$NODE_BIN $APP_DIR/server/index.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF

echo "Configuring Nginx reverse proxy..."
sudo tee /etc/nginx/sites-available/fogwatch >/dev/null <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    client_max_body_size 32k;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF
sudo ln -sfn /etc/nginx/sites-available/fogwatch /etc/nginx/sites-enabled/fogwatch
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl daemon-reload
sudo systemctl enable --now fogwatch
sudo systemctl enable nginx
sudo systemctl restart nginx

echo "FogWatch is running. Check status with: sudo systemctl status fogwatch nginx"
echo "Local health endpoint: curl http://127.0.0.1/api/health"
