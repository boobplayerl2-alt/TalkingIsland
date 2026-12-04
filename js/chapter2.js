// Главы «Ледяные кряжи» (20–30 ур.) и «Мёртвые земли» (30–40 ур.): продолжение цепочки Большой земли после главы «Пограничье» (js/chapter.js).
// Главу 2 ведёт сотник Хальвдан на Заставе у кряжей, главу 3 — кастелян Ульрика в Последнем бастионе.
//   Кряжи: марь → пропавший дозор (три стоянки, на шум приходит засада) → ледяные ведьмы → три тотема на леднике (стража) → Ледяной колосс.
//   Мёртвые земли: пепельный лес → рыцари смерти → три печати курганов (из кургана выходит стража) → ведьмы тлена → Король-лич.
// Данные заданий и места: CHAPTER2, CHAPTER3, CH_SITES в js/mainland-data.js. Задания обычные (P.quests), трекер их видит.
// Глава 2 открывается после главы «Пограничье» и второй профессии (без неё опыт на 20 уровне не идёт), глава 3 — после главы 2.
// Здесь же сюжетная ступень острова «Путь и ремесло» (st14): она засчитывается, когда герой получает первую профессию.
import * as THREE from 'three';
import { QUESTS, BOSSES, ZONES } from './data.js';
import { MAIN, OUTPOSTS, M_LAIRS, CHAPTER1, CHAPTER2, CHAPTER3, CH_SITES, mainZoneAt, onMainland } from './mainland-data.js';
import { FILES } from './assets.js';
import { placeJobs } from './world/mainland-harbor.js';

// Место с охраной: что стоит, как называется, кто приходит, когда его трогают. wave — [тип врага, сколько], lv — уровень стражи.
const SITE_KIND = {
  scout: { quest: 'm_d2', goal: 'scout', label: 'Стоянка пропавшего дозора', action: 'Осмотреть', busy: 'Засада!', done: 'Осмотрена', zone: 'm4', lv: 23, wave: [['frostwolf', 4], ['ice_hunter', 2]],
    start: 'На шум вышла засада!', end: 'Стоянка осмотрена', idle: 'Брошенная стоянка дозора. Сотник Хальвдан на заставе скажет, что здесь искать.', light: 0xffa050 },
  totem: { quest: 'm_d4', goal: 'totem', label: 'Ледяной тотем', action: 'Разбить', busy: 'Стража!', done: 'Разбит', zone: 'm6', lv: 28, wave: [['frost_golem', 2], ['icewisp', 3], ['ice_witch', 1]],
    start: 'Тотем треснул — стража идёт!', end: 'Тотем разбит', idle: 'Ледяной тотем: от него тянет холодом. Сотник Хальвдан скажет, когда его разбить.', light: 0x7fd0ff },
  seal: { quest: 'm_e3', goal: 'seal', label: 'Печать кургана', action: 'Сломать', busy: 'Курган ответил!', done: 'Сломана', zone: 'm8', lv: 36, wave: [['grave_mage', 2], ['death_knight', 2], ['bone_golem', 1]],
    start: 'Печать сломана — курган ответил!', end: 'Печать уничтожена', idle: 'Печать на кургане. Кастелян Ульрика в бастионе скажет, когда её сломать.', light: 0xb070ff },
};

