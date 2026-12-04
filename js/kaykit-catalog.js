import { AnimationMixer } from 'three';
import { collectionUrl, models as namedModels, projectModels, projectPack } from './kaykit-catalog-data.js';
import { categories, modelName, searchAliases } from './kaykit-model-categories.js';
import { compatibleClips, createView, disposeModel, idleIndex, loadModel } from './kaykit-preview.js';

const byId = id => document.getElementById(id);
const canvas = byId('preview'), stage = byId('stage'), message = byId('stage-message');
const search = byId('search'), packs = byId('pack-filter'), cards = byId('cards');
const kinds = byId('kinds'), animation = byId('animation'), play = byId('play');
const source = byId('source-file'), copy = byId('copy-path'), rotate = byId('rotate');
const formats = byId('source-format'), kindFilter = byId('kind-filter');
const previous = byId('previous-page'), next = byId('next-page');
const cardByEntry = new Map(), entryByCard = new WeakMap(), thumbnails = new Map();
const pageSize = 24;
const projectClipNames = { Idle: 'Ожидание', Run: 'Бег', Fly: 'Полёт', Bite: 'Укус', Cast: 'Дальняя атака', Death: 'Гибель', Attack: 'Атака', Wing_Flap: 'Взмах крыла',
  Sand_Punch: 'Песчаный удар', Sand_Whirl: 'Песчаный вихрь', Sand_Slam: 'Ударная волна',
  Dune_Slash: 'Взмах саблей', Dune_Thrust: 'Выпад копьём', Dune_Cast: 'Песчаный снаряд',
  Gharr_Slash: 'Рубящий удар', Gharr_Slam: 'Удар по земле', Gharr_Roar: 'Рёв вождя',
  Frost_Clout: 'Удар ледяным кулаком', Frost_Quake: 'Ледяная волна', Frost_Roar: 'Рёв колосса',
  Lich_Bolt: 'Выстрел посохом', Lich_Grave: 'Могильный круг', Lich_Summon: 'Призыв' };
let entries = [], page = 1;
let active, current, mixer, clips = [], paused = false, autoRotate = false, pointer;
let selection = 0;
let view;
try {
  view = createView(canvas, true);
} catch {
  message.textContent = 'Для 3D-просмотра нужен браузер с WebGL.';
  stage.querySelectorAll('button').forEach(button => { button.disabled = true; });
}

for (const [kind, label] of Object.entries(categories)) {
  kindFilter.add(new Option(label, kind));
}

function showThumbnail(button, url) {
  const image = document.createElement('img');
  image.className = 'thumb';
  image.alt = '';
  image.src = url;
  button.firstElementChild.replaceWith(image);
}

// Миниатюры рисуются по мере прокрутки через один общий графический контекст.
const visibleCards = new Set();
let thumbnailView, thumbnailCanvas, thumbnailBusy = false;
const observer = new IntersectionObserver(records => {
  for (const { target, isIntersecting } of records) {
    if (isIntersecting) visibleCards.add(target);
    else visibleCards.delete(target);
  }
  void drawThumbnails();
});

async function drawThumbnails() {
  if (!view || thumbnailBusy || !visibleCards.size) return;
  thumbnailBusy = true;
  try {
    if (!thumbnailView) {
      thumbnailCanvas = document.createElement('canvas');
      thumbnailView = createView(thumbnailCanvas);
      thumbnailView.resize(168, 126);
    }
    for (const button of visibleCards) {
      visibleCards.delete(button);
      if (!button.isConnected) continue;
      observer.unobserve(button);
      let loaded;
      try {
        const entry = entryByCard.get(button);
        loaded = await loadModel(entry);
        if (!button.isConnected) continue;
        if (['person', 'monster', 'animal', 'dummy'].includes(entry.kind)) {
          const available = await compatibleClips(loaded);
          const idle = available[idleIndex(available)];
          if (idle) {
            const pose = new AnimationMixer(loaded.model);
            pose.clipAction(idle).play();
            pose.setTime(.25);
          }
        }
        thumbnailView.scene.add(loaded.group);
        thumbnailView.frame(loaded);
        thumbnailView.render();
        const url = thumbnailCanvas.toDataURL('image/webp', .82);
        thumbnails.set(entry, url);
        if (thumbnails.size > 96) thumbnails.delete(thumbnails.keys().next().value);
        showThumbnail(button, url);
      } catch {
        button.firstElementChild.title = 'Миниатюра недоступна';
      } finally {
        if (loaded) {
          loaded.group.removeFromParent();
          disposeModel(loaded);
        }
      }
    }
  } catch {
    observer.disconnect();
  } finally {
    thumbnailBusy = false;
  }
}

