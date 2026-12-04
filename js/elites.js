// ============================================================================
//  ЭЛИТНЫЕ ВРАГИ. Каждый обычный враг острова с шансом ELITE_CHANCE рождается элитным: приставка к имени,
//  больше здоровья и урона, втрое больше опыта и монет, вещи падают чаще и на ступень качества лучше.
//  У каждой приставки своё умение в бою (AFFIX_FN ниже): горящий след, ледяная волна, рывок, каменная кожа,
//  призыв слуг, отражение урона, кража жизни, удары молний. С 6 уровня элита может нести две приставки («вожак»).
//  Вид (js/juice.js, js/feel.js): светится по краю цветом приставки, вокруг кружат искры, модель крупнее.
//  Боссы, враги подземелья и «Защиты замка» элитными не бывают.
//  Бросок делает js/game/enemies.js при создании врага (rollElite), там же вызываются eliteTick, eliteOnHit,
//  eliteOnDealt и eliteOnDeath. Замедление героя (P.slowT) читает js/game/hero.js.
// ============================================================================
export const ELITE_CHANCE = 0.05;
export const DOUBLE_CHANCE = 0.25;                 // доля элиты с двумя приставками (с 6 уровня врага)
// hp, atk, speed — множители; rim — цвет свечения по краю (выше 1 — для сияния); spark — цвет искр (r, g, b); power — что умеет
export const AFFIXES = [
  { id: 'fire', name: 'Огненный', hp: 1.9, atk: 1.5, speed: 1, rim: [1.6, 0.55, 0.15], spark: [2.6, 1.1, 0.3], color: '#ff8a3a',
    power: 'оставляет горящий след, взрывается при гибели' },
  { id: 'frost', name: 'Ледяной', hp: 2.2, atk: 1.25, speed: 0.9, rim: [0.45, 0.95, 1.7], spark: [1.1, 1.8, 2.6], color: '#8fd4ff',
    power: 'ледяная волна замедляет героя' },
  { id: 'swift', name: 'Быстрый', hp: 1.6, atk: 1.25, speed: 1.4, rim: [0.8, 1.6, 0.5], spark: [1.3, 2.4, 0.8], color: '#a8f07a',
    power: 'делает рывок сквозь героя' },
  { id: 'iron', name: 'Железный', hp: 3.2, atk: 1.15, speed: 0.85, rim: [1.2, 1.2, 1.3], spark: [1.8, 1.8, 2.0], color: '#d8dce6',
    power: 'покрывается каменной кожей: почти не получает урона' },
  { id: 'cursed', name: 'Проклятый', hp: 2.0, atk: 1.6, speed: 1.05, rim: [1.2, 0.4, 1.7], spark: [1.9, 0.7, 2.6], color: '#d48aff',
    power: 'поднимает костяных слуг' },
  { id: 'thorns', name: 'Шипастый', hp: 2.1, atk: 1.2, speed: 1, rim: [0.3, 1.5, 1.2], spark: [0.6, 2.4, 1.9], color: '#6fe0c8',
    power: 'возвращает часть урона' },
  { id: 'vampiric', name: 'Кровососущий', hp: 1.8, atk: 1.35, speed: 1.05, rim: [1.6, 0.2, 0.3], spark: [2.6, 0.4, 0.5], color: '#ff5a6a',
    power: 'пьёт жизнь ударами и залечивает раны' },
  { id: 'storm', name: 'Грозовой', hp: 1.8, atk: 1.4, speed: 1, rim: [1.6, 1.5, 0.4], spark: [2.6, 2.4, 0.9], color: '#ffe46a',
    power: 'призывает молнии' },
];
// Добыча элиты: тот же ключ e.tier, что у ступеней испытаний (js/trials.js) — js/game/enemies.js уже умеет его читать
const LOOT = { id: 'elite', coins: 3, gear: 4, q: 1 };
const LOOT2 = { id: 'elite2', coins: 5, gear: 6, q: 2 };

