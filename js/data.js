// ============================================================================
//  ГЕЙМДИЗАЙН «Говорящего Острова». Баланс, районы, монстры, предметы, умения,
//  поручения и жители описаны здесь. Движок (game.js) читает эти таблицы.
//  Координаты: город в центре (0, 0); +Z — юг, +X — восток.
// ============================================================================
import { SET_ITEMS } from './sets.js';
import { PROF_SKILLS } from './prof-data.js';
import { mainZoneAt, M_ZONES, M_ENEMIES, M_BOSSES, M_BOSS_MOVES, M_LAIRS, M_QUESTS, M_NPCS, M_STORY } from './mainland-data.js';

export const CONFIG = {
  heroSpeed: 8,
  city: { x: 0, z: 0, r: 100, name: 'Причал Ветров' },
  campRadius: 33,
  pickupRange: 2.4,
  bagSize: 42,
  packDensity: 2.7,          // во сколько раз стай больше, чем в первой версии острова
  gearDrop: 0.08,            // шанс, что с обычного монстра упадёт вещь
  potion: { hp: { heal: 0.45, cd: 6 }, mp: { heal: 0.6, cd: 6 } },
  dash: { distance: 7, time: 0.18, cd: 4 },
  upgrade: { max: 10, bonus: 0.1, coins: [40, 90, 180, 320, 520, 800, 1150, 1600, 2200, 3000], shards: [2, 4, 7, 11, 16, 22, 29, 37, 46, 60] },      // заточка оружия; шансы, свойства и перековка: js/forge.js
  rest: { rate: 0.09, radius: 6 },                 // доля здоровья в секунду у костра
  lowLevelXp: 0.3,                                 // опыт за врагов на 4+ уровня ниже героя
  start: { coins: 60, hpPotions: 2, mpPotions: 1 },
  trailTarget: 950,                                // длина тропы лагерь — южные ворота (≈ 2 минуты ходьбы)
};

// Опыт до следующего уровня. С 6 уровня в 1,6 раза дольше, после 10 — ещё на 8% дольше за каждый уровень.
export const xpToNext = (level) => Math.round(70 * Math.pow(level, 1.7) * (level >= 6 ? 1.6 : 1) * (level > 10 ? 1 + (level - 10) * 0.08 : 1));
export const MAX_LEVEL = 40;
export const ISLAND_CAP = 10;                                // острову хватает до 10 уровня; дальше — Большая земля (js/mainland.js)
export const PROF_LEVELS = [10, 20, 40];                     // уровни смены профессии (js/professions.js)
// Застава профессии: герой дошёл до уровня очередной профессии и не получил её — опыт не идёт, пока не получит (SP идут).
// Возвращает уровень заставы или 0. На высшем уровне заставы нет: опыту там и так некуда расти.
export const profGate = (P) => { const lv = PROF_LEVELS[P.prof?.rank ?? 0]; return lv !== undefined && lv < MAX_LEVEL && P.level >= lv ? lv : 0; };
export const MONSTER = { hp: 2, xp: 1.3 };                   // монстры вдвое крепче, опыта за них больше

// ---------------------------------------------------------------------------
//  Форма острова: радиус берега по направлениям (угол от востока по часовой, если смотреть сверху)
// ---------------------------------------------------------------------------
export const COAST = [705, 640, 1240, 720, 990, 650, 850, 570];      // В, ЮВ, Ю, ЮЗ, З, СЗ, С, СВ
export function islandR(angle) {
  const a = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), f = a / (Math.PI / 4);
  const i = Math.floor(f) % 8, t = f - Math.floor(f), s = (1 - Math.cos(t * Math.PI)) / 2;
  return COAST[i] * (1 - s) + COAST[(i + 1) % 8] * s + Math.sin(a * 7) * 18 + Math.sin(a * 13 + 1) * 9;
}
export const onIsland = (x, z, pad = 0) => Math.hypot(x, z) < islandR(Math.atan2(z, x)) - pad;

// ---------------------------------------------------------------------------
//  Районы. lv — рекомендуемые уровни, mobs — состав врагов, veg — растительность.
//  Границы района задаются стороной света и расстоянием от города (BANDS).
// ---------------------------------------------------------------------------
export const ZONES = {
  city: { name: 'Причал Ветров', lv: null, tint: '#8a8272', safe: true, amb: 'town' },
  dng: { name: 'Костяные чертоги', lv: [2, 10], tint: '#2a2a30', amb: 'thicket', packs: 0, mobs: [], veg: { p: 0, mix: {} } },
  castle: { name: 'Замок гарнизона', lv: [1, 10], tint: '#77736a', amb: 'hills', packs: 0, mobs: [], veg: { p: 0, mix: {} } },      // арена испытания «Защита замка» (js/castle.js)
  s1: { name: 'Стартовые поля', lv: [1, 3], tint: '#6f8a3a', amb: 'field', packs: 0,
    mobs: [{ t: 'pup', lv: [1, 1], w: 3 }, { t: 'boarlet', lv: [2, 2], w: 2 }, { t: 'wolf', lv: [3, 3], w: 1 }],
    veg: { p: 0.07, mix: { oak: 3, bush: 3, rock: 1 } } },
  s2: { name: 'Прибрежные луга', lv: [4, 6], tint: '#88a04a', amb: 'coast', packs: 14,
    mobs: [{ t: 'tusker', lv: [4, 5], w: 3 }, { t: 'seawisp', lv: [5, 6], w: 2 }],
    veg: { p: 0.1, mix: { bush: 5, birch: 1, rock: 1 } } },
  s3: { name: 'Дальние утёсы', lv: [7, 10], tint: '#77786a', amb: 'coast', packs: 16,
    mobs: [{ t: 'cliffwolf', lv: [7, 8], w: 3 }, { t: 'brigand', lv: [8, 9], w: 2 }, { t: 'skel_rogue', lv: [8, 9], w: 1 }, { t: 'cliffgiant', lv: [10, 10], w: 1 }],
    veg: { p: 0.3, mix: { rock: 4, bigrock: 3, pine: 2 } } },
  e1: { name: 'Сады', lv: [1, 3], tint: '#7d9a40', amb: 'garden', packs: 13,
    mobs: [{ t: 'fox', lv: [1, 2], w: 3 }, { t: 'badger', lv: [2, 3], w: 2 }],
    veg: { p: 0.05, mix: { bush: 3, oak: 1 } } },
  e2: { name: 'Овраги гремлинов', lv: [4, 6], tint: '#7a6444', amb: 'ravine', packs: 16,
    mobs: [{ t: 'gremlin', lv: [4, 5], w: 3 }, { t: 'slinger', lv: [5, 6], w: 2 }, { t: 'skel_minion', lv: [4, 5], w: 1 }],
    veg: { p: 0.24, mix: { dead: 3, rock: 3, bigrock: 2, bush: 1 } } },
  n1: { name: 'Берёзовая опушка', lv: [1, 3], tint: '#7c9c48', amb: 'forest', packs: 13,
    mobs: [{ t: 'fox', lv: [1, 2], w: 2 }, { t: 'spiderling', lv: [2, 3], w: 2 }],
    veg: { p: 0.42, mix: { birch: 8, bush: 2, oak: 1 } } },
  n2: { name: 'Густой лес', lv: [4, 6], tint: '#3f5f2c', amb: 'forest', packs: 16,
    mobs: [{ t: 'wolf', lv: [4, 5], w: 3 }, { t: 'bandit', lv: [5, 6], w: 2 }, { t: 'archer', lv: [6, 6], w: 1 }],
    veg: { p: 0.85, mix: { pine: 6, oak: 4, bush: 2 } } },
  n3: { name: 'Паучья чаща', lv: [7, 8], tint: '#34452c', amb: 'thicket', packs: 15,
    mobs: [{ t: 'spider', lv: [7, 8], w: 3 }, { t: 'spitter', lv: [8, 8], w: 2 }, { t: 'skel_warrior', lv: [7, 8], w: 2 }, { t: 'skel_mage', lv: [8, 8], w: 1 }],
    veg: { p: 0.75, mix: { dead: 5, pine: 4, bush: 1 } } },
  w1: { name: 'Пастбища', lv: [1, 3], tint: '#8aa648', amb: 'field', packs: 13,
    mobs: [{ t: 'ram', lv: [1, 2], w: 3 }, { t: 'wolf', lv: [3, 3], w: 1 }],
    veg: { p: 0.05, mix: { oak: 2, bush: 2, rock: 1 } } },
  w2: { name: 'Каменистые холмы', lv: [4, 6], tint: '#84805c', amb: 'hills', packs: 15,
    mobs: [{ t: 'stoneboar', lv: [4, 5], w: 3 }, { t: 'quarrier', lv: [5, 6], w: 2 }],
    veg: { p: 0.28, mix: { rock: 5, bigrock: 3, pine: 1, bush: 1 } } },
  w3: { name: 'Старые выработки', lv: [7, 8], tint: '#6e6250', amb: 'mine', packs: 13,
    mobs: [{ t: 'miner', lv: [7, 8], w: 3 }, { t: 'minewisp', lv: [8, 8], w: 1 }],
    veg: { p: 0.22, mix: { rock: 4, bigrock: 3, dead: 2 } } },
  w4: { name: 'Дальний карьер', lv: [9, 10], tint: '#8a8478', amb: 'mine', packs: 12,
    mobs: [{ t: 'guard', lv: [9, 9], w: 3 }, { t: 'hammerer', lv: [10, 10], w: 2 }],
    veg: { p: 0.25, mix: { bigrock: 4, rock: 4 } } },
  mines: { name: 'Глубинные выработки', lv: [2, 10], tint: '#3a2a20', amb: 'mine', packs: 0, mobs: [], veg: { p: 0, mix: {} } },      // подземелье «Глубинные выработки» (js/dungeon.js)
  chess: { name: 'Король шахмат', lv: [1, 10], tint: '#4a4552', amb: 'thicket', packs: 0, mobs: [], veg: { p: 0, mix: {} } },      // доска подземелья «Король шахмат» (js/chess.js)
};
const BANDS = {
  S: [[880, 's1'], [1050, 's2'], [1e9, 's3']],
  E: [[340, 'e1'], [1e9, 'e2']],
  N: [[330, 'n1'], [600, 'n2'], [1e9, 'n3']],
  W: [[330, 'w1'], [580, 'w2'], [760, 'w3'], [1e9, 'w4']],
};
export function zoneAt(x, z) {
  if (x < -4500) return mainZoneAt(x, z);                  // Большая земля: js/mainland-data.js
  const d = Math.hypot(x, z);
  if (d < CONFIG.city.r) return 'city';
  const dir = Math.abs(x) > Math.abs(z) ? (x > 0 ? 'E' : 'W') : (z > 0 ? 'S' : 'N');
  for (const [limit, id] of BANDS[dir]) if (d < limit) return id;
  return 's1';
}

