// Сенсорные кнопки используют тот же игровой путь, что мышь и клавиатура.
import { art } from './icons.js';

export function initTouch(W) {
  const { P, G, ui, actions, sfx } = W;
  const game = document.getElementById('game'), media = matchMedia('(any-pointer: coarse)');
  const controls = document.createElement('div');
  controls.id = 'touch-controls';
  controls.innerHTML = `<div id="touch-stick" aria-hidden="true"><i></i></div>
    <button id="touch-interact" type="button" class="slot" aria-label="Взаимодействовать">${art('talk', 'flat')}</button>`;
  game.append(controls);
  const stick = controls.firstElementChild, thumb = stick.firstElementChild;
  let pointer = null, dx = 0, dz = 0, detected = false;
  const cancel = () => {
    if (pointer !== null) P.hasMove = false;
    pointer = null; dx = dz = 0;
    thumb.style.transform = '';
  };
  const sync = () => {
    game.classList.toggle('touch', detected || media.matches);
    if (!game.classList.contains('touch')) cancel();
  };
  const drag = (ev) => {
    if (ev.pointerId !== pointer) return;
    const r = stick.getBoundingClientRect(), radius = r.width * .32;
    const x = ev.clientX - r.left - r.width / 2, y = ev.clientY - r.top - r.height / 2;
    const length = Math.hypot(x, y), scale = length > 0 ? Math.min(1, radius / length) : 1;
    thumb.style.transform = `translate(${x * scale}px, ${y * scale}px)`;
    dx = length > radius * .2 ? x / length : 0;
    dz = length > radius * .2 ? y / length : 0;
    if (!dx && !dz) P.hasMove = false;
  };
  stick.addEventListener('pointerdown', (ev) => {
    if (pointer !== null || P.dead) return;
    ev.preventDefault();
    sfx.unlock();
    pointer = ev.pointerId;
    stick.setPointerCapture(pointer);
    P.path = P.attackTarget = P.interact = P.gather = P.resting = null;
    W.held = false;
    drag(ev);
  });
  stick.addEventListener('pointermove', drag);
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(event, (ev) => { if (ev.pointerId === pointer) cancel(); });
  }
  window.addEventListener('blur', cancel);
  window.addEventListener('pointerdown', (ev) => {
    if (!detected && ev.pointerType === 'touch') { detected = true; sync(); }
  }, { passive: true });
  media.addEventListener('change', sync);
  controls.lastElementChild.addEventListener('click', () => { sfx.unlock(); actions.interact(); });
  document.getElementById('combat').addEventListener('click', (ev) => {
    if (!game.classList.contains('touch') || !ev.target.closest('#slots .slot, #side .slot')) return;
    sfx.unlock();
    const target = P.target;
    if (target?.actor && target.state !== 'dead') G.cursor.copy(target.pos);
    else {
      const yaw = P.actor.root.rotation.y;
      G.cursor.set(P.pos.x + (dx || dz ? dx : Math.sin(yaw)) * 8, 0,
        P.pos.z + (dx || dz ? dz : Math.cos(yaw)) * 8);
    }
  }, true);
  sync();

  return () => {
    if (pointer === null) return false;
    if (P.dead || ui.stack.length || document.getElementById('dungeons-win')?.style.display === 'block') { cancel(); return false; }
    if (dx || dz) {
      // Камера игры смотрит с юга: вверх по экрану соответствует северу.
      P.move.set(P.pos.x + dx * 9, 0, P.pos.z + dz * 9);
      G.cursor.copy(P.move);
      P.hasMove = true;
    }
    return true;
  };
}
