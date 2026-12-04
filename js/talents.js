// ============================================================================
//  ДРЕВО ТАЛАНТОВ. Одно большое древо на всех, как пассивное древо в Path of Exile:
//  шесть секторов (пять классов и «Странствие»), у каждого класса своя стартовая точка.
//  Очки: по два за уровень, по одному за первую победу над каждым боссом и за первую
//  победу на каждой ступени испытаний. Окно — клавиша T, кнопка у рюкзака, строка в меню.
//
//  Модуль чистый в верхней части (строит древо и считает бонусы, его импортирует js/game/state.js),
//  интерфейс поднимает initTalents(W) после игрового цикла.
//
//  Ключи бонусов (все складываются, проценты — доли единицы):
//    atk hp mp def — плоские прибавки; atkPct hpPct mpPct defPct — проценты;
//    crit — шанс крита; critMult — к множителю крита (база ×2); aspd — скорость атаки; move — скорость бега;
//    cdr — скорость восстановления умений; cost — снижение цены умений; mpRegen — мана в секунду;
//    hpRegen — доля здоровья в секунду; leech — доля урона в здоровье; killHp killMp — доля за убийство;
//    skillDmg basicDmg — урон умений и обычных атак; area — площадь умений; bossDmg — по боссам и элите;
//    stunDmg — по оглушённым и уязвимым; execute — по врагам ниже 35% здоровья; stunDur — длительность оглушения;
//    buffDur — длительность усилений; potion — сила зелий; dashCd — восстановление кувырка; dmgRed — снижение урона;
//    gold xp find — монеты, опыт, вещи. Ключевые: noCrit bloodMagic mindShield wrath noRegen (флаги).
// ============================================================================
import { paintIcon, art } from './icons.js';

const D2R = Math.PI / 180;
const P2 = (r, a) => ({ x: r * Math.cos(a), y: r * Math.sin(a) });

// ----- что значит каждый ключ ----------------------------------------------------------
const pc = (v) => `${Math.round(v * 1000) / 10}%`;
export const STAT_TEXT = {
  atk: (v) => `+${v} к атаке`, hp: (v) => `+${v} к здоровью`, mp: (v) => `+${v} к мане`, def: (v) => `+${v} к защите`,
  atkPct: (v) => `${v < 0 ? '−' : '+'}${pc(Math.abs(v))} к урону`, hpPct: (v) => `${v < 0 ? '−' : '+'}${pc(Math.abs(v))} к здоровью`,
  mpPct: (v) => `+${pc(v)} к мане`, defPct: (v) => `${v < 0 ? '−' : '+'}${pc(Math.abs(v))} к защите`,
  crit: (v) => `+${pc(v)} к шансу крита`, critMult: (v) => `+${pc(v)} к урону крита`,
  aspd: (v) => `${v < 0 ? '−' : '+'}${pc(Math.abs(v))} к скорости атаки`, move: (v) => `${v < 0 ? '−' : '+'}${pc(Math.abs(v))} к скорости бега`,
  cdr: (v) => `+${pc(v)} к скорости восстановления умений`, cost: (v) => (v < 0 ? `Умения дороже на ${pc(-v)} маны` : `Умения дешевле на ${pc(v)} маны`),
  mpRegen: (v) => `+${v} маны в секунду`, hpRegen: (v) => `Восстановление ${pc(v)} здоровья в секунду`,
  leech: (v) => `${pc(v)} урона возвращается здоровьем`, killHp: (v) => `+${pc(v)} здоровья за каждого убитого`,
  killMp: (v) => `+${pc(v)} маны за каждого убитого`, skillDmg: (v) => `+${pc(v)} к урону умений`, basicDmg: (v) => `+${pc(v)} к урону обычных атак`,
  area: (v) => `+${pc(v)} к размеру области умений`, bossDmg: (v) => `+${pc(v)} к урону по боссам и элите`,
  stunDmg: (v) => `+${pc(v)} к урону по оглушённым и уязвимым`, execute: (v) => `+${pc(v)} к урону по врагам с запасом здоровья ниже 35%`,
  stunDur: (v) => `+${pc(v)} к длительности оглушения`, buffDur: (v) => `+${pc(v)} к длительности усилений`,
  potion: (v) => `+${pc(v)} к силе зелий`, dashCd: (v) => `Кувырок восстанавливается быстрее на ${pc(v)}`,
  dmgRed: (v) => `−${pc(v)} к получаемому урону`, gold: (v) => `+${pc(v)} монет с врагов`, xp: (v) => `+${pc(v)} к получаемому опыту`,
  find: (v) => `+${pc(v)} к шансу выпадения вещей`,
  noCrit: () => 'Удары никогда не бывают критическими', bloodMagic: () => 'Умения тратят здоровье вместо маны',
  mindShield: (v) => `${pc(v)} получаемого урона снимается с маны, пока она есть`,
  wrath: () => '+1% к урону за каждые 2% потерянного здоровья (до +45%)', noRegen: () => 'Здоровье не восстанавливается само вне боя',
};
const ICON = {
  atk: 'attack', atkPct: 'attack', basicDmg: 'cleave', skillDmg: 'arcane', hp: 'hp', hpPct: 'hp', mp: 'mp', mpPct: 'mp', def: 'safe', defPct: 'safe',
  crit: 'bloodlust', critMult: 'bloodlust', aspd: 'rage', move: 'dash', cdr: 'skills', cost: 'mp', mpRegen: 'mp', hpRegen: 'rest', leech: 'vulnerable',
  killHp: 'hp', killMp: 'mp', area: 'earthshatter', bossDmg: 'bossquest', stunDmg: 'stun', execute: 'target', stunDur: 'stun', buffDur: 'blessing',
  potion: 'hp', dashCd: 'tumble', dmgRed: 'safe', gold: 'coins', xp: 'book', find: 'quality',
};
const SMALL_NAME = {
  atk: 'Сила удара', atkPct: 'Мощь', basicDmg: 'Тяжёлая рука', skillDmg: 'Мастерство', hp: 'Здоровье', hpPct: 'Стойкость', mp: 'Мана', mpPct: 'Глубина духа',
  def: 'Броня', defPct: 'Закалка', crit: 'Точность', critMult: 'Жестокость', aspd: 'Быстрота', move: 'Лёгкий шаг', cdr: 'Сосредоточение', cost: 'Бережливость',
  mpRegen: 'Ток маны', hpRegen: 'Заживление', leech: 'Кровь', killHp: 'Хищник', killMp: 'Поглощение', area: 'Размах', bossDmg: 'Охотник', stunDmg: 'Добивающий',
  execute: 'Палач', stunDur: 'Сковывание', buffDur: 'Стойкий дух', potion: 'Травник', dashCd: 'Увёртливость', dmgRed: 'Защита', gold: 'Удача', xp: 'Учёность', find: 'Чутьё',
};

