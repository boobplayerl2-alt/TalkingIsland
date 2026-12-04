// Большая земля: суша, море вокруг, дороги, гавань, заставы, логова боссов и растительность по районам.
// Часть сборки мира: вызывается из js/world.js после районов острова. Данные материка: js/mainland-data.js.
import * as THREE from 'three';
import { ZONES } from '../data.js';
import { MAIN, HARBOR, PIER, OUTPOSTS, M_LAIRS, onMainland, mainZoneAt } from '../mainland-data.js';
import { canvasTex, R, pick } from './paint.js';

// Дороги материка: главная с юга на север и по одной поперечной в каждом поясе
export const M_ROADS = [
  [[MAIN.x, PIER.z - 8], [MAIN.x + 6, MAIN.z + 470], [MAIN.x - 10, MAIN.z + 320], [MAIN.x + 12, MAIN.z + 205], [MAIN.x - 14, MAIN.z + 60], [MAIN.x + 8, MAIN.z - 100], [MAIN.x - 10, MAIN.z - 250], [MAIN.x + 10, MAIN.z - 420], [MAIN.x - 6, MAIN.z - 620]],
  [[MAIN.x - 470, MAIN.z + 420], [MAIN.x - 250, MAIN.z + 410], [MAIN.x + 6, MAIN.z + 420], [MAIN.x + 250, MAIN.z + 440], [M_LAIRS.orc_camp.x - 20, M_LAIRS.orc_camp.z + 6]],
  [[MAIN.x - 480, MAIN.z - 10], [MAIN.x - 230, MAIN.z + 10], [MAIN.x - 4, MAIN.z - 20], [MAIN.x + 230, MAIN.z - 10], [M_LAIRS.glacier.x - 20, M_LAIRS.glacier.z]],
  [[MAIN.x - 470, MAIN.z - 500], [MAIN.x - 220, MAIN.z - 480], [MAIN.x + 2, MAIN.z - 470], [MAIN.x + 220, MAIN.z - 500], [M_LAIRS.citadel.x - 22, M_LAIRS.citadel.z]],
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
  if (Math.hypot(x - HARBOR.x, z - HARBOR.z) < HARBOR.r + 20 + pad || z > PIER.z - 40) return false;
  if (OUTPOSTS.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 14 + pad)) return false;
  if (Object.values(M_LAIRS).some((l) => Math.hypot(x - l.x, z - l.z) < l.r + 8 + pad)) return false;
  return true;
}

