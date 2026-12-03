// Город «Причал Ветров»: стена с четырьмя воротами, главные улицы крестом, кольцевая улица, площадь с костром и фонарями,
// четыре квартала домов. Только модели KayKit (Medieval Hexagon, Halloween Bits, Forest Nature, Dungeon).
// Часть сборки мира: вызывается из js/world/city.js, когда есть библиотека models/m_town.glb.
import * as THREE from 'three';
import { loadProp, FILES } from '../assets.js';
import { PI } from './paint.js';
import { CITY_LEVELS } from '../terrain.js';

export function buildTown(W) {
  const { scene, obst, city, lights, emitters, fires, winGlow } = W;
  const C = city, R = C.r, jobs = new Map(), blocked = [];
  // Предмет из библиотек: имя узла, место относительно центра города, поворот, масштаб, радиус препятствия
  const put = (name, dx, dz, ry = 0, s = 1, r = 0, y = 0) => {
    if (r) { obst.add(C.x + dx, C.z + dz, r); blocked.push([dx, dz, r]); }
    const key = Array.isArray(s) ? name + '|flat' : name, sc = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);      // масштаб тройкой чисел: предмет стоит сам по себе, рельеф его не сдвигает
    if (!jobs.has(key)) jobs.set(key, []);
    jobs.get(key).push(new THREE.Matrix4().compose(new THREE.Vector3(C.x + dx, y, C.z + dz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), sc));
  };
  const LV = CITY_LEVELS, BANDS = LV.on ? [[LV.inner[0], LV.inner[1], LV.step], [LV.outer[0], LV.outer[1], 0]] : [];      // скаты между уровнями: [верх, низ, высота нижнего уровня]
  const topH = LV.on ? LV.step * 2 : 0;
  const free = (dx, dz, r) => blocked.every(([x, z, q]) => Math.hypot(x - dx, z - dz) > r + q + 0.6);
  const inBand = (dx, dz, pad = 0) => { const r = Math.hypot(dx, dz); return BANDS.some(([a, b]) => r > a - pad && r < b + pad); };
  const onStreet = (dx, dz, pad = 0) => Math.abs(dx) < 6.5 + pad || Math.abs(dz) < 6.5 + pad || Math.abs(Math.hypot(dx, dz) - 60) < 5 + pad || Math.hypot(dx, dz) < 25 + pad;
  const face = (fx, fz) => Math.atan2(fx, fz);                  // поворот, при котором фасад (+Z модели) смотрит в сторону (fx, fz)
  const glow = (dx, dz, y, size) => { const sp = new THREE.Sprite(winGlow); sp.position.set(C.x + dx, y, C.z + dz); sp.scale.setScalar(size); sp.renderOrder = 6; scene.add(sp); };
  const lamps = [], gates = [], townFolk = [];
  const man = (dx, dz, ry, model, o = {}) => townFolk.push({ x: C.x + dx, z: C.z + dz, ry, model, kind: 'peasant', ...o });

  // --- мостовая из плит (набор KayKit Dungeon): площадь и главные улицы крупной плитой, кольцевая улица в два ряда,
  //     переулки мелкой плитой, от домов к улицам земляные дорожки. Во дворах остаётся земля острова. ---
  const T = 5.5, TS = T / 4;
  let tn = 0;
  const slab = (name, dx, dz, ry, s, y = 0.02) => put(name, dx, dz, ry, s, 0, y + ((tn++ % 5) - 2) * 0.003);       // крошечный разброс высоты: плиты внахлёст не мерцают
  for (let gx = -19; gx < 19; gx++) for (let gz = -19; gz < 19; gz++) {
    const dx = (gx + 0.5) * T, dz = (gz + 0.5) * T, r = Math.hypot(dx, dz);
    if (r > R - 1 || !(r < 25.5 || Math.abs(dx) < T || Math.abs(dz) < T)) continue;
    const worn = r > 30 && (gx * 7 + gz * 13 + 400) % 6 === 0;                                         // местами плита разбита на четыре малых: с травой и сколами
    if (!worn) { slab('floor_tile_large', dx, dz, ((gx + gz + 40) % 4) * PI / 2, TS); continue; }
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([qx, qz], k) => slab(['floor_tile_small', 'floor_tile_small_weeds_A', 'floor_tile_small_broken_A', 'floor_tile_small_weeds_B'][(k + gx + gz + 40) % 4], dx + qx * T / 4, dz + qz * T / 4, k * PI / 2, TS));
  }
  for (const [rr, w] of [[57.6, 4.9], [62.4, 4.9]]) { const n = Math.round(2 * PI * rr / w);
    for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, dx = Math.cos(a) * rr, dz = Math.sin(a) * rr; if (Math.abs(dx) < T + 1.5 || Math.abs(dz) < T + 1.5) continue; slab(i % 9 === 4 ? 'floor_tile_large' : 'floor_tile_large', dx, dz, -a, w / 4 * 1.03, 0.012); } }
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let t = 34.5; t < 55; t += 2.5) for (const o of [-1.25, 1.25]) {
    const dx = sx * (t * 0.7071 + o * 0.7071), dz = sz * (t * 0.7071 - o * 0.7071);
    slab(['floor_tile_small', 'floor_tile_small', 'floor_tile_small_weeds_A', 'floor_tile_small_broken_B', 'floor_tile_small'][Math.floor(t * 2 + o) % 5], dx, dz, PI / 4 * sx * sz, 1.25, 0.008);
  }
  const dirtPath = (dx, dz, fx, fz) => { const n = Math.hypot(fx, fz); for (let k = 0; k < 4; k++) { const d = 5.9 + k * 2.6, x = dx + fx / n * d, z = dz + fz / n * d; if (onStreet(x, z, -1.2)) break; slab(['floor_dirt_small_A', 'floor_dirt_small_B', 'floor_dirt_small_weeds'][(tn + k) % 3], x, z, face(fx, fz), 1.3, 0.0); } };

  // --- стена и ворота: 40 секций по кругу, ворота по сторонам света, у каждых по две башни ---
  const N = 40, WR = R + 2, chord = 2 * WR * Math.sin(PI / N), WS = chord / 2;
  [['Восточные ворота', 0], ['Южные ворота', 10], ['Западные ворота', 20], ['Северные ворота', 30]].forEach(([name, i]) => gates.push({ name, i, x: C.x + Math.cos(i / N * PI * 2) * R, z: C.z + Math.sin(i / N * PI * 2) * R }));
  for (let i = 0; i < N; i++) {
    const a = (i / N) * PI * 2, dx = Math.cos(a) * WR, dz = Math.sin(a) * WR, tx = -Math.sin(a), tz = Math.cos(a), gate = i % 10 === 0;
    put(gate ? 'wall_straight_gate' : 'wall_straight', dx, dz, -(a + PI / 2), WS);
    if (gate) {
      for (const sd of [-1, 1]) {
        obst.add(C.x + dx + tx * sd * 6.2, C.z + dz + tz * sd * 6.2, 3); blocked.push([dx + tx * sd * 6.2, dz + tz * sd * 6.2, 3]);
        const ix = Math.cos(a) * (WR - 7), iz = Math.sin(a) * (WR - 7);
        put('building_tower_A_blue', ix + tx * sd * 14, iz + tz * sd * 14, face(-Math.cos(a), -Math.sin(a)), 8, 4.6);
        put('post_lantern', Math.cos(a) * (R - 14) + tx * sd * 6.6, Math.sin(a) * (R - 14) + tz * sd * 6.6, -a, 1.35, 0.4); lamps.push({ x: C.x + Math.cos(a) * (R - 14) + tx * sd * 6.6, z: C.z + Math.sin(a) * (R - 14) + tz * sd * 6.6 });
        man(Math.cos(a) * (R - 6) + tx * sd * 5.6, Math.sin(a) * (R - 6) + tz * sd * 5.6, face(-Math.cos(a), -Math.sin(a)), sd > 0 ? 'npc_knight' : 'npc_knight2', { kind: 'soldier', talk: sd > 0, key: `towngate${i}`, title: 'Страж ворот' });
      }
      put(sdSign(i), Math.cos(a) * (R - 20) + tx * 7.5, Math.sin(a) * (R - 20) + tz * 7.5, face(-Math.cos(a), -Math.sin(a)), 1.4, 0.5);
    } else for (const t of [-0.33, 0, 0.33]) { obst.add(C.x + dx + tx * chord * t, C.z + dz + tz * chord * t, 3.6); }
  }
  function sdSign(i) { return i % 20 === 0 ? 'sign_left' : 'sign_right'; }

  // --- площадь: костёр, фонари кругом, скамьи, торговые ряды, колодец ---
  for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; put('Rock_2_C', Math.cos(a) * 1.3, Math.sin(a) * 1.3, a * 3, 0.46); }
  for (let i = 0; i < 3; i++) put('Wood_Log_A', 0, 0, (i / 3) * PI, 1, 0, 0.1);
  obst.add(C.x, C.z, 1.5); blocked.push([0, 0, 1.5]); emitters.push({ kind: 'fire', x: C.x, z: C.z }); fires.push({ id: 'city', name: 'Костёр на площади', x: C.x, z: C.z });
  { const l = new THREE.PointLight(0xff8a3c, 28, 22, 1.8); l.position.set(C.x, 1.5 + topH, C.z); scene.add(l); lights.push(l); }
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * PI * 2, dx = Math.cos(a) * 23, dz = Math.sin(a) * 23;
    put('post_lantern', dx, dz, -a + PI / 2, 1.4, 0.4); lamps.push({ x: C.x + dx, z: C.z + dz }); glow(dx, dz, 4.3, 3.4);
    if (i % 2 === 0) { const l = new THREE.PointLight(0xffa050, 14, 18, 1.8); l.position.set(C.x + dx * 0.8, 3.4 + topH, C.z + dz * 0.8); scene.add(l); lights.push(l); }
  }
  for (const [a, kind] of [[PI * 0.25, 'bench_decorated'], [PI * 0.75, 'bench'], [PI * 1.25, 'bench'], [PI * 1.75, 'bench_decorated']]) put(kind, Math.cos(a) * 19, Math.sin(a) * 19, face(-Math.cos(a), -Math.sin(a)), 1.5, 1.3);
  put('building_market_blue', -15.5, -15.5, face(0.2, 1), 6.2, 4.4); put('building_market_red', 15.5, -15.5, face(-0.2, 1), 6.2, 4.4);        // ряды алхимика и бронника
  put('building_blacksmith_blue', 38, 17, face(-1, -0.2), 9, 5.2);                                                                    // кузница рядом с кузнецом
  put('building_well_blue', -7, -22, 0.4, 7, 2.4);
  put('target', -17.5, 16.5, 2.4, 8, 0.8); put('weaponrack', -19, 8.5, 1.2, 7, 0.9);        // помост наставника
  put('barrel', 18, 15.5, 0, 6, 0.7); put('crate_A_big', 16.6, 17.2, 0.5, 6, 0.8); put('haybale', -18, -17, 0.6, 1.3, 1.2); put('wagon_hay', -44, 22, 0.5, 1.2, 3);

  // --- уровни города: на главных улицах лестницы, вдоль остальной кромки ограда поверху и непроходимый травяной откос ---
  for (const [top, low, baseY] of BANDS) {
    const mid = (top + low) / 2, depth = low - top;
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      // у модели лестницы начало координат на верхней кромке, ступени спускаются вдоль её +Z: верх ставим на верх ската, +Z разворачиваем наружу
      put('stairs_wide', ax * (top - 0.6), az * (top - 0.6), face(ax, az), [13.4 / 7, (LV.step + 0.15) / 5.1, (depth + 1.2) / 4], 0, baseY + 0.3);      // чуть выше ската, иначе земля закрывает ступени
      for (const sd of [-1, 1]) { put('pillar', ax * (top - 0.4) - az * sd * 7.4, az * (top - 0.4) + ax * sd * 7.4, 0, 1.1, 0.9); put('pillar', ax * (low + 0.4) - az * sd * 7.4, az * (low + 0.4) + ax * sd * 7.4, 0, 1.1, 0.9); }
    }
    const nF = Math.round(2 * PI * (top - 0.8) / 4.9), nB = Math.round(2 * PI * mid / 4.2);
    for (let i = 0; i < nF; i++) { const a = (i + 0.5) / nF * PI * 2, dx = Math.cos(a) * (top - 0.8), dz = Math.sin(a) * (top - 0.8); if (Math.abs(dx) < 9 || Math.abs(dz) < 9) continue; put('fence', dx, dz, -a + PI / 2, 1.22); }
    for (let i = 0; i < nB; i++) { const a = (i + 0.5) / nB * PI * 2, dx = Math.cos(a) * mid, dz = Math.sin(a) * mid; if (Math.abs(dx) < 8.2 || Math.abs(dz) < 8.2) continue; obst.add(C.x + dx, C.z + dz, 2.7); }
    for (let i = 0; i < 28; i++) { const a = (i * 0.618 + 0.11) * PI * 2, rr = mid + ((i % 3) - 1) * 1.1, dx = Math.cos(a) * rr, dz = Math.sin(a) * rr; if (Math.abs(dx) < 9 || Math.abs(dz) < 9) continue; put(['Bush_1_D', 'Rock_3_K', 'Bush_2_B', 'Rock_1_G', 'Bush_4_B'][i % 5], dx, dz, i, i % 5 % 2 ? 0.8 : 1.1); }
  }

  // --- особые постройки ---
  put('building_tavern_red', 36, 36, face(-1, -1), 11, 6.4); put('building_church_blue', -36, -36, face(1, 1), 11.5, 5.8);
  put('building_barracks_blue', 78, -30, face(-1, 0.4), 10.5, 7.4); put('building_castle_blue', -40, -78, face(0.4, 1), 8.5, 9.5);
  put('building_windmill_blue', -76, 44, face(1, -0.6), 10, 5.5);

  // --- жилые кварталы: дома вдоль главных улиц и по обе стороны кольцевой, у каждого квартала свой цвет крыш ---
  const QUARTER = (dx, dz) => (dx >= 0 ? (dz < 0 ? 'blue' : 'red') : (dz >= 0 ? 'green' : 'yellow'));
  let hN = 0;
  const house = (dx, dz, fx, fz) => {
    if (!free(dx, dz, 4.8) || Math.hypot(dx, dz) > R - 9 || inBand(dx, dz, 5)) return;
    const k = `building_home_${(hN++ * 7 + 3) % 5 < 3 ? 'A' : 'B'}_${QUARTER(dx, dz)}`, n = Math.hypot(fx, fz);
    put(k, dx, dz, face(fx, fz), 10.5, 4.6); glow(dx + (fx / n) * 4.6, dz + (fz / n) * 4.6, 2.5, 4.6); dirtPath(dx, dz, fx, fz);
  };
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const t of [38, 50, 77, 89]) for (const sd of [-1, 1]) house(ax * t - az * sd * 14, az * t + ax * sd * 14, az * sd, -ax * sd);
  for (let q = 0; q < 4; q++) {
    for (const deg of [24, 38, 52, 66]) { const a = q * PI / 2 + deg * PI / 180; house(Math.cos(a) * 77.5, Math.sin(a) * 77.5, -Math.cos(a), -Math.sin(a)); }
    for (const deg of [30, 60]) { const a = q * PI / 2 + deg * PI / 180; house(Math.cos(a) * 46.5, Math.sin(a) * 46.5, Math.cos(a), Math.sin(a)); }
    for (const deg of [16, 45, 74]) { const a = q * PI / 2 + deg * PI / 180; house(Math.cos(a) * 89, Math.sin(a) * 89, -Math.cos(a), -Math.sin(a)); }
  }

  // --- фонари вдоль улиц ---
  const lantern = (dx, dz, ry) => { if (!free(dx, dz, 0.6) || inBand(dx, dz, 1)) return; put('post_lantern', dx, dz, ry, 1.35, 0.4); lamps.push({ x: C.x + dx, z: C.z + dz }); glow(dx, dz, 4.2, 3.2); };
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) [36, 46, 56, 76, 88].forEach((t, k) => { const sd = k % 2 ? 1 : -1; lantern(ax * t - az * sd * 6.6, az * t + ax * sd * 6.6, face(az * sd, -ax * sd)); });
  for (let k = 0; k < 16; k++) { const a = (k + 0.5) / 16 * PI * 2; lantern(Math.cos(a) * 54.4, Math.sin(a) * 54.4, -a + PI / 2); }

  // --- дворы: деревья, кусты, телеги, стога, скамьи ---
  const yard = [['Tree_1_B', 25, 27, 2.2, 0.8], ['Tree_4_A', 47, 28, 2.1, 0.8], ['Bush_1_D', 29, 49, 1.3, 0], ['haybale', 51, 39, 1.3, 1.2], ['Tree_3_A', 80, 62, 2.2, 0.8], ['wagon', 27, 80, 1.2, 3],
    ['Bush_2_B', 82, 20, 1.3, 0], ['Tree_1_A', 22, 68, 2.3, 0.8], ['barrel', 67, 80, 6, 0.7], ['bench', 53, 52.5, 1.4, 1.2], ['Tree_4_B', 66, 47, 2.0, 0.8], ['Bush_4_B', 44, 20, 1.2, 0]];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) yard.forEach(([n, x, z, s, r], i) => { const dx = sx * x, dz = sz * z; if (!onStreet(dx, dz, r + 0.5) && !inBand(dx, dz, 2) && free(dx, dz, Math.max(r, 1.2))) put(n, dx, dz, (i + sx * 2 + sz) * 1.3, s, r); });

  // --- горожане: сидят на скамьях у площади, гуляют по кварталам ---
  man(Math.cos(PI * 0.75) * 17.6, Math.sin(PI * 0.75) * 17.6, face(0.7, -0.7), 'camp_sitter', { sit: true });
  man(Math.cos(PI * 1.25) * 17.6, Math.sin(PI * 1.25) * 17.6, face(0.7, 0.7), 'camp_eater', { sit: true, talk: true, key: 'townfolk1', title: 'Горожанин' });
  man(40, 44, 0, 'walker_a', { wander: 8 }); man(-44, 40, 0, 'walker_b', { wander: 8 }); man(-42, -46, 0, 'walker_c', { wander: 8 }); man(48, -42, 0, 'camp_waver', { talk: true, key: 'townfolk2', title: 'Горожанка' });
  man(-20.5, 14.5, face(1, 0.6), 'camp_trainee', { kind: 'soldier' });

  Promise.all([loadProp(FILES.m_town), loadProp(FILES.m_camp), loadProp(FILES.m_kaykit)]).then((libs) => {
    libs.forEach((l) => l.scene.updateMatrixWorld(true));
    const inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), M = new THREE.Matrix4();
    const flatMats = new Map(), flatMat = (m) => { if (!flatMats.has(m)) { const c = m.clone(); c.defines = { ...(c.defines || {}), NO_TERRAIN: '' }; flatMats.set(m, c); } return flatMats.get(m); };
    for (const [key, list] of jobs) {
      const [name, flat] = key.split('|');
      let node = null; for (const l of libs) { node = l.scene.getObjectByName(name); if (node) break; }
      if (!node) { console.warn('В библиотеках города нет предмета', name); continue; }
      inv.copy(node.matrixWorld).invert();
      node.traverse((o) => {
        if (!o.isMesh) return;
        rel.multiplyMatrices(inv, o.matrixWorld);
        const im = new THREE.InstancedMesh(o.geometry, flat ? flatMat(o.material) : o.material, list.length);
        list.forEach((m, i) => im.setMatrixAt(i, M.multiplyMatrices(m, rel)));
        im.castShadow = !name.startsWith('floor_'); im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
      });
    }
  }).catch((err) => console.warn('Библиотека города не загрузилась:', err));

  const lampGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc46a).multiplyScalar(1.2) });
  W.townFolk = townFolk;
  return { lampGlow, lamps, gates };
}
