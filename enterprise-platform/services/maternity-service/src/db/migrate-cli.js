import 'dotenv/config';
import { loadConfig } from '../config.js';
import { createPool } from './pool.js';
import { migrate } from './migrate.js';

const pool = createPool(loadConfig());
try {
  await migrate(pool, { log: (message) => console.info(message) });
} finally {
  await pool.end();
}
