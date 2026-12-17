# 01: Migração `ReservationSeries` e `seriesId` nas respostas

**Objetivo:** criar a tabela `ReservationSeries` e a coluna `Reservation.seriesId`, sem perder dados do `dev.db`, e expor `seriesId: null` em todas as respostas de reserva que já existem. É o alicerce de dados de todas as tarefas seguintes.

**Depende de:** nenhuma (pode começar já, em paralelo com 02 e 03).

## Escopo

Entra:
- Modelo `ReservationSeries` exatamente como na Parte 1 da especificação (`daysOfWeek` como `String` `"TUE,THU"`, `interval Int @default(1)`, `until String`, `createdAt`), com relações para `Resource` e `User`.
- Em `Reservation`: `seriesId String?`, relação `series` e `@@index([seriesId, startAt])`.
- Relações inversas em `User` e `Resource` (`series ReservationSeries[]` ou nome equivalente).
- Migração gerada com `pnpm --filter api exec prisma migrate dev --name reservation_series`. Ela só adiciona tabela, coluna e índice.
- `ReservationDto` ganha `seriesId: string | null`; `toReservationResponse` passa a preenchê-lo. Isso vale para `POST /reservations`, `POST /reservations/:id/cancel`, `GET /me/reservations` e `GET /resources/:id/reservations` (todos usam o mesmo mapper).
- Front: `Reservation` em `apps/web/src/api/types.ts` ganha `seriesId: string | null` (o `toReservation` do `client.ts` já repassa campos extras).

Fica de fora:
- Qualquer regra, endpoint ou tela de série.
- Seed com séries.

## Arquivos afetados

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/<timestamp>_reservation_series/migration.sql` (novo)
- `apps/api/src/reservations/reservation.dto.ts`
- `apps/api/src/reservations/reservation.mapper.ts`
- `apps/web/src/api/types.ts`

## Critérios de aceite

- [ ] Em um `dev.db` já populado: `sqlite3 apps/api/dev.db 'select count(*) from Reservation'` dá o mesmo número antes e depois de aplicar a migração (`pnpm --filter api exec prisma migrate dev`, ou `prisma migrate deploy`).
- [ ] O `migration.sql` gerado só contém `CREATE TABLE`, `ALTER TABLE ... ADD COLUMN` / recriação de tabela feita pelo Prisma preservando linhas, e `CREATE INDEX`; nenhum `DROP` de dados sem cópia.
- [ ] `pnpm db:setup` funciona do zero (banco novo).
- [ ] `curl -s -H "X-User-Id: <id>" localhost:3001/me/reservations?scope=upcoming` traz `"seriesId": null` em cada item.
- [ ] O schema `ReservationDto` em `/api/docs-json` mostra `seriesId` anulável.
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes

Nenhum teste novo obrigatório. Os testes existentes precisam continuar passando.
