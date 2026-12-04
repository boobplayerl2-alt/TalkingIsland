// ============================================================================
//  РЕЛЬЕФ БОЛЬШОЙ ЗЕМЛИ. Часть js/terrain.js: та же идея — логика плоская, высоту
//  добавляет шейдер. Формула суши записана один раз (mainFormula) и пересчитана в карту высот:
//  её читают и код игры (mainH), и шейдер (MAIN_GLSL). Мост и причал добавляются поверх карты, они записаны дважды.
//  Изменили рельеф — запустите node tools/bake-mainland-height.mjs, затем сверку tools/check-mainland-terrain.mjs.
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
// Высота суши по формуле: пояса, площадки, озёра, река. Считается один раз, когда строится карта высот (ниже).
// Мост и причал сюда не входят: они узкие, их добавляет mainH поверх карты.
export function mainFormula(x, z) {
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

// ----- карта высот -----
// Формула выше длинная. Раньше её копия стояла в шейдере каждого предмета игры, и видеокарта собирала и считала её
// даже на острове. Теперь суша материка один раз пересчитывается в сетку с шагом HSTEP, а высота в любой точке —
// это четыре соседних узла сетки, смешанные по расстоянию. Код игры (mainH) и шейдер (MAIN_GLSL) читают одну и ту же сетку.
// Готовая сетка лежит в art/mainland-height.bin (её пишет tools/bake-mainland-height.mjs). Если файла нет или формула
// с тех пор изменилась, сетка считается на месте: это около секунды при запуске. Изменили рельеф — запустите bake.
const HSTEP = 1;
const HMAP = (() => {
  let ex = 0, ez = 0;
  for (let a = 0; a < 6.2832; a += 0.002) { const r = coastR(a); ex = Math.max(ex, Math.abs(Math.cos(a) * r)); ez = Math.max(ez, Math.abs(Math.sin(a) * r)); }
  const x0 = Math.floor(MAIN.x - ex - 6), z0 = Math.floor(MAIN.z - ez - 6), nx = Math.ceil((ex + 6) * 2 / HSTEP) + 2, nz = Math.ceil((ez + 6) * 2 / HSTEP) + 2;
  return { x0, z0, nx, nz, step: HSTEP, half: null, h: null };
})();
// число половинной точности (16 бит): так высоты хранятся в текстуре видеокарты, и код игры читает ровно те же значения
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
function toHalf(v) {
  f32[0] = v; const x = u32[0], sign = (x >> 16) & 0x8000, e = (x >> 23) & 0xff; let m = (x >> 12) & 0x07ff;
  if (e < 103) return sign;
  if (e > 142) return sign | 0x7c00;
  if (e < 113) { m |= 0x0800; return sign | ((m >> (114 - e)) + ((m >> (113 - e)) & 1)); }
  return (sign | ((e - 112) << 10) | (m >> 1)) + (m & 1);
}
const fromHalf = (hf) => { const e = (hf >> 10) & 0x1f, m = hf & 0x3ff, sg = hf & 0x8000 ? -1 : 1; return e === 0 ? sg * 2 ** -14 * (m / 1024) : sg * 2 ** (e - 15) * (1 + m / 1024); };
function bake() {
  const { x0, z0, nx, nz, step } = HMAP, half = new Uint16Array(nx * nz);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) half[k] = toHalf(mainFormula(x0 + i * step, z0 + j * step));
  return half;
}
// готовая сетка из файла; годится, только если размеры те же и высоты в пробных узлах совпадают с формулой
async function loadBaked() {
  if (typeof fetch !== 'function' || typeof location === 'undefined') return null;
  try {
    const res = await fetch(new URL('../art/mainland-height.bin', import.meta.url));
    if (!res.ok) return null;
    const buf = await res.arrayBuffer(), dv = new DataView(buf), { x0, z0, nx, nz, step } = HMAP;
    if (buf.byteLength !== 20 + nx * nz * 2 || dv.getUint32(0, true) !== 0x31484954 || dv.getUint16(4, true) !== nx || dv.getUint16(6, true) !== nz || dv.getInt32(8, true) !== x0 || dv.getInt32(12, true) !== z0 || dv.getFloat32(16, true) !== step) return null;
    const half = new Uint16Array(buf, 20);
    for (let n = 0, k = 7919; n < 400; n++, k = (k * 48271 + 11) % (nx * nz)) if (Math.abs(fromHalf(half[k]) - mainFormula(x0 + (k % nx) * step, z0 + Math.floor(k / nx) * step)) > 0.02) return null;
    return half;
  } catch { return null; }
}
HMAP.half = (await loadBaked()) ?? bake();
HMAP.h = Float32Array.from(HMAP.half, fromHalf);
export const MAIN_HMAP = HMAP;                              // текстуру из half собирает js/terrain.js

