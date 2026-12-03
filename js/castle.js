// ============================================================================
//  ИСПЫТАНИЕ «Защита замка»: десять волн, главные ворота и замок гарнизона.
//  Окно «Подземелья» открывается из игрового меню и у коменданта возле казармы Причала Ветров.
//  Арена стоит далеко за краем моря (как Костяные чертоги) и собирается при первом входе.
//  Стены, ворота, башни, замок, мощение: наборы KayKit из models/m_town.glb, m_dungeon.glb, m_camp.glb.
//  Враги: скелеты KayKit. Идут по точкам маршрута, бьют ворота или замок, отвлекаются на героя рядом.
//  Баланс правится в таблице CASTLE ниже.
// ============================================================================
import * as THREE from 'three';
import { FILES, loadProp, Actor } from './assets.js';
import { paintIcon } from './icons.js';

// Роли бойцов (поле role у группы):
//   ram     — таран: героя не замечает, идёт к рубежу и бьёт его втрое сильнее
//   runner  — лазутчик: быстрый, на героя не отвлекается, пока его не ударят
//   shooter — стрелок: останавливается поодаль и обстреливает ворота или замок
//   bomber  — подрывник: бежит к рубежу, после короткого запала взрывается; убитый по дороге не взрывается
//   healer  — знахарка: держится позади и раз в несколько секунд лечит соседей
//   necro   — некромант: держится позади и призывает костяных слуг
//   guard   — щитоносец: союзники рядом с ним получают вдвое меньше урона
//   berserk — на половине здоровья впадает в ярость: быстрее и сильнее
//   chief   — командир или вождь: тяжёлый удар с замахом и красным кругом
// look меняет облик и силу бойца: модель из js/assets.js, имя, множители здоровья, урона, размера.
const LOOK = {
  bomber: { model: 'minion', name: 'Подрывник', hp: 0.7, scale: 1.25 },
  witch: { model: 'npc_mage', name: 'Знахарка орды', hp: 1.3 },
  necro: { model: 'necromancer', name: 'Некромант', hp: 2.2, scale: 0.75 },
  servant: { name: 'Костяной слуга', hp: 0.55, atk: 0.7 },
  commander: { name: 'Командир штурма', hp: 7, atk: 1.5, scale: 1.45 },
  warlord: { model: 'gremlin_king', name: 'Вождь орды', hp: 9, atk: 1.8, scale: 0.8 },
};
export const CASTLE = {
  ox: 4000, oz: 1400,                 // центр двора в мире
  pause: 12,                          // секунд между волнами
  gateHits: 60, bannerHits: 44,       // сколько обычных ударов выдерживают ворота и замок
  repair: { gate: 0.15, keep: 0.1 },  // на сколько гарнизон чинит уцелевшие ворота и замок после каждой отбитой волны
  levelUp: 3,                         // каждые столько волн враги становятся на уровень сильнее
  reward: { coins: 420, xp: 760, sp: 30 },
  waves: [
    { name: 'Штурм ворот', from: ['north'], groups: [{ at: 'north', type: 'skel_warrior', n: 4 }, { at: 'north', type: 'skel_minion', n: 2 }] },
    { name: 'Удар с фланга', from: ['north', 'east'], groups: [{ at: 'north', type: 'skel_warrior', n: 2 }, { at: 'north', type: 'skel_minion', n: 2 },
      { at: 'east', type: 'skel_rogue', n: 3, role: 'runner', delay: 9, warn: 'Лазутчики у восточной калитки!' }] },
    { name: 'Стрелки под стеной', from: ['north'], groups: [{ at: 'north', type: 'bandit', n: 3 }, { at: 'north', type: 'archer', n: 3, role: 'shooter' }] },
    { name: 'Подрывники', from: ['north'], groups: [{ at: 'north', type: 'gremlin', n: 3, role: 'berserk' },
      { at: 'north', type: 'minion', n: 4, role: 'bomber', look: 'bomber', delay: 4, warn: 'Подрывники! Не подпускайте их к рубежу' }] },
    { name: 'Командир штурма', from: ['north', 'east'], groups: [{ at: 'north', type: 'skel_warrior', n: 3 }, { at: 'north', type: 'skel_warrior', n: 1, role: 'chief', look: 'commander' },
      { at: 'east', type: 'skel_rogue', n: 2, role: 'runner', delay: 10, warn: 'Лазутчики у восточной калитки!' }] },
    { name: 'Знахарки орды', from: ['north', 'east'], groups: [{ at: 'north', type: 'quarrier', n: 4 }, { at: 'north', type: 'skel_mage', n: 2, role: 'healer', look: 'witch' }, { at: 'east', type: 'bandit', n: 2, delay: 8 }] },
    { name: 'Стена щитов', from: ['north'], groups: [{ at: 'north', type: 'guard', n: 2, role: 'guard' }, { at: 'north', type: 'hammerer', n: 2 }, { at: 'north', type: 'miner', n: 2 }, { at: 'north', type: 'archer', n: 2, role: 'shooter' }] },
    { name: 'Некромант', from: ['north', 'east'], groups: [{ at: 'north', type: 'skel_warrior', n: 4 }, { at: 'north', type: 'skel_mage', n: 1, role: 'necro', look: 'necro' }, { at: 'north', type: 'skel_mage', n: 2, role: 'shooter' },
      { at: 'east', type: 'skel_rogue', n: 3, role: 'runner', delay: 12, warn: 'Лазутчики у восточной калитки!' }] },
    { name: 'Таран', from: ['north', 'east'], groups: [{ at: 'north', type: 'cliffgiant', n: 2, role: 'ram' }, { at: 'north', type: 'skel_golem', n: 1, role: 'ram' }, { at: 'north', type: 'gremlin', n: 3, role: 'berserk' },
      { at: 'north', type: 'minion', n: 3, role: 'bomber', look: 'bomber', delay: 6, warn: 'Подрывники идут за тараном!' }, { at: 'east', type: 'knifer', n: 2, role: 'shooter', delay: 10 }] },
    { name: 'Вождь орды', from: ['north', 'east'], groups: [{ at: 'north', type: 'cliffgiant', n: 1, role: 'chief', look: 'warlord', boss: true }, { at: 'north', type: 'guard', n: 2, role: 'guard' },
      { at: 'north', type: 'skel_mage', n: 2, role: 'healer', look: 'witch' }, { at: 'north', type: 'gremlin', n: 4, role: 'berserk' }, { at: 'east', type: 'skel_rogue', n: 3, role: 'runner', delay: 14, warn: 'Лазутчики у восточной калитки!' }] },
  ],
  chief: { hitWeight: 3, strikeEvery: 6.5, strikeWindup: 1.15, strikeRadius: 4.2, strikePower: 2.3 },
  boss: { calls: [[0.66, [{ at: 'north', type: 'gremlin', n: 3, role: 'berserk' }, { at: 'north', type: 'minion', n: 2, role: 'bomber', look: 'bomber' }]], [0.33, [{ at: 'east', type: 'skel_rogue', n: 3, role: 'runner' }, { at: 'north', type: 'skel_golem', n: 1, role: 'ram' }]]], rage: 0.33 },
  ram: { hitWeight: 3 }, runner: { speed: 1.3 }, shooter: { stand: 12, weight: 0.6, aggro: 8 },
  bomber: { speed: 1.25, fuse: 1.2, weight: 6, radius: 4.5, power: 2.2 },
  healer: { stand: 15, every: 5, radius: 9, part: 0.18 }, necro: { stand: 17, every: 8, count: 2, cap: 5 },
  guard: { radius: 6.5, block: 0.5 }, berserk: { at: 0.5, speed: 1.35, atk: 1.4 },
};
const C = CASTLE, X = (v) => C.ox + v, Z = (v) => C.oz + v;
const HALF = 30, WS = 6;                                      // стены по ±HALF, секция стены 12 в длину
const KEEP = { scale: 3.2, r: 4.2, reach: 7 };                // модель замка на месте последнего рубежа: размер, препятствие, с какого расстояния его бьют
const BANNER = { x: 0, z: 13 }, START = { x: 0, z: 23 }, EXIT = { x: 0, z: 27 }, GATE = { x: 0, z: -HALF }, POSTERN = { x: HALF, z: -12 };
const ROUTES = {                                              // точки пути в координатах двора; off — боковой сдвиг бойца, чтобы не шли гуськом
  north: (o) => [[o * 1.6, -46], [o * 0.7, -35.4], [0, -30], [o * 0.5, -23], [o * 1.4, -9], [o * 1.3, 1], [o * 1.6, 6.6]],
  east: (o) => [[39 + o * 0.5, -40], [38, -13], [30, -12], [24, -11.5 + o * 0.4], [12 + o, -5], [6 + o * 0.6, 2], [o * 1.2 + 4.2, 8]],
};
const SPAWN = { north: (i, o) => [o * 2.4, -64 - i * 2.2], east: (i, o) => [39 + o * 0.6, -58 - i * 2.2] };
const DIR_NAME = { north: 'с севера, к главным воротам', east: 'с востока, через калитку' };
let api = null;

