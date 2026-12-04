// ============================================================================
//  БОЛЬШАЯ ЗЕМЛЯ: материк за морем к западу от острова, уровни 11–40.
//  Плыть с площади Причала Ветров (капитан, js/mainland.js). Три пояса по три района:
//  Пограничье (11–20, орки), Ледяные кряжи (21–30), Мёртвые земли (31–40). В каждом поясе свой босс.
//  Таблицы отсюда вливаются в ZONES, ENEMY_TYPES, BOSSES, LAIRS, QUESTS и NPCS (js/data.js).
//  Мир материка собирает js/world/mainland.js, жизнь на нём — js/mainland.js.
// ============================================================================
export const MAIN = { x: -7000, z: 0, hw: 560, hh: 700 };      // центр и полуразмеры материка
export const HARBOR = { x: MAIN.x, z: MAIN.z + 600, r: 58, name: 'Гавань Предела' };
export const PIER = { x: MAIN.x, z: MAIN.z + 668 };             // причал, куда пристаёт корабль
export const OUTPOSTS = [
  { id: 'm_out1', name: 'Застава у кряжей', x: MAIN.x + 12, z: MAIN.z + 205, r: 26 },
  { id: 'm_out2', name: 'Последний бастион', x: MAIN.x - 10, z: MAIN.z - 250, r: 26 },
];
export const inMainland = (x, z) => Math.abs(x - MAIN.x) < MAIN.hw + 300 && Math.abs(z - MAIN.z) < MAIN.hh + 300;
// Берег материка: радиус от центра по 24 направлениям (0 — восток, 90° — юг, шаг 15°) плюс мелкая изрезанность.
// Юг: бухта гавани между двумя мысами; юго-восток: полуостров стана вождя; восток: язык ледника между двумя заливами;
// северо-восток: мыс цитадели; север: бухта мёртвого берега; запад: глубокий залив у перевалов. Та же таблица уходит в шейдер рельефа (js/terrain-mainland.js).
export const M_COAST = [560, 500, 600, 745, 600, 715, 668, 712, 680, 735, 600, 520, 560, 455, 590, 715, 640, 705, 660, 720, 755, 740, 560, 500];
export function coastR(angle) {
  const TAU = Math.PI * 2, a = ((angle % TAU) + TAU) % TAU, fi = a / (TAU / 24), i = Math.floor(fi) % 24, t = fi - Math.floor(fi), s = (1 - Math.cos(t * Math.PI)) * 0.5;
  return M_COAST[i] * (1 - s) + M_COAST[(i + 1) % 24] * s + Math.sin(a * 11 + 0.6) * 9 + Math.sin(a * 23 + 1.9) * 5 + Math.sin(a * 41) * 2.5;
}
// сколько шагов от точки до берега вглубь суши (в море — отрицательное)
export const shoreDist = (x, z) => coastR(Math.atan2(z - MAIN.z, x - MAIN.x)) - Math.hypot(x - MAIN.x, z - MAIN.z);
export const onMainland = (x, z, pad = 0) => shoreDist(x, z) > pad;
// Причал гавани: настил от берега в бухту. z0–z1 — где лежит настил, hw — полуширина прохода, top — высота настила над водой.
// По нему ходят: герой может стоять либо на суше (в 6 шагах от кромки), либо на причале. Рельеф под настилом поднят (js/terrain-mainland.js).
export const PIER_WALK = { x: HARBOR.x, z0: HARBOR.z + 50, z1: HARBOR.z + 104, hw: 1.6, top: 0.42 };
export const onPier = (x, z, pad = 0) => Math.abs(x - PIER_WALK.x) < PIER_WALK.hw + pad && z > PIER_WALK.z0 - 12 && z < PIER_WALK.z1 - 1.5 + pad;
export const mainWalkable = (x, z) => shoreDist(x, z) > 6 || onPier(x, z);
export const inHarbor = (p) => Math.hypot(p.x - HARBOR.x, p.z - HARBOR.z) < HARBOR.r || OUTPOSTS.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < o.r);

// Пояса с юга на север, районы: центр, запад, восток. Границы — волнистые линии, а не сетка:
// по ним же идут кряжи рельефа (js/terrain-mainland.js) и смена земли (js/world/mainland-ground.js).
export const rowZ1 = (dx) => 222 + 26 * Math.sin(dx * 0.0125 + 0.6) + 12 * Math.sin(dx * 0.031 + 2.0);     // Пограничье | Ледяные кряжи
export const rowZ2 = (dx) => -236 + 24 * Math.sin(dx * 0.0115 + 2.4) + 11 * Math.sin(dx * 0.033 + 0.7);    // Ледяные кряжи | Мёртвые земли
export const colXW = (dz) => -190 + 30 * Math.sin(dz * 0.0105 + 1.0) + 12 * Math.sin(dz * 0.027);          // запад | центр
export const colXE = (dz) => 190 + 28 * Math.sin(dz * 0.011 + 3.0) + 12 * Math.sin(dz * 0.029 + 1.0);      // центр | восток
const ROWS = [['m1', 'm2', 'm3'], ['m4', 'm5', 'm6'], ['m7', 'm8', 'm9']];
export function mainZoneAt(x, z) {
  if (Math.hypot(x - HARBOR.x, z - HARBOR.z) < HARBOR.r + 6) return 'harbor';
  const dx = x - MAIN.x, dz = z - MAIN.z, row = ROWS[dz > rowZ1(dx) ? 0 : dz > rowZ2(dx) ? 1 : 2];
  return dx < colXW(dz) ? row[1] : dx > colXE(dz) ? row[2] : row[0];
}

