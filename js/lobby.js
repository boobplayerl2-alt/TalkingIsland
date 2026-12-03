// ============================================================================
//  ЗАЛ ГЕРОЕВ: окно выбора персонажа и окно создания персонажа.
//  Сцена собрана из набора KayKit Dungeon Pack (models/d_hall.glb, сборка: tools/pack-hall.mjs),
//  фигуры героев — те же Actor, что и в игре, поэтому в зале герой выглядит так же, как в мире.
//
//  Список героев лежит в localStorage (ROSTER_KEY): { last, active, list: [{ id, key, name, cls }] }.
//  У каждого героя своя копия сохранения под ключом key; уровень для списка читается прямо из неё.
//  Движок берёт героя из chooseHero() (js/game/base.js) и работает с одним ключом LEGACY_KEY. Зал перед входом
//  кладёт туда сохранение выбранного героя (active), а при следующем открытии забирает его обратно в копию героя.
//  fillOldCreate — запас для версий движка с прежним экраном #create: с нынешним движком он не срабатывает.
//
//  Зал сам приносит свою разметку, стили (css/lobby.css) и пункт меню «Сменить героя»: в index.html для него
//  ничего не нужно, поэтому правки index.html другими задачами зал не ломают.
//
//  Зал открывается из js/login.js до загрузки движка: js/terrain.js добавляет рельеф во все материалы,
//  а пол зала должен остаться ровным. На случай другого порядка материалы зала помечаются NO_TERRAIN.
// ============================================================================
import * as THREE from 'three';
import { CLASSES, SKILLS } from './data.js';
import { art, skillArt } from './icons.js';
import { FILES, loadProp, Actor } from './assets.js';

const ROSTER_KEY = 'talking-island-roster-v1';
const LEGACY_KEY = 'talking-island-save-v1';       // сохранение единственного героя из прежних версий
export const MAX_HEROES = 5;

// Как класс подаётся в зале: подпись, цвет и разовая анимация, когда фигура выходит вперёд.
// Для класса, которого здесь нет, берётся запись по умолчанию — новый класс из data.js появится в зале сам.
const LOOK = {
  berserker: { role: 'Ближний бой', color: '#d0563f', flourish: 'spin' },
  archer: { role: 'Дальний бой', color: '#7fb45a', flourish: 'attack' },
  mage: { role: 'Заклинания', color: '#5b9be0', flourish: 'smash' },
  paladin: { role: 'Защита и лечение', color: '#e0b64f', flourish: 'smash' },
  druid: { role: 'Корни и шипы', color: '#7fc06a', flourish: 'smash' },
};
// Библиотека зала лежит только в папке models/ (на странице claude.ai её нет). Адрес считается здесь, а не в таблице
// js/assets.js: зал не должен терять реквизит, если ту таблицу перезапишут без строки d_hall.
const LOCAL = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname) || /^(192\.168|10)\./.test(location.hostname);
const HALL_FILE = FILES.d_hall ?? (LOCAL ? 'models/d_hall.glb' : null);
const lookOf = (id) => LOOK[id] ?? { role: '', color: '#d2b47a', flourish: 'attack' };
const STAT_MAX = { hp: 400, mp: 230, atk: 25, def: 13, range: 13 };

// ----- список героев ---------------------------------------------------------------
const readJSON = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const writeJSON = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* хранилище недоступно: список живёт до закрытия вкладки */ } };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const rawGet = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const rawSet = (key, value) => { try { localStorage.setItem(key, value); } catch { /* хранилище недоступно */ } };
const rawDel = (key) => { try { localStorage.removeItem(key); } catch { /* нечего стирать */ } };

