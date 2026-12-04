// ============================================================================
//  БЕЗДНА: данные режима. Этажи, расстановки арен, виды комнат, дары и их связки, постоянные улучшения,
//  ступени глубины, вещи и задания Бездны. Логика — в js/rogue.js. Баланс правится здесь и в таблицах
//  волн в начале js/rogue.js (WAVES).
// ============================================================================
import { BOSSES, ZONES, ITEMS, QUESTS } from './data.js';
import { STAT_TEXT } from './talents.js';

// ----- этажи -----
export const FLOORS = [
  { id: 'crypt', name: 'Склеп', ox: 5200, oz: -600, floor: 'floor_tile_large', walls: ['wall', 'wall_arched', 'wall', 'wall_cracked', 'wall_pillar'], pillar: 'pillar', banner: 'banner_patternA_red',
    bg: 0x07070c, fog: [40, 120], sun: 0.34, hemi: 0.5, exposure: 0.98, light: 0xffc890, tint: null,
    mobs: [['skel_minion', 4], ['skel_warrior', 3], ['skel_rogue', 2], ['skel_mage', 2]], heavy: 'skel_golem', roles: { bomber: 'skel_rogue', shaman: 'skel_mage', shield: 'skel_warrior' },
    boss: { type: 'rogue_bonelord', hp: [900, 520], atk: [9, 3.4], def: [2, 1], rage: ['bone_call', 'grave_circles', 'bone_leap', 'bone_sweep', 'bone_quake', 'rest_short', 'grave_circles', 'bone_leap', 'rest_long'], color: 0xb060ff } },
  { id: 'forge', name: 'Горн', ox: 5400, oz: -600, floor: 'floor_dirt_large', walls: ['wall_cracked', 'wall_shelves', 'wall', 'wall_cracked', 'wall_pillar'], pillar: 'column', banner: 'banner_shield_red',
    bg: 0x0c0705, fog: [38, 115], sun: 0.3, hemi: 0.44, exposure: 1.02, light: 0xffa860, tint: null, ember: true,
    mobs: [['miner', 4], ['guard', 3], ['quarrier', 2], ['minewisp', 2], ['stoneboar', 2], ['hammerer', 2]], heavy: 'cliffgiant', roles: { bomber: 'miner', shaman: 'minewisp', shield: 'guard' },
    boss: { type: 'rogue_forgelord', hp: [1100, 600], atk: [10, 3.8], def: [3, 1.1], rage: ['magma_circles', 'forge_slam', 'forge_sweep', 'call_sparks', 'magma_circles', 'leap', 'forge_sweep', 'rest_short', 'forge_slam', 'rest_long'], color: 0xff6a1a } },
  { id: 'throne', name: 'Трон мертвеца', ox: 5600, oz: -600, floor: 'floor_tile_large', walls: ['wall_arched', 'wall', 'wall_archedwindow_gated', 'wall_pillar', 'wall_cracked'], pillar: 'pillar_decorated', banner: 'banner_patternA_red',
    bg: 0x050b0d, fog: [36, 110], sun: 0.3, hemi: 0.5, exposure: 1.0, light: 0x8fe8d0, tint: 0x9fd0e0,
    mobs: [['ghoul', 4], ['grave_warrior', 3], ['grave_rogue', 2], ['grave_mage', 2], ['death_knight', 2], ['dark_witch', 2]], heavy: 'bone_golem', roles: { bomber: 'ghoul', shaman: 'dark_witch', shield: 'death_knight' },
    boss: { type: 'rogue_lich', hp: [1500, 720], atk: [12, 4.3], def: [3, 1.2], rage: ['grave_circles', 'bone_call', 'bone_leap', 'bone_sweep', 'grave_circles', 'bone_quake', 'rest_short', 'bone_leap', 'rest_long'], color: 0x60ffd0 } },
];
// Боссы этажей — свои виды, копии боссов мира: победа в Бездне не трогает их таймеры возрождения, именные трофеи и задания.
for (const [id, from, mats] of [['rogue_bonelord', 'bonelord', { shard: 8 }], ['rogue_forgelord', 'forgelord', { shard: 12, ore: 4 }], ['rogue_lich', 'lich_king', { shard: 18, spark: 4 }]]) {
  BOSSES[id] = { ...BOSSES[from], dungeon: true, lair: undefined, respawn: 0, loot: { mats } };
}
ZONES.rogue = { name: 'Бездна', lv: [1, 40], tint: '#20202c', amb: 'thicket', packs: 0, mobs: [], veg: { p: 0, mix: {} } };
// Расстановка препятствий в комнате: [деталь, x, z, поворот, размер, радиус]. P — колонна этажа.
export const LAYOUTS = [
  [['P', -13, -7, 0, 1.15, 1.7], ['P', 13, -7, 0, 1.15, 1.7], ['P', -13, 7, 0, 1.15, 1.7], ['P', 13, 7, 0, 1.15, 1.7], ['barrel_large', -22, -13, 0.4, 1.15, 1.3], ['crates_stacked', 22, -12, 1.2, 1.15, 1.4]],
  [['P', -17, 0, 0, 1.15, 1.7], ['P', 17, 0, 0, 1.15, 1.7], ['P', -8, -8, 0, 1.15, 1.7], ['P', 8, -8, 0, 1.15, 1.7], ['P', -8, 8, 0, 1.15, 1.7], ['P', 8, 8, 0, 1.15, 1.7]],
  [['rubble_large', -11, -4, 0.6, 1.2, 2.6], ['rubble_large', 12, 5, 2.4, 1.2, 2.6], ['crates_stacked', 15, -9, 0.3, 1.15, 1.4], ['barrel_small_stack', -16, 8, 1.1, 1.15, 1.4], ['table_medium_broken', 2, -9, 0.2, 1.15, 1.6], ['keg', -21, -6, 0, 1.15, 1.1]],
  [['P', -6, -5, 0, 1.15, 1.7], ['P', 6, -5, 0, 1.15, 1.7], ['P', -6, 5, 0, 1.15, 1.7], ['P', 6, 5, 0, 1.15, 1.7], ['rubble_half', -19, 9, 0.5, 1.15, 2.2], ['rubble_half', 19, -9, 3.6, 1.15, 2.2], ['box_stacked', 21, 10, 0.8, 1.15, 1.3]],
  // коридор: два ряда колонн оставляют широкий проход посередине и узкие вдоль стен
  [...[-20, -12, -4, 4, 12, 20].flatMap((x) => [['P', x, -7, 0, 1.15, 1.7], ['P', x, 7, 0, 1.15, 1.7]])],
  // завал в середине: бой идёт по кругу вокруг него
  [['rubble_large', -3, -2, 0.3, 1.5, 3.2], ['rubble_large', 3, 1, 2.1, 1.5, 3.2], ['rubble_half', 0, 4, 1.0, 1.3, 2.4], ['rubble_half', 0, -6, 4.0, 1.3, 2.4], ['P', -18, -9, 0, 1.15, 1.7], ['P', 18, 9, 0, 1.15, 1.7]],
  // круглая арена: углы срезаны завалами и колоннами
  [...[[-23, -14], [23, -14], [-23, 13], [23, 13]].flatMap(([x, z]) => [['rubble_large', x, z, x * 0.1, 1.5, 3.4], ['P', x * 0.72, z * 1.02, 0, 1.15, 1.7], ['P', x * 1.02, z * 0.55, 0, 1.15, 1.7]])],
  [['barrel_large', -22, -13, 0, 1.15, 1.3], ['keg', 22, -13, 0, 1.15, 1.1], ['shelf_large', -24, 2, Math.PI / 2, 1.15, 1.5], ['coin_stack_large', 20, 11, 0, 1.15, 0.9]],      // мирные комнаты: середина свободна
];
export const PEACE_LAYOUT = 7;                              // номер мирной расстановки; боевые — все до неё
export const FIGHT_LAYOUTS = 7;

