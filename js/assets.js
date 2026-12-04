// ============================================================================
//  ОБЛИК ПЕРСОНАЖЕЙ. Каждая запись MANIFEST описывает, как выглядит существо.
//
//  Сейчас все существа собраны кодом (поле build, сами сборщики в rig.js).
//  Чтобы заменить любое из них готовой моделью:
//   1. Положите файл .glb в папку models/ и добавьте его имя в таблицу BLOBS ниже
//   2. В записи укажите model: FILES.имя, scale, rotationY (модель смотрит вдоль +Z)
//   3. В animations впишите имена клипов из файла; hide прячет лишние части,
//      attach вешает предмет на кость
//  Если файл не загрузится, останется вариант, собранный кодом.
// ============================================================================
import * as THREE from 'three';
import { buildHumanoid, buildQuadruped, buildWisp, buildSpider } from './rig.js';

// Файлы моделей (.glb). Набор KayKit, автор Kay Lousberg, лицензия CC0.
// На своём компьютере игра берёт модели из папки models/ (файл называется так же, как ключ: models/Barbarian.glb).
// На странице claude.ai папки с моделями нет, там модели лежат в хранилище страницы по адресам из этой таблицы.
const BLOBS = {
  Barbarian: '/_blob/d814f0355293f0497f63863df76b52bb',
  Knight: '/_blob/79402c24a0fa423d008c073d451f7de5',
  Mage: '/_blob/1347bb239d4a8c08c0f88fabf49e53da',
  Rogue_Hooded: '/_blob/0c333481c5d2beeaf34357319a58c14f',
  tavern: '/_blob/0ac4120290b1bebfd2192b81ce7f8703',
  blacksmith: '/_blob/a60120c62dd0ddea6cc9069775fee3da',
  market: '/_blob/1fbdc23780a0df8ab9e0d01f28555c55',
  church: '/_blob/d392c924196a3f1f8acbdb92bb9d3416',
  home_A: '/_blob/17b0ef2b18308ceff2e69c0976592d8d',
  home_B: '/_blob/0db0cc4c5f1a559332169ea03b71e35e',
  well: '/_blob/0f078ddd0b79db2a028dd5e7b30e2e21',
  barracks: '/_blob/e716ae3d947f57cd77ffa0026f9b92a1',
  tower: '/_blob/19fb0c8255f8bf8824a4a45449831c4e',
  windmill: '/_blob/fd1ae502ae1fd3e06c4ddc757d5a6310',
  mine: '/_blob/87116c4f9655397226da5d08fd98cac4',
  sack: '/_blob/0459012bfb1f1c85795a58f40ef1f8fa',
  wheelbarrow: '/_blob/e529063bd9f9ca3d24bc684b741d5ec7',
  target: '/_blob/a2eb7eaa6eafa0866be693402f0de3a8',
  bucket: '/_blob/32c3751f8c9e91a39862301171ced922',
  lumber: '/_blob/01c2f5bd9eb0923de5f9c7fb77365836',
  stone: '/_blob/7bd26c7850dfd8b60c16eb077a3af6c6',
  barrel: '/_blob/f1d095baef7b531b23af56826611e9d8',
  crate: '/_blob/1d81e6e8670ca872b543338ec0f83ca7',
  weaponrack: '/_blob/80e810e3c8b725a0b2655b28133abd2b',
  flag: '/_blob/a6e2176f12853fcd933b08c14c3fff56',
  // Модели автора игры (первая партия монстров)
  m_wolf: '/_blob/45103cbb33970754d4e789212437289b',
  m_bandit: '/_blob/505fe2ee4294efb917fd57064a022829',
  m_archer: '/_blob/dd84b5e61c6981935efc3a2d1fbcecd8',
  // Вторая партия: герой, жители и город
  m_berserker: '/_blob/d92cdea72077bf99b232d23ad75a6fd2',
  m_mirra: '/_blob/d79603492120ae9b62a7680c4c5b8a10',
  m_gordey: '/_blob/8ff628f112d9f7908ade3d7fab01522b',
  m_bjorn: '/_blob/f4293b68e1b05a0fb9273ac765127e81',
  m_gate: '/_blob/be1894485cc65b1cd34f393d8e7a5938',
  m_wall: '/_blob/1ba1b8d97c59b93803995193160b67ea',
  m_astall: '/_blob/568dc046e930c8a16dab05caa5afe7bf',
  m_gstall: '/_blob/2d303a991ec8868bc2d903f285e5115b',
  m_forge: '/_blob/5307d218e774e511f93a3c577ca67cad',
  m_campfire: '/_blob/243b69b092ecf0d1e70ca8331ae36ae3',
  m_willow: '/_blob/a2f57ed39bb9012720acfd7038b5d1c4',
  m_kaykit: '/_blob/33bde7b5cdeb4a2291f6611e809ba229',      // деревья, камни, кусты, трава и ресурсы из наборов KayKit
};
const LOCAL = document.querySelector('meta[name="talking-island-static-build"]') || ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname) || /^(192\.168|10)\./.test(location.hostname);

// Полный набор KayKit: эти файлы лежат только в папке models/ (в хранилище страницы claude.ai их нет, там остаётся прежний вид).
// k_ — персонажи, a_ — общие анимации для скелетов Rig_Medium и Rig_Large, w_ — оружие.
const LOCAL_ONLY = [
  'm_harbor',                                                 // гавань Предела: корабль, причалы, верфь, башни (tools/pack-harbor.mjs)
  'm_camp', 'm_dungeon', 'm_town', 'd_hall', 'k_Barbarian', 'k_Knight', 'k_Mage', 'a_med_adv', 'k_Druid', 'k_Rogue_Hooded', 'k_Paladin_with_Helmet',
  'w_axe3', 'w_axe4', 'w_hammer3', 'w_hammer4', 'w_staff2', 'w_staff3', 'w_staff4', 'w_bow2', 'w_bow3', 'w_shield2', 'w_shield3', 'w_shield4', 'w_halberd',
  'w_bow_wood', 'w_bow_hunt', 'w_hammer_paladin',
  'k_Rogue', 'k_Ranger', 'k_Barbarian_Large', 'k_Clown', 'k_OrcRaider', 'k_OrcBrute', 'k_Engineer', 'k_Hoarder', 'k_Caveman', 'k_FrostGolem', 'k_Witch',
  'k_Paladin', 'k_Farmer_A', 'k_Farmer_B', 'k_Hiker', 'k_Skeleton_Warrior', 'k_Skeleton_Rogue', 'k_Skeleton_Mage', 'k_Skeleton_Minion',
  'k_Skeleton_Golem', 'k_Necromancer', 
  'a_med_general', 'a_med_move', 'a_med_melee', 'a_med_ranged', 'a_med_sim', 'a_med_tools', 'a_lrg_general', 'a_lrg_move', 'a_lrg_melee',
  'w_sword', 'w_sword2', 'w_axe', 'w_axe2', 'w_hammer', 'w_hammer2', 'w_staff', 'w_bow', 'w_dagger', 'w_shield', 'w_spear', 'w_wand',
  'beast_pup', 'beast_boarlet', 'beast_forest_wolf', 'beast_circus_wolf',
  'beast_fox', 'beast_badger',
  'npc_savva', 'm_orc_warlord',
  'k_4GTN_Forgotten',
  'b_chess',
  'catalog/agathion_spark', 'catalog/agathion_stone', 'catalog/agathion_dew',
  'catalog/monster_ram', 'catalog/monster_tusker', 'catalog/monster_stoneboar', 'catalog/monster_sandboar',
  'catalog/monster_spiderling', 'catalog/monster_spider', 'catalog/monster_spitter', 'catalog/monster_spider_queen',
  'catalog/monster_seawisp', 'catalog/monster_minewisp', 'catalog/monster_icewisp', 'catalog/monster_forge_spark',
  'catalog/monster_dune_blade', 'catalog/monster_dune_sentinel', 'catalog/monster_dune_caster',
];
export const FILES = Object.fromEntries([...Object.keys(BLOBS), ...(LOCAL ? LOCAL_ONLY : [])].map((k) => [k, LOCAL ? `models/${k}.glb` : BLOBS[k]]));
// Общие анимации: у персонажей полного набора клипов внутри файла нет, они берутся отсюда по полю rig
const RIG_FILES = { medium: ['a_med_general', 'a_med_move', 'a_med_melee', 'a_med_ranged', 'a_med_sim', 'a_med_tools', 'a_med_adv'], large: ['a_lrg_general', 'a_lrg_move', 'a_lrg_melee'] };


