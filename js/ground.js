// ============================================================================
//  ЗЕМЛЯ. Восемь материалов смешиваются по карте весов. Вес каждого материала
//  считается для вершины сетки земли по правилам: зона, крутизна, высота,
//  соседство с водой, жильём, дорогами и тропинками. Смешивает шейдер.
//  Чтобы заменить нарисованные кодом текстуры своими, положите файлы рядом с
//  index.html и перечислите их в GROUND_FILES (порядок как в MATERIALS).
// ============================================================================
import * as THREE from 'three';
import { CONFIG, ZONES, TRAIL, CAMP, LAIRS, zoneAt, onIsland, distToRoads, distToBrook, HAMLETS, PONDS, CAMPSITES, STEADS, CIRCUS } from './data.js';
import { groundH } from './terrain.js';

export const MATERIALS = ['meadow', 'dry', 'forest', 'moss', 'dirt', 'sand', 'gravel', 'rock'];
export const GROUND_FILES = null;                           // например: ['meadow.png', 'dry.png', ...] — восемь бесшовных картинок
const ZONE_MAT = { city: 0, s1: 0, s2: 0, e1: 0, w1: 0, n1: 2, n2: 2, n3: 3, e2: 1, w2: 1, s3: 1, w3: 6, w4: 6 };
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Плавный шум: чтобы границы материалов шли языками, а не по линейке
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return (hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u) * (1 - v) + (hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u) * v;
}

// Тропинки: от каменной тропы к каждому хутору, усадьбе, привалу, озеру и цирку
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
export const PATHS = [];
for (const s of [...HAMLETS, ...STEADS, ...CAMPSITES, CIRCUS, ...PONDS]) {
  let best = TRAIL[0], bd = 1e9;
  for (const p of TRAIL) { const d = Math.hypot(p[0] - s.x, p[1] - s.z); if (d < bd) { bd = d; best = p; } }
  const mx = (best[0] + s.x) / 2 + (noise(s.x * 0.1, s.z * 0.1) - 0.5) * bd * 0.35, mz = (best[1] + s.z) / 2 + (noise(s.z * 0.1, s.x * 0.1) - 0.5) * bd * 0.35;
  PATHS.push([best[0], best[1], mx, mz], [mx, mz, s.x, s.z]);
}
const PX = PATHS.map((p) => [Math.min(p[0], p[2]) - 5, Math.max(p[0], p[2]) + 5, Math.min(p[1], p[3]) - 5, Math.max(p[1], p[3]) + 5]);
export function distToPaths(x, z) {
  let best = 1e9;
  for (let i = 0; i < PATHS.length; i++) { const b = PX[i]; if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue; const p = PATHS[i]; best = Math.min(best, segDist(x, z, p[0], p[1], p[2], p[3])); }
  return best;
}
const YARDS = [...HAMLETS.map((h) => [h.x, h.z, h.r - 4]), ...STEADS.map((h) => [h.x, h.z, h.r]), ...CAMPSITES.map((h) => [h.x, h.z, h.r - 2]), [CIRCUS.x, CIRCUS.z, 34], [CAMP.x, CAMP.z, 15], [LAIRS.gremlin.x, LAIRS.gremlin.z, LAIRS.gremlin.r]];

// Веса восьми материалов в точке. ny — вертикальная составляющая нормали (1 = ровно). Результат в out[0..7], сумма 1.
export function groundWeights(x, z, ny, out) {
  out.fill(0);
  const n1 = noise(x * 0.045, z * 0.045), n2 = noise(z * 0.05 + 40, x * 0.05 - 17), fine = noise(x * 0.23, z * 0.23);
  // зона: четыре пробы со сдвигом по шуму, чтобы граница зон была неровной и широкой
  const jx = (n1 - 0.5) * 34, jz = (n2 - 0.5) * 34;
  for (const [ox, oz] of [[9, 0], [-9, 0], [0, 9], [0, -9]]) out[ZONE_MAT[zoneAt(x + ox + jx, z + oz + jz)] ?? 0] += 0.25;
  const h = groundH(x, z), slope = 1 - ny;
  const add = (i, w) => { if (w <= 0) return; const k = Math.min(1, w); for (let j = 0; j < 8; j++) out[j] *= 1 - k; out[i] += k; };
  // пятна сухой травы на лугах и мха в лесу: земля не бывает одного цвета
  add(1, (out[0] + out[2]) * smooth(0.62, 0.86, n2) * 0.7);
  add(3, out[2] * smooth(0.6, 0.85, n1) * 0.6);
  add(0, out[1] * smooth(0.66, 0.9, n1) * 0.5);
  add(1, smooth(5, 10, h) * 0.6);                           // макушки холмов выгорают
  add(1, smooth(0.015, 0.06, slope) * 0.7);                 // на склонах сухая трава,
  add(7, smooth(0.07, 0.15, slope + (fine - 0.5) * 0.03));  // на крутых — голый камень
  // дворы, привалы, арена, лагерь
  for (const [yx, yz, r] of YARDS) { const d = Math.hypot(x - yx, z - yz); if (d < r + 9) add(4, (1 - smooth(r - 5, r + 5, d + (fine - 0.5) * 7)) * 0.95); }
  // обочины дорог и тропинки
  add(4, (1 - smooth(4.5, 9, distToRoads(x, z) + (fine - 0.5) * 4)) * 0.85);
  add(4, 1 - smooth(1.1, 3.0, distToPaths(x, z) + (fine - 0.5) * 1.6));
  // песок: берег моря, озёра, ручей; у самой воды галька
  if (!onIsland(x, z, 30)) add(5, onIsland(x, z, 14) ? 0.6 + fine * 0.3 : 1);
  for (const p of PONDS) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r + 9) { add(5, 1 - smooth(p.r + 1, p.r + 7, d + (fine - 0.5) * 4)); add(6, (1 - smooth(p.r - 4, p.r + 1.5, d)) * 0.8); } }
  { const d = distToBrook(x, z); if (d < 14) { add(5, 1 - smooth(6, 11, d + (fine - 0.5) * 4)); add(6, (1 - smooth(2.5, 6.5, d)) * 0.8); } }
  if (Math.hypot(x - CONFIG.city.x, z - CONFIG.city.z) < CONFIG.city.r + 3) add(4, 0.38);      // дворы города: утоптанная земля с травой; улицы выложены плитами (js/world/town.js). Было: под городской брусчаткой
  let sum = 0; for (let j = 0; j < 8; j++) sum += out[j];
  for (let j = 0; j < 8; j++) out[j] /= sum || 1;
  return out;
}

