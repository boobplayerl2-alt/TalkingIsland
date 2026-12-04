// Сверка рельефа Большой земли: код игры (mainH в js/terrain-mainland.js) и шейдер должны давать одну высоту, а карта высот — совпадать с формулой.
// Заодно проверяет, что гавань, заставы, логова и костры главы стоят на суше и на ровном месте.
// Один раз: npm install playwright && npx playwright install chromium. Запуск: node tools/check-mainland-terrain.mjs
import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = await import('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = 8200 + Math.floor(Math.random() * 500);
const srv = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(port), '--no-open'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch({
  channel: process.env.TALKING_ISLAND_BROWSER_CHANNEL || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('Ошибка страницы: ' + e.message));
let ok = true;
try {
  await page.goto(`http://localhost:${port}/tools/serve.mjs`, { waitUntil: 'commit' });      // любая страница с того же адреса: нужны только модули
  await page.setContent(`<script type="importmap">{ "imports": { "three": "/vendor/three/build/three.module.min.js", "three/addons/": "/vendor/three/examples/jsm/" } }</script>`);
  const res = await page.evaluate(async () => {
    const THREE = await import('three');
    const { groundH, TERRAIN_GLSL } = await import('/js/terrain.js');
    const D = await import('/js/mainland-data.js');
    const T = await import('/js/terrain-mainland.js');
    const N = 160;
    const renderer = new THREE.WebGLRenderer();
    const rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    let worst = 0, at = null, maxH = 0, land = 0, total = 0;
    // область: левый верхний угол и размеры; сетка 160×160. Весь материк, затем причал и мост мелкой сеткой: они узкие, крупная сетка их пропустит
    const areas = [[D.MAIN.x - D.MAIN.hw - 60, D.MAIN.z - D.MAIN.hh - 60, (D.MAIN.hw + 60) * 2, (D.MAIN.hh + 60) * 2],
      [D.PIER_WALK.x - 8, D.PIER_WALK.z0 - 10, 16, D.PIER_WALK.z1 - D.PIER_WALK.z0 + 20], [T.M_BRIDGE.x - 24, T.M_BRIDGE.z - 24, 48, 48],
      ...T.M_LAKES.map((l) => [l.x - l.r - 12, l.z - l.r - 12, (l.r + 12) * 2, (l.r + 12) * 2])];
    for (const [X0, Z0, w, h] of areas) {
      const SX = w / N, SZ = h / N;
      const mat = new THREE.ShaderMaterial({
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `precision highp float;\n${TERRAIN_GLSL}\nvoid main() { vec2 p = vec2(${X0.toFixed(3)}, ${Z0.toFixed(3)}) + floor(gl_FragCoord.xy) * vec2(${SX.toFixed(6)}, ${SZ.toFixed(6)}); gl_FragColor = vec4(terrainH(p), 0.0, 0.0, 1.0); }`,
      });
      const scene = new THREE.Scene(); scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
      renderer.setRenderTarget(rt); renderer.render(scene, new THREE.Camera());
      const buf = new Float32Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, buf);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = +X0.toFixed(3) + i * +SX.toFixed(6), z = +Z0.toFixed(3) + j * +SZ.toFixed(6), a = groundH(x, z), b = buf[(j * N + i) * 4], d = Math.abs(a - b);
        total++; if (a !== 0) land++; maxH = Math.max(maxH, a);
        if (d > worst) { worst = d; at = [+x.toFixed(1), +z.toFixed(1), +a.toFixed(3), +b.toFixed(3)]; }
      }
    }
    const spots = [['Гавань', D.HARBOR, D.HARBOR.r], ...D.OUTPOSTS.map((o) => [o.name, o, o.r]), ...Object.values(D.M_LAIRS).map((l) => [l.name, l, l.r]), ...D.SIGNAL_FIRES.map((f) => ['Костёр ' + f.id, f, 6])];
    const bad = [];
    for (const [name, s, r] of spots) for (let a = 0; a < 6.3; a += 0.4) { const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r; if (!D.onMainland(x, z, 4)) bad.push(name + ': край площадки в море'); else if (groundH(x, z) > 0.4) bad.push(`${name}: площадка не ровная (${groundH(x, z).toFixed(2)})`); }
    // насколько карта высот (сетка с шагом в один шаг) отходит от самой формулы: в стороне от моста и причала, между узлами сетки
    let grid = 0, gridAt = null;
    for (let n = 0, k = 12345; n < 60000; n++) {
      k = (k * 48271 + 11) % 2147483647; const x = D.MAIN.x + (k % 100000) / 100000 * 2 * D.MAIN.hw - D.MAIN.hw;
      k = (k * 48271 + 11) % 2147483647; const z = D.MAIN.z + (k % 100000) / 100000 * 2 * D.MAIN.hh - D.MAIN.hh;
      if (Math.abs(x - T.M_BRIDGE.x) < 12 && Math.abs(z - T.M_BRIDGE.z) < 8) continue;
      if (Math.abs(x - D.PIER_WALK.x) < 4 && z > D.PIER_WALK.z0 - 2) continue;
      if (Math.abs(D.shoreDist(x, z)) < 2.5) continue;      // у кромки берега в устье реки формула обрывается ступенькой, сетка её сглаживает
      const d = Math.abs(T.mainH(x, z) - T.mainFormula(x, z)); if (d > grid) { grid = d; gridAt = [+x.toFixed(1), +z.toFixed(1)]; }
    }
    return { worst, at, maxH, land, total, bad: [...new Set(bad)], grid, gridAt };
  });
  console.log(`Точек: ${res.total} (материк, причал, мост, озёра), с рельефом: ${res.land}, самая высокая: ${res.maxH.toFixed(1)}`);
  console.log(`Наибольшее расхождение JS и шейдера: ${res.worst.toFixed(4)}` + (res.at ? ` в точке (${res.at[0]}, ${res.at[1]}): JS ${res.at[2]}, шейдер ${res.at[3]}` : ''));
  if (res.worst > 0.05) { ok = false; console.log('Код и шейдер разошлись: сверьте mainH и MAIN_GLSL в js/terrain-mainland.js (мост, причал, чтение карты высот)'); }
  console.log(`Наибольшее отклонение карты высот от формулы: ${res.grid.toFixed(3)}` + (res.gridAt ? ` в точке (${res.gridAt[0]}, ${res.gridAt[1]})` : ''));
  if (res.grid > 0.3) { ok = false; console.log('Карта высот устарела или слишком грубая: запустите node tools/bake-mainland-height.mjs'); }      // острые гребни перевалов сетка скругляет на 0,1–0,2; устаревшая карта расходится на шаги
  if (res.bad.length) { ok = false; console.log('Площадки:\n  ' + res.bad.join('\n  ')); }
} catch (e) { ok = false; console.log('Проверка не выполнена:', e.message.split('\n')[0]); }
if (errors.length) { ok = false; console.log(errors.slice(0, 5).join('\n')); }
console.log(ok ? 'ПРОВЕРКА ПРОЙДЕНА' : 'ПРОВЕРКА НЕ ПРОЙДЕНА');
await browser.close(); srv.kill(); process.exit(ok ? 0 : 1);
