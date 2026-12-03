// Застава Южного дозора: стартовый лагерь как маленькое поселение. Только модели KayKit
// (Medieval Hexagon, Dungeon, Forest Nature, Resource Bits). Часть сборки мира: вызывается из js/world.js.
import * as THREE from 'three';
import { loadProp, FILES } from '../assets.js';
import { CAMP, distToRoads } from '../data.js';
import { PI } from './paint.js';

export const CAMP_R = 30;                                    // радиус частокола

export function buildCamp(W) {
  const { scene, obst, model, folk, lights, emitters, fires } = W;
  const C = CAMP, jobs = [];
  // Предмет из библиотек m_camp и m_kaykit: имя узла, место относительно центра лагеря, поворот, масштаб, радиус препятствия
  const put = (name, dx, dz, ry = 0, s = 1, r = 0, y = 0) => { const x = C.x + dx, z = C.z + dz; if (r && distToRoads(x, z) < r + 2.4) console.warn('Лагерь: предмет стоит на дороге', name, dx, dz); if (r) obst.add(x, z, r); jobs.push([name, x, z, ry, s, y]); };
  const HEX = 6;                                             // мелочь из Medieval Hexagon сделана в масштабе карты, её надо увеличить
  const man = (dx, dz, ry, modelKey, o = {}) => { if (distToRoads(C.x + dx, C.z + dz) < 3) console.warn('Лагерь: житель стоит на дороге', modelKey, dx, dz); return folk.push({ x: C.x + dx, z: C.z + dz, ry, model: modelKey, kind: 'peasant', ...o }); };

  // --- частокол по кругу: пролёты пропускаются там, где проходит дорога, по краям проёмов факелы и флаги ---
  const N = 40, seg = (2 * PI * CAMP_R) / N;
  let prevOpen = false;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * PI * 2, dx = Math.cos(a) * CAMP_R, dz = Math.sin(a) * CAMP_R;
    const open = distToRoads(C.x + dx, C.z + dz) < 5.5;
    if (open !== prevOpen && i > 0) { const b = a - (open ? 0.5 : -0.5) * (PI * 2 / N), ex = Math.cos(b) * CAMP_R, ez = Math.sin(b) * CAMP_R; put('torch_lit', ex * 0.97, ez * 0.97, 0, 1.5, 0.5); put('flag_blue', ex * 1.03, ez * 1.03, -b, 11, 0.4); lamp(C.x + ex, C.z + ez); }
    prevOpen = open;
    if (open || i === N) continue;
    put('fence_wood_straight', dx, dz, -a, seg / 1.15, 0);
    for (const t of [-0.33, 0, 0.33]) obst.add(C.x + dx - Math.sin(a) * seg * t, C.z + dz + Math.cos(a) * seg * t, 0.9, true);
  }
  function lamp(x, z) { const l = new THREE.PointLight(0xffa050, 14, 14, 1.8); l.position.set(x, 2.6, z); scene.add(l); lights.push(l); }

  // --- костёр в центре: камни кругом, поленья, табуреты; место отдыха и возрождения ---
  for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; put('Rock_2_C', Math.cos(a) * 1.15, Math.sin(a) * 1.15, a * 3, 0.42); }
  for (let i = 0; i < 3; i++) put('Wood_Log_A', 0, 0, (i / 3) * PI, 0.9, 0, 0.1);
  for (const a of [0.6, 1.9, 3.5, 4.9]) put('stool', Math.cos(a) * 3.3, Math.sin(a) * 3.3, a, 1.2, 0.6);
  { const l = new THREE.PointLight(0xff8a3c, 28, 20, 1.8); l.position.set(C.x, 1.4, C.z); scene.add(l); lights.push(l); }
  obst.add(C.x, C.z, 1.3); emitters.push({ kind: 'fire', x: C.x, z: C.z }); fires.push({ id: 'camp', name: 'Костёр заставы', x: C.x, z: C.z });

  // --- постройки ---
  model('barracks', C.x + 2, C.z - 20, 0, 10, 5.4);                       // казарма дозора на севере
  put('banner_shield_blue', -4.5, -13.6, 0, 1.1); put('banner_patternA_blue', 8.5, -13.6, 0, 1.1);
  put('weaponrack', -6, -15.5, 0.3, 7, 0.9); put('sword_shield', 10.5, -15.2, -0.4, 1.1, 0.8);
  model('home_A', C.x + 19, C.z - 9, -1.1, 9, 4.2); model('home_B', C.x + 21.5, C.z + 6, -1.7, 9, 4.2);    // дома крестьян на востоке
  put('bucket_water', 15.5, -3.5, 0, 7, 0.5); put('sack', 16, 9.5, 0.8, 9); put('sack', 17.2, 10.4, 2, 9);
  model('well', C.x + 9, C.z + 9, 0.5, 6, 2);
  put('building_tower_B_blue', -25.5, -7.5, 0.8, 7, 4.2);                    // дозорная вышка у северо-западного края
  put('ladder', -23, -10.6, 0.8, 6);
  // стрельбище на юго-востоке
  put('building_archeryrange_blue', 13, 19, -2.4, 7, 4.6); put('target', 4.5, 22.5, 2.6, 8, 0.8); put('target', 7.5, 24.5, 2.9, 8, 0.8); put('bucket_arrows', 9.5, 14.5, 0, 7, 0.4); put('weaponrack', 17.5, 13.2, -1.2, 7, 0.9);
  // лесопилка и дровяной двор на юге
  put('building_lumbermill_blue', -7, 21.5, 2.9, 7.5, 4.2); put('Wood_Log_Stack', -13.5, 17.5, 0.5, 1.5, 1.4); put('Wood_Log_Stack', -1.5, 16.5, 2.1, 1.3, 1.2); put('resource_lumber', -12, 23.5, 1.2, 7, 1.6); put('Wood_Planks_Stack_Medium', -2.5, 25.5, 0.3, 1.6, 1.1); put('Wood_Log_A', -10.2, 14.6, 1.1, 1.3, 0.7, 0.05);
  // палатки дозорных на западе и юго-западе
  for (const [dx, dz, ry] of [[-12.5, 3, 1.4], [-9.5, 10.5, 0.9]]) { put('tent', dx, dz, ry, 9.5, 2.3); put('bed_floor', dx + Math.cos(ry) * 3.6, dz - Math.sin(ry) * 3.6 + 0.4, ry, 0.85); }
  put('trunk_medium_A', -6.6, 7.2, 1.3, 1.2, 0.8); put('crate_A_big', -15, 14.8, 0.4, HEX, 0.8); put('crate_B_small', -13.9, 13.6, 1, HEX);
  // склад у северной стены и общий стол
  put('building_stage_A', -12, -22, 0.35, 8, 3.6); put('crates_stacked', -12.5, -22.3, 0.5, 1, 0, 2.2); put('barrel_large', -8.6, -24.4, 0, 1, 1.1); put('keg', -15.8, -20.3, 1.3, 1, 1.2); put('barrel_small_stack', -5.6, -25.6, 0.1, 1, 1.2);
  put('pallet', -17.5, -24, 0.2, 7); put('crate_long_A', -17.5, -24, 0.2, HEX, 1.2, 0.5); put('crate_open', -14.5, -25.5, 1.1, HEX, 1);
  put('table_long_decorated_A', -9, -6.5, 0.45, 1.1, 0); obst.add(C.x - 9.8, C.z - 5, 1.3); obst.add(C.x - 8.2, C.z - 8, 1.3);
  for (const [dx, dz] of [[-11.6, -7.6], [-10.6, -9.8], [-7.4, -3.2], [-6.4, -5.4]]) put('stool', dx, dz, 0.45, 1.15);
  put('wheelbarrow', 6.5, -11.5, 2.3, 6, 0.9); put('barrel', 12.2, 11, 0, HEX, 0.7); put('barrel', 13.4, 11.9, 1, HEX, 0.7); put('box_stacked', 23.5, -1.5, 0.2, 0.55, 1.3);
  for (const [dx, dz] of [[-6.5, 5.5], [6.5, -5.5], [-3, -9.5]]) { put('torch_lit', dx, dz, 0, 1.5, 0.45); lamp(C.x + dx, C.z + dz); }
    // зелень у стен и домов
  for (const [n, dx, dz, s] of [['Bush_1_D', 25.5, -15, 1.2], ['Bush_2_B', 26.5, 11.5, 1.3], ['Bush_4_B', 15, 25.5, 1.1], ['Bush_2_D', -3, -27.5, 1.2], ['Tree_1_B', 26, 1.5, 2.3], ['Tree_4_A', -26.5, -11, 2.2], ['Tree_3_A', 2, 27.5, 2.2], ['Rock_3_K', 24, 17.5, 1], ['Rock_1_G', -22.5, 17.5, 0.9]]) put(n, dx, dz, dx, s, n.startsWith('Tree') ? 0.8 : 0);
  // поле за восточной стеной
  put('building_grain', 43, 5, 0.3, 8, 0); put('fence_wood_straight', 35.5, 12.5, 0.3, 4); put('sack', 37, -3, 1, 9);

  // --- жители: дозорные и крестьяне ---
  const gates = [];
  for (let i = 0; i < N; i++) { const a = (i / N) * PI * 2; if (distToRoads(C.x + Math.cos(a) * CAMP_R, C.z + Math.sin(a) * CAMP_R) < 2.2) gates.push(a); }
  gates.filter((a, i) => i === 0 || Math.abs(a - gates[i - 1]) > 0.5).forEach((a, i) => {
    for (const side of [-1, 1]) { const b = a + side * 0.3; if (distToRoads(C.x + Math.cos(b) * (CAMP_R - 1.8), C.z + Math.sin(b) * (CAMP_R - 1.8)) < 3.4) continue; man(Math.cos(b) * (CAMP_R - 1.8), Math.sin(b) * (CAMP_R - 1.8), Math.atan2(Math.cos(b), Math.sin(b)), side > 0 ? 'npc_knight' : 'npc_knight2', { kind: 'soldier', talk: side > 0, key: `campgate${i}`, title: 'Страж ворот' }); }
  });
  man(-2.9, 2.4, 2.3, 'soldier_sit', { kind: 'soldier', sit: true, talk: true, key: 'campfire1', title: 'Дозорный у костра' });
  man(2.6, 2.8, -2.4, 'camp_sitter', { sit: true });
  man(7.5, 20, 2.75, 'camp_trainee', { kind: 'soldier' }); man(10.8, 16.2, 2.6, 'camp_archer', { kind: 'soldier' });
  man(-11.2, 16.2, -1.2, 'camp_chopper', {}); man(-10.2, -21.5, 2.6, 'camp_porter', {});
  man(-12.4, -8.4, 0.45 + PI / 2, 'camp_eater', { sit: true });
  man(15.5, 0.5, -1.4, 'walker_a', { talk: true, key: 'campfolk1', title: 'Крестьянка заставы' }); man(17.5, 12.5, 2, 'walker_b', { wander: 5, scale: 0.95 });
  man(40, 4, 1.6, 'camp_farmer', {}); man(6, 6, 0, 'walker_c', { wander: 9 }); man(-4, -13, 0, 'npc_knight2', { kind: 'soldier', wander: 11 });
  man(-12.5, -13.5, 0.8, 'camp_waver', { talk: true, key: 'campfolk2', title: 'Путник' });

  Promise.all([loadProp(FILES.m_camp), loadProp(FILES.m_kaykit)]).then((libs) => {
    libs.forEach((l) => l.scene.updateMatrixWorld(true));
    for (const [name, x, z, ry, s, y] of jobs) {
      const node = libs[0].scene.getObjectByName(name) ?? libs[1].scene.getObjectByName(name);
      if (!node) { console.warn('В библиотеках лагеря нет предмета', name); continue; }
      const g = new THREE.Group(), c = node.clone(true);
      c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.set(1, 1, 1);
      c.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      g.add(c); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s);
      scene.add(g);
    }
  }).catch((err) => console.warn('Библиотека лагеря не загрузилась:', err));
}