// ----- комнаты -----
export const ROOM = {
  fight: { name: 'Бой', short: 'души и дары', color: 0xff7a4a, hint: 'две волны врагов, затем дар' },
  elite: { name: 'Элита', short: 'дар и осколки', color: 0xc070ff, hint: 'элитные враги, дар получше и больше осколков' },
  treasure: { name: 'Сокровищница', short: 'монеты и вещь', color: 0xffd060, hint: 'сундук: монеты, осколки, иногда вещь' },
  rest: { name: 'Привал', short: 'лечение', color: 0x70e090, hint: 'восстановить здоровье и ману' },
  altar: { name: 'Алтарь', short: 'редкий дар за кровь', color: 0x60d0ff, hint: 'редкий дар за часть здоровья' },
  boss: { name: 'Босс', short: 'вещь бездны', color: 0xff3a3a, hint: 'хозяин этажа' },
  down: { name: 'Спуск', short: 'следующий этаж', color: 0x9ad0ff, hint: 'на следующий этаж' },
};

// ----- дары: rar 0 обычный, 1 редкий, 2 эпический; max — сколько раз можно взять; mods — ключи бонусов (js/talents.js) -----
export const RAR = [{ name: 'Обычный', color: '#cfc7b2' }, { name: 'Редкий', color: '#6fb6ff' }, { name: 'Эпический', color: '#c98cff' }];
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
export const weekId = (d = new Date()) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0')}`; };
export const seeded = (str) => { let a = 2166136261; for (const c of str) a = Math.imul(a ^ c.charCodeAt(0), 16777619); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const boonById = Object.fromEntries(BOONS.map((b) => [b.id, b]));
// Связки: какие дары усиливают друг друга (показывается в окне выбора, если партнёр уже взят)
export const SYNERGY = { kindle: ['nova', 'storm', 'corpse', 'scorch', 'trail'], nova: ['kindle'], storm: ['kindle'], corpse: ['kindle', 'reaper'], scorch: ['kindle', 'sweep'], trail: ['kindle', 'onslaught', 'roll'], onslaught: ['trail'],
  vortex: ['nova', 'corpse', 'sweep'], sweep: ['vortex', 'scorch'], echo: ['heavy', 'art'], warcry: ['stun'], stun: ['warcry'], tempo: ['focus', 'sand'], focus: ['tempo'], sand: ['tempo'], cruel: ['eye', 'tempest'], eye: ['cruel'], vamp: ['glass', 'wrath'], wrath: ['vamp', 'glass'], magnet: ['greed'] };
export function boonText(b, n) {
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

// ----- вещи, которые падают только в Бездне: с хозяев этажей, по одной ступени на 10, 25 и 40 уровень героя -----
for (const [n, L] of [[1, 10], [2, 25], [3, 40]]) {
  ITEMS[`abyss_ring_${n}`] = { slot: 'ring', name: 'Кольцо бездны', level: L, atk: Math.round((1.5 + L * 0.9) * 1.35), crit: 0.02, price: 400 * n * n };
  ITEMS[`abyss_neck_${n}`] = { slot: 'necklace', name: 'Ожерелье бездны', level: L, mp: Math.round((10 + L * 8) * 1.3), hp: Math.round((40 + L * 14) * 1.3), price: 450 * n * n };
  ITEMS[`abyss_seal_${n}`] = { slot: 'ring', name: 'Печать Морвена', level: L, atk: Math.round((1.5 + L * 0.9) * 1.6), crit: 0.04, price: 700 * n * n };
}
export const ABYSS_LOOT = ['abyss_ring', 'abyss_neck', 'abyss_seal'];      // по этажам; ступень вещи — по уровню героя
export const abyssTier = (level) => (level < 18 ? 1 : level < 33 ? 2 : 3);
// ----- задания Прохора, ведущие в Бездну: цель { abyss: 'room' | 'boss' | 'win' } двигает js/rogue.js -----
Object.assign(QUESTS, {
  abyss1: { name: 'Зов Бездны', from: 'prokhor', level: 5, goal: { abyss: 'room', n: 5, line: (st, q) => `Комнат Бездны: ${st?.n ?? 0}/${q.goal.n}` }, where: 'Спуститесь в Бездну (окно «Подземелья») и пройдите пять комнат за любое число забегов.',
    say: 'Под чертогами открылся ход, которого на моих планах нет. Комнаты там меняются местами, а мёртвые не лежат смирно. Пройди пять комнат и расскажи, что видел.', reward: { coins: 600, xp: 900, sp: 60 } },
  abyss2: { name: 'Хозяин Склепа', from: 'prokhor', level: 8, goal: { abyss: 'boss', n: 1, line: (st) => (st?.n ? 'Хозяин Склепа повержен' : 'Победите хозяина первого этажа Бездны') }, where: 'Победите хозяина первого этажа Бездны.',
    say: 'В конце первого этажа кто-то сидит на троне из костей. Пока он там, ниже никто не пройдёт. Свали его.', reward: { coins: 1500, xp: 2400, sp: 150 } },
  abyss3: { name: 'До самого дна', from: 'prokhor', level: 12, goal: { abyss: 'win', n: 1, line: (st) => (st?.n ? 'Дно Бездны достигнуто' : 'Пройдите все три этажа за один забег') }, where: 'Пройдите все три этажа Бездны за один забег.',
    say: 'Говорят, на третьем этаже сидит тот, кого на Большой земле зовут королём. Не верю, пока не увижу его корону. Дойди до дна.', reward: { coins: 5000, xp: 9000, sp: 500 } },
});
