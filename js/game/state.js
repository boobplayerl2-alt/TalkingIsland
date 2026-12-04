// Состояние игры и героя, пересчёт показателей, сохранение
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import { forgeCrit, forgeGlow } from '../forge.js';
import { applySetBonuses } from '../sets.js';
import * as THREE from 'three';
import { CONFIG, CLASSES, SKILLS, ITEMS, CAMP, SPAWN, EQUIP_SLOTS, QUALITY } from '../data.js';
import { Actor } from '../assets.js';
import { agathionBonuses, validAgathionSave } from '../agathion-data.js';
import { talentMods } from '../talents.js';
import { rollAffixes, itemMods } from '../affixes.js';
import { profMods } from '../prof-data.js';
import { inHarbor } from '../mainland-data.js';

export async function initState(W) {
  const { SAVE_KEY, HERO, dist2, city, scene, world } = W;
  Object.assign(W.impl, { makeItem, recalc, syncWeapon, save });

// ---------------------------------------------------------------------------
//  Состояние
// ---------------------------------------------------------------------------
const G = {
  enemies: [], drops: [], projectiles: [], telegraphs: [], fx: [], timers: [], pools: [], webs: [], waves: [],
  cursor: new THREE.Vector3(), hover: null, hoverNpc: null, zone: '', zoneId: '', time: 0, bossNext: {},
}; W.G = G;
const hitboxes = [], clickables = []; W.hitboxes = hitboxes; W.clickables = clickables;

// ----- предметы --------------------------------------------------------------
let itemSeq = 1;
function makeItem(id, q = 0) {                              // q: качество 0–3, умножает свойства вещи
  const b = ITEMS[id], k = QUALITY[q][2], r = (v) => Math.round((v || 0) * k);
  const it = { uid: itemSeq++, base: id, slot: b.slot, cls: b.cls, name: b.name, level: b.level, q, atk: r(b.atk), def: r(b.def), hp: r(b.hp), mp: r(b.mp), crit: +((b.crit || 0) * k).toFixed(3), up: 0 };
  const aff = b.price > 0 ? rollAffixes(b, b.level, q) : null;      // случайные свойства выпавшей вещи: js/affixes.js
  if (aff) { it.mods = aff.mods; it.name = aff.name; if (aff.epic) it.baseName = b.name; }
  return it;
}
const upMult = (it) => 1 + CONFIG.upgrade.bonus * (it.up || 0);

// ----- герой -------------------------------------------------------------------
const cls = CLASSES[HERO.cls] ?? CLASSES.berserker; W.cls = cls;
const P = {
  cls, clsId: cls.id, name: HERO.name, actor: new Actor(cls.model), level: 1, xp: 0, sp: 0, coins: CONFIG.start.coins,
  hpPotions: CONFIG.start.hpPotions, mpPotions: CONFIG.start.mpPotions,
  bag: [], mats: {}, equip: { weapon: makeItem(cls.startWeapon) },
  skills: [...cls.startSkills], quests: {}, bossKills: {}, bossWeapons: {}, fire: 'camp',
  stats: {}, hp: 1, mp: 1, cds: {}, dashCd: 0, potionCd: 0, mpPotionCd: 0, rageT: 0,
  move: new THREE.Vector3(), hasMove: false, attackTarget: null, target: null, atkTimer: 0, pending: null,
  dashT: 0, dashDir: new THREE.Vector3(), dashSpeed: 0, invuln: 0, lock: 0, combatT: 0,
  channel: null, dead: false, respawnT: 0, resting: null, interact: null, path: null, poisonT: 0,
  bar: [...cls.slots, null, null, null, null, null, null, null].slice(0, 12), untracked: [],
  crafts: { wood: { lv: 1, xp: 0 }, fish: { lv: 1, xp: 0 }, herb: { lv: 1, xp: 0 }, mine: { lv: 1, xp: 0 } }, gather: null,
}; W.P = P;
P.pos = P.actor.root.position;
scene.add(P.actor.root);
// Герой заметен среди жителей: под ногами золотое кольцо с лучами, оно медленно вращается (js/game/loop.js не нужен: вращение в onBeforeRender)
{
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mark = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.04, 48), ringMat), halo = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.92, 48), ringMat.clone());
  halo.material.opacity = 0.16;
  mark.add(ring, halo);
  for (let i = 0; i < 4; i++) { const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.34), ringMat); tick.position.set(Math.cos(i * Math.PI / 2) * 1.2, Math.sin(i * Math.PI / 2) * 1.2, 0); tick.rotation.z = i * Math.PI / 2 + Math.PI / 2; mark.add(tick); }
  mark.rotation.x = -Math.PI / 2; mark.position.y = 0.07; mark.renderOrder = 7;
  ring.onBeforeRender = () => { mark.rotation.z = performance.now() * 0.0006; ringMat.opacity = 0.7 + Math.sin(performance.now() * 0.003) * 0.15; };
  P.actor.root.add(mark); P.heroMark = mark;
}

