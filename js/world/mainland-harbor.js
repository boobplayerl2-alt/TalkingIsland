// Гавань Предела: портовый городок Большой земли. Только модели KayKit (Medieval Hexagon, Dungeon, Forest Nature).
// Вызывается из js/world/mainland.js, когда библиотеки лежат в models/ (игра запущена из папки). На странице claude.ai
// остаётся прежняя гавань из отдельных моделей. Корабль, причалы, верфь и башни — библиотека models/m_harbor.glb
// (собирает tools/pack-harbor.mjs), остальное — m_town, m_camp, m_kaykit.
//
// План (север вверху, центр — костёр гавани, радиус стены 61):
//
//                      ворота, дорога на север
//          замок коменданта   ║   таверна
//       гильдия профессий   площадь    кузница
//          дом травницы      костёр    оружейный ряд
//      башня ══ верфь, лодки ─ настил ─ вышка ══ башня      стена открыта к морю
//                 мостки      причал, корабль
//
// Жители гавани (js/mainland-data.js, M_NPCS) стоят на прежних местах: постройки расставлены вокруг них.
import * as THREE from 'three';
import { HARBOR, shoreDist } from '../mainland-data.js';
import { loadProp, FILES } from '../assets.js';
import { dress, windAmp } from '../terrain.js';
import { PI } from './paint.js';
import { addPropInstances } from './instances.js';

export const HARBOR_WALL = 61;                               // радиус городской стены

