// Стартовые поля и живая полоса вдоль тропы: усадьбы, привалы, заборы, фонари, посадки
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import { zoneAt, TRAIL, distToRoads, CROSSING, STEADS, CAMPSITES } from '../data.js';
import * as THREE from 'three';
import { R, pick, canvasTex, PI } from './paint.js';

export function buildTrail(W) {
  const { fields, blocked, inHill, rng, packNear, ref, obst, std, G, wood, darkWood, lampGlow, CH, parts, lamps, scene, model, barrel, campfire, tent, crate } = W;
  const { KK, kprop } = W;

  // ----- Стартовые поля заполняем плотно: рощи, кусты, камни, скалы -----
  {
    const inField = (x, z) => fields.some((f) => Math.abs(x - f.x) < f.w / 2 + 3 && Math.abs(z - f.z) < f.d / 2 + 3);
    const ok = (x, z, pad) => zoneAt(x, z) === 's1' && !blocked(x, z, pad) && !inField(x, z) && !inHill(x, z, 1);
    const zs = TRAIL.map((p) => p[1]), z0 = Math.min(...zs) - 60, z1 = Math.max(...zs) + 120;
    for (let i = 0; i < 9000; i++) {
      const x = R(-420, 520), z = R(z0, z1);
      if (!ok(x, z, 2)) continue;
      const r = rng(), busy = packNear(x, z, 6);
      if (r < 0.1 && !busy) {                                // роща: несколько деревьев одного вида рядом
        const kind = pick(['oak', 'oak', 'willow-green', 'birch-gold', 'spruce', 'rowan-copper', 'willow-pink']), n = 3 + ((rng() * 5) | 0);
        for (let k = 0; k < n; k++) { const tx = x + R(-11, 11), tz = z + R(-11, 11), s = R(1.5, 2.5); if (!ok(tx, tz, 3) || packNear(tx, tz, 5)) continue; ref(kind, tx, tz, s); obst.add(tx, tz, 0.45 * s); }
        for (let k = 0; k < 6; k++) { const tx = x + R(-13, 13), tz = z + R(-13, 13); if (ok(tx, tz, 0)) ref(rng() < 0.6 ? 'fern' : 'meadow-flowers', tx, tz, R(1.5, 2.6)); }
      } else if (r < 0.2 && !busy) { const s = R(1.4, 2.3); ref(pick(['oak', 'birch-gold', 'spruce', 'rowan-copper', 'willow-green']), x, z, s); obst.add(x, z, 0.45 * s); }
      else if (r < 0.5) { for (let k = 0; k < 3; k++) ref(pick(['fern', 'sedge', 'fern', 'meadow-flowers']), x + R(-2.5, 2.5), z + R(-2.5, 2.5), R(1.6, 3)); }      // куртина кустов
      else if (r < 0.66) { const s = R(0.7, 1.9); ref('boulder-cluster', x, z, s); if (s > 1.1) obst.add(x, z, s); }
      else if (r < 0.71 && !busy && distToRoads(x, z) > 12) {  // скальный выход: уступы и валуны кучей
        const n = 2 + ((rng() * 3) | 0), a0 = rng() * 6.283;
        for (let k = 0; k < n; k++) { const tx = x + R(-7, 7), tz = z + R(-7, 7), s = R(0.9, 1.7); if (!ok(tx, tz, 3)) continue; ref('cliff-terrace', tx, tz, s, a0 + R(-0.5, 0.5), s * R(0.9, 1.9)); obst.add(tx, tz, s * 2.3); }
        for (let k = 0; k < 5; k++) ref('boulder-cluster', x + R(-10, 10), z + R(-10, 10), R(0.5, 1.2));
      } else ref(pick(['meadow-grass', 'meadow-flowers', 'meadow-grass', 'sedge']), x, z, R(1.4, 2.4));
    }
  }
  const soil = std({ map: canvasTex(128, 128, (x, S) => { x.fillStyle = '#6e5236'; x.fillRect(0, 0, S, S); x.strokeStyle = '#4e3824'; x.lineWidth = 5; for (let y = 6; y < S; y += 16) { x.beginPath(); x.moveTo(0, y); x.lineTo(S, y); x.stroke(); } }, [1, 3]), roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const hay = std({ color: 0xd9b84e, flatShading: true }), cabbage = std({ color: 0x6fae4a, flatShading: true }), pumpkin = std({ color: 0xe08a2a, flatShading: true });
  const cropGeo = new THREE.IcosahedronGeometry(0.34, 0), crops = [[], []];
  // ----- Живая полоса вдоль тропы от лагеря к городу -----
  const folk = [], nodes = [];

  // деталь с заданным поворотом: кладётся в общие части по участкам
  G.box = [new THREE.BoxGeometry(1, 1, 1), wood]; G.dbox = [new THREE.BoxGeometry(1, 1, 1), darkWood]; G.wheel = [new THREE.CylinderGeometry(0.62, 0.62, 0.14, 10), darkWood];
  G.glow = [new THREE.BoxGeometry(0.34, 0.5, 0.34), lampGlow]; G.hayc = [new THREE.ConeGeometry(1, 1, 8), hayMat()];
  function hayMat() { return std({ color: 0xd9b84e, flatShading: true }); }
  const E3 = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S3 = new THREE.Vector3();
  const part = (name, ox, oz, ry, lx, ly, lz, sx, sy, sz, rx = 0, rz = 0, ryl = 0) => {
    const c = Math.cos(ry), sn = Math.sin(ry), x = ox + lx * c + lz * sn, z = oz - lx * sn + lz * c;
    const k = `${name}|${Math.floor(x / CH)},${Math.floor(z / CH)}`;
    if (!parts.has(k)) parts.set(k, { name, list: [] });
    parts.get(k).list.push([new THREE.Matrix4().compose(V.set(x, ly, z), Q.setFromEuler(E3.set(rx, ry + ryl, rz, 'YXZ')), S3.set(sx, sy, sz)), null]);
  };
  const inField = (x, z) => fields.some((f) => Math.abs(x - f.x) < f.w / 2 + 2 && Math.abs(z - f.z) < f.d / 2 + 2);
  const clear = (x, z, pad) => zoneAt(x, z) === 's1' && !blocked(x, z, pad) && !inField(x, z) && Math.hypot(x - CROSSING.x, z - CROSSING.z) > 40;
  // Грядка из набора: земляные плитки под посадками и кустики рядами вместо нарисованных кочанов
  const kdeco = (g2w, gry, W, D) => {                      // огород: пугало посередине и тыквы по углам
    kprop('scarecrow', ...g2w(0.3, 0.2), gry + 0.4, 1.05, 0.05);
    kprop('pumpkin_orange', ...g2w(-W / 2 + 0.8, D / 2 - 0.7), gry, 0.85, 0.05); kprop('pumpkin_orange_small', ...g2w(-W / 2 + 1.7, D / 2 - 0.5), gry * 2, 0.85, 0.05); kprop('pumpkin_yellow', ...g2w(W / 2 - 0.9, -D / 2 + 0.7), gry * 3, 0.75, 0.05);
  };
  const kbed = (g2w, gry, W, D) => { kdeco(g2w, gry, W, D); const nU = Math.ceil(W / 4.4), nV = Math.ceil(D / 4.4), su = W / nU, sv = D / nV; for (let i = 0; i < nU; i++) for (let j = 0; j < nV; j++) { const [x, z] = g2w(-W / 2 + (i + 0.5) * su, -D / 2 + (j + 0.5) * sv); kprop('floor_dirt_large', x, z, gry + ((i + j) % 2) * PI, Math.max(su, sv) / 4 * 1.02, 0.02); } };
  const kcrop = (x, z, row) => kprop(row ? 'Bush_4_B' : 'Bush_2_B', x, z, x * 7 + z, row ? 0.34 : 0.3, 0.05);
  const fence = (x, z, ry, n) => {                         // деревянный забор: n пролётов по 2.6
    if (KK) { const c = Math.cos(ry), sn = Math.sin(ry); for (let i = 0; i < n; i++) { const d = i * 2.6 + 1.3; kprop('fence_wood_straight', x + d * c, z - d * sn, ry + PI / 2, 2.26); if (i % 2 === 0) obst.add(x + d * c, z - d * sn, 1.5); } return; }
    for (let i = 0; i <= n; i++) part('dbox', x, z, ry, i * 2.6, 0.65, 0, 0.2, 1.3, 0.2);
    for (let i = 0; i < n; i++) for (const y of [0.5, 1.0]) part('box', x, z, ry, i * 2.6 + 1.3, y, 0, 2.6, 0.12, 0.08);
    for (let i = 0; i < n; i += 2) { const c = Math.cos(ry), sn = Math.sin(ry); obst.add(x + (i * 2.6 + 1.3) * c, z - (i * 2.6 + 1.3) * sn, 1.5); }
  };
  const bench = (x, z, ry) => { if (KK) { kprop('bench', x, z, ry, 1.2); obst.add(x, z, 1.0); return; } part('box', x, z, ry, 0, 0.55, 0, 2.2, 0.12, 0.6); part('box', x, z, ry, 0, 1.0, -0.28, 2.2, 0.5, 0.1); for (const sx of [-0.9, 0.9]) part('dbox', x, z, ry, sx, 0.27, 0, 0.14, 0.55, 0.5); obst.add(x, z, 1.0); };
  const lamp = (x, z) => { if (KK) { kprop('post_lantern', x, z, x, 1.3); obst.add(x, z, 0.35); lamps.push({ x, z }); const sp = new THREE.Sprite(W.winGlow); sp.position.set(x, 4.1, z); sp.scale.setScalar(3.2); sp.renderOrder = 6; scene.add(sp); return; } part('dbox', x, z, 0, 0, 1.8, 0, 0.2, 3.6, 0.2); part('dbox', x, z, 0, 0, 3.95, 0, 0.5, 0.08, 0.5); part('glow', x, z, 0, 0, 3.62, 0, 1, 1, 1); obst.add(x, z, 0.35); lamps.push({ x, z }); };
  const wagon = (x, z, ry) => {                            // сломанная повозка: кузов набок, одно колесо отвалилось
    if (KK) { kprop((Math.round(x + z) & 1) ? 'wagon' : 'wagon_hay', x, z, ry + PI / 2, 1.0); obst.add(x, z, 2.1); return; }
    part('box', x, z, ry, 0, 0.95, 0, 3.4, 0.16, 1.8, 0, 0.22); part('box', x, z, ry, 0, 1.35, 0.86, 3.4, 0.7, 0.1, 0, 0.22); part('box', x, z, ry, 0, 1.35, -0.86, 3.4, 0.7, 0.1, 0, 0.22);
    part('dbox', x, z, ry, 2.6, 0.75, 0, 2.2, 0.1, 0.12, 0, 0.5);
    part('wheel', x, z, ry, 1.1, 0.95, 1.05, 1, 1, 1, PI / 2); part('wheel', x, z, ry, 1.1, 0.95, -1.05, 1, 1, 1, PI / 2); part('wheel', x, z, ry, -1.3, 0.62, 1.05, 1, 1, 1, PI / 2);
    part('wheel', x, z, ry, -2.4, 0.09, -2.2, 1, 1, 1);    // отвалившееся колесо лежит рядом
    part('box', x, z, ry, 1.8, 0.3, 2.3, 0.7, 0.6, 0.7, 0, 0, 0.5);
    obst.add(x, z, 2.1);
  };
  const garden = (gx, gz, gry, W, D) => {                  // грядки и деревянная ограда с проходом
    const c = Math.cos(gry), sn = Math.sin(gry), g2w = (u, v) => [gx + u * c + v * sn, gz - u * sn + v * c];
    if (KK) kbed(g2w, gry, W, D); else { const bed = new THREE.Mesh(new THREE.PlaneGeometry(W, D, 4, 3), soil); bed.rotation.set(-PI / 2, 0, gry); bed.position.set(gx, 0.06, gz); bed.receiveShadow = true; bed.renderOrder = 3; scene.add(bed); }
    for (let v = -D / 2 + 1.1; v < D / 2 - 0.4; v += 1.5) for (let u = -W / 2 + 1; u < W / 2 - 0.5; u += 1.25) { const [x, z] = g2w(u + R(-0.15, 0.15), v); if (KK) kcrop(x, z, Math.floor((v + D) / 3) % 2); else crops[Math.floor((v + D) / 3) % 2].push([x, z, R(0.8, 1.25)]); }
    const nW = Math.round((W + 1) / 2.6), nD = Math.round((D + 1) / 2.6);
    { const [x, z] = g2w(-nW * 1.3, -D / 2 - 0.5); fence(x, z, gry, nW); } { const [x, z] = g2w(-nW * 1.3, D / 2 + 0.5); fence(x, z, gry, Math.max(1, nW - 1)); }
    { const [x, z] = g2w(-W / 2 - 0.5, nD * 1.3); fence(x, z, gry + PI / 2, nD); } { const [x, z] = g2w(W / 2 + 0.5, nD * 1.3); fence(x, z, gry + PI / 2, nD); }
  };
  // длина тропы по точкам: шаги расставляем по расстоянию
  const tp = TRAIL, tAt = (i) => { const [ax, az] = tp[Math.max(0, i - 1)], [bx, bz] = tp[Math.min(tp.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1; return [(bx - ax) / l, (bz - az) / l]; };
  const sideP = (i, sd, off) => { const [tx, tz] = tAt(i); return [tp[i][0] - tz * sd * off, tp[i][1] + tx * sd * off, Math.atan2(-tz, tx)]; };
  // 1. Усадьбы: дом лицом к тропе, огород, забор, стог, крестьяне
  STEADS.forEach((h, k) => {
    let bi = 0, bd = 1e9; tp.forEach((p, i) => { const d = Math.hypot(p[0] - h.x, p[1] - h.z); if (d < bd) { bd = d; bi = i; } });
    const toRoad = Math.atan2(tp[bi][0] - h.x, tp[bi][1] - h.z), [tx, tz] = tAt(bi), along = Math.atan2(-tz, tx);
    model(k % 2 ? 'home_A' : 'home_B', h.x, h.z, toRoad, 7.4, 4.0);
    const sd = k % 2 ? 1 : -1, gx = h.x + tx * sd * 13, gz = h.z + tz * sd * 13;
    if (clear(gx, gz, -6) || true) garden(gx, gz, along, 10, 7.5);
    const hx = h.x - tx * sd * 9, hz = h.z - tz * sd * 9, s = R(1.2, 1.7);
    if (KK) { kprop('haybale', hx, hz, s * 4, 1.25 * s); kprop('haybale', hx + 1.2, hz + 1.9, s * 4 + 1.3, 1.1 * s); } else part('hayc', hx, hz, 0, 0, 1.2 * s, 0, 1.5 * s, 2.4 * s, 1.5 * s);
    obst.add(hx, hz, 1.4 * s);
    barrel(h.x + Math.sin(toRoad) * 5 + tx * 2.5, h.z + Math.cos(toRoad) * 5 + tz * 2.5);
    if (k % 3 === 0) bench(h.x + Math.sin(toRoad) * 6 - tx * 3, h.z + Math.cos(toRoad) * 6 - tz * 3, toRoad + PI);
    folk.push({ key: `stead${k}`, x: h.x + Math.sin(toRoad) * 6.5, z: h.z + Math.cos(toRoad) * 6.5, ry: toRoad, model: ['walker_a', 'walker_b', 'walker_c'][k % 3], kind: 'peasant', talk: true, scale: 0.95 });
    if (k % 2 === 0) folk.push({ x: gx + R(-3, 3), z: gz + R(-2, 2), ry: R(0, 6), model: ['walker_b', 'walker_c', 'walker_a'][k % 3], kind: 'peasant', wander: 7, scale: 0.9 });
  });
  // 2. Привалы воинов: костёр, палатки, воины сидят у огня
  CAMPSITES.forEach((c, k) => {
    campfire(c.x, c.z, `halt${k}`, k ? 'Костёр на дальнем привале' : 'Костёр на привале');
    tent(c.x - 7, c.z - 5, 0.5); tent(c.x + 7, c.z - 4.5, -0.6); tent(c.x - 1, c.z - 9.5, 0.05);
    model('flag', c.x - 10, c.z + 2, 1.57, 9); model('weaponrack', c.x + 8, c.z + 3.5, -0.5, 8, 1.1);
    barrel(c.x + 4.5, c.z + 6); crate(c.x + 5.8, c.z + 6.6, 0.4); crate(c.x - 5, c.z + 6.5, 1, 0.6);
    for (const [a, m, talk] of [[0.5, 'soldier_sit', true], [2.2, 'soldier_sit2', false], [3.9, 'soldier_sit', false], [5.4, 'soldier_sit2', false]]) {
      const x = c.x + Math.cos(a) * 3.6, z = c.z + Math.sin(a) * 3.6;
      folk.push({ key: talk ? `halt${k}` : undefined, x, z, ry: Math.atan2(c.x - x, c.z - z), model: m, kind: 'soldier', talk, sit: true });
    }
    folk.push({ x: c.x + 10, z: c.z + 8, ry: 0.8, model: 'npc_knight', kind: 'soldier', wander: 0, talk: false });
  });
  // 3. Вдоль всей тропы: фонари, скамьи, заборы, повозки, палатки путников, камни
  let acc = 0, slot = 0;
  for (let i = 6; i < tp.length - 6; i++) {
    acc += Math.hypot(tp[i][0] - tp[i - 1][0], tp[i][1] - tp[i - 1][1]);
    if (acc < 13) continue;
    acc = 0; slot++;
    const sd = slot % 2 ? 1 : -1;
    if (slot % 4 === 0) { const [x, z] = sideP(i, sd, 6.6); if (clear(x, z, -4.5)) lamp(x, z); }
    const kind = ['fence', 'rocks', 'bench', 'tent', 'fence', 'wagon', 'rocks', 'fence', 'stump', 'tent'][slot % 10];
    const [x, z, ry] = sideP(i, -sd, kind === 'fence' ? 8.5 : R(10, 15));
    if (!clear(x, z, -2) || packNear(x, z, 9)) continue;
    if (kind === 'fence') fence(x, z, ry + R(-0.06, 0.06), 3 + ((rng() * 4) | 0));
    else if (kind === 'bench') { bench(x, z, ry + (sd > 0 ? 0 : PI)); const [lx, lz] = sideP(i + 1, -sd, 9.5); if (clear(lx, lz, -3)) lamp(lx, lz); }
    else if (kind === 'wagon') { wagon(x, z, ry + R(-0.5, 0.5)); crate(x + R(-3, 3), z + R(2.5, 3.5), rng() * 3); barrel(x + R(-3, 3), z - R(2.6, 3.4), 0.9); }
    else if (kind === 'tent') { tent(x, z, ry + R(-0.4, 0.4)); const [fx, fz] = sideP(i, -sd, 10 + 5); for (let q = 0; q < 6; q++) { const a = (q / 6) * 6.283; part('dbox', fx + Math.cos(a) * 0.6, fz + Math.sin(a) * 0.6, a, 0, 0.14, 0, 0.3, 0.28, 0.3); } crate(x + 3.2, z + 1.5, rng() * 3, 0.6); folk.push({ x: x + 2.6 * Math.cos(ry), z: z - 2.6 * Math.sin(ry) + 2.4, ry: R(0, 6), model: ['walker_c', 'walker_a'][slot % 2], kind: 'peasant', wander: 5, scale: 0.92 }); }
    else if (kind === 'stump') { for (let q = 0; q < 3; q++) part('dbox', x + R(-2, 2), z + R(-2, 2), R(0, 6), 0, 0.3, 0, 0.9, 0.6, 0.9); part('box', x, z, ry + 0.4, 0, 0.3, 2.4, 3.6, 0.45, 0.45); obst.add(x, z, 1.6); }
    else { for (let q = 0; q < 4; q++) ref('boulder-cluster', x + R(-3.5, 3.5), z + R(-3.5, 3.5), R(0.6, 1.5)); obst.add(x, z, 1.6); }
  }
  // 4. Плотная посадка в полосе: деревья и кусты по обе стороны
  for (let i = 3; i < tp.length - 3; i++) for (const sd of [-1, 1]) {
    for (let q = 0; q < 5; q++) {
      const [x, z] = sideP(i, sd, R(8.5, 80)); const tx = x + R(-3, 3), tz = z + R(-3, 3);
      if (!clear(tx, tz, 2.5) || packNear(tx, tz, 5) || inHill(tx, tz, 1)) continue;
      const s = R(1.5, 2.5); ref(pick(['oak', 'oak', 'birch-gold', 'spruce', 'willow-green', 'rowan-copper', 'willow-pink', 'oak']), tx, tz, s); obst.add(tx, tz, 0.45 * s);
    }
    for (let q = 0; q < 8; q++) {
      const [x, z] = sideP(i, sd, R(6.5, 70)); const tx = x + R(-3, 3), tz = z + R(-3, 3);
      if (!clear(tx, tz, 0) || inHill(tx, tz, 0)) continue;
      ref(pick(['fern', 'sedge', 'meadow-flowers', 'fern', 'meadow-grass']), tx, tz, R(1.5, 2.9));
    }
  }

  Object.assign(W, { soil, hay, cabbage, pumpkin, cropGeo, crops, folk, nodes, S3, part, inField, fence, bench, lamp, wagon, garden, tp, kbed, kcrop });
}
