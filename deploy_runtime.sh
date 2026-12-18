#!/usr/bin/env bash
# deploy.sh 和 deploy_offline.sh 共用，均从部署目录运行。
set -e

ensure_https_cert() {
  mkdir -p certs
  if [ -f "certs/cert.pem" ] && [ -f "certs/key.pem" ]; then
    echo -e "${GREEN}已检测到现有 HTTPS 证书 (certs/cert.pem)，将直接复用。${NC}\n"
    return 0
  fi

  if ! command -v openssl >/dev/null 2>&1; then
    echo -e "${YELLOW}提示: 未检测到 openssl，跳过自动生成 HTTPS 证书（将以 HTTP 模式启动）。${NC}\n"
    return 0
  fi

  echo -e "${YELLOW}3. 正在自动探测服务器内外网 IP 并生成 HTTPS 证书...${NC}"

  # 自动获取所有本机非回环 IPv4（内网 IP）
  LOCAL_IPS=$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' | grep -v '^127\.' || true)

  # 尝试自动探测公网 IP（最多等待 2 秒，离线环境自动跳过）
  PUBLIC_IP=""
  if command -v curl >/dev/null 2>&1; then
    for url in "https://api.ipify.org" "https://ifconfig.me" "https://ip.sb"; do
      candidate=$(curl -4 -s --connect-timeout 2 --max-time 2 "$url" 2>/dev/null | tr -d '[:space:]')
      if [[ "$candidate" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
        PUBLIC_IP="$candidate"
        break
      fi
    done
  fi

  # 汇总所有地址（去重）：localhost + 127.0.0.1 + 本机内网 IP + 公网 IP + 可选 .env 中的 CERT_HOSTS
  SAN_ENTRIES=("DNS:localhost" "IP:127.0.0.1")
  CN_VALUE="localhost"
  add_san_item() {
    local item="$1"
    [ -z "$item" ] && return
    local entry=""
    if [[ "$item" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
      entry="IP:${item}"
    else
      entry="DNS:${item}"
    fi
    for existing in "${SAN_ENTRIES[@]}"; do
      [ "$existing" = "$entry" ] && return
    done
    SAN_ENTRIES+=("$entry")
    if [ "$CN_VALUE" = "localhost" ]; then
      CN_VALUE="$item"
    fi
  }

  while IFS= read -r ip; do
    add_san_item "$ip"
  done <<< "$LOCAL_IPS"
  add_san_item "$PUBLIC_IP"

  if [ -n "$CERT_HOSTS" ]; then
    IFS=',' read -ra EXTRA_ITEMS <<< "$CERT_HOSTS"
    for raw_item in "${EXTRA_ITEMS[@]}"; do
      add_san_item "$(echo "$raw_item" | xargs)"
    done
  fi

  SAN_LIST=$(IFS=','; echo "${SAN_ENTRIES[*]}")

  TMP_SSL_CONF=$(mktemp)
  cat << SSLEOF > "$TMP_SSL_CONF"
[req]
default_bits = 2048
prompt = no
default_md = sha256
distinguished_name = dn
x509_extensions = v3_ext

[dn]
CN = ${CN_VALUE}

[v3_ext]
subjectAltName = ${SAN_LIST}
SSLEOF

  if openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
    -keyout certs/key.pem -out certs/cert.pem \
    -config "$TMP_SSL_CONF" >/dev/null 2>&1; then
    echo -e "${GREEN}HTTPS 证书自动生成成功! (已绑定: ${SAN_LIST})${NC}\n"
  else
    echo -e "${RED}警告: 自动生成 HTTPS 证书失败，将回退到 HTTP 模式。${NC}\n"
    rm -f certs/cert.pem certs/key.pem
  fi
  rm -f "$TMP_SSL_CONF"
}


# 只读取已知字段，不把 .env 当成 Shell 脚本执行。
saved_value() {
  if [[ -f .env ]]; then
    sed -n "s/^$1=//p" .env | tr -d '\r' | tail -1
  fi
}

fail() { echo "错误: $*" >&2; exit 1; }

old_mode=$(saved_value DEPLOY_MODE)
default_choice=1
[[ "$old_mode" == domain ]] && default_choice=2
echo "1) 独立部署（内网 IP 访问，复用或生成自签证书）"
echo "2) 域名部署（同机 Nginx 提供 HTTPS，容器仅监听 127.0.0.1）"
read -rp "选择部署方式 [1/2] (默认 $default_choice): " choice
case "${choice:-$default_choice}" in
  1) DEPLOY_MODE=standalone; default_port=5173 ;;
  2) DEPLOY_MODE=domain; default_port=5174 ;;
  *) fail "部署方式无效" ;;
esac
if [[ "${old_mode:-standalone}" == "$DEPLOY_MODE" ]]; then
  saved_port=$(saved_value HOST_PORT)
  default_port=${saved_port:-$default_port}
fi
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

LIVEKIT_URL=$(saved_value LIVEKIT_URL)
if [[ "$DEPLOY_MODE" == domain ]]; then
  LIVEKIT_URL=${LIVEKIT_URL:-http://127.0.0.1:7880}
  read -rp "LiveKit 内部地址 (默认 $LIVEKIT_URL): " livekit
  LIVEKIT_URL=${livekit:-$LIVEKIT_URL}
  [[ "$LIVEKIT_URL" =~ ^(https?|wss?)://[a-zA-Z0-9.:-]+/?$ ]] || fail "LiveKit 地址无效"
else
  CERT_HOSTS=${CERT_HOSTS:-$(saved_value CERT_HOSTS)}
  ensure_https_cert
fi

export DEPLOY_MODE HOST_PORT BACKEND_URL LIVEKIT_URL
mkdir -p certs
if [[ "$1" == online ]]; then
  if [[ -n "$COMPOSE_CMD" ]]; then
    $COMPOSE_CMD build robot-web
  else
    docker build -t robot-web:latest .
  fi
fi
if [[ "$DEPLOY_MODE" == domain ]]; then
  label=$(docker image inspect --format '{{ index .Config.Labels "robot-web.domain-mode" }}' robot-web:latest)
  [[ "$label" == 1 ]] || fail "旧版镜像不支持域名部署，请重新打包"
fi

# 同目录临时文件，保留自定义参数和注释。
tmp_env=$(mktemp .env.XXXXXX)
trap 'rm -f "$tmp_env"' EXIT
if [[ -f .env ]]; then
  sed -E '/^(DEPLOY_MODE|HOST_PORT|BACKEND_URL|LIVEKIT_URL)=/d' .env > "$tmp_env"
fi
if [[ -s "$tmp_env" && -n "$(tail -c 1 "$tmp_env")" ]]; then echo >> "$tmp_env"; fi
cat >> "$tmp_env" <<EOF
DEPLOY_MODE=$DEPLOY_MODE
HOST_PORT=$HOST_PORT
BACKEND_URL=$BACKEND_URL
LIVEKIT_URL=$LIVEKIT_URL
EOF
mv -f "$tmp_env" .env
trap - EXIT

if [[ -n "$COMPOSE_CMD" ]]; then
  $COMPOSE_CMD up -d --no-build robot-web
else
  docker rm -f robot-web >/dev/null 2>&1 || true
  docker run -d --name robot-web --restart always --network host \
    -v "$(pwd)/certs:/app/certs:ro" \
    -e PORT="$HOST_PORT" -e BACKEND_URL -e DEPLOY_MODE -e LIVEKIT_URL \
    -e SSL_CERT=/app/certs/cert.pem -e SSL_KEY=/app/certs/key.pem \
    -e NODE_ENV=production --log-opt max-size=10m --log-opt max-file=3 robot-web:latest
fi

if [[ "$DEPLOY_MODE" == domain ]]; then
  for attempt in {1..10}; do
    if docker exec robot-web node -e '
      fetch("http://127.0.0.1:" + process.env.PORT + "/", {signal: AbortSignal.timeout(2000)})
        .then(r => r.text()).then(html => process.exit(html.includes("name=\"robot-domain\"") ? 0 : 1))
        .catch(() => process.exit(1))' 2>/dev/null; then
      echo "容器已就绪。请确认同机 Nginx 已转发到 http://127.0.0.1:$HOST_PORT"
      exit 0
    fi
    sleep 1
  done
  fail "容器未就绪，请检查端口占用和 docker logs robot-web"
fi
scheme=http
[[ -f certs/cert.pem && -f certs/key.pem ]] && scheme=https
echo "容器已启动，访问 $scheme://<服务器IP>:$HOST_PORT"
