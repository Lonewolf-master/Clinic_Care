import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const openApiPath = path.resolve(currentDir, '../../openapi/openapi.yaml');
const openApiSpec = parse(readFileSync(openApiPath, 'utf8'));

export default openApiSpec;
