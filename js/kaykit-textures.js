import { collection, collectionUrl } from './kaykit-catalog-data.js';

const byId = id => document.getElementById(id);
const cards = byId('texture-cards'), kinds = byId('texture-kinds');
const search = byId('texture-search'), packs = byId('texture-pack-filter');
const viewport = byId('texture-scroll'), display = byId('texture-image');
const files = byId('texture-files'), message = byId('texture-message');
const download = byId('texture-download'), copy = byId('texture-copy');
const controls = [...document.querySelectorAll('.texture-controls button')];
const categories = new Map([
  ['', 'Все'],
  ['characters', 'Персонажи'],
  ['world', 'Окружение'],
  ['items', 'Предметы'],
  ['cards', 'Игральные карты'],
  ['board', 'Настольные игры']
]);
const normalize = text => text.toLowerCase().replaceAll('ё', 'е').replace(/[_-]/g, ' ');
const basename = path => path.split('/').at(-1);
let entries = [], active, category = '', picture, loadedUrl, request, zoom = null;
const buttons = new Map();

function sourceInfo(source) {
  const [path, name, offset, length] = Array.isArray(source) ? source : [source, basename(source)];
  return { path, name, offset, length };
}

async function imageUrl(source, signal) {
  if (source.offset === undefined) return collectionUrl(source.path);
  const response = await fetch(collectionUrl(source.path), {
    headers: { Range: `bytes=${source.offset}-${source.offset + source.length - 1}` },
    signal
  });
  if (!response.ok) throw new Error('Файл недоступен');
  const data = await response.arrayBuffer();
  const bytes = response.status === 206 ? data : data.slice(source.offset, source.offset + source.length);
  const type = /\.jpe?g$/i.test(source.name) ? 'image/jpeg' : 'image/png';
  return URL.createObjectURL(new Blob([bytes], { type }));
}

function setZoom(next) {
  zoom = next;
  if (!picture) return;
  const fit = Math.max(.001, Math.min(
    (viewport.clientWidth - 96) / picture.naturalWidth,
    (viewport.clientHeight - 96) / picture.naturalHeight
  ));
  const scale = zoom ?? fit;
  picture.style.width = `${Math.max(1, picture.naturalWidth * scale)}px`;
  picture.style.height = `${Math.max(1, picture.naturalHeight * scale)}px`;
  picture.toggleAttribute('data-magnified', scale > 1);
  viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
  viewport.scrollTop = (viewport.scrollHeight - viewport.clientHeight) / 2;
  const percentage = `${Math.round(scale * 100)} %`;
  const width = picture.naturalWidth, height = picture.naturalHeight;
  byId('texture-resolution').textContent = `${width} × ${height} px · ${percentage}`;
}

function stepZoom(factor) {
  if (!picture) return;
  const current = Number.parseFloat(picture.style.width) / picture.naturalWidth;
  const next = current * factor;
  setZoom(factor > 1 ? Math.min(next, Math.max(current, 16)) : Math.max(next, Math.min(current, .01)));
}

async function selectSource() {
  request?.abort();
  const pending = new AbortController();
  request = pending;
  if (loadedUrl?.startsWith('blob:')) URL.revokeObjectURL(loadedUrl);
  loadedUrl = picture = null;
  display.replaceChildren();
  byId('texture-resolution').textContent = '';
  message.hidden = false;
  message.textContent = 'Загружаем текстуру…';
  download.hidden = true;
  copy.textContent = 'Копировать путь';
  byId('texture-copy-status').textContent = '';
  controls.forEach(button => { button.disabled = true; });
  const source = active.sources[Number(files.value)];
  let url;
  try {
    url = await imageUrl(source, pending.signal);
    if (pending.signal.aborted) return;
    const image = new Image();
    image.alt = source.name;
    const cancelImage = () => image.removeAttribute('src');
    pending.signal.addEventListener('abort', cancelImage, { once: true });
    image.src = url;
    try { await image.decode(); }
    finally { pending.signal.removeEventListener('abort', cancelImage); }
    if (pending.signal.aborted) return;
    picture = image;
    loadedUrl = url;
    display.replaceChildren(image);
    setZoom(null);
    message.hidden = true;
    controls.forEach(button => { button.disabled = false; });
    download.href = url;
    download.download = source.name;
    download.hidden = false;
  } catch {
    if (!pending.signal.aborted) {
      message.textContent = 'Текстура недоступна. Проверьте папку The Complete KayKit Collection v8.';
    }
  } finally {
    if (url?.startsWith('blob:') && url !== loadedUrl) URL.revokeObjectURL(url);
  }
}

function selectTexture(entry) {
  buttons.get(active)?.setAttribute('aria-pressed', 'false');
  active = entry;
  buttons.get(entry)?.setAttribute('aria-pressed', 'true');
  byId('texture-pack').textContent = entry.pack;
  byId('texture-name').textContent = entry.main.name;
  files.replaceChildren(...entry.sources.map((source, index) => {
    const relative = source.path.split('/').slice(1).join('/');
    const label = source.offset === undefined ? relative : `${relative} · ${source.name}`;
    return new Option(label, index);
  }));
  files.disabled = entry.sources.length < 2;
  copy.disabled = false;
  void selectSource();
}

