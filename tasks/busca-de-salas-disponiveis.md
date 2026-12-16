# Tarefa: busca de salas disponíveis

## Objetivo

O usuário informa **data**, **horário de início e fim** e **número de pessoas**. O sistema lista as salas que comportam o grupo e estão livres durante todo o período. Cada sala da lista pode ser reservada direto dali.

As decisões abaixo foram tomadas com a pessoa responsável pelo projeto. Siga-as sem reabrir a discussão. Se algo não estiver coberto aqui, pergunte antes de decidir.

## Decisões tomadas

| # | Tema | Decisão |
|---|------|---------|
| 1 | Período | O usuário informa **início e fim** (ex.: 14:00–16:00). Não há busca por duração. |
| 2 | Regras | Valem as regras atuais de `checkNewReservation`: blocos de 30 min, no máximo 4 h, entre 08:00 e 20:00 (America/Sao_Paulo), no mesmo dia e no futuro. |
| 3 | Filtros extras | Nenhum: sem filtro por andar, localização ou nome. |
| 4 | Capacidade | Entra a sala com `capacity >= pessoas`, **sem limite superior**. Ordenação por capacidade crescente e, em caso de empate, por nome. Salas com `capacity` nula ficam de fora. |
| 5 | Sem resultado | Mostrar apenas uma mensagem simples. Não sugerir outros horários nem outras salas. |
| 6 | Ocupação parcial | Se a sala tem qualquer reserva `CONFIRMED` que se sobreponha ao período, ela é **indisponível** e não aparece na lista. |
| 7 | Ação | Cada resultado tem um botão **"Reservar"**. Ele pede confirmação e cria a reserva com `POST /reservations` (endpoint que já existe). |
| 8 | Nº de pessoas | **Não é armazenado** e **não é validado** na criação da reserva. Serve apenas como filtro da busca. Não altere o schema, não crie migração e não mude `CreateReservationDto`. |
| 9 | Interface | Página nova **"Encontrar sala"** na rota `/encontrar-sala`, no menu. |
| 10 | Escopo | Somente salas (`type = ROOM`). Equipamentos ficam de fora. |
| 11 | Qualidade | **Testes automatizados** para a regra de disponibilidade são obrigatórios. Uma métrica no Grafana é **opcional**: só faça se sobrar tempo e mantenha o padrão de `telemetry/reservation-metrics.ts`. |

## Contexto do código

- Monorepo pnpm com `apps/api` (NestJS + Prisma/SQLite, porta 3001) e `apps/web` (React + Vite + TanStack Query + react-router, porta 5173). O front chama a API pelo prefixo `/api`.
- `apps/api/prisma/schema.prisma`: `Resource` (tipo `ROOM` ou `EQUIPMENT`, com `capacity Int?`) e `Reservation` (`startAt`, `endAt`, `status` `CONFIRMED`/`CANCELLED`).
- `apps/api/src/reservations/reservation-rules.ts`: `checkNewReservation(start, end, now)`, `VIOLATIONS`, `BUSINESS_TZ` e `businessDayRange(date)`. Use `violationError` (`src/common/rule-violation.ts`) para devolver os erros no formato padrão.
- `apps/api/src/reservations/reservations.service.ts`: a sobreposição é checada com `status: 'CONFIRMED', startAt: { lt: end }, endAt: { gt: start }`. Use o **mesmo critério** na busca.
- `apps/api/src/resources/resource.dto.ts`: `ResourceDto` e `DayQueryDto`, que mostra a validação de `date` no formato `YYYY-MM-DD`.
- Todas as rotas exigem o header `X-User-Id` (`UserGuard`). A busca também exige; não marque a rota como `@Public`.
- Front: rotas em `apps/web/src/main.tsx`; menu no array `NAV` de `apps/web/src/components/Layout.tsx`; chamadas HTTP em `apps/web/src/api/client.ts` (`createReservation` já existe); queries em `apps/web/src/api/queries.ts`; utilitários de fuso em `apps/web/src/time.ts` (`atBusinessTime`, `todayInBusinessTz`, `formatTime`). `AgendaPage.tsx` serve de referência para o `useMutation` de reserva, a invalidação de `reservationsKey` e as mensagens de erro (`ErrorMessage`).
- **Não há framework de testes** no projeto. Adicione um ao `apps/api` (sugestão: Vitest) com um script `test` no `package.json`.

## Parte 1: API

### Endpoint

```
GET /rooms/available?date=YYYY-MM-DD&start=HH:mm&end=HH:mm&people=N
```

- `date`: dia em America/Sao_Paulo, com a mesma validação do `DayQueryDto`.
- `start` e `end`: hora local em America/Sao_Paulo no formato `HH:mm` (regex `^\d{2}:\d{2}$`).
- `people`: inteiro `>= 1` (`@Type(() => Number)`, `@IsInt()`, `@Min(1)`).
- Resposta `200`: `ResourceDto[]` contendo só salas livres, ordenadas por `capacity` crescente e depois por `name`. Se nenhuma sala servir, a resposta é `[]`, não um erro.
- Erros: converta `date` + `start`/`end` em `Date` com fuso de São Paulo (`TZDate`, como em `businessDayRange`) e rode `checkNewReservation(start, end, new Date())`. Se houver violação, lance `violationError(violation)`. Assim a busca devolve os mesmos 400/422 da criação de reserva.

