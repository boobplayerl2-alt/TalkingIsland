// ============================================================================
//  ИНТЕРФЕЙС. Боевой экран: герой и задания слева, компас и зелья справа,
//  12 быстрых слотов снизу по центру, добыча и чат слева снизу.
//  Окна: рюкзак (I), персонаж (P), умения (K), карта (M), журнал (J).
// ============================================================================
import { FORGE, forgeChance, forgeLines, rankOf, ladderOf, nextRank, reforgeCost, elementOf } from './forge.js';
import { STABLE } from './mount.js';
import { CONFIG, ENEMY_TYPES, SKILLS, ITEMS, SHOP, MATS, QUESTS, BOARD_QUESTS, ZONES, ROADS, LAIRS, CAMP, BOSSES, SLOT_NAMES, MAX_LEVEL, PROF_LEVELS, profGate, SHOP_MAIN, CITY_SPOTS, EQUIP_SLOTS, QUALITY, CLASSES, BROOK, PONDS, HAMLETS, STORY, CRAFTS, craftNeed,
  xpToNext, zoneAt, onIsland, STEADS, CAMPSITES, CIRCUS } from './data.js';
import { MAP_VIEW } from './world.js';
import { groundH } from './terrain.js';
import { DNG as DNG0 } from './dungeon.js';
import { castleMini, castleBannerAction } from './castle.js';
import { art, itemArt, skillArt, paintIcon } from './icons.js';
import { makeIslandMap } from './island-map.js';
import { setHint } from './sets.js';
import { drawCityNpcMarkers } from './city-npc-map.js';
import { skillCost, paysHp } from './talents.js';
import { modLines } from './affixes.js';

const $ = (id) => document.getElementById(id);
const pct = (v, max) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rewardText = (r) => [r.coins && `${r.coins} монет`, r.xp && `${r.xp} опыта`, r.sp && `${r.sp} SP`, r.horse && 'лошадь', r.skill && (r.skill === 'class' ? 'пятое умение класса' : `приём «${SKILLS[r.skill].name}»`)].filter(Boolean).join(' · ');

const P_item = (ui, it) => ui.g.P.bag.find((x) => x.uid === it.uid) ?? it;      // подобранная вещь уже лежит в рюкзаке
const rarity = (it) => (ITEMS[it.base].price === 0 && it.level > 1 ? QUALITY[3] : QUALITY[it.q || 0]).slice(0, 2);       // именные вещи боссов всегда эпические
const wornSlot = (P, it) => (it.slot === 'ring' ? (P.equip.ring1 && !P.equip.ring2 ? 'ring2' : 'ring1') : it.slot);
const BAR_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
const WINS = { inv: 'inv', char: 'char', skills: 'skillwin', map: 'bigmap', quests: 'questlog', help: 'help', talents: 'talentwin', stash: 'stashwin', agathions: 'agathionwin' };
const CENTER = ['char', 'skills', 'map', 'quests', 'help', 'talents', 'agathions'];       // окна по центру экрана: открыто только одно
const INV_TABS = [['all', 'Все'], ['gear', 'Снаряжение'], ['use', 'Расходники'], ['mat', 'Материалы']];
const MENU_ICONS = { inv: 'bag', skills: 'skills', map: 'map', quests: 'journal', help: 'help' };
const SERVICE_ICONS = { commander: 'quest', alchemist: 'hp', armorer: 'gear', smith: 'smith', mentor: 'skills', cartographer: 'cartographer', dungeon: 'boss-bonelord', castle_npc: 'gate', captain: 'teleport', master: 'quality' };
const MAP_PLACES = [['board', CITY_SPOTS.board.x, CITY_SPOTS.board.z], ['camp', STABLE.x, STABLE.z]];
const legend = [['hero', 'Герой'], ['gate', 'Ворота'], ['fire', 'Костёр'], ['teleport', 'Портал'], ['home', 'Хутор'], ['lake', 'Озеро'],
  ['camp', 'Конюшня'], ['quest', 'Цель'], ['ready', 'Сдача задания'], ['bossquest', 'Логово босса']];
const INTERACTIONS = {
  npc: { height: 2.85, name: (o) => o.def.name, action: () => 'Говорить', icon: (o) => SERVICE_ICONS[o.def.role] ?? 'talk' },
  fire: { height: 1.45, name: (o) => o.fire.name, action: () => 'Отдохнуть', icon: () => 'fire' },
  board: { height: 3.1, name: () => 'Доска поручений', action: () => 'Открыть', icon: () => 'board' },
  node: { height: 1.65, name: (o) => CRAFTS[o.node.type].node, action: (o) => o.label, icon: (o) => CRAFTS[o.node.type].mat },
  portal: { height: 3.4, name: () => 'Выход из чертогов', action: () => 'Вернуться в город', icon: () => 'teleport' },
  castle_npc: { height: 2.9, name: () => 'Комендант Ратмир', action: () => 'Подземелья: защита замка', icon: () => 'gate' },
  castle_exit: { height: 3.2, name: () => 'Выход в город', action: () => 'Покинуть замок', icon: () => 'teleport' },
  castle_banner: { height: 9.5, name: () => 'Замок гарнизона', action: castleBannerAction, icon: () => 'quest' },
  breakable: { height: 1.6, name: (o) => o.label, action: () => 'Разбить', icon: () => 'attack' },
  chapter: { height: 3.2, name: (o) => o.label, action: (o) => o.action, icon: () => 'fire' },
  stash: { height: 1.9, name: () => 'Общий сундук', action: () => 'Открыть', icon: () => 'bag' },
  stable: { height: 2.8, name: () => 'Конюшня', action: (o) => (o.mounted ? 'Спешиться' : o.owned ? 'Сесть верхом' : 'Взять коня для поручения'), icon: () => 'camp' },
  tport: { height: 4.6, name: (o) => o.portal.name, action: (o) => o.portal.open ? 'Телепорт' : `Открыть за ${o.portal.price} монет`, icon: () => 'teleport' },
};

