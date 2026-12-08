import net from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * Shared test-database bootstrap for the database-backed service test suites.
 *
 * The DB-backed suites (identity, appointment, clinical, laboratory, pharmacy)
 * run their migrations and assertions against a real PostgreSQL, so `npm test`
 * needs a reachable database. Two sources are supported, in order:
 *
 *   1. An external server at TEST_DATABASE_URL — the CI workflows provide one
 *      (postgres:16-alpine on 127.0.0.1:5433) and any developer can point the
 *      tests at their own server. When it is reachable it is used unchanged.
 *   2. When nothing listens there (a plain `npm test` on a machine with no
 *      PostgreSQL, e.g. the CI "Run npm test" step without a service
 *      container), an embedded PostgreSQL 16 cluster is started on a free
 *      port for the duration of the test run and removed afterwards.
 *
 * The fallback keeps the suites exercising the real database semantics they
 * were written against (schema-per-suite, triggers, partial unique indexes,
 * row locks) instead of skipping or mocking them.
 */

/** Default target shared by the suites' test/helpers/db.js and the CI compose setup. */
export const DEFAULT_TEST_DATABASE_URL = 'postgres://clinic:clinic@localhost:5433/clinic_care';

/** Credentials and database name created on the embedded fallback cluster. */
const EMBEDDED_USER = 'clinic';
const EMBEDDED_PASSWORD = 'clinic';
const EMBEDDED_DATABASE = 'clinic_care';

function parseTarget(urlString) {
  const url = new URL(urlString);
  return {
    host: url.hostname || 'localhost',
    port: url.port ? Number(url.port) : 5432,
  };
}

/** Resolves true when something accepts TCP connections on host:port within the timeout. */
function canConnect(host, port, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (ok) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

/** Resolves a currently free TCP port on the loopback interface. */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/**
 * Guarantee a reachable test database and publish it as TEST_DATABASE_URL in
 * `env` (the process environment by default) so every test helper, worker and
 * child process picks it up.
 *
 * Returns `{ url, embedded, stop }`; `stop` tears the embedded cluster down
 * again and is a no-op when an external server was used.
 */
export async function ensureTestDatabase({ env = process.env, log = () => {} } = {}) {
  const candidate = env.TEST_DATABASE_URL || DEFAULT_TEST_DATABASE_URL;
  const { host, port } = parseTarget(candidate);

  if (await canConnect(host, port)) {
    env.TEST_DATABASE_URL = candidate;
    return { url: candidate, embedded: false, stop: async () => {} };
  }

  // Only loaded when the fallback is needed, so suites pointed at a real
  // server never depend on the embedded-postgres package being installed.
  let EmbeddedPostgres;
  try {
    ({ default: EmbeddedPostgres } = await import('embedded-postgres'));
  } catch (err) {
    throw new Error(
      `No PostgreSQL is reachable at ${host}:${port} (TEST_DATABASE_URL) and the embedded ` +
        `fallback package 'embedded-postgres' is not installed. Run 'npm ci' in enterprise-platform ` +
        `to install the workspace dependencies, or point TEST_DATABASE_URL at a running server. ` +
        `(${err.message})`,
    );
  }

  const databaseDir = await mkdtemp(path.join(tmpdir(), 'clinic-care-test-pg-'));
  const embeddedPort = await freePort();
  const pg = new EmbeddedPostgres({
    databaseDir,
    user: EMBEDDED_USER,
    password: EMBEDDED_PASSWORD,
    port: embeddedPort,
    persistent: false,
    // Recreate the binary symlinks if the package's post-install step was
    // skipped (e.g. installs with lifecycle scripts disabled).
    autoRehydrateSymlinks: true,
    // PostgreSQL refuses to run as root (root-only containers).
    createPostgresUser: typeof process.getuid === 'function' && process.getuid() === 0,
    // Keep the test output free of server chatter.
    onLog: () => {},
    onError: () => {},
  });

  await pg.initialise();
  await pg.start();
  await pg.createDatabase(EMBEDDED_DATABASE);

  const url = `postgres://${EMBEDDED_USER}:${EMBEDDED_PASSWORD}@127.0.0.1:${embeddedPort}/${EMBEDDED_DATABASE}`;
  env.TEST_DATABASE_URL = url;
  log(
    `[test-db] No PostgreSQL reachable at ${host}:${port}; started an embedded PostgreSQL 16 ` +
      `for this test run and set TEST_DATABASE_URL=${url}.`,
  );

  return {
    url,
    embedded: true,
    stop: async () => {
      await pg.stop();
      await rm(databaseDir, { recursive: true, force: true });
    },
  };
}
