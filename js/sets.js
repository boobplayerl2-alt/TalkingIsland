// Наборы доступны в обычном ассортименте и добыче. Бонусы считаются по надетым вещам.
const definitions = {
  berserker: ['Натиск дозора', 'дозорной стали', { atk: 4, hp: 18 }, { atk: 6, crit: .025 }],
  archer: ['Тропа следопыта', 'быстрой тропы', { atk: 4, crit: .015 }, { atk: 5, crit: .035 }],
  mage: ['Покров звёзд', 'звёздного покрова', { mp: 26, atk: 2 }, { mp: 26, atk: 7 }],
  paladin: ['Щит Причала', 'щита Причала', { def: 6, hp: 24 }, { def: 8, hp: 48 }],
  druid: ['Сердце рощи', 'сердца рощи', { hp: 24, mp: 18 }, { hp: 36, mp: 22, atk: 4 }],
};
const parts = [
  ['helmet', 'Шлем', 10, 36, 410], ['shoulders', 'Наплечники', 8, 29, 380],
  ['armor', 'Нагрудник', 15, 58, 540], ['boots', 'Сапоги', 7, 24, 350],
];
export const SETS = Object.fromEntries(Object.entries(definitions).map(([id, [name, , two, four]]) => [id, { name, bonuses: [[2, two], [4, four]] }]));
export const SET_ITEMS = Object.fromEntries(Object.entries(definitions).flatMap(([cls, [, title]]) =>
  parts.map(([slot, name, def, hp, price]) => [`set_${cls}_${slot}`, { slot, cls, level: 5, name: `${name} ${title}`, def, hp, price, set: cls }])
));

export function setCount(equipment, set) {
  return Object.values(equipment).filter(item => SET_ITEMS[item?.base]?.set === set).length;
}

export function applySetBonuses(equipment, stats) {
  for (const [id, set] of Object.entries(SETS)) {
    const count = setCount(equipment, id);
    for (const [need, bonus] of set.bonuses) {
      if (count < need) continue;
      for (const [key, value] of Object.entries(bonus)) stats[key] += value;
    }
  }
}

export function setHint(item, equipment) {
  const id = SET_ITEMS[item.base]?.set;
  if (!id) return '';
  const set = SETS[id], count = setCount(equipment, id);
  const labels = { atk: 'Атака', def: 'Защита', hp: 'Здоровье', mp: 'Мана', crit: 'Шанс крита' };
  return `<br><b>Набор ${count}/4 · ${set.name}</b>` + set.bonuses.map(([need, bonus]) =>
    `<br><span class="${count >= need ? 'good' : 'muted'}">${need} вещи · ${Object.entries(bonus).map(([key, n]) =>
      `${labels[key]} +${key === 'crit' ? (n * 100).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + '%' : n}`).join(', ')}</span>`
  ).join('');
}
