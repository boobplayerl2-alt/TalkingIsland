// Ивовая переправа: ручей, мост, вешки, руины и ивы
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import { CROSSING, BROOK, distToRoads, CAMP, distToBrook } from '../data.js';
import * as THREE from 'three';
import { R } from './paint.js';

export function buildCrossing(W) {
  const { ripple, water, scene, rng, ref, obst } = W;

  // ----- Ивовая переправа: ручей, мост, вешки, руины и ивы у стартового лагеря -----
  const cr = CROSSING, bridgeRy = Math.atan2(-cr.tz, cr.tx);
  const crossAt = (u, v) => [cr.x + cr.tx * u + cr.nx * v, cr.z + cr.tz * u + cr.nz * v];       // u: вдоль тропы, v: вдоль ручья
  const bcurve = new THREE.CatmullRomCurve3(BROOK.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.4);
  const streamTex = new THREE.TextureLoader().load('stream.png');
  streamTex.wrapS = streamTex.wrapT = THREE.RepeatWrapping; streamTex.colorSpace = THREE.SRGBColorSpace;
  {
    const n = 160, pts = bcurve.getSpacedPoints(n), pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, n)], o = pts[Math.max(i - 1, 0)], tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1, w = 5.2;
      pos.push(p.x - (tz / tl) * w, 0, p.z + (tx / tl) * w, p.x + (tz / tl) * w, 0, p.z - (tx / tl) * w);
      uv.push(0, i / 3, 1, i / 3);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    // вода ровная: рельеф к ней не применяется, она лежит ниже берегов
    const wm = new THREE.MeshStandardMaterial({ color: 0x4fc4c0, map: streamTex, roughness: 0.12, metalness: 0.3, normalMap: ripple, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    wm.defines = { NO_TERRAIN: 1 }; W.waterFx(wm, 0.35);
    const water = new THREE.Mesh(geo, wm);
    water.position.y = -0.4; water.receiveShadow = true; water.renderOrder = 4; water.frustumCulled = false;
    scene.add(water);
    // берега: осока, валуны, уступы и ивы вдоль всего ручья
    for (let i = 2; i < n - 1; i++) {
      const p = pts[i], q = pts[i + 1], tx = q.x - p.x, tz = q.z - p.z, tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
      const far = Math.hypot(p.x - cr.x, p.z - cr.z);
      for (const side of [-1, 1]) {
        if (far < 13) continue;                               // у моста берега оформлены отдельно
        if (rng() < 0.8) ref('sedge', p.x + nx * side * R(4.2, 6.5), p.z + nz * side * R(4.2, 6.5), R(1.3, 2.2));
        if (rng() < 0.22) ref('boulder-cluster', p.x + nx * side * R(2.5, 6), p.z + nz * side * R(2.5, 6), R(0.5, 1.3));
        if (rng() < 0.07) { const d = R(8, 11), s2 = R(0.8, 1.3), x = p.x + nx * side * d, z = p.z + nz * side * d; if (distToRoads(x, z) > 9) { ref('cliff-terrace', x, z, s2, Math.atan2(-tz, tx) + R(-0.4, 0.4), s2 * 0.7); obst.add(x, z, s2 * 2.2); } }
        if (rng() < 0.085) { const d = R(9, 16), s2 = R(1.9, 2.6), x = p.x + nx * side * d, z = p.z + nz * side * d; if (distToRoads(x, z) > 8 && Math.hypot(x - CAMP.x, z - CAMP.z) > 22) { ref(rng() < 0.6 ? 'willow-green' : 'willow-pink', x, z, s2); obst.add(x, z, 0.9); } }
      }
    }
  }
  {
    const S = cr.scale, set = (name, u, v, s, ry = bridgeRy, o = 0) => { const [x, z] = crossAt(u, v); ref(name, x, z, s, ry); if (o) obst.add(x, z, o); };
    for (const sd of [-1, 1]) {
      set('town-standard', sd * 9.6, -3.4, 1.7, bridgeRy + (sd > 0 ? 0 : Math.PI), 0.6);
      set('town-standard', sd * 9.6, 3.4, 1.7, bridgeRy + (sd > 0 ? 0 : Math.PI), 0.6);
      for (const u of [-5.5, -2.8, 0, 2.8, 5.5]) { const [x, z] = crossAt(u, sd * (0.92 * S + 0.5)); obst.add(x, z, 0.7); }      // перила: с моста в воду не шагнуть
    }
    set('wood-signpost', 15, -5.5, 1.6, bridgeRy + 0.6, 0.4);
    set('low-stone-wall', 17, 8.5, 1.5, bridgeRy + 0.5, 2.6); set('low-stone-wall', 23, 11.5, 1.3, bridgeRy + 0.9, 2.2); set('low-stone-wall', 28, 16, 1.1, bridgeRy + 1.2, 1.9);
    set('ruined-pillar', 20, 10.5, 1.6, bridgeRy, 0.9);
    set('low-stone-wall', -17, -9, 1.4, bridgeRy + 0.4, 2.4); set('low-stone-wall', -23, -11.5, 1.4, bridgeRy + 0.2, 2.4);
    set('ruined-gate', -27, -12.5, 1.9, bridgeRy + 0.3, 2.6);
    for (const [u, v, s, kind] of [[-12, 13, 2.4, 'willow-green'], [-20, 24, 2.0, 'willow-green'], [10, -15, 2.3, 'willow-pink'], [17, -27, 1.9, 'willow-pink'], [-9, -20, 2.1, 'willow-pink'], [12, 22, 2.2, 'willow-green'],
      [-26, 9, 2.0, 'oak'], [-34, 20, 1.8, 'oak'], [26, -9, 1.9, 'spruce'], [30, -16, 1.6, 'spruce'], [-30, -24, 1.9, 'spruce'], [24, 22, 1.5, 'birch-gold'], [-16, -30, 1.6, 'rowan-copper'], [33, 6, 1.5, 'rowan-copper']]) set(kind, u, v, s, rng() * 6.283, 0.9);
    for (const [u, v, s] of [[-11, 8, 1.3], [-13, 16, 1.0], [11, -9, 1.2], [12, -19, 0.9], [-12, -12, 1.0], [13, 12, 1.1]]) { set('cliff-terrace', u, v, s, bridgeRy + R(-0.5, 0.5)); const [x, z] = crossAt(u, v); obst.add(x, z, s * 2.2); }
    for (let i = 0; i < 26; i++) { const sd = rng() < 0.5 ? -1 : 1, v = sd * R(4, 22), u = (rng() < 0.5 ? -1 : 1) * R(6.5, 9.5); set(rng() < 0.6 ? 'boulder-cluster' : 'sedge', u, v, R(0.6, 1.3), rng() * 6.283); }
    for (let i = 0; i < 70; i++) { const u = R(-34, 34), v = R(-30, 30); const [x, z] = crossAt(u, v); if (distToRoads(x, z) < 6 || distToBrook(x, z) < 7) continue; ref(rng() < 0.5 ? 'meadow-flowers' : 'fern', x, z, R(1.4, 2.4)); }
  }
  // Сборка моделей набора. Мост стоит на своём месте без подъёма по рельефу: под ним земля уже поднята горбом.
  const cover = [], smokes = [];

  Object.assign(W, { cr, bridgeRy, streamTex, cover });
}
