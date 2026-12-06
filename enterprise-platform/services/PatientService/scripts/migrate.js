// WHAT: Applies pending SQL migrations from the command line.
// COVERS: schema lifecycle (npm run migrate)
// USES: shared migration runner
import { readConfig } from '../src/config/env.js';
import { createDatabase } from '../src/config/database.js';
import { runMigrations } from '../src/db/migrate.js';

const db = await createDatabase(readConfig());
try {
  for (const name of await runMigrations(db)) console.info(`Applied ${name}`);
} finally {
  await db.close();
}
