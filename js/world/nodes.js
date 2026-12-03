// Места для мастерств: брёвна, травы, рудные жилы, рыбные места
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import * as THREE from 'three';
import { zoneAt, PONDS, BROOK } from '../data.js';
import { R, PI, MAP_VIEW } from './paint.js';

export function buildNodes(W) {
  const { std, add, obst, scene, nodes, rng, blocked, inHill, inField, packNear } = W;

  // ----- Места для мастерств: брёвна, травы, рудные жилы, рыбные места -----
  {
    const logM = std({ color: 0x7a5a36 }), herbM = std({ color: 0x4fae5a, flatShading: true }), bloom = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x4fc8ff, emissiveIntensity: 1.6 });
    const oreM = std({ color: 0x4a4650, flatShading: true }), vein = new THREE.MeshStandardMaterial({ color: 0xffb04a, emissive: 0xff7a1a, emissiveIntensity: 1.8, flatShading: true });
    const bob = new THREE.MeshStandardMaterial({ color: 0xff4a3a, emissive: 0xff2a1a, emissiveIntensity: 0.8 }); bob.defines = { NO_TERRAIN: 1 };
    const ringM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }); ringM.defines = { NO_TERRAIN: 1 };
    const node = (type, x, z) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = R(0, 6);
      if (type === 'wood') { add(new THREE.CylinderGeometry(0.42, 0.48, 3.4, 8), logM, 0, 0.45, 0, g).rotation.z = PI / 2; add(new THREE.CylinderGeometry(0.5, 0.6, 0.7, 8), logM, 1.4, 0.35, 1.3, g); obst.add(x, z, 1.3); }
      else if (type === 'herb') { for (let q = 0; q < 4; q++) { const a = q * 1.6; add(new THREE.ConeGeometry(0.16, 0.9, 5), herbM, Math.cos(a) * 0.35, 0.45, Math.sin(a) * 0.35, g); add(new THREE.SphereGeometry(0.15, 6, 5), bloom, Math.cos(a) * 0.35, 0.95, Math.sin(a) * 0.35, g).castShadow = false; } }
      else if (type === 'mine') { add(new THREE.DodecahedronGeometry(1.25, 0), oreM, 0, 0.7, 0, g); for (const [vx, vy, vz] of [[0.7, 1.2, 0.3], [-0.5, 1.4, -0.4], [0.1, 1.0, 0.9]]) add(new THREE.OctahedronGeometry(0.32, 0), vein, vx, vy, vz, g).castShadow = false; obst.add(x, z, 1.3); }
      else { add(new THREE.SphereGeometry(0.22, 8, 6), bob, 0, -0.3, 0, g).castShadow = false; const rg = add(new THREE.RingGeometry(0.7, 0.9, 20), ringM, 0, -0.36, 0, g); rg.rotation.x = -PI / 2; rg.castShadow = false; }
      scene.add(g);
      nodes.push({ type, x, z, mesh: g, ready: true, t: 0 });
    };
    const ZN = { wood: ['s1', 'n1', 'n2', 'n3', 'e1', 'w1', 's2'], herb: ['s1', 's2', 'e1', 'w1', 'n1', 'n2'], mine: ['w2', 'w3', 'w4', 's3', 'e2', 's1'] };
    const made = { wood: 0, herb: 0, mine: 0 }, want = { wood: 70, herb: 90, mine: 70 };
    for (let i = 0; i < 60000; i++) {
      const type = ['wood', 'herb', 'mine'][i % 3]; if (made[type] >= want[type]) continue;
      const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1100, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1100, id = zoneAt(x, z);
      if (!ZN[type].includes(id) || blocked(x, z, 3) || inHill(x, z, 2) || inField(x, z) || packNear(x, z, 9) || (id === 's1' && type === 'mine' && rng() < 0.8)) continue;
      if (nodes.some((n) => Math.hypot(n.x - x, n.z - z) < 14)) continue;
      node(type, x, z); made[type]++;
    }
    for (const p of PONDS) for (const a of [0.6, 2.7, 4.6]) node('fish', p.x + Math.cos(a) * (p.r - 1.5), p.z + Math.sin(a) * (p.r - 1.5));
    for (const k of [1, 3, 5, 6]) { const [ax, az] = BROOK[k], [bx, bz] = BROOK[k + 1]; node('fish', (ax + bx) / 2, (az + bz) / 2); }
  }
}
