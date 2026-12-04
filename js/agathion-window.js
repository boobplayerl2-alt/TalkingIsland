// Окно коллекции. 3D-сцена создаётся только при первом открытии.
import { Actor } from './assets.js';
import { art } from './icons.js';
import { createView } from './kaykit-preview.js';
import { AGATHION_MAX, FORMS, FRUITS, MINE_CORE_KILLS, inheritedTraits } from './agathion-data.js';

const bonuses = traits => Object.entries(FRUITS).filter(([key]) => traits[key])
  .map(([key, info]) => `<div class="ag-line"><span>${info.label}</span><b>+${traits[key] * info.unit}</b></div>`).join('');
const ranks = rank => Array.from({ length: AGATHION_MAX }, (_, i) =>
  `<span class="tier-mini${i < rank ? ' done' : ''}">${i + 1}</span>`).join('');
const meter = (name, value, style = '') => `<div class="ag-line"><span>${name}</span><b>${value} / 100</b></div>
  <div class="sh-bar ${style}" role="meter" aria-label="${name}" aria-valuenow="${value}" aria-valuemin="0" aria-valuemax="100"><i style="width:${value}%"></i></div>`;
const TABS = { overview: 'Обзор', growth: 'Развитие', ritual: 'Ритуал' };
const particles = Array.from({ length: 14 }, (_, i) =>
  `<i style="--x:${15 + i * 31 % 72}%;--y:${36 + i * 21 % 43}%;--d:-${i * .24}s"></i>`).join('');

