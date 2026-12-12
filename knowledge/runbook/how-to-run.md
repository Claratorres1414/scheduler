# How to run

Prerequisites: Node 22, pnpm (pinned `pnpm@10.11.1`; `corepack enable` installs it), Docker with Compose.

## Build

```bash
pnpm build                # all apps
pnpm --filter api build   # prisma generate && nest build
pnpm --filter web build   # tsc -b && vite build
```

## Run locally

Everything in Docker (api applies migrations and the idempotent seed on start; data persists in volume `api-data`):

```bash
docker compose up --build
```

| What    | URL                                     |
| ------- | --------------------------------------- |
| App     | http://localhost:8080                   |
| Swagger | http://localhost:3001/api/docs          |
| Grafana | http://localhost:3000 (anonymous admin) |

Dev mode with hot reload (only the observability stack in Docker):

```bash
docker compose up lgtm
pnpm install
pnpm --filter api db:migrate
pnpm --filter api db:seed
pnpm dev
```

`pnpm dev` runs the API in watch mode with instrumentation (`--require ./dist/instrumentation.js`) and Vite on http://localhost:5173, which proxies `/api` to :3001. Without `DATABASE_URL` the API uses `apps/api/dev.db`.

API container start sequence: `prisma migrate deploy && prisma db seed && node --require ./dist/instrumentation.js dist/main.js`.

## Lint / format

```bash
pnpm lint      # oxlint in each app (api: --type-aware src/ prisma/)
pnpm format    # prettier --write .
```

## Test

No automated tests yet (deferred per `docs/spec.md`).

## Deploy

No deploy target and no CI pipeline: the project runs only locally via Docker Compose (confirmed by owner).

## Observability lookup (Grafana)

- Dashboard: Dashboards → Scheduler → Scheduler API.
- Traces: Explore → Tempo, `service.name = scheduler-api`; paste an error response's `traceId`.
- Logs: Explore → Loki, `{service_name="scheduler-api"}`; errors only: `{service_name="scheduler-api"} | severity_text="error"`.
- Metrics: Explore → Prometheus, `reservations_*_total`, `http_server_request_duration_seconds`.
