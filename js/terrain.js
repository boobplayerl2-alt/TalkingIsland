// ============================================================================
//  РЕЛЬЕФ. Игровая логика остаётся плоской (x, z), а высота земли добавляется
//  при отрисовке: каждая вершина любого объекта поднимается на высоту рельефа
//  в своей точке. Поэтому герой, монстры, деревья, дороги и круги атак сами
//  ложатся на холмы. Одна и та же формула записана дважды, на JS и на GLSL:
//  JS нужна камере, курсору и подписям. Меняя одну, меняйте и вторую.
// ============================================================================
import * as THREE from 'three';
import { mainH, MAIN_GLSL, MAIN_HMAP } from './terrain-mainland.js';      // рельеф Большой земли: своя формула для всего, что западнее x = −4500
import { CONFIG, CAMP, LAIRS, BELFRY, FARM, COAST, islandR, BROOK, CROSSING, distToBrook, HAMLETS, PONDS, CAMPSITES, STEADS, CIRCUS } from './data.js';

// Ровные площадки: [x, z, радиус ровного места, радиус, где рельеф уже в полную силу]
const FLATS = [
  [CONFIG.city.x, CONFIG.city.z, 122, 205],
  [CAMP.x, CAMP.z, 50, 100],
  ...Object.values(LAIRS).map((l) => [l.x, l.z, l.r + 10, l.r + 90]),
  [BELFRY.x, BELFRY.z, 10, 45],
  [FARM.x, FARM.z, 24, 70],
  ...HAMLETS.map((h) => [h.x, h.z, h.r + 2, h.r + 50]),
  ...CAMPSITES.map((h) => [h.x, h.z, h.r + 1, h.r + 32]),
  [CIRCUS.x, CIRCUS.z, 40, 80],
  ...STEADS.map((h) => [h.x, h.z, h.r + 3, h.r + 26]),
];
const POND_DEPTH = 1.7;
const HILL = 11, BUMP = 1.3, SHORE = 90;
const BED = 0.9, BANK = 5.6, VALLEY = 46;                   // глубина русла, полуширина берега, ширина долины
const BL = 3.7 * CROSSING.scale, BW = 0.92 * CROSSING.scale; // полудлина и полуширина моста
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Ручей: долина сходит к нулю, в ней русло; под мостом земля поднимается горбом по форме настила
function brook(x, z, h) {
  const d = distToBrook(x, z);
  if (d >= VALLEY) return h;
  h *= smooth(8, VALLEY, d);
  h -= BED * (1 - smooth(1.2, BANK, d));
  const rx = x - CROSSING.x, rz = z - CROSSING.z, u = rx * CROSSING.tx + rz * CROSSING.tz, v = Math.abs(rx * CROSSING.nx + rz * CROSSING.nz);
  if (Math.abs(u) < BL && v < BW) {
    const q = u / BL, deck = CROSSING.scale * (0.16 + 0.72 * (1 - q * q)), k = 1 - smooth(BW * 0.62, BW, v);
    h += (deck - h) * k;
  }
  return h;
}
// Озёра: вокруг берег сходит к уровню воды, внутри чаша
function ponds(x, z, h) {
  for (const p of PONDS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d > p.r + 34) continue;
    h *= smooth(p.r + 2, p.r + 34, d);
    h -= POND_DEPTH * (1 - smooth(p.r * 0.55, p.r + 1.5, d));
  }
  return h;
}
// Город в три уровня: окраина у стен на земле, средний город выше, площадь на самом верху. Между уровнями ровные скаты
// шириной 5: на улицах поверх них лежат лестницы, в остальных местах это травяные откосы (js/world/town.js).
// На странице claude.ai, где нового города нет, уровни выключены.
const LOCAL_BUILD = !!document.querySelector('meta[name="talking-island-static-build"]') || ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname) || /^(192\.168|10)\./.test(location.hostname);
export const CITY_LEVELS = { on: LOCAL_BUILD, step: 2.5, outer: [66, 71], inner: [27, 32] };       // [верх ската, низ ската] по расстоянию от центра
const clamp01 = (v) => Math.max(0, Math.min(1, v));
export function cityH(x, z) {
  if (!CITY_LEVELS.on) return 0;
  const dx = Math.abs(x - CONFIG.city.x), dz = Math.abs(z - CONFIG.city.z), L = CITY_LEVELS;
  // на главных улицах скат прямой, как лестница поперёк него: иначе круглый откос подрезал края ступеней
  const k = clamp01((9.5 - Math.min(dx, dz)) / 2), r = Math.hypot(dx, dz) * (1 - k) + Math.max(dx, dz) * k;
  return r >= L.outer[1] ? 0 : L.step * (clamp01((L.outer[1] - r) / (L.outer[1] - L.outer[0])) + clamp01((L.inner[1] - r) / (L.inner[1] - L.inner[0])));
}
export function groundH(x, z) { if (x < -4500) return mainH(x, z); return ponds(x, z, brook(x, z, hills(x, z))) + cityH(x, z); }
function hills(x, z) {
  let m = 1;
  for (const f of FLATS) { m *= smooth(f[2], f[3], Math.hypot(x - f[0], z - f[1])); if (m <= 0) return 0; }
  m *= smooth(0, SHORE, islandR(Math.atan2(z, x)) - Math.hypot(x, z));
  if (m <= 0) return 0;
  const n = Math.sin(x * 0.034 + 1.3) * Math.cos(z * 0.029 - 0.7) + 0.6 * Math.sin((x + z) * 0.021 + 2.1) * Math.cos((x - z) * 0.017);
  const hill = smooth(-0.3, 1.3, n);
  const bump = Math.sin(x * 0.083 + z * 0.047) * Math.sin(z * 0.079 - x * 0.031);
  return m * (HILL * hill * hill + BUMP * (bump + 1));
}
// Нормаль поверхности: для освещения земли
export function groundNormal(x, z, out) {
  const e = 1.5, dx = groundH(x + e, z) - groundH(x - e, z), dz = groundH(x, z + e) - groundH(x, z - e);
  return out.set(-dx, 2 * e, -dz).normalize();
}
// Отмывка рельефа: склоны к северо-западу светлее, к юго-востоку темнее, макушки чуть ярче. Запекается в цвет вершин земли.
const LX = -0.52, LY = 0.66, LZ = -0.54;
export function groundShade(x, z, n) {
  const d = (n.x * LX + n.y * LY + n.z * LZ) / LY;
  return Math.min(1.2, Math.max(0.45, 1 + (d - 1) * 1.8)) * (0.95 + 0.012 * groundH(x, z));
}

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
const GLSL = /* glsl */`
const vec4 TERRAIN_FLATS[${FLATS.length}] = vec4[${FLATS.length}](${FLATS.map((a) => `vec4(${a.map(f).join(', ')})`).join(', ')});
const float TERRAIN_COAST[8] = float[8](${COAST.map(f).join(', ')});
float terrainIslandR(float angle) {
  float a = mod(angle, 6.283185307179586), fi = a / 0.7853981633974483;
  int i = int(floor(fi)) % 8;
  float t = fract(fi), s = (1.0 - cos(t * 3.141592653589793)) * 0.5;
  return TERRAIN_COAST[i] * (1.0 - s) + TERRAIN_COAST[(i + 1) % 8] * s + sin(a * 7.0) * 18.0 + sin(a * 13.0 + 1.0) * 9.0;
}
const vec2 TERRAIN_BROOK[${BROOK.length}] = vec2[${BROOK.length}](${BROOK.map((b) => `vec2(${b.map((v) => v.toFixed(2)).join(', ')})`).join(', ')});
float terrainHills(vec2 p);
float terrainBrook(vec2 p);
${PONDS.length ? `const vec3 TERRAIN_PONDS[${PONDS.length}] = vec3[${PONDS.length}](${PONDS.map((p) => `vec3(${p.x.toFixed(2)}, ${p.z.toFixed(2)}, ${f(p.r)})`).join(', ')});` : ''}
${MAIN_GLSL}
float terrainH(vec2 p) {
  if (p.x < -4500.0) return mainH(p);                       // Большая земля (js/terrain-mainland.js)
  float h = terrainBrook(p);
  ${PONDS.length ? `for (int i = 0; i < ${PONDS.length}; i++) {
    float r = TERRAIN_PONDS[i].z, d = distance(p, TERRAIN_PONDS[i].xy);
    if (d > r + 34.0) continue;
    h *= smoothstep(r + 2.0, r + 34.0, d);
    h -= ${f(POND_DEPTH)} * (1.0 - smoothstep(r * 0.55, r + 1.5, d));
  }` : ''}
  ${CITY_LEVELS.on ? `{ vec2 q = abs(p - vec2(${f(CONFIG.city.x)}, ${f(CONFIG.city.z)}));
    float r = mix(length(q), max(q.x, q.y), clamp((9.5 - min(q.x, q.y)) / 2.0, 0.0, 1.0));
    h += ${f(CITY_LEVELS.step)} * (clamp((${f(CITY_LEVELS.outer[1])} - r) / ${f(CITY_LEVELS.outer[1] - CITY_LEVELS.outer[0])}, 0.0, 1.0) + clamp((${f(CITY_LEVELS.inner[1])} - r) / ${f(CITY_LEVELS.inner[1] - CITY_LEVELS.inner[0])}, 0.0, 1.0)); }` : ''}
  return h;
}
float terrainBrook(vec2 p) {
  float h = terrainHills(p), d = 1.0e9;
  for (int i = 1; i < ${BROOK.length}; i++) {
    vec2 a = TERRAIN_BROOK[i - 1], ab = TERRAIN_BROOK[i] - a;
    d = min(d, distance(p, a + ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0)));
  }
  if (d >= ${f(VALLEY)}) return h;
  h *= smoothstep(8.0, ${f(VALLEY)}, d);
  h -= ${f(BED)} * (1.0 - smoothstep(1.2, ${f(BANK)}, d));
  vec2 r = p - vec2(${CROSSING.x.toFixed(3)}, ${CROSSING.z.toFixed(3)});
  float u = dot(r, vec2(${CROSSING.tx.toFixed(5)}, ${CROSSING.tz.toFixed(5)})), v = abs(dot(r, vec2(${CROSSING.nx.toFixed(5)}, ${CROSSING.nz.toFixed(5)})));
  if (abs(u) < ${BL.toFixed(3)} && v < ${BW.toFixed(3)}) {
    float q = u / ${BL.toFixed(3)}, deck = ${f(CROSSING.scale)} * (0.16 + 0.72 * (1.0 - q * q));
    h += (deck - h) * (1.0 - smoothstep(${(BW * 0.62).toFixed(3)}, ${BW.toFixed(3)}, v));
  }
  return h;
}
float terrainHills(vec2 p) {
  float m = 1.0;
  for (int i = 0; i < ${FLATS.length}; i++) m *= smoothstep(TERRAIN_FLATS[i].z, TERRAIN_FLATS[i].w, distance(p, TERRAIN_FLATS[i].xy));
  if (m <= 0.0) return 0.0;
  m *= smoothstep(0.0, ${f(SHORE)}, terrainIslandR(atan(p.y, p.x)) - length(p));
  if (m <= 0.0) return 0.0;
  float x = p.x, z = p.y;
  float n = sin(x * 0.034 + 1.3) * cos(z * 0.029 - 0.7) + 0.6 * sin((x + z) * 0.021 + 2.1) * cos((x - z) * 0.017);
  float hill = smoothstep(-0.3, 1.3, n);
  float bump = sin(x * 0.083 + z * 0.047) * sin(z * 0.079 - x * 0.031);
  return m * (${f(HILL)} * hill * hill + ${f(BUMP)} * (bump + 1.0));
}
`;

