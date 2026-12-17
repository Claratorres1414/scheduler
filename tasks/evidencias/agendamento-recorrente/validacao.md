# Validação: agendamento recorrente

Validação caixa-preta por subagente independente, sem contexto do projeto (chamadas HTTP com curl, tela com Playwright, deviceScaleFactor 2). Rodada 1. O validador leu só a especificação, a tarefa 13 e o formato de `busca-de-salas`; não abriu código, histórico do git nem os outros arquivos do plano.

Testes, lint/build e migração não são verificáveis por caixa-preta. Esses critérios são citados com as evidências geradas pelo coordenador (`testes.txt`, `lint-build.txt`, `migracao.txt`), não validados aqui.

## Critérios de pronto

| Critério | Resultado | Evidência |
|---|---|---|
| Migração criada e aplicando sobre um `dev.db` existente sem perda de dados | APROVADO | Caixa-preta: dados pré-existentes preservados (5 usuários, 10 recursos, reservas do seed do Auditório consultáveis) e campo `seriesId` presente nas respostas. A parte de schema vem de `migracao.txt` (só adiciona, 38 linhas; contagens antes/depois iguais). |
| `POST /reservations` com `recurrence`, `dryRun` e `skipConflicts` funcionando e documentado no Swagger | APROVADO | Cenários 1, 4, 5 em `api.txt`. Em `/api/docs-json`: parâmetro `dryRun`, `RecurrenceDto` com `skipConflicts`, 201 como `oneOf` (`ReservationDto` / `ReservationSeriesDto`). |
| `POST /reservations/series/:id/cancel` com e sem `from`, documentado | APROVADO | Cenário 7 em `api.txt`. Swagger: parâmetro `from` (YYYY-MM-DD), respostas 200, 400, 403 e 404. |
| 409 com `conflicts` no corpo | APROVADO | Cenários 3 e 4 em `api.txt` (`conflicts: [{start, end}]`, em UTC). |
| Testes da Parte 2 passando com `pnpm --filter api test`, sem quebrar os existentes | APROVADO (evidência do coordenador) | `testes.txt`: API 106/106 em 5 arquivos. Não verificável por caixa-preta. |
| `pnpm lint` sem erros e `pnpm --filter web build` compilando | APROVADO (evidência do coordenador) | `lint-build.txt`: lint exit 0 e build exit 0 no commit c6cd410. Não verificável por caixa-preta. |
| Agenda criando série com prévia e Minhas reservas cancelando nos três modos, de ponta a ponta com `pnpm dev` | APROVADO | Cenários 9 e 10 (capturas 01 a 10). |
| Métricas `reservations.created`, `reservations.conflicts`, `reservations.cancelled` (por ocorrência) e `reservations.series_created` emitidas | APROVADO | `metricas.txt`: os quatro contadores aparecem e batem com as ações (por ocorrência). |
| Validação caixa-preta com evidências em `tasks/evidencias/agendamento-recorrente/` | APROVADO | Esta rodada, com os arquivos listados em Observações. |

## Cenários

