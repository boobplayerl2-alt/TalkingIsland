// Город «Причал Ветров»: стена с четырьмя воротами, главные улицы крестом, кольцевая улица, площадь с костром и фонарями,
// четыре квартала домов. Только модели KayKit (Medieval Hexagon, Halloween Bits, Forest Nature, Dungeon).
// Часть сборки мира: вызывается из js/world/city.js, когда есть библиотека models/m_town.glb.
import * as THREE from 'three';
import { loadProp, FILES } from '../assets.js';
import { PI } from './paint.js';
import { CITY_LEVELS, dress, windAmp } from '../terrain.js';
import { addPropInstances } from './instances.js';

export function buildTown(W) {
  const { scene, obst, city, lights, emitters, fires, winGlow } = W;
  const C = city, R = C.r, jobs = new Map(), blocked = [];
  // Предмет из библиотек: имя узла, место относительно центра города, поворот, масштаб, радиус препятствия
  const put = (name, dx, dz, ry = 0, s = 1, r = 0, y = 0) => {
    if (r) { obst.add(C.x + dx, C.z + dz, r, name.startsWith('building_')); blocked.push([dx, dz, r]); }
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
  // Плита ложится только там, где целиком помещается на ровном уровне: на скате между уровнями рельеф гнул её углы, и они торчали рваными клиньями.
  // Что не поместилось, делится на четыре меньших (до плиты в четверть стороны); на самих скатах мостовой нет, там лежат лестницы.
  const PLAZA = BANDS.length ? BANDS[0][0] - 0.1 : 25.5 + T * 0.7;
  const level = (dx, dz, h) => { const ax = Math.abs(dx), az = Math.abs(dz), far = Math.hypot(ax + h, az + h), near = Math.hypot(Math.max(ax - h, 0), Math.max(az - h, 0)); return !BANDS.some(([a, b]) => far > a + 0.3 && near < b - 0.3); };
  const pave = (dx, dz, side, n) => {
    const h = side / 2, street = Math.abs(dx) < T || Math.abs(dz) < T;
    if (!street && Math.hypot(dx, dz) - h * 1.42 > PLAZA) return;
    if (level(dx, dz, h) && (street || Math.hypot(Math.abs(dx) + h, Math.abs(dz) + h) < PLAZA)) return void slab(side === T ? 'floor_tile_large' : 'floor_tile_small', dx, dz, (n % 4) * PI / 2, side === T ? TS : side / 2);
    if (side > T / 4 + 0.01) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([qx, qz], k) => pave(dx + qx * side / 4, dz + qz * side / 4, side / 2, n + k));
  };
  for (let gx = -19; gx < 19; gx++) for (let gz = -19; gz < 19; gz++) {
    const dx = (gx + 0.5) * T, dz = (gz + 0.5) * T, r = Math.hypot(dx, dz);
    if (r > R - 1) continue;
    const worn = r > 34 && (Math.abs(dx) < T || Math.abs(dz) < T) && level(dx, dz, T / 2) && (gx * 7 + gz * 13 + 400) % 6 === 0;      // только на улицах: во дворах отдельные клочки плитки висели посреди травы                  // местами плита разбита на четыре малых: с травой и сколами
    if (!worn) { pave(dx, dz, T, gx + gz + 40); continue; }
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([qx, qz], k) => slab(['floor_tile_small', 'floor_tile_small_weeds_A', 'floor_tile_small_broken_A', 'floor_tile_small_weeds_B'][(k + gx + gz + 40) % 4], dx + qx * T / 4, dz + qz * T / 4, k * PI / 2, TS));
  }
  if (BANDS.length) { const w = T / 2, rr = PLAZA - w / 2 - 0.05, n = Math.ceil(2 * PI * (rr + w / 2) / w);      // кромка площади: ровный круг плит поверх зубчатого края сетки
    for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2; slab('floor_tile_small', Math.cos(a) * rr, Math.sin(a) * rr, -a, w / 2, 0.04); } }
  for (const [rr, w] of [[57.6, 4.9], [62.4, 4.9]]) { const n = Math.round(2 * PI * rr / w);
    for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, dx = Math.cos(a) * rr, dz = Math.sin(a) * rr; if (Math.abs(dx) < T + 1.5 || Math.abs(dz) < T + 1.5) continue; slab(i % 9 === 4 ? 'floor_tile_large' : 'floor_tile_large', dx, dz, -a, w / 4 * 1.03, 0.012); } }
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let t = 34.5; t < 55; t += 2.5) for (const o of [-1.25, 1.25]) {
    const dx = sx * (t * 0.7071 + o * 0.7071), dz = sz * (t * 0.7071 - o * 0.7071);
    slab(['floor_tile_small', 'floor_tile_small', 'floor_tile_small_weeds_A', 'floor_tile_small_broken_B', 'floor_tile_small'][Math.floor(t * 2 + o) % 5], dx, dz, PI / 4 * sx * sz, 1.25, 0.008);
  }
  // дорожка от крыльца к улице: каменные плиты-ступени (тёмные плиты земли из набора подземелья выглядели как ямы)
  const dirtPath = (dx, dz, fx, fz) => { const n = Math.hypot(fx, fz); for (let k = 0; k < 5; k++) { const d = 6.2 + k * 2.2, x = dx + fx / n * d, z = dz + fz / n * d; if (onStreet(x, z, -1.2) || inBand(x, z, 1.5)) break; slab(['floor_tile_small', 'floor_tile_small_weeds_A', 'floor_tile_small'][(tn + k) % 3], x, z, face(fx, fz) + k * 0.25, 0.8, 0.01); } };

  // --- стена и ворота: 40 секций по кругу, ворота по сторонам света, у каждых по две башни ---
  const N = 40, WR = R + 2, chord = 2 * WR * Math.sin(PI / N), WS = chord / 2;
  [['Восточные ворота', 0], ['Южные ворота', 10], ['Западные ворота', 20], ['Северные ворота', 30]].forEach(([name, i]) => gates.push({ name, i, x: C.x + Math.cos(i / N * PI * 2) * R, z: C.z + Math.sin(i / N * PI * 2) * R }));
  for (let i = 0; i < N; i++) {
    const a = (i / N) * PI * 2, dx = Math.cos(a) * WR, dz = Math.sin(a) * WR, tx = -Math.sin(a), tz = Math.cos(a), gate = i % 10 === 0;
    put(gate ? 'wall_straight_gate' : 'wall_straight', dx, dz, -(a + PI / 2), WS);
    if (gate) {
      for (const sd of [-1, 1]) {
        obst.add(C.x + dx + tx * sd * 6.2, C.z + dz + tz * sd * 6.2, 3, true); blocked.push([dx + tx * sd * 6.2, dz + tz * sd * 6.2, 3]);
        const ix = Math.cos(a) * (WR - 7), iz = Math.sin(a) * (WR - 7);
        put('building_tower_A_blue', ix + tx * sd * 14, iz + tz * sd * 14, face(-Math.cos(a), -Math.sin(a)), 8, 4.6);
        put('post_lantern', Math.cos(a) * (R - 14) + tx * sd * 6.6, Math.sin(a) * (R - 14) + tz * sd * 6.6, face(-tx * sd, -tz * sd), 1.35, 0.4); lamps.push({ x: C.x + Math.cos(a) * (R - 14) + tx * sd * 6.6, z: C.z + Math.sin(a) * (R - 14) + tz * sd * 6.6 });
        man(Math.cos(a) * (R - 6) + tx * sd * 5.6, Math.sin(a) * (R - 6) + tz * sd * 5.6, face(-Math.cos(a), -Math.sin(a)), sd > 0 ? 'npc_knight' : 'npc_knight2', { kind: 'soldier', talk: sd > 0, key: `towngate${i}`, title: 'Страж ворот' });
      }
      put(sdSign(i), Math.cos(a) * (R - 20) + tx * 7.5, Math.sin(a) * (R - 20) + tz * 7.5, face(-Math.cos(a), -Math.sin(a)), 1.4, 0.5);
    } else for (const t of [-0.33, 0, 0.33]) { obst.add(C.x + dx + tx * chord * t, C.z + dz + tz * chord * t, 3.6, true); }
  }
  function sdSign(i) { return i % 20 === 0 ? 'sign_left' : 'sign_right'; }

  // --- площадь: костёр, фонари кругом, скамьи, торговые ряды, колодец ---
  for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; put('Rock_2_C', Math.cos(a) * 1.3, Math.sin(a) * 1.3, a * 3, 0.46); }
  for (let i = 0; i < 3; i++) put('Wood_Log_A', 0, 0, (i / 3) * PI, 1, 0, 0.1);
  obst.add(C.x, C.z, 1.5); blocked.push([0, 0, 1.5]); emitters.push({ kind: 'fire', x: C.x, z: C.z }); fires.push({ id: 'city', name: 'Костёр на площади', x: C.x, z: C.z });
  { const l = new THREE.PointLight(0xff8a3c, 28, 22, 1.8); l.position.set(C.x, 1.5 + topH, C.z); scene.add(l); lights.push(l); }
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * PI * 2, dx = Math.cos(a) * 23, dz = Math.sin(a) * 23;
    put('post_lantern', dx, dz, face(-dx, -dz), 1.4, 0.4); lamps.push({ x: C.x + dx, z: C.z + dz }); glow(dx * 0.92, dz * 0.92, 4.3, 3.4);      // светильник висит над площадью, а не над оградой
    if (i % 2 === 0) { const l = new THREE.PointLight(0xffa050, 14, 18, 1.8); l.position.set(C.x + dx * 0.8, 3.4 + topH, C.z + dz * 0.8); scene.add(l); lights.push(l); }
  }
  for (const [a, kind] of [[PI * 0.75, 'bench'], [PI * 1.25, 'bench'], [PI * 1.75, 'bench_decorated']]) put(kind, Math.cos(a) * 19, Math.sin(a) * 19, face(-Math.cos(a), -Math.sin(a)), 1.5, 1.3);
  put('building_market_blue', -15.5, -15.5, face(0.2, 1), 6.2, 4.4); put('building_market_red', 15.5, -15.5, face(-0.2, 1), 6.2, 4.4);        // ряды алхимика и бронника
  put('building_blacksmith_blue', 38, 17, face(-1, -0.2), 9, 5.2);                                                                    // кузница рядом с кузнецом
  put('building_well_blue', -7, -22, 0.4, 7, 2.4);
  put('target', -17.5, 16.5, 2.4, 8, 0.8); put('weaponrack', -19, 8.5, 1.2, 7, 0.9);        // помост наставника
  put('barrel', 24, 7.6, 0, 6, 0.7); put('crate_A_big', 25.2, 9.2, 0.5, 6, 0.8); put('haybale', -18, -17, 0.6, 1.3, 1.2); put('wagon_hay', -44, 22, 0.5, 1.2, 3);

  // --- уровни города: на главных улицах лестницы, вдоль остальной кромки ограда поверху и непроходимый травяной откос ---
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0x6f7582, roughness: 0.9, flatShading: true }); cheekMat.defines = { NO_TERRAIN: '' };
  for (const [top, low, baseY] of BANDS) {
    const mid = (top + low) / 2, depth = low - top;
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      // у модели лестницы начало координат на верхней кромке, ступени спускаются вдоль её +Z: верх ставим на верх ската, +Z разворачиваем наружу
      put('stairs_wide', ax * (top - 0.6), az * (top - 0.6), face(ax, az), [13.4 / 7, (LV.step + 0.15) / 5.1, (depth + 2.0) / 4], 0, baseY + 0.3);      // чуть выше ската, иначе земля закрывает ступени
      // боковые щёки из камня под перилами: у растянутой модели сбоку торчали зубцы ступеней и просвечивала земля
      for (const sd of [-1, 1]) {
        const L = depth + 2, sh = new THREE.Shape([new THREE.Vector2(0, -0.6), new THREE.Vector2(0, LV.step + 0.2), new THREE.Vector2(L, 0.15), new THREE.Vector2(L, -0.6)]);
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.55, bevelEnabled: false }); g.rotateY(-PI / 2); g.translate(0.275, 0, 0);      // профиль в плоскости (z вниз по лестнице, y вверх)
        const m = new THREE.Mesh(g, cheekMat); m.castShadow = m.receiveShadow = true;
        m.position.set(C.x + ax * (top - 0.6) - az * sd * 6.45, baseY + 0.3, C.z + az * (top - 0.6) + ax * sd * 6.45); m.rotation.y = face(ax, az); scene.add(m);
      }
      for (const sd of [-1, 1]) { put('pillar', ax * (top - 0.4) - az * sd * 7.4, az * (top - 0.4) + ax * sd * 7.4, 0, 1.1, 0.9); put('pillar', ax * (low + 0.4) - az * sd * 7.4, az * (low + 0.4) + ax * sd * 7.4, 0, 1.1, 0.9); }
    }
    // площадки у лестниц: ровный ряд плит сверху и снизу на всю ширину ступеней, без травяных щелей между улицей и лестницей
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const rr of [top - 1.9, top - 4.3, low + 1.5, low + 3.9]) for (let t = -6.6; t <= 6.61; t += 2.2) {
      if (rr < PLAZA && rr < top) continue;                 // у площади верх и так замощён
      slab('floor_tile_small', ax * rr - az * t, az * rr + ax * t, 0, 1.2, 0.035);
    }
    const nF = Math.round(2 * PI * (top - 0.8) / 4.9), nB = Math.round(2 * PI * mid / 4.2);
    for (let i = 0; i < nF; i++) { const a = (i + 0.5) / nF * PI * 2, dx = Math.cos(a) * (top - 0.8), dz = Math.sin(a) * (top - 0.8); if (Math.abs(dx) < 9 || Math.abs(dz) < 9) continue; put('fence', dx, dz, -a + PI / 2, 1.22); }
    for (let i = 0; i < nB; i++) { const a = (i + 0.5) / nB * PI * 2, dx = Math.cos(a) * mid, dz = Math.sin(a) * mid; if (Math.abs(dx) < 8.2 || Math.abs(dz) < 8.2) continue; obst.add(C.x + dx, C.z + dz, 2.7); }
    for (let i = 0; i < 28; i++) { const a = (i * 0.618 + 0.11) * PI * 2, rr = mid + ((i % 3) - 1) * 1.1, dx = Math.cos(a) * rr, dz = Math.sin(a) * rr; if (Math.abs(dx) < 9 || Math.abs(dz) < 9) continue; put(['Bush_1_D', 'Rock_3_K', 'Bush_2_B', 'Rock_1_G', 'Bush_4_B'][i % 5], dx, dz, i, i % 5 % 2 ? 0.8 : 1.1); }
  }

  // --- украшения: знамёна у лестниц, скамьи и бочки вдоль кольцевой улицы, телеги у ворот, флаги на площади ---
  for (const [top, low] of BANDS) for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const sd of [-1, 1]) put(sd > 0 ? 'banner_shield_blue' : 'banner_patternA_blue', ax * (low + 1.6) - az * sd * 8.6, az * (low + 1.6) + ax * sd * 8.6, face(ax, az), 1.1, 0.5);
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * PI * 2 + 0.2, dx = Math.cos(a) * 54.2, dz = Math.sin(a) * 54.2; if (free(dx, dz, 1.4) && !inBand(dx, dz, 1)) { put(k % 2 ? 'bench' : 'bench_decorated', dx, dz, face(Math.cos(a), Math.sin(a)), 1.4, 1.2); if (k % 2 === 0) man(dx + Math.cos(a) * 0.5, dz + Math.sin(a) * 0.5, face(Math.cos(a), Math.sin(a)), ['tw_sit_witch', 'tw_sit_ranger', 'tw_sit_mage', 'tw_sit_knight'][k / 2], { sit: true }); } }
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * PI * 2 - 0.22, dx = Math.cos(a) * 65.2, dz = Math.sin(a) * 65.2; if (free(dx, dz, 1.2)) { put('barrel', dx, dz, k, 5.6, 0.7); put(k % 2 ? 'crate_A_big' : 'barrel', dx + 1.3, dz + 0.9, k * 2, k % 2 ? 5 : 4.6, 0.7); } }
  for (const [dx, dz, ry] of [[9.5, 90, 0.2], [-90, 9.5, 1.8], [90, -9.5, -1.4], [-9.5, -90, 3.3]]) if (free(dx, dz, 3)) put((dx + dz) > 0 ? 'wagon_hay' : 'wagon', dx, dz, ry, 1.15, 3);
  for (let k = 1; k < 4; k++) { const a = k * PI / 2 + PI / 4, dx = Math.cos(a) * 21.6, dz = Math.sin(a) * 21.6; put(k % 2 ? 'flag_blue' : 'flag_red', dx, dz, -a, 12, 0.4); }

  // --- праздник на площади: помост с клоуном, тумба с мячом, обруч, шары, зрители, силач, стол с угощением ---
  const FU = -Math.SQRT1_2, fp = (a, b) => [15.5 + FU * a - FU * b, 15.5 + FU * a + FU * b];   // праздник в юго-восточном углу площади: a — от помоста к костру, b — вбок
  const fput = (n, a, b, ...r) => put(n, ...fp(a, b), ...r), fman = (a, b, m, o) => man(...fp(a, b), face(...fp(a - 30, b * 0.3).map((v, i) => v - fp(a, b)[i])), m, o);
  const SH = 1.07, toC = face(-1, -1);                                                    // помост: дощатый настил, поднятый на высоту SH, лестница спереди, задник из колонн и полотнищ
  fput('floor_wood_large', 0, 0, toC, [1.6, SH / 0.15, 1.6], 3.5, topH + SH - 0.05 * SH / 0.15);
  fput('stairs_wood', 3.2, 0, toC, [0.8, SH / 4.05, 0.37], 0, topH);
  for (const sb of [-2.7, 2.7]) { fput('pillar', -2.7, sb, toC, [0.55, 1.2, 0.55], 0, topH); fput('banner_thin_blue', -2.7, sb, toC, 1, 0, 1.3); }
  fput('banner_triple_red', -3.3, 0, toC, [1.15, 1.05, 1], 0, topH + 1.35);
  man(...fp(0.9, 0), toC, 'fest_clown', { y: SH, talk: true, key: 'festclown', name: 'Клоун Бим', title: 'Артист на празднике' });
  fput('juggling_pin_red', 1.2, 1.5, 0.3, 1, 0, SH + 0.42); fput('juggling_pin_blue', 0.6, -1.7, 1.9, 1, 0, SH + 0.42); fput('balloon_dog_red', -0.6, 1.9, 0.8, 1.4, 0, SH);
  fput('circus_podium', 8, 2.6, 0, 1.3, 1.2); fput('clown_ball', 8, 2.6, 0.4, 0.5, 0, 1.3 + 0.5); fput('circus_hoop', 4.4, 5.2, toC, 1.2, 0.8);
  const balloons = ['balloon_red', 'balloon_yellow', 'balloon_blue', 'balloon_green'];
  for (const sb of [-3.6, 3.6]) balloons.slice(0, 3).forEach((b, k) => fput(b, 2.6 + (k % 2) * 0.4, sb + (k - 1) * 0.55, k, 0.95, 0, 3.4 + k * 0.55));
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * PI * 2; put(balloons[i % 4], Math.cos(a) * 22.5, Math.sin(a) * 22.5, i, 0.85, 0, 4.9); put(balloons[(i + 2) % 4], Math.cos(a) * 23.4, Math.sin(a) * 23.3, i * 2, 0.75, 0, 5.5); }
  [[11.5, -3.6, 'fest_cheer_a', 1], [12.4, -1.2, 'tw_cheer_knight', 0.98], [11.8, 1.6, 'fest_cheer_c', 1], [12.8, 4.2, 'tw_cheer_rogue', 0.76], [14.4, -2.6, 'fest_cheer_b', 0.8], [14.6, 1.0, 'tw_cheer_mage', 0.95],
    [13.3, -5.9, 'tw_cheer_barb', 1.06], [15.9, 3.5, 'tw_cheer_witch', 0.97], [16.4, -0.9, 'tw_cheer_ranger', 1], [16.3, -4.6, 'tw_cheer_eng', 0.9], [14.2, 6.3, 'tw_cheer_paladin', 1.03], [17.9, 1.6, 'tw_hero_barb', 1], [10.9, -6.6, 'tw_cheer_rogue', 0.7], [18.2, -2.9, 'tw_farmer_b', 0.94]].forEach(([a, b, m, sc]) => fman(a, b, m, { scale: sc }));
  fman(9.5, 6.4, 'fest_strongman', {});
  put('table_long_decorated_A', -8.2, 18.2, PI / 2, 1.1, 0); obst.add(C.x - 9.6, C.z + 18.2, 1.3); obst.add(C.x - 6.8, C.z + 18.2, 1.3); blocked.push([-8.2, 18.2, 2.6]);
  for (const [dx, dz] of [[-10, 16.4], [-7, 16.4], [-10, 20], [-7, 20]]) put('stool', dx, dz, 0, 1.15);
  put('keg', -12.6, 19.6, 0.6, 0.9, 1.1); man(-7, 16.2, face(0, 1), 'camp_eater', { sit: true });
  for (const sb of [-4.6, 4.6]) fput(sb < 0 ? 'flag_red' : 'flag_blue', -1.5, sb, 0, 12, 0.4);

  // --- товар у торговых рядов и угощение у стола ---
  [['crate_cheese', -19.4, -11.3, 0.3, 0.62, 0.7], ['Basket_Mushrooms', -18.1, -10.5, 1, 1.4, 0], ['crate_buns', -11.9, -11.0, -0.2, 0.62, 0.7], ['Food_Basket_A_Berries', -10.7, -11.9, 2, 1.25, 0],
    ['crate_carrots', 19.4, -11.3, -0.3, 0.62, 0.7], ['crate_tomatoes', 18.2, -10.3, 0.5, 0.62, 0.7], ['crate_potatoes', 11.9, -11.0, 0.2, 0.62, 0.7], ['Food_Crate_Large_Apples', 10.7, -11.9, 0.9, 1.3, 0],
    ['Food_Barrel_Fish', -12.9, 17.5, 0.4, 0.9, 0.7], ['pumpkin_orange', -5.2, 19.6, 1, 0.9, 0], ['pumpkin_yellow', -4.6, 18.7, 2, 0.7, 0]].forEach(([n, dx, dz, ry, s, r]) => put(n, dx, dz, ry, s, r));
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const dx = ax * 52 - az * 7.4, dz = az * 52 + ax * 7.4; if (free(dx, dz, 0.5) && !inBand(dx, dz, 1)) put('sign_both', dx, dz, face(az, -ax), 1.15, 0.4); }      // указатели на перекрёстках кольцевой улицы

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
    // мелочи у крыльца: цветы по углам фасада и, через дом, тыквы, ящик с ведром или корзина
    const ux = fx / n, uz = fz / n, at = (f, t) => [dx + ux * f - uz * t, dz + uz * f + ux * t], v = hN % 5;
    for (const t of [-3.1, -2.5, 2.6, 3.2]) put(t * 10 % 2 ? 'flax_flower_A' : 'flax_flower_B', ...at(4.75, t), t * 3, 1.25 + (hN % 3) * 0.12);
    if (v === 0) { put('pumpkin_orange', ...at(5.0, -1.9), hN, 0.8); put('pumpkin_orange_small', ...at(5.5, -1.5), hN * 2, 0.8); put('pumpkin_yellow', ...at(4.9, 1.9), hN * 3, 0.7); }
    if (v === 1) { put('crate_open', ...at(5.0, 1.9), 0.4, 4.2); put('bucket_water', ...at(5.3, -1.8), 0, 5.5); }
    if (v === 2) put('Food_Basket_A_Berries', ...at(5.0, -1.9), hN, 1.1);
    if (v === 3) put('Basket_Mushrooms', ...at(5.0, 1.9), hN, 1.2);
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
  const onDiag = (dx, dz, pad) => { const t = Math.hypot(dx, dz); return t > 33 && t < 57 && Math.abs(Math.abs(dx) - Math.abs(dz)) / Math.SQRT2 < 1.25 + pad; };      // диагональные дорожки к кольцевой улице
  const yard = [['Tree_1_B', 19, 31, 2.2, 0.8], ['Tree_4_A', 47, 28, 2.1, 0.8], ['Bush_1_D', 29, 49, 1.3, 0], ['haybale', 51, 39, 1.3, 1.2], ['Tree_3_A', 80, 62, 2.2, 0.8], ['wagon', 27, 80, 1.2, 3],
    ['Bush_2_B', 82, 20, 1.3, 0], ['Tree_1_A', 22, 68, 2.3, 0.8], ['barrel', 67, 80, 6, 0.7], ['bench', 53, 52.5, 1.4, 1.2], ['Tree_4_B', 66, 47, 2.0, 0.8], ['Bush_4_B', 44, 20, 1.2, 0]];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) yard.forEach(([n, x, z, s, r], i) => { const dx = sx * x, dz = sz * z; if (!onStreet(dx, dz, r + 0.5) && !inBand(dx, dz, 2) && !onDiag(dx, dz, r + 1.5) && free(dx, dz, Math.max(r, 1.2))) put(n, dx, dz, (i + sx * 2 + sz) * 1.3, s, r); });

  // --- горожане: сидят на скамьях у площади, гуляют по кварталам ---
  man(Math.cos(PI * 0.75) * 17.6, Math.sin(PI * 0.75) * 17.6, face(0.7, -0.7), 'camp_sitter', { sit: true });
  man(Math.cos(PI * 1.25) * 17.6, Math.sin(PI * 1.25) * 17.6, face(0.7, 0.7), 'camp_eater', { sit: true, talk: true, key: 'townfolk1', title: 'Горожанин' });
  man(40, 44, 0, 'walker_a', { wander: 8 }); man(-44, 40, 0, 'walker_b', { wander: 8 }); man(-42, -46, 0, 'walker_c', { wander: 8 }); man(48, -42, 0, 'camp_waver', { talk: true, key: 'townfolk2', title: 'Горожанка' });
  man(-20.5, 14.5, face(1, 0.6), 'camp_trainee', { kind: 'soldier' });
  // Весь набор героев и жителей KayKit (ключи tw_ в js/assets.js). to(x, z) — повернуть жителя лицом к точке.
  let fN = 3;
  const folk = (dx, dz, model, tx, tz, o = {}) => man(dx, dz, face(tx - dx, tz - dz), model, o), say = (name, title, kind) => ({ talk: true, key: 'townfolk' + fN++, name, title, ...(kind ? { kind } : {}) });
  // площадь: покупатели у рядов, зрители уличного мага, собеседники, ученики наставника, гости за столом
  folk(-12.3, -6.4, 'tw_witch_b', -15, -9); folk(-11.2, -9.6, 'tw_hiker_b', -15, -9, { scale: 0.95 });
  folk(12.4, -6.2, 'tw_knight', 15, -9); folk(11.0, -9.8, 'tw_ranger_b', 15, -9);
  folk(-1.6, -11.4, 'tw_mage_cast', -1.2, 0, say('Фокусник Ерёма', 'Уличный маг')); folk(-3.6, -7.4, 'tw_farmer', -1.6, -11.4); folk(0.6, -7.0, 'tw_cheer_rogue', -1.6, -11.4, { scale: 0.74 }); folk(-0.9, -6.2, 'tw_engineer_b', -1.6, -11.4, { scale: 0.92 });
  folk(6.2, -3.6, 'tw_paladin', 8, -2.5, say('Паломник Лука', 'Странствующий рыцарь', 'soldier')); folk(8.0, -2.5, 'tw_rogue', 6.2, -3.6);
  folk(-8.6, 2.0, 'tw_barb', -10.4, 3.3); folk(-10.4, 3.3, 'tw_mage', -8.6, 2.0, say('Чародейка Ива', 'Гостья из-за моря'));
  folk(-3.2, -21.0, 'tw_hoarder', -7, -22, say('Коробейник Фома', 'Торгует вразнос')); folk(3.2, -23.4, 'tw_hoarder_sit', 0, 0);
  folk(23.4, 4.6, 'tw_engineer', 24.6, 8.2, { kind: 'soldier' }); folk(19.4, 8.4, 'tw_knight_b', 22, 12);
  folk(-15.8, 6.4, 'tw_pushups', -14, 12); folk(-12.2, 7.4, 'tw_situps', -14, 12); folk(-14.8, 15.2, 'tw_ranger_aim', -17.5, 16.5, { kind: 'soldier' });
  folk(-10, 20.2, 'tw_hero_barb_sit', -10, 18.2, { sit: true }); folk(-7, 20.2, 'tw_sit_mage', -7, 18.2, { sit: true }); folk(-10, 16.2, 'tw_sit_knight', -10, 18.2, { sit: true });
  folk(12.4, -12.4, 'tw_hero_mage', 0, 0, say('Книжник Аким', 'Читает вслух')); folk(4.6, 20.6, 'tw_hero_rogue_sit', 9, 15);
  // средний уровень: гуляки у таверны, прихожане у храма, подмастерье у кузницы
  folk(41.4, 43.6, 'tw_hero_barb', 43.2, 43.2); folk(44.2, 41.4, 'tw_barb_b', 43.2, 43.2); folk(44.0, 44.6, 'tw_hoarder', 43.2, 43.2, { scale: 0.96 }); folk(26.4, 37.4, 'tw_lie', 20, 44);
  folk(-29.4, -28.2, 'tw_paladin_b', -36, -36, say('Привратник Савелий', 'Служка при храме')); folk(-27.2, -31.4, 'tw_witch', -36, -36); folk(-32.0, -26.2, 'tw_farmer_b', -36, -36, { scale: 0.93 });
  folk(30.4, 20.0, 'tw_engineer_b', 38, 17); folk(30.6, 13.6, 'tw_caveman', 38, 17);
  folk(44.6, -5.4, 'tw_hero_knight', 50, 0, { kind: 'soldier' }); folk(-45.4, 5.6, 'tw_hero_rogue', -50, 0); folk(-5.6, 44.8, 'tw_hiker', 0, 50); folk(5.4, -44.6, 'tw_mage_b', 0, -50);
  // нижний уровень: учения у казармы, караул у замка, работники у мельницы, путники у ворот
  folk(69.5, -21.5, 'tw_drill', 71.5, -23.6, { kind: 'soldier' }); folk(71.5, -23.6, 'tw_block', 69.5, -21.5, { kind: 'soldier' }); folk(72.6, -19.4, 'tw_knight', 70.5, -22.5, say('Десятник Борис', 'Учит новобранцев', 'soldier'));
  folk(-32.6, -67.5, 'tw_halberd', -28.9, -58.2, { kind: 'soldier' }); folk(-38.2, -65.3, 'tw_halberd', -34.5, -56, { kind: 'soldier', scale: 1.04 });
  folk(-66.4, 41.4, 'camp_farmer', -76, 44); folk(-68.0, 50.2, 'camp_porter', -76, 44); folk(-64.4, 45.6, 'tw_farmer', -76, 44, say('Мельник Захар', 'Хозяин мельницы'));
  folk(-4.6, 80.4, 'tw_knight_b', -2.6, 82.6, { kind: 'soldier' }); folk(-2.6, 82.6, 'tw_ranger', -4.6, 80.4, say('Следопыт Олег', 'Искатель приключений', 'soldier')); folk(-5.2, 83.4, 'tw_mage', -3.6, 81.6);
  folk(84.2, 4.8, 'tw_hiker', 70, 0); folk(-83.6, -4.6, 'tw_rogue_b', -70, 0); folk(4.8, -84.4, 'tw_caveman', 0, -70, { scale: 1.05 });
  // гуляют по кварталам и улицам
  [[20, 45, 'tw_witch'], [-22, 46, 'tw_knight_b'], [-46, -21, 'tw_barb_b'], [21, -46, 'tw_ranger_b'], [60, 21, 'tw_rogue_b'], [-60, -22, 'tw_paladin_b'], [-21, -61, 'tw_farmer_b'], [19, 80, 'tw_hoarder'], [-80, -15, 'tw_engineer_b'], [80, 17, 'tw_hero_rogue'], [-58, 58, 'tw_mage_b'], [57, -58, 'tw_hiker_b']]
    .forEach(([dx, dz, m], k) => { if (free(dx, dz, 1) && !inBand(dx, dz, 2)) man(dx, dz, k, m, { wander: 8, scale: 0.94 + (k % 4) * 0.03 }); });
  W.townWalkers = ['walker_a', 'tw_knight_b', 'walker_b', 'tw_mage_b', 'walker_c', 'tw_witch', 'tw_ranger_b', 'tw_barb_b', 'tw_rogue_b', 'tw_paladin_b', 'tw_engineer_b', 'tw_hiker_b', 'tw_hoarder', 'tw_hero_rogue'];      // прохожие главных улиц (js/game/folk.js)

  Promise.all([loadProp(FILES.m_town), loadProp(FILES.m_camp), loadProp(FILES.m_kaykit)]).then((libs) => {
    libs.forEach((l) => l.scene.updateMatrixWorld(true));
    const inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), hinge = new THREE.Matrix4();
    const swayMats = new Map(), sway = (m, name) => { const a = windAmp(name); if (!a) return m; const k = m.uuid + a; if (!swayMats.has(k)) swayMats.set(k, dress(m, true, false, a)); return swayMats.get(k); };      // деревья, флаги и шары качаются на ветру
    const flatMats = new Map(), flatMat = (m) => { if (!flatMats.has(m)) { const c = m.clone(); c.defines = { ...(c.defines || {}), NO_TERRAIN: '' }; flatMats.set(m, c); } return flatMats.get(m); };
    for (const [key, list] of jobs) {
      const [name, flat] = key.split('|');
      let node = null; for (const l of libs) { node = l.scene.getObjectByName(name); if (node) break; }
      if (!node) { console.warn('В библиотеках города нет предмета', name); continue; }
      inv.copy(node.matrixWorld).invert();
      node.traverse((o) => {
        if (!o.isMesh) return;
        rel.multiplyMatrices(inv, o.matrixWorld);
        const door = name === 'wall_straight_gate' && o.name.includes('_door_');
        if (door) rel.multiply(hinge.makeRotationY(o.name.includes('_left') ? -PI / 2 : PI / 2));
        const material = flat ? flatMat(o.material) : sway(o.material, name);
        addPropInstances(scene, door ? o.name : name, o.geometry, material, list, rel);
      });
    }
  }).catch((err) => console.warn('Библиотека города не загрузилась:', err));

  const lampGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc46a).multiplyScalar(1.2) });
  // подписи над заметными местами: рисует игра (js/game/folk.js)
  W.townLabels = [...gates.map((g) => ({ x: g.x, z: g.z, y: 11.5, text: g.name })), ...[['Таверна', 36, 36, 13], ['Храм', -36, -36, 16], ['Казарма', 78, -30, 12], ['Замок', -40, -78, 20], ['Мельница', -76, 44, 16], ['Кузница', 38, 17, 9.5], ['Торговые ряды', 0, -17.5, 7.5], ['Праздник на площади', 15.5, 15.5, 9.5]].map(([text, dx, dz, y]) => ({ x: C.x + dx, z: C.z + dz, y, text }))];
  W.townFolk = townFolk;
  return { lampGlow, lamps, gates };
}
