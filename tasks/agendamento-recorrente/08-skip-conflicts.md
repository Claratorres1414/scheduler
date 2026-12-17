# 08: Criar só as ocorrências livres com `skipConflicts`

**Objetivo:** com `recurrence.skipConflicts: true`, a criação grava as ocorrências livres e devolve em `skipped` as datas que não foram salvas; se todas estiverem em conflito, responde 409 e não cria série vazia.

**Depende de:** 06. Pode ser feita em paralelo com 07 e 09 (as três mexem em `reservations.service.ts`; combine a ordem de merge).

## Escopo

Entra:
- Remover a recusa provisória de `skipConflicts: true` (400) feita na 06.
- No caminho de série, dentro da mesma `$transaction`: com `skipConflicts: true`, separar livres e em conflito pelo mesmo critério de sobreposição; gravar série + livres; responder 201 `ReservationSeriesDto` com `skipped: [{ start, end, reason: 'CONFLICT' }]`. O front usa essa lista para mostrar ao usuário quais datas não foram salvas (tarefa 11).
- Todas em conflito → nada gravado, 409 `SERIES_CONFLICT` com `conflicts` (todas).
- Métricas: `reservations.created` +1 por ocorrência gravada; `reservations.series_created` +1 só quando a série é gravada; `reservations.conflicts` +1 por data pulada (resposta P2: as puladas somam).
- Swagger: descrição de `skipConflicts` e do 409 "todas em conflito".

Fica de fora:
- Prévia (07) e tela (11).

## Arquivos afetados

- `apps/api/src/reservations/reservations.service.ts`
- `apps/api/src/reservations/reservation.dto.ts`
- `apps/api/src/reservations/reservations.controller.ts`
- `apps/api/src/reservations/reservations-series.e2e.spec.ts`

## Critérios de aceite

- [ ] Reservar avulso uma das datas; criar a série com `skipConflicts: true` → 201, `reservations` sem essa data e `skipped` com ela; `GET /api/me/reservations?scope=upcoming` mostra as ocorrências criadas com `seriesId`.
- [ ] A mesma série com `skipConflicts` omitido → 409 com `conflicts`, nada gravado.
- [ ] Todas em conflito com `skipConflicts: true` → 409; `sqlite3 apps/api/dev.db 'select count(*) from ReservationSeries'` igual antes e depois.
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes (escrever antes, vermelho → verde)

Integração:
- 1 conflito com `skipConflicts: true` → 201, 5 gravadas, 1 em `skipped`.
- Todas em conflito com `skipConflicts: true` → 409 com `conflicts`, nenhuma linha nova em `ReservationSeries` nem em `Reservation`.
- O teste da 06 que esperava 400 para `skipConflicts: true` é trocado por estes.
- Métricas (spies): `created` +5, `conflicts` +1 e `series_created` +1 no caso de 1 conflito; no 409 com todas em conflito, `conflicts` +N e nada de `created` nem `series_created`.
