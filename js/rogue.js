// ============================================================================
//  БЕЗДНА: испытание-рогалик. Три этажа по шесть комнат: пять на выбор и зал босса.
//  Комната — арена: бой в две волны, элита, сокровищница, привал или алтарь. После боя герой берёт один из трёх
//  даров на этот забег и выбирает дверь: над каждой написано, что за ней. Гибель заканчивает забег
//  (если нет «Пера феникса»). Герой входит как есть: уровень, вещи, таланты; враги подстраиваются под его уровень.
//
//  Что остаётся после забега: монеты, опыт и вещи; осколки бездны (P.rogue.shards) на постоянные улучшения
//  (UPGRADES); рекорд глубины — свой (P.rogue.best), таблица этого компьютера и рейтинг сервера (/api/rogue).
//
//  Устройство: модуль встаёт в общий вход подземелий (W.dungeon.list.rogue, js/dungeon.js), поэтому G.dng,
//  мини-карта, выход по лестнице и возврат после гибели работают как в других подземельях.
//  Дары — наборы тех же ключей, что у древа талантов (js/talents.js, STAT_TEXT): statsFor в js/game/state.js
//  прибавляет W.rogueMods() к бонусам героя. Особые дары (гроза, кольцо огня, взрыв костей) считает этот модуль.
//  На время забега герой получает все умения своего класса (как в подземельях; при выходе возвращаются изученные).
//  Автобой (кнопка в строке состояния, по умолчанию включён): игрок только бегает, обычные удары и умения
//  срабатывают сами по ближним врагам. Рывки (умения типа charge) автобой не жмёт: они двигают героя.
//  Бой рассчитан на автобой: врагов много и они слабые, идут волнами (зачистка) или до конца отсчёта (удержание);
//  на полу появляются опасные круги, из врагов падают души, осколки и лечение, которые гаснут, если их не подобрать.
//  Души дают уровни забега: на каждом уровне время замирает и герой берёт дар прямо в бою.
//  У боссов свои приёмы на арене (костяной дождь, огненные полосы, безопасный круг): от них уходят ногами.
//  После первой победы открываются ступени глубины (ASC): враги сильнее, осколков больше. «Забег недели» — одни и те же
//  комнаты и дары для всех на этой неделе. Трофейные дары открываются победами над боссами мира.
//  Арены трёх этажей стоят далеко за краем моря и собираются при первом входе из набора KayKit Dungeon.
//  Вход: окно «Подземелья» (js/castle.js) зовёт W.rogue.card() и W.rogue.act(). Баланс — таблицы ниже.
//  Проверка из консоли: __game.W.rogue.debug.clear() — закончить бой, .pick(n) — взять дар, .door(n) — войти в дверь.
// ============================================================================
import * as THREE from 'three';
import { FILES, loadProp } from './assets.js';
import { BOSSES, ZONES, SKILLS, CONFIG, QUALITY, CLASSES, rollGear } from './data.js';
import { STAT_TEXT, scaleSkill, skillCost, paysHp } from './talents.js';
import { profSkillOk } from './prof-data.js';
import { forceElite } from './elites.js';
import { fmtTime } from './trials.js';
import { online, rogueGet, roguePost } from './net.js';
import { art } from './icons.js';

const KEY = 'talking-island-rogue-v1';
const ROOMS = 6;                                             // комнат на этаже, последняя — босс
const CELL = 6, NX = 9, NZ = 6, HX = NX * CELL / 2, HZ = NZ * CELL / 2, S = CELL / 4;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ----- этажи -----
export const FLOORS = [
  { id: 'crypt', name: 'Склеп', ox: 5200, oz: -600, floor: 'floor_tile_large', walls: ['wall', 'wall_arched', 'wall', 'wall_cracked', 'wall_pillar'], pillar: 'pillar', banner: 'banner_patternA_red',
    bg: 0x07070c, fog: [40, 120], sun: 0.34, hemi: 0.5, exposure: 0.98, light: 0xffc890, tint: null,
    mobs: [['skel_minion', 4], ['skel_warrior', 3], ['skel_rogue', 2], ['skel_mage', 2]], heavy: 'skel_golem',
    boss: { type: 'rogue_bonelord', hp: [900, 520], atk: [9, 3.4], def: [2, 1], rage: ['bone_call', 'grave_circles', 'bone_leap', 'bone_sweep', 'bone_quake', 'rest_short', 'grave_circles', 'bone_leap', 'rest_long'], color: 0xb060ff } },
  { id: 'forge', name: 'Горн', ox: 5400, oz: -600, floor: 'floor_dirt_large', walls: ['wall_cracked', 'wall_shelves', 'wall', 'wall_cracked', 'wall_pillar'], pillar: 'column', banner: 'banner_shield_red',
    bg: 0x0c0705, fog: [38, 115], sun: 0.3, hemi: 0.44, exposure: 1.02, light: 0xffa860, tint: null, ember: true,
    mobs: [['miner', 4], ['guard', 3], ['quarrier', 2], ['minewisp', 2], ['stoneboar', 2], ['hammerer', 2]], heavy: 'cliffgiant',
    boss: { type: 'rogue_forgelord', hp: [1100, 600], atk: [10, 3.8], def: [3, 1.1], rage: ['magma_circles', 'forge_slam', 'forge_sweep', 'call_sparks', 'magma_circles', 'leap', 'forge_sweep', 'rest_short', 'forge_slam', 'rest_long'], color: 0xff6a1a } },
  { id: 'throne', name: 'Трон мертвеца', ox: 5600, oz: -600, floor: 'floor_tile_large', walls: ['wall_arched', 'wall', 'wall_archedwindow_gated', 'wall_pillar', 'wall_cracked'], pillar: 'pillar_decorated', banner: 'banner_patternA_red',
    bg: 0x050b0d, fog: [36, 110], sun: 0.3, hemi: 0.5, exposure: 1.0, light: 0x8fe8d0, tint: 0x9fd0e0,
    mobs: [['ghoul', 4], ['grave_warrior', 3], ['grave_rogue', 2], ['grave_mage', 2], ['death_knight', 2], ['dark_witch', 2]], heavy: 'bone_golem',
    boss: { type: 'rogue_lich', hp: [1500, 720], atk: [12, 4.3], def: [3, 1.2], rage: ['grave_circles', 'bone_call', 'bone_leap', 'bone_sweep', 'grave_circles', 'bone_quake', 'rest_short', 'bone_leap', 'rest_long'], color: 0x60ffd0 } },
];
// Боссы этажей — свои виды, копии боссов мира: победа в Бездне не трогает их таймеры возрождения, именные трофеи и задания.
for (const [id, from, mats] of [['rogue_bonelord', 'bonelord', { shard: 8 }], ['rogue_forgelord', 'forgelord', { shard: 12, ore: 4 }], ['rogue_lich', 'lich_king', { shard: 18, spark: 4 }]]) {
  BOSSES[id] = { ...BOSSES[from], dungeon: true, lair: undefined, respawn: 0, loot: { mats } };
}
ZONES.rogue = { name: 'Бездна', lv: [1, 40], tint: '#20202c', amb: 'thicket', packs: 0, mobs: [], veg: { p: 0, mix: {} } };
// Расстановка препятствий в комнате: [деталь, x, z, поворот, размер, радиус]. P — колонна этажа.
const LAYOUTS = [
  [['P', -13, -7, 0, 1.15, 1.7], ['P', 13, -7, 0, 1.15, 1.7], ['P', -13, 7, 0, 1.15, 1.7], ['P', 13, 7, 0, 1.15, 1.7], ['barrel_large', -22, -13, 0.4, 1.15, 1.3], ['crates_stacked', 22, -12, 1.2, 1.15, 1.4]],
  [['P', -17, 0, 0, 1.15, 1.7], ['P', 17, 0, 0, 1.15, 1.7], ['P', -8, -8, 0, 1.15, 1.7], ['P', 8, -8, 0, 1.15, 1.7], ['P', -8, 8, 0, 1.15, 1.7], ['P', 8, 8, 0, 1.15, 1.7]],
  [['rubble_large', -11, -4, 0.6, 1.2, 2.6], ['rubble_large', 12, 5, 2.4, 1.2, 2.6], ['crates_stacked', 15, -9, 0.3, 1.15, 1.4], ['barrel_small_stack', -16, 8, 1.1, 1.15, 1.4], ['table_medium_broken', 2, -9, 0.2, 1.15, 1.6], ['keg', -21, -6, 0, 1.15, 1.1]],
  [['P', -6, -5, 0, 1.15, 1.7], ['P', 6, -5, 0, 1.15, 1.7], ['P', -6, 5, 0, 1.15, 1.7], ['P', 6, 5, 0, 1.15, 1.7], ['rubble_half', -19, 9, 0.5, 1.15, 2.2], ['rubble_half', 19, -9, 3.6, 1.15, 2.2], ['box_stacked', 21, 10, 0.8, 1.15, 1.3]],
  [['barrel_large', -22, -13, 0, 1.15, 1.3], ['keg', 22, -13, 0, 1.15, 1.1], ['shelf_large', -24, 2, Math.PI / 2, 1.15, 1.5], ['coin_stack_large', 20, 11, 0, 1.15, 0.9]],      // мирные комнаты: середина свободна
];
const PEACE_LAYOUT = 4;

// ----- комнаты -----
const ROOM = {
  fight: { name: 'Бой', color: 0xff7a4a, hint: 'две волны врагов, затем дар' },
  elite: { name: 'Элита', color: 0xc070ff, hint: 'элитные враги, дар получше и больше осколков' },
  treasure: { name: 'Сокровищница', color: 0xffd060, hint: 'сундук: монеты, осколки, иногда вещь' },
  rest: { name: 'Привал', color: 0x70e090, hint: 'восстановить здоровье и ману' },
  altar: { name: 'Алтарь', color: 0x60d0ff, hint: 'редкий дар за часть здоровья' },
  boss: { name: 'Босс', color: 0xff3a3a, hint: 'хозяин этажа' },
  down: { name: 'Спуск', color: 0x9ad0ff, hint: 'на следующий этаж' },
};

