// Обновление индекса 3D-каталога: node tools/index-kaykit-models.mjs
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collection } from '../js/kaykit-catalog-data.js';
import { assetCategory, modelName } from '../js/kaykit-model-categories.js';

const root = fileURLToPath(new URL(`../${encodeURIComponent(collection)}/`, import.meta.url));
const target = new URL('../js/kaykit-models-index.json', import.meta.url);
const collator = new Intl.Collator('en', { numeric: true });
const rows = new Map(), directories = new Map();
const files = (await readdir(root, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && /\.(?:gltf|glb|obj|fbx|blend)$/i.test(entry.name))
  .map(entry => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .sort(collator.compare);

function exportOrder(file) {
  if (/\.glb$/i.test(file)) return 0;
  if (/\.gltf$/i.test(file)) return 1;
  if (/\.obj$/i.test(file)) return 2;
  if (/\/(?:fbx\s*\(unity\)|unity)\//i.test(file)) return 4;
  return 3;
}

for (const file of files) {
  const parts = file.split('/');
  const name = parts.pop().replace(/(?:\.gltf)?\.[^.]+$/i, '');
  const directory = parts.filter((part, index) =>
    index === 0 || !/^(?:gltf|obj|fbx(?:\s*\(unity\))?|unity)$/i.test(part)
  ).join('/');
  const identity = /\.blend$/i.test(file) ? file : directory + '/' + name;
  const key = identity.toLowerCase();
  if (!rows.has(key)) rows.set(key, []);
  rows.get(key).push(file);
}

const result = [...rows.values()]
  .map(sources => sources.sort((a, b) => exportOrder(a) - exportOrder(b)))
  .sort((a, b) => collator.compare(a[0], b[0]))
  .map(sources => {
    const main = sources[0];
    return [assetCategory(main, modelName(path.posix.basename(main))), sources.map(file => {
      const directory = path.posix.dirname(file);
      if (!directories.has(directory)) directories.set(directory, directories.size);
      return [directories.get(directory), path.posix.basename(file)];
    })];
  });
await writeFile(target, '{\n  "directories": ' + JSON.stringify([...directories.keys()]) +
  ',\n  "entries": [\n' + result.map(row => '    ' + JSON.stringify(row)).join(',\n') + '\n  ]\n}\n');
console.log(`Карточек: ${result.length}. Файлов: ${files.length}.`);