// ---------------------------------------------------------------------------
//  Дороги. Тропа от южных ворот к лагерю строится под заданную длину (CONFIG.trailTarget).
// ---------------------------------------------------------------------------
function buildTrail(target) {
  const pts = [[0, 62], [0, 96]];
  let len = 34, z = 96, px = 0, pz = 96;
  while (len < target) {
    z += 6;
    const k = Math.min(1, (z - 96) / 90);
    const x = 112 * k * Math.sin((z - 96) / 92);
    len += Math.hypot(x - px, z - pz);
    pts.push([x, z]); px = x; pz = z;
  }
  return { pts, len };
}
const trail = buildTrail(CONFIG.trailTarget);
export const TRAIL = trail.pts;                       // от ворот к лагерю
export const TRAIL_LENGTH = trail.len;
const END = TRAIL[TRAIL.length - 1];
export const CAMP = { x: END[0] + 16, z: END[1] + 6 };  // лагерь рядом с концом тропы
export const SPAWN = { x: CAMP.x - 4, z: CAMP.z + 3 };
const pointOnTrail = (f) => TRAIL[Math.round((TRAIL.length - 1) * f)];
// Ивовая переправа: ручей пересекает тропу недалеко от лагеря, через него мост
export const CROSSING = (() => {
  const i = Math.round((TRAIL.length - 1) * 0.905), [x, z] = TRAIL[i], [ax, az] = TRAIL[i - 2], [bx, bz] = TRAIL[i + 2];
  const l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l;
  return { x, z, tx, tz, nx: -tz, nz: tx, scale: 2.2 };       // t: вдоль тропы, n: вдоль ручья
})();
export const BROOK = [38, -26, 30, -12, 0, 14, -24, 20, -34].map((off, k) => {
  const d = (k - 4) * 62;
  return [CROSSING.x + CROSSING.nx * d + CROSSING.tx * off, CROSSING.z + CROSSING.nz * d + CROSSING.tz * off];
});
export function distToBrook(x, z) {
  let best = 1e9;
  for (let i = 1; i < BROOK.length; i++) {
    const [ax, az] = BROOK[i - 1], [bx, bz] = BROOK[i], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
export const FORK = pointOnTrail(0.74);               // развилка с указателем (считая от ворот)
export const BELFRY = (() => { const p = pointOnTrail(0.3); return { x: p[0] + 22, z: p[1] - 4 }; })();
export const FARM = { x: FORK[0] + 95, z: FORK[1] - 20 };

export const LAIRS = {
  gremlin: { x: 610, z: -40, r: 30, name: 'Стоянка большого гремлина' },
  spider: { x: 40, z: -770, r: 30, name: 'Паутинная поляна' },
  gnome: { x: -900, z: 30, r: 32, name: 'Дно карьера' },
};

export const ROADS = [
  { id: 'trail', kind: 'stone', width: 5, pts: TRAIL },
  { id: 'south', kind: 'dirt', width: 4, pts: [END, [END[0] - 20, END[1] + 70], [10, 1000], [-30, 1100], [0, 1190]] },
  { id: 'farm', kind: 'dirt', width: 3.5, pts: [FORK, [FORK[0] + 45, FORK[1] - 6], [FARM.x - 8, FARM.z + 6]] },
  { id: 'north', kind: 'dirt', width: 5, pts: [[0, -100], [-8, -150], [14, -260], [-18, -380], [10, -500], [-12, -620], [30, -735]] },
  { id: 'east', kind: 'dirt', width: 5, pts: [[100, 0], [150, 10], [250, -14], [350, 12], [450, -22], [540, -8], [585, -36]] },
  { id: 'west', kind: 'dirt', width: 5, pts: [[-100, 0], [-150, -12], [-260, 14], [-380, -16], [-500, 12], [-640, -14], [-760, 16], [-868, 26]] },
];
export function distToRoads(x, z) {
  let best = 1e9;
  for (const road of ROADS) for (let i = 0; i < road.pts.length - 1; i++) {
    const [ax, az] = road.pts[i], [bx, bz] = road.pts[i + 1];
    if (Math.min(ax, bx) - 40 > x || Math.max(ax, bx) + 40 < x || Math.min(az, bz) - 40 > z || Math.max(az, bz) + 40 < z) continue;
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// ---------------------------------------------------------------------------
//  Герой и умения
// ---------------------------------------------------------------------------
export const CLASSES = {
  berserker: {
    id: 'berserker', name: 'Берсерк', model: 'hero', weapon: 'axe', startWeapon: 'watch_axe',
    desc: 'Ближний бой двумя топорами. Много здоровья, широкие удары по толпе, в ярости бьёт быстрее.',
    base: { hp: 320, mp: 120, atk: 22, def: 8, crit: 0.12, range: 2.7, attackInterval: 0.75, hitDelay: 0.22 },
    perLevel: { hp: 42, mp: 10, atk: 3.4, def: 1.3 },
    slots: ['cleave', 'charge', 'whirlwind', 'earthshatter', 'rage'],
    startSkills: ['cleave'],
  },
  archer: {
    id: 'archer', name: 'Лучник', model: 'hero_archer', weapon: 'bow', startWeapon: 'bow_1', ranged: 0xffe9a8,
    desc: 'Стреляет издалека и часто попадает в уязвимое место. Здоровья мало: держите дистанцию и уходите кувырком.',
    base: { hp: 240, mp: 140, atk: 19, def: 5, crit: 0.2, range: 13, attackInterval: 0.8, hitDelay: 0.24 },
    perLevel: { hp: 30, mp: 12, atk: 3.1, def: 0.9 },
    slots: ['volley', 'tumble', 'arrowrain', 'fan', 'focus'],
    startSkills: ['volley'],
  },
  mage: {
    id: 'mage', name: 'Маг', model: 'hero_mage', weapon: 'staff', startWeapon: 'staff_1', ranged: 0x9fd0ff,
    desc: 'Бьёт заклинаниями по области. Самый большой урон и запас маны, самая слабая защита.',
    base: { hp: 200, mp: 220, atk: 23, def: 4, crit: 0.1, range: 12, attackInterval: 0.95, hitDelay: 0.3 },
    perLevel: { hp: 26, mp: 20, atk: 3.7, def: 0.7 },
    slots: ['fireball', 'frostwave', 'blink', 'meteor', 'arcane'],
    startSkills: ['fireball'],
  },
  paladin: {
    id: 'paladin', name: 'Паладин', model: 'hero_paladin', weapon: 'mace', startWeapon: 'mace_1',
    desc: 'Воин в тяжёлой броне. Оглушает щитом, освящает землю вокруг себя и лечится благословением.',
    base: { hp: 380, mp: 150, atk: 18, def: 12, crit: 0.08, range: 2.7, attackInterval: 0.85, hitDelay: 0.24 },
    perLevel: { hp: 48, mp: 12, atk: 2.9, def: 1.8 },
    slots: ['shieldbash', 'onslaught', 'consecrate', 'lighthammer', 'blessing'],
    startSkills: ['shieldbash'],
  },
  druid: {
    id: 'druid', name: 'Друид', model: 'hero_druid', weapon: 'staff', startWeapon: 'totem_1', ranged: 0x8fe07a,
    desc: 'Повелевает шипами и корнями. Сковывает врагов на месте, бьёт по области вокруг себя и лечится силой рощи.',
    base: { hp: 260, mp: 200, atk: 20, def: 6, crit: 0.1, range: 11, attackInterval: 0.9, hitDelay: 0.28 },
    perLevel: { hp: 34, mp: 18, atk: 3.3, def: 1.0 },
    slots: ['thornbolt', 'rootgrasp', 'wildleap', 'thornstorm', 'grovepower'],
    startSkills: ['thornbolt'],
  },
};

// type: cone | charge | spin | ground | buff | passive. learn — условия у наставника.
export const SKILLS = {
  cleave: { cls: 'berserker', name: 'Рассечение', icon: 'cleave', type: 'cone', cd: 2.5, mp: 8, mult: 1.6, range: 5.5, angle: 1.9,
    desc: 'Широкий удар перед собой.' },
  charge: { cls: 'berserker', name: 'Таран', icon: 'charge', type: 'charge', cd: 7, mp: 14, mult: 2.0, length: 11, width: 3.2,
    desc: 'Рывок к курсору. Ранит всех на пути, в рывке герой неуязвим.', learn: { level: 2, sp: 30 } },
  whirlwind: { cls: 'berserker', name: 'Вихрь', icon: 'whirlwind', type: 'spin', cd: 9, mp: 22, mult: 0.8, radius: 5, hits: 5, interval: 0.2,
    desc: 'Пять ударов по кругу. Во время вихря можно двигаться.', learn: { level: 4, sp: 120 } },
  earthshatter: { cls: 'berserker', name: 'Раскол земли', icon: 'earthshatter', type: 'ground', cd: 16, mp: 35, mult: 4.2, radius: 5.5, castRange: 12, delay: 0.55, stun: 1.5,
    desc: 'Мощный удар по области под курсором. Оглушает.', learn: { level: 7, sp: 350 } },
  rage: { cls: 'berserker', name: 'Ярость берсерка', icon: 'rage', type: 'buff', cd: 40, mp: 30, time: 12, atk: 0.4, haste: 0.3,
    desc: 'На 12 секунд: +40% к урону и быстрые удары. Награда за испытание профессии.', learn: { trial: true } },
  // Лучник
  volley: { cls: 'archer', fx: 'arrow', name: 'Пробивной выстрел', icon: 'charge', type: 'cone', cd: 2.5, mp: 8, mult: 1.9, range: 15, angle: 0.34, color: 0xffe9a8,
    desc: 'Стрела летит по прямой и пробивает всех на пути.' },
  tumble: { cls: 'archer', fx: 'wind', name: 'Кувырок', icon: 'dash', type: 'charge', cd: 6, mp: 10, mult: 0.8, length: 10, width: 2.4, color: 0xbfe3ff,
    desc: 'Быстрый рывок к курсору. В рывке герой неуязвим.', learn: { level: 2, sp: 30 } },
  arrowrain: { cls: 'archer', fx: 'arrow', name: 'Дождь стрел', icon: 'earthshatter', type: 'ground', cd: 10, mp: 24, mult: 3.0, radius: 5.5, castRange: 16, delay: 0.6, color: 0xffe9a8,
    desc: 'Стрелы накрывают область под курсором.', learn: { level: 4, sp: 120 } },
  fan: { cls: 'archer', fx: 'arrow', name: 'Веер стрел', icon: 'cleave', type: 'cone', cd: 8, mp: 20, mult: 2.4, range: 11, angle: 1.5, color: 0xffd27a,
    desc: 'Пять стрел широким веером перед собой.', learn: { level: 7, sp: 350 } },
  focus: { cls: 'archer', fx: 'wind', name: 'Глаз ястреба', icon: 'rage', type: 'buff', cd: 40, mp: 30, time: 12, atk: 0.3, haste: 0.4, color: 0xffe9a8,
    desc: 'На 12 секунд: +30% к урону и намного более частые выстрелы. Награда за испытание профессии.', learn: { trial: true } },
  // Маг
  thornbolt: { cls: 'druid', fx: 'wind', name: 'Залп шипов', icon: 'volley', type: 'ground', cd: 2.6, mp: 9, mult: 1.7, radius: 3.0, castRange: 14, delay: 0.25, color: 0x8fe07a,
    desc: 'Шипы вырастают в точке под курсором.' },
  rootgrasp: { cls: 'druid', fx: 'wind', name: 'Хватка корней', icon: 'cleave', type: 'cone', cd: 9, mp: 18, mult: 1.3, range: 9, angle: 1.7, stun: 1.8, color: 0x6fbf5a,
    desc: 'Корни сковывают врагов перед героем почти на две секунды.', learn: { level: 2, sp: 30 } },
  wildleap: { cls: 'druid', fx: 'wind', name: 'Звериный прыжок', icon: 'dash', type: 'charge', cd: 7, mp: 14, mult: 0.9, length: 11, width: 2.4, color: 0xb8e07a,
    desc: 'Прыжок к курсору сквозь врагов. В прыжке герой неуязвим.', learn: { level: 4, sp: 120 } },
  thornstorm: { cls: 'druid', fx: 'wind', name: 'Буря шипов', icon: 'whirlwind', type: 'spin', cd: 12, mp: 30, mult: 0.85, radius: 6, hits: 6, interval: 0.25, color: 0x8fe07a,
    desc: 'Шесть ударов шипами по всем врагам вокруг. Во время бури можно двигаться.', learn: { level: 7, sp: 350 } },
  grovepower: { cls: 'druid', fx: 'holy', name: 'Сила рощи', icon: 'toughness', type: 'buff', cd: 40, mp: 30, time: 12, atk: 0.3, haste: 0.15, heal: 0.4, color: 0xa8f08a,
    desc: 'Лечит на 40% здоровья и на 12 секунд даёт +30% к урону. Награда за испытание профессии.', learn: { trial: true } },
  fireball: { cls: 'mage', fx: 'fire', name: 'Огненный шар', icon: 'rage', type: 'ground', cd: 2.8, mp: 10, mult: 1.9, radius: 3.4, castRange: 15, delay: 0.3, color: 0xff7a2a,
    desc: 'Взрыв в точке под курсором.' },
  frostwave: { cls: 'mage', fx: 'frost', name: 'Ледяная волна', icon: 'cleave', type: 'cone', cd: 8, mp: 18, mult: 1.7, range: 9, angle: 1.5, stun: 1.2, color: 0x9fd8ff,
    desc: 'Волна холода перед собой. Замораживает врагов на секунду.', learn: { level: 2, sp: 30 } },
  blink: { cls: 'mage', fx: 'arcane', name: 'Скачок', icon: 'dash', type: 'charge', cd: 7, mp: 14, mult: 0.6, length: 12, width: 2.2, color: 0xb9a8ff,
    desc: 'Мгновенный перенос к курсору. В скачке герой неуязвим.', learn: { level: 4, sp: 120 } },
  meteor: { cls: 'mage', fx: 'fire', name: 'Метеор', icon: 'earthshatter', type: 'ground', cd: 16, mp: 40, mult: 5.2, radius: 6.5, castRange: 15, delay: 0.85, stun: 1.2, color: 0xff5a2a,
    desc: 'Огромный взрыв с задержкой. Оглушает уцелевших.', learn: { level: 7, sp: 350 } },
  arcane: { cls: 'mage', fx: 'arcane', name: 'Чародейская мощь', icon: 'whirlwind', type: 'buff', cd: 40, mp: 30, time: 12, atk: 0.45, haste: 0.2, color: 0xb9a8ff,
    desc: 'На 12 секунд: +45% к урону заклинаний. Награда за испытание профессии.', learn: { trial: true } },
  // Паладин
  shieldbash: { cls: 'paladin', fx: 'holy', name: 'Удар щитом', icon: 'cleave', type: 'cone', cd: 3, mp: 8, mult: 1.4, range: 4.6, angle: 1.7, stun: 0.9, color: 0xfff0b0,
    desc: 'Короткий удар перед собой. Оглушает.' },
  onslaught: { cls: 'paladin', fx: 'holy', name: 'Натиск', icon: 'charge', type: 'charge', cd: 8, mp: 14, mult: 1.8, length: 10, width: 3.4, color: 0xfff0b0,
    desc: 'Рывок со щитом к курсору. Ранит всех на пути.', learn: { level: 2, sp: 30 } },
  consecrate: { cls: 'paladin', fx: 'holy', name: 'Освящение', icon: 'whirlwind', type: 'spin', cd: 10, mp: 24, mult: 0.75, radius: 5.5, hits: 5, interval: 0.25, color: 0xffe08a,
    desc: 'Пять волн света вокруг героя. Во время освящения можно двигаться.', learn: { level: 4, sp: 120 } },
  lighthammer: { cls: 'paladin', fx: 'holy', name: 'Молот света', icon: 'earthshatter', type: 'ground', cd: 15, mp: 34, mult: 3.8, radius: 5.5, castRange: 11, delay: 0.55, stun: 1.8, color: 0xffe08a,
    desc: 'Молот падает с неба на область под курсором. Надолго оглушает.', learn: { level: 7, sp: 350 } },
  blessing: { cls: 'paladin', fx: 'holy', name: 'Благословение', icon: 'toughness', type: 'buff', cd: 40, mp: 30, time: 12, atk: 0.25, haste: 0.15, heal: 0.35, color: 0xfff0b0,
    desc: 'Сразу лечит 35% здоровья и на 12 секунд даёт +25% к урону. Награда за испытание профессии.', learn: { trial: true } },
  toughness: { name: 'Закалка', icon: 'armor', type: 'passive', hp: 0.15, desc: 'Навсегда: +15% к здоровью.', learn: { level: 3, sp: 60 } },
  bloodlust: { name: 'Жажда крови', icon: 'cleave', type: 'passive', crit: 0.1, desc: 'Навсегда: +10% к шансу крита.', learn: { level: 5, sp: 180 } },
  mastery: { name: 'Мастер секиры', icon: 'weapon', type: 'passive', atk: 0.12, desc: 'Навсегда: +12% к атаке.', learn: { level: 8, sp: 450 } },
};

Object.assign(SKILLS, PROF_SKILLS);                          // умения профессий: js/prof-data.js

// ---------------------------------------------------------------------------
//  Монстры. Характеристики считаются от уровня (enemyStats), у вида — множители.
// ---------------------------------------------------------------------------
const melee = { range: 2.2, attackInterval: 1.5, windup: 0.35, aggro: 10 };
export const ENEMY_TYPES = {
  pup: { name: 'Волчонок', model: 'pup', speed: 6.8, radius: 0.6, height: 1.2, hp: 0.85, trophy: 'pelt', ...melee, aggro: 8 },
  boarlet: { name: 'Кабанчик', model: 'boarlet', speed: 5.6, radius: 0.8, height: 1.3, hp: 1.15, trophy: 'tusk', ...melee, aggro: 8 },
  wolf: { name: 'Лесной волк', model: 'wolf', speed: 7.2, radius: 0.8, height: 1.5, trophy: 'pelt', ...melee, aggro: 12 },
  fox: { name: 'Лисица', model: 'fox', speed: 7, radius: 0.6, height: 1.2, hp: 0.8, trophy: 'pelt', ...melee, aggro: 8 },
  badger: { name: 'Барсук', model: 'badger', speed: 5.4, radius: 0.7, height: 1.1, hp: 1.2, trophy: 'tusk', ...melee, aggro: 8 },
  ram: { name: 'Дикий баран', model: 'ram', speed: 6, radius: 0.85, height: 1.5, hp: 1.1, trophy: 'pelt', ...melee, aggro: 8 },
  tusker: { name: 'Луговой секач', model: 'tusker', speed: 6, radius: 1.0, height: 1.6, hp: 1.25, trophy: 'tusk', ...melee, aggro: 12 },
  seawisp: { name: 'Морской огонёк', model: 'seawisp', speed: 5, radius: 0.7, height: 2.3, hp: 0.75, atk: 1.1, trophy: 'spark', aggro: 15, range: 12, attackInterval: 2.3, windup: 0.6, ranged: true, projectile: 'orb', projectileSpeed: 13 },
  cliffwolf: { name: 'Утёсный волк', model: 'cliffwolf', speed: 7.6, radius: 0.9, height: 1.7, hp: 1.1, trophy: 'pelt', ...melee, aggro: 13 },
  brigand: { name: 'Горный разбойник', model: 'bandit', speed: 6, radius: 0.8, height: 2.4, trophy: 'coinpurse', ...melee, aggro: 13, range: 2.4 },
  cliffgiant: { name: 'Утёсный великан', model: 'cliffgiant', speed: 5.4, radius: 1.2, height: 3.6, hp: 1.9, atk: 1.25, xp: 1.8, trophy: 'ore', ...melee, aggro: 13, range: 3.2, attackInterval: 2, windup: 0.6 },
  gremlin: { name: 'Гремлин', model: 'gremlin', speed: 6.6, radius: 0.6, height: 1.6, hp: 0.9, trophy: 'amulet', ...melee, aggro: 12 },
  slinger: { name: 'Гремлин-метатель', model: 'slinger', speed: 6, radius: 0.6, height: 1.6, hp: 0.7, trophy: 'amulet', aggro: 15, range: 12, attackInterval: 2.1, windup: 0.5, ranged: true, projectile: 'stone', projectileSpeed: 20 },
  minion: { name: 'Мелкий гремлин', model: 'minion', speed: 7, radius: 0.5, height: 1.3, hp: 0.4, atk: 0.7, xp: 0.3, ...melee, aggro: 30, noRespawn: true },
  spiderling: { name: 'Древесный паучок', model: 'spiderling', speed: 6.4, radius: 0.6, height: 0.9, hp: 0.85, trophy: 'silk', ...melee, aggro: 8 },
  spider: { name: 'Чащобный паук', model: 'spider', speed: 6.8, radius: 0.95, height: 1.4, hp: 1.1, trophy: 'silk', ...melee, aggro: 13 },
  spitter: { name: 'Паук-плевун', model: 'spitter', speed: 5.6, radius: 0.9, height: 1.4, hp: 0.8, atk: 1.1, trophy: 'silk', aggro: 15, range: 11, attackInterval: 2.4, windup: 0.6, ranged: true, projectile: 'venom', projectileSpeed: 14 },
  strongman: { name: 'Цирковой силач', model: 'strongman', speed: 5.6, radius: 0.9, height: 2.7, hp: 1.3, trophy: 'coinpurse', ...melee, aggro: 12, range: 2.5, noRespawn: false },
  knifer: { name: 'Метатель ножей', model: 'clown', speed: 5.8, radius: 0.75, height: 2.4, hp: 0.7, trophy: 'coinpurse', aggro: 14, range: 12, attackInterval: 1.9, windup: 0.5, ranged: true, projectile: 'arrow', projectileSpeed: 24 },
  circuswolf: { name: 'Дрессированный волк', model: 'circuswolf', speed: 7.4, radius: 0.8, height: 1.5, trophy: 'pelt', ...melee, aggro: 12 },
  bandit: { name: 'Разбойник', model: 'bandit', speed: 6, radius: 0.8, height: 2.4, trophy: 'coinpurse', ...melee, aggro: 13, range: 2.4 },
  archer: { name: 'Разбойник-лучник', model: 'archer', speed: 5.8, radius: 0.75, height: 2.4, hp: 0.7, trophy: 'coinpurse', aggro: 16, range: 14, attackInterval: 2.1, windup: 0.55, ranged: true, projectile: 'arrow', projectileSpeed: 24 },
  // Нежить: модели из набора KayKit Skeletons
  skel_golem: { name: 'Костяной голем', model: 'skel_golem', speed: 4.8, radius: 1.2, height: 3.6, hp: 3.2, atk: 1.5, xp: 2.6, trophy: 'amulet', ...melee, aggro: 15, range: 3.4, attackInterval: 2.1, windup: 0.6 },
  forge_spark: { name: 'Искра горна', model: 'forge_spark', speed: 5.4, radius: 0.6, height: 2.0, hp: 0.4, atk: 0.75, xp: 0.2, aggro: 40, range: 11, attackInterval: 2.2, windup: 0.5, ranged: true, projectile: 'orb', projectileSpeed: 13, noRespawn: true, dngSummon: true },
  bone_servant: { name: 'Костяной слуга', model: 'skel_minion', speed: 6.6, radius: 0.7, height: 2.1, hp: 0.45, atk: 0.8, xp: 0.2, ...melee, aggro: 40, noRespawn: true, dngSummon: true },
  skel_minion: { name: 'Костяной прислужник', model: 'skel_minion', speed: 6.4, radius: 0.7, height: 2.1, hp: 0.7, trophy: 'amulet', ...melee, aggro: 12 },
  skel_warrior: { name: 'Скелет-воин', model: 'skel_warrior', speed: 5.8, radius: 0.8, height: 2.4, hp: 1.15, trophy: 'amulet', ...melee, aggro: 13, range: 2.4 },
  skel_rogue: { name: 'Скелет-головорез', model: 'skel_rogue', speed: 7, radius: 0.75, height: 2.4, hp: 0.85, atk: 1.1, trophy: 'coinpurse', ...melee, aggro: 14, attackInterval: 1.2 },
  skel_mage: { name: 'Скелет-чародей', model: 'skel_mage', speed: 5.2, radius: 0.75, height: 2.5, hp: 0.7, atk: 1.15, trophy: 'spark', aggro: 16, range: 13, attackInterval: 2.3, windup: 0.6, ranged: true, projectile: 'orb', projectileSpeed: 14 },
  stoneboar: { name: 'Каменный вепрь', model: 'stoneboar', speed: 5.8, radius: 1.0, height: 1.6, hp: 1.3, trophy: 'tusk', ...melee, aggro: 12 },
  quarrier: { name: 'Камнелом', model: 'quarrier', speed: 5.8, radius: 0.8, height: 2.4, hp: 1.1, trophy: 'ore', ...melee, aggro: 12, range: 2.4 },
  miner: { name: 'Гном-рудокоп', model: 'miner', speed: 5.6, radius: 0.8, height: 2.0, hp: 1.15, trophy: 'ore', ...melee, aggro: 12, range: 2.5 },
  minewisp: { name: 'Рудничный огонёк', model: 'minewisp', speed: 5, radius: 0.7, height: 2.3, hp: 0.75, atk: 1.15, trophy: 'spark', aggro: 15, range: 12, attackInterval: 2.2, windup: 0.6, ranged: true, projectile: 'orb', projectileSpeed: 13 },
  guard: { name: 'Гном-страж', model: 'guard', speed: 5.6, radius: 0.85, height: 2.0, hp: 1.25, trophy: 'ore', ...melee, aggro: 13, range: 2.6 },
  hammerer: { name: 'Гном-молотобоец', model: 'hammerer', speed: 5.2, radius: 0.9, height: 2.1, hp: 1.4, atk: 1.15, trophy: 'ore', ...melee, aggro: 13, range: 2.7, attackInterval: 1.9, windup: 0.5 },
};
export function enemyStats(type, level) {
  const t = ENEMY_TYPES[type] ?? BOSSES[type];
  if (t.fixed) return { ...t.fixed, hp: Math.round(t.fixed.hp * MONSTER.hp), xp: Math.round((t.fixed.xp || 0) * MONSTER.xp) };
  // до 10 уровня здоровье растёт по квадрату, дальше ровно, вслед за силой героя
  const base = level <= 10 ? 60 + 34 * level + 6 * level * level : 1000 + 82 * (level - 10);
  return {
    hp: Math.round(base * (t.hp ?? 1) * MONSTER.hp),
    atk: (7 + 4.5 * level) * (t.atk ?? 1) * (level > 10 ? 1 + 0.03 * (level - 10) : 1),      // после 10 ур. бьют сильнее, чтобы опасность не таяла с ростом героя
    def: 1 + 1.7 * level,
    xp: Math.round(11 * Math.pow(level, 1.35) * (t.xp ?? 1) * MONSTER.xp),
    sp: Math.round(2 * level * (t.xp ?? 1)),
    coins: [Math.round(2 + 1.5 * level), Math.round(5 + 3 * level)],
  };
}

// ---------------------------------------------------------------------------
//  Мировые боссы. cycle — серия приёмов, идущих по кругу; приёмы описаны в BOSS_MOVES.
// ---------------------------------------------------------------------------
export const BOSSES = {
  // Босс подземелья: появляется после сотого скелета (js/dungeon.js), здоровье и урон подстраиваются под уровень героя
  bonelord: {
    name: 'Повелитель костей', model: 'necromancer', level: 8, boss: true, dungeon: true,
    speed: 5.2, radius: 1.4, height: 4.3, aggro: 45, leash: 70, range: 3.6, attackInterval: 1.9, windup: 0.5,
    fixed: { hp: 4000, atk: 30, def: 9, xp: 900, sp: 220, coins: [260, 400] },
    cycle: ['bone_call', 'grave_circles', 'bone_sweep', 'rest_short', 'bone_quake', 'grave_circles', 'bone_leap', 'rest_long'], gap: 1.5,
    respawn: 0, loot: { item: 'ring_2', mats: { shard: 20 } },
  },
  // Босс «Глубинных выработок»: появляется после девяностого врага (js/dungeon.js)
  forgelord: {
    name: 'Владыка горна', model: 'forge_lord', level: 9, boss: true, dungeon: true,
    speed: 5.0, radius: 1.6, height: 4.5, aggro: 45, leash: 70, range: 4.0, attackInterval: 1.9, windup: 0.55,
    fixed: { hp: 5000, atk: 36, def: 12, xp: 1100, sp: 260, coins: [320, 480] },
    cycle: ['magma_circles', 'forge_sweep', 'rest_short', 'forge_slam', 'call_sparks', 'magma_circles', 'leap', 'rest_long'], gap: 1.5,
    respawn: 0, loot: { item: 'ring_3', mats: { ore: 10, shard: 24 } },
  },
  ringmaster: {
    name: 'Хозяин цирка', model: 'ringmaster', level: 5, boss: true, lair: 'circus',
    speed: 6, radius: 1.3, height: 3.4, aggro: 20, leash: 30, range: 3.2, attackInterval: 1.8, windup: 0.5,
    fixed: { hp: 1700, atk: 20, def: 7, xp: 260, sp: 60, coins: [90, 140] },
    cycle: ['leap', 'rest_short', 'leap', 'rest_long'], gap: 1.8,
    respawn: 600, loot: { item: 'ring_2', mats: { shard: 4 } },
  },
  gremlin_king: {
    name: 'Большой гремлин', model: 'gremlin_king', level: 6, boss: true, lair: 'gremlin',
    speed: 6.2, radius: 1.5, height: 3.6, aggro: 22, leash: 34, range: 3.4, attackInterval: 1.8, windup: 0.5,
    fixed: { hp: 4000, atk: 33, def: 12, xp: 520, sp: 90, coins: [150, 220] },
    cycle: ['leap', 'rest_short', 'summon', 'leap', 'leap', 'rest_long'], gap: 1.6,
    respawn: 300, loot: { item: 'gremlin_axe', mats: { amulet: 4, shard: 6 } },
  },
  spider_queen: {
    name: 'Большой паук', model: 'spider_queen', level: 8, boss: true, lair: 'spider',
    speed: 6.4, radius: 2.0, height: 3.2, aggro: 24, leash: 36, range: 3.8, attackInterval: 1.7, windup: 0.5,
    fixed: { hp: 6600, atk: 43, def: 16, xp: 900, sp: 150, coins: [260, 360] },
    cycle: ['webs', 'poison', 'bite', 'poison', 'rest_short'], gap: 1.8,
    respawn: 480, loot: { item: 'spider_plate', mats: { silk: 6, shard: 8 } },
  },
  gnome_lord: {
    name: 'Большой гном', model: 'gnome_lord', level: 10, boss: true, lair: 'gnome',
    speed: 5.8, radius: 1.7, height: 4.2, aggro: 24, leash: 38, range: 4.2, attackInterval: 2, windup: 0.55,
    fixed: { hp: 10000, atk: 56, def: 22, xp: 1500, sp: 240, coins: [450, 600] },
    cycle: ['sweep', 'sweep', 'quake', 'rest_long'], gap: 1.3,
    respawn: 600, loot: { item: 'lord_axe', mats: { ore: 8, shard: 12 } },
  },
};
export const BOSS_MOVES = {
  bone_call: { kind: 'summon', type: 'bone_servant', count: 4, max: 8, cast: 1.0, text: 'Мёртвые встают из-под земли' },
  grave_circles: { kind: 'circles', radius: 4.2, time: 1.0, mult: 1.3, count: 5, gap: 0.35, cast: 0.9, pool: { life: 6, dps: 0.4 } },
  bone_sweep: { kind: 'cone', range: 11, angle: 2.8, time: 1.0, mult: 2.0, cast: 1.15 },
  bone_quake: { kind: 'quake', radius: 7, time: 1.2, mult: 2.2, wave: { speed: 14, reach: 30, mult: 1.4 }, cast: 1.4 },
  bone_leap: { kind: 'leap', radius: 6, time: 1.2, mult: 1.9, air: 0.5 },
  leap: { kind: 'leap', radius: 5, time: 1.15, mult: 1.9, air: 0.45 },
  summon: { kind: 'summon', type: 'minion', count: 3, max: 6, cast: 1.0 },
  webs: { kind: 'webs', time: 1.3, life: 9, cast: 1.3 },
  poison: { kind: 'circles', radius: 3.6, time: 1.0, mult: 1.2, count: 3, gap: 0.45, cast: 0.9, pool: { life: 7, dps: 0.35 } },
  bite: { kind: 'cone', range: 8, angle: 1.5, time: 0.8, mult: 1.8, cast: 1.0 },
  sweep: { kind: 'cone', range: 9.5, angle: 2.6, time: 0.95, mult: 2.0, cast: 1.15 },
  quake: { kind: 'quake', radius: 5.5, time: 1.1, mult: 2.3, wave: { speed: 13, reach: 24, mult: 1.4 }, cast: 1.4 },
  magma_circles: { kind: 'circles', radius: 3.8, time: 1.0, mult: 1.35, count: 4, gap: 0.4, cast: 0.9, tint: 0xff7a2a, fx: [2.6, 0.9, 0.2], pool: { life: 5, dps: 0.45, color: 0xff5a1a } },
  forge_slam: { kind: 'quake', radius: 6.5, time: 1.2, mult: 2.3, wave: { speed: 15, reach: 28, mult: 1.4 }, cast: 1.4 },
  forge_sweep: { kind: 'cone', range: 10.5, angle: 2.6, time: 1.0, mult: 2.1, cast: 1.15 },
  call_sparks: { kind: 'summon', type: 'forge_spark', count: 3, max: 6, cast: 1.0 },
  rest_short: { kind: 'rest', time: 1.6, text: 'Открыт для удара' },
  rest_long: { kind: 'rest', time: 3.0, text: 'Выдохся: бей' },
};
export const VULNERABLE_MULT = 1.5;

// ---------------------------------------------------------------------------
//  Предметы
// ---------------------------------------------------------------------------
export const ITEMS = {
  watch_axe: { slot: 'weapon', name: 'Топор дозорного', level: 1, atk: 10, price: 0 },
  lumber_axe: { slot: 'weapon', name: 'Секира лесоруба', level: 3, atk: 18, price: 260 },
  battle_axe: { slot: 'weapon', name: 'Боевая секира', level: 5, atk: 28, price: 620 },
  bardiche: { slot: 'weapon', name: 'Тяжёлый бердыш', level: 7, atk: 40, price: 1300 },
  knight_axe: { slot: 'weapon', name: 'Рыцарская секира', level: 9, atk: 54, price: 2400 },
  gremlin_axe: { slot: 'weapon', name: 'Колун большого гремлина', level: 6, atk: 36, price: 0 },
  lord_axe: { slot: 'weapon', name: 'Секира рудного владыки', level: 10, atk: 66, price: 0 },
  padded: { slot: 'armor', name: 'Стёганая куртка', level: 2, def: 6, hp: 40, price: 140 },
  leather: { slot: 'armor', name: 'Кожаный доспех', level: 4, def: 11, hp: 80, price: 380 },
  chain: { slot: 'armor', name: 'Кольчуга', level: 6, def: 17, hp: 130, price: 850 },
  plate: { slot: 'armor', name: 'Латы стражника', level: 8, def: 24, hp: 190, price: 1700 },
  spider_plate: { slot: 'armor', name: 'Панцирь большого паука', level: 8, def: 28, hp: 230, price: 0 },
};
// ---------------------------------------------------------------------------
//  Снаряжение собирается по правилам: вид вещи × ступень. Так вещей много, а править нужно одну таблицу.
//  На герое 15 ячеек. Оружие и предмет для левой руки свои у каждого класса.
// ---------------------------------------------------------------------------
export const EQUIP_SLOTS = ['weapon', 'offhand', 'helmet', 'shoulders', 'armor', 'gloves', 'belt', 'legs', 'boots', 'cloak', 'necklace', 'earring', 'ring1', 'ring2', 'bracelet'];
export const SLOT_NAMES = { weapon: 'Оружие', offhand: 'Левая рука', helmet: 'Шлем', shoulders: 'Наплечники', armor: 'Нагрудник', gloves: 'Перчатки', belt: 'Пояс', legs: 'Поножи',
  boots: 'Сапоги', cloak: 'Плащ', necklace: 'Ожерелье', earring: 'Серьга', ring1: 'Кольцо', ring2: 'Кольцо', bracelet: 'Браслет', ring: 'Кольцо' };
export const QUALITY = [['Обычная', '#a9a69c', 1], ['Необычная', '#7fcf8a', 1.12], ['Редкая', '#5aa2ff', 1.26], ['Эпическая', '#ff9d42', 1.42]];
// Ступени 1–5 — остров (до 10 ур.), 6–13 — Большая земля (11–40 ур.): каждые 4 уровня, уровни нечётные для лестницы перековки (js/forge.js)
const TIER_LV = [1, 3, 5, 7, 9, 11, 15, 19, 23, 27, 31, 35, 39];
const TIER_ATK = TIER_LV.map((L, i) => [10, 18, 28, 40, 54][i] ?? Math.round(54 + 6.2 * (L - 9)));
const TIER_PRICE = TIER_LV.map((L, i) => [120, 260, 620, 1300, 2400][i] ?? Math.round(2400 * Math.pow(L / 9, 1.6) / 10) * 10);
const OWNERS = ['дозорного', 'следопыта', 'стражника', 'рыцаря', 'воеводы', 'наёмника', 'храмовника', 'варяга', 'сотника', 'витязя', 'тысяцкого', 'чемпиона', 'короля Предела'];
const WEARERS = ['новичка', 'охотника', 'ветерана', 'мастера', 'героя', 'странника', 'мудреца', 'чародея', 'провидца', 'звездочёта', 'повелителя', 'полубога', 'вечности'];
const ARMOR_KINDS = { helmet: ['Шлем', 0.6], shoulders: ['Наплечники', 0.5], armor: ['Нагрудник', 1], gloves: ['Перчатки', 0.4], belt: ['Пояс', 0.3], legs: ['Поножи', 0.7], boots: ['Сапоги', 0.45], cloak: ['Плащ', 0.35] };
const WEAPON_KINDS = { bow: ['Лук', 'archer'], staff: ['Посох', 'mage'], mace: ['Булава', 'paladin'], totem: ['Копьё-корень', 'druid'] };
const OFFHANDS = { berserker: ['Наруч', { atk: 0.3, def: 0.3 }], archer: ['Колчан', { atk: 0.3, crit: 1 }], mage: ['Фолиант', { atk: 0.25, mp: 1.5 }], paladin: ['Щит', { def: 1.1, hp: 0.6 }], druid: ['Оберег', { atk: 0.2, hp: 0.5, mp: 1 }] };
for (const it of Object.values(ITEMS)) if (it.slot === 'weapon') it.cls = 'berserker';
TIER_LV.forEach((L, i) => {
  const def = 4 + L * 2.6, hp = 20 + L * 22, n = i + 1;
  for (const [slot, [word, w]] of Object.entries(ARMOR_KINDS))
    ITEMS[`${slot}_${n}`] = { slot, name: `${word} ${OWNERS[i]}`, level: L, def: Math.round(def * w * 0.45), hp: Math.round(hp * w * 0.45), price: Math.round(TIER_PRICE[i] * (0.35 + w * 0.5)) };
  for (const [kind, [word, cls]] of Object.entries(WEAPON_KINDS))
    ITEMS[`${kind}_${n}`] = { slot: 'weapon', cls, name: `${word} ${OWNERS[i]}`, level: L, atk: TIER_ATK[i], price: i ? TIER_PRICE[i] : 0 };
  for (const [cls, [word, k]] of Object.entries(OFFHANDS))
    ITEMS[`off_${cls}_${n}`] = { slot: 'offhand', cls, name: `${word} ${OWNERS[i]}`, level: L, atk: Math.round(TIER_ATK[i] * (k.atk || 0)), def: Math.round(def * (k.def || 0)), hp: Math.round(hp * (k.hp || 0)),
      mp: Math.round((8 + L * 7) * (k.mp || 0)), crit: +(((k.crit || 0) * (0.01 + L * 0.004)).toFixed(3)), price: Math.round(TIER_PRICE[i] * 0.6) };
  ITEMS[`necklace_${n}`] = { slot: 'necklace', name: `Ожерелье ${WEARERS[i]}`, level: L, mp: 10 + L * 8, hp: Math.round(hp * 0.4), price: Math.round(TIER_PRICE[i] * 0.7) };
  ITEMS[`earring_${n}`] = { slot: 'earring', name: `Серьга ${WEARERS[i]}`, level: L, crit: +(0.012 + L * 0.004).toFixed(3), price: Math.round(TIER_PRICE[i] * 0.6) };
  ITEMS[`ring_${n}`] = { slot: 'ring', name: `Кольцо ${WEARERS[i]}`, level: L, atk: Math.round(1.5 + L * 0.9), price: Math.round(TIER_PRICE[i] * 0.6) };
  ITEMS[`bracelet_${n}`] = { slot: 'bracelet', name: `Браслет ${WEARERS[i]}`, level: L, hp: Math.round(hp * 0.5), def: Math.round(1 + L * 0.8), price: Math.round(TIER_PRICE[i] * 0.6) };
});
// Модель оружия в руке по ступени вещи (ключи из FILES, набор KayKit Fantasy Weapons). hands: в какой руке держать.
const WEAPON_MODELS = {
  bow: ['w_bow_wood', 'w_bow_hunt', 'w_bow', 'w_bow2', 'w_bow3'],
  staff: ['w_wand', 'w_staff', 'w_staff2', 'w_staff3', 'w_staff4'],
  mace: ['w_hammer', 'w_hammer3', 'w_hammer2', 'w_hammer4', 'w_hammer_paladin'],
  totem: ['w_spear', 'w_spear', 'w_halberd', 'w_halberd', 'w_staff4'],
};
for (const [kind, list] of Object.entries(WEAPON_MODELS)) TIER_LV.forEach((L, i) => Object.assign(ITEMS[`${kind}_${i + 1}`], { model: list[i] ?? list[3 + (i % 2)], hands: kind === 'bow' ? 'left' : 'right' }));
// Секиры берсерка для Большой земли (на острове у него свои, именные)
const AXE_NAMES = ['Секира наёмника', 'Секира храмовника', 'Варяжская секира', 'Секира сотника', 'Секира витязя', 'Секира тысяцкого', 'Секира чемпиона', 'Секира короля Предела'];
TIER_LV.slice(5).forEach((L, k) => { ITEMS[`axe_${k + 6}`] = { slot: 'weapon', cls: 'berserker', name: AXE_NAMES[k], level: L, atk: TIER_ATK[k + 5], price: TIER_PRICE[k + 5], model: k % 2 ? 'w_axe4' : 'w_axe2', hands: 'right' }; });
for (const [id, model] of Object.entries({ watch_axe: 'w_axe', lumber_axe: 'w_axe3', battle_axe: 'w_axe2', gremlin_axe: 'w_axe4', bardiche: 'w_halberd', knight_axe: 'w_axe2', lord_axe: 'w_axe4' })) if (ITEMS[id]) Object.assign(ITEMS[id], { model, hands: 'right' });
TIER_LV.forEach((L, i) => { ITEMS[`off_paladin_${i + 1}`].model = ['w_shield', 'w_shield2', 'w_shield2', 'w_shield3', 'w_shield4'][i] ?? (i % 2 ? 'w_shield4' : 'w_shield3'); });

// Именное оружие выпадает для класса героя, остальные награды босса общие.
const BOSS_WEAPONS = {
  ringmaster: ['циркового мастера', 31, 2, null],
  gremlin_king: ['большого гремлина', 36, 2, 'gremlin_axe'],
  spider_queen: ['Паучьей чащи', 48, 3, null],
  bonelord: ['Повелителя костей', 49, 3, null],
  gnome_lord: ['рудного владыки', 66, 4, 'lord_axe'],
};
for (const [bossId, [title, atk, rank, existing]] of Object.entries(BOSS_WEAPONS)) {
  const boss = BOSSES[bossId], weapons = boss.loot.weapons = {};
  const axe = existing ?? `${bossId}_axe`;
  ITEMS[axe] ??= { slot: 'weapon', cls: 'berserker', name: `Секира ${title}`, level: boss.level, atk, price: 0, model: rank < 4 ? 'w_axe3' : 'w_axe4', hands: 'right' };
  weapons.berserker = axe;
  for (const [kind, [word, cls]] of Object.entries(WEAPON_KINDS)) {
    const id = `${bossId}_${kind}`;
    ITEMS[id] = { slot: 'weapon', cls, name: `${word} ${title}`, level: boss.level, atk, price: 0,
      model: WEAPON_MODELS[kind][rank], hands: kind === 'bow' ? 'left' : 'right' };
    weapons[cls] = id;
  }
}

for (const [id, piece] of Object.entries(SET_ITEMS)) if (Object.hasOwn(CLASSES, piece.cls)) ITEMS[id] = piece;
const ids = (test) => Object.keys(ITEMS).filter((id) => ITEMS[id].price > 0 && test(ITEMS[id])).sort((a, b) => ITEMS[a].level - ITEMS[b].level);
// Лавки острова продают вещи до 10 уровня, лавки гавани Большой земли — с 11-го (SHOP_MAIN)
const isle = (it) => it.level <= ISLAND_CAP, main = (it) => it.level > ISLAND_CAP;
export const SHOP = {
  alchemist: { hp: 25, mp: 30, items: ids((it) => isle(it) && ['necklace', 'earring', 'ring', 'bracelet'].includes(it.slot)) },
  armorer: ids((it) => isle(it) && (it.slot in ARMOR_KINDS || it.slot === 'offhand')),
  smith: ids((it) => isle(it) && it.slot === 'weapon'),
};
export const SHOP_MAIN = {
  alchemist: { hp: 60, mp: 70, items: ids((it) => main(it) && ['necklace', 'earring', 'ring', 'bracelet'].includes(it.slot)) },
  armorer: ids((it) => main(it) && (it.slot in ARMOR_KINDS || it.slot === 'offhand')),
  smith: ids((it) => main(it) && it.slot === 'weapon'),
};
// Случайная вещь с монстра: подходит по уровню и классу, качество разыгрывается
export function rollGear(level, clsId) {
  const pool = Object.keys(ITEMS).filter((id) => { const it = ITEMS[id]; return it.price > 0 && it.level <= level + 1 && it.level >= level - 3 && (!it.cls || it.cls === clsId); });
  if (!pool.length) return null;
  const r = Math.random();
  return { id: pool[(Math.random() * pool.length) | 0], q: r < 0.6 ? 0 : r < 0.87 ? 1 : r < 0.97 ? 2 : 3 };
}
// Трофеи и обломки: копятся стопками, продаются кузнецу
export const MATS = {
  wood: { name: 'Древесина', price: 4, chance: 0 }, fish: { name: 'Рыба', price: 6, chance: 0 }, herb: { name: 'Травы', price: 5, chance: 0 }, ore: { name: 'Руда', price: 8, chance: 0 },
  shard: { name: 'Обломки железа', price: 6, chance: 0.22 },
  pelt: { name: 'Шкура', price: 5, chance: 0.5 },
  tusk: { name: 'Клык', price: 7, chance: 0.5 },
  spark: { name: 'Искра огонька', price: 22, chance: 0.45 },
  amulet: { name: 'Гремлинский амулет', price: 16, chance: 0.45 },
  silk: { name: 'Паучий шёлк', price: 30, chance: 0.45 },
  coinpurse: { name: 'Кошель разбойника', price: 26, chance: 0.4 },
  ore: { name: 'Рудный самородок', price: 38, chance: 0.45 },
};

// ---------------------------------------------------------------------------
//  Жители и объекты города (координаты относительно центра города) и лагеря
// ---------------------------------------------------------------------------
export const NPCS = [
  { id: 'sentinel', role: 'sentinel', name: 'Дозорный Харальд', title: 'Дозорный', model: 'npc_knight', at: 'camp', x: 3.5, z: -4, ry: 2.6,
    lines: ['Стой, новобранец. Тропа выведет тебя прямо к южным воротам.', 'Зверьё с дороги не трогай, пока не окрепнешь.'] },
  { id: 'alchemist', role: 'alchemist', name: 'Алхимик Мирра', title: 'Зелья', model: 'npc_mage', at: 'city', x: -15, z: -9, ry: 1.0,
    lines: ['Красное от ран, синее от усталости. Не перепутай.'] },
  { id: 'armorer', role: 'armorer', name: 'Бронник Гордей', title: 'Доспехи', model: 'npc_knight2', at: 'city', x: 15, z: -9, ry: -1.0,
    lines: ['Хорошая куртка дешевле похорон.'] },
  { id: 'prokhor', role: 'dungeon', name: 'Прохор', title: 'Смотритель Костяных чертогов', model: 'walker_c', at: 'city', x: 8, z: -19, ry: 0,
    lines: ['Под городом лежат старые чертоги. Сто скелетов, а за ними их хозяин. Спустишься — получишь на время все приёмы своего ремесла.'] },
  { id: 'smith', role: 'smith', name: 'Кузнец Бьорн', title: 'Оружие и скупка', model: 'npc_smith', at: 'city', x: 22, z: 12, ry: -1.1,
    lines: ['Неси обломки, выправлю твой топор. Трофеи тоже возьму.'] },
  { id: 'mentor', role: 'mentor', name: 'Наставник Рагнар', title: 'Обучение умениям', model: 'npc_mentor', at: 'city', x: -14, z: 12, ry: 2.2,
    lines: ['Сила без выучки — просто шум. Покажи, чему научился.'] },
  { id: 'savva', role: 'cartographer', name: 'Савва', title: 'Городской картограф', model: 'npc_savva', at: 'city', x: -9, z: 16.8, ry: 0.85,
    lines: ['Впервые в Причале? За северными воротами — Берёзовая опушка, за восточными — сады. На моей карте отмечены уровни районов. Загляни, прежде чем сворачивать с дороги.'] },
];
export const CITY_SPOTS = { fire: { x: 0, z: 0 }, board: { x: 8, z: 15 } };

// ---------------------------------------------------------------------------
//  Поручения. kill: { zone | boss, n }. where — подсказка, куда идти.
// ---------------------------------------------------------------------------
export const QUESTS = {
  arrive: { name: 'Дорога в город', from: 'sentinel', goal: { reach: 'square' }, where: 'Иди по каменной тропе на север до площади Причала Ветров.',
    reward: { coins: 40, xp: 40, sp: 10 }, auto: true },
  h_s1: { name: 'Зверьё у тропы', level: 1, goal: { zone: 's1', n: 6 }, where: 'Стартовые поля за южными воротами (ур. 1–3).', reward: { coins: 60, xp: 90, sp: 20 } },
  h_e1: { name: 'Садовые воришки', level: 1, goal: { zone: 'e1', n: 8 }, where: 'Сады за восточными воротами (ур. 1–3).', reward: { coins: 80, xp: 130, sp: 25 } },
  h_n1: { name: 'Тропы опушки', level: 2, goal: { zone: 'n1', n: 8 }, where: 'Берёзовая опушка за северными воротами (ур. 1–3).', reward: { coins: 90, xp: 150, sp: 30 } },
  h_w1: { name: 'Покой пастбищ', level: 2, goal: { zone: 'w1', n: 8 }, where: 'Пастбища за западными воротами (ур. 1–3).', reward: { coins: 90, xp: 150, sp: 30 } },
  h_e2: { name: 'Гремлины в оврагах', level: 4, goal: { zone: 'e2', n: 10 }, where: 'Овраги гремлинов дальше по восточной дороге (ур. 4–6).', reward: { coins: 240, xp: 520, sp: 70 } },
  h_n2: { name: 'Разбой в густом лесу', level: 4, goal: { zone: 'n2', n: 10 }, where: 'Густой лес к северу от опушки (ур. 4–6).', reward: { coins: 240, xp: 520, sp: 70 } },
  h_w2: { name: 'Каменистые холмы', level: 4, goal: { zone: 'w2', n: 10 }, where: 'Холмы за пастбищами на западе (ур. 4–6).', reward: { coins: 240, xp: 520, sp: 70 } },
  h_s2: { name: 'Прибрежные луга', level: 4, goal: { zone: 's2', n: 10 }, where: 'Луга к югу от стартового лагеря (ур. 4–6).', reward: { coins: 240, xp: 520, sp: 70 } },
  h_n3: { name: 'Паучья чаща', level: 7, goal: { zone: 'n3', n: 12 }, where: 'Конец северной дороги, за густым лесом (ур. 7–8).', reward: { coins: 520, xp: 1300, sp: 140 } },
  h_w3: { name: 'Старые выработки', level: 7, goal: { zone: 'w3', n: 12 }, where: 'Заброшенные шахты на западе (ур. 7–8).', reward: { coins: 520, xp: 1300, sp: 140 } },
  h_s3: { name: 'Дальние утёсы', level: 7, goal: { zone: 's3', n: 12 }, where: 'Южная оконечность острова (ур. 7–10).', reward: { coins: 600, xp: 1500, sp: 160 } },
  h_w4: { name: 'Стража карьера', level: 9, goal: { zone: 'w4', n: 12 }, where: 'Дальний карьер в конце западной дороги (ур. 9–10).', reward: { coins: 800, xp: 2200, sp: 220 } },
  b_gremlin: { name: 'Заказ: большой гремлин', level: 5, goal: { boss: 'gremlin_king', n: 1 }, where: 'Стоянка среди сломанных повозок в глубине восточных оврагов (ур. 6).', reward: { coins: 400, xp: 700, sp: 120 } },
  b_spider: { name: 'Заказ: большой паук', level: 7, goal: { boss: 'spider_queen', n: 1 }, where: 'Поляна с коконами в конце северной дороги (ур. 8).', reward: { coins: 700, xp: 1400, sp: 200 } },
  b_gnome: { name: 'Заказ: большой гном', level: 9, goal: { boss: 'gnome_lord', n: 1 }, where: 'Дно дальнего карьера в конце западной дороги (ур. 10).', reward: { coins: 1200, xp: 2500, sp: 320 } },
  trial: { name: 'Испытание профессии', from: 'mentor', level: 10, goal: { minLevel: 9, n: 12 }, where: 'Срази 12 врагов 9-го уровня и выше: дальний карьер или южные утёсы.',
    reward: { coins: 500, xp: 0, sp: 0, skill: 'class' } },      // 'class': пятое умение своего класса
};
// Большая земля (js/mainland-data.js): районы, враги, боссы, логова, поручения, жители гавани
Object.assign(ZONES, M_ZONES); Object.assign(ENEMY_TYPES, M_ENEMIES); Object.assign(BOSSES, M_BOSSES); Object.assign(BOSS_MOVES, M_BOSS_MOVES);
Object.assign(LAIRS, M_LAIRS); Object.assign(QUESTS, M_QUESTS); NPCS.push(...M_NPCS);
export const BOARD_QUESTS = Object.keys(QUESTS).filter((id) => id.startsWith('h_') || id.startsWith('b_'));

// ---------------------------------------------------------------------------
//  Стартовые поля: крестьянские хутора и озёра. Места подбираются вдоль тропы
//  так, чтобы не задеть посевы, ферму, звонницу, ручей и друг друга.
// ---------------------------------------------------------------------------
function sitesAlongTrail(spec, taken, gap = 34, roadPad = 14) {
  const out = [];
  for (const [f, side, off, r] of spec) {
    const i = Math.round((TRAIL.length - 1) * f), [x0, z0] = TRAIL[i], [ax, az] = TRAIL[Math.max(0, i - 2)], [bx, bz] = TRAIL[Math.min(TRAIL.length - 1, i + 2)];
    const l = Math.hypot(bx - ax, bz - az) || 1, x = x0 - ((bz - az) / l) * side * off, z = z0 + ((bx - ax) / l) * side * off;
    const far = (p, d) => Math.hypot(p.x - x, p.z - z) > d;
    if (zoneAt(x, z) !== 's1' || !onIsland(x, z, 60) || distToRoads(x, z) < r + roadPad || distToBrook(x, z) < r + 30 || !far(FARM, 70) || !far(BELFRY, 55) || !far(CAMP, 70) || Math.hypot(x, z) < CONFIG.city.r + 60) continue;
    if ([...taken, ...out].some((p) => !far(p, p.r + r + gap))) continue;
    out.push({ x, z, r });
  }
  return out;
}
export const HAMLETS = sitesAlongTrail([[0.2, -1, 96, 24], [0.42, 1, 100, 24], [0.6, -1, 104, 24], [0.82, 1, 92, 24], [0.3, 1, 150, 24], [0.5, -1, 160, 24], [0.7, 1, 150, 24]], []).slice(0, 4);
export const PONDS = sitesAlongTrail([[0.12, 1, 78, 17], [0.34, -1, 82, 21], [0.52, 1, 74, 15], [0.68, -1, 86, 19], [0.86, -1, 80, 16], [0.25, -1, 170, 22], [0.46, 1, 175, 18], [0.78, 1, 200, 20]], HAMLETS).slice(0, 5);

// Привалы воинов и придорожные усадьбы вдоль тропы от лагеря к городу
export const CAMPSITES = sitesAlongTrail([[0.36, -1, 31, 13], [0.63, 1, 31, 13], [0.5, -1, 31, 13], [0.22, 1, 31, 13], [0.78, -1, 31, 13]], [...HAMLETS, ...PONDS]).slice(0, 2);
export const STEADS = sitesAlongTrail([0.1, 0.16, 0.22, 0.28, 0.34, 0.4, 0.46, 0.52, 0.58, 0.64, 0.7, 0.76, 0.82, 0.88, 0.13, 0.31, 0.49, 0.67, 0.85].map((f, i) => [f, i % 2 ? 1 : -1, 30 + (i % 3) * 3, 9]),
  [...HAMLETS, ...PONDS, ...CAMPSITES], 12, 9).slice(0, 12);

// ---------------------------------------------------------------------------
//  Бродячий цирк: арена у тропы ближе к городу. Финал стартовой цепочки.
// ---------------------------------------------------------------------------
export const CIRCUS = sitesAlongTrail([[0.2, 1, 62, 30], [0.24, -1, 62, 30], [0.3, 1, 66, 30], [0.14, -1, 62, 30], [0.36, -1, 70, 30]], [...HAMLETS, ...PONDS, ...CAMPSITES, ...STEADS], 6, 24)[0];
LAIRS.circus = { x: CIRCUS.x, z: CIRCUS.z, r: 24, name: 'Арена бродячего цирка' };
// Стартовая цепочка: from — у кого взять, to — кому сдать (ключи жителей), goal — что сделать, hint — подсказка в списке заданий
// st13–st16 ведут с острова в гавань Большой земли, их описания — M_STORY в js/mainland-data.js
export const STORY = ['st1', 'st2', 'st3', 'st4', 'st5', 'st6', 'st7', 'st8', 'city_courier', 'st9', 'st_forge', 'st10', 'st11', 'st12', 'st13', 'st14', 'st15', 'st16'];
Object.assign(QUESTS, M_STORY);
Object.assign(QUESTS, {
  st1: { story: true, name: 'Первая кровь', from: 'sentinel', to: 'sentinel', goal: { zone: 's1', n: 5 }, where: 'Убейте 5 зверей рядом с лагерем и вернитесь к дозорному Харальду.', say: 'Покажи, что топор держишь не зря: прореди зверьё вокруг лагеря.', reward: { coins: 30, xp: 80, sp: 10 } },
  st2: { story: true, name: 'Вести для привала', from: 'sentinel', to: 'halt', goal: { talk: 'halt' }, where: 'Идите по тропе на север до привала воинов и поговорите с дозором у костра.', say: 'Дальше по тропе стоит наш привал. Передай, что лагерь держится.', reward: { coins: 20, xp: 60, sp: 10 } },
  st3: { story: true, name: 'Волки у огородов', from: 'halt', to: 'halt', goal: { zone: 's1', n: 8 }, where: 'Убейте 8 зверей в полях вокруг привала и вернитесь к воину у костра.', say: 'Зверьё лезет к самому огню. Помоги расчистить поля, пока обоз не пришёл.', reward: { coins: 60, xp: 260, sp: 25 } },
  st4: { story: true, name: 'Хуторянин в беде', from: 'halt', to: 'stead', goal: { talk: 'stead' }, where: 'Найдите усадьбу у тропы и поговорите с хозяином.', say: 'На ближней усадьбе просили о помощи. Сходи, узнай, что стряслось.', reward: { coins: 20, xp: 80, sp: 10 } },
  st5: { story: true, name: 'Кабаны на грядках', from: 'stead', to: 'stead', goal: { zone: 's1', n: 8 }, where: 'Убейте ещё 8 зверей в Стартовых полях и вернитесь к хуторянину.', say: 'Кабаны с волками весь огород перерыли. Отгони их, сделай милость.', reward: { coins: 90, xp: 420, sp: 35 } },
  st6: { story: true, name: 'Бродячий цирк', from: 'stead', to: 'barker', goal: { talk: 'barker' }, where: 'У тропы ближе к городу встал цирк. Поговорите с зазывалой у входа на арену.', say: 'А ещё у дороги цирк встал. Только зрители оттуда не возвращаются. Глянь, что там.', reward: { coins: 20, xp: 90, sp: 10 } },
  st7: { story: true, name: 'Последнее представление', from: 'barker', to: 'barker', goal: { boss: 'ringmaster', n: 1 }, where: 'Войдите на арену цирка, пробейтесь через труппу и победите Хозяина цирка. Потом вернитесь к зазывале.', say: 'Хозяин наш умом тронулся: зверей на людей травит. Останови его, я сам не смею.', reward: { coins: 200, xp: 600, sp: 80 } },
  st8: { story: true, name: 'Дорога в город', from: 'barker', to: null, goal: { reach: 'square' }, where: 'Идите по каменной тропе на север до площади Причала Ветров.', say: 'Спасибо тебе. Ступай в город: там такие руки нужны.', reward: { coins: 60, xp: 120, sp: 20 }, auto: true },
  // at: к какому жителю ведут подсказки, пока цель не выполнена (вход в подземелье у смотрителя, логова на острове у босса нет)
  st9: { story: true, name: 'Костяные чертоги', from: 'prokhor', to: 'prokhor', at: 'prokhor', goal: { boss: 'bonelord', n: 1 }, where: 'Спуститесь в Костяные чертоги у смотрителя Прохора на площади, одолейте сто скелетов и Повелителя костей. Потом вернитесь к Прохору.', say: 'Раз уж ты дошёл до города, есть дело по плечу. Под площадью проснулся хозяин старых чертогов. Пройди их до конца и упокой его.', reward: { coins: 400, xp: 1200, sp: 150 } },
  city_courier: { story: true, name: 'Поручение городского дозора', to: 'sentinel', goal: { courier: 'sentinel', n: 1 }, where: 'Возьмите коня у коновязи на западе Причала Ветров и доставьте донесение дозорному Харальду на Южную заставу.', reward: { horse: true, coins: 100, xp: 160 } },
  // После Костяных чертогов: гул из-под западных холмов ведёт в Глубинные выработки (js/dungeon.js, DUNGEONS.mines)
  st10: { story: true, name: 'Гул под горой', from: 'prokhor', to: 'smith', goal: { talk: 'smith' }, where: 'Поговорите с кузнецом Бьорном: он слышит, как под западными холмами кто-то куёт.',
    say: 'Чертоги затихли, а земля не успокаивается. По ночам из-под западных холмов идёт гул, будто кто-то бьёт в огромную наковальню. Бьорн разбирается в таких звуках, спроси его.', reward: { coins: 80, xp: 300, sp: 20 } },
  st11: { story: true, name: 'Разведка выработок', from: 'smith', to: 'smith', goal: { zone: 'w3', n: 12 }, where: 'Победите 12 врагов в Старых выработках на западе острова и вернитесь к Бьорну.',
    say: 'Это не обвал и не руда. Так звучит горн, раздутый до белого. Гномы выработок взбесились неспроста. Сходи на запад, прореди их и посмотри, откуда они лезут.', reward: { coins: 220, xp: 900, sp: 60 } },
  st12: { story: true, name: 'Владыка горна', from: 'smith', to: 'smith', at: 'prokhor', goal: { boss: 'forgelord', n: 1 }, where: 'Спуститесь в Глубинные выработки (окно «Подземелья» у Прохора), пробейтесь через девяносто врагов и погасите горн Владыки. Потом вернитесь к Бьорну.',
    say: 'Под выработками есть старая кузня. Говорят, её хозяин когда-то ковал для острова, а потом решил, что весь остров должен ковать для него. Прохор знает, как туда спуститься. Погаси его горн.', reward: { coins: 700, xp: 2200, sp: 260 } },
  st_forge: { story: true, name: 'Закалка перед походом', from: 'smith', to: 'smith', goal: { forge: 4, n: 4 }, where: 'Заточите оружие до +4 у кузнеца Бьорна и поговорите с ним.', say: 'Из чертогов возвращаются не все. Принеси оружие, покажу, как довести его до +4. На четыре попытки обломки дам я.', supplies: { shard: 24 }, reward: { coins: 200, xp: 350 } },
});
// ---------------------------------------------------------------------------
//  Мастерства: лесорубство, рыбалка, сбор растений, шахтёрство
// ---------------------------------------------------------------------------
export const CRAFTS = {
  wood: { name: 'Лесорубство', verb: 'Рубить', node: 'Сухое бревно', mat: 'wood', time: 2.6 },
  fish: { name: 'Рыбалка', verb: 'Удить', node: 'Рыбное место', mat: 'fish', time: 3.2 },
  herb: { name: 'Сбор растений', verb: 'Собрать', node: 'Целебная трава', mat: 'herb', time: 1.8 },
  mine: { name: 'Шахтёрство', verb: 'Добыть', node: 'Рудная жила', mat: 'ore', time: 3.0 },
};
export const craftNeed = (lv) => Math.round(30 * Math.pow(lv, 1.5));
export const CRAFT_MAX = 20, NODE_RESPAWN = 75;
