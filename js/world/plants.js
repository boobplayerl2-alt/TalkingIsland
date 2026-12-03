// Растительность: расстановка по участкам, холмы, скалы, сады, посевы, луга
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import * as THREE from 'three';
import { zoneAt, onIsland, distToBrook, HAMLETS, CAMPSITES, CIRCUS, STEADS, PONDS, distToRoads, CAMP, BELFRY, FARM, LAIRS, ZONES, TRAIL } from '../data.js';
import { canvasTex, paintBirch, MAP_VIEW, paintWheat, R } from './paint.js';

export function buildPlants(W) {
  const { std, rng, obst, city, packs, add, layer } = W;

  // ----- растительность: части собираются по участкам 220×220, чтобы невидимое не рисовалось -----
  const parts = new Map();
  const base = new THREE.Object3D(), local = new THREE.Object3D(), m4 = new THREE.Matrix4(), col = new THREE.Color();
  const leaf = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const trunkMat = std({ color: 0x4a3524 }), deadMat = std({ color: 0x3a332c }), birchMat = std({ map: canvasTex(128, 128, paintBirch, [2, 4]) });
  const wheatMat = std({ color: 0xd8b84a, flatShading: true });
  const G = {
    blob: [new THREE.IcosahedronGeometry(1, 1), leaf], tier: [new THREE.ConeGeometry(1, 1, 7), leaf], rock: [new THREE.DodecahedronGeometry(1, 0), rockMat],
    pineT: [new THREE.CylinderGeometry(0.15, 0.3, 3.4, 5), trunkMat], oakT: [new THREE.CylinderGeometry(0.28, 0.46, 2.8, 6), trunkMat],
    birchT: [new THREE.CylinderGeometry(0.09, 0.16, 5.6, 5), birchMat], deadT: [new THREE.CylinderGeometry(0.1, 0.34, 4.6, 5), deadMat],
    branch: [new THREE.CylinderGeometry(0.04, 0.1, 2.2, 4), deadMat], fruitT: [new THREE.CylinderGeometry(0.12, 0.18, 1.6, 5), trunkMat],
    wheat: [new THREE.ConeGeometry(0.28, 1.1, 4), wheatMat],
  };
  let chunk = '';
  const CH = 60;                                            // размер участка
  // Растения и камни из набора «Ивовая переправа»: здесь только записываем места, сами модели ставятся после загрузки файла
  const refs = new Map();
  const ref = (name, x, z, s, ry = rng() * 6.283, sy = s) => {
    const k = `${name}|${Math.floor(x / CH)},${Math.floor(z / CH)}`;
    if (!refs.has(k)) refs.set(k, { name, list: [] });
    local.position.set(x, 0, z); local.rotation.set(0, ry, 0); local.scale.set(s, sy, s); local.updateMatrix();
    refs.get(k).list.push(local.matrix.clone());
  };
  const put = (name, x, y, z, sx, sy, sz, color, rx = 0, rz = 0) => {
    local.position.set(x, y, z); local.scale.set(sx, sy, sz); local.rotation.set(rx, rng() * 6, rz); local.updateMatrix();
    const k = name + chunk;
    if (!parts.has(k)) parts.set(k, { name, list: [] });
    parts.get(k).list.push([m4.multiplyMatrices(base.matrix, local.matrix).clone(), color]);
  };
  const at = (x, z, s = 1, lean = 0.1) => {
    chunk = `|${Math.floor(x / CH)},${Math.floor(z / CH)}`;
    base.position.set(x, 0, z); base.rotation.set((rng() - 0.5) * lean, rng() * 6, (rng() - 0.5) * lean); base.scale.setScalar(s); base.updateMatrix();
  };
  const hsl = (h, s, l) => col.setHSL(h + rng() * 0.03, s, l + rng() * 0.07, THREE.SRGBColorSpace).clone();
  const meadow = (x, z) => ['s1', 's2', 'e1', 'w1', 'n1'].includes(zoneAt(x, z));
  const plant = {
    pine(x, z) { const s = 1.7 + rng() * 0.9; ref('spruce', x, z, s); obst.add(x, z, 0.5 * s); },
    birch(x, z) { const s = 1.8 + rng() * 0.8; ref(rng() < 0.75 ? 'birch-gold' : 'rowan-copper', x, z, s); obst.add(x, z, 0.3 * s); },
    oak(x, z) {
      const s = 1.7 + rng() * 0.8, r = rng();
      ref(meadow(x, z) && r < 0.3 ? 'willow-green' : meadow(x, z) && r < 0.42 ? 'willow-pink' : r > 0.9 ? 'rowan-copper' : 'oak', x, z, s); obst.add(x, z, 0.45 * s); },
    dead(x, z) { const s = 0.9 + rng() * 0.5; at(x, z, s, 0.25); put('deadT', 0, 2.3, 0, 1, 1, 1);
      put('branch', 0.5, 3.6, 0, 1, 1, 1, null, 0, -0.9); put('branch', -0.45, 4.2, 0.2, 0.8, 0.8, 0.8, null, 0.3, 0.8); obst.add(x, z, 0.45 * s); },
    fruit(x, z) { ref('willow-pink', x, z, 1.05 + rng() * 0.25); obst.add(x, z, 0.5); },
    bush(x, z) { const r = rng(); ref(r < 0.45 ? 'sedge' : r < 0.8 ? 'fern' : 'meadow-flowers', x, z, 1.6 + rng() * 1.2); },
    rock(x, z) { const s = 0.9 + rng() * 1.3; ref('boulder-cluster', x, z, s); obst.add(x, z, s * 1.05); },
    bigrock(x, z) { const s = 0.9 + rng() * 0.9; ref('cliff-terrace', x, z, s, rng() * 6.283, s * (1 + rng() * 0.9)); obst.add(x, z, s * 2.3); obst.add(x + 1.6 * s, z, s * 1.5); obst.add(x - 1.6 * s, z, s * 1.5); },
  };
  const blocked = (x, z, pad) =>
    !onIsland(x, z, 14) || Math.hypot(x, z) < city.r + 12 + pad || distToBrook(x, z) < 8 + pad ||
    HAMLETS.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 3 + pad) || CAMPSITES.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 2 + pad) || Math.hypot(x - CIRCUS.x, z - CIRCUS.z) < 36 + pad || STEADS.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 5 + pad) || PONDS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 2.5 + pad) || distToRoads(x, z) < 5 + pad ||
    Math.hypot(x - CAMP.x, z - CAMP.z) < 48 + pad || Math.hypot(x - BELFRY.x, z - BELFRY.z) < 12 || Math.hypot(x - FARM.x, z - FARM.z) < 20 ||
    Object.values(LAIRS).some((l) => Math.hypot(x - l.x, z - l.z) < l.r + 4);
  const packNear = (x, z, r) => packs.some((p) => Math.abs(p.x - x) < r && Math.abs(p.z - z) < r);

  // Холмы: приплюснутые купола с неровной поверхностью, верх травяной, склоны каменные
  const hills = [];
  const hillMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
  const HILLS = { w2: 44, s3: 22, e2: 14, n2: 12, w3: 14, w4: 10, s2: 8, w1: 6, n1: 5 };
  const hillTone = { w2: [0.52, 0.5, 0.36], s3: [0.46, 0.47, 0.42], e2: [0.47, 0.38, 0.26], n2: [0.2, 0.34, 0.16], w3: [0.42, 0.37, 0.3], w4: [0.52, 0.5, 0.46], s2: [0.45, 0.56, 0.26], w1: [0.46, 0.58, 0.26], n1: [0.4, 0.54, 0.26] };
  for (const [id, count] of Object.entries(HILLS)) {
    for (let t = 0, made = 0; t < 6000 && made < count; t++) {
      const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1150, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1150, r = 7 + rng() * 12;
      if (zoneAt(x, z) !== id || blocked(x, z, r + 2) || distToRoads(x, z) < r + 9 || packNear(x, z, r + 9) || hills.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + r + 5)) continue;
      made++;
      const h = r * (0.45 + rng() * 0.45), geo = new THREE.IcosahedronGeometry(1, 3), pos = geo.attributes.position, colors = [];
      const top = hillTone[id], seed = rng() * 100;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
        const n = 1 + 0.16 * Math.sin(px * 5.1 + seed) * Math.sin(pz * 4.3 + seed * 1.7) + 0.1 * Math.sin((px + pz) * 9.7 + seed);   // зависит только от точки, швов нет
        pos.setXYZ(i, px * n * r, Math.max(py, -0.3) * n * h, pz * n * r);
        const k = Math.max(0, Math.min(1, (py - 0.45) * 3)), sh = 0.85 + 0.3 * Math.sin(px * 13 + pz * 11 + seed);
        col.setRGB((0.8 + (Math.min(1, top[0] * 1.25) - 0.8) * k) * sh, (0.74 + (Math.min(1, top[1] * 1.25) - 0.74) * k) * sh, (0.7 + (top[2] * 1.1 - 0.7) * k) * sh, THREE.SRGBColorSpace);   // цвета заданы как на экране
        colors.push(col.r, col.g, col.b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      add(geo, hillMat, x, h * 0.18, z);
      obst.add(x, z, r * 0.86);
      hills.push({ x, z, r });
    }
  }
  const inHill = (x, z, pad) => hills.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + pad);
  // Скальные гряды: стены оврагов, утёсы и борта выработок
  const cragGeo = new THREE.CylinderGeometry(0.62, 1, 1, 6);
  G.crag = [cragGeo, rockMat];
  const RIDGES = { e2: [22, 0.25], s3: [16, 1.2], w3: [12, 0.9], w4: [12, 0.9], w2: [6, 1.2] };       // [число гряд, разброс направления]
  for (const [id, [count, spread]] of Object.entries(RIDGES)) {
    for (let t = 0, made = 0; t < 4000 && made < count; t++) {
      let x = MAP_VIEW.cx + (rng() * 2 - 1) * 1150, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1150;
      if (zoneAt(x, z) !== id || blocked(x, z, 6)) continue;
      made++;
      let dir = (id === 'e2' ? 0 : rng() * 6.283) + (rng() - 0.5) * spread;
      const len = 50 + rng() * 80;
      for (let d = 0; d < len; d += 4.4) {
        dir += (rng() - 0.5) * 0.3;
        x += Math.cos(dir) * 4.4; z += Math.sin(dir) * 4.4;
        if (zoneAt(x, z) !== id || blocked(x, z, 5) || distToRoads(x, z) < 11 || packNear(x, z, 7) || inHill(x, z, 2)) continue;
        const sc = 3 + rng() * 2.2, hh = 7 + rng() * 8;
        at(x, z, 1, 0.16);
        put('crag', 0, hh / 2 - 0.4, 0, sc, hh, sc, col.setHSL(id === 'e2' ? 0.06 : 0.05, id === 'e2' ? 0.26 : 0.14, 0.6 + rng() * 0.14, THREE.SRGBColorSpace).clone());
        obst.add(x, z, sc * 0.9);
      }
    }
  }

  for (let i = 0; i < 52000; i++) {
    const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1150, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1150;
    if (blocked(x, z, 0) || inHill(x, z, 0.5)) continue;
    const zone = ZONES[zoneAt(x, z)];
    if (!zone.veg || rng() > zone.veg.p * 0.5) continue;
    let total = 0; for (const k in zone.veg.mix) total += zone.veg.mix[k];
    let r = rng() * total, kind = 'bush';
    for (const k in zone.veg.mix) { r -= zone.veg.mix[k]; if (r <= 0) { kind = k; break; } }
    if (kind !== 'bush' && packNear(x, z, 5)) continue;
    plant[kind](x, z);
  }
  // сады: ровные ряды плодовых деревьев вдоль восточной дороги
  for (let gx = 95; gx < 320; gx += 9) for (const side of [-1, 1]) for (let row = 0; row < 6; row++) {
    const x = gx + (row % 2) * 4.5, z = side * (26 + row * 10) + Math.sin(gx / 40) * 6;
    if (zoneAt(x, z) === 'e1' && !blocked(x, z, 1) && Math.floor(gx / 54) % 2 === 0) plant.fruit(x, z);
  }
  // посевы вдоль тропы
  const wheatTex = canvasTex(256, 256, paintWheat, [5, 4]);
  const fields = [];
  for (let f = 0.1; f < 0.66; f += 0.075) {
    const p = TRAIL[Math.round((TRAIL.length - 1) * f)], side = fields.length % 2 ? 1 : -1;
    const fx = p[0] + side * 34, fz = p[1];
    if (Math.hypot(fx - BELFRY.x, fz - BELFRY.z) < 26) continue;
    if ([...CAMPSITES, ...STEADS, ...HAMLETS, { ...CIRCUS, r: 34 }].some((q) => Math.abs(fx - q.x) < 26 + q.r && Math.abs(fz - q.z) < 21 + q.r)) continue;      // посевы уступают место усадьбам и привалам
    fields.push({ x: fx, z: fz, w: 40, d: 30 });
    layer(new THREE.PlaneGeometry(40, 30), std({ map: wheatTex, roughness: 1 }), fx, fz, 0.03, 3);
    for (let i = 0; i < 260; i++) {
      const x = fx + R(-19.5, 19.5), z = fz + R(-14.5, 14.5);
      if (distToRoads(x, z) < 4) continue;
      at(x, z, 1, 0.2); put('wheat', 0, 0.55, 0, 1, R(0.8, 1.2), 1);
    }
  }
  // травяной покров лугов: пучки травы, цветы и папоротник
  for (let i = 0; i < 30000; i++) {
    const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1150, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1150;
    if (blocked(x, z, -3) || inHill(x, z, 0)) continue;
    const id = zoneAt(x, z), lush = ['s1', 's2', 'e1', 'w1', 'n1', 'n2'].includes(id);
    if (!lush && rng() < 0.75) continue;
    const r = rng();
    ref(r < 0.62 ? 'meadow-grass' : r < 0.85 ? 'meadow-flowers' : 'sedge', x, z, 1.3 + rng() * 1.1);
  }

  Object.assign(W, { parts, local, col, deadMat, G, CH, refs, ref, blocked, packNear, hills, inHill, fields });
}
