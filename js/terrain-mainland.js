// ============================================================================
//  РЕЛЬЕФ БОЛЬШОЙ ЗЕМЛИ. Часть js/terrain.js: та же идея — логика плоская, высоту
//  добавляет шейдер. Формула записана дважды: mainH (JS) и MAIN_GLSL (шейдер).
//  Меняете одну — меняйте вторую; сверка: tools/check-mainland-terrain.mjs.
//
//  Что где:
//   юг (Пограничье)     — дюны с гребнями в центре, плоские останцы пустошей на западе, пологие холмы стана на востоке;
//   кряж у заставы       — вал вдоль границы поясов, перевал прорезан площадкой «Заставы у кряжей»;
//   середина (кряжи)    — пологая марь в центре, острые гребни перевалов на западе, купола ледника на востоке;
//   вал у бастиона       — второй вал, перевал у «Последнего бастиона»;
//   север (Мёртвые земли) — низкие увалы пепельного леса, круглые курганы на западе, уступы цитадели на востоке.
//  Берег: на юге широкий пляж (земля поднимается за 80 шагов), на севере обрыв (за 34).
//  Вода: река Студёная течёт из Марева озера в мари на юг, прорезает вал ущельем и впадает в море западнее гавани;
//  четыре озера (одно замёрзшее: у него чаши нет, по льду ходят). Под мостом земля поднимается горбом по форме настила.
// ============================================================================
import { MAIN, HARBOR, OUTPOSTS, M_LAIRS, SIGNAL_FIRES, M_COAST, PIER_WALK, coastR, rowZ1, rowZ2, colXW, colXE } from './mainland-data.js';

