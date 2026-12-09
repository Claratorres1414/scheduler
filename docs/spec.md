# Spec — Scheduler: reserva de salas e equipamentos

> Status: **aprovada para implementação** · Data: 2026-12-08
> Origem: sessão de grilling (4 rodadas). A seção 13 lista os detalhes que **não** foram discutidos explicitamente e foram preenchidos nesta spec — revise-os antes de implementar.

---

## 1. Contexto e objetivo

Aplicação de reserva de salas e equipamentos usada como **projeto "real" de um curso de Software Factory**. Os alunos vão evoluir este projeto com uma fábrica de software (a ser desenhada depois), que usará a **observabilidade no Grafana como fonte de informação**.

Por isso, nesta primeira versão:

- A aplicação é **funcional e limpa** (sem defeitos plantados).
- A **instrumentação da API fica completa** desde o início (traces, logs e métricas no Grafana).
- Observabilidade é importante, mas **não é o foco** do produto.

## 2. Escopo

### Dentro

- Monorepo com `apps/api` (NestJS + Prisma + SQLite) e `apps/web` (Vite + React).
- 3 telas: **Recursos**, **Agenda**, **Minhas reservas**.
- Identificação de usuário sem autenticação (seletor + header `X-User-Id`).
- Instrumentação OpenTelemetry da API → `grafana/otel-lgtm`.
- Dashboard básico provisionado no Grafana.
- `docker compose up` sobe tudo.
- README, `docs/backlog.md`, `.gitignore`, repositório git inicializado.

### Fora (futuro)

| Item                                        | Observação                               |
| ------------------------------------------- | ---------------------------------------- |
| Tela de feedback                            | Removida do escopo.                      |
| CRUD de recursos                            | **Primeiro item do backlog** da factory. |
| Testes automatizados e CI                   | Próximo passo, logo após esta versão.    |
| Instrumentação do front                     | Pode virar item de backlog.              |
| Factory (agentes, `AGENTS.md`, mcp-grafana) | Fase posterior.                          |
| Autenticação real                           | Não planejado.                           |

## 3. Arquitetura

```
Browser ──► web (nginx :8080) ──/api──► api (NestJS :3001) ──► SQLite (volume)
                                              │
                                              └─ OTLP (traces, logs, métricas)
                                                   ▼
                                       lgtm (grafana/otel-lgtm)
                                       Grafana :3000 · OTLP :4317/:4318
```

`lgtm` = imagem `grafana/otel-lgtm`: **L**oki (logs), **G**rafana (UI), **T**empo (traces), **M**imir/Prometheus (métricas) + um OpenTelemetry Collector, tudo num container.

### 3.1 Estrutura do repositório

```
scheduler/
├── apps/
│   ├── api/                    # NestJS + Prisma
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   ├── src/
│   │   │   ├── instrumentation.ts   # bootstrap do OTel (carregado antes do Nest)
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── common/              # guard de usuário, filtro de exceções, decorators
│   │   │   ├── telemetry/           # métricas de negócio
│   │   │   ├── users/
│   │   │   ├── resources/
│   │   │   └── reservations/
│   │   └── Dockerfile
│   └── web/                    # Vite + React
│       ├── src/
│       │   ├── api/            # client fetch + tipos escritos à mão
│       │   ├── components/
│       │   ├── pages/          # ResourcesPage, AgendaPage, MyReservationsPage
│       │   └── main.tsx
│       ├── nginx.conf
│       └── Dockerfile
├── infra/
│   └── grafana/
│       └── dashboards/scheduler-api.json
├── docs/
│   ├── spec.md
│   └── backlog.md
├── docker-compose.yml
├── pnpm-workspace.yaml
├── package.json
├── .gitignore
└── README.md
```

### 3.2 Stack

