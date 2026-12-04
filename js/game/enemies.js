// Враги и боссы: создание, поведение, атаки, гибель
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import { forgeProc } from '../forge.js';
import * as THREE from 'three';
import { rollElite, eliteTick, eliteOnHit, eliteOnDealt, eliteOnDeath } from '../elites.js';
import { CONFIG, ENEMY_TYPES, BOSSES, BOSS_MOVES, VULNERABLE_MULT, ITEMS, MATS, LAIRS, MAX_LEVEL, xpToNext, profGate, enemyStats, zoneAt, rollGear, CIRCUS } from '../data.js';
import { Actor } from '../assets.js';

export async function initEnemies(W) {
  const { rand, dist2, city, scene, packs, world, vfx, sfx, G, hitboxes, makeItem, cls, P, recalc, save, inCity, inSafe, questProgress, ui, shapeGroup,
    placeShape, inShape, flashShape, telegraph, floatAt } = W;
  Object.assign(W.impl, { makeEnemy, activate, deactivate, damageEnemy, gainXp, startMove, updateEnemy, spawnProjectile });

// ---------------------------------------------------------------------------
//  Враги. Запись о враге лёгкая; модель создаётся, когда герой рядом, и убирается, когда он далеко.
// ---------------------------------------------------------------------------
const barBg = new THREE.SpriteMaterial({ color: 0x140c0c, depthTest: false });
const barFg = new THREE.SpriteMaterial({ color: 0xd04a3c, depthTest: false });
const hitGeo = new THREE.CylinderGeometry(1, 1, 1, 8), hitMat = new THREE.MeshBasicMaterial({ visible: false }); W.hitGeo = hitGeo; W.hitMat = hitMat;

function makeEnemy(type, level, x, z, zone, extra = {}) {
  const tpl = ENEMY_TYPES[type] ?? BOSSES[type];
  const e = { type, tpl, level, st: enemyStats(type, level), zone, spawn: { x, z }, pos: new THREE.Vector3(x, 0, z), ry: rand(0, 6),
    state: 'idle', cd: rand(0, 1), windT: 0, wanderT: rand(1, 6), wander: null, stun: 0, deadT: 0, actor: null,
    skillT: 3, cycleI: 0, castT: 0, dir: new THREE.Vector3(0, 0, 1), vulnerable: false, ...extra };
  e.hp = e.st.hp;
  rollElite(e, extra);                                      // редкий враг рождается элитным: js/elites.js
  G.enemies.push(e);
  return e;
}
for (const p of packs) for (let i = 0; i < p.count; i++) makeEnemy(p.type, p.level, p.x + rand(-5, 5), p.z + rand(-5, 5), p.zone);
for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283, d = 11 + (i % 3) * 4; makeEnemy(['strongman', 'circuswolf', 'knifer', 'circuswolf'][i % 4], 4, CIRCUS.x + Math.cos(a) * d, CIRCUS.z + Math.sin(a) * d, 's1'); }
for (const [type, b] of Object.entries(BOSSES)) {
  if (b.dungeon) continue;                                  // босс подземелья появляется по счётчику
  const l = LAIRS[b.lair], e = makeEnemy(type, b.level, l.x, l.z, zoneAt(l.x, l.z), { boss: true });
  if ((G.bossNext[type] || 0) > Date.now()) { e.state = 'dead'; e.deadT = 99; e.hp = 0; }
}

function activate(e) {
  const actor = new Actor(e.tpl.model), tpl = e.tpl;
  actor.root.position.copy(e.pos);
  actor.root.rotation.y = e.ry;
  const hit = new THREE.Mesh(hitGeo, hitMat);
  hit.scale.set(tpl.radius * 1.3, tpl.height, tpl.radius * 1.3);
  hit.position.y = tpl.height / 2;
  hit.userData.enemy = e;
  actor.root.add(hit);
  hitboxes.push(hit);
  const bar = new THREE.Group(), bg = new THREE.Sprite(barBg), fg = new THREE.Sprite(barFg);
  bg.scale.set(1.9, 0.2, 1); fg.scale.set(1.8, 0.12, 1);
  bg.renderOrder = 10; fg.renderOrder = 11;
  bar.add(bg, fg);
  bar.position.y = tpl.height + 0.6;
  bar.visible = false;
  actor.root.add(bar);
  Object.assign(e, { actor, hit, bar, barFg: fg });
  if (e.state === 'dead') actor.root.visible = false;
  scene.add(actor.root);
}
function deactivate(e) {
  hitboxes.splice(hitboxes.indexOf(e.hit), 1);
  scene.remove(e.actor.root);
  if (!e.actor.mixer) e.actor.root.traverse((c) => { if (c.isMesh && c.geometry !== hitGeo) c.geometry.dispose(); });
  for (const m of e.actor.mats) m.dispose();
  e.actor = null; e.hit = null; e.bar = null;
  if (e.state !== 'dead') { e.state = 'idle'; e.pos.set(e.spawn.x, 0, e.spawn.z); e.hp = e.st.hp; }
}

