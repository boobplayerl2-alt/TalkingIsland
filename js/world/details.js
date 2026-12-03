// Мелкие детали из наборов KayKit по всему острову: грибы и поваленные брёвна в лесах, полевые цветы на лугах.
// Часть сборки мира: вызывается из js/world.js перед props.js. Случайность своя, чтобы не сдвигать расстановку остального мира.
import { zoneAt, onIsland, distToRoads, distToBrook, PONDS, CAMP, CONFIG } from '../data.js';

export function buildDetails(W) {
  const { KK, kprop } = W;
  if (!KK) return;
  let seed = 20261203;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const city = CONFIG.city, FOREST = { n1: 0.45, n2: 0.6, n3: 0.7 }, MEADOW = { s1: 0.2, e1: 0.3, w1: 0.2, s2: 0.14 };
  const span = 1000;
  for (let i = 0; i < 16000; i++) {
    const x = (rnd() * 2 - 1) * span, z = (rnd() * 2 - 1) * span, roll = rnd();
    if (!onIsland(x, z, 20) || Math.hypot(x - city.x, z - city.z) < city.r + 14 || Math.hypot(x - CAMP.x, z - CAMP.z) < 44) continue;
    if (distToRoads(x, z) < 3.5 || distToBrook(x, z) < 6 || PONDS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 4)) continue;
    const zid = zoneAt(x, z);
    if (FOREST[zid] && roll < FOREST[zid]) {
      const big = zid === 'n3' ? 1.8 : 1, n = 2 + Math.floor(rnd() * 3);      // в паучьей чаще грибы крупнее
      for (let k = 0; k < n; k++) kprop('Mushroom', x + (rnd() - 0.5) * 1.6, z + (rnd() - 0.5) * 1.6, rnd() * 6.28, (1.4 + rnd() * 1.6) * big);
      if (rnd() < 0.16) kprop('Wood_Log_A', x + 1.6, z - 0.8, rnd() * 6.28, 1.0 + rnd() * 0.5);
    } else if (MEADOW[zid] && roll < MEADOW[zid]) {
      const n = 2 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) kprop(k % 2 ? 'flax_flower_A' : 'flax_flower_B', x + (rnd() - 0.5) * 1.8, z + (rnd() - 0.5) * 1.8, rnd() * 6.28, 1.7 + rnd() * 0.7);
    }
  }
}
