# Examples

## Seed data

Users (all `@example.com`): Ana Souza, Bruno Costa, Carla Mendes, Diego Rocha, Eduarda Alves.

| Resource                         | Type      | Capacity | Location              |
| -------------------------------- | --------- | -------- | --------------------- |
| Sala Atlântico                   | ROOM      | 8        | 2º andar              |
| Sala Pantanal                    | ROOM      | 4        | 2º andar              |
| Sala Cerrado                     | ROOM      | 12       | 3º andar              |
| Sala Caatinga                    | ROOM      | 6        | 3º andar              |
| Auditório Amazônia               | ROOM      | 40       | Térreo                |
| Projetor Epson                   | EQUIPMENT | —        | Almoxarifado – Térreo |
| Notebook Dell                    | EQUIPMENT | —        | Almoxarifado – Térreo |
| Câmera Sony                      | EQUIPMENT | —        | Almoxarifado – Térreo |
| Kit de videoconferência Logitech | EQUIPMENT | —        | Almoxarifado – Térreo |
| Caixa de som JBL                 | EQUIPMENT | —        | Almoxarifado – Térreo |

IDs are random UUIDs generated at seed time: fetch them from `GET /api/users` and `GET /api/resources`.

## Pick a user (public)

```bash
curl http://localhost:3001/api/users
```

## List rooms

```bash
curl -H "X-User-Id: <userId>" "http://localhost:3001/api/resources?type=ROOM"
```

```json
[
  {
    "id": "uuid",
    "type": "ROOM",
    "name": "Auditório Amazônia",
    "description": null,
    "capacity": 40,
    "location": "Térreo"
  }
]
```

## Create a reservation (10:00–11:30 São Paulo = 13:00–14:30 UTC)

```bash
curl -X POST http://localhost:3001/api/reservations \
  -H "X-User-Id: <userId>" -H "Content-Type: application/json" \
  -d '{"resourceId":"<resourceId>","start":"2026-12-09T13:00:00.000Z","end":"2026-12-09T14:30:00.000Z"}'
```

201:

```json
{
  "id": "uuid",
  "resource": { "id": "uuid", "name": "Sala Atlântico", "type": "ROOM" },
  "user": { "id": "uuid", "name": "Ana Souza" },
  "start": "2026-12-09T13:00:00.000Z",
  "end": "2026-12-09T14:30:00.000Z",
  "status": "CONFIRMED",
  "createdAt": "…",
  "cancelledAt": null
}
```

## Overlapping reservation → 409

Same resource, any range with `start < other.end && end > other.start` against a CONFIRMED reservation. Adjacent ranges (09:00–10:00 and 10:00–11:00) do not conflict.

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "Resource already booked for this time range",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736"
}
```

## Missing X-User-Id → 401

```bash
curl http://localhost:3001/api/resources
```

```json
{
  "statusCode": 401,
  "error": "Unauthorized",
  "message": "Missing or invalid X-User-Id header",
  "traceId": "…"
}
```

## Day agenda of a resource

```bash
curl -H "X-User-Id: <userId>" "http://localhost:3001/api/resources/<resourceId>/reservations?date=2026-12-09"
```

## Cancel own reservation

```bash
curl -X POST -H "X-User-Id: <userId>" http://localhost:3001/api/reservations/<reservationId>/cancel
```

200 with `status: "CANCELLED"` and `cancelledAt` set. Another user's reservation → 403; started or already cancelled → 422.

## My upcoming reservations

```bash
curl -H "X-User-Id: <userId>" "http://localhost:3001/api/me/reservations?scope=upcoming"
```