export function agathionWindow(W, api) {
  const { state } = api;
  const win = document.createElement('section');
  win.id = 'agathionwin'; win.className = 'win hidden'; win.setAttribute('aria-label', 'Агатионы');
  win.innerHTML = `<header><h3>Агатионы</h3><button class="x" type="button" aria-label="Закрыть">${art('close', 'flat')}</button></header>
    <nav class="tabs ag-tabs" role="tablist" aria-label="Агатионы">${Object.entries(TABS).map(([id, name]) =>
      `<button id="ag-tab-${id}" type="button" role="tab" data-tab="${id}" aria-controls="ag-details">${name}</button>`).join('')}</nav>
    <div class="ag-layout">
      <aside class="ag-roster"><h5>Мои агатионы</h5><div class="ag-pets"></div></aside>
      <section class="ag-stage"><div class="ag-title"></div><canvas aria-label="3D-модель агатиона"></canvas><div class="ag-orbit"></div><div class="ag-fx" aria-hidden="true">${particles}</div>
        <div class="ag-stage-foot"><span>Перетащите, чтобы повернуть</span><button class="btn" type="button" data-do="effects"></button></div>
      </section>
      <section id="ag-details" class="ag-details" role="tabpanel"></section>
    </div><div class="ag-status" role="status"></div>`;
  document.getElementById('game').append(win);
  const menu = document.getElementById('menu');
  menu.insertAdjacentHTML('beforeend', `<button type="button" data-agathions>${art('herb', 'flat')}Агатионы <kbd>U</kbd></button>`);
  menu.querySelector('[data-agathions]').onclick = () => W.ui.toggleWin('agathions');
  const find = selector => win.querySelector(selector);
  const cv = find('canvas'), stage = find('.ag-stage'), details = find('.ag-details'), list = find('.ag-pets'), status = find('.ag-status');
  const effectButton = find('[data-do=effects]');
  let tab = 'overview', selected = state.active, fruit = 'hp', core = 'spark', signature, listSignature, titleSignature;
  let view, preview, form, raf = 0, last = 0, materialRoot, drag;
  const actors = new Map();

  function draw(now) {
    if (win.classList.contains('hidden') || !preview) { raf = 0; last = 0; return; }
    if (materialRoot !== preview.model && preview.model) {
      preview.model.traverse(object => {
        if (!object.isMesh) return;
        object.material.defines = { ...object.material.defines, NO_TERRAIN: 1 };
        object.material.needsUpdate = true;
      });
      materialRoot = preview.model;
    }
    preview.update(last ? Math.min(.05, (now - last) / 1000) : 0);
    last = now;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (w && h) { if (cv.width !== w || cv.height !== h) view.resize(w, h); view.render(); }
    raf = requestAnimationFrame(draw);
  }

  function show(next) {
    if (!next) return;
    try { view ??= createView(cv); } catch { cv.hidden = true; return; }
    if (next !== form) {
      preview?.root.removeFromParent();
      if (!actors.has(next)) actors.set(next, new Actor('agathion_' + next));
      form = next;
      preview = actors.get(form);
      preview.root.scale.setScalar(1.48);
      view.scene.add(preview.root);
      view.frame({ flat: false, focusY: .8 });
    }
    cv.hidden = false;
    if (!raf) raf = requestAnimationFrame(draw);
  }

  function overview(id, pet) {
    const info = FORMS[pet.form], equipped = state.active === id, reason = api.castReason(id);
    return `<div class="ag-section"><h5>Развитие</h5>${meter(pet.rank === AGATHION_MAX ? 'Достигнут максимальный ранг' : 'Рост до нового ранга', pet.rank === AGATHION_MAX ? 100 : pet.growth)}
      ${meter('Выносливость', pet.energy, 'ag-energy')}<div class="ag-ranks">${ranks(pet.rank)}</div></div>
      <div class="ag-section"><h5>Когда призван</h5>${bonuses(pet.traits) || '<p class="muted">Первый бонус появится на следующем ранге.</p>'}
        <div class="ag-buttons"><button class="btn" type="button" data-do="summon">${equipped ? 'Отозвать' : 'Призвать'}</button>
        <button class="btn" type="button" data-do="feed" ${pet.energy >= 100 || !(W.P.mats.herb > 0) ? 'disabled' : ''} title="Одна трава восстанавливает 30 выносливости">Покормить</button></div></div>
      <div class="ag-skill"><h5>${art(info.icon)}${info.fusion}</h5><p>${info.description}</p>
        <small>${reason || `${info.cost} выносливости · клавиша V`}</small>
        <button class="btn gold" type="button" data-do="fusion" ${reason ? 'disabled' : ''}>Слияние</button></div>`;
  }

  function growth(pet) {
    const herbs = api.fruitCost(), ready = pet.rank < AGATHION_MAX && pet.growth >= 100 && (W.P.mats.herb || 0) >= herbs;
    return `<h5>Плоды роста</h5><div class="ag-options">${Object.entries(FRUITS).map(([id, info]) =>
      `<button type="button" class="srow ${id === fruit ? 'on' : ''}" aria-pressed="${id === fruit}" data-fruit="${id}">${info.name}<small>${info.bonus}</small></button>`).join('')}</div>
      <div class="ag-section">${meter('Рост', pet.rank === AGATHION_MAX ? 100 : pet.growth)}
        <div class="ag-line"><span>${pet.rank === AGATHION_MAX ? 'Максимальный ранг' : 'Следующий ранг'}</span><b>${Math.min(AGATHION_MAX, pet.rank + 1)}</b></div>
        <div class="ag-line"><span>Стоимость</span><b>${herbs ? 'Две травы' : `Один плод · запас ${state.fruit}`}</b></div>
      </div><button class="btn gold" type="button" data-do="growth" ${ready ? '' : 'disabled'}>Дать плод</button>`;
  }

  function ritual() {
    const first = state.pets.first, second = state.pets.second, info = FORMS[core], reason = api.ritualReason(core);
    return `<h5>Ритуал второго поколения</h5><p>Две феи первого поколения передадут бонусы потомку и останутся в коллекции.</p>
      <div class="ag-options">${Object.entries(FORMS).map(([id, item]) =>
        `<button type="button" class="srow ${id === core ? 'on' : ''}" aria-pressed="${id === core}" data-core="${id}">${item.name}<small>${item.fusion}</small></button>`).join('')}</div>
      <div class="ag-section"><div class="ag-line"><span>Ранги родителей</span><b>${first?.rank ?? '—'} / ${second?.rank ?? '—'} (нужно 3 / 3)</b></div>
        <div class="ag-line"><span>Ядра</span><b>${state.cores}</b></div>
        <div class="ag-line"><span>Результат</span><b>${info.name} · II поколение</b></div>
        ${first?.rank >= 3 && second?.rank >= 3 ? bonuses(inheritedTraits(first, second)) : ''}
      </div><p class="muted">${reason || info.description}</p>
      <button class="btn gold" type="button" data-do="ritual" ${reason ? 'disabled' : ''}>Провести ритуал</button>`;
  }

  function render() {
    selected = selected && state.pets[selected] ? selected : state.active ?? Object.keys(state.pets)[0];
    const pet = state.pets[selected], nextForm = tab === 'ritual' && pet ? core : pet?.form;
    const catalogKey = JSON.stringify([selected, state.active, Object.entries(state.pets).map(([id, entry]) => [id, entry.rank])]);
    if (catalogKey !== listSignature) {
      listSignature = catalogKey;
      list.innerHTML = Object.entries(state.pets).map(([id, entry]) => {
        const info = FORMS[entry.form];
        return `<button type="button" data-pet="${id}" aria-pressed="${id === selected}" class="srow ${id === selected ? 'on' : ''}">
          <span class="ag-ico">${art(info.icon)}</span><span><b>${info.name}${entry.generation === 2 ? ' II' : ''}</b><small>Ранг ${entry.rank}${state.active === id ? ' · призван' : ''}</small></span></button>`;
      }).join('');
    }
    for (const button of win.querySelectorAll('[data-tab]')) {
      const on = button.dataset.tab === tab;
      button.classList.toggle('on', on);
      button.setAttribute('aria-selected', String(on));
      button.tabIndex = on ? 0 : -1;
    }
    details.setAttribute('aria-labelledby', 'ag-tab-' + tab);
    stage.hidden = !pet;
    stage.dataset.effects = String(state.effects !== false);
    stage.dataset.form = nextForm ?? '';
    effectButton.textContent = state.effects === false ? 'Эффекты выкл.' : 'Эффекты вкл.';
    effectButton.setAttribute('aria-pressed', String(state.effects !== false));
    const modelKey = `${tab}:${nextForm}:${pet?.rank}:${pet?.generation}`;
    if (pet && modelKey !== titleSignature) {
      titleSignature = modelKey;
      const info = FORMS[nextForm];
      stage.style.setProperty('--ag-color', '#' + info.color.toString(16).padStart(6, '0'));
      find('.ag-title').innerHTML = `<small>${info.element}</small><h3>${info.name}</h3>
        <span>${tab === 'ritual' ? 'II поколение · результат ритуала' : `Ранг ${pet.rank} · ${pet.generation === 2 ? 'II' : 'I'} поколение`}</span>`;
    }
    if (pet) show(nextForm);
    const key = JSON.stringify([tab, selected, pet, fruit, core, catalogKey, state.cores, state.fruit, state.mineKills, W.P.mats.herb, api.cooldown(), W.inCity(W.P.pos), W.P.dead]);
    if (key === signature) return;
    signature = key;
    const focused = document.activeElement?.dataset;
    details.innerHTML = !pet ? '<h5>Первый агатион</h5><p>Завершите конное поручение Причала Ветров. За доставку донесения на Южную заставу вы получите Искру.</p>'
      : tab === 'growth' ? growth(pet) : tab === 'ritual' ? ritual() : overview(selected, pet);
    if (focused && (focused.do || focused.fruit || focused.core)) {
      const attr = focused.do ? 'do' : focused.fruit ? 'fruit' : 'core';
      details.querySelector(`[data-${attr}="${focused[attr]}"]`)?.focus({ preventScroll: true });
    }
    if (!status.textContent && pet && !state.pets.second) status.textContent = 'Второе яйцо можно найти в Старых выработках.';
    else if (!status.textContent && pet && state.mineKills < 3 * MINE_CORE_KILLS) status.textContent = 'Ядра хранятся у врагов Старых выработок.';
  }

  win.addEventListener('keydown', event => {
    const from = event.target.closest('[data-tab]');
    if (!from || !['ArrowLeft', 'ArrowRight'].includes(event.code)) return;
    event.preventDefault();
    const tabs = Object.keys(TABS), offset = event.code === 'ArrowRight' ? 1 : -1;
    tab = tabs[(tabs.indexOf(from.dataset.tab) + offset + tabs.length) % tabs.length];
    render();
    find(`[data-tab="${tab}"]`).focus();
  });
  win.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.classList.contains('x')) { W.ui.closeWin('agathions'); return; }
    if (button.dataset.tab) tab = button.dataset.tab;
    else if (button.dataset.pet) selected = button.dataset.pet;
    else if (button.dataset.fruit) fruit = button.dataset.fruit;
    else if (button.dataset.core) core = button.dataset.core;
    else {
      const action = button.dataset.do;
      if (action === 'effects') api.toggleEffects();
      if (action === 'summon') api.summon(state.active === selected ? null : selected);
      if (action === 'feed') status.textContent = api.feed(selected);
      if (action === 'growth') status.textContent = api.feedFruit(selected, fruit);
      if (action === 'fusion') status.textContent = api.cast() || 'Слияние активно.';
      if (action === 'ritual') {
        const reason = api.ritual(core);
        status.textContent = reason || `Получен агатион «${FORMS[core].name}» второго поколения.`;
        if (!reason) { selected = core; tab = 'overview'; }
      }
    }
    render();
  });
  cv.addEventListener('pointerdown', event => { drag = [event.clientX, event.clientY]; cv.setPointerCapture(event.pointerId); });
  cv.addEventListener('pointermove', event => {
    if (!drag) return;
    view.orbit((drag[0] - event.clientX) * .013, (event.clientY - drag[1]) * .009);
    drag = [event.clientX, event.clientY];
  });
  cv.addEventListener('lostpointercapture', () => { drag = null; });
  return { render, onClose() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; } };
}
