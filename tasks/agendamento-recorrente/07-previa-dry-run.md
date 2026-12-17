# 07: Prévia da série com `dryRun=true`

**Objetivo:** `POST /api/reservations?dryRun=true` valida a série e verifica se o recurso está livre em cada data, sem gravar nada, e devolve 200 com as datas livres e as datas em conflito. É o que a Agenda usa antes de salvar a série.

**Depende de:** 06. Pode ser feita em paralelo com 08 e 09.

## Escopo

Entra:
- Query param `dryRun` opcional e booleano (DTO de query com `@IsOptional`, `@IsBoolean` e `@Transform` de `"true"`/`"false"`; o `ValidationPipe` já roda com `transform: true`).
- `dryRun=true` com `recurrence`: mesmas validações e violações (400/404/422) da criação; mesma checagem de conflito (`findConflicts` da 06); nenhuma escrita e **nenhuma métrica** (resposta P2: a prévia só serve de prévia, não registra nada).
- Resposta 200 `ReservationSeriesDto` com `id: null`; `reservations` com as datas livres e `skipped` com as datas em conflito (`reason: 'CONFLICT'`), **independente de** `skipConflicts`. Nunca 409 por conflito, nem quando todas conflitam.
- Formato de cada item de `reservations` na prévia: **só `{ start, end }`** (resposta P1: a prévia serve para saber se o recurso está livre nos dias; `resource` e `user` já estão no nível da série). No Swagger, um tipo próprio (ex.: `SeriesOccurrencePreviewDto`) no lugar de `ReservationDto` quando `id` é `null`.
- `dryRun=true` sem `recurrence` → 400 `ErrorDto` (a prévia só existe para série).
- Status 200 (e não 201) só no `dryRun`, via `@Res({ passthrough: true })` ou equivalente.
- Swagger: query `dryRun` e resposta 200 de prévia.

Fica de fora:
- `skipConflicts: true` na criação (08) e tela (10).

## Arquivos afetados

- `apps/api/src/reservations/reservation.dto.ts`
- `apps/api/src/reservations/reservations.service.ts`
- `apps/api/src/reservations/reservations.controller.ts`
- `apps/api/src/reservations/reservation.mapper.ts`
- `apps/api/src/reservations/reservation-series.ts` e `.spec.ts` (se extrair a partição)
- `apps/api/src/reservations/reservations-series.e2e.spec.ts`

## Critérios de aceite

- [ ] `curl -s -X POST "localhost:3001/api/reservations?dryRun=true" ...` (mesmo corpo da 06, em datas livres) → 200, `id: null`, `reservations` com 6 itens `{ start, end }`, `skipped: []`; `GET /api/me/reservations?scope=upcoming` igual antes e depois.
- [ ] Com uma das datas já reservada → 200, essa data em `skipped` com `reason: "CONFLICT"` e fora de `reservations`, com `skipConflicts` `false` ou `true`.
- [ ] `/api/docs-json` documenta `dryRun` e a resposta 200.
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes (escrever antes, vermelho → verde)

Unitário: partição livres × em conflito (ex.: `partitionByConflict`), reutilizada na 08: nenhuma, algumas e todas em conflito.

Integração:
- Prévia livre → 200 com o formato acima e nenhuma linha nova no banco.
- Prévia com 1 conflito → 200 com 1 em `skipped`, com `skipConflicts` `false` e `true`.
- Prévia com todas em conflito → 200, `reservations: []`.
- `dryRun=true` sem `recurrence` → 400.
- Prévia com violação (`START_NOT_IN_PATTERN`) → 400.
- `dryRun=false` → comportamento da 06.
- Métricas (spies): a prévia, com ou sem conflito, não chama `created.add`, `conflicts.add` nem `series_created.add`.
