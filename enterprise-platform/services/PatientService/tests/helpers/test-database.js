// WHAT: Guards integration tests against accidental use of non-test databases.
// COVERS: isolated PostgreSQL integration test setup
// USES: PostgreSQL connection configuration
export function requireTestDatabase(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) throw new Error('DATABASE_URL must point to a dedicated test database.');
  const name = new URL(databaseUrl).pathname.slice(1);
  if (!name.endsWith('_test')) throw new Error('Integration tests require a database name ending in _test.');
  return name;
}