function loadRoster() {
  let r = readJSON(ROSTER_KEY);
  if (!r || !Array.isArray(r.list)) r = { last: null, active: null, list: [] };
  r.list = r.list.filter((h) => h && h.id && h.key && CLASSES[h.cls]).slice(0, MAX_HEROES);
  for (const h of r.list) if (h.key === LEGACY_KEY) { h.key = `${LEGACY_KEY}:${h.id}`; r.active = h.id; }      // список первой версии зала
  const played = readJSON(LEGACY_KEY), has = !!(played && played.equip);
  let active = r.list.find((h) => h.id === r.active);
  if (has && !active && r.list.length < MAX_HEROES) {          // герой, созданный до появления зала, попадает в список сам
    const cls = CLASSES[played.clsId] ? played.clsId : 'berserker', id = 'h' + Date.now().toString(36);
    active = { id, key: `${LEGACY_KEY}:${id}`, name: played.name ?? CLASSES[cls].name, cls };
    r.list.push(active);
    r.active = r.last = id;
  }
  if (active) {
    if (has) {                                       // забрать прогресс последней игры в копию героя
      rawSet(active.key, rawGet(LEGACY_KEY));
      if (CLASSES[played.clsId]) active.cls = played.clsId;
      if (played.name) active.name = String(played.name).slice(0, 16);
    } else rawDel(active.key);                       // в игре нажали «Начать заново»: прогресс стёрт
  } else r.active = null;
  writeJSON(ROSTER_KEY, r);
  return r;
}
// Совместимость с прежним экраном создания в js/game.js: он появляется, когда у героя ещё нет сохранения.
// Зал уже знает класс и имя, поэтому нажимает на нём нужное сам, а сам экран не показывает.
function fillOldCreate(hero) {
  const box = document.getElementById('create');
  if (!box) return;
  box.style.visibility = 'hidden';
  const watch = new MutationObserver(() => {
    if (box.classList.contains('hidden')) return;
    watch.disconnect();
    box.querySelectorAll('#create-cards button')[Object.keys(CLASSES).indexOf(hero.cls)]?.click();
    const name = document.getElementById('create-name');
    if (name) name.value = hero.name;
    document.getElementById('create-go')?.click();
  });
  watch.observe(box, { attributes: true, attributeFilter: ['class'] });
}
const levelOf = (hero) => { const s = readJSON(hero.key); return s && s.equip ? Math.max(1, s.level | 0) : 1; };

// ----- вход: одна попытка выбора на загрузку страницы -------------------------------------
let chosen = null;
export function chooseHero() {
  if (!chosen) {
    chosen = openLobby();
    // Пункт меню «Сменить героя»: сохранить игру и вернуться в зал (вход в этой вкладке уже выполнен)
    let back = document.getElementById('to-lobby');
    const reset = document.getElementById('reset');
    if (!back && reset) {
      back = document.createElement('button');
      back.type = 'button'; back.id = 'to-lobby'; back.textContent = 'Сменить героя';
      reset.before(back);
    }
    back?.addEventListener('click', () => { try { window.__game?.save?.(); } catch { /* не сохранилось */ } location.reload(); });
  }
  return chosen;
}

function openLobby() {
  // Быстрый запуск для проверок: /?class=mage. Зал не показывается, герой живёт в прежнем сохранении.
  const q = new URLSearchParams(location.search).get('class');
  if (q && CLASSES[q]) {
    const old = readJSON(LEGACY_KEY);
    if (old && old.equip) { const cls = CLASSES[old.clsId] ? old.clsId : 'berserker'; return Promise.resolve({ cls, name: old.name ?? CLASSES[cls].name, key: LEGACY_KEY }); }
    return Promise.resolve({ cls: q, name: CLASSES[q].name, key: LEGACY_KEY });
  }
  return mountLobby().then(() => new Promise((resolve) => runLobby(resolve)));
}

