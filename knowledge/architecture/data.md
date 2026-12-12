# Data

Store: SQLite via Prisma (`apps/api/prisma/schema.prisma`). Client generated to `apps/api/src/generated/prisma` (git-ignored). All ids are UUID strings; dates stored in UTC.

## Models / Entities

### User

- Store: table `User`
- Key fields: `id: uuid`, `name: string`, `email: string (unique)`, `createdAt: datetime`
- Relationships: has many `Reservation`

### Resource

- Store: table `Resource`
- Key fields: `id: uuid`, `type: ResourceType (ROOM | EQUIPMENT)`, `name`, `description?`, `capacity?: int` (rooms only), `location?`, `createdAt`
- Relationships: has many `Reservation`
- Read-only in v1 (seeded); CRUD is backlog item 1, with deactivation instead of deletion.

### Reservation

- Store: table `Reservation`
- Key fields: `id: uuid`, `resourceId`, `userId`, `startAt`, `endAt` (UTC), `status: ReservationStatus (CONFIRMED | CANCELLED, default CONFIRMED)`, `createdAt`, `cancelledAt?`
- Relationships: belongs to `Resource` and `User` (FK `ON DELETE RESTRICT`)
- Indexes: `(resourceId, startAt)`, `(userId, startAt)`
- Cancelling never deletes: sets `status = CANCELLED` and `cancelledAt`.
- API exposes `startAt`/`endAt` as `start`/`end` (`reservation.mapper.ts`).

## Migrations

`apps/api/prisma/migrations/` — `20261209053113_init` creates the three tables and indexes. Applied with `prisma migrate dev` (local) or `prisma migrate deploy` (container start).

## Seed

`apps/api/prisma/seed.ts` (idempotent: skipped if any user or resource exists). 5 users (`@example.com`), 5 rooms, 5 equipment items, no reservations. Details in `../runbook/examples.md`.
