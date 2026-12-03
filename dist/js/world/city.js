// Город, стартовый лагерь и ориентиры вдоль тропы
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import * as THREE from 'three';
import { loadProp, FILES } from '../assets.js';
import { buildTown } from './town.js';
import { CITY_SPOTS, NPCS, CAMP, FORK, BELFRY, FARM } from '../data.js';
import { canvasTex, paintCobble, R, pick, PI, textTexture } from './paint.js';

export function buildCity(W) {
  const { layer, city, std, add, darkWood, iron, obst, scene, wallMat, model, campfire, US, stallObst, userModel, stall, sign, lights, emitters, coal, barrel,
    wood, crate, tent } = W;

  // Город из моделей KayKit собирает js/world/town.js. Ниже прежний город: он остаётся там, где нет библиотеки m_town (страница claude.ai).
  const oldCity = () => {
  // ----- город ---------------------------------------------------------------------
  layer(new THREE.CircleGeometry(city.r + 3, 64), std({ map: canvasTex(256, 256, paintCobble, [26, 26]) }), city.x, city.z, 0.018, 1);
  layer(new THREE.CircleGeometry(city.r + 2, 64), std({ transparent: true, depthWrite: false, map: canvasTex(1024, 1024, (x, S) => {
    const c = S / 2, u = S / ((city.r + 2) * 2);
    x.fillStyle = 'rgba(190,178,150,0.5)';                    // светлые плиты улиц от площади к воротам
    x.fillRect(c - 5 * u, 0, 10 * u, S); x.fillRect(0, c - 5 * u, S, 10 * u);
    x.strokeStyle = 'rgba(60,54,44,0.5)'; x.lineWidth = 2;
    for (const o of [-5, 5]) { x.strokeRect(c + o * u, 0, 0.01, S); x.strokeRect(0, c + o * u, S, 0.01); }
    x.fillStyle = 'rgba(196,184,156,0.7)'; x.beginPath(); x.arc(c, c, 19 * u, 0, 7); x.fill();
    for (const [r, w] of [[19, 5], [13, 2], [7, 2]]) { x.lineWidth = w; x.beginPath(); x.arc(c, c, r * u, 0, 7); x.stroke(); }
    x.lineWidth = 1.5;
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; x.beginPath(); x.moveTo(c + Math.cos(a) * 7 * u, c + Math.sin(a) * 7 * u); x.lineTo(c + Math.cos(a) * 19 * u, c + Math.sin(a) * 19 * u); x.stroke(); }
    for (let i = 0; i < 520; i++) {                           // трава и земля во дворах между улицами
      const a = R(0, 6.283), r = R(24, 60), px = Math.cos(a) * r, pz = Math.sin(a) * r;
      if (Math.abs(px) < 8 || Math.abs(pz) < 8) continue;
      x.globalAlpha = R(0.12, 0.4); x.fillStyle = pick(['#5c7a34', '#6b8a3c', '#7a6a48', '#4c6a30']);
      x.beginPath(); x.ellipse(c + px * u, c + pz * u, R(1.5, 5) * u, R(1, 3.5) * u, R(0, 3), 0, 7); x.fill();
    }
  }) }), city.x, city.z, 0.022, 2);
  const lampGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc46a).multiplyScalar(1.2) });
  const lamps = [];
  for (const [x, z] of [[6.5, 28], [-6.5, 44], [6.5, -28], [-6.5, -44], [28, 6.5], [44, -6.5], [-28, -6.5], [-44, 6.5], [15, 15], [-15, -15], [15, -17], [-16, 17]]) {
    add(new THREE.CylinderGeometry(0.09, 0.12, 3.6, 6), darkWood, city.x + x, 1.8, city.z + z);
    add(new THREE.BoxGeometry(0.5, 0.08, 0.5), iron, city.x + x, 3.95, city.z + z);
    const g = add(new THREE.BoxGeometry(0.34, 0.5, 0.34), lampGlow, city.x + x, 3.62, city.z + z); g.castShadow = false;
    obst.add(city.x + x, city.z + z, 0.35);
    lamps.push({ x: city.x + x, z: city.z + z });
  }
  // Стена и четверо ворот из моделей автора. Ворота стоят по сторонам света, между ними по дуге идут секции стены.
  const WR = city.r + 2, GS = 2.2, WS = 2, JOIN = 4 * GS, NSEG = 11;
  const dA = Math.asin(JOIN / WR), segA = (PI / 2 - 2 * dA) / NSEG, chord = 2 * WR * Math.sin(segA / 2), segR = WR * Math.cos(segA / 2), gateR = Math.sqrt(WR * WR - JOIN * JOIN);
  const gates = [], wallSpots = [], gateSpots = [];
  const d0 = new THREE.Object3D(), mw = new THREE.Matrix4();
  for (const [name, a] of [['Восточные ворота', 0], ['Южные ворота', PI / 2], ['Западные ворота', PI], ['Северные ворота', -PI / 2]]) {
    const gx = Math.cos(a) * gateR, gz = Math.sin(a) * gateR, px = -Math.sin(a), pz = Math.cos(a);
    gates.push({ name, x: Math.cos(a) * city.r, z: Math.sin(a) * city.r });
    gateSpots.push([gx, gz, -a + PI / 2, GS, GS, GS]);
    for (const sd of [-1, 1]) for (const t of [5.3, 7.7]) obst.add(gx + px * sd * t, gz + pz * sd * t, 1.9);      // башни по бокам, проход по центру свободен
    for (let i = 0; i < NSEG; i++) {
      const b = a + dA + segA * (i + 0.5), x = Math.cos(b) * segR, z = Math.sin(b) * segR;
      wallSpots.push([x, z, -b + PI / 2, (chord / 4) * 1.012, WS, WS]);
      for (const t of [-0.33, 0, 0.33]) obst.add(x + Math.cos(b + PI / 2) * chord * t, z + Math.sin(b + PI / 2) * chord * t, 1.7);
    }
  }
  const instanced = (root, spots) => {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, spots.length);
      spots.forEach(([x, z, ry, sx, sy, sz], i) => {
        d0.position.set(city.x + x, 0, city.z + z); d0.rotation.set(0, ry, 0); d0.scale.set(sx, sy, sz); d0.updateMatrix();
        im.setMatrixAt(i, mw.multiplyMatrices(d0.matrix, o.matrixWorld));
      });
      im.castShadow = im.receiveShadow = true;
      scene.add(im);
    });
  };
  Promise.all([loadProp(FILES.m_wall), loadProp(FILES.m_gate)]).then(([w, g]) => { instanced(w.scene, wallSpots); instanced(g.scene, gateSpots); })
    .catch((err) => { console.warn('Стена и ворота не загрузились, остаётся вариант из кода:', err); codeWalls(); });
  function codeWalls() {
    const segs = 44;
    const merlon = new THREE.BoxGeometry(1.2, 1.1, 2.3), merlons = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * PI * 2 + PI / segs;
      const gateDist = Math.min(...[0, PI / 2, PI, PI * 1.5, PI * 2].map((g) => Math.abs(a - g)));
      if (gateDist < 0.13) continue;
      const len = (PI * 2 * WR) / segs + 0.4, x = Math.cos(a) * WR, z = Math.sin(a) * WR;
      const w = add(new THREE.BoxGeometry(len, 6.5, 2.2), wallMat, x, 3.25, z);
      w.rotation.y = -a + PI / 2;
      for (const t of [-0.33, 0, 0.33]) merlons.push([x + Math.cos(a + PI / 2) * len * t, 7.0, z + Math.sin(a + PI / 2) * len * t, -a + PI / 2]);
    }
    const merlonMesh = new THREE.InstancedMesh(merlon, wallMat, merlons.length);
    merlons.forEach(([x, y, z, ry], i) => { d0.position.set(x, y, z); d0.rotation.set(0, ry, 0); d0.scale.set(1, 1, 1); d0.updateMatrix(); merlonMesh.setMatrixAt(i, d0.matrix); });
    merlonMesh.castShadow = true; scene.add(merlonMesh);
    const roofBlue = std({ color: 0x2f4f7a, flatShading: true });
    for (const [name, a] of [['Восточные ворота', 0], ['Южные ворота', PI / 2], ['Западные ворота', PI], ['Северные ворота', -PI / 2]]) {
      const gx = Math.cos(a) * WR, gz = Math.sin(a) * WR, px = -Math.sin(a), pz = Math.cos(a);
      for (const s of [-1, 1]) {
        const tx = gx + px * s * 8.6, tz = gz + pz * s * 8.6;
        add(new THREE.CylinderGeometry(3.1, 3.4, 11, 10), wallMat, tx, 5.5, tz);
        add(new THREE.ConeGeometry(3.9, 4.2, 10), roofBlue, tx, 13.1, tz);
        const flag = add(new THREE.PlaneGeometry(1.1, 2.6), new THREE.MeshStandardMaterial({ color: 0x8a2a22, side: THREE.DoubleSide }), gx + px * s * 5.2 + Math.cos(a) * 1.3, 6.2, gz + pz * s * 5.2 + Math.sin(a) * 1.3);
        flag.rotation.y = -a + PI / 2;
      }
      const lintel = add(new THREE.BoxGeometry(12, 2.4, 2.4), wallMat, gx, 9.2, gz);
      lintel.rotation.y = -a + PI / 2;
    }
  }
  const B = 11.5, face = (x, z) => Math.atan2(-x, -z);
  for (const [key, x, z, r] of [['tavern', 27, -29, 6.6], ['home_B', 46, -15, 5], ['church', -28, -31, 5.6], ['home_A', -46, -15, 4.6],
    ['blacksmith', 33, 22, 6.8], ['barracks', 19, 44, 7.6], ['market', -32, 27, 7.4], ['home_B', -20, 46, 5], ['home_A', 46, 33, 4.6], ['home_A', -47, 14, 4.6]]) {
    model(key, city.x + x, city.z + z, face(x, z), B, r);
  }
  for (const [key, a] of [['home_A', 0.55], ['home_B', 1.05], ['home_A', 2.15], ['home_B', 2.6], ['home_B', 3.7], ['home_A', 4.2], ['home_A', 5.25], ['home_B', 5.75]]) {
    const x = Math.cos(a) * 53, z = Math.sin(a) * 53;       // дома второго ряда под стеной
    model(key, city.x + x, city.z + z, face(x, z), 9.5, key === 'home_A' ? 3.9 : 4.3);
  }
  model('well', city.x - 7, city.z - 22, 0.4, 7, 2.4);
  campfire(city.x + CITY_SPOTS.fire.x, city.z + CITY_SPOTS.fire.z, 'city', 'Костёр на площади');
  const npc = (id) => NPCS.find((n) => n.id === id);
  // Где поставить модель, чтобы её метка (x, z в метрах модели) совпала с местом жителя
  const anchor = (n, mx, mz, sc = US) => { const c = Math.cos(n.ry), si = Math.sin(n.ry); return [city.x + n.x - (mx * c + mz * si) * sc, city.z + n.z - (-mx * si + mz * c) * sc]; };
  {
    const n = npc('alchemist'), [sx, sz] = anchor(n, -0.99, 1.1);      // Мирра стоит у витрины (метка NPC_Outside): под навесом её не видно сверху
    stallObst(sx, sz, n.ry);
    userModel('m_astall', sx, sz, n.ry, US, null, () => stall(sx, sz, n.ry, 0x6a3f8a, (g) => {
      for (let i = 0; i < 7; i++) {
        const red = i % 2 === 0, c = new THREE.Color(red ? 0xff3a2a : 0x3a7aff);
        add(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.3, roughness: 0.2 }), -1.3 + i * 0.43, 1.22, R(-0.3, 0.3), g);
        add(new THREE.CylinderGeometry(0.04, 0.05, 0.14, 6), darkWood, -1.3 + i * 0.43, 1.4, 0, g);
      }
    }));
    sign(sx - Math.cos(n.ry) * 3.6, sz + Math.sin(n.ry) * 3.6, n.ry, 'ЗЕЛЬЯ');
  }
  {
    const n = npc('armorer'), [sx, sz] = anchor(n, 0.99, 1.1);
    stallObst(sx, sz, n.ry);
    userModel('m_gstall', sx, sz, n.ry, US, null, () => stall(sx, sz, n.ry, 0x3f5f8a, (g) => {
      const steel = std({ color: 0x8a8f9a, metalness: 0.85, roughness: 0.35 });
      for (const x of [-1, 0.2]) {                            // доспехи на стойках
        add(new THREE.CylinderGeometry(0.34, 0.26, 0.7, 10), steel, x, 1.45, 0, g);
        add(new THREE.SphereGeometry(0.2, 8, 6), steel, x, 1.98, 0, g);
      }
      add(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), steel, 1.2, 1.3, 0.1, g).rotation.x = 1.2;
    }));
    sign(sx + Math.cos(n.ry) * 3.6, sz - Math.sin(n.ry) * 3.6, n.ry, 'ДОСПЕХИ');
  }
  {                                                          // кузница: модель автора, Бьорн стоит перед входом
    const n = npc('smith'), [fx, fz] = anchor(n, 0.6, 2.45), c = Math.cos(n.ry), si = Math.sin(n.ry);
    const at = (mx, mz) => [fx + (mx * c + mz * si) * US, fz + (-mx * si + mz * c) * US];        // точка модели в мире
    const [hx, hz] = at(-0.89, -0.37);                        // метка FX_Coals
    const heat = new THREE.PointLight(0xff6a1a, 30, 14, 1.8); heat.position.set(hx, 2, hz); scene.add(heat); lights.push(heat);
    emitters.push({ kind: 'forge', x: hx, z: hz });
    for (const mx of [-1.2, 0, 1.2]) { const [ox, oz] = at(mx, 0.1); obst.add(ox, oz, 2.1); }
    userModel('m_forge', fx, fz, n.ry, US, null, () => {      // запасной горн из кода
      add(new THREE.BoxGeometry(2.4, 1.2, 2.0), wallMat, hx, 0.6, hz);
      add(new THREE.BoxGeometry(1.7, 0.2, 1.3), coal, hx, 1.24, hz).castShadow = false;
      add(new THREE.BoxGeometry(0.9, 3.4, 0.9), wallMat, hx + 0.6, 2.9, hz - 0.4);
    });
    model('weaponrack', city.x + n.x + 0.5, city.z + n.z + 4.6, 0.3, 8, 1.1);
    barrel(city.x + n.x - 3.4, city.z + n.z + 3.2);
    sign(city.x + n.x - 2.6, city.z + n.z - 3.6, n.ry, 'КУЗНИЦА');
  }
  {
    const n = npc('mentor');
    model('target', city.x + n.x - 3.5, city.z + n.z + 3.5, 0.8, 9, 0.9);
    model('target', city.x + n.x + 0.5, city.z + n.z + 5.2, 0.2, 9, 0.9);
    model('weaponrack', city.x + n.x - 4.6, city.z + n.z - 0.5, 1.4, 8, 1.1);
    sign(city.x + n.x + 3.4, city.z + n.z + 1.5, n.ry, 'НАСТАВНИК');
  }
  {                                                          // доска поручений
    const bx = city.x + CITY_SPOTS.board.x, bz = city.z + CITY_SPOTS.board.z;
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 6), wood, bx + s * 1.5, 1.6, bz);
    add(new THREE.BoxGeometry(3.3, 1.9, 0.12), darkWood, bx, 2.0, bz);
    const paper = new THREE.MeshStandardMaterial({ color: 0xe8dcb8, roughness: 1 });
    for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(R(0.5, 0.75), R(0.5, 0.8), 0.02), paper, bx - 1.2 + (i % 4) * 0.8, 2.35 - Math.floor(i / 4) * 0.8, bz - 0.08).rotation.z = R(-0.12, 0.12);
    add(new THREE.BoxGeometry(3.3, 0.5, 0.1), new THREE.MeshStandardMaterial({ map: textTexture('ПОРУЧЕНИЯ') }), bx, 3.2, bz - 0.02).rotation.y = PI;
    obst.add(bx - 1, bz, 0.9); obst.add(bx + 1, bz, 0.9);
  }
  for (const [x, z] of [[-11, -15], [-9.6, -15.6], [11, -15], [18, 5], [-19, 6], [5, 20]]) barrel(city.x + x, city.z + z, R(0.85, 1.05));
  for (const [x, z, ry] of [[12.5, -15.6, 0.4], [-20, 16, 0.8], [29.5, 12.5, 0.2], [3, 21, 1.1]]) crate(city.x + x, city.z + z, ry);
  model('sack', city.x - 12.5, city.z - 13.5, 0.5, 10); model('sack', city.x + 4.2, city.z + 19.4, 2, 10); model('wheelbarrow', city.x + 13, city.z + 21, 0.7, 9, 1.2);
  model('bucket', city.x - 5.2, city.z - 19.5, 0, 9);
    return { lampGlow, lamps, gates };
  };
  const { lampGlow, lamps, gates } = FILES.m_town ? buildTown(W) : oldCity();

  // ----- стартовый лагерь --------------------------------------------------------------
  if (!FILES.m_camp) {                                     // без библиотеки лагеря (страница claude.ai) остаётся прежний маленький лагерь
    tent(CAMP.x - 5.5, CAMP.z - 3.5, 0.5); tent(CAMP.x + 5.5, CAMP.z - 2.5, -0.6);
    campfire(CAMP.x, CAMP.z, 'camp', 'Костёр в лагере');
    barrel(CAMP.x + 3, CAMP.z + 4.6); barrel(CAMP.x + 3.9, CAMP.z + 5.1, 0.85); crate(CAMP.x - 3.4, CAMP.z + 5, 0.4); crate(CAMP.x - 4.5, CAMP.z + 5.4, 1, 0.6);
    model('flag', CAMP.x - 9, CAMP.z + 2, 1.57, 11); model('weaponrack', CAMP.x + 7.5, CAMP.z + 3.4, -0.5, 8, 1.1);
  }

  // ----- ориентиры вдоль тропы ----------------------------------------------------------
  sign(FORK[0] + 5.5, FORK[1] - 3, -0.4, '← ГОРОД · ХУТОР →', 3);
  model('church', BELFRY.x, BELFRY.z, -1.2, 15, 7.5);                                                // колокольня среди посевов
  model('windmill', FARM.x + 8, FARM.z - 6, 0.6, 15, 6, 7.5);
  model('home_A', FARM.x - 6, FARM.z + 2, 2.2, 11, 4.8);
  barrel(FARM.x - 1, FARM.z + 8); model('wheelbarrow', FARM.x + 1, FARM.z + 4, 1.2, 9, 1.2);
  model('lumber', 9.5, 86, 0.3, 9, 2.4); model('stone', -9.5, 92, 1, 9, 2); model('flag', -8.5, 76, 0, 11); model('flag', 8.5, 76, 0, 11);
  model('wheelbarrow', 10, 100, 2, 9, 1.2);

  Object.assign(W, { lampGlow, lamps, gates });
}
