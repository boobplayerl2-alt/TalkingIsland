// Основа Большой земли: земля по биомам, отмель, море, пена прибоя, дороги и невидимая стена берега.
// Вызывается из js/world/mainland.js. Форма берега и границы районов: js/mainland-data.js, рельеф: js/terrain-mainland.js.
//
// Земля устроена как на острове (js/world/land.js, js/ground.js): плитки 250×250 с сеткой через 4 шага,
// высоту добавляет шейдер рельефа, а восемь материалов смешиваются по весам вершин. Материалы здесь свои:
//   0 песок · 1 сухая степь · 2 утоптанная земля · 3 хвойная подстилка · 4 снег · 5 лёд · 6 пепел · 7 камень
import * as THREE from 'three';
import { MAIN, HARBOR, OUTPOSTS, M_LAIRS, SIGNAL_FIRES, PIER_WALK, coastR, shoreDist, onMainland, mainZoneAt, rowZ1, rowZ2 } from '../mainland-data.js';
import { mainH, M_LAKES, M_BRIDGE, distToMRiver } from '../terrain-mainland.js';
import { noise } from '../ground.js';
import { canvasTex, paintDirtRoad, PI } from './paint.js';

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const SAND = 0, STEPPE = 1, EARTH = 2, TAIGA = 3, SNOW = 4, ICE = 5, ASH = 6, ROCK = 7;
// основной материал района и чем его разбавлять пятнами: [материал, доля]
const ZONE_MAT = {
  harbor: [EARTH], m1: [SAND, [STEPPE, 0.55]], m2: [STEPPE, [EARTH, 0.6]], m3: [EARTH, [STEPPE, 0.7]],
  m4: [TAIGA, [SNOW, 0.6]], m5: [SNOW, [ROCK, 0.35]], m6: [SNOW, [ICE, 0.9]],
  m7: [ASH, [STEPPE, 0.3]], m8: [ASH, [EARTH, 0.4]], m9: [ROCK, [ASH, 0.8]],
};
const YARDS = [
  [HARBOR.x, HARBOR.z, HARBOR.r + 4, EARTH], ...OUTPOSTS.map((o) => [o.x, o.z, o.r, EARTH]),
  [M_LAIRS.orc_camp.x, M_LAIRS.orc_camp.z, M_LAIRS.orc_camp.r, EARTH], [M_LAIRS.glacier.x, M_LAIRS.glacier.z, M_LAIRS.glacier.r, ICE], [M_LAIRS.citadel.x, M_LAIRS.citadel.z, M_LAIRS.citadel.r, ROCK],
  ...SIGNAL_FIRES.map((f) => [f.x, f.z, 6, ASH]),
];