// Разметка обоих окон. Если #lobby уже есть в index.html, берётся он.
const MARKUP = `
  <canvas id="lobby-scene" aria-hidden="true"></canvas>
  <div id="lobby-tags" aria-hidden="true"></div>
  <div id="lobby-select" class="lob-mode">
    <header class="lob-head"><h2>Зал героев</h2><p>Выберите героя или создайте нового</p></header>
    <aside class="lob-panel lob-left" aria-label="Герои">
      <h5>Герои <span id="lobby-count"></span></h5>
      <div id="lobby-list" class="lob-cards"></div>
    </aside>
    <footer class="lob-foot">
      <div id="lobby-who" class="lob-who" aria-live="polite"></div>
      <div class="lob-row">
        <button id="lobby-delete" class="btn" type="button">Удалить героя</button>
        <button id="lobby-enter" class="btn gold lob-go" type="button">Начать игру</button>
      </div>
    </footer>
  </div>
  <form id="lobby-create" class="lob-mode hidden" autocomplete="off" novalidate>
    <header class="lob-head"><h2>Создание героя</h2><p>Класс выбирается один раз: сменить его можно только новым героем</p></header>
    <aside class="lob-panel lob-left" aria-label="Классы">
      <h5>Класс</h5>
      <div id="lobby-classes" class="lob-cards"></div>
    </aside>
    <aside id="lobby-detail" class="lob-panel lob-right" aria-live="polite"></aside>
    <footer class="lob-foot">
      <p id="lobby-error" role="alert"></p>
      <div class="lob-row">
        <button id="lobby-back" class="btn" type="button">Назад</button>
        <input id="lobby-name" maxlength="16" placeholder="Имя героя" aria-label="Имя героя" aria-describedby="lobby-error" spellcheck="false">
        <button id="lobby-make" class="btn gold lob-go" type="submit">Создать героя</button>
      </div>
    </footer>
  </form>`;
function mountLobby() {
  if (!document.getElementById('lobby')) {
    const box = document.createElement('section');
    box.id = 'lobby'; box.className = 'hidden'; box.setAttribute('aria-label', 'Зал героев');
    box.innerHTML = MARKUP;
    (document.getElementById('game') ?? document.body).appendChild(box);
  }
  if (document.querySelector('link[href$="css/lobby.css"]')) return Promise.resolve();
  return new Promise((ready) => {                    // окно показывается, когда стили уже на месте
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = 'css/lobby.css';
    link.onload = link.onerror = ready;
    document.head.appendChild(link);
  });
}

// ----- сцена зала --------------------------------------------------------------------
const GAP = 2.7;            // шаг между фигурами в ряду
const STEP = 1.9;           // на сколько выбранная фигура выходит вперёд
const flat = (root) => root.traverse((o) => {       // материал без рельефа острова (см. шапку файла)
  if (!o.isMesh) return;
  for (const m of [].concat(o.material)) if (!m.defines?.NO_TERRAIN) { m.defines = { ...m.defines, NO_TERRAIN: '' }; m.needsUpdate = true; }
});

