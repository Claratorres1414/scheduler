# Execução: agendamento recorrente

Relatório do que foi feito na implementação do plano deste diretório. Serve para quem (pessoa ou agente) precisar entender o resultado sem refazer a história pelo git. A especificação (`../agendamento-recorrente.md`) e as tarefas `01` a `13` continuam valendo como fonte do que foi pedido; aqui fica só o que aconteceu de fato e onde o resultado se afasta do plano.

- Branch de integração: `claude/wonderful-hopper-4mw5k8` (PR para `main`: Claratorres1414/scheduler#2).
- Evidências: `../evidencias/agendamento-recorrente/` (`validacao.md` é o ponto de entrada).

## Como foi executado

Um coordenador distribuiu as tarefas a subagentes, um por tarefa, cada um em worktree isolado e com TDD (red-green-refactor). Depois de cada tarefa, o coordenador conferiu o diff contra os critérios de aceite, rodou `pnpm --filter api test`, `pnpm --filter web test`, `pnpm lint` e `pnpm --filter web build`, fez o merge na branch de integração e enviou.

| Onda | Tarefas | Commits (tarefa / merge) |
|---|---|---|
| 1 | 01, 02, 04, 05 | `49fdd0f`/`ac57018`, `9bf7566`/`3396e40`, `aa7c519`/`e9f3297`, `1d9dced`/`1c8e1d0` |
| 2 | 03 | `069ae6f`/`c048f5b` |
| 3 | 06 | `07c1fbf`/`d99b8a6` |
| 4 | 08, 09, 07 (merge nessa ordem) | `34fb195`/`b57ba02`, `7156a77`/`f873d9a`, `8b76625`/`e8fcf36` |
| 5 | 12, 10 | `2900771`/`25ef47f`, `74ca0af`/`428c744` |
| 6 | 11 | `cc52994`/`c6cd410` |
| 7 | 13 (validação caixa-preta) | `4e3c2ca` |

Resultado final: API com 106 testes em 5 arquivos, web com 30 testes em 3 arquivos, lint e build sem erros. A validação caixa-preta aprovou 9/9 critérios e 12/12 cenários na rodada 1, sem correções.

## Onde está cada coisa

API (`apps/api`):
- `prisma/schema.prisma` e `prisma/migrations/20261217163345_reservation_series/`: tabela `ReservationSeries` e `Reservation.seriesId` (migração só adiciona; reservas existentes ficam com `seriesId` nulo).
- `src/reservations/reservation-series.ts`: regras puras, sem banco: `expandOccurrences`, `checkNewSeries`, `partitionByConflict`, `findConflicts` (derivada de `partitionByConflict`) e `selectCancellable`.
- `src/reservations/reservation-rules.ts`: violações `SERIES_TOO_LONG`, `START_NOT_IN_PATTERN`, `SERIES_NOT_FOUND`, `SERIES_CONFLICT`.
- `src/reservations/reservations.service.ts`: `create` desvia para `createSeries` quando há `recurrence` (validação, prévia com `dryRun`, gravação em transação com `skipConflicts`) e `cancelSeries`.
- `src/reservations/reservation.dto.ts`, `reservation.mapper.ts`, `reservations.controller.ts`: DTOs, Swagger (201 `oneOf`, 200 da prévia, rota de cancelamento com `from`).
- `src/common/error.dto.ts`, `rule-violation.ts`, `all-exceptions.filter.ts`: `conflicts` opcional no corpo de erro (só repassado em respostas < 500).
- `src/telemetry/reservation-metrics.ts`: contador `reservations.series_created`.
- Testes: `reservation-series.spec.ts` (unitários), `reservations-series.e2e.spec.ts` e `reservations.e2e.spec.ts` (integração com banco real).
- Infra de testes: `vitest.config.ts` e `test/` (banco `test.db` separado criado no `globalSetup` com `migrate deploy`, `fileParallelism: false`, MeterProvider real para conferir métricas).

Web (`apps/web`):
- `src/api/types.ts` e `src/api/client.ts`: tipos de série e prévia, `createReservation` com série e `dryRun`, `cancelSeries`.
- `src/time.ts`: `businessDateOf`, `businessDayOfWeek`, `addDaysToDate` (fuso de São Paulo).
- `src/pages/AgendaPage.tsx`: "Repetir", "Ver datas", "Confirmar série", "Reservar só as livres", datas não salvas e prévia refeita quando a confirmação recebe 409.
- `src/pages/MyReservationsPage.tsx`: selo "Série" e "Cancelar esta", "Esta e as próximas", "Série inteira".
- Infra de testes: `vite.config.ts` (jsdom) e `src/test/` (`render`, `mockApi`).

## Desvios e decisões de integração

1. **`partitionByConflict` duplicada.** As tarefas 07 e 08 rodaram em paralelo e cada uma criou a sua. No merge ficou a da 07; a da 08 e seus 3 testes unitários saíram, substituídos pelos 4 testes da 07. `findConflicts` passou a ser derivada dela.
2. **Trava provisória da tarefa 07 removida.** A 07 recusava `skipConflicts: true` fora do `dryRun` (com teste), porque a 08 ainda não existia no seu ponto de partida. Como a 08 já estava integrada, o merge removeu a trava e o teste. `skipConflicts` funciona na criação, como pede a especificação.
3. **Correção fora do plano no Swagger.** A tarefa 07 encontrou `/api/docs-json` respondendo 500 por referência circular no `id` nulo da prévia. Corrigido com `@ApiProperty({ type: String, nullable: true })` em `reservation.dto.ts`.
4. **Métricas sem Grafana.** O Docker não estava rodando no ambiente, então o `lgtm` não subiu. As métricas foram validadas com `OTEL_METRICS_EXPORTER=console` (saída em `../evidencias/agendamento-recorrente/metricas.txt`). O dashboard do Grafana não foi conferido.
5. **Merges com conflito.** Ondas 4 e 5 tiveram conflitos aditivos (mesmos arquivos, trechos diferentes): `reservation-series.ts` e specs, DTO, mapper, controller, service, `client.ts`, `types.ts`, `time.ts`. Todos resolvidos mantendo os dois lados; os testes de cada tarefa continuaram passando após cada merge. No merge da tarefa 01, o `pnpm-lock.yaml` foi regenerado e conferido com `pnpm install --frozen-lockfile`.
6. **Rodapé dos commits.** A maioria dos commits de tarefa saiu com `Co-Authored-By: Claude Haiku 5.5` em vez do rodapé pedido. O histórico não foi reescrito.

## Pontos em aberto (registrados na validação, não reprovados)

- "Até" digitado além de +84 dias é bloqueado (nada é enviado), mas a tela não mostra mensagem.
- `INVALID_RANGE` da série devolve "end must be after start", sem mencionar `until`.
- A confirmação de cancelamento usa `window.confirm` nativo.
- Não testado em caixa-preta: a regra de ocorrências que já começaram (coberta por testes de integração) e o cancelamento avulso de uma ocorrência já cancelada.

## Estado do ambiente local

O `apps/api/dev.db` de quem rodou esta execução ficou com reservas de teste de fevereiro a dezembro de 2027, criadas nas demonstrações das ondas 3 a 6 e na validação (lista em `validacao.md`). Nada foi apagado. Para começar limpo, rode `pnpm db:setup` num banco novo; não apague o `dev.db` de um aluno sem perguntar.
