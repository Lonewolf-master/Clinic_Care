import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { parse } from 'yaml';

const currentDir = dirname(fileURLToPath(import.meta.url));

test('OpenAPI contract parses and documents every implemented billing route', async () => {
  const source = await readFile(resolve(currentDir, '../openapi/openapi.yaml'), 'utf8');
  const document = parse(source);
  assert.equal(document.openapi, '3.0.3');
  assert.ok(document.components.securitySchemes.bearerAuth);
  assert.ok(document.paths['/api/v1/billing/tariffs'].get);
  assert.ok(document.paths['/api/v1/billing/tariffs'].post);
  assert.ok(document.paths['/api/v1/billing/tariffs/{serviceCode}'].patch);
  assert.ok(document.paths['/api/v1/billing/invoices'].get);
  assert.ok(document.paths['/api/v1/billing/invoices/{id}'].get);
  assert.ok(document.paths['/api/v1/billing/invoices/{id}/items'].post);
  assert.ok(document.paths['/api/v1/billing/invoices/{id}/payments'].post);
  assert.equal(document.paths['/api/v1/billing/invoices'].post, undefined);
});
