// Формы, правила развития и проверка данных героя.
export const FORMS = {
  spark: { name: 'Искра', element: 'Огонь', color: 0xffa249, icon: 'fire', fusion: 'Огненное слияние',
    description: '+18% к урону на 10 секунд.', cost: 30, duration: 10 },
  stone: { name: 'Камень', element: 'Камень', color: 0xa2d29a, icon: 'ore', fusion: 'Каменный щит',
    description: 'На 8 секунд щит поглощает урон в размере 22% от максимального здоровья.', cost: 35, duration: 8 },
  dew: { name: 'Роса', element: 'Дождь', color: 0x7adbef, icon: 'herb', fusion: 'Живой дождь',
    description: 'Восстанавливает 35% максимальной маны и снимает замедление.', cost: 25, duration: 2 },
};

export const FRUITS = {
  hp: { name: 'Лесная ягода', bonus: '+8 здоровья', unit: 8, label: 'Здоровье' },
  def: { name: 'Жёлудь дозора', bonus: '+1 защиты', unit: 1, label: 'Защита' },
  mp: { name: 'Водяная мята', bonus: '+4 маны', unit: 4, label: 'Мана' },
};

export const AGATHION_MAX = 5;
export const AGATHION_COOLDOWN = 45;
export const MINE_CORE_KILLS = 6;

export function newAgathion(form, generation = 1, rank = 1, traits = { hp: 0, def: 0, mp: 0 }) {
  return { form, generation, rank, traits, growth: 0, energy: 100 };
}

export function newAgathionSave() {
  return { pets: {}, active: null, fruit: 0, mineKills: 0, cores: 0, readyAt: 0 };
}

const int = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const expected = { first: ['spark', 1], second: ['dew', 1], spark: ['spark', 2], stone: ['stone', 2], dew: ['dew', 2] };

export function validAgathionSave(data) {
  if (!record(data) || !record(data.pets) || !int(data.fruit, 0, 1000) || !int(data.mineKills, 0, 18)
    || !int(data.cores, 0, 3) || !int(data.readyAt, 0, Date.now() + AGATHION_COOLDOWN * 1000 + 5000)) return false;
  if (data.effects !== undefined && typeof data.effects !== 'boolean') return false;
  if (data.active !== null && (typeof data.active !== 'string' || !Object.hasOwn(data.pets, data.active))) return false;
  return Object.entries(data.pets).every(([id, pet]) => {
    if (!Object.hasOwn(expected, id) || !record(pet) || !record(pet.traits)) return false;
    const [form, generation] = expected[id];
    return pet.form === form && pet.generation === generation && int(pet.rank, generation === 2 ? 3 : 1, AGATHION_MAX)
      && int(pet.growth, 0, 100) && int(pet.energy, 0, 100)
      && Object.keys(FRUITS).every(key => int(pet.traits[key], 0, pet.rank - 1))
      && Object.keys(FRUITS).reduce((sum, key) => sum + pet.traits[key], 0) <= pet.rank - 1;
  });
}

export function agathionBonuses(data) {
  const pet = data?.pets?.[data.active];
  return pet ? Object.fromEntries(Object.entries(FRUITS).map(([key, fruit]) => [key, pet.traits[key] * fruit.unit])) : {};
}

export function inheritedTraits(first, second) {
  const keys = Object.keys(FRUITS);
  const weights = keys.map(key => first.traits[key] + second.traits[key]);
  const sum = weights.reduce((total, value) => total + value, 0);
  const result = { hp: 0, def: 0, mp: 0 };
  if (!sum) return result;
  const order = keys.map((key, index) => ({ key, share: 2 * weights[index] / sum }));
  for (const { key, share } of order) result[key] = Math.floor(share);
  order.sort((a, b) => (b.share % 1) - (a.share % 1));
  const remaining = 2 - Object.values(result).reduce((total, value) => total + value, 0);
  for (const { key } of order.slice(0, remaining)) result[key]++;
  return result;
}
