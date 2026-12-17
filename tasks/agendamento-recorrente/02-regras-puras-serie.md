# 02: Regras puras da série (`expandOccurrences` e `checkNewSeries`)

**Objetivo:** implementar, sem acesso ao banco, a expansão semanal das ocorrências e a validação da série, com os 9 testes obrigatórios da especificação. Tudo o que a API faz com séries passa por essas funções.

**Depende de:** nenhuma (pode começar já, em paralelo com 01 e 03).

## Escopo

Entra:
- Arquivo novo `apps/api/src/reservations/reservation-series.ts` com:
  - Tipo `DayOfWeek` (`MON`…`SUN`), exportado para ser reutilizado pelo DTO da tarefa 04.
  - `expandOccurrences({ start, end, daysOfWeek, interval, until })` seguindo a Parte 2: semana de referência seg–dom em SP, semanas `0, interval, 2·interval…`, dias com data local `>= data de start` e `<= until`, hora local de `start` e mesma duração, ordem cronológica. Todo cálculo de data local com `TZDate` e `BUSINESS_TZ`; montar cada instante com `new TZDate(ano, mês, dia, hora, minuto, BUSINESS_TZ)`, nunca somando `7 * 24h` a um instante UTC.
  - `checkNewSeries(...)` devolvendo `RuleViolation | null` na ordem exata da Parte 2 (primeira ocorrência → `START_NOT_IN_PATTERN` → `until` antes de `start` = `INVALID_RANGE` → `SERIES_TOO_LONG` → cada ocorrência).
- Em `reservation-rules.ts`, as violações novas em `VIOLATIONS`, com status e mensagens exatas da especificação: `SERIES_TOO_LONG` (400), `START_NOT_IN_PATTERN` (400), `SERIES_NOT_FOUND` (404).

Fica de fora:
- Checagem de conflito (depende do banco; fica na tarefa 04).
- DTOs, controller e service.

## Arquivos afetados

- `apps/api/src/reservations/reservation-series.ts` (novo)
- `apps/api/src/reservations/reservation-series.spec.ts` (novo)
- `apps/api/src/reservations/reservation-rules.ts`

## Critérios de aceite

- [ ] `pnpm --filter api test` roda `reservation-series.spec.ts` com todos os casos abaixo passando, e os testes existentes (`room-availability.spec.ts`) continuam passando.
- [ ] As funções não importam `PrismaService` nem nada de `generated/prisma/client` (só tipos/enums, se preciso).
- [ ] `pnpm lint` e `pnpm --filter web build` passam.

## Testes

Em `reservation-series.spec.ts` (siga o estilo de `src/rooms/room-availability.spec.ts`, com `now` fixo passado como argumento):

1. Semanal simples: terça e quinta, 3 semanas → 6 ocorrências na ordem certa.
2. `interval: 2` pula as semanas ímpares.
3. `until` entra na série: há uma ocorrência exatamente na data `until`.
4. Dias de `daysOfWeek` anteriores a `start` na primeira semana não entram (ex.: `start` numa quinta com `TUE,THU` não gera a terça daquela semana).
5. Hora local preservada: toda ocorrência começa no mesmo `HH:mm` em America/Sao_Paulo (verificar com `TZDate`/`format` em `BUSINESS_TZ`).
6. `START_NOT_IN_PATTERN` quando o dia de `start` não está em `daysOfWeek`.
7. `SERIES_TOO_LONG` acima de 12 semanas e acima de 50 ocorrências; e os dois casos no limite exato (última ocorrência a 84 dias; exatamente 50 ocorrências) passam.
8. `until` antes da data de `start` → `INVALID_RANGE`.
9. Violação da primeira ocorrência repassada: desalinhado → `MISALIGNED`; no passado → `IN_THE_PAST`.

Recomendado também: a ordem das checagens (ex.: série desalinhada **e** fora do padrão devolve `MISALIGNED`, não `START_NOT_IN_PATTERN`).
