// Глава «Пограничье» (10–20 ур.): цепочка коменданта Брандта в гавани Предела.
// Дюны → орочий дозор → гонец вождя (бежит к Стану, его надо догнать) → сигнальные костры (поджечь и отбить стражу) → вызов Гхарру.
// Данные заданий: CHAPTER1, SIGNAL_FIRES, COURIER_ROUTE в js/mainland-data.js. Задания обычные (P.quests), трекер их видит.
import * as THREE from 'three';
import { QUESTS, BOSSES } from './data.js';
import { CHAPTER1, SIGNAL_FIRES, COURIER_ROUTE, M_LAIRS, MAIN } from './mainland-data.js';

export function initChapter(W) {
  const { P, G, ui, sfx, vfx, scene, world } = W;
  const st = (id) => P.quests[id];
  const current = () => CHAPTER1.find((id) => st(id)?.s !== 'done') ?? null;      // текущая ступень главы

  // ----- гонец -----
  let courier = null, courierWait = 3, leg = 0;
  function spawnCourier() {
    const [x, z] = COURIER_ROUTE[0];
    courier = W.makeEnemy('orc_courier', 15, x, z, 'm1', { quest: true });
    courier.wanderT = 1e9; leg = 1;
    for (let i = 0; i < 3; i++) { const e = W.makeEnemy('orc_scout', 14, x + (i - 1) * 3, z + 3, 'm1', { owner: courier }); e.escort = courier; e.wanderT = 1e9; }
    ui.log('<b>Гонец вождя</b> вышел из дюн и бежит на восток к Стану вождя.');
  }
  function courierTick(dt) {
    if (st('m_c3')?.s !== 'active') return;
    if (!courier || !G.enemies.includes(courier)) { courier = null; if ((courierWait -= dt) <= 0) { courierWait = 30; spawnCourier(); } return; }
    if (courier.state === 'dead') return;
    if (courier.state === 'chase') courier.state = 'idle';            // не дерётся: только бежит
    const [tx, tz] = COURIER_ROUTE[leg], dx = tx - courier.pos.x, dz = tz - courier.pos.z, d = Math.hypot(dx, dz);
    const sp = courier.stun > 0 ? 0 : courier.tpl.speed * dt;
    if (d < 1.5) {
      if (++leg >= COURIER_ROUTE.length) {                   // ушёл: следующий выйдет через полминуты
        courier.hp = 0; courier.state = 'dead'; courier.deadT = 99; if (courier.actor) courier.actor.root.visible = false;
        ui.log('<span class="bad">Гонец добежал до Стана вождя.</span> Следующий выйдет из дюн через полминуты.'); courier = null; courierWait = 30;
      }
    } else if (sp > 0) {
      courier.pos.x += dx / d * sp; courier.pos.z += dz / d * sp;
      if (courier.actor) { courier.actor.root.position.x = courier.pos.x; courier.actor.root.position.z = courier.pos.z; courier.actor.root.rotation.y = Math.atan2(dx, dz); courier.actor.setState('run'); }
    }
    for (const e of G.enemies) if (e.escort === courier && e.state === 'idle') { e.spawn.x = courier.pos.x; e.spawn.z = courier.pos.z; e.pos.x += (courier.pos.x - 3 - e.pos.x) * Math.min(1, dt * 1.5); e.pos.z += (courier.pos.z + 2 - e.pos.z) * Math.min(1, dt * 1.5); if (e.actor) e.actor.setState('run'); }
  }

  // ----- сигнальные костры -----
  const fires = SIGNAL_FIRES.map((f) => {
    const g = new THREE.Group(); g.position.set(f.x, 0, f.z);
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3018, roughness: 1 }), cloth = new THREE.MeshStandardMaterial({ color: 0x8a1a12, roughness: 0.9, side: THREE.DoubleSide });
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 3.2, 6), wood); const a = (i / 7) * Math.PI * 2; m.position.set(Math.cos(a) * 0.7, 1.2, Math.sin(a) * 0.7); m.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45); m.castShadow = true; g.add(m); }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 6, 6), wood); pole.position.set(2.2, 3, 0); g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), cloth); flag.position.set(3.0, 4.6, 0); g.add(flag);
    const light = new THREE.PointLight(0xff7a2a, 0, 26, 1.6); light.position.set(f.x, 3, f.z);      // в сцену не добавляется: горящий костёр попадает в world.lights, свет даёт общий запас (js/game/loop.js)
    scene.add(g); world.obst.add(f.x, f.z, 1.6);
    const o = { kind: 'chapter', x: f.x, z: f.z, reach: 3.8, label: 'Сигнальный костёр орков', get action() { return burnt(f.id) ? 'Догорает' : wave ? 'Стража!' : 'Поджечь'; }, use: () => light_(f, o) };
    W.clickable(o, f.x, f.z, 1.6, 3.4);
    return { f, o, light, g };
  });
  const burnt = (id) => (st('m_c4')?.burnt ?? []).includes(id) || st('m_c4')?.s === 'done' || st('m_c4')?.s === 'ready';
  let wave = null;                                           // { fire, list }
  function light_(f) {
    const q = st('m_c4');
    if (!q || q.s !== 'active') { ui.log('Сигнальный костёр орков. Комендант Брандт скажет, когда его поджечь.'); return; }
    if (burnt(f.id)) { ui.log('Этот костёр уже прогорел.'); return; }
    if (wave) { ui.log('Сначала отбейте стражу у горящего костра.'); return; }
    const L = 16 + Math.floor(Math.random() * 2), list = [];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, type = i % 3 === 2 ? 'orc_thrower' : 'orc_raider'; const e = W.makeEnemy(type, L, f.x + Math.cos(a) * 16, f.z + Math.sin(a) * 16, 'm2', { owner: f, state: 'chase' }); W.activate(e); list.push(e); }
    const boss = W.makeEnemy('orc_brute', L + 1, f.x + 18, f.z, 'm2', { owner: f, state: 'chase' }); W.activate(boss); list.push(boss);
    wave = { f, list };
    vfx.pillar(new THREE.Vector3(f.x, 0, f.z), 2, 14, 0xff6a2a, 1.2); sfx.play('horn');
    ui.banner('Костёр горит — орки сбегаются!');
  }
  function waveTick() {
    for (const s of fires) { const on = burnt(s.f.id) || wave?.f === s.f; const i = world.lights.indexOf(s.light); if (on && i < 0) world.lights.push(s.light); else if (!on && i >= 0) world.lights.splice(i, 1); if (on && Math.random() < 0.6) vfx.emit(s.f.x + (Math.random() - 0.5), 1.4, s.f.z + (Math.random() - 0.5), 0, 3 + Math.random() * 2, 0, 1.2, 0.5, 2.6, 1.3, 0.4); }
    if (!wave) return;
    if (wave.list.some((e) => e.state !== 'dead')) return;
    const q = st('m_c4');
    if (q) { (q.burnt ??= []).push(wave.f.id); W.questProgress((g) => g.signal); }
    ui.banner(`Сигнальный костёр уничтожен · ${q?.burnt?.length ?? 0} из 3`); sfx.play('quest');
    wave = null; W.save(); ui.refresh();
  }

  // ----- вызов Гхарру: вождь выходит сразу, не дожидаясь возрождения -----
  QUESTS.m_c5.onAccept = () => {
    const g = G.enemies.find((e) => e.type === 'orc_warlord');
    if (g && g.state === 'dead') { G.bossNext.orc_warlord = 0; g.deadT = 99; }
    ui.banner('Гхарр принял вызов');
  };
  QUESTS.m_c3.onAccept = () => { courierWait = 0; };

  // ----- комендант -----
  (W.npcRoles ??= {}).commander = (n, ctx) => {
    const { row, section, say, box, el } = ctx;
    const id = current();
    section('Глава «Пограничье»');
    box.appendChild(el('p', 'small muted', CHAPTER1.map((q, i) => `<span class="${st(q)?.s === 'done' ? 'good' : q === id ? '' : 'muted'}">${i + 1}. ${QUESTS[q].name}</span>`).join(' → ')));
    if (!id) { say('Пограничье твоё. Гхарр повержен, гавань спит спокойно. Магистр Ольгерд ждёт тебя.'); return; }
    const q = QUESTS[id], s = st(id), rw = `Награда: ${q.reward.coins} монет · ${q.reward.xp} опыта · ${q.reward.sp} SP`;
    if (!s) {
      say(q.say);
      row(`<b>${q.name}</b> <span class="${P.level < q.level ? 'bad' : 'muted'}">с ур. ${q.level}</span><br><span class="small">${q.where}<br>${rw}</span>`, P.level < q.level ? `С ${q.level} уровня` : 'Принять', () => { W.actions.questAccept(id); ctx.rerender(); }, P.level < q.level);
    } else if (s.s === 'active') row(`<b>${q.name}</b><br><span class="small">${q.where}</span>`, `${s.n}/${q.goal.n}`, null, true);
    else if (s.s === 'ready') row(`<b>${q.name}</b><br><span class="small good">Выполнено. ${rw}</span>`, 'Получить награду', () => { W.actions.questClaim(id); ctx.rerender(); });
  };

  // ----- метки на карте -----
  function marks() {
    const id = current(), s = id && st(id), cmd = world.cityNpcs.find((n) => n.def.role === 'commander');
    if (!id || !cmd) return [];
    if (!s || s.s === 'ready') return P.pos.x < -4500 ? [{ x: cmd.x, z: cmd.z, icon: s ? 'ready' : 'quest', name: QUESTS[id].name }] : [];
    if (id === 'm_c1') return [{ x: MAIN.x, z: MAIN.z + 420, icon: 'quest', name: QUESTS[id].name }];
    if (id === 'm_c2') return [{ x: MAIN.x + 20, z: MAIN.z + 300, icon: 'quest', name: QUESTS[id].name }];
    if (id === 'm_c3') return courier ? [{ x: courier.pos.x, z: courier.pos.z, icon: 'bossquest', name: 'Гонец вождя' }] : [];
    if (id === 'm_c4') return fires.filter((s2) => !burnt(s2.f.id)).map((s2) => ({ x: s2.f.x, z: s2.f.z, icon: 'fire', name: 'Сигнальный костёр' }));
    if (id === 'm_c5') return [{ x: M_LAIRS.orc_camp.x, z: M_LAIRS.orc_camp.z, icon: 'bossquest', name: BOSSES.orc_warlord.name }];
    return [];
  }

  (W.ticks ??= []).push((dt) => { courierTick(dt); waveTick(); });
  W.chapter = { current, marks, fires, get courier() { return courier; }, spawnCourier };
  return W.chapter;
}