// ----- секторы и их содержимое --------------------------------------------------------
// Каждый сектор: три ветви от стартовой точки, на каждой ветви два «колеса» (кольцо малых узлов
// и заметный узел в центре), в конце средней ветви — ключевой узел. Между секторами — мосты
// и ключевые узлы на стыках.
const N = (name, stats, small, flavor) => ({ name, stats, small, flavor });
export const SECTORS = [
  { id: 'paladin', title: 'Вера', cls: 'Паладин', ang: -90, color: '#f1c75b', glow: [241, 199, 91],
    chain: [{ def: 3 }, { hp: 10 }],
    notables: [
      N('Священный щит', { defPct: 0.15, dmgRed: 0.04 }, { def: 4 }, 'Щит не тяжёл тому, кто верит.'),
      N('Неприступность', { dmgRed: 0.06, hpPct: 0.08 }, { defPct: 0.04 }),
      N('Свет исцеления', { hpRegen: 0.004, potion: 0.25 }, { hpRegen: 0.001 }),
      N('Праведный гнев', { stunDmg: 0.25, stunDur: 0.2 }, { stunDur: 0.06 }),
      N('Посвящение', { buffDur: 0.25, atkPct: 0.06 }, { buffDur: 0.06 }),
      N('Молот веры', { skillDmg: 0.14, bossDmg: 0.1 }, { skillDmg: 0.04 }),
    ],
    keystone: { id: 'iron', name: 'Железная воля', stats: { defPct: 0.4, dmgRed: 0.15, move: -0.15 }, flavor: 'Стена не бегает.' } },
  { id: 'mage', title: 'Разум', cls: 'Маг', ang: -30, color: '#6f9cff', glow: [111, 156, 255],
    chain: [{ mp: 10 }, { atk: 2 }],
    notables: [
      N('Глубокий колодец', { mpPct: 0.2, mpRegen: 1 }, { mp: 15 }),
      N('Поток маны', { cost: 0.15, mpRegen: 1.2 }, { mpRegen: 0.4 }),
      N('Ускоренная мысль', { cdr: 0.12, skillDmg: 0.05 }, { cdr: 0.03 }),
      N('Стихийное господство', { skillDmg: 0.18 }, { skillDmg: 0.04 }, 'Огонь слушает тех, кто не боится обжечься.'),
      N('Широкий жест', { area: 0.18 }, { area: 0.04 }),
      N('Прозрение', { crit: 0.05, critMult: 0.2 }, { crit: 0.01 }),
    ],
    keystone: { id: 'echo', name: 'Эхо силы', stats: { cdr: 0.35, cost: -0.4 }, flavor: 'Сила возвращается быстрее, но обходится дороже.' } },
  { id: 'druid', title: 'Природа', cls: 'Друид', ang: 30, color: '#4fcf96', glow: [79, 207, 150],
    chain: [{ hp: 8 }, { mp: 8 }],
    notables: [
      N('Живучесть рощи', { hpRegen: 0.005, hpPct: 0.06 }, { hpRegen: 0.001 }),
      N('Цепкие корни', { stunDur: 0.3, stunDmg: 0.15 }, { stunDur: 0.06 }),
      N('Дары леса', { killHp: 0.03, killMp: 0.03 }, { killHp: 0.006 }),
      N('Шипастая кора', { def: 10, dmgRed: 0.03 }, { def: 4 }),
      N('Цветение', { buffDur: 0.3, potion: 0.2 }, { buffDur: 0.06 }),
      N('Дикая сила', { atkPct: 0.08, area: 0.1 }, { atkPct: 0.03 }),
    ],
    keystone: { id: 'hunger', name: 'Вечный голод', stats: { leech: 0.03, noRegen: 1 }, flavor: 'Лес берёт своё у тех, кто в нём сражается.' } },
  { id: 'archer', title: 'Ловкость', cls: 'Лучник', ang: 90, color: '#9ad64f', glow: [154, 214, 79],
    chain: [{ atk: 2 }, { crit: 0.006 }],
    notables: [
      N('Меткий глаз', { crit: 0.06 }, { crit: 0.012 }),
      N('Смертельная точность', { critMult: 0.3 }, { critMult: 0.06 }),
      N('Быстрые руки', { aspd: 0.12 }, { aspd: 0.03 }),
      N('Охотник на чудовищ', { bossDmg: 0.2 }, { bossDmg: 0.05 }),
      N('Ловкие ноги', { move: 0.08, dashCd: 0.2 }, { move: 0.02 }),
      N('Добивание', { execute: 0.25, basicDmg: 0.08 }, { execute: 0.05 }),
    ],
    keystone: { id: 'steady', name: 'Верная рука', stats: { noCrit: 1, atkPct: 0.35 }, flavor: 'Не ищи слабое место. Бей так, чтобы оно появилось.' } },
  { id: 'strider', title: 'Странствие', cls: 'Путник', ang: 150, color: '#d39a5c', glow: [211, 154, 92],
    chain: [{ move: 0.015 }, { hp: 8 }],
    notables: [
      N('Удачливый', { gold: 0.25 }, { gold: 0.05 }),
      N('Жадный до знаний', { xp: 0.12 }, { xp: 0.03 }),
      N('Кладоискатель', { find: 0.3 }, { find: 0.06 }),
      N('Алхимик', { potion: 0.35 }, { potion: 0.08 }),
      N('Неутомимый', { move: 0.06, hpRegen: 0.002 }, { move: 0.02 }),
      N('Мародёр', { killHp: 0.02, gold: 0.1 }, { killHp: 0.005 }),
    ],
    keystone: { id: 'wanderer', name: 'Ветер странника', stats: { move: 0.2, dashCd: 0.5, hpPct: -0.15 }, flavor: 'Дорога лечит лучше любого зелья.' } },
  { id: 'berserker', title: 'Ярость', cls: 'Берсерк', ang: 210, color: '#e0563c', glow: [224, 86, 60],
    chain: [{ hp: 12 }, { atk: 2 }],
    notables: [
      N('Мясник', { atkPct: 0.1, basicDmg: 0.1 }, { atkPct: 0.03 }),
      N('Разрубатель', { area: 0.15, skillDmg: 0.1 }, { area: 0.04 }),
      N('Кровопийца', { leech: 0.02, hpPct: 0.05 }, { leech: 0.004 }, 'Каждая рана врага — глоток жизни.'),
      N('Боевой транс', { aspd: 0.1, atkPct: 0.06 }, { aspd: 0.03 }),
      N('Толстая шкура', { hpPct: 0.12, def: 6 }, { hp: 18 }),
      N('Палач', { execute: 0.3, critMult: 0.15 }, { execute: 0.06 }),
    ],
    keystone: { id: 'wrath', name: 'Гнев раненого', stats: { wrath: 1 }, flavor: 'Чем ближе смерть, тем тяжелее топор.' } },
];
// ключевые узлы на стыках секторов: между i и i+1
const BORDER_KEYS = [
  { id: 'mindshield', name: 'Разум над телом', stats: { mindShield: 0.3 }, flavor: 'Боль — лишь мысль. Мысли можно отдать.' },        // вера | разум
  { id: 'bloodmagic', name: 'Кровавая магия', stats: { bloodMagic: 1, hpPct: 0.1 }, flavor: 'Мана иссякает. Кровь — никогда.' },     // разум | природа
  { id: 'fleet', name: 'Лёгкость', stats: { move: 0.15, aspd: 0.15, defPct: -0.3 }, flavor: 'Кого не догнать, того не ранить.' },     // природа | ловкость
  { id: 'glass', name: 'Стеклянная пушка', stats: { atkPct: 0.4, hpPct: -0.25 }, flavor: 'Один выстрел. Его должно хватить.' },     // ловкость | странствие
  { id: 'frenzy', name: 'Неистовство', stats: { aspd: 0.3, defPct: -0.25 }, flavor: 'Защита — для тех, кто не успевает ударить.' },  // странствие | ярость
  { id: 'giant', name: 'Исполин', stats: { hpPct: 0.3, aspd: -0.15 }, flavor: 'Гора не торопится.' },                                    // ярость | вера
];
const HUB = [{ hp: 10, mp: 5 }, { atk: 2, mp: 6 }, { hp: 8, mp: 8 }, { atk: 2, crit: 0.005 }, { hp: 8, move: 0.01 }, { hp: 12, atk: 1 }];

