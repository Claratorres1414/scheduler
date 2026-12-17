# Tarefa: agendamento recorrente

## Objetivo

O usuário cria de uma vez uma **série semanal** de reservas, por exemplo "Sala Atlântico, toda terça e quinta, 14:00–15:00, até 30/03". Ele vê as datas e os conflitos antes de confirmar e depois cancela uma ocorrência, "esta e as próximas" ou a série inteira.

As decisões abaixo foram tomadas com a pessoa responsável pelo projeto. Siga-as sem reabrir a discussão. Se algo não estiver coberto aqui, pergunte antes de decidir.

## Decisões tomadas

| # | Tema | Decisão |
|---|------|---------|
| 1 | Escopo | Vale para **qualquer recurso** (`ROOM` e `EQUIPMENT`). A API não restringe o tipo. |
| 2 | Padrão | Só **semanal**: um ou mais dias da semana (`MON`…`SUN`) e `interval` de 1 a 4 semanas (padrão 1; 2 = quinzenal). Sem diária, mensal ou RRULE. |
| 3 | Fim da série | `until` é **obrigatório**: data local de SP (`YYYY-MM-DD`) que entra na série. Não há série infinita nem "N ocorrências". |
| 4 | Limite | A última ocorrência fica a no máximo **12 semanas** (84 dias) da data de `start`, e a série tem no máximo **50 ocorrências**. Se passar disso, a resposta é 400 com a violação nova `SERIES_TOO_LONG`. |
| 5 | Modelo de dados | **Materializar**: tabela nova `ReservationSeries`, e cada ocorrência é uma `Reservation` comum com `seriesId` opcional. Conflito, Agenda, Minhas reservas, busca de salas e métricas continuam usando `Reservation`. |
| 6 | Horário | O horário é fixo na **hora local de SP**. `start`/`end` definem a primeira ocorrência e também o horário e a duração de todas. Cada ocorrência passa por `checkNewReservation` e, se falhar, a série inteira é recusada com essa violação. Fim de semana segue permitido. Feriados ficam fora. |
| 7 | Primeira ocorrência | O dia da semana de `start` (em SP) **precisa** estar em `daysOfWeek`. Se não estiver, a resposta é 400 com a violação nova `START_NOT_IN_PATTERN`. |
| 8 | Conflitos | Por padrão é **tudo ou nada**: qualquer ocorrência sobreposta a uma reserva `CONFIRMED` recusa a série com 409 e a lista `conflicts`. Com `skipConflicts: true`, cria as ocorrências livres e devolve as puladas em `skipped`. Se **todas** forem puladas, a resposta é 409 (nenhuma série vazia é criada). |
| 9 | API | **Extensão do `POST /reservations`** com o campo opcional `recurrence`. Sem ele, nada muda. |
| 10 | Prévia | `POST /reservations?dryRun=true` valida, expande e checa conflitos **sem gravar**. Responde 200 com o mesmo formato e nunca devolve 409 por conflito. |
| 11 | Cancelamento | A ocorrência avulsa usa o endpoint atual. O endpoint novo `POST /reservations/series/:id/cancel` cancela a série inteira, ou "esta e as próximas" com `from`. Só o dono pode cancelar. Ocorrências que já começaram ou foram canceladas não mudam. |
| 12 | Edição | **Fora do escopo.** Para mudar uma série, o usuário cancela "daqui pra frente" e cria outra. |
| 13 | Status da série | A série **não tem status próprio**. Ela está ativa enquanto tiver alguma ocorrência futura `CONFIRMED`. |
| 14 | Interface | Na **Agenda**, o diálogo de reserva ganha "Repetir", com prévia antes de confirmar. Em **Minhas reservas**, as ocorrências ganham um selo de série e as três formas de cancelar. A busca recorrente no Encontrar sala fica de fora. |
| 15 | Qualidade | Testes Vitest obrigatórios para a expansão e as regras da série. Métricas: `reservations.created` e `reservations.conflicts` contam **por ocorrência**, mais o contador novo `reservations.series_created`. |

## Contexto do código

- Monorepo pnpm com `apps/api` (NestJS + Prisma/SQLite, porta 3001) e `apps/web` (React + Vite + TanStack Query + react-router, porta 5173).
- `apps/api/src/reservations/reservation-rules.ts`: `checkNewReservation`, `checkCancellation`, `VIOLATIONS`, `BUSINESS_TZ`. Use `TZDate` (`@date-fns/tz`) para todo cálculo de data local. **Não** some `7 * 24h` a um instante UTC: calcule a data local e monte o instante com `new TZDate(ano, mês, dia, hora, minuto, BUSINESS_TZ)`.
- `apps/api/src/reservations/reservations.service.ts`: o critério de sobreposição é `status: 'CONFIRMED', startAt: { lt: end }, endAt: { gt: start }`. Use o **mesmo** critério para cada ocorrência, dentro da mesma `$transaction` que grava.
- `apps/api/src/common/rule-violation.ts` (`violationError`) e `apps/api/src/common/all-exceptions.filter.ts`: hoje o filtro monta o corpo do erro só com `statusCode`, `error`, `message` e `traceId`, e **descarta campos extras**. Para o 409 levar `conflicts`, o filtro precisa repassar esse campo opcional, e `ErrorDto` (`src/common/error.dto.ts`) ganha `conflicts?: { start: Date; end: Date }[]`.
- `apps/api/src/telemetry/reservation-metrics.ts`: siga o padrão para `series_created`.
- Testes: Vitest já configurado (`pnpm --filter api test`). Veja `src/rooms/room-availability.spec.ts` como referência.
- Front: `apps/web/src/api/client.ts`, `queries.ts`, `types.ts`; `pages/AgendaPage.tsx` (diálogo de reserva) e `pages/MyReservationsPage.tsx`; utilitários de fuso em `apps/web/src/time.ts`.

