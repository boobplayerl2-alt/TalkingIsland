// Большая земля: гавань (городок из KayKit — js/world/mainland-harbor.js), заставы и логова боссов (js/world/mainland-sites.js).
// Основа (земля по биомам, море, пена, дороги, стена берега) — js/world/mainland-ground.js; рельеф — js/terrain-mainland.js.
// Растительность, камни и орочьи стоянки по биомам — js/world/mainland-flora.js. Река, мост и озёра — js/world/mainland-water.js.
// Часть сборки мира: вызывается из js/world.js после районов острова. Данные материка: js/mainland-data.js.
import * as THREE from 'three';
import { ZONES } from '../data.js';
import { MAIN, HARBOR, PIER, OUTPOSTS, M_LAIRS, CH_SITES, onMainland, mainZoneAt, shoreDist } from '../mainland-data.js';
import { R, pick } from './paint.js';
import { buildMainGround } from './mainland-ground.js';
import { buildMainFlora } from './mainland-flora.js';
import { buildMainHarbor } from './mainland-harbor.js';
import { buildMainSites } from './mainland-sites.js';
import { buildMainWater } from './mainland-water.js';
import { M_LAKES, distToMRiver } from '../terrain-mainland.js';
import { FILES } from '../assets.js';

// Дороги материка: главная с юга на север и по одной поперечной в каждом поясе
export const M_ROADS = [
  [[MAIN.x, PIER.z - 8], [MAIN.x + 6, MAIN.z + 470], [MAIN.x - 10, MAIN.z + 320], [MAIN.x + 12, MAIN.z + 205], [MAIN.x - 14, MAIN.z + 60], [MAIN.x + 8, MAIN.z - 100], [MAIN.x - 10, MAIN.z - 250], [MAIN.x + 10, MAIN.z - 420], [MAIN.x - 6, MAIN.z - 620]],
  // поперечные дороги идут в обход холмов, а не по линейке; дорога Пограничья переходит реку по мосту (js/terrain-mainland.js, M_BRIDGE)
  [[MAIN.x - 470, MAIN.z + 420], [MAIN.x - 360, MAIN.z + 434], [MAIN.x - 250, MAIN.z + 410], [MAIN.x - 157, MAIN.z + 414], [MAIN.x - 80, MAIN.z + 406], [MAIN.x + 6, MAIN.z + 420], [MAIN.x + 120, MAIN.z + 452], [MAIN.x + 250, MAIN.z + 440], [MAIN.x + 330, MAIN.z + 412], [M_LAIRS.orc_camp.x - 20, M_LAIRS.orc_camp.z + 6]],
  [[MAIN.x - 480, MAIN.z - 10], [MAIN.x - 360, MAIN.z - 36], [MAIN.x - 230, MAIN.z + 10], [MAIN.x - 120, MAIN.z - 12], [MAIN.x - 4, MAIN.z - 20], [MAIN.x + 110, MAIN.z + 8], [MAIN.x + 230, MAIN.z - 10], [MAIN.x + 320, MAIN.z - 38], [M_LAIRS.glacier.x - 20, M_LAIRS.glacier.z]],
  [[MAIN.x - 430, MAIN.z - 470], [MAIN.x - 320, MAIN.z - 446], [MAIN.x - 220, MAIN.z - 480], [MAIN.x - 110, MAIN.z - 454], [MAIN.x + 2, MAIN.z - 470], [MAIN.x + 110, MAIN.z - 494], [MAIN.x + 220, MAIN.z - 500], [MAIN.x + 300, MAIN.z - 542], [M_LAIRS.citadel.x - 22, M_LAIRS.citadel.z]],
];
export function distToMRoads(x, z) {
  let best = 1e9;
  for (const pts of M_ROADS) for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
// Места, где ничего не растёт и не стоит: гавань, заставы, логова, дороги
export function mainFree(x, z, pad = 0) {
  if (!onMainland(x, z, 18 + pad)) return false;
  if (Math.hypot(x - HARBOR.x, z - HARBOR.z) < HARBOR.r + 20 + pad || (z > PIER.z - 40 && Math.abs(x - HARBOR.x) < 90)) return false;      // гавань и её бухта с причалом
  if (OUTPOSTS.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 14 + pad)) return false;
  if (Object.values(M_LAIRS).some((l) => Math.hypot(x - l.x, z - l.z) < l.r + 8 + pad)) return false;
  if (Object.values(CH_SITES).some((l) => l.some((s) => Math.hypot(x - s.x, z - s.z) < 9 + pad))) return false;      // места заданий глав (js/chapter2.js)
  if (distToMRiver(x, z) < 9 + pad || M_LAKES.some((l) => Math.hypot(x - l.x, z - l.z) < l.r + 5 + pad)) return false;      // река и озёра
  return true;
}

