# 12: Minhas reservas: selo "Série" e três formas de cancelar

**Objetivo:** em Minhas reservas, ocorrências de série mostram o selo "Série" e oferecem "Cancelar esta", "Esta e as próximas" e "Série inteira", cada uma com confirmação.

**Depende de:** 02 e 09 (e, por consequência, 03 e 06). Pode ser feita em paralelo com 10 e 11.

## Escopo

Entra:
- `client.ts`: `cancelSeries(id, from?)` chamando `POST /api/reservations/series/:id/cancel[?from=]`. Tipo `ReservationSeries` em `types.ts` (se a 10 ainda não entrou, criar aqui; a outra reaproveita).
- `MyReservationsPage.tsx`:
  - Selo "Série" para `seriesId !== null` (mesmo estilo de `styles.badge`), também em canceladas e passadas.
  - Ocorrência de série `CONFIRMED` e futura: três botões, cada um com `window.confirm` explicando o efeito:
    - "Cancelar esta" → `cancelReservation(id)` (endpoint atual).
    - "Esta e as próximas" → `cancelSeries(seriesId, from)` com `from` = data local da ocorrência em SP (helper em `time.ts`).
    - "Série inteira" → `cancelSeries(seriesId)`.
  - Reserva avulsa continua com o "Cancelar" atual.
  - Após sucesso, invalidar `reservationsKey`. Erros com `ErrorMessage`.

Fica de fora:
- Edição de série (fora do escopo da especificação).

## Arquivos afetados

- `apps/web/src/api/client.ts`, `apps/web/src/api/types.ts`
- `apps/web/src/time.ts`, `apps/web/src/time.test.ts`
- `apps/web/src/pages/MyReservationsPage.tsx`, `apps/web/src/pages/MyReservationsPage.module.css`
- `apps/web/src/pages/MyReservationsPage.test.tsx`

## Critérios de aceite

Com uma série de 6 ocorrências (terça/quinta, 3 semanas):

- [ ] As 6 aparecem com o selo "Série"; avulsas sem selo.
- [ ] "Cancelar esta" na 2ª → só ela fica "Cancelada".
- [ ] "Esta e as próximas" na 4ª → 4ª, 5ª e 6ª canceladas; 1ª e 3ª seguem confirmadas.
- [ ] "Série inteira" numa restante → todas as futuras canceladas.
- [ ] Dispensar o `confirm` não cancela nada.
- [ ] `pnpm --filter web test`, `pnpm lint` e `pnpm --filter web build` passam; `pnpm --filter api test` continua passando.

## Testes (escrever antes, vermelho → verde)

`time.test.ts`: data local de SP de um instante perto da meia-noite UTC (ex.: 22:00 em SP = dia seguinte em UTC → devolve o dia de SP).

`MyReservationsPage.test.tsx`:
- Selo "Série" só nas reservas com `seriesId`.
- Ocorrência de série futura mostra os três botões; avulsa mostra só "Cancelar"; passada/cancelada não mostra botões.
- "Cancelar esta" → `POST /api/reservations/:id/cancel`.
- "Esta e as próximas" → `POST /api/reservations/series/:seriesId/cancel?from=<data de SP>`.
- "Série inteira" → mesma rota sem `from`.
- `confirm` recusado → nenhuma chamada.
