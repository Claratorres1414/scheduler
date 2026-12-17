# 03: Corpo de erro com `conflicts` opcional

**Objetivo:** fazer o `AllExceptionsFilter` repassar o campo opcional `conflicts` quando a exceção o trouxer, para que o 409 de série possa listar as ocorrências em conflito. Respostas de erro atuais não mudam.

**Depende de:** nenhuma (pode começar já, em paralelo com 01 e 02).

## Escopo

Entra:
- `ErrorDto` ganha `conflicts?: { start: Date; end: Date }[]` (documentado no Swagger como opcional).
- Uma forma de criar a exceção com `conflicts` a partir de uma violação, por exemplo um segundo parâmetro opcional em `violationError` (`violationError({ kind: 'CONFLICT' }, { conflicts })`).
- `AllExceptionsFilter` passa a incluir `conflicts` no JSON **somente** quando presente no corpo da `HttpException`. Os demais campos extras continuam descartados.

Fica de fora:
- Quem lança o 409 com `conflicts` (tarefa 04).
- Mudanças no front (o `ApiError` ganha `conflicts` na tarefa 08).

## Arquivos afetados

- `apps/api/src/common/error.dto.ts`
- `apps/api/src/common/rule-violation.ts`
- `apps/api/src/common/all-exceptions.filter.ts`
- `apps/api/src/common/all-exceptions.filter.spec.ts` (novo)

## Critérios de aceite

- [ ] Um 409 de reserva avulsa (`POST /reservations` em horário ocupado) continua com exatamente `statusCode`, `error`, `message`, `traceId`, sem chave `conflicts`.
- [ ] Erros 400 de validação (`class-validator`) continuam com o mesmo corpo.
- [ ] O schema `ErrorDto` em `/api/docs-json` mostra `conflicts` opcional, com itens `{ start, end }`.
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes

Em `all-exceptions.filter.spec.ts` (Vitest, com `ArgumentsHost` e `Response` falsos):
- Exceção com `conflicts` → o JSON tem `conflicts` com as datas.
- Exceção sem `conflicts` → o JSON não tem a chave.
- Exceção com outro campo extra qualquer → o campo não aparece.
