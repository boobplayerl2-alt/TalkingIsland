import * as THREE from 'three';
import { groundH } from './terrain.js';

export function createHeroNameplate(canvas, camera, prompt, npcId) {
  const plate = document.createElement('div');
  plate.className = 'hero-nameplate';
  if (npcId) plate.dataset.npc = npcId;
  plate.hidden = true;
  const name = document.createElement('strong');
  const detail = document.createElement('span');
  plate.append(name, detail);
  canvas.after(plate);

  let width = canvas.clientWidth, height = canvas.clientHeight;
  new ResizeObserver(([entry]) => {
    ({ width, height } = entry.contentRect);
  }).observe(canvas);
  const anchor = new THREE.Vector3();
  let model, head;
  return ({ body, figure, nickname, profession, level, headroom = .52, hidden = false, occupied }) => {
    if (hidden) { plate.hidden = true; return; }
    if (model !== figure) {
      model = figure;
      head = model?.getObjectByName('head');
    }
    if (head) {
      head.getWorldPosition(anchor);
      anchor.y += headroom;
    } else {
      body.getWorldPosition(anchor);
      anchor.y += 2.45;
    }
    anchor.y += groundH(anchor.x, anchor.z);
    anchor.project(camera);
    plate.hidden = Math.abs(anchor.x) > 1 || Math.abs(anchor.y) > 1 || Math.abs(anchor.z) > 1;
    if (plate.hidden) return;
    const sub = level == null ? profession : `${profession} · ур. ${level}`;
    if (name.textContent !== nickname) name.textContent = nickname;
    if (detail.textContent !== sub) detail.textContent = sub;
    const x = (anchor.x + 1) * width / 2;
    let y = (1 - anchor.y) * height / 2;
    if (prompt && !prompt.classList.contains('hidden')) {
      const bounds = canvas.getBoundingClientRect(), hint = prompt.getBoundingClientRect();
      const cx = bounds.left + x, bottom = bounds.top + y, half = plate.offsetWidth / 2;
      if (cx + half > hint.left && cx - half < hint.right && bottom > hint.top && bottom - plate.offsetHeight < hint.bottom) {
        y = hint.top - bounds.top - 5;
      }
    }
    if (occupied) {
      const half = plate.offsetWidth / 2, h = plate.offsetHeight;
      const left = x - half, right = x + half;
      for (const other of occupied.slice().sort((a, b) => b.bottom - a.bottom)) {
        if (right + 5 > other.left && left - 5 < other.right && y + 4 > other.top && y - h - 4 < other.bottom) y = other.top - 5;
      }
      occupied.push({ left, right, top: y - h, bottom: y });
    }
    plate.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -100%)`;
  };
}
