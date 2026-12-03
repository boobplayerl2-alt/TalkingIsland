// Озёра: вода, камыш и камни по берегу, ивы
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import * as THREE from 'three';
import { PONDS, distToRoads } from '../data.js';
import { PI, R } from './paint.js';

export function buildPonds(W) {
  const { ripple, scene, obst, rng, ref, KK, kprop, waterFx } = W;

  // ----- Озёра: вода, камыш и камни по берегу, ивы -----
  const pondMat = new THREE.MeshStandardMaterial({ color: 0x46b8c4, roughness: 0.1, metalness: 0.35, normalMap: ripple, normalScale: new THREE.Vector2(0.6, 0.6), transparent: true, opacity: 0.88 });
  const foamRing = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false }); foamRing.defines = { NO_TERRAIN: 1 };
  const deepMat = new THREE.MeshBasicMaterial({ color: 0x1f6f86, transparent: true, opacity: 0.45, depthWrite: false }); deepMat.defines = { NO_TERRAIN: 1 };
  pondMat.defines = { NO_TERRAIN: 1 }; waterFx(pondMat, 0.5);
  for (const p of PONDS) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(p.r + 3, 40), pondMat);
    w.rotation.x = -PI / 2; w.position.set(p.x, -0.42, p.z); w.receiveShadow = true; w.renderOrder = 4;
    scene.add(w);
    w.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (p.r / 9); });      // рябь одного масштаба на озёрах разного размера
    const fr = new THREE.Mesh(new THREE.RingGeometry(p.r + 0.1, p.r + 1.3, 48), foamRing); fr.rotation.x = -PI / 2; fr.position.set(p.x, -0.4, p.z); fr.renderOrder = 5; scene.add(fr);      // пена у берега
    const dp = new THREE.Mesh(new THREE.CircleGeometry(p.r * 0.62, 32), deepMat); dp.rotation.x = -PI / 2; dp.position.set(p.x, -0.41, p.z); dp.renderOrder = 5; scene.add(dp);      // тёмная глубина в середине
    for (let a = 0; a < 6.283; a += 1.15) obst.add(p.x + Math.cos(a) * p.r * 0.5, p.z + Math.sin(a) * p.r * 0.5, p.r * 0.42);
    obst.add(p.x, p.z, p.r * 0.5);
    if (KK) for (let i = 0, n = Math.round(p.r * 0.9); i < n; i++) {      // кувшинки и водяные травы на воде, гуще к берегу; места считаются от номера, общая случайность не тратится
      const a = i * 2.399 + p.x, d = p.r * (0.5 + 0.47 * ((i * 0.618) % 1));
      kprop(`waterplant_${'ABC'[i % 3]}|flat`, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, a * 3, 6 + (i % 4) * 1.4, -0.41);
    }
    for (let i = 0; i < p.r * 5; i++) {
      const a = rng() * 6.283, d = p.r + R(-1.5, 3.5), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, r = rng();
      ref(r < 0.7 ? 'sedge' : r < 0.9 ? 'boulder-cluster' : 'fern', x, z, r < 0.7 ? R(1.5, 2.6) : R(0.6, 1.4));
    }
    for (let i = 0; i < 4; i++) { const a = rng() * 6.283, d = p.r + R(5, 10), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, s = R(1.9, 2.6); if (distToRoads(x, z) < 8) continue; ref(i % 2 ? 'willow-green' : 'willow-pink', x, z, s); obst.add(x, z, 0.9); }
    { const a = rng() * 6.283, x = p.x + Math.cos(a) * (p.r + 6), z = p.z + Math.sin(a) * (p.r + 6), s = R(1, 1.5); ref('cliff-terrace', x, z, s, a + PI / 2, s); obst.add(x, z, s * 2.2); }
  }
}
