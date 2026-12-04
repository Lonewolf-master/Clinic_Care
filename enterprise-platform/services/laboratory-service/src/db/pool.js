import pg from 'pg';

/**
 * Every connection is pinned to the service's private schema, so unqualified
 * table names always resolve inside it and nothing is ever created in `public`.
 */
export function createPool({ databaseUrl, dbSchema }) {
  return new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    options: `-c search_path=${dbSchema}`,
  });
}

/** Runs fn inside a transaction, committing on success and rolling back on error. */
export async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