// ----- Текстуры материалов: рисуются кодом, 256×256, бесшовные -----
function paint(i) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), R = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0];
  const wrap = (fn) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.save(); x.translate(ox, oy); fn(); x.restore(); } };
  const blots = (n, cols, r0, r1, a0, a1) => { for (let k = 0; k < n; k++) { const px = R(0, S), py = R(0, S), rx = R(r0, r1), ry = rx * R(0.6, 1), rot = R(0, 3); x.globalAlpha = R(a0, a1); x.fillStyle = pick(cols); wrap(() => { x.beginPath(); x.ellipse(px, py, rx, ry, rot, 0, 7); x.fill(); }); } x.globalAlpha = 1; };
  const strokes = (n, cols, l0, l1, w, a0, a1, up) => { x.lineCap = 'round'; for (let k = 0; k < n; k++) { const px = R(0, S), py = R(0, S), a = up ? R(-0.5, 0.5) - Math.PI / 2 : R(0, 6.3), l = R(l0, l1); x.globalAlpha = R(a0, a1); x.strokeStyle = pick(cols); x.lineWidth = R(w * 0.6, w * 1.3); wrap(() => { x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }); } x.globalAlpha = 1; };
  const stones = (n, cols, r0, r1) => { for (let k = 0; k < n; k++) { const px = R(0, S), py = R(0, S), r = R(r0, r1), rot = R(0, 3), col = pick(cols); wrap(() => { x.fillStyle = 'rgba(0,0,0,0.22)'; x.beginPath(); x.ellipse(px + 1.5, py + 2, r, r * 0.8, rot, 0, 7); x.fill(); x.fillStyle = col; x.beginPath(); x.ellipse(px, py, r, r * 0.78, rot, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.22)'; x.beginPath(); x.ellipse(px - r * 0.25, py - r * 0.25, r * 0.45, r * 0.3, rot, 0, 7); x.fill(); }); } };
  const base = (col) => { x.fillStyle = col; x.fillRect(0, 0, S, S); };
  if (i === 0) { base('#86a84a'); blots(60, ['#9ab95a', '#74993f', '#a9c468', '#6c9440'], 14, 44, 0.12, 0.3); strokes(900, ['#a8c466', '#6d963c', '#b9d078', '#5f8a36'], 5, 11, 1.6, 0.25, 0.6, true); blots(26, ['#f4f0d0', '#f0d86a', '#e8b0c8'], 1.2, 2.2, 0.7, 0.95); }
  else if (i === 1) { base('#b3b062'); blots(60, ['#c6c074', '#a09c52', '#d0c886', '#989a54'], 12, 40, 0.12, 0.3); strokes(800, ['#d8d090', '#a39a50', '#c2b868', '#8f9450'], 5, 12, 1.5, 0.25, 0.6, true); blots(30, ['#8a8448'], 2, 5, 0.2, 0.4); }
  else if (i === 2) { base('#6f8a48'); blots(70, ['#7f9a52', '#5f7a40', '#86884a', '#566e3c'], 12, 40, 0.14, 0.32); strokes(260, ['#8fa85a', '#5a783c'], 4, 9, 1.5, 0.25, 0.5, true); for (let k = 0; k < 130; k++) { const px = R(0, S), py = R(0, S), r = R(3, 6), rot = R(0, 6), col = pick(['#c9a84a', '#d8b858', '#b8863c', '#a8703a', '#e0c870']); x.globalAlpha = R(0.7, 0.95); wrap(() => { x.fillStyle = col; x.beginPath(); x.ellipse(px, py, r, r * 0.5, rot, 0, 7); x.fill(); }); } x.globalAlpha = 1; strokes(60, ['#6a4e30'], 8, 18, 1.4, 0.5, 0.8, false); }
  else if (i === 3) { base('#4f6a44'); blots(70, ['#5c7a4c', '#43593c', '#6a8650', '#3c5238'], 12, 40, 0.15, 0.35); strokes(1100, ['#7a6a40', '#8a7a4a', '#5a5234', '#6e8a54'], 4, 8, 1, 0.3, 0.6, false); blots(40, ['#7a9a5a', '#88a862'], 5, 12, 0.25, 0.45); }
  else if (i === 4) { base('#b39664'); blots(70, ['#c2a674', '#a08456', '#cdb284', '#96784e'], 10, 36, 0.14, 0.32); strokes(120, ['#8a6e46'], 6, 16, 1.6, 0.2, 0.4, false); stones(40, ['#cfc4ac', '#b8ac94', '#ded4bc'], 2, 4.5); blots(160, ['#7c6240', '#dcc494'], 0.8, 1.8, 0.4, 0.7); }
  else if (i === 5) { base('#dcc890'); blots(60, ['#e8d6a2', '#cfba80', '#f0e0b0', '#c6b078'], 12, 40, 0.14, 0.3); for (let k = 0; k < 9; k++) { const py = R(0, S), amp = R(3, 7); x.globalAlpha = 0.22; x.strokeStyle = '#b8a26c'; x.lineWidth = 2; wrap(() => { x.beginPath(); for (let px = -10; px <= S + 10; px += 8) x.lineTo(px, py + Math.sin(px * 0.049 * 2) * amp); x.stroke(); }); } x.globalAlpha = 1; blots(140, ['#b09a64', '#fff4d0'], 0.8, 1.6, 0.4, 0.7); stones(10, ['#f4ecd8', '#e0d4bc'], 2, 3.5); }
  else if (i === 6) { base('#a8a290'); blots(40, ['#b8b2a0', '#989280'], 14, 40, 0.15, 0.3); stones(190, ['#cfc8b8', '#b0a898', '#ddd6c6', '#9c968a', '#c2b6a0', '#8f8a80'], 4, 11); stones(120, ['#e4ded0', '#a8a094'], 2, 4); }
  else { base('#c9bfb2'); blots(50, ['#d6ccc0', '#b8aea2', '#e0d8cc', '#aaa096'], 14, 46, 0.16, 0.34); x.lineJoin = 'round'; for (let k = 0; k < 26; k++) { let px = R(0, S), py = R(0, S), a = R(0, 6.3); x.globalAlpha = R(0.3, 0.55); x.strokeStyle = '#857c72'; x.lineWidth = R(1, 2.4); const pts = [[px, py]]; for (let q = 0; q < 6; q++) { a += R(-0.7, 0.7); px += Math.cos(a) * R(8, 18); py += Math.sin(a) * R(8, 18); pts.push([px, py]); } wrap(() => { x.beginPath(); pts.forEach((p, q) => (q ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); }); } x.globalAlpha = 1; blots(30, ['#9aa878', '#a8b486'], 4, 10, 0.2, 0.4); }
  return c;
}

// Материал земли: массив из восьми текстур и смешивание по весам вершин
export function makeGroundMaterial() {
  const S = 256, data = new Uint8Array(S * S * 4 * 8);
  for (let i = 0; i < 8; i++) data.set(paint(i).getContext('2d').getImageData(0, 0, S, S).data, i * S * S * 4);
  const tex = new THREE.DataArrayTexture(data, S, S, 8);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  if (GROUND_FILES) GROUND_FILES.forEach((url, i) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.drawImage(im, 0, 0, S, S); data.set(x.getImageData(0, 0, S, S).data, i * S * S * 4); tex.needsUpdate = true; }; im.src = url; });
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSplat = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 splatA;\nattribute vec4 splatB;\nvarying vec4 vSA;\nvarying vec4 vSB;\nvarying vec2 vGuv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSA = splatA; vSB = splatB; vGuv = position.xz * 0.085;');
    sh.fragmentShader = ('precision highp sampler2DArray;\nuniform sampler2DArray uSplat;\nvarying vec4 vSA;\nvarying vec4 vSB;\nvarying vec2 vGuv;\n' + sh.fragmentShader).replace('#include <map_fragment>', `
      {
        vec2 g2 = vGuv * 0.31 + vec2(0.37, 0.11);             // вторая, крупная выборка: глаз не ловит повтор рисунка
        vec4 gs = vec4(0.0);
        #define GL(i, w) if (w > 0.004) gs += mix(texture(uSplat, vec3(vGuv, i)), texture(uSplat, vec3(g2, i)), 0.35) * w;
        GL(0.0, vSA.x) GL(1.0, vSA.y) GL(2.0, vSA.z) GL(3.0, vSA.w) GL(4.0, vSB.x) GL(5.0, vSB.y) GL(6.0, vSB.z) GL(7.0, vSB.w)
        diffuseColor.rgb *= gs.rgb;
      }`);
  };
  return mat;
}