// Показатели героя с заданным снаряжением. recalc() берёт их для надетого, сравнение вещей — для «если надеть».
function statsFor(equip) {
  const b = cls.base, pl = cls.perLevel, L = P.level - 1, s = {}, has = (id) => P.skills.includes(id);
  const eq = { atk: 0, def: 0, hp: 0, mp: 0, crit: 0 };
  for (const slot of EQUIP_SLOTS) { const it = equip[slot]; if (!it) continue; const k = upMult(it); for (const key in eq) eq[key] += (it[key] || 0) * (key === 'crit' ? 1 : k); }
  applySetBonuses(equip, eq);
  const fairy = agathionBonuses(P.agathions);
  for (const key of ['hp', 'mp', 'def']) eq[key] += fairy[key] || 0;
  const buff = P.rageT > 0 ? SKILLS[P.buffSkill ?? cls.slots[4]] : null;
  const T = talentMods(P), IM = itemMods(equip), PM = profMods(P);
  for (const k in PM) T[k] = Math.round(((T[k] || 0) + PM[k]) * 10000) / 10000;      // профессия: js/prof-data.js           // древо талантов (js/talents.js) и свойства надетых вещей (js/affixes.js)
  for (const k in IM) T[k] = Math.round(((T[k] || 0) + IM[k]) * 10000) / 10000;
  const RM = W.rogueMods?.();                                // дары и улучшения забега в Бездне (js/rogue.js)
  if (RM) for (const k in RM) T[k] = Math.round(((T[k] || 0) + RM[k]) * 10000) / 10000;
  s.T = T;
  s.atk = (b.atk + pl.atk * L + eq.atk + (T.atk || 0)) * (has('mastery') ? 1 + SKILLS.mastery.atk : 1) * (buff ? 1 + buff.atk : 1) * Math.max(0.2, 1 + (T.atkPct || 0));
  s.def = (b.def + pl.def * L + eq.def + (T.def || 0)) * Math.max(0, 1 + (T.defPct || 0));
  s.maxHp = (b.hp + pl.hp * L + eq.hp + (T.hp || 0)) * (has('toughness') ? 1 + SKILLS.toughness.hp : 1) * Math.max(0.3, 1 + (T.hpPct || 0));
  s.maxMp = (b.mp + pl.mp * L + eq.mp + (T.mp || 0)) * (1 + (T.mpPct || 0));
  s.runSpeed = CONFIG.heroSpeed * Math.max(0.5, 1 + (T.move || 0)); s.speed = s.runSpeed;
  s.crit = T.noCrit ? 0 : b.crit + eq.crit + forgeCrit(equip.weapon) + (has('bloodlust') ? SKILLS.bloodlust.crit : 0) + (T.crit || 0); s.range = b.range;
  s.critMult = 2 + (T.critMult || 0);
  s.attackInterval = b.attackInterval * (buff ? 1 - buff.haste : 1) / Math.max(0.4, 1 + (T.aspd || 0)); s.hitDelay = b.hitDelay;
  return s;
}
// Сводные оценки для сравнения: урон в секунду обычной атакой и живучесть (здоровье с учётом защиты)
const dpsOf = (s) => s.atk * (1 + Math.min(1, s.crit) * (s.critMult - 1)) / s.attackInterval;
const ehpOf = (s) => s.maxHp * (1 + s.def / 100) / (1 - Math.min(0.6, s.T?.dmgRed || 0));
// Что изменится, если надеть вещь it в слот slot (или в то место, куда она встанет)
function previewEquip(it, slot) {
  const at = slot ?? (it.slot === 'ring' ? ringSlotFor(it) : it.slot);
  const now = statsFor(P.equip), next = statsFor({ ...P.equip, [at]: it });
  return { slot: at, now, next, dps: [dpsOf(now), dpsOf(next)], ehp: [ehpOf(now), ehpOf(next)] };
}
// Кольцо встаёт в пустую ячейку, а если обе заняты — вместо того, без которого герой теряет меньше
function ringSlotFor(it) {
  if (!P.equip.ring1) return 'ring1';
  if (!P.equip.ring2) return 'ring2';
  const score = (slot) => { const s = statsFor({ ...P.equip, [slot]: it }); return dpsOf(s) / dpsOf(statsFor(P.equip)) + 0.8 * ehpOf(s) / ehpOf(statsFor(P.equip)); };
  return score('ring2') > score('ring1') ? 'ring2' : 'ring1';
}
W.statsFor = statsFor; W.previewEquip = previewEquip; W.ringSlotFor = ringSlotFor; W.dpsOf = dpsOf; W.ehpOf = ehpOf;
function recalc() {
  const s = P.stats;
  for (const k of Object.keys(s)) delete s[k];
  Object.assign(s, statsFor(P.equip));
  P.hp = Math.min(P.hp, s.maxHp); P.mp = Math.min(P.mp, s.maxMp);
  syncWeapon();
}
// Оружие в руках героя повторяет надетую вещь. У предмета может быть своя модель: поле model в ITEMS (ключ из FILES),
// modelScale и hands. Пока его нет, показываются топоры из модели героя; без оружия руки пустые.
let weaponShown;
W.pv = null;       // pv: сцена окна персонажа, появляется позже
function syncWeapon() {
  const it = P.equip.weapon, b = it && ITEMS[it.base], off = P.equip.offhand && ITEMS[P.equip.offhand.base]?.model;
  const glow = forgeGlow(it);                                // заточенное оружие светится цветом своей стихии
  const key = (it ? `${it.base}` : '') + '|' + (off || '') + '|' + (glow ? glow.color + ':' + glow.power : '');
  if (key === weaponShown && !W.pv?.fresh) return;
  weaponShown = key; if (W.pv) W.pv.fresh = false;
  const spec = it ? { model: b.model ?? null, scale: b.modelScale, hands: b.hands ?? 'both', off, glow } : off ? { model: null, off } : null;
  P.actor.setWeapon(spec);
  W.pv?.actor?.setWeapon(spec);
}

