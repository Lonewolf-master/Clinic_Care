const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const mode = process.argv[2] === 'start' ? 'start' : 'dev';
const failFast = process.argv.includes('--fail-fast');
const rootDir = path.resolve(__dirname, '..');

function loadDotEnv(dir) {
  const envFile = path.join(dir, '.env');
  const parsed = {};
  if (!fs.existsSync(envFile)) return parsed;
  for (const rawLine of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    parsed[key] = val;
  }
  return parsed;
}

function hostDatabaseUrl(value) {
  if (!value) return value;
  const url = new URL(value);
  if (url.hostname === 'postgres') {
    url.hostname = 'localhost';
    if (!url.port || url.port === '5432') url.port = '5433';
  }
  return url.toString();
}

function discoverWorkspaces() {
  const targets = [];

  const gatewayDir = path.join(rootDir, 'gateway', 'api-gateway');
  if (fs.existsSync(path.join(gatewayDir, 'package.json'))) {
    targets.push({ name: 'api-gateway', cwd: gatewayDir, critical: true, envPrefix: 'GATEWAY_' });
  }

  const envPrefixes = {
    PatientService: 'PATIENT_',
    'appointment-service': 'APPOINTMENT_',
    'clinical-service': 'CLINICAL_',
    'laboratory-service': 'LABORATORY_',
    'billing-service': 'BILLING_',
    'identity-service': 'IDENTITY_',
    'maternity-service': 'MATERNITY_',
    'notification-service': 'NOTIFICATION_',
    'pharmacy-service': 'PHARMACY_',
    'reporting-service': 'REPORTING_',
  };
  const servicesRoot = path.join(rootDir, 'services');
  if (fs.existsSync(servicesRoot)) {
    for (const entry of fs.readdirSync(servicesRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const serviceDir = path.join(servicesRoot, entry.name);
      if (fs.existsSync(path.join(serviceDir, 'package.json'))) {
        targets.push({
          name: entry.name,
          cwd: serviceDir,
          critical: false,
          envPrefix: envPrefixes[entry.name],
        });
      }
    }
  }

  return targets;
}

function prefixStream(stream, prefix, output) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      output.write(`[${prefix}] ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      output.write(`[${prefix}] ${buffer}\n`);
    }
  });
}

const targets = discoverWorkspaces();
const rootEnv = loadDotEnv(rootDir);
const sharedDatabaseEnv = {
  ...(rootEnv.DATABASE_URL ? { DATABASE_URL: hostDatabaseUrl(rootEnv.DATABASE_URL) } : {}),
  ...(rootEnv.DATABASE_MIGRATION_URL
    ? { DATABASE_MIGRATION_URL: hostDatabaseUrl(rootEnv.DATABASE_MIGRATION_URL) }
    : {}),
};
const sharedInternalTokenEnv = rootEnv.INTERNAL_SERVICE_TOKEN
  ? {
      INTERNAL_SERVICE_TOKEN: rootEnv.INTERNAL_SERVICE_TOKEN,
      IDENTITY_INTERNAL_TOKEN: rootEnv.INTERNAL_SERVICE_TOKEN,
    }
  : {};
const sharedUniversalEnv = Object.fromEntries(
  [
    'JWT_PRIVATE_KEY',
    'JWT_PUBLIC_KEY',
    'STAFF_JWT_SECRET',
    'PATIENT_JWT_SECRET',
    'OTP_HMAC_SECRET',
    'INTERNAL_EVENT_TOKEN',
    'BREVO_API_KEY',
    'BREVO_SENDER_EMAIL',
    'BREVO_SENDER_NAME',
    'WHATSSMS_API_SECRET',
    'WHATSSMS_API_URL',
    'WHATSSMS_SMS_MODE',
    'WHATSSMS_SIM',
    'WHATSSMS_WHATSAPP_ACCOUNT_ID',
    'CLOUDINARY_CLOUD_NAME',
    'CLOUDINARY_API_KEY',
    'CLOUDINARY_API_SECRET',
    'CLOUDINARY_UPLOAD_PRESET',
    'CLINICAL_PHI_ENCRYPTION_KEY',
    'LAB_PHI_ENCRYPTION_KEY',
    'SMS_RECIPIENT_ENCRYPTION_KEY',
  ].filter((key) => rootEnv[key] !== undefined).map((key) => [key, rootEnv[key]]),
);

if (targets.length === 0) {
  console.error('No gateway or services with package.json found.');
  process.exit(1);
}

console.log(`Starting ${targets.length} service(s) in "${mode}" mode: ${targets.map((t) => t.name).join(', ')}`);
const gateway = targets.find((target) => target.name === 'api-gateway');
if (gateway) {
  const gatewayEnv = loadDotEnv(gateway.cwd);
  const gatewayPort = process.env.PORT || rootEnv.GATEWAY_PORT || gatewayEnv.PORT || '8000';
  console.log(`Unified Swagger UI: http://localhost:${gatewayPort}/api-docs/`);
}

const children = [];
let shuttingDown = false;

function shutdown(signal = 'SIGTERM') {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

for (const target of targets) {
  const pkg = JSON.parse(fs.readFileSync(path.join(target.cwd, 'package.json'), 'utf8'));
  const scriptName = pkg.scripts && pkg.scripts[mode] ? mode : 'start';
  const serviceEnv = loadDotEnv(target.cwd);
  const centralServiceEnv = Object.fromEntries(
    Object.entries(rootEnv)
      .filter(([key]) => target.envPrefix && key.startsWith(target.envPrefix))
      .map(([key, value]) => [key.slice(target.envPrefix.length), value]),
  );

  const child = spawn('npm', ['run', scriptName], {
    cwd: target.cwd,
    env: { ...serviceEnv, ...centralServiceEnv, ...sharedDatabaseEnv, ...sharedInternalTokenEnv, ...sharedUniversalEnv, ...process.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  prefixStream(child.stdout, target.name, process.stdout);
  prefixStream(child.stderr, target.name, process.stderr);

  child.on('exit', (code, signal) => {
    if (shuttingDown) return;
    if (code !== 0) {
      if (target.critical || failFast) {
        console.error(`[${target.name}] exited unexpectedly (code=${code}, signal=${signal}). Stopping all services...`);
        shutdown('SIGTERM');
        process.exitCode = code || 1;
      } else {
        console.warn(`[${target.name}] stopped (code=${code}, signal=${signal}). Check its .env / PostgreSQL connection; API Gateway remains running.`);
      }
    }
  });

  children.push(child);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