// Ровные площадки: [x, z, радиус ровного места, радиус, где рельеф уже в полную силу]
export const M_FLATS = [
  [HARBOR.x, HARBOR.z, HARBOR.r + 8, HARBOR.r + 95],
  ...OUTPOSTS.map((o) => [o.x, o.z, o.r + 4, o.r + 78]),
  ...Object.values(M_LAIRS).map((l) => [l.x, l.z, l.r + 8, l.r + 80]),
  ...SIGNAL_FIRES.map((f) => [f.x, f.z, 7, 30]),
];
// Озёра: центр от середины материка, радиус. frozen — лёд вровень с берегом; dead — чёрная вода Мёртвых земель.
export const M_LAKES = [
  { id: 'tarn', name: 'Марево озеро', x: MAIN.x - 120, z: MAIN.z + 46, r: 20 },
  { id: 'oasis', name: 'Солёный ключ', x: MAIN.x + 150, z: MAIN.z + 520, r: 15 },
  { id: 'ice', name: 'Стылое зеркало', x: MAIN.x + 330, z: MAIN.z - 150, r: 26, frozen: true },
  { id: 'black', name: 'Чёрный омут', x: MAIN.x - 140, z: MAIN.z - 400, r: 17, dead: true },
];
// Река: опорные точки сглажены один раз (срезание углов), по получившейся ломаной считают и рельеф, и лента воды
const RIVER_KEYS = [[-120, 66], [-136, 130], [-106, 200], [-126, 270], [-170, 340], [-152, 430], [-190, 520], [-176, 610], [-194, 712]];
export const M_RIVER = (() => {
  const k = RIVER_KEYS, out = [k[0]];
  for (let i = 0; i < k.length - 1; i++) { const [ax, az] = k[i], [bx, bz] = k[i + 1]; if (i > 0) out.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25]); if (i < k.length - 2) out.push([ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]); }
  out.push(k[k.length - 1]);
  return out.map(([x, z]) => [MAIN.x + x, MAIN.z + z]);
})();
const RX0 = Math.min(...M_RIVER.map((p) => p[0])) - 42, RX1 = Math.max(...M_RIVER.map((p) => p[0])) + 42;
export function distToMRiver(x, z) {
  if (x < RX0 || x > RX1) return 1e9;
  let best = 1e9;
  for (let i = 1; i < M_RIVER.length; i++) {
    const [ax, az] = M_RIVER[i - 1], [bx, bz] = M_RIVER[i], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
// Мост: там, где река пересекает дорогу Пограничья (она идёт почти точно с запада на восток). Полудлина вдоль дороги, полуширина, высота горба.
export const M_BRIDGE = (() => { for (let i = 1; i < M_RIVER.length; i++) { const [ax, az] = M_RIVER[i - 1], [bx, bz] = M_RIVER[i], zr = MAIN.z + 414; if ((az - zr) * (bz - zr) <= 0) { const t = (zr - az) / (bz - az); return { x: ax + (bx - ax) * t, z: zr, hl: 7.7, hw: 4.6, top: 2.0 }; } } return null; })();
const LAKE_DEPTH = 1.5, BED = 1.0, BANK = 6.5, VALLEY = 40;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// настил причала: узкая полоса земли под досками, чтобы герой шёл по причалу, а не по дну
const PW = PIER_WALK;
function pierH(x, z) {
  const ax = Math.abs(x - PW.x);
  if (ax > PW.hw + 0.5 || z < PW.z0 || z > PW.z1) return -1e9;      // вне причала горба нет
  return PW.top * (1 - smooth(PW.hw - 0.1, PW.hw + 0.5, ax)) * smooth(PW.z0, PW.z0 + 6, z) * (1 - smooth(PW.z1 - 1.5, PW.z1, z));
}
export function mainH(x, z) {
  let h = mainWet(x, z);
  const ph = pierH(x, z);
  return ph > h ? ph : h;
}
function mainWet(x, z) {
  let h = mainBase(x, z);
  for (const l of M_LAKES) {
    const d = Math.hypot(x - l.x, z - l.z);
    if (d > l.r + 30) continue;
    h *= smooth(l.r + 2, l.r + 30, d);
    if (!l.frozen) h -= LAKE_DEPTH * (1 - smooth(l.r * 0.55, l.r + 1.5, d));
  }
  const d = distToMRiver(x, z);
  if (d < VALLEY && coastR(Math.atan2(z - MAIN.z, x - MAIN.x)) - Math.hypot(x - MAIN.x, z - MAIN.z) > 0) {
    if (h > 0) h *= smooth(7, VALLEY, d);                      // чашу озера у истока долина не поднимает
    h -= BED * (1 - smooth(1.6, BANK, d));
    const u = x - M_BRIDGE.x, v = Math.abs(z - M_BRIDGE.z);
    if (Math.abs(u) < M_BRIDGE.hl && v < M_BRIDGE.hw) { const q = u / M_BRIDGE.hl, deck = M_BRIDGE.top * (1 - q * q); h += (deck - h) * (1 - smooth(M_BRIDGE.hw * 0.7, M_BRIDGE.hw, v)); }
  }
  return h;
}
function mainBase(x, z) {
  const dx = x - MAIN.x, dz = z - MAIN.z;
  const shore = coastR(Math.atan2(dz, dx)) - Math.hypot(dx, dz);
  if (shore <= 0) return 0;
  let m = smooth(0, mix(34, 80, smooth(-240, 220, dz)), shore);
  for (const f of M_FLATS) { m *= smooth(f[2], f[3], Math.hypot(x - f[0], z - f[1])); if (m <= 0) return 0; }
  // пояса и столбцы: плавные веса у границ районов
  const r1 = dz - rowZ1(dx), r2 = dz - rowZ2(dx);
  const s1 = smooth(-45, 45, r1), s2 = smooth(-45, 45, r2);
  const cw = 1 - smooth(-55, 55, dx - colXW(dz)), ce = smooth(-55, 55, dx - colXE(dz)), cc = 1 - cw - ce;
  // общие волны
  const n = Math.sin(dx * 0.034 + 1.3) * Math.cos(dz * 0.029 - 0.7) + 0.6 * Math.sin((dx + dz) * 0.021 + 2.1) * Math.cos((dx - dz) * 0.017);
  const hill = smooth(-0.3, 1.3, n), hill2 = hill * hill;
  const bump = Math.sin(dx * 0.083 + dz * 0.047) * Math.sin(dz * 0.079 - dx * 0.031) + 1;
  // юг
  const dune = 0.5 + 0.5 * Math.sin(dx * 0.05 + dz * 0.105 + 1.6 * Math.sin(dx * 0.021 - dz * 0.012));
  const hS = cc * (3.4 * dune * dune + 1.6 * hill + 0.3 * bump)
    + cw * (2.2 + 6.0 * smooth(0.36, 0.7, hill) + 0.9 * bump)                     // останцы: плоские столы над равниной
    + ce * (6.5 * hill2 + 1.3 * bump);
  // середина
  const ridge = 1 - Math.abs(Math.sin(dx * 0.019 + dz * 0.006 + 0.9 * Math.sin(dz * 0.011 + 0.5)));
  const hM = cc * (3 + 6 * hill2 + 1.0 * bump)
    + cw * (4 + 12 * ridge * ridge * (0.45 + 0.55 * hill) + 1.2 * bump)
    + ce * (5 + 8 * hill + 0.35 * bump);
  // север
  const u = dx * 0.8 + dz * 0.6 + 14 * Math.sin(dz * 0.017), v = dz * 0.8 - dx * 0.6 + 14 * Math.sin(dx * 0.015);
  const mound = Math.max(0, Math.sin(u * 0.074) * Math.sin(v * 0.074));
  const tb = 4.2 * hill + 0.6, tf = tb - Math.floor(tb);
  const hN = cc * (1.5 + 4.5 * hill2 + 0.9 * bump)
    + cw * (1.2 + 7 * mound * mound + 2 * hill2 + 0.4 * bump)
    + ce * (2.8 * (Math.floor(tb) + smooth(0.5, 1.0, tf)) + 0.7 * bump);         // уступы
  // валы вдоль границ поясов
  const q1 = r1 / 40, q2 = r2 / 36;
  const wall = 13 * Math.exp(-q1 * q1) * (0.72 + 0.28 * Math.sin(dx * 0.047 + 1.1)) + 11 * Math.exp(-q2 * q2) * (0.7 + 0.3 * Math.sin(dx * 0.053 + 2.7));
  return m * (s1 * hS + s2 * (1 - s1) * hM + (1 - s2) * hN + wall);
}

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
export const MAIN_GLSL = /* glsl */`
const float MAIN_COAST[24] = float[24](${M_COAST.map(f).join(', ')});
const vec4 MAIN_FLATS[${M_FLATS.length}] = vec4[${M_FLATS.length}](${M_FLATS.map((a) => `vec4(${a.map(f).join(', ')})`).join(', ')});
float mainCoastR(float angle) {
  float a = mod(angle, 6.283185307179586), fi = a / 0.2617993877991494;
  int i = int(floor(fi)) % 24;
  float t = fract(fi), s = (1.0 - cos(t * 3.141592653589793)) * 0.5;
  return MAIN_COAST[i] * (1.0 - s) + MAIN_COAST[(i + 1) % 24] * s + sin(a * 11.0 + 0.6) * 9.0 + sin(a * 23.0 + 1.9) * 5.0 + sin(a * 41.0) * 2.5;
}
const vec4 MAIN_LAKES[${M_LAKES.length}] = vec4[${M_LAKES.length}](${M_LAKES.map((l) => `vec4(${f(l.x)}, ${f(l.z)}, ${f(l.r)}, ${l.frozen ? '0.0' : f(LAKE_DEPTH)})`).join(', ')});
const vec2 MAIN_RIVER[${M_RIVER.length}] = vec2[${M_RIVER.length}](${M_RIVER.map((q) => `vec2(${q[0].toFixed(2)}, ${q[1].toFixed(2)})`).join(', ')});
float mainBase(vec2 p);
float mainWet(vec2 p);
float mainH(vec2 p) {
  float h = mainWet(p), ax = abs(p.x - ${f(PW.x)});
  if (ax > ${f(PW.hw + 0.5)} || p.y < ${f(PW.z0)} || p.y > ${f(PW.z1)}) return h;
  return max(h, ${f(PW.top)} * (1.0 - smoothstep(${f(PW.hw - 0.1)}, ${f(PW.hw + 0.5)}, ax)) * smoothstep(${f(PW.z0)}, ${f(PW.z0 + 6)}, p.y) * (1.0 - smoothstep(${f(PW.z1 - 1.5)}, ${f(PW.z1)}, p.y)));
}
float mainWet(vec2 p) {
  float h = mainBase(p);
  for (int i = 0; i < ${M_LAKES.length}; i++) {
    float r = MAIN_LAKES[i].z, d = distance(p, MAIN_LAKES[i].xy);
    if (d > r + 30.0) continue;
    h *= smoothstep(r + 2.0, r + 30.0, d);
    h -= MAIN_LAKES[i].w * (1.0 - smoothstep(r * 0.55, r + 1.5, d));
  }
  if (p.x < ${RX0.toFixed(2)} || p.x > ${RX1.toFixed(2)}) return h;
  float d = 1.0e9;
  for (int i = 1; i < ${M_RIVER.length}; i++) {
    vec2 a = MAIN_RIVER[i - 1], ab = MAIN_RIVER[i] - a;
    d = min(d, distance(p, a + ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0)));
  }
  vec2 c = p - vec2(${f(MAIN.x)}, ${f(MAIN.z)});
  if (d < ${f(VALLEY)} && mainCoastR(atan(c.y, c.x)) - length(c) > 0.0) {
    if (h > 0.0) h *= smoothstep(7.0, ${f(VALLEY)}, d);
    h -= ${f(BED)} * (1.0 - smoothstep(1.6, ${f(BANK)}, d));
    float u = p.x - ${M_BRIDGE.x.toFixed(2)}, v = abs(p.y - ${M_BRIDGE.z.toFixed(2)});
    if (abs(u) < ${f(M_BRIDGE.hl)} && v < ${f(M_BRIDGE.hw)}) { float q = u / ${f(M_BRIDGE.hl)}, deck = ${f(M_BRIDGE.top)} * (1.0 - q * q); h += (deck - h) * (1.0 - smoothstep(${(M_BRIDGE.hw * 0.7).toFixed(2)}, ${f(M_BRIDGE.hw)}, v)); }
  }
  return h;
}
float mainBase(vec2 p) {
  float dx = p.x - ${f(MAIN.x)}, dz = p.y - ${f(MAIN.z)};
  float shore = mainCoastR(atan(dz, dx)) - length(vec2(dx, dz));
  if (shore <= 0.0) return 0.0;
  float m = smoothstep(0.0, mix(34.0, 80.0, smoothstep(-240.0, 220.0, dz)), shore);
  for (int i = 0; i < ${M_FLATS.length}; i++) m *= smoothstep(MAIN_FLATS[i].z, MAIN_FLATS[i].w, distance(p, MAIN_FLATS[i].xy));
  if (m <= 0.0) return 0.0;
  float r1 = dz - (222.0 + 26.0 * sin(dx * 0.0125 + 0.6) + 12.0 * sin(dx * 0.031 + 2.0));
  float r2 = dz - (-236.0 + 24.0 * sin(dx * 0.0115 + 2.4) + 11.0 * sin(dx * 0.033 + 0.7));
  float s1 = smoothstep(-45.0, 45.0, r1), s2 = smoothstep(-45.0, 45.0, r2);
  float cw = 1.0 - smoothstep(-55.0, 55.0, dx - (-190.0 + 30.0 * sin(dz * 0.0105 + 1.0) + 12.0 * sin(dz * 0.027)));
  float ce = smoothstep(-55.0, 55.0, dx - (190.0 + 28.0 * sin(dz * 0.011 + 3.0) + 12.0 * sin(dz * 0.029 + 1.0)));
  float cc = 1.0 - cw - ce;
  float n = sin(dx * 0.034 + 1.3) * cos(dz * 0.029 - 0.7) + 0.6 * sin((dx + dz) * 0.021 + 2.1) * cos((dx - dz) * 0.017);
  float hill = smoothstep(-0.3, 1.3, n), hill2 = hill * hill;
  float bump = sin(dx * 0.083 + dz * 0.047) * sin(dz * 0.079 - dx * 0.031) + 1.0;
  float dune = 0.5 + 0.5 * sin(dx * 0.05 + dz * 0.105 + 1.6 * sin(dx * 0.021 - dz * 0.012));
  float hS = cc * (3.4 * dune * dune + 1.6 * hill + 0.3 * bump)
    + cw * (2.2 + 6.0 * smoothstep(0.36, 0.7, hill) + 0.9 * bump)
    + ce * (6.5 * hill2 + 1.3 * bump);
  float ridge = 1.0 - abs(sin(dx * 0.019 + dz * 0.006 + 0.9 * sin(dz * 0.011 + 0.5)));
  float hM = cc * (3.0 + 6.0 * hill2 + 1.0 * bump)
    + cw * (4.0 + 12.0 * ridge * ridge * (0.45 + 0.55 * hill) + 1.2 * bump)
    + ce * (5.0 + 8.0 * hill + 0.35 * bump);
  float u = dx * 0.8 + dz * 0.6 + 14.0 * sin(dz * 0.017), v = dz * 0.8 - dx * 0.6 + 14.0 * sin(dx * 0.015);
  float mound = max(0.0, sin(u * 0.074) * sin(v * 0.074));
  float tb = 4.2 * hill + 0.6, tf = fract(tb);
  float hN = cc * (1.5 + 4.5 * hill2 + 0.9 * bump)
    + cw * (1.2 + 7.0 * mound * mound + 2.0 * hill2 + 0.4 * bump)
    + ce * (2.8 * (floor(tb) + smoothstep(0.5, 1.0, tf)) + 0.7 * bump);
  float q1 = r1 / 40.0, q2 = r2 / 36.0;
  float wall = 13.0 * exp(-q1 * q1) * (0.72 + 0.28 * sin(dx * 0.047 + 1.1)) + 11.0 * exp(-q2 * q2) * (0.7 + 0.3 * sin(dx * 0.053 + 2.7));
  return m * (s1 * hS + s2 * (1.0 - s1) * hM + (1.0 - s2) * hN + wall);
}
`;
