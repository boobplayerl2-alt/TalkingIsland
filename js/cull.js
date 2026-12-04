// ============================================================================
//  ДАЛЬНИЕ НЕПОДВИЖНЫЕ ПРЕДМЕТЫ ВЫКЛЮЧАЮТСЯ. В сцене десятки тысяч домов, деревьев, камней и кусков земли двух континентов.
//  three.js каждый кадр проверяет каждый из них трижды (картинка, тени, отражения), хотя за туманом ничего не видно.
//  Здесь предметы, которые стоят на месте, выключаются, когда они дальше границы тумана от камеры и от героя,
//  и включаются обратно, когда герой подходит. Другой континент выключается целиком тем же правилом.
//
//  Как это устроено и почему безопасно для остального кода:
//   - свойство visible не трогается (им управляют хозяева предметов); выключение — это layers.mask = 0, включение возвращает прежнюю маску;
//   - предмет считается неподвижным, если он и все его части не менялись 8 секунд подряд; персонажи, спрайты, частицы,
//     источники света и всё с frustumCulled = false не трогаются никогда;
//   - дважды в секунду каждый выключаемый предмет сверяется: сдвинулся, получил новую часть или убран из сцены — он включается
//     и больше не выключается. Поэтому переставлять и убирать предметы можно как раньше, правил для кода игры нет.
//  Не выключать предмет совсем: object.userData.noCull = true. Проверка: __game.W.cull.stats(). Отключить: ?nocull в адресе страницы.
//  Подключается из js/game.js.
// ============================================================================
import * as THREE from 'three';

const WATCH = 8000;                                          // сколько миллисекунд предмет должен простоять без движения
const MARGIN = 60, HYST = 25;                                // запас за границей тумана и зазор, чтобы предмет на границе не мигал

