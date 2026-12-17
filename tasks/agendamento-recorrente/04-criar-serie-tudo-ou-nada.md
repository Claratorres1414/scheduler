# 04: Criar série semanal via API, tudo ou nada

**Objetivo:** `POST /reservations` com `recurrence` cria a série e todas as ocorrências numa única transação, ou recusa tudo com 409 listando `conflicts`. Sem `recurrence`, o endpoint continua igual.

**Depende de:** 01, 02, 03.

## Escopo

Entra:
- `RecurrenceDto` em `reservation.dto.ts`, aninhado em `CreateReservationDto` como `recurrence?` com `@IsOptional`, `@ValidateNested` e `@Type(() => RecurrenceDto)`:
  - `daysOfWeek`: `@IsArray`, `@ArrayNotEmpty`, `@ArrayUnique`, `@IsEnum(DayOfWeek, { each: true })`.
  - `interval`: inteiro de 1 a 4, opcional, padrão 1.
  - `until`: `YYYY-MM-DD` com as mesmas validações de `DayQueryDto` (`apps/api/src/resources/resource.dto.ts`).
  - `skipConflicts`: booleano opcional, padrão `false`. Nesta tarefa o campo é aceito, mas `true` ainda não muda o comportamento (ver 06). Se preferir, rejeite `true` com 400 até a tarefa 06; registre a escolha no PR.
- `ReservationSeriesDto` (formato da Parte 3, com `skipped` sempre vazio nesta tarefa).
- `ReservationsService`: novo caminho para série.
  1. `checkNewSeries` (tarefa 02) → `violationError` se houver violação.
  2. Recurso inexistente → 404 `RESOURCE_NOT_FOUND`, como hoje.
  3. Numa **única** `prisma.$transaction`: para cada ocorrência, o mesmo critério de sobreposição de hoje (`status: 'CONFIRMED', startAt: { lt: end }, endAt: { gt: start }`); se houver alguma sobreposição, nada é gravado; senão grava `ReservationSeries` (`daysOfWeek` como `"TUE,THU"`) e as `Reservation` com `seriesId`.
  4. Conflito → 409 `CONFLICT` com `conflicts: [{ start, end }]` de **todas** as ocorrências em conflito (tarefa 03).
- Métricas, seguindo `reservation-metrics.ts`: contador novo `reservations.series_created` (+1 por série); `reservations.created` +N (uma por ocorrência criada); `reservations.conflicts` +1 por ocorrência em conflito no 409. Atributo `resource.type`, como hoje. Logs e atributos de span no padrão do `create` atual (incluindo `series.id`).
- Controller: o retorno passa a ser `ReservationDto | ReservationSeriesDto`. Swagger: resposta 201 como `oneOf` (`@ApiExtraModels` + `getSchemaPath`), 400 com `SERIES_TOO_LONG` / `START_NOT_IN_PATTERN` na descrição, 409 citando `conflicts`.

Fica de fora:
- `dryRun` (tarefa 05) e `skipConflicts: true` (tarefa 06).
- Cancelamento de série (tarefa 07) e qualquer tela.

## Arquivos afetados

- `apps/api/src/reservations/reservation.dto.ts`
- `apps/api/src/reservations/reservation.mapper.ts` (mapper da série, `daysOfWeek` string ↔ array)
- `apps/api/src/reservations/reservations.service.ts`
- `apps/api/src/reservations/reservations.controller.ts`
- `apps/api/src/telemetry/reservation-metrics.ts`

## Critérios de aceite

Com `pnpm dev`, `U` = id de um usuário do seed, `R` = id de um recurso (`curl -s localhost:3001/resources`), datas futuras e livres conferidas antes:

- [ ] Série criada:
  ```bash
  curl -s -X POST localhost:3001/reservations -H "X-User-Id: $U" -H 'Content-Type: application/json' \
    -d '{"resourceId":"'$R'","start":"2027-02-02T14:00:00-03:00","end":"2027-02-02T15:00:00-03:00","recurrence":{"daysOfWeek":["TUE","THU"],"until":"2027-02-18"}}'
  ```
  → 201, `id` preenchido, `daysOfWeek: ["TUE","THU"]`, `interval: 1`, `until: "2027-02-18"`, 6 `reservations` às 14:00 de SP, todas com o mesmo `seriesId`, e `skipped: []`.
- [ ] Repetir a mesma chamada → 409 com `conflicts` listando as 6 ocorrências; `GET /me/reservations?scope=upcoming` mostra que nada novo foi gravado.
- [ ] Série em que só uma ocorrência conflita → 409 com `conflicts` de 1 item e nenhuma reserva gravada (tudo ou nada).
- [ ] Funciona com recurso `EQUIPMENT` também.
- [ ] Corpo inválido → 400: `daysOfWeek: []`, `["TUE","TUE"]`, `["XYZ"]`, `interval: 5`, `until: "30/03/2027"`.
- [ ] Violações de regra → 400 `START_NOT_IN_PATTERN`, 400 `SERIES_TOO_LONG`, 400 `INVALID_RANGE` (`until` antes de `start`), 422 `IN_THE_PAST`, 404 recurso inexistente.
- [ ] `POST /reservations` sem `recurrence` responde como antes (201 `ReservationDto` com `seriesId: null`; 409 sem `conflicts`).
- [ ] `/api/docs-json`: 201 com `oneOf` `ReservationDto` | `ReservationSeriesDto`; `RecurrenceDto` documentado.
- [ ] Métricas: em `docker compose up -d lgtm` + Grafana (ou nos logs do exportador), após a série de 6: `reservations.created` +6, `reservations.series_created` +1; após o 409: `reservations.conflicts` +6.
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes

Os testes de regra já estão na 02. Se a parte de montar a resposta ou de juntar conflitos for extraída para função pura (recomendado, ex.: `findConflicts(occurrences, confirmedRows)` usando o mesmo critério de sobreposição), cubra-a em `reservation-series.spec.ts`: sobreposição parcial conta, reserva que só encosta não conta, reserva `CANCELLED` não conta.