function makeCard(entry) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'card';
  button.dataset.kind = entry.kind;
  button.title = entry.filename;
  button.innerHTML = '<span class="thumb" aria-hidden="true"></span><span class="card-info"><span class="card-name"></span><span class="card-pack"></span></span>';
  button.querySelector('.card-name').textContent = entry.name;
  button.querySelector('.card-pack').textContent = entry.pack;
  entryByCard.set(button, entry);
  if (entry.kind === 'source' || entry.kind === 'animation') {
    button.firstElementChild.dataset.label = entry.kind === 'source' ? 'Blender' : 'Анимация';
  } else if (thumbnails.has(entry)) {
    showThumbnail(button, thumbnails.get(entry));
  } else {
    observer.observe(button);
  }
  button.addEventListener('click', () => {
    void selectModel(entry);
    if (matchMedia('(max-width: 740px)').matches) stage.scrollIntoView({ block: 'start' });
  });
  return button;
}

const searchable = text => text.toLowerCase().replaceAll('ё', 'е').replace(/[_-]/g, ' ');
function filter() {
  const words = searchable(search.value).trim().split(/\s+/).filter(Boolean);
  const matches = entries.filter(entry =>
    (!kindFilter.value || entry.kind === kindFilter.value) && (!packs.value || entry.pack === packs.value) &&
    words.every(word => entry.searchText.includes(word))
  );
  const totalPages = Math.ceil(matches.length / pageSize);
  page = Math.min(page, Math.max(totalPages, 1));
  observer.disconnect();
  visibleCards.clear();
  cardByEntry.clear();
  const buttons = matches.slice((page - 1) * pageSize, page * pageSize).map(entry => {
    const button = makeCard(entry);
    cardByEntry.set(entry, button);
    button.setAttribute('aria-pressed', String(entry === active));
    return button;
  });
  cards.replaceChildren(...buttons);
  cards.parentElement.scrollTop = 0;
  byId('empty').hidden = matches.length > 0;
  byId('count').textContent = `${matches.length} / ${entries.length}`;
  byId('page-number').textContent = totalPages ? `${page} из ${totalPages}` : '';
  previous.disabled = page <= 1;
  next.disabled = page >= totalPages;
}

function resetAnimation(label) {
  animation.replaceChildren(new Option(label));
  animation.disabled = play.disabled = true;
  play.textContent = 'Пауза';
  paused = false;
}

function applyAnimation() {
  mixer.stopAllAction();
  const clip = clips[Number(animation.value)];
  if (clip) mixer.clipAction(clip).reset().play();
  mixer.update(0);
}

