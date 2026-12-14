# syntax=docker/dockerfile:1.7
# Multi-stage build. Targets:  build (used to run migrations)  ·  runner (the app, default)

FROM node:22-bookworm-slim AS base
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
# `postinstall` runs `prisma generate`, which only needs the schema.
RUN npm ci

FROM deps AS build
COPY . .
ENV NEXT_OUTPUT=standalone
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN groupadd --system --gid 1001 nodebase && useradd --system --uid 1001 --gid nodebase nodebase
COPY --from=build --chown=nodebase:nodebase /app/.next/standalone ./
COPY --from=build --chown=nodebase:nodebase /app/.next/static ./.next/static
COPY --from=build --chown=nodebase:nodebase /app/public ./public
USER nodebase
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