// Веса восьми материалов в точке. ny — вертикальная составляющая нормали, h — высота, road — расстояние до дороги.
export function mainWeights(x, z, ny, h, road, out) {
  out.fill(0);
  const dx = x - MAIN.x, dz = z - MAIN.z;
  const n1 = noise(x * 0.045, z * 0.045), n2 = noise(z * 0.05 + 40, x * 0.05 - 17), n3 = noise(x * 0.017 + 9, z * 0.017 - 3), fine = noise(x * 0.23, z * 0.23);
  const add = (i, w) => { if (w <= 0) return; const k = Math.min(1, w); for (let j = 0; j < 8; j++) out[j] *= 1 - k; out[i] += k; };
  // район: четыре пробы со сдвигом по шуму — граница идёт языками
  const jx = (n1 - 0.5) * 40, jz = (n2 - 0.5) * 40;
  let patch = 0, patchMat = -1;
  for (const [ox, oz] of [[10, 0], [-10, 0], [0, 10], [0, -10]]) {
    const zm = ZONE_MAT[mainZoneAt(x + ox + jx, z + oz + jz)];
    out[zm[0]] += 0.25;
    if (zm[1]) { patchMat = zm[1][0]; patch += zm[1][1] * 0.25; }
  }
  if (patchMat >= 0) add(patchMat, patch * smooth(0.48, 0.7, n3 * 0.65 + n2 * 0.35));
  const south = smooth(-40, 40, dz - rowZ1(dx)), north = 1 - smooth(-40, 40, dz - rowZ2(dx)), mid = 1 - south - north;
  const slope = 1 - ny;
  add(STEPPE, south * smooth(0.6, 0.85, n1) * out[SAND] * 0.6);                       // кочки травы на дюнах
  add(SNOW, mid * smooth(8, 12.5, h + (fine - 0.5) * 2) * 0.85);                      // в кряжах всё, что повыше, под снегом
  // предгорья: вдоль валов между поясами — полоса камня и осыпей, снег и пепел заходят на неё языками
  { const q1 = (dz - rowZ1(dx)) / 46, q2 = (dz - rowZ2(dx)) / 42, foot = Math.max(Math.exp(-q1 * q1), Math.exp(-q2 * q2));
    add(ROCK, foot * smooth(0.3, 0.62, n2 * 0.6 + fine * 0.4) * 0.8); add(q1 * q1 < q2 * q2 ? STEPPE : ASH, foot * smooth(0.55, 0.8, n1) * 0.5); }
  add(SNOW, (1 - north) * smooth(9.5, 12.5, h + (fine - 0.5) * 1.5) * smooth(60, 20, Math.abs(dz - rowZ1(dx))));      // снежная шапка на валу у заставы
  add(ICE, mid * out[SNOW] * smooth(0.0, 0.012, 0.012 - slope) * smooth(0.6, 0.8, n2) * 0.5);      // ровные места на снегу блестят льдом
  add(ASH, north * smooth(0.55, 0.8, n1) * 0.5);
  add(ROCK, smooth(0.05, 0.13, slope + (fine - 0.5) * 0.03) * (0.75 + 0.25 * (1 - south)));       // крутые склоны — голый камень
  // дворы: гавань, заставы, логова
  for (const [yx, yz, r, mat] of YARDS) { const d = Math.hypot(x - yx, z - yz); if (d < r + 10) add(mat, (1 - smooth(r - 6, r + 6, d + (fine - 0.5) * 8)) * 0.95); }
  add(EARTH, (1 - smooth(3.6, 8.5, road + (fine - 0.5) * 4)) * 0.9);                  // дорога и её обочины
  // вода: у реки галька и песок (в кряжах лёд), у озёр кайма по поясу, замёрзшее озеро — лёд
  { const rd = distToMRiver(x, z); if (rd < 13) { add(south > 0.5 ? SAND : mid > 0.5 ? SNOW : ASH, 1 - smooth(7, 12, rd + (fine - 0.5) * 4)); add(ROCK, (1 - smooth(2.5, 7.5, rd)) * 0.8); if (mid > 0.5) add(ICE, (1 - smooth(4, 8, rd)) * smooth(0.45, 0.7, n2) * 0.7); } }
  for (const l of M_LAKES) { const d = Math.hypot(x - l.x, z - l.z); if (d > l.r + 10) continue; if (l.frozen) { add(ICE, 1 - smooth(l.r + 1, l.r + 7, d + (fine - 0.5) * 4)); continue; }
    add(l.dead ? ASH : south > 0.5 ? SAND : ROCK, 1 - smooth(l.r + 1, l.r + 7, d + (fine - 0.5) * 4)); add(l.dead ? ROCK : south > 0.5 ? STEPPE : ROCK, (1 - smooth(l.r - 4, l.r + 1.5, d)) * 0.8); }
  // берег: на юге песок, в кряжах галька со льдом, на севере чёрный пепел и камень
  const sd = shoreDist(x, z), beach = 1 - smooth(8 + south * 16, 22 + south * 22, sd + (n1 - 0.5) * 14);
  if (beach > 0) { add(south > 0.5 ? SAND : north > 0.5 ? ASH : ROCK, beach); if (mid > 0.5) add(ICE, beach * smooth(0.5, 0.75, n2) * 0.7); if (north > 0.5) add(ROCK, beach * smooth(0.45, 0.7, n2)); }
  let sum = 0; for (let j = 0; j < 8; j++) sum += out[j];
  for (let j = 0; j < 8; j++) out[j] /= sum || 1;
  return out;
}

