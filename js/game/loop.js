// Главный цикл: небо, камера, обновление всего по кадрам
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import * as THREE from 'three';
import { groundH, heroU, windU } from '../terrain.js';
import { CONFIG, ZONES, TRAIL, CAMP, SPAWN, LAIRS, zoneAt } from '../data.js';
import { createDungeon } from '../dungeon.js';
import { actorShadows } from '../assets.js';
import { createHeroNameplate } from '../hero-nameplate.js';

export async function initLoop(W) {
  const { rand, dist2, city, renderer, scene, camera, sun, world, vfx, sfx, G, makeItem, P, recalc, save, loaded, inCity, inCamp, questDone, preview, actions,
    applyQuality, countFrame, ui, disposeObj, floatAt, makeEnemy, activate, deactivate, damageEnemy, startMove, updateEnemy, spawnProjectile, pickUp,
    damagePlayer, updatePlayer, clickable, npcs, updateGuide, updateGather, updateWalkers, updateCursor } = W;

// ---------------------------------------------------------------------------
//  Главный цикл
// ---------------------------------------------------------------------------
const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 40),
  new THREE.MeshBasicMaterial({ color: 0xff5a48, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
targetRing.rotation.x = -Math.PI / 2;
targetRing.renderOrder = 10;
targetRing.visible = false;
scene.add(targetRing);

const focus = new THREE.Vector3().copy(P.pos); W.focus = focus;
const prompt = document.getElementById('prompt');
const updateHeroNameplate = createHeroNameplate(renderer.domElement, camera, prompt);
const cityNameplates = new Map(), nameplateBounds = [];

// Время суток: полный круг за 14 минут. Большую часть круга стоит ранний вечер, затем короткие сумерки и синий час.
const DAY = [
  // Основной свет: ранний вечер. Солнце низкое и тёплое, яркость приглушена, фонари и окна уже горят.
  { t: 0.00, sun: 0xffb37a, sunI: 1.2, hemi: 0.23, sky: 0x8f7c7c, exp: 0.62, az: 1.0, lamp: 2.6 },
  { t: 0.55, sun: 0xffa868, sunI: 1.12, hemi: 0.22, sky: 0x887478, exp: 0.6, az: 1.1, lamp: 2.8 },
  { t: 0.66, sun: 0xff8a52, sunI: 0.95, hemi: 0.22, sky: 0x5e5268, exp: 0.58, az: 1.25, lamp: 3.2 },
  { t: 0.74, sun: 0x8aa6e0, sunI: 0.9, hemi: 0.27, sky: 0x2a3a58, exp: 0.56, az: 1.3, lamp: 3.4 },
  { t: 0.90, sun: 0x8aa6e0, sunI: 0.9, hemi: 0.27, sky: 0x2a3a58, exp: 0.56, az: -1.2, lamp: 3.4 },
  { t: 0.96, sun: 0xffa070, sunI: 1.05, hemi: 0.22, sky: 0x74646e, exp: 0.6, az: 0.9, lamp: 3.0 },
  { t: 1.00, sun: 0xffb37a, sunI: 1.2, hemi: 0.23, sky: 0x8f7c7c, exp: 0.62, az: 1.0, lamp: 2.6 },
];
const FOG = {                      // оттенок и дальность тумана по звуковому типу района: [цвет, сила оттенка, начало, конец]
  thicket: [0x2c4030, 0.6, 36, 120], forest: [0x6a8a5a, 0.3, 55, 165], mine: [0xa89a80, 0.4, 50, 150], ravine: [0xb09a78, 0.3, 60, 170],
  coast: [0xbfd8e8, 0.3, 80, 230], hills: [0xc0b8a0, 0.2, 70, 200],
};
// Оттенок света по районам: [множитель цвета солнца, небесный свет, свет от земли, множитель яркости кадра].
// Районы без строки берут обычный тёплый вечер. Переход плавный, за пару секунд.
const GRADE = {
  base: [[1, 1, 1], 0xcfe2ff, 0x55683a, 1],
  e1: [[1.0, 1.0, 0.9], 0xdce8d8, 0x64803a, 1.02],        // сады: мягкая зелень
  s2: [[0.94, 0.99, 1.06], 0xc2e2ff, 0x4f6c5c, 1.02],     // прибрежные луга: морская прохлада
  s3: [[0.9, 0.95, 1.04], 0xbccfe0, 0x5a5e5a, 0.97],      // дальние утёсы: серо-голубой камень
  e2: [[1.08, 0.9, 0.7], 0xe2cfa8, 0x6e5434, 0.97],       // овраги гремлинов: сепия
  n1: [[0.96, 1.04, 0.84], 0xd2ecc6, 0x4c6c34, 1.0],      // берёзовая опушка: свежая зелень
  n2: [[0.8, 0.98, 0.78], 0xa6d0a6, 0x2e4a2a, 0.93],      // густой лес: глубокая зелень
  n3: [[0.7, 0.78, 1.0], 0x9088c8, 0x283a36, 0.87],       // паучья чаща: холодный лиловый сумрак
  w2: [[1.02, 0.96, 0.86], 0xdad4c2, 0x6c6450, 1.0],      // каменистые холмы: сухая охра
  w3: [[1.06, 0.92, 0.74], 0xd6c4a2, 0x5c4c38, 0.95],     // старые выработки: рыжая пыль
  w4: [[0.9, 0.94, 1.02], 0xb6c4d2, 0x50545e, 0.95],      // дальний карьер: холодный серый камень
};
const gSun = new THREE.Color(1, 1, 1), gSky = new THREE.Color(0xcfe2ff), gGround = new THREE.Color(0x55683a); let gExp = 1;
const hemiLight = scene.children.find((c) => c.isHemisphereLight);
const cA = new THREE.Color(), cB = new THREE.Color(), fogTint = new THREE.Color(0xb6cddb);
let fogMix = 0, fogNear = 70, fogFar = 190, lampPower = 2.6, sunAz = 1.0;
G.dayT = 0.05;
function updateSky(dt, amb, zid) {
  G.dayT = (G.dayT + dt / 840) % 1;
  let i = 0;
  while (DAY[i + 1].t < G.dayT) i++;
  const a = DAY[i], b = DAY[i + 1], k = (G.dayT - a.t) / (b.t - a.t), mix = (x, y) => x + (y - x) * k;
  sun.color.copy(cA.set(a.sun)).lerp(cB.set(b.sun), k);
  sun.intensity = mix(a.sunI, b.sunI);
  hemiLight.intensity = mix(a.hemi, b.hemi);
  { const g = GRADE[zid] ?? GRADE.base, gs = 1 - Math.exp(-dt * 0.9);
    gSun.lerp(cB.setRGB(...g[0]), gs); gSky.lerp(cB.set(g[1]), gs); gGround.lerp(cB.set(g[2]), gs); gExp += (g[3] - gExp) * gs;
    sun.color.multiply(gSun); hemiLight.color.copy(gSky); hemiLight.groundColor.copy(gGround); }
  renderer.toneMappingExposure = mix(a.exp, b.exp) * gExp;
  sunAz = mix(a.az, b.az); lampPower = mix(a.lamp, b.lamp);
  const f = FOG[amb], s = 1 - Math.exp(-dt * 0.8);
  fogMix += ((f ? f[1] : 0) - fogMix) * s;
  if (f) fogTint.lerp(cB.set(f[0]), s);
  fogNear += ((f ? f[2] : 70) - fogNear) * s; fogFar += ((f ? f[3] : 190) - fogFar) * s;
  cA.set(a.sky).lerp(cB.set(b.sky), k).lerp(fogTint, fogMix);
  scene.background.copy(cA); scene.fog.color.copy(cA);
  scene.fog.near = fogNear; scene.fog.far = fogFar;
  world.lampGlow.color.set(0xffc46a).multiplyScalar(lampPower);
  if (world.winGlow) world.winGlow.opacity = Math.min(0.75, lampPower * 0.22);        // свет из окон домов
  world.ripple.offset.x += dt * 0.006; world.ripple.offset.y += dt * 0.004;         // рябь на воде
  world.streamTex.offset.y = (world.streamTex.offset.y + dt * 0.22) % 1;          // течение ручья
  world.foamTex.offset.y = (world.foamTex.offset.y - dt * 0.12) % 1;                // пена ползёт к берегу
  world.foam.material.opacity = 0.6 + Math.sin(G.time * 0.9) * 0.2;
}
const clock = new THREE.Clock();
let frame = 0, saveT = 0, lastZone = '', wasCity = inCity(P.pos);

function step(dt) {
  G.time += dt;
  frame++;

  updateCursor();
  updatePlayer(dt);

  // враги: рядом с героем оживают, вдали засыпают
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i], far = Math.max(Math.abs(e.pos.x - P.pos.x), Math.abs(e.pos.z - P.pos.z));
    if (!e.actor && far < 70) activate(e);
    else if (e.actor && far > 96 && (e.state === 'idle' || e.state === 'dead' || e.state === 'return') && !e.owner) deactivate(e);
    updateEnemy(e, dt);
  }
  const live = G.enemies.filter((e) => e.actor && e.state !== 'dead' && e.state !== 'idle');
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), min = a.tpl.radius + b.tpl.radius;
    if (d < min && d > 0.001 && !a.leap && !b.leap) {
      const push = (min - d) / 2, wa = a.boss ? 0 : 1, wb = b.boss ? 0 : 1;
      a.pos.x -= (dx / d) * push * wa; a.pos.z -= (dz / d) * push * wa;
      b.pos.x += (dx / d) * push * wb; b.pos.z += (dz / d) * push * wb;
    }
  }

  for (let i = G.timers.length - 1; i >= 0; i--) {
    const t = G.timers[i];
    t.t -= dt;
    if (t.t <= 0) { G.timers.splice(i, 1); t.fn(); }
  }
  for (let i = G.telegraphs.length - 1; i >= 0; i--) {
    const t = G.telegraphs[i];
    t.t += dt;
    const k = Math.min(t.t / t.time, 1);
    if (t.shape.shape === 'rect') t.fill.scale.set(k, 1, 1); else t.fill.scale.set(k, 1, k);
    if (t.cancel || k >= 1) {
      G.telegraphs.splice(i, 1);
      disposeObj(t.obj);
      if (!t.cancel) t.onFire(t);
    }
  }
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const p = G.projectiles[i];
    p.life -= dt;
    const from = p.obj.position, dx = p.dx * p.speed * dt, dz = p.dz * p.speed * dt;
    const cover = world.obst.firstCover(from, { x: from.x + dx, z: from.z + dz });
    from.x += dx * Math.min(cover, 1); from.z += dz * Math.min(cover, 1);
    if (!p.solid) vfx.emit(p.obj.position.x, 1.5, p.obj.position.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), 0.35, 0.6, p.color[0], p.color[1], p.color[2]);
    const hit = !P.dead && dist2(p.obj.position, P.pos) < 0.95 && !world.obst.blocksAttack(p.obj.position, P.pos);
    const fizzle = cover < 1 || inCity(p.obj.position);     // снаряды гаснут у преграды и на границе мирной зоны
    if (!hit && !fizzle && G.castle && W.coop?.mateHit?.(p.obj.position)) { W.coop.hurt({ isMate: true }, p.dmg); G.projectiles.splice(i, 1); disposeObj(p.obj); continue; }      // снаряд попал в напарника
    if (hit && !fizzle) { damagePlayer(p.dmg); if (p.poison) P.poisonT = 3; vfx.burst(p.obj.position, { n: p.solid ? 5 : 14, y: 1.4, color: p.color, speed: 5, up: 2, life: 0.4, size: 0.4 }); }
    if (fizzle) vfx.burst(p.obj.position, { n: 8, y: 1.4, color: [1.6, 1.6, 1.6], speed: 2, up: 2, life: 0.4, size: 0.3 });
    if (hit || fizzle || p.life <= 0) { G.projectiles.splice(i, 1); disposeObj(p.obj); }
  }
  // лужи яда, сети, ударные волны
  if (P.poisonT > 0) { P.poisonT -= dt; if (frame % 30 === 0) damagePlayer(4 + P.level, true); }
  for (let i = G.pools.length - 1; i >= 0; i--) {
    const p = G.pools[i];
    p.life -= dt;
    p.obj.userData.mat.opacity = 0.4 * Math.min(1, p.life);
    if (Math.random() < 0.2) { const c = p.fx ?? [0.5, 2, 0.3]; vfx.emit(p.x + rand(-p.r, p.r) * 0.7, 0.2, p.z + rand(-p.r, p.r) * 0.7, 0, 1.2, 0, 0.8, 0.4, c[0], c[1], c[2]); }
    if (!P.dead && dist2(P.pos, p) < p.r && frame % 20 === 0 && !world.obst.blocksAttack(p, P.pos)) damagePlayer(p.dps * (20 / 60), true);
    if (p.life <= 0) { G.pools.splice(i, 1); disposeObj(p.obj); }
  }
  for (let i = G.webs.length - 1; i >= 0; i--) {
    const w = G.webs[i];
    w.life -= dt;
    w.mesh.material.opacity = 0.9 * Math.min(1, w.life);
    if (w.life <= 0) { G.webs.splice(i, 1); for (const o of w.obs) world.obst.remove(o); w.mesh.material.map.dispose(); disposeObj(w.mesh); }
  }
  for (let i = G.waves.length - 1; i >= 0; i--) {
    const w = G.waves[i];
    w.r += w.speed * dt;
    w.obj.scale.setScalar(w.r);
    w.obj.material.opacity = 0.9 * (1 - (w.r / w.reach) * 0.7);
    if (!w.hit && !P.dead && Math.abs(dist2(P.pos, w) - w.r) < 1.2 && !world.obst.blocksAttack(w, P.pos)) { if (P.invuln > 0) floatAt(P.pos, 2.8, 'Уклонение', 'xp'); else damagePlayer(w.dmg); w.hit = true; }
    if (w.r >= w.reach) { G.waves.splice(i, 1); disposeObj(w.obj); }
  }
  for (let i = G.fx.length - 1; i >= 0; i--) {
    const f = G.fx[i];
    f.t += dt;
    const k = Math.min(f.t / f.life, 1);
    f.step(k);
    if (k >= 1) { G.fx.splice(i, 1); disposeObj(f.obj); }
  }
  for (let i = G.drops.length - 1; i >= 0; i--) {
    const d = G.drops[i];
    d.t += dt;
    d.spin.rotation.y += dt * 2.5;
    d.spin.position.y = 0.6 + Math.sin(d.t * 3) * 0.12;
    if (!P.dead && d.t > 0.35 && dist2(d.obj.position, P.pos) < CONFIG.pickupRange && pickUp(d)) { G.drops.splice(i, 1); disposeObj(d.obj); }
    else if (d.t > 180) { G.drops.splice(i, 1); disposeObj(d.obj); }
  }

  const tg = P.target;
  targetRing.visible = !!tg && tg.state !== 'dead' && !!tg.actor;
  if (targetRing.visible) {
    targetRing.position.set(tg.pos.x, 0.1, tg.pos.z);
    targetRing.scale.setScalar(tg.tpl.radius * 1.35);
    targetRing.material.color.set(tg.vulnerable ? 0x7dff6a : 0xff5a48);
  }

  // огонь костров и жар кузницы, пыльца
  for (const em of world.emitters) {
    if (Math.abs(em.x - focus.x) > 60 || Math.abs(em.z - focus.z) > 60) continue;
    const forge = em.kind === 'forge';
    for (let i = 0; i < 2; i++) vfx.emit(em.x + rand(-0.3, 0.3) * (forge ? 2 : 1), forge ? 1.4 : 0.3, em.z + rand(-0.3, 0.3), rand(-0.3, 0.3), rand(1.6, 3), rand(-0.3, 0.3), rand(0.45, 0.85), rand(0.6, 0.95), 1.5, 0.5, 0.1);
    if (forge && Math.random() < 0.15) vfx.emit(em.x, 1.5, em.z, rand(-2, 2), rand(2, 5), rand(-2, 2), rand(0.5, 1), 0.14, 3, 1.6, 0.4, 9);
  }
  for (const sm of world.smokes) {
    if (Math.abs(sm.x - focus.x) > 70 || Math.abs(sm.z - focus.z) > 70 || Math.random() > 0.35) continue;
    vfx.emit(sm.x + rand(-0.3, 0.3), 7.5, sm.z + rand(-0.3, 0.3), rand(0.3, 0.9), rand(1.2, 2.2), rand(-0.2, 0.3), rand(2.5, 4.5), rand(1.1, 1.9), 0.55, 0.55, 0.58, -0.4);      // дым из труб
  }
  {
    const zid = zoneAt(focus.x, focus.z), night = lampPower > 0.75, forest = ['n1', 'n2', 'n3', 's3'].includes(zid), lush = ['s1', 's2', 'e1', 'w1', 'n1'].includes(zid);
    const mx = focus.x + rand(-30, 30), mz = focus.z + rand(-22, 18);
    if (night && Math.random() < 0.6) vfx.emit(mx, rand(0.5, 2.6), mz, rand(-0.4, 0.4), rand(-0.1, 0.25), rand(-0.4, 0.4), rand(2, 4), rand(0.16, 0.26), 1.2, 2.6, 0.5);             // светлячки
    else if (!night && lush && Math.random() < 0.35) vfx.emit(mx, rand(0.6, 2.2), mz, rand(-1.4, 1.4), rand(-0.3, 0.6), rand(-1.4, 1.4), rand(1.6, 3), rand(0.2, 0.3), ...(Math.random() < 0.5 ? [2.2, 2.0, 1.2] : [2.2, 1.3, 1.7]));      // бабочки
    if (forest && Math.random() < 0.5) vfx.emit(mx, rand(6, 11), mz, rand(0.4, 1.4), rand(-1.8, -0.9), rand(-0.5, 0.5), rand(3.5, 6), rand(0.22, 0.34), ...(zid === 'n1' ? [1.9, 1.5, 0.4] : [0.9, 1.1, 0.5]), 0.25);      // падающие листья и хвоя
  }
  const flick = 1 + Math.sin(G.time * 9) * 0.15 + Math.sin(G.time * 23) * 0.08;
  // Свет костров, жаровен и горнов: пять источников переезжают к ближайшим к герою огням (как у фонарей ниже). Раньше горели все
  // огни острова разом, и видеокарта считала три десятка источников на каждую точку экрана.
  if (!W.fireLights) { for (const l of world.lights) l.visible = false; W.fireLights = Array.from({ length: 5 }, () => { const l = new THREE.PointLight(0xff8a3c, 0, 20, 1.8); scene.add(l); return l; }); W.fireT = 0; }
  W.fireT -= dt;
  if (W.fireT <= 0) {
    W.fireT = 0.5;
    const near = world.lights.map((s) => [Math.hypot(s.position.x - focus.x, s.position.z - focus.z), s]).filter((q) => q[0] < 90).sort((a, b) => a[0] - b[0]).slice(0, W.fireLights.length);
    const taken = new Set(near.map((q) => q[1])), free = W.fireLights.filter((l) => !taken.has(l.userData.src));
    for (const l of W.fireLights) if (taken.has(l.userData.src)) taken.delete(l.userData.src);
    for (const s of taken) { const l = free.pop(); if (!l) break; l.userData.src = s; l.position.copy(s.position); l.color.copy(s.color); l.distance = s.distance; l.decay = s.decay; }
    for (const l of free) l.userData.src = null;
    actorShadows(focus.x, focus.z, 22);                      // тени только у ближних персонажей (js/assets.js)
  }
  for (const l of W.fireLights) l.intensity = l.userData.src ? 26 * flick * (0.55 + lampPower * 0.24) : 0;
  // Свет фонарей: десять источников переезжают к ближайшим к герою фонарям. Число источников постоянно, поэтому скорость не падает,
  // сколько бы фонарей ни стояло на острове; дальние фонари светят ореолом. Пересадка идёт, когда источник погашен расстоянием.
  if (!W.lampLights) { W.lampLights = Array.from({ length: 6 }, () => { const l = new THREE.PointLight(0xffb060, 0, 17, 1.7); l.userData.k = 0; scene.add(l); return l; }); W.lampT = 0; }
  W.lampT -= dt;
  if (W.lampT <= 0 && world.lamps?.length) {
    W.lampT = 0.4;
    const near = world.lamps.map((p) => [Math.hypot(p.x - focus.x, p.z - focus.z), p]).filter((q) => q[0] < 80).sort((a, b) => a[0] - b[0]).slice(0, W.lampLights.length);
    const taken = new Set(near.map((q) => q[1])), free = W.lampLights.filter((l) => !taken.has(l.userData.lamp));
    for (const l of W.lampLights) if (taken.has(l.userData.lamp)) taken.delete(l.userData.lamp);          // уже освещённые фонари оставляем за их источниками
    for (const p of taken) { const l = free.pop(); if (!l) break; l.userData.lamp = p; l.position.set(p.x, 4 + groundH(p.x, p.z), p.z); }
    for (const l of free) l.userData.lamp = null;
  }
  for (const l of W.lampLights) { const p = l.userData.lamp, d = p ? Math.hypot(p.x - focus.x, p.z - focus.z) : 99; l.intensity = p ? 15 * Math.min(1.4, lampPower * 0.42) * Math.max(0, Math.min(1, (78 - d) / 22)) : 0; }
  if (Math.random() < 0.5) vfx.emit(focus.x + rand(-26, 26), rand(0.3, 5), focus.z + rand(-20, 16), rand(0.1, 0.5), rand(-0.1, 0.3), rand(-0.2, 0.2), rand(3, 6), rand(0.1, 0.18), 1.3, 1.2, 0.7);
  vfx.update(dt);
  for (const n of npcs) if (Math.abs(n.x - focus.x) < 60 && Math.abs(n.z - focus.z) < 60) n.actor.update(dt);
  updateWalkers(dt);
  updateSky(dt, G.dng ? 'thicket' : inCamp(P.pos) ? 'field' : ZONES[zoneAt(P.pos.x, P.pos.z)].amb, G.dng || inCamp(P.pos) ? 'base' : zoneAt(P.pos.x, P.pos.z));
  dungeon.update(dt);
  W.events?.update(dt);                                     // мировые события: js/events.js
  if (W.ticks) for (const f of W.ticks) f(dt);              // дополнения: сундук, питомец, разломы, подписи добычи
  W.portalsUpdate?.(dt);
  W.castleUpdate?.(dt);

  // район, мирная зона, поручение «дойти до площади»
  const zid = G.dng ? (G.dngZone ?? 'dng') : G.castle ? 'castle' : G.chess ? 'chess' : zoneAt(P.pos.x, P.pos.z), nowCity = zid === 'city';
  G.zoneId = zid;
  G.zone = inCamp(P.pos) ? 'Лагерь дозора' : ZONES[zid].name;
  const zoneKey = inCamp(P.pos) ? 'camp' : zid;
  if (zoneKey !== lastZone) {
    if (lastZone) {
      if (nowCity) { ui.banner(`${city.name} · мирная зона`); sfx.play('bell'); }
      else if (zoneKey === 'camp') ui.banner('Лагерь дозора · безопасно');
      else ui.banner(`${ZONES[zid].name} · ур. ${ZONES[zid].lv[0]}–${ZONES[zid].lv[1]}`);
    }
    lastZone = zoneKey;
    sfx.ambient(zoneKey === 'camp' ? 'field' : ZONES[zid].amb);
  }
  wasCity = nowCity;
  // настроение музыки на сайте (js/music.js): раз в полсекунды
  if ((W.moodT = (W.moodT || 0) - dt) <= 0) {
    W.moodT = 0.5;
    const boss = G.enemies.some((e) => e.boss && e.actor && (e.state === 'chase' || e.state === 'attack') && Math.abs(e.pos.x - P.pos.x) < 45 && Math.abs(e.pos.z - P.pos.z) < 45);
    const amb = ZONES[zid]?.amb, wild = { forest: 'forest', thicket: 'forest', ravine: 'wild', hills: 'wild', mine: 'cave' }[amb] ?? 'field';
    sfx.music?.setMood(G.castle ? 'battle' : boss ? 'boss' : G.dng ? 'dungeon' : nowCity ? 'town' : (zoneKey === 'camp' || W.inSafe?.(P.pos)) ? 'safe' : wild);
  }
  if (P.quests.arrive?.s === 'active' && Math.hypot(P.pos.x - city.x, P.pos.z - city.z) < 20) questDone('arrive');
  if (P.quests.st8?.s === 'active' && Math.hypot(P.pos.x - city.x, P.pos.z - city.z) < 20) questDone('st8');
  if (nowCity && !P.quests.city_courier) {
    actions.questAccept('city_courier');
    ui.banner('Поручение дозора · конюшня на западе');
  }
  updateGuide(dt); updateGather(dt);
  if (P.target && dist2(P.target.pos, P.pos) > 60) P.target = null;      // цель осталась далеко позади: полоса босса и подпись убираются
  if (ui.dialog && dist2(P.pos, ui.dialog) > ui.dialog.reach + 3) ui.closeDialog();

}

