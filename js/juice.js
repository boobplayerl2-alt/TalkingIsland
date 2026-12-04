// ============================================================================
//  ОТКЛИК И ЧИТАЕМОСТЬ: то, что делает бой «сочным» и картинку понятнее. Правил игры не меняет.
//  — задержка кадра (hitstop): мир на долю секунды замирает на крите, добивании и тяжёлом умении;
//  — цифры урона разлетаются в стороны, крупный удар крупнее, крит — золотой с отскоком (css/juice.css);
//  — гибель врага: душа поднимается вверх, скелеты рассыпаются костями, при растворении тело тлеет искрами;
//  — обводка: враг под курсором светится золотым контуром, выбранная цель — красным;
//  — силуэт героя: если героя закрыл дом или стена, сквозь них видна его золотая фигура;
//  — тени облаков медленно плывут по земле.
//  Движок зовёт W.juice.hit(e, dmg, crit) и W.juice.kill(e) из js/game/enemies.js; задержку кадра читает js/game/loop.js (W.stopT).
//  Всё остальное модуль делает сам, своим requestAnimationFrame, как js/look.js. В консоли: __juice.
// ============================================================================
import * as THREE from 'three';

const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const RIM_HOVER = new THREE.Color(1.0, 0.78, 0.35), RIM_TARGET = new THREE.Color(1.2, 0.28, 0.18), BLACK = new THREE.Color(0, 0, 0);

export function initJuice(W) {
  try { return start(W); } catch (err) { console.warn('Модуль отклика не запустился:', err); return null; }
}

