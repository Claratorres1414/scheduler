# 05: Prévia da série com `dryRun=true`

**Objetivo:** `POST /reservations?dryRun=true` valida, expande e checa conflitos sem gravar nada, devolvendo 200 com as ocorrências que seriam criadas e as que estão em conflito. É o que a tela da Agenda usa antes de confirmar.

**Depende de:** 04. Pode ser feita em paralelo com 06 e 07.

## Escopo

Entra:
- Query param `dryRun` opcional e booleano (DTO de query com `@IsOptional`, `@IsBoolean` e `@Transform` de `"true"`/`"false"`; `ValidationPipe` já roda com `transform: true`).
- `dryRun=true` com `recurrence`: mesmas validações e mesmas violações (400/404/422) da criação; mesma checagem de conflito; nenhuma escrita (pode rodar fora de transação ou numa transação só de leitura).
- Resposta 200 `ReservationSeriesDto` com `id: null`, `reservations` com as ocorrências livres (sem `id`) e `skipped` com as ocorrências em conflito (`reason: 'CONFLICT'`), **independente de** `skipConflicts`. Nunca 409 por conflito, nem quando todas conflitam.
- `dryRun=true` sem `recurrence` → 400 `ErrorDto` (a prévia só existe para série).
- O status 200 (e não 201) só no `dryRun`: use `@Res({ passthrough: true })` para ajustar o status ou outra forma equivalente.
- Swagger: query `dryRun` documentada; resposta 200 `ReservationSeriesDto` descrita como prévia.

Fica de fora:
- `skipConflicts: true` na criação real (tarefa 06).
- Tela (tarefa 08).

## Arquivos afetados

- `apps/api/src/reservations/reservation.dto.ts`
- `apps/api/src/reservations/reservations.service.ts`
- `apps/api/src/reservations/reservations.controller.ts`
- `apps/api/src/reservations/reservation.mapper.ts` (ocorrência de prévia sem `id`)

## Critérios de aceite

- [ ] Prévia de uma série livre → 200, `id: null`, `reservations` com N itens sem `id`, `skipped: []`; `GET /me/reservations?scope=upcoming` antes e depois tem o mesmo conteúdo.
- [ ] Prévia com uma ocorrência já reservada → 200, essa ocorrência em `skipped` com `reason: "CONFLICT"` e fora de `reservations`, tanto com `skipConflicts: false` quanto `true`.
- [ ] Prévia em que todas conflitam → 200 com `reservations: []`.
- [ ] `POST /reservations?dryRun=true` sem `recurrence` → 400.
- [ ] Prévia com violação de regra (ex.: `START_NOT_IN_PATTERN`) → 400, como na criação.
- [ ] `dryRun=false` ou ausente → comportamento da tarefa 04.
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes

Se a separação entre ocorrências livres e em conflito for função pura (ex.: `partitionByConflict`), cubra-a em `reservation-series.spec.ts`; ela é reutilizada na 06.
