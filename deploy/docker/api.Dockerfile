# LingoQuest API: Node 22, production dependencies only, runs as an unprivileged user.
# Stage 1 compiles the SQLite driver; the final image carries no compilers.
# Base images come from our own Aliyun registry (Docker Hub is unreachable from Aliyun mainland).
# Debian packages come over the Aliyun internal network: these files are built on the server only.
ARG REGISTRY=registry.cn-shanghai.aliyuncs.com/ashersu
FROM ${REGISTRY}/node:22-bookworm-slim AS deps
RUN sed -i 's#deb.debian.org#mirrors.cloud.aliyuncs.com#g' /etc/apt/sources.list.d/debian.sources \
 && apt-get update -qq && apt-get install -y -qq --no-install-recommends python3 make g++ >/dev/null \
 && rm -rf /var/lib/apt/lists/*
ENV npm_config_registry=https://registry.npmmirror.com
WORKDIR /app
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund --loglevel=error && npm cache clean --force

FROM ${REGISTRY}/node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY server/ ./
RUN rm -rf tests coverage data node_modules/.cache \
 && groupadd -g 10001 lingoquest && useradd -u 10001 -g 10001 -M -s /usr/sbin/nologin lingoquest
USER 10001:10001
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "index.mjs"]
