// Checks that this machine can run the project and says how to fix what is missing.
// Run with `pnpm run doctor`, or `node scripts/doctor.mjs` when pnpm is not installed yet.
// Plain Node with no dependencies, so it works before `pnpm install` and on Windows.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = join(root, 'apps/api');
const inCodespaces = Boolean(process.env.CODESPACES);
let failures = 0;

const ok = (msg) => console.log(`  \x1b[32m✔\x1b[0m ${msg}`);
const warn = (msg, fix) => {
  console.log(`  \x1b[33m!\x1b[0m ${msg}`);
  if (fix) console.log(`      → ${fix}`);
};
const fail = (msg, fix) => {
  failures++;
  console.log(`  \x1b[31m✖\x1b[0m ${msg}`);
  if (fix) console.log(`      → ${fix}`);
};

const run = (cmd) =>
  spawnSync(cmd, { shell: true, encoding: 'utf8', cwd: root, timeout: 15000 });

const isListening = (port) =>
  new Promise((done) => {
    const socket = connect({ port, host: 'localhost' });
    socket.setTimeout(1500);
    socket.once('connect', () => (socket.destroy(), done(true)));
    socket.once('timeout', () => (socket.destroy(), done(false)));
    socket.once('error', () => done(false));
  });

const get = async (url) => {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return { status: res.status, body: await res.text() };
  } catch {
    return null;
  }
};

console.log('\nScheduler doctor\n');

// 1. Node
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor >= 22) ok(`Node ${process.versions.node}`);
else {
  fail(
    `Node ${process.versions.node}: o projeto precisa do Node 22 ou mais novo`,
    'instale o Node 22 LTS em https://nodejs.org (ou `nvm install 22` / `fnm install 22`) e abra um terminal novo',
  );
  if (nodeMajor < 18) process.exit(1); // older Node lacks fetch; nothing below would work
}

// 2. pnpm
const wantedPnpm = JSON.parse(
  readFileSync(join(root, 'package.json'), 'utf8'),
).packageManager.split('@')[1];
const pnpm = run('pnpm --version');
const pnpmVersion = pnpm.status === 0 ? pnpm.stdout.trim() : null;
if (!pnpmVersion)
  fail(
    'pnpm não encontrado',
    'rode `corepack enable pnpm` (no Windows, num terminal como administrador; no Mac/Linux pode precisar de `sudo`)',
  );
else if (pnpmVersion !== wantedPnpm)
  warn(
    `pnpm ${pnpmVersion} (o projeto fixa ${wantedPnpm})`,
    'rode `corepack enable pnpm` para usar a versão fixada',
  );
else ok(`pnpm ${pnpmVersion}`);

// 3. Dependencies
const depsInstalled = ['apps/api', 'apps/web'].every((app) =>
  existsSync(join(root, app, 'node_modules')),
);
if (depsInstalled) ok('Dependências instaladas');
else fail('Dependências não instaladas', 'rode `pnpm install`');

// 4. Database (same default as apps/api/src/database-url.ts)
const dbUrl = process.env.DATABASE_URL ?? 'file:./dev.db';
const dbPath = resolve(apiDir, dbUrl.replace(/^file:/, ''));
if (!depsInstalled) warn('Banco não verificado (faltam as dependências)');
else if (!existsSync(dbPath))
  fail(`Banco não encontrado em ${dbPath}`, 'rode `pnpm db:setup`');
