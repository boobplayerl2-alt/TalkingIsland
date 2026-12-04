// ============================================================================
//  ЛОШАДЬ. Конюшня на западе города, у воза с сеном. Подойти к лошади у коновязи, нажать F — герой садится верхом.
//  Коня одалживают для поручения дозора. После доставки донесения Харальд отдаёт лошадь герою.
//  Верхом герой бежит в полтора раза быстрее. Спешивается сам: в бою (ударил, получил удар, применил умение, рывок),
//  в подземелье и в «Защите замка», при телепорте, отдыхе у костра, промысле и гибели.
//
//  Лошадь — модель KayKit (Medieval Hexagon: horse_A и horse_saddle, файл art/mount-demo/horse.glb, сборка
//  tools/build-mount-demo.py). Своих костей у модели нет: скелет из шести костей и веса вершин строятся в коде,
//  шаг ног, кивок шеи и хвост считаются по фазе шага. Посадка героя: кости ног и рук разворачиваются к заданным
//  направлениям поверх позы покоя. Это перенос демо-сцены Codex (mount-demo.html, js/mount-demo.js) в игру.
//  Движок зовёт W.mountUpdate(dt) из js/game/loop.js перед кадром; взаимодействие 'stable' — из js/game/hero.js.
//  Скорость верхом: MOUNT.speed. Место конюшни: STABLE.
// ============================================================================
import * as THREE from 'three';
import { loadProp } from './assets.js';
import { CONFIG } from './data.js';

export const MOUNT = { speed: 1.5, scale: 5.2, seat: 2.18, file: 'art/mount-demo/horse.glb' };
export const STABLE = { x: -40, z: 31, ry: Math.PI / 2 };     // лошадь у коновязи смотрит на восток, к дорожке
const canRecallHorse = (P) => P.horse || (P.quests.city_courier?.s === 'active' && P.quests.city_courier.n >= 1);

// ----- лошадь: скелет из кода -----
function makeHorse(src) {
  const model = src.clone(true);
  const body = model.getObjectByName('horse_A'), saddleMesh = model.getObjectByName('horse_saddle');
  const bones = [];
  const bone = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent?.add(b); bones.push(b); return b; };
  const root = bone(null, 0, 0, 0), legs = [];
  for (const front of [true, false]) for (const side of [-1, 1]) {
    const upper = bone(root, side * 0.086, 0.24, front ? 0.187 : -0.184);
    const lower = bone(upper, 0, -0.12, front ? 0.018 : -0.019);
    legs.push({ front, side, upper, lower });
  }
  const neck = bone(root, 0, 0.35, 0.137), tail = bone(root, 0, 0.38, -0.2);
  const geometry = body.geometry.clone(), pos = geometry.attributes.position, idx = [], wts = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < 0.246 && Math.abs(z) > 0.117 && z > -0.25) {                  // ноги: бедро и голень
      const leg = legs[(z > 0 ? 0 : 2) + (x > 0 ? 1 : 0)];
      const lw = 1 - THREE.MathUtils.smoothstep(y, 0.183, 0.246), sw = 1 - THREE.MathUtils.smoothstep(y, 0.085, 0.146);
      idx.push(0, bones.indexOf(leg.upper), bones.indexOf(leg.lower), 0); wts.push(1 - lw, lw * (1 - sw), lw * sw, 0);
    } else {                                                                // шея с головой и хвост
      const tailSide = z < -0.245, blend = tailSide ? THREE.MathUtils.smoothstep(-z, 0.246, 0.306) : THREE.MathUtils.smoothstep(y, 0.37, 0.49) * THREE.MathUtils.smoothstep(z, 0.09, 0.24);
      idx.push(0, bones.indexOf(tailSide ? tail : neck), 0, 0); wts.push(1 - blend, blend, 0, 0);
    }
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
  const horse = new THREE.SkinnedMesh(geometry, body.material);
  horse.add(root); horse.updateMatrixWorld(true); horse.bind(new THREE.Skeleton(bones));
  horse.castShadow = horse.receiveShadow = true; horse.frustumCulled = false;
  const group = new THREE.Group(), seat = new THREE.Group();
  seat.add(horse); if (saddleMesh) { saddleMesh.castShadow = true; saddleMesh.frustumCulled = false; seat.add(saddleMesh); }
  group.add(seat); seat.scale.setScalar(MOUNT.scale);
  return {
    group, seat,
    // phase — фаза шага, amp — размах (0 стоит, 1 рысь)
    animate(phase, amp, t) {
      for (const { front, side, upper, lower } of legs) {
        const step = phase + (front ? 0 : 2.45) + (side < 0 ? 0.98 : 0);
        upper.rotation.x = Math.cos(step) * (front ? 0.73 : 0.85) * amp;
        lower.rotation.x = Math.max(0, Math.sin(step)) * (front ? 1.05 : -1.02) * amp;
      }
      neck.rotation.x = Math.sin(phase + 0.45) * 0.11 * amp + Math.sin(t * 0.9) * 0.05 * (1 - amp) + (1 - amp) * 0.08;      // стоя опускает голову и дышит
      tail.rotation.x = -0.07 + Math.sin(phase - 1) * 0.2 * amp;
      tail.rotation.y = Math.sin(phase / 2) * 0.19 * amp + Math.sin(t * 1.7) * 0.15 * (1 - amp);       // стоя отмахивается хвостом
    },
  };
}

