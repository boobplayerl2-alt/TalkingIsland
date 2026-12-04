// Заставы и логова боссов Большой земли. Только модели KayKit: Medieval Hexagon (m_town, m_harbor), Dungeon (m_camp, m_dungeon),
// Forest Nature (скалы и деревья через помощников js/world/mainland-flora.js — у них виды «лёд», «сумрак», «песок»).
// Вызывается из js/world/mainland.js, когда библиотеки лежат в models/; на странице claude.ai остаются прежние палатки и камни.
//
//   Застава у кряжей    — деревянный острог на перевале из Пограничья в кряжи: частокол, шатры, вышка, дровяной двор.
//   Последний бастион   — каменное укрепление на перевале в Мёртвые земли: стена с воротами на север, две пушечные башни.
//   Шатёр вождя         — орочий стан: частокол с проходом на запад, красные шатры кругом, большой шатёр Гхарра, вышки, катапульта.
//   Сердце ледника      — чаша в кольце ледяных глыб, в глубине гряда высоких шпилей с холодным светом.
//   Трон лича           — круг колонн и обломков стен внутри кольца сумрачных скал, лестница к трону, жаровни.
// Середина каждого логова свободна: там бой с боссом. Вход в логово — с запада, куда подходит дорога.
import * as THREE from 'three';
import { MAIN, OUTPOSTS, M_LAIRS } from '../mainland-data.js';
import { BOSSES } from '../data.js';
import { FILES } from '../assets.js';
import { placeJobs } from './mainland-harbor.js';
import { PI } from './paint.js';

