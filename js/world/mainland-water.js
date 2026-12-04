// Вода Большой земли: река Студёная с мостом и четыре озера. Русла и чаши задаёт рельеф (js/terrain-mainland.js),
// здесь — сама вода, лёд, берега и мост. Вызывается из js/world/mainland.js после растительности.
// Устроено как на острове (js/world/ponds.js, js/world/crossing.js): вода ровная, лежит ниже берегов, рельеф её не сдвигает;
// реку можно перейти вброд, середина озёр закрыта препятствиями, по замёрзшему озеру ходят.
import * as THREE from 'three';
import { shoreDist } from '../mainland-data.js';
import { M_LAKES, M_RIVER, M_BRIDGE } from '../terrain-mainland.js';
import { FILES } from '../assets.js';
import { placeJobs } from './mainland-harbor.js';
import { PI } from './paint.js';

export function buildMainWater(W, flora, distToRoads) {
  const { scene, obst, ripple, waterFx, kprop, KK } = W;
  const { put, tree, boulder, R, rnd } = flora;
  const flat = (m) => { m.defines = { ...(m.defines || {}), NO_TERRAIN: 1 }; return m; };
  const LEVEL = -0.42;

  // ----- река: лента вдоль ломаной русла, от озера до моря -----
  if (ripple && waterFx) {
    const curve = new THREE.CatmullRomCurve3(M_RIVER.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.2);
    const n = 220, pts = curve.getSpacedPoints(n), pos = [], uv = [], idx = [], w = 5.4;
    for (let i = 0; i <= n; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, n)], o = pts[Math.max(i - 1, 0)], tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1;
      pos.push(p.x - (tz / tl) * w, 0, p.z + (tx / tl) * w, p.x + (tz / tl) * w, 0, p.z - (tx / tl) * w); uv.push(0, i / 3, 1, i / 3);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const wm = flat(new THREE.MeshStandardMaterial({ color: 0x4aa8b8, roughness: 0.12, metalness: 0.3, normalMap: ripple, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    waterFx(wm, 0.35);
    const water = new THREE.Mesh(geo, wm); water.position.y = LEVEL + 0.02; water.receiveShadow = true; water.renderOrder = 4; water.frustumCulled = false; scene.add(water);
    // берега: трава, кусты, валуны и редкие деревья; на севере, в мари, под снегом
    for (let i = 3; i < n - 2; i++) {
      const p = pts[i], q = pts[i + 1], tx = q.x - p.x, tz = q.z - p.z, tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
      const cold = i < n * 0.24, nearBridge = Math.hypot(p.x - M_BRIDGE.x, p.z - M_BRIDGE.z) < 16;
      for (const side of [-1, 1]) {
        if (nearBridge) continue;
        const r = rnd(), d = R(6.2, 9), x = p.x + nx * side * d, z = p.z + nz * side * d;
        if (shoreDist(x, z) < 14 || distToRoads(x, z) < 8) continue;
        if (r < 0.34) put(rnd() < 0.7 ? 'grass' : 'bush', cold ? 'snow' : 'plain', x, z, R(1.4, 2.4));
        else if (r < 0.42) boulder(cold ? 'snow' : 'plain', x, z, R(0.6, 1.3));
        else if (r < 0.46) tree(cold ? 'pine' : 'round', cold ? 'snow' : 'plain', p.x + nx * side * R(10, 14), p.z + nz * side * R(10, 14), 1.5, 2.2);
        else if (r < 0.52 && KK && !cold) kprop(`waterplant_${'ABC'[i % 3]}|flat`, p.x + nx * side * R(3.4, 4.8), p.z + nz * side * R(3.4, 4.8), i, 6 + (i % 3) * 1.5, LEVEL + 0.03);
      }
    }
  }

  // ----- мост: каменная арка набора на дороге Пограничья -----
  if (KK && FILES.m_harbor && M_BRIDGE) {
    const B = M_BRIDGE, S = 8;                                 // длина арки набора 1,92 → 15,4 шага, под неё поднят горб рельефа
    placeJobs(scene, [['building_bridge_A', B.x, B.z, PI / 2, S, 0]], [FILES.m_harbor]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) obst.add(B.x + sx * B.hl * 0.55, B.z + sz * (B.hw + 1.2), 1.4, true);      // перила: с моста в воду не сойти
  }

  // ----- озёра -----
  const pondMat = (color, opacity) => { const m = flat(new THREE.MeshStandardMaterial({ color, roughness: 0.1, metalness: 0.35, normalMap: ripple, normalScale: new THREE.Vector2(0.6, 0.6), transparent: true, opacity })); if (waterFx) waterFx(m, 0.5); return m; };
  const blue = pondMat(0x46b8c4, 0.88), black = pondMat(0x1c1a26, 0.94);
  const foamRing = flat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false }));
  const deep = (c) => flat(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.45, depthWrite: false }));
  const deepBlue = deep(0x1f6f86), deepBlack = deep(0x08060c);
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xbfe4f4, roughness: 0.18, metalness: 0.25, transparent: true, opacity: 0.93, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const crackMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  for (const l of M_LAKES) {
    if (l.frozen) {                                          // лёд лежит на земле вровень с берегом: рельеф под ним ровный
      const ice = new THREE.Mesh(new THREE.CircleGeometry(l.r + 1, 48, 0, PI * 2), iceMat); ice.rotation.x = -PI / 2; ice.position.set(l.x, 0.05, l.z); ice.receiveShadow = true; ice.renderOrder = 3; scene.add(ice);
      const cp = [];                                          // трещины: ломаные от середины к краям
      for (let k = 0; k < 9; k++) { let a = k * 0.7 + R(0, 0.4), x = l.x + R(-3, 3), z = l.z + R(-3, 3); for (let s = 0; s < 7; s++) { const nx = x + Math.cos(a) * R(2, 4.5), nz = z + Math.sin(a) * R(2, 4.5); if (Math.hypot(nx - l.x, nz - l.z) > l.r - 1) break; cp.push(x, 0.08, z, nx, 0.08, nz); x = nx; z = nz; a += R(-0.6, 0.6); } }
      const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
      scene.add(new THREE.LineSegments(cg, crackMat));
      for (let a = 0; a < PI * 2; a += 0.5) { if (rnd() < 0.7) boulder('ice', l.x + Math.cos(a) * (l.r + R(1.5, 5)), l.z + Math.sin(a) * (l.r + R(1.5, 5)), R(0.7, 1.5)); }
      continue;
    }
    const w = new THREE.Mesh(new THREE.CircleGeometry(l.r + 3, 40), l.dead ? black : blue);
    w.rotation.x = -PI / 2; w.position.set(l.x, LEVEL, l.z); w.receiveShadow = true; w.renderOrder = 4; scene.add(w);
    w.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (l.r / 9); });
    if (!l.dead) { const fr = new THREE.Mesh(new THREE.RingGeometry(l.r + 0.1, l.r + 1.3, 48), foamRing); fr.rotation.x = -PI / 2; fr.position.set(l.x, LEVEL + 0.02, l.z); fr.renderOrder = 5; scene.add(fr); }
    const dp = new THREE.Mesh(new THREE.CircleGeometry(l.r * 0.62, 32), l.dead ? deepBlack : deepBlue); dp.rotation.x = -PI / 2; dp.position.set(l.x, LEVEL + 0.01, l.z); dp.renderOrder = 5; scene.add(dp);
    for (let a = 0; a < 6.283; a += 1.15) obst.add(l.x + Math.cos(a) * l.r * 0.5, l.z + Math.sin(a) * l.r * 0.5, l.r * 0.42);
    obst.add(l.x, l.z, l.r * 0.5);
    const look = l.dead ? 'ash' : l.id === 'tarn' ? 'snow' : 'plain';
    if (KK && !l.dead && l.id !== 'tarn') for (let i = 0, n = Math.round(l.r * 0.9); i < n; i++) { const a = i * 2.399 + l.x, d = l.r * (0.5 + 0.47 * ((i * 0.618) % 1)); kprop(`waterplant_${'ABC'[i % 3]}|flat`, l.x + Math.cos(a) * d, l.z + Math.sin(a) * d, a * 3, 6 + (i % 4) * 1.4, LEVEL + 0.01); }
    for (let i = 0; i < l.r * 4; i++) {
      const a = rnd() * 6.283, d = l.r + R(-0.5, 4.5), x = l.x + Math.cos(a) * d, z = l.z + Math.sin(a) * d, r = rnd();
      if (r < 0.68) put(rnd() < 0.75 ? 'grass' : 'bush', look === 'plain' ? 'plain' : look, x, z, R(1.4, 2.4)); else if (r < 0.9) boulder(look, x, z, R(0.6, 1.3));
    }
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + R(0, 0.5), d = l.r + R(6, 11), x = l.x + Math.cos(a) * d, z = l.z + Math.sin(a) * d; if (distToRoads(x, z) < 9) continue; tree(l.dead ? 'bare' : l.id === 'tarn' ? 'pine' : 'round', l.dead ? 'char' : look, x, z, 1.6, 2.3); }
  }
}
