// Собирает models/d_hall.glb: реквизит зала героев из KayKit Dungeon Pack одной библиотекой.
// Каждая модель набора становится узлом с именем «h_» + имя файла; текстура у всех общая.
// Один раз: npm install @gltf-transform/core @gltf-transform/functions
// Запуск: node tools/pack-hall.mjs   (нужна папка «The Complete KayKit Collection v8» в корне проекта)
// Чтобы добавить предмет в зал, впишите имя файла из набора в LIST, пересоберите и поставьте его в js/lobby.js.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { NodeIO, Document } from '@gltf-transform/core';
import { mergeDocuments, dedup, prune, unpartition } from '@gltf-transform/functions';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SRC = process.argv[2] || path.join(ROOT, 'The Complete KayKit Collection v8/KayKit Dungeon Pack 1.1/Assets/gltf');
const OUT = path.join(ROOT, 'models/d_hall.glb');
const LIST = `floor_tile_large floor_tile_large_rocks floor_wood_large_dark
  wall wall_pillar wall_arched wall_archedwindow_gated wall_inset_candles wall_shelves wall_window_closed wall_corner
  pillar pillar_decorated column stairs_wide floor_foundation_allsides
  banner_patternA_red banner_patternA_blue banner_patternA_green banner_patternA_yellow
  banner_shield_red banner_shield_blue banner_shield_green banner_shield_yellow banner_triple_red
  torch_mounted torch_lit candle_triple sword_shield sword_shield_gold
  chest_gold chest_large coin_stack_large trunk_large_A barrel_large barrel_small_stack keg_decorated crates_stacked box_stacked
  table_medium_decorated_A table_long_decorated_C bookcase_double_decoratedA shelves_decorated bench stool rubble_half`.split(/\s+/);

const io = new NodeIO(), doc = new Document(), scene = doc.createScene('hall');
for (const key of LIST) {
  const before = new Set(doc.getRoot().listScenes());
  mergeDocuments(doc, await io.read(path.join(SRC, key + '.gltf')));
  for (const sc of doc.getRoot().listScenes()) {
    if (before.has(sc)) continue;
    const holder = doc.createNode('h_' + key);
    for (const n of sc.listChildren()) { sc.removeChild(n); holder.addChild(n); }
    scene.addChild(holder);
    sc.dispose();
  }
}
doc.getRoot().setDefaultScene(scene);
for (const a of doc.getRoot().listAnimations()) a.dispose();      // крышки сундуков и двери в зале не двигаются
await doc.transform(dedup(), prune(), unpartition());
await io.write(OUT, doc);
console.log(`Готово: ${LIST.length} моделей, ${Math.round(fs.statSync(OUT).size / 1024)} КБ → models/d_hall.glb`);