const melee = { range: 2.3, attackInterval: 1.4, windup: 0.35, aggro: 13 };
const none = { p: 0, mix: {} };
export const M_ZONES = {
  harbor: { name: 'Гавань Предела', lv: [11, 40], tint: '#8a8170', amb: 'coast', packs: 0, mobs: [], veg: none, safe: true, main: true },
  m1: { name: 'Солёные дюны', lv: [11, 14], tint: '#c8b27a', amb: 'coast', packs: 16, main: true, veg: none,
    mobs: [{ t: 'dunewolf', lv: [11, 13], w: 3 }, { t: 'sandboar', lv: [12, 14], w: 2 }, { t: 'orc_scout', lv: [13, 14], w: 2 },
      { t: 'dune_blade', lv: [11, 13], w: 2 }, { t: 'dune_sentinel', lv: [12, 14], w: 2 }, { t: 'dune_caster', lv: [13, 14], w: 2 }] },
  m2: { name: 'Орочьи пустоши', lv: [14, 17], tint: '#9a7a4a', amb: 'ravine', packs: 18, main: true, veg: none,
    mobs: [{ t: 'orc_raider', lv: [14, 16], w: 3 }, { t: 'orc_thrower', lv: [15, 17], w: 2 }, { t: 'orc_shaman', lv: [16, 17], w: 1 }] },
  m3: { name: 'Стан вождя', lv: [17, 20], tint: '#7a5a3a', amb: 'ravine', packs: 18, main: true, veg: none,
    mobs: [{ t: 'orc_raider', lv: [17, 19], w: 3 }, { t: 'orc_brute', lv: [18, 20], w: 2 }, { t: 'orc_shaman', lv: [18, 20], w: 2 }] },
  m4: { name: 'Сосновая марь', lv: [21, 24], tint: '#5a7a6a', amb: 'forest', packs: 18, main: true, veg: none,
    mobs: [{ t: 'frostwolf', lv: [21, 23], w: 3 }, { t: 'ice_hunter', lv: [22, 24], w: 2 }, { t: 'snow_caveman', lv: [23, 24], w: 2 }] },
  m5: { name: 'Снежные перевалы', lv: [24, 27], tint: '#c8d4dc', amb: 'hills', packs: 18, main: true, veg: none,
    mobs: [{ t: 'snow_caveman', lv: [24, 26], w: 3 }, { t: 'ice_witch', lv: [25, 27], w: 2 }, { t: 'frost_golem', lv: [26, 27], w: 1 }] },
  m6: { name: 'Ледник', lv: [27, 30], tint: '#a8c8e0', amb: 'hills', packs: 18, main: true, veg: none,
    mobs: [{ t: 'frost_golem', lv: [27, 29], w: 2 }, { t: 'ice_witch', lv: [27, 30], w: 2 }, { t: 'icewisp', lv: [28, 30], w: 2 }] },
  m7: { name: 'Пепельный лес', lv: [31, 34], tint: '#5a5650', amb: 'thicket', packs: 18, main: true, veg: none,
    mobs: [{ t: 'ghoul', lv: [31, 33], w: 3 }, { t: 'grave_warrior', lv: [32, 34], w: 2 }, { t: 'grave_rogue', lv: [32, 34], w: 2 }] },
  m8: { name: 'Курганы', lv: [34, 37], tint: '#4a4440', amb: 'thicket', packs: 18, main: true, veg: none,
    mobs: [{ t: 'grave_mage', lv: [34, 36], w: 2 }, { t: 'bone_golem', lv: [35, 37], w: 1 }, { t: 'death_knight', lv: [35, 37], w: 2 }, { t: 'ghoul', lv: [34, 36], w: 2 }] },
  m9: { name: 'Цитадель лича', lv: [37, 40], tint: '#3a3040', amb: 'mine', packs: 18, main: true, veg: none,
    mobs: [{ t: 'death_knight', lv: [37, 39], w: 3 }, { t: 'bone_golem', lv: [38, 40], w: 1 }, { t: 'dark_witch', lv: [38, 40], w: 2 }] },
};