export function buildMainSites(W, flora, distToRoads, mainRoad) {
  const { scene, obst, folk, lights, sign, barrel, crate } = W;
  const jobs = [], djobs = [];                                // djobs — предметы, которые берутся из набора подземелий
  const { cliff, boulder, tree, put: plant, R } = flora;
  const at = (c, list = jobs) => (name, dx, dz, ry = 0, s = 1, r = 0, y = 0, cover = false) => { if (r) obst.add(c.x + dx, c.z + dz, r, cover); list.push([name, c.x + dx, c.z + dz, ry, s, y]); };
  const face = (dx, dz, tx = 0, tz = 0) => Math.atan2(tx - dx, tz - dz);
  const glow = (c, dx, dz, color = 0xffa050, power = 14, h = 2.6) => { const l = new THREE.PointLight(color, power, 18, 1.8); l.position.set(c.x + dx, h, c.z + dz); scene.add(l); lights.push(l); };
  const man = (c, dx, dz, ry, model, o = {}) => folk.push({ x: c.x + dx, z: c.z + dz, ry, model, kind: 'soldier', ...o });
  const lairSign = (l, id) => sign(l.x - l.r - 9, l.z + 7, -PI / 2, `ЛОГОВО · УР. ${BOSSES[id].level}`, 3);
  // угол с запада (π) считается проходом: ширина gap в радианах
  const westGap = (a, gap) => Math.abs(((a - PI + PI * 3) % (PI * 2)) - PI) < gap;

  // ================= Застава у кряжей: деревянный острог =================
  {
    const o = OUTPOSTS[0], put = at(o), RR = o.r - 1.5, N = 30, seg = (2 * PI * RR) / N;
    let prevOpen = false;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * PI * 2, dx = Math.cos(a) * RR, dz = Math.sin(a) * RR, open = distToRoads(o.x + dx, o.z + dz) < 6;
      if (open !== prevOpen && i > 0) { const b = a - (open ? 0.5 : -0.5) * (PI * 2 / N), ex = Math.cos(b) * RR, ez = Math.sin(b) * RR; put('torch_lit', ex * 0.95, ez * 0.95, 0, 1.5, 0.5); put('flag_blue', ex * 1.04, ez * 1.04, -b, 11, 0.4); glow(o, ex * 0.95, ez * 0.95); }
      prevOpen = open;
      if (open || i === N) continue;
      put('fence_wood_straight', dx, dz, -a, seg / 1.15);
      for (const t of [-0.33, 0, 0.33]) obst.add(o.x + dx - Math.sin(a) * seg * t, o.z + dz + Math.cos(a) * seg * t, 0.9, true);
    }
    put('building_tent_blue', -13, -8, face(-13, -8), 6.5, 3.4, 0, true); put('building_tent_blue', 13.5, -7, face(13.5, -7), 6.5, 3.4, 0, true);
    put('building_watchtower_blue', -14, 11, 0.6, 7, 3.4, 0, true); put('ladder', -11.5, 8.5, 0.8, 6);
    put('Wood_Log_Stack', 13, 12, 0.5, 1.4, 1.3); put('resource_lumber', 9.5, 16, 1.2, 7, 1.5); put('Wood_Log_A', 15.5, 8.2, 1.1, 1.3, 0.6, 0.05);
    put('weaponrack', -7.5, -14.5, 0.4, 7, 0.9); put('sword_shield', 8, -15, -0.4, 1.1, 0.8); put('crates_stacked', -17.5, 1.5, 0.4, 1, 1.4); put('barrel_large', 17.5, 1, 0, 1, 1.1); put('keg', -8, 17, 1.2, 1, 1.2);
    for (const a of [0.7, 2.3, 4.0, 5.5]) put('stool', Math.cos(a) * 3.4, Math.sin(a) * 3.4, a, 1.2, 0.6);
    crate(o.x - 6.5, o.z + 9, 0.3); barrel(o.x + 6.5, o.z + 9.5);
    sign(o.x + 9, o.z + o.r + 5, 0, o.name);
    man(o, -3, 2.6, 2.3, 'soldier_sit', { sit: true }); man(o, -12, 6, 0, 'npc_knight2', { wander: 6 }); man(o, 9, -11, 0, 'npc_knight', { wander: 5 });
    man(o, 3.2, -2.4, -0.9, 'camp_eater', { sit: true, kind: 'peasant' }); man(o, 11, 13.5, -2.4, 'camp_porter', { kind: 'peasant' });      // обозник у костра и дровосек у штабеля
    for (const [dx, dz] of [[-21, -16], [22, -14], [-23, 15], [21, 18]]) tree('pine', 'snow', o.x + dx * 1.35, o.z + dz * 1.35, 1.6, 2.2);
  }

  // ================= Последний бастион: камень и пушки =================
  {
    const o = OUTPOSTS[1], put = at(o), RR = o.r - 1, N = 14, seg = (2 * PI * RR) / N;
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * PI * 2, dx = Math.cos(a) * RR, dz = Math.sin(a) * RR, road = distToRoads(o.x + dx, o.z + dz) < seg * 0.5;
      if (road && dz > 0) continue;                           // с юга, от своих, бастион открыт
      put(road ? 'wall_straight_gate' : 'wall_straight', dx, dz, -a - PI / 2, seg / 2);
      for (const t of [-0.4, -0.2, 0, 0.2, 0.4]) { if (road && Math.abs(t) < 0.3) continue; obst.add(o.x + dx - Math.sin(a) * seg * t, o.z + dz + Math.cos(a) * seg * t, 2.1, true); }
      if (road) for (const side of [-1, 1]) { const fx = dx - Math.sin(a) * seg * 0.46 * side, fz = dz + Math.cos(a) * seg * 0.46 * side; put('torch_lit', fx * 0.84, fz * 0.84, 0, 1.5, 0.5); glow(o, fx * 0.84, fz * 0.84); put('flag_blue', fx * 1.08, fz * 1.08, -a, 12); }
    }
    for (const side of [-1, 1]) put('building_tower_cannon_blue', side * (RR + 5.5), -RR * 0.62, PI + side * 0.35, 7.5, 4.2, 0, true);      // пушки смотрят на север, в Мёртвые земли
    put('building_tent_blue', -12, 5, face(-12, 5), 6.5, 3.4, 0, true); put('building_tent_blue', 12.5, 6, face(12.5, 6), 6.5, 3.4, 0, true);
    put('banner_shield_blue', -8.5, -15.5, 0, 1.1); put('banner_patternA_blue', 9, -15.5, 0, 1.1); put('weaponrack', -12.5, -8.5, 0.9, 7, 0.9); put('sword_shield', 12.5, -9, -0.9, 1.1, 0.8);
    put('box_stacked', -15.5, 13, 0.3, 0.55, 1.3); put('barrel_small_stack', 15.5, 13.5, 0.2, 1, 1.2); put('crates_stacked', 6.5, 16.5, 1, 1, 1.4); put('bucket_arrows', -6, 14.5, 0, 7, 0.4);
    for (const a of [0.9, 2.4, 3.9, 5.6]) put('stool', Math.cos(a) * 3.4, Math.sin(a) * 3.4, a, 1.2, 0.6);
    sign(o.x + 9, o.z + o.r + 5, 0, o.name);
    man(o, -3, -2.4, 0.9, 'soldier_sit', { sit: true }); man(o, -14, 10.5, 1.2, 'camp_porter', { kind: 'peasant' });
    man(o, 2.8, 2.6, -2.3, 'soldier_sit', { sit: true }); man(o, -6, -17, PI, 'npc_knight', {}); man(o, 6.5, -17, PI, 'npc_knight2', {}); man(o, 10, 10, 0, 'npc_knight', { wander: 5 });
  }

  // ================= Шатёр вождя: орочий стан =================
  {
    const l = M_LAIRS.orc_camp, put = at(l), RR = l.r + 4, N = 44, seg = (2 * PI * RR) / N;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * PI * 2, dx = Math.cos(a) * RR, dz = Math.sin(a) * RR;
      if (westGap(a, 0.24)) continue;
      put('fence_wood_straight', dx, dz, -a, seg / 1.15);
      if (i % 2 === 0) obst.add(l.x + dx, l.z + dz, 2.4, true);
    }
    put('building_tent_red', l.r - 6, 0, face(1, 0), 11, 6.5, 0, true);        // шатёр вождя в глубине стана, входом к арене
    put('banner_triple_red', l.r - 15, -9, face(l.r - 15, -9), 1.2); put('banner_triple_red', l.r - 15, 9, face(l.r - 15, 9), 1.2);
    for (const a of [-1.05, -0.62, 0.62, 1.05, -1.75, 1.75]) { const dx = Math.cos(a) * (l.r - 5), dz = Math.sin(a) * (l.r - 5); put('building_tent_red', dx, dz, face(dx, dz), 6.5, 3.4, 0, true); }
    for (const side of [-1, 1]) { const a = PI + side * 0.42, dx = Math.cos(a) * (l.r - 1), dz = Math.sin(a) * (l.r - 1); put('building_watchtower_red', dx, dz, face(dx, dz), 7, 3.4, 0, true); put('flag_red', dx * 1.12, dz * 1.12, 0, 12); }
    put('building_tower_catapult_red', -8, -(l.r - 3), 0.5, 7, 4, 0, true); put('building_tower_catapult_red', -8, l.r - 3, PI - 0.5, 7, 4, 0, true);
    for (const a of [-2.35, -1.4, -0.3, 0.3, 1.4, 2.35]) { const dx = Math.cos(a) * (l.r - 9.5), dz = Math.sin(a) * (l.r - 9.5); put('torch_lit', dx, dz, 0, 1.8, 0.5); glow(l, dx, dz, 0xff7a30, 16); }
    put('weaponrack', 12, -19, 0.6, 7, 0.9); put('weaponrack', 12, 19, 2.5, 7, 0.9); put('keg', -2, -22.5, 0.4, 1, 1.2); put('barrel_large', -3.5, 22, 0, 1, 1.1); put('crates_stacked', -14, 20, 0.6, 1, 1.4);
    put('Wood_Log_Stack', -15, -19.5, 2.2, 1.4, 1.3); put('target', -19, -11, 1.9, 8, 0.8); put('target', -20, 10.5, 1.2, 8, 0.8);
    for (let i = 0; i < 5; i++) barrel(l.x + 16 + (i % 2) * 1.2, l.z - 12.5 + i * 1.0);
    lairSign(l, 'orc_warlord');
  }

  // ================= Сердце ледника =================
  {
    const l = M_LAIRS.glacier;
    for (let a = 0; a < PI * 2; a += 0.17) {
      if (westGap(a, 0.26)) continue;
      const back = Math.max(0, Math.cos(a));                  // к востоку стена льда выше
      cliff('ice', l.x + Math.cos(a) * (l.r + 3.5 + R(-1, 1.5)), l.z + Math.sin(a) * (l.r + 3.5 + R(-1, 1.5)), R(1.3, 2.1), R(1.6, 2.6) + back * 1.8);
    }
    for (const [dx, dz, s, tall] of [[24, -3, 1.5, 4.6], [21, 6, 1.2, 3.8], [22.5, -10.5, 1.1, 3.4], [18, 12, 0.9, 3], [19, -15, 0.9, 2.8]]) cliff('ice', l.x + dx, l.z + dz, s, tall);      // шпили в глубине
    for (const a of [-2.3, -1.2, 1.2, 2.3, 2.9, -2.9]) boulder('ice', l.x + Math.cos(a) * (l.r - 4), l.z + Math.sin(a) * (l.r - 4), R(1.2, 1.9));
    for (const [dx, dz] of [[19, 1], [10, -22], [10, 22], [-18, -14], [-18, 14]]) glow(l, dx, dz, 0x7fd0ff, 18, 3.2);
    for (const side of [-1, 1]) { tree('pine', 'frost', l.x - l.r - 7, l.z + side * 11, 1.5, 1.9); boulder('snow', l.x - l.r - 3, l.z + side * 8.5, 1.5); }
    lairSign(l, 'frost_colossus');
  }

  // ================= Трон лича =================
  {
    const l = M_LAIRS.citadel, put = at(l, djobs);
    for (let a = 0; a < PI * 2; a += 0.19) {
      if (westGap(a, 0.24)) continue;
      cliff('dusk', l.x + Math.cos(a) * (l.r + 4 + R(-1, 1.5)), l.z + Math.sin(a) * (l.r + 4 + R(-1, 1.5)), R(1.1, 1.8), R(2.2, 4));
    }
    // круг колонн по краю арены, между ними обломки стен
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2 + PI / 12, dx = Math.cos(a) * (l.r - 4), dz = Math.sin(a) * (l.r - 4);
      if (westGap(a, 0.3)) continue;
      put(i % 3 === 0 ? 'pillar_decorated' : 'pillar', dx, dz, face(dx, dz), 1.7, 1.5, 0, true);
      if (i % 4 === 1) { const b = a + PI / 12, wx = Math.cos(b) * (l.r - 2.5), wz = Math.sin(b) * (l.r - 2.5); put(i % 8 === 1 ? 'wall_cracked' : 'rubble_half', wx, wz, face(wx, wz), 1.5, 2.6, 0, true); }
    }
    // трон на востоке: лестница, колонны, знамёна, сокровища
    put('stairs_wide', l.r - 9, 0, -PI / 2, 1.5, 0); obst.add(l.x + l.r - 5, l.z, 5.5, true);
    put('wall_arched', l.r - 1.5, 0, -PI / 2, 1.8, 0, 7.6); put('chair', l.r - 5, 0, -PI / 2, 2.6, 0, 7.6);
    for (const side of [-1, 1]) {
      put('pillar_decorated', l.r - 10, side * 7.5, -PI / 2, 2, 1.7, 0, true); put('banner_patternA_red', l.r - 10.6, side * 7.5, -PI / 2, 1.6, 0, 2.2);
      put('coin_stack_large', l.r - 12, side * 11.5, side, 1.3, 1); put('trunk_large_A', l.r - 14.5, side * 13.5, side * 2, 1.4, 1);
      put('torch_lit', l.r - 13, side * 4.6, 0, 2, 0.5, 0.8); glow(l, l.r - 13, side * 4.6, 0xb070ff, 20, 3);
    }
    for (const a of [-2.2, -1.3, 1.3, 2.2]) { const dx = Math.cos(a) * (l.r - 8.5), dz = Math.sin(a) * (l.r - 8.5); put('torch_lit', dx, dz, 0, 2, 0.5, 0.8); glow(l, dx, dz, 0xb070ff, 18, 3); }
    put('rubble_large', -12, -(l.r - 6), 0.4, 1.2, 3.2, 0, true); put('table_long_broken', -6, l.r - 7, 1.9, 1.3, 2); put('sword_shield_broken', 4, -(l.r - 5), 0.4, 1.6, 0, 1.2); put('candle_triple', l.r - 16, -15, 0, 1.6); put('candle_triple', l.r - 16, 15, 0, 1.6);
    for (const side of [-1, 1]) { tree('bare', 'char', l.x - l.r - 8, l.z + side * 12, 1.6, 2.2); plant('boulder', 'dusk', l.x - l.r - 4, l.z + side * 9, 1.5); }
    lairSign(l, 'lich_king');
  }

  // ================= Придорожные стоянки на главной дороге =================
  // Обоз в дюнах, привал охотников в мари и брошенная телега в Пепельном лесу. Стоят у обочины, с дороги их видно издалека.
  {
    const roadX = (dz) => { for (let i = 1; i < mainRoad.length; i++) { const [ax, az] = mainRoad[i - 1], [bx, bz] = mainRoad[i]; if ((az - MAIN.z - dz) * (bz - MAIN.z - dz) <= 0) return ax + (bx - ax) * ((MAIN.z + dz - az) / (bz - az)); } return MAIN.x; };
    const camp = (dz, side) => ({ x: roadX(dz) + side * 9, z: MAIN.z + dz });
    { const c = camp(335, 1), put = at(c);                   // обоз: телега с сеном, груз, двое у привала
      put('wagon_hay', 0, 0, 0.15, 1, 2.3); put('crates_stacked', 3.2, -4.5, 0.6, 1, 1.4); put('barrel_large', 3.6, 3.8, 0, 1, 1.1); put('haybale', -0.5, 5.2, 0.8, 1, 1); put('stool', 5.5, 0.8, 0, 1.2, 0.6);
      man(c, 5.5, 0.8, -1.5, 'camp_sitter', { sit: true, kind: 'peasant' }); man(c, 2, -7, 0, 'walker_c', { wander: 4, kind: 'peasant' }); }
    { const c = camp(95, -1), put = at(c);                   // привал охотников: шатёр, поленница, мишень
      put('building_tent_blue', -3, 0, Math.PI / 2, 5.5, 3, 0, true); put('Wood_Log_Stack', 1.5, -5.5, 0.4, 1.3, 1.2); put('target', 2.5, 5.5, -1.2, 8, 0.8); put('stool', 2.2, 0.5, 0, 1.2, 0.6); put('torch_lit', 3.4, -2.2, 0, 1.5, 0.5); glow(c, 3.4, -2.2);
      man(c, 2.2, 0.5, 1.5, 'camp_eater', { sit: true, kind: 'peasant' }); }
    { const c = camp(-345, 1), put = at(c, djobs);           // брошенная телега: дальше обозы не ходят
      put('rubble_half', 0.5, 4, 0.7, 1.1, 1.6); put('table_long_broken', 0, 0, 0.3, 1.2, 1.8); put('trunk_large_A', 3, -2.5, 1.9, 1.1, 0.8); put('sword_shield_broken', -2.5, -3, 0.5, 1.4, 0, 0.9); tree('bare', 'char', c.x + 5.5, c.z + 1, 1.5, 2); }
  }

  placeJobs(scene, jobs, [FILES.m_harbor, FILES.m_town, FILES.m_camp, FILES.m_kaykit]);
  placeJobs(scene, djobs, [FILES.m_dungeon, FILES.m_camp, FILES.m_kaykit]);
}
