export const categories = {
  building: 'Здания и архитектура', nature: 'Деревья и природа',
  weapon: 'Оружие и броня', person: 'Персонажи', monster: 'Монстры',
  animal: 'Животные', dummy: 'Манекены', terrain: 'Рельеф, дороги и плитки',
  furniture: 'Мебель', vehicle: 'Транспорт', food: 'Еда и ресурсы',
  tool: 'Инструменты', board: 'Настольные игры', prop: 'Предметы и декор',
  animation: 'Анимации', source: 'Исходники Blender'
};

const aliases = [
  [/\b(?:house|home|hut|cottage|cabin)\w*/i, 'дом здание хижина'],
  [/\b(?:tower|turret)\w*/i, 'башня'],
  [/\bcastle\w*/i, 'замок крепость'],
  [/\b(?:wall|fence|gate|door)\w*/i, 'стена забор ворота дверь'],
  [/\b(?:tree|pine|oak|willow|birch)\w*/i, 'дерево деревья сосна дуб ива берёза'],
  [/\bgrass\w*/i, 'трава'],
  [/\b(?:bush|shrub)\w*/i, 'куст кусты'],
  [/\b(?:rock|stone|boulder|cliff)\w*/i, 'камень камни скала скалы'],
  [/\b(?:road|path|street)\w*/i, 'дорога тропа улица'],
  [/\bbridge\w*/i, 'мост'],
  [/\bsword\w*/i, 'меч клинок'],
  [/\baxe\w*/i, 'топор секира'],
  [/\bbow\w*/i, 'лук'],
  [/\bcrossbow\w*/i, 'арбалет'],
  [/\bshield\w*/i, 'щит'],
  [/\b(?:spear|lance)\w*/i, 'копьё'],
  [/\b(?:staff|wand)\w*/i, 'посох жезл'],
  [/\bchest\w*/i, 'сундук'],
  [/\b(?:cart|wagon)\w*/i, 'телега повозка'],
  [/\bship\w*/i, 'корабль'],
  [/\bcar\b/i, 'машина автомобиль'],
  [/\b(?:barrel|keg)\w*/i, 'бочка'],
  [/\btable\w*/i, 'стол'],
  [/\bchair\w*/i, 'стул'],
  [/\bbed\w*/i, 'кровать']
];

export function searchAliases(name) {
  return aliases.filter(([pattern]) => pattern.test(name)).map(([, words]) => words).join(' ');
}

export function assetCategory(path, name) {
  const [pack] = path.split('/');
  if (/\.blend$/i.test(path)) return 'source';
  if (/\/Animations\//i.test(path)) return 'animation';
  if (/^KayKit Board Game Bits/i.test(pack)) return 'board';
  if (/^KayKit Fantasy Weapons/i.test(pack)) return 'weapon';
  if (/\/character(s)?\//i.test(path) && /\.glb$/i.test(path)) return 'person';
  if (/\b(?:building|house|hut|cabin|castle|wall|roof|gate|doorway|stairs?|staircase|column|pillar|archway|door|bridge|fence|basemodule)\w*/i.test(name)
    || /\/buildings\//i.test(path)) return 'building';
  if (/\b(?:tile|hill|cliff|road|river|coast|platform|ramp|terrain|ground|floor|water)\w*/i.test(name)
    || /\/tiles\//i.test(path)) return 'terrain';
  if (/\b(?:tree|bush|grass|plant|flower|rock|boulder|stump|mushroom|vine|cactus|logs?|foliage|hedge)\w*/i.test(name)
    || /^KayKit Forest Nature/i.test(pack) || /\/nature\//i.test(path)) return 'nature';
  if (/\b(?:axe|sword|mace|bow|crossbow|knife|dagger|spear|staff|wand|shield|helmet|armour|armor|gun|rifle|pistol|catapult|cannon|projectile|arrow|scythe|shuriken|blade)\w*/i.test(name)) return 'weapon';
  if (/\b(?:car|cart|wagon|tank|spaceship|dropship|ship|boat|bicycle|bike|wheel|van|truck|vehicle|locomotive|train)\w*/i.test(name)) return 'vehicle';
  if (/\b(?:unit)\s+(?:blue|green|red|yellow|neutral)\b/i.test(name)) return 'person';
  if (/\bhorse\b/i.test(name) && !/\bsaddle\b/i.test(name)) return 'animal';
  if (/^KayKit RPG Tools/i.test(pack) || /\b(?:hammer|compass|shovel|pickaxe|sickle|wrench|saw|fishing)\w*/i.test(name)) return 'tool';
  if (/^KayKit Resource Bits/i.test(pack) || /\b(?:food|ore|gems?|bread|apple|cheese|fish|burger|hotdog|pizza|soup|icecream|muffin|donut|carrot|tomato|potato|onion|lettuce)\w*/i.test(name)) return 'food';
  if (/^KayKit Furniture/i.test(pack)
    || /\b(?:table|chair|desk|shelf|shelves|bench|sofa|bookcase|cabinet|bed|wardrobe|cupboard|counter|fridge|stove)\w*/i.test(name)) return 'furniture';
  return 'prop';
}

export const modelName = filename => filename.replace(/(?:\.gltf)?\.[^.]+$/i, '')
  .replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
