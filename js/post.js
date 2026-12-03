// ============================================================================
//  ТЕНИ В УГЛАХ (ambient occlusion) по глубине кадра. Затемняет стыки: где стена встаёт из земли, под ящиками,
//  между камнями мостовой, у корней деревьев. Сцена второй раз не рисуется: проход читает глубину,
//  которую уже записал основной кадр (у буферов постобработки есть текстура глубины, js/game/scene.js).
//  Включается только на высоком качестве графики (js/game/loop.js, W.aoPass.enabled).
//  Ровная земля под углом не темнеет: ожидаемая глубина соседа берётся по наклону поверхности (производные глубины).
// ============================================================================
import * as THREE from 'three';

const FRAG = /* glsl */`
uniform sampler2D tDiffuse; uniform sampler2D tDepth;
uniform vec2 uRes; uniform float uNear, uFar, uRadius, uProj, uStrength;
varying vec2 vUv;
float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  float d = texture2D(tDepth, vUv).x;
  float z = lin(d);
  vec2 g = vec2(dFdx(z), dFdy(z));                         // наклон поверхности на пиксель
  if (d >= 0.99999 || abs(g.x) + abs(g.y) > z * 0.08) { gl_FragColor = c; return; }      // небо и края силуэтов не трогаем
  float r = uRadius * uProj / z;                           // радиус выборки на экране
  float ang = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float occ = 0.0;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float a = ang + fi * 2.39996, rr = r * sqrt((fi + 0.5) / 12.0);
    vec2 o = vec2(cos(a) * uRes.y / uRes.x, sin(a)) * rr;
    float zs = lin(texture2D(tDepth, vUv + o).x);
    float want = z + dot(g, o * uRes);                      // где был бы сосед, если бы поверхность шла ровно
    float dz = want - zs;                                   // сосед ближе ожидаемого: он заслоняет
    occ += smoothstep(0.04, 0.35, dz) * (1.0 - smoothstep(1.0, 2.6, dz));
  }
  occ /= 12.0;
  float ao = 1.0 - uStrength * occ * smoothstep(120.0, 40.0, z);      // вдали гаснет, чтобы туман оставался чистым
  c.rgb *= ao;
  gl_FragColor = c;
}`;

export async function addAO(W) {
  const { ShaderPass } = await import('three/addons/postprocessing/ShaderPass.js');
  const cam = W.camera;
  class AOPass extends ShaderPass {
    render(renderer, writeBuffer, readBuffer, dt, mask) {
      this.uniforms.tDepth.value = readBuffer.depthTexture;
      this.uniforms.uRes.value.set(readBuffer.width, readBuffer.height);
      this.uniforms.uProj.value = cam.projectionMatrix.elements[5] * 0.5;
      this.uniforms.uNear.value = cam.near; this.uniforms.uFar.value = cam.far;
      super.render(renderer, writeBuffer, readBuffer, dt, mask);
    }
  }
  const pass = new AOPass({
    uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 0.5 }, uFar: { value: 400 },
      uRadius: { value: 0.9 }, uProj: { value: 1 }, uStrength: { value: 0.62 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: FRAG,
  });
  W.composer.insertPass(pass, 1);                            // сразу после отрисовки сцены, до свечения
  W.aoPass = pass;
  return pass;
}
