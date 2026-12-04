// Воздух Большой земли: погода по поясам. В Ледяных кряжах идёт снег, в Мёртвых землях падает пепел,
// над дюнами и пустошами ветер несёт песок. Подключается из js/mainland.js; на острове ничего не рисует.
// Одно облако точек держится вокруг героя: частица, вылетевшая из объёма, входит с другой стороны.
// Пока герой в снегу или пепле, дождь из js/look.js выключается (через его же открытую ручку __look.rain).
// На низком качестве графики погода не рисуется, как и дождь.
// В консоли: __air.state — что сейчас идёт; __air.force = true — показать погоду и на низком качестве.
import * as THREE from 'three';
import { inMainland, mainZoneAt } from './mainland-data.js';
import { groundH } from './terrain.js';

// вид погоды: цвет, размер точки, скорость падения, ветер (x, z), высота объёма, плотность (доля точек), прозрачность
const KINDS = {
  snow: { color: 0xffffff, size: 0.46, fall: 3.2, wind: [1.6, 0.7], top: 26, part: 1, opacity: 0.9 },
  flurry: { color: 0xf4f8ff, size: 0.4, fall: 2.4, wind: [1.0, 0.5], top: 26, part: 0.45, opacity: 0.8 },      // в мари снег реже
  ash: { color: 0xa8a29a, size: 0.4, fall: 0.9, wind: [0.7, -0.4], top: 22, part: 0.7, opacity: 0.7 },
  gloom: { color: 0x9a86c0, size: 0.36, fall: 0.5, wind: [0.3, 0.3], top: 18, part: 0.5, opacity: 0.6 },       // у цитадели пепел с лиловым отсветом
  sand: { color: 0xf0dca8, size: 0.26, fall: 0.25, wind: [9.5, 2.2], top: 4.5, part: 0.6, opacity: 0.42 },
};
const ZONE_KIND = { m1: 'sand', m2: 'sand', m4: 'flurry', m5: 'snow', m6: 'snow', m7: 'ash', m8: 'ash', m9: 'gloom' };

export function initMainAir(W) {
  const { P, scene } = W;
  const N = 1100, BOX = 76, pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * BOX; pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = (Math.random() - 0.5) * BOX; seed[i] = Math.random(); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const c = document.createElement('canvas'); c.width = c.height = 32;
  { const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); }
  const mat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.3, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true, fog: true });
  mat.defines = { NO_TERRAIN: '' };                           // частицы висят в воздухе, рельеф им не нужен
  const cloud = new THREE.Points(geo, mat);
  cloud.frustumCulled = false; cloud.renderOrder = 8; cloud.visible = false;
  scene.add(cloud);

  const state = { kind: '', level: 0 }, air = { state, force: false };
  let cur = null, last = performance.now(), stopped = false, gust = 0;
  function frame(now) {
    if (stopped) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.hidden) return;
    try {
      const here = inMainland(P.pos.x, P.pos.z) && !W.G.dng && !W.G.castle && (W.quality > 0 || air.force);
      const want = here ? ZONE_KIND[mainZoneAt(P.pos.x, P.pos.z)] ?? '' : '';
      // смена погоды: старая стихает, потом набирает силу новая
      if (want !== state.kind) { state.level -= dt / 2.5; if (state.level <= 0) { state.level = 0; state.kind = want; cur = KINDS[want] ?? null; if (cur) { mat.color.setHex(cur.color); mat.size = cur.size; } } }
      else if (cur) state.level = Math.min(1, state.level + dt / 4);
      cloud.visible = !!cur && state.level > 0.01;
      if (!cloud.visible) return;
      if ((state.kind === 'snow' || state.kind === 'flurry' || state.kind === 'ash' || state.kind === 'gloom') && window.__look?.state.raining) window.__look.rain(false);
      gust += dt;
      const g = 1 + 0.35 * Math.sin(gust * 0.5) + 0.2 * Math.sin(gust * 1.3), out = geo.attributes.position.array, show = Math.floor(N * cur.part);
      mat.opacity = cur.opacity * state.level;
      geo.setDrawRange(0, show);
      for (let i = 0; i < show; i++) {
        const k = i * 3, sp = 0.6 + seed[i] * 0.8;
        pos[k] += cur.wind[0] * g * sp * dt + Math.sin(gust * 1.7 + seed[i] * 40) * 0.5 * dt;
        pos[k + 2] += cur.wind[1] * g * sp * dt + Math.cos(gust * 1.3 + seed[i] * 31) * 0.5 * dt;
        pos[k + 1] -= (cur.fall * sp * dt) / cur.top;
        if (pos[k + 1] < 0) pos[k + 1] += 1;
        // объём едет за героем: координаты в нём заворачиваются
        const lx = ((pos[k] - P.pos.x) % BOX + BOX * 1.5) % BOX - BOX / 2, lz = ((pos[k + 2] - P.pos.z) % BOX + BOX * 1.5) % BOX - BOX / 2;
        out[k] = P.pos.x + lx; out[k + 1] = groundH(P.pos.x, P.pos.z) + pos[k + 1] * cur.top; out[k + 2] = P.pos.z + lz;
      }
      geo.attributes.position.needsUpdate = true;
    } catch (err) { console.warn('Погода Большой земли остановлена:', err); stopped = true; cloud.visible = false; }
  }
  requestAnimationFrame(frame);
  window.__air = air;
  return air;
}