// ----- дары: rar 0 обычный, 1 редкий, 2 эпический; max — сколько раз можно взять; mods — ключи бонусов (js/talents.js) -----
const RAR = [{ name: 'Обычный', color: '#cfc7b2' }, { name: 'Редкий', color: '#6fb6ff' }, { name: 'Эпический', color: '#c98cff' }];
const B = (id, name, rar, icon, mods, o = {}) => ({ id, name, rar, icon, mods, max: 3, ...o });
export const BOONS = [
  B('fury', 'Ярость клинка', 0, 'attack', { atkPct: 0.10 }), B('hide', 'Толстая шкура', 0, 'hp', { hpPct: 0.12 }), B('plate', 'Железная кожа', 0, 'safe', { defPct: 0.20 }),
  B('eye', 'Меткий глаз', 0, 'bloodlust', { crit: 0.06 }), B('haste', 'Быстрые руки', 0, 'rage', { aspd: 0.10 }), B('feet', 'Лёгкие ноги', 0, 'dash', { move: 0.08 }),
  B('focus', 'Ясный ум', 0, 'skills', { cdr: 0.12 }), B('well', 'Родник маны', 0, 'mp', { mpPct: 0.20, mpRegen: 1 }), B('heavy', 'Тяжёлая рука', 0, 'cleave', { basicDmg: 0.18 }),
  B('art', 'Искусность', 0, 'arcane', { skillDmg: 0.15 }), B('sweep', 'Широкий замах', 0, 'earthshatter', { area: 0.15 }), B('herb', 'Травник', 0, 'hp', { potion: 0.30 }),
  B('roll', 'Увёртливость', 0, 'tumble', { dashCd: 0.20 }), B('thrift', 'Бережливость', 0, 'mp', { cost: 0.15 }), B('greed', 'Золотая жила', 0, 'coins', { gold: 0.40 }, { text: 'и на 15% больше осколков бездны' }),
  B('stun', 'Сковывание', 0, 'stun', { stunDur: 0.25, stunDmg: 0.15 }),
  B('vamp', 'Вампиризм', 1, 'vulnerable', { leech: 0.04 }), B('reaper', 'Жнец', 1, 'hp', { killHp: 0.04 }), B('siphon', 'Поглощение', 1, 'mp', { killMp: 0.05 }),
  B('exec', 'Палач', 1, 'target', { execute: 0.30 }), B('hunter', 'Убийца великанов', 1, 'bossquest', { bossDmg: 0.22 }), B('cruel', 'Жестокость', 1, 'bloodlust', { critMult: 0.35 }),
  B('ward', 'Оберег', 1, 'safe', { dmgRed: 0.08 }), B('regen', 'Заживление', 1, 'rest', { hpRegen: 0.008 }), B('battle', 'Боевой раж', 1, 'rage', { atkPct: 0.06, aspd: 0.06, move: 0.04 }),
  B('storm', 'Гроза', 1, 'arcane', {}, { text: (n) => `Каждые ${(4.5 - n).toFixed(1)} с молния бьёт случайного врага на 150% атаки` }),
  B('nova', 'Кольцо огня', 1, 'earthshatter', {}, { text: (n) => `Каждые 3 с огонь вокруг героя бьёт врагов в ${5 + n} шагах на ${50 + 20 * n}% атаки` }),
  B('corpse', 'Взрыв костей', 1, 'cleave', {}, { text: (n) => `Убитый враг взрывается: ${50 + 30 * n}% атаки всем в 5 шагах` }),
  B('spring', 'Целебный источник', 1, 'rest', {}, { text: (n) => `После каждой комнаты возвращается ${12 * n}% здоровья` }),
  B('lucky', 'Счастливая звезда', 1, 'quality', {}, { max: 2, text: () => 'Редкие и эпические дары выпадают чаще, и ещё одна замена даров' }),
  B('glass', 'Стеклянная пушка', 2, 'attack', { atkPct: 0.40, hpPct: -0.20 }, { max: 1 }), B('wrath', 'Гнев раненого', 2, 'rage', { wrath: 1 }, { max: 1 }),
  B('mind', 'Щит разума', 2, 'mp', { mindShield: 0.30 }, { max: 1 }), B('phoenix', 'Перо феникса', 2, 'blessing', {}, { max: 2, text: () => 'Один раз за забег герой встаёт после гибели с половиной здоровья' }),
  B('titan', 'Сила титана', 2, 'hp', { atkPct: 0.15, hpPct: 0.15, defPct: 0.15 }, { max: 2 }), B('tempest', 'Буря клинков', 2, 'bloodlust', { aspd: 0.20, crit: 0.08 }, { max: 2 }),
  B('arch', 'Архимаг', 2, 'arcane', { skillDmg: 0.25, cdr: 0.15, area: 0.10 }, { max: 2 }), B('blood', 'Кровавый договор', 2, 'vulnerable', { leech: 0.06, atkPct: 0.12, hpPct: -0.10 }, { max: 2 }),
  B('sand', 'Песок времени', 2, 'skills', { cdr: 0.25, dashCd: 0.30 }, { max: 2 }),
  // дары, которые меняют умения по их виду (у каждого класса есть умения каждого вида)
  B('echo', 'Эхо удара', 1, 'cleave', {}, { text: (n) => `Удары перед собой повторяются через мгновение на ${25 + 25 * n}% силы` }),
  B('vortex', 'Воронка', 1, 'whirlwind', {}, { max: 2, text: (n) => `Круговые умения стягивают врагов к герою с ${6 + 3 * n} шагов` }),
  B('scorch', 'Горящая земля', 1, 'earthshatter', {}, { text: (n) => `Удары по области оставляют огонь на 4 с: ${20 * n}% атаки дважды в секунду, враги горят` }),
  B('warcry', 'Боевой клич', 1, 'rage', {}, { text: (n) => `Усиления оглушают врагов рядом на ${(1 + 0.5 * n).toFixed(1)} с и лечат на ${8 * n}%` }),
  B('trail', 'Огненный след', 1, 'dash', {}, { text: (n) => `Рывки оставляют за собой огонь на 3 с: ${25 * n}% атаки дважды в секунду` }),
  B('kindle', 'Растопка', 1, 'arcane', {}, { text: (n) => `Кольцо огня поджигает врагов. Горящие получают на ${20 * n}% больше урона от грозы, кольца и взрывов` }),
  B('magnet', 'Притяжение', 0, 'quality', {}, { text: (n) => `Души, осколки и лечение притягиваются с ${3 + 3 * n} шагов` }),
  B('tempo', 'Скорая рука', 1, 'skills', { cdr: 0.08 }, { max: 2, text: (n) => `Автобой применяет умения ${n === 1 ? 'в полтора раза' : 'втрое'} чаще` }),
  B('onslaught', 'Натиск', 2, 'charge', {}, { max: 1, text: () => 'Автобой сам делает рывок сквозь группу из трёх и более врагов' }),
  // трофейные дары: появляются среди предложенных после победы над боссом мира (need)
  B('t_king', 'Корона гремлинов', 1, 'coins', { gold: 0.5, find: 0.3 }, { max: 1, need: 'gremlin_king' }),
  B('t_queen', 'Паучий яд', 1, 'vulnerable', { execute: 0.25, leech: 0.03 }, { max: 1, need: 'spider_queen' }),
  B('t_gnome', 'Подгорная сталь', 1, 'safe', { defPct: 0.3, dmgRed: 0.06 }, { max: 1, need: 'gnome_lord' }),
  B('t_warlord', 'Знамя Гхарра', 2, 'attack', { atkPct: 0.2, aspd: 0.1 }, { max: 1, need: 'orc_warlord' }),
  B('t_colossus', 'Сердце ледника', 2, 'hp', { hpPct: 0.25, hpRegen: 0.01 }, { max: 1, need: 'frost_colossus' }),
  B('t_lich', 'Филактерий', 2, 'blessing', { killHp: 0.03 }, { max: 1, need: 'lich_king', text: () => 'и одно воскрешение за забег' }),
];
// Ступени глубины: открываются по одной победой на предыдущей. Условия складываются.
export const ASC = [
  { name: 'Обычная', text: 'без условий' },
  { name: 'Глубина I', text: 'враги сильнее на 20%' },
  { name: 'Глубина II', text: 'лечение в забеге слабее на 40%' },
  { name: 'Глубина III', text: 'в каждом бою есть элитный враг' },
  { name: 'Глубина IV', text: 'ловушки чаще и их больше' },
  { name: 'Глубина V', text: 'боссы в ярости с первого удара' },
];
const weekId = (d = new Date()) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0')}`; };
const seeded = (str) => { let a = 2166136261; for (const c of str) a = Math.imul(a ^ c.charCodeAt(0), 16777619); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const boonById = Object.fromEntries(BOONS.map((b) => [b.id, b]));
function boonText(b, n) {
  const parts = Object.entries(b.mods).map(([k, v]) => STAT_TEXT[k]?.(Math.round(v * n * 10000) / 10000) ?? k);
  if (b.text) parts.push(typeof b.text === 'function' ? b.text(n) : b.text);
  return parts.join(' · ');
}

// ----- постоянные улучшения за осколки бездны: действуют только в забегах -----
export const UPGRADES = [
  { id: 'vigor', name: 'Закалка бездны', cost: [20, 40, 70, 110, 160], text: (n) => `+${4 * n}% к здоровью в забеге`, mods: { hpPct: 0.04 } },
  { id: 'might', name: 'Острота', cost: [20, 40, 70, 110, 160], text: (n) => `+${3 * n}% к урону в забеге`, mods: { atkPct: 0.03 } },
  { id: 'camp', name: 'Привычка к привалам', cost: [30, 70, 120], text: (n) => `+${4 * n}% здоровья после каждой комнаты` },
  { id: 'reroll', name: 'Переменчивая судьба', cost: [40, 90, 160], text: (n) => `${n} ${n === 1 ? 'замена' : 'замены'} предложенных даров за забег` },
  { id: 'greed', name: 'Жадность бездны', cost: [50, 100, 180], text: (n) => `+${15 * n}% осколков` },
  { id: 'luck', name: 'Путеводная звезда', cost: [60, 120, 200], text: (n) => `Редкие и эпические дары чаще (ступень ${n})` },
  { id: 'gift', name: 'Дар на пороге', cost: [120], text: () => 'Забег начинается с выбора дара' },
  { id: 'phoenix', name: 'Второе дыхание', cost: [150], text: () => 'Одно воскрешение в каждом забеге' },
];

export function loadRogueBoard() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(d) ? d.filter((r) => r && Number.isInteger(r.depth)) : []; } catch { return []; }
}
function saveRogueBoard(list) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50))); } catch { /* без хранилища */ } }
const sortBoard = (list) => list.sort((a, b) => (b.asc || 0) - (a.asc || 0) || b.depth - a.depth || a.time - b.time);

