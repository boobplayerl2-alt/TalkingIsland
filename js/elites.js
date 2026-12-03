// ============================================================================
//  ЭЛИТНЫЕ ВРАГИ. Каждый обычный враг острова с шансом ELITE_CHANCE рождается элитным: приставка к имени,
//  больше здоровья и урона, втрое больше опыта и монет, вещи падают чаще и на ступень качества лучше.
//  Вид (js/juice.js): светится по краю цветом приставки, вокруг кружат искры, модель крупнее.
//  Боссы, враги подземелья и «Защиты замка» элитными не бывают.
//  Бросок делает js/game/enemies.js при создании врага (rollElite).
// ============================================================================
export const ELITE_CHANCE = 0.05;
// hp, atk, speed — множители; rim — цвет свечения по краю (выше 1 — для сияния); spark — цвет искр (r, g, b)
export const AFFIXES = [
  { id: 'fire', name: 'Огненный', hp: 1.9, atk: 1.5, speed: 1, rim: [1.6, 0.55, 0.15], spark: [2.6, 1.1, 0.3], color: '#ff8a3a' },
  { id: 'frost', name: 'Ледяной', hp: 2.2, atk: 1.25, speed: 0.9, rim: [0.45, 0.95, 1.7], spark: [1.1, 1.8, 2.6], color: '#8fd4ff' },
  { id: 'swift', name: 'Быстрый', hp: 1.6, atk: 1.25, speed: 1.4, rim: [0.8, 1.6, 0.5], spark: [1.3, 2.4, 0.8], color: '#a8f07a' },
  { id: 'iron', name: 'Железный', hp: 3.2, atk: 1.15, speed: 0.85, rim: [1.2, 1.2, 1.3], spark: [1.8, 1.8, 2.0], color: '#d8dce6' },
  { id: 'cursed', name: 'Проклятый', hp: 2.0, atk: 1.6, speed: 1.05, rim: [1.2, 0.4, 1.7], spark: [1.9, 0.7, 2.6], color: '#d48aff' },
];
// Добыча элиты: тот же ключ e.tier, что у ступеней испытаний (js/trials.js) — js/game/enemies.js уже умеет его читать
const LOOT = { id: 'elite', coins: 3, gear: 4, q: 1 };

export function rollElite(e, extra = {}) {
  if (e.boss || extra.castle || extra.dng || e.tpl?.noRespawn || Math.random() >= ELITE_CHANCE) return e;
  const a = AFFIXES[Math.floor(Math.random() * AFFIXES.length)];
  e.elite = a;
  e.st = { ...e.st, hp: Math.round(e.st.hp * a.hp), atk: e.st.atk * a.atk, xp: Math.round((e.st.xp || 0) * 3), sp: Math.round((e.st.sp || 0) * 3) };
  e.hp = e.st.hp;
  e.tpl = { ...e.tpl, name: `${a.name} ${e.tpl.name.toLowerCase()}`, speed: e.tpl.speed * a.speed, radius: e.tpl.radius * 1.15 };
  e.tier = LOOT;
  return e;
}