| Camada      | Escolha                                                                                                                |
| ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| Runtime     | Node 22 (local e `node:22-alpine` nas imagens)                                                                         |
| Gerenciador | pnpm workspaces (versão fixada em `packageManager`, via corepack)                                                      |
| API         | NestJS (última estável), `class-validator`/`class-transformer`, `@nestjs/swagger`                                      |
| Banco       | SQLite + Prisma (última estável)                                                                                       |
| Logs        | `nestjs-pino` (pino)                                                                                                   |
| Telemetria  | `@opentelemetry/sdk-node`, `@opentelemetry/auto-instrumentations-node`, `@prisma/instrumentation`, exporters OTLP HTTP |
| Web         | Vite + React + TypeScript, React Router, TanStack Query, CSS Modules                                                   |
| Datas       | Lib com suporte a timezone (ex.: `date-fns` + `@date-fns/tz`) na API e no web                                          |
| Qualidade   | TypeScript `strict`, ESLint e Prettier do scaffold. Testes de exemplo do scaffold **removidos**.                       |

Convenções: código, identificadores, rotas e nomes de telemetria em **inglês**, seguindo os padrões TypeScript. Textos da interface em **português** (sem i18n).

## 4. Domínio

### 4.1 Entidades

| Entidade      | Campos                                                                                                                            |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `User`        | `id` (UUID), `name`, `email` (único), `createdAt`                                                                                 |
| `Resource`    | `id` (UUID), `type` (`ROOM` \| `EQUIPMENT`), `name`, `description?`, `capacity?` (só para salas), `location?`, `createdAt`        |
| `Reservation` | `id` (UUID), `resourceId`, `userId`, `startAt`, `endAt` (UTC), `status` (`CONFIRMED` \| `CANCELLED`), `createdAt`, `cancelledAt?` |

### 4.2 Schema Prisma (referência)

```prisma
datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

enum ResourceType {
  ROOM
  EQUIPMENT
}

enum ReservationStatus {
  CONFIRMED
  CANCELLED
}

model User {
  id           String        @id @default(uuid())
  name         String
  email        String        @unique
  createdAt    DateTime      @default(now())
  reservations Reservation[]
}

model Resource {
  id           String        @id @default(uuid())
  type         ResourceType
  name         String
  description  String?
  capacity     Int?
  location     String?
  createdAt    DateTime      @default(now())
  reservations Reservation[]
}

model Reservation {
  id          String            @id @default(uuid())
  resourceId  String
  userId      String
  startAt     DateTime
  endAt       DateTime
  status      ReservationStatus @default(CONFIRMED)
  createdAt   DateTime          @default(now())
  cancelledAt DateTime?

  resource Resource @relation(fields: [resourceId], references: [id])
  user     User     @relation(fields: [userId], references: [id])

  @@index([resourceId, startAt])
  @@index([userId, startAt])
}
```

## 5. Regras de negócio

| ID    | Regra                                                                                                                                                                                                | Erro    |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| RN-01 | Datas são armazenadas em **UTC** e exibidas em **`America/Sao_Paulo`**.                                                                                                                              | —       |
| RN-02 | `start` e `end` devem estar alinhados a **intervalos de 30 min** (minutos `00` ou `30`, segundos zerados).                                                                                           | 400     |
| RN-03 | A reserva deve estar dentro do **expediente: 08:00–20:00** (horário de São Paulo), no **mesmo dia**. `end` pode ser 20:00.                                                                           | 400     |
| RN-04 | `end > start` e **duração máxima de 4h**.                                                                                                                                                            | 400     |
| RN-05 | **Não é permitido reservar no passado** (`start` > agora).                                                                                                                                           | 422     |
| RN-06 | **Sem sobreposição** de reservas `CONFIRMED` no mesmo recurso: conflito se `start < other.end && end > other.start`. Reservas que só se encostam (ex.: 09:00–10:00 e 10:00–11:00) **não** conflitam. | **409** |
| RN-07 | A checagem de conflito e a inserção acontecem na **mesma transação** (`prisma.$transaction`). Premissa: uma única instância da API.                                                                  | —       |
| RN-08 | Só o **dono** da reserva pode cancelá-la.                                                                                                                                                            | 403     |
| RN-09 | Só é possível cancelar reservas **futuras** (`start` > agora) e com status `CONFIRMED`.                                                                                                              | 422     |
| RN-10 | Cancelar **não apaga** nada: muda `status` para `CANCELLED` e preenche `cancelledAt`.                                                                                                                | —       |
| RN-11 | O recurso informado deve existir.                                                                                                                                                                    | 404     |

