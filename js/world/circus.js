// Арена бродячего цирка
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import { CIRCUS } from '../data.js';
import * as THREE from 'three';
import { PI } from './paint.js';

export function buildCircus(W) {
  const { G, std, tp, layer, part, obst, sign, folk, tent, wagon, barrel, crate, lamp } = W;

  // ----- Арена бродячего цирка: полосатая ограда кольцом, вход со стороны тропы -----
  {
    const C = CIRCUS, RR = 25, N = 44;
    G.cred = [new THREE.BoxGeometry(1, 1, 1), std({ color: 0xc0392b })]; G.cwht = [new THREE.BoxGeometry(1, 1, 1), std({ color: 0xf2ead8 })]; G.cgold = [new THREE.ConeGeometry(0.5, 1, 6), std({ color: 0xe0b84a })];
    let bi = 0, bd = 1e9; tp.forEach((p, i) => { const d = Math.hypot(p[0] - C.x, p[1] - C.z); if (d < bd) { bd = d; bi = i; } });
    const gate = Math.atan2(tp[bi][1] - C.z, tp[bi][0] - C.x);
    layer(new THREE.CircleGeometry(RR + 1, 48), std({ color: 0xd8c08a, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), C.x, C.z, 0.05, 3);
    layer(new THREE.RingGeometry(8.6, 9.4, 40), std({ color: 0xc0392b, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), C.x, C.z, 0.07, 3);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.283, da = Math.atan2(Math.sin(a - gate), Math.cos(a - gate));
      const x = C.x + Math.cos(a) * RR, z = C.z + Math.sin(a) * RR;
      if (Math.abs(da) < 0.2) continue;                     // проход на арену
      part(i % 2 ? 'cred' : 'cwht', x, z, -a + PI / 2, 0, 1.7, 0, (6.283 * RR) / N + 0.1, 3.4, 0.3);
      if (i % 4 === 0 || Math.abs(da) < 0.36) { part('dbox', x, z, 0, 0, 2.6, 0, 0.3, 5.2, 0.3); part('cgold', x, z, 0, 0, 5.6, 0, 1, 1, 1); }
      obst.add(x, z, 2.1, true);
    }
    for (const a of [1.2, 2.6, 3.9, 5.2]) { const x = C.x + Math.cos(gate + a) * (RR - 3.4), z = C.z + Math.sin(gate + a) * (RR - 3.4), ry = -(gate + a) + PI / 2; part('box', x, z, ry, 0, 0.5, 0, 7, 1, 1.6); part('box', x, z, ry, 0, 1.3, 1.2, 7, 1, 1.4); obst.add(x, z, 2.6, true); }
    const ex = C.x + Math.cos(gate) * (RR + 7), ez = C.z + Math.sin(gate) * (RR + 7);
    sign(ex + Math.cos(gate + PI / 2) * 5, ez + Math.sin(gate + PI / 2) * 5, Math.atan2(Math.cos(gate), Math.sin(gate)), 'ЦИРК', 3.4);
    folk.push({ key: 'barker', x: ex - Math.cos(gate + PI / 2) * 4, z: ez - Math.sin(gate + PI / 2) * 4, ry: Math.atan2(Math.cos(gate), Math.sin(gate)), model: 'walker_b', kind: 'peasant', talk: true, name: 'Зазывала Фрол', title: 'Бродячий цирк' });
    for (const [a, d] of [[gate + 1.1, RR + 9], [gate - 1.2, RR + 9], [gate + 2.4, RR + 8]]) tent(C.x + Math.cos(a) * d, C.z + Math.sin(a) * d, a);
    wagon(C.x + Math.cos(gate + 0.55) * (RR + 10), C.z + Math.sin(gate + 0.55) * (RR + 10), gate); barrel(ex + 3, ez + 4); crate(ex - 6, ez - 3, 0.5);
    lamp(C.x + Math.cos(gate - 0.24) * (RR + 1.5), C.z + Math.sin(gate - 0.24) * (RR + 1.5)); lamp(C.x + Math.cos(gate + 0.24) * (RR + 1.5), C.z + Math.sin(gate + 0.24) * (RR + 1.5));
  }
}