| # | Cenário | Resultado | Evidência |
|---|---|---|---|
| 1 | Série terça/quinta de 3 semanas via API: 201 com 6 ocorrências às 14:00 de SP | APROVADO | `api.txt`: Sala Atlântico, ter/qui, 07/09 a 23/09/2027. 6 ocorrências, 17:00Z = 14:00 SP. |
| 2 | `interval: 2` e `until` inclusivo na resposta | APROVADO | `api.txt`: Sala Caatinga, segundas, interval 2, até 11/10/2027. Ocorrências 13/09, 27/09 e 11/10; 20/09 fica de fora. `until` inclusivo: 23/09 (quinta) entra na série de 1 semana. |
| 3 | Mesma série de novo: 409 com mensagem de série e `conflicts`, nada gravado; avulsa em conflito segue com a mensagem atual | APROVADO | `api.txt`: série repetida → 409 "One or more occurrences overlap a confirmed reservation" com as 6 datas em `conflicts`; avulsa no mesmo horário → 409 "Resource already booked for this time range"; GET do dia 07/09 mostra só a reserva da série original. |
| 4 | `skipConflicts: true` com 1 conflito → 201 com 1 em `skipped`; todas em conflito → 409 | APROVADO | `api.txt`: Sala Cerrado com avulsa em 16/09 → série sem skip 409 com 1 conflito; com skip → 201, 3 gravadas e `skipped` com 16/09. Série repetida com skip → 409 com as 6 datas, nenhuma gravada. |
| 5 | `dryRun=true` → 200 sem gravar e sem mexer nas métricas; sem `recurrence` → 400 | APROVADO | `api.txt`: prévia sem conflito → 200, `id: null`, ocorrências sem `id`; prévia com conflito → 200 (não 409) com `skipped`; sem `recurrence` → 400 "dryRun only applies to recurring series". `metricas.txt`: nenhum contador mudou; GET confirma que nada foi gravado. |
| 6 | Erros 400 (`START_NOT_IN_PATTERN`, `SERIES_TOO_LONG`, `INVALID_RANGE`, corpo inválido), 422 (passado), 404 (recurso) | APROVADO | `api.txt`: START_NOT_IN_PATTERN (400); SERIES_TOO_LONG por prazo de 98 dias e por contagem de 56 (400); INVALID_RANGE (400); corpo inválido: daysOfWeek vazio, interval 5, until fora do formato, dia repetido (400); início em 2026-12-14 → 422 "Reservations must start in the future"; recurso inexistente → 404. |
| 7 | Cancelamento da série com e sem `from`, idempotência, 403 e 404 | APROVADO | `api.txt`: 404 série inexistente; 403 de outro usuário; 400 para `from` mal formado; `from=2027-09-14` cancela 4 e mantém 2; repetir `from` → 200 sem mudança; sem `from` cancela as 2 restantes; repetir → 200 sem mudança. `metricas.txt`: `cancelled` 0 → 4 → 6, sem mudança nas repetições. |
| 8 | Série de `EQUIPMENT` | APROVADO | `api.txt`: Projetor Epson, ter/qui, 28/09 a 07/10/2027: 201 com 4 ocorrências. `metricas.txt`: `created` e `series_created` com `resource.type=EQUIPMENT`. |
| 9 | Agenda: "Repetir" → "Ver datas" → "Confirmar série"; "Até" limitado a +84 dias; prévia com conflito → "Reservar só as livres" com a lista das datas não salvas | APROVADO | Capturas 01 a 05. Sala Pantanal, início 08/11/2027: `max` do "Até" = 31/01/2028 (+84 dias). Confirmação: "6 reservas criadas · Ver em Minhas reservas". Conflito em 01/12: "Em conflito", botões "Reservar só as livres" e "Cancelar", e depois "3 reservas criadas" com "Não salvas por conflito: 01/12/2027 10:00–11:00". Ver observação sobre "Até" digitado além do limite. |
| 10 | Minhas reservas: selo "Série" e os três modos de cancelar | APROVADO | Capturas 06 a 09. Selo "Série" nas ocorrências de série e não nas avulsas. "Cancelar esta" (10/11): só a ocorrência ficou cancelada. "Esta e as próximas" (07/12): 07/12 e 08/12 canceladas, 30/11 mantida. "Série inteira" (15/11): as 5 restantes canceladas. Confirmação é `window.confirm` nativo (ver Observações). |
| 11 | Swagger (`/api/docs-json`): `oneOf` na 201, `RecurrenceDto`, `dryRun`, `conflicts` em `ErrorDto`, rota de cancelamento com `from` | APROVADO | `api.txt`: `paths` contém `/api/reservations` (POST, com `dryRun` e respostas 200/201 oneOf/400/404/409/422), `/api/reservations/series/{id}/cancel` (com `from`); `components.schemas`: `RecurrenceDto`, `ReservationSeriesDto`, `ReservationSeriesPreviewDto`, `ErrorDto` com `conflicts`. |
| 12 | Métricas `reservations.created`, `reservations.conflicts` (incluindo as datas puladas com `skipConflicts`), `reservations.cancelled` (por ocorrência) e `reservations.series_created` | APROVADO | `metricas.txt`: `created` por ocorrência (+6, +3, +4, +1 avulsa etc.); `conflicts` +1 para uma data pulada com skip e +6 para série repetida com skip; `cancelled` por ocorrência (+1, +2, +5, +4, +2, +1); `series_created` +1 por série criada e não por dryRun. |

## Comandos

- Subida: `OTEL_METRICS_EXPORTER=console OTEL_METRIC_EXPORT_INTERVAL=5000 nohup pnpm dev` (API em 3001, web em 5173). O exportador imprimiu a cada ~60 s, não a cada 5 s, então cada "antes/depois" usa a exportação seguinte à ação.
- Log do dev: `/tmp/claude-0/s/734379099896/scratchpad/validacao-dev.log`.
- Chamadas HTTP: `api.txt` (curl com `X-User-Id` mascarado como `<id>`).
- Playwright: scripts em `/tmp/claude-0/s/734379099896/scratchpad/` (`ui-A.js`, `ui-B.js`, `ui-C.js`, `rows.js`, `ui-extra2.js`). Capturas com `deviceScaleFactor: 2`.
- Testes, lint e build: `testes.txt`, `lint-build.txt` (coordenador, commit c6cd410).
- Migração: `migracao.txt` (coordenador).

## Observações