async function selectModel(entry) {
  if (entry === active && current) return;
  cardByEntry.get(active)?.setAttribute('aria-pressed', 'false');
  cardByEntry.get(entry)?.setAttribute('aria-pressed', 'true');
  active = entry;
  const request = ++selection;
  byId('model-name').textContent = entry.name;
  byId('model-pack').textContent = entry.pack;
  formats.replaceChildren(...entry.sources.map((file, index) =>
    new Option(entry.pack === projectPack ? file.path : file.path.split('/').slice(1).join('/'), index)
  ));
  formats.disabled = entry.sources.length < 2;
  updateSource();
  if (!view) {
    resetAnimation('Просмотр недоступен');
    return;
  }
  resetAnimation('Загрузка…');
  if (current) {
    mixer?.stopAllAction();
    mixer?.uncacheRoot(current.model);
    current.group.removeFromParent();
    disposeModel(current);
    current = mixer = null;
  }
  if (entry.kind === 'source') {
    message.textContent = 'Исходник Blender. Скачайте файл, чтобы открыть его в Blender.';
    message.hidden = false;
    resetAnimation('Исходник Blender');
    return;
  }
  message.textContent = 'Загружаем модель…';
  message.hidden = false;
  try {
    const loaded = await loadModel(entry);
    if (request !== selection) {
      disposeModel(loaded);
      return;
    }
    current = loaded;
    view.scene.add(loaded.group);
    view.frame(loaded);
    message.hidden = true;
    clips = [];
    const available = await compatibleClips(loaded);
    if (request !== selection) return;
    if (!available.length) {
      resetAnimation('Статичная модель');
      return;
    }
    clips = available;
    mixer = new AnimationMixer(loaded.model);
    animation.replaceChildren(
      new Option('Исходная поза', '-1'),
      ...clips.map((clip, index) => new Option(
        (entry.pack === projectPack && projectClipNames[clip.name]) || clip.name.replace(/_/g, ' '), index
      ))
    );
    const idle = loaded.isClipPack ? Math.max(0, idleIndex(clips)) : idleIndex(clips);
    animation.value = String(idle);
    animation.disabled = false;
    play.disabled = idle === -1;
    applyAnimation();
  } catch {
    if (request !== selection) return;
    if (current) {
      resetAnimation('Анимации недоступны');
      return;
    }
    message.textContent = entry.pack === projectPack
      ? 'Файл модели проекта недоступен. Проверьте путь под названием модели.'
      : 'Файл модели недоступен. Проверьте папку The Complete KayKit Collection v8 рядом с игрой.';
    resetAnimation('Модель недоступна');
  }
}

function applyFilters() {
  page = 1;
  filter();
}

function setCategory() {
  kinds.querySelectorAll('button').forEach(button => {
    button.setAttribute('aria-pressed', String(button.value === kindFilter.value));
  });
  applyFilters();
}

function updateSource() {
  const file = active.sources[Number(formats.value)];
  source.href = file.url;
  source.download = file.filename;
  source.title = 'Скачать исходный файл';
  source.textContent = file.filename;
  copy.hidden = false;
  byId('copy-status').textContent = '';
  copy.textContent = 'Копировать путь';
}

search.addEventListener('input', applyFilters);
packs.addEventListener('change', applyFilters);
kindFilter.addEventListener('change', setCategory);
formats.addEventListener('change', updateSource);
kinds.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  kindFilter.value = button.value;
  setCategory();
});
for (const [button, step] of [[previous, -1], [next, 1]]) {
  button.addEventListener('click', () => {
    page += step;
    filter();
    if (matchMedia('(max-width: 740px)').matches) cards.closest('.catalog').scrollIntoView({ block: 'start' });
  });
}
copy.addEventListener('click', async () => {
  const entry = active;
  const format = formats.value;
  try {
    await navigator.clipboard.writeText(decodeURIComponent(entry.sources[Number(format)].url.slice(2)));
    if (entry !== active || format !== formats.value) return;
    copy.textContent = 'Путь скопирован';
    byId('copy-status').textContent = 'Путь скопирован.';
  } catch {
    if (entry === active && format === formats.value) copy.textContent = 'Буфер обмена недоступен';
  }
});
animation.addEventListener('change', () => {
  applyAnimation();
  play.disabled = animation.value === '-1';
});
play.addEventListener('click', () => {
  paused = !paused;
  play.textContent = paused ? 'Играть' : 'Пауза';
});

