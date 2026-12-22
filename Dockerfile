# syntax=docker/dockerfile:1

ARG NODE_VERSION=22

# ---- dependencies --------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# npm installs only the ccusage native binary for this platform (linux-x64 or
# linux-arm64); it is statically linked, so musl is fine.
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# ---- build ---------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# public/ may be missing from a git checkout (git keeps no empty folders), and
# the runtime stage copies it.
RUN mkdir -p public && npm run build

# ---- runtime -------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS runtime
# tzdata: IANA zones for TZ / CCUSAGE_TIMEZONE.
RUN apk add --no-cache tzdata
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    CCUSAGE_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    DATA_DIR=/data/app \
    XDG_CACHE_HOME=/data/app/cache

# standalone = server.js + traced node_modules (ccusage and its binary included
# through outputFileTracingIncludes); static assets are copied beside it.
COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static

# The container runs as the host user (any uid), so writable paths are 1777.
RUN mkdir -p /data/app .next/cache && chmod 1777 /data/app .next/cache

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server.js"]