const HUMAN = { kind: 'humanoid', legLen: 0.95, torsoH: 0.8, torsoW: 0.4, armLen: 0.84, headR: 0.23 };
const DWARF = { kind: 'humanoid', look: 'knight', legLen: 0.64, torsoH: 0.8, torsoW: 0.56, armLen: 0.74, headR: 0.29, stride: 13 };
const GREM = { kind: 'humanoid', look: 'gremlin', attack: 'smash', legLen: 0.5, torsoH: 0.55, torsoW: 0.3, armLen: 0.72, headR: 0.3, stride: 16 };
const WOLF = { kind: 'quadruped', color: 0x7c8088, dark: 0x3d4046, eye: 0xffd24a, legH: 0.62, len: 0.85, girth: 0.27, legR: 0.07, stride: 16 };
const BOAR = { kind: 'quadruped', variant: 'boar', color: 0x4a3526, dark: 0x241a14, eye: 0xff5a3a, legH: 0.42, len: 0.9, girth: 0.42, legR: 0.09, stride: 14 };
const BEAST_ANIM = { idle: 'Idle', run: 'Run', attack: 'Bite', death: 'Death' };
const WISP_ANIM = { ...BEAST_ANIM, run: 'Fly', attack: 'Cast' };
const monster = (key, animations = BEAST_ANIM, scale = 1) => ({ model: FILES[`catalog/monster_${key}`], animations, scale });
const SPIDER = { kind: 'spider', color: 0x2c2a30, dark: 0x16151a, mark: 0xb02a1a };
const villager = (cloth, hood) => ({ ...HUMAN, look: 'rogue', attack: 'smash', weapon: 'club', cloth, hood });
const K_ANIM = { idle: 'Idle', run: 'Running_A', death: 'Death_A' };

// Персонаж полного набора KayKit. Если файла нет (страница claude.ai), запись ничего не меняет и остаётся прежний вид.
// ПРАВИЛО: фигуры героев (Рыцарь, Друид, Паладин, Разбойник в капюшоне, Маг) носят только герои игроков.
// Житель или враг, записанный на такую фигуру, получает замену из таблицы ниже. Героям ставится hero: true.
const HERO_ONLY = { Knight: 'Engineer', Druid: 'Hiker', Paladin: 'Barbarian', Paladin_with_Helmet: 'Barbarian', Rogue_Hooded: 'Ranger', Mage: 'Witch' };
const K = (name, animations, o = {}) => {
  if (!o.hero && HERO_ONLY[name]) name = HERO_ONLY[name];
  return FILES['k_' + name] ? { model: FILES['k_' + name], rig: 'medium', animations, hide: [], tint: null, scale: 1, attach: [], ...o } : {};
};
const hand = (w, o = {}) => ({ model: FILES[w], bone: 'handslot.r', ...o });
const offhand = (w, o = {}) => ({ model: FILES[w], bone: 'handslot.l', ...o });
// Луки KayKit лежат в файлах плечами вдоль X, а в кости левой руки плечи должны идти вдоль её Z, тетивой к телу: поворот на -90° вокруг Y
const BOW_TURN = -Math.PI / 2;
const isBow = (key) => /(^|\/)w_bow/.test(key ?? '');
// Герои на моделях полного набора: оружие не вшито в модель, а берётся из надетой вещи (поле model в ITEMS) и вешается на кости рук
const HERO_W = { hero: true, weapon: { own: [], sockets: ['handslotr', 'handslotl'] } };
// Маг и друид стоят в Holding_A: в Idle_A кисть повёрнута вперёд, и посох или копьё торчали горизонтально, как ружьё
const A_1H = { idle: 'Idle_A', run: 'Running_A', attack: 'Melee_1H_Attack_Slice_Diagonal', death: 'Death_A' };
const A_2H = { idle: 'Melee_2H_Idle', run: 'Running_A', attack: 'Melee_2H_Attack_Chop', death: 'Death_A' };
const A_FIST = { idle: 'Melee_Unarmed_Idle', run: 'Running_A', attack: 'Melee_Unarmed_Attack_Punch_A', death: 'Death_A' };
const A_BOW = { idle: 'Idle_A', run: 'Running_A', draw: 'Ranged_Bow_Draw', attack: 'Ranged_Bow_Release', death: 'Death_A' };
const A_THROW = { idle: 'Idle_A', run: 'Running_A', attack: 'Throw', death: 'Death_A' };
const A_MAGIC = { idle: 'Idle_A', run: 'Running_A', attack: 'Ranged_Magic_Shoot', death: 'Death_B' };
const A_NPC = { idle: 'Idle_A', run: 'Walking_A', death: 'Death_A' };
const A_BIG = { idle: 'Idle_A', run: 'Running_A', attack: 'Melee_2H_Slam', death: 'Death_A' };
const A_BIGFIST = { idle: 'Melee_Unarmed_Idle', run: 'Running_A', attack: 'Melee_Unarmed_Smash', death: 'Death_A' };

