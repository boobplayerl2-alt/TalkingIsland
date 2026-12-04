// ============================================================================
//  МИР ОТЗЫВАЕТСЯ НА ГЕРОЯ. Только вид, правила игры не меняются.
//  — трава приминается вокруг героя, лошади и врагов и медленно поднимается за ними (шейдер: TRAMPLE в js/terrain.js);
//  — следы ног и копыт на дорогах, на прибрежном песке и у озёр, постепенно тают;
//  — след оружия: за топором или молотом при ударе тянется светящийся шлейф цвета заточки;
//  — элитные враги (js/elites.js) крупнее и окружены искрами своего цвета; свечение по краю — в js/juice.js;
//  — появление босса: камера наезжает, сверху и снизу чёрные полосы, мир замедляется, внизу табличка с именем и титулом.
//  Движок зовёт W.feel.bossIntro(e) из js/game/enemies.js, когда босс замечает героя.
//  Камеру и замедление читает js/game/loop.js: W.camFocus, W.slowT, W.slowK. В консоли: __feel.
// ============================================================================
import * as THREE from 'three';
import { trampleU, groundH } from './terrain.js';
import { distToRoads, PONDS, ZONES, zoneAt } from './data.js';
import { forgeGlow } from './forge.js';

const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CFG = { trailMs: 180, introMs: 2600 };                                // сколько живёт след оружия (для проверок можно растянуть: __feel.cfg)
const TITLES = { ringmaster: 'Хозяин цирковой арены', gremlin_king: 'Вождь гремлинских оврагов', spider_queen: 'Королева паучьей чащи', gnome_lord: 'Владыка старых выработок', bonelord: 'Хранитель Костяных чертогов' };

export function initFeel(W) {
  try { return start(W); } catch (err) { console.warn('Модуль «мир отзывается» не запустился:', err); return null; }
}