function buildHall(scene, lib, own) {
  const src = Object.fromEntries(lib.children.map((c) => [c.name.slice(2), c]));      // узлы названы «h_имя»
  let mat = null;
  const put = (name, x, y, z, ry = 0, s = 1) => {
    const o = src[name]?.clone();
    if (!o) { console.warn('В библиотеке зала нет модели', name); return null; }
    o.traverse((m) => {
      if (!m.isMesh) return;
      mat ??= own(m.material.clone());             // у набора одна текстура и один материал на всё
      m.material = mat; m.castShadow = true; m.receiveShadow = true;
    });
    o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s);
    scene.add(o);
    return o;
  };
  const H = Math.PI / 2;

  // Пол: плиты 4×4. Перед задней стеной, под ногами героев и до самой камеры.
  for (let ix = -4; ix <= 4; ix++) for (let iz = -1; iz <= 3; iz++) {
    const far = Math.abs(ix) === 4 && iz === 3;
    put(far ? 'floor_tile_large_rocks' : 'floor_tile_large', ix * 4, 0, iz * 4, far ? ix : 0);
  }
  // Задняя стена в три яруса: арки, решётчатые окна, ниши; за аркой глухой проход
  const back = ['wall_shelves', 'wall_archedwindow_gated', 'wall_pillar', 'wall_arched', 'wall_pillar', 'wall_archedwindow_gated', 'wall_inset_candles'];
  back.forEach((name, i) => {
    const x = (i - 3) * 4;
    put(name, x, 0, -6.5);
    put(i === 1 || i === 5 ? 'wall_window_closed' : 'wall', x, 4, -6.5);
    put('wall', x, 8, -6.5);
  });
  put('wall', -16, 0, -6.5); put('wall', 16, 0, -6.5); put('wall', -16, 4, -6.5); put('wall', 16, 4, -6.5); put('wall', -16, 8, -6.5); put('wall', 16, 8, -6.5);
  put('floor_tile_large', 0, 0, -8); put('wall', 0, 0, -10.5); put('banner_triple_red', 0, 0.2, -10.5);
  // Боковые стены
  for (const side of [-1, 1]) for (let iz = -1; iz <= 3; iz++) {
    const lower = iz === 0 ? 'wall_pillar' : iz === 2 ? 'wall_archedwindow_gated' : 'wall';
    put(lower, side * 18.5, 0, iz * 4, -side * H);
    put('wall', side * 18.5, 4, iz * 4, -side * H);
    put('wall', side * 18.5, 8, iz * 4, -side * H);
  }
  // Знамёна классов на втором ярусе и герб над аркой
  put('banner_patternA_red', -8, 4.1, -6.5); put('banner_patternA_green', -4, 4.1, -6.5);
  put('banner_patternA_blue', 4, 4.1, -6.5); put('banner_patternA_yellow', 8, 4.1, -6.5);
  put('sword_shield_gold', 0, 6.1, -5.95, 0, 1.5);
  put('banner_shield_red', -18.5, 4.1, 4, H); put('banner_shield_blue', 18.5, 4.1, 4, -H);
  put('banner_shield_yellow', -18.5, 4.1, -4, H); put('banner_shield_green', 18.5, 4.1, -4, -H);
  // Колонны по краям ряда героев и факелы на них
  const torches = [];
  for (const [x, z] of [[-10, -1.5], [10, -1.5], [-14, 6], [14, 6]]) {
    put(z < 0 ? 'pillar_decorated' : 'pillar', x, 0, z);
    put('torch_mounted', x, 2.7, z + (z < 0 ? 0.96 : 0.75));
    torches.push([x, 3.5, z + 1.5]);
  }
  put('torch_mounted', -4, 2.7, -5.75); put('torch_mounted', 4, 2.7, -5.75);
  torches.push([-4, 3.5, -5.0], [4, 3.5, -5.0]);
  // Сокровища слева
  put('chest_large', -13.2, 0, -4.3, 0.25); put('chest_gold', -10.7, 0, -4.5, -0.2);
  put('coin_stack_large', -11.9, 0, -2.6, 0.6); put('trunk_large_A', -15.6, 0, -4.4, 0.35);
  put('table_long_decorated_C', -16.6, 0, 1.6); put('bench', -15.1, 0, 1.2, H); put('stool', -15.2, 0, 3.1, 0.4);
  put('shelves_decorated', -18.5, 0.4, 8, H);
  // Припасы справа
  put('keg_decorated', 12.6, 0, -4.6, -0.15); put('barrel_large', 15.6, 0, -4.6); put('barrel_small_stack', 16.5, 0, -2.4, -H);
  put('crates_stacked', 16.4, 0, 1.2, 0.2); put('box_stacked', 16.0, 0, 9.4, -0.3);
  put('table_medium_decorated_A', 15.9, 0, 5.2, 0.15); put('stool', 14.4, 0, 5.6, 0.2);
  put('bookcase_double_decoratedA', 9.5, 0, -5.75); put('candle_triple', -7.2, 0, -5.3); put('candle_triple', 7.0, 0, -5.2, 2);
  return torches;
}

// Запасной зал для страницы claude.ai, где библиотеки реквизита нет: каменный пол и стена, собранные кодом
function buildPlainHall(scene, own) {
  const stone = own(new THREE.MeshStandardMaterial({ color: 0x6f7480, roughness: 1 }));
  const floor = new THREE.Mesh(own(new THREE.PlaneGeometry(40, 24)), stone);
  floor.rotation.x = -Math.PI / 2; floor.position.z = 2; floor.receiveShadow = true;
  const wall = new THREE.Mesh(own(new THREE.PlaneGeometry(40, 12)), stone);
  wall.position.set(0, 6, -6);
  scene.add(floor, wall);
  flat(scene);
  return [[-10, 3.5, 0], [10, 3.5, 0], [-4, 3.5, -5], [4, 3.5, -5]];
}

