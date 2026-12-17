# 10: Agenda: "Repetir" com prévia e "Confirmar série"

**Objetivo:** no diálogo de reserva da Agenda, o usuário marca "Repetir", escolhe dias, intervalo e data final, vê as datas com "Ver datas" e cria a série com "Confirmar série" quando todas estão livres.

**Depende de:** 02 e 07 (e, por consequência, 06). Pode ser feita em paralelo com 08, 09 e 12.

## Escopo

Entra:
- `apps/web/src/api/types.ts`: `DayOfWeek`, `Recurrence`, `ReservationSeries` (com `id: string | null`, `reservations`, `skipped`), item de prévia `{ start, end }`, e `conflicts?` em `ApiError`.
- `apps/web/src/api/client.ts`: `createReservation` aceita `recurrence` e `dryRun`, converte as datas da série e preenche `conflicts` no `toApiError`. A chamada avulsa continua igual.
- `BookingForm` em `AgendaPage.tsx`:
  - Caixa "Repetir". Marcada, mostra checkboxes seg–dom com o dia da reserva marcado e travado, "A cada" 1–4 semanas e "Até" (`<input type="date">`).
  - "Até" limitado ao período permitido (resposta P5): `min` = data da reserva e `max` = data da reserva + 84 dias. A API continua validando.
  - "Ver datas": chama o `dryRun` e lista as datas (`formatDate`/`formatTime` de `time.ts`), com as de `skipped` destacadas.
  - Sem conflito: "Confirmar série" envia sem `dryRun`.
  - Com conflito, nesta tarefa: datas destacadas e só "Cancelar" (fecha a prévia); "Reservar só as livres" vem na 11.
  - Mudar qualquer campo depois da prévia descarta a prévia (precisa "Ver datas" de novo).
  - Sucesso: invalida `reservationsKey` e mostra "N reservas criadas" com link para `/minhas-reservas`.
  - Erros com `ErrorMessage`. No 409 de série, texto próprio em português com as datas de `conflicts` (ex.: "Estas datas já estão reservadas: 04/02 14:00–15:00, …"), no lugar da mensagem da reserva avulsa ("Este horário acabou de ser reservado por outra pessoa."). A tarefa 11 troca esse comportamento por refazer a prévia.
  - Sem "Repetir", o fluxo atual não muda.
- Helpers em `time.ts`: dia da semana em SP (`MON`…`SUN`) e soma de dias numa data `YYYY-MM-DD`.

Fica de fora:
- "Reservar só as livres" e o 409 de corrida (11); Minhas reservas (12); busca recorrente no Encontrar sala.

## Arquivos afetados

- `apps/web/src/api/types.ts`, `apps/web/src/api/client.ts`
- `apps/web/src/pages/AgendaPage.tsx`, `apps/web/src/pages/AgendaPage.module.css`
- `apps/web/src/time.ts`, `apps/web/src/time.test.ts` (novo)
- `apps/web/src/pages/AgendaPage.test.tsx`

## Critérios de aceite

Com `pnpm dev`, em `http://localhost:5173`:

- [ ] Agenda → recurso e uma terça futura → horário livre → "Repetir": terça marcada e desabilitada; "Até" não aceita data antes do dia nem depois de +84 dias.
- [ ] Quinta, "A cada 1", "Até" 3 semanas depois → "Ver datas" lista 6 datas sem destaque → "Confirmar série" → "6 reservas criadas" com link para Minhas reservas, que lista as 6.
- [ ] A grade da Agenda daquele dia passa a mostrar o horário ocupado.
- [ ] No mesmo horário de novo → "Ver datas" destaca as 6 e não mostra "Confirmar série".
- [ ] `pnpm --filter web test`, `pnpm lint` e `pnpm --filter web build` passam; `pnpm --filter api test` continua passando.

## Testes (escrever antes, vermelho → verde)

`time.test.ts`: dia da semana em SP (inclusive perto da meia-noite UTC) e soma de dias.

`AgendaPage.test.tsx` (com o `fetch` falso da 02):
- "Repetir" mostra os controles; o dia do slot vem marcado e desabilitado; `min`/`max` de "Até" corretos.
- "Ver datas" envia `POST /api/reservations?dryRun=true` com `recurrence` correto (`daysOfWeek`, `interval`, `until`) e lista as datas devolvidas.
- Prévia sem `skipped` → "Confirmar série" envia sem `dryRun` e mostra "N reservas criadas" com link para `/minhas-reservas`.
- Prévia com `skipped` → datas destacadas, sem "Confirmar série".
- Alterar um campo após a prévia esconde a prévia.
- 409 de série na confirmação → texto em português listando as datas de `conflicts`.
- Sem "Repetir" → corpo enviado igual ao teste de caracterização da 02.
