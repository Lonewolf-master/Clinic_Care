// WHAT: Saves and retrieves JPEG photos beneath the configured storage directory.
// COVERS: protected patient photo storage
// USES: Node filesystem promises
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function createDiskPhotoStorage(directory) {
  const fileFor = (id) => {
    if (!uuid.test(id)) throw new TypeError('Invalid patient identifier');
    return path.join(directory, `${id}.jpg`);
  };
  return {
    async save(id, bytes) { await mkdir(directory, { recursive: true }); await writeFile(fileFor(id), bytes, { mode: 0o600 }); },
    async get(id) { try { return await readFile(fileFor(id)); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } }
  };
}
