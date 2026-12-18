# 默认使用华为云 SWR 国内镜像源（amd64），ARM64 构建可通过 --build-arg NODE_IMAGE=... 传入对应架构镜像
ARG NODE_IMAGE=swr.cn-north-4.myhuaweicloud.com/ddn-k8s/docker.io/library/node:20-alpine
FROM ${NODE_IMAGE}

WORKDIR /app
LABEL robot-web.domain-mode="1"

# 拷贝运行代理服务器所需的代码与模块配置（package.json 声明了 "type": "module"，兼容 Node 20.16 等版本）
COPY package.json server.js ./

# 拷贝本地已编译好的前端静态制品文件（dist 目录）
COPY dist ./dist

# 暴露容器内端口
EXPOSE 4173

# 设置默认环境变量
ENV PORT=4173
ENV NODE_ENV=production
ENV BACKEND_URL=http://127.0.0.1:8000

# 启动 Node 生产服务器
CMD ["node", "server.js"]
