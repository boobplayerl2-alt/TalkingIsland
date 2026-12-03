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
const LOCAL = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname) || /^(192\.168|10)\./.test(location.hostname);
export const FILES = Object.fromEntries(Object.keys(BLOBS).map((k) => [k, LOCAL ? `models/${k}.glb` : BLOBS[k]]));


const HUMAN = { kind: 'humanoid', legLen: 0.95, torsoH: 0.8, torsoW: 0.4, armLen: 0.84, headR: 0.23 };
const DWARF = { kind: 'humanoid', look: 'knight', legLen: 0.64, torsoH: 0.8, torsoW: 0.56, armLen: 0.74, headR: 0.29, stride: 13 };
const GREM = { kind: 'humanoid', look: 'gremlin', attack: 'smash', legLen: 0.5, torsoH: 0.55, torsoW: 0.3, armLen: 0.72, headR: 0.3, stride: 16 };
const WOLF = { kind: 'quadruped', color: 0x7c8088, dark: 0x3d4046, eye: 0xffd24a, legH: 0.62, len: 0.85, girth: 0.27, legR: 0.07, stride: 16 };
const BOAR = { kind: 'quadruped', variant: 'boar', color: 0x4a3526, dark: 0x241a14, eye: 0xff5a3a, legH: 0.42, len: 0.9, girth: 0.42, legR: 0.09, stride: 14 };
const SPIDER = { kind: 'spider', color: 0x2c2a30, dark: 0x16151a, mark: 0xb02a1a };
const villager = (cloth, hood) => ({ ...HUMAN, look: 'rogue', attack: 'smash', weapon: 'club', cloth, hood });
const K_ANIM = { idle: 'Idle', run: 'Running_A', death: 'Death_A' };

