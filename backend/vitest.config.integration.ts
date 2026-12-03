import { defineConfig } from 'vitest/config';
import { config } from 'dotenv';

const result = config({ path: '.env.test', override: true });
if (result.error) throw new Error('Unable to load .env.test');
const url = result.parsed?.DATABASE_URL;
if (!url || new URL(url).pathname !== '/priyasaman_test') {
  throw new Error('Integration tests require priyasaman_test');
}
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['test/database/**/*.integration.test.ts'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
    env: { NODE_ENV: 'test', DATABASE_URL: url, SEED_BUSINESS_CODE: 'QA_TEST' },
  },
});
