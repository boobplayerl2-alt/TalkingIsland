// Хутора: дома крестьян, огороды, стога, колодец
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import { HAMLETS } from '../data.js';
import * as THREE from 'three';
import { R, PI, pick } from './paint.js';

export function buildHamlets(W) {
  const { folk, rng, model, soil, scene, crops, ref, obst, add, hay, barrel, crate, cabbage, pumpkin, cropGeo, local } = W;
  const { KK, kprop, kbed, kcrop } = W;

  // ----- Хутора: дома крестьян, огороды за каменной оградой, стога, колодец -----
  HAMLETS.forEach((h, hi) => {
    folk.push({ x: h.x + 2, z: h.z + 6, ry: 0.3, model: ['walker_a', 'walker_b', 'walker_c'][hi % 3], kind: 'peasant', talk: true, scale: 0.95 });
    for (let k = 0; k < 2; k++) folk.push({ x: h.x + R(-8, 8), z: h.z + R(-8, 8), ry: R(0, 6), model: ['walker_b', 'walker_c', 'walker_a'][(hi + k) % 3], kind: 'peasant', wander: 12, scale: 0.9 });
    const a0 = rng() * 6.283, at2 = (a, d) => [h.x + Math.cos(a0 + a) * d, h.z + Math.sin(a0 + a) * d];
    const homes = [['home_A', 0, 14], ['home_B', 1.5, 15], ['home_A', 3.0, 14]].slice(0, 2 + (hi % 2));
    for (const [key, a, d] of homes) { const [x, z] = at2(a, d); model(key, x, z, Math.atan2(h.x - x, h.z - z), 8.2, 4.2); }
    { const [x, z] = at2(0.75, 4); model('well', x, z, a0, 6, 2); }
    // огород: две–три грядки за оградой
    const [gx, gz] = at2(4.45, 14), gry = -(a0 + 4.45) + PI / 2, gc = Math.cos(gry), gs = Math.sin(gry), W = 15, D = 11;
    const g2w = (u, v) => [gx + u * gc + v * gs, gz - u * gs + v * gc];
    if (KK) kbed(g2w, gry, W, D); else { const bed = new THREE.Mesh(new THREE.PlaneGeometry(W, D, 6, 4), soil); bed.rotation.set(-PI / 2, 0, gry); bed.position.set(gx, 0.06, gz); bed.receiveShadow = true; bed.renderOrder = 3; scene.add(bed); }
    for (let v = -D / 2 + 1.4; v < D / 2 - 0.5; v += 1.5) for (let u = -W / 2 + 1.2; u < W / 2 - 0.6; u += 1.25) { const [x, z] = g2w(u + R(-0.15, 0.15), v); if (KK) kcrop(x, z, Math.floor((v + D) / 3) % 2); else crops[Math.floor((v + D) / 3) % 2].push([x, z, R(0.8, 1.25)]); }
    for (const [u, v, ry, len] of [[-W / 2 - 0.6, -2.8, PI / 2, 1], [-W / 2 - 0.6, 2.8, PI / 2, 1], [W / 2 + 0.6, -2.8, PI / 2, 1], [W / 2 + 0.6, 2.8, PI / 2, 1], [-4.6, -D / 2 - 0.6, 0, 1], [0.6, -D / 2 - 0.6, 0, 1], [5.4, -D / 2 - 0.6, 0, 1], [-4.6, D / 2 + 0.6, 0, 1], [5.4, D / 2 + 0.6, 0, 1]]) {
      const [x, z] = g2w(u, v); if (KK) kprop('fence_stone_straight', x, z, gry + ry + PI / 2, 3.9 * len); else ref('low-stone-wall', x, z, 1.25 * len, gry + ry); obst.add(x, z, 2.2, true);
    }
    for (let k = 0; k < 3; k++) { const [x, z] = at2(5.55 + k * 0.22, 19 + (k % 2) * 4), s = R(1.3, 1.9); if (KK) kprop('haybale', x, z, s * 4, 1.3 * s); else add(new THREE.ConeGeometry(1.5 * s, 2.4 * s, 9), hay, x, 1.2 * s, z); obst.add(x, z, 1.4 * s); }
    { const [x, z] = at2(0.75, 9); barrel(x, z); const [x2, z2] = at2(0.95, 10); crate(x2, z2, rng() * 3); const [x3, z3] = at2(0.75, 23), s = R(1.9, 2.4); ref('oak', x3, z3, s); obst.add(x3, z3, 0.9); const [x4, z4] = at2(3.75, 22); ref('willow-pink', x4, z4, 1.3); obst.add(x4, z4, 0.6); }
    for (let k = 0; k < 14; k++) { const a = rng() * 6.283, d = R(17, 26), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; ref(pick(['meadow-flowers', 'fern', 'sedge']), x, z, R(1.5, 2.4)); }
  });
  [cabbage, pumpkin].forEach((mat, i) => {
    if (!crops[i].length) return;
    const im = new THREE.InstancedMesh(cropGeo, mat, crops[i].length);
    crops[i].forEach(([x, z, s], k) => { local.position.set(x, 0.28, z); local.rotation.set(0, rng() * 6, 0); local.scale.set(s, s * 0.85, s); local.updateMatrix(); im.setMatrixAt(k, local.matrix); });
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  });
}