export function rollElite(e, extra = {}) {
  if (e.boss || extra.castle || extra.dng || e.tpl?.noRespawn || e.owner || Math.random() >= ELITE_CHANCE) return e;
  const pick = () => AFFIXES[Math.floor(Math.random() * AFFIXES.length)];
  const a = pick(), list = [a];
  if (e.level >= 6 && Math.random() < DOUBLE_CHANCE) { let b = pick(); while (b === a) b = pick(); list.push(b); }
  e.elite = a; e.affixes = list;
  const hp = list.reduce((k, x) => k * x.hp, 1) ** (list.length > 1 ? 0.8 : 1), atk = list.reduce((k, x) => k * x.atk, 1) ** (list.length > 1 ? 0.75 : 1);
  const xpK = list.length > 1 ? 5 : 3;
  e.st = { ...e.st, hp: Math.round(e.st.hp * hp), atk: e.st.atk * atk, xp: Math.round((e.st.xp || 0) * xpK), sp: Math.round((e.st.sp || 0) * xpK) };
  e.hp = e.st.hp;
  const prefix = list.map((x, i) => (i ? x.name.toLowerCase() : x.name)).join(' ');
  e.tpl = { ...e.tpl, name: `${prefix} ${e.tpl.name.toLowerCase()}`, speed: e.tpl.speed * list.reduce((k, x) => k * x.speed, 1), radius: e.tpl.radius * (list.length > 1 ? 1.25 : 1.15) };
  e.tier = list.length > 1 ? LOOT2 : LOOT;
  return e;
}
// Сделать врага элитой нарочно (вожак мирового события, атаман набега): n приставок, свой множитель здоровья и титул
export function forceElite(e, n = 1, o = {}) {
  const pool = [...AFFIXES].sort(() => Math.random() - 0.5), list = pool.slice(0, n);
  e.elite = list[0]; e.affixes = list;
  const hp = list.reduce((k, x) => k * x.hp, 1) ** (n > 1 ? 0.8 : 1) * (o.hp ?? 1), atk = list.reduce((k, x) => k * x.atk, 1) ** (n > 1 ? 0.75 : 1);
  e.st = { ...e.st, hp: Math.round(e.st.hp * hp), atk: e.st.atk * atk, xp: Math.round((e.st.xp || 0) * (n > 1 ? 5 : 3)), sp: Math.round((e.st.sp || 0) * 3) };
  e.hp = e.st.hp;
  e.tpl = { ...e.tpl, name: `${o.name ? o.name + ': ' : ''}${list.map((x, i) => (i ? x.name.toLowerCase() : x.name)).join(' ')} ${e.tpl.name.toLowerCase()}`, speed: e.tpl.speed * list.reduce((k, x) => k * x.speed, 1), radius: e.tpl.radius * (n > 1 ? 1.3 : 1.15) };
  e.tier = n > 1 ? LOOT2 : LOOT;
  return e;
}
export const eliteText = (e) => (e.affixes ?? (e.elite ? [e.elite] : [])).map((a) => `<span style="color:${a.color}">${a.name}</span>: ${a.power}`).join('; ');

