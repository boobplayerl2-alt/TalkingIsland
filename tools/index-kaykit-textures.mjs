// Обновление каталога после замены коллекции: node tools/index-kaykit-textures.mjs
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collection } from '../js/kaykit-catalog-data.js';

const root = new URL(`../${encodeURIComponent(collection)}/`, import.meta.url);
const target = new URL('../js/kaykit-textures-index.json', import.meta.url);
const collator = new Intl.Collator('en', { numeric: true });
const rows = new Map();
const files = (await readdir(root, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && /\.(?:png|jpe?g|glb)$/i.test(entry.name));
const paths = files.map(entry => path.relative(fileURLToPath(root),
  path.join(entry.parentPath, entry.name)).split(path.sep).join('/')).sort(collator.compare);

function isArtwork(path) {
  const filename = path.split('/').at(-1);
  return /(?:^|[_ -])(?:contents|samples?|artwork|promo|preview|render|screenshots?)/i.test(filename)
    || /\/(?:samples?|previews?|renders?|artwork|screenshots?)\//i.test(path);
}

function category(path) {
  const [pack] = path.split('/');
  if (/\/PlayingCards\//i.test(path)) return 'cards';
  if (pack.startsWith('KayKit Board Game Bits')) return 'board';
  if (/^KayKit (Adventurers|Character Animations|Mystery Monthly|Skeletons)/.test(pack)
    || /\/character\//i.test(path)) return 'characters';
  if (/^KayKit (City Builder|Dungeon|Forest Nature|Medieval Hexagon|Platformer|Space Base)/.test(pack)) return 'world';
  return 'items';
}

function add(path, bytes, embedded) {
  const [pack] = path.split('/');
  const hash = createHash('sha256').update(bytes).digest('hex');
  const key = pack + '/' + hash;
  const row = rows.get(key) ?? [];
  row.push(embedded ? [path, ...embedded] : path);
  rows.set(key, row);
}

const urlFor = path => new URL(path.split('/').map(encodeURIComponent).join('/'), root);
for (const path of paths) {
  if (/\.glb$/i.test(path) || isArtwork(path)) continue;
  add(path, await readFile(urlFor(path)));
}

for (const path of paths.filter(path => /\.glb$/i.test(path))) {
  const buffer = await readFile(urlFor(path));
  const jsonEnd = 20 + buffer.readUInt32LE(12);
  const json = JSON.parse(buffer.toString('utf8', 20, jsonEnd));
  for (const [index, image] of (json.images ?? []).entries()) {
    if (image.bufferView === undefined) continue;
    const view = json.bufferViews[image.bufferView];
    const offset = jsonEnd + 8 + (view.byteOffset ?? 0);
    const extension = image.mimeType === 'image/jpeg' ? 'jpg' : 'png';
    const name = `${(image.name || 'texture-' + (index + 1)).replace(/\.(?:jpe?g|png)$/i, '')}.${extension}`;
    add(path, buffer.subarray(offset, offset + view.byteLength), [name, offset, view.byteLength]);
  }
}

function sourceOrder(source) {
  if (Array.isArray(source)) return 3;
  if (/\/(?:extra )?textures?\//i.test(source) && !/\/source\//i.test(source)) return 0;
  if (!/\/source\//i.test(source)) return 1;
  return 2;
}

const location = source => Array.isArray(source) ? source[0] : source;
const result = [...rows.values()].map(sources => {
  sources.sort((a, b) => sourceOrder(a) - sourceOrder(b));
  return [category(location(sources[0])), sources];
}).sort((a, b) => collator.compare(location(a[1][0]), location(b[1][0])));
await writeFile(target, '[\n' + result.map(row => '  ' + JSON.stringify(row)).join(',\n') + '\n]\n');
console.log(`Текстур: ${result.length}. Источников: ${result.reduce((sum, [, sources]) => sum + sources.length, 0)}.`);
