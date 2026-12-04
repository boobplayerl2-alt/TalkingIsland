// ============================================================================
//  МИРОВЫЕ СОБЫТИЯ. Раз в 15–20 минут где-то на острове что-то случается: набег разбойников на стоянку,
//  редкий зверь-вожак или упавшая звезда, которую стерегут огоньки. Место выбирается в районе по уровню героя,
//  метка видна на мини-карте и большой карте (ui.questMarks), справа под заданиями — плашка с таймером.
//  Победа даёт сундук с монетами, вещью и обломками. Не успели — событие уходит.
//  В подземельях, замке и шахматах события не начинаются. Проверка из консоли: __game.W.events.start('raid').
// ============================================================================
import * as THREE from 'three';
import { ZONES, zoneAt, onIsland, distToRoads, rollGear, QUALITY, CONFIG } from './data.js';
import { forceElite } from './elites.js';
import { art } from './icons.js';

export const EVENTS_CFG = { first: 240, gap: [900, 1200] };      // секунды: первое событие и промежуток между ними

const KINDS = {
  raid: { name: 'Набег разбойников', icon: 'bossquest', time: 300, color: '#ff9a6a',
    text: 'Разбойники грабят стоянку. Отбейте три волны.', done: 'Набег отбит' },
  beast: { name: 'Редкий зверь', icon: 'target', time: 480, color: '#ffd27a',
    text: 'Вожак стаи вышел на охоту. Выследите и одолейте его.', done: 'Вожак повержен' },
  star: { name: 'Упавшая звезда', icon: 'spark', time: 360, color: '#9fd8ff',
    text: 'С неба упал осколок звезды. Огоньки не подпускают к нему.', done: 'Звезда ваша' },
};
// кто приходит в набег и кто стережёт звезду, по уровню района
const RAIDERS = (lv) => (lv <= 3 ? ['bandit', 'bandit', 'archer'] : lv <= 6 ? ['bandit', 'archer', 'brigand'] : ['brigand', 'archer', 'skel_rogue']);
const BEASTS = (lv) => (lv <= 3 ? ['wolf', 'tusker', 'boarlet'] : lv <= 6 ? ['cliffwolf', 'tusker', 'stoneboar'] : ['cliffwolf', 'stoneboar', 'cliffgiant']);
const GUARDS = (lv) => (lv <= 5 ? ['seawisp'] : ['minewisp', 'seawisp']);