function reviveEnemy(e) {
  e.hp = e.st.hp; e.state = 'idle'; e.stun = 0; e.skillT = 3; e.cycleI = 0; e.vulnerable = false;
  e.pos.set(e.spawn.x, 0, e.spawn.z);
  if (e.actor) { e.actor.revive(); e.actor.root.position.copy(e.pos); }
  if (e.boss) ui.log(`<b>${e.tpl.name}</b> снова в логове.`);
}

function damageEnemy(e, mult, opts = {}) {
  if (e.state === 'dead' || !e.actor || inSafe(P.pos) || inCity(e.pos)) return;
  if (world.obst.blocksAttack(opts.from ?? P.pos, e.pos)) return;
  const s = P.stats, T = s.T ?? {}, crit = Math.random() < s.crit;
  let k = 1;                                                // прибавки из древа талантов (js/talents.js)
  if (opts.basic) k += T.basicDmg || 0; else if (opts.skill) k += T.skillDmg || 0;
  if (e.boss || e.elite) k += T.bossDmg || 0;
  if (e.stun > 0 || e.vulnerable) k += T.stunDmg || 0;
  if (e.hp < e.st.hp * 0.35) k += T.execute || 0;
  if (T.wrath) k += Math.min(0.45, Math.max(0, 1 - P.hp / s.maxHp) / 2);
  let dmg = opts.raw ?? s.atk * mult * k * rand(0.9, 1.1) * (crit && !opts.raw ? s.critMult ?? 2 : 1) * 100 / (100 + e.st.def);      // raw: готовый урон от напарника (js/coop.js)
  if (opts.raw == null) dmg *= W.agathions?.damageMultiplier() ?? 1;
  if (e.vulnerable) dmg *= VULNERABLE_MULT;
  dmg = Math.max(1, Math.round(dmg));
  if (e.affixes) dmg = eliteOnHit(W, e, dmg);              // каменная кожа и шипы элиты
  e.hp -= dmg;
  if (e.puppet) { e.hp = Math.max(1, e.hp); W.coop?.hit(e, dmg, opts.stun); }      // кукла совместной осады: урон считает хозяин
  if (T.leech && P.hp > 0 && !opts.mate) P.hp = Math.min(s.maxHp, P.hp + dmg * T.leech);
  e.actor.flash();
  vfx.sparks(e.pos, e.tpl.height * 0.55, crit);
  vfx.ring(e.pos, crit ? 0xffe08a : 0xffffff, 0.3, crit ? 3.4 : 1.9, 0.2);
  if (crit) { vfx.kick(0.22); vfx.flashAt(e.pos, 0xffd27a, 26); vfx.burst(e.pos, { n: 10, y: e.tpl.height * 0.55, color: [2.6, 2.0, 0.8], speed: 7, up: 4, life: 0.35, size: 0.3, grav: 9 }); }
  sfx.play(crit ? 'crit' : 'hit');
  floatAt(e.pos, e.tpl.height + 0.4, crit ? `${dmg}!` : `${dmg}`, crit ? 'crit' : dmg >= e.st.hp * 0.25 ? 'dmg big' : 'dmg');
  W.juice?.hit(e, dmg, crit);                                // задержка кадра на сильном ударе: js/juice.js
  if (opts.stun && !e.boss) e.stun = Math.max(e.stun, opts.stun * (1 + (T.stunDur || 0)));
  if (!opts.forge) {                                        // заточенное оружие: удар стихией по цели и, на +10, по врагам рядом
    const pr = forgeProc(P.equip.weapon);
    if (pr) {
      vfx.ring(e.pos, pr.color, 0.4, pr.splash || 2.2, 0.3); vfx.burst(e.pos, { n: 12, y: e.tpl.height * 0.5, color: [((pr.color >> 16) & 255) / 90, ((pr.color >> 8) & 255) / 90, (pr.color & 255) / 90], speed: 5, up: 3, life: 0.4, size: 0.3, grav: 6 });
      floatAt(e.pos, e.tpl.height + 1.1, pr.text, 'xp');
      const hit = pr.splash ? G.enemies.filter((m) => m.state !== 'dead' && m.actor && Math.hypot(m.pos.x - e.pos.x, m.pos.z - e.pos.z) <= pr.splash) : [e];
      for (const m of hit) if (m.hp > 0) damageEnemy(m, mult * pr.power, { from: e.pos, forge: true, stun: pr.stun });
      if (e.state === 'dead') return;                         // добит ударом стихии
    }
  }
  if (e.state === 'idle' || e.state === 'return') { e.state = 'chase'; alertPack(e); }
  if (!opts.mate) { P.combatT = 5; P.resting = null; if (!P.target || P.target.state === 'dead') P.target = e; }
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  W.juice?.kill(e);                                         // душа, кости, пыль: js/juice.js
  if (e.elite) ui.log(`Повержен элитный враг: <span style="color:${e.elite.color}">${e.tpl.name}</span>`);
  if (e.affixes) eliteOnDeath(W, e);
  W.daily?.track('kill', 1);
  W.agathions?.kill(e);
  if (e.boss && !e.dng) W.daily?.track('boss', 1);
  if (e.dng) W.dungeon.onKill(e);
  if (e.castle) W.castle?.onKill(e);
  const st = e.st;
  e.hp = 0; e.state = 'dead'; e.deadT = 0; e.vulnerable = false;
  e.actor.setState('death');
  vfx.burst(e.pos, { n: e.boss ? 90 : 16, y: 1, color: [1.4, 1.3, 1.1], speed: e.boss ? 9 : 4, up: 5, life: 0.9, size: 0.4, grav: 7, radius: e.tpl.radius });
  e.bar.visible = false;
  for (const t of G.telegraphs) if (t.owner === e) t.cancel = true;
  if (P.target === e) P.target = null;
  if (P.attackTarget === e) P.attackTarget = null;
  // добыча
  const T = e.tier;                                           // ступень сложности испытания (js/trials.js): больше монет, чаще и лучше вещи
  const TM = P.stats.T ?? {};                                 // древо талантов: монеты, вещи, опыт, лечение за убийство
  if (TM.killHp) P.hp = Math.min(P.stats.maxHp, P.hp + P.stats.maxHp * TM.killHp);
  if (TM.killMp) P.mp = Math.min(P.stats.maxMp, P.mp + P.stats.maxMp * TM.killMp);
  W.spawnDrop('coins', e.pos, Math.round(rand(st.coins[0], st.coins[1]) * (T?.coins ?? 1) * (1 + (TM.gold || 0))));
  if (e.tpl.trophy && Math.random() < MATS[e.tpl.trophy].chance) W.spawnDrop('mat', e.pos, { id: e.tpl.trophy, n: 1 });
  if (!e.tpl.noRespawn && Math.random() < MATS.shard.chance) W.spawnDrop('mat', e.pos, { id: 'shard', n: 1 });
  if (!e.boss && !e.tpl.noRespawn && Math.random() < 0.1) W.spawnDrop('potion', e.pos, Math.random() < 0.7 ? 'hp' : 'mp');
  if (!e.boss && !e.tpl.noRespawn && Math.random() < CONFIG.gearDrop * (T?.gear ?? 1) * (1 + (TM.find || 0))) { const g = rollGear(Math.min(e.level, 40), cls.id); if (g) W.spawnDrop('item', e.pos, makeItem(g.id, Math.min(3, g.q + (T?.q ?? 0)))); }
  vfx.ring(e.pos, 0xfff2c8, 0.4, e.tpl.radius * 3.4 + 1.5, 0.35); vfx.pillar(e.pos, e.tpl.radius * 0.8, 5, 0xfff2c8, 0.3); vfx.flashAt(e.pos, 0xffe6a8, 18);      // смерть: вспышка и кольцо
  const low = e.level <= P.level - 4;
  gainXp(Math.round(st.xp * (low ? CONFIG.lowLevelXp : 1) * (1 + (TM.xp || 0))), Math.round(st.sp * (low ? CONFIG.lowLevelXp : 1)));
  if (e.boss) {
    const b = e.tpl;
    vfx.pillar(e.pos, 3, 22, 0xff5a3a, 1.4); vfx.ring(e.pos, 0xff6a3a, 2, 18, 0.9); vfx.kick(0.9);
    sfx.play('bossdown');
    for (const [id, n] of Object.entries(b.loot.mats)) W.spawnDrop('mat', e.pos, { id, n });
    const weapon = b.loot.weapons?.[P.clsId];
    if (weapon && !P.bossWeapons[e.type] && !G.drops.some(d => d.payload?.bossReward === e.type)) {
      W.spawnDrop('item', e.pos, { ...makeItem(weapon), bossReward: e.type });
    }
    if (!P.bossKills[e.type] && b.loot.item && ITEMS[b.loot.item]?.slot !== 'weapon') W.spawnDrop('item', e.pos, makeItem(b.loot.item));
    P.bossKills[e.type] = (P.bossKills[e.type] || 0) + 1;
    G.bossNext[e.type] = Date.now() + b.respawn * 1000;                                  // личный таймер, переживает выход из игры
    clearBossMess(e);
    ui.banner(`${b.name} повержен`);
    ui.log(`<b>${b.name} повержен.</b>${b.respawn ? ` Вернётся через ${Math.round(b.respawn / 60)} мин.` : ''}`);
    questProgress((g) => g.boss === e.type);
  } else if (e.tpl.questKill) questProgress((g) => g.kill === e.type);      // особые враги глав (js/chapter.js)
  else if (!e.tpl.noRespawn) {
    questProgress((g) => g.kill === e.type);
    questProgress((g) => (g.zone && g.zone === e.zone) || (g.minLevel && e.level >= g.minLevel));
  }
  save();
}

