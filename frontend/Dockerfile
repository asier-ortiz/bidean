# syntax=docker/dockerfile:1

# Build: the localised, server-rendered app for es, eu and en.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# Runtime: the server bundle carries its own dependencies, so no node_modules.
FROM node:24-alpine
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /app/dist/bidean ./dist/bidean
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
    CMD ["wget", "-q", "--spider", "http://127.0.0.1:4000/healthz"]
CMD ["node", "dist/bidean/server/server.mjs"]
