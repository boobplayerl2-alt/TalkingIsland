// ============================================================================
//  СОВМЕСТНАЯ ОСАДА: «Защита замка» вдвоём через игровой сервер (server/server.mjs, комнаты и пересылка rm).
//  Хозяин комнаты ведёт бой: волны, враги, ворота и замок живут только у него. Десять раз в секунду он
//  отправляет напарнику снимок: фаза, волна, ворота, замок и все враги (место, поворот, здоровье, действие).
//  Напарник видит тех же врагов «куклами» (e.puppet в js/game/enemies.js) и бьёт их: удар уходит хозяину
//  как {k:'hit'} и засчитывается там. Враги хозяина выбирают ближайшего из двух героев (foe), удар по напарнику
//  уходит ему как {k:'hurt'}. Героев друг друга оба видят через общий мир (js/net-world.js).
//  Павший герой встаёт у замка через несколько секунд, пока жив напарник; оборона падает, когда пали оба.
//  Работает только онлайн: локальная игра этого модуля не замечает.
// ============================================================================
export function initCoop(W) {
  const { P, G, ui, sfx } = W;
  const co = {
    role: null, code: null, mate: null, status: 'off',          // off | waiting | paired
    mateAt: null,                                                 // у хозяина: где напарник { pos, dead, t }
    puppets: new Map(), snapAt: 0, sendT: 0, posT: 0, cid: 0, inSiege: false,
  };
  W.coop = co;
  const send = (d) => W.net?.send({ t: 'rm', d });
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  co.available = () => !!W.net?.connected;
  co.paired = () => co.status === 'paired' && !!co.mate;
  co.create = () => W.net?.send({ t: 'room', op: 'create' });
  co.join = (code) => W.net?.send({ t: 'room', op: 'join', code: String(code || '').trim().toUpperCase() });
  co.leave = () => { W.net?.send({ t: 'room', op: 'leave' }); reset('Вы вышли из комнаты.'); };
  function reset(text) {
    co.role = null; co.code = null; co.mate = null; co.status = 'off'; co.mateAt = null;
    clearPuppets();
    if (text) ui.log(text);
    W.castle?.coopChanged?.();
  }

  // ----- сообщения сервера и напарника -----
  co.onNet = (m) => {
    if (m.t === 'room') {
      if (m.op === 'created') { co.role = 'host'; co.code = m.code; co.status = 'waiting'; ui.log(`Комната для совместной осады: код <b>${esc(m.code)}</b>. Передайте его другу.`); }
      else if (m.op === 'joined') {
        co.role = m.me; co.code = m.code; co.status = 'paired'; co.mate = m.me === 'host' ? m.guest : m.host;
        ui.banner(`Напарник: ${co.mate.name}`); sfx.play('quest');
        ui.log(`<span class="good">Совместная осада:</span> с вами ${esc(co.mate.name)}. ${co.role === 'host' ? 'Вы хозяин: выберите сложность и начните оборону.' : 'Хозяин начнёт оборону, вас перенесёт в замок.'}`);
      } else if (m.op === 'left') { const n = co.mate?.name; reset(`${esc(n ?? 'Напарник')} покинул комнату.`); if (G.castle && W.castle?.state.guest) W.castle.exit(false); }
      else if (m.op === 'error') ui.log(`<span class="bad">${esc(m.text)}</span>`);
      W.castle?.coopChanged?.();
      return;
    }
    const d = m.d; if (!d || typeof d !== 'object') return;
    if (co.role === 'host') onHost(d); else if (co.role === 'guest') onGuest(d);
  };

  // ===================================================================== ХОЗЯИН
  function onHost(d) {
    if (d.k === 'gp') co.mateAt = { pos: { x: +d.x || 0, z: +d.z || 0 }, dead: !!d.dead, t: performance.now(), isMate: true, inCastle: !!d.c };
    else if (d.k === 'hit') {
      const e = G.enemies.find((m) => m.castle && m.cid === d.id && m.state !== 'dead');
      if (!e || !e.actor) return;
      const before = e.hp;
      W.damageEnemy(e, 0, { raw: Math.max(1, Math.min(e.st.hp, d.dmg | 0)), from: e.pos, forge: true, stun: Math.min(3, +d.stun || 0), mate: true });
      if (before > 0 && e.state === 'dead') send({ k: 'kill', xp: Math.round(e.st.xp ?? 0), sp: Math.round(e.st.sp ?? 0) });
    } else if (d.k === 'left') { co.mateAt = null; }
  }
  // ближайший к врагу живой герой: свой или напарник
  co.foe = (e) => {
    const m = co.mateAt;
    if (co.role !== 'host' || !m || !m.inCastle || m.dead || performance.now() - m.t > 2500) return P;
    const dh = P.dead ? 1e9 : Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z), dm = Math.hypot(m.pos.x - e.pos.x, m.pos.z - e.pos.z);
    return dm < dh ? m : P;
  };
  co.hurt = (foe, amount) => { if (foe && foe.isMate) send({ k: 'hurt', a: Math.round(amount) }); else W.damagePlayer(amount); };
  co.mateHit = (pos, r = 0.95) => { const m = co.mateAt; return !!m && m.inCastle && !m.dead && Math.hypot(m.pos.x - pos.x, m.pos.z - pos.z) < r; };
  co.mateAlive = () => co.paired() && !!co.mateAt && co.mateAt.inCastle && !co.mateAt.dead && performance.now() - co.mateAt.t < 4000;
  const STATE_CODE = { march: 'r', chase: 'r', return: 'r', windup: 'a', siege: 'a', cstrike: 'a', cast: 'a', dead: 'd' };
  function snapshot() {
    const st = W.castle.state, list = [];
    for (const e of G.enemies) {
      if (!e.castle || !e.actor || (e.state === 'dead' && e.deadT > 1.5)) continue;
      e.cid ??= ++co.cid;
      const s = STATE_CODE[e.state] ?? 'i', moving = s === 'r' && e.actor.state === 'run';
      list.push([e.cid, e.type, e.tpl.model, e.tpl.name, +e.pos.x.toFixed(2), +e.pos.z.toFixed(2), +(e.ry ?? 0).toFixed(2), +(Math.max(0, e.hp) / e.st.hp).toFixed(3), moving ? 'r' : s === 'r' ? 'i' : s, e.scaleMul ?? 1, e.level, e.boss2 ? 1 : 0]);
    }
    send({ k: 'snap', ph: st.phase, w: st.wave, g: +st.gate.toFixed(3), b: +st.banner.toFixed(3), gd: st.gateDown ? 1 : 0, kl: st.kills, tm: Math.round(st.time), cl: st.cleared, tier: st.tier, e: list });
  }
  co.hostStart = (tier) => { if (co.role === 'host' && co.paired()) { send({ k: 'start', tier }); co.inSiege = true; } };
  co.hostEnd = (won, why, reward) => { if (co.role === 'host' && co.paired()) send({ k: 'end', won, why, waves: W.castle.state.cleared, tier: W.castle.state.tier, reward: !!reward }); };
  co.hostLeave = () => { if (co.role === 'host' && co.paired()) send({ k: 'leave' }); co.inSiege = false; };

  // ===================================================================== НАПАРНИК
  function onGuest(d) {
    if (d.k === 'start') { W.castle?.enterGuest?.(d.tier); }
    else if (d.k === 'snap') applySnap(d);
    else if (d.k === 'hurt') { if (G.castle) W.damagePlayer(Math.max(0, d.a | 0)); }
    else if (d.k === 'kill') W.gainXp(Math.max(0, d.xp | 0), Math.max(0, d.sp | 0));
    else if (d.k === 'end') { W.castle?.guestEnd?.(!!d.won, d.why, d.waves | 0, d.tier); }
    else if (d.k === 'leave') { if (G.castle && W.castle?.state.guest) { W.castle.exit(false); ui.log('Хозяин покинул замок.'); } }
  }
  function clearPuppets() {
    for (const e of co.puppets.values()) if (e.state !== 'dead') { e.hp = 0; e.state = 'dead'; e.deadT = 99; if (e.actor) e.actor.root.visible = false; if (e.bar) e.bar.visible = false; }
    co.puppets.clear();
  }
  co.clearPuppets = clearPuppets;
  function applySnap(d) {
    if (!G.castle || !W.castle?.state.guest) return;
    const st = W.castle.state;
    st.phase = d.ph; st.wave = d.w | 0; st.gate = +d.g; st.banner = +d.b; st.gateDown = !!d.gd; st.kills = d.kl | 0; st.time = d.tm | 0; st.cleared = d.cl | 0;
    if (d.gd && !st.gateBroken) { st.gateBroken = true; W.castle.breakGate?.(); }
    const now = performance.now(), seen = new Set();
    for (const [id, type, model, name, x, z, ry, hp, s, scale, level, boss] of d.e || []) {
      seen.add(id);
      let e = co.puppets.get(id);
      if (!e) {
        e = W.makeEnemy(type, level || P.level, x, z, 'castle', { castle: true, puppet: true, rid: id, state: 'idle', boss2: !!boss });
        e.tpl = { ...e.tpl, model, name, noRespawn: true };
        e.scaleMul = scale; e.net = { x, z, ry, s, t: now };
        W.activate(e);
        if (scale && scale !== 1) e.actor.root.scale.multiplyScalar(scale);
        co.puppets.set(id, e);
      }
      e.net = { x, z, ry, s, t: now };
      e.hp = Math.min(e.hp, Math.max(s === 'd' ? 0 : 1, hp * e.st.hp));       // свои удары уже уменьшили полоску: берём меньшее
      if (hp * e.st.hp > e.hp + e.st.hp * 0.05) e.hp = hp * e.st.hp;            // хозяин вылечил (знахарка)
    }
    for (const [id, e] of co.puppets) if (!seen.has(id)) { if (e.state !== 'dead') { e.hp = 0; e.state = 'dead'; e.deadT = 0; e.actor?.setState('death'); if (e.bar) e.bar.visible = false; if (P.target === e) P.target = null; } co.puppets.delete(id); }
  }
  // кукла: плавно идёт к присланной точке и повторяет действие
  co.puppetStep = (e, dt) => {
    const n = e.net; if (!n || !e.actor) return;
    if (n.s === 'd') { if (e.state !== 'dead') { e.hp = 0; e.state = 'dead'; e.deadT = 0; e.actor.setState('death'); if (e.bar) e.bar.visible = false; if (P.target === e) P.target = null; } return; }
    const k = Math.min(1, dt * 10);
    e.pos.x += (n.x - e.pos.x) * k; e.pos.z += (n.z - e.pos.z) * k;
    let dr = n.ry - (e.ry ?? 0); dr = Math.atan2(Math.sin(dr), Math.cos(dr)); e.ry = (e.ry ?? 0) + dr * k;
    e.actor.root.rotation.y = e.ry;
    if (n.s === 'a' && e.lastS !== 'a') e.actor.attack(0.4);
    else if (n.s !== 'a') e.actor.setState(n.s === 'r' ? 'run' : 'idle');
    e.lastS = n.s;
    e.actor.root.position.x = e.pos.x; e.actor.root.position.z = e.pos.z;
    e.actor.update(dt);
  };
  // напарник ударил куклу: урон уходит хозяину
  co.hit = (e, dmg, stun) => send({ k: 'hit', id: e.rid, dmg: Math.round(dmg), stun: stun || 0 });

  // ----- каждый кадр (из js/castle.js, пока идёт осада) -----
  co.tick = (dt) => {
    if (!co.paired()) return;
    co.posT -= dt; co.sendT -= dt;
    if (co.role === 'guest' && co.posT <= 0) { co.posT = 0.1; send({ k: 'gp', x: +P.pos.x.toFixed(2), z: +P.pos.z.toFixed(2), dead: P.dead ? 1 : 0, c: G.castle ? 1 : 0 }); }
    if (co.role === 'host' && G.castle && co.sendT <= 0) { co.sendT = 0.1; snapshot(); }
  };
  // напарник вне замка тоже сообщает, где он: хозяин не будет водить на него врагов
  setInterval(() => { if (co.role === 'guest' && co.paired() && !G.castle) send({ k: 'gp', x: 0, z: 0, dead: 0, c: 0 }); }, 1000);
  return co;
}
