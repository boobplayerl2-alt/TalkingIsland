// Жители, костры, сюжетная цепочка, подсказки пути, мастерства
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import * as THREE from 'three';
import { MATS, NPCS, CITY_SPOTS, QUESTS, CAMP, CAMPSITES, STEADS, CIRCUS, STORY, CRAFTS, craftNeed, CRAFT_MAX, NODE_RESPAWN } from '../data.js';
import { HARBOR, OUTPOSTS } from '../mainland-data.js';
import { Actor } from '../assets.js';

export async function initFolk(W) {
  const { rand, dist2, city, scene, world, sfx, G, clickables, P, save, addMat, questDone, ui, floatAt, hitGeo, hitMat } = W;
  Object.assign(W.impl, { clickable, storyTalk, updateGuide, startGather, updateGather, updateWalkers });

// ---------------------------------------------------------------------------
//  Жители, костры, доска поручений
// ---------------------------------------------------------------------------
function townLabel(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.textAlign = 'center'; x.lineJoin = 'round';
  x.font = '600 44px Georgia, serif'; x.lineWidth = 8; x.strokeStyle = 'rgba(0,0,0,0.85)'; x.strokeText(text, 256, 50); x.fillStyle = '#ffe6a8'; x.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(6.4, 1.6, 1); s.renderOrder = 15;
  return s;
}
function clickable(obj, x, z, r, h) {
  const m = new THREE.Mesh(hitGeo, hitMat);
  m.scale.set(r, h, r); m.position.set(x, h / 2, z);
  m.userData.target = obj;
  scene.add(m);
  clickables.push(m);
}
const npcs = []; W.npcs = npcs;
const cityNpcs = []; world.cityNpcs = cityNpcs;
// Подписи над воротами и заметными зданиями города.
for (const t of world.townLabels ?? []) {
  const sign = townLabel(t.text);
  sign.position.set(t.x, t.y, t.z);
  sign.scale.multiplyScalar(1.25);
  scene.add(sign);
}
for (const def of NPCS) {
  const O = def.at === 'camp' ? CAMP : def.at === 'harbor' ? HARBOR : OUTPOSTS.find((o) => o.id === def.at) ?? city, ox = O.x, oz = O.z;      // harbor: гавань Большой земли (js/mainland-data.js)
  const actor = new Actor(def.model), n = { kind: 'npc', def, actor, x: ox + def.x, z: oz + def.z, reach: 3.4 };
  actor.root.position.set(n.x, 0, n.z); actor.root.rotation.y = def.ry;
  scene.add(actor.root);
  world.obst.add(n.x, n.z, 0.9);
  clickable(n, n.x, n.z, 1.3, 3);
  npcs.push(n);
  if (def.at === 'city' || def.at === 'harbor' || O !== city && def.at !== 'camp') cityNpcs.push(n);      // и командиры застав Большой земли
}
// Прохожие: ходят по сети улиц (площадь, главные улицы, кольцевая), с ними нельзя говорить.
// Узлы сети заданы от центра города; прохожий идёт от узла к соседнему, иногда останавливается.
const STREET = [], LINKS = [];
{ const node = (x, z) => STREET.push([x, z]) - 1, link = (a, b) => { (LINKS[a] ||= []).push(b); (LINKS[b] ||= []).push(a); };
  const big = city.r > 80, RING = big ? 60 : 30, OUT = big ? 90 : 48, SQ = big ? 15 : 10, sq = [], cross = [];
  for (let k = 0; k < 4; k++) { const c = Math.cos(k * Math.PI / 2), sn = Math.sin(k * Math.PI / 2); sq.push(node(c * SQ, sn * SQ)); cross.push(node(c * RING, sn * RING)); link(sq[k], cross[k]); link(cross[k], node(c * OUT, sn * OUT)); }
  for (let k = 0; k < 4; k++) { link(sq[k], sq[(k + 1) % 4]);                                         // по площади и по дуге кольцевой улицы
    let prev = cross[k]; for (let m = 1; m < 4; m++) { const a = (k + m / 4) * Math.PI / 2, n = node(Math.cos(a) * RING, Math.sin(a) * RING); link(prev, n); prev = n; } link(prev, cross[(k + 1) % 4]); } }
const WALKER_KEYS = world.townWalkers ?? ['walker_a', 'walker_b', 'walker_c'];
const walkers = Array.from({ length: city.r > 80 ? 14 : 6 }, (_, i) => {
  const actor = new Actor(WALKER_KEYS[i % WALKER_KEYS.length]), at = (i * 5) % STREET.length, p = STREET[at];
  actor.root.position.set(city.x + p[0], 0, city.z + p[1]);
  actor.root.scale.setScalar(0.92 + (i % 3) * 0.05);
  scene.add(actor.root);
  return { actor, pos: actor.root.position, to: null, wait: i * 0.9, at, from: -1 };
});
// ----- Стартовая цепочка: кто есть кто, текущий шаг, указатель пути -----
const storyNpc = {}; W.storyNpc = storyNpc;
for (const n of npcs) if (STORY.some((id) => [QUESTS[id].from, QUESTS[id].to, QUESTS[id].at].includes(n.def.id))) storyNpc[n.def.id] = n;      // жители из таблицы NPCS, занятые в цепочке
const nearestIdx = (list, p) => list.reduce((b, q, i) => (dist2(q, p) < dist2(list[b], p) ? i : b), 0);
const haltI = nearestIdx(CAMPSITES, CAMP), steadI = nearestIdx(STEADS, { x: (CAMPSITES[haltI].x + CIRCUS.x) / 2, z: (CAMPSITES[haltI].z + CIRCUS.z) / 2 });
const STORY_KEYS = { [`halt${haltI}`]: 'halt', [`stead${steadI}`]: 'stead' };
const storyStep = () => {
  if (P.quests.st9?.s === 'done' && P.quests.st_forge?.s !== 'done') return 'st_forge';
  if (P.quests.st9?.s === 'active' || P.quests.st9?.s === 'ready') return 'st9';
  if (P.quests.city_courier?.s === 'active') return 'city_courier';
  return STORY.find((id) => P.quests[id]?.s !== 'done') ?? null;
}; W.storyStep = storyStep;
W.forgeQuestProgress = (level) => {
  const st = P.quests.st_forge, goal = QUESTS.st_forge.goal.forge;
  if (st?.s !== 'active') return;
  st.n = Math.max(st.n, Math.min(level, goal));
  if (st.n >= goal) { st.s = 'ready'; ui.log('Оружие достигло +4. Получите награду у кузнеца Бьорна.'); }
};
function storyTalk(it) {                                    // задание «поговорить» засчитывается самим разговором
  if (it.kind !== 'npc') return;
  const courier = P.quests.city_courier;
  if (courier?.s === 'active' && courier.n >= 1 && QUESTS.city_courier.goal.courier === it.def.id) {
    questDone('city_courier');
    ui.banner('Лошадь теперь ваша · призыв H');
    return;
  }
  const id = storyStep(), q = id && QUESTS[id], st = id && P.quests[id];
  if (q && st?.s === 'active' && q.goal.talk && q.goal.talk === it.def.id) { questDone(id); ui.refresh(); }
}
const guide = { target: null, t: 0, dots: null }; W.guide = guide;
{
  const tri = new THREE.CircleGeometry(0.5, 3); tri.rotateX(-Math.PI / 2);
  const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd76a).multiplyScalar(1.6), transparent: true, opacity: 0.85, depthWrite: false });
  guide.dots = new THREE.InstancedMesh(tri, gm, 14); guide.dots.frustumCulled = false; guide.dots.renderOrder = 9; scene.add(guide.dots);
}
const gObj = new THREE.Object3D();
function updateGuide(dt) {
  guide.t -= dt;
  if (guide.t <= 0) {                                        // цель пересчитывается пару раз в секунду
    guide.t = 0.5;
    const id = storyStep(), q = id && QUESTS[id], st = id && P.quests[id];
    let tg = null;
    if (!q) tg = null;
    else if (!st) tg = storyNpc[q.from];
    else if (st.s === 'ready') tg = q.to ? storyNpc[q.to] : null;
    else if (q.goal.courier) tg = storyNpc[st.n >= 1 ? q.goal.courier : 'stable'];
    else if (q.goal.forge) tg = storyNpc[q.from];
    else if (q.goal.talk) tg = storyNpc[q.goal.talk];
    else if (q.goal.boss) tg = q.at ? storyNpc[q.at] : CIRCUS;
    else if (q.goal.reach) tg = { x: city.x, z: city.z + city.r };
    else if (q.goal.zone) { let bd = 1e9; for (const e of G.enemies) { if (e.boss || e.zone !== q.goal.zone || e.state === 'dead' || e.level > P.level + 2) continue; const d = dist2(e.spawn, P.pos); if (d < bd) { bd = d; tg = e.spawn; } } }
    if (tg && tg.x < -4500 && P.pos.x > -4500 && storyNpc.captain) tg = storyNpc.captain;      // цель за морем: стрелка ведёт к капитану
    guide.target = G.dng ? W.dungeon.target() : G.castle ? W.castle.target() : G.chess ? null : tg;
  }
  const tg = guide.target, d = tg ? Math.hypot(tg.x - P.pos.x, tg.z - P.pos.z) : 0, show = !!tg && d > 5 && !P.dead;
  guide.dots.visible = show;
  if (!show) return;
  const dx = (tg.x - P.pos.x) / d, dz = (tg.z - P.pos.z) / d, ph = (G.time * 2.2) % 2.4;
  for (let i = 0; i < 14; i++) {
    const s = 3 + i * 2.4 + ph, k = s < d - 2 ? 1 - i / 16 : 0;
    gObj.position.set(P.pos.x + dx * s, 0.16, P.pos.z + dz * s); gObj.rotation.set(0, Math.atan2(dx, dz) + Math.PI / 6, 0); gObj.scale.setScalar(k); gObj.updateMatrix();
    guide.dots.setMatrixAt(i, gObj.matrix);
  }
  guide.dots.instanceMatrix.needsUpdate = true;
}
// ----- Мастерства: добыча на местах сбора -----
for (const nd of world.nodes) { const c = CRAFTS[nd.type]; clickable({ kind: 'node', node: nd, x: nd.x, z: nd.z, reach: nd.type === 'fish' ? 5 : 3, label: c.verb }, nd.x, nd.z, 1.5, 2.2); }
function startGather(o) {
  if (!o.node.ready || P.dead) return;
  const c = CRAFTS[o.node.type], cr = P.crafts[o.node.type];
  P.gather = { o, t: c.time * (1 - 0.02 * (cr.lv - 1)), swing: 0 };
  P.hasMove = false; P.attackTarget = null;
  floatAt(P.pos, 3, `${c.name}…`, 'xp');
}
function updateGather(dt) {
  for (const nd of world.nodes) if (!nd.ready && (nd.t -= dt) <= 0) { nd.ready = true; nd.mesh.visible = true; }
  const g = P.gather;
  if (!g) return;
  if (P.hasMove || P.attackTarget || P.dead || P.dashT > 0 || dist2(P.pos, g.o) > g.o.reach + 2.5) { P.gather = null; return; }
  g.t -= dt; g.swing -= dt;
  if (g.swing <= 0) { g.swing = 0.9; P.actor.attack(0.3); sfx.play('swing'); }
  if (g.t > 0) return;
  const nd = g.o.node, c = CRAFTS[nd.type], cr = P.crafts[nd.type], n = 1 + (Math.random() < cr.lv * 0.05 ? 1 : 0);
  P.gather = null; nd.ready = false; nd.t = NODE_RESPAWN; nd.mesh.visible = false;
  addMat(c.mat, n);
  W.daily?.track('gather', n);
  W.agathions?.gather(n);
  floatAt(P.pos, 3, `+${n} ${MATS[c.mat].name}`, 'gold');
  if (cr.lv < CRAFT_MAX) { cr.xp += 10; if (cr.xp >= craftNeed(cr.lv)) { cr.xp -= craftNeed(cr.lv); cr.lv++; ui.banner(`${c.name}: уровень ${cr.lv}`); sfx.play('level'); } }
  ui.log(`${c.name}: ${MATS[c.mat].name} ×${n}`);
  sfx.play('pick'); save(); ui.refresh();
}
// Крестьяне и воины вдоль тропы: одни стоят или сидят и с ними можно поговорить, другие бродят у дома
const FOLK_NAMES = ['Ждан', 'Милава', 'Путята', 'Услада', 'Гостята', 'Любава', 'Тихон', 'Забава', 'Некрас', 'Веселина', 'Добрыня', 'Ярина'];
const FOLK_LINES = {
  peasant: ['Капуста в этом году уродилась, а волки всё ближе к огородам ходят.', 'До города недалеко: держись камней на тропе, не заплутаешь.', 'Кабаны опять грядки перерыли. Хоть бы кто их проредил.', 'Вечером фонари вдоль тропы зажигаем, чтобы путник не сбился.',
    'У озера не ходи один: зверьё туда на водопой сходится.', 'Алхимик Мирра в городе за шкуры не платит, неси их кузнецу.'],
  soldier: ['Привал. До заката надо быть у южных ворот.', 'Грейся у огня, новобранец. Костёр запомнит тебя, если отдохнёшь.', 'Говорят, на востоке гремлины совсем обнаглели. Без секиры туда не суйся.', 'Мы обоз ждём. Пока сидим, дорогу стережём.'],
};
const folk = world.folk.map((f, i) => {
  const actor = new Actor(f.model);
  actor.root.position.set(f.x, f.y || 0, f.z);   /* y: житель стоит на возвышении (помост) */ actor.root.rotation.y = f.ry;
  if (f.scale) actor.root.scale.setScalar(f.scale);
  scene.add(actor.root);
  if (f.talk) {
    const lines = FOLK_LINES[f.kind], name = f.name ?? (f.kind === 'soldier' ? `Воин ${FOLK_NAMES[i % FOLK_NAMES.length]}` : FOLK_NAMES[i % FOLK_NAMES.length]);
    const n = { kind: 'npc', def: { id: STORY_KEYS[f.key] ?? f.key, name, title: f.title ?? (f.kind === 'soldier' ? 'Дозор на привале' : 'Хуторянин'), role: 'folk', lines: [lines[i % lines.length]] }, actor, x: f.x, z: f.z, reach: 3.4, labelHeight: f.sit ? 2.15 : undefined };
    if (n.def.id) storyNpc[n.def.id] = n;
    world.obst.add(f.x, f.z, 0.8);
    clickable(n, f.x, f.z, 1.3, 3);
  }
  return { actor, pos: actor.root.position, home: { x: f.x, z: f.z }, r: f.wander || 0, to: null, wait: i * 0.7 };
});
function updateFolk(dt) {
  for (const w of folk) {
    if (Math.abs(W.focus.x - w.home.x) > 95 || Math.abs(W.focus.z - w.home.z) > 95) continue;
    if (w.r) {
      if (!w.to) { w.wait -= dt; w.actor.setState('idle'); if (w.wait <= 0) { const a = Math.random() * 6.283, d = Math.random() * w.r; w.to = { x: w.home.x + Math.cos(a) * d, z: w.home.z + Math.sin(a) * d }; } }
      else {
        const dx = w.to.x - w.pos.x, dz = w.to.z - w.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.6 || (w.stuck = (w.stuck || 0) + dt) > 9) { w.to = null; w.stuck = 0; w.wait = rand(2, 8); }
        else { w.pos.x += (dx / d) * 1.9 * dt; w.pos.z += (dz / d) * 1.9 * dt; world.obst.push(w.pos, 0.5); w.actor.root.rotation.y = Math.atan2(dx, dz); w.actor.setState('run'); }
      }
    }
    w.actor.update(dt);
  }
}
function updateWalkers(dt) {
  updateFolk(dt);
  if (Math.abs(W.focus.x - city.x) > 130 || Math.abs(W.focus.z - city.z) > 130) return;
  for (const w of walkers) {
    if (!w.to) {
      w.wait -= dt;
      w.actor.setState('idle');
      if (w.wait <= 0) { const opts = LINKS[w.at].filter((n) => n !== w.from), next = (opts.length ? opts : LINKS[w.at])[(Math.random() * (opts.length || LINKS[w.at].length)) | 0], p = STREET[next]; w.from = w.at; w.at = next; w.to = { x: city.x + p[0] + rand(-2.5, 2.5), z: city.z + p[1] + rand(-2.5, 2.5) }; }
    } else {
      const dx = w.to.x - w.pos.x, dz = w.to.z - w.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.8) { w.to = null; w.wait = Math.random() < 0.3 ? rand(2, 7) : 0; }                // чаще идёт дальше без остановки
      else {
        w.pos.x += (dx / d) * 2.3 * dt; w.pos.z += (dz / d) * 2.3 * dt;
        world.obst.push(w.pos, 0.5);
        w.actor.root.rotation.y = Math.atan2(dx, dz);
        w.actor.setState('run');
      }
    }
    w.actor.update(dt);
  }
}

for (const f of world.fires) {
  const o = { kind: 'fire', fire: f, x: f.x, z: f.z, reach: 3.6 };
  clickable(o, f.x, f.z, 1.6, 2);
}
{
  const o = { kind: 'board', x: city.x + CITY_SPOTS.board.x, z: city.z + CITY_SPOTS.board.z - 1.2, reach: 3.4 };
  clickable(o, o.x, o.z + 1.2, 2, 3.4);
}
}