export const M_ENEMIES = {
  dunewolf: { name: 'Дюнный шакал', model: 'dunewolf', speed: 7.6, radius: 0.8, height: 1.5, trophy: 'pelt', ...melee },
  sandboar: { name: 'Песчаный секач', model: 'sandboar', speed: 6.2, radius: 1.0, height: 1.6, hp: 1.3, trophy: 'tusk', ...melee },
  orc_scout: { name: 'Орк-разведчик', model: 'orc_scout', speed: 6.8, radius: 0.8, height: 2.3, trophy: 'amulet', ...melee },
  orc_raider: { name: 'Орк-налётчик', model: 'orc_raider', speed: 6.4, radius: 0.85, height: 2.4, hp: 1.15, trophy: 'amulet', ...melee },
  orc_thrower: { name: 'Орк-метатель', model: 'orc_thrower', speed: 6, radius: 0.8, height: 2.3, hp: 0.75, trophy: 'amulet', aggro: 16, range: 13, attackInterval: 2.0, windup: 0.5, ranged: true, projectile: 'stone', projectileSpeed: 20 },
  orc_shaman: { name: 'Орк-шаман', model: 'orc_shaman', speed: 5.6, radius: 0.8, height: 2.3, hp: 0.8, atk: 1.15, trophy: 'spark', aggro: 16, range: 13, attackInterval: 2.3, windup: 0.6, ranged: true, projectile: 'orb', projectileSpeed: 14 },
  orc_brute: { name: 'Орк-громила', model: 'orc_brute', speed: 5.4, radius: 1.2, height: 3.3, hp: 2.2, atk: 1.35, xp: 2, trophy: 'amulet', ...melee, range: 3.2, attackInterval: 2.0, windup: 0.55 },
  frostwolf: { name: 'Ледяной волк', model: 'frostwolf', speed: 7.8, radius: 0.9, height: 1.7, hp: 1.05, trophy: 'pelt', ...melee },
  ice_hunter: { name: 'Ледяной охотник', model: 'ice_hunter', speed: 6, radius: 0.75, height: 2.4, hp: 0.75, trophy: 'coinpurse', aggro: 17, range: 15, attackInterval: 2.0, windup: 0.55, ranged: true, projectile: 'arrow', projectileSpeed: 26 },
  snow_caveman: { name: 'Снежный дикарь', model: 'snow_caveman', speed: 6, radius: 0.9, height: 2.5, hp: 1.3, trophy: 'pelt', ...melee, range: 2.6 },
  ice_witch: { name: 'Ледяная ведьма', model: 'ice_witch', speed: 5.4, radius: 0.75, height: 2.4, hp: 0.8, atk: 1.2, trophy: 'spark', aggro: 17, range: 14, attackInterval: 2.2, windup: 0.6, ranged: true, projectile: 'orb', projectileSpeed: 15 },
  frost_golem: { name: 'Морозный голем', model: 'frost_golem', speed: 4.9, radius: 1.3, height: 3.6, hp: 2.6, atk: 1.4, xp: 2.2, trophy: 'ore', ...melee, range: 3.4, attackInterval: 2.1, windup: 0.6 },
  icewisp: { name: 'Ледяной огонёк', model: 'icewisp', speed: 5.4, radius: 0.7, height: 2.3, hp: 0.75, atk: 1.15, trophy: 'spark', aggro: 16, range: 13, attackInterval: 2.1, windup: 0.55, ranged: true, projectile: 'orb', projectileSpeed: 15 },
  ghoul: { name: 'Упырь', model: 'ghoul', speed: 7, radius: 0.85, height: 2.3, hp: 1.1, trophy: 'amulet', ...melee, attackInterval: 1.15 },
  grave_warrior: { name: 'Курганный воин', model: 'skel_warrior', speed: 6, radius: 0.8, height: 2.4, hp: 1.2, trophy: 'amulet', ...melee, range: 2.4 },
  grave_rogue: { name: 'Курганный головорез', model: 'skel_rogue', speed: 7.2, radius: 0.75, height: 2.4, hp: 0.9, atk: 1.15, trophy: 'coinpurse', ...melee, attackInterval: 1.15 },
  grave_mage: { name: 'Курганный чародей', model: 'skel_mage', speed: 5.4, radius: 0.75, height: 2.5, hp: 0.75, atk: 1.2, trophy: 'spark', aggro: 17, range: 14, attackInterval: 2.2, windup: 0.6, ranged: true, projectile: 'orb', projectileSpeed: 15 },
  bone_golem: { name: 'Курганный голем', model: 'skel_golem', speed: 5, radius: 1.2, height: 3.6, hp: 3, atk: 1.5, xp: 2.5, trophy: 'amulet', ...melee, range: 3.4, attackInterval: 2.1, windup: 0.6 },
  death_knight: { name: 'Рыцарь смерти', model: 'death_knight', speed: 6, radius: 0.9, height: 2.6, hp: 1.5, atk: 1.25, xp: 1.4, trophy: 'coinpurse', ...melee, range: 2.6 },
  dark_witch: { name: 'Ведьма тлена', model: 'dark_witch', speed: 5.4, radius: 0.75, height: 2.4, hp: 0.85, atk: 1.3, trophy: 'spark', aggro: 18, range: 14, attackInterval: 2.1, windup: 0.6, ranged: true, projectile: 'orb', projectileSpeed: 16 },
  dune_blade: { name: 'Клинок дюн', model: 'dune_blade', speed: 7.1, radius: 0.7, height: 2.05, hp: 0.9, trophy: 'amulet', ...melee, attackInterval: 1.25 },
  dune_sentinel: { name: 'Щитоносец дюн', model: 'dune_sentinel', speed: 5.5, radius: 0.84, height: 2.26, hp: 1.35, trophy: 'ore', ...melee, range: 2.75, windup: 0.48, attackInterval: 1.65 },
  dune_caster: { name: 'Песчаный заклинатель', model: 'dune_caster', speed: 5.2, radius: 0.7, height: 2.32, hp: 0.8, atk: 1.08, trophy: 'spark', aggro: 16, range: 12, attackInterval: 2.25, windup: 0.6, ranged: true, projectile: 'orb', projectileSpeed: 13 },
};

