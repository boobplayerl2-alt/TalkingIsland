// ============================================================================
//  ИНТЕРФЕЙС. Боевой экран: портрет и шкалы слева сверху, мини-карта и задания
//  справа сверху, 12 быстрых слотов снизу по центру, чат слева снизу.
//  Окна: рюкзак (I), персонаж (P), умения (K), карта (M), журнал (J).
// ============================================================================
import { FORGE, forgeChance, forgeLines, rankOf, ladderOf, nextRank, reforgeCost, elementOf } from './forge.js';
import { STABLE } from './mount.js';
import { CONFIG, SKILLS, ITEMS, SHOP, MATS, QUESTS, BOARD_QUESTS, ZONES, ROADS, LAIRS, CAMP, BOSSES, SLOT_NAMES, MAX_LEVEL, CITY_SPOTS, EQUIP_SLOTS, QUALITY, CLASSES, BROOK, PONDS, HAMLETS, STORY, CRAFTS, craftNeed,
  xpToNext, zoneAt, onIsland } from './data.js';
import { MAP_VIEW } from './world.js';
<<<<<<< Updated upstream
=======
import { groundH } from './terrain.js';
import { DNG } from './dungeon.js';
import { castleMini, castleBannerAction } from './castle.js';
import { art, itemArt, skillArt, paintIcon } from './icons.js';
import { makeIslandMap } from './island-map.js';
import { setHint } from './sets.js';
>>>>>>> Stashed changes

const $ = (id) => document.getElementById(id);
const pct = (v, max) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rewardText = (r) => [r.coins && `${r.coins} монет`, r.xp && `${r.xp} опыта`, r.sp && `${r.sp} SP`, r.skill && (r.skill === 'class' ? 'пятое умение класса' : `приём «${SKILLS[r.skill].name}»`)].filter(Boolean).join(' · ');