// ----- построение -----------------------------------------------------------------------
export const TREE = (() => {
  const nodes = new Map(), edges = [];
  const add = (n) => { nodes.set(n.id, { adj: new Set(), ...n }); return n.id; };
  const link = (a, b, arc = null) => { if (a === b || nodes.get(a).adj.has(b)) return; nodes.get(a).adj.add(b); nodes.get(b).adj.add(a); edges.push({ a, b, arc }); };
  const pos = (id) => nodes.get(id);
  const smallNode = (id, p, stats, sector) => add({ id, x: p.x, y: p.y, kind: 'small', stats, sector, name: SMALL_NAME[Object.keys(stats)[0]] ?? 'Талант', icon: ICON[Object.keys(stats)[0]] ?? 'skills' });
  // n малых узлов на прямой между a и b
  const chain = (a, b, n, statsList, sector, tag) => {
    const A = pos(a), B = pos(b);
    let prev = a;
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), id = `${tag}${i}`;
      smallNode(id, { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t }, statsList[(i - 1) % statsList.length], sector);
      link(prev, id); prev = id;
    }
    link(prev, b);
  };
  // колесо: шесть малых узлов по кругу, заметный узел в центре соединён с дальним узлом кольца
  const WR = 70;
  const wheel = (tag, c, toward, sector, def) => {
    const f0 = Math.atan2(toward.y - c.y, toward.x - c.x), ring = [];
    for (let k = 0; k < 6; k++) ring.push(smallNode(`${tag}r${k}`, P2(WR, f0 + k * Math.PI / 3), def.small, sector));
    for (const id of ring) { const n = pos(id); n.x += c.x; n.y += c.y; }
    for (let k = 0; k < 6; k++) link(ring[k], ring[(k + 1) % 6], { cx: c.x, cy: c.y, r: WR });      // замкнутое кольцо: к центру можно идти по любой стороне
    const nid = add({ id: `${tag}n`, x: c.x, y: c.y, kind: 'notable', stats: def.stats, sector, name: def.name, flavor: def.flavor, icon: ICON[Object.keys(def.stats)[0]] ?? 'skills' });
    link(ring[3], nid);
    return { c, ring, entry: ring[0], exit: ring[3], notable: nid };
  };
  const nearestSlot = (w, p) => {
    let best = null, bd = Infinity;
    for (const k of [1, 2, 4, 5]) { const n = pos(w.ring[k]); const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = w.ring[k]; } }
    return best;
  };

  add({ id: 'heart', x: 0, y: 0, kind: 'heart', stats: {}, name: 'Сердце острова', icon: 'city', sector: null });
  const R = { hub: 150, start: 350, inner: 610, outer: 900, key: 1150, border: 1080 }, SPREAD = 19 * D2R;
  const built = [];
  SECTORS.forEach((S, i) => {
    const a = S.ang * D2R;
    const hub = add({ ...P2(R.hub, a), id: `hub${i}`, kind: 'small', stats: HUB[i], sector: S.id, name: 'Тропа к сердцу', icon: ICON[Object.keys(HUB[i])[0]] });
    const start = add({ ...P2(R.start, a), id: `start_${S.id}`, kind: 'start', stats: S.id === 'strider' ? { hp: 15, move: 0.02 } : { hp: 15, atk: 2 },
      sector: S.id, cls: S.id === 'strider' ? null : S.id, name: S.id === 'strider' ? 'Путевой камень' : `Знак: ${S.cls}`, icon: S.id === 'strider' ? 'map' : `portrait-${S.id}` });
    chain(hub, start, 2, S.chain, S.id, `${S.id}_hc`);
    const inner = {}, outer = {};
    for (const b of [-1, 0, 1]) {
      const ab = a + b * SPREAD, idx = (b + 1) * 2;
      inner[b] = wheel(`${S.id}_i${b}`, P2(R.inner, ab), pos(start), S.id, S.notables[idx]);
      chain(start, inner[b].entry, 2, S.chain, S.id, `${S.id}_s${b}_`);
      outer[b] = wheel(`${S.id}_o${b}`, P2(R.outer, ab), inner[b].c, S.id, S.notables[idx + 1]);
      chain(inner[b].exit, outer[b].entry, 2, S.chain, S.id, `${S.id}_m${b}_`);
    }
    // поперечные связи внутри сектора: чужой класс обходит стартовый знак по ним
    for (const [l, r] of [[-1, 0], [0, 1]]) {
      link(nearestSlot(inner[l], inner[r].c), nearestSlot(inner[r], inner[l].c));
      chain(nearestSlot(outer[l], outer[r].c), nearestSlot(outer[r], outer[l].c), 1, S.chain, S.id, `${S.id}_x${l}${r}_`);
    }
    const k = S.keystone;
    const kid = add({ ...P2(R.key, a), id: `key_${k.id}`, kind: 'keystone', stats: k.stats, sector: S.id, name: k.name, flavor: k.flavor, icon: 'brand' });
    chain(outer[0].exit, kid, 2, S.chain, S.id, `${S.id}_k_`);
    built.push({ S, a, hub, start, inner, outer });
  });
  // кольцо у сердца и мосты между секторами
  built.forEach((B, i) => {
    const C = built[(i + 1) % built.length];
    link(B.hub, C.hub, { cx: 0, cy: 0, r: R.hub });
    link('heart', B.hub);
    const mid = B.a + 30 * D2R, bk = BORDER_KEYS[i];
    const kid = add({ ...P2(R.border, mid), id: `key_${bk.id}`, kind: 'keystone', stats: bk.stats, sector: null, name: bk.name, flavor: bk.flavor, icon: 'brand', between: [B.S.id, C.S.id] });
    chain(nearestSlot(B.outer[1], pos(kid)), kid, 1, B.S.chain, B.S.id, `${B.S.id}_bk_${bk.id}_`);
    chain(nearestSlot(C.outer[-1], pos(kid)), kid, 1, C.S.chain, C.S.id, `${C.S.id}_bk_${bk.id}_`);
    const a1 = nearestSlot(B.inner[1], C.inner[-1].c), a2 = nearestSlot(C.inner[-1], B.inner[1].c);
    chain(a1, a2, 1, [{ ...B.S.chain[0], ...C.S.chain[0] }], null, `${B.S.id}_${C.S.id}_br`);
  });
  return { nodes, edges, R };
})();

