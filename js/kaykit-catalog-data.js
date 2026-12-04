// Пути указывают на оригиналы из локальной коллекции v8.
const packs = [
  ["Adventurers", "KayKit Adventurers 2.0", [
    ["Characters/gltf/Knight.glb", "Рыцарь", "person"],
    ["Characters/gltf/Barbarian_Large.glb", "Варвар (крупный)", "person"],
    ["Characters/gltf/Barbarian.glb", "Варвар", "person"],
    ["Characters/gltf/Druid.glb", "Друид", "person"],
    ["Characters/gltf/Engineer.glb", "Инженер", "person"],
    ["Characters/gltf/Mage.glb", "Маг", "person"],
    ["Characters/gltf/Ranger.glb", "Следопыт", "person"],
    ["Characters/gltf/Rogue_Hooded.glb", "Разбойник в капюшоне", "person"],
    ["Characters/gltf/Rogue.glb", "Разбойник", "person"],
  ]],
  ["Skeletons", "KayKit Skeletons 1.1", [
    ["characters/gltf/Necromancer.glb", "Некромант", "monster"],
    ["characters/gltf/Skeleton_Golem.glb", "Костяной голем", "monster"],
    ["characters/gltf/Skeleton_Mage.glb", "Скелет-маг", "monster"],
    ["characters/gltf/Skeleton_Minion.glb", "Скелет-прислужник", "monster"],
    ["characters/gltf/Skeleton_Rogue.glb", "Скелет-разбойник", "monster"],
    ["characters/gltf/Skeleton_Warrior.glb", "Скелет-воин", "monster"],
  ]],
  ["Mystery Monthly 4", "KayKit Mystery Monthly Series 4 (1.1)", [
    ["1 - July 2023 - Orc Raider/character/OrcRaider.glb", "Орк-налётчик", "monster"],
    ["2 - August 2023 - Driver/character/gltf/Driver.glb", "Водитель", "person"],
    ["3 - September 2023 - Monster Costume/character/gltf/Monster.glb", "Монстр", "monster"],
    ["3 - September 2023 - Monster Costume/character/gltf/MonsterCostume.glb", "Костюм монстра", "person"],
    ["4 - October 2023 - Werewolf/characters/gltf/Werewolf_Man.glb", "Оборотень (человек)", "person"],
    ["4 - October 2023 - Werewolf/characters/gltf/Werewolf_Wolf.glb", "Оборотень (волк)", "monster"],
    ["5 - November 2023 - Animatronic/characters/gltf/Animatronic_Creepy.glb", "Жуткий аниматроник", "monster"],
    ["5 - November 2023 - Animatronic/characters/gltf/Animatronic_Normal.glb", "Аниматроник", "person"],
    ["6 - December 2023 - Action Figure/character/gltf/ActionFigure.glb", "Фигурка героя", "person"],
    ["7 - January 2024 - Space Ranger/character/SpaceRanger_FlightMode.glb", "Космический рейнджер (полёт)", "person"],
    ["7 - January 2024 - Space Ranger/character/SpaceRanger.glb", "Космический рейнджер", "person"],
    ["8 - February 2024 - Ninja/character/Ninja.glb", "Ниндзя", "person"],
    ["9 - March 2024 - Survivalist/character/Survivalist.glb", "Выживальщик", "person"],
    ["10 - April 2024 - Paladin/characters/gltf/Paladin_with_Helmet.glb", "Паладин в шлеме", "person"],
    ["10 - April 2024 - Paladin/characters/gltf/Paladin.glb", "Паладин", "person"],
    ["11 - May 2024 - Clown/characters/Clown.glb", "Клоун", "person"],
    ["12 - June 2024 - Robot/characters/Robot_One.glb", "Робот № 1", "person"],
    ["12 - June 2024 - Robot/characters/Robot_Two.glb", "Робот № 2", "person"],
  ]],
  ["Mystery Monthly 5", "KayKit Mystery Monthly Series 5 (1.1)", [
    ["1 - July 2024 - Combat Mech/characters/CombatMech.glb", "Боевой мех", "person"],
    ["2 - August 2024 - Superhero/characters/Superhero.glb", "Супергерой", "person"],
    ["3 - September 2024 - Black Knight/characters/BlackKnight.glb", "Чёрный рыцарь", "person"],
    ["4 - October 2024 - Vampire/characters/Vampire.glb", "Вампир", "monster"],
    ["5 - November 2024 - Witch/characters/Witch.glb", "Ведьма", "person"],
    ["6 - December 2024 - Helpers/characters/Helper_A.glb", "Помощник A", "person"],
    ["6 - December 2024 - Helpers/characters/Helper_B.glb", "Помощник Б", "person"],
    ["7 - January 2025 - FrostGolem/characters/FrostGolem.glb", "Ледяной голем", "monster"],
    ["8 - February 2025 - Caveman/characters/Caveman.glb", "Пещерный человек", "person"],
    ["9 - March 2025 - Clanker/characters/Clanker.glb", "Кланкер", "person"],
    ["10 - April 2025 - Protagonists/characters/Protagonist_A.glb", "Главный герой A", "person"],
    ["10 - April 2025 - Protagonists/characters/Protagonist_B.glb", "Главный герой Б", "person"],
    ["11 - May 2025 - Hiker/characters/Hiker.glb", "Турист", "person"],
    ["12 - June 2025 - Tiefling/characters/Tiefling.glb", "Тифлинг", "person"],
  ]],
  ["Mystery Monthly 6", "KayKit Mystery Monthly Series 6 (1.1)", [
    ["1 - July 2025 - Lorekeeper/characters/Lorekeeper.glb", "Хранитель знаний", "person"],
    ["2 - August 2025 - Orc Brute/characters/OrcBrute.glb", "Орк-громила", "monster"],
    ["3 - September 2025 - Cleric/characters/Cleric.glb", "Жрец", "person"],
    ["4 - October 2025 - Monstrosity/characters/Monstrosity.glb", "Чудовище", "monster"],
    ["5 - November 2025 - Plant Warrior/characters/PlantWarrior.glb", "Растительный воин", "monster"],
    ["6 - December 2025 - Toy Soldier/characters/ToySoldier.glb", "Игрушечный солдат", "person"],
    ["7 - January 2026 - 4GTN/characters/4GTN_Forgotten.glb", "4GTN (Забытый)", "monster"],
    ["7 - January 2026 - 4GTN/characters/4GTN.glb", "4GTN", "person"],
    ["8 - February 2026 - Hoarder/characters/Hoarder.glb", "Собиратель", "monster"],
    ["9 - March 2026 - Avian Swordsman/characters/AvianSwordsman.glb", "Пернатый мечник", "person"],
    ["10 - April 2026 - Marksman/characters/Marksman.glb", "Меткий стрелок", "person"],
    ["11 - May 2026 - Magical Girl/characters/MagicalGirl.glb", "Волшебница", "person"],
    ["12 - June 2026 - Farmers/characters/Farmer_A.glb", "Фермер A", "person"],
    ["12 - June 2026 - Farmers/characters/Farmer_B.glb", "Фермер Б", "person"],
  ]],
  ["Character Animations", "KayKit Character Animations 1.1", [
    ["Mannequin Character/characters/Mannequin_Large.glb", "Манекен (крупный)", "dummy"],
    ["Mannequin Character/characters/Mannequin_Medium.glb", "Манекен (средний)", "dummy"],
  ]],
  ["Prototype Bits", "KayKit Prototype Bits 1.1", [
    ["Character/Dummy.glb", "Тренировочный манекен", "dummy"],
  ]],
  ["Medieval Hexagon", "KayKit Medieval Hexagon Pack 1.0.1", [
    ["Assets/gltf/units/blue/horse_blue_accent.gltf", "Лошадь · синяя (акцент)", "animal"],
    ["Assets/gltf/units/blue/horse_blue_full.gltf", "Лошадь · синяя (полная)", "animal"],
    ["Assets/gltf/units/green/horse_green_accent.gltf", "Лошадь · зелёная (акцент)", "animal"],
    ["Assets/gltf/units/green/horse_green_full.gltf", "Лошадь · зелёная (полная)", "animal"],
    ["Assets/gltf/units/neutral/horse_A.gltf", "Лошадь A", "animal"],
    ["Assets/gltf/units/neutral/horse_B.gltf", "Лошадь B", "animal"],
    ["Assets/gltf/units/neutral/horse_C.gltf", "Лошадь C", "animal"],
    ["Assets/gltf/units/neutral/horse_D.gltf", "Лошадь D", "animal"],
    ["Assets/gltf/units/neutral/horse_E.gltf", "Лошадь E", "animal"],
    ["Assets/gltf/units/neutral/horse_F.gltf", "Лошадь F", "animal"],
    ["Assets/gltf/units/neutral/horse_G.gltf", "Лошадь G", "animal"],
    ["Assets/gltf/units/red/horse_red_accent.gltf", "Лошадь · красная (акцент)", "animal"],
    ["Assets/gltf/units/red/horse_red_full.gltf", "Лошадь · красная (полная)", "animal"],
    ["Assets/gltf/units/yellow/horse_yellow_accent.gltf", "Лошадь · жёлтая (акцент)", "animal"],
    ["Assets/gltf/units/yellow/horse_yellow_full.gltf", "Лошадь · жёлтая (полная)", "animal"],
  ]],
];

