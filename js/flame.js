// ============================================================================
//  ПЛАМЯ ЖАРОВНИ: языки огня из шейдера, а не шар. Плоскость всегда смотрит в камеру, форма и цвет считаются
//  в каждой точке: шум бежит вверх, языки колышутся и рвутся сверху, у основания сердцевина белая и жёлтая,
//  к краям и кверху — оранжевая и красная. Под пламенем — тлеющие угли (плоский круг на чаше).
//  makeFlame(x, y, z, size) → { group, coals, tick(t) }. Время — общее для всех огней: flameTime.value (секунды).
//  Свет от огня сюда не входит: источник кладите в world.lights (js/game/loop.js), искры — через vfx.emit.
//  Сейчас используется в шахматах (js/chess.js). Высоту рельефа под огнём добавляет шейдер, как у всех материалов.
// ============================================================================
import * as THREE from 'three';

export const flameTime = { value: 0 };

const NOISE = /* glsl */`
float fhash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fhash(i), fhash(i + vec2(1.0, 0.0)), f.x), mix(fhash(i + vec2(0.0, 1.0)), fhash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float ffbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * fnoise(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }
`;

// Языки огня: плоскость в плоскости экрана, основание внизу. Ширина и высота — масштаб объекта.
const flameMat = (seed, power) => new THREE.ShaderMaterial({
  uniforms: { uTime: flameTime, uSeed: { value: seed }, uPower: { value: power } },
  vertexShader: /* glsl */`
#include <terrain_h>
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 c = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  c.y += terrainH(c.xz);
  vec4 mv = viewMatrix * c;
  mv.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  mv.z -= 0.12 * length(modelMatrix[1].xyz);                // плоскость чуть за огнём: самый низ языков прячется в чаше, пламя выходит из неё
  gl_Position = projectionMatrix * mv;
}`,
  fragmentShader: /* glsl */`
uniform float uTime, uSeed, uPower;
varying vec2 vUv;
${NOISE}
void main() {
  float t = uTime * 1.15 + uSeed * 17.0, y = vUv.y;
  float x = vUv.x - 0.5;
  x += (ffbm(vec2(y * 1.6 - t * 0.9, uSeed * 5.0 + t * 0.35)) - 0.5) * 0.42 * y;           // колыхание: сильнее кверху
  float n = ffbm(vec2(x * 3.2 + uSeed, y * 2.6 - t * 2.6));                                    // шум бежит вверх
  float n2 = ffbm(vec2(x * 6.5 - uSeed, y * 5.0 - t * 4.1));
  float w = mix(0.34, 0.03, pow(y, 0.9)) * (0.85 + 0.3 * n) * sqrt(smoothstep(-0.02, 0.3, y));  // капля: круглое основание, острый верх
  float body = 1.0 - smoothstep(w * 0.45, w, abs(x));
  float top = 1.0 - smoothstep(0.45, 0.95, y + (n - 0.5) * 0.6 + (n2 - 0.5) * 0.25);           // верх рвётся на языки
  float heat = body * top * smoothstep(0.0, 0.16, y);
  heat *= 0.55 + 0.75 * n;
  heat += body * smoothstep(0.02, 0.14, y) * (1.0 - smoothstep(0.14, 0.4, y)) * 0.35;          // жар у основания, низ без резкой границы
  heat = clamp(heat - y * 0.18, 0.0, 1.2);
  vec3 col = mix(vec3(0.6, 0.06, 0.01), vec3(1.0, 0.3, 0.03), smoothstep(0.08, 0.42, heat));
  col = mix(col, vec3(1.0, 0.62, 0.16), smoothstep(0.45, 0.8, heat));
  col = mix(col, vec3(1.0, 0.9, 0.6), smoothstep(0.9, 1.15, heat));
  float a = smoothstep(0.06, 0.3, heat);
  gl_FragColor = vec4(col * a * uPower, 1.0);
}`,
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false,
});

// Тлеющие угли: круг на чаше, по нему бегут раскалённые пятна
const coalMat = new THREE.ShaderMaterial({
  uniforms: { uTime: flameTime },
  vertexShader: /* glsl */`
#include <terrain_h>
varying vec2 vP;
void main() { vP = position.xz; ${'vec4 tw = modelMatrix * vec4(position, 1.0); tw.y += terrainH(tw.xz); gl_Position = projectionMatrix * viewMatrix * tw;'} }`,
  fragmentShader: /* glsl */`
uniform float uTime;
varying vec2 vP;
${NOISE}
void main() {
  float r = length(vP), n = ffbm(vP * 3.5 + vec2(uTime * 0.25, -uTime * 0.18)), m = ffbm(vP * 9.0 - uTime * 0.6);
  float glow = (1.0 - smoothstep(0.55, 1.0, r)) * smoothstep(0.35, 0.75, n * 0.7 + m * 0.5);
  vec3 col = mix(vec3(0.35, 0.03, 0.0), vec3(1.0, 0.45, 0.08), glow) * (0.4 + 1.4 * glow);
  float a = (1.0 - smoothstep(0.7, 1.0, r)) * (0.35 + 0.65 * glow);
  gl_FragColor = vec4(col * a, 1.0);
}`,
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false,
  polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
});
// Мягкий ореол вокруг огня: свет в воздухе
const haloTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,170,80,0.55)'); g.addColorStop(0.4, 'rgba(255,110,40,0.18)'); g.addColorStop(1, 'rgba(255,80,20,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const haloMat = new THREE.SpriteMaterial({ map: haloTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });

const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);      // основание внизу
const disc = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);

export function makeFlame(x, y, z, size = 1) {
  const group = new THREE.Group(); group.position.set(x, y, z);
  const seed = Math.random() * 10;
  // три слоя языков с разным зерном: большой, сдвинутый в сторону и маленький яркий в середине
  const layers = [[2.6, 3.0, 0, 0.75], [2.0, 2.3, 0.3, 0.6], [1.3, 1.5, -0.2, 0.85]].map(([w, h, dx, p], i) => {
    const m = new THREE.Mesh(quad, flameMat(seed + i * 3.1, p)); m.scale.set(w * size, h * size, 1); m.position.x = dx * size;
    m.frustumCulled = false; m.renderOrder = 21; group.add(m); return m;
  });
  const coals = new THREE.Mesh(disc, coalMat); coals.scale.setScalar(0.95 * size); coals.position.y = 0.02; coals.renderOrder = 19; group.add(coals);
  const halo = new THREE.Sprite(haloMat); halo.scale.setScalar(6 * size); halo.position.y = 1.2 * size; halo.renderOrder = 18; group.add(halo);
  group.traverse((o) => { o.userData.noCull = true; });
  return { group, layers, halo, tick(t) { halo.scale.setScalar(size * (5.6 + Math.sin(t * 7.3 + seed) * 0.35 + Math.sin(t * 13.1 + seed * 2) * 0.2)); } };
}
