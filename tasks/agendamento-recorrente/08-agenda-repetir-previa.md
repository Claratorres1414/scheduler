# 08: Agenda: "Repetir" com prévia e "Confirmar série"

**Objetivo:** no diálogo de reserva da Agenda, o usuário marca "Repetir", escolhe dias, intervalo e data final, vê as datas com "Ver datas" e cria a série com "Confirmar série" quando não há conflito.

**Depende de:** 05 (e, por consequência, 04). Pode ser feita em paralelo com 07 e 10.

## Escopo

Entra:
- `apps/web/src/api/types.ts`: `DayOfWeek`, `Recurrence`, `ReservationSeries` (com `id: string | null`, `reservations`, `skipped`), e `conflicts?` em `ApiError`.
- `apps/web/src/api/client.ts`: `createReservation` aceita `recurrence` e `dryRun`, converte datas da série (`toReservationSeries`) e preenche `conflicts` no `toApiError`. A chamada avulsa atual continua funcionando.
- `apps/web/src/api/queries.ts`: o que for preciso para a mutação de série (pode ficar no componente, como hoje).
- `BookingForm` em `AgendaPage.tsx`:
  - Caixa "Repetir". Marcada, mostra checkboxes seg–dom com o dia da reserva marcado e travado, "A cada" 1–4 semanas e "Até" (`<input type="date">`).
  - Botão "Ver datas": chama o `dryRun` e lista as datas (`formatDate`/`formatTime` de `time.ts`), com as de `skipped` destacadas.
  - Sem conflito: botão "Confirmar série" envia sem `dryRun`.
  - Com conflito nesta tarefa: as datas aparecem destacadas e só o botão "Cancelar" (fecha a prévia); "Reservar só as livres" vem na 09.
  - Mudar qualquer campo depois da prévia invalida a prévia (precisa "Ver datas" de novo).
  - Sucesso: invalida `reservationsKey` e mostra "N reservas criadas" com link para `/minhas-reservas`.
  - Erros com `ErrorMessage`.
  - Sem "Repetir", o fluxo atual de "Reservar" não muda.
- Dia da semana do slot calculado em SP (helper em `time.ts` se precisar).

Fica de fora:
- "Reservar só as livres" e repetição da prévia no 409 de corrida (tarefa 09).
- Minhas reservas (tarefa 10).
- Busca recorrente em Encontrar sala.

## Arquivos afetados

- `apps/web/src/api/types.ts`
- `apps/web/src/api/client.ts`
- `apps/web/src/api/queries.ts` (se necessário)
- `apps/web/src/pages/AgendaPage.tsx`
- `apps/web/src/pages/AgendaPage.module.css`
- `apps/web/src/time.ts` (se precisar de helper de dia da semana)

## Critérios de aceite

Com `pnpm dev`, em `http://localhost:5173`:

- [ ] Agenda → escolher recurso e uma terça futura → clicar num horário livre → marcar "Repetir": terça aparece marcada e desabilitada.
- [ ] Marcar quinta, "A cada 1", "Até" 3 semanas depois → "Ver datas" lista 6 datas, sem destaque.
- [ ] "Confirmar série" → mensagem "6 reservas criadas" com link; o link abre Minhas reservas com as 6.
- [ ] A grade da Agenda daquele dia mostra o horário ocupado (query invalidada).
- [ ] Repetir o processo no mesmo horário → "Ver datas" mostra as 6 destacadas como conflito, sem "Confirmar série".
- [ ] Erro de regra (ex.: "Até" a mais de 12 semanas) aparece no `ErrorMessage`.
- [ ] Reserva avulsa (sem "Repetir") continua funcionando como antes.
- [ ] `pnpm lint` e `pnpm --filter web build` passam; `pnpm --filter api test` continua passando.

## Testes

O front não tem Vitest configurado; a verificação é manual (critérios acima) e entra nas evidências da tarefa 11.
