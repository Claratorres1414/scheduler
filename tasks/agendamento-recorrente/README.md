# Agendamento recorrente: plano de implementação

Plano derivado de [`../agendamento-recorrente.md`](../agendamento-recorrente.md). As decisões da especificação estão fechadas. As respostas às perguntas do plano estão em [Respostas incorporadas](#respostas-incorporadas); o que ainda falta está em [Perguntas em aberto](#perguntas-em-aberto).

## Regras para todas as tarefas

- **TDD**: em cada tarefa, os testes listados em "Testes" são escritos primeiro e vistos falhando, depois vem o código que os faz passar, depois a refatoração.
- Toda tarefa deixa `pnpm --filter api test`, `pnpm --filter web test` (a partir da 02), `pnpm lint` e `pnpm --filter web build` passando.
- A API responde sob o prefixo `/api` (`localhost:3001/api/...`).

## Ordem

| # | Tarefa | Depende de | Paralelo com |
|---|--------|------------|--------------|
| 01 | [Infraestrutura de testes de integração da API](01-infra-testes-api.md) | — | 02, 04, 05 |
| 02 | [Infraestrutura de testes do front](02-infra-testes-web.md) | — | 01, 03, 04, 05 |
| 03 | [Migração `ReservationSeries` e `seriesId` nas respostas](03-migracao-serie.md) | 01 | 02, 04, 05 |
| 04 | [Regras puras da série (`expandOccurrences`, `checkNewSeries`)](04-regras-puras-serie.md) | — | 01, 02, 03, 05 |
| 05 | [Corpo de erro com `conflicts` opcional](05-filtro-erro-conflicts.md) | — | 01, 02, 03, 04 |
| 06 | [Criar série semanal via API, tudo ou nada](06-criar-serie-tudo-ou-nada.md) | 01, 03, 04, 05 | 02 |
| 07 | [Prévia da série com `dryRun=true`](07-previa-dry-run.md) | 06 | 08, 09 |
| 08 | [Criar só as livres com `skipConflicts`](08-skip-conflicts.md) | 06 | 07, 09 |
| 09 | [Cancelar série via API (inteira ou desde `from`)](09-cancelar-serie-api.md) | 06 | 07, 08 |
| 10 | [Agenda: "Repetir" com prévia e "Confirmar série"](10-agenda-repetir-previa.md) | 02, 07 | 08, 09, 12 |
| 11 | [Agenda: "Reservar só as livres", datas não salvas e corrida](11-agenda-conflitos.md) | 08, 10 | 12 |
| 12 | [Minhas reservas: selo "Série" e três formas de cancelar](12-minhas-reservas-serie.md) | 02, 09 | 10, 11 |
| 13 | [Validação caixa-preta com evidências](13-validacao-caixa-preta.md) | 01–12 | — |

07, 08 e 09 são independentes, mas as três mexem em `reservations.service.ts`, `reservations.controller.ts` e no mesmo arquivo de testes de integração: em paralelo, espere conflitos de merge simples.

## Grafo de dependências

```mermaid
graph TD
  T01[01 Infra testes API] --> T03[03 Migração + seriesId]
  T01 --> T06
  T02[02 Infra testes web] --> T10
  T02 --> T12
  T03 --> T06
  T04[04 Regras puras + testes] --> T06
  T05[05 Erro com conflicts] --> T06
  T06[06 Criar série, tudo ou nada] --> T07[07 dryRun]
  T06 --> T08[08 skipConflicts]
  T06 --> T09[09 Cancelar série API]
  T07 --> T10[10 Agenda: Repetir + prévia]
  T08 --> T11[11 Agenda: só as livres + corrida]
  T10 --> T11
  T09 --> T12[12 Minhas reservas]
  T11 --> T13[13 Validação]
  T12 --> T13
```

Caminho mais longo: 01 → 03 → 06 → 07 → 10 → 11 → 13.

## Cobertura dos critérios de pronto

| Critério de pronto | Tarefa(s) | Validado em |
|---|---|---|
| Migração criada e aplicando sobre um `dev.db` existente sem perda de dados | 03 | 13 |
| `POST /reservations` com `recurrence`, `dryRun` e `skipConflicts` funcionando e documentado no Swagger | 06 (`recurrence`), 07 (`dryRun`), 08 (`skipConflicts`) | 13 |
| `POST /reservations/series/:id/cancel` com e sem `from`, documentado | 09 | 13 |
| 409 com `conflicts` no corpo | 05 (filtro e `ErrorDto`), 06 (tudo ou nada), 08 (todas puladas) | 13 |
| Testes da Parte 2 passando com `pnpm --filter api test`, sem quebrar os existentes | 04 (infra de integração em 01) | todas; 13 |
| `pnpm lint` sem erros e `pnpm --filter web build` compilando | todas | 13 |
| Agenda criando série com prévia e Minhas reservas cancelando nos três modos, de ponta a ponta com `pnpm dev` | 10, 11 (Agenda), 12 (Minhas reservas) | 13 |
| Métricas `created`, `conflicts`, `cancelled` (por ocorrência) e `series_created` | 06 (`created`, `conflicts`, `series_created`), 08 (com pulos), 09 (`cancelled`) | 13 |
| Validação caixa-preta com evidências em `tasks/evidencias/agendamento-recorrente/` | 13 | — |

## Cobertura dos testes obrigatórios

Todos em `apps/api/src/reservations/reservation-series.spec.ts`, na tarefa **04**.

| # | Teste | Tarefa |
|---|-------|--------|
| 1 | Semanal simples: terça e quinta, 3 semanas → 6 ocorrências em ordem | 04 |
| 2 | `interval: 2` pula as semanas ímpares | 04 |
| 3 | `until` entra na série | 04 |
| 4 | Dias anteriores a `start` na primeira semana não entram | 04 |
| 5 | Hora local de SP preservada em todas as ocorrências | 04 |
| 6 | `START_NOT_IN_PATTERN` | 04 |
| 7 | `SERIES_TOO_LONG` acima de 12 semanas e de 50 ocorrências; limite exato passa | 04 |
| 8 | `until` antes de `start` → `INVALID_RANGE` | 04 |
| 9 | Violação da primeira ocorrência repassada (desalinhado, passado) | 04 |

Além dos obrigatórios, por causa do TDD: testes de caracterização (01, 02), integração de cada endpoint (03, 06–09), filtro de erro (05), funções puras de conflito e cancelamento (06, 07, 09) e testes de tela com Testing Library (10–12).

## Respostas incorporadas

| # | Pergunta | Resposta | Onde entrou |
|---|----------|----------|-------------|
| P1 | Campos das ocorrências na prévia | A prévia serve para validar se o recurso está livre nos dias antes de salvar a série. Leitura do plano: cada item da prévia é só `{ start, end }` (recurso e usuário já estão na série). | 07, 10 |
| P2 | Datas puladas com `skipConflicts` | O usuário precisa ver quais datas não foram salvas. | 08, 11 |
| P4 | `skipConflicts: true` antes da tarefa 08 | Recusado com 400. | 06, 08 |
| P5 | Campo "Até" | Limitado ao período permitido: da data da reserva até +84 dias. | 10 |
| P6 | Corrida (409) na confirmação | O usuário confirma de novo depois da nova prévia. | 11 |
| P7 | Testes no front | O desenvolvimento é TDD: entraram as tarefas 01 e 02 de infraestrutura e testes escritos primeiro em todas as tarefas. | todas |

## Perguntas em aberto

1. **P2 (parte das métricas).** As datas puladas com `skipConflicts: true`, numa criação que deu certo, somam em `reservations.conflicts`? E a prévia (`dryRun`) emite alguma métrica? Bloqueia o teste de métricas da 07 e da 08.
2. **P3. Mensagem do 409 de série.** Hoje o 409 da reserva avulsa vem da API como `{"statusCode":409,"error":"Conflict","message":"Resource already booked for this time range","traceId":"..."}`. A Agenda não mostra esse texto: no 409 ela troca a mensagem por "Este horário acabou de ser reservado por outra pessoa." e fecha o formulário. Para a série, falta decidir: (a) a API reaproveita a mesma violação `CONFLICT`, com a mesma mensagem, e acrescenta `conflicts`; ou (b) cria uma mensagem própria de série. E, na Agenda, se o 409 de série mostra um texto próprio em português com as datas de `conflicts`. Bloqueia a mensagem do 409 na 06 e o texto do erro na 10.
