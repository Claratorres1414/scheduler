# scheduler — Overview

## What it does

Room and equipment booking app: users browse resources, see a resource's daily agenda in 30-minute slots, book free slots and cancel their own future reservations. It is the base project of a Software Factory course, so the API ships fully instrumented with OpenTelemetry (traces, logs, metrics in Grafana); observability matters but is not the product focus.

## Context (C4 L1)

- **User (browser)** — picks an identity from a user selector (no login) and uses the web UI.
- **scheduler** — this system (web + API + SQLite).
- **lgtm (`grafana/otel-lgtm`)** — observability backend receiving the API's OTLP traces, logs and metrics; Grafana UI for humans.
- No other external systems: the API makes no outbound calls besides OTLP export.

## Containers (C4 L2)

```
Browser ──► web (nginx :8080) ──/api──► api (NestJS :3001) ──► SQLite (volume api-data)
                                              │
                                              └─ OTLP HTTP (traces, logs, metrics)
                                                   ▼
                                       lgtm: Grafana :3000 · OTLP :4317/:4318
```

- **web** (`apps/web`) — Vite + React SPA (React Router, TanStack Query, CSS Modules), built and served by nginx, which proxies `/api/` to the API. UI text is Portuguese.
- **api** (`apps/api`) — NestJS 11 + Prisma 7 over SQLite (`better-sqlite3` adapter). Global prefix `/api`, Swagger at `/api/docs`. Single instance assumed (overlap check relies on one transaction per process).
- **SQLite** — single file DB (`/data/scheduler.db` in Docker, `apps/api/dev.db` locally).
- **lgtm** — Loki, Grafana, Tempo, Prometheus/Mimir and an OTel Collector in one container; a "Scheduler API" dashboard is provisioned from `infra/grafana/`.

Specification: `docs/spec.md`. Backlog: `docs/backlog.md` (first item: resource CRUD).
