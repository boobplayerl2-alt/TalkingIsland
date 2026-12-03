// Остальные зоны острова: у каждой свой набор
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import * as THREE from 'three';
import { zoneAt, distToRoads, ROADS } from '../data.js';
import { R, MAP_VIEW, pick, PI } from './paint.js';

export function buildZones(W) {
  const { G, std, stone, blocked, inField, inHill, part, obst, ref, tent, crate, barrel, fence, bench, garden, wagon, lamp, rng, packNear } = W;

  // ----- Остальные зоны острова: у каждой свой набор -----
  {
    G.cocoon = [new THREE.SphereGeometry(1, 8, 6), std({ color: 0xe8e6dc, roughness: 1 })]; G.sbox = [new THREE.BoxGeometry(1, 1, 1), stone]; G.hut = [new THREE.ConeGeometry(1, 1, 7), std({ color: 0x6a4a2c, flatShading: true })];
    const ok2 = (x, z, pad) => !blocked(x, z, pad) && !inField(x, z) && !inHill(x, z, 1);
    const hayAt = (x, z) => { const s = R(1.2, 1.8); if (W.KK) { W.kprop('haybale', x, z, s * 4, 1.25 * s); obst.add(x, z, 1.4 * s); return; } part('hayc', x, z, 0, 0, 1.2 * s, 0, 1.5 * s, 2.4 * s, 1.5 * s); obst.add(x, z, 1.4 * s); };
    const stumps = (x, z) => { for (let q = 0; q < 3; q++) part('dbox', x + R(-2, 2), z + R(-2, 2), R(0, 6), 0, 0.3, 0, 0.9, 0.6, 0.9); part('box', x, z, R(0, 6), 0, 0.3, 2.4, 3.6, 0.45, 0.45); obst.add(x, z, 1.6); };
    const blocks = (x, z) => { for (let q = 0; q < 4; q++) { const s = R(0.9, 1.7); part('sbox', x + R(-3, 3), z + R(-3, 3), R(0, 6), 0, s * 0.4, 0, s * 1.4, s * 0.8, s); } obst.add(x, z, 2.4); };
    const hut = (x, z) => { const s = R(2.2, 3); part('hut', x, z, R(0, 6), 0, s * 0.8, 0, s, s * 1.6, s); for (let q = 0; q < 3; q++) part('dbox', x + R(-s, s) * 1.2, z + R(-s, s) * 1.2, R(0, 6), 0, 0.9, 0, 0.14, 1.8, 0.14, R(-0.3, 0.3), R(-0.3, 0.3)); obst.add(x, z, s * 0.9); };
    const cocoons = (x, z) => { for (let q = 0; q < 4; q++) { const s = R(0.5, 1.0); part('cocoon', x + R(-2.5, 2.5), z + R(-2.5, 2.5), R(0, 6), 0, s * 1.1, 0, s * 0.7, s * 1.3, s * 0.7, R(-0.3, 0.3), R(-0.3, 0.3)); } obst.add(x, z, 1.4); };
    const ruins = (x, z) => { const a = R(0, 6); ref('ruined-pillar', x, z, R(1.3, 1.9)); ref('low-stone-wall', x + Math.cos(a) * 4, z + Math.sin(a) * 4, 1.3, -a); ref('low-stone-wall', x - Math.cos(a) * 5, z - Math.sin(a) * 5, 1.1, -a + 0.5); obst.add(x, z, 1.2); obst.add(x + Math.cos(a) * 4, z + Math.sin(a) * 4, 2.2); };
    const camp = (x, z) => { tent(x, z, R(0, 6)); crate(x + 3.4, z + 1, R(0, 3), 0.7); barrel(x - 3.2, z + 1.6); for (let q = 0; q < 6; q++) { const a = q; part('dbox', x + Math.cos(a) * 0.6, z + 4 + Math.sin(a) * 0.6, a, 0, 0.14, 0, 0.3, 0.28, 0.3); } };
    // trees: виды и доля; bush, rock, cliff: доли; props: что ставить в свободных местах
    const Z = {
      e1: { trees: ['willow-pink', 'oak', 'willow-pink', 'birch-gold'], t: 0.14, bush: 0.3, rock: 0.05, cliff: 0, props: [(x, z) => fence(x, z, R(0, 6), 4), hayAt, (x, z) => bench(x, z, R(0, 6)), (x, z) => garden(x, z, R(0, 3), 9, 6.5)] },
      w1: { trees: ['oak', 'birch-gold', 'willow-green'], t: 0.1, bush: 0.3, rock: 0.06, cliff: 0.01, props: [(x, z) => fence(x, z, R(0, 6), 6), hayAt, hayAt, stumps, (x, z) => fence(x, z, R(0, 6), 5)] },
      s2: { trees: ['willow-green', 'willow-pink', 'oak', 'rowan-copper'], t: 0.13, bush: 0.42, rock: 0.07, cliff: 0.02, props: [(x, z) => fence(x, z, R(0, 6), 4), hayAt, stumps, (x, z) => wagon(x, z, R(0, 6))] },
      n1: { trees: ['birch-gold', 'birch-gold', 'rowan-copper', 'oak'], t: 0.3, bush: 0.3, rock: 0.05, cliff: 0.01, props: [stumps, stumps, camp, (x, z) => bench(x, z, R(0, 6))] },
      n2: { trees: ['spruce', 'spruce', 'oak', 'spruce'], t: 0.34, bush: 0.3, rock: 0.07, cliff: 0.03, props: [stumps, camp, camp, (x, z) => wagon(x, z, R(0, 6)), ruins] },
      n3: { trees: ['spruce'], t: 0.12, bush: 0.2, rock: 0.1, cliff: 0.04, props: [cocoons, cocoons, cocoons, stumps, ruins] },
      e2: { trees: ['rowan-copper', 'oak'], t: 0.06, bush: 0.2, rock: 0.16, cliff: 0.06, props: [hut, hut, (x, z) => wagon(x, z, R(0, 6)), stumps, hut] },
      w2: { trees: ['spruce', 'oak', 'rowan-copper'], t: 0.08, bush: 0.2, rock: 0.2, cliff: 0.09, props: [ruins, blocks, stumps, ruins] },
      w3: { trees: ['spruce'], t: 0.05, bush: 0.14, rock: 0.2, cliff: 0.08, props: [blocks, (x, z) => wagon(x, z, R(0, 6)), camp, blocks, (x, z) => { lamp(x, z); crate(x + 1.5, z + 1, 0.4); }] },
      w4: { trees: ['spruce'], t: 0.03, bush: 0.1, rock: 0.2, cliff: 0.12, props: [blocks, blocks, (x, z) => wagon(x, z, R(0, 6)), (x, z) => { lamp(x, z); barrel(x + 1.4, z + 1); }] },
      s3: { trees: ['spruce', 'spruce', 'rowan-copper'], t: 0.12, bush: 0.2, rock: 0.16, cliff: 0.12, props: [ruins, ruins, stumps, camp] },
    };
    for (let i = 0; i < 46000; i++) {
      const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1150, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1150, c = Z[zoneAt(x, z)];
      if (!c || !ok2(x, z, 2)) continue;
      const r = rng(), busy = packNear(x, z, 7);
      if (r < c.t) { if (busy) continue; const n = rng() < 0.35 ? 3 + ((rng() * 4) | 0) : 1, kind = pick(c.trees);
        for (let k = 0; k < n; k++) { const tx = x + (k ? R(-10, 10) : 0), tz = z + (k ? R(-10, 10) : 0), s = R(1.5, 2.5); if (!ok2(tx, tz, 3) || packNear(tx, tz, 5)) continue; ref(kind, tx, tz, s); obst.add(tx, tz, 0.45 * s); } }
      else if (r < c.t + c.bush) for (let k = 0; k < 3; k++) ref(pick(['fern', 'sedge', 'meadow-flowers', 'meadow-grass']), x + R(-2.5, 2.5), z + R(-2.5, 2.5), R(1.5, 2.8));
      else if (r < c.t + c.bush + c.rock) { const s = R(0.7, 1.9); ref('boulder-cluster', x, z, s); if (s > 1.1) obst.add(x, z, s); }
      else if (r < c.t + c.bush + c.rock + c.cliff) { if (busy || distToRoads(x, z) < 12) continue; const n = 2 + ((rng() * 3) | 0), a0 = rng() * 6.283;
        for (let k = 0; k < n; k++) { const tx = x + R(-7, 7), tz = z + R(-7, 7), s = R(0.9, 1.8); if (!ok2(tx, tz, 3)) continue; ref('cliff-terrace', tx, tz, s, a0 + R(-0.5, 0.5), s * R(0.9, 2.2)); obst.add(tx, tz, s * 2.3); } }
      else if (r < c.t + c.bush + c.rock + c.cliff + 0.045) { if (busy || distToRoads(x, z) < 9 || !ok2(x, z, 6)) continue; pick(c.props)(x, z); }
    }
    // обочины остальных дорог: фонари, скамьи, заборы, повозки
    let slot = 0;
    for (const road of ROADS) {
      if (road.id === 'trail') continue;
      for (let k = 1; k < road.pts.length; k++) {
        const [ax, az] = road.pts[k - 1], [bx, bz] = road.pts[k], len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len, ry = Math.atan2(-tz, tx);
        for (let d = 12; d < len - 6; d += 26) {
          slot++;
          const sd = slot % 2 ? 1 : -1, off = slot % 4 === 0 ? 6.5 : 9.5, x = ax + tx * d - tz * sd * off, z = az + tz * d + tx * sd * off;
          if (blocked(x, z, -3.5) || inHill(x, z, 1) || packNear(x, z, 8)) continue;
          const kind = slot % 4;
          if (kind === 0) lamp(x, z); else if (kind === 1) fence(x, z, ry, 3 + ((rng() * 3) | 0)); else if (kind === 2) { if (slot % 3 === 0) wagon(x, z, ry + R(-0.5, 0.5)); else bench(x, z, ry + (sd > 0 ? 0 : PI)); } else stumps(x, z);
        }
      }
    }
  }
}