// Иконки: цветной фон и светлый силуэт. Умение узнаётся по форме и направлению движения.
const FLASK = (liq) => `<path d="M19 5h10v4h-2v9l9 15a6 6 0 0 1-5 9H17a6 6 0 0 1-5-9l9-15V9h-2z" fill="#fff" opacity=".88"/><path d="M17.5 27h13l5 8.5a3.5 3.5 0 0 1-3 5.5h-17a3.5 3.5 0 0 1-3-5.5z" fill="${liq}"/>`;
const AXE = '<path d="M22 5h4v39h-4z" fill="#c9a26a"/><path d="M26 9c9-2 16 3 16 12-5-4-10-5-16-3zM22 9c-9-2-16 3-16 12 5-4 10-5 16-3z" fill="#f1f4f8"/>';
const ART = {
  cleave: ['#ff9a3d', '#5a1708', '<path d="M7 41C8 19 23 7 43 6 31 13 23 24 22 41z" fill="#fff4d8"/><path d="M4 29C7 17 16 8 30 5" stroke="#ffd08a" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".75"/>'],
  charge: ['#ffd45a', '#5a3508', '<path d="M24 9l20 15-20 15 4-11H17v-8h11z" fill="#fff8e0"/><path d="M3 16h12M2 24h10M3 32h12" stroke="#ffe9a8" stroke-width="3" stroke-linecap="round"/>'],
  whirlwind: ['#ff7a4a', '#4a0e12', '<g fill="#ffe6c8"><path d="M24 5a19 19 0 0 1 19 19h-7a12 12 0 0 0-12-12z"/><path d="M24 5a19 19 0 0 1 19 19h-7a12 12 0 0 0-12-12z" transform="rotate(120 24 24)"/><path d="M24 5a19 19 0 0 1 19 19h-7a12 12 0 0 0-12-12z" transform="rotate(240 24 24)"/></g><circle cx="24" cy="24" r="3.5" fill="#fff"/>'],
  earthshatter: ['#ff6a2a', '#3a0d06', '<path d="M3 43l10-18 6 9 5-27 5 27 6-12 10 21z" fill="#ffe2b8"/><path d="M24 29l-3 6 4 3-2 5M14 36l-3 7M34 34l3 9" stroke="#5a1708" stroke-width="2" fill="none"/>'],
  rage: ['#ff4a3a', '#3a0606', '<path d="M24 4c3 10 14 14 14 26a14 14 0 0 1-28 0c0-7 4-11 7-14 0 6 2 9 5 9 1-8-2-13 2-21z" fill="#ffd9a0"/><path d="M24 24c2 5 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-5 1-8z" fill="#ff5a2a"/>'],
  dash: ['#6ac0ff', '#0c2a4a', '<path d="M7 9h8l12 15-12 15H7l12-15z" fill="#e8f6ff" opacity=".55"/><path d="M21 9h8l12 15-12 15h-8l12-15z" fill="#fff"/>'],
  hp: ['#ff6a5a', '#4a0c0c', FLASK('#e2392c')],
  mp: ['#5aa2ff', '#0c1c4a', FLASK('#2f7fe0')],
  weapon: ['#8d97a6', '#1c2026', AXE],
  armor: ['#9a8f7a', '#221e18', '<path d="M11 7l9 4h8l9-4 6 11-7 4v19H12V22l-7-4z" fill="#eef0f3"/><path d="M24 11v30M12 28h24" stroke="#6b7078" stroke-width="2"/>'],
  toughness: ['#7fbf7a', '#12301a', '<path d="M24 5l16 6v12c0 10-7 17-16 21C15 40 8 33 8 23V11z" fill="#eaf7e8"/><path d="M24 15v16M16 23h16" stroke="#2c6a36" stroke-width="4"/>'],
  bloodlust: ['#e04a5a', '#3a0612', '<path d="M24 5c8 12 13 18 13 26a13 13 0 0 1-26 0c0-8 5-14 13-26z" fill="#ffe1e1"/><path d="M17 31a7 7 0 0 0 7 7" stroke="#b01c2c" stroke-width="3" fill="none" stroke-linecap="round"/>'],
  mastery: ['#e0b85a', '#3a2a08', AXE],
  poison: ['#8fd45a', '#16300c', '<path d="M24 5c8 12 13 18 13 26a13 13 0 0 1-26 0c0-8 5-14 13-26z" fill="#efffe0"/><circle cx="20" cy="30" r="3" fill="#3f8a1c"/><circle cx="28" cy="34" r="2" fill="#3f8a1c"/>'],
  rest: ['#ffb45a', '#3a1c06', '<path d="M24 6c2 8 10 11 10 20a10 10 0 0 1-20 0c0-5 3-8 5-10 0 4 1 6 3 6 1-6-1-10 2-16z" fill="#fff0c8"/><path d="M8 42l32-6M8 36l32 6" stroke="#c9a26a" stroke-width="4" stroke-linecap="round"/>'],
  offhand: ['#8d97a6', '#1c2026', '<path d="M24 5l15 5v13c0 10-6 16-15 20C15 39 9 33 9 23V10z" fill="#eef0f3"/><path d="M24 9v30" stroke="#6b7078" stroke-width="2"/>'],
  helmet: ['#9a8f7a', '#221e18', '<path d="M9 30c0-13 6-21 15-21s15 8 15 21v7H29V27H19v10H9z" fill="#eef0f3"/><path d="M24 9v12" stroke="#6b7078" stroke-width="2"/>'],
  shoulders: ['#9a8f7a', '#221e18', '<path d="M4 30c1-11 8-18 18-18v20H8z" fill="#eef0f3"/><path d="M44 30c-1-11-8-18-18-18v20h14z" fill="#d8dbe0"/>'],
  gloves: ['#9a8f7a', '#221e18', '<path d="M14 42V24l-4-8 4-3 4 7V8h5v12h2V6h5v14h2V10h5v18c0 6-3 10-7 14z" fill="#eef0f3"/>'],
  belt: ['#9a7a4c', '#241a0e', '<path d="M3 19h42v10H3z" fill="#e8d6b0"/><path d="M18 16h12v16H18z" fill="none" stroke="#fff" stroke-width="3"/>'],
  legs: ['#9a8f7a', '#221e18', '<path d="M12 6h24l-2 36h-8l-2-22-2 22h-8z" fill="#eef0f3"/>'],
  boots: ['#9a7a4c', '#241a0e', '<path d="M14 6h12v22l14 6v8H14z" fill="#f0e2c4"/><path d="M14 36h26" stroke="#6a5030" stroke-width="2.5"/>'],
  cloak: ['#7a5a9a', '#1e1428', '<path d="M17 6h14l8 36H9z" fill="#efe6ff"/><path d="M17 6c2 5 12 5 14 0" stroke="#5a3a7a" stroke-width="3" fill="none"/>'],
  necklace: ['#5aa2c0', '#0e2430', '<path d="M10 8c0 16 6 24 14 24s14-8 14-24" fill="none" stroke="#fff" stroke-width="3"/><path d="M24 30l6 7-6 7-6-7z" fill="#bff0ff"/>'],
  earring: ['#c0a25a', '#30240e', '<circle cx="24" cy="14" r="6" fill="none" stroke="#fff" stroke-width="3"/><path d="M24 20l7 12a7 7 0 0 1-14 0z" fill="#ffe9a8"/>'],
  ring: ['#c0a25a', '#30240e', '<circle cx="24" cy="29" r="12" fill="none" stroke="#fff" stroke-width="4.5"/><path d="M24 4l7 8-7 7-7-7z" fill="#ffd0d0"/>'],
  bracelet: ['#c0a25a', '#30240e', '<ellipse cx="24" cy="24" rx="17" ry="11" fill="none" stroke="#fff" stroke-width="5"/><circle cx="24" cy="13" r="4" fill="#bff0ff"/>'],
  mat: ['#a08a6a', '#241c12', '<path d="M17 12h14l-3 6c8 4 11 10 11 16 0 6-5 9-15 9S9 40 9 34c0-6 3-12 11-16z" fill="#f0e2c4"/><path d="M18 18h12" stroke="#6a5030" stroke-width="2.5"/>'],
};
const art = (id) => {
  const [a, b, body] = ART[id] ?? ART.mat;
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><defs><radialGradient id="ag-${id}" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="48" height="48" fill="url(#ag-${id})"/>${body}</svg>`;
};
const skillArt = (id) => art(ART[id] ? id : SKILLS[id].icon);
const rarity = (it) => (ITEMS[it.base].price === 0 && it.level > 1 ? QUALITY[3] : QUALITY[it.q || 0]).slice(0, 2);       // именные вещи боссов всегда эпические
const wornSlot = (P, it) => (it.slot === 'ring' ? (P.equip.ring1 && !P.equip.ring2 ? 'ring2' : 'ring1') : it.slot);
const BAR_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
const WINS = { inv: 'inv', char: 'char', skills: 'skillwin', map: 'bigmap', quests: 'questlog', help: 'help' };
const CENTER = ['char', 'skills', 'map', 'quests', 'help'];       // окна по центру экрана: открыто только одно
const INV_TABS = [['all', 'Все'], ['gear', 'Снаряжение'], ['use', 'Расходники'], ['mat', 'Материалы']];
<<<<<<< Updated upstream
=======
const MENU_ICONS = { inv: 'bag', skills: 'skills', map: 'map', quests: 'journal', help: 'help' };
const SERVICE_ICONS = { alchemist: 'hp', armorer: 'gear', smith: 'smith', mentor: 'skills', cartographer: 'cartographer', dungeon: 'teleport' };
const MAP_SERVICES = NPCS.filter(n => n.at === 'city' && SERVICE_ICONS[n.role])
  .map(n => [SERVICE_ICONS[n.role], n.x + CONFIG.city.x, n.z + CONFIG.city.z]);
MAP_SERVICES.push(['board', CITY_SPOTS.board.x, CITY_SPOTS.board.z]);
MAP_SERVICES.push(['camp', STABLE.x, STABLE.z]);                // конюшня (js/mount.js)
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
  stable: { height: 2.8, name: () => 'Конюшня', action: (o) => (o.mounted ? 'Спешиться' : o.owned ? 'Сесть верхом' : 'Взять лошадь'), icon: () => 'camp' },
  tport: { height: 4.6, name: (o) => o.portal.name, action: (o) => o.portal.open ? 'Телепорт' : `Открыть за ${o.portal.price} монет`, icon: () => 'teleport' },
};
>>>>>>> Stashed changes

export class UI {
  constructor(game) {
    this.g = game;
    this.stack = [];              // открытые окна, верхнее последним: Esc закрывает его
    this.dialog = null;
    this.sel = null; this.invTab = 'all'; this.csel = 'weapon'; this.ssel = 'cleave';
    this.slots = []; this.tick = 0; this.buffKey = ''; this.mapBase = null; this.tipEl = null; this.tipFn = null;
    this.rescale();
    window.addEventListener('resize', () => this.rescale());
    this.buildBar();
    this.renderBar();
    $('pf-name').textContent = game.P.name;
    $('btn-bag').addEventListener('click', () => this.toggleWin('inv'));
    $('btn-menu').addEventListener('click', () => $('menu').classList.toggle('hidden'));
    $('mm').addEventListener('click', () => this.toggleWin('map'));
    for (const b of document.querySelectorAll('#menu [data-win]')) b.addEventListener('click', () => { $('menu').classList.add('hidden'); this.toggleWin(b.dataset.win); });
    for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => this.closeWin(b.dataset.close));
    $('reset').addEventListener('click', () => {
      const r = $('reset');
      if (r.dataset.armed) game.actions.reset();
      else { r.dataset.armed = '1'; r.textContent = 'Нажмите ещё раз: стереть героя'; }
    });
    $('inv-tabs').innerHTML = INV_TABS.map(([id, t]) => `<button type="button" data-tab="${id}">${t}</button>`).join('');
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
    make($('quick'), { kind: 'none' }); make($('quick'), { kind: 'none' });
    make($('side'), { kind: 'weapon', run: () => this.toggleWin('char') });
    make($('side'), { kind: 'dash', key: 'Пробел', total: CONFIG.dash.cd, run: actions.dash }).ico.innerHTML = art('dash');
    for (let i = 0; i < 12; i++) make($('slots'), { kind: 'skill', i, key: BAR_LABELS[i], run: () => actions.castSlot(i) });
  }
  // Что лежит в слотах: вызывается при смене назначений и снаряжения
  renderBar() {
    const { P } = this.g;
    for (const sl of this.slots) {
      const id = sl.kind === 'skill' ? P.bar[sl.i] : sl.kind === 'weapon' ? (P.equip.weapon ? 'weapon' : null) : sl.kind === 'none' ? null : sl.kind;
      if (id === sl.shown) continue;
      sl.shown = id;
      if (sl.kind === 'skill') sl.ico.innerHTML = id ? skillArt(id) : '';
      if (sl.kind === 'weapon') sl.ico.innerHTML = id ? art('weapon') : '';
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
      : P.mp < s.mp ? `Не хватает маны: нужно ${s.mp}, есть ${Math.floor(P.mp)}.`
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
    $('xp-fill').style.width = cap ? '100%' : pct(P.xp, need);
    $('xp-text').textContent = cap ? `Уровень ${MAX_LEVEL}: предел острова · SP ${P.sp}` : `Опыт ${P.xp} / ${need} · SP ${P.sp}`;
    $('coins').textContent = P.coins;

    for (const sl of this.slots) {
      let left = 0, total = sl.total || 1, dim = false, locked = false;
      if (sl.kind === 'hp') { left = P.potionCd; dim = P.hpPotions === 0; sl.cnt.textContent = P.hpPotions; }
      else if (sl.kind === 'mp') { left = P.mpPotionCd; dim = P.mpPotions === 0; sl.cnt.textContent = P.mpPotions; }
      else if (sl.kind === 'dash') left = P.dashCd;
      else if (sl.kind === 'skill') {
        const id = P.bar[sl.i];
        if (id) { const sk = SKILLS[id]; left = P.cds[id] || 0; total = sk.cd; locked = !P.skills.includes(id); dim = !locked && P.mp < sk.mp; }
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
        const html = `${t.tpl.name}<small style="color:${col}">ур. ${t.level}</small>`;
        if (np.dataset.h !== html) { np.innerHTML = html; np.dataset.h = html; }
        np.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
        shown = true;
      }
    }
    np.classList.toggle('hidden', !shown);

    // подсказка взаимодействия рядом с объектом
    const pr = $('prompt'), o = !this.dialog && !P.dead && !P.interact ? this.g.nearInteract() : null;
    if (o) {
      const p = this.g.screenOf(o, 1.5);
      $('prompt-text').textContent = o.kind === 'node' ? o.label : o.kind === 'fire' ? 'Отдохнуть' : o.kind === 'board' ? 'Открыть' : 'Говорить';
      pr.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(1.4em, -50%)`;
    }
    pr.classList.toggle('hidden', !o);

    const z = ZONES[G.zoneId];
    const zone = G.zone + (z?.lv && G.zone === z.name ? `<small>ур. ${z.lv[0]}–${z.lv[1]}</small>` : '');
    if (this.zoneHtml !== zone) { this.zoneHtml = zone; $('zone').innerHTML = zone; }
    $('death').classList.toggle('hidden', !P.dead);
    if (P.dead) $('death-count').textContent = Math.ceil(P.respawnT);
    this.tick++;
    if (this.tick % 10 === 0) { this.renderBuffs(); if (this.tipEl) this.showTip(); }
    if (this.tick % 30 === 0) { this.renderTracker(); if (this.isOpen('map')) this.drawMap(); }
  }
  renderBuffs() {
    const { P } = this.g, list = [];
    if (P.rageT > 0) list.push(['rage', Math.ceil(P.rageT)]);
    if (P.poisonT > 0) list.push(['poison', Math.ceil(P.poisonT)]);
    if (P.resting) list.push(['rest', '']);
    if (this.g.inSafe(P.pos)) list.push(['toughness', '']);
    const key = list.join('|');
    $('pf-state').textContent = P.resting ? 'отдых у огня' : this.g.inSafe(P.pos) ? 'мирная зона' : '';
    if (key === this.buffKey) return;
    this.buffKey = key;
    $('buffs').innerHTML = list.map(([id, n]) => `<span class="buff">${art(id)}<b>${n}</b></span>`).join('');
  }

  // ----- мини-карта: фрагмент местности вокруг героя ------------------------------
  drawMinimap() {
    const { P, G, world } = this.g;
    const c = $('minimap'), x = c.getContext('2d'), W = c.width, H = c.height, u = W / 300, cs = 9;
    const mx = (v) => (v - P.pos.x) * u + W / 2, mz = (v) => (v - P.pos.z) * u + H / 2;
    for (let py = 0; py < H; py += cs) for (let px = 0; px < W; px += cs) {
      const wx = P.pos.x + (px + cs / 2 - W / 2) / u, wz = P.pos.z + (py + cs / 2 - H / 2) / u;
      x.fillStyle = !onIsland(wx, wz) ? '#2c5f7c' : onIsland(wx, wz, 14) ? ZONES[zoneAt(wx, wz)].tint : '#c8b98a';
      x.fillRect(px, py, cs, cs);
    }
    x.fillStyle = 'rgba(10,12,14,0.3)'; x.fillRect(0, 0, W, H);
    // рельеф: холмы с тенью и светлой макушкой
    for (const h of world.hills ?? []) {
      const hx = mx(h.x), hz = mz(h.z), r = h.r * u;
      if (hx < -r || hx > W + r || hz < -r || hz > H + r) continue;
      x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.arc(hx + 1.2, hz + 1.6, r, 0, 7); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.14)'; x.beginPath(); x.arc(hx - 0.6, hz - 0.8, r * 0.8, 0, 7); x.fill();
    }
    x.lineCap = x.lineJoin = 'round';
    for (const road of ROADS) {
      x.strokeStyle = road.kind === 'stone' ? '#e0d8c0' : '#b09464'; x.lineWidth = road.kind === 'stone' ? 3 : 2;
      x.beginPath();
      road.pts.forEach(([px, pz], i) => { if (i === 0) x.moveTo(mx(px), mz(pz)); else x.lineTo(mx(px), mz(pz)); });
      x.stroke();
    }
    x.strokeStyle = '#5fd0cc'; x.lineWidth = 3; x.beginPath(); BROOK.forEach(([px, pz], i) => { if (i === 0) x.moveTo(mx(px), mz(pz)); else x.lineTo(mx(px), mz(pz)); }); x.stroke();
    x.fillStyle = '#5fd0cc'; for (const p of PONDS) { x.beginPath(); x.arc(mx(p.x), mz(p.z), p.r * u, 0, 7); x.fill(); }
    x.fillStyle = '#e8d9a8'; for (const h of HAMLETS) { x.fillRect(mx(h.x) - 4, mz(h.z) - 4, 4, 4); x.fillRect(mx(h.x) + 1, mz(h.z) - 1, 4, 4); }
    x.strokeStyle = '#efe9d8'; x.lineWidth = 2; x.fillStyle = 'rgba(232,226,210,0.2)';
    x.beginPath(); x.arc(mx(0), mz(0), CONFIG.city.r * u, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#ffe6a8';
    for (const g of world.gates) x.fillRect(mx(g.x) - 3, mz(g.z) - 3, 6, 6);
    for (const f of world.fires) { x.fillStyle = '#ff9a3c'; x.beginPath(); x.arc(mx(f.x), mz(f.z), 3.5, 0, 7); x.fill(); }
    for (const e of G.enemies) {
      if (!e.actor || e.state === 'dead') continue;
      x.fillStyle = e.boss ? '#ff3a2a' : '#e0503f';
      const r = e.boss ? 4 : 1.8;
      x.fillRect(mx(e.pos.x) - r, mz(e.pos.z) - r, r * 2, r * 2);
    }
    // метки целей: ромб, прижатый к краю, если цель за пределами фрагмента
    const stg = this.g.storyTarget();
    for (const m of [...this.questMarks(), ...(stg ? [{ x: stg.x, z: stg.z, color: '#ffd76a' }] : [])]) {
      const px = Math.max(9, Math.min(W - 9, mx(m.x))), py = Math.max(9, Math.min(H - 9, mz(m.z)));
      x.fillStyle = m.color; x.strokeStyle = '#000'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(px, py - 6); x.lineTo(px + 6, py); x.lineTo(px, py + 6); x.lineTo(px - 6, py); x.closePath(); x.fill(); x.stroke();
    }
    // стрелка направления героя
    const ry = P.actor.root.rotation.y, dx = Math.sin(ry), dz = Math.cos(ry), cx = W / 2, cy = H / 2;
    x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(cx + dx * 9, cy + dz * 9); x.lineTo(cx - dx * 5 - dz * 6, cy - dz * 5 + dx * 6); x.lineTo(cx - dx * 2, cy - dz * 2); x.lineTo(cx - dx * 5 + dz * 6, cy - dz * 5 - dx * 6); x.closePath(); x.fill(); x.stroke();
  }
  questMarks() {
    const { P } = this.g, out = [];
    for (const id of this.tracked()) {
      const q = QUESTS[id], st = P.quests[id];
      if (st.s === 'ready') out.push(id === 'trial' ? { x: 0, z: 0, color: '#8fd47a' } : { x: CITY_SPOTS.board.x, z: CITY_SPOTS.board.z, color: '#8fd47a' });
      else if (q.goal.reach) out.push({ x: 0, z: Math.hypot(P.pos.x, P.pos.z) > CONFIG.city.r + 10 ? CONFIG.city.r : 0, color: '#ffd76a' });
      else if (q.goal.boss) { const l = LAIRS[BOSSES[q.goal.boss].lair]; out.push({ x: l.x, z: l.z, color: '#ff5a48' }); }
    }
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
    this.hideTip();
    return true;
  }
  toggleWin(n) { if (this.isOpen(n)) this.closeWin(n); else this.openWin(n); }
  closeTop() {
    if (!$('menu').classList.contains('hidden')) { $('menu').classList.add('hidden'); return true; }
    const n = this.stack[this.stack.length - 1];
    return n ? this.closeWin(n) : false;
  }
  closeAll() { let any = false; while (this.stack.length) { this.closeWin(this.stack[this.stack.length - 1]); any = true; } return any; }
  renderWin(n) {
    if (n === 'inv') this.renderInv(); else if (n === 'char') this.renderChar(); else if (n === 'skills') this.renderSkills();
    else if (n === 'map') this.drawMap(); else if (n === 'quests') this.renderQuests(); else if (n === 'dialog') this.renderDialog();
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
  buildMapBase(S) {
    const c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d'), u = MAP_VIEW.size / S, step = 4, acc = {};
    for (let py = 0; py < S; py += step) for (let px = 0; px < S; px += step) {
      const wx = MAP_VIEW.cx - MAP_VIEW.size / 2 + (px + 2) * u, wz = MAP_VIEW.cz - MAP_VIEW.size / 2 + (py + 2) * u;
      if (!onIsland(wx, wz)) { x.fillStyle = '#24566f'; x.fillRect(px, py, step, step); continue; }
      const id = zoneAt(wx, wz);
      x.fillStyle = onIsland(wx, wz, 22) ? ZONES[id].tint : '#cdbd8c';
      x.fillRect(px, py, step, step);
      (acc[id] ??= [0, 0, 0]); acc[id][0] += px; acc[id][1] += py; acc[id][2]++;
    }
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, 0, S, S);
    this.zoneCenters = Object.fromEntries(Object.entries(acc).map(([id, [sx, sy, n]]) => [id, [sx / n, sy / n]]));
    return c;
  }
  drawMap() {
    const { P, world } = this.g, c = $('mapcanvas'), x = c.getContext('2d'), S = c.width, u = S / MAP_VIEW.size;
    const mx = (v) => (v - MAP_VIEW.cx + MAP_VIEW.size / 2) * u, mz = (v) => (v - MAP_VIEW.cz + MAP_VIEW.size / 2) * u;
    this.mapBase ??= this.buildMapBase(S);
    x.drawImage(this.mapBase, 0, 0);
    x.lineCap = x.lineJoin = 'round';
    for (const road of ROADS) {
      x.strokeStyle = road.kind === 'stone' ? '#f0e8d0' : '#c8a878'; x.lineWidth = road.kind === 'stone' ? 3 : 2;
      x.beginPath(); road.pts.forEach(([px, pz], i) => { if (i === 0) x.moveTo(mx(px), mz(pz)); else x.lineTo(mx(px), mz(pz)); }); x.stroke();
    }
    x.fillStyle = '#e8e2d2'; x.strokeStyle = '#1a1410'; x.lineWidth = 2;
    x.beginPath(); x.arc(mx(0), mz(0), CONFIG.city.r * u + 2, 0, 7); x.fill(); x.stroke();
    x.textAlign = 'center';
    const text = (t, px, py, size, color = '#fff') => { x.font = `600 ${size}px Georgia, serif`; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,0.75)'; x.strokeText(t, px, py); x.fillStyle = color; x.fillText(t, px, py); };
    for (const [id, [px, py]] of Object.entries(this.zoneCenters)) {
      const z = ZONES[id];
      if (!z.lv) continue;
      const dy = (id[0] === 'w' || id[0] === 'e') ? (Number(id[1]) % 2 ? -22 : 22) : 0;      // соседние подписи на западе и востоке разводим по высоте
      text(z.name, px, py + dy, 14); text(`ур. ${z.lv[0]}–${z.lv[1]}`, px, py + dy + 16, 12, '#ffe6a8');
    }
    text(CONFIG.city.name, mx(0), mz(0) - 26, 15, '#ffe6a8');
    for (const g of world.gates) { x.fillStyle = '#ffe6a8'; x.fillRect(mx(g.x) - 4, mz(g.z) - 4, 8, 8); x.strokeRect(mx(g.x) - 4, mz(g.z) - 4, 8, 8); }
    for (const f of world.fires) { x.fillStyle = '#ff9a3c'; x.beginPath(); x.arc(mx(f.x), mz(f.z), 5, 0, 7); x.fill(); x.stroke(); }
    text('Лагерь', mx(CAMP.x) + 34, mz(CAMP.z) + 5, 13);
    for (const b of Object.values(BOSSES)) {
      const l = LAIRS[b.lair], px = mx(l.x), py = mz(l.z);
      x.fillStyle = '#d8281a'; x.beginPath(); x.moveTo(px, py - 8); x.lineTo(px + 8, py); x.lineTo(px, py + 8); x.lineTo(px - 8, py); x.closePath(); x.fill(); x.stroke();
      text(`${b.name} · ${b.level}`, px, py - 13, 13, '#ffb9a8');
    }
    x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 2;
    x.beginPath(); x.arc(mx(P.pos.x), mz(P.pos.z), 6, 0, 7); x.fill(); x.stroke();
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
  hurt() { const v = $('vignette'); v.classList.remove('on'); void v.offsetWidth; v.classList.add('on'); }
  banner(text) { const b = $('banner'); b.textContent = text; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }

  // ----- задания: список под мини-картой и журнал (J) ----------------------------
  goalLine(id) {
    const q = QUESTS[id], st = this.g.P.quests[id];
    if (st.s === 'ready') return 'Вернитесь за наградой';
    if (st.s === 'done') return 'Выполнено';
    if (q.goal.reach) return 'Дойдите до площади города';
    if (q.goal.talk) return q.where;
    const n = `${Math.min(st.n, q.goal.n)}/${q.goal.n}`;
    if (q.goal.boss) return `Победите: ${BOSSES[q.goal.boss].name} ${n}`;
    return `Истребите монстров: ${ZONES[q.goal.zone].name} ${n}`;
  }
  tracked() { const { P } = this.g; return Object.keys(P.quests).filter((id) => P.quests[id].s !== 'done' && !P.untracked.includes(id)); }
  renderTracker() {
    const { P } = this.g;
    const html = this.tracked().slice(0, 4).map((id) =>
      `<div class="${P.quests[id].s === 'ready' ? 'ready' : QUESTS[id].goal.boss ? 'boss' : ''}"><i></i><b>${QUESTS[id].name}</b><span>${this.goalLine(id)}</span></div>`).join('');
    const nid = this.g.storyStep(), nq = nid && !P.quests[nid] ? QUESTS[nid] : null, giver = nq && this.g.storyNpc(nq.from);
    const offer = nq ? `<div><i></i><b>Новое задание: ${nq.name}</b><span>Подойдите к жителю: ${giver ? giver.def.name : 'он отмечен золотым столбом'}. Золотые стрелки на земле ведут к цели.</span></div>` : '';
    if (offer + html !== this.trackHtml) { this.trackHtml = offer + html; $('tracker').innerHTML = offer + html; }
  }
  renderQuests() {
    const { P, actions } = this.g, ids = Object.keys(P.quests), box = $('questlog-body');
    box.textContent = '';
    if (!ids.length) { box.innerHTML = '<p class="muted">Заданий пока нет. Поговорите с дозорным в лагере или загляните к доске поручений на площади.</p>'; return; }
    for (const id of ids) {
      const q = QUESTS[id], st = P.quests[id], on = !P.untracked.includes(id);
      const d = el('div', `q ${st.s}`, `<b>${q.name}</b><i>${st.s === 'done' ? 'выполнено' : st.s === 'ready' ? 'награда ждёт' : 'в работе'}</i><p>${this.goalLine(id)}</p><p class="muted small">${q.where} Награда: ${rewardText(q.reward)}</p>`);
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
    const head = (title, sub) => { const h = el('header', '', `<div><h3>${title}</h3><small class="muted">${sub}</small></div>`); const x = el('button', 'x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Закрыть'); x.onclick = () => this.closeDialog(); h.appendChild(x); box.appendChild(h); };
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
        row(`<b>${b.name}</b> <span class="${P.level < b.level ? 'bad' : 'muted'}">ур. ${b.level}</span><br><span class="small">${SLOT_NAMES[b.slot]} · ${stats}</span>`,
          `${b.price} монет`, () => actions.buyItem(id), P.coins < b.price);
      }
    };

    if (d.kind === 'fire') {
      head(d.fire.name, 'Костёр');
      box.appendChild(el('p', '', 'У огня раны затягиваются. Отдых идёт только вне боя и прерывается, если отойти.'));
      row(P.fire === d.fire.id ? 'Это ваша точка возрождения.' : 'Отдых сделает этот костёр точкой возрождения.', P.resting ? 'Вы отдыхаете' : 'Отдохнуть', () => { actions.rest(d.fire.id); this.renderDialog(); }, !!P.resting);
      return;
    }
    if (d.kind === 'board') {
      head('Доска поручений', 'Охота и заказы на мировых боссов');
      for (const id of BOARD_QUESTS) {
        const q = QUESTS[id], st = P.quests[id];
        const info = `<b>${q.name}</b> <span class="${P.level < q.level ? 'bad' : 'muted'}">с ур. ${q.level}</span><br><span class="small">${q.where}<br>Награда: ${rewardText(q.reward)}</span>`;
        if (!st) row(info, 'Взять', () => actions.questAccept(id), P.level < q.level);
        else if (st.s === 'active') row(info, `${st.n}/${q.goal.n}`, null, true).lastChild.disabled = true;
        else if (st.s === 'ready') row(info, 'Получить награду', () => actions.questClaim(id));
        else row(info + ' <span class="good small">выполнено</span>');
      }
      return;
    }
    const n = d.def;
    head(n.name, n.title);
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
<<<<<<< Updated upstream
=======
    } else if (n.role === 'dungeon') {
      row('<b>Костяные чертоги</b><br><span class="small">Полигон для боя: сто скелетов в комнатах и коридорах, затем зал Повелителя костей. На время спуска открываются все умения класса. Сила врагов подстраивается под ваш уровень. Три сложности: обычная, героическая и кошмар.</span>', 'Выбрать сложность', () => actions.enterDungeon());
    } else if (n.role === 'cartographer') {
      row('<b>Карта острова</b><br><span class="small">Дороги, районы охоты и их уровни</span>', 'Открыть карту', () => { this.closeDialog(); this.openWin('map'); });
>>>>>>> Stashed changes
    } else if (n.role === 'alchemist') {
      purse();
      row(`<b>Зелье здоровья</b> <span class="muted">в сумке: ${P.hpPotions}</span><br><span class="small">Клавиша Z. Восстанавливает ${Math.round(CONFIG.potion.hp.heal * 100)}% здоровья.</span>`, `${SHOP.alchemist.hp} монет`, () => actions.buyPotion('hp'), P.coins < SHOP.alchemist.hp);
      row(`<b>Зелье маны</b> <span class="muted">в сумке: ${P.mpPotions}</span><br><span class="small">Клавиша X. Восстанавливает ${Math.round(CONFIG.potion.mp.heal * 100)}% маны.</span>`, `${SHOP.alchemist.mp} монет`, () => actions.buyPotion('mp'), P.coins < SHOP.alchemist.mp);
      section('Обереги и украшения'); shopList(SHOP.alchemist.items);
    } else if (n.role === 'armorer') {
      purse(); shopList(SHOP.armorer);
      box.appendChild(el('p', 'muted small', 'Купленная броня попадает в сумку. Надеть: рюкзак (I).'));
    } else if (n.role === 'smith') {
      purse();
      const w = P.equip.weapon, c = w && actions.upgradeCost(w), have = P.mats.shard || 0;
      section('Заточка оружия');
      if (!w) box.appendChild(el('p', 'muted', 'Оружие не надето.'));
<<<<<<< Updated upstream
      else if (!c) row(`<b>${w.name} +${w.up}</b><br><span class="small">Лучше уже не сделать.</span>`);
      else row(`<b>${w.name} +${w.up || 0} → +${(w.up || 0) + 1}</b><br><span class="small">Атака +${Math.round(w.atk * CONFIG.upgrade.bonus)} · обломков нужно ${c.shards}, есть ${P.mats.shard || 0}</span>`,
        `${c.coins} монет`, () => actions.upgrade(w), P.coins < c.coins || (P.mats.shard || 0) < c.shards);
=======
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
>>>>>>> Stashed changes
      section('Оружие'); shopList(SHOP.smith);
      section('Скупка добычи');
      const mats = Object.entries(P.mats).filter(([id]) => id !== 'shard');
      if (!mats.length && !P.bag.length) box.appendChild(el('p', 'muted small', 'Продавать пока нечего. Трофеи падают с монстров.'));
      for (const [id, cnt] of mats) row(`${MATS[id].name} ×${cnt}`, `Продать за ${cnt * MATS[id].price}`, () => actions.sellMats(id));
      for (const it of P.bag) row(`${it.name}${it.up ? ` +${it.up}` : ''}`, `Продать за ${actions.itemValue(it)}`, () => actions.sellItem(it));
    } else if (n.role === 'mentor') {
      box.appendChild(el('p', 'muted small', `Очки умений (SP): ${P.sp}. Они копятся за охоту и поручения.`));
      for (const [id, s] of Object.entries(SKILLS)) {
        if (!s.learn || s.learn.trial || (s.cls && s.cls !== P.clsId)) continue;
        const known = P.skills.includes(id), l = s.learn;
        row(`<b>${s.name}</b> <span class="${P.level < l.level ? 'bad' : 'muted'}">ур. ${l.level}</span><br><span class="small">${s.desc}</span>`,
          known ? 'Изучено' : `${l.sp} SP`, () => actions.learn(id), known || P.level < l.level || P.sp < l.sp);
      }
      section('Испытание профессии');
      const st = P.quests.trial, q = QUESTS.trial;
      const fifth = P.cls.slots[4];
      const info = `<b>${SKILLS[fifth].name}</b><br><span class="small">${q.where}<br>${SKILLS[fifth].desc}</span>`;
      if (P.skills.includes(fifth)) row(info + ' <span class="good small">пройдено</span>');
      else if (P.level < MAX_LEVEL) row(info, `С ур. ${MAX_LEVEL}`, null, true);
      else if (!st) row(info, 'Принять испытание', () => actions.questAccept('trial'));
      else if (st.s === 'active') row(info, `${st.n}/${q.goal.n}`, null, true);
      else row(info, 'Завершить испытание', () => actions.questClaim('trial'));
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
    if (it.cls) out.push(`Только ${CLASSES[it.cls].name.toLowerCase()}`);
    return out;
  }
  itemTip(it, worn) {
    const { P } = this.g, [rn, rc] = rarity(it), low = P.level < it.level;
    let cmp = '';
    const cur = P.equip[wornSlot(P, it)];
    if (!worn && cur && cur !== it) {
      const k = (o) => 1 + CONFIG.upgrade.bonus * (o.up || 0), stat = it.atk >= it.def ? 'atk' : 'def';
      const d = Math.round(it[stat] * k(it)) - Math.round(cur[stat] * k(cur));
      cmp = `<br><span class="${d > 0 ? 'good' : d < 0 ? 'bad' : 'muted'}">${d > 0 ? '+' : ''}${d} ${stat === 'atk' ? 'к атаке' : 'к защите'} против надетого</span>`;
    }
<<<<<<< Updated upstream
    return `<b style="color:${rc}">${it.name}${it.up ? ` +${it.up}` : ''}</b><i>${rn} · ${SLOT_NAMES[it.slot]}${worn ? ' · надето' : ''}</i>${this.itemStats(it).join('<br>')}${cmp}${low ? `<u>Требуется уровень ${it.level}.</u>` : `<br><span class="muted">Требуется уровень ${it.level}</span>`}`;
=======
    return `<b style="color:${rc}">${it.name}${it.up ? ` +${it.up}` : ''}</b><i>${rn} · ${SLOT_NAMES[it.slot]}${worn ? ' · надето' : ''}</i>${this.itemStats(it).join('<br>')}${setHint(it, P.equip)}${it.slot === 'weapon' && (it.up || 0) >= 3 ? '<br>' + forgeLines(it).filter((l) => l.includes('good')).join('<br>') : ''}${cmp}${low ? `<u>Требуется уровень ${it.level}.</u>` : `<br><span class="muted">Требуется уровень ${it.level}</span>`}`;
>>>>>>> Stashed changes
  }
  itemCell(it, onClick, selected) {
    const e = el('button', 'cell has', `${art(ART[it.slot] ? it.slot : 'mat')}${it.up ? `<span class="n">+${it.up}</span>` : ''}`);
    e.type = 'button';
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
        c = this.itemCell(en.it, pick, en === cur);
        c.addEventListener('dblclick', () => actions.equip(en.it));
        this.tip(c, () => this.itemTip(en.it));
      } else {
        c = el('button', 'cell has', `${art(en.type === 'potion' ? en.kind : 'mat')}<span class="n">${en.n}</span>`);
        c.type = 'button';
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
      det.innerHTML = `<h4 style="color:${rc}">${it.name}${it.up ? ` +${it.up}` : ''}</h4><p class="${low ? 'bad' : 'muted'} small">${rn} · ${SLOT_NAMES[it.slot]} · требуется ур. ${it.level}</p><p>${this.itemStats(it).join(' · ')}</p>`;
      const alien = it.cls && it.cls !== P.clsId;
      btn(alien ? `Для класса ${CLASSES[it.cls].name}` : low ? `Нужен ур. ${it.level}` : 'Надеть', () => actions.equip(it), low || alien);
    } else if (cur.type === 'potion') {
      const hp = cur.kind === 'hp', c = CONFIG.potion[cur.kind];
      det.innerHTML = `<h4>${hp ? 'Зелье здоровья' : 'Зелье маны'} ×${cur.n}</h4><p class="muted small">Обычная · расходник · клавиша ${hp ? 'Z' : 'X'}</p><p>Восстанавливает ${Math.round(c.heal * 100)}% ${hp ? 'здоровья' : 'маны'}.</p>`;
      btn('Использовать', () => actions.usePotion(cur.kind), hp ? P.hp >= P.stats.maxHp : P.mp >= P.stats.maxMp);
    } else {
      det.innerHTML = `<h4>${MATS[cur.id].name} ×${cur.n}</h4><p class="muted small">Обычная · материал</p><p>${cur.id === 'shard' ? 'Нужны кузнецу для улучшения оружия.' : `Кузнец в городе купит всё за ${cur.n * MATS[cur.id].price} монет.`}</p>`;
    }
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
      else { c = el('button', 'cell', `<span class="lbl">${SLOT_NAMES[slot]}</span>`); c.type = 'button'; c.style.cursor = 'pointer'; if (this.csel === slot) c.classList.add('sel'); c.addEventListener('click', () => { this.csel = slot; this.renderChar(); }); }
      return c;
    };
    $('eq-left').replaceChildren(...EQUIP_SLOTS.slice(0, 8).map(slotCell));
    $('eq-right').replaceChildren(...EQUIP_SLOTS.slice(8).map(slotCell));
    const need = xpToNext(P.level), row = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`, hd = (t) => `<div class="hd">${t}</div>`;
    $('stats').innerHTML = hd('Развитие') + row('Уровень', P.level) + row('Опыт', P.level >= MAX_LEVEL ? 'предел' : `${P.xp} / ${need}`) + row('Очки умений', P.sp)
      + hd('Нападение') + row('Атака', Math.round(s.atk)) + row('Шанс крита', `${Math.round(s.crit * 100)}%`) + row('Удар раз в', `${s.attackInterval.toFixed(2)} с`)
      + hd('Защита') + row('Здоровье', Math.round(s.maxHp)) + row('Защита', Math.round(s.def)) + row('Мана', Math.round(s.maxMp))
      + hd('Прочее') + row('Скорость бега', s.speed) + row('Монеты', P.coins)
      + hd('Мастерство') + Object.entries(CRAFTS).map(([k, c]) => row(c.name, `ур. ${P.crafts[k].lv} · ${P.crafts[k].xp}/${craftNeed(P.crafts[k].lv)}`)).join('');
    const d = $('char-detail'), it = P.equip[this.csel];
    d.textContent = '';
    const acts = el('div', 'acts'), btn = (label, fn) => { const b = el('button', 'btn', label); b.type = 'button'; b.onclick = fn; acts.appendChild(b); };
    if (it) {
      const [rn, rc] = rarity(it);
      d.innerHTML = `<h4 style="color:${rc}">${it.name}${it.up ? ` +${it.up}` : ''}</h4><p class="muted small">${rn} · ${SLOT_NAMES[it.slot]}</p><p>${this.itemStats(it).join(' · ')}</p>`;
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
    const ids = Object.keys(SKILLS).filter((k) => !SKILLS[k].cls || SKILLS[k].cls === P.clsId).sort((a, b) => (SKILLS[a].type === 'passive') - (SKILLS[b].type === 'passive'));
    for (const id of ids) {
      const s = SKILLS[id], known = P.skills.includes(id), slot = P.bar.indexOf(id);
      const sub = s.type === 'passive' ? 'пассивное' : slot >= 0 && known ? `слот ${BAR_LABELS[slot]}` : 'активное';
      const r = el('button', `srow${known ? '' : ' no'}${id === this.ssel ? ' on' : ''}`, `<span class="ic">${skillArt(id)}</span><span><b>${s.name}</b><small>${known ? sub : 'не изучено'}</small></span>`);
      r.type = 'button';
      r.addEventListener('click', () => { this.ssel = id; this.renderSkills(); });
      list.appendChild(r);
    }
    const id = this.ssel, s = SKILLS[id], known = P.skills.includes(id), passive = s.type === 'passive';
    det.innerHTML = `<h4>${s.name}</h4><p class="muted small">${passive ? 'Пассивное умение' : `Мана ${s.mp} · перезарядка ${s.cd} с`}</p><p>${s.desc}</p>`;
    if (!known) {
      const l = s.learn ?? {};
      det.appendChild(el('p', 'bad', l.trial ? `Награда за испытание профессии у наставника (с ур. ${MAX_LEVEL}).` : `Не изучено. Наставник в городе: с ур. ${l.level}, ${l.sp} SP.`));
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