export function initRogue(W) {
  const { P, G, ui, sfx, vfx, scene, renderer } = W, world = W.world;
  const hemiLight = scene.children.find((c) => c.isHemisphereLight);
  const meta = () => (P.rogue ??= { shards: 0, up: {}, best: null, runs: 0 });
  const up = (id) => meta().up?.[id] || 0;
  const rnd = () => (run?.rng ? run.rng() : Math.random());      // выбор комнат, дверей и даров: в «Забеге недели» у всех одинаковый
  let run = null, serverBoard = null, loading = false;
  const arenas = [];                                         // по этажам: { F, root, layouts, gates, glows, labels, doorObj, spot, torches, built }
  const def = { id: 'rogue', mode: 'rogue', zone: 'rogue', name: 'Бездна', ox: FLOORS[0].ox - HX, oz: FLOORS[0].oz - HZ, cell: CELL, rects: { A: [0, 0, NX, NZ] }, look: {} };
  const st = { get run() { return run; } };

  // бонусы забега для statsFor (js/game/state.js): дары и постоянные улучшения
  W.rogueMods = () => {
    if (!run) return null;
    const T = {};
    for (const [id, n] of Object.entries(run.boons)) for (const [k, v] of Object.entries(boonById[id].mods)) T[k] = (T[k] || 0) + v * n;
    for (const u of UPGRADES) if (u.mods && up(u.id)) for (const [k, v] of Object.entries(u.mods)) T[k] = (T[k] || 0) + v * up(u.id);
    return T;
  };

  // ----- интерфейс: строка состояния, выбор дара, итог -----
  const host = document.getElementById('game'), hudHost = document.getElementById('hud') ?? document.body;
  const hud = document.createElement('div'); hud.className = 'skin-panel dng-hud rogue-hud'; hud.style.display = 'none'; hudHost.appendChild(hud);
  const pick = document.createElement('div'); pick.className = 'rogue-pick'; pick.style.display = 'none'; host.appendChild(pick);
  const result = document.createElement('div'); result.className = 'skin-panel riveted rift-result rogue-result'; result.style.display = 'none'; host.appendChild(result);
  const fade = document.createElement('div'); fade.className = 'rogue-fade'; host.appendChild(fade);
  const list = document.createElement('div'); list.className = 'skin-panel rogue-boons'; list.style.display = 'none'; hudHost.appendChild(list);
  const showHud = () => {
    if (!run) return;
    const F = FLOORS[run.floor], b = run.boss, alive = run.mobs.filter((e) => e.state !== 'dead').length;
    const line = b && b.state !== 'dead' ? BOSSES[F.boss.type].name : run.phase === 'fight' ? (run.mode === 'survive' ? `Удержание · ${Math.max(0, Math.ceil(run.left))} с · врагов ${alive}` : `${ROOM[run.type].name} · волна ${run.waves - run.wavesLeft}/${run.waves} · врагов ${alive}`) : run.phase === 'doors' ? 'Выберите дверь' : ROOM[run.type].name;
    const n = Object.values(run.boons).reduce((a, v) => a + v, 0);
    hud.style.setProperty('--tc', '#9ad0ff');
    hud.innerHTML = `<span class="sh-tier">${run.floor + 1}</span><div><b>${F.name} · ${run.room + 1}/${ROOMS}</b><span>${line} · ${art('quality')}${run.shards} · ур. ${run.lvl + 1} (${run.xp}/${soulsNeed()})${run.revives ? ` · перьев ${run.revives}` : ''}</span>
      <i class="sh-bar"><i style="width:${b && b.state !== 'dead' ? 100 * Math.max(0, b.hp) / b.st.hp : 100 * (run.floor * ROOMS + run.room) / (FLOORS.length * ROOMS)}%"></i></i></div><button type="button" class="btn rogue-auto${meta().auto !== false ? ' gold' : ''}" title="Автобой: герой сам бьёт и применяет умения, вы только бегаете">Авто: ${meta().auto !== false ? 'вкл' : 'выкл'}</button><button type="button" class="btn rogue-list" title="Дары этого забега">Дары: ${n}</button>`;
    hud.classList.toggle('boss', !!b && b.state !== 'dead');
    if (list.style.display !== 'none') showList();
  };
  const showList = () => {
    const rows = Object.entries(run?.boons ?? {}).map(([id, n]) => { const b = boonById[id]; return `<li style="--rc:${RAR[b.rar].color}">${art(b.icon)}<b>${b.name}${n > 1 ? ` ×${n}` : ''}</b><span>${boonText(b, n)}</span></li>`; });
    list.innerHTML = rows.length ? `<ul>${rows.join('')}</ul>` : '<p>Даров пока нет: их дают после боя.</p>';
  };
  hud.addEventListener('click', (e) => { if (e.target.closest('.rogue-auto')) { meta().auto = meta().auto === false; sfx.play('click'); ui.log(meta().auto ? 'Автобой включён: герой сам бьёт и применяет умения.' : 'Автобой выключен.'); W.save(); showHud(); return; } if (!e.target.closest('.rogue-list')) return; list.style.display = list.style.display === 'none' ? 'block' : 'none'; if (list.style.display !== 'none') showList(); sfx.play('click'); });

  // ----- сборка арены этажа -----
  const local = new THREE.Object3D(), M = new THREE.Matrix4();
  const mat4 = (x, y, z, ry, sx, sy = sx) => { local.position.set(x, y, z); local.rotation.set(0, ry, 0); local.scale.set(sx, sy, sx); local.updateMatrix(); return local.matrix.clone(); };
  function labelSprite() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const tex = new THREE.CanvasTexture(c);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); sp.scale.set(8, 3, 1); sp.renderOrder = 22;
    sp.userData.set = (text, color) => { const x = c.getContext('2d'); x.clearRect(0, 0, 256, 96); x.font = '600 38px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 7; x.strokeStyle = 'rgba(0,0,0,0.85)'; x.strokeText(text, 128, 48); x.fillStyle = `#${color.toString(16).padStart(6, '0')}`; x.fillText(text, 128, 48); tex.needsUpdate = true; };
    return sp;
  }
  async function build(fi) {
    const F = FLOORS[fi], lib = await loadProp(FILES.m_dungeon);
    lib.scene.updateMatrixWorld(true);
    const root = new THREE.Group(); root.name = `rogue-${F.id}`; root.userData.noCull = true; root.visible = false; scene.add(root);
    const mats = new Map(), dark = (m) => { if (!mats.has(m)) { const c = m.clone(); c.envMapIntensity = 0.12; if (F.tint) c.color.multiply(new THREE.Color(F.tint)); mats.set(m, c); } return mats.get(m); };
    const mk = (name, mlist, parent, shadow = true) => {
      const node = lib.scene.getObjectByName(name), out = []; if (!node) { console.warn('В наборе подземелья нет детали', name); return out; }
      node.traverse((o) => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, dark(o.material), mlist.length); mlist.forEach((m, i) => im.setMatrixAt(i, M.multiplyMatrices(m, o.matrixWorld))); im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; parent.add(im); out.push(im); });
      return out;
    };
    const inst = new Map(), put = (name, x, z, ry = 0, sx = S, sy = sx, y = 0) => { if (!inst.has(name)) inst.set(name, []); inst.get(name).push(mat4(F.ox + x, y, F.oz + z, ry, sx, sy)); };
    const doorCells = [1, 4, 7], doorX = doorCells.map((i) => -HX + (i + 0.5) * CELL);
    const torches = [];
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) put(F.floor, -HX + (i + 0.5) * CELL, -HZ + (j + 0.5) * CELL, ((i + j) % 4) * Math.PI / 2);
    let n = 0;
    for (let i = 0; i < NX; i++) {
      const x = -HX + (i + 0.5) * CELL;
      if (!doorCells.includes(i)) put(F.walls[(n++) % F.walls.length], x, -HZ - 0.6, 0);
      put('wall', x, HZ + 0.6, 0, S, S * 0.22);               // южная стена низкая: не закрывает героя от камеры
      if (i === 2 || i === 6) { put('torch_lit', x + 3, -HZ + 1.1, 0, 1.5); torches.push([x + 3, -HZ + 1.1]); }
      if (i === 0 || i === 8) put(F.banner, x, -HZ + 0.55, 0, 1.4, 1.4, 1.6);
    }
    for (let j = 0; j < NZ; j++) {
      const z = -HZ + (j + 0.5) * CELL;
      put(F.walls[(n++) % F.walls.length], -HX - 0.6, z, Math.PI / 2); put(F.walls[(n++) % F.walls.length], HX + 0.6, z, Math.PI / 2);
      if (j === 1 || j === 4) { put('torch_lit', -HX + 1.1, z, 0, 1.5); put('torch_lit', HX - 1.1, z, 0, 1.5); torches.push([-HX + 1.1, z], [HX - 1.1, z]); }
    }
    put('stairs_wide', 0, HZ + 2.4, Math.PI, 1.2);
    for (const [name, mlist] of inst) mk(name, mlist, root, name !== F.floor);
    // двери: решётка закрыта, пока комната не пройдена; за открытой дверью — свечение и подпись
    const gates = [], glows = [], labels = [], doorObj = [];
    doorX.forEach((x, k) => {
      gates.push(mk('wall_gated', [mat4(F.ox + x, 0, F.oz - HZ - 0.6, 0, S)], root));
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 5.4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      glow.position.set(F.ox + x, 2.7, F.oz - HZ - 0.2); glow.visible = false; glow.renderOrder = 19; root.add(glow); glows.push(glow);
      const lab = labelSprite(); lab.position.set(F.ox + x, 7.2, F.oz - HZ + 0.6); lab.visible = false; root.add(lab); labels.push(lab);
      const o = { kind: 'chapter', x: F.ox + x, z: F.oz - HZ + 2.2, reach: 3.6, get label() { const d = run?.doors?.[k]; return d ? `Дверь: ${ROOM[d].name}` : 'Закрытая дверь'; }, get action() { const d = run?.doors?.[k]; return d ? ROOM[d].hint : 'Сначала пройдите комнату'; }, use: () => door(k) };
      W.clickable(o, o.x, o.z - 1, 2.4, 5); doorObj.push(o);
    });
    // расстановки препятствий: каждая — своя группа, показывается одна
    const layouts = LAYOUTS.map((L) => {
      const g = new THREE.Group(); g.visible = false; root.add(g);
      const li = new Map(), obst = [];
      for (const [nm, x, z, ry, sc, r] of L) { const name = nm === 'P' ? F.pillar : nm; if (!li.has(name)) li.set(name, []); li.get(name).push(mat4(F.ox + x, 0, F.oz + z, ry, sc)); obst.push([F.ox + x, F.oz + z, r, nm === 'P']); }
      for (const [name, mlist] of li) mk(name, mlist, g);
      return { g, obst, live: [] };
    });
    // предмет мирной комнаты: сундук, лежанка или алтарь на одном месте
    const spot = { x: F.ox, z: F.oz - 2, props: {} };
    for (const [type, name, sc] of [['treasure', 'trunk_large_A', 1.5], ['rest', 'bed_frame', 1.2], ['altar', 'candle_triple', 2.4]]) { const g = new THREE.Group(); g.visible = false; root.add(g); mk(name, [mat4(spot.x, 0, spot.z, type === 'rest' ? 0.5 : 0, sc)], g); spot.props[type] = g; }
    spot.o = { kind: 'chapter', x: spot.x, z: spot.z, reach: 3.4, get label() { return run ? { treasure: 'Сундук бездны', rest: 'Лежанка у огня', altar: 'Алтарь бездны' }[run.type] ?? '' : ''; }, get action() { return run?.spotUsed ? 'Пусто' : { treasure: 'Открыть', rest: 'Отдохнуть', altar: 'Принести жертву' }[run?.type] ?? ''; }, use: () => useSpot() };
    W.clickable(spot.o, spot.x, spot.z, 1.8, 3);
    // выход: лестница у южной стены
    W.clickable({ kind: 'portal', x: F.ox, z: F.oz + HZ - 0.6 }, F.ox, F.oz + HZ - 0.6, 2.6, 4);
    const lights = torches.map(([x, z]) => { const l = new THREE.PointLight(F.light, 26, 26, 1.6); l.position.set(F.ox + x, 3.4, F.oz + z); world.emitters.push({ kind: 'fire', x: F.ox + x, z: F.oz + z }); return l; });      // свет даёт общий запас огней (world.lights)
    arenas[fi] = { F, root, layouts, gates, glows, labels, doorObj, doorX, spot, lights };
  }
  const arena = () => arenas[run.floor];
  const inside = (x, z) => { if (!run) return false; const F = FLOORS[run.floor]; return Math.abs(x - F.ox) < HX - 1.3 && z > F.oz - HZ + 1.3 && z < F.oz + HZ - 0.4; };
  function setLights(on) { for (const a of arenas) if (a) for (const l of a.lights) { const i = world.lights.indexOf(l); if (on && a === arenas[run?.floor] && i < 0) world.lights.push(l); else if ((!on || a !== arenas[run?.floor]) && i >= 0) world.lights.splice(i, 1); } }
  function setLayout(k) {
    const A = arena();
    A.layouts.forEach((L, i) => { const on = i === k; L.g.visible = on; if (on && !L.live.length) L.live = L.obst.map(([x, z, r, cover]) => world.obst.add(x, z, r, cover)); else if (!on && L.live.length) { for (const o of L.live) world.obst.remove(o); L.live = []; } });
    run.layout = k;
  }
  function setDoors(doors) {
    const A = arena(); run.doors = doors;                    // doors: по слоту двери тип комнаты или null
    A.gates.forEach((g, k) => { for (const m of g) m.visible = !doors?.[k]; });
    A.glows.forEach((g, k) => { g.visible = !!doors?.[k]; if (doors?.[k]) g.material.color.set(ROOM[doors[k]].color); });
    A.labels.forEach((l, k) => { l.visible = !!doors?.[k]; if (doors?.[k]) l.userData.set(ROOM[doors[k]].name, ROOM[doors[k]].color); });
  }

  // ----- враги -----
  function clearMobs() {
    for (const e of [...G.enemies]) if (e.rogue || (run && e.dng)) { e.dng = true; if (e.state !== 'dead') { e.hp = 0; e.state = 'dead'; e.deadT = 99; if (e.actor) e.actor.root.visible = false; if (e.bar) e.bar.visible = false; } else e.deadT = 99; }
    if (run) { run.mobs = []; run.boss = null; }
  }
  const level = () => Math.max(2, Math.min(40, P.level)) + run.floor;
  function freeSpot(minHero = 11) {
    const F = FLOORS[run.floor], L = arena().layouts[run.layout];
    for (let i = 0; i < 40; i++) {
      const x = F.ox + (Math.random() * 2 - 1) * (HX - 4), z = F.oz + (Math.random() * 2 - 1) * (HZ - 4) - 1;
      if (Math.hypot(x - P.pos.x, z - P.pos.z) < minHero) continue;
      if (L.obst.some(([ox, oz, r]) => Math.hypot(x - ox, z - oz) < r + 1.6)) continue;
      return { x, z };
    }
    return { x: F.ox, z: F.oz - HZ + 6 };
  }
  function spawn(type, o = {}) {
    const p = o.at ?? freeSpot(), d = run.depth, A = 1 + 0.2 * run.asc;
    const e = W.makeEnemy(type, level(), p.x, p.z, 'dng', { dng: true, rogue: true, last: new THREE.Vector3(p.x, 0, p.z), state: 'chase', ...(o.extra ?? {}) });
    e.spawn = { x: p.x, z: p.z };
    e.st = { ...e.st, hp: Math.round(e.st.hp * (1 + 0.05 * d) * (o.hp ?? 1) * A), atk: e.st.atk * (1 + 0.03 * d) * (o.atk ?? 1) * A }; e.hp = e.st.hp;
    e.souls = o.souls ?? 1;
    if (o.elite) { forceElite(e, o.elite); e.souls = 5; }
    W.activate(e);
    vfx.pillar(new THREE.Vector3(p.x, 0, p.z), 1.2, 7, ROOM[run.type].color, 0.5);
    run.mobs.push(e);
    return e;
  }
  function pickType() { const pool = FLOORS[run.floor].mobs; let t = Math.random() * pool.reduce((a, m) => a + m[1], 0); for (const m of pool) { if ((t -= m[1]) <= 0) return m[0]; } return pool[0][0]; }
  // Рядовые враги Бездны слабее обычных: их много, и автобой косит их пачками (WEAK). Опасность — тяжёлые, элита и ловушки.
  const WEAK = { hp: 0.4, atk: 0.65 };
  const aliveN = () => run.mobs.reduce((n, e) => n + (e.state !== 'dead' ? 1 : 0), 0);
  function wave(n, heavy = 0) {
    n = Math.min(n, Math.max(0, MAX_ALIVE - aliveN()));
    for (let i = 0; i < n; i++) spawn(pickType(), WEAK);
    for (let i = 0; i < heavy; i++) spawn(FLOORS[run.floor].heavy, { hp: 0.8, souls: 3 });
    run.waveAt = run.clock; if (n || heavy) sfx.play('horn');
  }
  const MAX_ALIVE = 20;                                      // врагов на арене разом: у каждого своя модель с костями
  function startFight() {
    const f = run.floor, r = run.room, F = FLOORS[f];
    run.phase = 'fight'; run.mobs = []; run.wavesLeft = 0; run.mode = 'clear'; run.clock = 0; run.hazT = 5; run.bossT = 6; run.addT = 12; run.zones = [];
    if (run.type === 'elite') {
      wave(7 + 2 * f);
      spawn(F.heavy, { elite: f >= 2 ? 2 : 1 }); spawn(pickType(), { elite: 1 });
      run.wavesLeft = 1; run.waveN = 6 + 2 * f; run.waves = 2;
      ui.banner('Элита бездны');
    } else if (run.type === 'boss') {
      const Bd = F.boss, L = level(), A = 1 + 0.2 * run.asc;
      const e = spawn(Bd.type, { at: { x: F.ox, z: F.oz - 6 }, extra: { boss: true }, souls: 0 });
      e.st = { ...e.st, hp: Math.round((Bd.hp[0] + Bd.hp[1] * L) * (1 + 0.05 * run.depth) * A), atk: (Bd.atk[0] + Bd.atk[1] * L) * (1 + 0.03 * run.depth) * A, def: Bd.def[0] + Bd.def[1] * L }; e.hp = e.st.hp;
      e.tpl = { ...BOSSES[Bd.type], name: `${BOSSES[Bd.type].name}, хозяин этажа` };
      run.boss = e; run.enraged = false; run.waves = 1;
      ui.banner(`${BOSSES[Bd.type].name} ждал вас`); sfx.play('bossintro'); vfx.kick(0.6);
    } else if (r > 0 && rnd() < 0.3) {                       // удержание: враги идут, пока не выйдет время
      run.mode = 'survive'; run.left = 40 + 5 * f; run.addT = 0;
      ui.banner(`Продержитесь ${run.left} секунд`);
    } else {                                                 // зачистка: волны по времени или когда прежняя почти перебита
      run.waves = 3 + (r >= 3 ? 1 : 0); run.wavesLeft = run.waves - 1; run.waveN = 7 + f + Math.floor(r / 2);
      wave(run.waveN, 0);
      if (run.asc >= 3) spawn(pickType(), { elite: 1 });
    }
    showHud();
  }
  // ----- ловушки на полу: круг или полоса загорается, через delay бьёт героя, если он не ушёл -----
  const HAZ = { rogue: true, hazard: true };                 // «хозяин» ловушек: по нему они гасятся при смене комнаты и выходе
  const clearHazards = () => { for (const t of G.telegraphs) if (t.owner === HAZ) t.cancel = true; };
  const hazardDmg = () => (9 + 5 * level()) * 1.5 * (1 + 0.2 * run.asc);
  function hazard(shape, at, dir, delay, color, k = 1) {
    const r0 = run;
    W.telegraph(shape, at, dir, delay, color, (t) => {
      if (run !== r0 || run.paused || P.dead) return;
      if (shape.shape === 'circle') { vfx.ring(t.pos, color, shape.radius * 0.3, shape.radius * 1.15, 0.35); vfx.pillar(new THREE.Vector3(t.pos.x, 0, t.pos.z), shape.radius * 0.5, 8, color, 0.35); }
      if (W.inShape(shape, t.pos, t.dir, P.pos, 0.4)) W.damagePlayer(hazardDmg() * k);
    }, HAZ);
  }
  function roomHazards(dt) {
    if (run.room === 0 && run.floor === 0) return;            // первая комната забега без ловушек
    if ((run.hazT -= dt) > 0) return;
    const F = FLOORS[run.floor], more = run.asc >= 4 ? 1 : 0;
    run.hazT = 6.5 - 0.7 * run.floor - more * 1.5;
    const col = F.boss.color, lead = P.hasMove ? 2.5 : 0, dx = P.move.x - P.pos.x, dz = P.move.z - P.pos.z, L = Math.hypot(dx, dz) || 1;
    hazard({ shape: 'circle', radius: 3.4 }, { x: P.pos.x + dx / L * lead, z: P.pos.z + dz / L * lead }, null, 1.25, col);      // один круг — туда, куда герой бежит
    for (let i = 0; i < 1 + run.floor + more; i++) hazard({ shape: 'circle', radius: 3 }, freeSpot(0), null, 1.25 + i * 0.25, col);
  }
  // Приёмы боссов на арене: от них уходят ногами
  function bossMoves(dt) {
    const b = run.boss; if (!b || b.state === 'dead') return;
    if ((run.addT -= dt) <= 0) { run.addT = 14; if (aliveN() < 9) wave(4); }      // подручные: чтобы автобою было кого косить и откуда брать души
    if ((run.bossT -= dt) > 0) return;
    const F = FLOORS[run.floor], col = F.boss.color, fast = run.enraged ? 0.7 : 1;
    if (F.id === 'crypt' || (F.id === 'throne' && run.enraged && Math.random() < 0.4)) {      // костяной дождь
      run.bossT = 7 * fast; ui.banner('Костяной дождь');
      hazard({ shape: 'circle', radius: 3.4 }, { x: P.pos.x, z: P.pos.z }, null, 1.3, col);
      for (let i = 0; i < 6; i++) hazard({ shape: 'circle', radius: 3.2 }, freeSpot(0), null, 1.3 + i * 0.2, col);
    } else if (F.id === 'forge') {                            // огненные полосы через всю арену, между ними безопасные проходы
      run.bossT = 8 * fast; ui.banner('Горн выдыхает пламя');
      const off = Math.random() * 10;
      for (let z = -HZ + 3 + off; z < HZ - 2; z += 10) hazard({ shape: 'rect', length: NX * CELL, width: 4.6 }, { x: F.ox - HX, z: F.oz + z }, { x: 1, z: 0 }, 1.7, 0xff6a1a, 1.2);
    } else {                                                  // безопасный круг: всё вне его накрывает тлен
      run.bossT = 11 * fast; ui.banner('Тлен идёт: встаньте в зелёный круг');
      const at = freeSpot(0), r0 = run, R = 6.5;
      W.telegraph({ shape: 'circle', radius: R }, at, null, 3.4, 0x60ff90, () => {
        if (run !== r0 || run.paused || P.dead) return;
        vfx.ring({ x: F.ox, z: F.oz }, col, 4, 34, 0.7); vfx.kick(0.5); sfx.play('boom');
        if (Math.hypot(P.pos.x - at.x, P.pos.z - at.z) > R) W.damagePlayer(hazardDmg() * 2.2); else vfx.ring(at, 0x60ff90, 1, R, 0.5);
      }, HAZ);
    }
  }
  // ----- подбираемое: души (уровни забега), осколки и лечение. Лежат недолго и гаснут -----
  const dropTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const DROP = { soul: { color: 0x9ad0ff, life: 12, size: 1.1 }, shard: { color: 0xc98cff, life: 8, size: 1.3 }, heal: { color: 0x70f090, life: 8, size: 1.5 } };
  const dropMat = Object.fromEntries(Object.entries(DROP).map(([k, d]) => [k, new THREE.SpriteMaterial({ map: dropTex, color: d.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })]));
  const dropPool = [], drops = [];
  function drop(kind, x, z) {
    if (drops.length >= 90) return;
    const sp = dropPool.pop() ?? new THREE.Sprite(dropMat[kind]);
    sp.material = dropMat[kind]; sp.userData.noCull = true; sp.renderOrder = 21; sp.scale.setScalar(DROP[kind].size);
    const a = Math.random() * 6.28, d = Math.random() * 1.6; sp.position.set(x + Math.cos(a) * d, 0.9, z + Math.sin(a) * d);
    scene.add(sp); drops.push({ kind, sp, t: 0 });
  }
  function clearDrops() { for (const d of drops) { scene.remove(d.sp); dropPool.push(d.sp); } drops.length = 0; }
  const healK = () => (run.asc >= 2 ? 0.6 : 1);               // Глубина II: лечение в забеге слабее
  function heal(part, color = 0x70e090) { if (P.dead || part <= 0) return; P.hp = Math.min(P.stats.maxHp, P.hp + P.stats.maxHp * part * healK()); vfx.ring(P.pos, color, 0.5, 4, 0.5); }
  function updateDrops(dt, t) {
    const reach = 3 + 3 * (run.boons.magnet || 0);
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i], D = DROP[d.kind], sp = d.sp; d.t += dt;
      const dx = P.pos.x - sp.position.x, dz = P.pos.z - sp.position.z, dist = Math.hypot(dx, dz);
      if (dist < reach && dist > 0.01) { const v = Math.min(dist, (10 + (reach - dist) * 4) * dt); sp.position.x += dx / dist * v; sp.position.z += dz / dist * v; }
      const left = D.life - d.t;
      sp.position.y = 0.9 + Math.sin(t * 4 + i) * 0.15; sp.visible = left > 2 || Math.sin(t * 22) > 0;      // перед исчезновением мигает
      if (dist < 1.3) {
        if (d.kind === 'soul') gainSoul(1); else if (d.kind === 'shard') { addShards(1); W.floatAt?.(P.pos, 2.8, '+осколок', 'xp'); } else heal(0.06);
        sfx.play('pick');
      } else if (left > 0) continue;
      scene.remove(sp); dropPool.push(sp); drops.splice(i, 1);
    }
  }
  // уровни забега: душ нужно всё больше; на уровне время замирает и герой берёт дар
  const soulsNeed = () => 8 + 4 * run.lvl;
  function gainSoul(n) {
    run.xp += n;
    while (run.xp >= soulsNeed()) { run.xp -= soulsNeed(); run.lvl++; run.pendingLv++; }
    if (run.pendingLv && !run.offer && run.phase === 'fight') levelOffer();
  }
  function levelOffer() {
    run.pendingLv--; run.paused = true;
    run.offer = { list: rollBoons(0), bonus: 0, mid: true, title: 'Души дали силу: выберите дар' };
    sfx.play('level'); vfx.ring(P.pos, 0x9ad0ff, 0.5, 6, 0.5); showOffer();
  }
  // ----- дары, меняющие умения: срабатывают, когда умение применено (его откат подскочил) -----
  const zonesTick = (dt) => {
    for (let i = run.zones.length - 1; i >= 0; i--) {
      const z = run.zones[i]; z.t -= dt; z.tick -= dt;
      if (Math.random() < 0.5) vfx.emit(z.x + (Math.random() - 0.5) * z.r * 1.6, 0.2, z.z + (Math.random() - 0.5) * z.r * 1.6, 0, 1.5 + Math.random() * 1.5, 0, 0.5, 0.5, 2.6, 0.9, 0.2);
      if (z.tick <= 0) { z.tick = 0.5; vfx.ring(z, 0xff8a3c, z.r * 0.8, z.r, 0.3); for (const e of run.mobs) if (e.state !== 'dead' && Math.hypot(e.pos.x - z.x, e.pos.z - z.z) <= z.r + e.tpl.radius) { e.burnT = 3; hit(e, z.mult); } }
      if (z.t <= 0) run.zones.splice(i, 1);
    }
  };
  const lastCd = {}, aimV = new THREE.Vector3();
  function skillHooks(dt) {
    for (const e of run.mobs) if (e.burnT > 0) e.burnT -= dt;
    if (run.pull) {                                           // воронка: враги стягиваются к герою
      run.pull.t -= dt;
      for (const e of run.mobs) { if (e.state === 'dead' || e.boss || e.leap) continue; const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, d = Math.hypot(dx, dz); if (d < run.pull.r && d > 1.8) { const v = Math.min(d - 1.6, 9 * dt); e.pos.x += dx / d * v; e.pos.z += dz / d * v; } }
      if (run.pull.t <= 0) run.pull = null;
    }
    for (const id of P.skills) {
      const cd = P.cds[id] || 0, was = lastCd[id] || 0; lastCd[id] = cd;
      if (cd <= was + 0.4) continue;                          // умение только что применено
      const k = scaleSkill(P, SKILLS[id]), B0 = run.boons, aim = run.aim ?? G.cursor; run.aim = null;
      aimV.set(aim.x - P.pos.x, 0, aim.z - P.pos.z); if (aimV.lengthSq() < 0.01) aimV.set(0, 0, 1); aimV.normalize();
      if (k.type === 'cone' && B0.echo) {
        const at = { x: P.pos.x, z: P.pos.z }, dir = { x: aimV.x, z: aimV.z }, shape = { shape: 'cone', range: k.range, angle: k.angle }, r0 = run, m = k.mult * (0.25 + 0.25 * B0.echo);
        setTimeout(() => { if (run !== r0) return; vfx.slash?.(at, aimV.clone().set(dir.x, 0, dir.z), k.range, k.angle, 0x9ad0ff, 0.28); for (const e of run.mobs) if (e.state !== 'dead' && W.inShape(shape, at, dir, e.pos, e.tpl.radius)) hit(e, m); }, 350);
      } else if (k.type === 'spin' && B0.vortex) { run.pull = { t: 1.4, r: 6 + 3 * B0.vortex }; vfx.ring(P.pos, 0x9ad0ff, 6 + 3 * B0.vortex, 1, 0.5); }
      else if (k.type === 'ground' && B0.scorch) { const d = Math.min(k.castRange, Math.hypot(aim.x - P.pos.x, aim.z - P.pos.z)); run.zones.push({ x: P.pos.x + aimV.x * d, z: P.pos.z + aimV.z * d, r: k.radius, t: 4 + (k.delay || 0), tick: (k.delay || 0) + 0.2, mult: 0.2 * B0.scorch }); }
      else if (k.type === 'buff' && B0.warcry) { vfx.ring(P.pos, 0xffd060, 1, 9, 0.5); for (const e of run.mobs) if (e.state !== 'dead' && !e.boss && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < 9) e.stun = Math.max(e.stun, 1 + 0.5 * B0.warcry); heal(0.08 * B0.warcry, 0xffd060); }
      else if (k.type === 'charge' && B0.trail) { for (let i = 0; i < 4; i++) run.zones.push({ x: P.pos.x + aimV.x * k.length * i / 3, z: P.pos.z + aimV.z * k.length * i / 3, r: 2.4, t: 3, tick: 0.1 + i * 0.05, mult: 0.25 * B0.trail }); }
    }
  }

  // ----- комнаты и двери -----
  function nextDoors() {
    if (run.room === ROOMS - 1) return [null, run.floor < FLOORS.length - 1 ? 'down' : null, null];
    if (run.room === ROOMS - 2) return [null, 'boss', null];
    const peaceful = ['treasure', 'rest', 'altar'].includes(run.type);
    let pool = peaceful ? [['fight', 3], ['elite', 2]] : [['fight', 50], ['elite', run.room ? 18 : 0], ['treasure', 12], ['rest', 12], ['altar', 9]];
    const out = [], count = peaceful ? 2 : rnd() < 0.45 ? 3 : 2;
    while (out.length < count && pool.some((p) => p[1] > 0)) { let t = rnd() * pool.reduce((a, p) => a + p[1], 0); for (const p of pool) { if ((t -= p[1]) <= 0) { out.push(p[0]); p[1] = 0; break; } } }
    if (!out.includes('fight') && !out.includes('elite')) out[0] = 'fight';
    return out.length === 3 ? out : [out[0], null, out[1]];
  }
  function openDoors() {
    if (!run) return;
    run.phase = 'doors'; setDoors(nextDoors());
    heal(0.12 * (run.boons.spring || 0) + 0.04 * up('camp'));
    sfx.play('bell'); showHud();
  }
  function door(k) {
    const type = run?.doors?.[k]; if (!type || run.phase !== 'doors' || run.moving) return;
    run.moving = true; fade.classList.add('on'); sfx.play('click');
    setTimeout(async () => {
      if (!run) { fade.classList.remove('on'); return; }
      if (type === 'down') { run.floor++; run.room = 0; await enterFloor(); enterRoom('fight'); ui.banner(`Этаж ${run.floor + 1}: ${FLOORS[run.floor].name}`); }
      else { run.room++; enterRoom(type); }
      run.moving = false; fade.classList.remove('on');
    }, 320);
  }
  async function enterFloor() {
    const fi = run.floor;
    if (!arenas[fi]) await build(fi);
    arenas.forEach((a, i) => { if (a) a.root.visible = i === fi; });
    def.ox = FLOORS[fi].ox - HX; def.oz = FLOORS[fi].oz - HZ;
    setLights(true);
  }
  function enterRoom(type) {
    const F = FLOORS[run.floor], A = arena();
    clearMobs(); clearHazards(); clearDrops();
    run.type = type; run.spotUsed = false; run.boss = null; run.zones = []; run.pull = null; run.paused = false;
    const peaceful = ['treasure', 'rest', 'altar'].includes(type);
    setLayout(peaceful ? PEACE_LAYOUT : type === 'boss' ? 0 : (rnd() * 4) | 0);
    for (const [t, g] of Object.entries(A.spot.props)) g.visible = t === type;
    setDoors(null);
    P.pos.set(F.ox, 0, F.oz + HZ - 5); P.hasMove = false; P.target = null; P.interact = null; P.path = null; lastOk.copy(P.pos); W.focus?.copy(P.pos);
    if (peaceful) { run.phase = 'event'; run.depth++; openDoors(); ui.banner(ROOM[type].name); }      // мирная комната засчитывается сразу
    else startFight();
    showHud();
  }
  function roomCleared() {
    if (!run || run.phase !== 'fight') return;
    const f = run.floor, boss = run.type === 'boss', elite = run.type === 'elite';
    run.depth++; run.phase = 'reward';
    if (boss) delete P.bossKills[FLOORS[f].boss.type];       // боссы Бездны в счёт побед над боссами мира (очки талантов) не идут
    const L = level(), coins = Math.round((24 + 5 * L) * (1 + 0.12 * run.depth) * (boss ? 5 : elite ? 2 : 1));
    P.coins += coins; run.coins += coins;
    W.gainXp(Math.round(12 * L * (1 + 0.08 * run.depth) * (boss ? 6 : elite ? 2 : 1)), boss ? 6 : 0);
    addShards(boss ? 20 * (f + 1) : elite ? 8 + 2 * f : 3 + f);
    if (boss) {
      const g = rollGear(Math.min(P.level + 1, 40), P.clsId);
      if (g) give(W.makeItem(g.id, Math.min(3, Math.max(g.q, f + 1))));
      sfx.play('bossdown'); ui.banner(`${BOSSES[FLOORS[f].boss.type].name} повержен`);
      if (f === FLOORS.length - 1) { run.won = true; W.save(); showHud(); setTimeout(() => finish('win'), 1600); return; }
    } else ui.banner('Комната пройдена');
    W.save(); showHud();
    clearHazards(); run.zones = [];
    // рядовой бой дар не даёт: дары приходят с уровнями забега (души). Невыбранные уровни выдаются сейчас
    if (elite || boss) offer(1); else if (run.pendingLv) { run.pendingLv--; offer(0); } else openDoors();
  }
  function give(it) {
    if (P.bag.length < CONFIG.bagSize) { P.bag.push(it); run.items.push(`<span style="color:${QUALITY[it.q][1]}">${esc(it.name)}</span>`); ui.log(`Бездна отдала: <span style="color:${QUALITY[it.q][1]}">${esc(it.name)}</span>.`); }
    else { const c = W.actions.itemValue(it); P.coins += c; run.coins += c; ui.log(`${esc(it.name)}: сумка полна, продано за ${c}.`); }
  }
  function addShards(n) { const k = Math.max(1, Math.round(n * (1 + 0.15 * up('greed') + 0.15 * (run.boons.greed || 0)) * (1 + 0.25 * run.asc))); run.shards += k; meta().shards += k; }
  function useSpot() {
    if (!run || run.spotUsed || run.phase !== 'doors') return;
    if (run.type === 'treasure') {
      run.spotUsed = true;
      const L = level(), coins = Math.round((60 + 12 * L) * (1 + 0.1 * run.depth)); P.coins += coins; run.coins += coins; addShards(6 + 2 * run.floor);
      ui.log(`В сундуке ${coins} монет и осколки бездны.`);
      if (Math.random() < 0.6) { const g = rollGear(Math.min(P.level + 1, 40), P.clsId); if (g) give(W.makeItem(g.id, Math.max(g.q, 1))); }
      sfx.play('coin'); vfx.ring(P.pos, 0xffd060, 0.5, 4, 0.5);
    } else if (run.type === 'rest') {
      run.spotUsed = true; heal(0.5); P.mp = P.stats.maxMp;
      ui.banner('Силы возвращаются'); sfx.play('drink');
    } else if (run.type === 'altar') {
      if (P.hp <= P.stats.maxHp * 0.25) { ui.log('Алтарь требует крови, а её у вас почти не осталось.'); return; }
      run.spotUsed = true; P.hp -= P.stats.maxHp * 0.2; sfx.play('hurt'); vfx.ring(P.pos, 0x60d0ff, 0.5, 5, 0.6);
      offer(2, true);
    }
    W.save(); ui.refresh(); showHud();
  }

  // ----- дары -----
  // bonus: 0 обычная комната, 1 элита и босс, 2 алтарь (только редкие и эпические)
  function rollBoons(bonus) {
    const luck = up('luck') + (run.boons.lucky || 0), d = run.depth;
    const w = bonus === 2 ? [0, 70, 30 + 4 * luck] : [70, 22 + 1.2 * d + 6 * luck + (bonus ? 15 : 0), 4 + 0.5 * d + 2.5 * luck + (bonus ? 6 : 0)];
    const out = [];
    for (let i = 0; i < 3; i++) {
      let t = rnd() * (w[0] + w[1] + w[2]), rar = t < w[0] ? 0 : t < w[0] + w[1] ? 1 : 2;
      let pool = [];
      const ok = (b) => (run.boons[b.id] || 0) < b.max && !out.includes(b) && (!b.need || P.bossKills[b.need]);      // трофейные — только после победы над боссом мира
      for (let r = rar; r >= 0 && !pool.length; r--) pool = BOONS.filter((b) => b.rar === r && ok(b));
      if (!pool.length) pool = BOONS.filter(ok);
      if (pool.length) out.push(pool[(rnd() * pool.length) | 0]);
    }
    return out;
  }
  function offer(bonus, keepDoors) {
    run.offer = { list: rollBoons(bonus), bonus, keepDoors };
    showOffer();
  }
  function showOffer() {
    const o = run.offer; if (!o) return;
    pick.innerHTML = `<h3>${o.title ?? (o.bonus === 2 ? 'Алтарь принял жертву' : 'Выберите дар')}</h3><div class="rp-cards">${o.list.map((b, i) => { const n = (run.boons[b.id] || 0) + 1; return `<button type="button" class="rp-card" data-i="${i}" style="--rc:${RAR[b.rar].color}"><em>${RAR[b.rar].name}${n > 1 ? ` · ступень ${n}` : ''}</em>${art(b.icon)}<b>${b.name}</b><span>${boonText(b, n)}</span></button>`; }).join('')}</div>
      <div class="rp-foot">${run.rerolls > 0 ? `<button type="button" class="btn" data-a="reroll">Заменить дары (осталось ${run.rerolls})</button>` : ''}<button type="button" class="btn" data-a="skip">Отказаться</button></div>`;
    pick.style.display = 'flex';
  }
  function take(i) {
    const o = run?.offer; if (!o) return;
    const b = o.list[i];
    if (b) {
      run.boons[b.id] = (run.boons[b.id] || 0) + 1;
      if (b.id === 'phoenix' || b.id === 't_lich') run.revives++;
      if (b.id === 'lucky') run.rerolls++;
      const hp0 = P.stats.maxHp; W.recalc();
      if (P.stats.maxHp > hp0) P.hp += P.stats.maxHp - hp0;      // прибавка к здоровью приходит полной
      P.hp = Math.min(P.hp, P.stats.maxHp); P.mp = Math.min(P.mp, P.stats.maxMp);
      ui.log(`Дар бездны: <b style="color:${RAR[b.rar].color}">${b.name}</b>. ${boonText(b, run.boons[b.id])}.`);
      sfx.play('talent'); vfx.ring(P.pos, 0xc98cff, 0.5, 5, 0.6);
    }
    run.offer = null; pick.style.display = 'none'; ui.refresh();
    if (o.start) { enterRoom('fight'); return; }
    if (o.mid) { if (run.pendingLv && run.phase === 'fight') { levelOffer(); return; } run.paused = false; showHud(); return; }
    if (run.pendingLv && run.phase === 'reward') { run.pendingLv--; offer(0, o.keepDoors); return; }
    if (!o.keepDoors) openDoors(); else showHud();
  }
  pick.addEventListener('click', (e) => {
    const c = e.target.closest('button'); if (!c || !run?.offer) return;
    if (c.dataset.i) take(+c.dataset.i);
    else if (c.dataset.a === 'skip') take(-1);
    else if (c.dataset.a === 'reroll' && run.rerolls > 0) { run.rerolls--; run.offer.list = rollBoons(run.offer.bonus); showOffer(); sfx.play('click'); }
  });

  // ----- вход, выход, итог -----
  const lastOk = new THREE.Vector3();
  let nextMode = null;                                       // чем станет следующий вход: { weekly } — ставит кнопка в карточке
  async function enter(tier, opts = {}) {
    if (G.dng || run) return;
    const mode = nextMode ?? {}; nextMode = null;
    if (!FILES.m_dungeon) { ui.log('Бездна доступна только в игре, запущенной с компьютера: на этой странице нет её моделей.'); return; }
    ui.closeAll();
    const back = opts.backPos ?? { x: P.pos.x, z: P.pos.z };
    run = { floor: 0, room: 0, depth: 0, type: 'fight', phase: 'enter', boons: {}, revives: up('phoenix'), rerolls: up('reroll'), shards: 0, coins: 0, items: [], mobs: [], boss: null, doors: null, back, t0: performance.now(), stormT: 3, novaT: 3,
      asc: mode.weekly ? 0 : Math.min(meta().asc || 0, meta().ascMax || 0), week: mode.weekly ? weekId() : null, rng: mode.weekly ? seeded(`abyss-${weekId()}`) : null,
      xp: 0, lvl: 0, pendingLv: 0, zones: [], clock: 0, paused: false };
    if (!arenas[0]) ui.banner('Спуск в Бездну…');
    try { await enterFloor(); } catch (err) { console.warn('Бездна не собралась:', err); ui.log('Бездна не загрузилась.'); run = null; return; }
    W.mount?.dismount?.('Лошадь осталась у входа.');
    meta().runs++;
    // все умения класса на время забега (как в js/dungeon.js); в сохранение идут изученные
    run.learned = { skills: [...P.skills], bar: [...P.bar] };
    G.dngBackup = { skills: run.learned.skills, bar: run.learned.bar };
    const all = Object.keys(SKILLS).filter((id) => (!SKILLS[id].cls || SKILLS[id].cls === P.clsId) && profSkillOk(id, P));
    P.skills = all;
    const fresh = all.filter((id) => SKILLS[id].type && SKILLS[id].type !== 'passive' && !run.learned.bar.includes(id));
    P.bar = [...run.learned.bar]; for (let i = 0; i < P.bar.length && fresh.length; i++) if (!P.bar[i]) P.bar[i] = fresh.shift();
    P.cds = {};
    G.dng = true; G.dngZone = 'rogue';
    W.recalc(); P.hp = P.stats.maxHp; P.mp = P.stats.maxMp;
    hud.style.display = 'flex'; result.style.display = 'none';
    ui.banner(run.week ? `Забег недели · ${FLOORS[0].name}` : `Бездна${run.asc ? ` · ${ASC[run.asc].name}` : ''} · ${FLOORS[0].name}`);
    ui.log('Бездна: три этажа по шесть комнат. После боя — дар на этот забег и выбор двери. Гибель заканчивает забег. Лестница за спиной — выход в город.');
    ui.log('Все умения класса выданы на время забега. Автобой включён: бегайте, герой бьёт и применяет умения сам. Выключить — кнопка «Авто» вверху.');
    if (up('gift')) { const F = FLOORS[0]; setLayout(PEACE_LAYOUT); setDoors(null); P.pos.set(F.ox, 0, F.oz + HZ - 5); P.hasMove = false; lastOk.copy(P.pos); run.phase = 'gift'; run.offer = { list: rollBoons(0), bonus: 0, start: true }; showOffer(); showHud(); }
    else enterRoom('fight');
    ui.refresh();
  }
  function exit(silent) {
    if (!G.dng || !run) return;
    const r = run, reason = r.won ? 'win' : r.died ? 'dead' : 'left';
    clearMobs(); clearHazards(); clearDrops();
    for (const a of arenas) if (a) { a.root.visible = false; for (const L of a.layouts) { for (const o of L.live) world.obst.remove(o); L.live = []; } }
    run = null; setLights(false);
    G.dng = false; G.dngZone = null; G.dngBackup = null;
    if (r.learned) { P.skills = r.learned.skills; P.bar = r.learned.bar; }
    W.recalc(); P.hp = Math.min(P.hp, P.stats.maxHp); P.mp = Math.min(P.mp, P.stats.maxMp);
    hud.style.display = 'none'; pick.style.display = 'none'; list.style.display = 'none'; fade.classList.remove('on');
    if (!silent) { P.pos.set(r.back.x, 0, r.back.z + 2.5); P.hasMove = false; P.target = null; ui.banner('Вы вернулись в город'); }
    record(r, reason);
    ui.refresh(); W.save();
  }
  function finish(reason) { if (!run) return; if (reason === 'win') run.won = true; W.dungeon.exit(false); }
  function record(r, reason) {
    const time = Math.round((performance.now() - r.t0) / 1000), m = meta();
    const better = !m.best || r.asc > (m.best.asc || 0) || (r.asc === (m.best.asc || 0) && (r.depth > m.best.depth || (r.depth === m.best.depth && time < m.best.time)));
    if (r.depth && better && !r.week) m.best = { depth: r.depth, time, win: !!r.won, asc: r.asc };
    if (r.week && r.depth && (m.weekly?.week !== r.week || r.depth > m.weekly.depth || (r.depth === m.weekly.depth && time < m.weekly.time))) m.weekly = { week: r.week, depth: r.depth, time };
    let opened = null;
    if (r.won && !r.week && r.asc === (m.ascMax || 0) && r.asc < ASC.length - 1) { m.ascMax = r.asc + 1; m.asc = m.ascMax; opened = ASC[m.ascMax]; }
    let place = 0;
    if (r.depth) {
      const rec = { hero: P.name, cls: P.clsId, hlv: P.level, depth: r.depth, win: r.won ? 1 : 0, time, asc: r.asc, ...(r.week ? { week: r.week } : {}), date: Date.now() };
      const board = loadRogueBoard(); board.push(rec); sortBoard(board); saveRogueBoard(board); place = board.indexOf(rec) + 1;
      if (online) roguePost(rec).then((x) => { if (x?.place) ui.log(`Бездна: место в общем рейтинге сервера ${x.place}.`); serverBoard = null; });
    }
    const boons = Object.entries(r.boons).map(([id, n]) => `<span style="color:${RAR[boonById[id].rar].color}">${boonById[id].name}${n > 1 ? ` ×${n}` : ''}</span>`);
    const title = reason === 'win' ? 'Бездна пройдена' : reason === 'dead' ? 'Бездна взяла своё' : 'Забег прерван';
    result.innerHTML = `<h3>${title}</h3><p>${r.week ? 'Забег недели · ' : r.asc ? `${ASC[r.asc].name} · ` : ''}Пройдено комнат: <b>${r.depth}</b> из ${FLOORS.length * ROOMS} · этаж ${r.floor + 1} · ${fmtTime(time)} · уровень забега ${r.lvl + 1}${r.depth && better && !r.week ? ' · <b>личный рекорд</b>' : ''}</p>${opened ? `<p><b>Открыта ступень «${opened.name}»:</b> ${opened.text}, осколков на 25% больше.</p>` : ''}
      <div class="rift-reward"><span>${art('quality')}${r.shards} осколков</span><span>${art('coins')}${r.coins}</span>${r.items.map((s) => `<span>${s}</span>`).join('')}</div>
      ${boons.length ? `<p class="muted small">Дары забега: ${boons.join(', ')}</p>` : ''}${place ? `<p class="muted small">Место в таблице этого компьютера: ${place}</p>` : ''}
      <p class="muted small">Осколки тратятся на постоянные улучшения в окне «Подземелья».</p><div class="acts"><button type="button" class="btn gold" data-a="ok">Закрыть</button></div>`;
    result.style.display = 'block';
    ui.log(`Бездна: пройдено комнат ${r.depth}, получено осколков ${r.shards}.`);
    if (reason === 'win') sfx.play('level');
  }
  result.addEventListener('click', (e) => { if (e.target.closest('button')) { result.style.display = 'none'; sfx.play('click'); } });

  // ----- автобой: игрок бегает, удары и умения срабатывают сами -----
  const cur = new THREE.Vector3(), mv = new THREE.Vector3();
  function autoFight(dt, alive) {
    if (meta().auto === false || !alive.length || P.dead || inside(P.pos.x, P.pos.z) === false) return;
    const s = P.stats, dist = (e) => Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) - e.tpl.radius;
    const seen = alive.filter((e) => e.actor && !world.obst.blocksAttack(P.pos, e.pos));
    if (!seen.length) return;
    let near = seen[0], nd = dist(near); for (const e of seen) { const d = dist(e); if (d < nd) { nd = d; near = e; } }
    // обычный удар по ближнему врагу в пределах досягаемости; бежать герой при этом не перестаёт
    if (!P.attackTarget && nd <= s.range && P.atkTimer <= 0 && !P.pending && P.lock <= 0 && P.dashT <= 0 && !P.channel) {
      P.atkTimer = s.attackInterval; P.actor.attack(s.hitDelay); sfx.play(P.actor.actions?.draw ? 'draw' : CLASSES[P.clsId]?.ranged ? 'cast' : 'swing');
      P.pending = { t: s.hitDelay, target: near }; P.target = near;
    }
    // умения: не чаще раза в 0,6 с, по одному; цель подставляется на место курсора
    if ((run.autoT = (run.autoT || 0) - dt) > 0 || P.lock > 0 || P.dashT > 0 || P.channel) return;
    for (const id of P.skills) {
      const raw = SKILLS[id]; if (!raw?.type || raw.type === 'passive' || (raw.type === 'charge' && !run.boons.onslaught) || (P.cds[id] || 0) > 0) continue;
      const k = scaleSkill(P, raw), cost = skillCost(P, k);
      if (paysHp(P) ? P.hp <= cost + P.stats.maxHp * 0.3 : P.mp < cost) continue;
      let at = null;
      if (k.type === 'cone') { if (nd <= k.range * 0.85) at = near.pos; }
      else if (k.type === 'spin') { if (nd <= k.radius * 0.8) at = near.pos; }
      else if (k.type === 'ground') {                        // туда, где врагов в круге больше всего
        let best = 0;
        for (const e of seen) { if (dist(e) > k.castRange) continue; let n = 0; for (const m of seen) if (Math.hypot(m.pos.x - e.pos.x, m.pos.z - e.pos.z) <= k.radius) n += m.boss || m.elite ? 3 : 1; if (n > best) { best = n; at = e.pos; } }
      } else if (k.type === 'charge') {                      // «Натиск»: рывок сквозь группу из трёх и более
        for (const e of seen) { const d = dist(e); if (d > k.length || d < 2) continue; const dir = { x: (e.pos.x - P.pos.x) / (d + e.tpl.radius), z: (e.pos.z - P.pos.z) / (d + e.tpl.radius) }; let n = 0; for (const m of seen) if (W.inShape({ shape: 'rect', length: k.length, width: k.width }, P.pos, dir, m.pos, m.tpl.radius)) n++; if (n >= 3 && inside(P.pos.x + dir.x * k.length, P.pos.z + dir.z * k.length)) { at = e.pos; break; } }
      } else if (k.type === 'buff') { if (nd <= 14 && P.rageT <= 0 && (!k.heal || P.hp < P.stats.maxHp * 0.7)) at = near.pos; }
      if (!at) continue;
      const hadMove = P.hasMove; cur.copy(G.cursor); mv.copy(P.move);
      G.cursor.set(at.x, 0, at.z); run.aim = { x: at.x, z: at.z }; W.castSkill(id); G.cursor.copy(cur);
      if (hadMove) { P.move.copy(mv); P.hasMove = true; }       // бег не прерывается: герой продолжит путь после замаха
      run.autoT = [0.6, 0.4, 0.2][run.boons.tempo || 0];
      return;
    }
  }

  // ----- каждый кадр -----
  const hit = (e, mult) => { if (e.state !== 'dead' && e.actor && e.hp > 0) W.damageEnemy(e, mult, { skill: true, from: e.pos, forge: true }); };
  function update(dt = 0.016) {
    if (!G.dng || !run) return;
    const F = FLOORS[run.floor];
    if (Math.abs(P.pos.x - F.ox) > 150 || Math.abs(P.pos.z - F.oz) > 150) { exit(true); return; }      // героя унесло: возрождение у костра после гибели
    if (P.dead) {
      run.died = true;
      if (run.revives > 0 && P.respawnT < 2.6) {
        run.died = false;
        run.revives--; P.dead = false; P.actor.revive?.(); P.hp = P.stats.maxHp * 0.5; P.mp = Math.max(P.mp, P.stats.maxMp * 0.5); P.respawnT = 0;
        for (const e of run.mobs) if (e.state !== 'dead' && !e.boss) e.stun = Math.max(e.stun, 2);
        ui.banner('Перо феникса сгорело: вы снова в бою'); sfx.play('talent'); vfx.pillar(P.pos.clone(), 2.5, 12, 0xffb040, 1); vfx.kick(0.5); showHud();
      }
      return;
    }
    if (inside(P.pos.x, P.pos.z)) lastOk.copy(P.pos); else { P.pos.copy(lastOk); P.hasMove = false; }
    for (const e of G.enemies) { if (!e.rogue || e.state === 'dead' || e.leap) continue; if (inside(e.pos.x, e.pos.z)) e.last.copy(e.pos); else e.pos.copy(e.last); }
    // свет и воздух этажа
    W.sun.intensity = F.sun; hemiLight.intensity = F.hemi; renderer.toneMappingExposure = F.exposure;
    scene.background.set(F.bg); scene.fog.color.set(F.bg); scene.fog.near = F.fog[0]; scene.fog.far = F.fog[1];
    if (F.ember && Math.random() < 0.4) vfx.emit(P.pos.x + (Math.random() - 0.5) * 30, 0.2, P.pos.z + (Math.random() - 0.5) * 22, 0, 1.2 + Math.random(), 0, 2.2, 0.18, 2.6, 0.9, 0.25);
    const A = arena(), t = performance.now() / 1000;
    A.glows.forEach((g, k) => { if (g.visible) g.material.opacity = 0.26 + 0.1 * Math.sin(t * 3 + k); });
    updateDrops(dt, t);
    if (run.phase !== 'fight') return;
    if (run.paused) {                                         // выбор дара посреди боя: время стоит
      for (const e of run.mobs) if (e.state !== 'dead') e.stun = Math.max(e.stun, 0.3);
      P.invuln = Math.max(P.invuln, 0.3);
      return;
    }
    run.clock += dt;
    const alive = run.mobs.filter((e) => e.state !== 'dead');
    if (alive.length !== run.mobs.length) run.mobs = alive;
    // волны: следующая выходит, когда прежняя почти перебита или прошло 11 с
    if (run.mode === 'survive') {
      run.left -= dt;
      if ((run.addT -= dt) <= 0 && run.left > 3) { run.addT = 5; wave(5 + run.floor, run.left < 20 && Math.random() < 0.4 ? 1 : 0); }
      if (run.left <= 0) { for (const e of alive) { e.hp = 0; e.state = 'dead'; e.deadT = 99; vfx.pillar(e.pos.clone(), 1, 8, 0x9ad0ff, 0.4); if (e.actor) e.actor.root.visible = false; if (e.bar) e.bar.visible = false; } run.mobs = []; vfx.kick(0.5); roomCleared(); return; }
    } else if (run.wavesLeft > 0 && (alive.length <= 3 || (run.clock - run.waveAt > 11 && alive.length <= 12))) {
      run.wavesLeft--; wave(run.waveN ?? 6, run.type === 'fight' && run.wavesLeft === 0 ? 1 + (run.room >= 3 ? 1 : 0) : 0); showHud();
    }
    // босс в ярости на половине здоровья (на Глубине V — сразу)
    const b = run.boss;
    if (b && b.state !== 'dead' && !run.enraged && (b.hp < b.st.hp * 0.5 || run.asc >= 5)) {
      run.enraged = true; b.tpl = { ...b.tpl, gap: 0.9, speed: b.tpl.speed * 1.25, cycle: F.boss.rage }; b.st = { ...b.st, atk: b.st.atk * 1.25 };
      ui.banner(`${BOSSES[F.boss.type].name} в ярости`); vfx.ring(b.pos, F.boss.color, 1, 16, 0.8); vfx.kick(0.7);
    }
    if ((run.hudT = (run.hudT || 0) + 1) % 12 === 0) showHud();
    if (run.type === 'boss') bossMoves(dt); else roomHazards(dt);
    autoFight(dt, alive);
    skillHooks(dt); zonesTick(dt);
    // особые дары; «Растопка»: горящие получают больше
    const hot = (e, m) => hit(e, m * (e.burnT > 0 ? 1 + 0.2 * (run.boons.kindle || 0) : 1));
    if (run.boons.storm && alive.length && (run.stormT -= dt) <= 0) {
      run.stormT = 4.5 - run.boons.storm; const e = alive[(Math.random() * alive.length) | 0];
      vfx.pillar(e.pos.clone(), 0.8, 14, 0x9ad0ff, 0.35); vfx.flashAt?.(e.pos, 0x9ad0ff, 30); sfx.play('thunder'); hot(e, 1.5);
    }
    if (run.boons.nova && alive.length && (run.novaT -= dt) <= 0) {
      run.novaT = 3; const n = run.boons.nova, R = 5 + n;
      vfx.ring(P.pos, 0xff8a3c, 1, R, 0.45);
      for (const e of alive) if (Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) <= R + e.tpl.radius) { hot(e, 0.5 + 0.2 * n); if (run.boons.kindle) e.burnT = 3; }
    }
    if (run.mode !== 'survive' && !run.mobs.some((e) => e.state !== 'dead') && run.wavesLeft <= 0) roomCleared();
  }
  function onKill(e) {
    if (!run) return;
    // добыча на полу: души всегда, изредка осколок и лечение. Гаснет, если не подобрать
    for (let i = 0; i < (e.souls ?? 1); i++) drop('soul', e.pos.x, e.pos.z);
    if (Math.random() < 0.1) drop('shard', e.pos.x, e.pos.z);
    if (Math.random() < 0.07) drop('heal', e.pos.x, e.pos.z);
    if (run.boons.corpse && !e.boss) {
      const n = run.boons.corpse, p = e.pos.clone(), r0 = run, k = e.burnT > 0 ? 1 + 0.2 * (run.boons.kindle || 0) : 1;
      setTimeout(() => { if (run !== r0) return; vfx.ring(p, 0xe8e0c0, 0.5, 5, 0.35); for (const m of run.mobs) if (m !== e && Math.hypot(m.pos.x - p.x, m.pos.z - p.z) <= 5 + m.tpl.radius) hit(m, (0.5 + 0.3 * n) * k); }, 140);
    }
    showHud();
  }
  const target = () => {
    if (!run) return null;
    if (run.phase === 'doors') { const A = arena(), k = run.doors.findIndex((d) => d); return k >= 0 && (run.type === 'fight' || run.type === 'elite' || run.type === 'boss' || run.spotUsed) ? { x: A.doorObj[k].x, z: A.doorObj[k].z } : (run.spotUsed ? null : { x: A.spot.x, z: A.spot.z }); }
    let best = null, bd = 1e9; for (const e of run.mobs) { if (e.state === 'dead') continue; const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z); if (d < bd) { bd = d; best = e.pos; } } return best;
  };
  // общий вход подземелий: W.dungeon.enter('normal', 'rogue') делает Бездну активным подземельем
  W.dungeon.list.rogue = { def, enter, exit, update, onKill, target, state: st, inside };

  // ----- карточка в окне «Подземелья» -----
  const rows = (board) => board.slice(0, 5).map((r, i) => `<tr${r.hero === P.name ? ' class="me"' : ''}><td>${i + 1}</td><td>${esc(r.hero)}</td><td>${esc(CLASSES[r.cls]?.name ?? '')}</td><td>${r.asc ? ['', 'I', 'II', 'III', 'IV', 'V'][r.asc] ?? '' : '—'}</td><td><b>${r.depth}</b>${r.win ? ' ★' : ''}</td><td>${fmtTime(r.time)}</td></tr>`).join('');
  const roomsWord = (n) => `${n} ${n % 10 === 1 && n !== 11 ? 'комната' : n % 10 >= 2 && n % 10 <= 4 && (n < 10 || n > 20) ? 'комнаты' : 'комнат'}`;
  function card(here, rerender) {
    if (online && !serverBoard && !loading) { loading = true; rogueGet().then((b) => { serverBoard = b ?? []; loading = false; rerender?.(); }); }
    const m = meta(), all = online && serverBoard?.length ? serverBoard : loadRogueBoard(), can = here && !G.dng, wk = weekId();
    const board = sortBoard(all.filter((r) => !r.week)), weekB = sortBoard(all.filter((r) => r.week === wk));
    const ascMax = m.ascMax || 0, asc = Math.min(m.asc || 0, ascMax);
    const ups = UPGRADES.map((u) => { const n = up(u.id), max = u.cost.length, cost = u.cost[n]; return `<li class="${n >= max ? 'max' : ''}"><div><b>${u.name}</b> <em>${n}/${max}</em><span>${n >= max ? u.text(n) : `${n ? `${u.text(n)} → ` : ''}${u.text(n + 1)}`}</span></div>${n >= max ? '<i>изучено</i>' : `<button type="button" class="btn${m.shards >= cost ? ' gold' : ''}" data-a="rogue-up:${u.id}" ${m.shards >= cost ? '' : 'disabled'}>${art('quality')}${cost}</button>`}</li>`; }).join('');
    const trophies = BOONS.filter((b) => b.need).map((b) => `<li class="${P.bossKills[b.need] ? 'max' : 'locked'}"><div><b>${b.name}</b><span>${P.bossKills[b.need] ? boonText(b, 1) : `Откроется победой: ${BOSSES[b.need]?.name ?? 'босс мира'}`}</span></div>${P.bossKills[b.need] ? '<i>в игре</i>' : ''}</li>`).join('');
    const tiers = ASC.map((a, i) => `<button type="button" class="btn${i === asc ? ' gold' : ''}" data-a="rogue-asc:${i}" ${i <= ascMax ? '' : 'disabled'} title="${a.text}">${i ? ['', 'I', 'II', 'III', 'IV', 'V'][i] : '0'}</button>`).join('');
    return `<section class="skin-well trial rift-card rogue-card">
      <header><h4>Бездна</h4><span>рогалик · три этажа · соло</span></header>
      <p>Восемнадцать комнат: Склеп, Горн и Трон мертвеца. Герой бьёт сам, вы бегаете: уходите от ловушек, собирайте души. Души дают уровни забега и дары прямо в бою. После комнаты — выбор двери: бой, элита, сокровищница, привал или алтарь. В конце этажа — босс. Гибель заканчивает забег; монеты, вещи и осколки остаются.</p>
      <p class="rift-best">${m.best ? `Ваш рекорд: <b>${roomsWord(m.best.depth)}</b>${m.best.asc ? ` · ${ASC[m.best.asc].name}` : ''}${m.best.win ? ' · пройдена' : ''} · ${fmtTime(m.best.time)}` : 'Вы ещё не спускались в Бездну.'} · осколков: <b>${m.shards}</b></p>
      <div class="rogue-tiers"><span>Глубина:</span>${tiers}<em>${ASC.slice(1, asc + 1).map((a) => a.text).join('; ') || 'без условий'}${asc ? ` · осколков +${25 * asc}%` : ''}${ascMax < ASC.length - 1 ? ` · следующая ступень откроется победой на «${ASC[ascMax].name}»` : ''}</em></div>
      ${board.length ? `<table class="siege-board rift-board"><thead><tr><th>#</th><th>Герой</th><th>Класс</th><th>Глубина</th><th>Комнат</th><th>Время</th></tr></thead><tbody>${rows(board)}</tbody></table><p class="board-foot">${online && serverBoard?.length ? 'Все игроки сервера' : 'Герои этого компьютера'}</p>` : ''}
      <h5>Забег недели · ${wk}</h5>
      <p>Одни и те же комнаты, двери и дары у всех до конца недели, без ступеней глубины. ${m.weekly?.week === wk ? `Ваш результат: <b>${roomsWord(m.weekly.depth)}</b> · ${fmtTime(m.weekly.time)}.` : 'На этой неделе вы ещё не пробовали.'}</p>
      ${weekB.length ? `<table class="siege-board rift-board"><tbody>${rows(weekB)}</tbody></table>` : ''}
      <h5>Постоянные улучшения</h5><ul class="rogue-ups">${ups}</ul>
      <h5>Трофейные дары</h5><ul class="rogue-ups">${trophies}</ul>
      <div class="trial-go"><button type="button" class="btn gold" data-a="rogue" ${can ? '' : 'disabled'}>Спуститься: ${ASC[asc].name}</button><button type="button" class="btn" data-a="rogue-week" ${can ? '' : 'disabled'}>Забег недели</button><span>${can ? '' : 'Вход в городе.'}</span></div>
    </section>`;
  }
  // нажатия в карточке: возвращает true, если окно надо закрыть
  function act(a) {
    if (a === 'rogue') { nextMode = null; W.dungeon.enter('normal', 'rogue'); return true; }
    if (a === 'rogue-week') { nextMode = { weekly: true }; W.dungeon.enter('normal', 'rogue'); return true; }
    if (a.startsWith('rogue-asc:')) { const n = +a.slice(10), m = meta(); if (n >= 0 && n <= (m.ascMax || 0)) { m.asc = n; W.save(); sfx.play('click'); } return false; }
    if (a.startsWith('rogue-up:')) {
      const u = UPGRADES.find((x) => x.id === a.slice(9)), m = meta(), n = up(u?.id), cost = u?.cost[n];
      if (!u || cost === undefined || m.shards < cost) return false;
      m.shards -= cost; m.up[u.id] = n + 1; W.save(); sfx.play('talent');
    }
    return false;
  }

  W.rogue = {
    card, act, enter: (mode) => { nextMode = mode ?? null; return W.dungeon.enter('normal', 'rogue'); }, get run() { return run; }, boons: BOONS, weekId,
    debug: {
      clear() { if (!run) return; run.wavesLeft = 0; if (run.mode === 'survive') run.left = 0; if (run.paused) take(0); for (const e of run.mobs) if (e.state !== 'dead') { e.hp = 0; e.state = 'dead'; e.deadT = 99; if (e.actor) e.actor.root.visible = false; } },
      pick: (i = 0) => take(i), souls: (n = 10) => gainSoul(n), state: () => ({ drops: drops.map((d) => ({ kind: d.kind, x: d.sp.position.x, z: d.sp.position.z })), hazards: G.telegraphs.filter((t) => t.owner === HAZ && !t.cancel).length, zones: run?.zones.length ?? 0 }), door: (k) => door(k ?? run?.doors?.findIndex((d) => d)), spot: useSpot, give(id) { run.offer = { list: [boonById[id]], bonus: 0, keepDoors: true }; take(0); },
    },
  };
  return W.rogue;
}