// ----- очки и бонусы ------------------------------------------------------------------------
export const startOf = (clsId) => `start_${clsId}`;
export function talentPointsTotal(P) {
  const lv = Math.max(0, (P.level || 1) - 1) * 2;
  const bosses = Object.keys(P.bossKills || {}).length;
  let trials = 0;
  for (const m of Object.values(P.trials || {})) trials += Object.keys(m?.won || {}).length;
  return { total: lv + bosses + trials, lv, bosses, trials };
}
export function allocated(P) {
  P.talents ??= { alloc: [] };
  const set = new Set(P.talents.alloc.filter((id) => TREE.nodes.has(id)));
  set.add(startOf(P.clsId));
  return set;
}
export const spentPoints = (P) => allocated(P).size - 1;
// Сумма бонусов взятых узлов. Стартовый узел своего класса даётся бесплатно.
export function talentMods(P) {
  const out = {};
  for (const id of allocated(P)) {
    const n = TREE.nodes.get(id);
    for (const [k, v] of Object.entries(n.stats || {})) out[k] = (out[k] || 0) + v;
  }
  for (const k in out) if (typeof out[k] === 'number') out[k] = Math.round(out[k] * 10000) / 10000;
  return out;
}
// кратчайший путь от взятых узлов до цели по невзятым; null, если путь невозможен
export function pathTo(P, target) {
  const have = allocated(P);
  if (have.has(target)) return [];
  const prev = new Map(), q = [];
  for (const id of have) { prev.set(id, null); q.push(id); }
  while (q.length) {
    const id = q.shift();
    if (id === target) break;
    for (const nb of TREE.nodes.get(id).adj) {
      if (prev.has(nb) || nb === 'heart') continue;
      const n = TREE.nodes.get(nb);
      if (n.kind === 'start' && n.cls && n.cls !== P.clsId) continue;        // чужие стартовые знаки не берутся
      prev.set(nb, id); q.push(nb);
    }
  }
  if (!prev.has(target)) return null;
  const path = [];
  for (let id = target; id && !have.has(id); id = prev.get(id)) path.unshift(id);
  return path;
}
// можно ли вернуть узел: остальные взятые должны остаться связаны со стартом
export function canRefund(P, id) {
  const have = allocated(P);
  if (!have.has(id) || id === startOf(P.clsId)) return false;
  have.delete(id);
  const seen = new Set([startOf(P.clsId)]), q = [startOf(P.clsId)];
  while (q.length) { const c = q.shift(); for (const nb of TREE.nodes.get(c).adj) if (have.has(nb) && !seen.has(nb)) { seen.add(nb); q.push(nb); } }
  return seen.size === have.size;
}
export const refundCost = (P) => (P.level <= 3 ? 0 : 12 * P.level);
export const resetCost = (P) => (P.level <= 3 ? 0 : 40 * P.level + 10 * spentPoints(P));
// цена умения с учётом древа и чем она платится
export const skillCost = (P, s) => Math.round((s.mp || 0) * Math.max(0.2, 1 - (P.stats?.T?.cost || 0)));
export const paysHp = (P) => !!P.stats?.T?.bloodMagic;
// умение с поправками древа: площадь и длительность усилений
export function scaleSkill(P, s) {
  const T = P.stats?.T ?? {}, a = 1 + (T.area || 0), d = 1 + (T.buffDur || 0);
  if (a === 1 && d === 1) return s;
  const o = { ...s };
  if (o.radius) o.radius *= a;
  if (o.range && o.type === 'cone') o.range *= a;
  if (o.width) o.width *= Math.sqrt(a);
  if (o.time) o.time *= d;
  return o;
}
export const statLines = (stats) => Object.entries(stats || {}).map(([k, v]) => (STAT_TEXT[k] ? STAT_TEXT[k](v) : `${k}: ${v}`));

