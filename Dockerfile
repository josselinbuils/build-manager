# syntax=docker/dockerfile:1

ARG NODE_VERSION=26.14

FROM node:${NODE_VERSION}-slim
# The deployment (github.com/josselinbuils/docker) mounts config.json there
WORKDIR /build-manager
ENV NODE_ENV=production
COPY .pnpmfile.mjs package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Node.js 26 no longer ships Corepack. The version comes from packageManager.
# Lifecycle scripts are skipped: "prepare" runs husky, a dev dependency.
RUN npm install --global "$(node -p "require('./package.json').packageManager")" && \
    pnpm install --frozen-lockfile --prod --ignore-scripts
# Node.js runs the TypeScript sources directly (type stripping)
COPY . .
# Webhook and WebSocket servers
EXPOSE 8090 9001
CMD ["node", "src/server.ts"]