export function initMount(W) {
  try { return start(W); } catch (err) { console.warn('Лошадь не подключилась:', err); return null; }
}

function start(W) {
  const { scene, world, P, G, ui, vfx, sfx } = W;
  const st = { lib: null, ride: null, stableHorse: null, mounted: false, phase: 0, amp: 0, seatY: 0, rest: null, last: new THREE.Vector3(), t: 0, tip: false };
  P.mounted = false;

  // ----- конюшня: лошадь у коновязи, сено, жерди -----
  async function build() {
    try { st.lib = (await loadProp(MOUNT.file)).scene; } catch (err) { console.warn('Нет модели лошади (art/mount-demo/horse.glb): конюшни не будет.', err); return; }
    const h = makeHorse(st.lib);
    h.group.position.set(STABLE.x, 0, STABLE.z); h.group.rotation.y = STABLE.ry;
    scene.add(h.group); st.stableHorse = h;
    world.obst.add(STABLE.x, STABLE.z, 1.3);
    const stable = { kind: 'stable', x: STABLE.x, z: STABLE.z, reach: 3.6, get mounted() { return st.mounted; }, get owned() { return !!canRecallHorse(P); } };
    W.storyNpc.stable = stable;
    W.clickable(stable, STABLE.x, STABLE.z, 1.6, 2.6);
    // реквизит из города: сено и жердь коновязи, если набор города есть
    try {
      const town = (await loadProp('models/m_town.glb').catch(() => null))?.scene;
      const put = (name, x, z, ry, s = 1) => { const n = town?.getObjectByName(name); if (!n) return; const o = n.clone(true); o.position.set(x, 0, z); o.rotation.set(0, ry, 0); o.scale.multiplyScalar(s); o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); scene.add(o); };
      put('haybale', STABLE.x - 1.6, STABLE.z - 2.2, 0.4, 1.2); world.obst.add(STABLE.x - 1.6, STABLE.z - 2.2, 0.9);
      put('fence', STABLE.x + 0.2, STABLE.z - 1.6, 0, 1.15);
      put('bucket', STABLE.x + 1.9, STABLE.z + 0.9, 0.6, 1.2);
    } catch { /* без реквизита */ }
  }
  build();

  // ----- поза всадника -----
  const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4();
  const skelOf = (model) => { let s = null; model.traverse((o) => { if (!s && o.isSkinnedMesh && o.skeleton?.bones.length > 10) s = o.skeleton; }); return s; };
  function restPose(skel) {                                   // поза покоя каждой кости относительно родителя: из обратных матриц привязки
    const rest = new Map(), byBone = new Map(skel.bones.map((b, i) => [b, i]));
    for (const [i, b] of skel.bones.entries()) {
      const pi = byBone.get(b.parent); if (pi === undefined) continue;
      M1.copy(skel.boneInverses[pi]).multiply(new THREE.Matrix4().copy(skel.boneInverses[i]).invert());
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); M1.decompose(p, q, s);
      rest.set(b, { p, q, s });
    }
    return rest;
  }
  function aim(model, name, child, x, y, z) {                 // повернуть кость так, чтобы направление к дочерней смотрело в (x, y, z) в осях героя
    const joint = model.getObjectByName(name), end = model.getObjectByName(child);
    if (!joint || !end) return;
    joint.parent.updateMatrixWorld(true); joint.updateMatrixWorld(true); end.updateMatrixWorld(true);
    const at = joint.getWorldPosition(V1), dir = end.getWorldPosition(V2).sub(at).normalize();
    const want = new THREE.Vector3(x, y, z).applyQuaternion(model.getWorldQuaternion(Q2)).normalize();
    const delta = Q1.setFromUnitVectors(dir, want), orient = joint.getWorldQuaternion(new THREE.Quaternion());
    joint.quaternion.copy(joint.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(delta).multiply(orient));
  }
  function seatPose(model) {
    for (const [b, r] of st.rest) { b.position.copy(r.p); b.quaternion.copy(r.q); b.scale.copy(r.s); }
    for (const [sfx2, side] of [['l', 1], ['r', -1]]) {
      aim(model, 'upperleg' + sfx2, 'lowerleg' + sfx2, side * 0.77, -0.46, 0.44);
      aim(model, 'lowerleg' + sfx2, 'foot' + sfx2, side * 0.24, -0.93, -0.34);
      aim(model, 'upperarm' + sfx2, 'lowerarm' + sfx2, side * 0.02, -0.84, 0.54);
      aim(model, 'lowerarm' + sfx2, 'hand' + sfx2, -side * 0.23, 0.05, 0.97);
    }
    model.updateMatrixWorld(true);
  }

  // ----- сесть и спешиться -----
  const can = () => !G.dng && !G.castle && !P.dead && P.combatT <= 0 && !P.channel;
  function mount(fromStable) {
    if (st.mounted || !st.lib) return false;
    const courier = P.quests.city_courier;
    if (!canRecallHorse(P) && !(fromStable && courier?.s === 'active')) return false;
    if (!can()) { ui.log(P.combatT > 0 ? 'В бою на лошадь не сесть.' : 'Здесь на лошадь не сесть.'); return false; }
    const model = P.actor.model, skel = model && skelOf(model);
    if (!skel) return false;
    st.rest = restPose(skel);
    st.ride = makeHorse(st.lib);
    P.actor.root.add(st.ride.group);
    // высота седла: поза всадника при нулевом подъёме, бёдра должны лечь на седло
    P.actor.body.position.set(0, 0, 0); P.actor.root.updateMatrixWorld(true); seatPose(model);
    const hips = model.getObjectByName('hips'), rootY = P.actor.root.getWorldPosition(V1).y;
    st.seatY = MOUNT.seat - ((hips ? hips.getWorldPosition(V2).y : 1.0) - rootY);
    st.mounted = true; P.mounted = true; st.last.copy(P.pos); st.amp = 0;
    P.attackTarget = null; P.resting = null; P.gather = null;
    if (fromStable && courier?.s === 'active' && courier.n < 1) {
      courier.n = 1;
      ui.log('Конюх: «Доставь донесение Харальду на Южную заставу. Если спешишься, позови коня клавишей H».');
      W.save(); ui.refresh();
    }
    puff(); sfx.play('neigh'); ui.banner('Верхом · скорость ×1,5');
    return true;
  }
  function dismount(why) {
    if (!st.mounted) return;
    st.mounted = false; P.mounted = false;
    P.actor.root.remove(st.ride.group);
    st.ride.group.traverse((o) => { if (o.isSkinnedMesh) o.geometry.dispose(); });
    st.ride = null;
    P.actor.body.position.set(0, 0, 0); P.actor.body.rotation.x = 0;
    W.recalc();
    puff();
    if (why) ui.log(why);
  }
  const puff = () => vfx.burst(P.pos, { n: 14, y: 0.2, color: [0.62, 0.52, 0.4], speed: 3, up: 1.2, life: 0.8, size: 0.6, grav: -0.2, radius: 1.2 });
  function toggle() {
    if (st.mounted) { dismount(''); return; }
    if (!canRecallHorse(P)) { ui.log('Возьмите коня для поручения у коновязи на западе Причала Ветров.'); return; }
    mount(false);
  }
  function atStable() {
    if (st.mounted) dismount('');
    else mount(true);
  }

  // клавиша H: позвать лошадь или отпустить
  window.addEventListener('keydown', (ev) => {
    if (ev.code !== 'KeyH' || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.target instanceof HTMLElement && (ev.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName))) return;
    if (document.getElementById('game')?.classList.contains('hidden')) return;
    toggle();
  });

  // ----- каждый кадр, после движения героя и до отрисовки -----
  let lastCombat = 0;
  function update(dt) {
    st.t += dt;
    if (st.stableHorse && Math.abs(W.focus.x - STABLE.x) < 70 && Math.abs(W.focus.z - STABLE.z) < 70) st.stableHorse.animate(0, 0, st.t);
    if (!st.mounted) { lastCombat = P.combatT; return; }
    const moved = Math.hypot(P.pos.x - st.last.x, P.pos.z - st.last.z);
    st.last.copy(P.pos);
    // спешиться самому
    const fight = P.combatT > lastCombat + 0.01 || P.attackTarget || P.lock > 0 || P.dashT > 0;
    lastCombat = P.combatT;
    if (G.dng || G.castle) return dismount('Лошадь осталась у входа.');
    if (P.dead) return dismount('');
    if (moved > 30) return dismount('Лошадь осталась на прежнем месте: позовите её клавишей H.');
    if (fight) return dismount('Вы спешились, чтобы сражаться.');
    if (P.resting || P.gather) return dismount('');
    // скорость и поза
    P.stats.speed = (P.stats.runSpeed ?? CONFIG.heroSpeed) * MOUNT.speed;
    const speed = dt > 0 ? moved / dt : 0, target = Math.min(1, speed / (CONFIG.heroSpeed * MOUNT.speed * 0.8));
    st.amp += (target - st.amp) * Math.min(1, dt * 6);
    const ph0 = st.phase;
    st.phase += dt * Math.PI * 2 * (0.6 + 1.32 * st.amp);
    if (st.amp > 0.25 && Math.floor(st.phase / Math.PI) !== Math.floor(ph0 / Math.PI)) sfx.play('hoof');      // стук копыт на каждый полушаг
    st.ride.animate(st.phase, st.amp, st.t);
    const bob = Math.sin(st.phase - 0.5) * 0.15 * st.amp;
    st.ride.seat.position.y = 0.16 * st.amp + bob;
    st.ride.seat.rotation.x = Math.sin(st.phase + 0.12) * 0.093 * st.amp;
    P.actor.body.position.set(0, st.seatY + st.ride.seat.position.y, -0.19);
    P.actor.body.rotation.x = 0.12 + 0.06 * st.amp - Math.sin(st.phase) * 0.07 * st.amp;
    const model = P.actor.model;
    if (model) { P.actor.root.updateMatrixWorld(true); seatPose(model); }
  }

  const api = { mount, dismount, toggle, atStable, update, state: st, stable: STABLE };
  W.mount = api; W.mountUpdate = update;
  if (window.__game) window.__game.mount = api;
  return api;
}
