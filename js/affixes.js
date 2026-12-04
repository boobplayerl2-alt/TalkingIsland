// ============================================================================
//  СВОЙСТВА ВЕЩЕЙ. Выпавшая вещь качеством выше обычной получает случайные свойства (как в Path of Exile):
//  необычная — одно, редкая — два, эпическая — три или четыре. Свойства — те же ключи, что у древа талантов
//  (js/talents.js, STAT_TEXT), поэтому движок считает их вместе: statsFor в js/game/state.js складывает
//  бонусы древа и свойства надетых вещей в один набор P.stats.T.
//  Имя: необычная и редкая вещь получает окончание по главному свойству («Кольчуга волка»),
//  эпическая — собственное имя из двух слов («Песнь бури»), её вид пишется в подсказке.
//  Вещи из лавки и именные трофеи боссов свойств не получают.
// ============================================================================
import { STAT_TEXT } from './talents.js';

// k — ключ свойства, base — значение на 10 уровне вещи, int — целое число, word — окончание имени
const P = (k, base, word, o = {}) => ({ k, base, word, ...o });
const WEAPON = [
  P('atkPct', 0.12, 'ярости'), P('crit', 0.05, 'ястреба'), P('critMult', 0.25, 'палача'), P('aspd', 0.1, 'вихря'), P('leech', 0.015, 'вампира'),
  P('skillDmg', 0.14, 'чародея'), P('basicDmg', 0.14, 'рубаки'), P('execute', 0.2, 'добивания'), P('bossDmg', 0.18, 'охотника'), P('atk', 12, 'силы', { int: true }),
];
const ARMOR = [
  P('hpPct', 0.1, 'медведя'), P('defPct', 0.14, 'черепахи'), P('dmgRed', 0.04, 'стража'), P('hpRegen', 0.0025, 'тролля'), P('mpRegen', 1.2, 'родника'),
  P('hp', 60, 'здоровья', { int: true }), P('def', 8, 'камня', { int: true }), P('stunDur', 0.15, 'оков'), P('cdr', 0.06, 'мудреца', { slots: ['helmet', 'gloves'] }),
  P('move', 0.06, 'ветра', { slots: ['boots'] }), P('potion', 0.2, 'травника', { slots: ['belt'] }), P('dashCd', 0.15, 'лиса', { slots: ['boots', 'cloak'] }),
];
const JEWEL = [
  P('crit', 0.035, 'сокола'), P('critMult', 0.18, 'клинка'), P('mpPct', 0.12, 'звёзд'), P('cdr', 0.07, 'мудреца'), P('gold', 0.15, 'удачи'), P('xp', 0.06, 'знаний'),
  P('find', 0.15, 'кладоискателя'), P('killHp', 0.012, 'хищника'), P('area', 0.08, 'бури'), P('buffDur', 0.15, 'рассвета'), P('atkPct', 0.07, 'волка'), P('hpPct', 0.06, 'дуба'),
];
const POOL_OF = (slot) => (slot === 'weapon' ? WEAPON : ['necklace', 'earring', 'ring', 'bracelet'].includes(slot) ? JEWEL : ARMOR);
const EPIC_A = ['Песнь', 'Клятва', 'Гроза', 'Шёпот', 'Сердце', 'Око', 'Зов', 'Тень', 'Пламя', 'Слава', 'Печать', 'Коготь'];
const EPIC_B = ['бури', 'пустошей', 'севера', 'прилива', 'древних', 'горна', 'волков', 'рассвета', 'бездны', 'острова', 'ветров', 'глубин'];

const roundV = (a, v) => (a.int ? Math.max(1, Math.round(v)) : Math.round(v * 1000) / 1000);
// Бросок свойств: число по качеству, без повторов ключа, сила растёт с уровнем вещи
export function rollAffixes(base, level, q, rnd = Math.random) {
  const n = q <= 0 ? 0 : q === 1 ? 1 : q === 2 ? 2 : rnd() < 0.35 ? 4 : 3;
  if (!n) return null;
  const pool = POOL_OF(base.slot).filter((a) => !a.slots || a.slots.includes(base.slot)), mods = [];
  const lvK = 0.45 + 0.55 * Math.min(10, Math.max(1, level)) / 10 + 0.04 * Math.max(0, Math.min(40, level) - 10);      // после 10 ур. свойства растут дальше
  while (mods.length < n && pool.length) {
    const a = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    mods.push({ k: a.k, v: roundV(a, a.base * lvK * (0.65 + 0.45 * rnd()) * (1 + 0.12 * (q - 1))), w: a.word });
  }
  const name = q >= 3 ? `${EPIC_A[Math.floor(rnd() * EPIC_A.length)]} ${EPIC_B[Math.floor(rnd() * EPIC_B.length)]}` : `${base.name} ${mods[0].w}`;
  return { mods: mods.map(({ k, v }) => ({ k, v })), name, epic: q >= 3 };
}
// Сумма свойств надетых вещей (заточка на свойства не действует)
export function itemMods(equip) {
  const out = {};
  for (const it of Object.values(equip || {})) for (const m of it?.mods ?? []) out[m.k] = (out[m.k] || 0) + m.v;
  return out;
}
export const modLines = (it) => (it?.mods ?? []).map((m) => (STAT_TEXT[m.k] ? STAT_TEXT[m.k](m.v) : `${m.k} ${m.v}`));
