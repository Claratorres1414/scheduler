FROM node:22-alpine AS build
# Only needed behind a TLS-intercepting proxy (corporate network): trusts any CA placed in
# infra/certs/*.crt (gitignored). On other machines that folder has no .crt and this does nothing.
COPY infra/certs/ /usr/local/share/ca-certificates/
RUN cat /usr/local/share/ca-certificates/*.crt >> /etc/ssl/certs/ca-certificates.crt 2>/dev/null || true
ENV NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter web
COPY apps/web/index.html apps/web/vite.config.ts apps/web/tsconfig*.json apps/web/
COPY apps/web/public apps/web/public
COPY apps/web/src apps/web/src
RUN pnpm --filter web build

FROM nginx:alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
