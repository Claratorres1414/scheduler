# Dependencies

## Datastores

| Store  | Type                                                             | Used for                       | Connection (env var)                                                                            |
| ------ | ---------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------- |
| SQLite | Embedded file DB via Prisma 7 + `@prisma/adapter-better-sqlite3` | Users, resources, reservations | `DATABASE_URL` (default `file:./dev.db`; Docker `file:/data/scheduler.db` on volume `api-data`) |

Overlap check and insert run in one `prisma.$transaction`; correctness assumes a single API instance.

## Observability backend

| Target                            | Protocol                                               | Used for                                                | Config                                                                                                        |
| --------------------------------- | ------------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| lgtm (`grafana/otel-lgtm:0.42.0`) | OTLP HTTP/protobuf, port 4318 (4317 gRPC also exposed) | Traces (Tempo), logs (Loki), metrics (Prometheus/Mimir) | `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_PROTOCOL`, `OTEL_SERVICE_NAME`, `OTEL_RESOURCE_ATTRIBUTES` |

Instrumentation bootstrap: `apps/api/src/instrumentation.ts` (OTel `NodeSDK`, auto-instrumentations with outgoing HTTP, fs, dns, net and router disabled, plus `PrismaInstrumentation`), loaded with `node --require ./dist/instrumentation.js`.

## Internal services

- **web → api**: nginx proxies `/api/` to `http://api:3001` (Docker); Vite dev server proxies `/api` to `http://localhost:3001`.

## Not used

No caches, message brokers, consumed events or third-party APIs.
