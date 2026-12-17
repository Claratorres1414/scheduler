# Agendamento recorrente: plano de implementação

Plano derivado de [`../agendamento-recorrente.md`](../agendamento-recorrente.md). As decisões da especificação estão fechadas; o que ficou ambíguo está em [Perguntas em aberto](#perguntas-em-aberto).

Toda tarefa precisa deixar `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passando.

## Ordem

| # | Tarefa | Depende de | Paralelo com |
|---|--------|------------|--------------|
| 01 | [Migração `ReservationSeries` e `seriesId` nas respostas](01-migracao-serie.md) | — | 02, 03 |
| 02 | [Regras puras da série (`expandOccurrences`, `checkNewSeries`)](02-regras-puras-serie.md) | — | 01, 03 |
| 03 | [Corpo de erro com `conflicts` opcional](03-filtro-erro-conflicts.md) | — | 01, 02 |
| 04 | [Criar série semanal via API, tudo ou nada](04-criar-serie-tudo-ou-nada.md) | 01, 02, 03 | — |
| 05 | [Prévia da série com `dryRun=true`](05-previa-dry-run.md) | 04 | 06, 07 |
| 06 | [Criar só as livres com `skipConflicts`](06-skip-conflicts.md) | 04 | 05, 07 |
| 07 | [Cancelar série via API (inteira ou desde `from`)](07-cancelar-serie-api.md) | 04 | 05, 06 |
| 08 | [Agenda: "Repetir" com prévia e "Confirmar série"](08-agenda-repetir-previa.md) | 05 | 06, 07, 10 |
| 09 | [Agenda: "Reservar só as livres" e conflito de corrida](09-agenda-conflitos.md) | 06, 08 | 10 |
| 10 | [Minhas reservas: selo "Série" e três formas de cancelar](10-minhas-reservas-serie.md) | 07 | 08, 09 |
| 11 | [Validação caixa-preta com evidências](11-validacao-caixa-preta.md) | 01–10 | — |

05, 06 e 07 são independentes, mas as três mexem em `reservations.service.ts` e `reservations.controller.ts`: em paralelo, espere conflitos de merge simples.

## Grafo de dependências

```mermaid
graph TD
  T01[01 Migração + seriesId] --> T04
  T02[02 Regras puras + testes] --> T04
  T03[03 Erro com conflicts] --> T04
  T04[04 Criar série, tudo ou nada] --> T05[05 dryRun]
  T04 --> T06[06 skipConflicts]
  T04 --> T07[07 Cancelar série API]
  T05 --> T08[08 Agenda: Repetir + prévia]
  T06 --> T09[09 Agenda: só as livres + corrida]
  T08 --> T09
  T07 --> T10[10 Minhas reservas: selo + cancelar]
  T08 --> T11[11 Validação caixa-preta]
  T09 --> T11
  T10 --> T11
```

Caminho crítico: 02 → 04 → 05 → 08 → 09 → 11.

## Cobertura dos critérios de pronto

| Critério de pronto | Tarefa(s) | Validado em |
|---|---|---|
| Migração criada e aplicando sobre um `dev.db` existente sem perda de dados | 01 | 11 |
| `POST /reservations` com `recurrence`, `dryRun` e `skipConflicts` funcionando e documentado no Swagger | 04 (`recurrence`), 05 (`dryRun`), 06 (`skipConflicts`) | 11 |
| `POST /reservations/series/:id/cancel` com e sem `from`, documentado | 07 | 11 |
| 409 com `conflicts` no corpo | 03 (filtro e `ErrorDto`), 04 (tudo ou nada), 06 (todas puladas) | 11 |
| Testes da Parte 2 passando com `pnpm --filter api test`, sem quebrar os existentes | 02 | todas; 11 |
| `pnpm lint` sem erros e `pnpm --filter web build` compilando | todas | 11 |
| Agenda criando série com prévia e Minhas reservas cancelando nos três modos, de ponta a ponta com `pnpm dev` | 08, 09 (Agenda), 10 (Minhas reservas) | 11 |
| Métricas `created`, `conflicts`, `cancelled` (por ocorrência) e `series_created` | 04 (`created`, `conflicts`, `series_created`), 06 (`created`/`conflicts` com pulos), 07 (`cancelled`) | 11 |
| Validação caixa-preta com evidências em `tasks/evidencias/agendamento-recorrente/` | 11 | — |

## Cobertura dos testes obrigatórios

Todos em `apps/api/src/reservations/reservation-series.spec.ts`, na tarefa **02**.

| # | Teste | Tarefa |
|---|-------|--------|
| 1 | Semanal simples: terça e quinta, 3 semanas → 6 ocorrências em ordem | 02 |
| 2 | `interval: 2` pula as semanas ímpares | 02 |
| 3 | `until` entra na série | 02 |
| 4 | Dias anteriores a `start` na primeira semana não entram | 02 |
| 5 | Hora local de SP preservada em todas as ocorrências | 02 |
| 6 | `START_NOT_IN_PATTERN` | 02 |
| 7 | `SERIES_TOO_LONG` acima de 12 semanas e de 50 ocorrências; limite exato passa | 02 |
| 8 | `until` antes de `start` → `INVALID_RANGE` | 02 |
| 9 | Violação da primeira ocorrência repassada (desalinhado, passado) | 02 |

Testes extras sugeridos: filtro de erro (03), detecção/partição de conflitos (04–06) e seleção das canceláveis (07), se extraídas como funções puras.

## Perguntas em aberto

Nada aqui foi decidido no plano; a tarefa citada fica bloqueada nesse ponto até haver resposta.

1. **Formato das ocorrências na prévia (05, 08).** A especificação diz que `reservations` no `dryRun` vem "sem `id`". Os demais campos de `ReservationDto` (`status`, `createdAt`, `cancelledAt`, `seriesId`) vêm com valores fictícios (`CONFIRMED`, `null`), vêm ausentes, ou a prévia usa só `{ start, end }`? Isso define o tipo no Swagger e no front.
2. **Métricas em `skipConflicts` e `dryRun` (05, 06).** As ocorrências puladas com `skipConflicts: true` (criação com sucesso) somam em `reservations.conflicts`? E a prévia (`dryRun`) emite alguma métrica, por exemplo `conflicts` pelas datas em conflito, ou nenhuma?
3. **Mensagem do 409 de série (04, 06).** Usa a mesma `VIOLATIONS.CONFLICT` (`'Resource already booked for this time range'`) com `conflicts`, ou uma mensagem própria de série?
4. **`skipConflicts: true` antes da tarefa 06 (04).** Enquanto a 06 não entra, o campo é aceito e ignorado (comporta-se como tudo ou nada) ou recusado com 400? É só um estado intermediário entre PRs, mas muda o contrato durante esse intervalo.
5. **Campo "Até" na Agenda (08).** Começa vazio ou com algum valor (ex.: 4 semanas depois)? O `<input type="date">` deve limitar `min`/`max` (data da reserva até +84 dias) ou deixar a API responder `SERIES_TOO_LONG`?
6. **Corrida na Agenda (09).** Ao receber 409 na confirmação, a especificação manda "repetir a prévia". Se a nova prévia não tiver conflito (a reserva concorrente foi cancelada nesse meio-tempo), o envio é refeito sozinho ou o usuário confirma de novo? O plano assume que o usuário confirma de novo; confirme.
7. **Testes no front.** `apps/web` não tem Vitest configurado e a especificação não pede testes de front. O plano verifica as telas manualmente e na tarefa 11. Se quiser testes de componente, falta uma tarefa de infraestrutura.
