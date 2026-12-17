# 06: Criar série semanal via API, tudo ou nada

**Objetivo:** `POST /api/reservations` com `recurrence` cria a série e todas as ocorrências numa única transação, ou recusa tudo com 409 listando `conflicts`. Sem `recurrence`, o endpoint continua igual.

**Depende de:** 01, 03, 04, 05.

## Escopo

Entra:
- `RecurrenceDto` em `reservation.dto.ts`, aninhado em `CreateReservationDto` como `recurrence?` com `@IsOptional`, `@ValidateNested` e `@Type(() => RecurrenceDto)`:
  - `daysOfWeek`: `@IsArray`, `@ArrayNotEmpty`, `@ArrayUnique`, `@IsEnum(DayOfWeek, { each: true })`.
  - `interval`: inteiro de 1 a 4, opcional, padrão 1.
  - `until`: `YYYY-MM-DD` com as mesmas validações de `DayQueryDto` (`apps/api/src/resources/resource.dto.ts`).
  - `skipConflicts`: booleano opcional, padrão `false`. **Nesta tarefa, `true` é recusado com 400** (resposta P4); a tarefa 08 remove a recusa.
- `ReservationSeriesDto` (formato da Parte 3, com `skipped` sempre vazio nesta tarefa).
- `ReservationsService`, caminho de série:
  1. `checkNewSeries` (tarefa 04) → `violationError` se houver violação.
  2. Recurso inexistente → 404 `RESOURCE_NOT_FOUND`, como hoje.
  3. Numa **única** `prisma.$transaction`: para cada ocorrência, o mesmo critério de sobreposição de hoje (`status: 'CONFIRMED', startAt: { lt: end }, endAt: { gt: start }`). Com qualquer sobreposição, nada é gravado; senão grava `ReservationSeries` (`daysOfWeek` como `"TUE,THU"`) e as `Reservation` com `seriesId`.
  4. Conflito → 409 com a violação nova de série (resposta P3: mensagem própria) e `conflicts: [{ start, end }]` de **todas** as ocorrências em conflito (tarefa 05). Acrescentar em `VIOLATIONS`, por exemplo, `SERIES_CONFLICT`: 409, `'One or more occurrences overlap a confirmed reservation'` (o texto exato pode ser ajustado no PR; segue o padrão em inglês das outras mensagens). A reserva avulsa continua com `CONFLICT` e a mensagem atual.
- Métricas no padrão de `reservation-metrics.ts`: contador novo `reservations.series_created` (+1 por série); `reservations.created` +N (uma por ocorrência criada); `reservations.conflicts` +1 por ocorrência em conflito no 409. Atributo `resource.type`. Logs e span no padrão do `create` atual, com `series.id`.
- Controller: retorno `ReservationDto | ReservationSeriesDto`. Swagger: 201 como `oneOf` (`@ApiExtraModels` + `getSchemaPath`), 400 citando `SERIES_TOO_LONG` e `START_NOT_IN_PATTERN`, 409 citando `conflicts`.
- Recomendado: extrair a detecção de conflitos como função pura em `reservation-series.ts` (ex.: `findConflicts(occurrences, confirmedRows)`, com o mesmo critério de sobreposição), reutilizada na 07 e na 08.

Fica de fora:
- `dryRun` (07), `skipConflicts: true` (08), cancelamento de série (09) e telas.

## Arquivos afetados

- `apps/api/src/reservations/reservation.dto.ts`
- `apps/api/src/reservations/reservation.mapper.ts` (mapper da série; `daysOfWeek` string ↔ array)
- `apps/api/src/reservations/reservations.service.ts`
- `apps/api/src/reservations/reservations.controller.ts`
- `apps/api/src/telemetry/reservation-metrics.ts`
- `apps/api/src/reservations/reservation-series.ts` e `.spec.ts` (`findConflicts`)
- `apps/api/src/reservations/reservations-series.e2e.spec.ts` (novo)

## Critérios de aceite

Com `pnpm dev`, `U` = id de um usuário do seed (`curl -s localhost:3001/api/users`), `R` = id de um recurso (`curl -s localhost:3001/api/resources`), datas futuras e livres conferidas antes:

- [ ] Série criada:
  ```bash
  curl -s -X POST localhost:3001/api/reservations -H "X-User-Id: $U" -H 'Content-Type: application/json' \
    -d '{"resourceId":"'$R'","start":"2027-02-02T14:00:00-03:00","end":"2027-02-02T15:00:00-03:00","recurrence":{"daysOfWeek":["TUE","THU"],"until":"2027-02-18"}}'
  ```
  → 201, `id` preenchido, `daysOfWeek: ["TUE","THU"]`, `interval: 1`, `until: "2027-02-18"`, 6 `reservations` às 14:00 de SP com o mesmo `seriesId`, `skipped: []`.
- [ ] A mesma chamada de novo → 409 com a mensagem de `SERIES_CONFLICT` e `conflicts` listando as 6; nada novo gravado.
- [ ] Série com uma única ocorrência em conflito → 409 com `conflicts` de 1 item e nenhuma reserva gravada.
- [ ] `skipConflicts: true` → 400.
- [ ] `/api/docs-json`: 201 com `oneOf`; `RecurrenceDto` documentado.
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes (escrever antes, vermelho → verde)

Unitários (`reservation-series.spec.ts`): `findConflicts` com sobreposição parcial (conta), reserva que só encosta (não conta) e reserva `CANCELLED` (não conta).

Integração (`reservations-series.e2e.spec.ts`):
- Série livre → 201 com o formato acima; linhas gravadas com `seriesId`.
- Série com 1 conflito → 409 com a mensagem de `SERIES_CONFLICT` e `conflicts` de 1 item; `ReservationSeries` e `Reservation` sem linhas novas.
- Reserva avulsa em conflito continua com a mensagem de `CONFLICT` (`Resource already booked for this time range`).
- Série de `EQUIPMENT` → 201.
- Corpo inválido → 400: `daysOfWeek: []`, `["TUE","TUE"]`, `["XYZ"]`, `interval: 0` e `5`, `until: "30/03/2027"`, `skipConflicts: true`.
- Violações → 400 `START_NOT_IN_PATTERN`, 400 `SERIES_TOO_LONG`, 400 `INVALID_RANGE`, 422 `IN_THE_PAST`, 404 recurso inexistente.
- Sem `recurrence` → igual aos testes de caracterização da 01.
- Métricas (spies): série de 6 → `created.add` com 6 no total e `series_created.add(1)`; 409 com 6 conflitos → `conflicts.add` com 6 no total.