export const M_LAIRS = {
  orc_camp: { x: MAIN.x + 410, z: MAIN.z + 430, r: 30, name: 'Шатёр вождя' },
  glacier: { x: MAIN.x + 410, z: MAIN.z - 20, r: 30, name: 'Сердце ледника' },
  citadel: { x: MAIN.x + 380, z: MAIN.z - 520, r: 32, name: 'Трон лича' },
};
export const M_BOSSES = {
  orc_warlord: {
    name: 'Вождь Гхарр', model: 'orc_warlord', level: 20, boss: true, lair: 'orc_camp',
    speed: 6.2, radius: 1.6, height: 4.4, aggro: 24, leash: 40, range: 4.0, attackInterval: 1.8, windup: 0.5,
    fixed: { hp: 30000, atk: 110, def: 38, xp: 9000, sp: 600, coins: [1500, 2200] },
    cycle: ['leap', 'sweep', 'rest_short', 'summon_orcs', 'leap', 'quake', 'rest_long'], gap: 1.4,
    respawn: 900, loot: { item: 'ring_8', mats: { amulet: 8, shard: 30 } },
  },
  frost_colossus: {
    name: 'Ледяной колосс', model: 'frost_colossus', level: 30, boss: true, lair: 'glacier',
    speed: 5.2, radius: 2.0, height: 5.4, aggro: 26, leash: 42, range: 4.6, attackInterval: 2.0, windup: 0.6,
    fixed: { hp: 52000, atk: 160, def: 55, xp: 20000, sp: 1000, coins: [3000, 4200] },
    cycle: ['frost_circles', 'quake', 'rest_short', 'sweep', 'frost_circles', 'leap', 'rest_long'], gap: 1.4,
    respawn: 900, loot: { item: 'armor_10', mats: { ore: 20, shard: 45 } },
  },
  lich_king: {
    name: 'Король-лич Морвен', model: 'lich_king', level: 40, boss: true, lair: 'citadel',
    speed: 5.4, radius: 1.6, height: 5.0, aggro: 28, leash: 44, range: 3.8, attackInterval: 1.8, windup: 0.5,
    fixed: { hp: 90000, atk: 210, def: 75, xp: 40000, sp: 1600, coins: [6000, 8000] },
    cycle: ['bone_call', 'grave_circles', 'bone_sweep', 'rest_short', 'bone_quake', 'grave_circles', 'bone_leap', 'rest_long'], gap: 1.3,
    respawn: 1200, loot: { item: 'necklace_13', mats: { spark: 20, shard: 60 } },
  },
};
export const M_BOSS_MOVES = {
  summon_orcs: { kind: 'summon', type: 'orc_scout', count: 3, max: 6, cast: 1.0, text: 'Гхарр зовёт своих воинов' },
  frost_circles: { kind: 'circles', radius: 4.4, time: 1.0, mult: 1.4, count: 5, gap: 0.35, cast: 0.9, tint: 0x9fd8ff, fx: [0.6, 1.4, 2.6], pool: { life: 5, dps: 0.4, color: 0x8fd0ff } },
};

