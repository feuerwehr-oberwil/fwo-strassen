# The backup API (server/main.ts) for Railway. Build from the repo root:
#   docker build -f server/Dockerfile .
FROM node:26-slim
WORKDIR /app
# Node 26 no longer brings corepack. Same version as "packageManager" in package.json.
RUN npm install -g pnpm@10.18.3
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile --ignore-scripts
COPY server ./server
# progress.db lives on a Railway volume mounted at /data; COMMIT is the git SHA for /health
# (the backup-image workflow passes it as a build arg)
ARG COMMIT=dev
ENV DB_PATH=/data/progress.db NODE_NO_WARNINGS=1 COMMIT=$COMMIT
CMD ["node", "server/main.ts"]
