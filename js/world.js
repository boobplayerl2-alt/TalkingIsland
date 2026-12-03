// ============================================================================
//  МИР «Говорящего Острова»: земля, море, дороги, город, лагерь, районы, логова.
//  Раскладка берётся из data.js (ROADS, ZONES, LAIRS, NPCS). Здания города — модели
//  KayKit, остальное собрано кодом; текстуры нарисованы на canvas.
// ============================================================================
import * as THREE from 'three';
import { CONFIG, ZONES, ROADS, TRAIL, CAMP, FORK, BELFRY, FARM, LAIRS, CITY_SPOTS, NPCS, zoneAt, onIsland, islandR, distToRoads , BROOK, CROSSING, distToBrook, HAMLETS, PONDS, CAMPSITES, STEADS, CIRCUS } from './data.js';
import { FILES, loadProp } from './assets.js';
import { groundNormal, groundShade, dress } from './terrain.js';
import { groundWeights, makeGroundMaterial, noise as gnoise } from './ground.js';
import { BROOK as BRK } from './data.js';

const PI = Math.PI;
const R = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

// ---------------------------------------------------------------------------
//  Препятствия: круги в сетке, чтобы проверка столкновений не зависела от размера мира
// ---------------------------------------------------------------------------
export class Obstacles {
  constructor(cell = 16) { this.cell = cell; this.map = new Map(); }
  add(x, z, r) {
    const o = { x, z, r, keys: [] }, c = this.cell;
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
//  Текстуры, нарисованные кодом
// ---------------------------------------------------------------------------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function wrap(S, cx, cy, r, fn) {
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
    if (cx + ox + r < 0 || cx + ox - r > S || cy + oy + r < 0 || cy + oy - r > S) continue;
    fn(cx + ox, cy + oy);
  }
}
function blotches(x, S, n, tones, rMin, rMax, aMin, aMax) {
  for (let i = 0; i < n; i++) {
    const r = R(rMin, rMax), k = R(0.5, 1), rot = R(0, 3);
    x.globalAlpha = R(aMin, aMax);
    x.fillStyle = pick(tones);
    wrap(S, R(0, S), R(0, S), r, (px, py) => { x.beginPath(); x.ellipse(px, py, r, r * k, rot, 0, 7); x.fill(); });
  }
  x.globalAlpha = 1;
}
function paintGrass(x, S) {
  x.fillStyle = '#7d9a45'; x.fillRect(0, 0, S, S);
  blotches(x, S, 2600, ['#93ad55', '#6b8c3c', '#a5ba62', '#5f8238', '#b3c26e', '#789844'], 14, 46, 0.06, 0.16);
  blotches(x, S, 3200, ['#8aa64e', '#6f9040', '#9cb35a', '#648a3a'], 4, 16, 0.05, 0.14);
  x.lineCap = 'round';
  for (let i = 0; i < 5600; i++) {
    const len = R(3, 10), ang = -PI / 2 + R(-0.7, 0.7);
    x.globalAlpha = R(0.1, 0.26);
    x.strokeStyle = pick(['#a2b860', '#8fab52', '#b4c270', '#6f9040', '#c0c97c', '#5f8238']);
    x.lineWidth = R(0.6, 1.5);
    wrap(S, R(0, S), R(0, S), 10, (px, py) => { x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len); x.stroke(); });
  }
  x.globalAlpha = 1;
}
// Плоский камень тропы: неровные плиты; края полотна прозрачные
function paintFlagstones(x, W, H) {
  x.fillStyle = '#cfae72'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { x.globalAlpha = R(0.08, 0.25); x.fillStyle = pick(['#b8945a', '#dcc088', '#c4a468', '#e6cf9c']); const r = R(2, 9), px = R(0, W), py = R(0, H); for (const oy of [-H, 0, H]) { x.beginPath(); x.ellipse(px, py + oy, r, r * R(0.5, 1), R(0, 3), 0, 7); x.fill(); } }
  x.globalAlpha = 1;
  const cols = 5, rows = 8, cw = W / cols, ch = H / rows;
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
    const cx = (gx + 0.5 + (gy % 2 ? 0.25 : -0.25) + R(-0.2, 0.2)) * cw, cy = (gy + 0.5 + R(-0.2, 0.2)) * ch, l = R(196, 232);
    if (Math.random() < 0.45) continue;                      // камни лежат вразброс, между ними песок
    for (const oy of [-H, 0, H]) {
      x.fillStyle = `rgb(${l},${l - 8},${l - 22})`;
      x.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * 6.283 + 0.3, rx = cw * R(0.26, 0.4), ry = ch * R(0.24, 0.36);
        const px = cx + Math.cos(a) * rx, py = cy + oy + Math.sin(a) * ry;
        if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.closePath(); x.fill();
      x.strokeStyle = 'rgba(120,96,60,0.35)'; x.lineWidth = 1.5; x.stroke();
    }
  }
  edgeFade(x, W, H);
}
function paintDirtRoad(x, W, H) {
  x.fillStyle = '#b89460'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 1400; i++) {
    x.globalAlpha = R(0.1, 0.35); x.fillStyle = pick(['#9a7a4c', '#cdb07e', '#8a6c42', '#d8be8c', '#a88856']);
    const r = R(1, 7), px = R(0, W), py = R(0, H);
    for (const oy of [-H, 0, H]) { x.beginPath(); x.ellipse(px, py + oy, r, r * R(0.5, 1), R(0, 3), 0, 7); x.fill(); }
  }
  x.globalAlpha = 0.22; x.strokeStyle = '#7a5e3a'; x.lineWidth = 5;
  for (const u of [0.36, 0.64]) { x.beginPath(); x.moveTo(W * u, 0); x.lineTo(W * u, H); x.stroke(); }   // колеи
  x.globalAlpha = 1;
  edgeFade(x, W, H);
}
function edgeFade(x, W, H) {                               // рваные прозрачные обочины
  x.globalCompositeOperation = 'destination-out';
  for (const side of [0, 1]) {
    const g = x.createLinearGradient(side ? W : 0, 0, side ? W * 0.82 : W * 0.18, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(side ? W * 0.82 : 0, 0, W * 0.18, H);
    for (let i = 0; i < 46; i++) { x.beginPath(); x.arc(side ? W - R(0, W * 0.07) : R(0, W * 0.07), R(0, H), R(4, 12), 0, 7); x.fill(); }
  }
  x.globalCompositeOperation = 'source-over';
}
function paintCobble(x, S) {
  x.fillStyle = '#6a675e'; x.fillRect(0, 0, S, S);
  const n = 9, c = S / n;
  for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
    const l = R(122, 142);
    x.fillStyle = `rgb(${l},${l - 3},${l - 10})`;
    wrap(S, (gx + 0.5 + (gy % 2) * 0.5) * c, (gy + 0.5) * c, c, (px, py) => { x.beginPath(); x.ellipse(px, py, c * R(0.4, 0.47), c * R(0.36, 0.44), R(0, 3), 0, 7); x.fill(); });
  }
}
function paintStoneWall(x, S) {
  x.fillStyle = '#5a5850'; x.fillRect(0, 0, S, S);
  const rows = 6, h = S / rows;
  for (let r = 0; r < rows; r++) {
    let px = r % 2 ? -h * 0.8 : 0;
    while (px < S) {
      const w = h * R(1.3, 2.2), l = R(120, 165);
      x.fillStyle = `rgb(${l},${l - 4},${l - 14})`;
      x.fillRect(px + 2, r * h + 2, w - 4, h - 4);
      px += w;
    }
  }
  blotches(x, S, 300, ['#4a5a34', '#3a3a34'], 3, 12, 0.06, 0.2);
}
function paintThatch(x, S) {
  x.fillStyle = '#7d6638'; x.fillRect(0, 0, S, S);
  x.lineCap = 'round';
  for (let i = 0; i < 3800; i++) {
    const px = R(0, S), py = R(0, S), len = R(8, 30);
    x.globalAlpha = R(0.2, 0.6);
    x.strokeStyle = pick(['#a58c4c', '#8c7440', '#c2a85e', '#6d5830', '#b39a58', '#5a4826']);
    x.lineWidth = R(0.7, 1.8);
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + R(-3, 3), py + len); x.stroke();
  }
  x.globalAlpha = 1;
}
function paintWheat(x, S) {
  x.fillStyle = '#b89a3c'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? 'rgba(90,70,20,0.28)' : 'rgba(240,220,120,0.18)'; x.fillRect(0, (i / 16) * S, S, S / 32); }
  x.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    x.globalAlpha = R(0.2, 0.55); x.strokeStyle = pick(['#d8bc58', '#a88a30', '#e6d27a', '#8a7028']); x.lineWidth = R(0.8, 1.8);
    const px = R(0, S), py = R(0, S);
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + R(-3, 3), py - R(5, 12)); x.stroke();
  }
  x.globalAlpha = 1;
}
function paintCloth(x, S) {
  x.fillStyle = '#c9bfa6'; x.fillRect(0, 0, S, S);
  blotches(x, S, 500, ['#b3a88e', '#d8d0ba', '#9c917a', '#a89a7c'], 4, 20, 0.08, 0.25);
  x.strokeStyle = 'rgba(70,60,40,0.35)'; x.lineWidth = 2;
  for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo((i / 4) * S, 0); x.lineTo((i / 4) * S, S); x.stroke(); }     // швы
  x.fillStyle = 'rgba(110,80,50,0.5)'; x.fillRect(S * 0.55, S * 0.4, S * 0.16, S * 0.14);                        // заплата
}
function paintLogs(x, S) {
  const n = 6, h = S / n;
  for (let i = 0; i < n; i++) {
    const g = x.createLinearGradient(0, i * h, 0, (i + 1) * h);
    g.addColorStop(0, '#2a1c11'); g.addColorStop(0.35, '#6b4b2c'); g.addColorStop(0.6, '#5a3e24'); g.addColorStop(1, '#22160d');
    x.fillStyle = g; x.fillRect(0, i * h, S, h);
  }
}
function paintBirch(x, S) {
  x.fillStyle = '#e6e2d6'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 46; i++) {
    x.globalAlpha = R(0.5, 0.95); x.fillStyle = pick(['#1c1a18', '#3a3632', '#55504a']);
    x.beginPath(); x.ellipse(R(0, S), R(0, S), R(6, 30), R(1.5, 5), R(-0.1, 0.1), 0, 7); x.fill();
  }
  x.globalAlpha = 1;
}
export function paintWeb(x, S) {
  const c = S / 2;
  x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 2; x.shadowColor = '#fff'; x.shadowBlur = 4;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; x.beginPath(); x.moveTo(c, c); x.lineTo(c + Math.cos(a) * c, c + Math.sin(a) * c); x.stroke(); }
  x.lineWidth = 1.3;
  for (let r = 0.14; r < 1; r += 0.13) {
    x.beginPath();
    for (let i = 0; i <= 12; i++) { const a = (i / 12) * 6.283, rr = c * r * (i % 2 ? 0.94 : 1); if (i === 0) x.moveTo(c + rr, c); else x.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); }
    x.stroke();
  }
}
function paintDot(x, S) {
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#fff'); g.addColorStop(0.6, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
}
function textTexture(text, fg = '#f0e2b8', bg = '#3a2a1a') {
  return canvasTex(256, 64, (x, W, H) => {
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#1c130b'; x.lineWidth = 6; x.strokeRect(3, 3, W - 6, H - 6);
    x.fillStyle = fg; x.font = '600 30px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, W / 2, H / 2 + 2, W - 24);
  });
}