## 6. API

- Prefixo global: **`/api`**. Porta: **3001**.
- Swagger em **`/api/docs`**.
- Validação de entrada com `ValidationPipe` global (`whitelist: true`, `transform: true`) → **400**.
- Datas trafegam como **ISO 8601 em UTC** (`2026-12-09T13:00:00.000Z`); parâmetros `date` como `YYYY-MM-DD` (dia em São Paulo).

### 6.1 Identificação do usuário

- Um **guard global** exige o header `X-User-Id` com o UUID de um usuário existente. Ausente ou inválido → **401**.
- Rotas públicas (decorator `@Public()`): `GET /api/users` e o Swagger.
- O usuário resolvido fica disponível no request (decorator `@CurrentUser()`).

### 6.2 Endpoints

| Método | Rota                                          | Descrição                                                                             | Sucesso                     |
| ------ | --------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------- |
| GET    | `/users`                                      | Lista os usuários (público)                                                           | 200                         |
| GET    | `/resources?type=ROOM\|EQUIPMENT`             | Lista recursos, filtro opcional por tipo, ordenados por nome                          | 200                         |
| GET    | `/resources/:id`                              | Detalhe do recurso                                                                    | 200 / 404                   |
| GET    | `/resources/:id/reservations?date=YYYY-MM-DD` | Reservas `CONFIRMED` do recurso no dia, com `user { id, name }`, ordenadas por início | 200 / 404                   |
| POST   | `/reservations`                               | Cria reserva. Body: `{ resourceId, start, end }`                                      | 201 / 400 / 404 / 409 / 422 |
| GET    | `/me/reservations?scope=upcoming\|past`       | Reservas do usuário atual (inclui canceladas)                                         | 200                         |
| POST   | `/reservations/:id/cancel`                    | Cancela a reserva                                                                     | 200 / 403 / 404 / 422       |

Definições de `scope`:

- `upcoming`: `endAt > agora`, ordenadas por `startAt` crescente (inclui a reserva em andamento).
- `past`: `endAt <= agora`, ordenadas por `startAt` decrescente.

### 6.3 Formatos de resposta

```jsonc
// Resource
{ "id": "uuid", "type": "ROOM", "name": "Sala Atlântico", "description": "…", "capacity": 8, "location": "2º andar" }

// Reservation
{
  "id": "uuid",
  "resource": { "id": "uuid", "name": "Sala Atlântico", "type": "ROOM" },
  "user": { "id": "uuid", "name": "Ana Souza" },
  "start": "2026-12-09T13:00:00.000Z",
  "end": "2026-12-09T14:30:00.000Z",
  "status": "CONFIRMED",
  "createdAt": "…",
  "cancelledAt": null
}

// Erro (todas as respostas de erro)
{ "statusCode": 409, "error": "Conflict", "message": "Resource already booked for this time range", "traceId": "4bf92f35…" }
```

O `traceId` na resposta de erro permite ir da tela direto ao trace no Tempo.

## 7. Frontend (`apps/web`)

### 7.1 Geral

- Layout: cabeçalho com nome do app, navegação (**Recursos**, **Agenda**, **Minhas reservas**) e **seletor de usuário**.
- Seletor de usuário: alimentado por `GET /api/users`; escolha salva em `localStorage`; no primeiro acesso, o primeiro usuário da lista vem selecionado. Toda chamada envia `X-User-Id`. Trocar de usuário invalida o cache do TanStack Query.
- Client HTTP: `fetch` fino em `src/api/`, tipos TypeScript escritos à mão.
- Dev: o Vite faz proxy de `/api` → `http://localhost:3001`.
- Horários sempre exibidos em `America/Sao_Paulo`, formato `dd/MM/yyyy` e `HH:mm`.
- Estilo: CSS Modules, sem biblioteca de componentes. O mais simples que funciona.

### 7.2 Rotas

| Rota                                   | Tela                         |
| -------------------------------------- | ---------------------------- |
| `/`                                    | Redireciona para `/recursos` |
| `/recursos`                            | Recursos                     |
| `/agenda?resourceId=…&date=YYYY-MM-DD` | Agenda                       |
| `/minhas-reservas`                     | Minhas reservas              |

