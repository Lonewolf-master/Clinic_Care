import 'dotenv/config';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createPool } from './config/pool.js';

const config = loadConfig();
const pool = createPool(config.databaseUrl, { tls: config.databaseTls });
const app = createApp({ pool, config });
const server = app.listen(config.port, () => {
  console.log(JSON.stringify({ level: 'info', service: 'reporting-service', message: 'Listening', port: config.port }));
});

let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(JSON.stringify({ level: 'info', service: 'reporting-service', message: 'Shutting down', signal }));
  server.close(async (error) => {
    try {
      await pool.end();
      if (error) {
        console.error(JSON.stringify({ level: 'error', service: 'reporting-service', message: 'HTTP server close failed' }));
        process.exitCode = 1;
      }
    } catch {
      console.error(JSON.stringify({ level: 'error', service: 'reporting-service', message: 'Database pool shutdown failed' }));
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