export const collection = 'The Complete KayKit Collection v8';
export const projectPack = 'Говорящий Остров';

// Модели проекта хранятся отдельно от индекса оригинальных файлов KayKit.
export const projectModels = [
  ['catalog/winged_guard', 'Крылатый страж', 'person', 'герой щит рассвет Knight рыцарь', true],
  ['catalog/winged_archer', 'Крылатая лучница', 'person', 'героиня лук следопыт Ranger Rogue', true],
  ['beast_pup', 'Волчонок', 'animal', 'звери стартовые поля'],
  ['beast_boarlet', 'Кабанчик', 'animal', 'звери кабан стартовые поля'],
  ['beast_forest_wolf', 'Лесной волк', 'animal', 'звери стартовые поля'],
  ['beast_circus_wolf', 'Дрессированный волк', 'animal', 'звери цирк ошейник'],
  ['beast_fox', 'Лисица', 'animal', 'звери лиса сады берёзовая опушка'],
  ['beast_badger', 'Барсук', 'animal', 'звери сады'],
  ['catalog/mine_warden', 'Шахтный страж', 'monster', 'Старые выработки KayKit FrostGolem руда голем', true],
  ['catalog/ore_crawler', 'Рудный ползун', 'monster', 'Старые выработки KayKit PlantWarrior ползание руда', true],
  ['catalog/corrupted_miner', 'Порченый рудокоп', 'monster', 'Старые выработки KayKit Engineer кирка руда', true],
  ['catalog/agathion_spark', 'Агатион Искра', 'animal', 'фея питомец полёт огонь', true],
  ['catalog/agathion_stone', 'Агатион Камень', 'animal', 'фея питомец полёт кристалл', true],
  ['catalog/agathion_dew', 'Агатион Роса', 'animal', 'фея питомец полёт лист вода', true],
  ['catalog/monster_ram', 'Дикий баран', 'animal', 'новая модель процедурные враги пастбища', true],
  ['catalog/monster_tusker', 'Луговой секач', 'animal', 'новая модель процедурные враги прибрежные луга', true],
  ['catalog/monster_stoneboar', 'Каменный вепрь', 'animal', 'новая модель процедурные враги каменистые холмы', true],
  ['catalog/monster_sandboar', 'Песчаный секач', 'animal', 'новая модель процедурные враги солёные дюны', true],
  ['catalog/monster_spiderling', 'Древесный паучок', 'monster', 'новая модель процедурные враги берёзовая опушка', true],
  ['catalog/monster_spider', 'Чащобный паук', 'monster', 'новая модель процедурные враги паучья чаща', true],
  ['catalog/monster_spitter', 'Паук-плевун', 'monster', 'новая модель процедурные враги паучья чаща', true],
  ['catalog/monster_spider_queen', 'Большой паук', 'monster', 'новая модель процедурные враги паутинная поляна босс', true],
  ['catalog/monster_seawisp', 'Морской огонёк', 'monster', 'новая модель процедурные враги прибрежные луга', true],
  ['catalog/monster_minewisp', 'Рудничный огонёк', 'monster', 'новая модель процедурные враги старые выработки', true],
  ['catalog/monster_icewisp', 'Ледяной огонёк', 'monster', 'новая модель процедурные враги ледник', true],
  ['catalog/monster_forge_spark', 'Искра горна', 'monster', 'новая модель процедурные враги владыка горна', true],
  ['catalog/golem_dune_guard', 'Страж дюн', 'monster', 'песчаные големы песчаник кулак песок', true],
  ['catalog/golem_sand_whirl', 'Песчаный вихрь', 'monster', 'песчаные големы песок полёт пыль смерч', true],
  ['catalog/golem_salt_colossus', 'Соляной колосс', 'monster', 'песчаные големы солёные дюны ударная волна', true],
  ['catalog/monster_dune_blade', 'Клинок дюн', 'monster', 'песчаные люди солёные дюны сабля', true],
  ['catalog/monster_dune_sentinel', 'Щитоносец дюн', 'monster', 'песчаные люди солёные дюны копьё щит', true],
  ['catalog/monster_dune_caster', 'Песчаный заклинатель', 'monster', 'песчаные люди солёные дюны маг посох', true],
  ['m_orc_warlord', 'Вождь Гхарр', 'monster', 'боссы из pdf босс большой земли пограничье орк топор пробная модель', true, true],
  ['m_frost_colossus', 'Ледяной колосс', 'monster', 'боссы из pdf ледник лёд большой земли', true, true],
  ['m_lich_king', 'Король-лич Морвен', 'monster', 'боссы из pdf цитадель костяной посох большой земли', true, true],
].map(([key, name, kind, terms, embeddedClips = false, fitIdle = false]) => {
  const filename = key.split('/').at(-1) + '.glb', path = 'models/' + key + '.glb';
  return { filename, path, url: './' + path, name, kind, terms, embeddedClips, fitIdle, pack: projectPack };
});

export function collectionUrl(path) {
  return './' + [collection, ...path.split('/')].map(encodeURIComponent).join('/');
}

export const models = packs.flatMap(([pack, folder, entries]) => entries.map(([file, name, kind]) => {
  const filename = file.split('/').at(-1);
  const path = folder + '/' + file;
  return { pack, name, kind, filename, path, url: collectionUrl(path) };
}));