function tick() {
  const raw = Math.min(clock.getDelta(), 0.05);
  let dt = raw;
  if (W.stopT > 0) { W.stopT -= raw; dt *= 0.07; }            // задержка кадра на сильном ударе (js/juice.js): мир почти замирает
  else if (W.slowT > 0) { W.slowT -= raw; dt *= W.slowK; }    // замедление при появлении босса (js/feel.js)
  const pf = W.perf, t0 = performance.now();
  step(dt);
  pf?.add('мир и бой', performance.now() - t0);
  for (let i = 1; i < (G.fast || 1); i++) step(0.05);       // ускоренная прокрутка для проверочных прогонов
  W.mountUpdate?.(dt);                                       // лошадь: поза всадника поверх анимации, скорость, спешивание (js/mount.js)
  W.agathions?.tick(dt);
  const sh = vfx.shake;
  focus.lerp(W.camFocus ?? P.pos, 1 - Math.exp(-raw * (W.camFocus ? 3.2 : 9) * (G.fast || 1)));      // камера: за героем или на боссе при его появлении
  heroU.value.set(P.pos.x, groundH(P.pos.x, P.pos.z), P.pos.z); windU.value = G.time;
  const fh = groundH(focus.x, focus.z);                      // камера и солнце поднимаются вместе с землёй под героем
  camera.position.set(focus.x + rand(-sh, sh), fh + 27 * W.zoom + rand(-sh, sh), focus.z + 20 * W.zoom + rand(-sh, sh));
  camera.lookAt(focus.x, fh + 1, focus.z);
  W.camOverride?.(camera, raw);                              // своя камера испытания: облёт и вид на доску «Короля шахмат» (js/chess.js)
  camera.updateMatrixWorld();
  sun.position.set(focus.x + Math.sin(sunAz) * 30, fh + 34, focus.z + Math.cos(sunAz) * 22);
  sun.target.position.set(focus.x, fh, focus.z);

  ui.update();
  nameplateBounds.length = 0;
  const cityView = !G.dng && !G.castle && inCity(P.pos);
  updateHeroNameplate({ body: P.actor.body, figure: P.actor.model, nickname: P.name, profession: W.prof?.title() ?? P.cls.name,
    level: P.level, headroom: P.clsId === 'druid' ? .74 : .52, hidden: P.dead, occupied: cityView ? nameplateBounds : null });
  for (const { def, actor, x, z } of world.cityNpcs) {
    const hidden = !cityView || Math.hypot(x - focus.x, z - focus.z) > 46;
    if (!hidden && !cityNameplates.has(def.id)) cityNameplates.set(def.id, createHeroNameplate(renderer.domElement, camera, prompt, def.id));
    cityNameplates.get(def.id)?.({ body: actor.body, figure: actor.model, nickname: def.name,
      profession: def.title, headroom: .62, hidden, occupied: nameplateBounds });
  }
  if (frame % 6 === 0) ui.drawMinimap();
  if (ui.isOpen('char')) preview.render(dt);
  countFrame();
  if (W.quality < 2 && !applyQuality.done && world.cover.length) { applyQuality.done = true; applyQuality(W.quality); }      // трава подгружается позже: применяем сохранённое качество к ней
  saveT += dt;
  if (saveT > 10) { saveT = 0; save(); }

  const t1 = performance.now();
  try { if (!W.reflectOff) W.reflectUpdate?.(); } catch (err) { console.warn('Отражения отключены:', err); W.reflectUpdate = null; }      // отражения в воде (js/reflect.js)
  pf?.add('отражения', performance.now() - t1);
  if (W.aoPass) W.aoPass.enabled = W.quality > 1 && !G.dng && !W.aoOff;         // тени в углах только на высоком качестве (js/post.js)
  const t2 = performance.now();
  if (W.holdLoading) { /* под экраном загрузки мир не рисуем: процессор занят моделями и прогревом (js/preload.js) */ }
  else if (W.composer && W.quality > 0) W.composer.render(); else renderer.render(scene, camera);
  pf?.add('отрисовка', performance.now() - t2); pf?.frameEnd();
  requestAnimationFrame(tick);
}

if (!loaded) ui.log('Вы в лагере дозора на юге Говорящего Острова. Поговорите с дозорным у костра.');
else ui.log(`С возвращением. Уровень ${P.level}, монет: ${P.coins}.`);
const dungeon = createDungeon({ scene, world, P, G, ui, vfx, sfx, makeEnemy, recalc, save, clickable, sun, hemiLight, renderer, W }); W.dungeon = dungeon;
window.__game = { dungeon, P, G, actions, world, npcs, save, data: { TRAIL, CAMP, SPAWN, LAIRS, city }, startMove, makeEnemy, activate, recalc, makeItem, damagePlayer, damageEnemy, spawnProjectile, ui,
  walk(points) { P.path = points.map(([x, z]) => ({ x, z })); P.attackTarget = null; P.interact = null; } };
applyQuality(W.quality);
W.finishLoading = () => { W.loadedAt = performance.now(); document.getElementById('loading')?.classList.add('hidden'); };      // экран загрузки снимает прогрев (js/preload.js)
if (!W.holdLoading) W.finishLoading();
requestAnimationFrame(tick);
}
