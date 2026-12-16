# Validação: busca de salas disponíveis

Validação caixa-preta por subagente independente, sem contexto do projeto (chamadas HTTP com curl e tela com Playwright, deviceScaleFactor 2). Rodada final: 2.

Rodada 1 reprovou um critério: o Swagger de `GET /rooms/available` não listava os parâmetros nem as respostas 400/422. Corrigido em `7d15967`. A rodada 2 foi feita com um subagente novo, sem contexto, e validou essa correção.

## Critérios de pronto

| Critério | Resultado | Evidência |
|---|---|---|
| `GET /rooms/available` implementado, validado e documentado no Swagger (`@ApiTags('rooms')`) | APROVADO | Respostas 200, 400 e 422 conforme o cenário 5. Em `/api/docs-json`: tag `rooms`, parâmetros date/start/end/people, respostas 200/400/422. |
| Testes da regra de disponibilidade passando com `pnpm --filter api test` | APROVADO | 1 arquivo, 14 testes passaram (exit 0). Ver `testes.txt`. |
| `pnpm lint` e `pnpm --filter web build` sem erros | APROVADO | Ambos com exit 0. Ver `lint-build.txt`. |
| Página "Encontrar sala" no menu, buscando e reservando de ponta a ponta | APROVADO | Link "Encontrar sala" no menu, em `/encontrar-sala`. Busca, reserva pela tela e conferência em "Minhas reservas" (cenário 7). |
| Caso do seed: 5 pessoas, 14:00–16:00, Caatinga (6), Atlântico (8), Cerrado (12), Auditório Amazônia (40), sem Pantanal | APROVADO | API (2027-01-11, people=5): 200 com essas 4 salas, nessa ordem, sem Pantanal. Tela: mesma lista e ordem (`02-resultados.png`). |
| Nenhuma alteração em `schema.prisma` nem nas migrações | REPROVADO pelo subagente; verificado por mim | O subagente não tem acesso ao código e marcou como não verificável pela caixa-preta. Verificação feita com `git diff`: `git diff --stat a3f0f3b -- apps/api/prisma` não retorna nada. |

## Cenários obrigatórios

| # | Cenário | Resultado | Evidência |
|---|---|---|---|
| 1 | Caso do seed (2027-01-11, 14:00–16:00, 5 pessoas), API e tela | APROVADO | `api.txt`; `02-resultados.png` |
| 2 | Sala some depois de reservada no mesmo período | APROVADO | 2027-01-12: Cerrado sai da busca após POST /reservations → 201. |
| 3 | Reserva que só encosta no período não bloqueia | APROVADO | Caatinga 12:00–14:00 e Atlântico 16:00–18:00 permanecem na busca 14:00–16:00. |
| 4 | Reserva cancelada não bloqueia | APROVADO | Auditório 2027-01-13 volta à busca após cancelamento pela dona (200, CANCELLED). Cancelamento por outra pessoa → 403. |
| 5 | Erros 400/422, GET e POST, com curl | APROVADO | 400: desalinhado, fim antes do início, mais de 4 h, fora do expediente. 422: data passada. POST inválido não cria reserva. |
| 6 | Lista vazia | APROVADO | `people=1000` → 200 `[]`. Tela: "Nenhuma sala disponível para esse horário." (`03-sem-resultado.png`). |
| 7 | Reservar pela tela e ver em "Minhas reservas" | APROVADO | Sala Pantanal 2027-01-15 10:00–11:00: mensagem de sucesso (`05-confirmacao-reserva.png`) e reserva listada (`06-minhas-reservas.png`). |
| 8 | Datas futuras sem reservas, conferidas antes | APROVADO | Datas 2027-01-11 a 01-15, consultadas antes de cada teste. |
| 9 | Swagger: tag, parâmetros e respostas de `GET /rooms/available` | APROVADO | `/api/docs-json`. |

## Comandos

- `pnpm --filter api test`: passou (14/14).
- `pnpm lint`: passou (exit 0).
- `pnpm --filter web build`: passou (exit 0).

## Observações

- A tela de erro mostra a mensagem bruta da API, em inglês (ex.: "end must be after start"), junto com o traceId. A tarefa pede a mensagem da regra violada, então foi mantido assim. Se quiser textos em português, é um ajuste de front.
- Os testes criaram reservas no `dev.db` de desenvolvimento, nas datas 2027-01-12, 01-13 e 01-15, e em 2026-12-21 e 12-22 da rodada 1. Nenhuma foi apagada.