### Estrutura sugerida

- `apps/api/src/rooms/rooms.controller.ts`: `RoomsController` com `@ApiTags('rooms')` e `@Controller('rooms')`, registrado em `app.module.ts`.
- `apps/api/src/rooms/room.dto.ts`: `AvailableRoomsQueryDto`.
- Lógica testável sem banco, em uma função pura, por exemplo em `apps/api/src/rooms/room-availability.ts`:
  - `toBusinessInstant(date: string, time: string): Date`
  - `filterAvailableRooms(rooms, reservations, start, end, people)`: aplica capacidade, sobreposição e ordenação.
- Consulta ao banco: salas com `type: 'ROOM'` e `capacity >= people`, mais as reservas `CONFIRMED` dessas salas que se sobrepõem ao período (ou um `where: { reservations: { none: {...} } }` do Prisma). Em qualquer caso, o critério de sobreposição deve ser idêntico ao do `ReservationsService`.

### Testes (obrigatórios)

Cubra no mínimo:

1. Sala com capacidade menor que `people` é excluída. Capacidade igual a `people` é incluída.
2. Sala com reserva `CONFIRMED` sobreposta (total ou parcial) é excluída.
3. Reserva que **encosta** no período (termina exatamente no `start` ou começa exatamente no `end`) **não** bloqueia a sala.
4. Reserva `CANCELLED` não bloqueia a sala.
5. Ordenação por capacidade crescente, com desempate por nome.
6. Conversão de `date` + `HH:mm` para o instante correto em America/Sao_Paulo.
7. Violações repassadas: horário desalinhado, fim antes do início, mais de 4 h, fora do expediente, no passado.

## Parte 2: front

### Página `/encontrar-sala`

- Arquivos `apps/web/src/pages/FindRoomPage.tsx` e `FindRoomPage.module.css`. Registre a rota em `main.tsx` e adicione `{ to: '/encontrar-sala', label: 'Encontrar sala' }` ao `NAV`.
- Formulário com:
  - **Data**: `<input type="date">`, padrão `todayInBusinessTz()`.
  - **Início** e **Fim**: `<select>` com horários de 30 em 30 min entre 08:00 e 20:00.
  - **Pessoas**: `<input type="number" min="1">`.
  - Botão **"Buscar"**. A busca roda só ao enviar o formulário, não a cada tecla.
- Em `client.ts`, crie `getAvailableRooms({ date, start, end, people })`. Em `queries.ts`, crie `availableRoomsQuery(...)` com `queryKey` sob `reservationsKey`, por exemplo `[...reservationsKey, 'available-rooms', date, start, end, people]`. Assim, criar ou cancelar uma reserva invalida a busca automaticamente.
- Estados:
  - Carregando: `<Message>Carregando…</Message>`.
  - Erro da API: `<ErrorMessage>`, com a mensagem de regra violada.
  - Lista vazia: `<Message>Nenhuma sala disponível para esse horário.</Message>`.
  - Resultados: nome, capacidade e localização de cada sala, mais o botão **"Reservar"**.
- **Reservar**: pedir confirmação (ex.: "Reservar Sala Atlântico em 20/12/2026, 14:00–16:00?"), chamar `createReservation({ resourceId, start, end })` via `useMutation` e invalidar `reservationsKey` no sucesso. Mostre uma mensagem de sucesso com link para `/minhas-reservas`. Se der erro (ex.: 409, quando a sala foi reservada por outra pessoa no meio tempo), mostre `ErrorMessage`. A lista se atualiza sozinha pela invalidação.

## Fora do escopo

- Armazenar ou validar o número de pessoas na reserva. Nenhuma migração.
- Busca por duração, sugestão de horários alternativos, filtro por andar ou localização.
- Equipamentos.
- Mudanças nas regras de negócio existentes.

## Critérios de pronto

- [ ] `GET /rooms/available` implementado, validado e documentado no Swagger (`@ApiTags('rooms')`).
- [ ] Testes da regra de disponibilidade passando com `pnpm --filter api test` (ou o script equivalente criado).
- [ ] `pnpm --filter api lint` e `pnpm --filter web lint` sem erros, e `pnpm --filter web build` compilando.
- [ ] Página "Encontrar sala" no menu, buscando e reservando de ponta a ponta com `pnpm dev`.
- [ ] Com o seed: 5 pessoas, em um dia útil futuro sem reservas, entre 14:00 e 16:00, a lista mostra Caatinga (6), Atlântico (8), Cerrado (12) e Auditório Amazônia (40), nessa ordem, e não mostra Pantanal (4).
- [ ] Nenhuma alteração em `schema.prisma` nem nas migrações.