function landH(x, z) {
  const { x0, z0, nx, nz, h } = HMAP, fx = (x - x0) / HSTEP, fz = (z - z0) / HSTEP;
  if (fx <= 0 || fz <= 0 || fx >= nx - 1 || fz >= nz - 1) return 0;
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, k = j * nx + i;
  return (h[k] * (1 - tx) + h[k + 1] * tx) * (1 - tz) + (h[k + nx] * (1 - tx) + h[k + nx + 1] * tx) * tz;
}
export function mainH(x, z) {
  let h = landH(x, z);
  const u = x - M_BRIDGE.x, v = Math.abs(z - M_BRIDGE.z);     // горб моста
  if (Math.abs(u) < M_BRIDGE.hl && v < M_BRIDGE.hw) { const q = u / M_BRIDGE.hl, deck = M_BRIDGE.top * (1 - q * q); h += (deck - h) * (1 - smooth(M_BRIDGE.hw * 0.7, M_BRIDGE.hw, v)); }
  const ph = pierH(x, z);
  return ph > h ? ph : h;
}

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
// Шейдер: высота из той же сетки (текстура uMainH, её ставит js/terrain.js во все материалы), поверх — мост и причал.
export const MAIN_GLSL = /* glsl */`
uniform highp sampler2D uMainH;
float mainH(vec2 p) {
  vec2 uv = ((p - vec2(${f(HMAP.x0)}, ${f(HMAP.z0)})) / ${f(HSTEP)} + 0.5) / vec2(${f(HMAP.nx)}, ${f(HMAP.nz)});
  vec2 lo = 0.5 / vec2(${f(HMAP.nx)}, ${f(HMAP.nz)});
  float h = 0.0;
  if (uv.x > lo.x && uv.y > lo.y && uv.x < 1.0 - lo.x && uv.y < 1.0 - lo.y) h = textureLod(uMainH, uv, 0.0).r;
  float u = p.x - ${M_BRIDGE.x.toFixed(2)}, v = abs(p.y - ${M_BRIDGE.z.toFixed(2)});
  if (abs(u) < ${f(M_BRIDGE.hl)} && v < ${f(M_BRIDGE.hw)}) { float q = u / ${f(M_BRIDGE.hl)}, deck = ${f(M_BRIDGE.top)} * (1.0 - q * q); h += (deck - h) * (1.0 - smoothstep(${(M_BRIDGE.hw * 0.7).toFixed(2)}, ${f(M_BRIDGE.hw)}, v)); }
  float ax = abs(p.x - ${f(PW.x)});
  if (ax > ${f(PW.hw + 0.5)} || p.y < ${f(PW.z0)} || p.y > ${f(PW.z1)}) return h;
  return max(h, ${f(PW.top)} * (1.0 - smoothstep(${f(PW.hw - 0.1)}, ${f(PW.hw + 0.5)}, ax)) * smoothstep(${f(PW.z0)}, ${f(PW.z0 + 6)}, p.y) * (1.0 - smoothstep(${f(PW.z1 - 1.5)}, ${f(PW.z1)}, p.y)));
}
`;
