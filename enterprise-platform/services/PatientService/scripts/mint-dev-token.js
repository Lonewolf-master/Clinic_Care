// WHAT: Creates a development staff JWT for local page and API smoke tests.
// COVERS: local-only token setup
// USES: validated configuration and JWT token service
import { randomUUID } from 'node:crypto';
import { readConfig } from '../src/config/env.js';
import { createTokenService } from '../src/lib/tokens.js';

const config = readConfig();
if (config.nodeEnv === 'production') throw new Error('Development tokens are disabled in production.');
const role = process.argv[2] ?? 'NURSE';
if (!['ADMIN','NURSE','DOCTOR','LABORATORY','PHARMACY','CASHIER'].includes(role)) throw new Error('Choose a valid staff role.');
const token = createTokenService(config).signStaff({ sub: randomUUID(), role });
console.info(token);
console.info(`Set the cookie: cc_staff_token=${token}`);
