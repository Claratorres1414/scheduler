import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { TEST_DATABASE_URL } from './test-database';

const apiRoot = resolve(__dirname, '..');
const testDbFile = resolve(apiRoot, TEST_DATABASE_URL.replace(/^file:/, ''));

/** Recria o banco de teste do zero com as migrações atuais, uma vez por execução. */
export default function setup(): void {
  for (const suffix of ['', '-journal']) {
    rmSync(`${testDbFile}${suffix}`, { force: true });
  }
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: apiRoot,
    env: {
      ...process.env,
      DATABASE_URL: TEST_DATABASE_URL,
      CHECKPOINT_DISABLE: '1',
    },
    stdio: 'pipe',
  });
}
