import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL } from './test/test-database';

export default defineConfig({
  // SWC emite emitDecoratorMetadata, necessário para a injeção de dependência do Nest.
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    setupFiles: ['./test/setup-metrics.ts'],
    env: { DATABASE_URL: TEST_DATABASE_URL },
    // Todos os arquivos compartilham um único SQLite de teste: rodam em sequência.
    fileParallelism: false,
  },
});
