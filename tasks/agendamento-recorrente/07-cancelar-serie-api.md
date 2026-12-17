# 07: Cancelar série via API (inteira ou "desta data em diante")

**Objetivo:** `POST /reservations/series/:id/cancel[?from=YYYY-MM-DD]` cancela, pelo dono, todas as ocorrências futuras `CONFIRMED` da série, ou só as que começam numa data local `>= from`.

**Depende de:** 04 (precisa de séries gravadas e do `ReservationSeriesDto`). Pode ser feita em paralelo com 05 e 06.

## Escopo

Entra:
- Rota `POST /reservations/series/:id/cancel` com `@HttpCode(200)`, `ParseUUIDPipe` no `id` e query `from` opcional validada como `YYYY-MM-DD` (mesmas regras do `DayQueryDto`). Declarar a rota de modo que não colida com `POST /reservations/:id/cancel`.
- Service, numa `$transaction`:
  - Série inexistente → 404 `SERIES_NOT_FOUND`.
  - Série de outro usuário → 403 `NOT_OWNER`.
  - Canceláveis: ocorrências `CONFIRMED` com `startAt > now`; com `from`, só as com `startAt >= início do dia from em SP` (use `businessDayRange(from).from` de `reservation-rules.ts`).
  - Marca `status: 'CANCELLED'` e `cancelledAt: now`. Ocorrências que já começaram ou já canceladas não mudam.
  - Nenhuma cancelável → 200 com a série inalterada (idempotente).
- Resposta 200 `ReservationSeriesDto` com **todas** as ocorrências da série (passadas, canceladas e futuras) em ordem cronológica, e `skipped: []`.
- Métricas: `reservations.cancelled` +1 **por ocorrência** cancelada. Log e span com `series.id`.
- Swagger: rota, parâmetro `from`, respostas 200/403/404/400.
- Recomendado: extrair a seleção das canceláveis para função pura em `reservation-series.ts` (ex.: `selectCancellable(occurrences, now, from?)`).

Fica de fora:
- O `POST /reservations/:id/cancel` atual, que continua igual e já funciona para uma ocorrência de série.
- Tela (tarefa 10).

## Arquivos afetados

- `apps/api/src/reservations/reservations.controller.ts`
- `apps/api/src/reservations/reservations.service.ts`
- `apps/api/src/reservations/reservation.dto.ts` (query `from`)
- `apps/api/src/reservations/reservation-series.ts` e `.spec.ts` (se extrair a função pura)

## Critérios de aceite

Com uma série de 6 ocorrências criada pela tarefa 04 (`S` = id da série):

- [ ] `curl -s -X POST "localhost:3001/reservations/series/$S/cancel?from=2027-02-09" -H "X-User-Id: $U"` → 200; ocorrências de 02/02 e 04/02 seguem `CONFIRMED`, as de 09/02 em diante ficam `CANCELLED` com `cancelledAt`.
- [ ] Sem `from` → 200, as restantes ficam `CANCELLED`; a resposta traz as 6 ocorrências.
- [ ] Repetir a chamada → 200 com a série inalterada.
- [ ] Outro usuário → 403; id inexistente (UUID válido) → 404 `Series not found`; id não UUID → 400; `from=09/02/2027` → 400.
- [ ] `POST /reservations/<id de uma ocorrência>/cancel` → 200 e só ela é cancelada.
- [ ] `/api/docs-json` documenta a rota e o parâmetro `from`.
- [ ] Métrica `reservations.cancelled` sobe pelo número de ocorrências canceladas.
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes

Se extrair `selectCancellable`: sem `from` pega só futuras `CONFIRMED`; com `from` respeita a data local de SP (ocorrência às 08:00 de SP no dia `from` entra); ocorrência já iniciada e já cancelada ficam de fora.
