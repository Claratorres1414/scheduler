# 02: Infraestrutura de testes do front

**Objetivo:** permitir TDD nas telas: Vitest + Testing Library em `apps/web`, com `fetch` falso, e um primeiro teste que caracteriza o diálogo de reserva atual da Agenda.

**Depende de:** nenhuma (pode começar já, em paralelo com 01, 04 e 05).

## Escopo

Entra:
- devDependencies em `apps/web`: `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`.
- Bloco `test` em `vite.config.ts` (ambiente `jsdom`, arquivo de setup com `jest-dom`). Script `"test": "vitest run"`.
- Helper `renderWithProviders(ui, { route })` com `QueryClient` novo por teste (sem retry) e `MemoryRouter`.
- Helper de `fetch` falso que responde por método + caminho (`POST /api/reservations` etc.) e registra as chamadas, para afirmar o corpo enviado.
- Relógio fixo com `vi.useFakeTimers({ toFake: ['Date'] })` ou `vi.setSystemTime`, porque a Agenda usa `useNow`.
- Testes de caracterização:
  - `AgendaPage`: clicar num horário livre → abre o formulário → "Reservar" envia `POST /api/reservations` com `start`/`end` ISO → mostra "Reserva confirmada"; 409 → mostra "Este horário acabou de ser reservado por outra pessoa."
  - `MyReservationsPage`: lista reservas e "Cancelar" com `confirm` aceito chama `POST /api/reservations/:id/cancel`.
- Os arquivos `*.test.tsx` precisam ficar fora do `tsc -b` do build ou compilar sem erro nele.

Fica de fora:
- Qualquer mudança de comportamento das telas.

## Arquivos afetados

- `apps/web/package.json`, `pnpm-lock.yaml`
- `apps/web/vite.config.ts`
- `apps/web/tsconfig.app.json` (tipos do Vitest/jest-dom ou `exclude` dos testes)
- `apps/web/src/test/setup.ts`, `apps/web/src/test/render.tsx`, `apps/web/src/test/fetch.ts` (novos; nomes sugeridos)
- `apps/web/src/pages/AgendaPage.test.tsx`, `apps/web/src/pages/MyReservationsPage.test.tsx` (novos)

## Critérios de aceite

- [ ] `pnpm --filter web test` passa.
- [ ] `pnpm --filter web build` e `pnpm lint` passam.
- [ ] `pnpm -r test` (ou o script que a raiz passar a ter) roda os testes da API e do front.

## Testes

Os testes de caracterização listados no escopo.
