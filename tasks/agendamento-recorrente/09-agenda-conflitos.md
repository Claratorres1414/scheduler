# 09: Agenda: "Reservar só as livres" e conflito de corrida

**Objetivo:** quando a prévia tem conflitos, o usuário escolhe entre "Reservar só as livres" (`skipConflicts: true`) e "Cancelar"; se alguém reservar entre a prévia e o envio (409), a prévia é refeita automaticamente.

**Depende de:** 06 e 08.

## Escopo

Entra:
- No `BookingForm` com "Repetir": se a prévia tiver `skipped`, mostrar "Reservar só as livres" e "Cancelar". "Reservar só as livres" envia com `skipConflicts: true`.
- Sucesso: "N reservas criadas" (N = ocorrências criadas) com link para `/minhas-reservas`; mostrar também quantas foram puladas.
- 409 ao confirmar (corrida, tanto em "Confirmar série" quanto em "Reservar só as livres"): refazer a prévia com os mesmos dados e mostrar as datas atualizadas, com aviso de que a agenda mudou.
- Prévia em que todas conflitam: nenhuma ação de criar, só "Cancelar".

Fica de fora:
- Minhas reservas (10).

## Arquivos afetados

- `apps/web/src/pages/AgendaPage.tsx`
- `apps/web/src/pages/AgendaPage.module.css`

## Critérios de aceite

- [ ] Reservar avulso uma das quintas; montar a série terça/quinta no mesmo horário → "Ver datas" destaca essa quinta e mostra "Reservar só as livres" e "Cancelar".
- [ ] "Reservar só as livres" → "5 reservas criadas" (e 1 pulada); Minhas reservas lista as 5 ocorrências.
- [ ] "Cancelar" fecha a prévia sem gravar nada.
- [ ] Corrida: fazer a prévia sem conflito, reservar uma das datas por `curl` em outro terminal, clicar "Confirmar série" → a prévia é refeita e mostra a data agora em conflito, sem gravar nada.
- [ ] Prévia com todas em conflito → só "Cancelar".
- [ ] `pnpm lint` e `pnpm --filter web build` passam; `pnpm --filter api test` continua passando.

## Testes

Verificação manual; entra nas evidências da tarefa 11.
