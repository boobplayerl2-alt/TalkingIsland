import { AnimationMixer } from 'three';
import { models } from './kaykit-catalog-data.js';
import { compatibleClips, createView, disposeModel, idleIndex, loadModel } from './kaykit-preview.js';

const byId = id => document.getElementById(id);
const canvas = byId('preview'), stage = byId('stage'), message = byId('stage-message');
const search = byId('search'), packs = byId('pack-filter'), cards = byId('cards');
const kinds = byId('kinds'), animation = byId('animation'), play = byId('play');
const source = byId('source-file'), copy = byId('copy-path'), rotate = byId('rotate');
const cardByEntry = new Map();
let active, current, mixer, clips = [], paused = false, autoRotate = false, pointer;
let selection = 0;
let view;
try {
  view = createView(canvas, true);
} catch {
  message.textContent = 'Для 3D-просмотра нужен браузер с WebGL.';
  stage.querySelectorAll('button').forEach(button => { button.disabled = true; });
}

for (const pack of new Set(models.map(model => model.pack))) {
  packs.add(new Option(pack, pack));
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
        loaded = await loadModel(models[Number(button.dataset.model)]);
        const available = await compatibleClips(loaded);
        const idle = available[idleIndex(available)];
        if (idle) {
          const pose = new AnimationMixer(loaded.model);
          pose.clipAction(idle).play();
          pose.setTime(.25);
        }
        thumbnailView.scene.add(loaded.group);
        thumbnailView.render();
        const img = document.createElement('img');
        img.className = 'thumb';
        img.alt = '';
        img.src = thumbnailCanvas.toDataURL('image/webp', .82);
        button.firstElementChild.replaceWith(img);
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

function makeCard(entry, index) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'card';
  button.dataset.model = index;
  button.dataset.kind = entry.kind;
  button.title = entry.filename;
  button.innerHTML = '<span class="thumb" aria-hidden="true"></span><span class="card-info"><span class="card-name"></span><span class="card-pack"></span></span>';
  button.querySelector('.card-name').textContent = entry.name;
  button.querySelector('.card-pack').textContent = entry.pack;
  button.addEventListener('click', () => {
    void selectModel(entry);
    if (matchMedia('(max-width: 740px)').matches) stage.scrollIntoView({ block: 'start' });
  });
  return button;
}

const searchable = text => text.toLowerCase().replaceAll('ё', 'е').replace(/[_-]/g, ' ');
const searchText = new Map(models.map(entry => [
  entry,
  searchable(`${entry.name} ${entry.path} ${entry.filename.replace(/([a-z])([A-Z])/g, '$1 $2')}`)
]));
let kind = '';
function filter() {
  const words = searchable(search.value).trim().split(/\s+/).filter(Boolean);
  const matches = models.filter(entry =>
    (!kind || entry.kind === kind) && (!packs.value || entry.pack === packs.value) &&
    words.every(word => searchText.get(entry).includes(word))
  );
  observer.disconnect();
  visibleCards.clear();
  const buttons = matches.map(entry => {
    const button = cardByEntry.get(entry);
    button.setAttribute('aria-pressed', String(entry === active));
    if (button.firstElementChild.tagName !== 'IMG') observer.observe(button);
    return button;
  });
  cards.replaceChildren(...buttons);
  cards.parentElement.scrollTop = 0;
  byId('empty').hidden = matches.length > 0;
  byId('count').textContent = `${matches.length} / ${models.length}`;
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
  cardByEntry.get(entry).setAttribute('aria-pressed', 'true');
  active = entry;
  const request = ++selection;
  byId('model-name').textContent = entry.name;
  byId('model-pack').textContent = entry.pack;
  source.href = entry.url;
  if (entry.filename.endsWith('.glb')) source.download = entry.filename;
  else source.removeAttribute('download');
  source.title = source.hasAttribute('download') ? 'Скачать оригинальный GLB' : 'Открыть файл GLTF';
  source.textContent = entry.filename;
  copy.hidden = false;
  byId('copy-status').textContent = '';
  copy.textContent = 'Копировать путь';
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
    view.reset();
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
      ...clips.map((clip, index) => new Option(clip.name.replace(/_/g, ' '), index))
    );
    const idle = idleIndex(clips);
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
    message.textContent = 'Файл модели недоступен. Проверьте папку The Complete KayKit Collection v8 рядом с игрой.';
    resetAnimation('Модель недоступна');
  }
}

search.addEventListener('input', filter);
packs.addEventListener('change', filter);
kinds.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  kinds.querySelector('[aria-pressed=true]').setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-pressed', 'true');
  kind = button.value;
  filter();
});
copy.addEventListener('click', async () => {
  const entry = active;
  try {
    await navigator.clipboard.writeText(decodeURIComponent(entry.url.slice(2)));
    if (entry !== active) return;
    copy.textContent = 'Путь скопирован';
    byId('copy-status').textContent = 'Путь скопирован.';
  } catch {
    if (entry === active) copy.textContent = 'Буфер обмена недоступен';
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

models.forEach((entry, index) => cardByEntry.set(entry, makeCard(entry, index)));
void selectModel(models[0]);
filter();