## Parte 1: modelo de dados

Migração nova (`pnpm --filter api exec prisma migrate dev --name reservation_series`). Ela só adiciona tabela e coluna e não apaga dados do `dev.db`.

```prisma
model ReservationSeries {
  id           String        @id @default(uuid())
  resourceId   String
  userId       String
  daysOfWeek   String        // "TUE,THU": SQLite não tem array
  interval     Int           @default(1)
  until        String        // "YYYY-MM-DD", data local de SP, inclusiva
  createdAt    DateTime      @default(now())

  resource     Resource      @relation(fields: [resourceId], references: [id])
  user         User          @relation(fields: [userId], references: [id])
  reservations Reservation[]
}

model Reservation {
  // ...campos atuais...
  seriesId String?
  series   ReservationSeries? @relation(fields: [seriesId], references: [id])

  @@index([seriesId, startAt])
}
```

Inclua as relações inversas em `User` e `Resource`. Horário e duração não ficam na série, porque vêm das próprias ocorrências.

## Parte 2: regras (funções puras)

Em `apps/api/src/reservations/reservation-series.ts` (ou similar), sem acesso ao banco:

- `expandOccurrences({ start, end, daysOfWeek, interval, until }): { start: Date; end: Date }[]`
  - A semana de referência é a semana (seg–dom, em SP) de `start`. Entram as semanas `0, interval, 2·interval, …`.
  - Em cada semana válida, entram os dias de `daysOfWeek` cuja data local é `>= data de start` e `<= until`.
  - Cada ocorrência tem a hora local de `start` e a mesma duração (`end - start`).
  - Ordem cronológica.
- `checkNewSeries(...)`: devolve `RuleViolation | null`, nesta ordem:
  1. `checkNewReservation(start, end, now)` da primeira ocorrência
  2. `START_NOT_IN_PATTERN`
  3. `until` antes da data de `start` → `INVALID_RANGE`
  4. `SERIES_TOO_LONG` (decisão 4)
  5. `checkNewReservation` em cada ocorrência expandida
- Violações novas em `VIOLATIONS`:
  - `SERIES_TOO_LONG`: 400, `'Recurring series cannot exceed 12 weeks or 50 occurrences'`
  - `START_NOT_IN_PATTERN`: 400, `'start must fall on one of the selected days of the week'`
  - `SERIES_NOT_FOUND`: 404, `'Series not found'`

## Parte 3: API

### Criação: `POST /reservations[?dryRun=true]`

Corpo: o `CreateReservationDto` atual mais `recurrence` opcional.

```json
{
  "resourceId": "...",
  "start": "2027-01-05T14:00:00-03:00",
  "end":   "2027-01-05T15:00:00-03:00",
  "recurrence": {
    "daysOfWeek": ["TUE", "THU"],
    "interval": 1,
    "until": "2027-03-30",
    "skipConflicts": false
  }
}
```

Validação do DTO (`RecurrenceDto` com `@ValidateNested` e `@Type`):
- `daysOfWeek`: enum `DayOfWeek`, array não vazio, sem repetição
- `interval`: inteiro de 1 a 4, opcional, padrão 1
- `until`: `YYYY-MM-DD`, como o `DayQueryDto`
- `skipConflicts`: booleano opcional, padrão `false`

`dryRun` é um query param booleano e opcional.

Respostas:

| Caso | Status | Corpo |
|------|--------|-------|
| Sem `recurrence` | 201 | `ReservationDto` (como hoje, agora com `seriesId: null`) |
| `dryRun=true` sem `recurrence` | 400 | `ErrorDto`: a prévia só existe para série |
| Série criada | 201 | `ReservationSeriesDto` |
| `dryRun=true` | 200 | `ReservationSeriesDto` com `id: null`, `reservations` com as ocorrências que **seriam** criadas (sem `id`) e `skipped` com as que estão em conflito, independente de `skipConflicts` |
| Conflito, sem `skipConflicts` | 409 | `ErrorDto` + `conflicts: [{ start, end }]` |
| Todas em conflito, com `skipConflicts` | 409 | `ErrorDto` + `conflicts` |
| Violação de regra | 400 / 404 / 422 | `ErrorDto` |