else {
  try {
    // better-sqlite3 belongs to Prisma's adapter, so resolve it from there (pnpm does not hoist it).
    const apiRequire = createRequire(join(apiDir, 'package.json'));
    const adapter = apiRequire.resolve('@prisma/adapter-better-sqlite3');
    const Database = createRequire(adapter)('better-sqlite3');
    const db = new Database(dbPath, { readonly: true });
    const migrations = readdirSync(join(apiDir, 'prisma/migrations')).filter(
      (name) => !name.includes('.'),
    ).length;
    const applied = db
      .prepare(
        'SELECT count(*) AS n FROM _prisma_migrations WHERE finished_at IS NOT NULL',
      )
      .get().n;
    const resources = applied
      ? db.prepare('SELECT count(*) AS n FROM Resource').get().n
      : 0;
    db.close();
    if (applied < migrations)
      fail(
        `Banco com migrations pendentes (${applied} de ${migrations})`,
        'rode `pnpm db:setup`',
      );
    else if (resources === 0)
      fail('Banco vazio (sem salas e equipamentos)', 'rode `pnpm db:setup`');
    else ok(`Banco pronto (${resources} recursos)`);
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND')
      fail('Dependências incompletas', 'rode `pnpm install`');
    else if (
      error.code === 'ERR_DLOPEN_FAILED' ||
      /bindings|NODE_MODULE_VERSION/.test(error.message)
    )
      fail(
        'O driver do SQLite (better-sqlite3) não carregou nesta máquina',
        'apague a pasta node_modules e rode `pnpm install` de novo; se persistir, use o Codespaces',
      );
    else
      fail(
        `Banco ilegível: ${error.message}`,
        'apague apps/api/dev.db e rode `pnpm db:setup`',
      );
  }
}

// 5. Docker
const dockerCli = run('docker --version');
if (dockerCli.status !== 0)
  fail(
    'Docker não encontrado (é ele que roda o Grafana)',
    'instale o Docker Desktop em https://www.docker.com/products/docker-desktop ou use o Codespaces',
  );
else if (run('docker info').status !== 0)
  fail(
    'Docker instalado, mas não está rodando',
    inCodespaces
      ? 'recarregue o Codespace (Rebuild Container)'
      : 'abra o Docker Desktop e espere ele iniciar',
  );
else if (run('docker compose version').status !== 0)
  fail(
    'Docker rodando, mas sem o comando `docker compose`',
    run('docker-compose --version').status === 0
      ? 'o docker-compose está instalado à parte; ligue-o ao Docker com `mkdir -p ~/.docker/cli-plugins && ln -sfn "$(which docker-compose)" ~/.docker/cli-plugins/docker-compose`'
      : 'instale o Docker Compose (já vem no Docker Desktop) ou use o Codespaces',
  );
else ok('Docker e Docker Compose rodando');

// 6. Grafana + OpenTelemetry collector (the lgtm container)
const grafana = await get('http://localhost:3000/api/health');
if (grafana?.status === 200 && (await isListening(4318)))
  ok('Grafana e coletor OpenTelemetry no ar (lgtm)');
else if (await isListening(3000))
  fail(
    'A porta 3000 responde, mas não é o Grafana do projeto (ou ele ainda está iniciando)',
    'espere uns 30 segundos e rode o doctor de novo; se continuar, feche o programa que usa a porta 3000',
  );
else fail('Grafana não está rodando', 'rode `docker compose up -d lgtm`');

// 7. API and web: either running (ours) or the port is free for `pnpm dev`
const api = (await isListening(3001))
  ? await get('http://localhost:3001/api/docs-json')
  : null;
if (api?.body?.includes('Scheduler API'))
  ok('API rodando em http://localhost:3001');
else if (api || (await isListening(3001)))
  fail(
    'A porta 3001 está ocupada por outro programa',
    'feche o programa que usa a porta 3001',
  );
else ok('Porta 3001 livre para a API');

const web = (await isListening(5173))
  ? await get('http://localhost:5173/')
  : null;
if (web?.body?.includes('<title>Scheduler'))
  ok('Web rodando em http://localhost:5173');
else if (web || (await isListening(5173)))
  fail(
    'A porta 5173 está ocupada por outro programa',
    'feche o programa que usa a porta 5173',
  );
else ok('Porta 5173 livre para o web');

console.log('');
if (failures > 0) {
  console.log(
    `\x1b[31m${failures} problema(s).\x1b[0m Corrija na ordem acima e rode o doctor de novo.\n`,
  );
  process.exit(1);
}
const appUrl = inCodespaces
  ? 'a porta 5173 na aba Ports'
  : 'http://localhost:5173';
console.log(
  `\x1b[32mTudo certo.\x1b[0m Se ainda não estiver rodando, use \`pnpm dev\` e abra ${appUrl}.\n`,
);
