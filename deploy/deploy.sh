#!/bin/bash
# 《拾星》一键部署：本地打包 → scp → 远程解压 → 重启服务 → 公网验证
# 用法：在 Git Bash 里执行  bash deploy/deploy.sh
set -e

HOST=159.75.133.71
SSH_USER=ubuntu
REMOTE_DIR=/home/ubuntu/shixing
URL="https://wenpingan.online:37821/"

cd "$(dirname "$0")/.."
TAR=/tmp/shixing.tar.gz
tar czf "$TAR" index.html assets/stargazer.webp assets/icon-180.png -C deploy serve.py

scp -q "$TAR" "$SSH_USER@$HOST:/tmp/shixing.tar.gz"
ssh "$SSH_USER@$HOST" "set -e
  mkdir -p $REMOTE_DIR/assets
  tar xzf /tmp/shixing.tar.gz -C $REMOTE_DIR
  rm -f /tmp/shixing.tar.gz
  sudo systemctl restart shixing
  sleep 1
  systemctl is-active shixing"

echo -n "verify $URL -> HTTP "
curl -sS --noproxy '*' -m 15 -o /dev/null -w '%{http_code}\n' "$URL"