export function initEvents(W) {
  const { P, G, ui, vfx, sfx, scene } = W;
  const rand = (a, b) => a + Math.random() * (b - a);
  let next = EVENTS_CFG.first, cur = null, seq = 0;

  // ----- плашка события -----
  const box = document.createElement('div');
  box.className = 'skin-panel world-event'; box.style.display = 'none';
  (document.getElementById('hud') ?? document.body).appendChild(box);
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function renderBox() {
    if (!cur) { box.style.display = 'none'; return; }
    const K = KINDS[cur.kind], d = Math.round(Math.hypot(cur.x - P.pos.x, cur.z - P.pos.z));
    box.style.display = 'flex'; box.style.setProperty('--ec', K.color);
    box.innerHTML = `${art(K.icon)}<div><b>${K.name}</b><span>${cur.where} · ${cur.stage}</span><small>${d > 20 ? `${d} м от вас · ` : ''}осталось ${fmt(cur.left)}</small></div>`;
  }

  // ----- место -----
  function pickSpot() {
    const want = Math.max(1, Math.min(10, P.level));
    for (let i = 0; i < 400; i++) {
      const a = Math.random() * Math.PI * 2, r = rand(120, 650), x = Math.cos(a) * r, z = Math.sin(a) * r;
      const zid = zoneAt(x, z), Z = ZONES[zid];
      if (!Z?.lv || Z.safe || !onIsland(x, z, 40)) continue;
      if (want < Z.lv[0] - 1 || want > Z.lv[1] + 2) continue;
      if (distToRoads(x, z) > 45 || distToRoads(x, z) < 8) continue;
      const lv = Math.max(Z.lv[0], Math.min(Z.lv[1], want));
      return { x, z, zid, lv, where: Z.name };
    }
    return null;
  }
  const spawn = (type, lv, x, z) => {
    const e = W.makeEnemy(type, lv, x, z, cur.zid, { event: cur.id });
    e.tpl = { ...e.tpl, noRespawn: true, aggro: Math.max(e.tpl.aggro ?? 12, 22), leash: 60 };
    e.spawn = { x: cur.x, z: cur.z };
    return e;
  };
  const alive = () => G.enemies.filter((e) => e.event === cur.id && e.state !== 'dead');

  // ----- начало -----
  function start(kind) {
    if (cur || G.dng || G.castle || G.chess) return false;
    const spot = pickSpot();
    if (!spot) return false;
    kind ??= Object.keys(KINDS)[Math.floor(Math.random() * 3)];
    cur = { id: `ev${++seq}`, kind, ...spot, left: KINDS[kind].time, wave: 0, stage: '', objs: [] };
    const K = KINDS[kind];
    if (kind === 'raid') { cur.stage = 'волна 1 из 3'; raidWave(); campfire(); }
    else if (kind === 'beast') {
      const type = BEASTS(cur.lv)[Math.floor(Math.random() * 3)], e = spawn(type, Math.min(10, cur.lv + 1), cur.x, cur.z);
      forceElite(e, 2, { hp: 2.6, name: 'Вожак' });
      cur.boss = e; cur.stage = e.tpl.name;
      for (let i = 0; i < 3; i++) spawn(BEASTS(cur.lv)[i % 3], cur.lv, cur.x + rand(-6, 6), cur.z + rand(-6, 6));
    } else {
      cur.stage = 'стражи у звезды';
      crater();
      const g = GUARDS(cur.lv);
      for (let i = 0; i < 6 + Math.floor(cur.lv / 3); i++) { const a = (i / 7) * Math.PI * 2; spawn(g[i % g.length], cur.lv, cur.x + Math.cos(a) * 7, cur.z + Math.sin(a) * 7); }
    }
    ui.banner(K.name);
    ui.log(`<b style="color:${K.color}">Событие: ${K.name}</b> — ${cur.where}. ${K.text} Метка на карте, осталось ${fmt(cur.left)}.`);
    sfx.play('horn');
    renderBox();
    return true;
  }
  function raidWave() {
    cur.wave++;
    const types = RAIDERS(cur.lv), n = 3 + cur.wave + Math.floor(cur.lv / 4);
    for (let i = 0; i < n; i++) { const a = rand(0, 6.28), d = rand(4, 9); spawn(types[i % types.length], cur.lv, cur.x + Math.cos(a) * d, cur.z + Math.sin(a) * d); }
    if (cur.wave === 3) { const e = spawn(types[2], Math.min(10, cur.lv + 1), cur.x, cur.z); forceElite(e, 1, { name: 'Атаман' }); }
    cur.stage = `волна ${cur.wave} из 3`;
  }
  // костёр разбойников и упавшая звезда: простые меши, убираются по окончании
  function campfire() {
    const g = new THREE.Group();
    const logs = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 1 }));
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.4, 7), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a3a).multiplyScalar(2), transparent: true, opacity: 0.85 }));
    fire.position.y = 0.8; g.add(logs, fire); g.position.set(cur.x, 0, cur.z); scene.add(g); cur.objs.push(g);
    W.world.emitters?.push({ kind: 'fire', x: cur.x, z: cur.z, event: cur.id });
  }
  function crater() {
    const g = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 0), new THREE.MeshStandardMaterial({ color: 0x2a3550, emissive: new THREE.Color(0x6fb8ff), emissiveIntensity: 1.6, roughness: 0.4, flatShading: true }));
    rock.position.y = 0.8; rock.rotation.set(0.4, 0.8, 0.2);
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 3.4, 28), new THREE.MeshBasicMaterial({ color: 0x1a1410, transparent: true, opacity: 0.6, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
    g.add(rock, ring); g.position.set(cur.x, 0, cur.z); scene.add(g); cur.objs.push(g); cur.rock = rock;
    vfx.pillar(new THREE.Vector3(cur.x, 0, cur.z), 1.6, 40, 0xbfe4ff, 1.6); vfx.ring(new THREE.Vector3(cur.x, 0, cur.z), 0x9fd8ff, 1, 14, 1);
  }

  // ----- конец -----
  function finish(won) {
    const K = KINDS[cur.kind], at = new THREE.Vector3(cur.x, 0, cur.z);
    if (won) {
      const lv = Math.min(10, Math.max(cur.lv, P.level));
      W.spawnDrop('coins', at, Math.round((60 + lv * 45) * (cur.kind === 'beast' ? 1.6 : 1.2)));
      const g = rollGear(lv, P.clsId);
      if (g) W.spawnDrop('item', at, W.makeItem(g.id, Math.min(3, Math.max(cur.kind === 'beast' ? 2 : 1, g.q + 1))));
      W.spawnDrop('mat', at, { id: 'shard', n: 2 + Math.floor(lv / 2) });
      if (cur.kind === 'star') { W.spawnDrop('mat', at, { id: 'spark', n: 3 }); W.spawnDrop('potion', at, 'mp'); }
      W.gainXp(Math.round(80 + lv * 60), 10 + lv * 3);
      vfx.pillar(at, 2.2, 22, 0xffe6a0, 1.4); vfx.ring(at, 0xffd27a, 1, 10, 0.8);
      ui.banner(K.done); ui.log(`<span class="good">${K.done}.</span> Награда лежит на месте события.`);
      sfx.play('quest');
      W.daily?.track('event', 1);
      P.events = (P.events || 0) + 1;
    } else {
      for (const e of alive()) { e.hp = 0; e.state = 'dead'; e.deadT = 99; if (e.actor) e.actor.root.visible = false; if (e.bar) e.bar.visible = false; }
      ui.log(`Событие «${K.name}» закончилось: ${cur.kind === 'raid' ? 'разбойники ушли с добычей' : cur.kind === 'beast' ? 'вожак ушёл в чащу' : 'звезда погасла'}.`);
    }
    for (const o of cur.objs) { scene.remove(o); o.traverse((c) => { c.geometry?.dispose(); c.material?.dispose?.(); }); }
    if (W.world.emitters) W.world.emitters = W.world.emitters.filter((m) => m.event !== cur.id);
    cur = null; next = rand(...EVENTS_CFG.gap); renderBox();
  }

  // ----- каждый кадр -----
  let acc = 0;
  function update(dt) {
    if (!cur) { if (!G.dng && !G.castle && !G.chess && !P.dead && !W.mainland?.at(P.pos)) { next -= dt; if (next <= 0 && !start()) next = 60; } return; }
    cur.left -= dt;
    if (cur.rock) { cur.rock.rotation.y += dt * 0.8; if (Math.random() < 0.4) vfx.emit(cur.x + rand(-1, 1), 1, cur.z + rand(-1, 1), 0, 2.5, 0, 1, 0.3, 1.2, 2.0, 2.6); }
    if ((acc += dt) < 0.25) return;
    acc = 0;
    const left = alive().length;
    if (cur.kind === 'raid' && left === 0) { if (cur.wave < 3) { raidWave(); ui.banner(`Набег: волна ${cur.wave} из 3`); } else return finish(true); }
    else if (cur.kind === 'beast' && cur.boss.state === 'dead') return finish(true);
    else if (cur.kind === 'star') { cur.stage = left ? `стражей осталось: ${left}` : 'звезда свободна'; if (!left) return finish(true); }
    if (cur.left <= 0) return finish(false);
    renderBox();
  }
  const marks = () => (cur ? [{ x: cur.x, z: cur.z, icon: 'bossquest', name: `${KINDS[cur.kind].name}: ${cur.where}` }] : []);
  W.events = { update, start, marks, get current() { return cur; }, finish: (won = true) => cur && finish(won), cfg: EVENTS_CFG };
  return W.events;
}
