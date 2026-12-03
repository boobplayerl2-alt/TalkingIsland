// Упаковывает недостающие варианты оружия KayKit в автономные GLB.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const pack = path.join(root, 'The Complete KayKit Collection v8');
const models = [
  ['w_bow_wood', 'KayKit Medieval Hexagon Pack 1.0.1/Assets/gltf/units/neutral/bow.gltf', [0, 0, Math.SQRT1_2, Math.SQRT1_2], 5.3],
  ['w_bow_hunt', 'KayKit Adventurers 2.0/Assets/gltf/bow_withString.gltf', [0, -Math.SQRT1_2, 0, Math.SQRT1_2], 1],
  ['w_hammer_paladin', 'KayKit Mystery Monthly Series 4 (1.1)/10 - April 2024 - Paladin/assets/gltf/paladin_hammer.gltf', null, 1.2],
];

const pad = (b, octet = 0) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, octet)]);
function chunk(bytes, tag) {
  const header = Buffer.alloc(8);
  header.writeUInt32LE(bytes.length);
  header.write(tag, 4, 'ascii');
  return Buffer.concat([header, bytes]);
}
for (const [id, relative, rotation, scale] of models) {
  const source = path.join(pack, relative), dir = path.dirname(source);
  const gltf = JSON.parse(await readFile(source, 'utf8'));
  if (gltf.buffers.length !== 1 || gltf.scenes[gltf.scene ?? 0].nodes.length !== 1) throw Error(`Неожиданная структура: ${relative}`);
  const files = [pad(await readFile(path.join(dir, decodeURIComponent(gltf.buffers[0].uri))))];
  for (const image of gltf.images ?? []) {
    if (!image.uri) continue;
    const bytes = await readFile(path.join(dir, decodeURIComponent(image.uri)));
    image.bufferView = gltf.bufferViews.length;
    gltf.bufferViews.push({ buffer: 0, byteOffset: files.reduce((total, b) => total + b.length, 0), byteLength: bytes.length });
    image.mimeType ??= image.uri.endsWith('.png') ? 'image/png' : 'image/jpeg';
    delete image.uri;
    files.push(pad(bytes));
  }
  const bin = Buffer.concat(files), scene = gltf.scenes[gltf.scene ?? 0];
  gltf.buffers = [{ byteLength: bin.length }];
  const parent = { name: id, children: scene.nodes, scale: [scale, scale, scale] };
  if (rotation) parent.rotation = rotation;
  scene.nodes = [gltf.nodes.length];
  gltf.nodes.push(parent);
  const body = Buffer.concat([chunk(pad(Buffer.from(JSON.stringify(gltf)), 32), 'JSON'), chunk(bin, 'BIN\0')]);
  const header = Buffer.alloc(12);
  header.write('glTF'); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + body.length, 8);
  await writeFile(path.join(root, 'models', id + '.glb'), Buffer.concat([header, body]));
  console.log(id);
}
