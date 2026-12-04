// ============================================================================
//  ПРОГРЕВ ПЕРЕД ИГРОЙ. Экран загрузки держится дольше, зато потом нет рывков при первом взгляде на новое место.
//  Без прогрева видеокарта получает шейдеры, текстуры и геометрию в тот момент, когда предмет впервые попал в кадр,
//  и каждый такой раз — заметная заминка (особенно при входе в город, в лес, в подземелье).
//  Порядок:
//   1. ждём, пока догрузятся все модели, начатые при постройке мира (жители, монстры, реквизит), и заранее скачиваем
//      библиотеки подземелий и анимаций, чтобы вход в них не ждал файлов;
//   2. отправляем в видеокарту все текстуры сцены;
//   3. собираем шейдеры всех видимых материалов (renderer.compileAsync);
//   4. один кадр рисуем весь мир целиком, без отсечения по экрану, вместе с тенями: так в видеокарту уходит вся геометрия
//      и собираются шейдеры теней. Потом отсечение возвращается.
//  Экран загрузки снимает W.finishLoading (js/game/loop.js); пока идёт прогрев, js/game.js ставит W.holdLoading.
//  Если что-то пошло не так или прогрев затянулся дольше MAX_WAIT, экран снимается всё равно.
// ============================================================================
import * as THREE from 'three';
import { FILES, loadProp } from './assets.js';

const QUIET = 1200;            // столько мс подряд без новых загрузок — считаем, что модели догружены
const MAX_WAIT = 40000;        // дольше этого ждать загрузки моделей не будем
const PREFETCH = /^(m_|a_|b_)/; // библиотеки мира и подземелий (m_), анимаций (a_), доски «Короля шахмат» (b_)

// Счётчик загрузок ставится при подключении модуля (js/game.js импортирует его первым делом), чтобы видеть все файлы
// с самого начала постройки мира. Загрузчики three.js без своего менеджера (GLTFLoader в js/assets.js) идут через этот.
const LOADS = { active: 0, started: 0, finished: 0, last: performance.now() };
{
  const M = THREE.DefaultLoadingManager;
  const itemStart = M.itemStart.bind(M), itemEnd = M.itemEnd.bind(M), itemError = M.itemError.bind(M);
  M.itemStart = (url) => { LOADS.active++; LOADS.started++; LOADS.last = performance.now(); itemStart(url); };
  M.itemEnd = (url) => { LOADS.active = Math.max(0, LOADS.active - 1); LOADS.finished++; LOADS.last = performance.now(); itemEnd(url); };
  M.itemError = (url) => { LOADS.active = Math.max(0, LOADS.active - 1); LOADS.finished++; LOADS.last = performance.now(); itemError(url); };
}

export function initPreload(W) {
  const box = document.getElementById('loading');
  const done = () => { W.holdLoading = false; W.finishLoading?.(); };
  if (!box || !W.renderer) { done(); return; }
  run(W, box).catch((err) => console.warn('Прогрев перед игрой прерван:', err)).finally(done);
}

