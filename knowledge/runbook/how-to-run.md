# How to run

Prerequisites: Node 22, pnpm (pinned `pnpm@10.11.1`; `corepack enable pnpm` installs it), Docker with Compose. Or none of these, using GitHub Codespaces.

## Build

```bash
pnpm build                # all apps
pnpm --filter api build   # prisma generate && nest build
pnpm --filter web build   # tsc -b && vite build
```

## Run locally

Two supported paths; the README (Portuguese, for students) recommends Codespaces for class.

**GitHub Codespaces.** `.devcontainer/devcontainer.json` uses `mcr.microsoft.com/devcontainers/javascript-node:22` with docker-in-docker and the Claude Code feature, on a 2-core / 8 GB machine. `on-create.sh` (also runs in prebuilds) pins pnpm to `packageManager`, runs `pnpm install --frozen-lockfile`, `pnpm db:setup`, and pulls the lgtm image. `post-start.sh` writes `GRAFANA_ROOT_URL` (the forwarded `*-3000.app.github.dev` URL) to the gitignored `.env` and runs `docker compose up -d lgtm`. The student then runs `pnpm dev`; ports 5173 (app), 3001 (API) and 3000 (Grafana) are forwarded. Vite allows `.app.github.dev` hosts (`server.allowedHosts`).

**Own machine** (dev mode with hot reload; only the observability stack in Docker):

```bash
corepack enable pnpm
pnpm install
pnpm db:setup              # prisma generate + migrate deploy + idempotent seed
docker compose up -d lgtm
pnpm dev
```

`pnpm dev` runs the API in watch mode with instrumentation (`--require ./dist/instrumentation.js`) and Vite on http://localhost:5173, which proxies `/api` to :3001. Without `DATABASE_URL` the API uses `apps/api/dev.db`.

**Diagnostics.** `pnpm run doctor` (or `node scripts/doctor.mjs`; plain `pnpm doctor` is pnpm's built-in) checks Node >= 22, pnpm version, installed dependencies, database (migrations applied, seeded, better-sqlite3 loads), Docker and `docker compose`, Grafana health and OTLP port 4318, and whether ports 3001/5173 are free or serving this app. It prints a fix per failure and exits 1 on any failure. Agent instructions for setup are in `CLAUDE.md`.

**Everything in Docker** (no hot reload; api applies migrations and the idempotent seed on start; data persists in volume `api-data`):

```bash
docker compose up --build
```

| What    | URL                                     |
| ------- | --------------------------------------- |
| App     | http://localhost:8080                   |
| Swagger | http://localhost:3001/api/docs          |
| Grafana | http://localhost:3000 (anonymous admin) |

API container start sequence: `prisma migrate deploy && prisma db seed && node --require ./dist/instrumentation.js dist/main.js`.

Grafana's `GF_SERVER_ROOT_URL` comes from `GRAFANA_ROOT_URL` (default `http://localhost:3000/`).

`pnpm-workspace.yaml` declares `typescript` as a peer of `@nestjs/swagger`: its CLI plugin loads TypeScript undeclared, and without the peer pnpm resolved the hoisted TypeScript 7 from `apps/web` (no JS API), breaking `nest start --watch`.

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

- Dashboard: Dashboards → Scheduler → Scheduler API. Reservation and error panels show cumulative counters (`sum(x_total) or vector(0)`), not `rate`/`increase`: a counter's first increment creates the series, so `increase` reads 0 for the first conflict or cancel of a class. They reset when the API restarts. After editing `infra/grafana/dashboards/*.json`, run `docker compose restart lgtm`; the running container does not pick up the edit.
- Traces: Explore → Tempo, TraceQL `{resource.service.name="scheduler-api"}`; paste an error response's `traceId` in the Trace ID tab.
- Logs: Explore → Loki, `{service_name="scheduler-api"}`; warnings and errors: `{service_name="scheduler-api"} | severity_text=~"warn|error"` (reservation conflicts log at `warn`). The API names itself `scheduler-api` by default (`instrumentation.ts`), so this also works under `pnpm dev`.
- Metrics: Explore → Prometheus, `reservations_*_total`, `http_server_request_duration_seconds_count` (histogram: `_bucket`/`_sum` for latency).
