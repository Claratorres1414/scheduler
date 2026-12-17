# 06: Criar só as ocorrências livres com `skipConflicts`

**Objetivo:** com `recurrence.skipConflicts: true`, a criação grava as ocorrências livres e devolve as puladas em `skipped`; se todas estiverem em conflito, responde 409 e não cria série vazia.

**Depende de:** 04. Pode ser feita em paralelo com 05 e 07 (as três mexem em `reservations.service.ts`; combine a ordem de merge).

## Escopo

Entra:
- No caminho de série do service, dentro da mesma `$transaction`: com `skipConflicts: true`, separar livres e em conflito pelo mesmo critério de sobreposição; gravar série + livres; responder 201 `ReservationSeriesDto` com `skipped: [{ start, end, reason: 'CONFLICT' }]`.
- Todas em conflito → nada gravado, 409 `CONFLICT` com `conflicts` (todas).
- Se a 04 rejeitava `skipConflicts: true` com 400 provisório, remover essa rejeição.
- Métricas: `reservations.created` +1 por ocorrência gravada; `reservations.series_created` +1 só quando a série é gravada; `reservations.conflicts` segundo a resposta da pergunta em aberto P2 do índice.
- Swagger: descrição de `skipConflicts` e do 409 "todas em conflito".

Fica de fora:
- Prévia (05) e tela (09).

## Arquivos afetados

- `apps/api/src/reservations/reservations.service.ts`
- `apps/api/src/reservations/reservation.dto.ts` (descrição/Swagger)
- `apps/api/src/reservations/reservations.controller.ts` (descrição do 409)

## Critérios de aceite

- [ ] Reservar avulso uma das datas de uma série; criar a série com `skipConflicts: true` → 201, `reservations` sem essa data, `skipped` com ela; `GET /me/reservations?scope=upcoming` mostra as ocorrências criadas com `seriesId`.
- [ ] A mesma série com `skipConflicts: false` (ou omitido) → 409 com `conflicts`, nada gravado.
- [ ] Série em que todas conflitam, com `skipConflicts: true` → 409 com `conflicts`; nenhuma linha nova em `ReservationSeries` (`sqlite3 apps/api/dev.db 'select count(*) from ReservationSeries'` igual antes e depois).
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes

Se a 05 criou a função pura de partição, acrescente o caso "todas em conflito" e "nenhuma em conflito".
