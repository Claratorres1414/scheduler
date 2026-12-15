import { defineConfig } from 'prisma/config';
import { DATABASE_URL } from './src/database-url';

// Prisma's "Update available" banner tempts students into a major upgrade; skip the check.
process.env.CHECKPOINT_DISABLE ??= '1';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: { url: DATABASE_URL },
});