export function buildMainland(W) {
  const { scene, std, add, obst, ref, rng, model, campfire, tent, crate, barrel, fence, lamp, sign, kprop, KK, part } = W;
  // ----- основа: земля, море, пена, дороги, стена берега -----
  buildMainGround(W, M_ROADS, distToMRoads);

  // ----- гавань -----
  const H = HARBOR;
  campfire(H.x, H.z, 'm_harbor', 'Костёр гавани');
  sign(H.x + 9, H.z - 21.5, 0, 'Доска поручений', 3); obst.add(H.x + 9, H.z - 21.5, 0.6);
  if (KK && FILES.m_harbor) {                                // портовый городок из KayKit: js/world/mainland-harbor.js
    sign(H.x - 6.5, H.z - 70, 0, 'Гавань Предела');
    buildMainHarbor(W, distToMRoads);
  } else {                                                   // страница claude.ai: прежняя гавань из отдельных моделей
  sign(H.x - 9, H.z - 52, 0, 'Гавань Предела');
  model('tavern', H.x - 30, H.z - 30, 0.6, 9, 5); model('home_A', H.x + 30, H.z - 32, -0.6, 9, 4.2); model('home_B', H.x - 40, H.z + 8, 1.5, 9, 4.2);
  model('blacksmith', H.x + 38, H.z + 4, -1.5, 9, 4.5); model('market', H.x + 26, H.z + 30, -2.4, 9, 4.5); model('tower', H.x - 26, H.z + 34, 2.4, 9, 4);
  model('well', H.x + 6, H.z - 14, 0.4, 7, 2.2); model('flag', H.x - 6, H.z + 42, 0, 11); model('flag', H.x + 6, H.z + 42, 0, 11);
  for (const [dx, dz] of [[-18, -22], [20, -22], [-26, 22], [24, 22], [0, -40]]) lamp(H.x + dx, H.z + dz);
  for (let i = 0; i < 5; i++) { barrel(H.x - 10 + i * 0.9, H.z + 46 + (i % 2)); crate(H.x + 9 + (i % 3) * 1.3, H.z + 47 + (i > 2 ? 1.3 : 0), R(0, 3), 0.8); }
  // причал и корабль
  let pierEnd = H.z + 50; while (shoreDist(H.x, pierEnd) > 0) pierEnd += 2;      // где кончается суша: причал уходит на 34 шага в море
  pierEnd += 34;
  const plank = std({ color: 0x6a4a2a }), dark = std({ color: 0x3a2a1a }), sail = std({ color: 0xe8dcc0, side: THREE.DoubleSide });
  for (let z = H.z + 50; z < pierEnd; z += 2.2) add(new THREE.BoxGeometry(7, 0.3, 2), plank, H.x, 0.35, z).receiveShadow = true;
  for (let z = H.z + 52; z < pierEnd; z += 8) for (const sx of [-3.6, 3.6]) add(new THREE.CylinderGeometry(0.25, 0.25, 2.4, 6), dark, H.x + sx, 0.4, z);
  {
    const ship = new THREE.Group(); ship.position.set(H.x + 13, 0, pierEnd - 14);
    const hull = add(new THREE.BoxGeometry(8, 3, 24), dark, 0, 1.2, 0, ship); hull.scale.set(1, 1, 1);
    add(new THREE.ConeGeometry(4, 6, 4, 1), dark, 0, 1.2, -14.5, ship).rotation.set(-Math.PI / 2, Math.PI / 4, 0);
    add(new THREE.BoxGeometry(7.4, 0.3, 23), plank, 0, 2.8, 0, ship);
    add(new THREE.CylinderGeometry(0.3, 0.35, 18, 8), plank, 0, 11, -1, ship);
    const s = add(new THREE.PlaneGeometry(10, 9), sail, 0, 12, -0.6, ship); s.rotation.y = 0.15;
    scene.add(ship); obst.add(H.x + 13, pierEnd - 22, 5, true); obst.add(H.x + 13, pierEnd - 10, 5, true);
  }
  // ограда гавани с проходом на север
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2; if (Math.abs(Math.sin(a) + 1) < 0.35 || Math.abs(Math.sin(a) - 1) < 0.3) continue;      // проходы на север и к причалу
    fence(H.x + Math.cos(a) * (H.r + 2), H.z + Math.sin(a) * (H.r + 2), -a + Math.PI / 2, 2);
  }
  }

  // ----- растительность, камни и орочьи стоянки по биомам -----
  const flora = buildMainFlora(W, mainFree, distToMRoads);

  // ----- заставы и логова -----
  for (const o of OUTPOSTS) campfire(o.x, o.z, o.id, o.name);
  if (KK && FILES.m_harbor) buildMainSites(W, flora, distToMRoads, M_ROADS[0]);      // остроги и логова из KayKit: js/world/mainland-sites.js
  else {                                                     // страница claude.ai: прежние палатки и камни
    for (const o of OUTPOSTS) {
      tent(o.x - 9, o.z - 6, 0.8); tent(o.x + 9, o.z - 5, -0.8);
      crate(o.x - 6, o.z + 8, 0.3); barrel(o.x + 6, o.z + 8); lamp(o.x - 4, o.z + 12); lamp(o.x + 4, o.z + 12);
      sign(o.x + 7, o.z + 14, 0, o.name);
    }
    { const l = M_LAIRS.orc_camp; for (let i = 0; i < 6; i++) { const a = i * 1.05; tent(l.x + Math.cos(a) * 20, l.z + Math.sin(a) * 20, a + Math.PI); } for (let i = 0; i < 8; i++) { const a = i * 0.8; barrel(l.x + Math.cos(a) * 26, l.z + Math.sin(a) * 26); } }
    { const l = M_LAIRS.glacier; for (let i = 0; i < 12; i++) { const a = i * 0.53, s = R(1.2, 2.2); ref('cliff-terrace', l.x + Math.cos(a) * 28, l.z + Math.sin(a) * 28, s, a, s * R(1.2, 2.4)); obst.add(l.x + Math.cos(a) * 28, l.z + Math.sin(a) * 28, s * 2.2); } }
    { const l = M_LAIRS.citadel; for (let i = 0; i < 10; i++) { const a = i * 0.63; ref('ruined-pillar', l.x + Math.cos(a) * 24, l.z + Math.sin(a) * 24, R(1.6, 2.4)); obst.add(l.x + Math.cos(a) * 24, l.z + Math.sin(a) * 24, 1.6); ref('low-stone-wall', l.x + Math.cos(a + 0.3) * 30, l.z + Math.sin(a + 0.3) * 30, 1.5, -a); } }
  }
  // ----- река, мост и озёра: js/world/mainland-water.js -----
  buildMainWater(W, flora, distToMRoads);
  // фонари вдоль главной дороги
  { const pts = M_ROADS[0]; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], len = Math.hypot(bx - ax, bz - az); for (let d = 20; d < len; d += 60) { const t = d / len, x = ax + (bx - ax) * t + 7, z = az + (bz - az) * t; if (mainFree(x, z, -10)) lamp(x, z); } } }
  void kprop; void part; void PIER; void scene; void rng; void pick; void mainZoneAt;
}