// Карта высот Большой земли: одна текстура на все материалы. Шейдер читает её только западнее x = −4500.
// Стандартным материалам three.js она попадает через их общий набор параметров, своим шейдерам (ShaderMaterial) —
// при назначении uniforms, поэтому в коде эффектов её указывать не нужно.
const mainHTex = new THREE.DataTexture(MAIN_HMAP.half, MAIN_HMAP.nx, MAIN_HMAP.nz, THREE.RedFormat, THREE.HalfFloatType);
mainHTex.magFilter = mainHTex.minFilter = THREE.LinearFilter; mainHTex.generateMipmaps = false; mainHTex.needsUpdate = true;
mainHTex.clone = () => mainHTex;                            // материалы копируют параметры: текстура остаётся одной
export const mainHU = { value: mainHTex };
for (const lib of Object.values(THREE.ShaderLib)) lib.uniforms.uMainH = mainHU;
{
  const d = { configurable: true, get() { return this._uniforms; }, set(v) { if (v && !v.uMainH && Object.isExtensible(v)) v.uMainH = mainHU; this._uniforms = v; } };
  Object.defineProperty(THREE.ShaderMaterial.prototype, 'uniforms', d);
}
// Встраиваем подъём по рельефу во все стандартные материалы движка, включая тени и спрайты
THREE.ShaderChunk.terrain_h = GLSL;
THREE.ShaderChunk.common += GLSL + /* glsl */`
#ifdef TREE_FADE
	uniform vec3 uHero;
	varying vec3 vTW;
#endif
#ifdef WIND
	uniform float uWind;
#endif
#ifdef TRAMPLE
	uniform vec4 uTrample[ 8 ];
#endif
`;
// Кроны, которые заслоняют героя от камеры, становятся прозрачными: в середине совсем, по краю через точку
THREE.ShaderChunk.alphatest_fragment += /* glsl */`
#ifdef TREE_FADE
	if ( vTW.y > uHero.y + 2.4 ) {
		float fz = vTW.z - ( vTW.y - uHero.y - 1.2 ) * 0.74;      // точка кроны, спроецированная на землю вдоль взгляда камеры
		float fd = distance( vec2( vTW.x, fz ), uHero.xz );
		if ( fd < 2.6 || ( fd < 4.2 && mod( floor( gl_FragCoord.x ) + floor( gl_FragCoord.y ), 2.0 ) < 1.0 ) ) discard;
	}
#endif
`;
export const heroU = { value: new THREE.Vector3(0, -1000, 0) };
export const windU = { value: 0 };
// Кто приминает траву: до восьми точек [x, z, радиус, сила 0–1]. Заполняет js/feel.js: герой, его след, лошадь, враги рядом.
export const trampleU = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1, 0)) };
// Материал растения: wind — качается на ветру, fade — становится прозрачным, когда заслоняет героя
// amp — во сколько раз усилить качание: мелким моделям (флаги, шары) нужен запас, у них малая собственная высота
export function dress(mat, wind, fade, amp = 1) {
  const m = mat.clone();
  m.defines = { ...(m.defines || {}), ...(wind ? { WIND: 1 } : {}), ...(wind && amp !== 1 ? { WIND_AMP: amp.toFixed(2) } : {}), ...(fade ? { TREE_FADE: 1 } : {}) };
  m.onBeforeCompile = (shader) => { shader.uniforms.uHero = heroU; shader.uniforms.uWind = windU; shader.uniforms.uTrample = trampleU; };
  m.customProgramCacheKey = () => `dress${wind ? 'w' + amp : ''}${fade ? 'f' : ''}${m.defines?.TRAMPLE ? 't' : ''}`;
  return m;
}
// Какие предметы из наборов качаются на ветру и насколько сильно (0 — стоят неподвижно)
export const windAmp = (name) => /^(Tree_|Bush_|Grass_)/.test(name) ? 1 : /^flag_/.test(name) ? 5 : /^balloon_(?!dog)/.test(name) ? 6 : /^flax_/.test(name) ? 2.5 : /^waterplant_/.test(name) ? 3 : 0;
export function fadeNearHero(mat) {
  const m = mat.clone();
  m.defines = { ...(m.defines || {}), TREE_FADE: 1 };
  m.onBeforeCompile = (shader) => { shader.uniforms.uHero = heroU; };
  return m;
}
THREE.ShaderChunk.project_vertex = /* glsl */`
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelMatrix * mvPosition;
#ifdef WIND
	{ float wk = max( transformed.y, 0.0 );
	#ifdef WIND_AMP
		wk *= WIND_AMP;
	#endif
	wk *= 0.6 + 0.55 * sin( uWind * 0.42 + mvPosition.x * 0.031 + mvPosition.z * 0.047 );      // порывы: волна усиления идёт по острову      // ветер: чем выше вершина над корнем, тем сильнее качается
	mvPosition.x += sin( uWind * 1.7 + mvPosition.x * 0.31 + mvPosition.z * 0.23 ) * 0.04 * wk;
	mvPosition.z += cos( uWind * 1.3 + mvPosition.x * 0.19 - mvPosition.z * 0.29 ) * 0.03 * wk; }
#endif
#ifdef TRAMPLE
	{ float th = max( transformed.y, 0.0 );                     // трава приминается от того, кто идёт: верхушки отходят в стороны и вниз
	for ( int i = 0; i < 8; i ++ ) {
		vec4 tp = uTrample[ i ];
		if ( tp.w <= 0.0 ) continue;
		vec2 d = mvPosition.xz - tp.xy; float L = length( d );
		float k = ( 1.0 - smoothstep( tp.z * 0.3, tp.z, L ) ) * tp.w;
		if ( k <= 0.0 ) continue;
		vec2 dir = L > 0.001 ? d / L : vec2( 0.0, 1.0 );
		mvPosition.xz += dir * k * th * 0.85; mvPosition.y -= k * th * 0.6;
	} }
#endif
#ifndef NO_TERRAIN
	#define TERRAIN_Y_DONE
	float terrainY = terrainH( mvPosition.xz );      // высота считается один раз на вершину: формула длинная, второй вызов удваивал и сборку шейдера, и работу видеокарты
	mvPosition.y += terrainY;
#endif
#ifdef TREE_FADE
	vTW = mvPosition.xyz;
#endif
mvPosition = viewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;
THREE.ShaderChunk.worldpos_vertex = THREE.ShaderChunk.worldpos_vertex.replace('worldPosition = modelMatrix * worldPosition;', 'worldPosition = modelMatrix * worldPosition;\n\t#ifndef NO_TERRAIN\n\t#ifdef TERRAIN_Y_DONE\n\tworldPosition.y += terrainY;\n\t#else\n\tworldPosition.y += terrainH( worldPosition.xz );\n\t#endif\n\t#endif');
THREE.ShaderLib.sprite.vertexShader = THREE.ShaderLib.sprite.vertexShader.replace('vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );',
  'vec4 terrainOrigin = modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );\n\tterrainOrigin.y += terrainH( terrainOrigin.xz );\n\tvec4 mvPosition = viewMatrix * terrainOrigin;');
// Для собственных шейдеров эффектов: та же формула и готовая строка подъёма
export const TERRAIN_GLSL = GLSL;
export const TERRAIN_VERT = 'vec4 tw = modelMatrix * vec4(position, 1.0); tw.y += terrainH(tw.xz); vec4 mv = viewMatrix * tw; gl_Position = projectionMatrix * mv;';