export function initChapter2(W) {
  const { P, G, ui, sfx, vfx, scene, world } = W;
  const st = (id) => P.quests[id];
  const done = (list) => list.every((id) => st(id)?.s === 'done');
  const current = (list) => list.find((id) => st(id)?.s !== 'done') ?? null;
  const CH = {
    warden1: { title: 'Глава «Ледяные кряжи»', list: CHAPTER2, out: OUTPOSTS[0],
      locked: () => (!done(CHAPTER1) ? 'Сначала Пограничье. Комендант Брандт в гавани не зря держит тебя на дюнах: пока жив Гхарр, за вал я никого не пущу.' : (P.prof?.rank ?? 0) < 2 ? 'Гхарра ты свалил, а ремесло не подтянул. Сходи к магистру Ольгерду в гавань за второй профессией: без неё на кряжах делать нечего, опыт впрок не пойдёт.' : null),
      over: 'Кряжи молчат. Колосс лежит, ведьмы разбежались. Дорога к Последнему бастиону открыта, кастелян Ульрика ждёт тебя.' },
    warden2: { title: 'Глава «Мёртвые земли»', list: CHAPTER3, out: OUTPOSTS[1],
      locked: () => (!done(CHAPTER2) ? 'За эти ворота я пускаю тех, кто прошёл кряжи. Сотник Хальвдан на Заставе у кряжей скажет, когда ты готов.' : null),
      over: 'Морвен упокоен. Двадцать лет я ждала, что скажу это вслух. Бастион твой дом, пока стоят его стены.' },
  };

  // ----- места с охраной: стоянки дозора, тотемы, печати -----
  const sites = [], jobs = [], djobs = [];
  let wave = null;                                           // { site, list }
  const got = (kind, id) => { const q = st(SITE_KIND[kind].quest); return (q?.got ?? []).includes(id) || q?.s === 'done' || q?.s === 'ready'; };
  for (const [kind, list] of Object.entries(CH_SITES)) {
    const K = SITE_KIND[kind];
    for (const s of list) {
      const put = (name, dx, dz, ry = 0, sc = 1, r = 0, y = 0, lib = jobs) => { if (r) world.obst.add(s.x + dx, s.z + dz, r); lib.push([name, s.x + dx, s.z + dz, ry, sc, y]); };
      if (kind === 'scout') { put('building_tent_blue', 0, -2.5, 0.4, 5.5, 2.8); put('flag_blue', 3.6, -1, 0, 11, 0.4); put('crates_stacked', -3.4, 1.2, 0.7, 1, 1.3); put('sword_shield_broken', 2.2, 2.6, 0.5, 1.4, 0, 0.9, djobs); put('barrel_large', -0.8, 3, 0, 0.9, 0.9); }
      else if (kind === 'totem') { put('pillar_decorated', 0, 0, 0, 1.9, 1.4, 0, djobs); for (const a of [0.4, 2.5, 4.6]) put('Rock_3_Q', Math.cos(a) * 3.2, Math.sin(a) * 3.2, a, 0.55, 1.2); put('banner_patternA_blue', 0, 1.3, 0, 1.5, 0, 2.4); }
      else { put('floor_tile_large', 0, 0, 0.4, 1.6, 0, 0.06, djobs); for (const a of [0.8, 2.4, 3.9, 5.5]) put(a < 3 ? 'pillar' : 'rubble_half', Math.cos(a) * 4.2, Math.sin(a) * 4.2, a, 1.5, 1.2, 0, djobs); put('trunk_large_A', 0, 0, 0.6, 1.6, 1.4, 0.2, djobs); put('candle_triple', 1.6, 1.6, 0, 1.5, 0, 0.1, djobs); }
      const light = new THREE.PointLight(K.light, 0, 24, 1.6); light.position.set(s.x, 3.2, s.z);      // в сцену не добавляется: каждый источник в сцене считается на всём экране, даже погашенный и далёкий. Свет даёт общий запас огней (js/game/loop.js)
      const site = { kind, K, s, light };
      site.o = { kind: 'chapter', x: s.x, z: s.z, reach: 4.6, label: K.label, get action() { return got(kind, s.id) ? K.done : wave?.site === site ? K.busy : K.action; }, use: () => touch(site) };
      W.clickable(site.o, s.x, s.z, 2, 3.4);
      sites.push(site);
    }
  }
  if (FILES.m_harbor) { placeJobs(scene, jobs, [FILES.m_harbor, FILES.m_town, FILES.m_camp, FILES.m_kaykit]); placeJobs(scene, djobs, [FILES.m_dungeon, FILES.m_camp]); }

  function touch(site) {
    const { K, s, kind } = site, q = st(K.quest);
    if (!q || q.s !== 'active') { ui.log(got(kind, s.id) ? `${K.label}: здесь больше нечего делать.` : K.idle); return; }
    if (got(kind, s.id)) { ui.log(`${K.label}: здесь больше нечего делать.`); return; }
    if (wave) { ui.log('Сначала отбейтесь от стражи.'); return; }
    const list = []; let i = 0; const total = K.wave.reduce((n, w) => n + w[1], 0);
    for (const [type, n] of K.wave) for (let k = 0; k < n; k++, i++) {
      const a = (i / total) * Math.PI * 2; let x = s.x + Math.cos(a) * 15, z = s.z + Math.sin(a) * 15;
      if (!onMainland(x, z, 8)) { x = s.x + Math.cos(a) * 6; z = s.z + Math.sin(a) * 6; }
      const e = W.makeEnemy(type, K.lv + (k % 2), x, z, K.zone, { owner: s, state: 'chase' }); W.activate(e); list.push(e);
    }
    wave = { site, list };
    vfx.pillar(new THREE.Vector3(s.x, 0, s.z), 2, 14, K.light, 1.2); sfx.play('horn'); ui.banner(K.start);
  }
  function waveTick() {
    for (const site of sites) { const on = wave?.site === site, lit = site.kind !== 'scout' && !got(site.kind, site.s.id); const i = world.lights.indexOf(site.light); if ((on || lit) && i < 0) world.lights.push(site.light); else if (!on && !lit && i >= 0) world.lights.splice(i, 1); }
    if (!wave || wave.list.some((e) => e.state !== 'dead' && G.enemies.includes(e))) return;
    const { K, s } = wave.site, q = st(K.quest);
    if (q && q.s === 'active') { (q.got ??= []).push(s.id); W.questProgress((g) => g[K.goal]); }
    ui.banner(`${K.end} · ${st(K.quest)?.got?.length ?? 0} из 3`); sfx.play('quest');
    wave = null; W.save(); ui.refresh();
  }
  for (const kind of Object.keys(SITE_KIND)) { const K = SITE_KIND[kind], q = QUESTS[K.quest]; q.goal.line = (s) => `${K.label}: ${Math.min(s.n, q.goal.n)}/${q.goal.n}`; }

  // ----- боссы глав выходят сразу, не дожидаясь возрождения -----
  for (const [id, boss, text] of [['m_d5', 'frost_colossus', 'Колосс поднялся'], ['m_e5', 'lich_king', 'Король-лич ждёт на троне']]) {
    QUESTS[id].onAccept = () => { const b = G.enemies.find((e) => e.type === boss); if (b && b.state === 'dead') { G.bossNext[boss] = 0; b.deadT = 99; } ui.banner(text); };
  }

  // ----- командиры застав -----
  (W.npcRoles ??= {}).warden = (n, ctx) => {
    const { row, section, say, box, el } = ctx, c = CH[n.id]; if (!c) return;
    const id = current(c.list);
    section(c.title);
    box.appendChild(el('p', 'small muted', c.list.map((q, i) => `<span class="${st(q)?.s === 'done' ? 'good' : q === id ? '' : 'muted'}">${i + 1}. ${QUESTS[q].name}</span>`).join(' → ')));
    if (!id) { say(c.over); return; }
    const lock = c.locked(); if (lock && !st(id)) { say(lock); return; }
    const q = QUESTS[id], s = st(id), rw = `Награда: ${q.reward.coins} монет · ${q.reward.xp} опыта · ${q.reward.sp} SP`;
    if (!s) {
      say(q.say);
      row(`<b>${q.name}</b> <span class="${P.level < q.level ? 'bad' : 'muted'}">с ур. ${q.level}</span><br><span class="small">${q.where}<br>${rw}</span>`, P.level < q.level ? `С ${q.level} уровня` : 'Принять', () => { W.actions.questAccept(id); ctx.rerender(); }, P.level < q.level);
    } else if (s.s === 'active') row(`<b>${q.name}</b><br><span class="small">${q.where}</span>`, `${s.n}/${q.goal.n}`, null, true);
    else if (s.s === 'ready') row(`<b>${q.name}</b><br><span class="small good">Выполнено. ${rw}</span>`, 'Получить награду', () => { W.actions.questClaim(id); ctx.rerender(); });
  };

  // ----- метки на карте -----
  const centers = {};                                        // середина района: среднее по точкам сетки
  { const acc = {}; for (let x = -MAIN.hw; x <= MAIN.hw; x += 24) for (let z = -MAIN.hh; z <= MAIN.hh; z += 24) { if (!onMainland(MAIN.x + x, MAIN.z + z, 30)) continue; const id = mainZoneAt(MAIN.x + x, MAIN.z + z), a = (acc[id] ??= [0, 0, 0]); a[0] += MAIN.x + x; a[1] += MAIN.z + z; a[2]++; }
    for (const [id, a] of Object.entries(acc)) centers[id] = { x: a[0] / a[2], z: a[1] / a[2] }; }
  const KILL_ZONE = { ice_witch: 'm5', death_knight: 'm8', dark_witch: 'm9' };
  function marksOf(c) {
    const id = current(c.list); if (!id || P.pos.x > -4500) return [];
    const q = QUESTS[id], s = st(id), name = q.name;
    if (!s) return c.locked() ? [] : [{ x: c.out.x, z: c.out.z, icon: 'quest', name }];
    if (s.s === 'ready') return [{ x: c.out.x, z: c.out.z, icon: 'ready', name }];
    const kind = Object.keys(SITE_KIND).find((k) => SITE_KIND[k].quest === id);
    if (kind) return sites.filter((x) => x.kind === kind && !got(kind, x.s.id)).map((x) => ({ x: x.s.x, z: x.s.z, icon: 'quest', name: x.K.label }));
    if (q.goal.boss) { const l = M_LAIRS[BOSSES[q.goal.boss].lair] ?? Object.values(M_LAIRS).find((v) => v.boss === q.goal.boss); return l ? [{ x: l.x, z: l.z, icon: 'bossquest', name: BOSSES[q.goal.boss].name }] : []; }
    const zone = q.goal.zone ?? KILL_ZONE[q.goal.kill], p = centers[zone];
    return p ? [{ x: p.x, z: p.z, icon: 'quest', name: `${name} · ${ZONES[zone].name}` }] : [];
  }
  const marks = () => [...marksOf(CH.warden1), ...marksOf(CH.warden2)];
  if (W.chapter) { const base = W.chapter.marks; W.chapter.marks = () => [...base(), ...marks()]; }      // метки всех глав идут в карту одним списком
  else W.chapter = { marks };

  // ----- сюжет острова: «Путь и ремесло» засчитывается с первой профессией -----
  function storyTick() { const q = st('st14'); if (q?.s === 'active' && P.prof) { q.n = 1; q.s = 'ready'; ui.log('<span class="good">Цель достигнута:</span> Путь и ремесло. Вернитесь к наставнику Рагнару.'); sfx.play('quest'); W.save(); ui.refresh(); } }

  let slow = 0;
  (W.ticks ??= []).push((dt) => { waveTick(); if ((slow -= dt) <= 0) { slow = 0.5; storyTick(); } });
  W.chapter2 = { current: () => current(CHAPTER2) ?? current(CHAPTER3), marks, sites, touch, get wave() { return wave; } };
  return W.chapter2;
}