```ts
class ReservationSeriesDto {
  id: string | null;            // null no dryRun
  resource: ReservationResourceDto;
  user: ReservationUserDto;
  daysOfWeek: DayOfWeek[];
  interval: number;
  until: string;                 // YYYY-MM-DD
  reservations: ReservationDto[];
  skipped: { start: Date; end: Date; reason: 'CONFLICT' }[];
}
```

- `ReservationDto` ganha `seriesId: string | null` em todas as respostas (mapper e `reservationInclude`).
- Swagger: documente a resposta 201 como `oneOf` (`ReservationDto` | `ReservationSeriesDto`) e os erros novos.
- Checagem de conflito e gravação (série + ocorrências) numa **única** `$transaction`.

### Cancelamento da série: `POST /reservations/series/:id/cancel[?from=YYYY-MM-DD]`

- Sem `from`: cancela todas as ocorrências `CONFIRMED` que ainda não começaram.
- Com `from`: cancela só as que começam numa data local `>= from` (e que ainda não começaram).
- 404 `SERIES_NOT_FOUND`; 403 `NOT_OWNER` se a série é de outro usuário.
- Se nenhuma ocorrência é cancelável, a resposta é 200 com a série inalterada (é idempotente).
- Resposta 200: `ReservationSeriesDto` com **todas** as ocorrências da série e o status atualizado. `skipped` vem vazio.
- `reservations.cancelled` conta **por ocorrência** cancelada.
- O `POST /reservations/:id/cancel` atual continua igual e funciona para uma ocorrência de série.

## Parte 4: front

### Agenda: criar série

- No diálogo de confirmar reserva, adicione a caixa **"Repetir"**. Marcada, ela mostra:
  - Dias da semana (checkboxes seg–dom), com o dia da reserva já marcado e travado
  - "A cada" 1–4 semanas
  - "Até" (`<input type="date">`)
- Botão **"Ver datas"**: chama o `dryRun` e lista as datas, com as que estão em conflito destacadas.
- Se houver conflito, aparecem duas ações: **"Reservar só as livres"** (`skipConflicts: true`) e **"Cancelar"**. Sem conflito, **"Confirmar série"**.
- Em caso de sucesso, invalide `reservationsKey` e mostre "N reservas criadas", com link para `/minhas-reservas`.
- Erros: `ErrorMessage`. No 409 de corrida (alguém reservou entre a prévia e o envio), repita a prévia.

### Minhas reservas

- As ocorrências com `seriesId` ganham o selo **"Série"**.
- Ações de uma ocorrência de série: **"Cancelar esta"** (endpoint atual), **"Esta e as próximas"** (`from` = data local da ocorrência) e **"Série inteira"**, cada uma com confirmação.
- Em `client.ts`, `createReservation` aceita `recurrence` e `dryRun`; novo `cancelSeries(id, from?)`. Atualize `types.ts`.

## Testes (obrigatórios)

Em `reservation-series.spec.ts`, cubra no mínimo:

1. Semanal simples: terça e quinta, de 3 semanas → 6 ocorrências na ordem certa.
2. `interval: 2` pula as semanas ímpares.
3. `until` entra na série: uma ocorrência exatamente em `until` existe.
4. Os dias de `daysOfWeek` anteriores a `start` na primeira semana **não** entram.
5. Hora local preservada: toda ocorrência começa no mesmo `HH:mm` em America/Sao_Paulo.
6. `START_NOT_IN_PATTERN` quando o dia de `start` não está nos dias.
7. `SERIES_TOO_LONG` acima de 12 semanas e acima de 50 ocorrências, e o caso no limite exato passa.
8. `until` antes de `start` → `INVALID_RANGE`.
9. Violação da primeira ocorrência repassada (ex.: desalinhado, no passado).

## Fora do escopo

- Edição de série.
- Padrões diário, mensal, RRULE, série sem fim ou por número de ocorrências.
- Feriados e bloqueio de fim de semana.
- Busca recorrente no Encontrar sala.
- Mudanças nas regras de reserva avulsa.

## Critérios de pronto

- [ ] Migração criada e aplicando sobre um `dev.db` existente sem perda de dados.
- [ ] `POST /reservations` com `recurrence`, `dryRun` e `skipConflicts` funcionando e documentado no Swagger.
- [ ] `POST /reservations/series/:id/cancel` com e sem `from`, documentado.
- [ ] 409 com `conflicts` no corpo.
- [ ] Testes da Parte 2 passando com `pnpm --filter api test`, sem quebrar os testes existentes.
- [ ] `pnpm lint` sem erros e `pnpm --filter web build` compilando.
- [ ] Agenda criando série com prévia e Minhas reservas cancelando nos três modos, de ponta a ponta com `pnpm dev`.
- [ ] Métricas `reservations.created`, `reservations.conflicts`, `reservations.cancelled` (por ocorrência) e `reservations.series_created` emitidas.
- [ ] Validação caixa-preta com evidências em `tasks/evidencias/agendamento-recorrente/`.