function gainXp(xp, sp) {
  if (sp) P.sp += sp;
  if (profGate(P)) {                                         // застава профессии: опыт не идёт, пока герой не получит профессию своего уровня (js/data.js, profGate)
    if (xp && !(W.gateNoteT > G.time)) {
      W.gateNoteT = G.time + 45; floatAt(P.pos, 3.4, 'Опыт не идёт: нужна профессия', 'xp');
      ui.log(`<span class="bad">Опыт не начисляется.</span> ${P.prof ? 'Нужна вторая профессия: магистр Ольгерд в гавани Предела.' : 'Нужна первая профессия: испытание у наставника Рагнара в Причале Ветров.'} Очки умений идут как обычно.`);
    }
    return;
  }
  if (xp) floatAt(P.pos, 3.4, `+${xp} опыта`, 'xp');
  if (P.level >= MAX_LEVEL) { P.xp = Math.min(P.xp + xp, xpToNext(MAX_LEVEL)); return; }
  P.xp += xp;
  while (P.level < MAX_LEVEL && P.xp >= xpToNext(P.level)) {
    P.xp -= xpToNext(P.level);
    P.level++;
    recalc();
    P.hp = P.stats.maxHp; P.mp = P.stats.maxMp;
    vfx.pillar(P.pos, 1.8, 16, 0xffd27a, 1.1); vfx.ring(P.pos, 0xffd27a, 0.5, 8, 0.8);
    vfx.burst(P.pos, { n: 40, y: 0.2, color: [2.4, 1.8, 0.7], speed: 5, up: 8, life: 1.1, size: 0.35, grav: 3, radius: 1.2 });
    sfx.play('level');
    ui.banner(`Уровень ${P.level}`);
    ui.log(`<span class="good">Новый уровень: ${P.level}.</span>${W.prof?.levelUpNote(P.level) ?? ' Загляни к наставнику: возможно, есть новые умения.'}`);
    ui.refresh();
    if (profGate(P)) { P.xp = 0; break; }                    // дошёл до уровня профессии: дальше опыт ждёт её получения
  }
}

