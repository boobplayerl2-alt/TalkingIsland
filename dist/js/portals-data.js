// Порталы острова: каменные арки у дорог, по одной на район. Портал сначала открывают за монеты,
// потом между открытыми порталами, площадью города и лагерем можно перемещаться.
// Места считаются от дорог и границ районов, поэтому одинаковы при каждом запуске.
import { ROADS, ZONES, zoneAt, onIsland, distToRoads, distToBrook, PONDS, HAMLETS, STEADS, CAMPSITES, CAMP, CONFIG } from './data.js';

export const TP_CAST = 3;                                   // секунд длится подготовка телепорта
export const portalPrice = (zid) => Math.round((20 + ZONES[zid].lv[0] * 30) / 10) * 10;

const clear = (x, z) => onIsland(x, z, 45) && Math.hypot(x, z) > CONFIG.city.r + 40 && Math.hypot(x - CAMP.x, z - CAMP.z) > 70 && distToBrook(x, z) > 14
  && PONDS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 14) && [...HAMLETS, ...STEADS, ...CAMPSITES].every((s) => Math.hypot(x - s.x, z - s.z) > (s.r ?? 12) + 16);

export const PORTALS = (() => {
  const byZone = {};
  for (const road of ROADS) for (let i = 0; i + 1 < road.pts.length; i++) {
    const [ax, az] = road.pts[i], [bx, bz] = road.pts[i + 1], len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (let d = 0; d < len; d += 8) for (const side of [1, -1]) {
      const off = road.width / 2 + 6.5, x = ax + (bx - ax) * d / len + nx * off * side, z = az + (bz - az) * d / len + nz * off * side, zid = zoneAt(x, z);
      if (!ZONES[zid]?.lv || zid === 'dng' || !clear(x, z) || distToRoads(x, z) < off - 0.6) continue;
      (byZone[zid] ??= []).push({ x, z, ry: Math.atan2(-nx * side, -nz * side) });      // арка смотрит на дорогу
    }
  }
  const out = [];
  for (const [zid, list] of Object.entries(byZone)) {
    const s = list[Math.floor(list.length / 2)];
    out.push({ id: 'tp_' + zid, zone: zid, name: `Портал: ${ZONES[zid].name}`, short: ZONES[zid].name, price: portalPrice(zid), x: Math.round(s.x * 10) / 10, z: Math.round(s.z * 10) / 10, ry: s.ry });
  }
  return out.sort((a, b) => a.price - b.price || a.zone.localeCompare(b.zone));
})();
