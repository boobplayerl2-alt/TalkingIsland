// ============================================================================
//  ПОДЗЕМЕЛЬЕ «Костяные чертоги»: полигон для проверки боя и умений.
//  Вход: Прохор в городе. При входе герой получает все умения своего класса (при выходе они
//  возвращаются к изученным). Сто скелетов в комнатах и широких коридорах, затем открывается зал босса.
//  Стены, пол и реквизит: набор KayKit Dungeon (models/m_dungeon.glb). Скелеты: набор KayKit Skeletons.
//  Подземелье стоит далеко за краем моря, собирается при первом входе.
// ============================================================================
import * as THREE from 'three';
import { FILES, loadProp } from './assets.js';
import { SKILLS, BOSSES, CONFIG, QUALITY, rollGear } from './data.js';
import { TIERS, tierById, tierOpen, markWon, applyTier, fmtTime } from './trials.js';

export const DNG = {
  ox: 4000, oz: 0, cell: 6, need: 100,
  // Комнаты и коридоры в клетках: [x, z, ширина, глубина]. Север вверху (z меньше), вход внизу.
  rects: {
    start: [4, 36, 7, 6], c1: [6, 31, 3, 5], A: [2, 22, 11, 9], c2: [13, 25, 6, 3], B: [19, 21, 11, 10], c3: [23, 15, 3, 6],
    C: [17, 6, 13, 9], c4: [11, 9, 6, 3], D: [1, 5, 10, 10], c5: [4, 0, 3, 5], boss: [-2, -14, 15, 14],
  },
  // Кто где стоит: [место, тип, сколько]. В сумме ровно need.
  mobs: [
    ['A', 'skel_minion', 12], ['A', 'skel_warrior', 8], ['c2', 'skel_minion', 2],
    ['B', 'skel_minion', 8], ['B', 'skel_warrior', 9], ['B', 'skel_rogue', 7], ['c3', 'skel_rogue', 2],
    ['C', 'skel_warrior', 10], ['C', 'skel_rogue', 8], ['C', 'skel_mage', 8], ['C', 'skel_golem', 2], ['c4', 'skel_mage', 2],
    ['D', 'skel_warrior', 7], ['D', 'skel_rogue', 6], ['D', 'skel_mage', 6], ['D', 'skel_golem', 3],
  ],
};
const S = DNG.cell / 4;                                        // плитка набора 4×4, клетка 6×6
const key = (cx, cz) => cx + ',' + cz;
const cells = new Map();                                       // клетка → имя комнаты
for (const [name, [x0, z0, w, h]] of Object.entries(DNG.rects)) for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + h; z++) if (!cells.has(key(x, z))) cells.set(key(x, z), name);
const wx = (cx) => DNG.ox + (cx + 0.5) * DNG.cell, wz = (cz) => DNG.oz + (cz + 0.5) * DNG.cell;
const roomAt = (x, z) => cells.get(key(Math.floor((x - DNG.ox) / DNG.cell), Math.floor((z - DNG.oz) / DNG.cell)));
const center = (name) => { const [x0, z0, w, h] = DNG.rects[name]; return { x: DNG.ox + (x0 + w / 2) * DNG.cell, z: DNG.oz + (z0 + h / 2) * DNG.cell }; };
export const DNG_SPAWN = (() => { const c = center('start'); return { x: c.x, z: c.z + 6 }; })();

