// Расстановка врагов по районам
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import { CONFIG, ZONES, TRAIL, CAMP, BELFRY, FARM, LAIRS, zoneAt, onIsland, distToRoads, HAMLETS, PONDS, CAMPSITES, STEADS, CIRCUS } from '../data.js';
import { MAP_VIEW } from '../world.js';
import { MAIN } from '../mainland-data.js';
import { mainFree, distToMRoads } from '../world/mainland.js';

export async function initPacks(W) {
  const { dist2, city } = W;
  Object.assign(W.impl, { generatePacks });

// ---------------------------------------------------------------------------
//  Расстановка врагов по районам
// ---------------------------------------------------------------------------
function generatePacks(rng) {
  const out = [];
  const free = (x, z) => onIsland(x, z, 34) && Math.hypot(x, z) > city.r + 34 && dist2({ x, z }, CAMP) > 66 &&
    dist2({ x, z }, BELFRY) > 26 && dist2({ x, z }, FARM) > 30 && !HAMLETS.some((h) => dist2({ x, z }, h) < h.r + 22) && !PONDS.some((p) => dist2({ x, z }, p) < p.r + 12) && !CAMPSITES.some((p) => dist2({ x, z }, p) < 44) && dist2({ x, z }, CIRCUS) > 52 && !STEADS.some((p) => dist2({ x, z }, p) < 28) && !Object.values(LAIRS).some((l) => dist2({ x, z }, l) < l.r + 42) &&
    !out.some((p) => Math.abs(p.x - x) < 17 && Math.abs(p.z - z) < 17);
  // стартовые поля: звери по обе стороны тропы, достаточно далеко, чтобы их можно было обойти
  for (let i = 10; i < TRAIL.length - 6; i += 4) {
    const [x, z] = TRAIL[i], [nx, nz] = TRAIL[i + 1], tl = Math.hypot(nx - x, nz - z), f = i / TRAIL.length;
    for (const side of [-1, 1]) {
      if (rng() < 0.25) continue;
      const off = 22 + rng() * 34, px = x - ((nz - z) / tl) * side * off, pz = z + ((nx - x) / tl) * side * off;
      if (distToRoads(px, pz) < 17 || !free(px, pz)) continue;
      const level = f > 0.66 ? 1 : f > 0.33 ? (rng() < 0.5 ? 1 : 2) : (rng() < 0.5 ? 2 : 3);
      out.push({ zone: 's1', x: px, z: pz, type: ['pup', 'boarlet', 'wolf'][level - 1], level, count: 2 + ((rng() * 2) | 0) });
    }
  }
  // Большая земля: стаи по районам материка (js/mainland-data.js)
  // У материка свой счётчик случайных чисел: правки берега, дорог и воды Большой земли не сдвигают стаи острова ниже.
  let ms = 20261204; const mrng = () => (ms = (Math.imul(ms, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const [id, zone] of Object.entries(ZONES)) {
    if (!zone.main || !zone.packs) continue;
    let made = 0;
    for (let t = 0; t < 20000 && made < zone.packs * CONFIG.packDensity; t++) {
      const x = MAIN.x + (mrng() * 2 - 1) * MAIN.hw, z = MAIN.z + (mrng() * 2 - 1) * MAIN.hh;
      if (zoneAt(x, z) !== id || distToMRoads(x, z) < 14 || !mainFree(x, z, 10) || out.some((p) => Math.abs(p.x - x) < 18 && Math.abs(p.z - z) < 18)) continue;
      let total = 0; for (const m of zone.mobs) total += m.w;
      let r = mrng() * total, mob = zone.mobs[0];
      for (const m of zone.mobs) { r -= m.w; if (r <= 0) { mob = m; break; } }
      out.push({ zone: id, x, z, type: mob.t, level: mob.lv[0] + ((mrng() * (mob.lv[1] - mob.lv[0] + 1)) | 0), count: 3 + ((mrng() * 3) | 0) });
      made++;
    }
  }
  for (const [id, zone] of Object.entries(ZONES)) {
    if (!zone.packs || zone.main) continue;
    let made = 0;
    for (let t = 0; t < 30000 && made < zone.packs * CONFIG.packDensity; t++) {
      const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1200, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1200;
      if (zoneAt(x, z) !== id || distToRoads(x, z) < 16 || !free(x, z)) continue;
      let total = 0; for (const m of zone.mobs) total += m.w;
      let r = rng() * total, mob = zone.mobs[0];
      for (const m of zone.mobs) { r -= m.w; if (r <= 0) { mob = m; break; } }
      out.push({ zone: id, x, z, type: mob.t, level: mob.lv[0] + ((rng() * (mob.lv[1] - mob.lv[0] + 1)) | 0), count: 3 + ((rng() * 4) | 0) });
      made++;
    }
  }
  return out;
}
}