function start(W) {
  const { scene, G, P, vfx, sfx } = W;
  W.slowT = 0; W.slowK = 1; W.camFocus = null;

  // ----- трава: герой, его след, враги рядом -----
  const trail = [];                                           // { x, z, t } — где герой недавно прошёл
  let trailT = 0;
  function trample(dt, now) {
    const pts = trampleU.value, hr = P.mounted ? 2.0 : 1.25;
    let n = 0;
    const put = (x, z, r, w) => { if (n < pts.length && w > 0.02) pts[n++].set(x, z, r, w); };
    put(P.pos.x, P.pos.z, hr, 1);
    if ((trailT -= dt) <= 0) {
      trailT = 0.18;
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(last.x - P.pos.x, last.z - P.pos.z) > 0.7) { trail.push({ x: P.pos.x, z: P.pos.z, t: now, r: hr }); if (trail.length > 5) trail.shift(); }
    }
    for (let i = trail.length - 1; i >= 0; i--) { const p = trail[i], age = (now - p.t) / 1000; put(p.x, p.z, p.r * 0.9, Math.max(0, 1 - age / 3.2) ** 1.5); }      // трава встаёт за три секунды
    const near = [];
    for (const e of G.enemies) { if (!e.actor || e.state === 'dead') continue; const d = Math.abs(e.pos.x - P.pos.x) + Math.abs(e.pos.z - P.pos.z); if (d < 40) near.push([d, e]); }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, e] of near) put(e.pos.x, e.pos.z, (e.tpl?.radius ?? 0.6) * 1.6 + 0.4, 0.9);
    while (n < pts.length) pts[n++].w = 0;
  }

  // ----- следы: тёмные отпечатки на дорогах, песке и у воды -----
  const MAXP = 240;
  const printTex = (() => {
    const c = document.createElement('canvas'); c.width = 32; c.height = 64; const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.beginPath(); x.ellipse(16, 22, 9, 14, 0, 0, 6.283); x.fill();       // носок
    x.beginPath(); x.ellipse(16, 50, 7, 9, 0, 0, 6.283); x.fill();        // пятка
    const t = new THREE.CanvasTexture(c); return t;
  })();
  const hoofTex = (() => {
    const c = document.createElement('canvas'); c.width = 32; c.height = 32; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.beginPath(); x.arc(16, 16, 13, 0.35, 6.283 - 0.35); x.lineTo(16, 16); x.fill();
    const t = new THREE.CanvasTexture(c); return t;
  })();
  const makePrints = (tex, w, h) => {
    const geo = new THREE.PlaneGeometry(w, h); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    const m = new THREE.InstancedMesh(geo, mat, MAXP); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.renderOrder = 3; m.count = MAXP; scene.add(m);
    return { m, born: new Float32Array(MAXP).fill(-1e9), str: new Float32Array(MAXP), next: 0 };
  };
  const feet = makePrints(printTex, 0.22, 0.42), hooves = makePrints(hoofTex, 0.36, 0.36);
  const M = new THREE.Matrix4(), Qp = new THREE.Quaternion(), Vp = new THREE.Vector3(), Sp = new THREE.Vector3(1, 1, 1), Yax = new THREE.Vector3(0, 1, 0);
  const soft = (x, z) => {                                    // насколько земля берёт след: дорога, песок, берег озера
    if (G.dng || G.castle || W.inCity?.(P.pos)) return 0;
    if (distToRoads(x, z) < 2.6) return 0.55;
    const amb = ZONES[zoneAt(x, z)]?.amb;
    if (amb === 'coast') return 0.5;
    for (const p of PONDS) if (Math.hypot(x - p.x, z - p.z) < (p.r ?? 18) + 5) return 0.6;
    if (amb === 'ravine' || amb === 'mine') return 0.35;
    return 0;
  };
  function stamp(set, x, z, yaw, k, now) {
    const i = set.next; set.next = (i + 1) % MAXP;
    M.compose(Vp.set(x, 0.03, z), Qp.setFromAxisAngle(Yax, yaw), Sp);
    set.m.setMatrixAt(i, M); set.born[i] = now; set.str[i] = k;
    set.m.instanceMatrix.needsUpdate = true;
  }
  let stepDist = 0, side = 1, lastX = P.pos.x, lastZ = P.pos.z;
  function prints(dt, now) {
    const dx = P.pos.x - lastX, dz = P.pos.z - lastZ, d = Math.hypot(dx, dz);
    lastX = P.pos.x; lastZ = P.pos.z;
    if (d > 5) { stepDist = 0; return; }                      // перенёсся
    stepDist += d;
    const stride = P.mounted ? 1.4 : 0.85;
    if (stepDist >= stride && d > 0.001) {
      stepDist = 0;
      const k = soft(P.pos.x, P.pos.z);
      if (k > 0 && W.quality > 0) {
        const yaw = Math.atan2(dx, dz), nx = dz / d, nz = -dx / d;
        if (P.mounted) { for (const [f, s] of [[1.0, 0.35], [-0.9, -0.35]]) stamp(hooves, P.pos.x + dx / d * f + nx * s * side, P.pos.z + dz / d * f + nz * s * side, yaw, k, now); }
        else stamp(feet, P.pos.x + nx * 0.16 * side, P.pos.z + nz * 0.16 * side, yaw, k, now);
        side = -side;
      }
    }
    for (const set of [feet, hooves]) {                       // следы тают за 14 секунд
      const col = set.m.instanceColor.array;
      for (let i = 0; i < MAXP; i++) { const age = (now - set.born[i]) / 1000, a = age < 14 ? set.str[i] * (1 - age / 14) : 0; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = a * 0.85; }
      set.m.instanceColor.needsUpdate = true;
    }
  }

  // ----- след оружия: лента от рукояти к острию, пока идёт удар -----
  const TR = 14;
  const trGeo = new THREE.BufferGeometry();
  const trPos = new Float32Array(TR * 2 * 3), trA = new Float32Array(TR * 2);
  trGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3)); trGeo.setAttribute('alpha', new THREE.BufferAttribute(trA, 1));
  { const idx = []; for (let i = 0; i < TR - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } trGeo.setIndex(idx); }
  const trMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(1, 0.9, 0.7) } },
    vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ gl_FragColor = vec4(uColor * vA, 1.0); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const trMesh = new THREE.Mesh(trGeo, trMat); trMesh.frustumCulled = false; trMesh.renderOrder = 15; trMesh.visible = false;
  scene.add(trMesh);
  const samples = [];                                          // { a: Vector3 (у рукояти), b: Vector3 (остриё), t }
  let tipCache = { obj: null, base: new THREE.Vector3(), tip: new THREE.Vector3() };
  const melee = () => ['berserker', 'paladin'].includes(P.clsId);
  function tipOf(obj) {                                        // остриё оружия в осях кости: самый дальний угол рамки
    if (tipCache.obj === obj) return tipCache;
    const bone = obj.parent; bone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj), inv = new THREE.Matrix4().copy(bone.matrixWorld).invert(), c = new THREE.Vector3();
    let best = null, bl = -1;
    for (let i = 0; i < 8; i++) { c.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(inv); if (c.length() > bl) { bl = c.length(); best = c.clone(); } }
    tipCache = { obj, base: best.clone().multiplyScalar(0.35), tip: best };
    return tipCache;
  }
  let trailOn = 0;
  function weaponTrail(dt, now) {
    const a = P.actor, w = a?.weaponObjs?.[0];
    const swinging = !!a?.swinging && melee() && !P.mounted && w?.parent;
    trailOn = swinging ? CFG.trailMs / 1000 : Math.max(0, trailOn - dt);
    if (swinging) {
      const t = tipOf(w), bone = w.parent;
      const h = lift(), sa = t.base.clone().applyMatrix4(bone.matrixWorld), sb = t.tip.clone().applyMatrix4(bone.matrixWorld); sa.y += h; sb.y += h;
      samples.push({ a: sa, b: sb, t: now });
      if (samples.length > TR) samples.shift();
      const g = forgeGlow(P.equip.weapon);
      trMat.uniforms.uColor.value.set(g ? g.color : 0xffe2b0).multiplyScalar(g ? 1.4 + g.power * 0.4 : 1.1);
      if (g && g.power >= 1 && Math.random() < 0.5) { const s = samples[samples.length - 1].b; vfx.emit(s.x, s.y, s.z, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, 0.35, 0.22, ...new THREE.Color(g.color).multiplyScalar(2.2).toArray(), 4); }
    }
    while (samples.length && now - samples[0].t > CFG.trailMs) samples.shift();
    trMesh.visible = samples.length > 1 && trailOn > 0;
    if (!trMesh.visible) return;
    const n = samples.length;
    for (let i = 0; i < TR; i++) {
      const s = samples[Math.min(i, n - 1)], o = i * 6, age = Math.max(0, 1 - (now - s.t) / CFG.trailMs), k = i < n ? (i / Math.max(1, n - 1)) * age : 0;
      trPos[o] = s.a.x; trPos[o + 1] = s.a.y; trPos[o + 2] = s.a.z; trPos[o + 3] = s.b.x; trPos[o + 4] = s.b.y; trPos[o + 5] = s.b.z;
      trA[i * 2] = k * 0.15; trA[i * 2 + 1] = k * 0.95;
    }
    trGeo.attributes.position.needsUpdate = true; trGeo.attributes.alpha.needsUpdate = true;
  }
  // У героя P.actor.root стоит на рельефе через шейдер, а weaponObjs считаются без подъёма: учитываем высоту земли
  const lift = () => groundH(P.pos.x, P.pos.z);

  // ----- элитные враги: крупнее, вокруг искры своего цвета -----
  function elites() {
    for (const e of G.enemies) {
      if (!e.elite || !e.actor || e.state === 'dead') continue;
      if (Math.abs(e.pos.x - P.pos.x) > 45 || Math.abs(e.pos.z - P.pos.z) > 40) continue;
      const root = e.actor.root;
      if (!root.userData.elite) { root.userData.elite = true; root.scale.multiplyScalar(1.18); }
      for (let i = 0; i < 2; i++) {                                // искры кружат у ног и поднимаются
        const a = Math.random() * 6.283, r = (e.tpl.radius ?? 0.7) * 1.4, [cr, cg, cb] = e.elite.spark;
        vfx.emit(e.pos.x + Math.cos(a) * r, 0.15 + Math.random() * 0.5, e.pos.z + Math.sin(a) * r, -Math.sin(a) * 1.2, 1.4 + Math.random() * 1.2, Math.cos(a) * 1.2, 0.8, 0.32, cr, cg, cb, -0.4);
      }
      if (Math.random() < 0.08) vfx.ring(e.pos, e.elite.ringC ??= (Math.round(e.elite.spark[0] / 2.6 * 255) << 16) | (Math.round(e.elite.spark[1] / 2.6 * 255) << 8) | Math.round(e.elite.spark[2] / 2.6 * 255), (e.tpl.radius ?? 0.7) * 0.8, (e.tpl.radius ?? 0.7) * 2.2, 0.6, 0.12, 1.6);
    }
  }

  // ----- появление босса -----
  const root = document.getElementById('game') ?? document.body;
  const top = document.createElement('div'), bot = document.createElement('div'), plate = document.createElement('div');
  top.className = 'cine-bar top'; bot.className = 'cine-bar bot'; plate.className = 'boss-plate';
  plate.setAttribute('role', 'status');
  root.append(top, bot, plate);
  const seen = new WeakMap();
  let intro = null, zoomCur = 0;
  function bossIntro(e) {
    const now = performance.now();
    if ((seen.get(e) ?? -1e9) > now - 90000 || intro) return false;           // не чаще раза в полторы минуты на босса
    seen.set(e, now);
    intro = { e, t0: now, dur: STILL ? 1800 : CFG.introMs };
    plate.innerHTML = `<small>${TITLES[e.type] ?? 'Хозяин этих мест'}</small><b>${e.tpl.name}</b><i>ур. ${e.level}</i>`;
    root.classList.add('cine-on'); plate.classList.remove('out'); plate.classList.add('on');
    sfx.play('bossintro'); sfx.play('roar'); vfx.kick(0.5); vfx.ring(e.pos, 0xff6a3a, 1, 10, 0.9); vfx.flashAt(e.pos, 0xff6a3a, 40);
    if (!STILL) { W.slowT = intro.dur / 1000 * 0.75; W.slowK = 0.3; }
    W.camFocus = new THREE.Vector3();
    return true;
  }
  function updateIntro(now, dt) {
    let want = 0;
    if (intro) {
      const k = (now - intro.t0) / intro.dur, e = intro.e;
      if (k >= 1 || e.state === 'dead' || !e.actor) {
        intro = null; W.camFocus = null; root.classList.remove('cine-on'); plate.classList.add('out');
        setTimeout(() => { if (!intro) plate.classList.remove('on', 'out'); }, 600);
      } else {
        const m = k < 0.75 ? 0.92 : 0.92 * (1 - (k - 0.75) / 0.25);         // камера смотрит на босса и возвращается к герою
        W.camFocus.set(P.pos.x + (e.pos.x - P.pos.x) * m, 0, P.pos.z + (e.pos.z - P.pos.z) * m);
        want = k < 0.75 ? -0.22 : -0.22 * (1 - (k - 0.75) / 0.25);
      }
    }
    const next = zoomCur + (want - zoomCur) * Math.min(1, dt * 4);           // приближение поверх выбранного игроком
    W.zoom += next - zoomCur; zoomCur = next;
  }

  // ----- кадр -----
  let last = performance.now(), stopped = false;
  function frame(now) {
    if (stopped) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.hidden) return;
    const tp = performance.now();
    try { trample(dt, now); prints(dt, now); weaponTrail(dt, now); elites(); updateIntro(now, dt); W.perf?.add('трава, следы, элита', performance.now() - tp); }
    catch (err) { console.warn('Модуль «мир отзывается» остановлен:', err); stopped = true; }
  }
  requestAnimationFrame(frame);
  const api = { bossIntro, get intro() { return intro; }, trample: trampleU, feet, hooves, trail: trMesh, lift, cfg: CFG, soft, stamp: (x, z, yaw = 0, k = 0.6, horse = false) => stamp(horse ? hooves : feet, x, z, yaw, k, performance.now()) };
  W.feel = api; window.__feel = api;
  return api;
}