// ---------------------------------------------------------------------------
//  Сборка мира
// ---------------------------------------------------------------------------
export const MAP_VIEW = { cx: -140, cz: 190, size: 2500 };       // квадрат, в который вписан остров (для карты и слоя оттенков)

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

  // ----- земля, оттенки районов, море ----------------------------------------
  layer(new THREE.PlaneGeometry(3800, 3800), std({ color: 0x4f6a3a, roughness: 1 }), MAP_VIEW.cx, MAP_VIEW.cz, -3, 0);      // дно под морем: ниже русла ручья и озёр
  const tint = canvasTex(1024, 1024, (x, S) => {
    const u = S / MAP_VIEW.size, toPx = (v, c) => (v - c + MAP_VIEW.size / 2) * u;
    for (let wx = MAP_VIEW.cx - 1250; wx < MAP_VIEW.cx + 1250; wx += 13) for (let wz = MAP_VIEW.cz - 1250; wz < MAP_VIEW.cz + 1250; wz += 13) {
      if (!onIsland(wx, wz, -30)) continue;
      const sand = !onIsland(wx, wz, 22);
      x.globalAlpha = sand ? 0.95 : R(0.4, 0.62);
      x.fillStyle = sand ? '#cdbd8c' : ZONES[zoneAt(wx, wz)].tint;
      x.beginPath(); x.arc(toPx(wx, MAP_VIEW.cx), toPx(wz, MAP_VIEW.cz), 11 * u, 0, 7); x.fill();
    }
    x.globalAlpha = 0.8;
    for (const [l, color] of [[LAIRS.gremlin, '#5a4630'], [LAIRS.spider, '#262c22'], [LAIRS.gnome, '#7c7870'], [{ ...CAMP, r: 16 }, '#6e5a3c']]) {
      x.fillStyle = color; x.beginPath(); x.arc(toPx(l.x, MAP_VIEW.cx), toPx(l.z, MAP_VIEW.cz), l.r * u, 0, 7); x.fill();
    }
    x.globalAlpha = 0.9; x.strokeStyle = '#c9b584'; x.lineWidth = 15 * u; x.lineCap = x.lineJoin = 'round';
    x.beginPath(); BROOK.forEach(([bx, bz], i) => { if (i === 0) x.moveTo(toPx(bx, MAP_VIEW.cx), toPx(bz, MAP_VIEW.cz)); else x.lineTo(toPx(bx, MAP_VIEW.cx), toPx(bz, MAP_VIEW.cz)); }); x.stroke();
    for (const [list, color, pad, al] of [[[...HAMLETS, ...STEADS, ...CAMPSITES], '#b39a68', 3, 0.75], [PONDS, '#d2c08e', 5, 0.85], [[{ ...CIRCUS, r: 30 }], '#c9b07a', 4, 0.8]]) for (const q of list) {
      x.globalAlpha = al; x.fillStyle = color; x.beginPath(); x.arc(toPx(q.x, MAP_VIEW.cx), toPx(q.z, MAP_VIEW.cz), (q.r + pad) * u, 0, 7); x.fill();
    }
    // одно размытие всего слоя вместо размытия каждого мазка
    const copy = document.createElement('canvas'); copy.width = copy.height = S;
    copy.getContext('2d').drawImage(x.canvas, 0, 0);
    x.globalAlpha = 1; x.clearRect(0, 0, S, S); x.filter = 'blur(5px)'; x.drawImage(copy, 0, 0); x.filter = 'none';
  });
  // мелкая фактура поверх оттенка района: стебли, камешки, пятна. Без неё земля выглядит ровной заливкой.
  const detail = canvasTex(512, 512, (x, S) => {
    x.lineCap = 'round';
    for (let i = 0; i < 2600; i++) {
      const light = Math.random() < 0.5, len = R(3, 9), ang = -PI / 2 + R(-0.8, 0.8), px = R(0, S), py = R(0, S);
      x.globalAlpha = R(0.1, 0.3); x.strokeStyle = light ? '#fff6c8' : '#1c2410'; x.lineWidth = R(0.7, 1.6);
      wrap(S, px, py, 10, (qx, qy) => { x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.cos(ang) * len, qy + Math.sin(ang) * len); x.stroke(); });
    }
    blotches(x, S, 900, ['#10180a', '#fff2c0', '#2a2014'], 3, 16, 0.03, 0.1);
    for (let i = 0; i < 160; i++) { x.globalAlpha = R(0.25, 0.55); x.fillStyle = pick(['#8a887e', '#5c5a52', '#a6a294']); const r = R(1, 3), px = R(0, S), py = R(0, S); wrap(S, px, py, r, (qx, qy) => { x.beginPath(); x.arc(qx, qy, r, 0, 7); x.fill(); }); }
  }, [190, 190]);
  // Земля: плитки 250×250 с сеткой через 4 единицы. Высоту добавляет шейдер рельефа, нормали для света считаем здесь.
  {
    const TILE = 250, SEG = 62, half = MAP_VIEW.size / 2, x0 = MAP_VIEW.cx - half, z0 = MAP_VIEW.cz - half, nv = new THREE.Vector3();
    const mats = [[makeGroundMaterial(), 0, 0]], gw = new Float32Array(8);
    for (let tz = 0; tz < MAP_VIEW.size / TILE; tz++) for (let tx = 0; tx < MAP_VIEW.size / TILE; tx++) {
      const ox = x0 + tx * TILE, oz = z0 + tz * TILE;
      let land = false;
      for (let i = 0; i <= 4 && !land; i++) for (let j = 0; j <= 4; j++) if (onIsland(ox + (i / 4) * TILE, oz + (j / 4) * TILE, -30)) { land = true; break; }
      if (!land) continue;
      const pos = [], nor = [], uv = [], col = [], idx = [], sa = [], sb = [], n1 = SEG + 1;
      for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) {
        const x = ox + (i / SEG) * TILE, z = oz + (j / SEG) * TILE;
        groundNormal(x, z, nv);
        const sh = groundShade(x, z, nv);
        const tone = sh * (0.93 + gnoise(x * 0.021, z * 0.021) * 0.14);      // крупные светлые и тёмные пятна поверх отмывки
        groundWeights(x, z, nv.y, gw); sa.push(gw[0], gw[1], gw[2], gw[3]); sb.push(gw[4], gw[5], gw[6], gw[7]);
        pos.push(x, 0, z); nor.push(nv.x, nv.y, nv.z); col.push(tone, tone, tone * 0.97); uv.push((x - x0) / MAP_VIEW.size, 1 - (z - z0) / MAP_VIEW.size);
      }
      for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * n1 + i; idx.push(a, a + n1, a + 1, a + 1, a + n1, a + n1 + 1); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setAttribute('splatA', new THREE.Float32BufferAttribute(sa, 4)); geo.setAttribute('splatB', new THREE.Float32BufferAttribute(sb, 4));
      geo.setIndex(idx);
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(ox + TILE / 2, 5, oz + TILE / 2), TILE * 0.72 + 14);
      for (const [mat, y, order] of mats) { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.receiveShadow = true; m.renderOrder = order; scene.add(m); }
    }
  }

  const sea = new THREE.Shape();
  sea.moveTo(-3000, -3000); sea.lineTo(3000, -3000); sea.lineTo(3000, 3000); sea.lineTo(-3000, 3000); sea.closePath();
  const hole = new THREE.Path();
  for (let i = 0; i <= 220; i++) {
    const a = (i / 220) * PI * 2, r = islandR(a) + 4;
    if (i === 0) hole.moveTo(Math.cos(a) * r, Math.sin(a) * r); else hole.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  sea.holes.push(hole);
  const ripple = canvasTex(256, 256, (x, S) => {              // карта нормалей ряби, считается из нарисованных бугров
    x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) {
      const r = R(6, 26), px = R(0, S), py = R(0, S), up = Math.random() < 0.5;
      wrap(S, px, py, r, (qx, qy) => { const g = x.createRadialGradient(qx, qy, 0, qx, qy, r); g.addColorStop(0, up ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(128,128,128,0)'); x.fillStyle = g; x.fillRect(qx - r, qy - r, r * 2, r * 2); });
    }
    const img = x.getImageData(0, 0, S, S), d = img.data, hgt = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) hgt[i] = d[i * 4] / 255;
    for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) {
      const dx = hgt[y * S + ((xx + 1) % S)] - hgt[y * S + ((xx + S - 1) % S)], dy = hgt[((y + 1) % S) * S + xx] - hgt[((y + S - 1) % S) * S + xx], i = (y * S + xx) * 4;
      d[i] = 128 + dx * 420; d[i + 1] = 128 + dy * 420; d[i + 2] = 255; d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }, [260, 260]);
  ripple.colorSpace = THREE.NoColorSpace;
  const water = new THREE.Mesh(new THREE.ShapeGeometry(sea), new THREE.MeshStandardMaterial({ color: 0x2a6f98, roughness: 0.12, metalness: 0.15, normalMap: ripple, normalScale: new THREE.Vector2(0.7, 0.7), transparent: true, opacity: 0.93, side: THREE.DoubleSide }));
  water.rotation.x = PI / 2;                                // форма задана в (x, z); поворот кладёт её на землю без зеркала по z
  water.position.y = 0.06;
  water.renderOrder = 5;
  scene.add(water);
  // пена: лента вдоль берега, её текстура ползёт к суше
  const foamTex = canvasTex(256, 64, (x, W, H) => {
    for (const [y0, a] of [[8, 0.95], [30, 0.55], [50, 0.3]]) {
      x.fillStyle = `rgba(255,255,255,${a})`; x.beginPath(); x.moveTo(0, y0);
      for (let px = 0; px <= W; px += 8) x.lineTo(px, y0 + Math.sin((px / W) * Math.PI * 6 + y0) * 3 + R(-1.5, 1.5));
      for (let px = W; px >= 0; px -= 8) x.lineTo(px, y0 + 5 + Math.sin((px / W) * Math.PI * 4 + y0) * 2.5);
      x.fill();
    }
  }, [1, 1]);
  const fpos = [], fuv = [], fidx = [], FN = 420;
  for (let i = 0; i <= FN; i++) {
    const a = (i / FN) * PI * 2, r = islandR(a);
    fpos.push(Math.cos(a) * (r + 1.5), 0, Math.sin(a) * (r + 1.5), Math.cos(a) * (r + 13), 0, Math.sin(a) * (r + 13));
    fuv.push(i / 2.5, 0, i / 2.5, 1);
    if (i < FN) fidx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
  fgeo.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2));
  fgeo.setIndex(fidx);
  const foam = new THREE.Mesh(fgeo, new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
  foam.position.y = 0.09; foam.renderOrder = 6;
  scene.add(foam);

  // ----- дороги: ленты вдоль ломаных ------------------------------------------
  const roadMat = {
    stone: std({ map: canvasTex(256, 512, paintFlagstones, [1, 1]), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    dirt: std({ map: canvasTex(256, 512, paintDirtRoad, [1, 1]), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
  };
  for (const road of ROADS) {
    const curve = new THREE.CatmullRomCurve3(road.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.3);
    const n = Math.ceil(curve.getLength() / 2.5), pts = curve.getSpacedPoints(n), pos = [], uv = [], idx = [];
    let dist = 0;
    for (let i = 0; i <= n; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, n)], o = pts[Math.max(i - 1, 0)];
      const tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1;
      if (i > 0) dist += p.distanceTo(pts[i - 1]);
      let w = road.width;
      if (road.id === 'trail') w *= 1 + 0.9 * Math.max(0, 1 - Math.max(0, p.z - 66) / 60);       // у ворот тропа расширяется
      w *= 0.55;
      pos.push(p.x - (tz / tl) * w, 0, p.z + (tx / tl) * w, p.x + (tz / tl) * w, 0, p.z - (tx / tl) * w);
      uv.push(0, dist / 11, 1, dist / 11);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, roadMat[road.kind]);
    m.material.side = THREE.DoubleSide;
    m.position.y = 0.08; m.receiveShadow = true; m.renderOrder = 2;
    scene.add(m);
  }

  // ----- общие материалы и детали ------------------------------------------------
  const thatch = std({ map: canvasTex(256, 256, paintThatch, [1, 1]), roughness: 1 });
  const logs = std({ map: canvasTex(256, 256, paintLogs, [1, 1]) });
  const wallMat = std({ map: canvasTex(256, 256, paintStoneWall, [2, 1]) });
  const wood = std({ color: 0x5a3f26 }), darkWood = std({ color: 0x2c1e12 }), stone = std({ color: 0x8a8880, flatShading: true });
  const iron = std({ color: 0x3a3c40, metalness: 0.7, roughness: 0.45 });
  const cloth = std({ map: canvasTex(128, 128, paintCloth), side: THREE.DoubleSide, roughness: 1 });
  const coal = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a1a).multiplyScalar(2.6) });

  function barrel(x, z, s = 1) {                            // бочка с железными обручами
    add(new THREE.CylinderGeometry(0.36 * s, 0.33 * s, 0.9 * s, 10), wood, x, 0.45 * s, z);
    for (const y of [0.18, 0.45, 0.72]) add(new THREE.CylinderGeometry(0.378 * s, 0.378 * s, 0.05, 10), iron, x, y * s, z);
    obst.add(x, z, 0.5 * s);
  }
  function crate(x, z, ry = 0, s = 0.8) { add(new THREE.BoxGeometry(s, s, s), logs, x, s / 2, z).rotation.y = ry; obst.add(x, z, s * 0.7); }
  // Модель автора игры. onLoad получает готовый объект; при сбое срабатывает запасной вариант из кода.
  function userModel(key, x, z, ry, scale, onLoad, onFail) {
    loadProp(FILES[key]).then((gltf) => {
      const m = gltf.scene.clone(true);
      m.position.set(x, 0, z); m.rotation.y = ry; m.scale.setScalar(scale);
      m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      scene.add(m);
      onLoad?.(m);
    }).catch((err) => { console.warn('Модель не загрузилась, остаётся вариант из кода:', key, err); onFail?.(); });
  }
  const US = 1.3;                                           // модели автора сделаны в метрах, мир игры крупнее
  function campfire(x, z, id, name) {
    const own = [];                                          // запасной костёр из кода: виден, пока не загрузилась модель
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; own.push(add(new THREE.DodecahedronGeometry(0.22, 0), stone, x + Math.cos(a) * 0.75, 0.1, z + Math.sin(a) * 0.75)); }
    for (let i = 0; i < 4; i++) { const m = add(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 5), darkWood, x, 0.3, z); m.rotation.set(0.9, (i / 4) * PI * 2, 0, 'YXZ'); own.push(m); }
    add(new THREE.SphereGeometry(0.28, 8, 6), coal, x, 0.2, z).castShadow = false;
    for (const m of own) m.visible = false;
    userModel('m_campfire', x, z, 0, US, null, () => { for (const m of own) m.visible = true; });
    const light = new THREE.PointLight(0xff8a3c, 26, 18, 1.8);
    light.position.set(x, 1.3, z);
    scene.add(light);
    lights.push(light);
    obst.add(x, z, 0.95);
    obst.add(x - 1.7 * US, z + 0.5 * US, 0.8); obst.add(x + 1.7 * US, z + 0.5 * US, 0.8); obst.add(x, z - 1.45 * US, 0.9);      // скамьи: по бокам и сзади, спереди свободный подход
    emitters.push({ kind: 'fire', x, z });
    fires.push({ id, name, x, z });
  }
  // Палатка с провисшим полотном: конёк и скаты прогибаются между кольями
  function tent(x, z, ry) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = ry;
    const Ln = 4.2, Hh = 2.3, Wd = 1.9, nu = 10, nv = 6;
    for (const side of [-1, 1]) {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const u = i / nu, v = j / nv, sag = Math.sin(PI * u);
        const ridge = Hh - 0.3 * sag;
        pos.push(side * Wd * v, ridge * (1 - v) - 0.32 * sag * Math.sin(PI * v), (u - 0.5) * Ln);
        uv.push(u, v);
        if (i < nu && j < nv) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, cloth); m.castShadow = m.receiveShadow = true; g.add(m);
    }
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.05, 0.06, Hh + 0.25, 5), wood, 0, (Hh + 0.25) / 2, s * Ln / 2, g);
      for (const w of [-1, 1]) { const rope = add(new THREE.CylinderGeometry(0.012, 0.012, 2.4, 3), darkWood, w * 1.4, 1.05, s * (Ln / 2 + 0.75), g); rope.rotation.set(s * 0.6, 0, -w * 0.75); }
    }
    scene.add(g);
    for (const t of [-1.3, 0, 1.3]) obst.add(x + Math.sin(ry) * t, z + Math.cos(ry) * t, 1.5);
  }
  function sign(x, z, ry, text, h = 2.6) {                  // вывеска или указатель на столбе
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    add(new THREE.CylinderGeometry(0.08, 0.1, h, 6), wood, 0, h / 2, 0, g);
    const board = add(new THREE.BoxGeometry(2.6, 0.7, 0.08), new THREE.MeshStandardMaterial({ map: textTexture(text), roughness: 0.9 }), 0, h - 0.3, 0.1, g);
    board.rotation.z = R(-0.04, 0.04);
    scene.add(g);
    obst.add(x, z, 0.4);
  }
  // Готовая модель KayKit. Если файл не загрузится, на её месте останется пустое место с препятствием.
  function model(key, x, z, ry, scale, r, y = 0) {
    if (r) obst.add(x, z, r);
    loadProp(FILES[key]).then((gltf) => {
      const m = gltf.scene.clone(true);
      m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(scale);
      m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      scene.add(m);
    }).catch((err) => console.warn('Постройка не загрузилась:', key, err));
  }
  function gableRoof(parent, w, d, h, overhang = 0.6) {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2 - overhang, 0); sh.lineTo(w / 2 + overhang, 0); sh.lineTo(0, h); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: d + overhang * 2, bevelEnabled: false });
    geo.translate(0, 0, -d / 2 - overhang);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.35, uv.getY(i) * 0.35);
    const m = new THREE.Mesh(geo, thatch); m.castShadow = m.receiveShadow = true; parent.add(m);
    return m;
  }
  // Прилавок торговца: стол, полосатый навес, товар
  function stall(x, z, ry, color, goods) {      // запасной прилавок из кода
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    add(new THREE.BoxGeometry(3.4, 0.14, 1.3), wood, 0, 1.0, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(0.07, 0.07, 3, 5), darkWood, sx * 1.6, 1.5, sz * 0.6, g);
    const canopy = new THREE.PlaneGeometry(3.8, 2.1, 8, 4), p = canopy.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, -0.28 * Math.sin((p.getX(i) / 3.8 + 0.5) * PI) * Math.sin((p.getY(i) / 2.1 + 0.5) * PI));
    canopy.computeVertexNormals();
    const cm = add(canopy, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 1 }), 0, 3.02, 0, g);
    cm.rotation.x = -PI / 2 + 0.12;
    goods(g);
    scene.add(g);
  }
  const stallObst = (x, z, ry) => { obst.add(x, z, 1.5); obst.add(x + Math.cos(ry) * 1.6, z - Math.sin(ry) * 1.6, 1.1); obst.add(x - Math.cos(ry) * 1.6, z + Math.sin(ry) * 1.6, 1.1); };

  // ----- город ---------------------------------------------------------------------
  layer(new THREE.CircleGeometry(city.r + 3, 64), std({ map: canvasTex(256, 256, paintCobble, [26, 26]) }), city.x, city.z, 0.018, 1);
  layer(new THREE.CircleGeometry(city.r + 2, 64), std({ transparent: true, depthWrite: false, map: canvasTex(1024, 1024, (x, S) => {
    const c = S / 2, u = S / ((city.r + 2) * 2);
    x.fillStyle = 'rgba(190,178,150,0.5)';                    // светлые плиты улиц от площади к воротам
    x.fillRect(c - 5 * u, 0, 10 * u, S); x.fillRect(0, c - 5 * u, S, 10 * u);
    x.strokeStyle = 'rgba(60,54,44,0.5)'; x.lineWidth = 2;
    for (const o of [-5, 5]) { x.strokeRect(c + o * u, 0, 0.01, S); x.strokeRect(0, c + o * u, S, 0.01); }
    x.fillStyle = 'rgba(196,184,156,0.7)'; x.beginPath(); x.arc(c, c, 19 * u, 0, 7); x.fill();
    for (const [r, w] of [[19, 5], [13, 2], [7, 2]]) { x.lineWidth = w; x.beginPath(); x.arc(c, c, r * u, 0, 7); x.stroke(); }
    x.lineWidth = 1.5;
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; x.beginPath(); x.moveTo(c + Math.cos(a) * 7 * u, c + Math.sin(a) * 7 * u); x.lineTo(c + Math.cos(a) * 19 * u, c + Math.sin(a) * 19 * u); x.stroke(); }
    for (let i = 0; i < 520; i++) {                           // трава и земля во дворах между улицами
      const a = R(0, 6.283), r = R(24, 60), px = Math.cos(a) * r, pz = Math.sin(a) * r;
      if (Math.abs(px) < 8 || Math.abs(pz) < 8) continue;
      x.globalAlpha = R(0.12, 0.4); x.fillStyle = pick(['#5c7a34', '#6b8a3c', '#7a6a48', '#4c6a30']);
      x.beginPath(); x.ellipse(c + px * u, c + pz * u, R(1.5, 5) * u, R(1, 3.5) * u, R(0, 3), 0, 7); x.fill();
    }
  }) }), city.x, city.z, 0.022, 2);
  const lampGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc46a).multiplyScalar(1.2) });
  const lamps = [];
  for (const [x, z] of [[6.5, 28], [-6.5, 44], [6.5, -28], [-6.5, -44], [28, 6.5], [44, -6.5], [-28, -6.5], [-44, 6.5], [15, 15], [-15, -15], [15, -17], [-16, 17]]) {
    add(new THREE.CylinderGeometry(0.09, 0.12, 3.6, 6), darkWood, city.x + x, 1.8, city.z + z);
    add(new THREE.BoxGeometry(0.5, 0.08, 0.5), iron, city.x + x, 3.95, city.z + z);
    const g = add(new THREE.BoxGeometry(0.34, 0.5, 0.34), lampGlow, city.x + x, 3.62, city.z + z); g.castShadow = false;
    obst.add(city.x + x, city.z + z, 0.35);
    lamps.push({ x: city.x + x, z: city.z + z });
  }
  // Стена и четверо ворот из моделей автора. Ворота стоят по сторонам света, между ними по дуге идут секции стены.
  const WR = city.r + 2, GS = 2.2, WS = 2, JOIN = 4 * GS, NSEG = 11;
  const dA = Math.asin(JOIN / WR), segA = (PI / 2 - 2 * dA) / NSEG, chord = 2 * WR * Math.sin(segA / 2), segR = WR * Math.cos(segA / 2), gateR = Math.sqrt(WR * WR - JOIN * JOIN);
  const gates = [], wallSpots = [], gateSpots = [];
  const d0 = new THREE.Object3D(), mw = new THREE.Matrix4();
  for (const [name, a] of [['Восточные ворота', 0], ['Южные ворота', PI / 2], ['Западные ворота', PI], ['Северные ворота', -PI / 2]]) {
    const gx = Math.cos(a) * gateR, gz = Math.sin(a) * gateR, px = -Math.sin(a), pz = Math.cos(a);
    gates.push({ name, x: Math.cos(a) * city.r, z: Math.sin(a) * city.r });
    gateSpots.push([gx, gz, -a + PI / 2, GS, GS, GS]);
    for (const sd of [-1, 1]) for (const t of [5.3, 7.7]) obst.add(gx + px * sd * t, gz + pz * sd * t, 1.9);      // башни по бокам, проход по центру свободен
    for (let i = 0; i < NSEG; i++) {
      const b = a + dA + segA * (i + 0.5), x = Math.cos(b) * segR, z = Math.sin(b) * segR;
      wallSpots.push([x, z, -b + PI / 2, (chord / 4) * 1.012, WS, WS]);
      for (const t of [-0.33, 0, 0.33]) obst.add(x + Math.cos(b + PI / 2) * chord * t, z + Math.sin(b + PI / 2) * chord * t, 1.7);
    }
  }
  const instanced = (root, spots) => {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, spots.length);
      spots.forEach(([x, z, ry, sx, sy, sz], i) => {
        d0.position.set(city.x + x, 0, city.z + z); d0.rotation.set(0, ry, 0); d0.scale.set(sx, sy, sz); d0.updateMatrix();
        im.setMatrixAt(i, mw.multiplyMatrices(d0.matrix, o.matrixWorld));
      });
      im.castShadow = im.receiveShadow = true;
      scene.add(im);
    });
  };
  Promise.all([loadProp(FILES.m_wall), loadProp(FILES.m_gate)]).then(([w, g]) => { instanced(w.scene, wallSpots); instanced(g.scene, gateSpots); })
    .catch((err) => { console.warn('Стена и ворота не загрузились, остаётся вариант из кода:', err); codeWalls(); });
  function codeWalls() {
    const segs = 44;
    const merlon = new THREE.BoxGeometry(1.2, 1.1, 2.3), merlons = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * PI * 2 + PI / segs;
      const gateDist = Math.min(...[0, PI / 2, PI, PI * 1.5, PI * 2].map((g) => Math.abs(a - g)));
      if (gateDist < 0.13) continue;
      const len = (PI * 2 * WR) / segs + 0.4, x = Math.cos(a) * WR, z = Math.sin(a) * WR;
      const w = add(new THREE.BoxGeometry(len, 6.5, 2.2), wallMat, x, 3.25, z);
      w.rotation.y = -a + PI / 2;
      for (const t of [-0.33, 0, 0.33]) merlons.push([x + Math.cos(a + PI / 2) * len * t, 7.0, z + Math.sin(a + PI / 2) * len * t, -a + PI / 2]);
    }
    const merlonMesh = new THREE.InstancedMesh(merlon, wallMat, merlons.length);
    merlons.forEach(([x, y, z, ry], i) => { d0.position.set(x, y, z); d0.rotation.set(0, ry, 0); d0.scale.set(1, 1, 1); d0.updateMatrix(); merlonMesh.setMatrixAt(i, d0.matrix); });
    merlonMesh.castShadow = true; scene.add(merlonMesh);
    const roofBlue = std({ color: 0x2f4f7a, flatShading: true });
    for (const [name, a] of [['Восточные ворота', 0], ['Южные ворота', PI / 2], ['Западные ворота', PI], ['Северные ворота', -PI / 2]]) {
      const gx = Math.cos(a) * WR, gz = Math.sin(a) * WR, px = -Math.sin(a), pz = Math.cos(a);
      for (const s of [-1, 1]) {
        const tx = gx + px * s * 8.6, tz = gz + pz * s * 8.6;
        add(new THREE.CylinderGeometry(3.1, 3.4, 11, 10), wallMat, tx, 5.5, tz);
        add(new THREE.ConeGeometry(3.9, 4.2, 10), roofBlue, tx, 13.1, tz);
        const flag = add(new THREE.PlaneGeometry(1.1, 2.6), new THREE.MeshStandardMaterial({ color: 0x8a2a22, side: THREE.DoubleSide }), gx + px * s * 5.2 + Math.cos(a) * 1.3, 6.2, gz + pz * s * 5.2 + Math.sin(a) * 1.3);
        flag.rotation.y = -a + PI / 2;
      }
      const lintel = add(new THREE.BoxGeometry(12, 2.4, 2.4), wallMat, gx, 9.2, gz);
      lintel.rotation.y = -a + PI / 2;
    }
  }
  const B = 11.5, face = (x, z) => Math.atan2(-x, -z);
  for (const [key, x, z, r] of [['tavern', 27, -29, 6.6], ['home_B', 46, -15, 5], ['church', -28, -31, 5.6], ['home_A', -46, -15, 4.6],
    ['blacksmith', 33, 22, 6.8], ['barracks', 19, 44, 7.6], ['market', -32, 27, 7.4], ['home_B', -20, 46, 5], ['home_A', 46, 33, 4.6], ['home_A', -47, 14, 4.6]]) {
    model(key, city.x + x, city.z + z, face(x, z), B, r);
  }
  for (const [key, a] of [['home_A', 0.55], ['home_B', 1.05], ['home_A', 2.15], ['home_B', 2.6], ['home_B', 3.7], ['home_A', 4.2], ['home_A', 5.25], ['home_B', 5.75]]) {
    const x = Math.cos(a) * 53, z = Math.sin(a) * 53;       // дома второго ряда под стеной
    model(key, city.x + x, city.z + z, face(x, z), 9.5, key === 'home_A' ? 3.9 : 4.3);
  }
  model('well', city.x - 7, city.z - 22, 0.4, 7, 2.4);
  campfire(city.x + CITY_SPOTS.fire.x, city.z + CITY_SPOTS.fire.z, 'city', 'Костёр на площади');
  const npc = (id) => NPCS.find((n) => n.id === id);
  // Где поставить модель, чтобы её метка (x, z в метрах модели) совпала с местом жителя
  const anchor = (n, mx, mz, sc = US) => { const c = Math.cos(n.ry), si = Math.sin(n.ry); return [city.x + n.x - (mx * c + mz * si) * sc, city.z + n.z - (-mx * si + mz * c) * sc]; };
  {
    const n = npc('alchemist'), [sx, sz] = anchor(n, -0.99, 1.1);      // Мирра стоит у витрины (метка NPC_Outside): под навесом её не видно сверху
    stallObst(sx, sz, n.ry);
    userModel('m_astall', sx, sz, n.ry, US, null, () => stall(sx, sz, n.ry, 0x6a3f8a, (g) => {
      for (let i = 0; i < 7; i++) {
        const red = i % 2 === 0, c = new THREE.Color(red ? 0xff3a2a : 0x3a7aff);
        add(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.3, roughness: 0.2 }), -1.3 + i * 0.43, 1.22, R(-0.3, 0.3), g);
        add(new THREE.CylinderGeometry(0.04, 0.05, 0.14, 6), darkWood, -1.3 + i * 0.43, 1.4, 0, g);
      }
    }));
    sign(sx - Math.cos(n.ry) * 3.6, sz + Math.sin(n.ry) * 3.6, n.ry, 'ЗЕЛЬЯ');
  }
  {
    const n = npc('armorer'), [sx, sz] = anchor(n, 0.99, 1.1);
    stallObst(sx, sz, n.ry);
    userModel('m_gstall', sx, sz, n.ry, US, null, () => stall(sx, sz, n.ry, 0x3f5f8a, (g) => {
      const steel = std({ color: 0x8a8f9a, metalness: 0.85, roughness: 0.35 });
      for (const x of [-1, 0.2]) {                            // доспехи на стойках
        add(new THREE.CylinderGeometry(0.34, 0.26, 0.7, 10), steel, x, 1.45, 0, g);
        add(new THREE.SphereGeometry(0.2, 8, 6), steel, x, 1.98, 0, g);
      }
      add(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), steel, 1.2, 1.3, 0.1, g).rotation.x = 1.2;
    }));
    sign(sx + Math.cos(n.ry) * 3.6, sz - Math.sin(n.ry) * 3.6, n.ry, 'ДОСПЕХИ');
  }
  {                                                          // кузница: модель автора, Бьорн стоит перед входом
    const n = npc('smith'), [fx, fz] = anchor(n, 0.6, 2.45), c = Math.cos(n.ry), si = Math.sin(n.ry);
    const at = (mx, mz) => [fx + (mx * c + mz * si) * US, fz + (-mx * si + mz * c) * US];        // точка модели в мире
    const [hx, hz] = at(-0.89, -0.37);                        // метка FX_Coals
    const heat = new THREE.PointLight(0xff6a1a, 30, 14, 1.8); heat.position.set(hx, 2, hz); scene.add(heat); lights.push(heat);
    emitters.push({ kind: 'forge', x: hx, z: hz });
    for (const mx of [-1.2, 0, 1.2]) { const [ox, oz] = at(mx, 0.1); obst.add(ox, oz, 2.1); }
    userModel('m_forge', fx, fz, n.ry, US, null, () => {      // запасной горн из кода
      add(new THREE.BoxGeometry(2.4, 1.2, 2.0), wallMat, hx, 0.6, hz);
      add(new THREE.BoxGeometry(1.7, 0.2, 1.3), coal, hx, 1.24, hz).castShadow = false;
      add(new THREE.BoxGeometry(0.9, 3.4, 0.9), wallMat, hx + 0.6, 2.9, hz - 0.4);
    });
    model('weaponrack', city.x + n.x + 0.5, city.z + n.z + 4.6, 0.3, 8, 1.1);
    barrel(city.x + n.x - 3.4, city.z + n.z + 3.2);
    sign(city.x + n.x - 2.6, city.z + n.z - 3.6, n.ry, 'КУЗНИЦА');
  }
  {
    const n = npc('mentor');
    model('target', city.x + n.x - 3.5, city.z + n.z + 3.5, 0.8, 9, 0.9);
    model('target', city.x + n.x + 0.5, city.z + n.z + 5.2, 0.2, 9, 0.9);
    model('weaponrack', city.x + n.x - 4.6, city.z + n.z - 0.5, 1.4, 8, 1.1);
    sign(city.x + n.x + 3.4, city.z + n.z + 1.5, n.ry, 'НАСТАВНИК');
  }
  {                                                          // доска поручений
    const bx = city.x + CITY_SPOTS.board.x, bz = city.z + CITY_SPOTS.board.z;
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 6), wood, bx + s * 1.5, 1.6, bz);
    add(new THREE.BoxGeometry(3.3, 1.9, 0.12), darkWood, bx, 2.0, bz);
    const paper = new THREE.MeshStandardMaterial({ color: 0xe8dcb8, roughness: 1 });
    for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(R(0.5, 0.75), R(0.5, 0.8), 0.02), paper, bx - 1.2 + (i % 4) * 0.8, 2.35 - Math.floor(i / 4) * 0.8, bz - 0.08).rotation.z = R(-0.12, 0.12);
    add(new THREE.BoxGeometry(3.3, 0.5, 0.1), new THREE.MeshStandardMaterial({ map: textTexture('ПОРУЧЕНИЯ') }), bx, 3.2, bz - 0.02).rotation.y = PI;
    obst.add(bx - 1, bz, 0.9); obst.add(bx + 1, bz, 0.9);
  }
  for (const [x, z] of [[-11, -15], [-9.6, -15.6], [11, -15], [18, 5], [-19, 6], [5, 20]]) barrel(city.x + x, city.z + z, R(0.85, 1.05));
  for (const [x, z, ry] of [[12.5, -15.6, 0.4], [-20, 16, 0.8], [29.5, 12.5, 0.2], [3, 21, 1.1]]) crate(city.x + x, city.z + z, ry);
  model('sack', city.x - 12.5, city.z - 13.5, 0.5, 10); model('sack', city.x + 4.2, city.z + 19.4, 2, 10); model('wheelbarrow', city.x + 13, city.z + 21, 0.7, 9, 1.2);
  model('bucket', city.x - 5.2, city.z - 19.5, 0, 9);

  // ----- стартовый лагерь --------------------------------------------------------------
  tent(CAMP.x - 5.5, CAMP.z - 3.5, 0.5); tent(CAMP.x + 5.5, CAMP.z - 2.5, -0.6);
  campfire(CAMP.x, CAMP.z, 'camp', 'Костёр в лагере');
  barrel(CAMP.x + 3, CAMP.z + 4.6); barrel(CAMP.x + 3.9, CAMP.z + 5.1, 0.85); crate(CAMP.x - 3.4, CAMP.z + 5, 0.4); crate(CAMP.x - 4.5, CAMP.z + 5.4, 1, 0.6);
  model('flag', CAMP.x - 9, CAMP.z + 2, 1.57, 11); model('weaponrack', CAMP.x + 7.5, CAMP.z + 3.4, -0.5, 8, 1.1);

  // ----- ориентиры вдоль тропы ----------------------------------------------------------
  sign(FORK[0] + 5.5, FORK[1] - 3, -0.4, '← ГОРОД · ХУТОР →', 3);
  model('church', BELFRY.x, BELFRY.z, -1.2, 15, 7.5);                                                // колокольня среди посевов
  model('windmill', FARM.x + 8, FARM.z - 6, 0.6, 15, 6, 7.5);
  model('home_A', FARM.x - 6, FARM.z + 2, 2.2, 11, 4.8);
  barrel(FARM.x - 1, FARM.z + 8); model('wheelbarrow', FARM.x + 1, FARM.z + 4, 1.2, 9, 1.2);
  model('lumber', 9.5, 86, 0.3, 9, 2.4); model('stone', -9.5, 92, 1, 9, 2); model('flag', -8.5, 76, 0, 11); model('flag', 8.5, 76, 0, 11);
  model('wheelbarrow', 10, 100, 2, 9, 1.2);

  // ----- растительность: части собираются по участкам 220×220, чтобы невидимое не рисовалось -----
  const parts = new Map();
  const base = new THREE.Object3D(), local = new THREE.Object3D(), m4 = new THREE.Matrix4(), col = new THREE.Color();
  const leaf = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const trunkMat = std({ color: 0x4a3524 }), deadMat = std({ color: 0x3a332c }), birchMat = std({ map: canvasTex(128, 128, paintBirch, [2, 4]) });
  const wheatMat = std({ color: 0xd8b84a, flatShading: true });
  const G = {
    blob: [new THREE.IcosahedronGeometry(1, 1), leaf], tier: [new THREE.ConeGeometry(1, 1, 7), leaf], rock: [new THREE.DodecahedronGeometry(1, 0), rockMat],
    pineT: [new THREE.CylinderGeometry(0.15, 0.3, 3.4, 5), trunkMat], oakT: [new THREE.CylinderGeometry(0.28, 0.46, 2.8, 6), trunkMat],
    birchT: [new THREE.CylinderGeometry(0.09, 0.16, 5.6, 5), birchMat], deadT: [new THREE.CylinderGeometry(0.1, 0.34, 4.6, 5), deadMat],
    branch: [new THREE.CylinderGeometry(0.04, 0.1, 2.2, 4), deadMat], fruitT: [new THREE.CylinderGeometry(0.12, 0.18, 1.6, 5), trunkMat],
    wheat: [new THREE.ConeGeometry(0.28, 1.1, 4), wheatMat],
  };
  let chunk = '';
  const CH = 60;                                            // размер участка
  // Растения и камни из набора «Ивовая переправа»: здесь только записываем места, сами модели ставятся после загрузки файла
  const refs = new Map();
  const ref = (name, x, z, s, ry = rng() * 6.283, sy = s) => {
    const k = `${name}|${Math.floor(x / CH)},${Math.floor(z / CH)}`;
    if (!refs.has(k)) refs.set(k, { name, list: [] });
    local.position.set(x, 0, z); local.rotation.set(0, ry, 0); local.scale.set(s, sy, s); local.updateMatrix();
    refs.get(k).list.push(local.matrix.clone());
  };
  const put = (name, x, y, z, sx, sy, sz, color, rx = 0, rz = 0) => {
    local.position.set(x, y, z); local.scale.set(sx, sy, sz); local.rotation.set(rx, rng() * 6, rz); local.updateMatrix();
    const k = name + chunk;
    if (!parts.has(k)) parts.set(k, { name, list: [] });
    parts.get(k).list.push([m4.multiplyMatrices(base.matrix, local.matrix).clone(), color]);
  };
  const at = (x, z, s = 1, lean = 0.1) => {
    chunk = `|${Math.floor(x / CH)},${Math.floor(z / CH)}`;
    base.position.set(x, 0, z); base.rotation.set((rng() - 0.5) * lean, rng() * 6, (rng() - 0.5) * lean); base.scale.setScalar(s); base.updateMatrix();
  };
  const hsl = (h, s, l) => col.setHSL(h + rng() * 0.03, s, l + rng() * 0.07, THREE.SRGBColorSpace).clone();
  const meadow = (x, z) => ['s1', 's2', 'e1', 'w1', 'n1'].includes(zoneAt(x, z));
  const plant = {
    pine(x, z) { const s = 1.7 + rng() * 0.9; ref('spruce', x, z, s); obst.add(x, z, 0.5 * s); },
    birch(x, z) { const s = 1.8 + rng() * 0.8; ref(rng() < 0.75 ? 'birch-gold' : 'rowan-copper', x, z, s); obst.add(x, z, 0.3 * s); },
    oak(x, z) {
      const s = 1.7 + rng() * 0.8, r = rng();
      ref(meadow(x, z) && r < 0.3 ? 'willow-green' : meadow(x, z) && r < 0.42 ? 'willow-pink' : r > 0.9 ? 'rowan-copper' : 'oak', x, z, s); obst.add(x, z, 0.45 * s); },
    dead(x, z) { const s = 0.9 + rng() * 0.5; at(x, z, s, 0.25); put('deadT', 0, 2.3, 0, 1, 1, 1);
      put('branch', 0.5, 3.6, 0, 1, 1, 1, null, 0, -0.9); put('branch', -0.45, 4.2, 0.2, 0.8, 0.8, 0.8, null, 0.3, 0.8); obst.add(x, z, 0.45 * s); },
    fruit(x, z) { ref('willow-pink', x, z, 1.05 + rng() * 0.25); obst.add(x, z, 0.5); },
    bush(x, z) { const r = rng(); ref(r < 0.45 ? 'sedge' : r < 0.8 ? 'fern' : 'meadow-flowers', x, z, 1.6 + rng() * 1.2); },
    rock(x, z) { const s = 0.9 + rng() * 1.3; ref('boulder-cluster', x, z, s); obst.add(x, z, s * 1.05); },
    bigrock(x, z) { const s = 0.9 + rng() * 0.9; ref('cliff-terrace', x, z, s, rng() * 6.283, s * (1 + rng() * 0.9)); obst.add(x, z, s * 2.3); obst.add(x + 1.6 * s, z, s * 1.5); obst.add(x - 1.6 * s, z, s * 1.5); },
  };
  const blocked = (x, z, pad) =>
    !onIsland(x, z, 14) || Math.hypot(x, z) < city.r + 12 + pad || distToBrook(x, z) < 8 + pad ||
    HAMLETS.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 3 + pad) || CAMPSITES.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 2 + pad) || Math.hypot(x - CIRCUS.x, z - CIRCUS.z) < 36 + pad || STEADS.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 5 + pad) || PONDS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 2.5 + pad) || distToRoads(x, z) < 5 + pad ||
    Math.hypot(x - CAMP.x, z - CAMP.z) < 20 + pad || Math.hypot(x - BELFRY.x, z - BELFRY.z) < 12 || Math.hypot(x - FARM.x, z - FARM.z) < 20 ||
    Object.values(LAIRS).some((l) => Math.hypot(x - l.x, z - l.z) < l.r + 4);
  const packNear = (x, z, r) => packs.some((p) => Math.abs(p.x - x) < r && Math.abs(p.z - z) < r);

  // Холмы: приплюснутые купола с неровной поверхностью, верх травяной, склоны каменные
  const hills = [];
  const hillMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
  const HILLS = { w2: 44, s3: 22, e2: 14, n2: 12, w3: 14, w4: 10, s2: 8, w1: 6, n1: 5 };
  const hillTone = { w2: [0.52, 0.5, 0.36], s3: [0.46, 0.47, 0.42], e2: [0.47, 0.38, 0.26], n2: [0.2, 0.34, 0.16], w3: [0.42, 0.37, 0.3], w4: [0.52, 0.5, 0.46], s2: [0.45, 0.56, 0.26], w1: [0.46, 0.58, 0.26], n1: [0.4, 0.54, 0.26] };
  for (const [id, count] of Object.entries(HILLS)) {
    for (let t = 0, made = 0; t < 6000 && made < count; t++) {
      const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1150, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1150, r = 7 + rng() * 12;
      if (zoneAt(x, z) !== id || blocked(x, z, r + 2) || distToRoads(x, z) < r + 9 || packNear(x, z, r + 9) || hills.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + r + 5)) continue;
      made++;
      const h = r * (0.45 + rng() * 0.45), geo = new THREE.IcosahedronGeometry(1, 3), pos = geo.attributes.position, colors = [];
      const top = hillTone[id], seed = rng() * 100;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
        const n = 1 + 0.16 * Math.sin(px * 5.1 + seed) * Math.sin(pz * 4.3 + seed * 1.7) + 0.1 * Math.sin((px + pz) * 9.7 + seed);   // зависит только от точки, швов нет
        pos.setXYZ(i, px * n * r, Math.max(py, -0.3) * n * h, pz * n * r);
        const k = Math.max(0, Math.min(1, (py - 0.45) * 3)), sh = 0.85 + 0.3 * Math.sin(px * 13 + pz * 11 + seed);
        col.setRGB((0.8 + (Math.min(1, top[0] * 1.25) - 0.8) * k) * sh, (0.74 + (Math.min(1, top[1] * 1.25) - 0.74) * k) * sh, (0.7 + (top[2] * 1.1 - 0.7) * k) * sh, THREE.SRGBColorSpace);   // цвета заданы как на экране
        colors.push(col.r, col.g, col.b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      add(geo, hillMat, x, h * 0.18, z);
      obst.add(x, z, r * 0.86);
      hills.push({ x, z, r });
    }
  }
  const inHill = (x, z, pad) => hills.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + pad);
  // Скальные гряды: стены оврагов, утёсы и борта выработок
  const cragGeo = new THREE.CylinderGeometry(0.62, 1, 1, 6);
  G.crag = [cragGeo, rockMat];
  const RIDGES = { e2: [22, 0.25], s3: [16, 1.2], w3: [12, 0.9], w4: [12, 0.9], w2: [6, 1.2] };       // [число гряд, разброс направления]
  for (const [id, [count, spread]] of Object.entries(RIDGES)) {
    for (let t = 0, made = 0; t < 4000 && made < count; t++) {
      let x = MAP_VIEW.cx + (rng() * 2 - 1) * 1150, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1150;
      if (zoneAt(x, z) !== id || blocked(x, z, 6)) continue;
      made++;
      let dir = (id === 'e2' ? 0 : rng() * 6.283) + (rng() - 0.5) * spread;
      const len = 50 + rng() * 80;
      for (let d = 0; d < len; d += 4.4) {
        dir += (rng() - 0.5) * 0.3;
        x += Math.cos(dir) * 4.4; z += Math.sin(dir) * 4.4;
        if (zoneAt(x, z) !== id || blocked(x, z, 5) || distToRoads(x, z) < 11 || packNear(x, z, 7) || inHill(x, z, 2)) continue;
        const sc = 3 + rng() * 2.2, hh = 7 + rng() * 8;
        at(x, z, 1, 0.16);
        put('crag', 0, hh / 2 - 0.4, 0, sc, hh, sc, col.setHSL(id === 'e2' ? 0.06 : 0.05, id === 'e2' ? 0.26 : 0.14, 0.6 + rng() * 0.14, THREE.SRGBColorSpace).clone());
        obst.add(x, z, sc * 0.9);
      }
    }
  }

  for (let i = 0; i < 52000; i++) {
    const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1150, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1150;
    if (blocked(x, z, 0) || inHill(x, z, 0.5)) continue;
    const zone = ZONES[zoneAt(x, z)];
    if (!zone.veg || rng() > zone.veg.p * 0.5) continue;
    let total = 0; for (const k in zone.veg.mix) total += zone.veg.mix[k];
    let r = rng() * total, kind = 'bush';
    for (const k in zone.veg.mix) { r -= zone.veg.mix[k]; if (r <= 0) { kind = k; break; } }
    if (kind !== 'bush' && packNear(x, z, 5)) continue;
    plant[kind](x, z);
  }
  // сады: ровные ряды плодовых деревьев вдоль восточной дороги
  for (let gx = 95; gx < 320; gx += 9) for (const side of [-1, 1]) for (let row = 0; row < 6; row++) {
    const x = gx + (row % 2) * 4.5, z = side * (26 + row * 10) + Math.sin(gx / 40) * 6;
    if (zoneAt(x, z) === 'e1' && !blocked(x, z, 1) && Math.floor(gx / 54) % 2 === 0) plant.fruit(x, z);
  }
  // посевы вдоль тропы
  const wheatTex = canvasTex(256, 256, paintWheat, [5, 4]);
  const fields = [];
  for (let f = 0.1; f < 0.66; f += 0.075) {
    const p = TRAIL[Math.round((TRAIL.length - 1) * f)], side = fields.length % 2 ? 1 : -1;
    const fx = p[0] + side * 34, fz = p[1];
    if (Math.hypot(fx - BELFRY.x, fz - BELFRY.z) < 26) continue;
    if ([...CAMPSITES, ...STEADS, ...HAMLETS, { ...CIRCUS, r: 34 }].some((q) => Math.abs(fx - q.x) < 26 + q.r && Math.abs(fz - q.z) < 21 + q.r)) continue;      // посевы уступают место усадьбам и привалам
    fields.push({ x: fx, z: fz, w: 40, d: 30 });
    layer(new THREE.PlaneGeometry(40, 30), std({ map: wheatTex, roughness: 1 }), fx, fz, 0.03, 3);
    for (let i = 0; i < 260; i++) {
      const x = fx + R(-19.5, 19.5), z = fz + R(-14.5, 14.5);
      if (distToRoads(x, z) < 4) continue;
      at(x, z, 1, 0.2); put('wheat', 0, 0.55, 0, 1, R(0.8, 1.2), 1);
    }
  }
  // травяной покров лугов: пучки травы, цветы и папоротник
  for (let i = 0; i < 30000; i++) {
    const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1150, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1150;
    if (blocked(x, z, -3) || inHill(x, z, 0)) continue;
    const id = zoneAt(x, z), lush = ['s1', 's2', 'e1', 'w1', 'n1', 'n2'].includes(id);
    if (!lush && rng() < 0.75) continue;
    const r = rng();
    ref(r < 0.62 ? 'meadow-grass' : r < 0.85 ? 'meadow-flowers' : 'sedge', x, z, 1.3 + rng() * 1.1);
  }
  // ----- Стартовые поля заполняем плотно: рощи, кусты, камни, скалы -----
  {
    const inField = (x, z) => fields.some((f) => Math.abs(x - f.x) < f.w / 2 + 3 && Math.abs(z - f.z) < f.d / 2 + 3);
    const ok = (x, z, pad) => zoneAt(x, z) === 's1' && !blocked(x, z, pad) && !inField(x, z) && !inHill(x, z, 1);
    const zs = TRAIL.map((p) => p[1]), z0 = Math.min(...zs) - 60, z1 = Math.max(...zs) + 120;
    for (let i = 0; i < 9000; i++) {
      const x = R(-420, 520), z = R(z0, z1);
      if (!ok(x, z, 2)) continue;
      const r = rng(), busy = packNear(x, z, 6);
      if (r < 0.1 && !busy) {                                // роща: несколько деревьев одного вида рядом
        const kind = pick(['oak', 'oak', 'willow-green', 'birch-gold', 'spruce', 'rowan-copper', 'willow-pink']), n = 3 + ((rng() * 5) | 0);
        for (let k = 0; k < n; k++) { const tx = x + R(-11, 11), tz = z + R(-11, 11), s = R(1.5, 2.5); if (!ok(tx, tz, 3) || packNear(tx, tz, 5)) continue; ref(kind, tx, tz, s); obst.add(tx, tz, 0.45 * s); }
        for (let k = 0; k < 6; k++) { const tx = x + R(-13, 13), tz = z + R(-13, 13); if (ok(tx, tz, 0)) ref(rng() < 0.6 ? 'fern' : 'meadow-flowers', tx, tz, R(1.5, 2.6)); }
      } else if (r < 0.2 && !busy) { const s = R(1.4, 2.3); ref(pick(['oak', 'birch-gold', 'spruce', 'rowan-copper', 'willow-green']), x, z, s); obst.add(x, z, 0.45 * s); }
      else if (r < 0.5) { for (let k = 0; k < 3; k++) ref(pick(['fern', 'sedge', 'fern', 'meadow-flowers']), x + R(-2.5, 2.5), z + R(-2.5, 2.5), R(1.6, 3)); }      // куртина кустов
      else if (r < 0.66) { const s = R(0.7, 1.9); ref('boulder-cluster', x, z, s); if (s > 1.1) obst.add(x, z, s); }
      else if (r < 0.71 && !busy && distToRoads(x, z) > 12) {  // скальный выход: уступы и валуны кучей
        const n = 2 + ((rng() * 3) | 0), a0 = rng() * 6.283;
        for (let k = 0; k < n; k++) { const tx = x + R(-7, 7), tz = z + R(-7, 7), s = R(0.9, 1.7); if (!ok(tx, tz, 3)) continue; ref('cliff-terrace', tx, tz, s, a0 + R(-0.5, 0.5), s * R(0.9, 1.9)); obst.add(tx, tz, s * 2.3); }
        for (let k = 0; k < 5; k++) ref('boulder-cluster', x + R(-10, 10), z + R(-10, 10), R(0.5, 1.2));
      } else ref(pick(['meadow-grass', 'meadow-flowers', 'meadow-grass', 'sedge']), x, z, R(1.4, 2.4));
    }
  }
  const soil = std({ map: canvasTex(128, 128, (x, S) => { x.fillStyle = '#6e5236'; x.fillRect(0, 0, S, S); x.strokeStyle = '#4e3824'; x.lineWidth = 5; for (let y = 6; y < S; y += 16) { x.beginPath(); x.moveTo(0, y); x.lineTo(S, y); x.stroke(); } }, [1, 3]), roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const hay = std({ color: 0xd9b84e, flatShading: true }), cabbage = std({ color: 0x6fae4a, flatShading: true }), pumpkin = std({ color: 0xe08a2a, flatShading: true });
  const cropGeo = new THREE.IcosahedronGeometry(0.34, 0), crops = [[], []];
  // ----- Живая полоса вдоль тропы от лагеря к городу -----
  const folk = [], nodes = [];
  {
    // деталь с заданным поворотом: кладётся в общие части по участкам
    G.box = [new THREE.BoxGeometry(1, 1, 1), wood]; G.dbox = [new THREE.BoxGeometry(1, 1, 1), darkWood]; G.wheel = [new THREE.CylinderGeometry(0.62, 0.62, 0.14, 10), darkWood];
    G.glow = [new THREE.BoxGeometry(0.34, 0.5, 0.34), lampGlow]; G.hayc = [new THREE.ConeGeometry(1, 1, 8), hayMat()];
    function hayMat() { return std({ color: 0xd9b84e, flatShading: true }); }
    const E3 = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S3 = new THREE.Vector3();
    const part = (name, ox, oz, ry, lx, ly, lz, sx, sy, sz, rx = 0, rz = 0, ryl = 0) => {
      const c = Math.cos(ry), sn = Math.sin(ry), x = ox + lx * c + lz * sn, z = oz - lx * sn + lz * c;
      const k = `${name}|${Math.floor(x / CH)},${Math.floor(z / CH)}`;
      if (!parts.has(k)) parts.set(k, { name, list: [] });
      parts.get(k).list.push([new THREE.Matrix4().compose(V.set(x, ly, z), Q.setFromEuler(E3.set(rx, ry + ryl, rz, 'YXZ')), S3.set(sx, sy, sz)), null]);
    };
    const inField = (x, z) => fields.some((f) => Math.abs(x - f.x) < f.w / 2 + 2 && Math.abs(z - f.z) < f.d / 2 + 2);
    const clear = (x, z, pad) => zoneAt(x, z) === 's1' && !blocked(x, z, pad) && !inField(x, z) && Math.hypot(x - CROSSING.x, z - CROSSING.z) > 40;
    const fence = (x, z, ry, n) => {                         // деревянный забор: n пролётов по 2.6
      for (let i = 0; i <= n; i++) part('dbox', x, z, ry, i * 2.6, 0.65, 0, 0.2, 1.3, 0.2);
      for (let i = 0; i < n; i++) for (const y of [0.5, 1.0]) part('box', x, z, ry, i * 2.6 + 1.3, y, 0, 2.6, 0.12, 0.08);
      for (let i = 0; i < n; i += 2) { const c = Math.cos(ry), sn = Math.sin(ry); obst.add(x + (i * 2.6 + 1.3) * c, z - (i * 2.6 + 1.3) * sn, 1.5); }
    };
    const bench = (x, z, ry) => { part('box', x, z, ry, 0, 0.55, 0, 2.2, 0.12, 0.6); part('box', x, z, ry, 0, 1.0, -0.28, 2.2, 0.5, 0.1); for (const sx of [-0.9, 0.9]) part('dbox', x, z, ry, sx, 0.27, 0, 0.14, 0.55, 0.5); obst.add(x, z, 1.0); };
    const lamp = (x, z) => { part('dbox', x, z, 0, 0, 1.8, 0, 0.2, 3.6, 0.2); part('dbox', x, z, 0, 0, 3.95, 0, 0.5, 0.08, 0.5); part('glow', x, z, 0, 0, 3.62, 0, 1, 1, 1); obst.add(x, z, 0.35); lamps.push({ x, z }); };
    const wagon = (x, z, ry) => {                            // сломанная повозка: кузов набок, одно колесо отвалилось
      part('box', x, z, ry, 0, 0.95, 0, 3.4, 0.16, 1.8, 0, 0.22); part('box', x, z, ry, 0, 1.35, 0.86, 3.4, 0.7, 0.1, 0, 0.22); part('box', x, z, ry, 0, 1.35, -0.86, 3.4, 0.7, 0.1, 0, 0.22);
      part('dbox', x, z, ry, 2.6, 0.75, 0, 2.2, 0.1, 0.12, 0, 0.5);
      part('wheel', x, z, ry, 1.1, 0.95, 1.05, 1, 1, 1, PI / 2); part('wheel', x, z, ry, 1.1, 0.95, -1.05, 1, 1, 1, PI / 2); part('wheel', x, z, ry, -1.3, 0.62, 1.05, 1, 1, 1, PI / 2);
      part('wheel', x, z, ry, -2.4, 0.09, -2.2, 1, 1, 1);    // отвалившееся колесо лежит рядом
      part('box', x, z, ry, 1.8, 0.3, 2.3, 0.7, 0.6, 0.7, 0, 0, 0.5);
      obst.add(x, z, 2.1);
    };
    const garden = (gx, gz, gry, W, D) => {                  // грядки и деревянная ограда с проходом
      const bed = new THREE.Mesh(new THREE.PlaneGeometry(W, D, 4, 3), soil); bed.rotation.set(-PI / 2, 0, gry); bed.position.set(gx, 0.06, gz); bed.receiveShadow = true; bed.renderOrder = 3; scene.add(bed);
      const c = Math.cos(gry), sn = Math.sin(gry), g2w = (u, v) => [gx + u * c + v * sn, gz - u * sn + v * c];
      for (let v = -D / 2 + 1.1; v < D / 2 - 0.4; v += 1.5) for (let u = -W / 2 + 1; u < W / 2 - 0.5; u += 1.25) { const [x, z] = g2w(u + R(-0.15, 0.15), v); crops[Math.floor((v + D) / 3) % 2].push([x, z, R(0.8, 1.25)]); }
      const nW = Math.round((W + 1) / 2.6), nD = Math.round((D + 1) / 2.6);
      { const [x, z] = g2w(-nW * 1.3, -D / 2 - 0.5); fence(x, z, gry, nW); } { const [x, z] = g2w(-nW * 1.3, D / 2 + 0.5); fence(x, z, gry, Math.max(1, nW - 1)); }
      { const [x, z] = g2w(-W / 2 - 0.5, nD * 1.3); fence(x, z, gry + PI / 2, nD); } { const [x, z] = g2w(W / 2 + 0.5, nD * 1.3); fence(x, z, gry + PI / 2, nD); }
    };
    // длина тропы по точкам: шаги расставляем по расстоянию
    const tp = TRAIL, tAt = (i) => { const [ax, az] = tp[Math.max(0, i - 1)], [bx, bz] = tp[Math.min(tp.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1; return [(bx - ax) / l, (bz - az) / l]; };
    const sideP = (i, sd, off) => { const [tx, tz] = tAt(i); return [tp[i][0] - tz * sd * off, tp[i][1] + tx * sd * off, Math.atan2(-tz, tx)]; };
    // 1. Усадьбы: дом лицом к тропе, огород, забор, стог, крестьяне
    STEADS.forEach((h, k) => {
      let bi = 0, bd = 1e9; tp.forEach((p, i) => { const d = Math.hypot(p[0] - h.x, p[1] - h.z); if (d < bd) { bd = d; bi = i; } });
      const toRoad = Math.atan2(tp[bi][0] - h.x, tp[bi][1] - h.z), [tx, tz] = tAt(bi), along = Math.atan2(-tz, tx);
      model(k % 2 ? 'home_A' : 'home_B', h.x, h.z, toRoad, 7.4, 4.0);
      const sd = k % 2 ? 1 : -1, gx = h.x + tx * sd * 13, gz = h.z + tz * sd * 13;
      if (clear(gx, gz, -6) || true) garden(gx, gz, along, 10, 7.5);
      const hx = h.x - tx * sd * 9, hz = h.z - tz * sd * 9, s = R(1.2, 1.7);
      part('hayc', hx, hz, 0, 0, 1.2 * s, 0, 1.5 * s, 2.4 * s, 1.5 * s); obst.add(hx, hz, 1.4 * s);
      barrel(h.x + Math.sin(toRoad) * 5 + tx * 2.5, h.z + Math.cos(toRoad) * 5 + tz * 2.5);
      if (k % 3 === 0) bench(h.x + Math.sin(toRoad) * 6 - tx * 3, h.z + Math.cos(toRoad) * 6 - tz * 3, toRoad + PI);
      folk.push({ key: `stead${k}`, x: h.x + Math.sin(toRoad) * 6.5, z: h.z + Math.cos(toRoad) * 6.5, ry: toRoad, model: ['walker_a', 'walker_b', 'walker_c'][k % 3], kind: 'peasant', talk: true, scale: 0.95 });
      if (k % 2 === 0) folk.push({ x: gx + R(-3, 3), z: gz + R(-2, 2), ry: R(0, 6), model: ['walker_b', 'walker_c', 'walker_a'][k % 3], kind: 'peasant', wander: 7, scale: 0.9 });
    });
    // 2. Привалы воинов: костёр, палатки, воины сидят у огня
    CAMPSITES.forEach((c, k) => {
      campfire(c.x, c.z, `halt${k}`, k ? 'Костёр на дальнем привале' : 'Костёр на привале');
      tent(c.x - 7, c.z - 5, 0.5); tent(c.x + 7, c.z - 4.5, -0.6); tent(c.x - 1, c.z - 9.5, 0.05);
      model('flag', c.x - 10, c.z + 2, 1.57, 9); model('weaponrack', c.x + 8, c.z + 3.5, -0.5, 8, 1.1);
      barrel(c.x + 4.5, c.z + 6); crate(c.x + 5.8, c.z + 6.6, 0.4); crate(c.x - 5, c.z + 6.5, 1, 0.6);
      for (const [a, m, talk] of [[0.5, 'soldier_sit', true], [2.2, 'soldier_sit2', false], [3.9, 'soldier_sit', false], [5.4, 'soldier_sit2', false]]) {
        const x = c.x + Math.cos(a) * 3.6, z = c.z + Math.sin(a) * 3.6;
        folk.push({ key: talk ? `halt${k}` : undefined, x, z, ry: Math.atan2(c.x - x, c.z - z), model: m, kind: 'soldier', talk, sit: true });
      }
      folk.push({ x: c.x + 10, z: c.z + 8, ry: 0.8, model: 'npc_knight', kind: 'soldier', wander: 0, talk: false });
    });
    // 3. Вдоль всей тропы: фонари, скамьи, заборы, повозки, палатки путников, камни
    let acc = 0, slot = 0;
    for (let i = 6; i < tp.length - 6; i++) {
      acc += Math.hypot(tp[i][0] - tp[i - 1][0], tp[i][1] - tp[i - 1][1]);
      if (acc < 13) continue;
      acc = 0; slot++;
      const sd = slot % 2 ? 1 : -1;
      if (slot % 4 === 0) { const [x, z] = sideP(i, sd, 6.6); if (clear(x, z, -4.5)) lamp(x, z); }
      const kind = ['fence', 'rocks', 'bench', 'tent', 'fence', 'wagon', 'rocks', 'fence', 'stump', 'tent'][slot % 10];
      const [x, z, ry] = sideP(i, -sd, kind === 'fence' ? 8.5 : R(10, 15));
      if (!clear(x, z, -2) || packNear(x, z, 9)) continue;
      if (kind === 'fence') fence(x, z, ry + R(-0.06, 0.06), 3 + ((rng() * 4) | 0));
      else if (kind === 'bench') { bench(x, z, ry + (sd > 0 ? 0 : PI)); const [lx, lz] = sideP(i + 1, -sd, 9.5); if (clear(lx, lz, -3)) lamp(lx, lz); }
      else if (kind === 'wagon') { wagon(x, z, ry + R(-0.5, 0.5)); crate(x + R(-3, 3), z + R(2.5, 3.5), rng() * 3); barrel(x + R(-3, 3), z - R(2.6, 3.4), 0.9); }
      else if (kind === 'tent') { tent(x, z, ry + R(-0.4, 0.4)); const [fx, fz] = sideP(i, -sd, 10 + 5); for (let q = 0; q < 6; q++) { const a = (q / 6) * 6.283; part('dbox', fx + Math.cos(a) * 0.6, fz + Math.sin(a) * 0.6, a, 0, 0.14, 0, 0.3, 0.28, 0.3); } crate(x + 3.2, z + 1.5, rng() * 3, 0.6); folk.push({ x: x + 2.6 * Math.cos(ry), z: z - 2.6 * Math.sin(ry) + 2.4, ry: R(0, 6), model: ['walker_c', 'walker_a'][slot % 2], kind: 'peasant', wander: 5, scale: 0.92 }); }
      else if (kind === 'stump') { for (let q = 0; q < 3; q++) part('dbox', x + R(-2, 2), z + R(-2, 2), R(0, 6), 0, 0.3, 0, 0.9, 0.6, 0.9); part('box', x, z, ry + 0.4, 0, 0.3, 2.4, 3.6, 0.45, 0.45); obst.add(x, z, 1.6); }
      else { for (let q = 0; q < 4; q++) ref('boulder-cluster', x + R(-3.5, 3.5), z + R(-3.5, 3.5), R(0.6, 1.5)); obst.add(x, z, 1.6); }
    }
    // 4. Плотная посадка в полосе: деревья и кусты по обе стороны
    for (let i = 3; i < tp.length - 3; i++) for (const sd of [-1, 1]) {
      for (let q = 0; q < 5; q++) {
        const [x, z] = sideP(i, sd, R(8.5, 80)); const tx = x + R(-3, 3), tz = z + R(-3, 3);
        if (!clear(tx, tz, 2.5) || packNear(tx, tz, 5) || inHill(tx, tz, 1)) continue;
        const s = R(1.5, 2.5); ref(pick(['oak', 'oak', 'birch-gold', 'spruce', 'willow-green', 'rowan-copper', 'willow-pink', 'oak']), tx, tz, s); obst.add(tx, tz, 0.45 * s);
      }
      for (let q = 0; q < 8; q++) {
        const [x, z] = sideP(i, sd, R(6.5, 70)); const tx = x + R(-3, 3), tz = z + R(-3, 3);
        if (!clear(tx, tz, 0) || inHill(tx, tz, 0)) continue;
        ref(pick(['fern', 'sedge', 'meadow-flowers', 'fern', 'meadow-grass']), tx, tz, R(1.5, 2.9));
      }
    }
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
        obst.add(x, z, 2.1);
      }
      for (const a of [1.2, 2.6, 3.9, 5.2]) { const x = C.x + Math.cos(gate + a) * (RR - 3.4), z = C.z + Math.sin(gate + a) * (RR - 3.4), ry = -(gate + a) + PI / 2; part('box', x, z, ry, 0, 0.5, 0, 7, 1, 1.6); part('box', x, z, ry, 0, 1.3, 1.2, 7, 1, 1.4); obst.add(x, z, 2.6); }
      const ex = C.x + Math.cos(gate) * (RR + 7), ez = C.z + Math.sin(gate) * (RR + 7);
      sign(ex + Math.cos(gate + PI / 2) * 5, ez + Math.sin(gate + PI / 2) * 5, Math.atan2(Math.cos(gate), Math.sin(gate)), 'ЦИРК', 3.4);
      folk.push({ key: 'barker', x: ex - Math.cos(gate + PI / 2) * 4, z: ez - Math.sin(gate + PI / 2) * 4, ry: Math.atan2(Math.cos(gate), Math.sin(gate)), model: 'walker_b', kind: 'peasant', talk: true, name: 'Зазывала Фрол', title: 'Бродячий цирк' });
      for (const [a, d] of [[gate + 1.1, RR + 9], [gate - 1.2, RR + 9], [gate + 2.4, RR + 8]]) tent(C.x + Math.cos(a) * d, C.z + Math.sin(a) * d, a);
      wagon(C.x + Math.cos(gate + 0.55) * (RR + 10), C.z + Math.sin(gate + 0.55) * (RR + 10), gate); barrel(ex + 3, ez + 4); crate(ex - 6, ez - 3, 0.5);
      lamp(C.x + Math.cos(gate - 0.24) * (RR + 1.5), C.z + Math.sin(gate - 0.24) * (RR + 1.5)); lamp(C.x + Math.cos(gate + 0.24) * (RR + 1.5), C.z + Math.sin(gate + 0.24) * (RR + 1.5));
    }
    // ----- Остальные зоны острова: у каждой свой набор -----
    {
      G.cocoon = [new THREE.SphereGeometry(1, 8, 6), std({ color: 0xe8e6dc, roughness: 1 })]; G.sbox = [new THREE.BoxGeometry(1, 1, 1), stone]; G.hut = [new THREE.ConeGeometry(1, 1, 7), std({ color: 0x6a4a2c, flatShading: true })];
      const ok2 = (x, z, pad) => !blocked(x, z, pad) && !inField(x, z) && !inHill(x, z, 1);
      const hayAt = (x, z) => { const s = R(1.2, 1.8); part('hayc', x, z, 0, 0, 1.2 * s, 0, 1.5 * s, 2.4 * s, 1.5 * s); obst.add(x, z, 1.4 * s); };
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
  // ----- Озёра: вода, камыш и камни по берегу, ивы -----
  const pondMat = new THREE.MeshStandardMaterial({ color: 0x46b8c4, roughness: 0.1, metalness: 0.35, normalMap: ripple, normalScale: new THREE.Vector2(0.6, 0.6), transparent: true, opacity: 0.88 });
  const foamRing = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false }); foamRing.defines = { NO_TERRAIN: 1 };
  const deepMat = new THREE.MeshBasicMaterial({ color: 0x1f6f86, transparent: true, opacity: 0.45, depthWrite: false }); deepMat.defines = { NO_TERRAIN: 1 };
  pondMat.defines = { NO_TERRAIN: 1 };
  for (const p of PONDS) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(p.r + 3, 40), pondMat);
    w.rotation.x = -PI / 2; w.position.set(p.x, -0.42, p.z); w.receiveShadow = true; w.renderOrder = 4;
    scene.add(w);
    w.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (p.r / 9); });      // рябь одного масштаба на озёрах разного размера
    const fr = new THREE.Mesh(new THREE.RingGeometry(p.r + 0.1, p.r + 1.3, 48), foamRing); fr.rotation.x = -PI / 2; fr.position.set(p.x, -0.4, p.z); fr.renderOrder = 5; scene.add(fr);      // пена у берега
    const dp = new THREE.Mesh(new THREE.CircleGeometry(p.r * 0.62, 32), deepMat); dp.rotation.x = -PI / 2; dp.position.set(p.x, -0.41, p.z); dp.renderOrder = 5; scene.add(dp);      // тёмная глубина в середине
    for (let a = 0; a < 6.283; a += 1.15) obst.add(p.x + Math.cos(a) * p.r * 0.5, p.z + Math.sin(a) * p.r * 0.5, p.r * 0.42);
    obst.add(p.x, p.z, p.r * 0.5);
    for (let i = 0; i < p.r * 5; i++) {
      const a = rng() * 6.283, d = p.r + R(-1.5, 3.5), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, r = rng();
      ref(r < 0.7 ? 'sedge' : r < 0.9 ? 'boulder-cluster' : 'fern', x, z, r < 0.7 ? R(1.5, 2.6) : R(0.6, 1.4));
    }
    for (let i = 0; i < 4; i++) { const a = rng() * 6.283, d = p.r + R(5, 10), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, s = R(1.9, 2.6); if (distToRoads(x, z) < 8) continue; ref(i % 2 ? 'willow-green' : 'willow-pink', x, z, s); obst.add(x, z, 0.9); }
    { const a = rng() * 6.283, x = p.x + Math.cos(a) * (p.r + 6), z = p.z + Math.sin(a) * (p.r + 6), s = R(1, 1.5); ref('cliff-terrace', x, z, s, a + PI / 2, s); obst.add(x, z, s * 2.2); }
  }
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
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(W, D, 6, 4), soil); bed.rotation.set(-PI / 2, 0, gry); bed.position.set(gx, 0.06, gz); bed.receiveShadow = true; bed.renderOrder = 3; scene.add(bed);
    for (let v = -D / 2 + 1.4; v < D / 2 - 0.5; v += 1.5) for (let u = -W / 2 + 1.2; u < W / 2 - 0.6; u += 1.25) { const [x, z] = g2w(u + R(-0.15, 0.15), v); crops[Math.floor((v + D) / 3) % 2].push([x, z, R(0.8, 1.25)]); }
    for (const [u, v, ry, len] of [[-W / 2 - 0.6, -2.8, PI / 2, 1], [-W / 2 - 0.6, 2.8, PI / 2, 1], [W / 2 + 0.6, -2.8, PI / 2, 1], [W / 2 + 0.6, 2.8, PI / 2, 1], [-4.6, -D / 2 - 0.6, 0, 1], [0.6, -D / 2 - 0.6, 0, 1], [5.4, -D / 2 - 0.6, 0, 1], [-4.6, D / 2 + 0.6, 0, 1], [5.4, D / 2 + 0.6, 0, 1]]) {
      const [x, z] = g2w(u, v); ref('low-stone-wall', x, z, 1.25 * len, gry + ry); obst.add(x, z, 2.2);
    }
    for (let k = 0; k < 3; k++) { const [x, z] = at2(5.55 + k * 0.22, 19 + (k % 2) * 4), s = R(1.3, 1.9); add(new THREE.ConeGeometry(1.5 * s, 2.4 * s, 9), hay, x, 1.2 * s, z); obst.add(x, z, 1.4 * s); }
    { const [x, z] = at2(0.75, 9); barrel(x, z); const [x2, z2] = at2(0.95, 10); crate(x2, z2, rng() * 3); const [x3, z3] = at2(0.75, 23), s = R(1.9, 2.4); ref('oak', x3, z3, s); obst.add(x3, z3, 0.9); const [x4, z4] = at2(3.75, 22); ref('willow-pink', x4, z4, 1.3); obst.add(x4, z4, 0.6); }
    for (let k = 0; k < 14; k++) { const a = rng() * 6.283, d = R(17, 26), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; ref(pick(['meadow-flowers', 'fern', 'sedge']), x, z, R(1.5, 2.4)); }
  });
  [cabbage, pumpkin].forEach((mat, i) => {
    if (!crops[i].length) return;
    const im = new THREE.InstancedMesh(cropGeo, mat, crops[i].length);
    crops[i].forEach(([x, z, s], k) => { local.position.set(x, 0.28, z); local.rotation.set(0, rng() * 6, 0); local.scale.set(s, s * 0.85, s); local.updateMatrix(); im.setMatrixAt(k, local.matrix); });
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  });
  // ----- Ивовая переправа: ручей, мост, вешки, руины и ивы у стартового лагеря -----
  const cr = CROSSING, bridgeRy = Math.atan2(-cr.tz, cr.tx);
  const crossAt = (u, v) => [cr.x + cr.tx * u + cr.nx * v, cr.z + cr.tz * u + cr.nz * v];       // u: вдоль тропы, v: вдоль ручья
  const bcurve = new THREE.CatmullRomCurve3(BROOK.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.4);
  const streamTex = new THREE.TextureLoader().load('stream.png');
  streamTex.wrapS = streamTex.wrapT = THREE.RepeatWrapping; streamTex.colorSpace = THREE.SRGBColorSpace;
  {
    const n = 160, pts = bcurve.getSpacedPoints(n), pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, n)], o = pts[Math.max(i - 1, 0)], tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1, w = 5.2;
      pos.push(p.x - (tz / tl) * w, 0, p.z + (tx / tl) * w, p.x + (tz / tl) * w, 0, p.z - (tx / tl) * w);
      uv.push(0, i / 3, 1, i / 3);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    // вода ровная: рельеф к ней не применяется, она лежит ниже берегов
    const wm = new THREE.MeshStandardMaterial({ color: 0x4fc4c0, map: streamTex, roughness: 0.12, metalness: 0.3, normalMap: ripple, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    wm.defines = { NO_TERRAIN: 1 };
    const water = new THREE.Mesh(geo, wm);
    water.position.y = -0.4; water.receiveShadow = true; water.renderOrder = 4; water.frustumCulled = false;
    scene.add(water);
    // берега: осока, валуны, уступы и ивы вдоль всего ручья
    for (let i = 2; i < n - 1; i++) {
      const p = pts[i], q = pts[i + 1], tx = q.x - p.x, tz = q.z - p.z, tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
      const far = Math.hypot(p.x - cr.x, p.z - cr.z);
      for (const side of [-1, 1]) {
        if (far < 13) continue;                               // у моста берега оформлены отдельно
        if (rng() < 0.8) ref('sedge', p.x + nx * side * R(4.2, 6.5), p.z + nz * side * R(4.2, 6.5), R(1.3, 2.2));
        if (rng() < 0.22) ref('boulder-cluster', p.x + nx * side * R(2.5, 6), p.z + nz * side * R(2.5, 6), R(0.5, 1.3));
        if (rng() < 0.07) { const d = R(8, 11), s2 = R(0.8, 1.3), x = p.x + nx * side * d, z = p.z + nz * side * d; if (distToRoads(x, z) > 9) { ref('cliff-terrace', x, z, s2, Math.atan2(-tz, tx) + R(-0.4, 0.4), s2 * 0.7); obst.add(x, z, s2 * 2.2); } }
        if (rng() < 0.085) { const d = R(9, 16), s2 = R(1.9, 2.6), x = p.x + nx * side * d, z = p.z + nz * side * d; if (distToRoads(x, z) > 8 && Math.hypot(x - CAMP.x, z - CAMP.z) > 22) { ref(rng() < 0.6 ? 'willow-green' : 'willow-pink', x, z, s2); obst.add(x, z, 0.9); } }
      }
    }
  }
  {
    const S = cr.scale, set = (name, u, v, s, ry = bridgeRy, o = 0) => { const [x, z] = crossAt(u, v); ref(name, x, z, s, ry); if (o) obst.add(x, z, o); };
    for (const sd of [-1, 1]) {
      set('town-standard', sd * 9.6, -3.4, 1.7, bridgeRy + (sd > 0 ? 0 : Math.PI), 0.6);
      set('town-standard', sd * 9.6, 3.4, 1.7, bridgeRy + (sd > 0 ? 0 : Math.PI), 0.6);
      for (const u of [-5.5, -2.8, 0, 2.8, 5.5]) { const [x, z] = crossAt(u, sd * (0.92 * S + 0.5)); obst.add(x, z, 0.7); }      // перила: с моста в воду не шагнуть
    }
    set('wood-signpost', 15, -5.5, 1.6, bridgeRy + 0.6, 0.4);
    set('low-stone-wall', 17, 8.5, 1.5, bridgeRy + 0.5, 2.6); set('low-stone-wall', 23, 11.5, 1.3, bridgeRy + 0.9, 2.2); set('low-stone-wall', 28, 16, 1.1, bridgeRy + 1.2, 1.9);
    set('ruined-pillar', 20, 10.5, 1.6, bridgeRy, 0.9);
    set('low-stone-wall', -17, -9, 1.4, bridgeRy + 0.4, 2.4); set('low-stone-wall', -23, -11.5, 1.4, bridgeRy + 0.2, 2.4);
    set('ruined-gate', -27, -12.5, 1.9, bridgeRy + 0.3, 2.6);
    for (const [u, v, s, kind] of [[-12, 13, 2.4, 'willow-green'], [-20, 24, 2.0, 'willow-green'], [10, -15, 2.3, 'willow-pink'], [17, -27, 1.9, 'willow-pink'], [-9, -20, 2.1, 'willow-pink'], [12, 22, 2.2, 'willow-green'],
      [-26, 9, 2.0, 'oak'], [-34, 20, 1.8, 'oak'], [26, -9, 1.9, 'spruce'], [30, -16, 1.6, 'spruce'], [-30, -24, 1.9, 'spruce'], [24, 22, 1.5, 'birch-gold'], [-16, -30, 1.6, 'rowan-copper'], [33, 6, 1.5, 'rowan-copper']]) set(kind, u, v, s, rng() * 6.283, 0.9);
    for (const [u, v, s] of [[-11, 8, 1.3], [-13, 16, 1.0], [11, -9, 1.2], [12, -19, 0.9], [-12, -12, 1.0], [13, 12, 1.1]]) { set('cliff-terrace', u, v, s, bridgeRy + R(-0.5, 0.5)); const [x, z] = crossAt(u, v); obst.add(x, z, s * 2.2); }
    for (let i = 0; i < 26; i++) { const sd = rng() < 0.5 ? -1 : 1, v = sd * R(4, 22), u = (rng() < 0.5 ? -1 : 1) * R(6.5, 9.5); set(rng() < 0.6 ? 'boulder-cluster' : 'sedge', u, v, R(0.6, 1.3), rng() * 6.283); }
    for (let i = 0; i < 70; i++) { const u = R(-34, 34), v = R(-30, 30); const [x, z] = crossAt(u, v); if (distToRoads(x, z) < 6 || distToBrook(x, z) < 7) continue; ref(rng() < 0.5 ? 'meadow-flowers' : 'fern', x, z, R(1.4, 2.4)); }
  }
  // Сборка моделей набора. Мост стоит на своём месте без подъёма по рельефу: под ним земля уже поднята горбом.
  let refLib = null; const cover = [], smokes = [];
  // ----- Травяной ковёр и галька: мелочь на поверхности земли -----
  {
    const pos = [], col = [], nor = [];
    for (let b = 0; b < 7; b++) {                             // пучок из семи травинок
      const a = (b / 7) * 6.283 + rng(), r = 0.06 + rng() * 0.16, h = 0.42 + rng() * 0.4, bx = Math.cos(a) * r, bz = Math.sin(a) * r, w = 0.05;
      pos.push(bx - Math.sin(a) * w, 0, bz + Math.cos(a) * w, bx + Math.sin(a) * w, 0, bz - Math.cos(a) * w, bx * 2.3, h, bz * 2.3);
      col.push(0.72, 0.78, 0.7, 0.72, 0.78, 0.7, 1.18, 1.2, 1.0); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const tm = dress(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }), true, false);
    const TINT = [[0.52, 0.72, 0.3], [0.74, 0.74, 0.4], [0.42, 0.6, 0.3], [0.34, 0.5, 0.3]];      // трава луга, сухая, лесная, моховая
    const chunks = new Map(), gw = new Float32Array(8), nv = new THREE.Vector3(), tc = new THREE.Color();
    for (let i = 0; i < 130000; i++) {
      const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1150, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1150;
      if (!onIsland(x, z, 18) || Math.hypot(x - city.x, z - city.z) < city.r + 4) continue;
      groundNormal(x, z, nv); groundWeights(x, z, nv.y, gw);
      const grass = gw[0] + gw[1] * 0.55 + gw[2] * 0.6 + gw[3] * 0.45;
      if (rng() > grass * grass) continue;                    // на дворах, дорогах, песке и камне травы нет
      const k = `${Math.floor(x / CH)},${Math.floor(z / CH)}`;
      if (!chunks.has(k)) chunks.set(k, []);
      const sc = 1.1 + rng() * 1.3, t = [0, 1, 2].map((c) => (gw[0] * TINT[0][c] + gw[1] * TINT[1][c] + gw[2] * TINT[2][c] + gw[3] * TINT[3][c]) / (gw[0] + gw[1] + gw[2] + gw[3]) * (0.9 + rng() * 0.2));
      local.position.set(x, 0, z); local.rotation.set(0, rng() * 6.283, 0); local.scale.set(sc, sc * (0.8 + rng() * 0.5), sc); local.updateMatrix();
      chunks.get(k).push([local.matrix.clone(), t]);
    }
    for (const list of chunks.values()) {
      const im = new THREE.InstancedMesh(tg, tm, list.length);
      list.forEach(([m, t], i) => { im.setMatrixAt(i, m); im.setColorAt(i, tc.setRGB(t[0], t[1], t[2], THREE.SRGBColorSpace)); });
      im.receiveShadow = true; im.computeBoundingSphere(); im.boundingSphere.radius += 14; scene.add(im); cover.push(im);
    }
    // галька у воды: озёра и ручей
    const pebG = new THREE.IcosahedronGeometry(0.3, 0), pebM = std({ color: 0xd8d0c2, flatShading: true }), pebs = [];
    for (const p of PONDS) for (let i = 0; i < p.r * 5; i++) { const a = rng() * 6.283, d = p.r + R(-0.5, 5); pebs.push([p.x + Math.cos(a) * d, p.z + Math.sin(a) * d]); }
    for (let k = 1; k < BRK.length; k++) for (let i = 0; i < 70; i++) { const t = rng(), [ax, az] = BRK[k - 1], [bx, bz] = BRK[k], sd = rng() < 0.5 ? -1 : 1, l = Math.hypot(bx - ax, bz - az), o = R(4.5, 9) * sd; pebs.push([ax + (bx - ax) * t - ((bz - az) / l) * o, az + (bz - az) * t + ((bx - ax) / l) * o]); }
    const pim = new THREE.InstancedMesh(pebG, pebM, pebs.length);
    pebs.forEach(([x, z], i) => { const sc = R(0.5, 1.5); local.position.set(x, 0.05, z); local.rotation.set(R(0, 3), R(0, 6), 0); local.scale.set(sc, sc * 0.55, sc * R(0.7, 1.2)); local.updateMatrix(); pim.setMatrixAt(i, local.matrix); pim.setColorAt(i, tc.setHSL(0.09, 0.12, R(0.62, 0.86), THREE.SRGBColorSpace)); });
    pim.castShadow = pim.receiveShadow = true; pim.frustumCulled = false; scene.add(pim);
  }
  // Природа берётся из наборов KayKit; мост, вешки, руины и стенки остаются из сцены переправы: в KayKit их нет
  const KMAP = {                                             // имя в расстановке → [модели KayKit, высота, к которой они приводятся]
    oak: [['Tree_1_A', 'Tree_1_B', 'Tree_1_C'], 5.4], 'willow-green': [['Tree_3_A', 'Tree_3_B', 'Tree_3_C'], 5.0], 'willow-pink': [['Tree_3_B', 'Tree_1_B'], 4.6],
    spruce: [['Tree_2_B', 'Tree_2_C', 'Tree_2_D'], 6.2], 'birch-gold': [['Tree_4_A', 'Tree_4_B'], 5.8], 'rowan-copper': [['Tree_4_B', 'Tree_1_A', 'Tree_Bare_1_C'], 4.8],
    'boulder-cluster': [['Rock_1_G', 'Rock_3_G', 'Rock_2_C', 'Rock_3_K'], 1.5], 'cliff-terrace': [['Rock_1_J', 'Rock_3_M', 'Rock_2_E', 'Rock_3_Q', 'Rock_1_N'], 3.2],
    sedge: [['Grass_2_C', 'Grass_2_D'], 1.0], 'meadow-grass': [['Grass_1_C', 'Grass_1_D'], 0.6], 'meadow-flowers': [['Bush_4_B', 'Bush_2_B'], 0.6], fern: [['Bush_1_D', 'Bush_3_B', 'Bush_2_D', 'Bush_4_D', 'Bush_2_E'], 0.95],
  };
  Promise.all([loadProp(FILES.m_willow), loadProp(FILES.m_kaykit).catch((err) => { console.warn('Набор KayKit не загрузился, природа останется из сцены переправы:', err); return null; })]).then(([gltf, kk]) => {
    gltf.scene.updateMatrixWorld(true); kk?.scene.updateMatrixWorld(true);
    const inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), protos = {};
    const TREES = new Set(['willow-green', 'willow-pink', 'oak', 'spruce', 'birch-gold', 'rowan-copper']), PLANTS = new Set(['meadow-grass', 'meadow-flowers', 'sedge', 'fern']), dressed = new Map();
    const fade = (m, name) => { const tree = TREES.has(name), wind = m.name !== 'Surface' && (tree || PLANTS.has(name)), k = `${m.uuid}${tree}${wind}`; if (!tree && !wind) return m; if (!dressed.has(k)) dressed.set(k, dress(m, wind, tree)); return dressed.get(k); };
    const proto = (name) => {
      if (protos[name]) return protos[name];
      const node = gltf.scene.getObjectByName(name), out = [];
      if (!node) { console.warn('В наборе нет модели', name); return (protos[name] = out); }
      inv.copy(node.matrixWorld).invert();
      node.traverse((o) => { if (o.isMesh) { o.material.alphaToCoverage = false; out.push([o.geometry, fade(o.material, name), new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)]); } });
      return (protos[name] = out);
    };
    const small = new Set(['meadow-grass', 'meadow-flowers', 'sedge', 'fern']);
    const kcache = {};
    const protoK = (kname, name, h) => {                      // модель KayKit, приведённая к нужной высоте
      const key = kname + name;
      if (kcache[key]) return kcache[key];
      const node = kk.scene.getObjectByName(kname), out = [];
      if (node) node.traverse((o) => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const k = h / (o.geometry.boundingBox.max.y - Math.min(0, o.geometry.boundingBox.min.y) || 1); out.push([o.geometry, fade(o.material, name), new THREE.Matrix4().makeScale(k, k, k)]); });
      return (kcache[key] = out);
    };
    const jobs = [];
    for (const p of refs.values()) {
      const km = kk && KMAP[p.name];
      if (!km) { for (const part of proto(p.name)) jobs.push([p, p.list, part]); continue; }
      km[0].forEach((kname, vi) => { const sub = p.list.filter((_, i) => i % km[0].length === vi); if (sub.length) for (const part of protoK(kname, p.name, km[1])) jobs.push([p, sub, part]); });
    }
    for (const [p, list, [geo, mat, mm]] of jobs) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((matrix, i) => im.setMatrixAt(i, rel.multiplyMatrices(matrix, mm)));
      im.castShadow = !small.has(p.name); im.receiveShadow = true;
      im.computeBoundingSphere(); im.boundingSphere.radius += 14;
      scene.add(im);
      if (small.has(p.name)) cover.push(im);
    }
    // мягкая тень-пятно под каждым деревом: предметы перестают «висеть» над землёй
    {
      const blobTex = canvasTex(64, 64, (x, S) => { const g = x.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(20,34,18,0.62)'); g.addColorStop(0.6, 'rgba(20,34,18,0.3)'); g.addColorStop(1, 'rgba(20,34,18,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }, [1, 1]);
      const bm = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
      const bg = new THREE.PlaneGeometry(1, 1, 3, 3); bg.rotateX(-PI / 2);
      const S3 = new THREE.Vector3(), Pp = new THREE.Vector3(), Qq = new THREE.Quaternion(), I = new THREE.Quaternion();
      for (const p of refs.values()) {
        const r = TREES.has(p.name) ? 3.6 : p.name === 'cliff-terrace' ? 8 : p.name === 'boulder-cluster' ? 3.6 : 0;
        if (!r) continue;
        const im = new THREE.InstancedMesh(bg, bm, p.list.length);
        p.list.forEach((matrix, i) => { matrix.decompose(Pp, Qq, S3); im.setMatrixAt(i, rel.compose(Pp.setY(0.09), I, S3.set(r * S3.x, 1, r * S3.x))); });
        im.renderOrder = 3; im.computeBoundingSphere(); im.boundingSphere.radius += 14; scene.add(im); cover.push(im);
      }
    }
    const S = cr.scale, depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.defines = { NO_TERRAIN: 1 };
    for (const [geo, mat, mm] of proto('Walkable_Bridge')) {
      const m2 = mat.clone(); m2.defines = { ...(m2.defines || {}), NO_TERRAIN: 1 };
      const mesh = new THREE.Mesh(geo, m2);
      mesh.customDepthMaterial = depth;
      mesh.position.set(cr.x, 0.05, cr.z); mesh.rotation.y = bridgeRy; mesh.scale.setScalar(S); mesh.updateMatrix();
      mesh.matrix.multiply(mm); mesh.matrixAutoUpdate = false;
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      scene.add(mesh);
    }
    refLib = gltf;
    // места сбора: брёвна и руда из набора ресурсов KayKit
    if (kk) for (const nd of nodes) {
      const names = nd.type === 'wood' ? [['Wood_Log_Stack', 1.7, 0, 0]] : nd.type === 'mine' ? [['Stone_Chunks_Large', 2.4, 0, 0], ['Gold_Nuggets', 2.2, 0.5, 0.9], ['Iron_Nuggets', 2.2, -0.6, -0.5]] : null;
      if (!names) continue;
      nd.mesh.clear();
      for (const [kname, sc, ox, oz] of names) { const node = kk.scene.getObjectByName(kname); if (!node) continue; node.traverse((o) => { if (!o.isMesh) return; const m = new THREE.Mesh(o.geometry, o.material); m.scale.setScalar(sc); m.position.set(ox, 0, oz); m.castShadow = m.receiveShadow = true; nd.mesh.add(m); }); }
    }
  }).catch((err) => console.warn('Набор «Ивовая переправа» не загрузился: мир останется без новых деревьев и камней.', err));

  for (const p of parts.values()) {
    const [geo, mat] = G[p.name];
    const im = new THREE.InstancedMesh(geo, mat, p.list.length);
    p.list.forEach(([matrix, color], i) => { im.setMatrixAt(i, matrix); if (color) im.setColorAt(i, color); });
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    scene.add(im);
  }
  // полевые цветы на лугах, пастбищах и в садах
  const fp = [], fc = [], tones = [[1, 0.85, 0.2], [1, 0.45, 0.2], [0.75, 0.45, 1], [1, 1, 0.95], [1, 0.6, 0.75]];
  for (let i = 0; i < 1500; i++) {
    const cx = MAP_VIEW.cx + (rng() * 2 - 1) * 1100, cz = MAP_VIEW.cz + (rng() * 2 - 1) * 1100, id = zoneAt(cx, cz);
    if (!['s1', 's2', 'e1', 'w1', 'n1'].includes(id) || blocked(cx, cz, -2)) continue;
    const t = tones[(rng() * tones.length) | 0];
    for (let k = 0; k < 14; k++) { fp.push(cx + R(-1.8, 1.8), R(0.18, 0.38), cz + R(-1.8, 1.8)); fc.push(t[0], t[1], t[2]); }
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
  const flowers = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.26, vertexColors: true, map: canvasTex(32, 32, paintDot), alphaTest: 0.5 }));
  flowers.frustumCulled = false;
  scene.add(flowers);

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

  return { obst, emitters, fires, lights, gates, webTex, passages, fields, ripple, foamTex, foam, lamps, lampGlow, hills, streamTex, folk, nodes, cover, smokes: [...HAMLETS.flatMap((h) => [{ x: h.x, z: h.z + 12 }, { x: h.x - 10, z: h.z - 6 }]), ...STEADS.map((h) => ({ x: h.x, z: h.z }))] };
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
