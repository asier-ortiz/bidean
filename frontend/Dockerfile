# syntax=docker/dockerfile:1

# Build: the localised, server-rendered app for es, eu and en.
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# Runtime: the server bundle carries its own dependencies, so no node_modules, and no package
# managers either: npm, corepack and yarn are never run here, and npm's own dependencies are where
# the image's known vulnerabilities were.
FROM node:26-alpine
# The operating system's security fixes as of the build, rather than as of the base image's last
# rebuild, as in the backend's image: the release refuses images with fixable HIGH or CRITICAL
# vulnerabilities, and the base image can ship a BusyBox older than the one Alpine has fixed.
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /app/dist/bidean ./dist/bidean
USER node
EXPOSE 4000
# The release this image is, as in the backend's image: `printenv BIDEAN_VERSION` in the container.
ARG VERSION=dev
ENV BIDEAN_VERSION=${VERSION}
# As the backend's: room for a slow start on a busy server, checked every 5 s meanwhile.
HEALTHCHECK --interval=15s --timeout=5s --start-period=2m --start-interval=5s --retries=5 \
    CMD ["wget", "-q", "--spider", "http://127.0.0.1:4000/healthz"]
CMD ["node", "dist/bidean/server/server.mjs"]