export function buildMainland(W) {
  const { scene, std, add, obst, ref, rng, model, campfire, tent, crate, barrel, fence, lamp, sign, kprop, KK, part } = W;
  const X0 = MAIN.x - MAIN.hw - 60, Z0 = MAIN.z - MAIN.hh - 60, SW = (MAIN.hw + 60) * 2, SH = (MAIN.hh + 60) * 2;

  // ----- земля: цвета районов, песок у берега, снег на кряжах, пепел на севере, дороги -----
  const tex = canvasTex(1024, 1280, (x, w, h) => {
    const kx = w / SW, kz = h / SH, px = (v) => (v - X0) * kx, pz = (v) => (v - Z0) * kz;
    x.fillStyle = '#6a6a5a'; x.fillRect(0, 0, w, h);
    for (let wx = X0; wx < X0 + SW; wx += 9) for (let wz = Z0; wz < Z0 + SH; wz += 9) {
      if (!onMainland(wx, wz, -24)) continue;
      const sand = !onMainland(wx, wz, 26), id = mainZoneAt(wx, wz);
      x.globalAlpha = sand ? 0.9 : R(0.35, 0.6);
      x.fillStyle = sand ? (wz < MAIN.z - 240 ? '#7a7670' : wz < MAIN.z + 220 ? '#d8dee4' : '#d8c890') : ZONES[id].tint;
      x.beginPath(); x.arc(px(wx + R(-3, 3)), pz(wz + R(-3, 3)), R(6, 11) * kx, 0, 7); x.fill();
    }
    // пятна: снежные заносы, пепел, жухлая трава
    for (let i = 0; i < 2600; i++) {
      const wx = X0 + R(0, SW), wz = Z0 + R(0, SH); if (!onMainland(wx, wz, 30)) continue;
      const row = wz < MAIN.z - 240 ? 2 : wz < MAIN.z + 220 ? 1 : 0;
      x.globalAlpha = R(0.08, 0.22);
      x.fillStyle = row === 1 ? pick(['#f4f8fc', '#e4ecf4', '#b8c8d0']) : row === 2 ? pick(['#2a2624', '#5a524a', '#3a3a34']) : pick(['#b89a5a', '#8a7a4a', '#d8c08a']);
      x.beginPath(); x.ellipse(px(wx), pz(wz), R(4, 18) * kx, R(4, 14) * kz, R(0, 3), 0, 7); x.fill();
    }
    // дороги
    x.globalAlpha = 0.9; x.lineCap = x.lineJoin = 'round';
    for (const pts of M_ROADS) for (const [wd, c] of [[9, '#6a5a40'], [6, '#9a8660']]) {
      x.strokeStyle = c; x.lineWidth = wd * kx; x.beginPath();
      pts.forEach(([a, b], i) => (i ? x.lineTo(px(a), pz(b)) : x.moveTo(px(a), pz(b)))); x.stroke();
    }
    // гавань и заставы: утоптанная земля и мостовая
    x.globalAlpha = 0.95;
    for (const o of [HARBOR, ...OUTPOSTS]) { x.fillStyle = '#8a7a62'; x.beginPath(); x.arc(px(o.x), pz(o.z), o.r * kx, 0, 7); x.fill(); x.fillStyle = '#a09276'; x.beginPath(); x.arc(px(o.x), pz(o.z), o.r * 0.6 * kx, 0, 7); x.fill(); }
    x.globalAlpha = 1;
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), std({ map: tex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(X0 + SW / 2, 0.01, Z0 + SH / 2); ground.receiveShadow = true;
  scene.add(ground);
  // дно и море вокруг: та же вода, что у острова
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(SW + 1600, SH + 1600), std({ color: 0x2f4a3a, roughness: 1 }));
  bed.rotation.x = -Math.PI / 2; bed.position.set(MAIN.x, -3, MAIN.z); scene.add(bed);
  if (W.water) {
    const sea = new THREE.Shape(), E = 800;
    sea.moveTo(MAIN.x - MAIN.hw - E, MAIN.z - MAIN.hh - E); sea.lineTo(MAIN.x + MAIN.hw + E, MAIN.z - MAIN.hh - E); sea.lineTo(MAIN.x + MAIN.hw + E, MAIN.z + MAIN.hh + E); sea.lineTo(MAIN.x - MAIN.hw - E, MAIN.z + MAIN.hh + E); sea.closePath();
    // береговая линия: обходим край суши по лучам из центра
    const hole = new THREE.Path();
    for (let i = 0; i <= 260; i++) {
      const a = (i / 260) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      let r = 50; while (r < 1400 && onMainland(MAIN.x + dx * r, MAIN.z + dz * r, 4)) r += 4;
      const hx = MAIN.x + dx * r, hz = MAIN.z + dz * r;
      if (i === 0) hole.moveTo(hx, hz); else hole.lineTo(hx, hz);
    }
    sea.holes.push(hole);
    const water = new THREE.Mesh(new THREE.ShapeGeometry(sea), W.water.material);
    water.rotation.x = Math.PI / 2; water.position.y = 0.06; water.renderOrder = 5;
    scene.add(water);
  }
  // берег — невидимая стена: за край суши не выйти
  for (let i = 0; i < 420; i++) {
    const a = (i / 420) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    let r = 50; while (r < 1400 && onMainland(MAIN.x + dx * r, MAIN.z + dz * r, 14)) r += 3;
    obst.add(MAIN.x + dx * (r + 4), MAIN.z + dz * (r + 4), 6, true);
  }

  // ----- гавань -----
  const H = HARBOR;
  campfire(H.x, H.z, 'm_harbor', 'Костёр гавани');
  model('tavern', H.x - 30, H.z - 30, 0.6, 9, 5); model('home_A', H.x + 30, H.z - 32, -0.6, 9, 4.2); model('home_B', H.x - 40, H.z + 8, 1.5, 9, 4.2);
  model('blacksmith', H.x + 38, H.z + 4, -1.5, 9, 4.5); model('market', H.x + 26, H.z + 30, -2.4, 9, 4.5); model('tower', H.x - 26, H.z + 34, 2.4, 9, 4);
  model('well', H.x + 6, H.z - 14, 0.4, 7, 2.2); model('flag', H.x - 6, H.z + 42, 0, 11); model('flag', H.x + 6, H.z + 42, 0, 11);
  for (const [dx, dz] of [[-18, -22], [20, -22], [-26, 22], [24, 22], [0, -40]]) lamp(H.x + dx, H.z + dz);
  for (let i = 0; i < 5; i++) { barrel(H.x - 10 + i * 0.9, H.z + 46 + (i % 2)); crate(H.x + 9 + (i % 3) * 1.3, H.z + 47 + (i > 2 ? 1.3 : 0), R(0, 3), 0.8); }
  sign(H.x - 9, H.z - 52, 0, 'Гавань Предела'); sign(H.x + 9, H.z - 21.5, 0, 'Доска поручений', 3); obst.add(H.x + 9, H.z - 21.5, 0.6);
  // причал и корабль
  const plank = std({ color: 0x6a4a2a }), dark = std({ color: 0x3a2a1a }), sail = std({ color: 0xe8dcc0, side: THREE.DoubleSide });
  for (let z = H.z + 50; z < PIER.z + 30; z += 2.2) add(new THREE.BoxGeometry(7, 0.3, 2), plank, H.x, 0.35, z).receiveShadow = true;
  for (let z = H.z + 52; z < PIER.z + 30; z += 8) for (const sx of [-3.6, 3.6]) add(new THREE.CylinderGeometry(0.25, 0.25, 2.4, 6), dark, H.x + sx, 0.4, z);
  {
    const ship = new THREE.Group(); ship.position.set(H.x + 13, 0, PIER.z + 18);
    const hull = add(new THREE.BoxGeometry(8, 3, 24), dark, 0, 1.2, 0, ship); hull.scale.set(1, 1, 1);
    add(new THREE.ConeGeometry(4, 6, 4, 1), dark, 0, 1.2, -14.5, ship).rotation.set(-Math.PI / 2, Math.PI / 4, 0);
    add(new THREE.BoxGeometry(7.4, 0.3, 23), plank, 0, 2.8, 0, ship);
    add(new THREE.CylinderGeometry(0.3, 0.35, 18, 8), plank, 0, 11, -1, ship);
    const s = add(new THREE.PlaneGeometry(10, 9), sail, 0, 12, -0.6, ship); s.rotation.y = 0.15;
    scene.add(ship); obst.add(H.x + 13, PIER.z + 10, 5, true); obst.add(H.x + 13, PIER.z + 22, 5, true);
  }
  // ограда гавани с проходом на север
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2; if (Math.abs(Math.sin(a) + 1) < 0.35 || Math.abs(Math.sin(a) - 1) < 0.3) continue;      // проходы на север и к причалу
    fence(H.x + Math.cos(a) * (H.r + 2), H.z + Math.sin(a) * (H.r + 2), -a + Math.PI / 2, 2);
  }

  // ----- заставы -----
  for (const o of OUTPOSTS) {
    campfire(o.x, o.z, o.id, o.name);
    tent(o.x - 9, o.z - 6, 0.8); tent(o.x + 9, o.z - 5, -0.8);
    crate(o.x - 6, o.z + 8, 0.3); barrel(o.x + 6, o.z + 8); lamp(o.x - 4, o.z + 12); lamp(o.x + 4, o.z + 12);
    sign(o.x + 7, o.z + 14, 0, o.name);
  }

  // ----- логова -----
  { const l = M_LAIRS.orc_camp; for (let i = 0; i < 6; i++) { const a = i * 1.05; tent(l.x + Math.cos(a) * 20, l.z + Math.sin(a) * 20, a + Math.PI); } for (let i = 0; i < 8; i++) { const a = i * 0.8; barrel(l.x + Math.cos(a) * 26, l.z + Math.sin(a) * 26); } }
  { const l = M_LAIRS.glacier; for (let i = 0; i < 12; i++) { const a = i * 0.53, s = R(1.2, 2.2); ref('cliff-terrace', l.x + Math.cos(a) * 28, l.z + Math.sin(a) * 28, s, a, s * R(1.2, 2.4)); obst.add(l.x + Math.cos(a) * 28, l.z + Math.sin(a) * 28, s * 2.2); } }
  { const l = M_LAIRS.citadel; for (let i = 0; i < 10; i++) { const a = i * 0.63; ref('ruined-pillar', l.x + Math.cos(a) * 24, l.z + Math.sin(a) * 24, R(1.6, 2.4)); obst.add(l.x + Math.cos(a) * 24, l.z + Math.sin(a) * 24, 1.6); ref('low-stone-wall', l.x + Math.cos(a + 0.3) * 30, l.z + Math.sin(a + 0.3) * 30, 1.5, -a); } }

  // ----- растительность и камни по районам -----
  const Z = {
    m1: { trees: ['willow-green'], t: 0.03, bush: 0.3, plants: ['sedge', 'meadow-grass'], rock: 0.08, cliff: 0.02 },
    m2: { trees: ['rowan-copper', 'oak'], t: 0.05, bush: 0.2, plants: ['sedge'], rock: 0.12, cliff: 0.06, camp: 0.02 },
    m3: { trees: ['rowan-copper'], t: 0.04, bush: 0.16, plants: ['sedge'], rock: 0.12, cliff: 0.07, camp: 0.04 },
    m4: { trees: ['spruce', 'spruce', 'birch-gold'], t: 0.36, bush: 0.25, plants: ['fern', 'sedge'], rock: 0.06, cliff: 0.02 },
    m5: { trees: ['spruce'], t: 0.12, bush: 0.08, plants: ['sedge'], rock: 0.16, cliff: 0.1 },
    m6: { trees: ['spruce'], t: 0.05, bush: 0.04, plants: ['sedge'], rock: 0.2, cliff: 0.14 },
    m7: { trees: ['rowan-copper', 'oak', 'rowan-copper'], t: 0.3, bush: 0.18, plants: ['fern'], rock: 0.06, cliff: 0.02, ruin: 0.02 },
    m8: { trees: ['rowan-copper'], t: 0.06, bush: 0.1, plants: ['sedge'], rock: 0.1, cliff: 0.05, ruin: 0.06 },
    m9: { trees: ['spruce'], t: 0.04, bush: 0.06, plants: ['sedge'], rock: 0.12, cliff: 0.1, ruin: 0.05 },
  };
  const packNear = (x, z, r) => W.packs.some((p) => Math.abs(p.x - x) < r && Math.abs(p.z - z) < r);
  for (let i = 0; i < 22000; i++) {
    const x = MAIN.x + R(-MAIN.hw, MAIN.hw), z = MAIN.z + R(-MAIN.hh, MAIN.hh), c = Z[mainZoneAt(x, z)];
    if (!c || !mainFree(x, z, 2) || distToMRoads(x, z) < 7) continue;
    const r = rng(), busy = packNear(x, z, 7);
    if (r < c.t) { if (busy) continue; const s = R(1.6, 2.6); ref(pick(c.trees), x, z, s); obst.add(x, z, 0.5 * s); }
    else if (r < c.t + c.bush) ref(pick(c.plants), x, z, R(1.5, 2.6));
    else if (r < c.t + c.bush + c.rock) { const s = R(0.7, 1.9); ref('boulder-cluster', x, z, s); if (s > 1.1) obst.add(x, z, s); }
    else if (r < c.t + c.bush + c.rock + c.cliff) { if (busy || distToMRoads(x, z) < 14) continue; const s = R(0.9, 1.8); ref('cliff-terrace', x, z, s, R(0, 6), s * R(0.9, 2.2)); obst.add(x, z, s * 2.2); }
    else if (c.camp && r < c.t + c.bush + c.rock + c.cliff + c.camp) { if (busy || !mainFree(x, z, 8)) continue; tent(x, z, R(0, 6)); barrel(x + 3, z + 2); crate(x - 3, z + 2, R(0, 3)); }
    else if (c.ruin && r < c.t + c.bush + c.rock + c.cliff + c.ruin) { if (busy) continue; ref('ruined-pillar', x, z, R(1.3, 2)); ref('low-stone-wall', x + 4, z, 1.3, R(0, 6)); obst.add(x, z, 1.4); }
  }
  // фонари вдоль главной дороги
  { const pts = M_ROADS[0]; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], len = Math.hypot(bx - ax, bz - az); for (let d = 20; d < len; d += 60) { const t = d / len, x = ax + (bx - ax) * t + 7, z = az + (bz - az) * t; if (mainFree(x, z, -10)) lamp(x, z); } } }
  void KK; void kprop; void part;
}