### 7.3 Tela: Recursos

- Lista somente leitura de recursos (nome, tipo, capacidade quando houver, localização, descrição).
- Filtro por tipo: **Todos**, **Salas**, **Equipamentos**.
- Cada item tem o botão **"Ver agenda"** → `/agenda?resourceId=<id>&date=<hoje>`.
- Estados de carregando, vazio e erro.

### 7.4 Tela: Agenda

- Topo: seletor de **recurso** e de **data** (padrão: hoje). Os dois ficam refletidos na URL.
- Sem recurso selecionado: mensagem pedindo para escolher um.
- Corpo: lista vertical de **24 intervalos de 30 min** (08:00 → 19:30).
  - **Ocupado**: mostra o nome de quem reservou.
  - **Livre e futuro**: clicável.
  - **Passado**: desabilitado.
- Clique num intervalo livre → formulário pequeno:
  - Início: fixo (o intervalo clicado).
  - Fim: select com opções de 30 em 30 min, limitado a **4h**, às **20:00** e ao **início da próxima reserva**.
  - Botão **"Reservar"** → `POST /api/reservations`.
- Sucesso: mensagem "Reserva confirmada" e a agenda recarrega.
- **409**: mensagem "Este horário acabou de ser reservado por outra pessoa." e a agenda recarrega.
- Outros erros: mostra a `message` retornada pela API.

### 7.5 Tela: Minhas reservas

- Abas **"Próximas"** (`scope=upcoming`) e **"Anteriores"** (`scope=past`).
- Cada item: recurso, data, horário de início e fim.
- Reservas canceladas aparecem com o selo **"Cancelada"**.
- Reservas futuras confirmadas têm o botão **"Cancelar"**, que pede confirmação (`window.confirm` basta) e chama `POST /api/reservations/:id/cancel`. Depois, a lista recarrega.
- Estado vazio por aba.

## 8. Observabilidade (somente API)

### 8.1 Bootstrap

- `src/instrumentation.ts` inicializa o `NodeSDK` **antes** do Nest, carregado com `node --require ./dist/instrumentation.js dist/main.js` (o Nest compila em CommonJS por padrão).
- Exporters OTLP **HTTP** para traces, métricas e logs.
- Configuração por variáveis padrão do OTel:

| Variável                      | Valor (compose)                                     |
| ----------------------------- | --------------------------------------------------- |
| `OTEL_SERVICE_NAME`           | `scheduler-api`                                     |
| `OTEL_RESOURCE_ATTRIBUTES`    | `deployment.environment=local`                      |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `http://lgtm:4318` (local: `http://localhost:4318`) |
| `OTEL_EXPORTER_OTLP_PROTOCOL` | `http/protobuf`                                     |

### 8.2 Traces

- Auto-instrumentações: **HTTP**, **Express**, **NestJS core** e **Pino**. Desligar instrumentações ruidosas (ex.: `fs`, `dns`, `net`).
- **`@prisma/instrumentation`** para gerar spans de consulta ao banco.
- Atributos nos spans relevantes: `user.id`, `resource.id`, `reservation.id`.

### 8.3 Logs

- `nestjs-pino` com logs JSON em **stdout** e enviados por OTLP para o **Loki** (via instrumentação do Pino), com `trace_id` e `span_id`.
- Um log por requisição com `method`, `route`, `status`, `duration_ms` e `user.id` (quando houver).
- Logs de domínio em pontos-chave: reserva criada, conflito, reserva cancelada.

### 8.4 Erros

Um **filtro global de exceções**:

- Em erros **5xx** (e exceções não tratadas): chama `span.recordException(err)`, marca o span com status `ERROR` e grava log `error` com o stack.
- Em erros **4xx**: log `warn` sem stack.
- Sempre devolve o formato de erro da seção 6.3, com `traceId`.

### 8.5 Métricas de negócio

| Instrumento OTel (counter) | No Prometheus/Mimir            | Atributos       |
| -------------------------- | ------------------------------ | --------------- |
| `reservations.created`     | `reservations_created_total`   | `resource.type` |
| `reservations.conflicts`   | `reservations_conflicts_total` | `resource.type` |
| `reservations.cancelled`   | `reservations_cancelled_total` | `resource.type` |

