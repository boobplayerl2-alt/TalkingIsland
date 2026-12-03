// Сохраняет геометрию, кости и UV KayKit, вшивает все уникальные клипы родного рига.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const pack = path.join(root, 'The Complete KayKit Collection v8');
const animationRoot = path.join(pack, 'KayKit Character Animations 1.1', 'Animations', 'gltf');
const output = path.join(root, 'models', 'catalog');
const monsters = [
  { id: 'mine_warden', rig: 'Large', source: 'KayKit Mystery Monthly Series 5 (1.1)/7 - January 2025 - FrostGolem/characters/FrostGolem.glb',
    tint: [.68, .43, .23], armor: ['Body', 'Head'], ore: [.58, .62, .78] },
  { id: 'ore_crawler', rig: 'Medium', source: 'KayKit Mystery Monthly Series 6 (1.1)/5 - November 2025 - Plant Warrior/characters/PlantWarrior.glb',
    tint: [.48, .55, .81], armor: ['Head', 'Cloak'], ore: [.72, .68, .97] },
  { id: 'corrupted_miner', rig: 'Medium', source: 'KayKit Adventurers 2.0/Characters/gltf/Engineer.glb',
    tint: [.68, .73, .62], armor: ['Goggles', 'Backpack'], ore: [.82, .64, .72], pickaxe: true },
];

function parseGlb(bytes) {
  if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2) throw Error('Ожидался GLB 2.0.');
  const len = bytes.readUInt32LE(12);
  return { json: JSON.parse(bytes.toString('utf8', 20, 20 + len)), binary: bytes.subarray(28 + len) };
}

function encodeGlb(json, binary) {
  const pad = (b, n = 0) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, n)]);
  const layout = pad(Buffer.from(JSON.stringify(json)), 32), data = pad(binary);
  const chunk = (b, tag) => {
    const header = Buffer.alloc(8);
    header.writeUInt32LE(b.length);
    header.write(tag, 4, 'ascii');
    return Buffer.concat([header, b]);
  };
  const header = Buffer.alloc(12);
  header.write('glTF'); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + layout.length + data.length, 8);
  return Buffer.concat([header, chunk(layout, 'JSON'), chunk(data, 'BIN\0')]);
}

function appendBuffers(target, binary) {
  const pieces = [binary];
  let length = binary.length;
  function append(bytes) {
    const padding = (4 - length % 4) % 4;
    if (padding) pieces.push(Buffer.alloc(padding));
    const offset = length + padding;
    pieces.push(bytes); length = offset + bytes.length;
    return offset;
  }
  function view(bytes, properties = {}) {
    const bufferView = target.bufferViews.length;
    target.bufferViews.push({ ...properties, buffer: 0, byteLength: bytes.length, byteOffset: append(bytes) });
    return bufferView;
  }
  return {
    view,
    accessors(source, data) {
      const views = new Map(), accessors = new Map();
      return (index) => {
        if (accessors.has(index)) return accessors.get(index);
        const accessor = source.accessors[index];
        if (accessor.sparse) throw Error('Разреженный accessor отсутствует в ожидаемом формате KayKit.');
        const v = source.bufferViews[accessor.bufferView];
        if (v.buffer !== 0) throw Error('Для исходника KayKit ожидался один буфер.');
        if (!views.has(accessor.bufferView)) {
          const offset = v.byteOffset ?? 0;
          views.set(accessor.bufferView, view(data.subarray(offset, offset + v.byteLength), v));
        }
        const outputIndex = target.accessors.length;
        target.accessors.push({ ...accessor, bufferView: views.get(accessor.bufferView) });
        accessors.set(index, outputIndex);
        return outputIndex;
      };
    },
    finish() { target.buffers = [{ byteLength: length }]; return Buffer.concat(pieces); }
  };
}

async function loadPool(rig) {
  const directory = path.join(animationRoot, `Rig_${rig}`);
  const names = (await readdir(directory)).filter(name => name.endsWith('.glb')).sort();
  return Promise.all(names.map(async file => ({ file, ...parseGlb(await readFile(path.join(directory, file))) })));
}