// ============================================================================
//  Интерфейс: окно с холстом, перемещение и масштаб, подсказки, поиск
// ============================================================================
export function initTalents(W) {
  const { P, ui, sfx } = W;
  P.talents ??= { alloc: [] };
  const sec = Object.fromEntries(SECTORS.map((s) => [s.id, s]));
  const $ = (id) => document.getElementById(id);

  // ----- разметка окна ---------------------------------------------------------------------
  const win = document.createElement('section');
  win.id = 'talentwin'; win.className = 'talentwin hidden'; win.setAttribute('aria-label', 'Древо талантов');
  win.innerHTML = `
    <canvas id="tal-canvas"></canvas>
    <header class="tal-top">
      <div class="tal-title"><b>Древо талантов</b><span>${P.cls.name} · начало в секторе «${sec[P.clsId]?.title ?? ''}»</span></div>
      <div class="tal-points"><em id="tal-free">0</em><span>свободных очков</span><small id="tal-src"></small></div>
      <label class="tal-search"><input id="tal-find" type="search" placeholder="Найти: крит, мана, ключевой…" autocomplete="off"></label>
      <div class="tal-btns">
        <button type="button" id="tal-home" title="Показать начало">К началу</button>
        <button type="button" id="tal-reset">Сбросить всё</button>
        <button type="button" class="tal-x" id="tal-close" aria-label="Закрыть">${art('close', 'flat')}</button>
      </div>
    </header>
    <aside class="tal-sum" id="tal-sum"></aside>
    <footer class="tal-help">ЛКМ — взять узел вместе с путём · ПКМ — вернуть очко · колесо — масштаб · перетаскивание — обзор · T или Esc — закрыть</footer>
    <div class="tal-tip hidden" id="tal-tip"></div>`;
  ($('game') ?? document.body).appendChild(win);
  const cv = $('tal-canvas'), ctx = cv.getContext('2d'), tip = $('tal-tip');

  // ----- кнопка у рюкзака и строка в меню ----------------------------------------------------
  const btn = document.createElement('button');
  btn.type = 'button'; btn.id = 'btn-talents'; btn.className = 'ibtn'; btn.title = 'Древо талантов (T)'; btn.setAttribute('aria-label', 'Древо талантов, клавиша T');
  btn.innerHTML = `${art('skills')}<kbd>T</kbd><i class="tal-count"></i>`;
  btn.addEventListener('click', () => ui.toggleWin('talents'));
  const corner = $('corner');
  corner?.insertBefore(btn, $('btn-bag') ?? null);
  const menu = $('menu');
  let mbtn = null;
  if (menu) {
    mbtn = document.createElement('button'); mbtn.type = 'button';
    mbtn.innerHTML = `${art('skills', 'flat')}Древо талантов <kbd>T</kbd><i class="tal-count"></i>`;
    mbtn.addEventListener('click', () => { menu.classList.add('hidden'); ui.toggleWin('talents'); });
    const after = menu.querySelector('[data-win="skills"]');
    menu.insertBefore(mbtn, after ? after.nextSibling : menu.firstChild);
  }

  // ----- вид ---------------------------------------------------------------------------------
  const view = { x: 0, y: 0, z: 0.55, tx: 0, ty: 0, tz: 0.55 };
  let hover = null, preview = [], query = '', dragging = null, raf = 0, t0 = performance.now(), flashes = [];
  const free = () => talentPointsTotal(P).total - spentPoints(P);
  const home = (instant) => { const s = TREE.nodes.get(startOf(P.clsId)); view.tx = s.x * 0.55; view.ty = s.y * 0.55; view.tz = 0.7; if (instant) Object.assign(view, { x: view.tx, y: view.ty, z: view.tz }); };
  home(true);

  // готовые значки: яркий и приглушённый, чтобы не гонять фильтры каждый кадр
  const iconCache = new Map();
  function iconPair(key) {
    if (iconCache.has(key)) return iconCache.get(key);
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = 96; return c; };
    const lit = mk(), dim = mk();
    if (!paintIcon(lit.getContext('2d'), key, 48, 48, 96)) return null;
    const d = dim.getContext('2d'); d.filter = 'grayscale(1) brightness(0.55) contrast(1.1)'; d.drawImage(lit, 0, 0);
    const pair = { lit, dim }; iconCache.set(key, pair); return pair;
  }

  // звёзды фона — один раз
  const stars = [];
  { let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 420; i++) stars.push({ x: (rnd() - 0.5) * 3200, y: (rnd() - 0.5) * 3200, r: rnd() * 1.6 + 0.3, a: rnd() * 0.6 + 0.15, p: rnd() * 6 }); }

  const SIZE = { small: 15, notable: 26, keystone: 36, start: 50, heart: 22 };
  const toScreen = (x, y) => [(x - view.x) * view.z + cv.width / 2 / dpr, (y - view.y) * view.z + cv.height / 2 / dpr];
  const toWorld = (sx, sy) => [(sx - cv.width / 2 / dpr) / view.z + view.x, (sy - cv.height / 2 / dpr) / view.z + view.y];
  let dpr = 1;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = win.getBoundingClientRect();
    cv.width = Math.max(2, r.width * dpr); cv.height = Math.max(2, r.height * dpr);
    cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
  }
  window.addEventListener('resize', () => { if (isOpen()) resize(); });

  const isOpen = () => ui.isOpen('talents');
  const matches = (n) => {
    if (!query) return false;
    const q = query.toLowerCase();
    if ((n.name || '').toLowerCase().includes(q)) return true;
    if (q.startsWith('ключ') && n.kind === 'keystone') return true;
    if (q.startsWith('замет') && n.kind === 'notable') return true;
    return statLines(n.stats).some((l) => l.toLowerCase().includes(q));
  };

  // ----- отрисовка ---------------------------------------------------------------------------
  function draw(now) {
    const t = (now - t0) / 1000;
    view.x += (view.tx - view.x) * 0.2; view.y += (view.ty - view.y) * 0.2; view.z += (view.tz - view.z) * 0.2;
    const w = cv.width / dpr, h = cv.height / dpr, z = view.z;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // фон: ночное небо и мягкие пятна цвета секторов
    const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.8);
    bg.addColorStop(0, '#16121d'); bg.addColorStop(0.6, '#0c0a11'); bg.addColorStop(1, '#050408');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    for (const s of stars) {
      const [sx, sy] = toScreen(s.x * 1.0 + view.x * 0.35, s.y + view.y * 0.35);       // звёзды двигаются медленнее — глубина
      if (sx < -4 || sy < -4 || sx > w + 4 || sy > h + 4) continue;
      ctx.globalAlpha = s.a * (0.7 + 0.3 * Math.sin(t * 1.3 + s.p));
      ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.arc(sx, sy, s.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const S of SECTORS) {
      const c = P2(760, S.ang * D2R), [sx, sy] = toScreen(c.x, c.y), r = 760 * z;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, `rgba(${S.glow.join(',')},0.11)`); g.addColorStop(1, `rgba(${S.glow.join(',')},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill();
    }
    // узор у сердца и внешнее кольцо
    {
      const [cx, cy] = toScreen(0, 0);
      ctx.strokeStyle = 'rgba(201,164,92,0.22)'; ctx.lineWidth = 1;
      for (const r of [95, 230, 1290]) { ctx.beginPath(); ctx.arc(cx, cy, r * z, 0, 7); ctx.stroke(); }
      ctx.setLineDash([2, 8]); ctx.beginPath(); ctx.arc(cx, cy, 250 * z, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12 + t * 0.02; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 230 * z, cy + Math.sin(a) * 230 * z); ctx.lineTo(cx + Math.cos(a) * 250 * z, cy + Math.sin(a) * 250 * z); ctx.stroke(); }
    }
    // названия секторов по дуге снаружи
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const S of SECTORS) {
      const a = S.ang * D2R, R0 = 1340, txt = S.title.toUpperCase().split('').join(' ');
      ctx.font = `${Math.max(10, 44 * z)}px Forum, serif`;
      ctx.fillStyle = S.color; ctx.globalAlpha = 0.5;
      const span = (txt.length * 26) / R0, flip = Math.sin(a) > 0.2;          // внизу буквы идут в обратную сторону, чтобы читаться слева направо
      for (let i = 0; i < txt.length; i++) {
        const k = (i + 0.5) * span / txt.length, ai = flip ? a + span / 2 - k : a - span / 2 + k, p = P2(R0, ai), [sx, sy] = toScreen(p.x, p.y);
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(ai + Math.PI / 2 + (flip ? Math.PI : 0)); ctx.fillText(txt[i], 0, 0); ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    const have = allocated(P), prevSet = new Set(preview), canTake = new Set();
    for (const id of have) for (const nb of TREE.nodes.get(id).adj) if (!have.has(nb)) canTake.add(nb);
    const affordable = preview.length && preview.length <= free();
    // связи
    const edgePath = (e) => {
      const A = TREE.nodes.get(e.a), B = TREE.nodes.get(e.b);
      ctx.beginPath();
      if (e.arc) {
        const [cx, cy] = toScreen(e.arc.cx, e.arc.cy);
        let a1 = Math.atan2(A.y - e.arc.cy, A.x - e.arc.cx), a2 = Math.atan2(B.y - e.arc.cy, B.x - e.arc.cx);
        let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        ctx.arc(cx, cy, e.arc.r * z, a1, a1 + d, d < 0);
      } else { const [ax, ay] = toScreen(A.x, A.y), [bx, by] = toScreen(B.x, B.y); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); }
    };
    ctx.lineCap = 'round';
    for (const e of TREE.edges) {
      if (e.a === 'heart' || e.b === 'heart') continue;
      const on = have.has(e.a) && have.has(e.b);
      const pv = (prevSet.has(e.a) || have.has(e.a)) && (prevSet.has(e.b) || have.has(e.b)) && (prevSet.has(e.a) || prevSet.has(e.b));
      if (on) continue;
      edgePath(e);
      ctx.strokeStyle = pv ? (affordable ? 'rgba(150,220,255,0.9)' : 'rgba(255,120,100,0.75)') : 'rgba(110,88,58,0.6)';
      ctx.lineWidth = Math.max(1.5, (pv ? 6 : 5) * z);
      ctx.stroke();
      if (!pv) { ctx.strokeStyle = 'rgba(20,14,8,0.8)'; ctx.lineWidth = Math.max(0.6, 2 * z); ctx.stroke(); }
    }
    // взятые связи: светятся, по ним бежит свет
    ctx.save();
    ctx.shadowColor = 'rgba(255,200,90,0.85)'; ctx.shadowBlur = 14 * Math.min(1.4, z + 0.3);
    for (const e of TREE.edges) {
      if (!(have.has(e.a) && have.has(e.b))) continue;
      edgePath(e);
      ctx.strokeStyle = '#d9a446'; ctx.lineWidth = Math.max(2.2, 7 * z); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.setLineDash([10 * z + 2, 26 * z + 6]); ctx.lineDashOffset = -t * 60 * z;
    for (const e of TREE.edges) {
      if (!(have.has(e.a) && have.has(e.b))) continue;
      edgePath(e); ctx.strokeStyle = 'rgba(255,246,210,0.85)'; ctx.lineWidth = Math.max(1, 2.4 * z); ctx.stroke();
    }
    ctx.restore();

    // узлы
    const labels = [];
    for (const n of TREE.nodes.values()) {
      const [sx, sy] = toScreen(n.x, n.y), r = SIZE[n.kind] * z;
      if (sx < -80 || sy < -80 || sx > w + 80 || sy > h + 80) continue;
      const on = have.has(n.id), pv = prevSet.has(n.id), avail = canTake.has(n.id), color = n.sector ? sec[n.sector].color : '#f0d8a0';
      const foreign = n.kind === 'start' && n.cls && n.cls !== P.clsId;
      if (n.kind === 'heart') {
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 0.15);
        ctx.strokeStyle = 'rgba(240,216,160,0.55)'; ctx.lineWidth = Math.max(1, 2 * z);
        for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, -r * 2.4); ctx.lineTo(r * 0.6, 0); ctx.lineTo(0, r * 2.4); ctx.lineTo(-r * 0.6, 0); ctx.closePath(); ctx.stroke(); }
        ctx.restore();
        continue;
      }
      // свечение
      if (on || pv || (matches(n))) {
        const g = ctx.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * 2.4);
        const glowC = pv ? '140,210,255' : matches(n) && !on ? '255,255,255' : '255,196,90';
        g.addColorStop(0, `rgba(${glowC},${on ? 0.45 + 0.1 * Math.sin(t * 2 + n.x) : 0.5})`); g.addColorStop(1, `rgba(${glowC},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r * 2.4, 0, 7); ctx.fill();
      }
      // рамки по видам
      ctx.save(); ctx.translate(sx, sy);
      if (n.kind === 'keystone') {
        ctx.rotate(t * (on ? 0.25 : 0.06));
        ctx.beginPath();
        for (let i = 0; i < 24; i++) { const rr = i % 2 ? r * 1.0 : r * 1.28, a = i * Math.PI / 12; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        ctx.closePath();
        ctx.fillStyle = on ? '#6a4818' : '#2a2016'; ctx.fill();
        ctx.lineWidth = Math.max(1, 2.5 * z); ctx.strokeStyle = on ? '#ffe0a0' : avail ? '#c9a45c' : '#7a6240'; ctx.stroke();
        ctx.rotate(-t * (on ? 0.25 : 0.06));
      }
      if (n.kind === 'start') {
        ctx.beginPath(); ctx.arc(0, 0, r * 1.18, 0, 7); ctx.fillStyle = foreign ? '#1b1712' : '#2c2014'; ctx.fill();
        ctx.lineWidth = Math.max(1.5, 5 * z); ctx.strokeStyle = foreign ? '#5c4a32' : color; ctx.stroke();
        ctx.setLineDash([3 * z + 1, 7 * z + 2]); ctx.lineWidth = Math.max(1, 2 * z); ctx.strokeStyle = 'rgba(255,230,170,0.5)';
        ctx.beginPath(); ctx.arc(0, 0, r * 1.36, t * 0.2, t * 0.2 + 7); ctx.stroke(); ctx.setLineDash([]);
      }
      // основа
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 7);
      const base = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r);
      base.addColorStop(0, on ? '#5a4220' : '#2d2419'); base.addColorStop(1, on ? '#21160a' : '#120d08');
      ctx.fillStyle = base; ctx.fill();
      // значок
      const ic = iconPair(n.icon);
      if (ic) { const s = r * (n.kind === 'small' ? 1.25 : 1.5); ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, 7); ctx.clip(); ctx.globalAlpha = on || pv ? 1 : avail ? 0.85 : 0.7; ctx.drawImage(on || pv || avail ? ic.lit : ic.dim, -s / 2, -s / 2, s, s); ctx.restore(); }
      // оправа
      const rim = on ? '#ffd77a' : pv ? '#9fdcff' : avail ? '#c9a45c' : foreign ? '#4c3e2c' : '#6e5a3a';
      ctx.lineWidth = Math.max(1.2, (n.kind === 'small' ? 3 : 4.5) * z); ctx.strokeStyle = rim;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
      if (n.kind === 'notable') {
        ctx.lineWidth = Math.max(1, 2 * z); ctx.strokeStyle = on ? '#fff0c4' : 'rgba(201,164,92,0.7)';
        ctx.beginPath(); ctx.arc(0, 0, r * 1.2, 0, 7); ctx.stroke();
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2, Math.max(1, 2.6 * z), 0, 7); ctx.fillStyle = on ? '#ffe7a8' : '#8a6c40'; ctx.fill(); }
      }
      if (avail && !on && !pv && n.kind !== 'start') {             // соседний узел мягко мерцает
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 3 + n.y * 0.01); ctx.lineWidth = Math.max(1, 2 * z); ctx.strokeStyle = '#ffe2a0';
        ctx.beginPath(); ctx.arc(0, 0, r * 1.15, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      }
      if (matches(n)) { ctx.lineWidth = Math.max(1.5, 3 * z); ctx.strokeStyle = '#ffffff'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(0, 0, r * 1.55, t, t + 7); ctx.stroke(); ctx.setLineDash([]); }
      if (hover === n.id) { ctx.lineWidth = Math.max(1.5, 3 * z); ctx.strokeStyle = '#fff6dc'; ctx.beginPath(); ctx.arc(0, 0, r * 1.08, 0, 7); ctx.stroke(); }
      ctx.restore();
      if ((n.kind === 'notable' && z > 0.62) || n.kind === 'keystone' || n.kind === 'start') labels.push([n, sx, sy + r * (n.kind === 'small' ? 1.6 : 1.45) + 10]);
    }
    // подписи
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const [n, x, y] of labels) {
      const big = n.kind !== 'notable';
      ctx.font = `${big ? 600 : 500} ${Math.max(10, Math.min(17, (big ? 17 : 14) * Math.sqrt(z * 1.4)))}px "Sofia Sans Semi Condensed", sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,4,2,0.9)'; ctx.strokeText(n.name, x, y);
      ctx.fillStyle = n.kind === 'keystone' ? '#ffcf7a' : n.kind === 'start' ? (n.sector ? sec[n.sector].color : '#e8d8b0') : have.has(n.id) ? '#ffe7b0' : '#cdbb98';
      ctx.fillText(n.name, x, y);
    }
    // вспышки при взятии
    flashes = flashes.filter((f) => now - f.t < 700);
    for (const f of flashes) {
      const k = (now - f.t) / 700, n = TREE.nodes.get(f.id), [sx, sy] = toScreen(n.x, n.y), r = SIZE[n.kind] * z;
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffe6a0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(sx, sy, r * (1.1 + k * 2.2), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    raf = isOpen() ? requestAnimationFrame(draw) : 0;
  }

  // ----- подсказка ---------------------------------------------------------------------------
  const KIND = { small: 'Талант', notable: 'Заметный талант', keystone: 'Ключевой талант', start: 'Стартовый знак', heart: '' };
  function showTip(n, mx, my) {
    if (!n || n.kind === 'heart') { tip.classList.add('hidden'); return; }
    const have = allocated(P), on = have.has(n.id), foreign = n.kind === 'start' && n.cls && n.cls !== P.clsId;
    let foot = '';
    if (n.id === startOf(P.clsId)) foot = '<p class="ok">Начало вашего пути: взято сразу.</p>';
    else if (foreign) foot = `<p class="bad">Стартовый знак класса «${sec[n.cls].cls}». Взять нельзя.</p>`;
    else if (on) {
      const c = refundCost(P);
      foot = canRefund(P, n.id) ? `<p>ПКМ — вернуть очко${c ? ` за <b>${c}</b> монет` : ' бесплатно (до 4 уровня)'}</p>` : '<p class="bad">Вернуть нельзя: через этот узел идёт путь к другим.</p>';
    } else if (preview.length) {
      const f = free();
      foot = preview.length <= f ? `<p class="ok">ЛКМ — взять: путь ${preview.length} ${plural(preview.length)} (свободно ${f})</p>` : `<p class="bad">Нужно ${preview.length} ${plural(preview.length)}, свободно ${f}</p>`;
    } else foot = '<p class="bad">Путь к узлу закрыт.</p>';
    const kindLabel = n.kind === 'keystone' && n.between ? 'Ключевой талант на стыке' : KIND[n.kind];
    tip.innerHTML = `<h4 class="k-${n.kind}">${n.name}</h4><small>${kindLabel}${n.sector ? ` · ${sec[n.sector].title}` : ''}</small>
      <ul>${statLines(n.stats).map((l) => `<li>${l}</li>`).join('')}</ul>${n.flavor ? `<p class="flavor">${n.flavor}</p>` : ''}${foot}`;
    tip.classList.remove('hidden');
    const r = win.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.min(r.width - tw - 8, mx + 18) + 'px';
    tip.style.top = Math.min(r.height - th - 8, Math.max(8, my - th / 2)) + 'px';
  }
  const plural = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'очко' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'очка' : 'очков');

  function pick(mx, my) {
    const [wx, wy] = toWorld(mx, my);
    let best = null, bd = Infinity;
    for (const n of TREE.nodes.values()) {
      const d = Math.hypot(n.x - wx, n.y - wy), lim = SIZE[n.kind] * (n.kind === 'small' ? 1.3 : 1.15) + 4 / view.z;
      if (d < lim && d < bd) { bd = d; best = n; }
    }
    return best;
  }

  // ----- взять и вернуть ---------------------------------------------------------------------
  function allocatePath(path) {
    if (!path?.length) return;
    if (path.length > free()) { sfx.play('error') || sfx.play('click'); ui.log(`<span class="bad">Не хватает очков талантов: нужно ${path.length}, свободно ${free()}.</span>`); return; }
    P.talents.alloc.push(...path);
    for (const id of path) flashes.push({ id, t: performance.now() });
    const last = TREE.nodes.get(path[path.length - 1]);
    if (last.kind === 'keystone') ui.banner?.(last.name);
    sfx.play('talent');
    changed();
  }
  function refund(id) {
    if (!canRefund(P, id)) { sfx.play('click'); return; }
    const c = refundCost(P);
    if (c && P.coins < c) { ui.log(`<span class="bad">Чтобы вернуть очко, нужно ${c} монет.</span>`); return; }
    P.coins -= c;
    P.talents.alloc = P.talents.alloc.filter((x) => x !== id);
    sfx.play('coin');
    changed();
  }
  function resetAll() {
    const c = resetCost(P);
    if (!spentPoints(P)) return;
    if (c && P.coins < c) { ui.log(`<span class="bad">Сброс древа стоит ${c} монет.</span>`); return; }
    const b = $('tal-reset');
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = c ? `Точно? −${c} монет` : 'Точно сбросить?'; setTimeout(() => { delete b.dataset.armed; renderHud(); }, 3000); return; }
    P.coins -= c; P.talents.alloc = []; delete b.dataset.armed;
    sfx.play('coin'); ui.log('Древо талантов сброшено: очки вернулись.');
    changed();
  }
  function changed() {
    preview = hover ? pathTo(P, hover) ?? [] : [];
    W.recalc(); W.save(); renderHud(); ui.refresh?.();
    if (hover) { const n = TREE.nodes.get(hover); showTip(n, lastMouse[0], lastMouse[1]); }
  }

  // ----- верхняя полоса, итог, значок у кнопки -----------------------------------------------
  function renderHud() {
    const tot = talentPointsTotal(P), f = tot.total - spentPoints(P);
    $('tal-free').textContent = f;
    $('tal-src').textContent = `всего ${tot.total}: за уровни ${tot.lv}, за боссов ${tot.bosses}, за испытания ${tot.trials}`;
    const rb = $('tal-reset'); if (!rb.dataset.armed) { const c = resetCost(P); rb.textContent = c ? `Сбросить всё (${c})` : 'Сбросить всё'; rb.disabled = !spentPoints(P); }
    const m = talentMods(P), lines = [];
    const order = Object.keys(STAT_TEXT);
    for (const k of order) if (m[k]) lines.push(STAT_TEXT[k](m[k]));
    $('tal-sum').innerHTML = `<h5>Итог древа</h5>${lines.length ? `<ul>${lines.map((l) => `<li>${l}</li>`).join('')}</ul>` : '<p>Пока ничего не взято. Начните от своего знака.</p>'}<p class="tal-n">Взято узлов: ${spentPoints(P)}</p>`;
    badge();
  }
  function badge() {
    const f = free();
    for (const el of [btn, mbtn]) { if (!el) continue; const c = el.querySelector('.tal-count'); if (c) c.textContent = f > 0 ? f : ''; el.classList.toggle('has-points', f > 0); }
  }

  // ----- мышь и касания ----------------------------------------------------------------------
  let lastMouse = [0, 0], downAt = null;
  cv.addEventListener('pointerdown', (ev) => { cv.setPointerCapture(ev.pointerId); dragging = { x: ev.clientX, y: ev.clientY, vx: view.tx, vy: view.ty, moved: false }; downAt = [ev.clientX, ev.clientY]; });
  cv.addEventListener('pointermove', (ev) => {
    const r = cv.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
    lastMouse = [mx, my];
    if (dragging && (ev.buttons & 1)) {
      const dx = ev.clientX - dragging.x, dy = ev.clientY - dragging.y;
      if (Math.hypot(dx, dy) > 4) dragging.moved = true;
      if (dragging.moved) { view.tx = dragging.vx - dx / view.z; view.ty = dragging.vy - dy / view.z; view.x = view.tx; view.y = view.ty; tip.classList.add('hidden'); cv.style.cursor = 'grabbing'; return; }
    }
    const n = pick(mx, my);
    const id = n && n.kind !== 'heart' ? n.id : null;
    if (id !== hover) { hover = id; preview = id ? pathTo(P, id) ?? [] : []; }
    cv.style.cursor = id ? 'pointer' : 'grab';
    showTip(n, mx, my);
  });
  cv.addEventListener('pointerup', (ev) => {
    const wasDrag = dragging?.moved; dragging = null; cv.style.cursor = hover ? 'pointer' : 'grab';
    if (wasDrag || ev.button !== 0) return;
    if (!hover) return;
    const have = allocated(P);
    if (have.has(hover)) return;
    allocatePath(pathTo(P, hover));
  });
  cv.addEventListener('pointerleave', () => { hover = null; preview = []; tip.classList.add('hidden'); });
  cv.addEventListener('contextmenu', (ev) => { ev.preventDefault(); if (hover) refund(hover); });
  cv.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const r = cv.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
    const [wx, wy] = toWorld(mx, my), nz = Math.max(0.22, Math.min(1.8, view.tz * Math.exp(-ev.deltaY * 0.0015)));
    // точка под курсором остаётся на месте
    view.tz = nz; view.z = nz;
    view.tx = wx - (mx - cv.width / 2 / dpr) / nz; view.ty = wy - (my - cv.height / 2 / dpr) / nz; view.x = view.tx; view.y = view.ty;
  }, { passive: false });
  // щипок на сенсорном экране
  const touches = new Map(); let pinch = null;
  cv.addEventListener('touchstart', (ev) => { for (const t of ev.changedTouches) touches.set(t.identifier, [t.clientX, t.clientY]); if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: view.tz }; } }, { passive: true });
  cv.addEventListener('touchmove', (ev) => { for (const t of ev.changedTouches) touches.set(t.identifier, [t.clientX, t.clientY]); if (pinch && touches.size === 2) { const [a, b] = [...touches.values()]; view.tz = view.z = Math.max(0.22, Math.min(1.8, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d)); } }, { passive: true });
  cv.addEventListener('touchend', (ev) => { for (const t of ev.changedTouches) touches.delete(t.identifier); if (touches.size < 2) pinch = null; }, { passive: true });

  $('tal-find').addEventListener('input', (ev) => { query = ev.target.value.trim(); });
  $('tal-find').addEventListener('keydown', (ev) => {
    ev.stopPropagation();                                     // буквы в поиске не должны управлять героем
    if (ev.key === 'Enter') { const hit = [...TREE.nodes.values()].find((n) => matches(n)); if (hit) { view.tx = hit.x; view.ty = hit.y; view.tz = Math.max(view.tz, 0.8); } }
    if (ev.key === 'Escape') { ev.target.blur(); }
  });
  $('tal-home').addEventListener('click', () => home(false));
  $('tal-reset').addEventListener('click', resetAll);
  $('tal-close').addEventListener('click', () => ui.closeWin('talents'));

  // ----- открытие и закрытие ------------------------------------------------------------------
  const api = {
    render() { if (!raf) { resize(); renderHud(); raf = requestAnimationFrame(draw); } else renderHud(); },
    onClose() { if (raf) cancelAnimationFrame(raf); raf = 0; tip.classList.add('hidden'); hover = null; preview = []; },
    free, total: () => talentPointsTotal(P).total, spent: () => spentPoints(P), mods: () => talentMods(P),
    allocate: (id) => allocatePath(pathTo(P, id)), refund, reset: () => { P.talents.alloc = []; changed(); },
    pathTo: (id) => pathTo(P, id), canRefund: (id) => canRefund(P, id), tree: TREE, view, badge,
  };
  W.talents = api;
  if (ui.g) ui.g.talents = api;
  // новый уровень, победа над боссом или в испытании — проверяем значок раз в пару секунд
  let lastTotal = talentPointsTotal(P).total;
  setInterval(() => {
    const t = talentPointsTotal(P).total;
    if (t > lastTotal) { ui.log(`<span class="good">Новые очки талантов: +${t - lastTotal}.</span> Откройте древо клавишей T.`); }
    lastTotal = t; badge();
  }, 2000);
  badge();
  return api;
}