function faceE(e, dx, dz) { e.ry = Math.atan2(dx, dz); e.actor.root.rotation.y = e.ry; }
// ----- поведение умнее (с 4 декабря): стая зовёт своих, стрелки держат дистанцию, бойцы обходят с боков -----
const AI = { call: 13, kiteNear: 0.42, kiteTime: 0.9, kiteRest: 1.6, flank: 3.2 };
function alertPack(e) {
  if (e.boss || e.puppet || e.castle || e.dng) return;
  for (const m of G.enemies) {
    if (m === e || m.boss || m.state !== 'idle' || !m.actor || m.zone !== e.zone) continue;
    if (Math.abs(m.pos.x - e.pos.x) > AI.call || Math.abs(m.pos.z - e.pos.z) > AI.call) continue;
    m.state = 'chase'; m.cd = Math.max(m.cd, rand(0.2, 0.8));
  }
}
// куда бежать к цели: издали заходим с бока (у каждого свой угол), вблизи — прямо
const flankPoint = (e, F, d) => {
  e.flank ??= rand(-1, 1);
  if (d < 7 || e.boss) return F.pos;
  const nx = (e.pos.x - F.pos.x) / d, nz = (e.pos.z - F.pos.z) / d, k = e.flank * Math.min(1, (d - 7) / 8) * AI.flank;
  return { x: F.pos.x + nx * 1.5 - nz * k, z: F.pos.z + nz * 1.5 + nx * k };
};
function moveToward(e, target, speed, dt) {
  const dx = target.x - e.pos.x, dz = target.z - e.pos.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return false;
  const step = Math.min(speed * dt, d);
  e.pos.x += (dx / d) * step; e.pos.z += (dz / d) * step;
  faceE(e, dx, dz);
  e.actor.setState('run');
  return true;
}