- **Reservas criadas pela validação** (nenhuma apagada; datas de 2027-09 a 2027-12, conferidas antes com GET):
  - Sala Atlântico: série ter/qui 07/09 a 23/09 (6), toda cancelada (7c e 7e).
  - Sala Caatinga: série quinzenal seg 13/09, 27/09, 11/10 (3). A de 27/09 foi cancelada pelo endpoint avulso (7h). As de 13/09 e 11/10 seguem confirmadas.
  - Sala Cerrado: avulsa 16/09 14:00 (confirmada); série ter/qui 14/09 a 23/09 com skip, gravou 14, 21 e 23/09 (confirmadas).
  - Projetor Epson (EQUIPMENT): série ter/qui 28/09 a 07/10 (4), confirmada.
  - Sala Pantanal, série da tela (UI-A), seg/qua 08/11 a 24/11 (6): 10/11 cancelada pela tela (`Cancelar esta`); 08/11, 15/11, 17/11, 22/11 e 24/11 canceladas por "Série inteira".
  - Sala Pantanal, série da tela (UI-B), ter/qua 30/11 a 08/12 (3 gravadas; 01/12 pulada): 30/11 confirmada; 07/12 e 08/12 canceladas por "Esta e as próximas".
  - Sala Pantanal, avulsa Ana 01/12 10:00 (confirmada), criada para o conflito da UI-B.
  - Sala Pantanal, avulsa Bruno 20/12 14:00 (confirmada), criada entre a prévia e o envio na corrida da UI-C. A série da UI-C (13/12 e 20/12) não foi gravada (409).
  - Dry-runs (5a, 5b, 6h, 6h3 e a sonda de 6d-ter) não gravaram nada.
- **Sondagens que não gravaram**: as chamadas com "Até" digitado além do limite e as 400/422/404 não criaram reservas (confirmado pelo histórico de POSTs do dev log).
- **Mensagens**: a mensagem do 409 de série ("One or more occurrences overlap a confirmed reservation") é diferente da avulsa. A especificação não fixa texto para ela, então foi aceita. O `INVALID_RANGE` (until antes do start) devolve "end must be after start", a mesma mensagem da avulsa com fim antes do início, que não menciona `until`. A especificação também não fixa o texto dele; fica como ajuste de redação. Os erros da API estão em inglês, como os de `busca-de-salas`.
- **"Até" além de +84 dias**: a data máxima aparece no campo (`max` = +84), mas um valor digitado além dela não é bloqueado pela tela, só pelo navegador. O formulário não envia a prévia (nenhum POST chegou à API) e não aparece mensagem no DOM. Quem digita fora do limite não recebe feedback visível. Fica como observação de UX, não como reprovação, porque o limite é aplicado (nada é criado).
- **Confirmação de cancelamento**: é `window.confirm` nativo (textos: "Cancelar só esta reserva de Sala Pantanal? As outras ocorrências da série continuam.", "Cancelar esta ocorrência e as próximas da série de Sala Pantanal? As anteriores continuam.", "Cancelar todas as ocorrências futuras da série de Sala Pantanal?"). Por isso a captura 07 mostra o resultado (linha "Cancelada"), não o diálogo. Na sondagem da 07, o clique em "Cancelar esta" foi feito com o diálogo aceito automaticamente pelo auxiliar; o cancelamento é o que estava planejado para o cenário.
- **Reservas do seed**: as reservas do Auditório Amazônia já vinham com `seriesId` (28 de 30 nas próximas, em 5 séries). Não são criadas por esta validação e aparecem com o selo "Série". Não investiguei a origem, porque está fora da caixa-preta. *Nota do coordenador:* essas séries não vêm do seed; foram criadas nas demonstrações por curl e Playwright das ondas 3 a 6, antes desta rodada, no mesmo `dev.db`.
- **Limite de "já começaram"**: não é possível testar em caixa-preta sem esperar uma ocorrência começar, porque toda série criada começa no futuro. Não foi verificado. O cancelamento avulso de ocorrência já cancelada também não foi testado.
- **Métricas**: o exportador é cumulativo e imprime a cada ~60 s. A linha de base é a exportação 1797531766, antes da primeira série. Valores finais: `created` ROOM 24 e EQUIPMENT 4; `series_created` ROOM 5 e EQUIPMENT 1; `cancelled` ROOM 15; `conflicts` ROOM 17.
- **Capturas**: `01-repetir.png` a `10-erro.png` em `tasks/evidencias/agendamento-recorrente/`.
- **Arquivos gerados**: `validacao.md`, `api.txt`, `metricas.txt` e as dez capturas. `testes.txt`, `lint-build.txt` e `migracao.txt` não foram alterados.
- **Nenhuma correção feita no sistema; nenhum commit.** Os processos `pnpm dev` iniciados por esta rodada foram encerrados no fim.