// ----- текстуры материалов: рисуются кодом, 256×256, бесшовные -----
function paint(i) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), R = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0];
  const wrap = (fn) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.save(); x.translate(ox, oy); fn(); x.restore(); } };
  const base = (col) => { x.fillStyle = col; x.fillRect(0, 0, S, S); };
  const blots = (n, cols, r0, r1, a0, a1) => { for (let k = 0; k < n; k++) { const px = R(0, S), py = R(0, S), rx = R(r0, r1), ry = rx * R(0.6, 1), rot = R(0, 3); x.globalAlpha = R(a0, a1); x.fillStyle = pick(cols); wrap(() => { x.beginPath(); x.ellipse(px, py, rx, ry, rot, 0, 7); x.fill(); }); } x.globalAlpha = 1; };
  const strokes = (n, cols, l0, l1, w, a0, a1, up) => { x.lineCap = 'round'; for (let k = 0; k < n; k++) { const px = R(0, S), py = R(0, S), a = up ? R(-0.5, 0.5) - Math.PI / 2 : R(0, 6.3), l = R(l0, l1); x.globalAlpha = R(a0, a1); x.strokeStyle = pick(cols); x.lineWidth = R(w * 0.6, w * 1.3); wrap(() => { x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }); } x.globalAlpha = 1; };
  const stones = (n, cols, r0, r1) => { for (let k = 0; k < n; k++) { const px = R(0, S), py = R(0, S), r = R(r0, r1), rot = R(0, 3), col = pick(cols); wrap(() => { x.fillStyle = 'rgba(0,0,0,0.22)'; x.beginPath(); x.ellipse(px + 1.5, py + 2, r, r * 0.8, rot, 0, 7); x.fill(); x.fillStyle = col; x.beginPath(); x.ellipse(px, py, r, r * 0.8, rot, 0, 7); x.fill(); }); } };
  const waves = (n, col, a, lw) => { for (let k = 0; k < n; k++) { const py = R(0, S), amp = R(3, 7), ph = R(0, 6); x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = lw; wrap(() => { x.beginPath(); for (let px = -10; px <= S + 10; px += 8) x.lineTo(px, py + Math.sin((px / S) * Math.PI * 4 + ph) * amp); x.stroke(); }); } x.globalAlpha = 1; };
  const cracks = (n, col, a, lw, len) => { x.lineJoin = 'round'; for (let k = 0; k < n; k++) { let px = R(0, S), py = R(0, S), ang = R(0, 6.3); const pts = [[px, py]]; for (let s = 0; s < len; s++) { ang += R(-0.7, 0.7); px += Math.cos(ang) * R(6, 14); py += Math.sin(ang) * R(6, 14); pts.push([px, py]); } x.globalAlpha = R(a * 0.6, a); x.strokeStyle = col; x.lineWidth = R(lw * 0.6, lw * 1.4); wrap(() => { x.beginPath(); pts.forEach(([qx, qy], q) => (q ? x.lineTo(qx, qy) : x.moveTo(qx, qy))); x.stroke(); }); } x.globalAlpha = 1; };
  if (i === SAND) { base('#dcc48a'); blots(60, ['#e8d49e', '#cfb67c', '#f0deae', '#c8ae74'], 12, 40, 0.14, 0.3); waves(11, '#b89e68', 0.22, 2); waves(7, '#f6e8be', 0.2, 1.6); blots(140, ['#a89060', '#f8eccc'], 0.7, 1.6, 0.35, 0.6); }
  else if (i === STEPPE) { base('#a89a58'); blots(60, ['#b8a866', '#948a4c', '#c4b274', '#8c8448'], 12, 40, 0.14, 0.3); strokes(900, ['#d0c284', '#8f8644', '#bcae64', '#7c7a40'], 5, 12, 1.5, 0.25, 0.6, true); blots(36, ['#7a6c3c', '#6e6436'], 2, 6, 0.2, 0.4); }
  else if (i === EARTH) { base('#96744c'); blots(70, ['#a8845a', '#84643e', '#b49066', '#7a5c3a'], 10, 36, 0.14, 0.32); strokes(130, ['#6e5234'], 6, 16, 1.6, 0.2, 0.4, false); stones(46, ['#b8a890', '#a09078', '#c8bca4'], 2, 4.5); blots(160, ['#5e4630', '#c8a878'], 0.8, 1.8, 0.4, 0.7); }
  else if (i === TAIGA) { base('#4a5e44'); blots(70, ['#56704c', '#3e5038', '#607a52', '#384a34'], 12, 40, 0.15, 0.35); strokes(1300, ['#7a6238', '#8a7244', '#5a4c2e', '#94804e'], 4, 8, 1, 0.3, 0.6, false); blots(36, ['#6a8a5a', '#78985e'], 5, 12, 0.22, 0.42); blots(24, ['#e8eef2'], 3, 9, 0.18, 0.4); }
  else if (i === SNOW) { base('#eef3f8'); blots(60, ['#ffffff', '#dfe8f2', '#f6f9fc', '#d2deec'], 14, 44, 0.16, 0.34); waves(9, '#c4d2e2', 0.2, 2.2); blots(110, ['#ffffff'], 0.8, 1.8, 0.5, 0.9); blots(18, ['#b8c8dc'], 4, 10, 0.12, 0.25); }
  else if (i === ICE) { base('#a8d0e6'); blots(50, ['#bfe0f0', '#8fbcd8', '#d4ecf6', '#7fb0d0'], 14, 46, 0.16, 0.34); cracks(22, '#eef8fc', 0.7, 1.4, 5); cracks(12, '#5c94b8', 0.45, 1.2, 4); blots(40, ['#ffffff'], 2, 6, 0.15, 0.35); }
  else if (i === ASH) { base('#585450'); blots(70, ['#66625c', '#48443f', '#726c66', '#3c3936'], 12, 42, 0.16, 0.34); strokes(260, ['#2c2a28', '#807a72'], 4, 10, 1.3, 0.2, 0.45, false); blots(150, ['#262422', '#8c867e'], 0.8, 2, 0.4, 0.7); blots(14, ['#7a3a22'], 1.5, 3.5, 0.35, 0.6); }
  else { base('#8c8882'); blots(50, ['#9c9892', '#7a7670', '#a8a49c', '#6c6862'], 14, 46, 0.16, 0.34); cracks(26, '#4e4a46', 0.5, 1.8, 5); stones(34, ['#a29e98', '#76726c', '#b4b0a8'], 4, 10); blots(60, ['#5c5854'], 1, 2.4, 0.3, 0.55); }
  return c;
}
function makeMainGroundMaterial() {
  const S = 256, data = new Uint8Array(S * S * 4 * 8);
  for (let i = 0; i < 8; i++) data.set(paint(i).getContext('2d').getImageData(0, 0, S, S).data, i * S * S * 4);
  const tex = new THREE.DataArrayTexture(data, S, S, 8);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSplat = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 splatA;\nattribute vec4 splatB;\nvarying vec4 vSA;\nvarying vec4 vSB;\nvarying vec2 vGuv;\nvarying float vGy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSA = splatA; vSB = splatB; vGuv = ( position.xz - vec2( ' + MAIN.x.toFixed(1) + ', ' + MAIN.z.toFixed(1) + ' ) ) * 0.085;');      // от центра материка: у больших координат мельчит точность
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', 'vGy = terrainH( position.xz );\n#include <project_vertex>');      // высота рельефа в вершине: нужна вырезу у причала
    sh.fragmentShader = ('precision highp sampler2DArray;\nuniform sampler2DArray uSplat;\nvarying vec4 vSA;\nvarying vec4 vSB;\nvarying vec2 vGuv;\nvarying float vGy;\n' + sh.fragmentShader).replace('#include <map_fragment>', `
      {
        vec2 g2 = vGuv * 0.31 + vec2(0.37, 0.11);             // вторая, крупная выборка: глаз не ловит повтор рисунка
        vec4 gs = vec4(0.0);
        #define GL(i, w) if (w > 0.004) gs += mix(texture(uSplat, vec3(vGuv, i)), texture(uSplat, vec3(g2, i)), 0.35) * w;
        GL(0.0, vSA.x) GL(1.0, vSA.y) GL(2.0, vSA.z) GL(3.0, vSA.w) GL(4.0, vSB.x) GL(5.0, vSB.y) GL(6.0, vSB.z) GL(7.0, vSB.w)
        diffuseColor.rgb *= gs.rgb;
        vec2 gw = vGuv / 0.085;                                // под мостом земля не рисуется: горб рельефа держит героя на настиле, а видно должно быть воду
        if (abs(gw.x - ${(M_BRIDGE.x - MAIN.x).toFixed(2)}) < 5.0 && abs(gw.y - ${(M_BRIDGE.z - MAIN.z).toFixed(2)}) < ${(M_BRIDGE.hw + 0.4).toFixed(2)}) discard;
        // у причала в море поднятая полоса земли тоже не рисуется: сетка земли крупнее настила, и полоса торчала бы из-под досок
        if (vGy > 0.02 && abs(gw.x - ${(PIER_WALK.x - MAIN.x).toFixed(2)}) < 7.0 && gw.y > ${(PIER_WALK.z0 + 16 - MAIN.z).toFixed(2)} && gw.y < ${(PIER_WALK.z1 + 6 - MAIN.z).toFixed(2)}) discard;
      }`);
  };
  mat.customProgramCacheKey = () => 'mainGround';
  return mat;
}

