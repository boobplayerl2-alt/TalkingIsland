// Управление: мышь и клавиши
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import * as THREE from 'three';
import { groundH } from '../terrain.js';
import { initTouch } from '../touch.js';

export async function initInput(W) {
  const { canvas, camera, vfx, sfx, G, hitboxes, clickables, P, actions, ui, dash, usePotion } = W;
  const touchMove = initTouch(W);
  Object.assign(W.impl, { updateCursor });

// ---------------------------------------------------------------------------
//  Управление
// ---------------------------------------------------------------------------
const ndc = new THREE.Vector2(0, 0.2), raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
W.held = false;

function setPointer(ev) {
  G.pointerOnField = true;
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
}
function updateCursor() {
  if (touchMove()) { G.hover = G.hoverNpc = null; return; }
  raycaster.setFromCamera(ndc, camera);
  // Курсор на рельефе: несколько раз пересекаем луч с плоскостью на высоте найденной точки
  let gh = groundH(P.pos.x, P.pos.z);
  for (let i = 0; i < 4; i++) {
    groundPlane.constant = -gh;
    if (!raycaster.ray.intersectPlane(groundPlane, G.cursor)) break;
    gh = groundH(G.cursor.x, G.cursor.z);
  }
  G.cursor.y = 0;
  raycaster.ray.origin.y -= gh;                              // дальше выбор врагов и жителей идёт в плоском мире логики
  G.hover = null; G.hoverNpc = null;
  const c = raycaster.intersectObjects(clickables, false)[0];
  if (c) G.hoverNpc = c.object.userData.target;
  else for (const h of raycaster.intersectObjects(hitboxes, false)) {
    if (h.object.userData.enemy.state !== 'dead') { G.hover = h.object.userData.enemy; break; }
  }
  canvas.dataset.gameCursor = G.hoverNpc ? 'talk' : G.hover ? 'attack' : 'walk';
}
canvas.addEventListener('pointermove', setPointer);
canvas.addEventListener('pointerleave', () => { G.pointerOnField = false; });
canvas.addEventListener('pointerdown', (ev) => {
  sfx.unlock();
  setPointer(ev);
  updateCursor();
  if (P.dead) return;
  P.path = null; P.gather = null;
  ui.closeDialog();
  if (G.hoverNpc) { P.interact = G.hoverNpc; P.attackTarget = null; W.held = false; }
  else if (G.hover) { P.target = G.hover; P.attackTarget = G.hover; P.interact = null; P.resting = null; W.held = false; }
  else {
    W.held = true;
    P.attackTarget = null; P.interact = null;
    P.move.copy(G.cursor); P.hasMove = true;
    vfx.ring(G.cursor, 0xe8d9a8, 0.9, 0.2, 0.35, 0.12, 1);
  }
});
window.addEventListener('pointerup', () => { W.held = false; });
canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
canvas.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  W.zoom = Math.max(0.6, Math.min(1.5, W.zoom + Math.sign(ev.deltaY) * 0.08));
}, { passive: false });

const BAR_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
const ALT_KEYS = ['KeyQ', 'KeyW', 'KeyE', 'KeyR'];          // прежние клавиши первых четырёх слотов
// ev.code — это место клавиши на клавиатуре, поэтому русская и английская раскладки работают одинаково
window.addEventListener('keydown', (ev) => {
  const typing = ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement;
  if (typing) return;                                         // пока игрок печатает в чат, клавиши идут в текст
  if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  sfx.unlock();
  const c = ev.code;
  let i = BAR_KEYS.indexOf(c);
  if (i < 0) i = ALT_KEYS.indexOf(c);
  if (i >= 0) actions.castSlot(i);
  else if (c === 'Space') { ev.preventDefault(); dash(); }
  else if (c === 'KeyZ') usePotion('hp');
  else if (c === 'KeyX') usePotion('mp');
  else if (c === 'KeyF') actions.interact();
  else if (c === 'KeyI' || c === 'KeyB') ui.toggleWin('inv');
  else if (c === 'KeyP' || c === 'KeyC') ui.toggleWin('char');
  else if (c === 'KeyK') ui.toggleWin('skills');
  else if (c === 'KeyU' && W.agathions) ui.toggleWin('agathions');
  else if (c === 'KeyV' && W.agathions?.active()?.generation === 2) {
    const reason = W.agathions.cast();
    if (reason) ui.log(reason);
  }
  else if (c === 'KeyT') ui.toggleWin('talents');
  else if (c === 'KeyM') ui.toggleWin('map');
  else if (c === 'KeyJ' || c === 'KeyL') ui.toggleWin('quests');
  else if (c === 'Enter' || c === 'NumpadEnter') { ev.preventDefault(); ui.openChat(); }
  else if (c === 'Escape') { if (!ui.closeTop()) { P.target = null; P.attackTarget = null; } }
});
}
