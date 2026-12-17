# 11: Agenda: "Reservar só as livres", datas não salvas e conflito de corrida

**Objetivo:** quando a prévia tem conflitos, o usuário escolhe entre "Reservar só as livres" e "Cancelar", e depois vê exatamente quais datas não foram salvas. Se alguém reservar entre a prévia e o envio (409), a prévia é refeita e o usuário confirma de novo.

**Depende de:** 08 e 10.

## Escopo

Entra:
- Prévia com `skipped`: botões "Reservar só as livres" (`skipConflicts: true`) e "Cancelar". Prévia com todas em conflito: só "Cancelar".
- Sucesso com pulos: "N reservas criadas" com link para `/minhas-reservas` **e a lista das datas que não foram salvas** (resposta P2), a partir de `skipped` da resposta.
- 409 ao enviar ("Confirmar série" ou "Reservar só as livres"): refazer a prévia com os mesmos dados, mostrar as datas atualizadas com aviso de que a agenda mudou, e **esperar o usuário confirmar de novo** (resposta P6), mesmo que a nova prévia venha sem conflito.

Fica de fora:
- Minhas reservas (12).

## Arquivos afetados

- `apps/web/src/pages/AgendaPage.tsx`, `apps/web/src/pages/AgendaPage.module.css`
- `apps/web/src/pages/AgendaPage.test.tsx`

## Critérios de aceite

- [ ] Reservar avulso uma das quintas; montar a série terça/quinta no mesmo horário → "Ver datas" destaca essa quinta e mostra "Reservar só as livres" e "Cancelar".
- [ ] "Reservar só as livres" → "5 reservas criadas" e a quinta listada como não salva; Minhas reservas lista as 5.
- [ ] "Cancelar" fecha a prévia sem gravar nada.
- [ ] Corrida: prévia sem conflito, reservar uma das datas por `curl` em outro terminal, "Confirmar série" → a prévia é refeita mostrando a data em conflito, nada é gravado, e nada é enviado sem novo clique.
- [ ] `pnpm --filter web test`, `pnpm lint` e `pnpm --filter web build` passam; `pnpm --filter api test` continua passando.

## Testes (escrever antes, vermelho → verde)

`AgendaPage.test.tsx`:
- Prévia com 1 em `skipped` → mostra "Reservar só as livres" e "Cancelar"; clicar envia `skipConflicts: true` sem `dryRun`.
- Resposta 201 com `skipped` → "N reservas criadas" e a lista das datas não salvas.
- "Cancelar" → nenhuma chamada de criação.
- Todas em conflito → só "Cancelar".
- 409 na confirmação → nova chamada `dryRun=true`, prévia atualizada e aviso; nenhuma nova chamada de criação sem clique.