// ----- умения приставок --------------------------------------------------------------------------
const hex = (c) => (Math.round(Math.min(1, c[0] / 2.6) * 255) << 16) | (Math.round(Math.min(1, c[1] / 2.6) * 255) << 8) | Math.round(Math.min(1, c[2] / 2.6) * 255);
const AFFIX_FN = {
  fire(W, e, dt, d, s) {                                     // горящий след: лужи огня позади на 4 секунды
    s.fireT = (s.fireT ?? 0) - dt;
    if (s.lx == null) { s.lx = e.pos.x; s.lz = e.pos.z; }
    const moved = Math.hypot(e.pos.x - s.lx, e.pos.z - s.lz);
    if (s.fireT > 0 || moved < 1.1) return;
    s.fireT = 0.3; s.lx = e.pos.x; s.lz = e.pos.z;
    if (W.G.pools.filter((p) => p.owner === e).length >= 14) return;
    const shape = { shape: 'circle', radius: 1.35 }, g = W.shapeGroup(shape, 0xff6a1a, 0.45);
    W.placeShape(g, e.pos, null, 0.08); W.scene.add(g);
    W.G.pools.push({ owner: e, x: e.pos.x, z: e.pos.z, r: shape.radius, life: 4, dps: e.st.atk * 0.45, obj: g, fx: [2.6, 0.9, 0.2] });
  },
  frost(W, e, dt, d, s) {                                    // ледяная волна вокруг себя: урон и замедление
    s.frostT = (s.frostT ?? 3) - dt;
    if (s.frostT > 0 || d > 9) return;
    s.frostT = 7;
    const shape = { shape: 'circle', radius: 5.5 };
    e.actor?.attack(0.5);
    W.telegraph(shape, e.pos, null, 1.0, 0x8fd4ff, (t) => {
      W.vfx.ring(t.pos, 0xbfe8ff, 0.6, 6.2, 0.5); W.vfx.burst(t.pos, { n: 46, y: 0.3, color: [1.2, 2.0, 2.6], speed: 9, up: 3, life: 0.7, size: 0.4, grav: 4, radius: 1.5 });
      W.sfx.play('boom');
      if (W.inShape(shape, t.pos, null, W.P.pos, 0.4) && !W.world.obst.blocksAttack(t.pos, W.P.pos)) {
        W.damagePlayer(e.st.atk * 0.9);
        if (W.P.invuln <= 0) { W.P.slowT = 2.5; W.floatAt(W.P.pos, 3.2, 'Замедление', 'xp'); }
      }
    }, e);
  },
  swift(W, e, dt, d, s) {                                    // рывок сквозь героя по линии
    s.dashT = (s.dashT ?? 4) - dt;
    if (s.dashT > 0 || d < 4.5 || d > 15) return;
    s.dashT = 6;
    const dx = (W.P.pos.x - e.pos.x) / d, dz = (W.P.pos.z - e.pos.z) / d, len = d + 3, shape = { shape: 'rect', length: len, width: 2.2 };
    const from = { x: e.pos.x, z: e.pos.z }, dir = { x: dx, z: dz };
    e.state = 'cast'; e.castT = 0.75;
    e.actor?.attack(0.45);
    W.telegraph(shape, from, dir, 0.6, 0xa8f07a, (t) => {
      if (e.state === 'dead') return;
      let k = 1;
      const cover = W.world.obst.firstCover(from, { x: from.x + dx * len, z: from.z + dz * len });      // не проходит сквозь стены
      if (cover < 1) k = Math.max(0, cover - 0.05);
      e.pos.x = from.x + dx * len * k; e.pos.z = from.z + dz * len * k;
      W.vfx.streak(from, { x: dx, y: 0, z: dz }, len * k, 1.6, 0xa8f07a, 0.4);
      W.sfx.play('dash');
      if (W.inShape({ ...shape, length: len * k }, from, dir, W.P.pos, 0.4)) W.damagePlayer(e.st.atk * 1.3);
    }, e);
  },
  iron(W, e, dt, d, s) {                                     // каменная кожа на 3 секунды
    s.ironT = (s.ironT ?? 3) - dt;
    if (e.shieldT > 0) {
      e.shieldT -= dt;
      if (Math.random() < 0.3) W.vfx.emit(e.pos.x + (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * e.tpl.height, e.pos.z + (Math.random() - 0.5) * 1.6, 0, 0.6, 0, 0.5, 0.35, 1.8, 1.8, 2.0);
      return;
    }
    if (s.ironT > 0 || d > 14) return;
    s.ironT = 9; e.shieldT = 3;
    W.vfx.ring(e.pos, 0xd8dce6, 0.4, e.tpl.radius * 3, 0.5);
    W.floatAt(e.pos, e.tpl.height + 1.2, 'Каменная кожа', 'xp');
    W.sfx.play('swing');
  },
  cursed(W, e, dt, d, s) {                                   // слуги на 70% и 35% здоровья
    s.summoned ??= 0;
    const at = [0.7, 0.35][s.summoned];
    if (at == null || e.hp > e.st.hp * at) return;
    s.summoned++;
    W.floatAt(e.pos, e.tpl.height + 1.2, 'Встаньте, слуги!', 'xp');
    W.sfx.play('roar');
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * 6.28, m = W.makeEnemy('bone_servant', e.level, e.pos.x + Math.cos(a) * 3, e.pos.z + Math.sin(a) * 3, e.zone, { owner: e, state: 'chase' });
      W.activate(m);
      W.vfx.burst(m.pos, { n: 16, y: 0.3, color: [1.6, 0.7, 2.4], speed: 3, up: 5, life: 0.6, size: 0.4 });
    }
  },
  vampiric(W, e, dt, d, s) {                                 // затягивает раны, если его давно не били
    if ((s.sinceHit = (s.sinceHit ?? 0) + dt) > 3 && e.hp < e.st.hp) {
      e.hp = Math.min(e.st.hp, e.hp + e.st.hp * 0.025 * dt);
      if (Math.random() < 0.15) W.vfx.emit(e.pos.x, 0.5 + Math.random() * e.tpl.height, e.pos.z, 0, 1.4, 0, 0.6, 0.35, 2.6, 0.4, 0.5);
    }
  },
  storm(W, e, dt, d, s) {                                    // три удара молнии по месту, где стоит герой
    s.stormT = (s.stormT ?? 4) - dt;
    if (s.stormT > 0 || d > 16) return;
    s.stormT = 7;
    e.actor?.attack(0.5);
    const shape = { shape: 'circle', radius: 2.3 };
    for (let i = 0; i < 3; i++) W.G.timers.push({ t: i * 0.5, fn() {
      if (e.state === 'dead' || W.P.dead) return;
      const at = { x: W.P.pos.x + (Math.random() - 0.5) * 2, z: W.P.pos.z + (Math.random() - 0.5) * 2 };
      W.telegraph(shape, at, null, 0.75, 0xffe46a, (t) => {
        W.vfx.pillar(t.pos, 0.5, 18, 0xfff2a0, 0.25); W.vfx.flashAt(t.pos, 0xfff0a0, 80); W.vfx.ring(t.pos, 0xffe46a, 0.3, 2.8, 0.3);
        W.vfx.burst(t.pos, { n: 22, y: 0.2, color: [2.6, 2.4, 1.0], speed: 7, up: 6, life: 0.4, size: 0.3, grav: 10 });
        W.sfx.play('thunder');
        if (W.inShape(shape, t.pos, null, W.P.pos, 0.4)) W.damagePlayer(e.st.atk * 0.85);
      }, e);
    } });
  },
};
const has = (e, id) => e.affixes?.some((a) => a.id === id);

