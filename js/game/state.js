// Состояние игры и героя, пересчёт показателей, сохранение
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import { forgeCrit, forgeGlow } from '../forge.js';
import { applySetBonuses } from '../sets.js';
import * as THREE from 'three';
import { CONFIG, CLASSES, SKILLS, ITEMS, CAMP, SPAWN, EQUIP_SLOTS, QUALITY } from '../data.js';
import { Actor } from '../assets.js';
import { agathionBonuses, validAgathionSave } from '../agathion-data.js';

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
  return { uid: itemSeq++, base: id, slot: b.slot, cls: b.cls, name: b.name, level: b.level, q, atk: r(b.atk), def: r(b.def), hp: r(b.hp), mp: r(b.mp), crit: +((b.crit || 0) * k).toFixed(3), up: 0 };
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

function recalc() {
  const b = cls.base, pl = cls.perLevel, L = P.level - 1, s = P.stats, has = (id) => P.skills.includes(id);
  const eq = { atk: 0, def: 0, hp: 0, mp: 0, crit: 0 };
  for (const slot of EQUIP_SLOTS) { const it = P.equip[slot]; if (!it) continue; const k = upMult(it); for (const key in eq) eq[key] += (it[key] || 0) * (key === 'crit' ? 1 : k); }
  applySetBonuses(P.equip, eq);
  const fairy = agathionBonuses(P.agathions);
  for (const key of ['hp', 'mp', 'def']) eq[key] += fairy[key] || 0;
  const buff = P.rageT > 0 ? SKILLS[P.buffSkill ?? cls.slots[4]] : null;
  s.atk = (b.atk + pl.atk * L + eq.atk) * (has('mastery') ? 1 + SKILLS.mastery.atk : 1) * (buff ? 1 + buff.atk : 1);
  s.def = b.def + pl.def * L + eq.def;
  s.maxHp = (b.hp + pl.hp * L + eq.hp) * (has('toughness') ? 1 + SKILLS.toughness.hp : 1);
  s.maxMp = b.mp + pl.mp * L + eq.mp;
  s.speed = CONFIG.heroSpeed; s.crit = b.crit + eq.crit + forgeCrit(P.equip.weapon) + (has('bloodlust') ? SKILLS.bloodlust.crit : 0); s.range = b.range;
  s.attackInterval = b.attackInterval * (buff ? 1 - buff.haste : 1); s.hitDelay = b.hitDelay;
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

const SAVED = ['level', 'xp', 'sp', 'coins', 'hpPotions', 'mpPotions', 'bag', 'mats', 'equip', 'skills', 'quests', 'bossKills', 'bossWeapons', 'fire', 'bar', 'untracked', 'clsId', 'name', 'crafts', 'portals', 'daily', 'trials', 'horse', 'agathions'];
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
const fireById = (id) => world.fires.find((f) => f.id === id) ?? world.fires[0]; W.fireById = fireById;
function placeAtFire() {
  if (!loaded && P.fire === 'camp') P.pos.set(SPAWN.x, 0, SPAWN.z);
  else { const f = fireById(P.fire); P.pos.set(f.x + 2.5, 0, f.z + 3); }
}
placeAtFire();

const inCity = (p) => Math.hypot(p.x - city.x, p.z - city.z) < city.r; W.inCity = inCity;
const inCamp = (p) => dist2(p, CAMP) < CONFIG.campRadius; W.inCamp = inCamp;
const inSafe = (p) => inCity(p) || inCamp(p); W.inSafe = inSafe;
}