export function buildMainHarbor(W, distToRoads) {
  const { scene, obst, folk, lamp, barrel, crate, lights } = W;
  const H = HARBOR, jobs = [];
  // Предмет из библиотек: имя узла, место от центра гавани, поворот, масштаб, радиус препятствия (cover — закрывает от стрел), высота
  const put = (name, dx, dz, ry = 0, s = 1, r = 0, y = 0, cover = false) => { if (r) obst.add(H.x + dx, H.z + dz, r, cover); jobs.push([name, H.x + dx, H.z + dz, ry, s, y]); };
  const face = (dx, dz, tx = 0, tz = 0) => Math.atan2(tx - dx, tz - dz);      // поворот, при котором фасад (+Z модели) смотрит на точку
  const house = (name, dx, dz, s, r, tx, tz) => put(name, dx, dz, face(dx, dz, tx, tz), s, r, 0, true);
  const man = (dx, dz, ry, model, o = {}) => folk.push({ x: H.x + dx, z: H.z + dz, ry, model, kind: 'peasant', ...o });
  const glow = (dx, dz, h = 2.6) => { const l = new THREE.PointLight(0xffa050, 14, 16, 1.8); l.position.set(H.x + dx, h, H.z + dz); scene.add(l); lights.push(l); };

  // --- стена: кольцо из пролётов, ворота там, где проходит дорога на север, к морю стена открыта; на концах пушечные башни ---
  const N = 32, SEG = (2 * PI * HARBOR_WALL) / N, OPEN = 0.55;       // пролёт набора длиной 2: масштаб = длина дуги / 2
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * PI * 2, dx = Math.cos(a) * HARBOR_WALL, dz = Math.sin(a) * HARBOR_WALL;
    if (Math.sin(a) > OPEN) continue;
    const gate = distToRoads(H.x + dx, H.z + dz) < SEG * 0.5 && dz < 0;
    put(gate ? 'wall_straight_gate' : 'wall_straight', dx, dz, -a - PI / 2, SEG / 2);
    for (const t of [-0.4, -0.2, 0, 0.2, 0.4]) { if (gate && Math.abs(t) < 0.3) continue; obst.add(H.x + dx - Math.sin(a) * SEG * t, H.z + dz + Math.cos(a) * SEG * t, 2.3, true); }
    if (gate) for (const side of [-1, 1]) {
      const fx = dx - Math.sin(a) * SEG * 0.46 * side, fz = dz + Math.cos(a) * SEG * 0.46 * side;
      put('flag_blue', fx * 1.05, fz * 1.05, -a, 12); put('torch_lit', fx * 0.9, fz * 0.9, 0, 1.5, 0.5); glow(fx * 0.9, fz * 0.9);
      man(fx * 0.84 + side * 0.6, fz * 0.84, 0, side > 0 ? 'npc_knight' : 'npc_knight2', { kind: 'soldier' });      // стража у ворот, лицом в город
    }
  }
  for (const side of [-1, 1]) {
    const a = PI / 2 + side * (PI / 2 - Math.asin(OPEN) + 0.07), dx = Math.cos(a) * HARBOR_WALL, dz = Math.sin(a) * HARBOR_WALL;
    put('building_tower_cannon_blue', dx, dz, side * 0.5, 8.5, 4.6, 0, true); put('flag_blue', dx * 0.93, dz * 0.93 + 4.5, 0, 12);
  }

  // --- постройки: каждая стоит за своим жителем и смотрит на площадь ---
  house('building_castle_blue', -25, -38, 5, 7.2, -6, -16);                 // замок коменданта Брандта
  put('banner_triple_red', -13.5, -31, face(-13.5, -31, -4, -20), 1.1); put('weaponrack', -10.5, -33.5, 0.6, 7, 0.9); put('sword_shield', 1.5, -31, -0.3, 1.1, 0.8);
  house('building_tavern_red', 27, -39, 8.5, 5.6, 8, -18);                  // таверна у северной стены
  put('keg', 17.5, -34, 0.5, 1, 1.2); put('barrel_large', 20, -30.5, 0, 1, 1.1); put('table_long', 12.5, -37, 1.2, 0.9, 2); for (const [dx, dz] of [[10.2, -36], [11.2, -39.4], [14.8, -38], [13.8, -34.6]]) put('stool', dx, dz, 0, 1.1);
  house('building_barracks_blue', -38, -12, 7, 5.6, -16, -10);              // гильдия профессий магистра Ольгерда
  put('banner_thin_blue', -30.5, -6.5, PI / 2, 1.2); put('bench_decorated', -27, -17.5, face(-27, -17.5, -16, -10), 1.1, 1.1);
  house('building_blacksmith_blue', 37, -9, 8.5, 5.4, 18, -8);              // кузница Торвальда
  put('barrel', 27.5, -13.5, 0, 6, 0.7); put('resource_lumber', 28.5, -2, 0.4, 7, 1.4); put('bucket_water', 26, -5.5, 0, 7, 0.5);
  house('building_market_blue', 36, 15, 7.5, 6, 16, 12);                    // оружейный ряд бронницы Ингрид
  put('crate_A_big', 26.5, 20.5, 0.3, 6, 0.8); put('crate_B_small', 27.8, 22, 1, 6); put('weaponrack', 25, 6.5, -1.2, 7, 0.9);
  house('building_home_B_green', -36, 15, 8, 4.6, -16, 12);                 // дом травницы Златы
  put('Food_Basket_A_Berries', -26.5, 8, 0, 1.2); put('Basket_Mushrooms', -27.5, 17.5, 1, 1.2); put('flax_flower_A', -29.5, 20, 0, 1.6); put('flax_flower_B', -31, 21.5, 1, 1.6); put('flax_flower_A', -28, 22.5, 2, 1.5);
  house('building_home_A_red', -11, -51, 8, 4, -4, -30); house('building_home_A_yellow', 13, -52, 8, 4, 4, -30);      // дома у ворот
  house('building_home_B_blue', -46, 5, 7.5, 4.4, -20, 2); house('building_home_A_green', 47, 2, 8, 4, 20, 2);
  put('building_well_blue', 9, -9, 0.4, 6.5, 2.2);
  put('wagon_hay', 15, -24, 0.9, 1, 2.3); put('haybale', 19.5, -21, 0.3, 1, 1.1); put('haybale', 20.5, -23.4, 1.2, 1);

  // --- площадь: плиты вокруг костра ---
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { if (!i && !j) continue; put('floor_tile_large', i * 6, j * 6, 0, 1.5, 0, 0.07); }
  for (const [dx, dz] of [[-13, -13], [13, -13], [-13, 13], [13, 13], [-22, 30], [22, 30], [0, -44], [-30, -26], [30, -24]]) lamp(H.x + dx, H.z + dz);
  put('bench', -7, 15.5, 0, 1.2, 1); put('bench', 7, 15.5, 0, 1.2, 1);

  // --- набережная: настил, вышка, груз, верфь и лодки ---
  for (let i = -3; i <= 3; i++) put('floor_wood_large', i * 6, 45, 0, 1.5, 0, 0.07);
  put('building_watchtower_blue', -15, 40, 0.4, 7.5, 3.6, 0, true);
  put('crates_stacked', 12, 41, 0.3, 1, 1.5); put('barrel_large', 16, 43.5, 0, 1, 1.1); put('Food_Barrel_Fish', 9, 44.5, 0.5, 1.1, 0.8); put('Food_Barrel_Fish', 10.6, 46.2, 2, 1.1, 0.8);
  put('box_stacked', 20.5, 40, 0.8, 0.6, 1.4); put('crate_long_A', -7, 43, 1.3, 6, 1.1); put('sack', -9.5, 45.5, 0.4, 9); put('sack', -8.4, 46.6, 1.7, 9); put('anchor', 6.2, 48.2, 0.6, 9, 0.6);
  for (let i = 0; i < 4; i++) barrel(H.x + 23 + (i % 2) * 1.1, H.z + 44 + i * 0.9);
  crate(H.x - 20, H.z + 46, 0.4); crate(H.x - 21.4, H.z + 47.3, 1.1, 0.7);
  house('building_shipyard_blue', -37, 38, 8, 7, -20, 46);
  put('boatrack', -27, 50, 0.3, 9, 1.4); put('boat', -27, 50, 0.3, 9, 0, 1.1); put('boat', -33.5, 53, 1.9, 9, 1.2); put('boat', 31, 47, -0.8, 9, 1.2); put('boatrack', 36, 43, 1.2, 9, 1.4);

  // --- причал и мостки: помосты набора на сваях, палуба чуть выше воды; корабль у конца причала ---
  const DOCK = 9, deckY = 0.45;                                // помост модели лежит в её нуле, сваи уходят вниз на длину пролёта
  let shoreZ = 40; while (shoreDist(H.x, H.z + shoreZ) > 0) shoreZ += 1;      // где у причала кончается суша
  for (let i = 0; i < 3; i++) put('building_docks_blue', 0, 50 + DOCK * (1 + 2 * i), i % 2 ? -PI / 2 : PI / 2, DOCK, 0, deckY);
  const pierEnd = 50 + DOCK * 6;
  put('ship_blue_accent', 14, Math.max(pierEnd - 16, shoreZ + 16), 0, 11);
  obst.add(H.x + 14, H.z + pierEnd - 22, 5, true); obst.add(H.x + 14, H.z + pierEnd - 10, 5, true);
  let jettyZ = 40; while (shoreDist(H.x - 26, H.z + jettyZ) > 6) jettyZ += 1;
  put('building_docks_blue', -26, jettyZ + DOCK * 0.8, PI / 2, DOCK, 0, deckY);
  put('boat', -31.5, jettyZ + 13, 0.5, 9, 0, 0.05); put('boat', -20.5, jettyZ + 17, 2.4, 9, 0, 0.05);
  lamp(H.x - 4.5, H.z + 49); lamp(H.x + 4.5, H.z + 49);

  // --- зелень у стен ---
  for (const [n, dx, dz, s] of [['Tree_1_B', -44, -28, 2.3], ['Tree_4_A', 44, -26, 2.2], ['Tree_3_A', -50, 22, 2.1], ['Tree_1_A', 51, 20, 2.2], ['Bush_1_D', -19, -47, 1.2], ['Bush_2_B', 21, -50, 1.3], ['Bush_4_B', 44, 9.5, 1.1], ['Bush_2_D', -43, 23, 1.2], ['Rock_3_K', 40, 30, 1], ['Rock_1_G', -47, 30, 0.9]]) put(n, dx, dz, dx, s, n.startsWith('Tree') ? 0.9 : 0);

  // --- горожане: стража, грузчики у причала, гуляющие ---
  man(4.5, 45, PI, 'npc_knight', { kind: 'soldier' });
  man(11.5, 43.6, -1.9, 'camp_porter'); man(-12.6, -8.8, 0.9, 'camp_eater', { sit: true }); man(3.2, 3.4, -2.4, 'camp_sitter', { sit: true });
  man(10.2, -36, 1.2, 'camp_eater', { sit: true }); man(14.8, -38, -1.9, 'camp_sitter', { sit: true });      // за столом у таверны
  man(25, -3.5, -1.5, 'camp_porter'); man(-24, 44, 2.2, 'walker_b', { wander: 5, scale: 0.95 }); man(30, 28, 0, 'walker_a', { wander: 8 });      // подмастерье у кузницы, рыбак у лодок, прохожий
  man(-6, 24, 0, 'walker_a', { wander: 9 }); man(8, -26, 0, 'walker_b', { wander: 8, scale: 0.95 }); man(22, 4, 0, 'walker_c', { wander: 7 }); man(-22, -24, 0, 'npc_knight2', { kind: 'soldier', wander: 10 });

  placeJobs(scene, jobs, [FILES.m_harbor, FILES.m_town, FILES.m_camp, FILES.m_kaykit]);
}

