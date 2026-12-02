import { register } from 'node:module';

register('./tsLoader.mjs', import.meta.url);

const { readdir } = await import('node:fs/promises');
const { fileURLToPath, pathToFileURL } = await import('node:url');
const path = await import('node:path');

const testDir = fileURLToPath(new URL('../test/', import.meta.url));
const files = (await readdir(testDir))
  .filter((name) => name.endsWith('.test.ts'))
  .sort();

console.log(`[runTests] discovered ${files.length} test files: ${files.join(', ')}`);

for (const file of files) {
  console.log(`[runTests] loading ${file}`);
  await import(pathToFileURL(path.join(testDir, file)).href);
}
console.log('[runTests] all files loaded');