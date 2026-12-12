const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');

const platformRoot = path.resolve(__dirname, '../..');

describe('Billing migration approval gate', () => {
  it('does not apply the proposed schema from PostgreSQL bootstrap or local Compose startup', () => {
    const bootstrap = fs.readFileSync(path.join(platformRoot, 'platform/postgres/init-db.sh'), 'utf8');
    const postgresDockerfile = fs.readFileSync(path.join(platformRoot, 'platform/postgres/Dockerfile'), 'utf8');
    const compose = YAML.parse(fs.readFileSync(path.join(platformRoot, 'docker-compose.yml'), 'utf8'));
    const billingEnvironment = compose.services['billing-service'].environment;

    assert.doesNotMatch(bootstrap, /\/opt\/migrations\/billing\/001_billing_core\.sql/);
    assert.doesNotMatch(postgresDockerfile, /services\/billing-service\/migrations\/001_billing_core\.sql/);
    assert.notEqual(billingEnvironment.RUN_MIGRATIONS, 'true');
  });
});
