// Собирает models/m_harbor.glb: корабль, лодки, причалы, верфь и башни гавани Предела, шатры и вышки застав и орочьего стана
// из KayKit Medieval Hexagon Pack.
// Каждая модель набора становится узлом с именем файла; текстура у всех общая.
// Один раз: npm install @gltf-transform/core @gltf-transform/functions
// Запуск: node tools/pack-harbor.mjs   (нужна папка «The Complete KayKit Collection v8» в корне проекта)
// Чтобы добавить предмет, впишите «папка/имя файла» в LIST, пересоберите и поставьте его в js/world/mainland-harbor.js или js/world/mainland-sites.js.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { NodeIO, Document } from '@gltf-transform/core';
import { mergeDocuments, dedup, prune, unpartition } from '@gltf-transform/functions';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SRC = process.argv[2] || path.join(ROOT, 'The Complete KayKit Collection v8/KayKit Medieval Hexagon Pack 1.0.1/Assets/gltf');
const OUT = path.join(ROOT, 'models/m_harbor.glb');
const LIST = `units/blue/ship_blue_accent decoration/props/boat decoration/props/boatrack decoration/props/anchor
  buildings/blue/building_docks_blue buildings/blue/building_shipyard_blue buildings/blue/building_watchtower_blue buildings/blue/building_tower_cannon_blue
  buildings/neutral/wall_corner_A_outside buildings/neutral/wall_corner_A_inside buildings/neutral/building_bridge_A
  buildings/blue/building_tent_blue buildings/red/building_tent_red buildings/red/building_watchtower_red buildings/red/building_tower_catapult_red`.split(/\s+/);

const io = new NodeIO(), doc = new Document(), scene = doc.createScene('harbor');
for (const key of LIST) {
  const before = new Set(doc.getRoot().listScenes());
  mergeDocuments(doc, await io.read(path.join(SRC, key + '.gltf')));
  for (const sc of doc.getRoot().listScenes()) {
    if (before.has(sc)) continue;
    for (const n of sc.listChildren()) { sc.removeChild(n); scene.addChild(n); }
    sc.dispose();
  }
}
doc.getRoot().setDefaultScene(scene);
for (const a of doc.getRoot().listAnimations()) a.dispose();
await doc.transform(dedup(), prune(), unpartition());
await io.write(OUT, doc);
console.log(`Готово: ${LIST.length} моделей, ${Math.round(fs.statSync(OUT).size / 1024)} КБ → models/m_harbor.glb`);
