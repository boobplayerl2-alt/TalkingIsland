// Кувырок героя при рывке на пробел (и при умении лучника «Кувырок»). Только вид: правила рывка не меняются.
//  - тело делает полный оборот вперёд вокруг пояса, на это время группируется (поза из набора анимаций KayKit);
//  - лёгкий подскок, пыль на старте, пыль и лёгкое приседание при приземлении;
//  - рывок по правилам длится 0,18 с, это слишком быстро для глаза: фигура чуть отстаёт от точки героя и догоняет её
//    плавно за время кувырка. Удары, неуязвимость и столкновения считаются по точке героя, как раньше.
// Модуль подключает js/look.js: initRoll(W) возвращает функцию кадра. Проверка позы из консоли: __roll.hold(0.5), __roll.hold(null).
import * as THREE from 'three';
import { FILES, loadProp } from './assets.js';

const TIME = 0.4;          // длительность кувырка, с
const TUCK = 'Crouching';  // поза группировки (a_med_adv.glb)
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => v * v * (3 - 2 * v);

export function initRoll(W) {
  const { P, vfx } = W;
  let roll = null;           // { t, from: Vector3, way: Vector3, dashTime, done }
  let held = null;           // поза для проверки
  let pose = null;           // { actor, action } — поза группировки для текущей модели героя
  let wasDash = false, bySpace = false, touched = false;

  // Пробел: рывок считается начатым, если после вызова пошла перезарядка
  const dash = W.impl.dash;
  W.impl.dash = (...args) => { const cd = P.dashCd; const r = dash(...args); if (P.dashT > 0 && P.dashCd > cd) bySpace = true; return r; };

  function tuckAction(actor) {
    if (pose?.actor === actor && pose.mixer === actor.mixer) return pose.action;
    if (!actor.mixer || !actor.def?.rig || !FILES.a_med_adv) return null;
    pose = { actor, mixer: actor.mixer, action: null };
    const mine = pose;
    loadProp(FILES.a_med_adv).then((g) => {
      const clip = THREE.AnimationClip.findByName(g.animations, TUCK);
      if (!clip || mine.mixer !== actor.mixer) return;
      const a = actor.mixer.clipAction(clip);
      a.setEffectiveWeight(0); a.play();
      mine.action = a;
    }).catch(() => {});
    return null;
  }

  function reset(actor) {
    if (!touched) return;
    touched = false;
    actor.body.position.set(0, 0, 0);
    actor.body.rotation.x = 0;
    actor.body.scale.setScalar(1);
    pose?.action?.setEffectiveWeight(0);
  }

  // Поза в доле кувырка u (0..1). lag — отставание фигуры от точки героя в мире.
  function apply(actor, u, lag) {
    const e = smooth(clamp01((u - 0.04) / 0.8));               // оборот: с разгоном и торможением
    const ang = e * Math.PI * 2;
    const k = Math.sin(Math.PI * e) ** 0.7;                    // группировка: в середине сильнее всего
    const land = u > 0.84 ? Math.sin(Math.PI * (u - 0.84) / 0.16) : 0;
    const size = actor.def?.scale ?? 1;
    const s = 1 - 0.16 * k;
    const h = size * s * (0.8 - 0.32 * k);                     // точка, вокруг которой идёт оборот: у сгруппированного тела она ниже, кувырок идёт по земле
    const b = actor.body, yaw = actor.root.rotation.y;
    const lx = lag ? lag.x * Math.cos(yaw) - lag.z * Math.sin(yaw) : 0, lz = lag ? lag.x * Math.sin(yaw) + lag.z * Math.cos(yaw) : 0;
    b.rotation.x = ang;
    b.position.set(lx, h * (1 - Math.cos(ang)) + 0.14 * size * Math.sin(Math.PI * e), lz - h * Math.sin(ang));
    b.scale.set(s * (1 + 0.1 * land), s * (1 - 0.14 * land), s * (1 + 0.1 * land));
    tuckAction(actor)?.setEffectiveWeight(k * 30);             // вес с запасом: поза перекрывает бег и разовую анимацию
    touched = true;
  }

  const dust = (n, speed, back) => {
    const x = P.pos.x, z = P.pos.z;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.5 + Math.random() * 0.6);
      vfx.emit(x + Math.cos(a) * 0.3, 0.14, z + Math.sin(a) * 0.3, Math.cos(a) * v + (back ? -back.x * 1.4 : 0), 0.5 + Math.random() * 0.5, Math.sin(a) * v + (back ? -back.z * 1.4 : 0), 0.4 + Math.random() * 0.25, 0.5 + Math.random() * 0.3, 0.55, 0.5, 0.42, -0.4);
    }
  };

  const lag = new THREE.Vector3();
  function update(dt) {
    const actor = P.actor;
    if (!actor?.body) return;
    if (held != null) { apply(actor, held, null); return; }
    const dashing = P.dashT > 0;
    if (dashing && !wasDash && !P.dead && (bySpace || W.cls?.id === 'archer')) {      // у лучника рывок-умение тоже кувырок
      roll = { t: 0, from: P.pos.clone(), way: new THREE.Vector3(), dashTime: Math.max(P.dashT, 0.05), done: false };
      tuckAction(actor);
      dust(7, 1.6, P.dashDir);
    }
    if (dashing && !wasDash) bySpace = false;
    wasDash = dashing;
    if (!roll) return;
    if (P.dead || actor.state === 'death') { roll = null; reset(actor); return; }
    const hurry = !dashing && actor.swinging && actor.shot !== actor.actions?.dodge ? 2.4 : 1;      // начат удар: кувырок доигрывается быстрее
    roll.t += dt * hurry;
    const u = roll.t / TIME;
    if (u >= 1) { roll = null; reset(actor); return; }
    if (dashing) roll.way.set(P.pos.x - roll.from.x, 0, P.pos.z - roll.from.z);        // пройденное рывком; после рывка не растёт
    const logic = clamp01(roll.t / roll.dashTime), seen = 1 - (1 - u) ** 2.2;          // доля пути: по правилам и на глаз
    const behind = logic > 0 ? Math.min(seen / logic, 1) - 1 : 0;
    lag.copy(roll.way).multiplyScalar(behind);
    if (lag.lengthSq() > 64) lag.set(0, 0, 0);                                         // героя перенесли: не тянуть фигуру через карту
    apply(actor, u, lag);
    if (!roll.done && u > 0.84) { roll.done = true; dust(9, 2.2, null); }
  }

  window.__roll = { hold(u) { held = u; if (u == null) reset(P.actor); }, get active() { return !!roll; } };
  return update;
}