function start(W) {
  const { scene, G, P, vfx } = W;
  W.stopT = 0;
  const stop = (t) => { if (!STILL) W.stopT = Math.max(W.stopT, t); };

  // ----- удар и гибель -----
  const isBone = (e) => /^skel|bonelord|necro/.test(e.type) || /skel/i.test(e.tpl?.model ?? '');
  function hit(e, dmg, crit) {
    if (crit) stop(0.055);
    else if (dmg >= e.st.hp * 0.3) stop(0.035);
  }
  const shardGeo = new THREE.BoxGeometry(0.11, 0.11, 0.5), shardMat = new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.8 });
  function bones(p, n) {                                      // кости разлетаются, падают и подпрыгивают на земле
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(shardGeo.clone(), shardMat.clone()); m.castShadow = false;      // vfx убирает и освобождает свои меши, поэтому у каждой кости своя копия
      const a = Math.random() * 6.283, s = 2 + Math.random() * 3.5, vx = Math.cos(a) * s, vz = Math.sin(a) * s, vy = 3 + Math.random() * 4;
      const rx = (Math.random() - 0.5) * 18, rz = (Math.random() - 0.5) * 18, y0 = 0.6 + Math.random() * 0.8, life = 1.9;
      m.material.transparent = true;
      vfx.add(m, life, (k) => {
        const t = k * life, tt = Math.min(t, 0.9);                // после 0.9 с кость лежит
        let y = y0 + vy * tt - 9 * tt * tt;
        if (y < 0.05) y = 0.05 + Math.abs(Math.sin(tt * 9)) * 0.12 * (1 - tt);
        m.position.set(p.x + vx * tt * 0.8, y, p.z + vz * tt * 0.8);
        m.rotation.set(rx * tt, a, rz * tt);
        m.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      });
    }
  }
  function kill(e) {
    const p = e.pos, h = e.tpl?.height ?? 1.6, boss = !!e.boss;
    stop(boss ? 0.22 : 0.06);
    for (let i = 0; i < (boss ? 40 : 14); i++) {              // душа: бледные огоньки уходят вверх
      const a = Math.random() * 6.283, r = Math.random() * 0.5;
      vfx.emit(p.x + Math.cos(a) * r, h * (0.3 + Math.random() * 0.6), p.z + Math.sin(a) * r, Math.cos(a) * 0.3, 1.6 + Math.random() * 2.2, Math.sin(a) * 0.3, 0.9 + Math.random() * 0.7, 0.28 + Math.random() * 0.2, 1.3, 1.5, 1.9, -0.6);
    }
    if (isBone(e)) bones(p, boss ? 16 : 8);
    else vfx.burst(p, { n: 12, y: 0.25, color: [0.62, 0.52, 0.4], speed: 3, up: 1.4, life: 0.8, size: 0.6, grav: -0.2, radius: 0.6 });      // пыль от падения
    if (boss) { vfx.ring(p, 0xffe2a0, 1, 14, 1.1, 0.16, 1.6); vfx.ring(p, 0xffffff, 0.5, 8, 0.6); }
  }
  // Пока тело растворяется (js/look.js гасит его с 1.3 до 2.3 с после гибели), с него поднимаются тлеющие искры
  function embers() {
    for (const e of G.enemies) {
      if (e.state !== 'dead' || !e.actor || e.deadT < 1.1 || e.deadT > 2.3) continue;
      if (Math.abs(e.pos.x - P.pos.x) > 40 || Math.abs(e.pos.z - P.pos.z) > 40) continue;
      const h = e.tpl?.height ?? 1.6, bone = isBone(e);
      for (let i = 0; i < (e.boss ? 5 : 2); i++) {
        const a = Math.random() * 6.283, r = Math.random() * (e.tpl?.radius ?? 0.6);
        vfx.emit(e.pos.x + Math.cos(a) * r, Math.random() * h * 0.6, e.pos.z + Math.sin(a) * r, 0, 0.8 + Math.random(), 0, 0.6 + Math.random() * 0.4, 0.16 + Math.random() * 0.12, ...(bone ? [0.9, 1.3, 2.0] : [2.2, 1.1, 0.35]), -0.4);
      }
    }
  }

  // ----- обводка: свечение по краю силуэта у материалов врага -----
  const patched = new WeakSet();
  function rimPatch(m) {
    if (patched.has(m) || !m.isMeshStandardMaterial) return;
    patched.add(m);
    const u = { value: new THREE.Color(0, 0, 0) };
    m.userData.rim = u;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      prev?.call(m, sh, r);
      sh.uniforms.uRim = u;
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec3 uRim;\nvoid main() {')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float rimF = 1.0 - clamp( abs( dot( normal, normalize( vViewPosition ) ) ), 0.0, 1.0 ); totalEmissiveRadiance += uRim * ( pow( rimF, 1.8 ) * 2.4 + 0.1 ); }');
    };
    m.customProgramCacheKey = () => `${prevKey ? prevKey.call(m) : ''}|rim`;
    m.needsUpdate = true;
  }
  const actorMats = (a) => { const out = []; a.root.traverse((o) => { if (o.isMesh && !o.userData.enemy) for (const m of [].concat(o.material)) out.push(m); }); return out; };
  const lit = new Map();                                      // actor → цвет обводки, что сейчас стоит
  function setRim(actor, color) {
    for (const m of actorMats(actor)) { rimPatch(m); m.userData.rim?.value.copy(color); }
    if (color === BLACK) lit.delete(actor); else lit.set(actor, color);
  }
  const seenActors = new WeakSet();
  function rims(t) {
    for (const e of G.enemies) if (e.actor && !seenActors.has(e.actor) && e.actor.model) { seenActors.add(e.actor); for (const m of actorMats(e.actor)) rimPatch(m); }      // заранее, чтобы первое наведение не дёргало кадр
    const want = new Map();
    for (const e of G.enemies) if (e.elite && e.actor && e.state !== 'dead' && Math.abs(e.pos.x - P.pos.x) < 50 && Math.abs(e.pos.z - P.pos.z) < 50) want.set(e.actor, e.elite.rimC ??= new THREE.Color(...e.elite.rim));      // элита светится своим цветом всегда (js/elites.js)
    const tg = P.target && P.target.state !== 'dead' ? P.target.actor : null;
    const hv = G.hover && G.hover.state !== 'dead' ? G.hover.actor : null;
    if (hv) want.set(hv, RIM_HOVER);
    if (tg) want.set(tg, RIM_TARGET);
    for (const [a] of lit) if (!want.has(a)) setRim(a, BLACK);
    const pulse = 0.75 + Math.sin(t * 6) * 0.25;
    for (const [a, c] of want) { if (!lit.has(a) || lit.get(a) !== c) setRim(a, c); if (c === RIM_TARGET) for (const m of actorMats(a)) m.userData.rim?.value.copy(c).multiplyScalar(pulse); }
  }

  // ----- силуэт героя сквозь стены -----
  // Герой пишет 1 в буфер трафарета; двойник рисуется только там, где героя закрыла другая геометрия (глубина больше)
  // и где самого героя не видно (трафарет не 1). Так не подсвечиваются собственные руки за телом.
  const ghostMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.72, 0.3), transparent: true, opacity: 0.6, fog: false, depthWrite: false, depthFunc: THREE.GreaterDepth,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
  const heroMats = new WeakSet();
  let ghostT = 0;
  function ghosts() {
    const now = performance.now();
    if (now < ghostT) return;
    ghostT = now + 500;                                       // раз в полсекунды: смена оружия добавляет новые меши
    if (P.heroMark) P.heroMark.traverse((o) => { o.userData.noXray = true; });
    const meshes = [];
    P.actor.root.traverse((o) => { if (o.isMesh && !o.userData.noXray && !o.userData.ghost && o.visible !== false && o.material && !(o.material.blending === THREE.AdditiveBlending)) meshes.push(o); });
    for (const o of meshes) {
      for (const m of [].concat(o.material)) if (!heroMats.has(m)) {
        heroMats.add(m);
        Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp });
      }
      if (o.userData.ghostMade) continue;
      o.userData.ghostMade = true;
      let g;
      if (o.isSkinnedMesh) { g = new THREE.SkinnedMesh(o.geometry, ghostMat); g.bind(o.skeleton, o.bindMatrix); g.bindMode = o.bindMode; }
      else g = new THREE.Mesh(o.geometry, ghostMat);
      g.userData.ghost = true; g.userData.noXray = true; g.castShadow = false; g.receiveShadow = false; g.frustumCulled = false; g.renderOrder = 30;
      o.add(g);
    }
  }

  // ----- тени облаков: сетка по рельефу вокруг героя, текстура затемняет землю и медленно плывёт -----
  const cloudTex = (() => {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d'); let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) {
      const cx = rnd() * S, cy = rnd() * S, r = 18 + rnd() * 46;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {            // бесшовно: рисуем и за краем
        const g = x.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, r);
        g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.6, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g; x.fillRect(cx + ox - r, cy + oy - r, r * 2, r * 2);
      }
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  const CLOUD = 90, SIZE = 220;                              // размер облачного узора в мире и сетки
  const cloudMat = new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.5, depthWrite: false, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const cloudGeo = new THREE.PlaneGeometry(SIZE, SIZE, 90, 90); cloudGeo.rotateX(-Math.PI / 2);
  const clouds = new THREE.Mesh(cloudGeo, cloudMat);
  clouds.frustumCulled = false; clouds.renderOrder = 2; clouds.position.y = 0.14;      // выше всех плит мостовой (верх плиты до 0,115): на высоте 0,05 тень ложилась только на плиты пониже, и площадь шла тёмными квадратами
  cloudTex.repeat.set(SIZE / CLOUD, SIZE / CLOUD);
  scene.add(clouds);
  let drift = 0;
  function updateClouds(dt) {
    const on = W.quality > 0 && !G.dng;
    clouds.visible = on;
    if (!on) return;
    drift += dt * 0.0035;
    const fx = Math.round(W.focus.x / 4) * 4, fz = Math.round(W.focus.z / 4) * 4;            // сетка переезжает шагами, узор стоит на месте
    clouds.position.x = fx; clouds.position.z = fz;
    cloudTex.offset.set((fx - SIZE / 2) / CLOUD + drift, (-fz - SIZE / 2) / CLOUD + drift * 0.4);
    const day = Math.min(1, Math.max(0, (W.sun.intensity - 0.5) / 0.7)), rain = window.__look?.state?.rain ?? 0;
    cloudMat.opacity = 0.55 * day * (1 - rain * 0.6);
  }

  // ----- кадр -----
  let last = performance.now(), stopped = false, frames = 0;
  function frame(now) {
    if (stopped) return;
    requestAnimationFrame(frame); frames++;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.hidden) return;
    const tp = performance.now();
    try { embers(); rims(now / 1000); ghosts(); updateClouds(dt); W.perf?.add('отклик и силуэт', performance.now() - tp); }
    catch (err) { console.warn('Модуль отклика остановлен:', err); stopped = true; }
  }
  requestAnimationFrame(frame);
  const prep = (actor) => { for (const m of actorMats(actor)) rimPatch(m); };      // обводка заранее: зовёт прогрев на экране загрузки (js/preload.js)
  const api = { hit, kill, stop, clouds, ghostMat, ghosts, rims, prep, state: () => ({ stopped, ghostT, frames, hidden: document.hidden }) };
  W.juice = api; window.__juice = api; api.W = W;            // W для проверок из консоли
  return api;
}