// ----- приёмы боссов -------------------------------------------------------------
function blast(shape, pos, dir, power, color = [2.6, 0.8, 0.25]) {
  const reach = shape.radius ?? shape.range ?? shape.length, n = Math.round(reach * 3), pt = { x: 0, z: 0 };
  for (let i = 0, made = 0; i < n * 6 && made < n; i++) {
    pt.x = pos.x + rand(-reach, reach); pt.z = pos.z + rand(-reach, reach);
    if (!inShape(shape, pos, dir, pt)) continue;
    made++;
    vfx.burst(pt, { n: 5, y: 0.2, color, speed: 2, up: 7, life: 0.7, size: 0.7, grav: 6, radius: 0.5 });
  }
  vfx.flashAt(pos, 0xff6a3a, 60);
  vfx.kick(power);
  sfx.play('boom');
}
function clearBossMess(e) {
  for (const w of G.webs) if (w.owner === e) w.life = 0;
  for (const p of G.pools) if (p.owner === e) p.life = 0;
  for (const m of G.enemies) if (m.owner === e && m.state !== 'dead') { m.hp = 0; m.state = 'dead'; m.deadT = 0; m.actor?.setState('death'); if (m.bar) m.bar.visible = false; }
}
function addWeb(e, x, z, a, len, life) {
  const dir = { x: Math.cos(a), z: Math.sin(a) }, from = { x: x - dir.x * len / 2, z: z - dir.z * len / 2 };
  telegraph({ shape: 'rect', length: len, width: 2.2 }, from, dir, BOSS_MOVES.webs.time, 0xf2f2e8, () => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 4.4), new THREE.MeshBasicMaterial({ map: world.webTex, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    m.material.map = world.webTex.clone(); m.material.map.wrapS = THREE.RepeatWrapping; m.material.map.repeat.set(len / 4.4, 1); m.material.map.needsUpdate = true;
    m.position.set(x, 2.2, z); m.rotation.y = -a; m.renderOrder = 8;
    scene.add(m);
    const obs = [];
    for (let t = -len / 2 + 1; t <= len / 2 - 1; t += 1.8) obs.push(world.obst.add(x + dir.x * t, z + dir.z * t, 1.1));
    world.obst.push(P.pos, 0.6);
    G.webs.push({ owner: e, mesh: m, obs, life });
    sfx.play('web');
  }, e);
}
function startMove(e, id) {
  const tpl = e.tpl, mv = BOSS_MOVES[id];
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
  e.dir.set(dx / d, 0, dz / d);
  faceE(e, dx, dz);
  e.actor.setState('idle');
  const hurt = (shape, pos, dir, mult) => { if (inShape(shape, pos, dir, P.pos, 0.4) && !world.obst.blocksAttack(pos, P.pos)) W.damagePlayer(e.st.atk * mult); };
  e.skillT = (mv.cast ?? mv.time ?? 1) + tpl.gap;
  if (mv.kind === 'rest') {
    e.state = 'rest'; e.castT = mv.time; e.vulnerable = true;
    floatAt(e.pos, tpl.height + 1.2, mv.text, 'heal');
    e.skillT = mv.time + 0.4;
    return;
  }
  e.state = 'cast'; e.castT = mv.cast ?? mv.time;
  sfx.play('roar');
  if (mv.kind === 'cone') {
    const shape = { shape: 'cone', range: mv.range, angle: mv.angle };
    e.actor.attack(mv.time);
    telegraph(shape, e.pos, e.dir, mv.time, 0xff4a36, (t) => { flashShape(shape, t.pos, t.dir, 0xff7a4a); blast(shape, t.pos, t.dir, 0.6); hurt(shape, t.pos, t.dir, mv.mult); }, e);
  } else if (mv.kind === 'circles') {
    const shape = { shape: 'circle', radius: mv.radius };
    e.actor.attack(mv.cast);
    for (let i = 0; i < mv.count; i++) G.timers.push({ t: i * mv.gap, fn() {
      if (e.state === 'dead' || P.dead) return;
      const at = { x: P.pos.x + rand(-1.5, 1.5), z: P.pos.z + rand(-1.5, 1.5) };
      if (world.obst.blocksAttack(e.pos, at)) return;
      telegraph(shape, at, null, mv.time, mv.tint ?? (mv.pool ? 0x8cff4a : 0xff4a36), (t) => {
        blast(shape, t.pos, null, 0.35, mv.fx ?? (mv.pool ? [0.8, 2.6, 0.4] : undefined));
        hurt(shape, t.pos, null, mv.mult);
        if (mv.pool) {
          const g = shapeGroup(shape, mv.pool.color ?? 0x6ad82a, 0.4);
          placeShape(g, t.pos, null, 0.08);
          scene.add(g);
          G.pools.push({ owner: e, x: t.pos.x, z: t.pos.z, r: mv.radius, life: mv.pool.life, dps: e.st.atk * mv.pool.dps, obj: g, fx: mv.fx });
        }
      }, e);
    } });
  } else if (mv.kind === 'leap') {
    const shape = { shape: 'circle', radius: mv.radius }, to = { x: P.pos.x, z: P.pos.z };
    const cover = world.obst.firstCover(e.pos, to);
    if (cover < 1) {
      const step = Math.max(0, cover - e.tpl.radius / d);
      to.x = e.pos.x + dx * step; to.z = e.pos.z + dz * step;
    }
    e.leap = { fx: e.pos.x, fz: e.pos.z, tx: to.x, tz: to.z, t: 0, start: mv.time - mv.air, air: mv.air };
    e.castT = mv.time + 0.05;
    telegraph(shape, to, null, mv.time, 0xff4a36, (t) => {
      e.pos.set(to.x, 0, to.z); e.actor.root.position.y = 0; e.leap = null;
      flashShape(shape, t.pos, null, 0xff7a4a); blast(shape, t.pos, null, 0.7); vfx.ring(t.pos, 0xff7a3a, 1, mv.radius * 1.3, 0.4);
      hurt(shape, t.pos, null, mv.mult);
    }, e);
  } else if (mv.kind === 'summon') {
    e.actor.attack(mv.cast);
    const alive = G.enemies.filter((m) => m.owner === e && m.state !== 'dead').length;
    ui.banner(mv.text ?? 'Гремлин созывает подмогу');
    for (let i = 0; i < mv.count && alive + i < mv.max; i++) {
      const a = rand(0, 6), m = makeEnemy(mv.type, e.level > 10 ? e.level - 4 : 4, e.pos.x + Math.cos(a) * 6, e.pos.z + Math.sin(a) * 6, e.zone, { owner: e, state: 'chase' });
      activate(m);
      vfx.burst(m.pos, { n: 14, y: 0.3, color: [1.2, 2, 0.5], speed: 3, up: 4, life: 0.5, size: 0.4 });
    }
  } else if (mv.kind === 'webs') {
    e.actor.attack(mv.cast);
    ui.banner('Паук плетёт сети');
    const near = [...world.passages].sort((a, b) => dist2(a, P.pos) - dist2(b, P.pos)).slice(0, 2);
    for (const p of near) addWeb(e, p.x, p.z, p.a + Math.PI / 2, 12, mv.life);
    const mx = (e.pos.x + P.pos.x) / 2, mz = (e.pos.z + P.pos.z) / 2;
    addWeb(e, mx, mz, Math.atan2(e.dir.z, e.dir.x) + Math.PI / 2, 14, mv.life);
  } else if (mv.kind === 'quake') {
    const shape = { shape: 'circle', radius: mv.radius };
    e.actor.attack(mv.time);
    telegraph(shape, e.pos, null, mv.time, 0xff4a36, (t) => {
      flashShape(shape, t.pos, null, 0xff7a4a); blast(shape, t.pos, null, 0.9); vfx.crack(t.pos, mv.radius, 0xff6a2a, 1.4);
      hurt(shape, t.pos, null, mv.mult);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a3a).multiplyScalar(2.2), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(t.pos.x, 0.14, t.pos.z); ring.renderOrder = 11;
      scene.add(ring);
      G.waves.push({ x: t.pos.x, z: t.pos.z, r: mv.radius, speed: mv.wave.speed, reach: mv.wave.reach, dmg: e.st.atk * mv.wave.mult, hit: false, obj: ring });
    }, e);
  }
}

