// Сборка models/b_chess.glb из набора KayKit Board Game Bits 1.0 (CC0): шахматные фигуры, доска, флаги, песочные часы, монета.
// Узел верхнего уровня называется как файл набора. Запуск: node tools/pack-chess.mjs
import { NodeIO, Document } from '@gltf-transform/core';
import { mergeDocuments, unpartition, dedup, prune } from '@gltf-transform/functions';
const SRC = process.argv[2] ?? 'The Complete KayKit Collection v8/KayKit Board Game Bits 1.0/Assets/gltf/';
const OUT = process.argv[3] ?? 'models/b_chess.glb';
const NAMES = ['chess_white_pawn', 'chess_white_rook', 'chess_white_knight', 'chess_white_bishop', 'chess_white_queen', 'chess_white_king',
  'chess_black_pawn', 'chess_black_rook', 'chess_black_knight', 'chess_black_bishop', 'chess_black_queen', 'chess_black_king',
  'board_A', 'flag_A_red', 'flag_A_blue', 'hourglass', 'coin_10_gold'];
const io = new NodeIO(); const doc = new Document(); doc.createBuffer();
const scene = doc.createScene('chess');
for (const name of NAMES) {
  const src = await io.read(SRC + name + '.gltf');
  const map = mergeDocuments(doc, src);
  const root = doc.createNode(name);
  for (const s of src.getRoot().listScenes()) for (const n of s.listChildren()) root.addChild(map.get(n));
  scene.addChild(root);
}
for (const s of doc.getRoot().listScenes()) if (s !== scene) s.dispose();
await doc.transform(unpartition(), dedup(), prune());
await io.write(OUT, doc);
console.log('готово', OUT);