// Поручения Большой земли: доска в гавани (main: true), профессии у магистра гильдии
export const M_QUESTS = {
  h_m1: { main: true, name: 'Шакалы на дюнах', level: 11, goal: { zone: 'm1', n: 15 }, where: 'Солёные дюны к северу от гавани (ур. 11–14).', reward: { coins: 1200, xp: 5000, sp: 250 } },
  h_m2: { main: true, name: 'Налётчики пустошей', level: 14, goal: { zone: 'm2', n: 18 }, where: 'Орочьи пустоши на западе Пограничья (ур. 14–17).', reward: { coins: 1800, xp: 9000, sp: 350 } },
  h_m3: { main: true, name: 'Стан вождя', level: 17, goal: { zone: 'm3', n: 20 }, where: 'Стан вождя на востоке Пограничья (ур. 17–20).', reward: { coins: 2500, xp: 13000, sp: 450 } },
  b_m1: { main: true, name: 'Заказ: вождь Гхарр', level: 19, goal: { boss: 'orc_warlord', n: 1 }, where: 'Шатёр вождя в восточном углу Пограничья (ур. 20).', reward: { coins: 4000, xp: 16000, sp: 650 } },
  h_m4: { main: true, name: 'Волки мари', level: 21, goal: { zone: 'm4', n: 20 }, where: 'Сосновая марь за заставой у кряжей (ур. 21–24).', reward: { coins: 4000, xp: 42000, sp: 700 } },
  h_m5: { main: true, name: 'Дикари перевалов', level: 24, goal: { zone: 'm5', n: 22 }, where: 'Снежные перевалы на западе кряжей (ур. 24–27).', reward: { coins: 5000, xp: 60000, sp: 850 } },
  h_m6: { main: true, name: 'Ведьмы ледника', level: 27, goal: { zone: 'm6', n: 24 }, where: 'Ледник на востоке кряжей (ур. 27–30).', reward: { coins: 6500, xp: 85000, sp: 1000 } },
  b_m2: { main: true, name: 'Заказ: Ледяной колосс', level: 29, goal: { boss: 'frost_colossus', n: 1 }, where: 'Сердце ледника на востоке кряжей (ур. 30).', reward: { coins: 9000, xp: 100000, sp: 1300 } },
  h_m7: { main: true, name: 'Упыри пепелища', level: 31, goal: { zone: 'm7', n: 24 }, where: 'Пепельный лес за последним бастионом (ур. 31–34).', reward: { coins: 8000, xp: 120000, sp: 1200 } },
  h_m8: { main: true, name: 'Тишина курганов', level: 34, goal: { zone: 'm8', n: 26 }, where: 'Курганы на западе Мёртвых земель (ур. 34–37).', reward: { coins: 10000, xp: 160000, sp: 1400 } },
  h_m9: { main: true, name: 'Стража цитадели', level: 37, goal: { zone: 'm9', n: 28 }, where: 'Цитадель лича на востоке Мёртвых земель (ур. 37–40).', reward: { coins: 13000, xp: 210000, sp: 1600 } },
  b_m3: { main: true, name: 'Заказ: Король-лич', level: 39, goal: { boss: 'lich_king', n: 1 }, where: 'Трон лича в северо-восточном углу материка (ур. 40).', reward: { coins: 20000, xp: 150000, sp: 2000 } },
  prof2: { name: 'Вторая профессия', from: 'master', level: 20, goal: { boss: 'orc_warlord', n: 1, ever: true }, where: 'Победите вождя Гхарра в Стане вождя (подойдёт и прежняя победа) и вернитесь к магистру гильдии в гавани.',
    reward: { coins: 3000, sp: 500, prof: 2 } },
  prof3: { name: 'Третья профессия', from: 'master', level: 40, goal: { boss: 'lich_king', n: 1, ever: true }, where: 'Победите Короля-лича Морвена в его цитадели (подойдёт и прежняя победа) и вернитесь к магистру гильдии в гавани.',
    reward: { coins: 20000, sp: 2000, prof: 3 } },
};

