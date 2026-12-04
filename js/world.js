// ============================================================================
//  МИР «Говорящего Острова»: земля, море, дороги, город, лагерь, районы, логова.
//  Раскладка берётся из data.js (ROADS, ZONES, LAIRS, NPCS). Здания города — модели
//  KayKit, остальное собрано кодом; текстуры нарисованы на canvas.
// ============================================================================
import * as THREE from 'three';
import { CONFIG, HAMLETS, STEADS, CAMPSITES } from './data.js';
import { PI } from './world/paint.js';
import { buildLand } from './world/land.js';
import { buildKit } from './world/kit.js';
import { buildCity } from './world/city.js';
import { buildPlants } from './world/plants.js';
import { buildTrail } from './world/trail.js';
import { buildCircus } from './world/circus.js';
import { buildZones } from './world/zones.js';
import { buildNodes } from './world/nodes.js';
import { buildCamp } from './world/camp.js';
import { buildProps } from './world/props.js';
import { FILES } from './assets.js';
import { buildPonds } from './world/ponds.js';
import { buildHamlets } from './world/hamlets.js';
import { buildCrossing } from './world/crossing.js';
import { buildDetails } from './world/details.js';
import { buildPortals } from './world/portals.js';
import { buildLibrary } from './world/library.js';
import { buildLairs } from './world/lairs.js';
import { buildMainland } from './world/mainland.js';
export { MAP_VIEW, paintWeb } from './world/paint.js';

// ---------------------------------------------------------------------------
//  Препятствия: круги в сетке, чтобы проверка столкновений не зависела от размера мира
// ---------------------------------------------------------------------------
export class Obstacles {
  constructor(cell = 16) { this.cell = cell; this.map = new Map(); }
  add(x, z, r, cover = false) {
    const o = { x, z, r, cover, keys: [] }, c = this.cell;
    const m = r + 1.5;                                       // запас на радиус того, кого выталкиваем
    for (let i = Math.floor((x - m) / c); i <= Math.floor((x + m) / c); i++) for (let j = Math.floor((z - m) / c); j <= Math.floor((z + m) / c); j++) {
      const k = `${i},${j}`;
      if (!this.map.has(k)) this.map.set(k, []);
      this.map.get(k).push(o);
      o.keys.push(k);
    }
    return o;
  }
  remove(o) { for (const k of o.keys) { const list = this.map.get(k), i = list.indexOf(o); if (i >= 0) list.splice(i, 1); } }
  // Доля отрезка до первой сплошной преграды. Мелкий реквизит и жители могут мешать ходьбе, но не закрывают бой.
  firstCover(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz, c = this.cell;
    if (len2 < 1e-8) return Infinity;
    let first = Infinity;
    for (let i = Math.floor(Math.min(a.x, b.x) / c); i <= Math.floor(Math.max(a.x, b.x) / c); i++) {
      for (let j = Math.floor(Math.min(a.z, b.z) / c); j <= Math.floor(Math.max(a.z, b.z) / c); j++) {
        for (const o of this.map.get(`${i},${j}`) ?? []) {
          if (!o.cover) continue;
          const x = o.x - a.x, z = o.z - a.z, along = x * dx + z * dz;
          const discriminant = along ** 2 - len2 * (x * x + z * z - o.r * o.r);
          if (discriminant <= 0) continue;
          const root = Math.sqrt(discriminant), enter = (along - root) / len2, leave = (along + root) / len2;
          if (leave > 0 && enter < 1) first = Math.min(first, Math.max(0, enter));
        }
      }
    }
    return first;
  }
  blocksAttack(a, b) { return this.firstCover(a, b) !== Infinity; }
  // Выталкивает точку pos (THREE.Vector3) из всех кругов поблизости
  push(pos, radius) {
    const cx = Math.floor(pos.x / this.cell), cz = Math.floor(pos.z / this.cell);
    for (let i = 0; i <= 0; i++) for (let j = 0; j <= 0; j++) {
      const list = this.map.get(`${cx + i},${cz + j}`);
      if (!list) continue;
      for (const o of list) {
        const dx = pos.x - o.x, dz = pos.z - o.z, d = Math.hypot(dx, dz), min = o.r + radius;
        if (d < min && d > 0.0001) { pos.x = o.x + (dx / d) * min; pos.z = o.z + (dz / d) * min; }
      }
    }
  }
}

// ---------------------------------------------------------------------------
//  Сборка мира. Каждая часть лежит в своём файле в js/world/ и получает общий объект W:
//  берёт из него то, что сделали предыдущие части, и кладёт то, что нужно следующим.
//  Порядок вызовов важен.
// ---------------------------------------------------------------------------
export function buildWorld(scene, rng, packs) {
  const obst = new Obstacles();
  const emitters = [], fires = [], lights = [];
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  const add = (geo, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const layer = (geo, material, x, z, y, order) => {
    const m = new THREE.Mesh(geo, material);
    m.rotation.x = -PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.renderOrder = order;
    scene.add(m);
    return m;
  };
  const city = CONFIG.city;


  const W = { scene, rng, packs, obst, emitters, fires, lights, std, add, layer, city };
  buildLand(W);
  buildKit(W);
  buildCity(W);
  buildPlants(W);
  buildTrail(W);
  buildCircus(W);
  buildZones(W);
  buildMainland(W);                                      // Большая земля за морем (уровни 11–40)
  buildNodes(W);
  if (FILES.m_camp) buildCamp(W);
  buildPortals(W);                                       // каменные арки порталов у дорог
  buildDetails(W);                                       // грибы, брёвна, полевые цветы
  if (W.KK) buildProps(W);                               // реквизит KayKit, набранный частями выше; логова ниже берут только прежние детали
  if (W.townFolk) W.folk.push(...W.townFolk);            // горожане из js/world/town.js
  buildPonds(W);
  buildHamlets(W);
  buildCrossing(W);
  buildLibrary(W);
  buildLairs(W);

  const { winGlow, gates, webTex, passages, fields, ripple, foamTex, foam, lamps, lampGlow, hills, streamTex, folk, nodes, cover } = W;
  return { portals: W.portals ?? [], portalSwirl: W.portalSwirl, townLabels: W.townLabels ?? [], winGlow, obst, emitters, fires, lights, gates, webTex, passages, fields, ripple, foamTex, foam, lamps, lampGlow, hills, streamTex, folk, nodes, cover, smokes: [...HAMLETS.flatMap((h) => [{ x: h.x, z: h.z + 12 }, { x: h.x - 10, z: h.z - 6 }]), ...STEADS.map((h) => ({ x: h.x, z: h.z }))] };
}

// Карта отражений для металла: небо, тёплый горизонт, зелёная земля и солнце
export function makeSkyEnvironment(renderer) {
  const sky = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 24, 12), colors = [];
  const top = new THREE.Color(0.26, 0.4, 0.72), horizon = new THREE.Color(0.7, 0.65, 0.55), ground = new THREE.Color(0.12, 0.16, 0.07), c = new THREE.Color();
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const y = geo.attributes.position.getY(i) / 10;
    if (y >= 0) c.copy(horizon).lerp(top, Math.pow(y, 0.6)); else c.copy(horizon).lerp(ground, Math.min(1, -y * 4));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  sky.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(40, 34, 24) }));
  sun.position.set(-6, 6, 3.5);
  sky.add(sun);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(sky, 0.03).texture;
  pmrem.dispose();
  return tex;
}