export const MANIFEST = {
  // Герой-берсерк: модель KayKit, запасной вариант собран кодом
  hero: {
    model: FILES.Barbarian, scale: 1, rotationY: 0,
    hide: ['1H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mug'],
    animations: { idle: '2H_Melee_Idle', run: 'Running_A', attack: '2H_Melee_Attack_Slice', smash: '2H_Melee_Attack_Chop',
      spin: '2H_Melee_Attack_Spin', dodge: 'Dodge_Forward', death: 'Death_A' },
    build: { ...DWARF, attack: 'slash', scale: 1.08 },
    // берсерк: Варвар крупного телосложения на большом скелете. В наборе большого скелета нет вращения
    // и кувырка: вращение заменено серией ударов, кувырок — поза группировки из roll.js
    ...K('Barbarian_Large', { idle: 'Melee_2H_Idle', run: 'Running_A', attack: 'Melee_2H_Attack', smash: 'Melee_2H_Slam', spin: 'Melee_Dualwield_SlashCombo', death: 'Death_A' }, { ...HERO_W, rig: 'large', scale: 0.72 }),
  },
  hero_custom: {      // берсерк из модели автора: чтобы вернуть, укажите model: 'hero_custom' у класса в data.js
    model: FILES.m_berserker, scale: 1.4, rotationY: 0,
    weapon: { own: ['Axe_L', 'Axe_R'], sockets: ['WeaponSocketR', 'WeaponSocketL'], regrip: 0.07 },      // свои топоры модели и кости для сменного оружия
    animations: { idle: 'Idle', run: 'Run', attack: 'SlashRight', attack2: 'SlashLeft', smash: 'Overhead', spin: 'Whirlwind', dodge: 'DodgeRoll', death: 'Death' },
    build: { ...DWARF, attack: 'slash', scale: 1.08 },
  },
  // Лучник (Следопыт KayKit), маг и паладин: модели из набора KayKit, пока нет своих
  hero_archer: { model: FILES.Rogue_Hooded, scale: 1, hide: ['Knife_Offhand', '1H_Crossbow', 'Knife', 'Throwable'],
    animations: { idle: 'Idle', run: 'Running_A', attack: '2H_Ranged_Shoot', smash: '2H_Ranged_Shoot', spin: '2H_Melee_Attack_Spin', dodge: 'Dodge_Forward', death: 'Death_A' }, build: villager(0x4a6a4a, 0x2c3d2c), ...K('Ranger', { idle: 'Ranged_Bow_Idle', aim: 'Ranged_Bow_Aiming_Idle', run: 'Running_HoldingBow', draw: 'Ranged_Bow_Draw', attack: 'Ranged_Bow_Release', drawUp: 'Ranged_Bow_Draw_Up', smash: 'Ranged_Bow_Release_Up', spin: 'Melee_2H_Attack_Spin', dodge: 'Dodge_Forward', death: 'Death_A' }, HERO_W) },
  hero_mage: { model: FILES.Mage, scale: 1, hide: ['Spellbook', 'Spellbook_open', '1H_Wand'],
    animations: { idle: 'Idle', run: 'Running_A', attack: 'Spellcast_Shoot', smash: 'Spellcast_Raise', spin: 'Spellcast_Long', dodge: 'Dodge_Forward', death: 'Death_A' }, build: villager(0x5b3a78, 0x3a2a4a), ...K('Mage', { idle: 'Holding_A', run: 'Running_A', attack: 'Ranged_Magic_Shoot', smash: 'Ranged_Magic_Raise', spin: 'Ranged_Magic_Spellcasting_Long', dodge: 'Dodge_Forward', death: 'Death_A' }, HERO_W) },
  hero_paladin: { model: FILES.Knight, scale: 1, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Round_Shield', 'Spike_Shield', '2H_Sword'],
    animations: { idle: 'Idle', run: 'Running_A', attack: '1H_Melee_Attack_Slice_Diagonal', smash: '1H_Melee_Attack_Chop', spin: '2H_Melee_Attack_Spin', dodge: 'Dodge_Forward', death: 'Death_A' }, build: villager(0x4a5a78, 0x2c3448), ...K('Paladin_with_Helmet', { idle: 'Idle_A', run: 'Running_A', attack: 'Melee_1H_Attack_Slice_Diagonal', smash: 'Melee_1H_Attack_Chop', spin: 'Melee_2H_Attack_Spin', dodge: 'Dodge_Forward', death: 'Death_A' }, HERO_W) },
  hero_druid: { build: villager(0x4a6a3a, 0x2c3d26), ...K('Druid', { idle: 'Holding_A', run: 'Running_A', attack: 'Ranged_Magic_Shoot', smash: 'Ranged_Magic_Raise', spin: 'Ranged_Magic_Spellcasting_Long', dodge: 'Dodge_Forward', death: 'Death_A' }, HERO_W) },
  strongman: { model: FILES.Barbarian, scale: 1.25, tint: 0xffb0a0, hide: ['1H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mug'], animations: { idle: '2H_Melee_Idle', run: 'Running_A', attack: '2H_Melee_Attack_Chop', death: 'Death_A' }, build: { ...HUMAN, look: 'rogue', attack: 'smash', weapon: 'club', cloth: 0x8a2a22, hood: 0x3c2f28, scale: 1.2 }, ...K('Barbarian_Large', A_BIGFIST, { rig: 'large', scale: 0.82 }) },
  ringmaster: { model: FILES.Knight, scale: 1.7, tint: 0xd090ff, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', 'Rectangle_Shield'], animations: { idle: 'Idle', run: 'Running_A', attack: '1H_Melee_Attack_Chop', death: 'Death_A' }, build: { ...GREM, skin: 0x8a5ab4, cloth: 0x7a2c22, crown: true, scale: 2.1, stride: 9 }, ...K('Clown', A_2H, { scale: 1.9, tint: 0xc8a0ff, attach: [hand('w_hammer2')] }) },
  // Воины на привале сидят у костра
  soldier_sit: { model: FILES.Knight, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword'], animations: { idle: 'Sit_Floor_Idle', run: 'Walking_A', death: 'Death_A' }, build: villager(0x4a5a78, 0x2c3448) },
  soldier_sit2: { model: FILES.Rogue_Hooded, hide: ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'], animations: { idle: 'Sit_Floor_Idle', run: 'Walking_A', death: 'Death_A' }, build: villager(0x4a6a4a, 0x2c3d2c) },
  // Жители
  npc_knight: { model: FILES.Knight, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield', '2H_Sword'], animations: K_ANIM, build: villager(0x4a5a78, 0x2c3448) },
  npc_knight2: { model: FILES.Knight, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword', 'Knight_Helmet'], animations: K_ANIM, build: villager(0x5a4a3a, 0x3a2c22), ...K('Paladin', A_NPC) },
  npc_mage: { model: FILES.Mage, hide: ['Spellbook', '1H_Wand', '2H_Staff'], animations: K_ANIM, build: villager(0x5b3a78, 0x3a2a4a), ...K('Witch', A_NPC) },
  npc_smith: { model: FILES.Barbarian, hide: ['1H_Axe_Offhand', 'Barbarian_Round_Shield', '2H_Axe', 'Mug', 'Barbarian_Hat', 'Barbarian_Cape'], animations: K_ANIM, build: villager(0x6a4a32, 0x3c2f28) },
  npc_mentor: { model: FILES.Barbarian, scale: 1.15, hide: ['1H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mug'], animations: { idle: '2H_Melee_Idle', run: 'Running_A', death: 'Death_A' }, build: villager(0x7a2c22, 0x3c1c18) },
  // Прохожие на улицах города
  walker_a: { model: FILES.Rogue_Hooded, hide: ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'], animations: { idle: 'Idle', run: 'Walking_A', death: 'Death_A' }, build: villager(0x4a6a4a, 0x2c3d2c), ...K('Farmer_A', A_NPC) },
  walker_b: { model: FILES.Mage, hide: ['Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff', 'Mage_Hat'], animations: { idle: 'Idle', run: 'Walking_B', death: 'Death_A' }, build: villager(0x6a4a6a, 0x3d2c3d), ...K('Farmer_B', A_NPC) },
  walker_c: { model: FILES.Knight, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword', 'Knight_Helmet', 'Knight_Cape'], animations: { idle: 'Idle', run: 'Walking_A', death: 'Death_A' }, build: villager(0x6a5a3a, 0x3d3422), ...K('Hiker', A_NPC) },
  // Звери
  pup: { model: FILES.beast_pup, animations: BEAST_ANIM, build: { ...WOLF, color: 0x8a7a66, dark: 0x4a4036, scale: 0.68 } },
  wolf: { model: FILES.beast_forest_wolf ?? FILES.m_wolf, scale: FILES.beast_forest_wolf ? 1 : 1.35, animations: BEAST_ANIM, build: { ...WOLF, scale: 1 } },
  cliffwolf: { model: FILES.m_wolf, scale: 1.55, tint: 0x8a8690, animations: { idle: 'Idle', run: 'Run', attack: 'Bite', death: 'Death' }, build: { ...WOLF, color: 0x4a4c56, dark: 0x1e1f26, eye: 0x9ad8ff, scale: 1.25 } },
  fox: { model: FILES.beast_fox, animations: BEAST_ANIM, build: { ...WOLF, color: 0xc8642a, dark: 0x5a2a12, scale: 0.7 } },
  boarlet: { model: FILES.beast_boarlet, animations: BEAST_ANIM, build: { ...BOAR, scale: 0.78 } },
  badger: { model: FILES.beast_badger, animations: BEAST_ANIM, build: { ...BOAR, color: 0x76767a, dark: 0x1c1c20, scale: 0.68 } },
  ram: { ...monster('ram'), build: { ...BOAR, color: 0xd8d2c4, dark: 0x6a6258, eye: 0xffd24a, horns: true, scale: 0.95 } },
  tusker: { ...monster('tusker'), build: { ...BOAR, scale: 1.2 } },
  stoneboar: { ...monster('stoneboar'), build: { ...BOAR, color: 0x6c6a66, dark: 0x3a3836, scale: 1.2 } },
  agathion_spark: { model: FILES['catalog/agathion_spark'], animations: { idle: 'Idle' }, build: { kind: 'wisp', color: 0xffaa44 } },
  agathion_stone: { model: FILES['catalog/agathion_stone'], animations: { idle: 'Idle' }, build: { kind: 'wisp', color: 0x9aca9c } },
  agathion_dew: { model: FILES['catalog/agathion_dew'], animations: { idle: 'Idle' }, build: { kind: 'wisp', color: 0x68d1ed } },
  seawisp: { ...monster('seawisp', WISP_ANIM, 1.55), build: { kind: 'wisp', color: 0x4fe0ff } },
  minewisp: { ...monster('minewisp', WISP_ANIM, 1.55), build: { kind: 'wisp', color: 0xffa24a } },
  forge_spark: { ...monster('forge_spark', WISP_ANIM, 1.3), build: { kind: 'wisp', color: 0xffa24a } },
  // Люди и великаны
  // Праздник на площади города: артист, зрители, силач
  fest_clown: { build: villager(0xb03a3a, 0xe8d24a), ...K('Clown', { idle: 'Cheering', run: 'Walking_A' }) },
  fest_cheer_a: { build: villager(0x8a5a3a, 0x4a3a2a), ...K('Farmer_A', { idle: 'Cheering', run: 'Walking_A' }) },
  fest_cheer_b: { build: villager(0x6a7a4a, 0x4a3a2a), ...K('Farmer_B', { idle: 'Cheering', run: 'Walking_A' }) },
  fest_cheer_c: { build: villager(0x5a6a8a, 0x3a3a4a), ...K('Hiker', { idle: 'Waving', run: 'Walking_A' }) },
  fest_strongman: { build: { ...HUMAN, look: 'giant', scale: 1.3 }, ...K('Barbarian_Large', { idle: 'Melee_Unarmed_Idle', run: 'Walking_A' }, { rig: 'large', scale: 0.8 }) },
  // Жители заставы: заняты делом (анимации из набора Tools и Simulation)
  camp_sitter: { build: villager(0x6a7a4a, 0x4a3a2a), ...K('Farmer_B', { idle: 'Sit_Chair_Idle', run: 'Walking_A' }) },
  camp_eater: { build: villager(0x7a5a3a, 0x4a3a2a), ...K('Hiker', { idle: 'Sit_Chair_Idle', run: 'Walking_A' }) },
  camp_trainee: { build: { ...HUMAN, look: 'knight' }, ...K('Rogue', { idle: 'Melee_1H_Attack_Chop', run: 'Running_A' }, { attach: [hand('w_sword')] }) },
  camp_archer: { build: villager(0x4a6a3a, 0x2a3a22), ...K('Ranger', { idle: 'Ranged_Bow_Aiming_Idle', run: 'Running_A' }, { attach: [offhand('w_bow')] }) },
  camp_chopper: { build: villager(0x8a5a3a, 0x4a3a2a), ...K('Farmer_A', { idle: 'Chopping', run: 'Walking_A' }, { attach: [hand('w_axe')] }) },
  camp_porter: { build: villager(0x6a6a5a, 0x3a3a34), ...K('Caveman', { idle: 'Working_A', run: 'Walking_A' }) },
  camp_farmer: { build: villager(0x7a8a4a, 0x4a3a2a), ...K('Farmer_B', { idle: 'Digging', run: 'Walking_A' }) },
  camp_waver: { build: villager(0x5a6a8a, 0x3a3a4a), ...K('Hiker', { idle: 'Waving', run: 'Walking_A' }) },
  // Полный набор KayKit: циркачи, нежить и прочие
  clown: { build: villager(0xb03a3a, 0xe8d24a), ...K('Clown', A_THROW) },
  skel_warrior: { build: { ...HUMAN, look: 'knight' }, ...K('Skeleton_Warrior', A_1H, { attach: [hand('w_sword2'), offhand('w_shield')] }) },
  skel_rogue: { build: villager(0x4a4a52, 0x2a2a30), ...K('Skeleton_Rogue', A_1H, { attach: [hand('w_dagger')] }) },
  skel_mage: { build: villager(0x3a3a6a, 0x2a2a4a), ...K('Skeleton_Mage', A_MAGIC, { attach: [hand('w_staff')] }) },
  skel_minion: { build: villager(0x5a5a52, 0x3a3a34), ...K('Skeleton_Minion', A_FIST, { scale: 0.85 }) },
  skel_golem: { build: { ...HUMAN, look: 'giant', scale: 1.5 }, ...K('Skeleton_Golem', A_BIG, { rig: 'large', scale: 0.9, attach: [hand('w_axe2', { scale: 1.6 })] }) },
  necromancer: { build: villager(0x3a2a4a, 0x1a1420), ...K('Necromancer', A_MAGIC, { scale: 1.8, attach: [hand('w_staff')] }) },
  // Горожане Причала Ветров из моделей героев (со своими вещами: кружка, раскрытая книга, щит). Расставляет js/world/town.js.
  tw_hero_barb: { model: FILES.Barbarian, hide: ['1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', '2H_Axe'], animations: { idle: 'Cheer', run: 'Walking_A', death: 'Death_A' }, build: villager(0x7a4a32, 0x3c2f28) },
  tw_hero_barb_sit: { model: FILES.Barbarian, tint: 0xffe2c8, hide: ['1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', '2H_Axe', 'Barbarian_Hat'], animations: { idle: 'Sit_Chair_Idle', run: 'Walking_A', death: 'Death_A' }, build: villager(0x7a4a32, 0x3c2f28) },
  tw_hero_mage: { model: FILES.Mage, hide: ['Spellbook', '1H_Wand', '2H_Staff'], animations: { idle: 'Spellcasting', run: 'Walking_B', death: 'Death_A' }, build: villager(0x5b3a78, 0x3a2a4a) , ...K('Witch', { idle: 'Ranged_Magic_Spellcasting', run: 'Walking_B', death: 'Death_A' }) },
  tw_hero_knight: { model: FILES.Knight, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield', '2H_Sword'], animations: { idle: 'Idle', run: 'Walking_A', death: 'Death_A' }, tint: 0xd8e4ff, build: villager(0x4a5a78, 0x2c3448) , ...K('Engineer', { idle: 'Idle_A', run: 'Walking_A', death: 'Death_A' }) },
  tw_hero_rogue: { model: FILES.Rogue_Hooded, hide: ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'], animations: { idle: 'Idle', run: 'Walking_C', death: 'Death_A' }, build: villager(0x3f5a34, 0x2b3d26) , ...K('Ranger', { idle: 'Idle_A', run: 'Walking_C', death: 'Death_A' }) },
  tw_hero_rogue_sit: { model: FILES.Rogue_Hooded, tint: 0xe8d8ff, hide: ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'], animations: { idle: 'Sit_Floor_Idle', run: 'Walking_A', death: 'Death_A' }, build: villager(0x4a3f5a, 0x2b263d) , ...K('Ranger', { idle: 'Sit_Floor_Idle', run: 'Walking_A', death: 'Death_A' }) },

  bandit: { model: FILES.Rogue_Hooded, scale: 1, hide: ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Throwable'], animations: { idle: 'Idle', run: 'Running_A', attack: '1H_Melee_Attack_Slice_Diagonal', death: 'Death_A' }, build: { ...HUMAN, look: 'rogue', attack: 'smash', weapon: 'club', cloth: 0x6a4a32, hood: 0x3c2f28 }, ...K('Rogue', A_1H, { attach: [hand('w_dagger')] }) },
  archer: { model: FILES.Rogue_Hooded, scale: 1, tint: 0x9fd0a0, hide: ['Knife_Offhand', '1H_Crossbow', 'Knife', 'Throwable'], animations: { idle: 'Idle', run: 'Running_A', attack: '2H_Ranged_Shoot', death: 'Death_A' }, build: { ...HUMAN, look: 'rogue', attack: 'shoot', weapon: 'bow', cloth: 0x3f5a34, hood: 0x2b3d26, scale: 0.97 }, ...K('Ranger', A_BOW, { attach: [offhand('w_bow')] }) },
  quarrier: { build: { ...HUMAN, look: 'rogue', attack: 'smash', weapon: 'club', cloth: 0x6a6860, hood: 0x44423c, scale: 1.05 }, ...K('Caveman', A_2H, { attach: [hand('w_hammer')] }) },
  cliffgiant: { build: { kind: 'humanoid', look: 'giant', attack: 'smash', scale: 1.5, stride: 8, legLen: 0.85, torsoH: 1.0, torsoW: 0.62, armLen: 1.2, headR: 0.27 }, ...K('FrostGolem', A_BIGFIST, { rig: 'large', scale: 0.95 }) },
  // Гремлины
  gremlin: { build: { ...GREM }, ...K('OrcRaider', A_1H, { scale: 0.7, attach: [hand('w_axe')] }) },
  slinger: { build: { ...GREM, weapon: 'sling', cloth: 0x4a5a6a, attack: 'shoot' }, ...K('OrcRaider', A_THROW, { scale: 0.7, tint: 0xa8c8ff }) },
  minion: { build: { ...GREM, skin: 0x8aa84a, scale: 0.78 }, ...K('OrcRaider', A_FIST, { scale: 0.55, tint: 0xd8ff9a }) },
  gremlin_king: { build: { ...GREM, skin: 0x5a8a34, cloth: 0x7a2c22, crown: true, scale: 2.3, stride: 9 }, ...K('OrcBrute', A_BIG, { rig: 'large', scale: 0.9, attach: [hand('w_axe2', { scale: 1.6 })] }) },
  // Пауки
  spiderling: { ...monster('spiderling'), build: { ...SPIDER, color: 0x4a4038, dark: 0x2a2420, mark: 0xc8a23a, scale: 0.55 } },
  spider: { ...monster('spider'), build: { ...SPIDER, scale: 1 } },
  spitter: { ...monster('spitter', { ...BEAST_ANIM, attack: 'Cast' }), build: { ...SPIDER, color: 0x2c3a26, dark: 0x161e14, mark: 0x7dff4a, eye: 0x7dff4a, scale: 0.95 } },
  spider_queen: { ...monster('spider_queen', BEAST_ANIM, 2.25), build: { ...SPIDER, color: 0x1e1a22, dark: 0x0e0c10, mark: 0xd8281a, scale: 2.6, stride: 9 } },
  // Гномы
  miner: { build: { ...DWARF, attack: 'smash', weapon: 'pick', helmet: true, steel: 0x6a5a48, trim: 0x8a7a5a, cloth: 0x3a2c20, beard: 0xb8642a, scale: 0.92 }, ...K('Engineer', { ...A_2H, attack: 'Pickaxe' }, { scale: 0.82, attach: [hand('w_hammer')] }) },
  guard: { build: { ...DWARF, attack: 'slash', helmet: true, steel: 0x5a6068, trim: 0x9aa0a8, beard: 0x3a2a1c, scale: 0.98 }, ...K('Engineer', A_1H, { scale: 0.86, tint: 0xa8b4c8, attach: [hand('w_sword'), offhand('w_shield')] }) },
  hammerer: { build: { ...DWARF, attack: 'smash', weapon: 'hammer', helmet: true, steel: 0x4a3a34, trim: 0xb8722a, beard: 0x1c1410, scale: 1.05 }, ...K('Engineer', A_2H, { scale: 0.9, tint: 0xd8a070, attach: [hand('w_hammer2')] }) },
  forge_lord: { build: { ...DWARF, attack: 'smash', weapon: 'hammer', helmet: true, steel: 0x4a2a1a, trim: 0xff8a3a, beard: 0x2a2420, scale: 2.2, stride: 7 }, ...K('Barbarian_Large', A_BIG, { rig: 'large', scale: 1.05, attach: [hand('w_hammer4', { scale: 1.7 })] }) },      // Владыка горна, босс «Глубинных выработок»
  gnome_lord: { build: { ...DWARF, attack: 'smash', weapon: 'hammer', helmet: true, steel: 0x34363e, trim: 0xd8a83a, beard: 0xd8d2c8, scale: 2.05, stride: 7 }, ...K('Hoarder', A_2H, { scale: 1.9, attach: [hand('w_hammer2')] }) },
  circuswolf: { model: FILES.beast_circus_wolf ?? FILES.m_wolf, scale: FILES.beast_circus_wolf ? 1 : 1.35, animations: BEAST_ANIM, build: { ...WOLF, scale: 1 } },
  // Питомец (js/pet.js): робот 4GTN «Забытый» из KayKit Mystery Monthly 6, скелет Rig_Large. Без файла — лис.
  pet_4gtn: { model: FILES.beast_fox, animations: BEAST_ANIM, build: { ...WOLF, color: 0xc8642a, dark: 0x5a2a12, scale: 0.35 },
    ...K('4GTN_Forgotten', { idle: 'Idle_A', run: 'Running_A', death: 'Death_A' }, { rig: 'large', scale: 0.3 }) },
  // ----- Большая земля (js/mainland-data.js): те же модели KayKit в своих оттенках и с другим оружием -----
  dunewolf: { model: FILES.beast_forest_wolf ?? FILES.m_wolf, scale: FILES.beast_forest_wolf ? 1.05 : 1.4, tint: 0xf0d8a0, animations: BEAST_ANIM, build: { ...WOLF, color: 0xb89a62, dark: 0x6a5434, scale: 1.05 } },
  sandboar: { ...monster('sandboar'), build: { ...BOAR, color: 0xa88a5a, dark: 0x5a4a30, scale: 1.3 } },
  orc_scout: { build: { ...GREM, scale: 1.25 }, ...K('OrcRaider', A_1H, { scale: 0.95, tint: 0xe8d8b0, attach: [hand('w_dagger')] }) },
  orc_raider: { build: { ...GREM, cloth: 0x6a2a1a, scale: 1.35 }, ...K('OrcRaider', A_1H, { scale: 1.05, attach: [hand('w_axe2'), offhand('w_shield')] }) },
  orc_thrower: { build: { ...GREM, weapon: 'sling', cloth: 0x4a3a2a, attack: 'shoot', scale: 1.3 }, ...K('OrcRaider', A_THROW, { scale: 1.0, tint: 0xd8c8a0 }) },
  orc_shaman: { build: { ...GREM, cloth: 0x3a2a5a, attack: 'shoot', scale: 1.3 }, ...K('OrcRaider', A_MAGIC, { scale: 1.0, tint: 0xc8b0ff, attach: [hand('w_staff')] }) },
  orc_brute: { build: { ...GREM, skin: 0x5a7a34, cloth: 0x4a2a1a, scale: 2.0, stride: 9 }, ...K('OrcBrute', A_BIG, { rig: 'large', scale: 0.85, attach: [hand('w_hammer2', { scale: 1.5 })] }) },
  orc_warlord: {
    build: { ...GREM, skin: 0x4a6a2a, cloth: 0x8a1a1a, crown: true, scale: 2.7, stride: 9 },
    model: FILES.m_orc_warlord, scale: 1.04,
    animations: { idle: 'Idle', run: 'Run', attack: 'Gharr_Slash', death: 'Death' },
  },
  frostwolf: { model: FILES.beast_forest_wolf ?? FILES.m_wolf, scale: FILES.beast_forest_wolf ? 1.15 : 1.5, tint: 0xc8e4ff, animations: BEAST_ANIM, build: { ...WOLF, color: 0xd8e4ec, dark: 0x8aa0b0, eye: 0x7fd8ff, scale: 1.15 } },
  ice_hunter: { build: { ...HUMAN, look: 'rogue', attack: 'shoot', weapon: 'bow', cloth: 0xd0dce4, hood: 0x8aa0b0 }, ...K('Ranger', A_BOW, { tint: 0xd8ecff, attach: [offhand('w_bow2')] }) },
  snow_caveman: { build: { ...HUMAN, look: 'rogue', attack: 'smash', weapon: 'club', cloth: 0xd8e0e4, hood: 0x9aa8b0, scale: 1.1 }, ...K('Caveman', A_2H, { scale: 1.1, tint: 0xd8ecff, attach: [hand('w_hammer3')] }) },
  ice_witch: { build: villager(0x8ab8d8, 0x4a6a8a), ...K('Witch', A_MAGIC, { tint: 0xbfe0ff, attach: [hand('w_wand')] }) },
  frost_golem: { build: { kind: 'humanoid', look: 'giant', attack: 'smash', scale: 1.5, stride: 8, legLen: 0.85, torsoH: 1.0, torsoW: 0.62, armLen: 1.2, headR: 0.27 }, ...K('FrostGolem', A_BIGFIST, { rig: 'large', scale: 0.95, tint: 0xd8f0ff }) },
  frost_colossus: { build: { kind: 'humanoid', look: 'giant', attack: 'smash', scale: 2.4, stride: 7, legLen: 0.85, torsoH: 1.0, torsoW: 0.62, armLen: 1.2, headR: 0.27 }, ...K('FrostGolem', A_BIGFIST, { rig: 'large', scale: 1.55, tint: 0xa8d8ff }) },
  icewisp: { ...monster('icewisp', WISP_ANIM, 1.55), build: { kind: 'wisp', color: 0xbfe8ff } },
  ghoul: { build: { ...HUMAN, look: 'rogue', attack: 'smash', cloth: 0x3a4a34, hood: 0x2a3424 }, ...K('Caveman', A_FIST, { tint: 0x9ab88a }) },
  death_knight: { build: { ...HUMAN, look: 'knight', cloth: 0x2a2a34 }, ...K('Skeleton_Warrior', A_1H, { tint: 0x7a6a9a, scale: 1.18, attach: [hand('w_sword2'), offhand('w_shield4')] }) },
  dark_witch: { build: villager(0x3a2a3a, 0x1a141a), ...K('Witch', A_MAGIC, { tint: 0x9a7aa8, attach: [hand('w_staff3')] }) },
  lich_king: { build: villager(0x2a1a3a, 0x140c1a), ...K('Necromancer', A_MAGIC, { scale: 2.3, tint: 0xb8a8ff, attach: [hand('w_staff4')] }) },
  npc_savva: { model: FILES.npc_savva, rig: 'medium', animations: { idle: 'Idle_B' }, build: villager(0x304865, 0x4b3b32) },
  dune_blade: { ...monster('dune_blade', { ...BEAST_ANIM, attack: 'Dune_Slash' }), build: { ...villager(0x975044, 0xb18152), attack: 'slash', weapon: 'sword', scale: 0.9 } },
  dune_sentinel: { ...monster('dune_sentinel', { ...BEAST_ANIM, attack: 'Dune_Thrust' }), build: { ...villager(0x4a655a, 0xb18152), attack: 'slash', weapon: 'sword' } },
  dune_caster: { ...monster('dune_caster', { ...BEAST_ANIM, attack: 'Dune_Cast' }), build: { ...villager(0x62556e, 0xbd956d), attack: 'shoot' } },
};
// Горожане Причала Ветров (расставляет js/world/town.js): весь набор героев и жителей KayKit в разных нарядах и за разными занятиями.
// Строка: ключ, модель набора, анимация покоя, цвет заглушки, прочее (hide: что снять, tint: оттенок, attach: что в руках, walk: походка, scale).
const TOWN_CAST = [
  ['tw_knight', 'Knight', 'Idle_A', 0x4a5a78, { attach: [hand('w_sword'), offhand('w_shield2')] }],
  ['tw_knight_b', 'Knight', 'Idle_B', 0x6a5a4a, { hide: ['Knight_Helmet', 'Knight_HelmetVisor'], tint: 0xffdcc4, walk: 'Walking_B' }],
  ['tw_paladin', 'Paladin', 'Idle_B', 0x8a8a6a, { attach: [hand('w_hammer')] }],
  ['tw_paladin_b', 'Paladin', 'Idle_A', 0x5a6a8a, { hide: ['Paladin_Cape'], tint: 0xccdcff, walk: 'Walking_C' }],
  ['tw_halberd', 'Paladin', 'Idle_A', 0x5a5a62, { tint: 0xd4d4dc, attach: [hand('w_halberd')] }],
  ['tw_mage', 'Mage', 'Idle_A', 0x5b3a78, { attach: [hand('w_staff')], walk: 'Walking_C' }],
  ['tw_mage_b', 'Mage', 'Idle_B', 0x3a6a4a, { hide: ['Mage_Hat'], tint: 0xd4ffd0, walk: 'Walking_B' }],
  ['tw_mage_cast', 'Mage', 'Ranged_Magic_Spellcasting_Long', 0x3a4a8a, { tint: 0xc8dcff, attach: [hand('w_wand')] }],
  ['tw_witch', 'Witch', 'Idle_A', 0x4a3a5a, { walk: 'Walking_B' }],
  ['tw_witch_b', 'Witch', 'Idle_B', 0x8a4a6a, { hide: ['Witch_Hat', 'Witch_Glasses'], tint: 0xffd4e8 }],
  ['tw_rogue', 'Rogue', 'Idle_A', 0x3f5a34, { attach: [hand('w_dagger')] }],
  ['tw_rogue_b', 'Rogue', 'Idle_B', 0x7a6a3a, { hide: ['Rogue_Cape'], tint: 0xfff0b8, walk: 'Walking_C' }],
  ['tw_ranger', 'Ranger', 'Idle_A', 0x3f5a34, { attach: [offhand('w_bow2')] }],
  ['tw_ranger_b', 'Ranger', 'Idle_B', 0x6a5a3a, { hide: ['Ranger_Cape', 'Ranger_Quiver'], tint: 0xffdcc4, walk: 'Walking_B' }],
  ['tw_ranger_aim', 'Ranger', 'Ranged_Bow_Aiming_Idle', 0x3f5a34, { attach: [offhand('w_bow')] }],
  ['tw_barb', 'Barbarian', 'Idle_A', 0x7a4a32, { attach: [hand('w_axe')] }],
  ['tw_barb_b', 'Barbarian', 'Idle_B', 0x4a5a6a, { hide: ['Barbarian_BearHat'], tint: 0xd8e8ff, walk: 'Walking_B' }],
  ['tw_engineer', 'Engineer', 'Hammering', 0x6a5a3a, { attach: [hand('w_hammer')] }],
  ['tw_engineer_b', 'Engineer', 'Idle_A', 0x5a6a4a, { hide: ['Engineer_Goggles', 'Engineer_Backpack'], tint: 0xe4ffd0 }],
  ['tw_hoarder', 'Hoarder', 'Idle_B', 0x6a5a4a, { walk: 'Walking_C' }],
  ['tw_hoarder_sit', 'Hoarder', 'Sit_Floor_Idle', 0x6a5a4a, { hide: ['Hoarder_FaceMask'], tint: 0xffe8c8 }],
  ['tw_caveman', 'Caveman', 'Idle_B', 0x6a6a5a, { tint: 0xfff0d8 }],
  ['tw_farmer', 'Farmer_A', 'Idle_B', 0x7a8a4a, { hide: ['Farmer_A_Hat'], tint: 0xdcffd4 }],
  ['tw_farmer_b', 'Farmer_B', 'Idle_A', 0x8a6a4a, { tint: 0xffe0c4, walk: 'Walking_B' }],
  ['tw_hiker', 'Hiker', 'Waving', 0x5a6a8a, { hide: ['Hiker_Backpack'] }],
  ['tw_hiker_b', 'Hiker', 'Idle_A', 0x7a5a3a, { hide: ['Hiker_Hat'], tint: 0xe8dcff, walk: 'Walking_C' }],
  ['tw_cheer_knight', 'Knight', 'Cheering', 0x4a5a78, { hide: ['Knight_Helmet', 'Knight_HelmetVisor'] }],
  ['tw_cheer_mage', 'Mage', 'Cheering', 0x5b3a78, {}],
  ['tw_cheer_barb', 'Barbarian', 'Cheering', 0x7a4a32, {}],
  ['tw_cheer_ranger', 'Ranger', 'Waving', 0x3f5a34, { hide: ['Ranger_Quiver'] }],
  ['tw_cheer_witch', 'Witch', 'Cheering', 0x4a3a5a, { tint: 0xe0ffe8 }],
  ['tw_cheer_eng', 'Engineer', 'Cheering', 0x6a5a3a, { hide: ['Engineer_Backpack'] }],
  ['tw_cheer_rogue', 'Rogue', 'Cheering', 0x3f5a34, { hide: ['Rogue_Cape'], tint: 0xffe8d0 }],
  ['tw_cheer_paladin', 'Paladin', 'Waving', 0x8a8a6a, { tint: 0xfff4d0 }],
  ['tw_sit_knight', 'Knight', 'Sit_Chair_Idle', 0x4a5a78, { hide: ['Knight_Helmet', 'Knight_HelmetVisor', 'Knight_Cape'], tint: 0xe0e8ff }],
  ['tw_sit_mage', 'Mage', 'Sit_Chair_Idle', 0x5b3a78, { tint: 0xffe0d0 }],
  ['tw_sit_witch', 'Witch', 'Sit_Chair_Idle', 0x4a3a5a, {}],
  ['tw_sit_ranger', 'Ranger', 'Sit_Chair_Idle', 0x3f5a34, { hide: ['Ranger_Quiver'], tint: 0xe8ffd8 }],
  ['tw_pushups', 'Rogue', 'Push_Ups', 0x3f5a34, { hide: ['Rogue_Cape'] }],
  ['tw_situps', 'Barbarian', 'Sit_Ups', 0x7a4a32, { hide: ['Barbarian_BearHat'] }],
  ['tw_drill', 'Knight', 'Melee_1H_Attack_Chop', 0x4a5a78, { attach: [hand('w_sword2')] }],
  ['tw_block', 'Paladin', 'Melee_Blocking', 0x8a8a6a, { hide: ['Paladin_Cape'], attach: [hand('w_sword'), offhand('w_shield3')] }],
  ['tw_lie', 'Farmer_A', 'Lie_Idle', 0x7a8a4a, { hide: ['Farmer_A_Hat'], tint: 0xffe8d0 }],
];
for (const [key, name, idle, cloth, { walk = 'Walking_A', ...o }] of TOWN_CAST) MANIFEST[key] = { build: villager(cloth, 0x3a3a34), ...K(name, { idle, run: walk, death: 'Death_A' }, o) };

const BUILDERS = { humanoid: buildHumanoid, quadruped: buildQuadruped, wisp: buildWisp, spider: buildSpider };

// Загружает .glb для построек и реквизита (без клонирования скелета)
export function loadProp(url) { return loadGLTF(url).then(([gltf]) => gltf); }

// ---------------------------------------------------------------------------
//  Загрузка GLTF (подгружается только если в манифесте есть модели)
// ---------------------------------------------------------------------------
let gltfTools = null;
const gltfCache = new Map();
function loadGLTF(url) {
  gltfTools ??= Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/utils/SkeletonUtils.js'),
  ]).then(([l, s]) => ({ loader: new l.GLTFLoader(), clone: s.clone }));
  if (!gltfCache.has(url)) gltfCache.set(url, gltfTools.then((t) => t.loader.loadAsync(url)));
  return Promise.all([gltfCache.get(url), gltfTools]);
}

// ---------------------------------------------------------------------------
//  Actor — визуальная часть любого персонажа. Движок знает только про
//  setState('idle' | 'run' | 'death'), attack(), flash(), setGlow() и update(dt).
// ---------------------------------------------------------------------------
const FLASH = new THREE.Color(0.26, 0.23, 0.2);

// Перехват топора: в исходной модели рука держит топор под самым лезвием, рукоять свисает вниз.
// Переворачиваем топор вдоль рукояти так, чтобы рука держала конец рукояти, а лезвие смотрело вниз.
// Топор целиком привязан к одной кости, поэтому достаточно один раз повернуть его вершины в исходной позе.
function regripAxe(node, gripFromEnd) {
  const meshes = []; node.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  if (meshes.length < 1 || meshes[0].geometry.userData.regripped) return;
  for (const m of meshes) m.geometry.userData.regripped = true;
  const p = new THREE.Vector3();
  const stats = (geo) => {                                   // центр и матрица разброса вершин
    const pos = geo.attributes.position, n = pos.count, c = new THREE.Vector3(), cov = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) c.add(p.fromBufferAttribute(pos, i));
    c.multiplyScalar(1 / n);
    for (let i = 0; i < n; i++) { p.fromBufferAttribute(pos, i).sub(c); const v = [p.x, p.y, p.z]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) cov[a * 3 + b] += v[a] * v[b] / n; }
    return { c, cov };
  };
  const mul = (m, v) => new THREE.Vector3(m[0] * v.x + m[1] * v.y + m[2] * v.z, m[3] * v.x + m[4] * v.y + m[5] * v.z, m[6] * v.x + m[7] * v.y + m[8] * v.z);
  const power = (m) => { let v = new THREE.Vector3(0.61, 0.53, 0.59); for (let i = 0; i < 80; i++) v = mul(m, v).normalize(); return v; };
  const size = (m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox.getSize(p).length(); };
  meshes.sort((a, b) => size(a) - size(b));
  const handle = stats(meshes[0].geometry), head = stats(meshes[meshes.length - 1].geometry);
  const u = power(handle.cov);                               // ось рукояти
  const tr = head.cov[0] + head.cov[4] + head.cov[8], inv = head.cov.map((v, i) => (i % 4 === 0 ? tr : 0) - v);
  const nrm = power(inv); nrm.addScaledVector(u, -nrm.dot(u)).normalize();      // нормаль плоскости лезвий, перпендикулярно рукояти
  const sk = meshes[0].skeleton, bi = meshes[0].geometry.attributes.skinIndex.getX(0);
  const hand = new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[bi].clone().invert());
  let sMin = 1e9, sMax = -1e9; const hp = meshes[0].geometry.attributes.position;
  for (let i = 0; i < hp.count; i++) { const sv = p.fromBufferAttribute(hp, i).sub(handle.c).dot(u); sMin = Math.min(sMin, sv); sMax = Math.max(sMax, sv); }
  const sHead = head.c.clone().sub(handle.c).dot(u), sg = hand.clone().sub(handle.c).dot(u);
  const butt = Math.abs(sHead - sMin) > Math.abs(sHead - sMax) ? sMin : sMax, dir = butt === sMin ? 1 : -1;      // дальний от лезвий конец рукояти
  const pivot = handle.c.clone().addScaledVector(u, (sg + butt + dir * gripFromEnd) / 2);
  // поворот на 180° вокруг нормали лезвий через точку pivot: p' = pivot + (2·n·nᵀ − I)(p − pivot)
  const flip = (v) => { const d = v.dot(nrm); return v.multiplyScalar(-1).addScaledVector(nrm, 2 * d); };
  for (const m of meshes) {
    const pos = m.geometry.attributes.position, nor = m.geometry.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).sub(pivot); flip(p).add(pivot); pos.setXYZ(i, p.x, p.y, p.z);
      if (nor) { p.fromBufferAttribute(nor, i); flip(p); nor.setXYZ(i, p.x, p.y, p.z); }
    }
    pos.needsUpdate = true; if (nor) nor.needsUpdate = true;
    m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
  }
}

// Тени отбрасывают только персонажи рядом с героем: в городе это вдвое меньше команд рисования. Вызывается из js/game/loop.js дважды в секунду.
const ACTORS = [];
export function dropActor(a) { const i = ACTORS.indexOf(a); if (i >= 0) ACTORS.splice(i, 1); }      // прогревочные персонажи (js/preload.js) после прогрева
export function actorShadows(x, z, dist) {
  for (let i = ACTORS.length - 1; i >= 0; i--) {
    const a = ACTORS[i], p = a.root.position;
    if (!a.root.parent) continue;                             // не в сцене (окно персонажа, зал героев)
    const on = Math.abs(p.x - x) < dist && Math.abs(p.z - z) < dist;
    if (a.shadowOn === on && a.shadowN === a.root.children.length + a.body.children.length) continue;
    a.shadowOn = on; a.shadowN = a.root.children.length + a.body.children.length;
    a.root.traverse((o) => { if (o.isMesh && !o.userData.ghost && !o.userData.noShadow) o.castShadow = on; });
  }
}
export class Actor {
  constructor(key) {
    this.def = MANIFEST[key];
    ACTORS.push(this);
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.state = 'idle';
    this.t = Math.random() * 10;
    this.attackT = 0;
    this.attackDur = 0.3;
    this.flashT = 0;
    this.spin = 0;
    this.mixer = null;
    this.swinging = false;
    this.actions = {};
    this.mats = [];
    const b = this.def.build;
    this.parts = BUILDERS[b.kind]({ ...b, kind: b.variant ?? b.kind }, this.mats);
    if (this.def.model) this.parts.group.visible = false;      // пока грузится модель, заглушку не показываем
    this.body.add(this.parts.group);
    if (this.def.model) this.loadModel();
  }

  async loadModel() {
    try {
      const [gltf, tools] = await loadGLTF(this.def.model);
      const model = tools.clone(gltf.scene);
      model.scale.setScalar(this.def.scale ?? 1);
      model.rotation.y = this.def.rotationY ?? 0;
      const hide = new Set(this.def.hide ?? []);
      const own = new Map();
      const mats = [];
      model.traverse((o) => {
        if (hide.has(o.name)) o.visible = false;
        if (!o.isMesh) return;
        o.castShadow = true;
        // Невидимых персонажей не рисуем: раньше проверка была выключена (frustumCulled = false), и все жители и монстры острова
        // рисовались каждый кадр вместе с тенями — около 2500 из 3000 команд рисования за кадр. Сфера охвата берётся из позы
        // привязки с запасом на анимацию, чтобы фигура не пропадала на краю экрана посреди взмаха.
        if (o.isSkinnedMesh) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); o.boundingSphere = o.geometry.boundingSphere.clone(); o.boundingSphere.radius = o.boundingSphere.radius * 1.8 + 0.5; }
        if (!own.has(o.material)) {
          const m = o.material.clone();
          if (this.def.tint != null && m.color) m.color.multiply(new THREE.Color(this.def.tint));
          if (m.emissive) { m.userData.em = m.emissive.clone(); mats.push(m); }
          own.set(o.material, m);
        }
        o.material = own.get(o.material);
      });
      for (const a of this.def.attach ?? []) {
        const [g] = await loadGLTF(a.model);
        const bone = model.getObjectByName(a.bone.replace(/[.:[\]/]/g, ''));     // three.js убирает точки из имён
        if (!bone) { console.warn('Нет кости', a.bone, 'в', this.def.model); continue; }
        const item = g.scene.clone(true);
        if (a.scale) item.scale.setScalar(a.scale);
        if (isBow(a.model)) item.rotation.y = BOW_TURN;
        item.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        bone.add(item);
      }
      this.mats = mats;
      this.model = model;
      if (this.def.weapon?.regrip) for (const name of this.def.weapon.own) { const o = model.getObjectByName(name); if (o) regripAxe(o, this.def.weapon.regrip); }
      this.body.clear();
      this.body.position.set(0, 0, 0);
      this.body.rotation.set(0, 0, 0);
      this.body.add(model);
      this.parts = null;
      this.mixer = new THREE.AnimationMixer(model);
      let clips = gltf.animations;
      if (this.def.rig) clips = clips.concat(...(await Promise.all(RIG_FILES[this.def.rig].map((k) => loadGLTF(FILES[k]).then(([g]) => g.animations)))));
      for (const [state, clipName] of Object.entries(this.def.animations ?? {})) {
        const clip = THREE.AnimationClip.findByName(clips, clipName);
        if (!clip) { console.warn('Нет анимации', clipName, 'в', this.def.model); continue; }
        const action = this.mixer.clipAction(clip);
        if (state !== 'idle' && state !== 'run' && state !== 'aim') {      // aim: стойка с поднятым луком в бою, тоже повторяется
          action.setLoop(THREE.LoopOnce);
          action.clampWhenFinished = state === 'death';
        }
        this.actions[state] = action;
      }
      this.mixer.addEventListener('finished', (e) => { if (e.action !== this.shot) return; const next = this.next; this.next = null; if (next) next(); else this.endAttack(); });
      this.actions[this.state]?.play();
      if (this.weapon !== undefined) this.applyWeapon();
    } catch (err) {
      console.warn('Модель не загрузилась, остаётся вариант из кода:', this.def.model, err);
      if (this.parts) this.parts.group.visible = true;
    }
  }

  // Оружие в руках. null: руки пустые. { model: null }: оружие, вшитое в модель героя.
  // { model: 'ключ из FILES', scale, hands: 'both' | 'right' }: отдельная модель, которая вешается на кости-сокеты.
  setWeapon(w) { this.weapon = w; this.applyWeapon(); }
  async applyWeapon() {
    const cfg = this.def.weapon, m = this.model, w = this.weapon;
    if (!cfg || !m) return;
    const turn = this.weaponTurn = (this.weaponTurn || 0) + 1;
    for (const o of this.weaponObjs ?? []) o.removeFromParent();
    this.weaponObjs = [];
    const own = (on) => { for (const name of cfg.own) { const o = m.getObjectByName(name); if (o) o.visible = on; } };
    own(!!w && !w.model);
    if (w?.off && FILES[w.off]) loadGLTF(FILES[w.off]).then(([g]) => {            // предмет во второй руке (щит)
      if (turn !== this.weaponTurn) return;
      const bone = m.getObjectByName(cfg.sockets[1]); if (!bone) return;
      const item = g.scene.clone(true); item.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      bone.add(item); this.weaponObjs.push(item);
    }).catch(() => {});
    if (!w?.model) return;
    try {
      const [g] = await loadGLTF(FILES[w.model] ?? w.model);
      if (turn !== this.weaponTurn) return;                   // пока файл грузился, оружие сменили ещё раз
      for (const socket of w.hands === 'right' ? cfg.sockets.slice(0, 1) : w.hands === 'left' ? cfg.sockets.slice(1, 2) : cfg.sockets) {
        const bone = m.getObjectByName(socket);
        if (!bone) { console.warn('Нет кости для оружия:', socket); continue; }
        const item = g.scene.clone(true);
        item.scale.setScalar(w.scale ?? 1);
        if (isBow(w.model)) item.rotation.y = BOW_TURN;
        item.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = true; o.frustumCulled = false;
          if (w.glow) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(w.glow.color); o.material.emissiveIntensity = w.glow.power; if (o.material.map) o.material.emissiveMap = o.material.map; }      // заточка: оружие светится
        });
        bone.add(item);
        this.weaponObjs.push(item);
      }
    } catch (err) { console.warn('Модель оружия не загрузилась, остаётся оружие из модели героя:', w.model, err); own(true); }
  }

  endAttack() {
    this.next = null;
    if (!this.swinging) return;
    this.swinging = false;
    this.shot?.fadeOut(0.1);
    if (this.state !== 'death') this.actions[this.state]?.reset().fadeIn(0.1).play();
  }

  setState(s) {
    if (s === this.state) return;
    const prev = this.actions[this.state];
    this.state = s;
    if (s === 'death') this.t = 0;
    if (!this.mixer) return;
    if (this.swinging) {
      if (s === 'idle' || s === 'aim') { this.state = s; return; }      // выстрел доигрывается, стойка включится после него
      this.swinging = false;
      this.next = null;
      this.shot?.fadeOut(0.08);
    }
    const next = this.actions[s];
    if (next) {
      prev?.fadeOut(0.12);
      next.reset().fadeIn(0.12).play();
    }
  }

  // dur — время до момента удара; clip — имя разовой анимации из манифеста (attack, smash, spin, dodge)
  attack(dur = 0.3, clip = 'attack') {
    this.attackDur = Math.max(dur * 1.6, 0.32);
    this.attackT = this.attackDur;
    if (clip === 'attack' && this.actions.attack2) { this.alt = !this.alt; if (this.alt) clip = 'attack2'; }      // удары справа и слева чередуются
    const a = this.actions[clip] ?? this.actions.attack;
    if (!a || this.state === 'death') return;
    this.next = null;
    // Лук: сначала натяжение (draw), к моменту выстрела оно заканчивается, затем выпуск стрелы
    const draw = clip === 'attack' ? this.actions.draw : clip === 'smash' ? this.actions.drawUp : null;
    if (draw) {
      if (this.shot && this.shot !== draw) this.shot.stop();
      this.actions[this.state]?.fadeOut(0.06);
      draw.reset();
      draw.clampWhenFinished = true;
      draw.timeScale = draw.getClip().duration / Math.max(dur, 0.12);
      draw.fadeIn(0.06).play();
      this.shot = draw;
      this.swinging = true;
      this.next = () => {
        draw.fadeOut(0.06);
        a.reset();
        a.timeScale = a.getClip().duration / Math.max(dur * 1.6, 0.5);
        a.fadeIn(0.06).play();
        this.shot = a;
      };
      return;
    }
    if (this.shot && this.shot !== a) this.shot.stop();
    this.actions[this.state]?.fadeOut(0.06);
    a.reset();
    a.timeScale = a.getClip().duration / Math.max(dur * 2.2, 0.5);
    a.fadeIn(0.06).play();
    this.shot = a;
    this.swinging = true;
  }

  flash() { this.flashT = 0.12; }

  // Свечение орнамента на оружии: цвет редкости или null
  setGlow(hex) {
    const m = this.parts?.glow;
    if (!m) return;
    if (hex == null) { m.userData.em.set(0x000000); m.color.set(0xc9a24a); }
    else { m.userData.em.set(hex).multiplyScalar(2.2); m.color.set(hex); }
    m.emissive.copy(m.userData.em);
  }

  revive() {
    this.state = 'idle';
    this.swinging = false;
    this.attackT = 0;
    this.body.rotation.set(0, 0, 0);
    this.body.position.set(0, 0, 0);
    this.root.visible = true;
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.actions.idle?.reset().play();
    }
  }

  update(dt) {
    this.t += dt;
    if (this.flashT > 0) {
      this.flashT -= dt;
      const on = this.flashT > 0;
      for (const m of this.mats) {
        if (on) m.emissive.copy(m.userData.em).add(FLASH); else m.emissive.copy(m.userData.em);
      }
    }
    if (this.mixer) {
      this.mixer.update(dt);
      this.body.rotation.y = this.state === 'death' ? 0 : this.spin;
    } else this.parts.animate(this, dt);
  }
}
