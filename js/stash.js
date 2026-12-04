// Общий сундук в городе: три вкладки по 48 ячеек, один на всех героев этого компьютера.
// Хранится отдельно от героя: localStorage 'talking-island-stash-v1'. Вещь, взятая из сундука, получает новый номер героя (W.nextUid).
// Открыть: подойти к сундуку у доски поручений. Положить: правый клик по вещи в рюкзаке или кнопка «В сундук».
// Зовётся из js/game.js после остальных частей; окно 'stash' знает js/ui.js, взаимодействие 'stash' — js/game/hero.js.
import * as THREE from 'three';
import { ITEMS, CITY_SPOTS, CONFIG } from './data.js';
import { FILES, loadProp } from './assets.js';

const KEY = 'talking-island-stash-v1';
const TABS = 3, CELLS = 48;
const SPOT = { x: CITY_SPOTS.board.x - 4.2, z: CITY_SPOTS.board.z + 0.6 };      // рядом с доской поручений
const SLOT_ORDER = ['weapon', 'offhand', 'helmet', 'shoulders', 'armor', 'gloves', 'belt', 'legs', 'boots', 'cloak', 'necklace', 'earring', 'ring', 'bracelet'];

const okItem = (it) => it && typeof it === 'object' && Object.hasOwn(ITEMS, it.base) && Number.isInteger(it.q) && it.q >= 0 && it.q <= 3;

function readStore() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.tabs)) return { tabs: Array.from({ length: TABS }, (_, i) => (Array.isArray(d.tabs[i]) ? d.tabs[i].filter(okItem).slice(0, CELLS) : [])) };
  } catch { /* испорченная запись: начинаем с пустого сундука */ }
  return { tabs: Array.from({ length: TABS }, () => []) };
}

// порядок вещей в рюкзаке: по месту, затем лучшие и старшие выше
export function sortItems(list) {
  const slot = (it) => SLOT_ORDER.indexOf(ITEMS[it.base].slot);
  return list.sort((a, b) => slot(a) - slot(b) || (b.q || 0) - (a.q || 0) || b.level - a.level || (b.up || 0) - (a.up || 0));
}

