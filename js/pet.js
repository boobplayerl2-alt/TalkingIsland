// Питомец: робот 4GTN «Забытый» (без моделей KayKit — лис) бегает за героем и подбирает монеты, зелья и материалы (вещи не трогает: их выбирает игрок).
// Включается и выключается в меню (кнопка «Питомец»); выбор хранится в localStorage 'talking-island-pet'.
// Зовётся из js/game.js; берёт добычу из G.drops (js/game/loot.js) и подбирает её через W.pickUp.
import { Actor } from './assets.js';

const KEY = 'talking-island-pet';
const REACH = 14;            // как далеко от героя питомец бегает за добычей
const SPEED = 10.5;

export function initPet(W) {
  const { scene, G, P, sfx, ui } = W;
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* по умолчанию с питомцем */ }
  let actor = null;
  try { actor = new Actor('pet_4gtn'); } catch (err) { console.warn('Питомец не появился:', err); return null; }
  const pos = actor.root.position;
  pos.set(P.pos.x - 1.5, 0, P.pos.z - 1.5);
  scene.add(actor.root);
  actor.root.visible = on;
  let target = null, idleT = 0, hop = 0;

  const near = () => {
    let best = null, bd = REACH * REACH;
    for (const d of G.drops) {
      if (d.kind === 'item' || d.t < 0.5 || d.petSkip) continue;
      const p = d.obj.position, dh = (p.x - P.pos.x) ** 2 + (p.z - P.pos.z) ** 2;
      if (dh > bd) continue;
      bd = dh; best = d;
    }
    return best;
  };
  const runTo = (x, z, dt, speed) => {
    const dx = x - pos.x, dz = z - pos.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return d;
    const s = Math.min(d, speed * dt);
    pos.x += (dx / d) * s; pos.z += (dz / d) * s;
    actor.root.rotation.y = Math.atan2(dx, dz);
    return d - s;
  };

  function update(dt) {
    if (!on) return;
    const far = Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z);
    if (far > 28) { pos.set(P.pos.x - 1.2, 0, P.pos.z - 1.2); target = null; }       // герой ушёл порталом или в подземелье
    if (target && !G.drops.includes(target)) target = null;
    if (!target && !P.dead) target = near();
    let moving = false;
    if (target) {
      const p = target.obj.position, left = runTo(p.x, p.z, dt, SPEED);
      moving = true;
      if (left < 0.7) {
        const i = G.drops.indexOf(target);
        if (i >= 0 && W.pickUp(target)) { G.drops.splice(i, 1); W.disposeObj(target.obj); hop = 0.35; }
        else target.petSkip = true;                          // поднять нельзя (например, полная сумка): больше не бегаем за ней
        target = null;
      }
    } else {
      // держится позади-сбоку от героя
      const back = P.actor.root.rotation.y + Math.PI * 0.8, fx = P.pos.x + Math.sin(back) * 2.2, fz = P.pos.z + Math.cos(back) * 2.2;
      const d = Math.hypot(fx - pos.x, fz - pos.z);
      if (d > 1.2) { runTo(fx, fz, dt, Math.max(6, Math.min(SPEED * 1.2, d * 3))); moving = true; idleT = 0; }
      else if ((idleT += dt) > 0.2) actor.root.rotation.y += Math.sin(Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z) - actor.root.rotation.y) * dt * 3;
    }
    hop = Math.max(0, hop - dt);
    pos.y = hop > 0 ? Math.sin((0.35 - hop) / 0.35 * Math.PI) * 0.6 : 0;      // подпрыгивает, подобрав добычу
    actor.setState(moving ? 'run' : 'idle');
    actor.update(dt);
  }

  function toggle(force) {
    on = force ?? !on;
    actor.root.visible = on;
    if (on) pos.set(P.pos.x - 1.2, 0, P.pos.z - 1.2);
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* без хранилища */ }
    btn.textContent = `Питомец: ${on ? 'с собой' : 'дома'}`;
    ui.log(on ? 'Забытый снова с вами: подберёт монеты, зелья и материалы.' : 'Забытый остался дома.');
    sfx.play('click');
  }
  const menu = document.getElementById('menu');
  const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = `Питомец: ${on ? 'с собой' : 'дома'}`;
  btn.addEventListener('click', () => toggle());
  menu?.insertBefore(btn, menu.querySelector('hr'));

  // подпись над головой: имя питомца и чей он
  const tag = document.createElement('div');
  tag.className = 'pet-tag'; tag.innerHTML = `<b>Забытый</b><small>питомец ${P.name}</small>`;
  document.getElementById('game').appendChild(tag);
  const placeTag = () => {
    const s = on && ui.g.screenOf ? ui.g.screenOf(pos, 1.2 + pos.y) : null;
    tag.style.display = s?.on ? 'block' : 'none';
    if (s?.on) tag.style.transform = `translate(${s.x | 0}px, ${s.y | 0}px) translate(-50%, -100%)`;
  };
  (W.ticks ??= []).push(update, placeTag);
  const api = { toggle, get on() { return on; }, actor, pos };
  W.pet = api;
  return api;
}