export function initCastle(W) {
  const { scene, world, P, G, ui, vfx, sfx } = W;
  const st = { built: false, building: null, phase: 'off', wave: 0, t: 0, pending: [], gate: 1, banner: 1, gateDown: false, rewarded: false, back: null, reached: 0, warned: new Set(), gateObst: null, gateMesh: [], alive: [], guards: [], fighters: 0 };
  const alive = () => G.enemies.filter((e) => e.castle && e.state !== 'dead');
  const inCity = () => W.inCity(P.pos) && !G.dng && !G.castle;

  // ----- сборка арены -----
  async function build() {
    const libs = await Promise.all([loadProp(FILES.m_town), loadProp(FILES.m_dungeon), loadProp(FILES.m_camp)]);
    libs.forEach((l) => l.scene.updateMatrixWorld(true));
    const inst = new Map(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), Sc = new THREE.Vector3(), E = new THREE.Euler(), M = new THREE.Matrix4();
    const mat4 = (x, z, ry, sx, sy, y) => new THREE.Matrix4().compose(V.set(X(x), y, Z(z)), Q.setFromEuler(E.set(0, ry, 0)), Sc.set(sx, sy, sx));
    const put = (name, x, z, ry = 0, sx = 1, sy = sx, y = 0) => { if (!inst.has(name)) inst.set(name, []); inst.get(name).push(mat4(x, z, ry, sx, sy, y)); };
    const block = (x, z, r) => world.obst.add(X(x), Z(z), r);
    const torch = (x, z, y = 0.6) => { put('torch_lit', x, z, 0, 1.7, 1.7, y); world.emitters.push({ kind: 'fire', x: X(x), z: Z(z) }); };
    const mk = (name, list) => {
      let node = null; for (const l of libs) { node = l.scene.getObjectByName(name); if (node) break; }
      const out = []; if (!node) { console.warn('Для замка нет детали', name); return out; }
      const inv = new THREE.Matrix4().copy(node.matrixWorld).invert(), rel = new THREE.Matrix4();
      node.traverse((o) => { if (!o.isMesh) return; rel.multiplyMatrices(inv, o.matrixWorld); const im = new THREE.InstancedMesh(o.geometry, o.material, list.length); list.forEach((m, i) => im.setMatrixAt(i, M.multiplyMatrices(m, rel))); im.castShadow = !name.startsWith('floor_'); im.receiveShadow = true; im.frustumCulled = false; scene.add(im); out.push(im); });
      return out;
    };
    // земля вокруг и мощение двора
    { const g = new THREE.Mesh(new THREE.PlaneGeometry(260, 220), new THREE.MeshStandardMaterial({ color: 0x55703c, roughness: 1 })); g.rotation.x = -Math.PI / 2; g.position.set(X(4), -0.06, Z(-20)); g.receiveShadow = true; scene.add(g); }
    for (let x = -27; x <= 27; x += 6) for (let z = -27; z <= 27; z += 6) { const k = (x * 7 + z * 13 + 400) % 23; put(k === 0 ? 'floor_tile_small_broken_A' : k === 9 ? 'floor_tile_small_weeds_A' : 'floor_tile_large', x, z, ((x + z + 60) / 6 % 4) * Math.PI / 2, k === 0 || k === 9 ? 3 : 1.5); }
    for (let z = -33; z >= -69; z -= 6) for (const x of [-3, 3]) put('floor_dirt_large', x, z, 0, 1.5);                    // дорога основной армии
    for (let z = -63; z <= -9; z += 6) put('floor_dirt_large', 39, z, 0, 1.5);                                             // восточный обход вдоль стены
    for (let x = 9; x <= 33; x += 6) put('floor_dirt_large', x, -63, 0, 1.5);
    put('floor_dirt_large', 33.5, -12, 0, 1.2);
    // стены: север с главными воротами, восток с калиткой, запад, низкий юг (чтобы не закрывал героя) с выходом в город
    for (const x of [-24, -12, 0, 12, 24]) {
      if (x !== 0) put('wall_straight', x, -HALF, 0, WS);      // секция с воротами стоит отдельно: её убирают при разрушении
      put(x === 0 ? 'wall_straight_gate' : 'wall_straight', x, HALF, 0, WS, WS * 0.3);
    }
    for (const z of [-24, -12, 0, 12, 24]) { put(z === POSTERN.z ? 'wall_straight_gate' : 'wall_straight', HALF, z, Math.PI / 2, WS); put('wall_straight', -HALF, z, Math.PI / 2, WS); }
    for (let t = -28; t <= 28; t += 4) {
      if (Math.abs(t) > 2.6) block(t, -HALF, 2.5);
      block(t, HALF, 2.5); block(-HALF, t, 2.5);
      if (Math.abs(t - POSTERN.z) > 2.6) block(HALF, t, 2.5);
    }
    for (const s of [-1, 1]) { put('pillar', s * HALF, HALF, 0, 1.6, 0.5); block(s * HALF, HALF, 2.6); }      // южные углы: низкие столбы, башни закрыли бы двор от камеры
    for (const [x, z] of [[-9.5, -31.5], [9.5, -31.5], [-HALF, -HALF], [HALF, -HALF]]) { put('building_tower_A_blue', x, z, 0, 8); block(x, z, 4); }
    put('stairs_wide', -27.2, 12, Math.PI / 2, 0.8, 0.5); block(-27, 12, 2.6);
    // решётка главных ворот: первый рубеж, убирается вместе с препятствием
    st.gateObst = block(GATE.x, GATE.z, 2.6);
    st.gateMat = mat4(GATE.x, GATE.z, 0, 1.08, 1.02, 0); st.gateWallMat = mat4(GATE.x, GATE.z, 0, WS, WS, 0);
    st.rubbleMats = [mat4(-3.6, GATE.z - 0.4, 0.4, 1.1, 0.8, 0), mat4(3.7, GATE.z + 0.5, 2.1, 1.1, 0.8, 0)];
    // низкая стена между передним и внутренним двором, широкий проход посередине
    for (const x of [15, 21, 27]) for (const s of [-1, 1]) { put('wall', s * x, 0, 0, 1.5, 0.5); block(s * x - 1.5, 0, 1.9); block(s * x + 1.5, 0, 1.9); }
    for (const s of [-1, 1]) { put('pillar', s * 11.4, 0, 0, 1.1, 0.75); block(s * 11.4, 0, 1.3); torch(s * 11.4, 0, 3.4); put('banner_thin_blue', s * 11.4, 0.5, 0, 1.2, 1.2, -0.4); }
    // замок гарнизона во внутреннем дворе: последний рубеж, факелы по бокам
    put('building_castle_blue', BANNER.x, BANNER.z, Math.PI, KEEP.scale); block(BANNER.x, BANNER.z, KEEP.r);
    for (const s of [-1, 1]) { put('pillar', s * 5.2, BANNER.z + 2.6, 0, 0.5, 0.2); torch(s * 5.2, BANNER.z + 2.6, 1.35); }
    // наполнение дворов: по краям, середина свободна для боя
    for (const [n, x, z, ry, sc, r] of [['crates_stacked', -25, -24, 0.3, 1.2, 1.7], ['crates_stacked', 25.5, -25, 1.1, 1.2, 1.7], ['barrel_large', -24.5, -17, 0, 1.1, 1.3], ['barrel_large', 26, -19, 0, 1.1, 1.3], ['barrel_large', 24, -4.6, 0, 1.1, 1.3],
      ['weaponrack', -26, -10, Math.PI / 2, 8, 1.2], ['weaponrack', 26.2, -6.4, -Math.PI / 2, 8, 1.2], ['bucket_arrows', 6.6, -26, 0, 8, 0.7], ['bucket_arrows', -6.6, -26, 0, 8, 0.7],
      ['crates_stacked', -23.5, 5.5, 0.2, 1.2, 1.7], ['crate_A_big', -25.6, 9.2, 0.6, 6, 0.9], ['weaponrack', -21, 8.6, 0.4, 8, 1.2], ['sword_shield', -24.6, 2.4, 0.5, 2, 0.6], ['barrel_small_stack', 24.5, 7, 0.4, 1.2, 1.4], ['keg', 22, 20, 1, 1.2, 1.2], ['crates_stacked', 25, 23, 0.8, 1.1, 1.7]]) { put(n, x, z, ry, sc); block(x, z, r); }
    for (const [x, z] of [[-4.8, -27.4], [4.8, -27.4], [-27.4, -27], [27.4, 20], [-4.6, 27.2], [4.6, 27.2], [27.6, -17], [27.6, -7]]) torch(x, z, 1.2);
    for (const [name, list] of inst) mk(name, list);
    st.gateMesh = [...mk('wall_gated', [st.gateMat]), ...mk('wall_straight_gate', [st.gateWallMat])];      // решётка и сама секция ворот
    st.rubble = mk('rubble_half', st.rubbleMats); for (const m of st.rubble) m.visible = false;                 // обломки по краям пролома
    W.clickable({ kind: 'castle_exit', x: X(EXIT.x), z: Z(EXIT.z), reach: 3.2 }, X(EXIT.x), Z(EXIT.z), 2.6, 3.4);
    W.clickable({ kind: 'castle_banner', x: X(BANNER.x), z: Z(BANNER.z), reach: KEEP.r + 2.6 }, X(BANNER.x), Z(BANNER.z), KEEP.r, 8);
    st.built = true;
  }

  // ----- враги -----
  function clearMobs() { for (const e of G.enemies) if (e.castle && e.state !== 'dead') { e.hp = 0; e.state = 'dead'; e.deadT = 99; if (e.actor) e.actor.root.visible = false; if (e.bar) e.bar.visible = false; } else if (e.castle) e.deadT = 99; }
  function spawnOne(g, i, from) {                            // from: место и путь призвавшего (слуги некроманта выходят рядом с ним)
    const L = Math.max(1, Math.min(12, P.level + Math.floor(st.wave / C.levelUp)));
    const off = ((i * 7 + st.wave * 3 + (from ? 2 : 0)) % 5 - 2) * 1.05, [sx, sz] = SPAWN[g.at](i, off), look = LOOK[g.look];
    const route = ROUTES[g.at](off).map(([x, z]) => ({ x: X(x), z: Z(z) }));
    const e = W.makeEnemy(g.type, L, from ? from.pos.x + off * 1.3 : X(sx), from ? from.pos.z + 1.5 + Math.abs(off) : Z(sz), 'castle',
      { castle: true, state: 'march', at: g.at, role: g.role ?? null, wp: from ? from.wp : 0, route, hitT: -1, lastHp: 0, strikeT: C.chief.strikeEvery * 0.6, boss2: !!g.boss, calls: g.boss ? C.boss.calls.map((c) => ({ at: c[0], groups: c[1] })) : null, roleT: 2 + i * 0.7, owner2: from ?? null });
    if (look) {
      e.st = { ...e.st, hp: Math.round(e.st.hp * (look.hp ?? 1)), atk: e.st.atk * (look.atk ?? 1) }; e.hp = e.st.hp;
      e.tpl = { ...e.tpl, name: look.name ?? e.tpl.name, model: look.model ?? e.tpl.model, radius: e.tpl.radius * (look.scale && look.scale > 1 ? 1.25 : 1) };
      e.scaleMul = look.scale ?? 1;
    }
    e.lastHp = e.hp;
    W.activate(e);                                            // точка появления дальше обычной дальности включения: включаем сразу
    return e;
  }
  function spawnGroup(g) { for (let i = 0; i < g.n; i++) spawnOne(g, i); }
  function startWave(i) {
    st.wave = i; st.phase = 'fight'; st.t = 0; st.reached = Math.max(st.reached, i + 1); st.warned.clear();
    const w = C.waves[i];
    st.pending = w.groups.map((g) => ({ ...g }));
    ui.banner(`Волна ${i + 1} · ${w.name}`); sfx.play('bell');
    ui.log(`Волна ${i + 1} из ${C.waves.length}: ${w.name}. Враг идёт ${w.from.map((d) => DIR_NAME[d]).join(' и ')}.`);
  }
  function hitObjective(e, what, wgt = e.role === 'chief' ? C.chief.hitWeight : e.role === 'ram' ? C.ram.hitWeight : 1) {
    if (what === 'gate') {
      st.gate = Math.max(0, st.gate - wgt / C.gateHits);
      vfx.burst?.({ x: X(GATE.x), y: 0, z: Z(GATE.z - 1.4) }, { n: 6, y: 1.6, color: [1.2, 1.0, 0.7], speed: 3, up: 2, life: 0.5, size: 0.25, grav: 6, radius: 1.2 });
      if (st.gate <= 0 && !st.gateDown) breakGate();
    } else {
      st.banner = Math.max(0, st.banner - wgt / C.bannerHits);
      vfx.ring({ x: X(BANNER.x), y: 0, z: Z(BANNER.z) }, 0xff5a3c, KEEP.r, KEEP.r + 2.4, 0.4);
      if (st.banner <= 0) finish(false, 'Замок гарнизона разрушен');
    }
  }
  function breakGate() {
    st.gateDown = true;
    world.obst.remove(st.gateObst);
    for (const m of st.gateMesh) m.visible = false;
    for (const m of st.rubble) m.visible = true;
    ui.banner('Главные ворота пали: враг идёт во двор'); sfx.play('roar'); vfx.kick(0.7);
    vfx.pillar({ x: X(GATE.x), y: 0, z: Z(GATE.z) }, 2.6, 9, 0xffb070, 0.9);
  }
  function restoreGate() {
    if (st.gateDown) st.gateObst = world.obst.add(X(GATE.x), Z(GATE.z), 2.6);
    st.gateDown = false; st.gate = 1; st.banner = 1;
    for (const m of st.gateMesh) m.visible = true;
    for (const m of st.rubble ?? []) m.visible = false;
  }
  const move = (e, t, speed, dt) => { const dx = t.x - e.pos.x, dz = t.z - e.pos.z, d = Math.hypot(dx, dz); if (d < 0.3) return false; const s = Math.min(speed * dt, d); e.pos.x += dx / d * s; e.pos.z += dz / d * s; e.ry = Math.atan2(dx, dz); e.actor.root.rotation.y = e.ry; e.actor.setState('run'); return true; };
  const face = (e, x, z) => { e.ry = Math.atan2(x - e.pos.x, z - e.pos.z); e.actor.root.rotation.y = e.ry; };
  const dieQuiet = (e) => { e.hp = 0; e.state = 'dead'; e.deadT = 0; e.actor?.setState('death'); if (e.bar) e.bar.visible = false; if (P.target === e) P.target = null; };
  function drive(e, dt) {                                      // поведение бойца штурма; состояния march, siege и cstrike движок не трогает
    if (!e.actor) return;
    if (e.scaleMul && !e.scaled) { e.actor.root.scale.multiplyScalar(e.scaleMul); e.scaled = true; }
    const role = e.role, dH = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z), heroOk = !P.dead && st.phase === 'fight';
    let lost = e.lastHp - e.hp;
    if (lost > 0.01 && role !== 'guard' && st.guards.some((g) => Math.hypot(g.pos.x - e.pos.x, g.pos.z - e.pos.z) < C.guard.radius)) {      // щитоносец рядом: половина урона возвращается
      e.hp = Math.min(e.st.hp, e.hp + lost * C.guard.block); if (Math.random() < 0.5) vfx.ring(e.pos, 0x7ab8ff, 0.5, 1.6, 0.3); lost *= 1 - C.guard.block;
    }
    const hurt = lost > 0.01; e.lastHp = e.hp;
    e.roleT -= dt;
    if (role === 'berserk' && !e.raged && e.hp < e.st.hp * C.berserk.at) {
      e.raged = true; e.st = { ...e.st, atk: e.st.atk * C.berserk.atk }; e.tpl = { ...e.tpl, speed: e.tpl.speed * C.berserk.speed, attackInterval: e.tpl.attackInterval * 0.7 };
      vfx.ring(e.pos, 0xff4a2a, 0.5, 3, 0.5); W.floatAt(e.pos, 2.6, 'Ярость', 'xp');
    }
    if (role === 'guard' && e.roleT <= 0) { e.roleT = 1.4; vfx.ring(e.pos, 0x7ab8ff, C.guard.radius * 0.96, C.guard.radius, 0.7, 0.12, 1.4); }
    if (e.calls?.length && e.hp < e.st.hp * e.calls[0].at) {                             // вождь зовёт подмогу на отметках здоровья
      const call = e.calls.shift(); for (const g of call.groups) spawnGroup(g);
      ui.banner('Вождь зовёт подмогу!'); sfx.play('roar'); vfx.ring(e.pos, 0xff8a4a, 1, 12, 0.8);
      if (e.calls.length === 0 || e.hp < e.st.hp * C.boss.rage) { e.st = { ...e.st, atk: e.st.atk * 1.25 }; e.tpl = { ...e.tpl, speed: e.tpl.speed * 1.2 }; ui.log('Вождь орды в ярости: бьёт сильнее и двигается быстрее.'); }
    }
    if (e.state === 'idle' || e.state === 'return') e.state = 'march';
    const passive = role === 'ram' || role === 'bomber' || role === 'healer' || role === 'necro' || (role === 'runner' && !e.woke);
    if (role === 'runner' && hurt) e.woke = true;
    if (e.state === 'chase' || e.state === 'windup') {
      if (passive) { e.state = 'march'; return; }
      e.spawn.x = e.pos.x; e.spawn.z = e.pos.z;                // поводок считается от текущего места: погоня не обрывается сама
      if (!heroOk || dH > 17) { e.state = 'march'; return; }   // потерял героя: назад к воротам или замку
      if (role === 'chief' && e.state === 'chase') {
        e.strikeT -= dt;
        if (e.strikeT <= 0 && dH < C.chief.strikeRadius + 1.5) {                       // тяжёлый удар: заметный замах и красный круг
          e.state = 'cstrike'; e.castT = C.chief.strikeWindup; e.strikeT = C.chief.strikeEvery;
          e.actor.attack(C.chief.strikeWindup); face(e, P.pos.x, P.pos.z);
          vfx.ring(e.pos, 0xff3a2a, C.chief.strikeRadius, C.chief.strikeRadius * 0.96, C.chief.strikeWindup, 0.16, 3.2);
          vfx.ring(e.pos, 0xff8a4a, 0.4, C.chief.strikeRadius, C.chief.strikeWindup, 0.14, 2.2);
          sfx.play('roar');
        }
      }
      return;
    }
    if (e.state === 'cstrike') {
      e.castT -= dt; e.actor.setState('idle');
      if (e.castT <= 0) {
        e.state = 'chase';
        vfx.ring(e.pos, 0xffd0a0, 0.6, C.chief.strikeRadius + 0.6, 0.35); vfx.kick(0.6);
        if (dH <= C.chief.strikeRadius + 0.5 && !P.dead) W.damagePlayer(e.st.atk * C.chief.strikePower);
      }
      return;
    }
    const aggro = role === 'shooter' ? C.shooter.aggro : Math.max(6.5, e.tpl.aggro * 0.62);
    if (heroOk && !passive && (hurt || dH < aggro)) { e.state = 'chase'; e.spawn.x = e.pos.x; e.spawn.z = e.pos.z; return; }
    // рубеж, к которому сейчас идёт боец: ворота, пока стоят и он снаружи с севера, иначе замок
    const toGate = !st.gateDown && e.at === 'north' && e.pos.z < Z(GATE.z);
    const ox = toGate ? X(GATE.x) : X(BANNER.x), oz = toGate ? Z(GATE.z) : Z(BANNER.z), dObj = Math.hypot(e.pos.x - ox, e.pos.z - oz), what = toGate ? 'gate' : 'banner';
    const strike = (wgt, shot) => {                            // удар по рубежу с замахом; shot — выстрел издалека
      e.state = 'siege'; face(e, ox, oz);
      if (e.hitT >= 0) { e.hitT -= dt; if (e.hitT < 0) { hitObjective(e, what, wgt); if (shot) vfx.streak?.({ x: e.pos.x, y: 1.4, z: e.pos.z }, new THREE.Vector3(ox - e.pos.x, 0, oz - e.pos.z).normalize(), Math.max(2, dObj - 2), 0.16, 0xffc070, 0.25); } }
      else { e.actor.setState('idle'); if (e.cd <= 0) { e.actor.attack(e.tpl.windup + 0.15); e.hitT = e.tpl.windup + 0.15; e.cd = e.tpl.attackInterval + 0.4; } }
    };
    const support = (role === 'healer' || role === 'necro') && st.fighters > 0;          // один в поле: знахарка и некромант идут в бой сами
    if (role === 'shooter' && dObj < C.shooter.stand) return strike(C.shooter.weight, true);
    if (support && dObj < C[role].stand) {
      e.state = 'siege'; e.actor.setState('idle'); face(e, ox, oz);
      if (e.roleT <= 0 && role === 'healer') {
        e.roleT = C.healer.every; let any = false;
        for (const m of st.alive) if (m !== e && m.hp < m.st.hp && Math.hypot(m.pos.x - e.pos.x, m.pos.z - e.pos.z) < C.healer.radius) { m.hp = Math.min(m.st.hp, m.hp + m.st.hp * C.healer.part); m.lastHp = m.hp; vfx.ring(m.pos, 0x7dff8a, 0.4, 1.8, 0.5); any = true; }
        if (any) { e.actor.attack(0.5); vfx.ring(e.pos, 0x7dff8a, 0.6, C.healer.radius, 0.7, 0.14, 1.6); }
      }
      if (e.roleT <= 0 && role === 'necro') {
        e.roleT = C.necro.every;
        const mine = st.alive.filter((m) => m.owner2 === e).length;
        if (mine < C.necro.cap) { e.actor.attack(0.7); vfx.ring(e.pos, 0xb060ff, 0.6, 5, 0.7); sfx.play('roar'); for (let i = 0; i < Math.min(C.necro.count, C.necro.cap - mine); i++) spawnOne({ at: e.at, type: 'skel_minion', look: 'servant' }, i, e); }
      }
      return;
    }
    const atGate = toGate && e.wp === 2 && dObj < 7.5;        // дошёл до площадки перед закрытыми воротами
    const atKeep = !toGate && dObj < KEEP.reach;
    if (atGate || atKeep) {
      if (role === 'bomber') {                                 // запал: красное кольцо сжимается, затем взрыв
        e.state = 'siege'; e.actor.setState('idle'); face(e, ox, oz);
        if (e.fuse === undefined) { e.fuse = C.bomber.fuse; vfx.ring(e.pos, 0xff3a2a, C.bomber.radius, 0.6, C.bomber.fuse, 0.16, 3); sfx.play('click'); }
        e.fuse -= dt;
        if (e.fuse <= 0) {
          hitObjective(e, what, C.bomber.weight);
          vfx.burst?.(e.pos, { n: 40, y: 1, color: [2.4, 1.2, 0.4], speed: 8, up: 5, life: 0.7, size: 0.45, grav: 7, radius: 1 }); vfx.ring(e.pos, 0xffb060, 0.6, C.bomber.radius + 1, 0.4); vfx.kick(0.5); sfx.play('roar');
          if (dH < C.bomber.radius && !P.dead) W.damagePlayer(e.st.atk * C.bomber.power);
          dieQuiet(e);
        }
        return;
      }
      return strike();
    }
    e.state = 'march'; e.hitT = -1;
    if (role === 'bomber' && e.roleT <= 0) { e.roleT = 0.55; vfx.ring(e.pos, 0xff7a3a, 0.3, 1.1, 0.4); }      // подрывника видно издалека
    while (e.wp < e.route.length - 1 && Math.hypot(e.pos.x - e.route[e.wp].x, e.pos.z - e.route[e.wp].z) < 1.3) e.wp++;
    move(e, e.route[e.wp], e.tpl.speed * 0.8 * (C[role]?.speed ?? 1), dt);
  }

  // ----- интерфейс: HUD, итог, окно «Подземелья» -----
  const icon = (id, size = 18) => { const c = document.createElement('canvas'); c.width = c.height = size * 2; c.style.cssText = `width:${size / 16}em;height:${size / 16}em;vertical-align:-0.25em;margin-right:.25em`; try { paintIcon(c.getContext('2d'), id, size, size, size * 1.8); } catch { /* значка нет: останется текст */ } return c; };
  const root = document.getElementById('hud') ?? document.body;
  const panelCss = '';                                        // облик панелей задаёт класс skin-panel из css/skin.css
  const hud = document.createElement('div');
  hud.id = 'castle-hud'; hud.className = 'skin-panel';
  hud.style.cssText = `position:absolute;left:50%;top:5.2em;transform:translateX(-50%);padding:.4em .9em .5em;${panelCss}text-align:center;pointer-events:none;display:none;z-index:11;min-width:21em`;
  hud.innerHTML = '<div data-line style="font-weight:600;letter-spacing:.02em"></div><div style="display:flex;gap:1.2em;justify-content:center;margin-top:.3em;font-size:.92em"><span data-foes></span><span data-gate></span><span data-flag></span></div><div data-note style="margin-top:.3em;font-size:.9em;color:#ffd9a0;min-height:1.2em"></div>';
  root.appendChild(hud);
  const hLine = hud.querySelector('[data-line]'), hFoes = hud.querySelector('[data-foes]'), hGate = hud.querySelector('[data-gate]'), hFlag = hud.querySelector('[data-flag]'), hNote = hud.querySelector('[data-note]');
  hFoes.append(icon('bossquest'), document.createElement('b')); hGate.append(icon('gate'), document.createElement('b')); hFlag.append(icon('quest'), document.createElement('b'));
  const startBtn = document.createElement('button');
  startBtn.type = 'button'; startBtn.textContent = 'Начать оборону'; startBtn.className = 'btn gold';
  startBtn.style.cssText = 'position:absolute;left:50%;bottom:27%;transform:translateX(-50%);padding:.55em 1.4em;font-size:1.1em;cursor:pointer;display:none;z-index:12;pointer-events:auto';
  startBtn.addEventListener('click', () => begin());
  root.appendChild(startBtn);
  const pct = (v) => `${Math.ceil(v * 100)}%`;
  function showHud() {
    const total = C.waves.length, foes = alive().length + st.pending.reduce((s, g) => s + g.n, 0);
    hLine.textContent = st.phase === 'ready' ? 'Защита замка · осмотрите двор' : st.phase === 'pause' ? `Защита замка · волна ${st.wave + 1} отбита` : `Защита замка · волна ${Math.min(st.wave + 1, total)} из ${total}`;
    hFoes.lastChild.textContent = `Врагов: ${foes}`;
    hGate.lastChild.textContent = st.gateDown ? 'Ворота пали' : `Ворота ${pct(st.gate)}`; hGate.style.color = st.gateDown ? '#ff9a8a' : st.gate < 0.35 ? '#ffc48a' : '';
    hFlag.lastChild.textContent = `Замок ${pct(st.banner)}`; hFlag.style.color = st.banner < 0.35 ? '#ff9a8a' : '';
    const next = C.waves[st.phase === 'ready' ? 0 : st.wave + 1];
    hNote.textContent = st.phase === 'ready' ? `Первая волна придёт ${DIR_NAME[C.waves[0].from[0]]}. Начните оборону у замка.`
      : st.phase === 'pause' && next ? `Следующая волна через ${Math.ceil(C.pause - st.t)} с · ${next.from.map((d) => DIR_NAME[d]).join(' и ')}`
        : st.phase === 'fight' && st.gateDown ? 'Первый рубеж потерян: держите замок' : '';
  }
  const result = document.createElement('div');
  result.style.cssText = `position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(26em,88vw);padding:1.3em 1.5em 1.2em;${panelCss}text-align:center;display:none;z-index:25;pointer-events:auto`;
  result.className = 'skin-panel riveted';
  root.appendChild(result);
  const btnCss = 'margin:.3em;cursor:pointer;';
  function showResult(win, why) {
    const r = C.reward;
    result.innerHTML = `<h3 style="margin:0 0 .4em;font-size:1.6em;color:${win ? '#f0d79a' : '#ff9a8a'}">${win ? 'Замок выстоял' : 'Оборона пала'}</h3>
      <p style="margin:.2em 0">${why}</p><p style="margin:.2em 0;color:#cfc7b2">Достигнута волна ${st.reached} из ${C.waves.length}</p>
      <p style="margin:.4em 0 .8em;color:#bfe6a8;min-height:1.2em">${win ? (st.rewardNow ? `Награда: ${r.coins} монет, ${r.xp} опыта, ${r.sp} SP` : 'Награда за этот забег уже получена') : ''}</p>
      <button type="button" class="btn" data-a="city" style="${btnCss}">Вернуться в город</button><button type="button" class="btn gold" data-a="again" style="${btnCss}">Повторить</button>`;
    result.style.display = 'block';
  }
  result.addEventListener('click', (ev) => { const a = ev.target.closest('button')?.dataset.a; if (!a) return; result.style.display = 'none'; if (a === 'again') retry(); else leave(); });

  const win = document.createElement('div');
  win.id = 'dungeons-win'; win.className = 'skin-panel riveted'; win.setAttribute('role', 'dialog'); win.setAttribute('aria-label', 'Подземелья');
  win.style.cssText = `position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(34em,92vw);max-height:86vh;overflow:auto;padding:1.1em 1.3em 1.2em;${panelCss}display:none;z-index:24;pointer-events:auto`;
  root.appendChild(win);
  const modeCss = 'flex:1;padding:.55em .7em;';
  function renderWin(focus) {
    const here = inCity(), can = here && !!FILES.m_town && !!FILES.m_dungeon;
    win.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.7em"><h3 style="margin:0;font-size:1.45em;color:#f0d79a">Подземелья</h3><button type="button" class="x" data-a="close" aria-label="Закрыть">×</button></div>
      <section class="skin-well" style="padding:.8em .9em">
        <h4 style="margin:0 0 .3em;font-size:1.2em">Защита замка</h4>
        <p style="margin:0 0 .6em;color:#d9d2c0">Цель: отразить ${C.waves.length} волн и сохранить замок гарнизона. Главные ворота держат первый удар; если они падут, бой продолжается во дворе. Лазутчики обходят стену с востока. Среди врагов есть стрелки, подрывники, знахарки, щитоносцы, некромант и тараны; последним приходит вождь орды.</p>
        <div style="display:flex;gap:.6em;margin-bottom:.7em">
          <div class="skin-well" style="${modeCss}box-shadow:inset 0 0 0 1px #c9a45c"><b>Соло · 1 игрок</b><br><span style="font-size:.9em;color:#cfc7b2">Доступно</span></div>
          <div class="skin-well" style="${modeCss}opacity:.5" aria-disabled="true"><b>С друзьями · до 5 игроков</b><br><span style="font-size:.9em;color:#cfc7b2">Пока недоступно</span></div>
        </div>
        <button type="button" class="btn gold" data-a="solo" ${can ? '' : 'disabled'} style="margin:0;font-size:1.05em">Войти соло</button>
        <span style="margin-left:.7em;font-size:.9em;color:#ffd9a0">${can ? '' : here ? 'Нужны модели замка: игра запущена без них.' : 'Вход у коменданта в Причале Ветров'}</span>
      </section>
      <section class="skin-well" style="margin-top:.7em;padding:.7em .9em">
        <h4 style="margin:0 0 .3em;font-size:1.1em">Костяные чертоги</h4>
        <p style="margin:0;color:#cfc7b2">Сто скелетов в залах и коридорах, затем Повелитель костей. На время спуска открыты все умения класса. Вход у смотрителя Прохора на площади.</p>
      </section>`;
  }
  function openWindow(focus) { ui.closeAll?.(); document.getElementById('menu')?.classList.add('hidden'); renderWin(focus); win.style.display = 'block'; sfx.play('click'); }
  const closeWindow = () => { win.style.display = 'none'; };
  win.addEventListener('click', (ev) => { const a = ev.target.closest('button')?.dataset.a; if (a === 'close') closeWindow(); else if (a === 'solo') { closeWindow(); enter(); } });
  window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && win.style.display !== 'none') { closeWindow(); ev.stopPropagation(); } }, true);
  { const menu = document.getElementById('menu'); if (menu) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Подземелья'; b.addEventListener('click', () => openWindow(false)); const help = menu.querySelector('[data-win="help"]'); menu.insertBefore(b, help ?? null); } }

  // ----- комендант у казармы -----
  const NPC = { x: 68.8, z: -27.6 };
  let npcActor = null;
  try { npcActor = new Actor('npc_knight'); npcActor.root.position.set(NPC.x, 0, NPC.z); npcActor.root.rotation.y = Math.atan2(-1, 0.35); scene.add(npcActor.root); } catch (err) { console.warn('Комендант не появился:', err); }
  world.obst.add(NPC.x, NPC.z, 0.8);
  W.clickable({ kind: 'castle_npc', x: NPC.x, z: NPC.z, reach: 3.4 }, NPC.x, NPC.z, 1.3, 3);

  // ----- вход, старт, итог, повтор, выход -----
  async function enter() {
    if (G.castle || G.dng || st.building) return;
    ui.closeAll?.();
    if (!st.built) { ui.banner('Гарнизон открывает ворота замка…'); st.building = build(); try { await st.building; } catch (err) { console.warn('Замок не собрался:', err); ui.log('Замок не загрузился.'); st.building = null; return; } st.building = null; }
    st.back = { x: P.pos.x, z: P.pos.z };
    G.castle = true;
    reset();
    ui.refresh?.(); ui.banner('Защита замка · осмотрите двор');
    ui.log('Осмотрите двор и начните оборону у замка. Ворота на севере, калитка на востоке, выход в город за спиной.');
  }
  function reset() {
    clearMobs(); restoreGate();
    st.phase = 'ready'; st.wave = 0; st.t = 0; st.pending = []; st.rewarded = false; st.rewardNow = false; st.reached = 0;
    P.pos.set(X(START.x), 0, Z(START.z)); P.hasMove = false; P.target = null; P.interact = null;
    W.focus.copy(P.pos);                                     // камера сразу над двором, без пролёта через весь мир
    if (P.dead) { P.dead = false; P.actor.revive?.(); }
    P.hp = P.stats.maxHp; P.mp = P.stats.maxMp;
    lastOk.copy(P.pos);
    hud.style.display = 'block'; result.style.display = 'none'; showHud();
  }
  function begin() { if (!G.castle || st.phase !== 'ready') return; startBtn.style.display = 'none'; startWave(0); }
  function finish(won, why) {
    if (st.phase === 'won' || st.phase === 'lost') return;
    st.phase = won ? 'won' : 'lost'; st.pending = [];
    st.rewardNow = won && !st.rewarded;
    if (st.rewardNow) { st.rewarded = true; P.coins += C.reward.coins; W.gainXp(C.reward.xp, C.reward.sp); sfx.play('quest'); W.save(); }
    ui.banner(won ? 'Замок выстоял' : 'Оборона пала');
    showHud(); showResult(won, why);
  }
  function retry() { if (!G.castle) { enter(); return; } reset(); }
  function exit(silent) {
    if (!G.castle) return;
    G.castle = false;
    clearMobs(); st.phase = 'off'; st.pending = [];
    hud.style.display = 'none'; startBtn.style.display = 'none';
    if (!silent) { result.style.display = 'none'; if (P.dead) { P.dead = false; P.actor.revive?.(); P.hp = P.stats.maxHp; P.mp = P.stats.maxMp; } P.pos.set(st.back.x + 1.5, 0, st.back.z + 2); P.hasMove = false; P.target = null; P.interact = null; W.focus.copy(P.pos); ui.banner('Вы вернулись в город'); }
    ui.refresh?.(); W.save();
  }
  function leave() { if (G.castle) exit(false); }

  // ----- каждый кадр -----
  const lastOk = new THREE.Vector3(X(START.x), 0, Z(START.z)); let tick = 0;
  const allowed = (x, z) => { const lx = x - C.ox, lz = z - C.oz; return lx > -29.8 && lx < 45 && lz > -72 && lz < 29.2 && !(lx > 30.6 && lz > -5) && !(lx < -22 && lz < -30.6); };
  function update(dt) {
    if (npcActor && Math.abs(W.focus.x - NPC.x) < 70 && Math.abs(W.focus.z - NPC.z) < 70) npcActor.update(dt);
    if (!G.castle) return;
    if (Math.hypot(P.pos.x - C.ox, P.pos.z - C.oz) > 300) { exit(true); return; }           // героя унесло (возрождение у костра, телепорт)
    if (allowed(P.pos.x, P.pos.z)) lastOk.copy(P.pos); else { P.pos.copy(lastOk); P.hasMove = false; }
    st.alive = alive(); st.guards = st.alive.filter((e) => e.role === 'guard'); st.fighters = st.alive.filter((e) => e.role !== 'healer' && e.role !== 'necro' && !e.owner2).length;
    for (const e of st.alive) drive(e, dt);
    startBtn.style.display = st.phase === 'ready' && Math.hypot(P.pos.x - X(BANNER.x), P.pos.z - Z(BANNER.z)) < 13 ? 'block' : 'none';
    if (st.phase === 'fight') {
      st.t += dt;
      for (const g of st.pending) {
        if (g.warn && !st.warned.has(g) && st.t >= (g.delay || 0) - 5) { st.warned.add(g); ui.banner(g.warn); sfx.play('bell'); }
        if (!g.done && st.t >= (g.delay || 0)) { g.done = true; spawnGroup(g); }
      }
      st.pending = st.pending.filter((g) => !g.done);
      if (P.dead) finish(false, 'Герой пал в бою');
      else if (!st.pending.length && !alive().length) {
        if (st.wave >= C.waves.length - 1) finish(true, `Все ${C.waves.length} волн отражены, замок гарнизона уцелел`);
        else {
          st.phase = 'pause'; st.t = 0; sfx.play('quest');
          if (!st.gateDown) st.gate = Math.min(1, st.gate + C.repair.gate);
          st.banner = Math.min(1, st.banner + C.repair.keep);                           // гарнизон чинит то, что уцелело
          ui.banner(`Волна ${st.wave + 1} отбита · гарнизон чинит укрепления`);
        }
      }
    } else if (st.phase === 'pause') {
      st.t += dt;
      if (P.dead) finish(false, 'Герой пал в бою');
      else if (st.t >= C.pause) startWave(st.wave + 1);
    }
    if (++tick % 6 === 0) showHud();
  }
  // Мини-карта: план замка, рубежи и стрелки направления следующей атаки
  function drawMini(x, mx, mz, u) {
    const px = (v) => mx(X(v)), pz = (v) => mz(Z(v)), blink = Math.floor(Date.now() / 420) % 2 === 0;
    x.fillStyle = '#2d3a26'; x.fillRect(0, 0, 4000, 4000);
    x.fillStyle = '#6f5a3c'; x.fillRect(px(-6), pz(-72), 12 * u, 42 * u); x.fillRect(px(36), pz(-66), 6 * u, 60 * u); x.fillRect(px(6), pz(-66), 36 * u, 6 * u);
    x.fillStyle = '#77736a'; x.fillRect(px(-HALF), pz(-HALF), HALF * 2 * u, HALF * 2 * u);
    x.fillStyle = '#8a857a'; x.fillRect(px(-HALF), pz(0), HALF * 2 * u, HALF * u);
    x.strokeStyle = '#d8d2c2'; x.lineWidth = 3 * u; x.strokeRect(px(-HALF), pz(-HALF), HALF * 2 * u, HALF * 2 * u);
    x.lineWidth = 1.6 * u; x.beginPath(); x.moveTo(px(-HALF), pz(0)); x.lineTo(px(-12), pz(0)); x.moveTo(px(12), pz(0)); x.lineTo(px(HALF), pz(0)); x.stroke();
    x.lineWidth = 4 * u; x.strokeStyle = st.gateDown ? '#2d3a26' : st.gate > 0.5 ? '#8fd47a' : st.gate > 0.2 ? '#ffc46a' : '#ff7a5a';
    x.beginPath(); x.moveTo(px(-3), pz(-HALF)); x.lineTo(px(3), pz(-HALF)); x.stroke();
    x.strokeStyle = '#77736a'; x.beginPath(); x.moveTo(px(HALF), pz(POSTERN.z - 2.4)); x.lineTo(px(HALF), pz(POSTERN.z + 2.4)); x.stroke();
    x.strokeStyle = '#8a857a'; x.beginPath(); x.moveTo(px(-2.5), pz(HALF)); x.lineTo(px(2.5), pz(HALF)); x.stroke();
    try { paintIcon(x, 'gate', px(GATE.x), pz(GATE.z - 5), 13); paintIcon(x, 'quest', px(BANNER.x), pz(BANNER.z), 15); } catch { /* без значков */ }
    const dirs = st.phase === 'ready' ? C.waves[0].from : st.phase === 'pause' ? C.waves[st.wave + 1]?.from ?? [] : st.phase === 'fight' ? [...new Set(st.pending.map((g) => g.at))] : [];
    if (blink) for (const d of dirs) {
      const [ax, az, dx, dz] = d === 'north' ? [0, -46, 0, 1] : [44, -12, -1, 0];
      x.fillStyle = '#ff5a3c'; x.strokeStyle = '#2a0c06'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(px(ax + dx * 7), pz(az + dz * 7)); x.lineTo(px(ax - dz * 4 - dx * 2), pz(az + dx * 4 - dz * 2)); x.lineTo(px(ax + dz * 4 - dx * 2), pz(az - dx * 4 - dz * 2)); x.closePath(); x.fill(); x.stroke();
    }
  }
  function onKill() { showHud(); }
  // Куда вести стрелки-подсказки: к замку до старта, иначе к ближайшему врагу
  function target() {
    if (st.phase === 'ready') return { x: X(BANNER.x), z: Z(BANNER.z + KEEP.r + 1.5) };
    let best = null, bd = 1e9; for (const e of alive()) { const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z); if (d < bd) { bd = d; best = e.pos; } } return best;
  }
  api = { enter, exit, leave, update, begin, retry, openWindow, onKill, target, drawMini, breakGate, spawn: spawnGroup, state: st, config: C };
  W.castle = api; W.castleUpdate = update;
  if (window.__game) window.__game.castle = api;             // для проверок из консоли и tools/smoke.mjs
  return api;
}
export function castleMini(x, mx, mz, u) { api?.drawMini(x, mx, mz, u); }
export const castleBannerAction = () => (api?.state.phase === 'ready' ? 'Начать оборону' : api?.state.phase === 'fight' || api?.state.phase === 'pause' ? 'Последний рубеж' : 'Осмотреть');
