# syntax=docker/dockerfile:1

# Loam — multi-stage build producing a small runtime image.
# Relies on `output: "standalone"` in next.config.ts.

# ── deps ──────────────────────────────────────────────────────────────────
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ── build ─────────────────────────────────────────────────────────────────
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Next reads NEXT_PUBLIC_* at build time and inlines them into client code,
# so it has to be present here, not only at runtime.
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL

# The build only renders pages; nothing here touches a real database.
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
RUN npm run build

# ── runtime ───────────────────────────────────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Run unprivileged.
RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nextjs

# standalone emits a minimal server plus only the node_modules it reaches.
# static/ and public/ are not included in it and must be copied alongside.
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static     ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public           ./public

# db/ is not needed to serve, but `npm run setup` is run once against a new
# database, and having it in the image means that can be done with
# `docker compose exec` instead of a separate checkout on the host.
COPY --from=build --chown=nextjs:nodejs /app/db               ./db

USER nextjs

# Bind to all interfaces: the Cloudflare tunnel reaches this from another
# container, so 127.0.0.1 would be unreachable.
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