// Ставит набранные предметы, когда библиотеки загрузятся: [имя узла, x, z, поворот, масштаб, высота].
// Имя ищется в библиотеках по порядку списка files — первым идёт набор, из которого брать одноимённые предметы.
export function placeJobs(scene, jobs, files) {
  Promise.all(files.map((f) => loadProp(f))).then((libs) => {
    libs.forEach((l) => l.scene.updateMatrixWorld(true));
    const mats = new Map(), sway = (m, name) => { const a = windAmp(name); if (!a) return m; const k = m.uuid + a; if (!mats.has(k)) mats.set(k, dress(m, true, false, a)); return mats.get(k); };
    // Одинаковые предметы собираются в общие сетки по участкам (js/world/instances.js), как реквизит острова:
    // сотня бочек, пролётов стены и ящиков рисуется несколькими вызовами, а не сотней.
    const byName = new Map(), local = new THREE.Object3D(), inv = new THREE.Matrix4(), rel = new THREE.Matrix4();
    for (const [name, x, z, ry, s, y] of jobs) {
      local.position.set(x, y ?? 0, z); local.rotation.set(0, ry ?? 0, 0); local.scale.setScalar(s ?? 1); local.updateMatrix();
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(local.matrix.clone());
    }
    for (const [name, list] of byName) {
      let node = null; for (const l of libs) { node = l.scene.getObjectByName(name); if (node) break; }
      if (!node) { console.warn('В библиотеках нет предмета', name); continue; }
      inv.copy(node.matrixWorld).invert();
      node.traverse((o) => {
        if (!o.isMesh) return;
        rel.multiplyMatrices(inv, o.matrixWorld);
        addPropInstances(scene, name, o.geometry, sway(o.material, name), list, rel);
      });
    }
  }).catch((err) => console.warn('Библиотеки не загрузились:', err));
}
