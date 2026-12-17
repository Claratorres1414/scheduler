# 13: Validação caixa-preta com evidências

**Objetivo:** validar de fora, sem olhar o código, todos os critérios de pronto da especificação e registrar as evidências em `tasks/evidencias/agendamento-recorrente/`, no formato de `tasks/evidencias/busca-de-salas/`.

**Depende de:** 01 a 12 (todas).

## Escopo

Entra:
- Validação por subagente independente, sem contexto do projeto: `curl` na API (`localhost:3001/api/...`) e tela com Playwright (`deviceScaleFactor: 2` nas capturas).
- Datas futuras sem reservas, conferidas antes de cada cenário. Não apagar `apps/api/dev.db`; registrar no relatório as reservas criadas.
- Verificar à parte, com `git`, o que a caixa-preta não alcança (migração só aditiva; testes escritos e passando).
- Se algum critério reprovar: corrigir em commit próprio (com teste que reproduz a falha antes, como no resto do projeto) e repetir com um subagente novo, registrando as rodadas.

Fica de fora:
- Correções além das necessárias para aprovar os critérios.

## Arquivos afetados

`tasks/evidencias/agendamento-recorrente/` (novo):
- `validacao.md`: tabelas "Critérios de pronto" e "Cenários" (Resultado APROVADO/REPROVADO e Evidência), "Comandos" e "Observações".
- `api.txt`, `testes.txt` (API e web), `lint-build.txt`, `migracao.txt` (contagens antes/depois e `migration.sql`), `metricas.txt` (ou captura do Grafana).
- Capturas: `01-repetir.png`, `02-previa-sem-conflito.png`, `03-serie-criada.png`, `04-previa-com-conflito.png`, `05-so-as-livres-datas-nao-salvas.png`, `06-minhas-reservas-selo.png`, `07-cancelar-esta.png`, `08-esta-e-as-proximas.png`, `09-serie-inteira.png`, `10-erro.png`.

## Critérios de aceite

- [ ] Os 9 critérios de pronto da especificação marcados APROVADO em `validacao.md`, cada um com evidência.
- [ ] Cenários cobertos e aprovados:
  1. Série terça/quinta de 3 semanas via API → 201 com 6 ocorrências às 14:00 de SP.
  2. `interval: 2` e `until` inclusivo conferidos na resposta.
  3. Mesma série de novo → 409 com a mensagem própria de série e `conflicts`, nada gravado; reserva avulsa em conflito segue com a mensagem atual.
  4. `skipConflicts: true` com 1 conflito → 201 com 1 em `skipped`; todas em conflito → 409.
  5. `dryRun=true` → 200 sem gravar e sem mexer nas métricas; sem `recurrence` → 400.
  6. Erros 400 (`START_NOT_IN_PATTERN`, `SERIES_TOO_LONG`, `INVALID_RANGE`, corpo inválido), 422 (passado), 404 (recurso).
  7. Cancelamento da série com e sem `from`, idempotência, 403 e 404.
  8. Série de `EQUIPMENT`.
  9. Agenda: "Repetir" → "Ver datas" → "Confirmar série"; "Até" limitado a +84 dias; prévia com conflito → "Reservar só as livres" com a lista das datas não salvas.
  10. Minhas reservas: selo e os três modos de cancelar.
  11. Swagger (`/api/docs-json`): `oneOf` na 201, `RecurrenceDto`, `dryRun`, `conflicts` em `ErrorDto`, rota de cancelamento com `from`.
  12. Métricas `reservations.created`, `reservations.conflicts` (incluindo as datas puladas com `skipConflicts`), `reservations.cancelled` (por ocorrência) e `reservations.series_created`.
- [ ] `pnpm --filter api test`, `pnpm --filter web test`, `pnpm lint` e `pnpm --filter web build` passando, com saída salva.

## Testes

Nenhum teste automatizado novo; esta tarefa só produz evidências.
