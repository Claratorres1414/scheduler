# Scheduler

Reserva de salas e equipamentos. É o projeto base do curso de Software Factory: a aplicação é simples e funcional, e a API sai instrumentada com OpenTelemetry, com traces, logs e métricas no Grafana.

- `apps/api`: NestJS, Prisma e SQLite, porta 3001.
- `apps/web`: Vite e React, servido pelo nginx na porta 8080.
- `lgtm`: imagem `grafana/otel-lgtm` com Grafana, Loki, Tempo, Prometheus e um OpenTelemetry Collector.

A especificação completa está em [`docs/spec.md`](docs/spec.md) e os próximos passos em [`docs/backlog.md`](docs/backlog.md).

## Pré-requisitos

- Node 22
- pnpm (a versão está fixada em `package.json`; `corepack enable` instala a certa)
- Docker com Docker Compose

## Subir tudo com Docker

```bash
docker compose up --build
```

A API aplica as migrations e popula o banco na primeira subida. O seed só roda com o banco vazio, então reiniciar não duplica dados. O banco fica no volume `api-data`.

| O quê          | URL                                               |
| -------------- | ------------------------------------------------- |
| Aplicação      | http://localhost:8080                             |
| Swagger da API | http://localhost:3001/api/docs                    |
| Grafana        | http://localhost:3000 (acesso anônimo como admin) |

Não há login. O seletor no topo da tela escolhe o usuário, e cada chamada envia o header `X-User-Id`.

## Desenvolvimento local

```bash
docker compose up lgtm
```

```bash
pnpm install
```

```bash
pnpm --filter api db:migrate
```

```bash
pnpm --filter api db:seed
```

```bash
pnpm dev
```

`pnpm dev` sobe a API em modo watch, já com a instrumentação, e o Vite em http://localhost:5173, que repassa `/api` para a porta 3001. Sem `DATABASE_URL`, a API usa `apps/api/dev.db`.

Outros scripts na raiz: `pnpm build`, `pnpm lint` e `pnpm format`.

## Observabilidade no Grafana

A API exporta tudo por OTLP HTTP para o `lgtm`, com o nome de serviço `scheduler-api`.

**Dashboard.** Em Dashboards → Scheduler → Scheduler API: requisições por rota, taxa de erros 4xx e 5xx, latência p95 por rota, reservas criadas, conflitos e cancelamentos, e os logs de erro recentes.

**Traces (Tempo).** Em Explore, escolha a fonte Tempo e busque por `service.name = scheduler-api`. Cada requisição tem spans HTTP, Express, Nest e Prisma. Os spans do Nest carregam `user.id`, `resource.id` e `reservation.id`. Toda resposta de erro traz um `traceId`: cole esse valor na busca do Tempo para abrir o trace da requisição.

**Logs (Loki).** Em Explore, escolha a fonte Loki e use `{service_name="scheduler-api"}`. Cada log traz `trace_id` e `span_id`; abra os detalhes do log e busque esse `trace_id` no Tempo para ver a requisição inteira. Há um log por requisição (método, rota, status, `duration_ms`, `user.id`) e logs de domínio para reserva criada, conflito e reserva cancelada. Para ver só os erros: `{service_name="scheduler-api"} | severity_text="error"`.

**Métricas (Prometheus).** Em Explore, escolha a fonte Prometheus. As métricas de negócio são `reservations_created_total`, `reservations_conflicts_total` e `reservations_cancelled_total`, com o rótulo `resource_type`. As métricas HTTP vêm de `http_server_request_duration_seconds`, com os rótulos `http_route`, `http_request_method` e `http_response_status_code`.
