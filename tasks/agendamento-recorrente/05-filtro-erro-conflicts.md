# 05: Corpo de erro com `conflicts` opcional

**Objetivo:** fazer o `AllExceptionsFilter` repassar o campo opcional `conflicts` quando a exceção o trouxer, para que o 409 de série possa listar as ocorrências em conflito. As respostas de erro atuais não mudam.

**Depende de:** nenhuma (pode começar já, em paralelo com 01, 02, 03 e 04).

## Escopo

Entra:
- `ErrorDto` ganha `conflicts?: { start: Date; end: Date }[]` (opcional no Swagger).
- Uma forma de criar a exceção com `conflicts` a partir de uma violação, por exemplo um segundo parâmetro opcional em `violationError` (`violationError({ kind: 'CONFLICT' }, { conflicts })`).
- `AllExceptionsFilter` inclui `conflicts` no JSON **somente** quando presente no corpo da `HttpException`. Outros campos extras continuam descartados.

Fica de fora:
- Quem lança o 409 com `conflicts` (tarefa 06) e o front (tarefa 10).

## Arquivos afetados

- `apps/api/src/common/error.dto.ts`
- `apps/api/src/common/rule-violation.ts`
- `apps/api/src/common/all-exceptions.filter.ts`
- `apps/api/src/common/all-exceptions.filter.spec.ts` (novo)

## Critérios de aceite

- [ ] Um 409 de reserva avulsa continua com exatamente `statusCode`, `error`, `message`, `traceId`, sem chave `conflicts` (o teste de caracterização da tarefa 01, se já entrou, continua verde).
- [ ] Erros 400 de validação continuam com o mesmo corpo.
- [ ] O schema `ErrorDto` em `/api/docs-json` mostra `conflicts` opcional, com itens `{ start, end }`.
- [ ] `pnpm --filter api test`, `pnpm lint` e `pnpm --filter web build` passam.

## Testes (escrever antes, vermelho → verde)

Em `all-exceptions.filter.spec.ts` (Vitest puro, com `ArgumentsHost` e `Response` falsos):
- Exceção com `conflicts` → o JSON tem `conflicts` com as datas.
- Exceção sem `conflicts` → o JSON não tem a chave.
- Exceção com outro campo extra qualquer → o campo não aparece.
