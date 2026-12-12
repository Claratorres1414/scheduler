# Exports

## HTTP routes (api, prefix `/api`)

Auth: a global guard (`UserGuard`) requires header `X-User-Id` = UUID of an existing user, else 401. There is no real authentication. Routes marked `@Public()` skip it. Full contract: `../runbook/openapi.yaml`.

| Method | Path                                              | Purpose                                                                            | Auth      |
| ------ | ------------------------------------------------- | ---------------------------------------------------------------------------------- | --------- |
| GET    | `/api/users`                                      | List users (feeds the UI user selector), ordered by name                           | public    |
| GET    | `/api/resources?type=ROOM\|EQUIPMENT`             | List resources, optional type filter, ordered by name                              | X-User-Id |
| GET    | `/api/resources/:id`                              | Resource detail (404 if missing)                                                   | X-User-Id |
| GET    | `/api/resources/:id/reservations?date=YYYY-MM-DD` | CONFIRMED reservations of a resource on a São Paulo calendar day, ordered by start | X-User-Id |
| POST   | `/api/reservations`                               | Create reservation `{ resourceId, start, end }` → 201                              | X-User-Id |
| POST   | `/api/reservations/:id/cancel`                    | Cancel own future CONFIRMED reservation → 200                                      | X-User-Id |
| GET    | `/api/me/reservations?scope=upcoming\|past`       | Current user's reservations, cancelled included                                    | X-User-Id |
| GET    | `/api/docs`                                       | Swagger UI (generated at runtime from controllers/DTOs)                            | public    |

Error body for every error: `{ statusCode, error, message, traceId }` (`AllExceptionsFilter`). `traceId` is the active OTel trace id, usable in Tempo. 5xx always returns `message: "Internal server error"`.

Rule violations (`apps/api/src/reservations/reservation-rules.ts`):

| Kind                   | Status | Message                                                            |
| ---------------------- | ------ | ------------------------------------------------------------------ |
| MISALIGNED             | 400    | start and end must be aligned to 30-minute slots                   |
| INVALID_RANGE          | 400    | end must be after start                                            |
| TOO_LONG               | 400    | Reservations cannot exceed 4 hours                                 |
| OUTSIDE_BUSINESS_HOURS | 400    | must fit 08:00–20:00 America/Sao_Paulo on a single day             |
| IN_THE_PAST            | 422    | Reservations must start in the future                              |
| CONFLICT               | 409    | Resource already booked for this time range                        |
| NOT_OWNER              | 403    | Only the owner can cancel this reservation                         |
| NOT_CANCELLABLE        | 422    | Only confirmed reservations that have not started can be cancelled |
| RESOURCE_NOT_FOUND     | 404    | Resource not found                                                 |
| RESERVATION_NOT_FOUND  | 404    | Reservation not found                                              |

## Web UI routes (web)

| Path                                   | Screen                                                                       |
| -------------------------------------- | ---------------------------------------------------------------------------- |
| `/recursos`                            | Resources list with type filter; "Ver agenda" button                         |
| `/agenda?resourceId=…&date=YYYY-MM-DD` | Day agenda: 24 slots 08:00→19:30, book free future slots                     |
| `/minhas-reservas`                     | My reservations, tabs Próximas (upcoming) / Anteriores (past), cancel button |
| `*`                                    | Redirects to `/recursos`                                                     |

Selected user id is stored in `localStorage` key `scheduler.userId` and sent as `X-User-Id` on every call.

## Telemetry emitted (api → lgtm over OTLP)

Service name `scheduler-api`.

| Signal           | Name                                                                                                                                                                   | Attributes / labels                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Counter          | `reservations.created` (Prometheus `reservations_created_total`)                                                                                                       | `resource.type`                                                  |
| Counter          | `reservations.conflicts` (`reservations_conflicts_total`)                                                                                                              | `resource.type`                                                  |
| Counter          | `reservations.cancelled` (`reservations_cancelled_total`)                                                                                                              | `resource.type`                                                  |
| Histogram (auto) | `http_server_request_duration_seconds`                                                                                                                                 | `http_route`, `http_request_method`, `http_response_status_code` |
| Spans            | HTTP, Express, Nest, Prisma                                                                                                                                            | `user.id`, `resource.id`, `reservation.id` on Nest spans         |
| Logs             | one per request (`request completed`: method, route, status, duration_ms, user.id); domain logs `Reservation created`, `Reservation conflict`, `Reservation cancelled` | `trace_id`, `span_id`                                            |

No published events, gRPC, CLI or library exports.
