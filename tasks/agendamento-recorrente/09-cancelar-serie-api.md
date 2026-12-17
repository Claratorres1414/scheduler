# 09: Cancelar série via API (inteira ou a partir de uma data)

**Objetivo:** `POST /api/reservations/series/:id/cancel[?from=YYYY-MM-DD]` cancela, pelo dono, todas as ocorrências futuras `CONFIRMED` da série, ou só as que começam numa data local `>= from`.

**Depende de:** 06. Pode ser feita em paralelo com 07 e 08.

## Escopo

Entra:
- Rota `POST /reservations/series/:id/cancel` com `@HttpCode(200)`, `ParseUUIDPipe` no `id` e query `from` opcional validada como `YYYY-MM-DD` (mesmas regras do `DayQueryDto`), sem colidir com `POST /reservations/:id/cancel`.
- Service, numa `$transaction`:
  - Série inexistente → 404 `SERIES_NOT_FOUND`; série de outro usuário → 403 `NOT_OWNER`.
  - Canceláveis: ocorrências `CONFIRMED` com `startAt > now`; com `from`, só as com `startAt >= início do dia from em SP` (`businessDayRange(from).from`).
  - Marca `status: 'CANCELLED'` e `cancelledAt: now`. Ocorrências que já começaram ou já canceladas não mudam.
  - Nenhuma cancelável → 200 com a série inalterada (idempotente).
- Resposta 200 `ReservationSeriesDto` com **todas** as ocorrências da série em ordem cronológica e `skipped: []`.
- Métricas: `reservations.cancelled` +1 **por ocorrência** cancelada. Log e span com `series.id`.
- Swagger: rota, `from`, respostas 200/400/403/404.
- Função pura `selectCancellable(occurrences, now, from?)` em `reservation-series.ts`.

Fica de fora:
- O `POST /reservations/:id/cancel` atual, que continua igual e já serve para uma ocorrência de série; tela (12).

## Arquivos afetados

- `apps/api/src/reservations/reservations.controller.ts`
- `apps/api/src/reservations/reservations.service.ts`
- `apps/api/src/reservations/reservation.dto.ts` (query `from`)
- `apps/api/src/reservations/reservation-series.ts` e `.spec.ts`
- `apps/api/src/reservations/reservations-series.e2e.spec.ts`

## Critérios de aceite

Com uma série de 6 ocorrências criada pela 06 (`S` = id da série):

- [ ] `curl -s -X POST "localhost:3001/api/reservations/series/$S/cancel?from=2027-02-09" -H "X-User-Id: $U"` → 200; 02/02 e 04/02 seguem `CONFIRMED`, de 09/02 em diante `CANCELLED` com `cancelledAt`.
- [ ] Sem `from` → 200, as restantes ficam `CANCELLED`; a resposta traz as 6.
- [ ] `/api/docs-json` documenta a rota e `from`.
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes (escrever antes, vermelho → verde)

Unitários (`selectCancellable`): sem `from` pega só futuras `CONFIRMED`; com `from` respeita a data local de SP (ocorrência às 08:00 de SP no dia `from` entra; a das 19:00 do dia anterior não); já iniciada e já cancelada ficam de fora.

Integração:
- Com `from` e sem `from`, como nos critérios acima.
- Repetir a chamada → 200, série inalterada.
- Outro usuário → 403; UUID inexistente → 404 `Series not found`; id não UUID → 400; `from=09/02/2027` → 400.
- `POST /api/reservations/<ocorrência>/cancel` → 200 e só ela muda.
- Métricas (spy): `cancelled.add` soma o número de ocorrências canceladas; 0 na chamada idempotente.