As métricas HTTP vêm da auto-instrumentação. O nome exato (`http_server_request_duration_seconds` ou `http_server_duration_milliseconds`) depende da versão das semantic conventions e deve ser confirmado na implementação.

### 8.6 Dashboard provisionado

`infra/grafana/dashboards/scheduler-api.json`, montado por volume no diretório de provisionamento da imagem `otel-lgtm` (confirmar o caminho na implementação). Painéis:

1. Taxa de requisições por rota
2. Taxa de erros (4xx e 5xx)
3. Latência p95 por rota
4. Reservas criadas, conflitos e cancelamentos
5. Logs de erro recentes (Loki, `service_name="scheduler-api"`)

## 9. Infraestrutura

### 9.1 `docker-compose.yml`

| Serviço | Imagem / build                                      | Portas                 | Notas                                                                                                                                        |
| ------- | --------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `lgtm`  | `grafana/otel-lgtm`                                 | `3000`, `4317`, `4318` | Monta o dashboard. Acesso anônimo ao Grafana (confirmar o padrão da imagem).                                                                 |
| `api`   | `apps/api/Dockerfile` (multi-stage)                 | `3001`                 | Volume nomeado `api-data` em `/data`. `DATABASE_URL=file:/data/scheduler.db`. `depends_on: lgtm`.                                            |
| `web`   | `apps/web/Dockerfile` (build Vite → `nginx:alpine`) | `8080`                 | O `nginx.conf` serve os arquivos estáticos, faz fallback de SPA para `index.html` e proxy de `/api/` → `http://api:3001`. `depends_on: api`. |

### 9.2 Inicialização da API no container

1. `prisma migrate deploy`
2. Seed **idempotente**: só insere se não houver usuários nem recursos
3. `node --require ./dist/instrumentation.js dist/main.js`

### 9.3 Desenvolvimento local

```bash
docker compose up lgtm      # só a stack de observabilidade
pnpm install
pnpm --filter api db:migrate
pnpm --filter api db:seed
pnpm dev                    # api (watch) + web (vite) em paralelo
```

Scripts na raiz: `dev`, `build`, `lint`, `format`.

## 10. Seed

**Usuários** (5, fictícios, e-mails `@example.com`): Ana Souza, Bruno Costa, Carla Mendes, Diego Rocha, Eduarda Alves.

**Salas** (5):

| Nome               | Capacidade | Localização |
| ------------------ | ---------- | ----------- |
| Sala Atlântico     | 8          | 2º andar    |
| Sala Pantanal      | 4          | 2º andar    |
| Sala Cerrado       | 12         | 3º andar    |
| Sala Caatinga      | 6          | 3º andar    |
| Auditório Amazônia | 40         | Térreo      |

**Equipamentos** (5): Projetor Epson, Notebook Dell, Câmera Sony, Kit de videoconferência Logitech, Caixa de som JBL. Todos com localização "Almoxarifado – Térreo".

Sem reservas no seed.

## 11. Documentação e repositório

- `git init` com `.gitignore` (`node_modules`, `dist`, `*.db`, `*.db-journal`, `.env`, `coverage`).
- `README.md` em português: o que é, pré-requisitos (Node 22, pnpm, Docker), `docker compose up`, desenvolvimento local, URLs (app `:8080`, API `:3001/api/docs`, Grafana `:3000`) e **como achar logs, traces e métricas no Grafana**.
- `docs/backlog.md` com o primeiro item:
  - **CRUD de recursos**: criar, editar e desativar recursos na API e na interface. Desativar (e não excluir) preserva o histórico de reservas.

## 12. Critérios de aceite