const SAVED = ['level', 'xp', 'sp', 'coins', 'hpPotions', 'mpPotions', 'bag', 'mats', 'equip', 'skills', 'quests', 'bossKills', 'bossWeapons', 'fire', 'bar', 'untracked', 'clsId', 'name', 'crafts', 'portals', 'daily', 'trials', 'horse', 'talents', 'rift', 'rogue', 'prof', 'agathions'];
function save() {
  try {
    const d = { bossNext: G.bossNext };
    for (const k of SAVED) d[k] = G.dngBackup && k in G.dngBackup ? G.dngBackup[k] : P[k];      // в подземелье умения выданы на время: сохраняем изученные
    localStorage.setItem(SAVE_KEY, JSON.stringify(d));
  } catch { /* хранилище недоступно: играем без сохранения */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!d || !d.equip) return false;
    for (const k of SAVED) if (d[k] !== undefined && (k !== 'agathions' || validAgathionSave(d[k]))) P[k] = d[k];
    if (!d.bossWeapons && cls.id === 'berserker') for (const id of ['gremlin_king', 'gnome_lord']) {
      if (P.bossKills[id]) P.bossWeapons[id] = true;
    }
    G.bossNext = d.bossNext || {};
    while (P.bar.length < 12) P.bar.push(null);
    P.clsId = cls.id;
    for (const it of [...P.bag, ...Object.values(P.equip)]) if (it) itemSeq = Math.max(itemSeq, it.uid + 1);
    return true;
  } catch { return false; }
}
const loaded = load(); W.loaded = loaded;
recalc();
P.hp = P.stats.maxHp; P.mp = P.stats.maxMp;
W.nextUid = () => itemSeq++;                                   // новый номер вещи: хранилище (js/stash.js) выдаёт вещи с номерами этого героя
const fireById = (id) => world.fires.find((f) => f.id === id) ?? world.fires[0]; W.fireById = fireById;
function placeAtFire() {
  if (!loaded && P.fire === 'camp') P.pos.set(SPAWN.x, 0, SPAWN.z);
  else { const f = fireById(P.fire); P.pos.set(f.x + 2.5, 0, f.z + 3); }
}
placeAtFire();

const inCity = (p) => Math.hypot(p.x - city.x, p.z - city.z) < city.r; W.inCity = inCity;
const inCamp = (p) => dist2(p, CAMP) < CONFIG.campRadius; W.inCamp = inCamp;
const inSafe = (p) => inCity(p) || inCamp(p) || inHarbor(p); W.inSafe = inSafe;      // гавань и заставы Большой земли тоже мирные
}
