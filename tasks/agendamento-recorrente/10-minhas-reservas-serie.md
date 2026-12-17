# 10: Minhas reservas: selo "Série" e três formas de cancelar

**Objetivo:** em Minhas reservas, ocorrências de série mostram o selo "Série" e oferecem "Cancelar esta", "Esta e as próximas" e "Série inteira", cada uma com confirmação.

**Depende de:** 07 (e, por consequência, 01 e 04). Pode ser feita em paralelo com 08 e 09.

## Escopo

Entra:
- `client.ts`: `cancelSeries(id, from?)` chamando `POST /reservations/series/:id/cancel[?from=]`. Tipo `ReservationSeries` em `types.ts` (se a 08 ainda não tiver entrado, criar aqui; quem entrar depois reaproveita).
- `MyReservationsPage.tsx`:
  - Selo "Série" para `seriesId !== null` (mesmo estilo de `styles.badge`), inclusive em canceladas e passadas.
  - Para ocorrência de série `CONFIRMED` e futura: três botões, cada um com `window.confirm` explicando o efeito:
    - "Cancelar esta" → `cancelReservation(id)` (endpoint atual).
    - "Esta e as próximas" → `cancelSeries(seriesId, from)` com `from` = data local da ocorrência em SP (`format(..., 'yyyy-MM-dd')` em `BUSINESS_TZ`, por um helper em `time.ts`).
    - "Série inteira" → `cancelSeries(seriesId)`.
  - Reserva avulsa continua com o botão "Cancelar" atual.
  - Após sucesso, invalidar `reservationsKey`. Erros com `ErrorMessage`.

Fica de fora:
- Edição de série (fora do escopo da especificação).

## Arquivos afetados

- `apps/web/src/api/client.ts`
- `apps/web/src/api/types.ts`
- `apps/web/src/time.ts`
- `apps/web/src/pages/MyReservationsPage.tsx`
- `apps/web/src/pages/MyReservationsPage.module.css`

## Critérios de aceite

Com uma série de 6 ocorrências (terça/quinta, 3 semanas) criada pela Agenda ou por `curl`:

- [ ] As 6 aparecem com o selo "Série"; reservas avulsas não têm selo.
- [ ] "Cancelar esta" na 2ª ocorrência → só ela fica "Cancelada".
- [ ] "Esta e as próximas" na 4ª → 4ª, 5ª e 6ª canceladas; 1ª e 3ª seguem confirmadas.
- [ ] "Série inteira" em qualquer uma restante → todas as futuras ficam canceladas.
- [ ] Dispensar o `confirm` não cancela nada.
- [ ] Logado como outro usuário (seletor de usuário), as ocorrências não aparecem; um `curl` de cancelamento da série com esse usuário dá 403.
- [ ] `pnpm lint` e `pnpm --filter web build` passam; `pnpm --filter api test` continua passando.

## Testes

Verificação manual; entra nas evidências da tarefa 11.