function runLobby(resolve) {
  const $ = (id) => document.getElementById(id);
  const box = $('lobby'), canvas = $('lobby-scene'), tags = $('lobby-tags');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const roster = loadRoster();
  const done = new AbortController(), signal = done.signal;
  const owned = [];
  const own = (resource) => { owned.push(resource); return resource; };

  // ----- отрисовка -----
  let renderer = null;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (err) { console.warn('Сцена зала недоступна:', err); }
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0d14);
  scene.fog = new THREE.Fog(0x0b0d14, 24, 52);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 120);
  const view = { dist: 17, shift: 0, aspect: 1 };          // shift: сдвиг сцены вбок, чтобы её не закрывала панель
  if (renderer) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  scene.add(new THREE.HemisphereLight(0x8fa2d8, 0x2a2622, 1.05));
  const moon = new THREE.DirectionalLight(0x9fb6ff, 0.55);
  moon.position.set(-6, 10, 12);
  scene.add(moon);
  const spot = new THREE.SpotLight(0xffe2b0, 300, 44, 0.42, 0.7, 1.6);       // свет на выбранном герое
  spot.position.set(0, 11, 11);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.bias = -0.0004;
  scene.add(spot, spot.target);
  const ring = new THREE.Mesh(own(new THREE.RingGeometry(0.92, 1.08, 48)),
    own(new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.075;
  ring.visible = false;
  scene.add(ring);
  flat(ring);

  const flames = [];
  const light = (points) => { for (const [x, y, z] of points) { const p = new THREE.PointLight(0xff9a4a, 26, 17, 1.7); p.position.set(x, y, z); scene.add(p); flames.push(p); } };
  if (HALL_FILE) {
    loadProp(HALL_FILE).then(({ scene: lib }) => { if (!signal.aborted) { light(buildHall(scene, lib, own)); flat(scene); } })
      .catch((err) => { console.warn('Реквизит зала не загрузился, остаётся простой зал:', err); if (!signal.aborted) light(buildPlainHall(scene, own)); });
  } else light(buildPlainHall(scene, own));

  // ----- ряд фигур: герои игрока (выбор) или по одной фигуре на класс (создание) -----
  const hitGeo = own(new THREE.BoxGeometry(1.7, 2.7, 1.5)), hitMat = own(new THREE.MeshBasicMaterial({ visible: false }));
  let row = [], pick = 0, mode = 'select', hover = -1;
  function setRow(items, index) {
    for (const f of row) { scene.remove(f.actor.root); f.tag.remove(); f.actor.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) m.dispose(); }); }
    row = items.map((it, i) => {
      const actor = new Actor(CLASSES[it.cls].model);
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.y = 1.35; hit.userData.index = i;
      actor.root.add(hit);
      const tag = document.createElement('div');
      tag.className = 'lob-tag';
      tag.style.setProperty('--c', lookOf(it.cls).color);
      tag.innerHTML = `<b>${esc(it.title)}</b><span>${esc(it.sub)}</span>`;
      tags.appendChild(tag);
      const x = (i - (items.length - 1) / 2) * GAP;
      actor.root.position.set(x, 0, 0);
      scene.add(actor.root);
      return { actor, hit, tag, x, z: 0, turn: 0, cls: it.cls, ready: false };
    });
    pick = Math.max(0, Math.min(row.length - 1, index));
    hover = -1;
    ring.visible = row.length > 0;
    if (row[pick] && still) row[pick].z = STEP;
  }
  function setPick(i, flourish = true) {
    if (i < 0 || i >= row.length) return;
    const changed = i !== pick;
    pick = i;
    if (flourish && !still) row[i].actor.attack(0.5, lookOf(row[i].cls).flourish);
    return changed;
  }

  // ----- интерфейс -----
  const el = { select: $('lobby-select'), create: $('lobby-create'), list: $('lobby-list'), count: $('lobby-count'), who: $('lobby-who'), enter: $('lobby-enter'), del: $('lobby-delete'),
    classes: $('lobby-classes'), detail: $('lobby-detail'), name: $('lobby-name'), error: $('lobby-error'), back: $('lobby-back'), make: $('lobby-make') };
  let cls = Object.keys(CLASSES)[0], armed = 0;
  const heroSub = (h) => `${CLASSES[h.cls].name} · ${levelOf(h)} ур.`;
  const disarm = () => { clearTimeout(armed); armed = 0; el.del.textContent = 'Удалить героя'; el.del.classList.remove('danger'); };

  function drawSelect() {
    disarm();
    el.count.textContent = `${roster.list.length} / ${MAX_HEROES}`;
    el.list.textContent = '';
    roster.list.forEach((h, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lob-card' + (i === pick ? ' on' : '');
      b.style.setProperty('--c', lookOf(h.cls).color);
      b.setAttribute('aria-pressed', i === pick);
      b.innerHTML = `<b>${esc(h.name)}</b><span class="lob-caption">${esc(heroSub(h))}</span>${art('class-' + h.cls, 'flat crest-icon')}`;
      b.addEventListener('click', () => { if (setPick(i)) drawSelect(); });
      b.addEventListener('dblclick', enter);
      el.list.appendChild(b);
    });
    if (roster.list.length < MAX_HEROES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lob-card new';
      b.innerHTML = `<b>Создать героя</b><span class="lob-caption">Свободное место</span>${art('class-' + cls, 'flat crest-icon')}`;
      b.addEventListener('click', () => show('create'));
      el.list.appendChild(b);
    }
    const h = roster.list[pick];
    el.who.innerHTML = h ? `<b>${esc(h.name)}</b><span>${esc(heroSub(h))} · ${esc(lookOf(h.cls).role)}</span>` : '';
    el.who.style.setProperty('--c', h ? lookOf(h.cls).color : 'transparent');
    el.enter.disabled = el.del.disabled = !h;
  }
  function drawCreate() {
    el.classes.textContent = '';
    for (const c of Object.values(CLASSES)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lob-card' + (c.id === cls ? ' on' : '');
      b.style.setProperty('--c', lookOf(c.id).color);
      b.setAttribute('aria-pressed', c.id === cls);
      b.innerHTML = `<b>${esc(c.name)}</b><span class="lob-caption">${esc(lookOf(c.id).role)}</span>${art('class-' + c.id, 'flat crest-icon')}`;
      b.addEventListener('click', () => pickClass(c.id));
      el.classes.appendChild(b);
    }
    const c = CLASSES[cls];
    const bar = (label, v, max) => `<div class="lob-stat"><span>${label}</span><i><b style="width:${Math.round(Math.min(1, v / max) * 100)}%"></b></i></div>`;
    el.detail.style.setProperty('--c', lookOf(cls).color);
    el.detail.innerHTML = `<h3>${esc(c.name)}</h3><em>${esc(lookOf(cls).role)}</em><p>${esc(c.desc)}</p>
      ${bar('Здоровье', c.base.hp, STAT_MAX.hp)}${bar('Мана', c.base.mp, STAT_MAX.mp)}${bar('Урон', c.base.atk, STAT_MAX.atk)}${bar('Защита', c.base.def, STAT_MAX.def)}${bar('Дальность', c.base.range, STAT_MAX.range)}
      <h5>Умения</h5><ul>${c.slots.map((id) => `<li>${skillArt(id)}<div><b>${esc(SKILLS[id].name)}</b>${esc(SKILLS[id].desc ?? '')}</div></li>`).join('')}</ul>`;
    el.make.textContent = `Создать: ${c.name}`;
    el.name.placeholder = `Имя героя, например ${c.name}`;
  }
  function pickClass(id) {
    cls = id;
    setPick(row.findIndex((f) => f.cls === id));
    drawCreate();
  }
  function show(next) {
    mode = next;
    el.select.classList.toggle('hidden', mode !== 'select');
    el.create.classList.toggle('hidden', mode !== 'create');
    if (mode === 'select') {
      setRow(roster.list.map((h) => ({ cls: h.cls, title: h.name, sub: heroSub(h) })), Math.max(0, roster.list.findIndex((h) => h.id === roster.last)));
      drawSelect();
      el.enter.focus({ preventScroll: true });
    } else {
      const all = Object.values(CLASSES);
      setRow(all.map((c) => ({ cls: c.id, title: c.name, sub: lookOf(c.id).role })), all.findIndex((c) => c.id === cls));
      el.error.textContent = '';
      el.back.classList.toggle('hidden', !roster.list.length);
      drawCreate();
      el.name.focus({ preventScroll: true });
    }
    if (!still && row[pick]) row[pick].actor.attack(0.5, lookOf(row[pick].cls).flourish);
  }

  function enter() {
    const h = roster.list[pick];
    if (!h || signal.aborted) return;
    const saved = rawGet(h.key);                     // сохранение героя становится текущим для движка
    if (saved) rawSet(LEGACY_KEY, saved); else { rawDel(LEGACY_KEY); fillOldCreate(h); }
    roster.last = roster.active = h.id;
    writeJSON(ROSTER_KEY, roster);
    close();
    resolve({ cls: h.cls, name: h.name, key: LEGACY_KEY });
  }
  function removeHero() {
    const h = roster.list[pick];
    if (!h) return;
    if (!armed) {                                   // первое нажатие только взводит кнопку
      el.del.textContent = `Нажмите ещё раз: удалить «${h.name}»`;
      el.del.classList.add('danger');
      armed = setTimeout(disarm, 6000);
      return;
    }
    rawDel(h.key);
    if (roster.active === h.id) { rawDel(LEGACY_KEY); roster.active = null; }
    roster.list.splice(pick, 1);
    roster.last = roster.list[Math.min(pick, roster.list.length - 1)]?.id ?? null;
    writeJSON(ROSTER_KEY, roster);
    show(roster.list.length ? 'select' : 'create');
  }
  function createHero(ev) {
    ev.preventDefault();
    const name = el.name.value.trim().replace(/\s+/g, ' ').slice(0, 16);
    const fail = (text) => { el.error.textContent = text; el.name.setAttribute('aria-invalid', 'true'); el.name.focus(); };
    if (roster.list.length >= MAX_HEROES) return fail(`В зале не больше ${MAX_HEROES} героев. Удалите одного, чтобы создать нового.`);
    if (name.length < 2) return fail('Введите имя героя: от 2 до 16 знаков.');
    if (roster.list.some((h) => h.name.toLowerCase() === name.toLowerCase())) return fail('Герой с таким именем уже есть.');
    const id = 'h' + Date.now().toString(36);
    rawDel(`${LEGACY_KEY}:${id}`);
    roster.list.push({ id, key: `${LEGACY_KEY}:${id}`, name, cls });
    roster.last = id;
    writeJSON(ROSTER_KEY, roster);
    el.name.value = '';
    show('select');
  }

  el.enter.addEventListener('click', enter, { signal });
  el.del.addEventListener('click', removeHero, { signal });
  el.back.addEventListener('click', () => show('select'), { signal });
  el.create.addEventListener('submit', createHero, { signal });
  el.name.addEventListener('input', () => { el.error.textContent = ''; el.name.removeAttribute('aria-invalid'); }, { signal });
  window.addEventListener('keydown', (ev) => {
    if (ev.target === el.name && ev.code !== 'Escape') return;
    const dir = ev.code === 'ArrowLeft' ? -1 : ev.code === 'ArrowRight' ? 1 : 0;
    if (dir && row.length) {
      const i = (pick + dir + row.length) % row.length;
      if (mode === 'select') { setPick(i); drawSelect(); } else pickClass(row[i].cls);
      ev.preventDefault();
    } else if (ev.code === 'Escape' && mode === 'create' && roster.list.length) show('select');
  }, { signal });

  // Фигуру можно выбрать щелчком прямо в сцене
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const figureAt = (ev) => {
    const r = canvas.getBoundingClientRect();
    ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(row.map((f) => f.hit), false)[0];
    return hit ? hit.object.userData.index : -1;
  };
  canvas.addEventListener('pointermove', (ev) => { hover = figureAt(ev); canvas.style.cursor = hover >= 0 ? 'pointer' : ''; }, { signal });
  canvas.addEventListener('pointerleave', () => { hover = -1; }, { signal });
  canvas.addEventListener('click', (ev) => {
    const i = figureAt(ev);
    if (i < 0) return;
    if (mode === 'select') { setPick(i); drawSelect(); } else pickClass(row[i].cls);
  }, { signal });
  canvas.addEventListener('dblclick', (ev) => { if (mode === 'select' && figureAt(ev) === pick) enter(); }, { signal });

  // ----- размеры и кадр -----
  function resize() {
    const s = Math.max(0.7, Math.min(1.3, Math.min(window.innerWidth / 1920, window.innerHeight / 880)));      // тот же масштаб, что у интерфейса игры
    document.documentElement.style.setProperty('--s', s.toFixed(3));
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    view.aspect = w / h;
    renderer?.setSize(w, h, false);
  }
  const tagPos = new THREE.Vector3(), camAt = new THREE.Vector3(0, 2.25, 0), camTo = new THREE.Vector3();
  let last = 0, t = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now; t += dt;
    const k = still ? 1 : 1 - Math.exp(-dt * 7);
    const wide = view.aspect > 1.25;
    // Камера: при выборе сцена сдвинута вправо от списка героев, при создании стоит по центру между панелями
    const span = Math.max(1, row.length - 1) * GAP + 5;
    const dist = Math.max(mode === 'select' ? 19 : 18, (span / view.aspect) * 1.72 * (mode === 'create' && wide ? 1.5 : 1));
    view.dist += (dist - view.dist) * k;
    view.shift += ((wide ? (mode === 'select' ? -0.085 : 0.0) : 0) - view.shift) * k;
    camTo.set(0, 3.6 + (view.dist - 15) * 0.1, view.dist);
    camera.position.lerp(camTo, k);
    camera.aspect = view.aspect;
    camera.lookAt(camAt);
    scene.fog.near = view.dist + 7; scene.fog.far = view.dist + 36;      // на узком экране камера отходит дальше, туман отходит вместе с ней
    camera.updateMatrixWorld();
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w && h) camera.setViewOffset(w, h, view.shift * w, -0.035 * h, w, h); else camera.updateProjectionMatrix();

    row.forEach((f, i) => {
      const on = i === pick;
      f.z += ((on ? STEP : 0) - f.z) * k;
      f.turn += ((on ? 0 : -f.x * 0.055) + (i === hover && !on ? Math.sin(t * 5) * 0.04 : 0) - f.turn) * k;
      f.actor.root.position.set(f.x, 0, f.z);
      f.actor.root.rotation.y = f.turn;
      f.actor.update(dt);
      if (!f.ready && f.actor.model) { f.ready = true; flat(f.actor.root); }
      tagPos.set(f.x, 2.9, f.z).project(camera);
      f.tag.style.transform = `translate(${((tagPos.x + 1) / 2) * w}px, ${((1 - tagPos.y) / 2) * h}px) translate(-50%, -100%)`;
      f.tag.classList.toggle('on', on);
    });
    const p = row[pick];
    if (p) {
      ring.position.x = p.x; ring.position.z = p.z;
      ring.material.opacity = 0.45 + Math.sin(t * 2.4) * 0.2;
      spot.position.x += (p.x * 0.5 - spot.position.x) * k;
      spot.target.position.set(p.x, 1.2, p.z);
    }
    flames.forEach((l, i) => { l.intensity = 26 * (0.86 + Math.sin(t * 9 + i * 2.1) * 0.07 + Math.sin(t * 23 + i) * 0.05); });
    renderer?.render(scene, camera);
  }

  function close() {
    done.abort();
    disarm();
    renderer?.setAnimationLoop(null);
    for (const f of row) f.actor.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) m.dispose(); });
    for (const resource of owned) resource.dispose();
    spot.shadow.map?.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
    box.remove();
  }

  box.classList.remove('hidden');
  resize();
  window.addEventListener('resize', resize, { signal });
  show(roster.list.length ? 'select' : 'create');
  camera.position.set(0, 4, view.dist = 19);
  if (renderer) renderer.setAnimationLoop(frame); else frame(0);
}
