# Glossary

<!-- AUTO entries are seeded by static analysis. Human entries are preserved verbatim. -->

| Term                                | Definition                                                                                                 | Source |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------ |
| Resource                            | Bookable item, either a room (`ROOM`) or equipment (`EQUIPMENT`); single entity with a `type` field        | auto   |
| ROOM / EQUIPMENT                    | `ResourceType` values; `capacity` only applies to rooms                                                    | auto   |
| Reservation                         | A booking of one resource by one user for a UTC time range                                                 | auto   |
| CONFIRMED / CANCELLED               | `ReservationStatus` values; cancel sets `CANCELLED` + `cancelledAt`, never deletes                         | auto   |
| Slot                                | 30-minute interval; reservation start/end must align to it; the agenda shows 24 slots (08:00→19:30)        | auto   |
| Business hours                      | 08:00–20:00 in `America/Sao_Paulo`, same day; `end` may be 20:00                                           | auto   |
| BUSINESS_TZ                         | `America/Sao_Paulo`, timezone used for display, `date` params and business hours (`reservation-rules.ts`)  | auto   |
| Conflict                            | Overlap with a CONFIRMED reservation on the same resource (`start < other.end && end > other.start`) → 409 | auto   |
| Scope                               | `upcoming` (endAt > now, includes in-progress) or `past` (endAt ≤ now) for `/me/reservations`              | auto   |
| X-User-Id                           | Header carrying the selected user's UUID; identification only, no authentication                           | auto   |
| Public route                        | Route decorated with `@Public()` that skips `UserGuard` (only `GET /api/users`, plus Swagger)              | auto   |
| Rule violation                      | Domain error kind from `VIOLATIONS` in `reservation-rules.ts`, mapped to an HTTP status                    | auto   |
| traceId                             | OTel trace id returned in every error body; search it in Tempo                                             | auto   |
| RN-xx                               | Business rule ids (RN-01…RN-11) in `docs/spec.md` §5                                                       | auto   |
| LGTM                                | `grafana/otel-lgtm` image: Loki, Grafana, Tempo, Mimir/Prometheus + OTel Collector                         | auto   |
| OTLP                                | OpenTelemetry Protocol; the API exports over HTTP/protobuf to port 4318                                    | auto   |
| scheduler-api                       | OTel service name of the API in Grafana                                                                    | auto   |
| Software Factory                    | The course this project is the base for; students evolve it using Grafana observability                    | auto   |
| Recursos / Agenda / Minhas reservas | The three web screens (`/recursos`, `/agenda`, `/minhas-reservas`); UI is in Portuguese                    | auto   |
| Almoxarifado                        | Stockroom; location of all seeded equipment                                                                | auto   |
