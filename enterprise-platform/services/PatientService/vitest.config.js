// WHAT: Configures the Vitest suites and coverage gates.
// COVERS: testing requirements
// USES: Vitest
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 10000,
    include: ['tests/**/*.test.js'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js'],
      exclude: ['src/server.js', 'src/config/database.js', 'src/models/*.model.js'],
      thresholds: { lines: 85, functions: 85, statements: 85, branches: 80 }
    }
  }
});
