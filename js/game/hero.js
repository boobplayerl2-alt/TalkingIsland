// Герой: урон, смерть, навыки, движение
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import * as THREE from 'three';
import { makeSkillFx } from '../skillfx.js';
import { CONFIG, SKILLS, islandR } from '../data.js';
import { mainWalkable } from '../mainland-data.js';
import { skillCost, paysHp, scaleSkill } from '../talents.js';

export async function initHero(W) {
  const { rand, dist2, world, vfx, sfx, G, cls, P, recalc, fireById, inCity, inSafe, ui, inShape, telegraph, floatAt, damageEnemy, P_RADIUS } = W;
  Object.assign(W.impl, { damagePlayer, castSkill, dash, usePotion, updatePlayer });
  const skillFx = makeSkillFx({ vfx, G });                    // вид умений по классам: js/skillfx.js

// ---------------------------------------------------------------------------
//  Герой: урон, смерть, навыки
// ---------------------------------------------------------------------------
function damagePlayer(amount, quiet = false) {
  if (P.dead || inSafe(P.pos)) return;
  if (P.invuln > 0) { if (!quiet) floatAt(P.pos, 2.8, 'Уклонение', 'xp'); return; }
  const T = P.stats.T ?? {};                                 // древо талантов: снижение урона и «Разум над телом»
  let dmg = Math.max(1, Math.round(amount * rand(0.9, 1.1) * 100 / (100 + P.stats.def) * (1 - Math.min(0.6, T.dmgRed || 0))));
  if (T.mindShield && P.mp > 0) { const m = Math.min(P.mp, dmg * T.mindShield); P.mp -= m; dmg = Math.max(1, Math.round(dmg - m)); }
  dmg = W.agathions?.absorb(dmg) ?? dmg;
  P.hp -= dmg;
  P.combatT = 5; P.resting = null;
  floatAt(P.pos, 2.8, dmg ? `-${dmg}` : 'Щит агатиона', dmg ? 'hurt' : 'xp');
  if (!quiet && dmg) {
    P.actor.flash();
    vfx.burst(P.pos, { n: 8, y: 1.3, color: [2.4, 0.4, 0.3], speed: 4, up: 3, life: 0.35, size: 0.3 });
    vfx.kick(0.2); sfx.play('hurt'); ui.hurt();
  }
  if (P.hp <= 0) {
    P.hp = 0; P.dead = true; P.respawnT = 4;
    P.hasMove = false; P.attackTarget = null; P.target = null; P.channel = null; P.actor.spin = 0; P.pending = null; P.path = null;
    P.actor.setState('death');
    sfx.play('death');
    ui.log('<span class="bad">Вы пали в бою.</span>');
  }
  return dmg;
}
function respawn() {
  P.dead = false;
  const f = fireById(P.fire);
  P.pos.set(f.x + 2.5, 0, f.z + 3);
  P.hp = P.stats.maxHp; P.mp = P.stats.maxMp;
  P.actor.revive();
  ui.log(`Вы очнулись у огня: ${f.name}.`);
}

const aim = new THREE.Vector3();
function aimDir() {
  aim.set(G.cursor.x - P.pos.x, 0, G.cursor.z - P.pos.z);
  if (aim.lengthSq() < 0.01) aim.set(Math.sin(P.actor.root.rotation.y), 0, Math.cos(P.actor.root.rotation.y));
  aim.normalize();
  P.actor.root.rotation.y = Math.atan2(aim.x, aim.z);
  return aim;
}
const busy = () => P.dead || P.lock > 0 || P.dashT > 0;
const hitAll = (shape, pos, d, mult, opts) => {
  W.breakables?.hit(shape, pos, d);                         // умение задевает бочки и ящики (js/breakables.js)
  for (const e of G.enemies) if (e.actor && e.state !== 'dead' && inShape(shape, pos, d, e.pos, e.tpl.radius)) damageEnemy(e, mult, { skill: true, ...opts, from: pos });
};

function castSkill(id) {
  const s = scaleSkill(P, SKILLS[id]), T = P.stats.T ?? {}, cost = skillCost(P, s), blood = paysHp(P);
  if (!P.skills.includes(id)) { ui.log(`Умение «${s.name}» ещё не изучено. Наставник в городе обучает за SP.`); return; }
  if (busy() && !P.dead) { if ((P.cds[id] || 0) <= 0.35) P.queued = { id, t: Math.max(0.4, P.lock + P.dashT + 0.25) }; return; }      // нажато во время замаха или кувырка: сработает сразу после
  if ((P.cds[id] || 0) > 0) return;
  P.queued = null;
  if (inCity(P.pos)) { floatAt(P.pos, 2.8, 'Мирная зона', 'xp'); return; }
  if (blood ? P.hp <= cost + 1 : P.mp < cost) { floatAt(P.pos, 2.8, blood ? 'Мало здоровья' : 'Мало маны', 'xp'); return; }
  let groundTarget;
  if (s.type === 'ground') {
    const dx = G.cursor.x - P.pos.x, dz = G.cursor.z - P.pos.z;
    const k = Math.min(1, s.castRange / (Math.hypot(dx, dz) || 1));
    groundTarget = { x: P.pos.x + dx * k, z: P.pos.z + dz * k };
    if (world.obst.blocksAttack(P.pos, groundTarget)) { floatAt(P.pos, 2.8, 'Путь преграждён', 'xp'); return; }
  }
  const dir = aimDir().clone();
  if (blood) P.hp -= cost; else P.mp -= cost;
  P.cds[id] = s.cd / Math.max(0.3, 1 + (T.cdr || 0));
  (P.cdMax ??= {})[id] = P.cds[id];
  P.hasMove = false; P.resting = null; P.interact = null;
  if (s.type === 'cone') {
    const shape = { shape: 'cone', range: s.range, angle: s.angle }, at = { x: P.pos.x, z: P.pos.z };
    P.lock = 0.3;
    P.actor.attack(0.14);
    sfx.play(P.actor.actions?.draw ? 'draw' : 'swing');
    G.timers.push({ t: 0.14, fn() {                           // звук, эффект и урон приходят в момент удара
      if (!skillFx('cone', s, at, dir)) { vfx.slash(at, dir, s.range, s.angle, s.color ?? 0xffa53a, 0.32); vfx.slash(at, dir, s.range * 0.8, s.angle * 0.8, 0xfff0c0, 0.24, 1.5); vfx.kick(0.15); }
      if (P.actor.actions?.draw) sfx.play('shoot');
      hitAll(shape, at, dir, s.mult, { stun: s.stun });
    } });
  } else if (s.type === 'charge') {
    const shape = { shape: 'rect', length: s.length, width: s.width };
    P.actor.attack(0.12, 'dodge');
    sfx.play('dash');
    if (!skillFx('charge', s, P.pos, dir)) {
      vfx.streak(P.pos, dir, s.length, s.width, s.color ?? 0xffb347, 0.45); vfx.streak(P.pos, dir, s.length, s.width * 0.4, 0xfff4d0, 0.3);
      for (let i = 1; i <= 6; i++) vfx.burst({ x: P.pos.x + dir.x * s.length * i / 6, z: P.pos.z + dir.z * s.length * i / 6 }, { n: 6, y: 0.1, color: [1.6, 1.1, 0.5], speed: 3, up: 3, life: 0.5, size: 0.4 });
    }
    vfx.kick(0.3);
    hitAll(shape, P.pos, dir, s.mult);
    P.dashDir.copy(dir); P.dashT = 0.2; P.dashSpeed = (s.length - 1.5) / 0.2; P.invuln = Math.max(P.invuln, 0.25);
  } else if (s.type === 'spin') {
    P.channel = { skill: s, left: s.hits, t: 0 };
    P.actor.attack(s.hits * s.interval * 0.45, 'spin');
  } else if (s.type === 'ground') {
    const shape = { shape: 'circle', radius: s.radius };
    const at = groundTarget;
    P.lock = 0.45;
    P.actor.attack(s.delay * 0.7, 'smash');
    sfx.play(P.actor.actions?.draw ? 'draw' : 'swing');
    skillFx('groundcast', s, at);
    telegraph(shape, at, null, s.delay, s.color ?? 0xffc45a, (t) => {
if (!skillFx('ground', s, t.pos)) {
        vfx.crack(t.pos, s.radius, s.color ?? 0xff8a2a); vfx.ring(t.pos, s.color ?? 0xffc45a, s.radius * 0.3, s.radius * 1.3, 0.45); vfx.pillar(t.pos, s.radius * 0.7, 12, s.color ?? 0xffb040, 0.45);
        vfx.burst(t.pos, { n: 70, y: 0.2, color: [2.6, 1.3, 0.4], speed: 9, up: 11, life: 0.9, size: 0.5, grav: 18, radius: s.radius * 0.6 });
        vfx.flashAt(t.pos, 0xffa040, 120); vfx.kick(0.8);
      }
      sfx.play('boom');
      hitAll(shape, t.pos, null, s.mult, { stun: s.stun });
    });
  } else if (s.type === 'buff') {
    P.rageT = s.time; P.buffSkill = id;
    if (s.heal) { const v = Math.round(P.stats.maxHp * s.heal); P.hp = Math.min(P.stats.maxHp, P.hp + v); floatAt(P.pos, 2.8, `+${v}`, 'heal'); }
    recalc();
    if (!skillFx('buff', s, P.pos)) { vfx.pillar(P.pos, 1.6, 12, s.color ?? 0xff4a2a, 0.8); vfx.ring(P.pos, s.color ?? 0xff4a2a, 0.5, 6, 0.6); }
    sfx.play('roar');
    ui.banner(s.name);
  }
}

function dash() {
  if (P.dead || P.dashT > 0 || P.dashCd > 0) return;            // кувырок прерывает замах умения и обычный удар
  if (P.lock > 0) { P.lock = 0; P.actor.endAttack?.(); }
  const dir = aimDir(), c = CONFIG.dash;
  P.dashDir.copy(dir); P.dashT = c.time; P.dashSpeed = c.distance / c.time;
  P.invuln = Math.max(P.invuln, c.time + 0.14);
  P.dashCd = c.cd * Math.max(0.3, 1 - (P.stats.T?.dashCd || 0)); P.dashCdMax = P.dashCd;
  P.hasMove = false; P.resting = null; P.interact = null; P.pending = null;
  P.actor.attack(c.time * 0.5, 'dodge');
  sfx.play('dash');      // след рывка: пыль из js/look.js и js/roll.js
}

function usePotion(kind = 'hp') {
  const c0 = CONFIG.potion[kind], hp = kind === 'hp', c = { ...c0, heal: c0.heal * (1 + (P.stats.T?.potion || 0)) };
  if (P.dead || (hp ? P.hpPotions < 1 || P.potionCd > 0 || P.hp >= P.stats.maxHp : P.mpPotions < 1 || P.mpPotionCd > 0 || P.mp >= P.stats.maxMp)) return;
  if (hp) { P.hpPotions--; P.potionCd = c.cd; const v = Math.round(P.stats.maxHp * c.heal); P.hp = Math.min(P.stats.maxHp, P.hp + v); floatAt(P.pos, 2.8, `+${v}`, 'heal'); }
  else { P.mpPotions--; P.mpPotionCd = c.cd; const v = Math.round(P.stats.maxMp * c.heal); P.mp = Math.min(P.stats.maxMp, P.mp + v); floatAt(P.pos, 2.8, `+${v} маны`, 'xp'); }
  vfx.burst(P.pos, { n: 26, y: 0.2, color: hp ? [0.6, 2.4, 0.8] : [0.5, 1.2, 2.6], speed: 1.5, up: 5, life: 0.9, size: 0.35, grav: -1, radius: 0.9 });
  sfx.play('drink');
  ui.refresh();
}

function stepPlayer(target, dt) {
  const dx = target.x - P.pos.x, dz = target.z - P.pos.z, d = Math.hypot(dx, dz);
  if (d < 0.01) return false;
  const step = Math.min(P.stats.speed * (P.slowT > 0 ? 0.6 : 1) * dt, d);      // ледяная элита замедляет (js/elites.js)
  P.pos.x += (dx / d) * step; P.pos.z += (dz / d) * step;
  P.actor.root.rotation.y = Math.atan2(dx, dz);
  return true;
}

function updatePlayer(dt) {
  const s = P.stats;
  for (const k in P.cds) if (P.cds[k] > 0) P.cds[k] = Math.max(0, P.cds[k] - dt);
  P.dashCd = Math.max(0, P.dashCd - dt);
  P.potionCd = Math.max(0, P.potionCd - dt); P.mpPotionCd = Math.max(0, P.mpPotionCd - dt);
  P.invuln = Math.max(0, P.invuln - dt);
  if (P.slowT > 0) { P.slowT -= dt; if (Math.random() < 0.3) vfx.emit(P.pos.x + rand(-0.5, 0.5), rand(0.2, 1.8), P.pos.z + rand(-0.5, 0.5), 0, -0.4, 0, 0.6, 0.25, 1.2, 2.0, 2.6); }
  P.lock = Math.max(0, P.lock - dt);
  if (P.queued) { P.queued.t -= dt; if (P.queued.t <= 0) P.queued = null; else if (!busy() && (P.cds[P.queued.id] || 0) <= 0) { const id = P.queued.id; P.queued = null; castSkill(id); } }
  P.combatT = Math.max(0, P.combatT - dt);
  P.atkTimer -= dt;
  if (P.rageT > 0) { P.rageT -= dt; if (P.rageT <= 0) recalc(); else if (Math.random() < 0.4) vfx.emit(P.pos.x + rand(-0.5, 0.5), rand(0.3, 2), P.pos.z + rand(-0.5, 0.5), 0, 2, 0, 0.5, 0.3, 2.6, 0.5, 0.2); }

  if (P.dead) {
    P.respawnT -= dt;
    if (P.respawnT <= 0) respawn();
    P.actor.update(dt);
    return;
  }

  // восстановление: мана всегда, здоровье медленно вне боя; у костра по выбору «Отдохнуть»
  P.mp = Math.min(s.maxMp, P.mp + (2.5 + (s.T?.mpRegen || 0)) * dt);
  if (s.T?.hpRegen) P.hp = Math.min(s.maxHp, P.hp + s.maxHp * s.T.hpRegen * dt);      // древо талантов: заживление и в бою
  if (P.resting) {
    const f = fireById(P.resting);
    if (dist2(P.pos, f) > CONFIG.rest.radius || P.combatT > 0) { P.resting = null; ui.log('Отдых прерван.'); }
    else {
      P.hp = Math.min(s.maxHp, P.hp + s.maxHp * CONFIG.rest.rate * dt); P.mp = Math.min(s.maxMp, P.mp + s.maxMp * CONFIG.rest.rate * dt);
      if (Math.random() < 0.25) vfx.emit(P.pos.x + rand(-0.6, 0.6), 0.2, P.pos.z + rand(-0.6, 0.6), 0, 1.6, 0, 0.9, 0.25, 0.6, 2.2, 0.8);
      if (P.hp >= s.maxHp && P.mp >= s.maxMp) { P.resting = null; ui.log('Вы полностью отдохнули.'); }
    }
  } else if (P.combatT <= 0 && !s.T?.noRegen) P.hp = Math.min(s.maxHp, P.hp + s.maxHp * 0.006 * dt);

  if (P.channel) {
    const c = P.channel, sk = c.skill;
    if (!P.actor.mixer) P.actor.spin += dt * 24;
    c.t -= dt;
    if (c.t <= 0) {
      c.t = sk.interval; c.left--;
      const shape = { shape: 'circle', radius: sk.radius };
      if (!skillFx('spin', sk, P.pos)) { vfx.slash(P.pos, null, sk.radius, Math.PI * 2, 0xffb347, 0.3, 1.2, 1); vfx.slash(P.pos, null, sk.radius * 0.7, Math.PI * 2, 0xfff0c0, 0.3, 1.7, 1); }
      sfx.play('swing');
      hitAll(shape, P.pos, null, sk.mult);
      if (c.left <= 0) { P.channel = null; P.actor.spin = 0; }
    }
  }
  if (P.pending) {                                           // удар секирой долетает до цели через hitDelay
    P.pending.t -= dt;
    if (P.pending.t <= 0) {
      const t = P.pending.target;
      P.pending = null;
      if (t.state !== 'dead' && dist2(P.pos, t.pos) <= s.range + t.tpl.radius + 1.2 && !world.obst.blocksAttack(P.pos, t.pos)) {
        { const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1; aim.set(dx / d, 0, dz / d);
          if (cls.ranged) vfx.streak(P.pos, aim, d, 0.35, cls.ranged, 0.22); else vfx.slash(P.pos, aim, s.range + 1, 1.5, 0xfff0d0, 0.16); }      // след обычного удара
        if (P.actor.actions?.draw) sfx.play('shoot');           // тетива спущена
        damageEnemy(t, 1, { basic: true });
        if (!cls.ranged) W.breakables?.hit({ shape: 'cone', range: s.range + 1, angle: 1.5 }, P.pos, aim);      // обычный удар ломает предметы рядом
      }
    }
  }

  let moving = false;
  if (P.dashT > 0) {
    P.dashT -= dt;
    const dx = P.dashDir.x * P.dashSpeed * dt, dz = P.dashDir.z * P.dashSpeed * dt;
    const cover = world.obst.firstCover(P.pos, { x: P.pos.x + dx, z: P.pos.z + dz });
    const step = cover < 1 ? Math.max(0, cover - .02) : 1;
    if (cover < 1) P.dashT = 0;
    P.pos.x += dx * step; P.pos.z += dz * step;
    moving = true;
  } else if (P.lock <= 0) {
    if (P.path) {                                            // автопроход по точкам (проверочный замер пути)
      if (dist2(P.pos, P.path[0]) < 0.6) P.path.shift();
      if (!P.path.length) P.path = null; else { P.move.set(P.path[0].x, 0, P.path[0].z); P.hasMove = true; }
    }
    if (W.held && !P.attackTarget && !P.interact) { P.move.copy(G.cursor); P.hasMove = true; }
    const t = P.attackTarget, it = P.interact;
    if (t) {
      const d = dist2(P.pos, t.pos), reach = s.range + t.tpl.radius;
      if (t.state === 'dead' || !t.actor) P.attackTarget = null;
      else if (d > reach) moving = stepPlayer(t.pos, dt);
      else if (world.obst.blocksAttack(P.pos, t.pos)) { P.attackTarget = null; floatAt(P.pos, 2.8, 'Цель за преградой', 'xp'); }
      else {
        if (!P.channel) P.actor.root.rotation.y = Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z);
        if (P.atkTimer <= 0 && !P.pending) {
          if (inCity(P.pos)) { P.attackTarget = null; floatAt(P.pos, 2.8, 'Мирная зона', 'xp'); }
          else { P.atkTimer = s.attackInterval; P.actor.attack(s.hitDelay); sfx.play(P.actor.actions?.draw ? 'draw' : cls.ranged ? 'cast' : 'swing'); P.pending = { t: s.hitDelay, target: t }; }
        }
      }
    } else if (it) {
      if (dist2(P.pos, it) > it.reach) moving = stepPlayer(it, dt);
      else { P.interact = null; P.hasMove = false; P.actor.root.rotation.y = Math.atan2(it.x - P.pos.x, it.z - P.pos.z); if (it.kind === 'node') W.startGather(it); else if (it.kind === 'portal') W.dungeon.exit(); else if (it.kind === 'tport') W.portalUse(it.portal); else if (it.kind === 'castle_npc') W.castle.openWindow(true); else if (it.kind === 'castle_exit') W.castle.leave(); else if (it.kind === 'castle_banner') W.castle.begin(); else if (it.kind === 'stable') W.mount?.atStable(); else if (it.kind === 'stash') { W.stash?.open(); sfx.play('click'); } else if (it.kind === 'chapter') it.use?.(); else if (it.kind === 'breakable') W.breakables?.smash(it); else { ui.openDialog(it); sfx.play('click'); W.storyTalk(it); } }
    } else if (P.hasMove) {
      if (dist2(P.pos, P.move) < 0.25) P.hasMove = false;
      else moving = stepPlayer(P.move, dt);
    }
  }
  if (moving && P.resting) { /* уход от огня прервёт отдых по расстоянию */ }

  world.obst.push(P.pos, P_RADIUS);
  const lim = islandR(Math.atan2(P.pos.z, P.pos.x)) - 4, r = Math.hypot(P.pos.x, P.pos.z);
  if (P.pos.x < -4500) {                                   // Большая земля: не дальше её берега и причала (js/mainland-data.js)
    if (mainWalkable(P.pos.x, P.pos.z)) (W.lastMainPos ??= P.pos.clone()).copy(P.pos); else if (W.lastMainPos) P.pos.copy(W.lastMainPos);
  } else if (r > lim && !G.dng && !G.castle && !G.chess) { P.pos.x *= lim / r; P.pos.z *= lim / r; }

  P.actor.setState(moving ? 'run' : P.combatT > 0 && P.actor.actions?.aim ? 'aim' : 'idle');      // лучник в бою стоит с поднятым луком
  P.actor.update(dt);
}
}