// Глава «Пограничье» (10–20): цепочка коменданта гавани (js/chapter.js). Идёт по порядку, каждая ступень открывается после прошлой.
export const CHAPTER1 = ['m_c1', 'm_c2', 'm_c3', 'm_c4', 'm_c5'];
export const SIGNAL_FIRES = [
  { id: 'f1', x: MAIN.x - 380, z: MAIN.z + 520 },
  { id: 'f2', x: MAIN.x - 300, z: MAIN.z + 300 },
  { id: 'f3', x: MAIN.x + 290, z: MAIN.z + 300 },
];
export const COURIER_ROUTE = [[MAIN.x - 70, MAIN.z + 290], [MAIN.x + 40, MAIN.z + 330], [MAIN.x + 150, MAIN.z + 410], [MAIN.x + 260, MAIN.z + 440], [M_LAIRS.orc_camp.x - 30, M_LAIRS.orc_camp.z]];
Object.assign(M_ENEMIES, {
  orc_courier: { name: 'Гонец вождя', model: 'orc_scout', speed: 5.4, radius: 0.8, height: 2.3, hp: 2.4, xp: 3, ...melee, aggro: 0, attackInterval: 99, noRespawn: true, questKill: true },
});
Object.assign(M_QUESTS, {
  m_c1: { chapter: true, name: 'Чужой берег', from: 'commander', to: 'commander', level: 10, goal: { zone: 'm1', n: 8 }, where: 'Расчистите дюны к северу от гавани: 8 любых врагов в Солёных дюнах.',
    say: 'Добро пожаловать в Предел. Орки нас пока не трогают — им некогда, они собирают силы. Для начала покажи, что дюны тебе по зубам.', reward: { coins: 500, xp: 4000, sp: 120 } },
  m_c2: { chapter: true, name: 'Орочий дозор', from: 'commander', to: 'commander', level: 12, goal: { kill: 'orc_scout', n: 6 }, where: 'Перебейте 6 орков-разведчиков: они бродят по северу дюн у границы пустошей.',
    say: 'Разведчики Гхарра ходят у самых дюн и считают наши дозоры. Сделай так, чтобы считать стало некому.', reward: { coins: 800, xp: 7000, sp: 180 } },
  m_c3: { chapter: true, name: 'Гонец вождя', from: 'commander', to: 'commander', level: 14, goal: { kill: 'orc_courier', n: 1 }, where: 'Перехватите гонца вождя: он бежит из дюн к Стану вождя по северной дороге. Метка на карте. Если уйдёт — выйдет следующий.',
    say: 'Мы перехватили их сигнал: гонец несёт Гхарру весть, сколько нас в гавани. Если дойдёт — орки ударят раньше, чем мы готовы. Догони его.', reward: { coins: 1200, xp: 10000, sp: 240 } },
  m_c4: { chapter: true, name: 'Сигнальные костры', from: 'commander', to: 'commander', level: 16, goal: { signal: true, n: 3 }, where: 'Подожгите три сигнальных костра орков в пустошах и у Стана вождя и отбейте их стражу. Без сигнала подкрепление не придёт.',
    say: 'Из письма гонца ясно: Гхарр ждёт подмогу из-за гор и созовёт её кострами. Разожги их сам раньше срока — орки сбегутся, перебей их, и созывать будет некого.', reward: { coins: 1700, xp: 14000, sp: 320 } },
  m_c5: { chapter: true, name: 'Вызов Гхарру', from: 'commander', to: 'commander', level: 18, goal: { boss: 'orc_warlord', n: 1, ever: true }, where: 'Гхарр остался без дозора, гонца и подмоги. Он принял вызов и ждёт в своём шатре на востоке Пограничья.',
    say: 'Вождь в ярости и вышел из шатра. Лучшего часа не будет. Иди и закончи это — а магистр Ольгерд потом поговорит с тобой о второй профессии.', reward: { coins: 3000, xp: 18000, sp: 500 } },
});

