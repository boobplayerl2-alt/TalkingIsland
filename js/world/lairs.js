// Логова боссов
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import * as THREE from 'three';
import { LAIRS } from '../data.js';
import { PI, canvasTex, paintWeb } from './paint.js';

export function buildLairs(W) {
  const { rng, add, std, obst, wood, darkWood, scene, crate, barrel, sign, deadMat, model } = W;

  // ----- логова боссов -------------------------------------------------------------------
  const ringOfRocks = (l, gaps, step = 0.14) => {
    for (let a = 0; a < PI * 2; a += step) {
      if (gaps.some((g) => Math.abs(((a - g + PI * 3) % (PI * 2)) - PI) < 0.22)) continue;
      const s = 2.2 + rng() * 1.6, x = l.x + Math.cos(a) * (l.r + 3), z = l.z + Math.sin(a) * (l.r + 3);
      const m = add(new THREE.DodecahedronGeometry(s, 0), std({ color: 0x77736a, flatShading: true }), x, s * 0.45, z); m.rotation.set(rng() * 3, rng() * 3, 0); m.scale.y = 0.8 + rng() * 0.5;
      obst.add(x, z, s);
    }
  };
  {                                                          // стоянка гремлинов: сломанные повозки
    const l = LAIRS.gremlin;
    ringOfRocks(l, [PI, PI / 2]);
    const cart = (x, z, ry, tilt) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.set(tilt, ry, tilt * 0.6);
      add(new THREE.BoxGeometry(2.2, 0.2, 3.6), wood, 0, 0.9, 0, g);
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.12, 0.7, 3.6), darkWood, s * 1.05, 1.3, 0, g);
      for (const [wx, wz] of [[-1.25, -1.1], [1.25, -1.1], [-1.25, 1.1]]) add(new THREE.TorusGeometry(0.62, 0.09, 5, 12), darkWood, wx, 0.62, wz, g).rotation.y = PI / 2;
      const loose = add(new THREE.TorusGeometry(0.62, 0.09, 5, 12), darkWood, 2.6, 0.12, 1.6, g); loose.rotation.x = PI / 2;
      add(new THREE.CylinderGeometry(0.06, 0.06, 3, 5), wood, 0, 0.8, 3, g).rotation.x = PI / 2 - 0.2;
      scene.add(g); obst.add(x, z, 2.2);
    };
    cart(l.x - 13, l.z - 12, 0.4, 0.22); cart(l.x + 15, l.z - 6, 2.1, -0.18); cart(l.x + 4, l.z + 17, 1.2, 0.3); cart(l.x - 16, l.z + 11, -0.7, -0.26);
    for (const [x, z] of [[-9, -15], [18, -2], [9, 18], [-19, 7], [0, -19]]) { crate(l.x + x, l.z + z, rng() * 3, 0.9); barrel(l.x + x + 1.4, l.z + z + 0.6, 0.9); }
    sign(l.x - 34, l.z + 6, -PI / 2, 'ЛОГОВО · УР. 6', 3);
  }
  const webTex = canvasTex(256, 256, paintWeb);
  const passages = [];
  {                                                          // паутинная поляна: коконы на деревьях
    const l = LAIRS.spider, gaps = [PI / 2, 0.15, PI - 0.15, -PI / 2 + 0.6];
    const silk = std({ color: 0xe8e6de, roughness: 0.8 });
    const webMat = new THREE.MeshBasicMaterial({ map: webTex, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });
    for (let a = 0, i = 0; a < PI * 2; a += 0.12, i++) {
      if (gaps.some((g) => Math.abs(((a - g + PI * 3) % (PI * 2)) - PI) < 0.2)) continue;
      const x = l.x + Math.cos(a) * (l.r + 2 + rng() * 2), z = l.z + Math.sin(a) * (l.r + 2 + rng() * 2);
      const h = 5 + rng() * 2.5, t = add(new THREE.CylinderGeometry(0.16, 0.5, h, 5), deadMat, x, h / 2, z); t.rotation.z = (rng() - 0.5) * 0.25;
      obst.add(x, z, 1.9);
      if (i % 2 === 0) { const c = add(new THREE.CapsuleGeometry(0.42, 0.9, 4, 8), silk, x - Math.cos(a) * 1.1, 2.6 + rng(), z - Math.sin(a) * 1.1); c.rotation.z = (rng() - 0.5) * 0.4; }
      if (i % 3 === 0) { const w = add(new THREE.PlaneGeometry(4.2, 4.2), webMat, x - Math.cos(a) * 0.6, 3, z - Math.sin(a) * 0.6); w.rotation.y = -a; w.castShadow = false; w.renderOrder = 6; }
    }
    for (let i = 0; i < 9; i++) { const a = rng() * 6, r = 8 + rng() * 18; add(new THREE.CapsuleGeometry(0.45, 0.8, 4, 8), silk, l.x + Math.cos(a) * r, 0.4, l.z + Math.sin(a) * r).rotation.z = PI / 2; }
    for (const g of gaps) passages.push({ x: l.x + Math.cos(g) * (l.r + 2), z: l.z + Math.sin(g) * (l.r + 2), a: g });
    sign(l.x + 6, l.z + l.r + 12, PI, 'ЛОГОВО · УР. 8', 3);
  }
  {                                                          // дно карьера: каменные уступы
    const l = LAIRS.gnome, rockS = std({ color: 0x8c877c, flatShading: true });
    for (const [rad, h] of [[l.r + 4, 2.4], [l.r + 9, 5], [l.r + 14, 8]]) for (let a = 0.5; a < PI * 2 - 0.5; a += 7 / rad) {
      const x = l.x + Math.cos(a) * rad, z = l.z + Math.sin(a) * rad;
      const b = add(new THREE.BoxGeometry(7.6, h, 6.2), rockS, x, h / 2, z); b.rotation.y = -a + (rng() - 0.5) * 0.15;
      if (rad === l.r + 4) obst.add(x, z, 3.6);
    }
    model('mine', l.x - l.r + 4, l.z, PI / 2, 13, 8);
    model('stone', l.x + 6, l.z - 20, 1, 12, 2.6); model('stone', l.x - 8, l.z + 21, 2, 12, 2.6); model('wheelbarrow', l.x + 12, l.z + 16, 0.5, 9, 1.2);
    barrel(l.x + 18, l.z - 12); crate(l.x - 4, l.z - 23, 0.6, 1);
    sign(l.x + l.r + 12, l.z + 7, PI / 2, 'ЛОГОВО · УР. 10', 3);
  }
  for (const [x, z, ry] of [[-640, 40, 0.5], [-700, -60, 2.2], [-610, -80, 1.2]]) model('mine', x, z, ry, 12, 7.5);     // входы старых выработок
  model('wheelbarrow', -630, 52, 1, 9, 1.2); model('stone', -690, -48, 0, 11, 2.4);

  Object.assign(W, { webTex, passages });
}