function updateEnemy(e, dt) {
  const tpl = e.tpl;
  if (e.state === 'dead') {
    e.deadT += dt;
    if (e.actor) { if (e.deadT > 2.4) e.actor.root.visible = false; else e.actor.update(dt); }
    if (e.dng || e.castle) { if (e.deadT > 3) { if (e.actor) deactivate(e); G.enemies.splice(G.enemies.indexOf(e), 1); } }
    else if (e.boss) { if ((G.bossNext[e.type] || 0) <= Date.now() && e.deadT > 3) reviveEnemy(e); }
    else if (tpl.noRespawn || e.owner) { if (e.deadT > 3) { if (e.actor) deactivate(e); G.enemies.splice(G.enemies.indexOf(e), 1); } }
    else if (e.deadT > 30 + e.level * 2) reviveEnemy(e);
    return;
  }
  if (!e.actor) return;
  if (e.puppet) { W.coop?.puppetStep(e, dt); e.bar.visible = P.target === e; return; }      // враг хозяина совместной осады
  e.bar.visible = !e.boss && P.target === e;
  if (e.bar.visible) {
    const r = Math.max(e.hp / e.st.hp, 0.001);
    e.barFg.scale.x = 1.8 * r;
    e.barFg.center.x = 1 / (2 * r);
  }
  const sync = () => { if (!e.leap && e.state !== 'idle') world.obst.push(e.pos, e.tpl.radius * 0.7); e.actor.root.position.x = e.pos.x; e.actor.root.position.z = e.pos.z; e.actor.update(dt); };
  if (e.stun > 0) { e.stun -= dt; e.actor.setState('idle'); sync(); return; }
  e.cd -= dt;
  const F = e.castle && W.coop?.foe ? W.coop.foe(e) : P;      // совместная осада: враг идёт на ближайшего героя
  const dx = F.pos.x - e.pos.x, dz = F.pos.z - e.pos.z, d = Math.hypot(dx, dz);
  const playerSafe = F === P ? P.dead || inSafe(P.pos) : F.dead;
  const leash = tpl.leash ?? 34;
  if (e.affixes && !playerSafe && (e.state === 'chase' || e.state === 'windup')) eliteTick(W, e, dt, d);      // умения элиты: js/elites.js

  switch (e.state) {
    case 'idle':
      e.wanderT -= dt;
      if (e.wanderT <= 0 && !e.boss) { e.wanderT = rand(3, 8); e.wander = { x: e.spawn.x + rand(-5, 5), z: e.spawn.z + rand(-5, 5) }; }
      if (!e.wander || !moveToward(e, e.wander, tpl.speed * 0.3, dt)) { e.wander = null; e.actor.setState('idle'); }
      if (!playerSafe && d < tpl.aggro && e.level > P.level - 6) {
        e.state = 'chase'; alertPack(e);
        if (e.boss) { P.target = e; if (!W.feel?.bossIntro(e)) { ui.banner(tpl.name); sfx.play('roar'); } }      // появление босса: js/feel.js
      }
      break;
    case 'return':
      e.hp = Math.min(e.st.hp, e.hp + e.st.hp * 0.25 * dt);
      if (!moveToward(e, e.spawn, tpl.speed * 1.4, dt)) e.state = 'idle';
      break;
    case 'chase':
      // мирная зона: погоня обрывается у ворот и у лагеря
      if (playerSafe || dist2(e.pos, e.spawn) > leash || Math.hypot(e.pos.x - city.x, e.pos.z - city.z) < city.r + 3) {
        e.state = 'return';
        if (e.boss) { e.cycleI = 0; e.skillT = 3; e.vulnerable = false; clearBossMess(e); }
        break;
      }
      if (e.boss) {
        e.skillT -= dt;
        if (e.skillT <= 0) { startMove(e, tpl.cycle[e.cycleI++ % tpl.cycle.length]); break; }
      }
      // стрелок, к которому подошли вплотную, отбегает и снова стреляет
      if (tpl.ranged && !e.boss && !e.castle && (e.kiteT = (e.kiteT ?? 0) - dt) > -AI.kiteRest && e.kiteT > 0 && d > 0.1) { moveToward(e, { x: e.pos.x - dx / d * 4, z: e.pos.z - dz / d * 4 }, tpl.speed * 0.9, dt); break; }
      if (tpl.ranged && !e.boss && !e.castle && d < tpl.range * AI.kiteNear && e.kiteT <= -AI.kiteRest) e.kiteT = AI.kiteTime;
      if (d > tpl.range + (tpl.ranged ? 0 : P_RADIUS) || world.obst.blocksAttack(e.pos, F.pos)) moveToward(e, tpl.ranged ? F.pos : flankPoint(e, F, d), tpl.speed, dt);
      else {
        faceE(e, dx, dz);
        e.actor.setState('idle');
        if (e.cd <= 0) { e.state = 'windup'; e.windT = tpl.windup; e.actor.attack(tpl.windup); }
      }
      break;
    case 'windup':
      e.windT -= dt;
      if (e.windT <= 0) {
        e.state = 'chase'; e.cd = tpl.attackInterval;
        if (tpl.ranged) spawnProjectile(e, dx / (d || 1), dz / (d || 1));
        else if (d <= tpl.range + P_RADIUS + 1.3 && !world.obst.blocksAttack(e.pos, F.pos)) { if (F !== P) W.coop.hurt(F, e.st.atk); else { const dealt = W.damagePlayer(e.st.atk); if (e.affixes) eliteOnDealt(W, e, dealt); } }
      }
      break;
    case 'cast':
      e.castT -= dt;
      if (e.leap) {
        const l = e.leap; l.t += dt;
        if (l.t > l.start) {
          const k = Math.min((l.t - l.start) / l.air, 1);
          e.pos.x = l.fx + (l.tx - l.fx) * k; e.pos.z = l.fz + (l.tz - l.fz) * k;
          e.actor.root.position.y = Math.sin(k * Math.PI) * 7;
        } else e.actor.root.position.y = -Math.sin((l.t / l.start) * Math.PI) * 0.25;
      }
      if (e.castT <= 0) { e.state = 'chase'; e.actor.root.position.y = 0; }
      break;
    case 'rest':
      e.castT -= dt;
      e.actor.setState('idle');
      if (e.castT <= 0) { e.state = 'chase'; e.vulnerable = false; }
      break;
  }
  sync();
}
const P_RADIUS = 0.6; W.P_RADIUS = P_RADIUS;

