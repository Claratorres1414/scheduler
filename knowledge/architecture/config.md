# Configuration

## Environment variables

| Name                          | Type                | Default                                                                        | Required | Used by                             |
| ----------------------------- | ------------------- | ------------------------------------------------------------------------------ | -------- | ----------------------------------- |
| `DATABASE_URL`                | string (SQLite URL) | `file:./dev.db` (code); `file:/data/scheduler.db` (Dockerfile, compose)        | no       | api runtime, Prisma CLI, seed       |
| `PORT`                        | number              | `3001`                                                                         | no       | api `main.ts`                       |
| `OTEL_SERVICE_NAME`           | string              | — (compose: `scheduler-api`)                                                   | no       | OTel NodeSDK                        |
| `OTEL_RESOURCE_ATTRIBUTES`    | string              | — (compose: `deployment.environment=local`)                                    | no       | OTel NodeSDK                        |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | URL                 | OTel default (compose: `http://lgtm:4318`; local dev: `http://localhost:4318`) | no       | OTel exporters                      |
| `OTEL_EXPORTER_OTLP_PROTOCOL` | string              | — (compose: `http/protobuf`)                                                   | no       | OTel exporters                      |
| `NODE_ENV`                    | string              | `production` (api Docker image)                                                | no       | Node/Nest                           |
| `CHECKPOINT_DISABLE`          | flag                | `1` (api Docker image)                                                         | no       | Prisma CLI (disables update checks) |

No secrets. No `.env` file is checked in (`.env` is git-ignored).

## Feature flags

None.

## Config files

- `docker-compose.yml` — services `lgtm`, `api`, `web`, volume `api-data`, ports 3000/4317/4318, 3001, 8080.
- `apps/api/prisma.config.ts` — Prisma schema path, migrations path, seed command (`tsx prisma/seed.ts`), datasource URL.
- `apps/api/nest-cli.json` — Nest build; `@nestjs/swagger` plugin with `introspectComments`.
- `apps/api/src/main.ts` — global prefix `api`, `ValidationPipe({ whitelist, transform })`, Swagger at `api/docs` with `X-User-Id` apiKey scheme.
- `apps/api/src/app.module.ts` — pino request log shape, global `UserGuard` and `AllExceptionsFilter`.
- `apps/web/vite.config.ts` — dev proxy `/api` → `http://localhost:3001`.
- `apps/web/nginx.conf` — listens 8080, SPA fallback to `index.html`, proxy `/api/` → `http://api:3001`.
- `infra/grafana/dashboards.yaml` + `infra/grafana/dashboards/scheduler-api.json` — provisioned "Scheduler API" dashboard in folder "Scheduler".
- `pnpm-workspace.yaml` — workspace `apps/*`; root `package.json` pins `pnpm@10.11.1`, Node `>=22`.
- `.oxlintrc.json` (per app), `.prettierrc` — lint/format.