if (view) {
  byId('zoom-in').addEventListener('click', () => view.zoom(.85));
  byId('zoom-out').addEventListener('click', () => view.zoom(1 / .85));
  byId('reset').addEventListener('click', view.reset);
  rotate.addEventListener('click', () => {
    autoRotate = !autoRotate;
    rotate.setAttribute('aria-pressed', String(autoRotate));
  });
  canvas.addEventListener('pointerdown', event => {
    if (pointer || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    view.orbit((pointer.x - event.clientX) * .012, (event.clientY - pointer.y) * .009);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (pointer?.id === event.pointerId) pointer = null;
  });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    view.zoom(Math.exp(Math.sign(event.deltaY) * .11));
  }, { passive: false });
  canvas.addEventListener('keydown', event => {
    const actions = {
      ArrowLeft: () => view.orbit(-.15, 0), ArrowRight: () => view.orbit(.15, 0),
      ArrowUp: () => view.orbit(0, .15), ArrowDown: () => view.orbit(0, -.15),
      Equal: () => view.zoom(.85), Minus: () => view.zoom(1 / .85),
      NumpadAdd: () => view.zoom(.85), NumpadSubtract: () => view.zoom(1 / .85),
      Home: view.reset
    };
    if (!Object.hasOwn(actions, event.code)) return;
    event.preventDefault();
    actions[event.code]();
  });
  new ResizeObserver(() => view.resize(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight))).observe(canvas);
  let visible = true;
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(stage);
  let lastTime = performance.now();
  function draw(now) {
    const delta = Math.min((now - lastTime) / 1000, .05);
    lastTime = now;
    if (visible) {
      if (autoRotate && !pointer) view.orbit(delta * .55, 0);
      if (!paused) mixer?.update(delta);
      view.render();
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

try {
  const response = await fetch(new URL('./kaykit-models-index.json', import.meta.url));
  if (!response.ok) throw new Error('Индекс недоступен');
  const index = await response.json();
  const named = new Map(namedModels.map(entry => [entry.path.toLowerCase(), entry]));
  const packLabels = new Map(namedModels.map(entry => [entry.path.split('/')[0], entry.pack]));
  entries = index.entries.map(([category, encoded]) => {
    const sources = encoded.map(([id, filename]) => {
      const path = index.directories[id] + '/' + filename;
      return { filename, path, url: collectionUrl(path) };
    });
    const main = sources[0], known = named.get(main.path.toLowerCase());
    const kind = known?.kind ?? category;
    const name = known?.name ?? modelName(main.filename);
    const folder = main.path.split('/')[0];
    const pack = packLabels.get(folder) ?? folder.replace(/^KayKit /, '').replace(/ \(?\d+\.\d+(?:\.\d+)?\)?$/, '');
    const terms = modelName(main.filename);
    const searchText = searchable([name, main.path, terms, pack, categories[kind], searchAliases(terms)].join(' '));
    return { ...main, sources, name, kind, pack, searchText };
  });
  const examples = ['Knight.glb', 'building_A.gltf', 'Tree_1_A_Color1.gltf', 'sword_A.gltf',
    'bench.gltf', 'car_hatchback.gltf', 'road_straight.gltf', 'OrcRaider.glb'];
  const featured = examples.map(filename => entries.find(entry => entry.filename === filename)).filter(Boolean);
  const local = projectModels.map(entry => ({
    ...entry, sources: [entry],
    searchText: searchable([entry.name, entry.path, entry.pack, categories[entry.kind], entry.terms].join(' '))
  }));
  entries = [...featured, ...local, ...entries.filter(entry => !featured.includes(entry))];
  const packNames = [...new Set(entries.map(entry => entry.pack))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  for (const pack of packNames) packs.add(new Option(pack, pack));
  if (new URLSearchParams(location.search).get('pack') === 'project') packs.value = projectPack;
  filter();
  const first = cardByEntry.keys().next().value;
  if (first) void selectModel(first);
} catch {
  message.textContent = 'Не удалось прочитать индекс моделей.';
}