export function initStash(W) {
  const { scene, world, P, ui, sfx, city } = W;
  const store = readStore();
  let tab = 0;
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* без хранилища */ } };

  // ----- сундук в городе -----
  const pos = { x: city.x + SPOT.x, z: city.z + SPOT.z };
  const chest = { kind: 'stash', x: pos.x, z: pos.z, reach: 3.2 };
  (async () => {
    let obj = null;
    for (const file of [FILES.m_dungeon, FILES.m_town, FILES.m_camp].filter(Boolean)) {
      const lib = (await loadProp(file).catch(() => null))?.scene;
      const src = ['chest_large', 'chest', 'chest_gold', 'trunk_large_A'].map((n) => lib?.getObjectByName(n)).find(Boolean);
      if (src) { obj = src.clone(true); break; }
    }
    if (!obj) {                                             // запасной: деревянный ящик с окованной крышкой
      obj = new THREE.Group();
      const wood = new THREE.MeshStandardMaterial({ color: 0x7a4a26, roughness: 0.8 }), iron = new THREE.MeshStandardMaterial({ color: 0x4a4a52, metalness: 0.7, roughness: 0.4 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.9), wood); box.position.y = 0.4; obj.add(box);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.22, 0.96), iron); lid.position.y = 0.9; obj.add(lid);
    }
    obj.position.set(pos.x, 0, pos.z); obj.rotation.y = Math.PI * 0.9;
    const b = new THREE.Box3().setFromObject(obj), h = b.max.y - b.min.y;
    if (h > 0 && (h < 0.6 || h > 2)) obj.scale.multiplyScalar(1.1 / h);
    obj.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    scene.add(obj);
  })();
  world.obst?.add(pos.x, pos.z, 0.9);
  W.clickable(chest, pos.x, pos.z, 1.1, 1.6);
  W.storyNpc && (W.storyNpc.stash = chest);

  // ----- окно -----
  const win = document.createElement('aside');
  win.id = 'stashwin'; win.className = 'win hidden'; win.setAttribute('aria-label', 'Общий сундук');
  win.innerHTML = `<header><h3>Общий сундук</h3><span id="stash-fill"></span><button class="x" type="button" aria-label="Закрыть">×</button></header>
    <div class="tabs" id="stash-tabs">${Array.from({ length: TABS }, (_, i) => `<button type="button" data-t="${i}">Вкладка ${i + 1}</button>`).join('')}</div>
    <div class="body"><div id="stash-grid"></div></div>
    <div id="stash-foot"><p class="muted small">Сундук общий для всех героев на этом компьютере. Щелчок по вещи забирает её в рюкзак. Правый щелчок по вещи в рюкзаке кладёт её сюда.</p>
    <div class="acts"><button type="button" class="btn" data-a="sort">Разложить рюкзак</button><button type="button" class="btn" data-a="dump">Сложить всё из рюкзака</button></div></div>`;
  document.getElementById('game').appendChild(win);
  win.querySelector('.x').addEventListener('click', () => ui.closeWin('stash'));
  for (const b of win.querySelectorAll('#stash-tabs button')) b.addEventListener('click', () => { tab = +b.dataset.t; render(); sfx.play('click'); });
  win.querySelector('[data-a="sort"]').addEventListener('click', () => { sortItems(P.bag); W.save(); ui.refresh(); sfx.play('click'); });
  win.querySelector('[data-a="dump"]').addEventListener('click', () => {
    let n = 0;
    for (const it of [...P.bag]) if (putOne(it, true)) n++;
    if (n) { persist(); W.save(); sfx.play('pick'); ui.log(`В сундук: ${n} ${n === 1 ? 'вещь' : n < 5 ? 'вещи' : 'вещей'}.`); }
    ui.refresh();
  });

  function free(t) { return CELLS - store.tabs[t].length; }
  function putOne(it, quiet) {
    let t = free(tab) > 0 ? tab : store.tabs.findIndex((_, i) => free(i) > 0);
    if (t < 0) { if (!quiet) ui.log('<span class="bad">Сундук полон.</span>'); return false; }
    const i = P.bag.indexOf(it); if (i < 0) return false;
    P.bag.splice(i, 1);
    const { uid, ...rest } = it;                            // номер вещи принадлежит герою: в сундуке он не нужен
    store.tabs[t].push(rest);
    return true;
  }
  function put(it) {
    if (!api.isOpen()) return false;
    if (!putOne(it)) return false;
    persist(); W.save(); sfx.play('pick'); ui.refresh();
    return true;
  }
  function take(t, i) {
    if (P.bag.length >= CONFIG.bagSize) { ui.log('<span class="bad">Сумка полна.</span>'); return; }
    const [it] = store.tabs[t].splice(i, 1); if (!it) return;
    P.bag.push({ ...it, uid: W.nextUid() });
    persist(); W.save(); sfx.play('pick'); ui.refresh();
  }
  function render() {
    const list = store.tabs[tab], grid = win.querySelector('#stash-grid');
    for (const b of win.querySelectorAll('#stash-tabs button')) { b.classList.toggle('on', +b.dataset.t === tab); b.textContent = `Вкладка ${+b.dataset.t + 1} · ${store.tabs[+b.dataset.t].length}`; }
    win.querySelector('#stash-fill').textContent = `${list.length} / ${CELLS}`;
    grid.textContent = '';
    for (let i = 0; i < CELLS; i++) {
      const it = list[i];
      if (!it) { const c = document.createElement('div'); c.className = 'cell'; grid.appendChild(c); continue; }
      const c = ui.itemCell(it, () => take(tab, i), false, ui.cmpMark(it));
      ui.tip(c, () => ui.itemTip(it));
      grid.appendChild(c);
    }
  }
  function open() { ui.openWin('stash'); ui.openWin('inv'); }

  const api = { open, render, put, isOpen: () => ui.isOpen('stash'), store, spot: pos, sortItems: () => sortItems(P.bag) };
  W.stash = api;
  // закрыть, если герой ушёл от сундука
  (W.ticks ??= []).push(() => { if (api.isOpen() && Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z) > 7) ui.closeWin('stash'); });
  return api;
}
