import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Guarantees a reachable TEST_DATABASE_URL (embedded PostgreSQL fallback);
    // see enterprise-platform/shared/test-db.
    globalSetup: '../../shared/test-db/global-setup.js',
    // DB-backed test files share one test schema, so run files one at a time.
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