// каждый кадр, пока элита гонится за героем или замахивается
export function eliteTick(W, e, dt, dist) {
  const s = (e.eliteSt ??= {});
  if (!s.seen) {                                             // первая встреча: подпись над врагом и строка в журнале
    s.seen = true;
    W.ui.log(`Элита: <b style="color:${e.elite.color}">${e.tpl.name}</b> — ${e.affixes.map((a) => a.power).join(', ')}.`);
  }
  for (const a of e.affixes) AFFIX_FN[a.id]?.(W, e, dt, dist, s);
}
// враг получает удар: каменная кожа гасит урон, шипы возвращают часть герою
export function eliteOnHit(W, e, dmg) {
  const s = (e.eliteSt ??= {});
  s.sinceHit = 0;
  if (e.shieldT > 0) { dmg = Math.max(1, Math.round(dmg * 0.25)); if (Math.random() < 0.5) W.vfx.sparks?.(e.pos, e.tpl.height * 0.6, false); }
  if (has(e, 'thorns') && !W.P.dead) {
    const back = Math.min(W.P.stats.maxHp * 0.06, dmg * 0.12);
    s.thornAcc = (s.thornAcc ?? 0) + back;
    if (s.thornAcc >= 2) {                                   // мелкие отражения копятся, чтобы не сыпать цифрами
      W.damagePlayer(s.thornAcc, true);
      W.vfx.burst(W.P.pos, { n: 6, y: 1.2, color: [0.6, 2.4, 1.9], speed: 3, up: 2, life: 0.3, size: 0.25 });
      s.thornAcc = 0;
    }
  }
  return dmg;
}
// враг попал по герою
export function eliteOnDealt(W, e, dealt) {
  if (!dealt || !has(e, 'vampiric')) return;
  e.hp = Math.min(e.st.hp, e.hp + dealt * 0.5);
  W.vfx.burst(e.pos, { n: 8, y: e.tpl.height * 0.6, color: [2.6, 0.4, 0.5], speed: 2, up: 3, life: 0.4, size: 0.3 });
}
// гибель: огненный взрывается, слуги проклятого рассыпаются
export function eliteOnDeath(W, e) {
  for (const p of W.G.pools) if (p.owner === e) p.life = Math.min(p.life, 1.2);
  for (const m of W.G.enemies) if (m.owner === e && m.state !== 'dead') { m.hp = 0; m.state = 'dead'; m.deadT = 0; m.actor?.setState('death'); if (m.bar) m.bar.visible = false; }
  if (has(e, 'fire')) {
    const shape = { shape: 'circle', radius: 3.6 }, at = { x: e.pos.x, z: e.pos.z };
    W.telegraph(shape, at, null, 1.1, 0xff6a1a, (t) => {
      W.vfx.flashAt(t.pos, 0xff8a3a, 120); W.vfx.ring(t.pos, 0xffa040, 0.5, 4.2, 0.5);
      W.vfx.burst(t.pos, { n: 60, y: 0.3, color: [2.6, 1.0, 0.25], speed: 9, up: 9, life: 0.8, size: 0.5, grav: 12, radius: 1.2 });
      W.sfx.play('boom'); W.vfx.kick(0.5);
      if (W.inShape(shape, t.pos, null, W.P.pos, 0.4)) W.damagePlayer(e.st.atk * 1.5);
    });
  }
}
export const eliteColor = (e) => hex(e.elite.spark);