export function initCull(W) {
  const { scene, camera, P } = W;
  if (new URLSearchParams(location.search).has('nocull')) return;
  const recs = [];                                           // неподвижные предметы: { o, sig, x, z, r, on, nodes, masks }
  const watch = [];                                          // кандидаты: { o, sig, since, moves }
  const v = new THREE.Vector3();
  let offN = 0, neverN = 0;

  const sigOf = (o) => {
    let s = 0;
    o.traverse((c) => { const e = c.matrixWorld.elements; s += 1000.123 + e[12] * 1.1 + e[13] * 1.3 + e[14] * 1.7 + e[0] + e[2] * 0.7 + e[5] * 2 + e[8] * 0.3 + e[10] * 3; });
    return s;
  };
  // можно ли вообще выключать: только обычные сетки без костей, спрайтов, частиц и света
  const allowed = (o) => {
    let ok = true, draw = 0;
    o.traverse((c) => {
      if (c.isLight || c.isCamera || c.isSkinnedMesh || c.isBone || c.isSprite || c.isPoints || c.userData.noCull || c.layers.mask !== 1) ok = false;
      if (c.isMesh || c.isLine) { draw++; if (c.frustumCulled === false) ok = false; }
    });
    return ok && draw > 0;
  };
  // круг на земле, в который помещается предмет со всеми частями
  const bounds = (rec) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; rec.nodes = [];
    rec.o.traverse((c) => {
      rec.nodes.push(c);
      if (!c.geometry) return;
      let sp = c.isInstancedMesh ? c.boundingSphere : c.geometry.boundingSphere;
      if (!sp) { if (c.isInstancedMesh) c.computeBoundingSphere(); else c.geometry.computeBoundingSphere(); sp = c.isInstancedMesh ? c.boundingSphere : c.geometry.boundingSphere; }
      if (!sp || !(sp.radius >= 0)) return;
      v.copy(sp.center).applyMatrix4(c.matrixWorld);
      const r = sp.radius * c.matrixWorld.getMaxScaleOnAxis();
      x0 = Math.min(x0, v.x - r); x1 = Math.max(x1, v.x + r); z0 = Math.min(z0, v.z - r); z1 = Math.max(z1, v.z + r);
    });
    if (x0 === Infinity) return false;
    rec.x = (x0 + x1) / 2; rec.z = (z0 + z1) / 2; rec.r = Math.hypot(x1 - x0, z1 - z0) / 2;
    return true;
  };
  const show = (rec) => { if (rec.on) return; rec.on = true; offN--; for (let i = 0; i < rec.nodes.length; i++) rec.nodes[i].layers.mask = rec.masks[i]; };
  const hide = (rec) => { if (!rec.on) return; rec.on = false; offN++; rec.masks = rec.nodes.map((c) => c.layers.mask); for (const c of rec.nodes) c.layers.mask = 0; };
  const never = (o) => { o._cull = 2; neverN++; };

  // дальность: граница тумана с запасом; камера, поднятая высоко (облёты, снимки), видит дальше
  const range = () => Math.max(scene.fog?.far ?? 190, 190) + MARGIN + Math.max(0, camera.position.y - 60) * 2;
  let lx = 1e9, lz = 1e9, lcx = 1e9, lcz = 1e9, lt = 0, lr = 0;
  function sweep(now) {
    const R = range(), px = P.pos.x, pz = P.pos.z, cx = camera.position.x, cz = camera.position.z;
    if (now - lt < 300 && Math.abs(px - lx) + Math.abs(pz - lz) < 6 && Math.abs(cx - lcx) + Math.abs(cz - lcz) < 6 && R === lr) return;
    lt = now; lx = px; lz = pz; lcx = cx; lcz = cz; lr = R;
    for (let i = 0; i < recs.length; i++) {
      const rec = recs[i], lim = R + rec.r;
      let d = Math.hypot(rec.x - px, rec.z - pz);
      if (d > lim) d = Math.min(d, Math.hypot(rec.x - cx, rec.z - cz));
      // скрытый хозяином предмет (visible = false) держим включённым: он и так не рисуется, а когда хозяин его покажет
      // в другом месте, он должен появиться сразу. Сдвинувшийся предмет не выключаем: его разберёт сверка.
      if (rec.on) { if (d > lim + HYST && rec.o.visible && sigOf(rec.o) === rec.sig) hide(rec); } else if (d < lim || !rec.o.visible) show(rec);
    }
  }

  // сверка по кругу: за 0,4 секунды обходятся все предметы и кандидаты
  let vi = 0, wi = 0, scanAt = 0, vt = 0;
  function verify(now) {
    const part = Math.min(1, (now - vt) / 400); vt = now;       // доля круга за этот кадр: при любой частоте кадров круг занимает 0,4 секунды
    for (let n = Math.min(recs.length, Math.ceil(recs.length * part) + 20); n > 0; n--) {
      if (vi >= recs.length) vi = 0;
      const rec = recs[vi];
      if (rec.o.parent !== scene || sigOf(rec.o) !== rec.sig) {                 // убран из сцены или сдвинулся: включаем и забываем
        show(rec);
        if (rec.o.parent === scene) never(rec.o); else rec.o._cull = undefined;
        recs[vi] = recs[recs.length - 1]; recs.pop();
      } else vi++;
    }
    for (let n = Math.min(watch.length, Math.ceil(watch.length * part) + 20); n > 0; n--) {
      if (wi >= watch.length) wi = 0;
      const w = watch[wi]; let drop = false;
      if (w.o.parent !== scene) { w.o._cull = undefined; drop = true; }
      else {
        const s = sigOf(w.o);
        if (s !== w.sig) { w.sig = s; w.since = now; if (++w.moves > 4) { never(w.o); drop = true; } }
        else if (!w.o.visible) w.since = now;                 // скрытые заготовки (запас эффектов) под выключение не берём
        else if (now - w.since > WATCH) {
          drop = true;
          const rec = { o: w.o, sig: s, on: true, x: 0, z: 0, r: 0, nodes: null, masks: null };
          if (allowed(w.o) && bounds(rec)) { w.o._cull = 1; recs.push(rec); } else never(w.o);
        }
      }
      if (drop) { watch[wi] = watch[watch.length - 1]; watch.pop(); } else wi++;
    }
    if (now > scanAt) {                                       // новые предметы сцены берём под наблюдение
      scanAt = now + 2000;
      for (const c of scene.children) if (c._cull === undefined) { if (allowed(c)) { c._cull = 0; watch.push({ o: c, sig: NaN, since: now, moves: 0 }); } else never(c); }
    }
  }

  function tick() {
    requestAnimationFrame(tick);
    if (W.holdLoading || !W.loadedAt) return;
    const now = performance.now();
    if (now < W.loadedAt + 3000) return;
    verify(now); sweep(now);
  }
  requestAnimationFrame(tick);
  W.cull = {
    stats: () => ({ static: recs.length, off: offN, watching: watch.length, untouched: neverN }),
    showAll: () => { for (const rec of recs) show(rec); },
  };
}
