#!/bin/bash

# ==========================================
# robot_web 离线 Docker 一键部署脚本 (支持多架构智能识别与纯 Docker 降级)
# ==========================================

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
CYAN='\033[0;36m'
NC='\033[0m' # 无颜色

echo -e "${GREEN}=== 启动 robot_web 离线 Docker 部署流程 ===${NC}\n"

# 1. 检查 Docker 是否安装
if ! [ -x "$(command -v docker)" ]; then
  echo -e "${RED}错误: 未检测到 Docker，请先安装 Docker。${NC}" >&2
  exit 1
fi

# 2. 检测 Docker Compose 工具 (若未安装则自动降级使用纯 Docker 命令行部署)
COMPOSE_CMD=""
if [ -x "$(command -v docker-compose)" ]; then
  COMPOSE_CMD="docker-compose"
elif docker compose version >/dev/null 2>&1; then
  COMPOSE_CMD="docker compose"
else
  echo -e "${YELLOW}提示: 未检测到 docker-compose，将自动使用标准 Docker 引擎完成无缝部署。${NC}"
fi

# 3. 自动检测 CPU 架构并寻找对应离线镜像
SYS_ARCH=$(uname -m)
DETECTED_TYPE="x86_64"

case "$SYS_ARCH" in
  x86_64|amd64)
    DETECTED_TYPE="x86_64"
    PREFERRED_TAR="robot-web-x86_64.tar"
    ;;
  aarch64|arm64|armv8*)
    DETECTED_TYPE="arm64"
    PREFERRED_TAR="robot-web-arm64.tar"
    ;;
  *)
    DETECTED_TYPE="x86_64"
    PREFERRED_TAR="robot-web-x86_64.tar"
    ;;
esac

echo -e "${CYAN}系统的 CPU 架构检测为: ${GREEN}${SYS_ARCH} (${DETECTED_TYPE})${NC}"

# 收集可用镜像列表
AVAILABLE_TARS=()
[ -f "robot-web-x86_64.tar" ] && AVAILABLE_TARS+=("robot-web-x86_64.tar")
[ -f "robot-web-arm64.tar" ] && AVAILABLE_TARS+=("robot-web-arm64.tar")
[ -f "robot-web-offline.tar" ] && AVAILABLE_TARS+=("robot-web-offline.tar")
[ -f "robot-web-image.tar" ] && AVAILABLE_TARS+=("robot-web-image.tar")

# 兼容子目录查找
[ -f "deploy/robot-web-x86_64.tar" ] && AVAILABLE_TARS+=("deploy/robot-web-x86_64.tar")
[ -f "deploy/robot-web-arm64.tar" ] && AVAILABLE_TARS+=("deploy/robot-web-arm64.tar")
[ -f "deploy/robot-web-offline.tar" ] && AVAILABLE_TARS+=("deploy/robot-web-offline.tar")