- [ ] `docker compose up` numa máquina limpa sobe `lgtm`, `api` e `web` sem passos manuais.
- [ ] `http://localhost:8080` abre o app com o usuário pré-selecionado e os 10 recursos do seed.
- [ ] É possível reservar pela agenda; a reserva aparece na agenda e em "Minhas reservas".
- [ ] Uma reserva sobreposta retorna 409, e a interface mostra a mensagem de conflito.
- [ ] Reservas fora do expediente, desalinhadas, com mais de 4h ou no passado são rejeitadas.
- [ ] Cancelar uma reserva futura própria funciona; cancelar a de outro usuário retorna 403.
- [ ] Requisição sem `X-User-Id` (exceto `/users`) retorna 401.
- [ ] Swagger acessível em `http://localhost:3001/api/docs`.
- [ ] No Grafana (`:3000`): traces do `scheduler-api` no Tempo com spans HTTP, Nest e Prisma; logs no Loki com `trace_id` que leva ao trace; métricas de negócio no Prometheus/Mimir; dashboard "Scheduler API" disponível e populado.
- [ ] Um erro 5xx gera span com status `ERROR` e exceção registrada, além de log de erro correlacionado.
- [ ] Reiniciar o compose preserva os dados (volume) e não duplica o seed.
- [ ] `pnpm lint` e `pnpm build` passam.

## 13. Detalhes preenchidos nesta spec (revisar)

Estes pontos não foram decididos explicitamente na sessão:

1. **Status 422** para violações de regra de negócio (reservar no passado, cancelar reserva iniciada ou já cancelada), separando-as do **400** (validação de formato).
2. **`traceId` no corpo das respostas de erro.**
3. **Bootstrap com `--require`** em vez de `--import`, porque o Nest compila em CommonJS por padrão.
4. **`scope=upcoming` inclui a reserva em andamento** (`endAt > agora`), que aparece sem o botão de cancelar.
5. **Primeiro usuário pré-selecionado** no primeiro acesso.
6. **Guard global**: todas as rotas exigem `X-User-Id`, inclusive as de recursos; só `/users` e o Swagger são públicos.
7. **Nomes e localizações do seed** (seção 10) e nenhuma reserva inicial.
8. **Métricas com o atributo `resource.type`.**
9. **Rotas do front em português** (`/recursos`, `/agenda`, `/minhas-reservas`), já que são visíveis ao usuário.

## 14. Registro de decisões

| #   | Decisão                                                                                            | Alternativas descartadas                                      |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| D1  | O projeto é a base de um curso de Software Factory; observabilidade é importante, mas não é o foco | App como pretexto para ensinar observabilidade                |
| D2  | Usuário por seletor + `X-User-Id`, sem autenticação                                                | Login falso; JWT                                              |
| D3  | Entidade única `Resource` com `type`                                                               | Entidades separadas para salas e equipamentos                 |
| D4  | Sem tela de feedback                                                                               | Avaliação de reservas                                         |
| D5  | pnpm workspaces, `apps/api` + `apps/web`                                                           | npm workspaces; Turborepo ou Nx                               |
| D6  | Código em inglês, interface em português sem i18n                                                  | Tudo em português                                             |
| D7  | Factory, mcp-grafana e `AGENTS.md` ficam para depois; a instrumentação sai pronta                  | Repositório já preparado para agentes                         |
| D8  | Projeto nasce limpo, sem defeitos plantados                                                        | Bugs realistas para a factory encontrar                       |
| D9  | Regras de reserva da seção 5                                                                       | —                                                             |
| D10 | Prisma                                                                                             | TypeORM; Drizzle com better-sqlite3 (sem instrumentação OTel) |
| D11 | Telemetria só na API                                                                               | OTel também no browser                                        |
| D12 | Testes e CI adiados para um futuro próximo                                                         | Jest, Vitest e GitHub Actions já na v1                        |
| D13 | Compose com `api`, `web` (nginx) e `lgtm`; dev local com hot reload e só o `lgtm` no Docker        | Vite dev server no container                                  |
| D14 | Front: React Router, TanStack Query, CSS Modules, tipos escritos à mão                             | Biblioteca de componentes; client gerado do OpenAPI           |
| D15 | Recursos só para leitura (seed); CRUD é o primeiro item do backlog                                 | CRUD já na v1                                                 |
| D16 | Portas: web 8080, api 3001, Grafana 3000, OTLP 4317/4318; seed idempotente                         | —                                                             |
| D17 | `git init`, README em português e `docs/backlog.md`                                                | —                                                             |