function makeCard(entry) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'card texture-card';
  button.title = entry.main.path;
  button.innerHTML = '<span class="checker"><img class="thumb" loading="lazy" decoding="async" alt=""></span><span class="card-info"><span class="card-name"></span><span class="card-pack"></span></span>';
  const image = button.querySelector('img');
  if (entry.main.offset === undefined) image.src = collectionUrl(entry.main.path);
  else embeddedThumbs.observe(image);
  image.addEventListener('error', () => { image.hidden = true; button.firstElementChild.classList.add('missing-thumb'); });
  button.querySelector('.card-name').textContent = entry.main.name;
  button.querySelector('.card-pack').textContent = entry.detail;
  button.addEventListener('click', () => {
    selectTexture(entry);
    if (matchMedia('(max-width: 740px)').matches) viewport.parentElement.scrollIntoView({ block: 'start' });
  });
  return button;
}

const embeddedThumbs = new IntersectionObserver(records => {
  for (const { target, isIntersecting } of records) {
    if (!isIntersecting) continue;
    embeddedThumbs.unobserve(target);
    const button = target.closest('button');
    const entry = entries[Number(button.dataset.entry)];
    void imageUrl(entry.main).then(url => {
      const release = () => URL.revokeObjectURL(url);
      target.addEventListener('load', release, { once: true });
      target.addEventListener('error', release, { once: true });
      target.src = url;
    }).catch(() => { target.hidden = true; button.firstElementChild.classList.add('missing-thumb'); });
  }
});

function filter() {
  const words = normalize(search.value).trim().split(/\s+/).filter(Boolean);
  const matches = entries.filter(entry =>
    (!category || entry.kind === category) && (!packs.value || entry.pack === packs.value)
    && words.every(word => entry.searchText.includes(word))
  );
  cards.replaceChildren(...matches.map(entry => {
    const button = buttons.get(entry);
    button.setAttribute('aria-pressed', String(entry === active));
    return button;
  }));
  cards.parentElement.scrollTop = 0;
  byId('texture-count').textContent = `${matches.length} / ${entries.length}`;
  byId('texture-empty').hidden = matches.length > 0;
}

for (const [value, label] of categories) {
  const button = document.createElement('button');
  button.type = 'button';
  button.value = value;
  button.textContent = label;
  button.setAttribute('aria-pressed', String(!value));
  kinds.append(button);
}
kinds.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  kinds.querySelector('[aria-pressed=true]').setAttribute('aria-pressed', 'false');
  category = button.value;
  button.setAttribute('aria-pressed', 'true');
  filter();
});
search.addEventListener('input', filter);
packs.addEventListener('change', filter);
files.addEventListener('change', selectSource);
byId('texture-fit').addEventListener('click', () => setZoom(null));
byId('texture-native').addEventListener('click', () => setZoom(1));
byId('texture-in').addEventListener('click', () => stepZoom(1.25));
byId('texture-out').addEventListener('click', () => stepZoom(.8));
new ResizeObserver(() => { if (zoom === null) setZoom(null); }).observe(viewport);
copy.addEventListener('click', async () => {
  const source = active.sources[Number(files.value)];
  const currentRequest = request;
  let status;
  try {
    await navigator.clipboard.writeText(`${collection}/${source.path}`);
    status = 'Путь скопирован';
  } catch {
    status = 'Буфер обмена недоступен';
  }
  if (currentRequest !== request) return;
  copy.textContent = status;
  byId('texture-copy-status').textContent = status;
});

try {
  const response = await fetch(new URL('./kaykit-textures-index.json', import.meta.url));
  if (!response.ok) throw new Error('Индекс недоступен');
  const index = await response.json();
  entries = index.map(([kind, paths]) => {
    const sources = paths.map(sourceInfo);
    const main = sources[0];
    const [folder, subfolder] = main.path.split('/');
    const pack = folder.replace(/^KayKit /, '').replace(/ \(?\d+\.\d+(?:\.\d+)?\)?$/, '');
    const detail = main.path.includes('/PlayingCards/FourColoured/') ? 'Четыре цвета'
      : main.path.includes('/PlayingCards/Standard52/') ? 'Стандартная колода'
      : /^\d+ - /.test(subfolder) ? subfolder.split(' - ').at(-1) : pack;
    const searchText = normalize([pack, detail, categories.get(kind),
      ...sources.flatMap(source => [source.name, source.path])].join(' '));
    return { kind, sources, main, pack, detail, searchText };
  });
  for (const pack of new Set(entries.map(entry => entry.pack))) packs.add(new Option(pack, pack));
  entries.forEach((entry, index) => {
    const button = makeCard(entry);
    button.dataset.entry = index;
    buttons.set(entry, button);
  });
  const initial = entries[0];
  if (initial) selectTexture(initial);
  else message.textContent = 'В индексе нет текстур.';
  filter();
} catch {
  message.textContent = 'Индекс текстур недоступен.';
}