// Глава «Ледяные кряжи» (20–30) у сотника на Заставе у кряжей и глава «Мёртвые земли» (30–40) у кастеляна Последнего бастиона (js/chapter2.js).
// Идут по порядку: глава 2 открывается после главы «Пограничье» и второй профессии, глава 3 — после главы 2.
export const CHAPTER2 = ['m_d1', 'm_d2', 'm_d3', 'm_d4', 'm_d5'];
export const CHAPTER3 = ['m_e1', 'm_e2', 'm_e3', 'm_e4', 'm_e5'];
// Места заданий глав: стоянки пропавшего дозора, ледяные тотемы, печати курганов. Растительность и стаи их обходят (mainFree в js/world/mainland.js).
export const CH_SITES = {
  scout: [{ id: 's1', x: MAIN.x - 60, z: MAIN.z + 130 }, { id: 's2', x: MAIN.x - 250, z: MAIN.z + 70 }, { id: 's3', x: MAIN.x - 330, z: MAIN.z - 120 }],
  totem: [{ id: 't1', x: MAIN.x + 290, z: MAIN.z + 90 }, { id: 't2', x: MAIN.x + 250, z: MAIN.z - 90 }, { id: 't3', x: MAIN.x + 400, z: MAIN.z - 110 }],
  seal: [{ id: 'k1', x: MAIN.x - 330, z: MAIN.z - 350 }, { id: 'k2', x: MAIN.x - 370, z: MAIN.z - 480 }, { id: 'k3', x: MAIN.x - 280, z: MAIN.z - 520 }],
};
Object.assign(M_QUESTS, {
  m_d1: { chapter: true, name: 'За кряжами', from: 'warden1', to: 'warden1', level: 20, goal: { zone: 'm4', n: 10 }, where: 'Расчистите тропы Сосновой мари к северу от заставы: 10 любых врагов.',
    say: 'Гхарра ты свалил, знаю. Только за этим валом орков нет. Тут волки с человека ростом и дикари, которым мороз нипочём. Пройдись по мари, посмотрю, чего ты стоишь на снегу.', reward: { coins: 3000, xp: 40000, sp: 550 } },
  m_d2: { chapter: true, name: 'Пропавший дозор', from: 'warden1', to: 'warden1', level: 22, goal: { scout: true, n: 3 }, where: 'Найдите три стоянки пропавшего дозора в мари и на перевалах, осмотрите их и отбейтесь от тех, кто придёт на шум. Метки на карте.',
    say: 'Неделю назад я отправил на перевалы девятерых. Не вернулся никто. Найди их стоянки и посмотри, что там осталось. И держи оружие под рукой: кто-то же их там встретил.', reward: { coins: 3600, xp: 50000, sp: 650 } },
  m_d3: { chapter: true, name: 'Ведьмы перевалов', from: 'warden1', to: 'warden1', level: 24, goal: { kill: 'ice_witch', n: 8 }, where: 'Убейте 8 ледяных ведьм: они держатся на Снежных перевалах и на Леднике.',
    say: 'На стоянках лёд изнутри шатров, а следов боя нет. Это ведьмы: они замораживают спящих. Пока они живы, дозор за вал я не пошлю.', reward: { coins: 4400, xp: 60000, sp: 800 } },
  m_d4: { chapter: true, name: 'Ледяные тотемы', from: 'warden1', to: 'warden1', level: 27, goal: { totem: true, n: 3 }, where: 'Разбейте три ледяных тотема на Леднике и перебейте их стражу. Метки на карте.',
    say: 'Ведьмы служили не себе. На леднике стоят три тотема, и к ним тянется холод со всех кряжей. Что-то под льдом ими кормится. Разбей тотемы, пока оно не наелось.', reward: { coins: 6000, xp: 80000, sp: 1000 } },
  m_d5: { chapter: true, name: 'Сердце ледника', from: 'warden1', to: 'warden1', level: 29, goal: { boss: 'frost_colossus', n: 1, ever: true }, where: 'Тотемы разбиты, и Ледяной колосс поднялся сам. Он ждёт в Сердце ледника на востоке кряжей.',
    say: 'Слышишь, как трещит? Это оно встаёт. Без тотемов колосс слабее, чем будет когда-либо. Иди сейчас. Свалишь его — путь к Последнему бастиону открыт.', reward: { coins: 9000, xp: 100000, sp: 1300 } },
  m_e1: { chapter: true, name: 'Пепельная тропа', from: 'warden2', to: 'warden2', level: 30, goal: { zone: 'm7', n: 12 }, where: 'Пройдите за ворота бастиона и упокойте 12 любых врагов в Пепельном лесу.',
    say: 'Дальше бастиона живых нет. Лес сгорел, когда Морвен ещё был человеком, и с тех пор там ходят те, кто в нём сгорел. Выйди за ворота и вернись. Для начала хватит и этого.', reward: { coins: 8000, xp: 120000, sp: 1200 } },
  m_e2: { chapter: true, name: 'Рыцари смерти', from: 'warden2', to: 'warden2', level: 34, goal: { kill: 'death_knight', n: 8 }, where: 'Убейте 8 рыцарей смерти: они стерегут Курганы и подступы к Цитадели лича.',
    say: 'Его рыцари когда-то служили в этом самом бастионе. Я знаю их гербы. Упокой хотя бы восьмерых, они это заслужили.', reward: { coins: 10000, xp: 140000, sp: 1400 } },
  m_e3: { chapter: true, name: 'Печати курганов', from: 'warden2', to: 'warden2', level: 35, goal: { seal: true, n: 3 }, where: 'Сломайте три печати на курганах к западу от бастиона и упокойте тех, кто из них выйдет. Метки на карте.',
    say: 'Морвен не поднимает мёртвых сам. Он запечатал три кургана, и печати делают это за него днём и ночью. Сломай их. Курганы ответят, будь готов.', reward: { coins: 12000, xp: 160000, sp: 1600 } },
  m_e4: { chapter: true, name: 'Ведьмы тлена', from: 'warden2', to: 'warden2', level: 37, goal: { kill: 'dark_witch', n: 8 }, where: 'Убейте 8 ведьм тлена у Цитадели лича на востоке Мёртвых земель.',
    say: 'Печатей нет, но у трона остались те, кто читает над ним день и ночь. Пока ведьмы тлена живы, Морвена не убить насовсем: поднимут.', reward: { coins: 15000, xp: 190000, sp: 1800 } },
  m_e5: { chapter: true, name: 'Король-лич', from: 'warden2', to: 'warden2', level: 39, goal: { boss: 'lich_king', n: 1, ever: true }, where: 'Король-лич Морвен остался без печатей и без ведьм. Он ждёт на троне в северо-восточном углу материка.',
    say: 'Больше ему не на кого опереться. Иди к трону. Я держу этот бастион двадцать лет ради одного дня, и этот день сегодня.', reward: { coins: 20000, xp: 220000, sp: 2000 } },
});
// Сюжет острова ведёт на материк (стоят в конце STORY в js/data.js): кузнец → наставник → профессия → капитан → комендант гавани
export const M_STORY = {
  st13: { story: true, name: 'Тесный остров', from: 'smith', to: 'mentor', goal: { talk: 'mentor' }, where: 'Поговорите с наставником Рагнаром в Причале Ветров.',
    say: 'Горн погас, и ковать для тебя на этом острове мне больше нечего. Сходи к Рагнару. Он давно на тебя смотрит.', reward: { coins: 100, xp: 300, sp: 30 } },
  st14: { story: true, name: 'Путь и ремесло', from: 'mentor', to: 'mentor', goal: { prof: 1, n: 1, line: () => 'Пройдите испытание профессии у Рагнара и выберите путь (с 10 уровня)' }, where: 'Достигните 10 уровня, пройдите испытание профессии у наставника Рагнара и выберите один из двух путей.',
    say: 'Выше десятого уровня без ремесла не подняться: опыт перестанет идти впрок. Пройди моё испытание и выбери, кем станешь.', reward: { coins: 300, sp: 100 } },
  st15: { story: true, name: 'Капитан Вереск', from: 'mentor', to: 'captain', goal: { talk: 'captain' }, where: 'Поговорите с капитаном Вереском на площади Причала Ветров.',
    say: 'Остров ты перерос. За морем на западе стоит гавань Предел, там такие руки нужнее. Капитан Вереск возьмёт тебя на борт.', reward: { coins: 100, xp: 400, sp: 30 } },
  st16: { story: true, name: 'Доклад коменданту', from: 'captain', to: 'commander', goal: { talk: 'commander' }, where: 'Переплывите на Большую землю (корабль капитана Вереска) и доложитесь коменданту Брандту в гавани Предела.',
    say: 'Места на борту хватит. Как сойдёшь на причал, иди через набережную на площадь: комендант Брандт стоит у замка, он там всем заправляет.', reward: { coins: 400, xp: 1500, sp: 80 } },
};

