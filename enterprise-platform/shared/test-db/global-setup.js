import { ensureTestDatabase } from './index.js';

/**
 * Vitest global setup shared by the database-backed service suites.
 *
 * Runs once before any test file is loaded: it makes sure TEST_DATABASE_URL
 * points at a reachable PostgreSQL (see index.js for the external-server vs
 * embedded-fallback rules) and shuts the embedded fallback down afterwards.
 */
export default async function globalSetup() {
  const handle = await ensureTestDatabase({ log: (message) => console.log(message) });
  return async () => {
    await handle.stop();
  };
}
