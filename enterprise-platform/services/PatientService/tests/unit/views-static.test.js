import { fileURLToPath } from 'node:url';
// WHAT: Checks EJS templates stay escaped, script-free, and free from business-layer access.
// COVERS: MVC view separation and CSP requirements
// USES: Node filesystem and translation dictionaries
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { messages } from '../../src/i18n/translate.js';

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map((entry) => entry.isDirectory()
    ? walk(path.join(directory, entry.name)) : [path.join(directory, entry.name)]))).flat();
}
describe('view static constraints', () => {
  it('keeps every EJS template escaped and independent from services and models', async () => {
    const files = await walk(fileURLToPath(new URL('../../src/views/', import.meta.url)));
    for (const file of files.filter((name) => name.endsWith('.ejs'))) {
      const source = await readFile(file, 'utf8');
      expect(source.startsWith('<%# WHAT:')).toBe(true);
      expect(source).not.toMatch(/<script\b|\sstyle\s*=|\son[a-z]+\s*=/i);
      expect(source).not.toMatch(/models\.|services\.|require\s*\(/);
      for (const include of source.matchAll(/<%-\s*([\s\S]*?)\s*%>/g)) expect(include[1]).toContain('include(');
    }
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.fr).sort());
  });
});
