// ============================================================================
//  КУЗНИЦА: путь оружия. Три ступени роста, как в ARPG:
//   1. Получение: оружие падает с врагов и боссов, продаётся у кузнеца.
//   2. Перековка: кузнец перековывает оружие в следующее по рангу (пять рангов на класс, модели KayKit).
//   3. Заточка: +1…+10 с шансом успеха. На отметках +3, +5, +7, +10 оружие получает свойства и свечение.
//  Все числа правятся здесь. Заточка хранится в поле up предмета (как и раньше).
// ============================================================================
import { ITEMS } from './data.js';

export const FORGE = {
  max: 10,
  bonus: 0.1,                                                  // прибавка к атаке оружия за каждый уровень заточки
  coins: [40, 90, 180, 320, 520, 800, 1150, 1600, 2200, 3000],
  shards: [2, 4, 7, 11, 16, 22, 29, 37, 46, 60],
  chance: [1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3],        // шанс успеха для перехода на +1, +2, … +10
  safe: 7,                                                     // до этого уровня неудача только съедает плату; выше — оружие теряет один уровень
  marks: [                                                     // свойства, которые открываются на отметках заточки
    { at: 3, name: 'Заострено', text: 'шанс крита +4%', crit: 0.04 },
    { at: 5, name: 'Закалено', text: 'шанс крита +8%, оружие светится', crit: 0.04, glow: 0.5 },
    { at: 7, name: 'Стихия', text: 'каждый шестой удар бьёт стихией на 40% урона', proc: 0.16, power: 0.4, glow: 1.1 },
    { at: 10, name: 'Легенда', text: 'стихия срабатывает вдвое чаще, бьёт на 60% и задевает врагов рядом', proc: 0.32, power: 0.6, splash: 4.5, glow: 2.2 },
  ],
  // стихия зависит от вида оружия
  elements: {
    axe: { name: 'Кровь', color: 0xff4a3a, text: 'рваная рана' },
    bow: { name: 'Яд', color: 0x7dff5a, text: 'отравленный наконечник' },
    staff: { name: 'Пламя', color: 0xff9a3a, text: 'язык пламени' },
    mace: { name: 'Гром', color: 0xffe36a, text: 'удар грома', stun: 0.6 },
    totem: { name: 'Шипы', color: 0x8fe07a, text: 'терновый шип' },
  },
  reforge: { coins: [150, 420, 900, 1800, 3000, 4500, 6500, 9000, 12000, 16000, 21000, 27000], shards: [6, 12, 20, 32, 45, 60, 78, 98, 120, 145, 172, 200], keep: 2 },      // цена перехода на ранг 2…5; keep — сколько уровней заточки теряется
};

// Лестница рангов: оружие класса по возрастанию уровня, без трофеев боссов (у них чётный уровень)
const LADDERS = {};
for (const [id, it] of Object.entries(ITEMS)) if (it.slot === 'weapon' && it.level % 2 === 1 && (it.price > 0 || it.level === 1)) (LADDERS[it.cls] ??= []).push(id);
for (const list of Object.values(LADDERS)) list.sort((a, b) => ITEMS[a].level - ITEMS[b].level);
export const ladderOf = (cls) => LADDERS[cls] ?? [];
export const rankOf = (it) => ladderOf(it.cls).indexOf(it.base) + 1;                 // 1…5, 0 — трофей вне лестницы
export const nextRank = (it) => { const l = ladderOf(it.cls), i = l.indexOf(it.base); return i >= 0 && i < l.length - 1 ? l[i + 1] : null; };
export const reforgeCost = (it) => { const r = rankOf(it); return nextRank(it) ? { coins: FORGE.reforge.coins[r - 1], shards: FORGE.reforge.shards[r - 1], level: ITEMS[nextRank(it)].level } : null; };

const kindOf = (it) => (it.cls === 'berserker' ? 'axe' : it.cls === 'archer' ? 'bow' : it.cls === 'mage' ? 'staff' : it.cls === 'druid' ? 'totem' : 'mace');
export const elementOf = (it) => FORGE.elements[kindOf(it)];
export const marksOf = (it) => FORGE.marks.filter((m) => (it?.up || 0) >= m.at);
export const forgeChance = (it) => FORGE.chance[it.up || 0] ?? 0;
export const forgeCrit = (it) => (it?.slot === 'weapon' ? marksOf(it).reduce((s, m) => s + (m.crit || 0), 0) : 0);
// Свечение оружия: цвет стихии и сила по последней отметке; null — не светится
export function forgeGlow(it) { const m = marksOf(it).filter((q) => q.glow).pop(); return it && m ? { color: elementOf(it).color, power: m.glow } : null; }
// Удар стихией: null или { power, splash, color, stun, text }
export function forgeProc(it) {
  const m = marksOf(it).filter((q) => q.proc).pop();
  if (!m || Math.random() > m.proc) return null;
  const el = elementOf(it);
  return { power: m.power, splash: m.splash || 0, color: el.color, stun: el.stun || 0, text: el.name };
}
// Строки для подсказки предмета и окна кузнеца
export function forgeLines(it) {
  if (it.slot !== 'weapon') return [];
  const up = it.up || 0, el = elementOf(it);
  return FORGE.marks.map((m) => `<span class="${up >= m.at ? 'good' : 'muted'}">+${m.at} ${m.name}: ${m.text.replace('стихией', `стихией «${el.name}»`).replace('стихия ', `«${el.name}» `)}</span>`);
}