const PROJ = { orb: 0x4fe0ff, venom: 0x7dff4a, stone: 0x8a8880, arrow: 0x4a3524 };
function spawnProjectile(e, dx, dz) {
  const kind = e.tpl.projectile, solid = kind === 'arrow' || kind === 'stone';
  const muzzle = { x: e.pos.x + dx, z: e.pos.z + dz };
  if (world.obst.blocksAttack(e.pos, muzzle)) return;
  let m;
  if (kind === 'arrow') m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 5), new THREE.MeshStandardMaterial({ color: PROJ.arrow }));
  else if (kind === 'stone') m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), new THREE.MeshStandardMaterial({ color: PROJ.stone }));
  else m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(PROJ[kind]).multiplyScalar(3) }));
  m.position.set(muzzle.x, 1.5, muzzle.z);
  if (kind === 'arrow') { m.lookAt(m.position.x + dx, 1.5, m.position.z + dz); m.rotateX(Math.PI / 2); }
  scene.add(m);
  const c = new THREE.Color(PROJ[kind]);
  G.projectiles.push({ obj: m, dx, dz, solid, color: [c.r * 2.4, c.g * 2.4, c.b * 2.4], speed: e.tpl.projectileSpeed, dmg: e.st.atk, life: 14 / e.tpl.projectileSpeed + 0.4, poison: kind === 'venom' });
  sfx.play(solid ? 'shoot' : 'cast');
}
}
