# 03: Migração `ReservationSeries` e `seriesId` nas respostas

**Objetivo:** criar a tabela `ReservationSeries` e a coluna `Reservation.seriesId` sem perder dados do `dev.db`, e expor `seriesId: null` em todas as respostas de reserva que já existem.

**Depende de:** 01 (o teste de integração vem primeiro). Pode ser feita em paralelo com 02, 04 e 05.

## Escopo

Entra:
- Modelo `ReservationSeries` exatamente como na Parte 1 da especificação (`daysOfWeek` como `String` `"TUE,THU"`, `interval Int @default(1)`, `until String`, `createdAt`), com relações para `Resource` e `User`, e as relações inversas nesses dois modelos.
- Em `Reservation`: `seriesId String?`, relação `series` e `@@index([seriesId, startAt])`.
- Migração gerada com `pnpm --filter api exec prisma migrate dev --name reservation_series`. Ela só adiciona tabela, coluna e índice.
- `ReservationDto` ganha `seriesId: string | null`; `toReservationResponse` passa a preenchê-lo. Isso vale para `POST /api/reservations`, `POST /api/reservations/:id/cancel`, `GET /api/me/reservations` e `GET /api/resources/:id/reservations` (todos usam o mesmo mapper).
- Front: `Reservation` em `apps/web/src/api/types.ts` ganha `seriesId: string | null`, e as fixtures de teste do front também.

Fica de fora:
- Regras, endpoints ou telas de série; seed com séries.

## Arquivos afetados

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/<timestamp>_reservation_series/migration.sql` (novo)
- `apps/api/src/reservations/reservation.dto.ts`
- `apps/api/src/reservations/reservation.mapper.ts`
- `apps/api/src/reservations/reservations.e2e.spec.ts`
- `apps/web/src/api/types.ts` (e fixtures de teste do front, se a 02 já entrou)

## Critérios de aceite

- [ ] Em um `dev.db` já populado: `sqlite3 apps/api/dev.db 'select count(*) from Reservation'` dá o mesmo número antes e depois de aplicar a migração.
- [ ] O `migration.sql` só contém criação de tabela, de coluna e de índice (ou a recriação de tabela que o Prisma faz preservando as linhas), sem `DROP` de dados.
- [ ] `pnpm db:setup` funciona com um banco novo.
- [ ] `curl -s -H "X-User-Id: $U" "localhost:3001/api/me/reservations?scope=upcoming"` traz `"seriesId": null` em cada item.
- [ ] O schema `ReservationDto` em `/api/docs-json` mostra `seriesId` anulável.
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes (escrever antes, vermelho → verde)

- Integração: `POST /api/reservations`, `GET /api/me/reservations` e `GET /api/resources/:id/reservations` trazem `seriesId: null`.
