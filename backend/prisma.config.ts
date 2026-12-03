import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

config({ path: '.env.migration' });
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'node prisma/seed.mjs' },
  datasource: { url: process.env.MIGRATION_DATABASE_URL ?? '' },
});
