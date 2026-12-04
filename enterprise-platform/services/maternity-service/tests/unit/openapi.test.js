import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const serviceDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('OpenAPI contract (API-first requirements)', () => {
  it('parses as OpenAPI 3.0.3 and documents every mounted API route', async () => {
    const contract = parse(await readFile(path.join(serviceDir, 'docs/openapi/openapi.yaml'), 'utf8'));
    expect(contract.openapi).toBe('3.0.3');
    const expected = [
      ['/maternity/pregnancies', 'post'], ['/maternity/pregnancies', 'get'],
      ['/maternity/pregnancies/{pregnancyId}', 'get'],
      ['/maternity/pregnancies/{pregnancyId}/visits', 'post'],
      ['/maternity/pregnancies/{pregnancyId}/visits', 'get'],
      ['/maternity/pregnancies/{pregnancyId}/schedule/recalculate', 'post'],
      ['/maternity/labour-episodes', 'post'],
      ['/maternity/labour-episodes/{labourEpisodeId}/observations', 'post'],
      ['/maternity/labour-episodes/{labourEpisodeId}/partograph/print', 'get'],
      ['/maternity/pregnancies/{pregnancyId}/delivery', 'post'],
    ];
    for (const [pathName, method] of expected) {
      const operation = contract.paths[pathName]?.[method];
      expect(operation?.operationId, `${method} ${pathName}`).toBeTruthy();
      expect(operation?.description).toContain('Who:');
      expect(operation?.responses['401']).toBeDefined();
    }
    expect(contract.paths['/maternity/patient-portal/records']?.get).toBeUndefined();
  });
});
