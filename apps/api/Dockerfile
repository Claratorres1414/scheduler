# Build context is the repo root (the pnpm lockfile lives there).
FROM node:22-alpine AS base
RUN apk add --no-cache openssl && corepack enable
ENV DATABASE_URL=file:/data/scheduler.db \
    CHECKPOINT_DISABLE=1
WORKDIR /app

FROM base AS build
# Fallback toolchain in case better-sqlite3 has no musl prebuild for this Node ABI.
RUN apk add --no-cache python3 make g++
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter api
COPY apps/api/tsconfig.json apps/api/tsconfig.build.json apps/api/nest-cli.json apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma
COPY apps/api/src apps/api/src
RUN pnpm --filter api build

FROM base
ENV NODE_ENV=production \
    PORT=3001 \
    PATH=/app/apps/api/node_modules/.bin:$PATH
COPY --from=build /app /app
WORKDIR /app/apps/api
EXPOSE 3001
CMD ["sh", "-c", "prisma migrate deploy && prisma db seed && exec node --require ./dist/instrumentation.js dist/main.js"]
