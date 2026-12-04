// Сцена, свет, постобработка, сборка мира
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import * as THREE from 'three';
import '../fast-matrix.js';                                // предметы, которые не двигались, не пересчитываются каждый кадр
import { buildWorld, makeSkyEnvironment } from '../world.js';
import { VFX } from '../vfx.js';
import { SFX } from '../sfx.js';

export async function initScene(W) {
  const { mulberry32, generatePacks } = W;
  Object.assign(W.impl, { resize });

// ---------------------------------------------------------------------------
//  Сцена, свет, постобработка
// ---------------------------------------------------------------------------
const canvas = document.getElementById('scene'); W.canvas = canvas;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); W.renderer = renderer;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene(); W.scene = scene;
scene.background = new THREE.Color(0xb6cddb);
scene.fog = new THREE.Fog(0xb6cddb, 70, 190);
scene.environment = makeSkyEnvironment(renderer);
const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 400); W.camera = camera;
W.zoom = 0.85;

scene.add(new THREE.HemisphereLight(0xcfe2ff, 0x55683a, 0.4));
const sun = new THREE.DirectionalLight(0xfff0d2, 2.7); W.sun = sun;
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 120 });
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

// Группы врагов создаются до мира: лес обходит места, где они стоят
const packs = generatePacks(mulberry32(4242)); W.packs = packs;
const world = buildWorld(scene, mulberry32(1337), packs); W.world = world;
const vfx = new VFX(scene); W.vfx = vfx;
const sfx = new SFX(); W.sfx = sfx;

W.composer = null;
try {
  const [ec, rp, bp, sp, op] = await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/ShaderPass.js'),
    import('three/addons/postprocessing/OutputPass.js')]);
  // Буфер кадра с трафаретом (силуэт героя сквозь стены, js/juice.js) и текстурой глубины (тени в углах, js/post.js)
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true });
  rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedInt248Type); rt.depthTexture.format = THREE.DepthStencilFormat;
  W.composer = new ec.EffectComposer(renderer, rt);
  W.composer.addPass(new rp.RenderPass(scene, camera));
  W.composer.addPass(new bp.UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.55, 1.3));
  W.composer.addPass(new sp.ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
        c.rgb = mix(c.rgb * vec3(0.86, 0.97, 1.16), c.rgb * vec3(1.09, 1.03, 0.9), smoothstep(0.0, 0.55, l));      // холодные тени, тёплый свет
        c.rgb = mix(vec3(l), c.rgb, 1.2);
        c.rgb *= 1.0 + 0.16 * smoothstep(0.6, 0.0, distance(vUv, vec2(0.18, 0.95)));            // тёплый засвет со стороны солнца
        c.rgb *= mix(0.8, 1.0, smoothstep(0.95, 0.3, length(vUv - 0.5)));
        gl_FragColor = c;
      }`,
  }));
  W.composer.addPass(new op.OutputPass());
  try { const { addAO } = await import('../post.js'); await addAO(W); } catch (err) { console.warn('Тени в углах недоступны:', err); }
} catch (err) {
  console.warn('Постобработка недоступна:', err);
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  if (W.composer) { W.composer.setPixelRatio(renderer.getPixelRatio()); W.composer.setSize(w, h); }
  vfx.setViewport(h, camera.fov, renderer.getPixelRatio());
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);
resize();
}
