// WHAT: Applies numbered SQL migrations once, each in its own transaction.
// COVERS: schema lifecycle and repeatable migrations
// USES: database adapter and Node filesystem
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig } from '../src/config/env.js';
import { createDatabase } from '../src/config/database.js';

const directory = path.dirname(fileURLToPath(import.meta.url));
const db = await createDatabase(readConfig());
await db.query('CREATE TABLE IF NOT EXISTS public.schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
for (const name of (await readdir(path.join(directory, '../migrations'))).filter((file) => /^\d+_.+\.sql$/.test(file)).sort()) {
  if ((await db.query('SELECT name FROM public.schema_migrations WHERE name=$1', [name])).rows.length) continue;
  const sql = await readFile(path.join(directory, '../migrations', name), 'utf8');
  await db.withTransaction(async (tx) => {
    await tx.query(sql);
    await tx.query('INSERT INTO public.schema_migrations(name) VALUES($1)', [name]);
  });
  console.info(`Applied ${name}`);
}
await db.close();