export const MANIFEST = {
  // Герой-берсерк: модель KayKit, запасной вариант собран кодом
  hero: {
    model: FILES.Barbarian, scale: 1, rotationY: 0,
    hide: ['1H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mug'],
    animations: { idle: '2H_Melee_Idle', run: 'Running_A', attack: '2H_Melee_Attack_Slice', smash: '2H_Melee_Attack_Chop',
      spin: '2H_Melee_Attack_Spin', dodge: 'Dodge_Forward', death: 'Death_A' },
    build: { ...DWARF, attack: 'slash', scale: 1.08 },
  },
  hero_custom: {      // берсерк из модели автора: чтобы вернуть, укажите model: 'hero_custom' у класса в data.js
    model: FILES.m_berserker, scale: 1.4, rotationY: 0,
    weapon: { own: ['Axe_L', 'Axe_R'], sockets: ['WeaponSocketR', 'WeaponSocketL'], regrip: 0.07 },      // свои топоры модели и кости для сменного оружия
    animations: { idle: 'Idle', run: 'Run', attack: 'SlashRight', attack2: 'SlashLeft', smash: 'Overhead', spin: 'Whirlwind', dodge: 'DodgeRoll', death: 'Death' },
    build: { ...DWARF, attack: 'slash', scale: 1.08 },
  },
  // Лучник, маг и паладин: временные модели из набора KayKit, пока нет своих
  hero_archer: { model: FILES.Rogue_Hooded, scale: 1, hide: ['Knife_Offhand', '1H_Crossbow', 'Knife', 'Throwable'],
    animations: { idle: 'Idle', run: 'Running_A', attack: '2H_Ranged_Shoot', smash: '2H_Ranged_Shoot', spin: '2H_Melee_Attack_Spin', dodge: 'Dodge_Forward', death: 'Death_A' }, build: villager(0x4a6a4a, 0x2c3d2c) },
  hero_mage: { model: FILES.Mage, scale: 1, hide: ['Spellbook', 'Spellbook_open', '1H_Wand'],
    animations: { idle: 'Idle', run: 'Running_A', attack: 'Spellcast_Shoot', smash: 'Spellcast_Raise', spin: 'Spellcast_Long', dodge: 'Dodge_Forward', death: 'Death_A' }, build: villager(0x5b3a78, 0x3a2a4a) },
  hero_paladin: { model: FILES.Knight, scale: 1, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Round_Shield', 'Spike_Shield', '2H_Sword'],
    animations: { idle: 'Idle', run: 'Running_A', attack: '1H_Melee_Attack_Slice_Diagonal', smash: '1H_Melee_Attack_Chop', spin: '2H_Melee_Attack_Spin', dodge: 'Dodge_Forward', death: 'Death_A' }, build: villager(0x4a5a78, 0x2c3448) },
  strongman: { model: FILES.Barbarian, scale: 1.25, tint: 0xffb0a0, hide: ['1H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mug'], animations: { idle: '2H_Melee_Idle', run: 'Running_A', attack: '2H_Melee_Attack_Chop', death: 'Death_A' }, build: { ...HUMAN, look: 'rogue', attack: 'smash', weapon: 'club', cloth: 0x8a2a22, hood: 0x3c2f28, scale: 1.2 } },
  ringmaster: { model: FILES.Knight, scale: 1.7, tint: 0xd090ff, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', 'Rectangle_Shield'], animations: { idle: 'Idle', run: 'Running_A', attack: '1H_Melee_Attack_Chop', death: 'Death_A' }, build: { ...GREM, skin: 0x8a5ab4, cloth: 0x7a2c22, crown: true, scale: 2.1, stride: 9 } },
  // Воины на привале сидят у костра
  soldier_sit: { model: FILES.Knight, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword'], animations: { idle: 'Sit_Floor_Idle', run: 'Walking_A', death: 'Death_A' }, build: villager(0x4a5a78, 0x2c3448) },
  soldier_sit2: { model: FILES.Rogue_Hooded, hide: ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'], animations: { idle: 'Sit_Floor_Idle', run: 'Walking_A', death: 'Death_A' }, build: villager(0x4a6a4a, 0x2c3d2c) },
  // Жители
  npc_knight: { model: FILES.Knight, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield', '2H_Sword'], animations: K_ANIM, build: villager(0x4a5a78, 0x2c3448) },
  npc_knight2: { model: FILES.Knight, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword', 'Knight_Helmet'], animations: K_ANIM, build: villager(0x5a4a3a, 0x3a2c22) },
  npc_mage: { model: FILES.Mage, hide: ['Spellbook', '1H_Wand', '2H_Staff'], animations: K_ANIM, build: villager(0x5b3a78, 0x3a2a4a) },
  npc_smith: { model: FILES.Barbarian, hide: ['1H_Axe_Offhand', 'Barbarian_Round_Shield', '2H_Axe', 'Mug', 'Barbarian_Hat', 'Barbarian_Cape'], animations: K_ANIM, build: villager(0x6a4a32, 0x3c2f28) },
  npc_mentor: { model: FILES.Barbarian, scale: 1.15, hide: ['1H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mug'], animations: { idle: '2H_Melee_Idle', run: 'Running_A', death: 'Death_A' }, build: villager(0x7a2c22, 0x3c1c18) },
  // Прохожие на улицах города
  walker_a: { model: FILES.Rogue_Hooded, hide: ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'], animations: { idle: 'Idle', run: 'Walking_A', death: 'Death_A' }, build: villager(0x4a6a4a, 0x2c3d2c) },
  walker_b: { model: FILES.Mage, hide: ['Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff', 'Mage_Hat'], animations: { idle: 'Idle', run: 'Walking_B', death: 'Death_A' }, build: villager(0x6a4a6a, 0x3d2c3d) },
  walker_c: { model: FILES.Knight, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword', 'Knight_Helmet', 'Knight_Cape'], animations: { idle: 'Idle', run: 'Walking_A', death: 'Death_A' }, build: villager(0x6a5a3a, 0x3d3422) },
  // Звери
  pup: { build: { ...WOLF, color: 0x8a7a66, dark: 0x4a4036, scale: 0.68 } },
  wolf: { model: FILES.m_wolf, scale: 1.35, animations: { idle: 'Idle', run: 'Run', attack: 'Bite', death: 'Death' }, build: { ...WOLF, scale: 1 } },
  cliffwolf: { model: FILES.m_wolf, scale: 1.55, tint: 0x8a8690, animations: { idle: 'Idle', run: 'Run', attack: 'Bite', death: 'Death' }, build: { ...WOLF, color: 0x4a4c56, dark: 0x1e1f26, eye: 0x9ad8ff, scale: 1.25 } },
  fox: { build: { ...WOLF, color: 0xc8642a, dark: 0x5a2a12, scale: 0.7 } },
  boarlet: { build: { ...BOAR, scale: 0.78 } },
  badger: { build: { ...BOAR, color: 0x76767a, dark: 0x1c1c20, scale: 0.68 } },
  ram: { build: { ...BOAR, color: 0xd8d2c4, dark: 0x6a6258, eye: 0xffd24a, horns: true, scale: 0.95 } },
  tusker: { build: { ...BOAR, scale: 1.2 } },
  stoneboar: { build: { ...BOAR, color: 0x6c6a66, dark: 0x3a3836, scale: 1.2 } },
  seawisp: { build: { kind: 'wisp', color: 0x4fe0ff } },
  minewisp: { build: { kind: 'wisp', color: 0xffa24a } },
  // Люди и великаны
  bandit: { model: FILES.Rogue_Hooded, scale: 1, hide: ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Throwable'], animations: { idle: 'Idle', run: 'Running_A', attack: '1H_Melee_Attack_Slice_Diagonal', death: 'Death_A' }, build: { ...HUMAN, look: 'rogue', attack: 'smash', weapon: 'club', cloth: 0x6a4a32, hood: 0x3c2f28 } },
  archer: { model: FILES.Rogue_Hooded, scale: 1, tint: 0x9fd0a0, hide: ['Knife_Offhand', '1H_Crossbow', 'Knife', 'Throwable'], animations: { idle: 'Idle', run: 'Running_A', attack: '2H_Ranged_Shoot', death: 'Death_A' }, build: { ...HUMAN, look: 'rogue', attack: 'shoot', weapon: 'bow', cloth: 0x3f5a34, hood: 0x2b3d26, scale: 0.97 } },
  quarrier: { build: { ...HUMAN, look: 'rogue', attack: 'smash', weapon: 'club', cloth: 0x6a6860, hood: 0x44423c, scale: 1.05 } },
  cliffgiant: { build: { kind: 'humanoid', look: 'giant', attack: 'smash', scale: 1.5, stride: 8, legLen: 0.85, torsoH: 1.0, torsoW: 0.62, armLen: 1.2, headR: 0.27 } },
  // Гремлины
  gremlin: { build: { ...GREM } },
  slinger: { build: { ...GREM, weapon: 'sling', cloth: 0x4a5a6a, attack: 'shoot' } },
  minion: { build: { ...GREM, skin: 0x8aa84a, scale: 0.78 } },
  gremlin_king: { build: { ...GREM, skin: 0x5a8a34, cloth: 0x7a2c22, crown: true, scale: 2.3, stride: 9 } },
  // Пауки
  spiderling: { build: { ...SPIDER, color: 0x4a4038, dark: 0x2a2420, mark: 0xc8a23a, scale: 0.55 } },
  spider: { build: { ...SPIDER, scale: 1 } },
  spitter: { build: { ...SPIDER, color: 0x2c3a26, dark: 0x161e14, mark: 0x7dff4a, eye: 0x7dff4a, scale: 0.95 } },
  spider_queen: { build: { ...SPIDER, color: 0x1e1a22, dark: 0x0e0c10, mark: 0xd8281a, scale: 2.6, stride: 9 } },
  // Гномы
  miner: { build: { ...DWARF, attack: 'smash', weapon: 'pick', helmet: true, steel: 0x6a5a48, trim: 0x8a7a5a, cloth: 0x3a2c20, beard: 0xb8642a, scale: 0.92 } },
  guard: { build: { ...DWARF, attack: 'slash', helmet: true, steel: 0x5a6068, trim: 0x9aa0a8, beard: 0x3a2a1c, scale: 0.98 } },
  hammerer: { build: { ...DWARF, attack: 'smash', weapon: 'hammer', helmet: true, steel: 0x4a3a34, trim: 0xb8722a, beard: 0x1c1410, scale: 1.05 } },
  gnome_lord: { build: { ...DWARF, attack: 'smash', weapon: 'hammer', helmet: true, steel: 0x34363e, trim: 0xd8a83a, beard: 0xd8d2c8, scale: 2.05, stride: 7 } },
};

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

export class Actor {
  constructor(key) {
    this.def = MANIFEST[key];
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
        o.frustumCulled = false;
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
      for (const [state, clipName] of Object.entries(this.def.animations ?? {})) {
        const clip = THREE.AnimationClip.findByName(gltf.animations, clipName);
        if (!clip) { console.warn('Нет анимации', clipName, 'в', this.def.model); continue; }
        const action = this.mixer.clipAction(clip);
        if (state !== 'idle' && state !== 'run') {
          action.setLoop(THREE.LoopOnce);
          action.clampWhenFinished = state === 'death';
        }
        this.actions[state] = action;
      }
      this.mixer.addEventListener('finished', (e) => { if (e.action === this.shot) this.endAttack(); });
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
    if (!w?.model) return;
    try {
      const [g] = await loadGLTF(FILES[w.model] ?? w.model);
      if (turn !== this.weaponTurn) return;                   // пока файл грузился, оружие сменили ещё раз
      for (const socket of w.hands === 'right' ? cfg.sockets.slice(0, 1) : cfg.sockets) {
        const bone = m.getObjectByName(socket);
        if (!bone) { console.warn('Нет кости для оружия:', socket); continue; }
        const item = g.scene.clone(true);
        item.scale.setScalar(w.scale ?? 1);
        item.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
        bone.add(item);
        this.weaponObjs.push(item);
      }
    } catch (err) { console.warn('Модель оружия не загрузилась, остаётся оружие из модели героя:', w.model, err); own(true); }
  }

  endAttack() {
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
      if (s === 'idle') return;
      this.swinging = false;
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
