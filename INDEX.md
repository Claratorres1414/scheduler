# scheduler

> Room and equipment booking app: NestJS + Prisma/SQLite API and React web, with the API instrumented by OpenTelemetry into Grafana (LGTM).

## For LLM readers

Start from `knowledge/_meta.json`. It maps every section to the topics it
covers (`covers` tags) so you can open only the file relevant to your question
and read the minimum number of tokens. Do not read the whole tree.

## Map

| Area         | Path                      | Use it to learn                                              |
| ------------ | ------------------------- | ------------------------------------------------------------ |
| Architecture | `knowledge/architecture/` | what it does, what it exports, who it talks to, data, config |
| Runbook      | `knowledge/runbook/`      | how to build/run, API contract, usage examples               |
| Glossary     | `knowledge/glossary/`     | acronyms and internal terms                                  |

## Contracts

- API: `knowledge/runbook/openapi.yaml`

## Ownership & contacts

- Owner: Felipe Silva

## External references

- Spec: `docs/spec.md`
- Backlog: `docs/backlog.md`
- README (Portuguese): `README.md`
- Swagger (running API): http://localhost:3001/api/docs
- Grafana (local): http://localhost:3000