if [ ${#AVAILABLE_TARS[@]} -eq 0 ]; then
  echo -e "${RED}错误: 未检测到任何离线镜像文件 (.tar)！${NC}"
  echo "请确保已将离线镜像包（如 robot-web-x86_64.tar 或 robot-web-arm64.tar）放置在当前目录下。"
  exit 1
fi

# 匹配默认使用的镜像
CHOSEN_TAR=""
for tar_file in "${AVAILABLE_TARS[@]}"; do
  if [[ "$tar_file" == *"$PREFERRED_TAR"* ]]; then
    CHOSEN_TAR="$tar_file"
    break
  fi
done

# 如果没有精确匹配到架构专属文件，则默认选第一个文件
if [ -z "$CHOSEN_TAR" ]; then
  CHOSEN_TAR="${AVAILABLE_TARS[0]}"
fi

echo -e "\n${YELLOW}请选择要加载的离线镜像版本:${NC}"
INDEX=1
DEFAULT_INDEX=1
for tar_file in "${AVAILABLE_TARS[@]}"; do
  EXTRA_TIPS=""
  if [ "$tar_file" == "$CHOSEN_TAR" ]; then
    EXTRA_TIPS=" ${GREEN}(推荐: 匹配当前系统架构 ${SYS_ARCH})${NC}"
    DEFAULT_INDEX=$INDEX
  fi
  echo -e "  $INDEX) $tar_file $EXTRA_TIPS"
  INDEX=$((INDEX + 1))
done

read -p "请输入序号 [1-$((INDEX-1))] (回车默认: $DEFAULT_INDEX): " user_choice
user_choice=${user_choice:-$DEFAULT_INDEX}

if ! [[ "$user_choice" =~ ^[1-9][0-9]*$ ]] || (( user_choice > ${#AVAILABLE_TARS[@]} )); then
  echo "镜像序号无效" >&2
  exit 1
fi
OFFLINE_TAR="${AVAILABLE_TARS[$((user_choice-1))]}"

if [ -z "$OFFLINE_TAR" ]; then
  echo -e "${RED}选择无效，使用默认推荐镜像: $CHOSEN_TAR${NC}"
  OFFLINE_TAR="$CHOSEN_TAR"
fi

# 4. 载入离线镜像包
echo -e "\n${YELLOW}正在载入离线 Docker 镜像包 ($OFFLINE_TAR)...${NC}"

# 校验 tar 文件完整性（防止文件未传输完成导致缺失末尾的 manifest.json）
if ! tar -tf "$OFFLINE_TAR" >/dev/null 2>&1; then
  echo -e "${RED}错误: 离线镜像包 ($OFFLINE_TAR) 损坏或未传输完整！${NC}"
  echo -e "${YELLOW}请核对服务器上的文件大小与本地是否一致，并重新上传该镜像包。${NC}"
  exit 1
fi

LOAD_OUT=$(docker load -i "$OFFLINE_TAR" 2>&1)
LOAD_RET=$?
echo "$LOAD_OUT"

# 兼容旧版 Docker 引擎：当遇到 OCI blobs 目录结构报错 (blobs/json: no such file or directory) 时自动转换重试
if [ $LOAD_RET -ne 0 ] && echo "$LOAD_OUT" | grep -q "blobs/json"; then
  echo -e "${YELLOW}检测到当前 Docker 版本不支持 OCI blobs 目录结构，正在自动转换为兼容格式...${NC}"
  TMP_TAR_DIR=$(mktemp -d)
  if tar -xf "$OFFLINE_TAR" -C "$TMP_TAR_DIR"; then
    if [ ! -f "$TMP_TAR_DIR/manifest.json" ] && [ -f "$TMP_TAR_DIR/index.json" ] && command -v python3 >/dev/null 2>&1; then
      python3 - "$TMP_TAR_DIR" << 'PYEOF'
import json, os, sys
d = sys.argv[1]
idx = json.load(open(os.path.join(d, 'index.json')))
m_digest = idx['manifests'][0]['digest'].replace('sha256:', '')
m_data = json.load(open(os.path.join(d, 'blobs', 'sha256', m_digest)))
cfg = m_data['config']['digest'].replace('sha256:', '')
layers = [l['digest'].replace('sha256:', '') for l in m_data['layers']]
json.dump([{'Config': cfg, 'RepoTags': ['robot-web:latest'], 'Layers': layers}], open(os.path.join(d, 'manifest.json'), 'w'))
PYEOF
    elif [ -f "$TMP_TAR_DIR/manifest.json" ]; then
      sed -i 's|blobs/sha256/||g' "$TMP_TAR_DIR/manifest.json"
    fi

    if [ -d "$TMP_TAR_DIR/blobs/sha256" ] && [ -f "$TMP_TAR_DIR/manifest.json" ]; then
      for bf in "$TMP_TAR_DIR"/blobs/sha256/*; do
        [ -f "$bf" ] && mv "$bf" "$TMP_TAR_DIR/$(basename "$bf")"
      done
      rm -rf "$TMP_TAR_DIR/blobs" "$TMP_TAR_DIR/index.json" "$TMP_TAR_DIR/oci-layout"
      (cd "$TMP_TAR_DIR" && tar -cf "$TMP_TAR_DIR/compat.tar" manifest.json $(ls | grep -v '^manifest\.json$'))
      docker load -i "$TMP_TAR_DIR/compat.tar"
      LOAD_RET=$?
    fi
  fi
  rm -rf "$TMP_TAR_DIR"
fi

if [ $LOAD_RET -ne 0 ]; then
  echo -e "${RED}错误: 离线镜像导入失败，请检查文件完整性或 Docker 服务运行状态！${NC}"
  exit 1
fi
echo -e "${GREEN}离线镜像载入成功！${NC}\n"

source ./deploy_runtime.sh offline