function installPool(target, binary, bones, pool) {
  const names = new Set((target.animations ??= []).map(clip => clip.name));
  for (const { json, binary: data } of pool) {
    const accessor = binary.accessors(json, data);
    for (const clip of json.animations) {
      if (names.has(clip.name)) continue;
      const channels = clip.channels.map(({ sampler, target: original }) => {
        const name = json.nodes[original.node].name, node = bones.get(name);
        if (node == null) throw Error(`${clip.name}: нет кости '${name}'.`);
        return { sampler, target: { ...original, node } };
      });
      const samplers = clip.samplers.map(s => ({ ...s, input: accessor(s.input), output: accessor(s.output) }));
      target.animations.push({ name: clip.name, channels, samplers });
      names.add(clip.name);
    }
  }
}

function tintMaterials(gltf, monster) {
  const color = (rgb) => ({ ...gltf.materials[0], pbrMetallicRoughness: { ...gltf.materials[0].pbrMetallicRoughness, baseColorFactor: [...rgb, 1], roughnessFactor: .82 } });
  const ore = color(monster.ore);
  gltf.materials[0] = color(monster.tint);
  gltf.materials.push(ore);
  for (const node of gltf.nodes) {
    if (node.mesh != null && monster.armor.some(piece => node.name.endsWith(`_${piece}`))) {
      for (const p of gltf.meshes[node.mesh].primitives) p.material = 1;
    }
  }
}

async function attachTool(target, binary, socket, { name, scale, translation = [0, 0, 0] }) {
  const directory = path.join(pack, 'KayKit RPG Tools Bits 1.0', 'Assets', 'gltf');
  const source = JSON.parse(await readFile(path.join(directory, `${name}.gltf`), 'utf8'));
  const accessor = binary.accessors(source, await readFile(path.join(directory, source.buffers[0].uri)));
  const image = source.images[0];
  const imageIndex = target.images.push({ name: image.name, mimeType: image.mimeType,
    bufferView: binary.view(await readFile(path.join(directory, image.uri))) }) - 1;
  const sampler = target.samplers.push(source.samplers[source.textures[0].sampler] ?? {}) - 1;
  const texture = target.textures.push({ source: imageIndex, sampler }) - 1;
  const original = source.materials[0];
  const material = target.materials.push({ ...original, pbrMetallicRoughness: { ...original.pbrMetallicRoughness,
    baseColorTexture: { ...original.pbrMetallicRoughness.baseColorTexture, index: texture } } }) - 1;
  const mesh = target.meshes.push({ name, primitives: source.meshes[0].primitives.map(p => ({ ...p, material,
    indices: accessor(p.indices), attributes: Object.fromEntries(Object.entries(p.attributes).map(([name, i]) => [name, accessor(i)])) })) }) - 1;
  const node = target.nodes.push({ name, mesh, translation, scale: [scale, scale, scale] }) - 1;
  (target.nodes[socket].children ??= []).push(node);
}

await mkdir(output, { recursive: true });
const pools = Object.fromEntries(await Promise.all(['Medium', 'Large'].map(async size => [size, await loadPool(size)])));
for (const monster of monsters) {
  const { json, binary: data } = parseGlb(await readFile(path.join(pack, monster.source)));
  if (json.skins[0].name !== `Rig_${monster.rig}`) throw Error(`${monster.id}: исходный скелет не совпадает с библиотекой.`);
  const bones = new Map(json.skins[0].joints.map(i => [json.nodes[i].name, i]));
  const binary = appendBuffers(json, data), pool = pools[monster.rig];
  installPool(json, binary, bones, pool);
  tintMaterials(json, monster);
  if (monster.pickaxe) {
    await attachTool(json, binary, bones.get('handslot.r'), { name: 'pickaxe', scale: .74 });
    await attachTool(json, binary, bones.get('hips'), { name: 'lantern', scale: .40, translation: [.29, .02, .10] });
  }
  json.extras = { kaykitSource: monster.source, animationFiles: pool.map(e => e.file) };
  await writeFile(path.join(output, monster.id + '.glb'), encodeGlb(json, binary.finish()));
  console.log(`${monster.id}: ${json.animations.length} клипов Rig_${monster.rig}`);
}