// свет для отмывки: тот же, что в js/terrain.js
const LX = -0.52, LY = 0.66, LZ = -0.54;

// roads — ломаные [[x, z], …]; distToRoads(x, z) — расстояние до ближайшей
export function buildMainGround(W, roads, distToRoads) {
  const { scene, std, obst } = W;
  const E = 60, X0 = MAIN.x - MAIN.hw - E, Z0 = MAIN.z - MAIN.hh - E, SW = (MAIN.hw + E) * 2, SH = (MAIN.hh + E) * 2;

  // ----- земля: плитки с весами материалов и запечённой отмывкой -----
  {
    const TILE = 250, SEG = 62, STEP = TILE / SEG, N = SEG + 3, mat = makeMainGroundMaterial(), gw = new Float32Array(8), hg = new Float32Array(N * N);
    for (let tz = 0; tz * TILE < SH; tz++) for (let tx = 0; tx * TILE < SW; tx++) {
      const ox = X0 + tx * TILE, oz = Z0 + tz * TILE;
      let land = false;
      for (let i = 0; i <= 5 && !land; i++) for (let j = 0; j <= 5; j++) if (onMainland(ox + (i / 5) * TILE, oz + (j / 5) * TILE, -34)) { land = true; break; }
      if (!land) continue;
      // высоты считаем один раз, с каймой в одну клетку: нормали берём разностью соседей
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) hg[j * N + i] = mainH(ox + (i - 1) * STEP, oz + (j - 1) * STEP);
      const pos = [], nor = [], col = [], idx = [], sa = [], sb = [], n1 = SEG + 1;
      for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) {
        const x = ox + i * STEP, z = oz + j * STEP, k = (j + 1) * N + i + 1, h = hg[k];
        let nx = hg[k - 1] - hg[k + 1], ny = 2 * STEP, nz = hg[k - N] - hg[k + N];
        const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
        const d = (nx * LX + ny * LY + nz * LZ) / LY, sh = Math.min(1.2, Math.max(0.45, 1 + (d - 1) * 1.8)) * (0.95 + 0.012 * h);
        const tone = sh * (0.93 + noise(x * 0.021, z * 0.021) * 0.14);
        const dx = x - MAIN.x, dz = z - MAIN.z, south = smooth(-60, 60, dz - rowZ1(dx)), north = 1 - smooth(-60, 60, dz - rowZ2(dx)), mid = 1 - south - north;
        const dark = north * (mainZoneAt(x, z) === 'm9' ? 1 : 0.6);
        col.push(tone * (1 + 0.03 * south - 0.05 * mid - 0.24 * dark), tone * (1 - 0.01 * mid - 0.3 * dark), tone * (0.97 - 0.05 * south + 0.05 * mid - 0.2 * dark));
        mainWeights(x, z, ny, h, distToRoads(x, z), gw); sa.push(gw[0], gw[1], gw[2], gw[3]); sb.push(gw[4], gw[5], gw[6], gw[7]);
        pos.push(x, 0, z); nor.push(nx, ny, nz);
      }
      for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * n1 + i; idx.push(a, a + n1, a + 1, a + 1, a + n1, a + n1 + 1); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setAttribute('splatA', new THREE.Float32BufferAttribute(sa, 4)); geo.setAttribute('splatB', new THREE.Float32BufferAttribute(sb, 4));
      geo.setIndex(idx);
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(ox + TILE / 2, 8, oz + TILE / 2), TILE * 0.72 + 24);
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; scene.add(m);
    }
  }

  // ----- дно и море вокруг: та же вода, что у острова -----
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(SW + 1600, SH + 1600), std({ color: 0x2f4a3a, roughness: 1 }));
  bed.rotation.x = -PI / 2; bed.position.set(MAIN.x, -3, MAIN.z); scene.add(bed);
  const CN = 480, ring = (pad) => Array.from({ length: CN + 1 }, (_, i) => { const a = (i / CN) * PI * 2, r = coastR(a) + pad; return [MAIN.x + Math.cos(a) * r, MAIN.z + Math.sin(a) * r]; });
  if (W.water) {
    const sea = new THREE.Shape(), F = 800;
    sea.moveTo(MAIN.x - MAIN.hw - F, MAIN.z - MAIN.hh - F); sea.lineTo(MAIN.x + MAIN.hw + F, MAIN.z - MAIN.hh - F); sea.lineTo(MAIN.x + MAIN.hw + F, MAIN.z + MAIN.hh + F); sea.lineTo(MAIN.x - MAIN.hw - F, MAIN.z + MAIN.hh + F); sea.closePath();
    const hole = new THREE.Path();
    ring(4).forEach(([hx, hz], i) => (i ? hole.lineTo(hx, hz) : hole.moveTo(hx, hz)));
    sea.holes.push(hole);
    const water = new THREE.Mesh(new THREE.ShapeGeometry(sea), W.water.material);
    water.rotation.x = PI / 2; water.position.y = 0.06; water.renderOrder = 5;
    scene.add(water);
  }
  // пена прибоя: лента вдоль берега, текстура общая с островом и ползёт к суше вместе с ней
  if (W.foamTex) {
    const inner = ring(1.5), outer = ring(13), fpos = [], fuv = [], fidx = [];
    for (let i = 0; i <= CN; i++) {
      fpos.push(inner[i][0], 0, inner[i][1], outer[i][0], 0, outer[i][1]); fuv.push(i / 2.5, 0, i / 2.5, 1);
      if (i < CN) fidx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3)); fgeo.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2)); fgeo.setIndex(fidx);
    const foam = new THREE.Mesh(fgeo, W.foam?.material ?? new THREE.MeshBasicMaterial({ map: W.foamTex, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    foam.position.y = 0.09; foam.renderOrder = 6; scene.add(foam);
  }
  // берег — невидимая стена: за край суши не выйти
  for (const [wx, wz] of ring(-8)) { if (Math.abs(wx - PIER_WALK.x) < 9 && wz > PIER_WALK.z0 - 20) continue; obst.add(wx, wz, 6, true); }      // у причала в стене проход
  { const P = PIER_WALK;                                    // перила причала и его торец: с настила в воду не сойти
    for (let z = P.z0 - 10; z <= P.z1; z += 2.4) { if (shoreDist(P.x, z) > 9) continue; for (const side of [-1, 1]) obst.add(P.x + side * (P.hw + 1.5), z, 1.3); }
    for (const dx of [-1.6, 0, 1.6]) obst.add(P.x + dx, P.z1 + 0.6, 1.3);
    for (const side of [-1, 1]) for (let x = P.hw + 3.5; x < 12; x += 2.6) { let z = P.z0 - 20; while (shoreDist(P.x + side * x, z) > 5) z += 1; obst.add(P.x + side * x, z + 3, 2.2); } }      // кромка берега по бокам от причала

  // ----- дороги: ленты вдоль ломаных, на снегу и пепле темнее и холоднее -----
  const roadMat = std({ map: canvasTex(256, 512, paintDirtRoad, [1, 1]), transparent: true, depthWrite: false, roughness: 1, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  for (const road of roads) {
    const curve = new THREE.CatmullRomCurve3(road.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.3);
    const n = Math.ceil(curve.getLength() / 2.5), pts = curve.getSpacedPoints(n), pos = [], uv = [], col = [], idx = [], w = 3.6;
    let dist = 0;
    for (let i = 0; i <= n; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, n)], o = pts[Math.max(i - 1, 0)], tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1;
      if (i > 0) dist += p.distanceTo(pts[i - 1]);
      pos.push(p.x - (tz / tl) * w, 0, p.z + (tx / tl) * w, p.x + (tz / tl) * w, 0, p.z - (tx / tl) * w); uv.push(0, dist / 11, 1, dist / 11);
      const dx = p.x - MAIN.x, dz = p.z - MAIN.z, south = smooth(-40, 40, dz - rowZ1(dx)), north = 1 - smooth(-40, 40, dz - rowZ2(dx)), mid = 1 - south - north;
      const r = 1 - 0.2 * mid - 0.5 * north, g = 1 - 0.12 * mid - 0.5 * north, b = 1 + 0.06 * mid - 0.42 * north;
      col.push(r, g, b, r, g, b);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, roadMat); m.position.y = 0.08; m.receiveShadow = true; m.renderOrder = 2; scene.add(m);
  }
}
