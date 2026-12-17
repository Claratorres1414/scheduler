# 01: Infraestrutura de testes de integração da API

**Objetivo:** permitir TDD nos endpoints: testes Vitest que sobem o `AppModule` do Nest contra um banco SQLite de teste e fazem requisições HTTP reais. Os primeiros testes caracterizam o comportamento atual de `POST /reservations` e do cancelamento, e servem de rede de segurança para as tarefas seguintes.

**Depende de:** nenhuma (pode começar já, em paralelo com 02, 04 e 05).

## Escopo

Entra:
- devDependencies em `apps/api`: `@nestjs/testing`, `supertest`, `@types/supertest`, e `unplugin-swc` + `@swc/core`. O esbuild do Vitest não emite `emitDecoratorMetadata`, e sem isso a injeção de dependência do Nest não funciona.
- `apps/api/vitest.config.ts` com o plugin SWC. Os testes puros atuais (`room-availability.spec.ts`) continuam rodando no mesmo `pnpm --filter api test`.
- Banco de teste separado: `DATABASE_URL=file:./test.db` definido na config do Vitest, com um `globalSetup` que aplica as migrações (`prisma migrate reset --force --skip-seed` ou `migrate deploy` num arquivo novo). O `dev.db` do aluno **nunca** é tocado. `*.db` já está no `.gitignore`.
- Prefactor em `main.ts`: extrair `configureApp(app)` (prefixo `api`, `ValidationPipe`) para o teste montar a app igual à de produção. O filtro e o guard já vêm do `AppModule`.
- Helpers em `apps/api/test/` (ou `src/test-utils/`): `createTestApp()`, limpeza das tabelas entre testes e fábricas de `User`/`Resource` (`ROOM` e `EQUIPMENT`).
- Padrão para verificar métricas: `vi.spyOn(reservationMetrics.created, 'add')` etc.
- Testes de caracterização (já devem passar, pois só descrevem o comportamento atual):
  - `POST /api/reservations` → 201; mesmo horário → 409 com `statusCode`, `error`, `message`, `traceId`; desalinhado → 400; passado → 422; recurso inexistente → 404; sem `X-User-Id` → comportamento atual do `UserGuard`.
  - `POST /api/reservations/:id/cancel` → 200; outro usuário → 403; de novo → 422.
  - Métricas `created`, `conflicts`, `cancelled` chamadas com `+1`.

Fica de fora:
- Qualquer mudança de comportamento da API.

## Arquivos afetados

- `apps/api/package.json`, `pnpm-lock.yaml`
- `apps/api/vitest.config.ts` (novo)
- `apps/api/test/global-setup.ts`, `apps/api/test/app.ts`, `apps/api/test/fixtures.ts` (novos; nomes sugeridos)
- `apps/api/src/main.ts` (extrair `configureApp`)
- `apps/api/src/reservations/reservations.e2e.spec.ts` (novo)
- `apps/api/package.json` `lint`: incluir a pasta `test/` se ficar fora de `src/`

## Critérios de aceite

- [ ] `pnpm --filter api test` roda os testes puros e os de integração, todos verdes.
- [ ] Rodar os testes não altera `apps/api/dev.db` (hash do arquivo igual antes e depois).
- [ ] Os testes rodam em sequência sem depender de ordem (cada um limpa o que cria).
- [ ] `pnpm dev` continua subindo a API em 3001 com Swagger em `/api/docs`.
- [ ] `pnpm lint` e `pnpm --filter web build` passam.

## Testes

Os testes de caracterização listados no escopo.
