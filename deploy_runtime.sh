#!/usr/bin/env bash
# deploy.sh 和 deploy_offline.sh 共用，均从部署目录运行。
set -e

# 只读取已知字段，不把 .env 当成 Shell 脚本执行。
saved_value() {
  if [[ -f .env ]]; then
    sed -n "s/^$1=//p" .env | tr -d '\r' | tail -1
  fi
}

fail() { echo "错误: $*" >&2; exit 1; }

default_port=$(saved_value HOST_PORT)
default_port=${default_port:-5173}
default_backend=$(saved_value BACKEND_URL)
default_backend=${default_backend:-http://127.0.0.1:8000}
read -rp "FastAPI 地址 (默认 $default_backend): " backend
BACKEND_URL=${backend:-$default_backend}
read -rp "Web 监听端口 (默认 $default_port): " port
HOST_PORT=${port:-$default_port}
[[ "$HOST_PORT" =~ ^[1-9][0-9]{0,4}$ && "$HOST_PORT" -le 65535 ]] || fail "端口无效"
if command -v ss >/dev/null && ss -H -lnt "sport = :$HOST_PORT" | grep -q .; then
  running_port=$(docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' robot-web 2>/dev/null | sed -n 's/^PORT=//p')
  [[ "$running_port" == "$HOST_PORT" && "$(docker inspect --format '{{.State.Running}}' robot-web 2>/dev/null)" == true ]] ||
    fail "端口 $HOST_PORT 已被其他服务占用。请保留旧站点，重新选择空闲端口"
fi
[[ "$BACKEND_URL" =~ ^https?://[a-zA-Z0-9.:-]+/?$ ]] || fail "请填写 http(s)://主机[:端口]"

export HOST_PORT BACKEND_URL
if [[ "$1" == online ]]; then
  if [[ -n "$COMPOSE_CMD" ]]; then
    $COMPOSE_CMD build robot-web
  else
    docker build -t robot-web:latest .
  fi
fi

# 同目录临时文件，保留自定义参数和注释。
tmp_env=$(mktemp .env.XXXXXX)
trap 'rm -f "$tmp_env"' EXIT
if [[ -f .env ]]; then
  sed -E '/^(HOST_PORT|BACKEND_URL)=/d' .env > "$tmp_env"
fi
if [[ -s "$tmp_env" && -n "$(tail -c 1 "$tmp_env")" ]]; then echo >> "$tmp_env"; fi
cat >> "$tmp_env" <<EOF
HOST_PORT=$HOST_PORT
BACKEND_URL=$BACKEND_URL
EOF
mv -f "$tmp_env" .env
trap - EXIT

if [[ -n "$COMPOSE_CMD" ]]; then
  $COMPOSE_CMD up -d --no-build robot-web
else
  docker rm -f robot-web >/dev/null 2>&1 || true
  docker run -d --name robot-web --restart always --network host \
    -e PORT="$HOST_PORT" -e BACKEND_URL \
    -e NODE_ENV=production --log-opt max-size=10m --log-opt max-file=3 robot-web:latest
fi

echo "容器已启动，访问 http://<服务器IP>:$HOST_PORT"