// Жители гавани: at 'harbor' — координаты от центра гавани
export const M_NPCS = [
  { id: 'commander', role: 'commander', name: 'Комендант Брандт', title: 'Глава «Пограничье»', model: 'npc_knight', at: 'harbor', x: -4, z: -26, ry: 0.3,
    lines: ['Гавань держится, пока орки заняты собой. Это ненадолго.'] },
  { id: 'captain', role: 'captain', name: 'Капитан Вереск', title: 'Корабль на Большую землю', model: 'npc_knight2', at: 'city', x: -11.5, z: -20.5, ry: 0.5,
    lines: ['С десятого уровня возьму на борт. За морем на западе — Большая земля: орки, льды и мёртвые курганы.'] },
  { id: 'captain_m', role: 'captain', name: 'Боцман Сигурд', title: 'Корабль на остров', model: 'npc_knight2', at: 'harbor', x: 0, z: 50, ry: Math.PI,
    lines: ['Ветер попутный. Скажи слово — и к вечеру будешь в Причале Ветров.'] },
  { id: 'master', role: 'master', name: 'Магистр Ольгерд', title: 'Гильдия профессий', model: 'npc_mentor', at: 'harbor', x: -16, z: -10, ry: 1.0,
    lines: ['Наставник Рагнар дал тебе путь. Я дам ему силу, если докажешь, что достоин.'] },
  { id: 'smith_m', role: 'smith', name: 'Кузнец Торвальд', title: 'Оружие и скупка', model: 'npc_smith', at: 'harbor', x: 18, z: -8, ry: -1.0,
    lines: ['Здесь железо куют для тех, кто идёт на север. Старое продай мне.'] },
  { id: 'armorer_m', role: 'armorer', name: 'Бронница Ингрид', title: 'Доспехи', model: 'npc_knight', at: 'harbor', x: 16, z: 12, ry: -2.2,
    lines: ['На кряжах мороз режет сквозь кольчугу. Бери потеплее.'] },
  { id: 'alchemist_m', role: 'alchemist', name: 'Травница Злата', title: 'Зелья', model: 'npc_mage', at: 'harbor', x: -16, z: 12, ry: 2.2,
    lines: ['Зелья тут дороже, зато без них до бастиона не дойти.'] },
  // командиры застав: at — id заставы из OUTPOSTS, координаты от её костра
  { id: 'warden1', role: 'warden', name: 'Сотник Хальвдан', title: 'Глава «Ледяные кряжи»', model: 'npc_knight2', at: 'm_out1', x: 6, z: -9, ry: -0.6,
    lines: ['За этим валом кончается всё, к чему ты привык. Орки хотя бы мёрзнут.'] },
  { id: 'warden2', role: 'warden', name: 'Кастелян Ульрика', title: 'Глава «Мёртвые земли»', model: 'npc_knight', at: 'm_out2', x: 7, z: 8, ry: -2.4,
    lines: ['Последний бастион потому и последний: за воротами живых нет.'] },
];
