#!/bin/bash

# ==========================================
# robot_web 一键 Docker 部署脚本
# ==========================================

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
NC='\033[0m' # 无颜色

echo -e "${GREEN}=== 启动 robot_web Docker 部署流程 ===${NC}\n"

# 检查 Docker 是否安装
if ! [ -x "$(command -v docker)" ]; then
  echo -e "${RED}错误: 未检测到 Docker，请先安装 Docker。${NC}" >&2
  exit 1
fi

# 检查 Docker Compose 工具
COMPOSE_CMD=""
if [ -x "$(command -v docker-compose)" ]; then
  COMPOSE_CMD="docker-compose"
elif docker compose version >/dev/null 2>&1; then
  COMPOSE_CMD="docker compose"
else
  echo -e "${YELLOW}提示: 未检测到 docker-compose，将自动使用标准 Docker 引擎完成构建部署。${NC}"
fi

# 检查 dist 文件夹是否存在
if [ ! -d "dist" ]; then
  echo -e "${RED}错误: 未在当前目录下检测到编译好的 dist/ 文件夹！${NC}"
  echo "请确保您已在本地运行 npm run build 进行了编译，"
  echo "并在打包时包含了生成的 dist 目录。"
  exit 1
fi

source ./deploy_runtime.sh online
