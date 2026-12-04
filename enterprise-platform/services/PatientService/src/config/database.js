// WHAT: Creates a PostgreSQL or Neon connection with one query/transaction interface.
// COVERS: DB_DRIVER adapter abstraction
// USES: pg or @neondatabase/serverless, isolated here
export async function createDatabase(config) {
  const moduleName = config.dbDriver === 'neon' ? '@neondatabase/serverless' : 'pg';
  const { Pool } = await import(moduleName);
  const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
  return {
    async query(text, params = []) { return pool.query(text, params); },
    async withTransaction(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work({ query: (text, params = []) => client.query(text, params) });
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    },
    async close() { await pool.end(); }
  };
}