export class UI {
  constructor(game) {
    this.g = game;
    this.stack = [];              // открытые окна, верхнее последним: Esc закрывает его
    this.dialog = null;
    this.sel = null; this.invTab = 'all'; this.csel = 'weapon'; this.ssel = 'cleave';
    this.slots = []; this.tick = 0; this.buffKey = ''; this.tipEl = null; this.tipFn = null;
    this.rescale();
    window.addEventListener('resize', () => this.rescale());
    this.buildBar();
    this.renderBar();
    $('pf-name').textContent = game.P.name;
    $('portrait-fallback').outerHTML = art('portrait-' + game.P.clsId, 'portrait-fallback');
    $('objective-marker').innerHTML = art('quest', 'flat');
    $('map-legend').innerHTML = legend.map(([id, name]) => `<span>${art(id, 'flat')}${name}</span>`).join('');
    const map = $('mapcanvas');
    const pointAt = (ev) => {
      const rect = map.getBoundingClientRect();
      this.mapPointer = [
        (ev.clientX - rect.left - map.clientLeft) * map.width / map.clientWidth,
        (ev.clientY - rect.top - map.clientTop) * map.height / map.clientHeight,
      ];
      this.updateMapTip();
    };
    map.addEventListener('pointermove', (ev) => { if (ev.pointerType !== 'touch') pointAt(ev); });
    map.addEventListener('pointerup', (ev) => { if (ev.pointerType === 'touch') pointAt(ev); });
    map.addEventListener('pointerleave', (ev) => { if (ev.pointerType !== 'touch') this.clearMapTip(); });
    for (const [id, key] of Object.entries({ 'btn-bag': 'bag', 'btn-menu': 'menu', 'btn-tp': 'teleport', quality: 'quality' })) {
      $(id).insertAdjacentHTML(id === 'quality' ? 'beforeend' : 'afterbegin', art(key, 'flat'));
    }
    $('coins').insertAdjacentHTML('beforebegin', art('coins', 'flat'));
    $('reset').insertAdjacentHTML('beforeend', art('reset', 'flat'));
    $('to-lobby').insertAdjacentHTML('afterbegin', art('class-' + game.P.clsId, 'flat'));
    $('btn-bag').addEventListener('click', () => this.toggleWin('inv'));
    $('btn-menu').addEventListener('click', () => { $('tpmenu').classList.add('hidden'); $('menu').classList.toggle('hidden'); });
    $('btn-tp').addEventListener('click', () => { $('menu').classList.add('hidden'); $('tpmenu').classList.toggle('hidden'); });
    for (const b of document.querySelectorAll('#tpmenu [data-tp]')) {
      b.insertAdjacentHTML('afterbegin', art(b.dataset.tp, 'flat'));
      b.addEventListener('click', () => { $('tpmenu').classList.add('hidden'); game.actions.teleport(b.dataset.tp); });
    }
    $('mm').addEventListener('click', () => this.toggleWin('map'));
    const mini = $('minimap');
    mini.addEventListener('pointermove', (ev) => {
      const rect = mini.getBoundingClientRect();
      this.miniPointer = [(ev.clientX - rect.left) * mini.width / rect.width, (ev.clientY - rect.top) * mini.height / rect.height];
      this.updateMiniTitle();
    });
    mini.addEventListener('pointerleave', () => { this.miniPointer = null; this.updateMiniTitle(); });
    for (const b of document.querySelectorAll('#menu [data-win]')) {
      b.insertAdjacentHTML('afterbegin', art(b.dataset.win === 'char' ? 'class-' + game.P.clsId : MENU_ICONS[b.dataset.win], 'flat'));
      b.addEventListener('click', () => { $('menu').classList.add('hidden'); this.toggleWin(b.dataset.win); });
    }
    for (const b of document.querySelectorAll('[data-close]')) {
      b.innerHTML = art('close', 'flat');
      b.addEventListener('click', () => this.closeWin(b.dataset.close));
    }
    $('reset').addEventListener('click', () => {
      const r = $('reset');
      if (r.dataset.armed) game.actions.reset();
      else { r.dataset.armed = '1'; r.firstChild.textContent = 'Нажмите ещё раз: стереть героя'; }
    });
    $('inv-tabs').innerHTML = INV_TABS.map(([id, t]) => `<button type="button" data-tab="${id}">${art(id === 'mat' ? 'materials' : id, 'flat')}${t}</button>`).join('');
    for (const b of $('inv-tabs').children) b.addEventListener('click', () => { this.invTab = b.dataset.tab; this.renderInv(); });
    // чат
    $('chatform').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const t = $('chatinput').value.trim();
      if (t) this.log(`<span class="who">${esc(game.P.name)}:</span> ${esc(t)}`);
      $('chatinput').value = '';
      this.closeChat();
    });
    $('chatinput').addEventListener('keydown', (ev) => { if (ev.code === 'Escape') { ev.stopPropagation(); this.closeChat(); } });
    $('chatinput').addEventListener('blur', () => this.closeChat());
  }

  // Масштаб HUD: за основу взят экран 1920×1080, на меньших всё уменьшается пропорционально
  rescale() {
    const s = Math.max(0.7, Math.min(1.3, Math.min(window.innerWidth / 1920, window.innerHeight / 880)));
    document.documentElement.style.setProperty('--s', s.toFixed(3));
  }

  // ----- общая подсказка --------------------------------------------------------
  tip(node, fn) {
    node.addEventListener('pointerenter', () => { this.tipEl = node; this.tipFn = fn; this.showTip(); });
    node.addEventListener('pointerleave', () => { if (this.tipEl === node) this.hideTip(); });
  }
  hideTip() { this.tipEl = null; this.tipFn = null; $('tip').classList.add('hidden'); }
  showTip() {
    const t = $('tip');
    if (!this.tipEl || !this.tipEl.isConnected) return this.hideTip();
    const html = this.tipFn();
    if (!html) { t.classList.add('hidden'); return; }
    if (t.dataset.html !== html) { t.innerHTML = html; t.dataset.html = html; }
    t.classList.remove('hidden');
    const r = this.tipEl.getBoundingClientRect(), g = $('game').getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
    let x = r.left + r.width / 2 - w / 2 - g.left, y = r.top - h - 8 - g.top;
    if (y < 4) y = r.bottom + 8 - g.top;
    x = Math.max(4, Math.min(g.width - w - 4, x));
    t.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  // ----- быстрые слоты -------------------------------------------------------------
  buildBar() {
    const { actions } = this.g, pc = CONFIG.potion;
    const make = (parent, d) => {
      const b = el('button', 'slot');
      b.type = 'button';
      b.innerHTML = `<span class="ico"></span><span class="cd"></span><span class="cdn"></span><span class="key${(d.key ?? '').length > 2 ? ' w' : ''}">${d.key ?? ''}</span><span class="cnt"></span>`;
      const sl = { ...d, el: b, ico: b.firstChild, cd: b.querySelector('.cd'), cdn: b.querySelector('.cdn'), cnt: b.querySelector('.cnt'), shown: undefined };
      // щелчок по слоту и его клавиша вызывают одно и то же действие
      b.addEventListener('click', (e) => { d.run?.(); e.currentTarget.blur(); });
      this.tip(b, () => this.slotTip(sl));
      parent.appendChild(b);
      this.slots.push(sl);
      return sl;
    };
    make($('quick'), { kind: 'hp', key: 'Z', total: pc.hp.cd, run: () => actions.usePotion('hp') }).ico.innerHTML = art('hp');
    make($('quick'), { kind: 'mp', key: 'X', total: pc.mp.cd, run: () => actions.usePotion('mp') }).ico.innerHTML = art('mp');
    make($('side'), { kind: 'weapon', run: () => this.toggleWin('char') });
    make($('side'), { kind: 'dash', key: 'Пробел', total: CONFIG.dash.cd, run: actions.dash }).ico.innerHTML = art('dash');
    for (let i = 0; i < 12; i++) make($('slots'), { kind: 'skill', i, key: BAR_LABELS[i], run: () => actions.castSlot(i) });
  }
  // Что лежит в слотах: вызывается при смене назначений и снаряжения
  renderBar() {
    const { P } = this.g;
    for (const sl of this.slots) {
      const id = sl.kind === 'skill' ? P.bar[sl.i] : sl.kind === 'weapon' ? P.equip.weapon?.base : sl.kind === 'none' ? null : sl.kind;
      if (id === sl.shown) continue;
      sl.shown = id;
      if (sl.kind === 'skill') sl.ico.innerHTML = id ? skillArt(id) : '';
      if (sl.kind === 'weapon') sl.ico.innerHTML = id ? itemArt(P.equip.weapon) : '';
      sl.el.classList.toggle('empty', !id);
    }
  }
  slotTip(sl) {
    const { P } = this.g;
    if (sl.kind === 'skill') { const id = P.bar[sl.i]; return id ? this.skillTip(id) : `<b>Пустой слот</b><i>Клавиша ${sl.key}</i>Назначьте умение в окне умений (K).`; }
    if (sl.kind === 'hp' || sl.kind === 'mp') {
      const hp = sl.kind === 'hp', n = hp ? P.hpPotions : P.mpPotions, c = CONFIG.potion[sl.kind];
      return `<b>${hp ? 'Зелье здоровья' : 'Зелье маны'}</b><i>Клавиша ${sl.key} · перезарядка ${c.cd} с</i>Восстанавливает ${Math.round(c.heal * 100)}% ${hp ? 'здоровья' : 'маны'}.${n ? '' : '<u>Зелья кончились. Алхимик в городе продаёт новые.</u>'}`;
    }
    if (sl.kind === 'dash') return `<b>Перекат</b><i>Пробел · перезарядка ${CONFIG.dash.cd} с</i>Быстрый рывок к курсору. В рывке герой неуязвим.`;
    if (sl.kind === 'weapon') return P.equip.weapon ? this.itemTip(P.equip.weapon, true) : '<b>Оружие</b>Не надето.';
    return '';
  }
  skillTip(id) {
    const { P, inCity } = this.g, s = SKILLS[id];
    if (s.type === 'passive') return `<b>${s.name}</b><i>Пассивное умение</i>${s.desc}`;
    const cd = P.cds[id] || 0;
    const why = !P.skills.includes(id) ? 'Не изучено. Наставник в городе обучает за SP.'
      : !paysHp(P) && P.mp < skillCost(P, s) ? `Не хватает маны: нужно ${skillCost(P, s)}, есть ${Math.floor(P.mp)}.`
      : inCity(P.pos) ? 'В мирной зоне умения не действуют.'
      : cd > 0 ? `Перезарядка: ещё ${cd.toFixed(1)} с.` : '';
    return `<b>${s.name}</b><i>Мана ${s.mp} · перезарядка ${s.cd} с</i>${s.desc}${why ? `<u>${why}</u>` : ''}`;
  }

  // ----- каждый кадр -------------------------------------------------------
  update() {
    const { P, G } = this.g, s = P.stats;
    $('hp-fill').style.width = pct(P.hp, s.maxHp);
    $('mp-fill').style.width = pct(P.mp, s.maxMp);
    $('hp-text').textContent = `${Math.ceil(Math.max(P.hp, 0))} / ${Math.round(s.maxHp)}`;
    $('mp-text').textContent = `${Math.floor(P.mp)} / ${Math.round(s.maxMp)}`;
    $('pf-level').textContent = P.level;
    const need = xpToNext(P.level), cap = P.level >= MAX_LEVEL;
    const gate = profGate(P);                               // застава профессии: опыт не идёт (js/data.js)
    $('xp-fill').style.width = cap ? '100%' : gate ? '0%' : pct(P.xp, need);
    $('xp-text').textContent = cap ? `Уровень ${MAX_LEVEL}: предел · SP ${P.sp}` : gate ? `Опыт не идёт: нужна ${P.prof ? 'вторая' : 'первая'} профессия · SP ${P.sp}` : `Опыт ${P.xp} / ${need} · SP ${P.sp}`;
    $('coins').textContent = P.coins;

    for (const sl of this.slots) {
      let left = 0, total = sl.total || 1, dim = false, locked = false;
      if (sl.kind === 'hp') { left = P.potionCd; dim = P.hpPotions === 0; sl.cnt.textContent = P.hpPotions; }
      else if (sl.kind === 'mp') { left = P.mpPotionCd; dim = P.mpPotions === 0; sl.cnt.textContent = P.mpPotions; }
      else if (sl.kind === 'dash') { left = P.dashCd; if (P.dashCdMax) total = P.dashCdMax; }
      else if (sl.kind === 'skill') {
        const id = P.bar[sl.i];
        if (id) { const sk = SKILLS[id], cost = skillCost(P, sk); left = P.cds[id] || 0; total = P.cdMax?.[id] || sk.cd; locked = !P.skills.includes(id); dim = !locked && (paysHp(P) ? P.hp <= cost + 1 : P.mp < cost); }
        sl.el.classList.toggle('active', !!id && SKILLS[id].type === 'buff' && P.rageT > 0);
      }
      if (sl.wasLeft === 0 && left > 0) { sl.el.classList.remove('pulse'); void sl.el.offsetWidth; sl.el.classList.add('pulse'); }
      sl.wasLeft = left > 0 ? 1 : 0;
      sl.cd.style.setProperty('--a', `${Math.min(360, (left / total) * 360).toFixed(1)}deg`);      // круговое затемнение: остаток перезарядки
      sl.cdn.textContent = left > 0 ? (left < 1 ? left.toFixed(1) : Math.ceil(left)) : '';
      sl.el.classList.toggle('dim', dim);
      sl.el.classList.toggle('locked', locked);
    }

    // полоса босса сверху по центру: только когда цель — босс
    const t = P.target, alive = t && t.state !== 'dead', tf = $('tf');
    if (alive && t.boss) {
      tf.classList.remove('hidden');
      tf.classList.toggle('open', !!t.vulnerable);
      if (this.bossIcon !== t.type) {
        this.bossIcon = t.type;
        $('tf-emblem').innerHTML = art('boss-' + t.type);
      }
      if (this.bossVulnerable !== !!t.vulnerable) {
        this.bossVulnerable = !!t.vulnerable;
        $('tf-vulnerable').innerHTML = t.vulnerable ? art('vulnerable', 'flat') : '';
      }
      $('tf-name').textContent = t.tpl.name;
      $('tf-level').textContent = `ур. ${t.level}`;
      $('tf-fill').style.width = pct(t.hp, t.st.hp);
      $('tf-text').textContent = t.vulnerable ? `${Math.ceil(t.hp)} / ${t.st.hp} · открыт для удара` : `${Math.ceil(t.hp)} / ${t.st.hp}`;
    } else tf.classList.add('hidden');

    // имя обычной цели привязано к противнику
    const np = $('np');
    let shown = false;
    if (alive && !t.boss && t.actor) {
      const p = this.g.screenOf(t.pos, t.tpl.height + 1.15);
      if (p.on) {
        const diff = t.level - P.level, col = diff >= 3 ? '#ff5a48' : diff >= 1 ? '#ffb45e' : diff <= -4 ? '#9aa39c' : '#f1ece0';
        const html = `${t.stun > 0 ? art('stun', 'flat') : ''}${t.tpl.name}<small style="color:${col}">ур. ${t.level}</small>`;
        if (np.dataset.h !== html) { np.innerHTML = html; np.dataset.h = html; }
        np.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
        shown = true;
      }
    }
    np.classList.toggle('hidden', !shown);

    this.updateWorldLabels();

    const z = ZONES[G.zoneId];
    const zone = G.zone + (z?.lv && G.zone === z.name ? `<small>ур. ${z.lv[0]}–${z.lv[1]}</small>` : '');
    if (this.zoneHtml !== zone) { this.zoneHtml = zone; $('zone').innerHTML = zone; }
    $('death').classList.toggle('hidden', !P.dead);
    if (P.dead) $('death-count').textContent = Math.ceil(P.respawnT);
    this.tick++;
    if (this.tick % 10 === 0) { this.renderBuffs(); if (this.tipEl) this.showTip(); }
    if (this.tick % 30 === 1) { this.renderTracker(); if (this.isOpen('map')) this.drawMap(); }
  }
  updateWorldLabels() {
    const { P, G, screenOf, nearInteract, storyTarget } = this.g;
    const clear = P.dead || this.stack.length > 0;
    const canInteract = !clear && !P.interact && !P.attackTarget && P.combatT <= 0;
    const near = canInteract ? nearInteract() : null;
    const hover = G.pointerOnField ? G.hoverNpc : null;
    const hoveredReady = hover && (hover.kind !== 'node' || hover.node.ready);
    const object = canInteract ? (hoveredReady ? hover : near) : null;
    const at = (o) => screenOf(o, o.labelHeight ?? INTERACTIONS[o.kind].height);
    const position = (element, p, offset) => {
      element.classList.toggle('hidden', !p?.on);
      if (p?.on) element.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, ${offset})`;
    };

    const point = object ? at(object) : null;
    if (point?.on) {
      const { name, action, icon } = INTERACTIONS[object.kind];
      const values = [name(object), object === near ? 'F' : 'ЛКМ', action(object), icon(object)];
      const key = values.join('|');
      if (this.promptKey !== key) {
        this.promptKey = key;
        [$('prompt-name').textContent, $('prompt-key').textContent, $('prompt-text').textContent] = values;
        $('prompt-icon').innerHTML = art(values[3], 'flat');
      }
    }
    position($('prompt'), point, 'calc(-100% - 0.25em)');

    const target = storyTarget();
    let marker = null;
    if (!clear && target) {
      if (target.kind === 'npc') marker = at(target);
      else if (!P.attackTarget && P.combatT <= 0) marker = screenOf(target, 1.1);
    }
    position($('objective-marker'), marker, target === object && point?.on ? '-3.85em' : '-1.5em');
  }
  renderBuffs() {
    const { P } = this.g, list = [];
    if (P.rageT > 0) list.push([P.buffSkill ?? P.cls.slots[4], Math.ceil(P.rageT)]);
    if (P.poisonT > 0) list.push(['poison', Math.ceil(P.poisonT)]);
    if (P.resting) list.push(['rest', '']);
    if (P.invuln > 0) list.push(['dash', '']);
    if (this.g.inSafe(P.pos)) list.push(['safe', '']);
    const key = list.join('|');
    $('pf-state').textContent = P.resting ? 'отдых у огня' : this.g.inSafe(P.pos) ? 'мирная зона' : '';
    if (key === this.buffKey) return;
    this.buffKey = key;
    const names = { poison: 'Яд', rest: 'Отдых у костра', dash: 'Неуязвимость', safe: 'Мирная зона' };
    $('buffs').innerHTML = list.map(([id, n]) => `<span class="buff" title="${names[id] ?? SKILLS[id]?.name ?? ''}">${art(id)}<b>${n}</b></span>`).join('');
  }

  // ----- мини-карта: фрагмент местности вокруг героя ------------------------------
  // Общая подложка карт: весь остров одной картинкой. Море с отмелью, песок у берега, районы своим цветом с лёгким шумом,
  // рельеф светотенью, поверх дороги, ручей, озёра, город, застава, хутора, усадьбы, привалы, цирк.
  // Собирается порциями вне игрового цикла, чтобы открытие карты не зависело от частоты кадров.
  miniBase() {
    const S = 1280;
    if (!this.mb) {
      const cv = document.createElement('canvas'); cv.width = cv.height = S;
      const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
      const tints = Object.fromEntries(Object.entries(ZONES).map(([id, zone]) => [id, rgb(zone.tint)]));
      this.mb = { cv, x: cv.getContext('2d'), row: 0, done: false, S, k: S / MAP_VIEW.size, x0: MAP_VIEW.cx - MAP_VIEW.size / 2, z0: MAP_VIEW.cz - MAP_VIEW.size / 2, tints, zoneSamples: {} };
      setTimeout(() => this.drawMapRows(), 0);
    }
    return this.mb;
  }

  drawMapRows() {
    const mb = this.mb, { S } = mb;
    const rows = Math.min(48, S - mb.row), img = mb.x.createImageData(S, rows), d = img.data;
    for (let r = 0; r < rows; r++) for (let px = 0; px < S; px++) {
      const py = mb.row + r;
      const wx = mb.x0 + (px + 0.5) / mb.k, wz = mb.z0 + (py + 0.5) / mb.k, i = (r * S + px) * 4;
      let c;
      if (!onIsland(wx, wz)) c = onIsland(wx, wz, -22) ? [58, 124, 150] : onIsland(wx, wz, -70) ? [40, 96, 126] : [28, 70, 100];      // отмель, вода, глубина
      else if (!onIsland(wx, wz, 12)) c = [214, 198, 150];                                                                    // песок
      else {
        const id = zoneAt(wx, wz), t = mb.tints[id] ?? [110, 138, 60];
        if (px % 4 === 2 && py % 4 === 2 && ZONES[id]?.lv) {
          const sample = mb.zoneSamples[id] ??= [0, 0, 0];
          sample[0] += px + 0.5;
          sample[1] += py + 0.5;
          sample[2]++;
        }
        const sh = Math.max(-1, Math.min(1, (groundH(wx - 3, wz - 3) - groundH(wx + 3, wz + 3)) * 0.22));                   // свет с северо-запада
        const n = ((Math.sin(wx * 0.37 + wz * 0.21) + Math.sin(wx * 0.11 - wz * 0.43)) * 0.5) * 7;
        const k = 1.12 + sh * 0.38;
        c = [t[0] * k + n, t[1] * k + n, t[2] * k + n * 0.6];
      }
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    mb.x.putImageData(img, 0, mb.row); mb.row += rows;
    if (mb.row < S) {
      setTimeout(() => this.drawMapRows(), 0);
      return;
    }
    // векторный слой: рисуется один раз, когда подложка готова
    const x = mb.x, X = (v) => (v - mb.x0) * mb.k, Z = (v) => (v - mb.z0) * mb.k, k = mb.k;
    x.lineCap = x.lineJoin = 'round';
    const line = (pts, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); pts.forEach(([px, pz], i) => (i ? x.lineTo(X(px), Z(pz)) : x.moveTo(X(px), Z(pz)))); x.stroke(); };
    for (const p of PONDS) { x.fillStyle = '#d8c896'; x.beginPath(); x.arc(X(p.x), Z(p.z), (p.r + 3) * k, 0, 7); x.fill(); x.fillStyle = '#4fb4c8'; x.beginPath(); x.arc(X(p.x), Z(p.z), p.r * k, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.25)'; x.beginPath(); x.arc(X(p.x) - p.r * k * 0.25, Z(p.z) - p.r * k * 0.25, p.r * k * 0.45, 0, 7); x.fill(); }
    line(BROOK, 4.2, '#d8c896'); line(BROOK, 2.4, '#4fb4c8');
    for (const road of ROADS) { const st = road.kind === 'stone'; line(road.pts, st ? 4.4 : 3.4, 'rgba(40,32,24,0.55)'); line(road.pts, st ? 2.8 : 2, st ? '#d9d2c2' : '#b89a6a'); }
    const house = (wx, wz, col = '#e9dcc0', roof = '#a8553a') => { const px = X(wx), pz = Z(wz); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(px - 2.6, pz - 1.6, 6, 5); x.fillStyle = col; x.fillRect(px - 3, pz - 2, 6, 4.5); x.fillStyle = roof; x.beginPath(); x.moveTo(px - 4, pz - 2); x.lineTo(px, pz - 5.5); x.lineTo(px + 4, pz - 2); x.closePath(); x.fill(); };
    for (const h of HAMLETS) { house(h.x - 8, h.z); house(h.x + 8, h.z + 5); house(h.x, h.z - 9); }
    for (const h of STEADS) house(h.x, h.z);
    for (const c of CAMPSITES) { const px = X(c.x), pz = Z(c.z); x.fillStyle = '#e6d6a8'; x.beginPath(); x.moveTo(px - 4.5, pz + 3); x.lineTo(px, pz - 4.5); x.lineTo(px + 4.5, pz + 3); x.closePath(); x.fill(); x.strokeStyle = '#5a4630'; x.lineWidth = 1; x.stroke(); }
    { const px = X(CIRCUS.x), pz = Z(CIRCUS.z); x.fillStyle = '#e8dcc0'; x.beginPath(); x.arc(px, pz, 25 * k, 0, 7); x.fill(); x.strokeStyle = '#b8342a'; x.lineWidth = 2.2; x.setLineDash([3, 3]); x.stroke(); x.setLineDash([]); }
    { const px = X(CAMP.x), pz = Z(CAMP.z), r = 30 * k; x.fillStyle = '#b89a68'; x.beginPath(); x.arc(px, pz, r, 0, 7); x.fill(); x.strokeStyle = '#6a4a2a'; x.lineWidth = 1.6; x.stroke(); x.fillStyle = '#3f6fb0'; x.fillRect(px - 2.5, pz - 6, 5, 4); }
    { const px = X(CONFIG.city.x), pz = Z(CONFIG.city.z), R = CONFIG.city.r * k;                                              // город: кварталы по цветам крыш, улицы, площадь, стена
      [['#4a78b8', -Math.PI / 2, 0], ['#b8463a', 0, Math.PI / 2], ['#4c9a52', Math.PI / 2, Math.PI], ['#d8a83a', Math.PI, Math.PI * 1.5]].forEach(([col, a, b]) => { x.fillStyle = '#9c9484'; x.beginPath(); x.moveTo(px, pz); x.arc(px, pz, R, a, b); x.closePath(); x.fill(); x.fillStyle = col; x.globalAlpha = 0.5; x.beginPath(); x.moveTo(px, pz); x.arc(px, pz, R * 0.93, a, b); x.closePath(); x.fill(); x.globalAlpha = 1; });
      x.strokeStyle = '#d9d2c2'; x.lineWidth = 11 * k; x.beginPath(); x.moveTo(px - R, pz); x.lineTo(px + R, pz); x.moveTo(px, pz - R); x.lineTo(px, pz + R); x.stroke();
      x.lineWidth = 8 * k; x.beginPath(); x.arc(px, pz, 60 * k, 0, 7); x.stroke();
      x.fillStyle = '#e6dfcc'; x.beginPath(); x.arc(px, pz, 25 * k, 0, 7); x.fill();
      x.strokeStyle = '#5a5648'; x.lineWidth = 3; x.beginPath(); x.arc(px, pz, R, 0, 7); x.stroke(); x.strokeStyle = '#e9e2d0'; x.lineWidth = 1; x.stroke(); }
    mb.done = true;
    if (this.mapOpen) this.drawMap();
  }

  drawMinimap() {
    const { P, G, world } = this.g;
    const c = $('minimap'), x = c.getContext('2d'), W = c.width, H = c.height, u = W / 300;
    const cx = W / 2, cy = H / 2;
    const mx = (v) => (v - P.pos.x) * u + cx, mz = (v) => (v - P.pos.z) * u + cy;
    x.lineCap = x.lineJoin = 'round';
    if (G.dng) {                                              // подземелье: план комнат и коридоров вместо острова
      const DNG = this.g.dungeonDef?.() ?? DNG0;
      x.fillStyle = '#0b0b12'; x.fillRect(0, 0, W, H);
      for (const [name, [x0, z0, w, h]] of Object.entries(DNG.rects)) {
        x.fillStyle = name === 'boss' ? '#5a2f3a' : name === 'start' ? '#3f5a4a' : name[0] === 'c' ? '#3a3a48' : '#4a4a5c';
        x.fillRect(mx(DNG.ox + x0 * DNG.cell), mz(DNG.oz + z0 * DNG.cell), w * DNG.cell * u, h * DNG.cell * u);
        x.strokeStyle = 'rgba(190,184,210,0.55)'; x.lineWidth = 1.2; x.strokeRect(mx(DNG.ox + x0 * DNG.cell), mz(DNG.oz + z0 * DNG.cell), w * DNG.cell * u, h * DNG.cell * u);
      }
    } else if (G.castle) {                                   // испытание «Защита замка»: план двора и направления атаки
      castleMini(x, mx, mz, u);
    } else if (this.g.mainland?.()?.at(P.pos)) {             // Большая земля: свой план (js/mainland.js)
      this.g.mainland().mini(x, P, W, H, u);
    } else {
      const mb = this.miniBase(), span = (W / u) * mb.k;
      x.fillStyle = '#1c4664'; x.fillRect(0, 0, W, H);
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(mb.cv, (P.pos.x - mb.x0) * mb.k - span / 2, (P.pos.z - mb.z0) * mb.k - span / 2, span, span, 0, 0, W, H);
      for (const g of world.gates) paintIcon(x, 'gate', mx(g.x), mz(g.z), 13);
      for (const [id, wx, wz] of MAP_PLACES) paintIcon(x, id, mx(wx), mz(wz), 12);
    }
    { const g = x.createRadialGradient(cx, cy, Math.min(cx, cy) * 0.62, cx, cy, Math.min(cx, cy) * 1.02); g.addColorStop(0, 'rgba(10,12,24,0)'); g.addColorStop(1, 'rgba(10,12,24,0.62)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }      // затемнение к краю
    for (const f of world.fires) paintIcon(x, 'fire', mx(f.x), mz(f.z), 15);
    for (const p of world.portals ?? []) { x.globalAlpha = p.open ? 1 : 0.5; paintIcon(x, 'teleport', mx(p.x), mz(p.z), 15); x.globalAlpha = 1; }      // закрытые порталы бледнее
    for (const e of G.enemies) {
      if (!e.actor || e.state === 'dead') continue;
      if (e.boss) paintIcon(x, 'boss-' + e.type, mx(e.pos.x), mz(e.pos.z), 16);
      else {
        x.fillStyle = '#e0503f'; x.strokeStyle = 'rgba(20,6,6,0.8)'; x.lineWidth = 1;
        x.beginPath(); x.arc(mx(e.pos.x), mz(e.pos.z), 2.2, 0, 7); x.fill(); x.stroke();
      }
    }
    // Метки дальних целей прижимаются к внутреннему кругу компаса.
    const stg = this.g.storyTarget();
    const covered = [[cx, cy, 12]];
    for (const m of [...this.questMarks(), ...(stg ? [{ x: stg.x, z: stg.z, icon: 'quest' }] : [])]) {
      const dx = mx(m.x) - cx, dz = mz(m.z) - cy, radius = Math.min(cx, cy) - 30;
      const scale = Math.min(1, radius / Math.hypot(dx, dz));
      const px = cx + dx * scale, py = cy + dz * scale;
      covered.push([px, py, 9]);
      paintIcon(x, m.icon, px, py, 18);
    }
    this.miniNpcMarks = G.dng || G.castle ? [] : drawCityNpcMarkers(x, world.cityNpcs, mx, mz, SERVICE_ICONS, covered);
    this.updateMiniTitle();
    // стрелка направления героя
    const ry = P.actor.root.rotation.y;
    { const g = x.createRadialGradient(cx, cy, 0, cx, cy, 16); g.addColorStop(0, 'rgba(255,236,180,0.45)'); g.addColorStop(1, 'rgba(255,236,180,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 16, 0, 7); x.fill(); }
    paintIcon(x, 'hero', cx, cy, 24, Math.PI - ry);
  }
  updateMiniTitle() {
    const p = this.miniPointer;
    const mark = p && this.miniNpcMarks?.find(m => Math.hypot(m.x - p[0], m.y - p[1]) <= 8);
    const title = mark ? `${mark.def.name} · ${mark.def.title}` : 'Открыть карту (M)';
    if ($('mm').title !== title) $('mm').title = title;
  }
  questMarks() {
    const { P } = this.g, out = [];
    for (const id of this.tracked()) {
      const q = QUESTS[id], st = P.quests[id];
      if (q.chapter) continue;                                // глава Большой земли ставит свои метки (js/chapter.js)
      if (st.s === 'ready') out.push({ ...(id === 'trial' ? { x: 0, z: 0 } : q.from === 'master' || q.main ? (this.g.mainland?.()?.board ?? CITY_SPOTS.board) : CITY_SPOTS.board), icon: 'ready', name: q.name });
      else if (q.goal.reach) out.push({ x: 0, z: Math.hypot(P.pos.x, P.pos.z) > CONFIG.city.r + 10 ? CONFIG.city.r : 0, icon: 'quest', name: q.name });
      else if (q.goal.boss) { const l = LAIRS[BOSSES[q.goal.boss].lair] ?? this.g.storyNpc(q.at); if (l) out.push({ x: l.x, z: l.z, icon: 'bossquest', name: q.name }); }      // у босса подземелья логова нет: метка стоит у смотрителя
    }
    out.push(...(this.g.eventMarks?.() ?? []), ...(this.g.chapterMarks?.() ?? []));                 // мировое событие (js/events.js)
    return out;
  }

  // ----- окна: открыть, закрыть, Esc закрывает верхнее -----------------------------
  isOpen(n) { return this.stack.includes(n); }
  openWin(n) {
    if (this.isOpen(n)) return;
    if (CENTER.includes(n)) for (const o of CENTER) this.closeWin(o);
    this.stack.push(n);
    $(WINS[n]).classList.remove('hidden');
    $('menu').classList.add('hidden');
    if (n === 'char') this.g.preview.mount($('herocanvas'));
    this.renderWin(n);
    this.g.sfx.play('click');
  }
  closeWin(n) {
    const i = this.stack.indexOf(n);
    if (i < 0) return false;
    this.stack.splice(i, 1);
    if (n === 'dialog') { this.dialog = null; $('dialog').classList.add('hidden'); }
    else $(WINS[n]).classList.add('hidden');
    if (n === 'map') this.clearMapTip();
    if (n === 'talents') this.g.talents?.onClose();
    if (n === 'agathions') this.g.agathions?.()?.onClose();
    this.hideTip();
    return true;
  }
  toggleWin(n) { if (this.isOpen(n)) this.closeWin(n); else this.openWin(n); }
  closeTop() {
    if (!$('tpmenu').classList.contains('hidden')) { $('tpmenu').classList.add('hidden'); return true; }
    if (!$('menu').classList.contains('hidden')) { $('menu').classList.add('hidden'); return true; }
    const n = this.stack[this.stack.length - 1];
    return n ? this.closeWin(n) : false;
  }
  closeAll() { let any = false; while (this.stack.length) { this.closeWin(this.stack[this.stack.length - 1]); any = true; } return any; }
  renderWin(n) {
    if (n === 'inv') this.renderInv(); else if (n === 'char') this.renderChar(); else if (n === 'skills') this.renderSkills();
    else if (n === 'map') this.drawMap(); else if (n === 'quests') this.renderQuests(); else if (n === 'dialog') this.renderDialog();
    else if (n === 'talents') this.g.talents?.render();
    else if (n === 'stash') this.g.stash?.()?.render();
    else if (n === 'agathions') this.g.agathions?.()?.render();
  }
  refresh() { for (const n of this.stack) this.renderWin(n); this.renderBar(); this.renderTracker(); if (this.tipEl) this.showTip(); }
  // прежние имена, которыми пользуются проверочные прогоны
  toggle(force) { if (force ?? !this.isOpen('inv')) this.openWin('inv'); else this.closeWin('inv'); }
  toggleMap(force) { if (force ?? !this.isOpen('map')) this.openWin('map'); else this.closeWin('map'); }
  toggleQuests(force) { if (force ?? !this.isOpen('quests')) this.openWin('quests'); else this.closeWin('quests'); }
  get mapOpen() { return this.isOpen('map'); }

  // ----- чат ---------------------------------------------------------------------------
  openChat() { $('chat').classList.add('on'); $('chatinput').focus(); }
  closeChat() { if (!$('chat').classList.contains('on')) return; $('chat').classList.remove('on'); $('chatinput').blur(); }

  // ----- карта острова (M) --------------------------------------------------------
  clearMapTip() {
    this.mapPointer = null;
    this.updateMapTip();
  }
  updateMapTip() {
    const canvas = $('mapcanvas'), tip = $('map-point-tip'), pointer = this.mapPointer;
    let active = null, nearest = Infinity;
    if (pointer) for (const mark of this.mapPoints ?? []) {
      const distance = Math.hypot(mark.x - pointer[0], mark.y - pointer[1]);
      if (distance <= mark.radius && distance <= nearest) { nearest = distance; active = mark; }
    }
    tip.hidden = !active;
    canvas.style.cursor = active ? 'pointer' : '';
    if (!active) return;
    tip.firstElementChild.textContent = active.name;
    tip.lastElementChild.textContent = active.detail;
    const px = canvas.clientLeft + active.x * canvas.clientWidth / canvas.width;
    const py = canvas.clientTop + active.y * canvas.clientHeight / canvas.height;
    const gap = 13, w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${Math.max(4, Math.min(canvas.clientWidth - w - 4, px - w / 2))}px`;
    tip.style.top = `${py >= h + gap + 4 ? py - h - gap : Math.min(py + gap, canvas.clientHeight - h - 4)}px`;
  }
  drawMap() {
    const { P, world } = this.g, c = $('mapcanvas'), x = c.getContext('2d'), { width, height } = c;
    if (this.g.mainland?.()?.at(P.pos)) { this.mapPoints = this.g.mainland().bigMap(x, width, height); return; }      // карта Большой земли
    const base = this.miniBase();
    if (!this.islandMapQueued) {
      this.islandMapQueued = true;
      setTimeout(() => {
        this.islandMap = makeIslandMap(width, height);
        if (this.mapOpen) this.drawMap();
      }, 0);
    }
    x.textAlign = 'center';
    const font = (size) => `600 ${size}px Georgia, serif`;
    const text = (t, px, py, size, color = '#fff') => {
      x.font = font(size); x.lineWidth = 3.5; x.lineJoin = 'round'; x.strokeStyle = '#151d25';
      x.strokeText(t, px, py); x.fillStyle = color; x.fillText(t, px, py);
    };
    if (!this.islandMap) {
      x.fillStyle = '#173e4b'; x.fillRect(0, 0, width, height);
      text('Готовим карту острова…', width / 2, height / 2, 19, '#f5e1b5');
      return;
    }
    const { canvas, point } = this.islandMap;
    x.drawImage(canvas, 0, 0);
    this.mapPoints = [];
    const pin = (name, detail, px, py, radius) => {
      this.mapPoints.push({ name, detail, x: px, y: py, radius });
    };
    const iconAt = (id, wx, wz, size, name, detail = '', rise = 2, angle = 0) => {
      const [px, py] = point(wx, wz);
      if (paintIcon(x, id, px, py - rise, size, angle)) pin(name, detail, px, py - rise, Math.max(10, size / 2));
    };
    iconAt('city', CONFIG.city.x, CONFIG.city.z, 22, CONFIG.city.name, 'Город', 25);
    iconAt('camp', CAMP.x, CAMP.z, 19, 'Лагерь дозора', 'Стартовая застава', 17);
    for (const [id, z] of Object.entries(ZONES)) {
      const sample = base.zoneSamples[id];
      if (!sample) continue;
      const [px, py, n] = sample;
      const [sx, sy] = point(base.x0 + px / n / base.k, base.z0 + py / n / base.k);
      x.beginPath(); x.arc(sx, sy, 7, 0, Math.PI * 2);
      x.fillStyle = '#243133'; x.fill();
      x.strokeStyle = '#e6cc98'; x.lineWidth = 1.6; x.stroke();
      x.beginPath(); x.arc(sx, sy, 3.2, 0, Math.PI * 2);
      x.fillStyle = z.lv[1] <= 3 ? '#aaca7c' : z.lv[1] <= 6 ? '#e5c27c' : '#dc8d70';
      x.fill();
      pin(z.name, `Уровни ${z.lv[0]}–${z.lv[1]}`, sx, sy, 11);
    }
    for (const [id, b] of Object.entries(BOSSES)) {
      if (!b.lair || LAIRS[b.lair].x < -4500) continue;    // босс подземелья и боссы Большой земли на карте острова не отмечаются
      const l = LAIRS[b.lair];
      iconAt('boss-' + id, l.x, l.z, 22, b.name, `Логово босса · уровень ${b.level}`);
    }
    const [originX, originY] = point(0, 0, 0), direction = (wx, wz) => {
      const [vx, vy] = point(wx, wz, 0);
      return Math.atan2(vx - originX, originY - vy);
    };
    const roseX = width - 61, roseY = 62;
    x.beginPath(); x.arc(roseX, roseY, 29, 0, Math.PI * 2); x.fillStyle = '#10242dcc'; x.fill();
    x.strokeStyle = '#c9aa75'; x.lineWidth = 1; x.stroke();
    for (const [letter, dx, dz] of [['С', 0, -1], ['В', 1, 0], ['Ю', 0, 1], ['З', -1, 0]]) {
      const angle = direction(dx, dz);
      text(letter, roseX + Math.sin(angle) * 21, roseY - Math.cos(angle) * 21 + 4, 11, '#ead5ae');
    }
    paintIcon(x, 'hero', roseX, roseY, 20, direction(0, -1));
    for (const g of world.gates) iconAt('gate', g.x, g.z, 14, g.name ?? 'Городские ворота');
    for (const f of world.fires) iconAt('fire', f.x, f.z, 18, f.name ?? 'Костёр');
    for (const p of world.portals ?? []) {
      x.globalAlpha = p.open ? 1 : .5;
      iconAt('teleport', p.x, p.z, 21, p.name, p.open ? 'Открыт' : `Закрыт · цена открытия ${p.price} монет`);
      x.globalAlpha = 1;
    }
    for (const h of HAMLETS) iconAt('home', h.x, h.z, 15, h.name ?? 'Хутор', ZONES[zoneAt(h.x, h.z)].name);
    for (const p of PONDS) iconAt('lake', p.x, p.z, 14, p.name ?? 'Озеро', ZONES[zoneAt(p.x, p.z)].name);
    const story = this.g.storyTarget();
    if (story) iconAt('quest', story.x, story.z, 18, QUESTS[this.g.storyStep()]?.name ?? 'Сюжетная цель', 'Сюжетная цель');
    for (const m of this.questMarks()) iconAt(m.icon, m.x, m.z, 15, m.name, m.icon === 'ready' ? 'Готово к сдаче' : 'Цель задания');
    const ry = P.actor.root.rotation.y;
    iconAt('hero', P.pos.x, P.pos.z, 25, P.name ?? 'Герой', 'Вы здесь', 2, direction(Math.sin(ry), Math.cos(ry)));
    this.updateMapTip();
  }

  // ----- всплывающий текст, журнал, баннер -------------------------------------
  float(x, y, text, cls = '') {
    const e = el('div', `float ${cls}`);
    e.textContent = text;
    e.style.left = `${x + (Math.random() - 0.5) * 30}px`;
    e.style.top = `${y}px`;
    e.addEventListener('animationend', () => e.remove());
    $('floaters').appendChild(e);
  }
  log(html) {
    const box = $('log'), e = el('div', '', html);
    box.appendChild(e);
    while (box.children.length > 6) box.firstChild.remove();
    setTimeout(() => e.classList.add('old'), 9000);
  }
  showLoot(icon, name, amount, item) {
    const feed = $('loot-feed'), row = el('div', 'loot-row', item ? itemArt(item) : art(icon));
    const title = el('b');
    title.textContent = name;
    if (item) { title.style.color = rarity(item)[1]; const m = this.cmpMark(P_item(this, item)); if (m) row.insertAdjacentHTML('beforeend', m); }
    const count = el('em');
    count.textContent = `+${amount}`;
    row.append(title, count);
    feed.appendChild(row);
    while (feed.children.length > 3) feed.firstChild.remove();
    setTimeout(() => row.remove(), 4800);
  }
  hurt() { const v = $('vignette'); v.classList.remove('on'); void v.offsetWidth; v.classList.add('on'); }
  banner(text) { const b = $('banner'); b.textContent = text; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }

  // ----- задания: список на боевом экране и журнал (J) ---------------------------
  goalLine(id) {
    const q = QUESTS[id], st = this.g.P.quests[id];
    if (st.s === 'ready') return 'Вернитесь за наградой';
    if (st.s === 'done') return 'Выполнено';
    if (q.goal.line) return q.goal.line(st, q);               // свои цели дополнений описывают себя сами (js/chapter2.js, M_STORY)
    if (q.goal.reach) return 'Дойдите до площади города';
    if (q.goal.talk) return q.where;
    if (q.goal.courier) return st.n ? 'Доставьте донесение Харальду на Южную заставу' : 'Возьмите коня у коновязи на западе города';
    if (q.goal.forge) return `Заточите оружие у Бьорна: +${st.n} → +${q.goal.forge}`;
    const n = `${Math.min(st.n, q.goal.n)}/${q.goal.n}`;
    if (q.goal.boss) return `Победите: ${BOSSES[q.goal.boss].name} ${n}`;
    if (q.goal.kill) return `Победите: ${(ENEMY_TYPES[q.goal.kill]?.name ?? 'враги').toLowerCase()} ${n}`;
    if (q.goal.signal) return `Подожгите сигнальные костры и отбейте стражу ${n}`;
    if (q.goal.minLevel) return `Победите врагов ${q.goal.minLevel}-го уровня и выше ${n}`;
    return `Истребите монстров: ${ZONES[q.goal.zone]?.name ?? ''} ${n}`;
  }
  tracked() { const { P } = this.g; return Object.keys(P.quests).filter((id) => P.quests[id].s !== 'done' && !P.untracked.includes(id)); }
  renderTracker() {
    const { P } = this.g;
    const html = this.tracked().slice(0, 4).map((id) => {
      const state = P.quests[id].s === 'ready' ? 'ready' : QUESTS[id].goal.boss ? 'boss' : '';
      return `<div class="${state}">${art(state === 'boss' ? 'bossquest' : state || 'quest', 'flat')}<b>${QUESTS[id].name}</b><span class="tracker-progress">${this.goalLine(id)}</span></div>`;
    }).join('');
    const nid = this.g.storyStep(), nq = nid && !P.quests[nid] ? QUESTS[nid] : null, giver = nq && this.g.storyNpc(nq.from);
    const offer = nq ? `<div>${art('quest', 'flat')}<b>Новое задание: ${nq.name}</b><span class="tracker-progress">Подойдите к жителю: ${giver ? giver.def.name : 'он отмечен золотым ромбом'}. Золотые стрелки на земле ведут к цели.</span></div>` : '';
    if (offer + html !== this.trackHtml) { this.trackHtml = offer + html; $('tracker').innerHTML = offer + html; }
  }
  renderQuests() {
    const { P, actions } = this.g, ids = Object.keys(P.quests), box = $('questlog-body');
    box.textContent = '';
    if (!ids.length) { box.innerHTML = '<p class="muted">Заданий пока нет. Поговорите с дозорным в лагере или загляните к доске поручений на площади.</p>'; return; }
    for (const id of ids) {
      const q = QUESTS[id], st = P.quests[id], on = !P.untracked.includes(id);
      const icon = st.s === 'done' || st.s === 'ready' ? 'ready' : q.goal.boss ? 'bossquest' : 'quest';
      const d = el('div', `q ${st.s}`, `<b>${art(icon, 'flat dialog-inline')}${q.name}</b><i>${st.s === 'done' ? 'выполнено' : st.s === 'ready' ? 'награда ждёт' : 'в работе'}</i><p>${this.goalLine(id)}</p><p class="muted small">${q.where} Награда: ${rewardText(q.reward)}</p>`);
      if (st.s !== 'done') { const b = el('button', on ? 'btn gold' : 'btn', on ? 'Отслеживается' : 'Отслеживать'); b.type = 'button'; b.onclick = () => actions.toggleTrack(id); d.appendChild(b); }
      box.appendChild(d);
    }
  }

  // ----- окна жителей -----------------------------------------------------------------
  openDialog(target) { this.closeWin('dialog'); this.dialog = target; this.stack.push('dialog'); $('dialog').classList.remove('hidden'); this.renderDialog(); }
  closeDialog() { return this.closeWin('dialog'); }
  renderDialog() {
    const d = this.dialog, box = $('dialog');
    if (!d) return;
    const { P, actions } = this.g;
    box.textContent = '';
    const head = (title, sub, icon) => { const h = el('header', '', `<div><h3>${art(icon, 'flat')}${title}</h3><small class="muted">${sub}</small></div>`); const x = el('button', 'x', art('close', 'flat')); x.type = 'button'; x.setAttribute('aria-label', 'Закрыть'); x.onclick = () => this.closeDialog(); h.appendChild(x); box.appendChild(h); };
    const say = (t) => box.appendChild(el('p', 'say', `«${t}»`));
    const row = (html, label, fn, disabled) => {
      const r = el('div', 'row2', `<div>${html}</div>`);
      if (label) { const b = el('button', 'btn', label); b.type = 'button'; b.disabled = !!disabled; b.onclick = fn; r.appendChild(b); }
      box.appendChild(r); return r;
    };
    const section = (t) => box.appendChild(el('h5', '', t));
    const purse = () => box.appendChild(el('p', 'muted small', `Монет: ${P.coins}`));
    const shopList = (ids) => {
      const fit = ids.filter((id) => { const b = ITEMS[id]; return (!b.cls || b.cls === P.clsId) && b.level <= P.level + 3; });
      if (!fit.length) box.appendChild(el('p', 'muted small', 'Для вашего уровня здесь пока ничего нет.'));
      for (const id of fit) {
        const b = ITEMS[id];
        const stats = this.itemStats({ ...b, up: 0 }).filter((t) => !t.startsWith('Только')).join(' · ');
        const temp = { uid: -1, base: id, slot: b.slot, cls: b.cls, name: b.name, level: b.level, q: 0, atk: b.atk || 0, def: b.def || 0, hp: b.hp || 0, mp: b.mp || 0, crit: b.crit || 0, up: 0 };
        const r = row(`${art(id, 'dialog-art')}<b>${b.name}</b> <span class="${P.level < b.level ? 'bad' : 'muted'}">ур. ${b.level}</span>${this.cmpMark(temp)}<br><span class="small">${SLOT_NAMES[b.slot]} · ${stats}</span>`,
          `${b.price} монет`, () => actions.buyItem(id), P.coins < b.price);
        this.tip(r.firstChild, () => this.itemTip(temp));
      }
    };

    if (d.kind === 'fire') {
      head(d.fire.name, 'Костёр', 'fire');
      box.appendChild(el('p', '', 'У огня раны затягиваются. Отдых идёт только вне боя и прерывается, если отойти.'));
      row(P.fire === d.fire.id ? 'Это ваша точка возрождения.' : 'Отдых сделает этот костёр точкой возрождения.', P.resting ? 'Вы отдыхаете' : 'Отдохнуть', () => { actions.rest(d.fire.id); this.renderDialog(); }, !!P.resting);
      return;
    }
    if (d.kind === 'board') {
      head('Доска поручений', d.main ? 'Охота Большой земли' : 'Охота и заказы на мировых боссов', 'board');
      for (const id of BOARD_QUESTS.filter((q) => !!QUESTS[q].main === !!d.main)) {
        const q = QUESTS[id], st = P.quests[id];
        const info = `<b>${q.name}</b> <span class="${P.level < q.level ? 'bad' : 'muted'}">с ур. ${q.level}</span><br><span class="small">${q.where}<br>Награда: ${rewardText(q.reward)}</span>`;
        if (!st) row(info, 'Взять', () => actions.questAccept(id), P.level < q.level);
        else if (st.s === 'active') row(info, `${st.n}/${q.goal.n}`, null, true).lastChild.disabled = true;
        else if (st.s === 'ready') row(info, 'Получить награду', () => actions.questClaim(id));
        else row(info + ' <span class="good small">выполнено</span>');
      }
      return;
    }
    const n = d.def, SH = n.at === 'harbor' ? SHOP_MAIN : SHOP;      // лавки гавани Большой земли продают вещи с 11 уровня
    head(n.name, n.title, SERVICE_ICONS[n.role] ?? 'talk');
    say(n.lines[0]);
    {                                                        // стартовая цепочка: взять и сдать у этого жителя
      const sid = this.g.storyStep(), sq = sid && QUESTS[sid], sst = sid && P.quests[sid];
      if (sq && !sst && sq.from === n.id) { say(sq.say); row(`<b>${sq.name}</b><br><span class="small">${sq.where}<br>Награда: ${rewardText(sq.reward)}</span>`, 'Принять', () => { actions.questAccept(sid); this.renderDialog(); }); }
      else if (sq && sst?.s === 'ready' && sq.to === n.id) row(`<b>${sq.name}</b><br><span class="small good">Задание выполнено. Награда: ${rewardText(sq.reward)}</span>`, 'Получить награду', () => { actions.questClaim(sid); this.renderDialog(); });
      else if (sq && sst?.s === 'active' && (sq.to === n.id || sq.from === n.id)) box.appendChild(el('p', 'muted small', `${sq.name}: ${this.goalLine(sid)}`));
    }
    if (n.role === 'sentinel_old') {
      const st = P.quests.arrive;
      if (!st) row(`<b>${QUESTS.arrive.name}</b><br><span class="small">${QUESTS.arrive.where}<br>Награда: ${rewardText(QUESTS.arrive.reward)}</span>`, 'Принять', () => actions.questAccept('arrive'));
      else box.appendChild(el('p', 'muted', st.s === 'done' ? 'Ты уже бывал в городе. Костёр рядом: отдохни, если нужно.' : n.lines[1]));
    } else if (n.role === 'dungeon') {
      row('<b>Костяные чертоги</b><br><span class="small">Полигон для боя: сто скелетов в комнатах и коридорах, затем зал Повелителя костей. На время спуска открываются все умения класса. Сила врагов подстраивается под ваш уровень. Три сложности: обычная, героическая и кошмар.</span>', 'Выбрать сложность', () => actions.enterDungeon());
      row('<b>Глубинные выработки</b><br><span class="small">Старые шахты под западными холмами: девяносто взбесившихся гномов и рудных огоньков, а в кузне — Владыка горна. Те же три сложности.</span>', 'Выбрать сложность', () => actions.enterDungeon());
      this.g.npcRole?.('dungeon_more')?.(n, { box, row, section, say, el, art, rerender: () => this.renderDialog() });      // задания Бездны: js/rogue.js
    } else if (n.role === 'cartographer') {
      row('<b>Карта острова</b><br><span class="small">Дороги, районы охоты и их уровни</span>', 'Открыть карту', () => { this.closeDialog(); this.openWin('map'); });
    } else if (n.role === 'alchemist') {
      purse();
      row(`${art('hp', 'dialog-art')}<b>Зелье здоровья</b> <span class="muted">в сумке: ${P.hpPotions}</span><br><span class="small">Клавиша Z. Восстанавливает ${Math.round(CONFIG.potion.hp.heal * 100)}% здоровья.</span>`, `${SHOP.alchemist.hp} монет`, () => actions.buyPotion('hp'), P.coins < SHOP.alchemist.hp);
      row(`${art('mp', 'dialog-art')}<b>Зелье маны</b> <span class="muted">в сумке: ${P.mpPotions}</span><br><span class="small">Клавиша X. Восстанавливает ${Math.round(CONFIG.potion.mp.heal * 100)}% маны.</span>`, `${SHOP.alchemist.mp} монет`, () => actions.buyPotion('mp'), P.coins < SHOP.alchemist.mp);
      section('Обереги и украшения'); shopList(SH.alchemist.items);
    } else if (n.role === 'armorer') {
      purse(); shopList(SH.armorer);
      box.appendChild(el('p', 'muted small', 'Купленная броня попадает в сумку. Надеть: рюкзак (I).'));
    } else if (n.role === 'smith') {
      purse();
      const w = P.equip.weapon, c = w && actions.upgradeCost(w), have = P.mats.shard || 0;
      section('Заточка оружия');
      if (!w) box.appendChild(el('p', 'muted', 'Оружие не надето.'));
      else {
        const up = w.up || 0, ch = Math.round(forgeChance(w) * 100);
        if (!c) row(`${art(w.base, 'dialog-art')}<b>${w.name} +${up}</b><br><span class="small">Предел заточки: легенда острова.</span>`);
        else row(`${art(w.base, 'dialog-art')}<b>${w.name} +${up} → +${up + 1}</b><br><span class="small">Атака +${Math.round(w.atk * CONFIG.upgrade.bonus)} · шанс <b class="${ch < 60 ? 'bad' : 'good'}">${ch}%</b> · обломков ${c.shards}, есть ${have}${up > FORGE.safe ? '<br><span class="bad">При неудаче оружие потеряет один уровень</span>' : ch < 100 ? '<br>При неудаче теряется только плата' : ''}</span>`,
          `${c.coins} монет`, () => actions.upgrade(w), P.coins < c.coins || have < c.shards);
        box.appendChild(el('p', 'small', `Стихия оружия: <b>${elementOf(w).name}</b>.<br>${forgeLines(w).join('<br>')}`));
        section('Перековка в следующий ранг');
        const ladder = ladderOf(w.cls), rank = rankOf(w), rc = reforgeCost(w), nx = nextRank(w);
        box.appendChild(el('p', 'small', ladder.map((id, i) => `<span class="${i + 1 === rank ? 'good' : 'muted'}">${i + 1}. ${ITEMS[id].name}</span>`).join(' → ')));
        if (!rank) box.appendChild(el('p', 'muted small', 'Трофей босса перековать нельзя: он вне лестницы рангов. Точите его как есть.'));
        else if (!rc) box.appendChild(el('p', 'muted small', 'Высший ранг. Дальше только заточка и трофеи боссов.'));
        else row(`${art(nx, 'dialog-art')}<b>${w.name} → ${ITEMS[nx].name}</b><br><span class="small">Атака ${ITEMS[w.base].atk} → ${ITEMS[nx].atk} · с ур. ${rc.level} · обломков ${rc.shards}, есть ${have}${up ? ` · заточка станет +${Math.max(0, up - FORGE.reforge.keep)}` : ''}</span>`,
          `${rc.coins} монет`, () => actions.reforge(w), P.level < rc.level || P.coins < rc.coins || have < rc.shards);
      }
      section('Оружие'); shopList(SH.smith);
      section('Скупка добычи');
      const mats = Object.entries(P.mats).filter(([id]) => id !== 'shard');
      if (!mats.length && !P.bag.length) box.appendChild(el('p', 'muted small', 'Продавать пока нечего. Трофеи падают с монстров.'));
      for (const [id, cnt] of mats) row(`${art(id, 'dialog-inline')}${MATS[id].name} ×${cnt}`, `Продать за ${cnt * MATS[id].price}`, () => actions.sellMats(id));
      for (const it of P.bag) row(`${art(it.base, 'dialog-inline')}${it.name}${it.up ? ` +${it.up}` : ''}`, `Продать за ${actions.itemValue(it)}`, () => actions.sellItem(it));
    } else if (n.role === 'mentor') {
      box.appendChild(el('p', 'muted small', `Очки умений (SP): ${P.sp}. Они копятся за охоту и поручения.`));
      for (const [id, s] of Object.entries(SKILLS)) {
        if (!s.learn || s.learn.trial || s.learn.prof || (s.cls && s.cls !== P.clsId)) continue;
        const known = P.skills.includes(id), l = s.learn;
        row(`${art(id, 'dialog-art')}<b>${s.name}</b> <span class="${P.level < l.level ? 'bad' : 'muted'}">ур. ${l.level}</span><br><span class="small">${s.desc}</span>`,
          known ? 'Изучено' : `${l.sp} SP`, () => actions.learn(id), known || P.level < l.level || P.sp < l.sp);
      }
      section('Испытание профессии');
      const st = P.quests.trial, q = QUESTS.trial;
      const fifth = P.cls.slots[4];
      const info = `${art(fifth, 'dialog-art')}<b>${SKILLS[fifth].name}</b><br><span class="small">${q.where}<br>${SKILLS[fifth].desc}</span>`;
      if (P.skills.includes(fifth)) row(info + ' <span class="good small">пройдено</span>');
      else if (P.level < PROF_LEVELS[0]) row(info, `С ур. ${PROF_LEVELS[0]}`, null, true);
      else if (!st) row(info, 'Принять испытание', () => actions.questAccept('trial'));
      else if (st.s === 'active') row(info, `${st.n}/${q.goal.n}`, null, true);
      else row(info, 'Завершить испытание', () => actions.questClaim('trial'));
      this.g.npcRole?.('mentor_prof')?.(n, { box, row, section, say, el, art, rerender: () => this.renderDialog() });      // профессия: js/professions.js
    } else if (this.g.npcRole?.(n.role)) {
      this.g.npcRole(n.role)(n, { box, row, section, say, purse, el, art, rerender: () => this.renderDialog() });      // жители из дополнений: капитан, магистр (js/mainland.js, js/professions.js)
    }
  }

  // ----- предметы ---------------------------------------------------------------------
  itemStats(it) {
    const k = 1 + CONFIG.upgrade.bonus * (it.up || 0), out = [];
    if (it.atk) out.push(`Атака +${Math.round(it.atk * k)}`);
    if (it.def) out.push(`Защита +${Math.round(it.def * k)}`);
    if (it.hp) out.push(`Здоровье +${Math.round(it.hp * k)}`);
    if (it.mp) out.push(`Мана +${Math.round(it.mp * k)}`);
    if (it.crit) out.push(`Шанс крита +${(it.crit * 100).toFixed(1)}%`);
    for (const l of modLines(it)) out.push(`<span class="mod">${l}</span>`);
    if (it.cls) out.push(`Только ${CLASSES[it.cls].name.toLowerCase()}`);
    return out;
  }
  // ----- сравнение с надетым ----------------------------------------------------------
  // Что изменится у героя, если надеть вещь: свойства вещи против надетой и итог по герою
  compareInfo(it) {
    const { P } = this.g;
    if (!this.g.previewEquip || Object.values(P.equip).includes(it)) return null;
    const pv = this.g.previewEquip(it), worn = P.equip[pv.slot] ?? null;
    const rel = (a) => (a[0] > 0 ? a[1] / a[0] - 1 : 0);
    const dps = rel(pv.dps), ehp = rel(pv.ehp), mp = pv.now.maxMp > 0 ? pv.next.maxMp / pv.now.maxMp - 1 : 0;
    const score = dps + 0.8 * ehp + 0.12 * mp;
    const alien = it.cls && it.cls !== P.clsId, low = P.level < it.level;
    const pos = [dps, ehp, mp].some((v) => v > 0.004), neg = [dps, ehp, mp].some((v) => v < -0.004);
    const verdict = Math.abs(score) < 0.004 && !pos && !neg ? ['eq', 'Равноценно'] : pos && neg ? (score > 0 ? ['mix up', 'Скорее лучше'] : ['mix down', 'Скорее хуже']) : score > 0 ? ['up', worn ? 'Лучше надетого' : 'Ячейка пуста — стоит надеть'] : ['down', 'Хуже надетого'];
    return { pv, worn, dps, ehp, mp, score, verdict, usable: !alien && !low, alien, low };
  }
  itemLinesVs(it, other) {
    const k = (o) => 1 + CONFIG.upgrade.bonus * (o?.up || 0), out = [];
    const keys = [['atk', 'Атака'], ['def', 'Защита'], ['hp', 'Здоровье'], ['mp', 'Мана'], ['crit', 'Шанс крита']];
    for (const [key, name] of keys) {
      const v = key === 'crit' ? it[key] || 0 : Math.round((it[key] || 0) * k(it)), o = other ? (key === 'crit' ? other[key] || 0 : Math.round((other[key] || 0) * k(other))) : 0;
      if (!v && !o) continue;
      const fmt = (x) => (key === 'crit' ? `${(x * 100).toFixed(1).replace('.', ',')}%` : x);
      const d = v - o, dTxt = key === 'crit' ? `${(Math.abs(d) * 100).toFixed(1).replace('.', ',')}%` : Math.abs(d);
      const delta = other && Math.abs(d) > 1e-6 ? `<em class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${dTxt}</em>` : '';
      out.push(`<span class="${v ? '' : 'muted'}">${name} ${v ? '+' + fmt(v) : '—'}</span>${delta}`);
    }
    return out;
  }
  cmpSummary(c) {
    const { pv } = c, rows = [];
    const pctTxt = (r) => `${r > 0 ? '▲' : '▼'} ${(Math.abs(r) * 100).toFixed(1).replace('.', ',')}%`;
    const line = (name, a, b, fmt, r) => { if (Math.abs(b - a) < 1e-6) return; const d = r ?? (a ? b / a - 1 : 1); rows.push(`<div><span>${name}</span><span class="muted">${fmt(a)} → </span><b>${fmt(b)}</b><em class="${b > a ? 'up' : 'down'}">${pctTxt(d)}</em></div>`); };
    const n = (x) => Math.round(x), p = (x) => `${Math.round(x * 100)}%`;
    line('Урон в секунду', pv.dps[0], pv.dps[1], n, c.dps);
    line('Живучесть', pv.ehp[0], pv.ehp[1], n, c.ehp);
    line('Атака', pv.now.atk, pv.next.atk, n);
    line('Здоровье', pv.now.maxHp, pv.next.maxHp, n);
    line('Защита', pv.now.def, pv.next.def, n);
    line('Мана', pv.now.maxMp, pv.next.maxMp, n);
    line('Шанс крита', pv.now.crit, pv.next.crit, p, pv.next.crit - pv.now.crit);
    return `<div class="cmp-sum"><div class="cmp-head">Если надеть${c.worn && (c.pv.slot === 'ring1' || c.pv.slot === 'ring2') ? ` (вместо ${c.pv.slot === 'ring1' ? 'первого' : 'второго'} кольца)` : ''}<span class="verdict ${c.verdict[0]}">${c.verdict[1]}</span></div>${rows.join('') || '<p class="muted">Показатели не изменятся.</p>'}</div>`;
  }
  itemCard(it, other, tag) {
    const { P } = this.g, [rn, rc] = rarity(it), low = P.level < it.level;
    const forge = it.slot === 'weapon' && (it.up || 0) >= 3 ? '<br>' + forgeLines(it).filter((l) => l.includes('good')).join('<br>') : '';
    const mods = modLines(it);
    return `<div class="cmp-card${tag ? ' worn' : ''}">${tag ? `<small class="cmp-tag">${tag}</small>` : ''}<b style="color:${rc}">${it.name}${it.up ? ` +${it.up}` : ''}</b><i>${rn} · ${it.baseName ? it.baseName + ' · ' : ''}${SLOT_NAMES[it.slot]}</i>`
      + `<div class="cmp-lines">${this.itemLinesVs(it, other).join('<br>')}</div>${mods.length ? `<div class="cmp-mods">${mods.map((l) => `<span class="mod">${l}</span>`).join('<br>')}</div>` : ''}${it.cls ? `<span class="${it.cls === P.clsId ? 'muted' : 'bad'}">Только ${CLASSES[it.cls].name.toLowerCase()}</span><br>` : ''}${setHint(it, P.equip)}${forge}`
      + `${low ? `<u>Требуется уровень ${it.level}.</u>` : `<span class="muted">Требуется уровень ${it.level}</span>`}</div>`;
  }
  itemTip(it, worn) {
    const { P } = this.g, [rn, rc] = rarity(it), low = P.level < it.level;
    const c = worn ? null : this.compareInfo(it);
    if (!c) return `<b style="color:${rc}">${it.name}${it.up ? ` +${it.up}` : ''}</b><i>${rn} · ${it.baseName ? it.baseName + ' · ' : ''}${SLOT_NAMES[it.slot]}${worn ? ' · надето' : ''}</i>${this.itemStats(it).join('<br>')}${setHint(it, P.equip)}${it.slot === 'weapon' && (it.up || 0) >= 3 ? '<br>' + forgeLines(it).filter((l) => l.includes('good')).join('<br>') : ''}${low ? `<u>Требуется уровень ${it.level}.</u>` : `<br><span class="muted">Требуется уровень ${it.level}</span>`}`;
    const cards = this.itemCard(it, c.worn) + (c.worn ? this.itemCard(c.worn, null, 'Надето') : `<div class="cmp-card worn empty"><small class="cmp-tag">Надето</small><p class="muted">${SLOT_NAMES[it.slot]}: ячейка пуста</p></div>`);
    const why = c.alien ? `<p class="bad cmp-why">Надеть нельзя: вещь для класса «${CLASSES[it.cls].name}».</p>` : c.low ? `<p class="bad cmp-why">Надеть можно с ${it.level} уровня.</p>` : '';
    return `<div class="cmp-wrap">${cards}</div>${this.cmpSummary(c)}${why}`;
  }
  // значок на ячейке рюкзака: ▲ лучше надетого, ▼ хуже, замок — пока нельзя надеть
  cmpMark(it) {
    const c = this.compareInfo(it);
    if (!c) return '';
    if (!c.usable) return '<span class="cmp-mark lock" title="Пока нельзя надеть">✕</span>';
    if (c.verdict[0].startsWith('up') || c.verdict[0] === 'mix up') return '<span class="cmp-mark up" title="Лучше надетого">▲</span>';
    if (c.verdict[0].startsWith('down') || c.verdict[0] === 'mix down') return '<span class="cmp-mark down" title="Хуже надетого">▼</span>';
    return '';
  }
  itemCell(it, onClick, selected, mark = '') {
    const e = el('button', 'cell has', `${itemArt(it)}${it.up ? `<span class="n">+${it.up}</span>` : ''}${mark}`);
    e.type = 'button';
    e.setAttribute('aria-label', it.name);
    e.style.setProperty('--rar', rarity(it)[1]);
    if (selected) e.classList.add('sel');
    e.addEventListener('click', onClick);
    return e;
  }

  // ----- рюкзак (I) -------------------------------------------------------------------
  invEntries() {
    const { P } = this.g, out = [], tab = this.invTab;
    if (tab === 'all' || tab === 'gear') for (const it of P.bag) out.push({ type: 'item', it, key: `i${it.uid}` });
    if (tab === 'all' || tab === 'use') {
      if (P.hpPotions > 0) out.push({ type: 'potion', kind: 'hp', n: P.hpPotions, key: 'php' });
      if (P.mpPotions > 0) out.push({ type: 'potion', kind: 'mp', n: P.mpPotions, key: 'pmp' });
    }
    if (tab === 'all' || tab === 'mat') for (const [id, n] of Object.entries(P.mats)) if (n > 0) out.push({ type: 'mat', id, n, key: `m${id}` });
    return out;
  }
  renderInv() {
    const { P, actions } = this.g, list = this.invEntries(), bag = $('bag'), det = $('inv-detail');
    for (const b of $('inv-tabs').children) b.classList.toggle('on', b.dataset.tab === this.invTab);
    $('inv-fill').textContent = `Снаряжение ${P.bag.length} / ${CONFIG.bagSize}`;
    const cur = list.find((e) => e.key === this.sel) ?? null;
    bag.textContent = '';
    const total = Math.max(36, Math.ceil(list.length / 6) * 6);
    for (let i = 0; i < total; i++) {
      const en = list[i];
      if (!en) { bag.appendChild(el('div', 'cell')); continue; }
      const pick = () => { this.sel = en.key; this.renderInv(); };
      let c;
      if (en.type === 'item') {
        c = this.itemCell(en.it, pick, en === cur, this.cmpMark(en.it));
        c.addEventListener('dblclick', () => actions.equip(en.it));
        c.addEventListener('contextmenu', (e) => { if (this.g.stash?.()?.isOpen()) { e.preventDefault(); this.g.stash().put(en.it); } });      // правый щелчок: в общий сундук (js/stash.js)
        this.tip(c, () => this.itemTip(en.it));
      } else {
        c = el('button', 'cell has', `${art(en.type === 'potion' ? en.kind : en.id)}<span class="n">${en.n}</span>`);
        c.type = 'button';
        c.setAttribute('aria-label', en.type === 'mat' ? MATS[en.id].name : en.kind === 'hp' ? 'Зелье здоровья' : 'Зелье маны');
        if (en === cur) c.classList.add('sel');
        c.addEventListener('click', pick);
        if (en.type === 'potion') { c.addEventListener('dblclick', () => actions.usePotion(en.kind)); this.tip(c, () => this.slotTip({ kind: en.kind, key: en.kind === 'hp' ? 'Z' : 'X' })); }
        else this.tip(c, () => `<b>${MATS[en.id].name}</b><i>Обычная · материал</i>${en.id === 'shard' ? 'Нужны кузнецу для улучшения оружия.' : `Кузнец купит по ${MATS[en.id].price} монет.`}`);
      }
      bag.appendChild(c);
    }
    det.textContent = '';
    if (!cur) { det.innerHTML = '<p class="muted">Наведите на предмет, чтобы увидеть свойства. Выберите его, чтобы надеть или использовать.</p>'; return; }
    const acts = el('div', 'acts'), btn = (label, fn, off, cls = 'btn gold') => { const b = el('button', cls, label); b.type = 'button'; b.disabled = !!off; b.onclick = fn; acts.appendChild(b); };
    if (cur.type === 'item') {
      const it = cur.it, [rn, rc] = rarity(it), low = P.level < it.level;
      const cmp = this.compareInfo(it);
      det.innerHTML = `<h4 style="color:${rc}">${it.name}${it.up ? ` +${it.up}` : ''}</h4><p class="${low ? 'bad' : 'muted'} small">${rn} · ${SLOT_NAMES[it.slot]} · требуется ур. ${it.level}</p><p>${this.itemStats(it).join('<br>')}${setHint(it, P.equip)}</p>${cmp ? this.cmpSummary(cmp) : ''}`;
      const alien = it.cls && it.cls !== P.clsId;
      btn(alien ? `Для класса ${CLASSES[it.cls].name}` : low ? `Нужен ур. ${it.level}` : 'Надеть', () => actions.equip(it), low || alien);
      if (this.g.stash?.()?.isOpen()) btn('В сундук', () => { this.sel = null; this.g.stash().put(it); }, false, 'btn');
    } else if (cur.type === 'potion') {
      const hp = cur.kind === 'hp', c = CONFIG.potion[cur.kind];
      det.innerHTML = `<h4>${hp ? 'Зелье здоровья' : 'Зелье маны'} ×${cur.n}</h4><p class="muted small">Обычная · расходник · клавиша ${hp ? 'Z' : 'X'}</p><p>Восстанавливает ${Math.round(c.heal * 100)}% ${hp ? 'здоровья' : 'маны'}.</p>`;
      btn('Использовать', () => actions.usePotion(cur.kind), hp ? P.hp >= P.stats.maxHp : P.mp >= P.stats.maxMp);
    } else {
      det.innerHTML = `<h4>${MATS[cur.id].name} ×${cur.n}</h4><p class="muted small">Обычная · материал</p><p>${cur.id === 'shard' ? 'Нужны кузнецу для улучшения оружия.' : `Кузнец в городе купит всё за ${cur.n * MATS[cur.id].price} монет.`}</p>`;
    }
    det.insertAdjacentHTML('afterbegin', `<div class="item-picture">${art(cur.it?.base ?? cur.kind ?? cur.id)}</div>`);
    det.appendChild(acts);
  }

  // ----- персонаж (P) -----------------------------------------------------------------
  renderChar() {
    const { P, actions } = this.g, s = P.stats;
    $('char-name').textContent = P.name;
    $('char-sub').textContent = `${P.cls.name} · уровень ${P.level}`;
    const slotCell = (slot) => {
      const it = P.equip[slot];
      let c;
      if (it) { c = this.itemCell(it, () => { this.csel = slot; this.renderChar(); }, this.csel === slot); this.tip(c, () => this.itemTip(it, true)); }
      else { c = el('button', 'cell', `${art('slot-' + (slot === 'ring1' || slot === 'ring2' ? 'ring' : slot), 'empty-art')}<span class="lbl">${SLOT_NAMES[slot]}</span>`); c.type = 'button'; c.style.cursor = 'pointer'; if (this.csel === slot) c.classList.add('sel'); c.addEventListener('click', () => { this.csel = slot; this.renderChar(); }); }
      return c;
    };
    $('eq-left').replaceChildren(...EQUIP_SLOTS.slice(0, 8).map(slotCell));
    $('eq-right').replaceChildren(...EQUIP_SLOTS.slice(8).map(slotCell));
    const need = xpToNext(P.level), row = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`, hd = (t) => `<div class="hd">${t}</div>`;
    $('stats').innerHTML = hd('Развитие') + row('Уровень', P.level) + row('Опыт', P.level >= MAX_LEVEL ? 'предел' : profGate(P) ? 'ждёт профессии' : `${P.xp} / ${need}`) + row('Очки умений', P.sp)
      + hd('Нападение') + row('Атака', Math.round(s.atk)) + row('Шанс крита', `${Math.round(s.crit * 100)}%`) + row('Удар раз в', `${s.attackInterval.toFixed(2)} с`)
      + hd('Защита') + row('Здоровье', Math.round(s.maxHp)) + row('Защита', Math.round(s.def)) + row('Мана', Math.round(s.maxMp))
      + hd('Прочее') + row('Скорость бега', s.speed) + row('Монеты', P.coins)
      + hd('Мастерство') + Object.entries(CRAFTS).map(([k, c]) => row(c.name, `ур. ${P.crafts[k].lv} · ${P.crafts[k].xp}/${craftNeed(P.crafts[k].lv)}`)).join('');
    const d = $('char-detail'), it = P.equip[this.csel];
    d.textContent = '';
    const acts = el('div', 'acts'), btn = (label, fn) => { const b = el('button', 'btn', label); b.type = 'button'; b.onclick = fn; acts.appendChild(b); };
    if (it) {
      const [rn, rc] = rarity(it);
      d.innerHTML = `<h4 style="color:${rc}">${it.name}${it.up ? ` +${it.up}` : ''}</h4><p class="muted small">${rn} · ${SLOT_NAMES[it.slot]}</p><p>${this.itemStats(it).join('<br>')}${setHint(it, P.equip)}</p>`;
      btn('Снять', () => actions.unequip(this.csel));
    } else d.innerHTML = `<h4>${SLOT_NAMES[this.csel]}</h4><p class="muted">Ячейка пуста.</p>`;
    btn('Открыть рюкзак', () => this.openWin('inv'));
    d.appendChild(acts);
  }

  // ----- умения (K) -------------------------------------------------------------------
  renderSkills() {
    const { P, actions } = this.g, list = $('sk-list'), det = $('sk-detail');
    $('sk-sp').textContent = `Очки умений: ${P.sp}`;
    list.textContent = '';
    if (SKILLS[this.ssel].cls && SKILLS[this.ssel].cls !== P.clsId) this.ssel = P.cls.slots[0];
    const ids = Object.keys(SKILLS).filter((k) => (!SKILLS[k].cls || SKILLS[k].cls === P.clsId) && (!SKILLS[k].learn?.prof || SKILLS[k].learn.prof === P.prof?.branch)).sort((a, b) => (SKILLS[a].type === 'passive') - (SKILLS[b].type === 'passive'));
    for (const id of ids) {
      const s = SKILLS[id], known = P.skills.includes(id), slot = P.bar.indexOf(id);
      const sub = s.type === 'passive' ? 'пассивное' : slot >= 0 && known ? `слот ${BAR_LABELS[slot]}` : 'активное';
      const r = el('button', `srow${known ? '' : ' no'}${id === this.ssel ? ' on' : ''}`, `<span class="ic">${skillArt(id)}</span><span><b>${s.name}${known ? '' : art('locked', 'flat locked-art')}</b><small>${known ? sub : 'не изучено'}</small></span>`);
      r.type = 'button';
      r.addEventListener('click', () => { this.ssel = id; this.renderSkills(); });
      list.appendChild(r);
    }
    const id = this.ssel, s = SKILLS[id], known = P.skills.includes(id), passive = s.type === 'passive';
    det.innerHTML = `<h4>${s.name}</h4><p class="muted small">${passive ? 'Пассивное умение' : `Мана ${s.mp} · перезарядка ${s.cd} с`}</p><p>${s.desc}</p>`;
    if (!known) {
      const l = s.learn ?? {};
      det.appendChild(el('p', 'bad', l.prof ? `Умение профессии: откроется на ступени ${l.rank} (ур. ${PROF_LEVELS[l.rank - 1]}).` : l.trial ? `Награда за испытание профессии у наставника (с ур. ${PROF_LEVELS[0]}).` : `Не изучено. Наставник в городе: с ур. ${l.level}, ${l.sp} SP.`));
    } else if (passive) det.appendChild(el('p', 'good', 'Изучено и действует постоянно.'));
    else {
      det.appendChild(el('h5', '', 'Быстрый слот'));
      const grid = el('div'); grid.id = 'sk-assign';
      for (let i = 0; i < 12; i++) {
        const cur = P.bar[i], b = el('button', `asg${cur === id ? ' cur' : ''}`, `<kbd>${BAR_LABELS[i]}</kbd>${cur ? skillArt(cur) : ''}`);
        b.type = 'button';
        b.setAttribute('aria-label', `Назначить в слот ${BAR_LABELS[i]}`);
        b.addEventListener('click', () => actions.setBar(i, id));
        grid.appendChild(b);
      }
      det.appendChild(grid);
      const at = P.bar.indexOf(id);
      det.appendChild(el('p', 'muted small', at >= 0 ? `Сейчас в слоте ${BAR_LABELS[at]}. Щёлкните другой слот, чтобы переставить.` : 'Щёлкните слот, чтобы назначить умение.'));
      if (at >= 0) { const b = el('button', 'btn', 'Убрать из слота'); b.type = 'button'; b.onclick = () => actions.clearBar(at); det.appendChild(b); }
    }
  }
}
