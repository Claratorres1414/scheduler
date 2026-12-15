# Scheduler

Reserva de salas e equipamentos. É o projeto base do curso de Software Factory: a aplicação é simples e funcional, e a API sai instrumentada com OpenTelemetry, com traces, logs e métricas no Grafana.

- `apps/api`: NestJS, Prisma e SQLite, porta 3001.
- `apps/web`: Vite e React, servido pelo nginx na porta 8080.
- `lgtm`: imagem `grafana/otel-lgtm` com Grafana, Loki, Tempo, Prometheus e um OpenTelemetry Collector.

A especificação completa está em [`docs/spec.md`](docs/spec.md) e os próximos passos em [`docs/backlog.md`](docs/backlog.md).

## Como rodar

Há dois caminhos. Para a aula, use o **Codespaces**: roda no navegador, todos ficam com o mesmo ambiente e não é preciso instalar nada.

### Opção 1: Codespaces (recomendado)

[![Abrir no GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/felipeSima/scheduler)

1. Clique no botão acima, ou em **Code → Codespaces → Create codespace on main** na página do repositório. É preciso estar logado no GitHub.
2. Espere a preparação. Na primeira vez leva alguns minutos: o Codespace instala as dependências, cria o banco e baixa o Grafana.
3. No terminal do Codespace, rode:

   ```bash
   pnpm dev
   ```

   Ele ocupa o terminal e mostra muitos logs em JSON, o que é normal. Deixe rodando; para parar, `Ctrl+C`.

4. A aplicação abre sozinha. As outras telas ficam na aba **Ports**:

   | Porta | O quê                               |
   | ----- | ----------------------------------- |
   | 5173  | Aplicação                           |
   | 3001  | API (Swagger em `/api/docs`)        |
   | 3000  | Grafana (acesso anônimo como admin) |

**Quer guardar suas mudanças?** O Codespace aberto pelo botão acima serve para rodar e explorar o projeto. Para ter uma cópia sua, onde você faz commits:

1. Clique em **Use this template → Create a new repository**.
2. Na página do **seu** repositório, clique em **Code → Codespaces → Create codespace on main**. Não use o botão do README na sua cópia: ele sempre abre o repositório original, onde você não pode enviar commits.
3. A primeira preparação leva uns 5 minutos. Depois disso é igual: `pnpm dev`.

A conta pessoal do GitHub tem uma cota gratuita mensal de Codespaces. Quando terminar, pare o Codespace em https://github.com/codespaces para não gastar a cota à toa.

### Opção 2: Na sua máquina

Pré-requisitos:

- **Node 22.** Precisa ser a 22, não a versão mais nova que o site oferece.
- [Docker Desktop](https://www.docker.com/products/docker-desktop) aberto e rodando. Ele já traz o Docker Compose. No Windows, ele pede o WSL2 na instalação.
- Git

**Instalando o Node 22.** No Mac ou Linux, use o [nvm](https://github.com/nvm-sh/nvm), que não pede senha de administrador. Rode um comando de cada vez:

```bash
touch ~/.zshrc
```

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh | bash
```

Feche o terminal e abra outro (sem isso aparece `nvm: command not found`), e então:

```bash
nvm install 22
```

No Windows, baixe o instalador da versão 22 em https://nodejs.org/en/download (escolha a versão 22 na lista). Confira com `node -v`: precisa começar com `v22`.

Depois de clonar o repositório, rode na pasta dele, um comando de cada vez:

```bash
corepack enable pnpm
```

```bash
pnpm install
```

```bash
pnpm db:setup
```

```bash
docker compose up -d lgtm
```

```bash
pnpm dev
```

- `corepack enable pnpm` instala o pnpm na versão fixada no projeto. Quando dá certo, ele não imprime nada. No Windows, rode num terminal aberto como administrador.
- `pnpm db:setup` cria o banco SQLite em `apps/api/dev.db` e popula com usuários, salas e equipamentos. Pode rodar de novo sem duplicar dados.
- `docker compose up -d lgtm` sobe o Grafana em segundo plano. Ele continua rodando entre uma sessão e outra; para desligar, `docker compose stop lgtm`. Se aparecer `unknown shorthand flag: 'd'`, o problema não é o `-d`: falta o Docker Compose. Rode o doctor (abaixo), que mostra como resolver.
- `pnpm dev` sobe a API em modo watch, já instrumentada, e o Vite, que repassa `/api` para a porta 3001. Ele ocupa o terminal enquanto roda, e os logs em JSON são normais: deixe esse terminal aberto e abra outro para os próximos comandos. Para parar, `Ctrl+C`.

Se aparecer uma mensagem sugerindo atualizar alguma coisa (pnpm, Prisma, Node), ignore: as versões do projeto são fixas de propósito.

| O quê          | URL                                               |
| -------------- | ------------------------------------------------- |
| Aplicação      | http://localhost:5173                             |
| Swagger da API | http://localhost:3001/api/docs                    |
| Grafana        | http://localhost:3000 (acesso anônimo como admin) |

Não há login. O seletor no topo da tela escolhe o usuário, e cada chamada envia o header `X-User-Id`. Para reservar, abra **Agenda**, escolha o recurso, clique num horário livre, escolha o fim e confirme. A tela não deixa escolher um horário ocupado; para ver um conflito (e o `traceId` dele), abra a agenda em duas abas com usuários diferentes e reserve o mesmo horário nas duas.

### Algo não funcionou?

```bash
pnpm run doctor
```

O doctor confere Node, pnpm, dependências, banco, Docker, Grafana e as portas, e diz o comando que resolve cada problema. Corrija na ordem e rode de novo até ficar tudo verde. Se o pnpm ainda não estiver instalado, use `node scripts/doctor.mjs`. Atenção ao `run`: `pnpm doctor`, sem ele, é outro comando, do próprio pnpm.

No Codespaces, se o terminal mostrar `running in recovery mode` ou `pnpm: command not found`, a preparação do Codespace falhou e nem o doctor roda. Avise o professor e, enquanto isso, use a Opção 2.

Usando um agente de código (como o Claude Code)? Peça para ele rodar o doctor e corrigir o que aparecer; as instruções para o agente estão em [`CLAUDE.md`](CLAUDE.md). Se não resolver em poucos minutos, vá para o Codespaces.

### Tudo em containers

Para ver a aplicação como ela roda "em produção", sem hot reload:

```bash
docker compose up --build
```

A API aplica as migrations e popula o banco na primeira subida; o banco fica no volume `api-data`. A aplicação fica em http://localhost:8080 (no Codespaces, porta 8080). Antes, pare o `pnpm dev`, que usa a porta 3001.

Outros scripts na raiz: `pnpm build`, `pnpm lint` e `pnpm format`.

## Observabilidade no Grafana

A API exporta tudo por OTLP HTTP para o `lgtm`, com o nome de serviço `scheduler-api`.

O Grafana abre com acesso anônimo como admin: ignore o botão **Sign in**. Depois de usar a aplicação, espere cerca de 1 minuto: as métricas chegam ao Grafana em lotes.

**Dashboard.** Em Dashboards → Scheduler → Scheduler API: requisições por rota, latência p95 por rota, erros 4xx e 5xx e reservas criadas, conflitos e cancelamentos (os dois últimos contam desde que a API subiu, então zeram quando ela reinicia), e os avisos e erros recentes dos logs. O Explore, abaixo, mostra cada dado em detalhe.

**Traces (Tempo).** Em Explore, escolha a fonte Tempo. Na aba **TraceQL**, use `{resource.service.name="scheduler-api"}` para listar as requisições (ou, na aba **Search**, escolha `scheduler-api` em Service Name). Cada requisição tem spans HTTP, Express, Nest e Prisma. Os spans do Nest carregam `user.id`, e o span `create` traz também `resource.id` e `reservation.id`. Toda resposta de erro traz um `traceId`: na aba **Trace ID**, cole esse valor para abrir o trace da requisição.

**Logs (Loki).** Em Explore, escolha a fonte Loki, troque o modo de **Builder** para **Code** e use `{service_name="scheduler-api"}`. Cada log traz `trace_id` e `span_id`; abra os detalhes do log e busque esse `trace_id` no Tempo para ver a requisição inteira. Há um log por requisição (método, rota, status, `duration_ms`, `user.id`) e logs de domínio para reserva criada, conflito e reserva cancelada. Para ver avisos e erros: `{service_name="scheduler-api"} | severity_text=~"warn|error"`. Um conflito de reserva aparece como aviso (`warn`).

**Métricas (Prometheus).** Em Explore, escolha a fonte Prometheus. As métricas de negócio são `reservations_created_total`, `reservations_conflicts_total` e `reservations_cancelled_total`, com o rótulo `resource_type`. Troque o modo de **Builder** para **Code** para colar o nome. As métricas HTTP vêm de `http_server_request_duration_seconds_count` (quantidade de requisições; `_bucket` e `_sum` dão a latência), com os rótulos `http_route`, `http_request_method` e `http_response_status_code`.

## Licença

[MIT](LICENSE): pode usar, copiar e modificar, mantendo o aviso de copyright.
