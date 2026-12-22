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

# Nothing is baked in here on purpose. SITE_URL, DEMO_MODE and the rest are
# read at request time, so one image serves the public demo and a private
# install alike. A NEXT_PUBLIC_ variable would be inlined at build instead,
# and the person running the image could not override it.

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

# Next bundles server dependencies into its compiled output instead of
# leaving them in node_modules, so the app can use bcryptjs while a plain
# `require("bcryptjs")` from db/seed.js finds nothing. pg survives tracing;
# bcryptjs does not. It has no dependencies of its own, so copying the one
# folder is enough to make the seed scripts runnable in the container.
COPY --from=build --chown=nextjs:nodejs /app/node_modules/bcryptjs ./node_modules/bcryptjs

USER nextjs

# Bind to all interfaces: the Cloudflare tunnel reaches this from another
# container, so 127.0.0.1 would be unreachable.
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