export function createDungeon(ctx) {
  const { scene, world, P, G, ui, vfx, sfx, makeEnemy, recalc, save, clickable, sun, hemiLight, renderer, W } = ctx;
  const st = { built: false, kills: 0, gateOpen: false, boss: null, enraged: false, gateObst: [], gateMeshes: [], back: null, mobs: [], portalReady: false, tier: 'normal', t0: 0 };
  let rngS = 7;
  const rng = () => { rngS = (rngS * 16807) % 2147483647; return rngS / 2147483647; };
  const heroLight = new THREE.PointLight(0xffc890, 0, 46, 1.4);
  scene.add(heroLight);
  const hud = document.createElement('div');
  hud.className = 'skin-panel dng-hud';
  hud.style.display = 'none';
  (document.getElementById('hud') ?? document.body).appendChild(hud);
  const showHud = () => {
    const T = tierById(st.tier), done = Math.min(st.kills, DNG.need);
    const line = st.boss ? (st.boss.hp > 0 ? 'Зал Повелителя костей' : 'Чертоги пройдены') : `Повержено ${done} из ${DNG.need}`;
    hud.style.setProperty('--tc', T.color);
    hud.innerHTML = `<span class="sh-tier">${T.short}</span><div><b>Костяные чертоги</b><span>${line}</span><i class="sh-bar"><i style="width:${st.boss ? (st.boss.hp > 0 ? 100 * st.boss.hp / st.boss.st.hp : 0) : 100 * done / DNG.need}%"></i></i></div>`;
    hud.classList.toggle('boss', !!st.boss && st.boss.hp > 0);
  };

  // Внутри ли точка: клетка пола, а пока ворота закрыты, коридор к боссу и его зал недоступны
  const inside = (x, z) => { const r = roomAt(x, z); return !!r && (st.gateOpen || (r !== 'boss' && r !== 'c5')); };

  // ----- сборка: пол, стены, факелы, реквизит -----
  async function build() {
    const lib = await loadProp(FILES.m_dungeon);
    lib.scene.updateMatrixWorld(true);
    const inst = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), E = new THREE.Euler();
    const put = (name, x, z, ry = 0, sx = S, sy = S, y = 0) => {
      if (!inst.has(name)) inst.set(name, []);
      inst.get(name).push(new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), Sc.set(sx, sy, sx)));
    };
    const block = (x, z, r) => world.obst.add(x, z, r, true);
    const torch = (x, z) => { put('torch_lit', x, z, 0, 1.5, 1.5); world.emitters.push({ kind: 'fire', x, z }); };
    const H = DNG.cell / 2;
    let n = 0;
    for (const [k, room] of cells) {
      const [cx, cz] = k.split(',').map(Number), x = wx(cx), z = wz(cz);
      put((cx * 7 + cz * 13) % 29 === 0 ? 'floor_tile_large_rocks' : 'floor_tile_large', x, z, ((cx + cz) % 4) * Math.PI / 2);
      for (const [dx, dz, ry] of [[0, -1, 0], [0, 1, 0], [-1, 0, Math.PI / 2], [1, 0, Math.PI / 2]]) {
        if (cells.has(key(cx + dx, cz + dz))) continue;
        const ex = x + dx * H, ez = z + dz * H, south = dz === 1;
        const kind = south ? 'wall' : ['wall', 'wall', 'wall_cracked', 'wall', 'wall_arched', 'wall', 'wall_pillar'][(n++) % 7];
        put(kind, ex + dx * 0.6, ez + dz * 0.6, ry, S, south ? S * 0.22 : S);                    // южные стены низкие, чтобы не закрывали героя от камеры
        for (const t of [-1.6, 1.6]) block(ex + dx * 1.3 + (dz ? t : 0), ez + dz * 1.3 + (dx ? t : 0), 1.9);
        if (dz === -1 && (cx * 3 + cz) % 4 === 0) { torch(ex - 1.2, ez + 1.1); if (room !== 'start' && rng() < 0.5) put('banner_patternA_red', ex + 1.4, ez + 0.55, 0, 1.4, 1.4, 1.6); }
      }
    }
    // колонны и обломки в комнатах
    for (const [name, [x0, z0, w, h]] of Object.entries(DNG.rects)) {
      if (name[0] === 'c' || name === 'start') continue;
      const big = name === 'boss';
      for (const [fx, fz] of big ? [[0.2, 0.22], [0.8, 0.22], [0.2, 0.78], [0.8, 0.78], [0.5, 0.12]] : [[0.27, 0.3], [0.73, 0.3], [0.27, 0.72], [0.73, 0.72]]) {
        const x = DNG.ox + (x0 + w * fx) * DNG.cell, z = DNG.oz + (z0 + h * fz) * DNG.cell;
        put(big ? 'pillar_decorated' : 'pillar', x, z, 0, S * 1.15, S * 1.15); block(x, z, 1.7); torch(x, z + 2.1);
      }
      const props = ['barrel_large', 'crates_stacked', 'rubble_half', 'keg', 'table_medium_broken', 'trunk_large_A', 'barrel_small_stack', 'bed_frame', 'coin_stack_large', 'sword_shield_broken'];
      for (let i = 0; i < (big ? 6 : 7); i++) {
        const side = i % 3, x = DNG.ox + (x0 + (side === 0 ? 0.08 : side === 1 ? 0.92 : 0.15 + rng() * 0.7) * w) * DNG.cell, z = DNG.oz + (z0 + (side === 2 ? 0.07 : 0.15 + rng() * 0.7) * h) * DNG.cell;
        if (!inside(x, z) && !big) continue;
        const p = props[Math.floor(rng() * props.length)];
        put(p, x, z, rng() * 6.28, 1.15, 1.15); block(x, z, p === 'rubble_half' ? 2.3 : 1.4);
      }
    }
    { const c = center('start'); put('stairs_wide', c.x, c.z + 14.5, Math.PI, 1.2, 1.2); torch(c.x - 7, c.z + 12); torch(c.x + 7, c.z + 12); }
    // ворота зала босса: решётки поперёк коридора, убираются после сотого скелета
    { const [x0, z0, w] = DNG.rects.c5, gz = DNG.oz + (z0 + 4.6) * DNG.cell;
      for (let i = 0; i < w; i++) { const x = wx(x0 + i); st.gateObst.push(block(x - 1.6, gz, 2), block(x + 1.6, gz, 2)); const m4 = new THREE.Matrix4().compose(V.set(x, 0, gz), Q.identity(), Sc.set(S, S, S)); st.gateMeshes.push(['wall_gated', m4]); } }
    const mats = new Map(), dark = (m) => { if (!mats.has(m)) { const c = m.clone(); c.envMapIntensity = 0.12; mats.set(m, c); } return mats.get(m); };      // без отсветов неба: свет дают факелы и фонарь героя
    const mk = (name, list) => { const node = lib.scene.getObjectByName(name), out = []; if (!node) { console.warn('В наборе подземелья нет детали', name); return out; }
      node.traverse((o) => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, dark(o.material), list.length); list.forEach((m, i) => im.setMatrixAt(i, M.multiplyMatrices(m, o.matrixWorld))); im.castShadow = name !== 'floor_tile_large'; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); out.push(im); });
      return out; };
    for (const [name, list] of inst) mk(name, list);
    st.gate = mk('wall_gated', st.gateMeshes.map((g) => g[1]));
    // выход: лестница у южной стены стартовой комнаты
    const c = center('start'), px = c.x, pz = c.z + 12.5;
    clickable({ kind: 'portal', x: px, z: pz }, px, pz, 2.6, 4);
    st.built = true;
  }

  // ----- монстры -----
  function clearMobs() {
    for (const e of [...G.enemies]) if (e.dng || e.tpl.dngSummon) { e.dng = true; if (e.state !== 'dead') { e.hp = 0; e.state = 'dead'; e.deadT = 99; if (e.actor) e.actor.root.visible = false; if (e.bar) e.bar.visible = false; } else e.deadT = 99; }
    st.boss = null; st.enraged = false;
  }
  function populate() {
    rngS = 11 + Math.floor(Math.random() * 1000);
    const T = tierById(st.tier), L = Math.max(2, Math.min(10, P.level)) + T.lvl;
    for (const [room, type, count] of DNG.mobs) {
      const [x0, z0, w, h] = DNG.rects[room];
      for (let i = 0; i < count; i++) {
        const x = DNG.ox + (x0 + 0.7 + rng() * (w - 1.4)) * DNG.cell, z = DNG.oz + (z0 + 0.7 + rng() * (h - 1.4)) * DNG.cell;
        const e = makeEnemy(type, L, x, z, 'dng', { dng: true, last: new THREE.Vector3(x, 0, z) });
        e.spawn = { x, z }; applyTier(e, T);
      }
    }
  }
  function openGate() {
    st.gateOpen = true;
    for (const o of st.gateObst) world.obst.remove(o);
    st.gateGone = true;
    for (const m of st.gate) m.visible = false;
    const T = tierById(st.tier), c = center('boss'), L = Math.max(2, Math.min(10, P.level)) + T.lvl;
    const e = makeEnemy('bonelord', L, c.x, c.z - 8, 'dng', { boss: true, dng: true, last: new THREE.Vector3(c.x, 0, c.z - 8) });
    e.st = { ...e.st, hp: 900 + 520 * L, atk: 9 + 3.4 * L, def: 2 + L }; e.hp = e.st.hp;         // сила босса подстраивается под уровень героя
    e.tpl = { ...BOSSES.bonelord };
    applyTier(e, T);
    st.boss = e;
    ui.banner('Ворота открыты: Повелитель костей ждёт'); sfx.play('bell'); vfx.kick(0.6);
    const g = center('c5'); vfx.pillar(new THREE.Vector3(g.x, 0, g.z + 12), 3, 16, 0xa8e0ff, 1.2);
  }

  // ----- вход и выход -----
  async function enter(tier) {
    if (G.dng) return;
    st.tier = tier && tierOpen(P, 'dng', tier) ? tier : 'normal';
    if (!FILES.m_dungeon) { ui.log('Подземелье доступно только в игре, запущенной с компьютера: на этой странице нет его моделей.'); return; }
    ui.closeAll();
    if (!st.built) { ui.banner('Спуск в Костяные чертоги…'); try { await build(); } catch (err) { console.warn('Подземелье не собралось:', err); ui.log('Подземелье не загрузилось.'); return; } }
    st.back = { skills: [...P.skills], bar: [...P.bar], pos: { x: P.pos.x, z: P.pos.z } };
    G.dngBackup = { skills: st.back.skills, bar: st.back.bar };                         // в сохранение идут изученные умения, а не выданные
    const all = Object.keys(SKILLS).filter((id) => !SKILLS[id].cls || SKILLS[id].cls === P.clsId);
    P.skills = all;
    const active = all.filter((id) => SKILLS[id].type && SKILLS[id].type !== 'passive' && !st.back.bar.includes(id));
    P.bar = [...st.back.bar]; for (let i = 0; i < P.bar.length && active.length; i++) if (!P.bar[i]) P.bar[i] = active.shift();
    recalc(); P.hp = P.stats.maxHp; P.mp = P.stats.maxMp; P.cds = {};
    st.kills = 0; st.gateOpen = false;
    for (const m of st.gate) m.visible = true;
    if (st.gateGone) { st.gateObst = st.gateObst.map((o) => world.obst.add(o.x, o.z, o.r, true)); st.gateGone = false; }
    clearMobs(); populate();
    G.dng = true;
    P.pos.set(DNG_SPAWN.x, 0, DNG_SPAWN.z); P.hasMove = false; P.target = null;
    hud.style.display = 'flex'; st.t0 = performance.now(); showHud();
    ui.refresh(); ui.banner(`Костяные чертоги · ${tierById(st.tier).name}`);
    ui.log('Все умения класса выданы на время спуска. Повергните сто скелетов, чтобы открыть зал босса. Выход: лестница за спиной.');
  }
  function exit(silent) {
    if (!G.dng) return;
    G.dng = false; G.dngBackup = null;
    P.skills = st.back.skills; P.bar = st.back.bar; recalc();
    P.hp = Math.min(P.hp, P.stats.maxHp); P.mp = Math.min(P.mp, P.stats.maxMp);
    clearMobs();
    heroLight.intensity = 0; hud.style.display = 'none';
    if (!silent) { P.pos.set(st.back.pos.x, 0, st.back.pos.z + 2.5); P.hasMove = false; P.target = null; ui.banner('Вы вернулись в город'); }
    ui.refresh(); save();
  }

  // ----- каждый кадр -----
  const lastOk = new THREE.Vector3(DNG_SPAWN.x, 0, DNG_SPAWN.z);
  function update() {
    if (!G.dng) return;
    if (Math.abs(P.pos.x - DNG.ox) > 400) { exit(true); return; }                    // героя унесло из подземелья (возрождение у костра)
    if (inside(P.pos.x, P.pos.z)) lastOk.copy(P.pos); else { P.pos.copy(lastOk); P.hasMove = false; }
    for (const e of G.enemies) { if (!e.dng || e.state === 'dead' || e.leap) continue; if (inside(e.pos.x, e.pos.z)) e.last.copy(e.pos); else e.pos.copy(e.last); }
    heroLight.position.set(P.pos.x, 5.5, P.pos.z + 1.5); heroLight.intensity = 60;
    const b = st.boss;
    if (b && b.state !== 'dead' && (st.hudT = (st.hudT || 0) + 1) % 10 === 0) showHud();      // полоска здоровья босса
    if (b && b.state !== 'dead' && !st.enraged && b.hp < b.st.hp * 0.5) {
      st.enraged = true;
      b.tpl = { ...b.tpl, gap: 0.9, speed: b.tpl.speed * 1.25, cycle: ['bone_call', 'grave_circles', 'bone_leap', 'bone_sweep', 'bone_quake', 'rest_short', 'grave_circles', 'bone_leap', 'rest_long'] };
      b.st = { ...b.st, atk: b.st.atk * 1.25 };
      ui.banner('Повелитель костей в ярости'); vfx.ring(b.pos, 0xb060ff, 1, 16, 0.8); vfx.kick(0.7);
    }
    sun.intensity = 0.3; hemiLight.intensity = 0.42; renderer.toneMappingExposure = 0.95;
    scene.background.set(0x06060a); scene.fog.color.set(0x06060a); scene.fog.near = 45; scene.fog.far = 130;
  }
  function onKill(e) {
    if (e.boss) { showHud(); win(); return; }
    st.kills++; showHud();
    W?.daily?.track('skel', 1);
    if (st.kills === DNG.need && !st.gateOpen) openGate();
    else if (st.kills % 25 === 0 && st.kills < DNG.need) ui.banner(`Повержено ${st.kills} из ${DNG.need}`);
  }
  // Победа над Повелителем костей: на высокой сложности награда и гарантированная вещь, следующая ступень открывается
  function win() {
    const T = tierById(st.tier), i = TIERS.indexOf(T), time = fmtTime((performance.now() - st.t0) / 1000);
    ui.banner(`Костяные чертоги пройдены · ${T.name}`);
    W?.daily?.track('dng_boss', 1);
    const parts = [];
    if (T.prize >= 0) {
      const coins = Math.round(300 * T.reward); P.coins += coins; parts.push(`${coins} монет`);
      const g = rollGear(Math.min(P.level + 1, 10), P.clsId);
      if (g) { const it = W.makeItem(g.id, Math.max(T.prize, g.q)); if (P.bag.length < CONFIG.bagSize) { P.bag.push(it); parts.push(`<span style="color:${QUALITY[it.q][1]}">${it.name}</span>`); } else { P.coins += 150 * (it.q + 1); parts.push(`${it.name} (сумка полна, продано)`); } }
    }
    const first = markWon(P, 'dng', T.id);
    ui.log(`<b>Повелитель костей повержен</b> за ${time}.${parts.length ? ` Награда сложности: ${parts.join(', ')}.` : ''}${first && TIERS[i + 1] ? ` Открыта сложность «${TIERS[i + 1].name}».` : ''} Лестница у входа выведет в город.`);
    save(); ui.refresh();
  }
  // Куда вести стрелки-подсказки: к ближайшему живому скелету или к боссу
  function target() { let best = null, bd = 1e9; for (const e of G.enemies) { if (!e.dng || e.state === 'dead') continue; const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z); if (d < bd) { bd = d; best = e.pos; } } return best; }
  return { enter, exit, update, onKill, target, state: st, inside };
}