async function run(W, box) {
  const { renderer, scene, camera } = W;
  const t0 = performance.now();
  const gpu = gpuName(renderer);                              // без видеокарты прогревочный кадр всего мира идёт десятки секунд: пропускаем
  // ----- полоска и подпись этапа (полоска из js/look.js; если её нет, своя) -----
  if (!box.querySelector('.load-bar')) box.insertAdjacentHTML('beforeend', '<div class="load-bar" aria-hidden="true"><i></i></div>');
  const bar = box.querySelector('.load-bar i'), title = box.querySelector('h2');
  let stage = box.querySelector('.load-stage');
  if (!stage) { stage = document.createElement('p'); stage.className = 'load-stage'; stage.style.cssText = 'margin:0;color:#cfc4a8;font-size:.95em;min-height:1.2em'; box.querySelector('.load-bar')?.after(stage); }
  const show = (text, part) => {
    stage.textContent = text;
    if (bar) { bar.style.animation = 'none'; bar.style.background = 'linear-gradient(90deg,#8a6a32,#ecd197)'; bar.style.width = `${Math.round(Math.min(1, part) * 100)}%`; bar.style.transition = 'width .3s'; }
  };
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const times = {}; let tStage = performance.now(); const mark = (name) => { const t = performance.now(); times[name] = Math.round(t - tStage); tStage = t; };
  if (title) title.textContent = 'Мир готовится';

  // ----- 1. модели: ждём тишины в загрузках, параллельно скачиваем библиотеки подземелий -----
  const L = LOADS;
  const prefetch = Object.keys(FILES).filter((k) => PREFETCH.test(k) && FILES[k]);
  let fetched = 0;
  for (const k of prefetch) loadProp(FILES[k]).catch(() => {}).finally(() => { fetched++; L.last = performance.now(); });
  {
    while (performance.now() - t0 < MAX_WAIT) {
      const quiet = L.active === 0 && fetched >= prefetch.length && performance.now() - L.last > QUIET && (W.world?.cover?.length ?? 1) > 0;
      const all = L.started + prefetch.length, got = L.finished + fetched;
      show(`Модели и библиотеки: загружено ${got}`, 0.05 + 0.55 * Math.min(1, all ? got / all : 1));
      if (quiet) break;
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  mark('модели');
  // ----- 2. текстуры -----
  const textures = new Set();
  scene.traverse((o) => {
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) for (const key of Object.keys(m)) { const v = m[key]; if (v?.isTexture && !v.isRenderTargetTexture) textures.add(v); }
    if (o.isMesh && o.customDepthMaterial?.map) textures.add(o.customDepthMaterial.map);
  });
  let k = 0;
  for (const t of textures) {
    try { renderer.initTexture(t); } catch { /* текстура без картинки — пропускаем */ }
    if (++k % 40 === 0) { show(`Текстуры: ${k} из ${textures.size}`, 0.6 + 0.12 * (k / textures.size)); await frame(); }
  }

  mark('текстуры');
  // ----- 3. шейдеры -----
  show('Собираем шейдеры…', 0.75); await frame();
  try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera); } catch (err) { console.warn('Шейдеры собраны не все:', err); }

  mark('шейдеры');
  // ----- 4. весь мир одним кадром: геометрия в видеокарту, шейдеры теней -----
  show('Прогреваем мир и тени…', 0.88); await frame();
  const culled = [];
  if (!gpu.soft) scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
  const far = camera.far;
  if (!gpu.soft) try {
    camera.far = Math.max(far, 4000); camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    if (W.composer && W.quality > 0) W.composer.render(); else renderer.render(scene, camera);
  } catch (err) { console.warn('Прогревочный кадр не удался:', err); }
  finally {
    for (const o of culled) o.frustumCulled = true;
    camera.far = far; camera.updateProjectionMatrix();
  }
  await frame();
  mark('кадр мира');
  show('Готово', 1);
  if (gpu.soft) softwareNotice(W, gpu.name);
  W.preloadInfo = { ms: Math.round(performance.now() - t0), files: L.finished + fetched, textures: textures.size, objects: culled.length, times, gpu: gpu.name };
  console.info('Прогрев перед игрой:', W.preloadInfo);
  await new Promise((r) => setTimeout(r, 250));
}

// ----- браузер рисует без видеокарты -----
// Если в браузере выключено аппаратное ускорение (или нет драйвера), WebGL рисует процессором: 1–3 кадра в секунду
// на любом компьютере. Узнаём это по имени устройства отрисовки и честно говорим игроку, что включить.
function gpuName(renderer) {
  try {
    const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    return { name, soft: /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(name) };
  } catch { return { name: 'неизвестно', soft: false }; }
}
function softwareNotice(W, name) {
  try { W.applyQuality?.(0); } catch { /* качество поменяет игрок */ }
  try { W.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 0.75)); W.resize?.(); } catch { /* размер останется прежним */ }
  const chrome = /Chrome|Edg|OPR|YaBrowser/.test(navigator.userAgent), ff = /Firefox/.test(navigator.userAgent);
  const how = chrome
    ? 'Настройки браузера → Система → включите «Использовать графическое ускорение» и перезапустите браузер. Проверить: адрес <b>chrome://gpu</b>, строка WebGL должна быть «Hardware accelerated».'
    : ff ? 'Настройки → Общие → Производительность: снимите «Использовать рекомендуемые настройки» и включите «По возможности использовать аппаратное ускорение», затем перезапустите браузер.'
      : 'Включите в настройках браузера аппаратное (графическое) ускорение и перезапустите браузер.';
  const box = document.createElement('div');
  box.className = 'skin-panel riveted'; box.setAttribute('role', 'alert');
  box.style.cssText = 'position:fixed;left:50%;top:5em;transform:translateX(-50%);z-index:200;max-width:34em;padding:1em 1.3em;color:#eee2c4;line-height:1.45;font:15px/1.45 system-ui,sans-serif;background:linear-gradient(#3a281a,#24170e);border:2px solid #b08a4a;border-radius:.4em;box-shadow:0 .4em 1.6em rgba(0,0,0,.7)';
  box.innerHTML = `<b style="color:#ffcf7a;font-size:1.1em">Браузер рисует игру без видеокарты</b>`
    + `<p style="margin:.5em 0">Поэтому кадров очень мало (1–3 в секунду) на любом компьютере. ${how}</p>`
    + `<p style="margin:.5em 0;opacity:.75;font-size:.9em">Если не помогло — обновите драйвер видеокарты. Устройство отрисовки сейчас: ${name.replace(/[<>&]/g, '')}. Пока графика переключена на «низкое».</p>`
    + '<button type="button" class="btn">Понятно</button>';
  box.querySelector('button').addEventListener('click', () => box.remove());
  (document.getElementById('game') ?? document.body).appendChild(box);
  console.warn('WebGL работает без видеокарты:', name);
}
