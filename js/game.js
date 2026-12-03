// ============================================================================
//  ДВИЖОК: цикл игры, управление, бой, ИИ, боссы, жители, поручения, сохранение.
//  Контент лежит в data.js, облик существ в assets.js и rig.js, мир в world.js,
//  эффекты в vfx.js, звук в sfx.js, интерфейс в ui.js.
// ============================================================================
<<<<<<< Updated upstream
import * as THREE from 'three';
import { groundH, heroU, windU } from './terrain.js';        // первым: рельеф встраивается в материалы до их создания
import { CONFIG, CLASSES, SKILLS, ENEMY_TYPES, BOSSES, BOSS_MOVES, VULNERABLE_MULT, ITEMS, SHOP, MATS, NPCS, CITY_SPOTS, QUESTS, ZONES,
  TRAIL, CAMP, SPAWN, BELFRY, FARM, LAIRS, MAX_LEVEL, xpToNext, enemyStats, zoneAt, onIsland, islandR, distToRoads , EQUIP_SLOTS, QUALITY, rollGear, HAMLETS, PONDS, CAMPSITES, STEADS, CIRCUS, STORY, CRAFTS, craftNeed, CRAFT_MAX, NODE_RESPAWN } from './data.js';
import { Actor } from './assets.js';
import { buildWorld, makeSkyEnvironment, MAP_VIEW } from './world.js';
import { UI } from './ui.js';
import { VFX } from './vfx.js';
import { SFX } from './sfx.js';

const SAVE_KEY = 'talking-island-save-v1';
// Создание персонажа: если сохранения нет, сначала выбираются класс и имя, и только потом строится мир
function readSave() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); return d && d.equip ? d : null; } catch { return null; } }
function chooseHero() {
  const q = new URLSearchParams(location.search).get('class');
  if (q && CLASSES[q]) return Promise.resolve({ cls: q, name: CLASSES[q].name });
  return new Promise((resolve) => {
    const box = document.getElementById('create'), cards = document.getElementById('create-cards'), go = document.getElementById('create-go'), name = document.getElementById('create-name');
    let pick = 'berserker';
    const draw = () => {
      cards.textContent = '';
      for (const c of Object.values(CLASSES)) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'ccard' + (c.id === pick ? ' on' : '');
        const bar = (label, v, max) => `<div class="cstat"><span>${label}</span><i><b style="width:${Math.round((v / max) * 100)}%"></b></i></div>`;
        b.innerHTML = `<h4>${c.name}</h4><p>${c.desc}</p>${bar('Здоровье', c.base.hp, 400)}${bar('Мана', c.base.mp, 230)}${bar('Урон', c.base.atk, 25)}${bar('Защита', c.base.def, 13)}${bar('Дальность', Math.min(c.base.range, 13), 13)}
          <small>Умения: ${c.slots.map((id) => SKILLS[id].name).join(', ')}</small>`;
        b.addEventListener('click', () => { pick = c.id; draw(); });
        cards.appendChild(b);
      }
      go.textContent = `Начать игру: ${CLASSES[pick].name}`;
    };
    draw();
    box.classList.remove('hidden');
    go.addEventListener('click', () => { box.classList.add('hidden'); resolve({ cls: pick, name: name.value.trim().slice(0, 16) || CLASSES[pick].name }); }, { once: true });
  });
}
const SAVE0 = readSave();
const HERO = SAVE0 ? { cls: SAVE0.clsId ?? 'berserker', name: SAVE0.name ?? CLASSES[SAVE0.clsId ?? 'berserker'].name } : await chooseHero();
document.getElementById('loading')?.classList.remove('hidden');
await new Promise((r) => setTimeout(r, 30));                // дать экрану показать «Мир загружается», мир строится не мгновенно
const rand = (a, b) => a + Math.random() * (b - a);
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const city = CONFIG.city;

// ---------------------------------------------------------------------------
//  Сцена, свет, постобработка
// ---------------------------------------------------------------------------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb6cddb);
scene.fog = new THREE.Fog(0xb6cddb, 70, 190);
scene.environment = makeSkyEnvironment(renderer);
const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 400);
let zoom = 0.85;

scene.add(new THREE.HemisphereLight(0xcfe2ff, 0x55683a, 0.4));
const sun = new THREE.DirectionalLight(0xfff0d2, 2.7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 120 });
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

// Группы врагов создаются до мира: лес обходит места, где они стоят
const packs = generatePacks(mulberry32(4242));
const world = buildWorld(scene, mulberry32(1337), packs);
const vfx = new VFX(scene);
const sfx = new SFX();

let composer = null;
try {
  const [ec, rp, bp, sp, op] = await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/ShaderPass.js'),
    import('three/addons/postprocessing/OutputPass.js')]);
  composer = new ec.EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new rp.RenderPass(scene, camera));
  composer.addPass(new bp.UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.55, 1.3));
  composer.addPass(new sp.ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
        c.rgb = mix(c.rgb * vec3(0.86, 0.97, 1.16), c.rgb * vec3(1.09, 1.03, 0.9), smoothstep(0.0, 0.55, l));      // холодные тени, тёплый свет
        c.rgb = mix(vec3(l), c.rgb, 1.2);
        c.rgb *= 1.0 + 0.16 * smoothstep(0.6, 0.0, distance(vUv, vec2(0.18, 0.95)));            // тёплый засвет со стороны солнца
        c.rgb *= mix(0.8, 1.0, smoothstep(0.95, 0.3, length(vUv - 0.5)));
        gl_FragColor = c;
      }`,
  }));
  composer.addPass(new op.OutputPass());
} catch (err) {
  console.warn('Постобработка недоступна:', err);
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  vfx.setViewport(h, camera.fov, renderer.getPixelRatio());
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);
resize();

// ---------------------------------------------------------------------------
//  Состояние
// ---------------------------------------------------------------------------
const G = {
  enemies: [], drops: [], projectiles: [], telegraphs: [], fx: [], timers: [], pools: [], webs: [], waves: [],
  cursor: new THREE.Vector3(), hover: null, hoverNpc: null, zone: '', zoneId: '', time: 0, bossNext: {},
};
const hitboxes = [], clickables = [];

// ----- предметы --------------------------------------------------------------
let itemSeq = 1;
function makeItem(id, q = 0) {                              // q: качество 0–3, умножает свойства вещи
  const b = ITEMS[id], k = QUALITY[q][2], r = (v) => Math.round((v || 0) * k);
  return { uid: itemSeq++, base: id, slot: b.slot, cls: b.cls, name: b.name, level: b.level, q, atk: r(b.atk), def: r(b.def), hp: r(b.hp), mp: r(b.mp), crit: +((b.crit || 0) * k).toFixed(3), up: 0 };
}
const upMult = (it) => 1 + CONFIG.upgrade.bonus * (it.up || 0);

// ----- герой -------------------------------------------------------------------
const cls = CLASSES[HERO.cls] ?? CLASSES.berserker;
const P = {
  cls, clsId: cls.id, name: HERO.name, actor: new Actor(cls.model), level: 1, xp: 0, sp: 0, coins: CONFIG.start.coins,
  hpPotions: CONFIG.start.hpPotions, mpPotions: CONFIG.start.mpPotions,
  bag: [], mats: {}, equip: { weapon: makeItem(cls.startWeapon) },
  skills: [...cls.startSkills], quests: {}, bossKills: {}, fire: 'camp',
  stats: {}, hp: 1, mp: 1, cds: {}, dashCd: 0, potionCd: 0, mpPotionCd: 0, rageT: 0,
  move: new THREE.Vector3(), hasMove: false, attackTarget: null, target: null, atkTimer: 0, pending: null,
  dashT: 0, dashDir: new THREE.Vector3(), dashSpeed: 0, invuln: 0, lock: 0, combatT: 0,
  channel: null, dead: false, respawnT: 0, resting: null, interact: null, path: null, poisonT: 0,
  bar: [...cls.slots, null, null, null, null, null, null, null].slice(0, 12), untracked: [],
  crafts: { wood: { lv: 1, xp: 0 }, fish: { lv: 1, xp: 0 }, herb: { lv: 1, xp: 0 }, mine: { lv: 1, xp: 0 } }, gather: null,
};
P.pos = P.actor.root.position;
scene.add(P.actor.root);

function recalc() {
  const b = cls.base, pl = cls.perLevel, L = P.level - 1, s = P.stats, has = (id) => P.skills.includes(id);
  const eq = { atk: 0, def: 0, hp: 0, mp: 0, crit: 0 };
  for (const slot of EQUIP_SLOTS) { const it = P.equip[slot]; if (!it) continue; const k = upMult(it); for (const key in eq) eq[key] += (it[key] || 0) * (key === 'crit' ? 1 : k); }
  const buff = P.rageT > 0 ? SKILLS[P.buffSkill ?? cls.slots[4]] : null;
  s.atk = (b.atk + pl.atk * L + eq.atk) * (has('mastery') ? 1 + SKILLS.mastery.atk : 1) * (buff ? 1 + buff.atk : 1);
  s.def = b.def + pl.def * L + eq.def;
  s.maxHp = (b.hp + pl.hp * L + eq.hp) * (has('toughness') ? 1 + SKILLS.toughness.hp : 1);
  s.maxMp = b.mp + pl.mp * L + eq.mp;
  s.speed = CONFIG.heroSpeed; s.crit = b.crit + eq.crit + (has('bloodlust') ? SKILLS.bloodlust.crit : 0); s.range = b.range;
  s.attackInterval = b.attackInterval * (buff ? 1 - buff.haste : 1); s.hitDelay = b.hitDelay;
  P.hp = Math.min(P.hp, s.maxHp); P.mp = Math.min(P.mp, s.maxMp);
  syncWeapon();
}
// Оружие в руках героя повторяет надетую вещь. У предмета может быть своя модель: поле model в ITEMS (ключ из FILES),
// modelScale и hands. Пока его нет, показываются топоры из модели героя; без оружия руки пустые.
let weaponShown, pv = null;       // pv: сцена окна персонажа, появляется позже
function syncWeapon() {
  const it = P.equip.weapon, b = it && ITEMS[it.base];
  const key = it ? `${it.base}` : '';
  if (key === weaponShown && !pv?.fresh) return;
  weaponShown = key; if (pv) pv.fresh = false;
  const spec = it ? { model: b.model ?? null, scale: b.modelScale, hands: b.hands ?? 'both' } : null;
  P.actor.setWeapon(spec);
  pv?.actor?.setWeapon(spec);
}

const SAVED = ['level', 'xp', 'sp', 'coins', 'hpPotions', 'mpPotions', 'bag', 'mats', 'equip', 'skills', 'quests', 'bossKills', 'fire', 'bar', 'untracked', 'clsId', 'name', 'crafts'];
function save() {
  try {
    const d = { bossNext: G.bossNext };
    for (const k of SAVED) d[k] = P[k];
    localStorage.setItem(SAVE_KEY, JSON.stringify(d));
  } catch { /* хранилище недоступно: играем без сохранения */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!d || !d.equip) return false;
    for (const k of SAVED) if (d[k] !== undefined) P[k] = d[k];
    G.bossNext = d.bossNext || {};
    while (P.bar.length < 12) P.bar.push(null);
    P.clsId = cls.id;
    for (const it of [...P.bag, ...Object.values(P.equip)]) if (it) itemSeq = Math.max(itemSeq, it.uid + 1);
    return true;
  } catch { return false; }
}
const loaded = load();
recalc();
P.hp = P.stats.maxHp; P.mp = P.stats.maxMp;
const fireById = (id) => world.fires.find((f) => f.id === id) ?? world.fires[0];
function placeAtFire() {
  if (!loaded && P.fire === 'camp') P.pos.set(SPAWN.x, 0, SPAWN.z);
  else { const f = fireById(P.fire); P.pos.set(f.x + 2.5, 0, f.z + 3); }
}
placeAtFire();

const inCity = (p) => Math.hypot(p.x - city.x, p.z - city.z) < city.r;
const inCamp = (p) => dist2(p, CAMP) < CONFIG.campRadius;
const inSafe = (p) => inCity(p) || inCamp(p);

// ---------------------------------------------------------------------------
//  Расстановка врагов по районам
// ---------------------------------------------------------------------------
function generatePacks(rng) {
  const out = [];
  const free = (x, z) => onIsland(x, z, 34) && Math.hypot(x, z) > city.r + 34 && dist2({ x, z }, CAMP) > 46 &&
    dist2({ x, z }, BELFRY) > 26 && dist2({ x, z }, FARM) > 30 && !HAMLETS.some((h) => dist2({ x, z }, h) < h.r + 22) && !PONDS.some((p) => dist2({ x, z }, p) < p.r + 12) && !CAMPSITES.some((p) => dist2({ x, z }, p) < 44) && dist2({ x, z }, CIRCUS) > 52 && !STEADS.some((p) => dist2({ x, z }, p) < 28) && !Object.values(LAIRS).some((l) => dist2({ x, z }, l) < l.r + 42) &&
    !out.some((p) => Math.abs(p.x - x) < 17 && Math.abs(p.z - z) < 17);
  // стартовые поля: звери по обе стороны тропы, достаточно далеко, чтобы их можно было обойти
  for (let i = 10; i < TRAIL.length - 6; i += 4) {
    const [x, z] = TRAIL[i], [nx, nz] = TRAIL[i + 1], tl = Math.hypot(nx - x, nz - z), f = i / TRAIL.length;
    for (const side of [-1, 1]) {
      if (rng() < 0.25) continue;
      const off = 22 + rng() * 34, px = x - ((nz - z) / tl) * side * off, pz = z + ((nx - x) / tl) * side * off;
      if (distToRoads(px, pz) < 17 || !free(px, pz)) continue;
      const level = f > 0.66 ? 1 : f > 0.33 ? (rng() < 0.5 ? 1 : 2) : (rng() < 0.5 ? 2 : 3);
      out.push({ zone: 's1', x: px, z: pz, type: ['pup', 'boarlet', 'wolf'][level - 1], level, count: 2 + ((rng() * 2) | 0) });
    }
  }
  for (const [id, zone] of Object.entries(ZONES)) {
    if (!zone.packs) continue;
    let made = 0;
    for (let t = 0; t < 30000 && made < zone.packs * CONFIG.packDensity; t++) {
      const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1200, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1200;
      if (zoneAt(x, z) !== id || distToRoads(x, z) < 16 || !free(x, z)) continue;
      let total = 0; for (const m of zone.mobs) total += m.w;
      let r = rng() * total, mob = zone.mobs[0];
      for (const m of zone.mobs) { r -= m.w; if (r <= 0) { mob = m; break; } }
      out.push({ zone: id, x, z, type: mob.t, level: mob.lv[0] + ((rng() * (mob.lv[1] - mob.lv[0] + 1)) | 0), count: 3 + ((rng() * 4) | 0) });
      made++;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
//  Действия, доступные интерфейсу
// ---------------------------------------------------------------------------
function addMat(id, n) { P.mats[id] = (P.mats[id] || 0) + n; if (P.mats[id] <= 0) delete P.mats[id]; }
function giveReward(r, title) {
  if (r.coins) P.coins += r.coins;
  if (r.sp) P.sp += r.sp;
  const sk = r.skill === 'class' ? cls.slots[4] : r.skill;
  if (sk && !P.skills.includes(sk)) { P.skills.push(sk); ui.banner(`Новый приём: ${SKILLS[sk].name}`); }
  ui.log(`<span class="good">${title}</span>: ${[r.coins && `${r.coins} монет`, r.xp && `${r.xp} опыта`, r.sp && `${r.sp} SP`].filter(Boolean).join(', ')}`);
  if (r.xp) gainXp(r.xp, 0);
  recalc();
}
function questDone(id) {
  const q = QUESTS[id];
  P.quests[id] = { s: 'done', n: P.quests[id]?.n ?? 0 };
  sfx.play('quest');
  giveReward(q.reward, `Поручение выполнено: ${q.name}`);
  save(); ui.refresh();
}
function questProgress(test) {
  for (const [id, st] of Object.entries(P.quests)) {
    if (st.s !== 'active') continue;
    const q = QUESTS[id];
    if (!test(q.goal)) continue;
    st.n++;
    if (st.n >= q.goal.n) {
      st.s = 'ready';
      ui.log(`<span class="good">Цель достигнута:</span> ${q.name}. Вернись за наградой.`);
      sfx.play('quest');
    }
  }
}

// Точка мира на экране: для подписи цели и подсказки взаимодействия
const scrV = new THREE.Vector3();
function screenOf(pos, h = 0) {
  scrV.set(pos.x, h + groundH(pos.x, pos.z), pos.z).project(camera);
  return { x: (scrV.x * 0.5 + 0.5) * canvas.clientWidth, y: (-scrV.y * 0.5 + 0.5) * canvas.clientHeight, on: scrV.z < 1 && Math.abs(scrV.x) < 1.05 && Math.abs(scrV.y) < 1.05 };
}
// Ближайший житель, костёр или доска, до которых герой дотягивается
function nearInteract() {
  let best = null, bd = 5.2;
  for (const m of clickables) { const o = m.userData.target, d = Math.hypot(o.x - P.pos.x, o.z - P.pos.z); if (o.kind === 'node' && !o.node.ready) continue; if (d < bd) { bd = d; best = o; } }
  return best;
}
// Герой в окне персонажа: отдельная маленькая сцена
const preview = {
  r: null, t: 0,
  mount(cv) {
    if (this.r) return;
    try { this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch { this.r = null; return; }
    this.r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
    this.actor = new Actor(cls.model);
    const d = new THREE.DirectionalLight(0xfff0d2, 2.6); d.position.set(3, 6, 5);
    const rim = new THREE.DirectionalLight(0x8fb8ff, 1.4); rim.position.set(-4, 3, -5);
    this.scene.add(this.actor.root, new THREE.HemisphereLight(0xfff2dc, 0x30343c, 2.0), d, rim);
    this.fresh = true; syncWeapon();
  },
  render(dt) {
    if (!this.r) return;
    const cv = this.r.domElement, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    this.t += dt;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.position.set(0, 1.5, 7.2); this.cam.lookAt(0, 1.22, 0); this.cam.updateProjectionMatrix();
    this.actor.root.rotation.y = 0.3 + Math.sin(this.t * 0.6) * 0.35;
    this.actor.update(dt);
    this.r.render(this.scene, this.cam);
  },
};
pv = preview;
const actions = {
  castSkill, dash, usePotion,
  castSlot(i) { const id = P.bar[i]; if (id) castSkill(id); },
  setBar(i, id) {
    const j = P.bar.indexOf(id);
    if (j >= 0) P.bar[j] = P.bar[i];            // умение уже стояло в другом слоте: меняем местами
    P.bar[i] = id;
    sfx.play('click'); save(); ui.refresh();
  },
  clearBar(i) { P.bar[i] = null; save(); ui.refresh(); },
  toggleTrack(id) {
    const k = P.untracked.indexOf(id);
    if (k >= 0) P.untracked.splice(k, 1); else P.untracked.push(id);
    save(); ui.refresh();
  },
  unequip(slot) {
    const it = P.equip[slot];
    if (!it) return;
    if (P.bag.length >= CONFIG.bagSize) { ui.log('<span class="bad">Сумка полна.</span> Снять вещь некуда.'); return; }
    P.equip[slot] = null; P.bag.push(it);
    sfx.play('equip'); recalc(); save(); ui.refresh();
  },
  interact() {
    const o = nearInteract();
    if (!o || P.dead) return;
    P.interact = o; P.attackTarget = null; P.path = null;
  },
  equip(it) {
    const i = P.bag.indexOf(it);
    if (i < 0 || P.level < it.level) return;
    if (it.cls && it.cls !== cls.id) { ui.log(`<span class="bad">${it.name}:</span> эта вещь для другого класса (${CLASSES[it.cls].name}).`); return; }
    const slot = it.slot === 'ring' ? (!P.equip.ring1 ? 'ring1' : !P.equip.ring2 ? 'ring2' : 'ring1') : it.slot;
    const old = P.equip[slot];
    if (old) P.bag[i] = old; else P.bag.splice(i, 1);
    P.equip[slot] = it;
    sfx.play('equip');
    recalc(); save(); ui.refresh();
  },
  buyPotion(kind) {
    const cost = SHOP.alchemist[kind];
    if (P.coins < cost) return;
    P.coins -= cost;
    if (kind === 'hp') P.hpPotions++; else P.mpPotions++;
    sfx.play('coin'); save(); ui.refresh();
  },
  buyItem(id) {
    const b = ITEMS[id];
    if (P.coins < b.price || P.bag.length >= CONFIG.bagSize) return;
    P.coins -= b.price;
    P.bag.push(makeItem(id));
    ui.log(`Куплено: ${b.name}. Она в рюкзаке (I).`);
    sfx.play('coin'); save(); ui.refresh();
  },
  sellItem(it) {
    const i = P.bag.indexOf(it);
    if (i < 0) return;
    P.bag.splice(i, 1);
    P.coins += actions.itemValue(it);
    sfx.play('coin'); save(); ui.refresh();
  },
  itemValue: (it) => Math.max(8, Math.round((ITEMS[it.base].price || it.level * 60) * 0.35)),
  sellMats(id) {
    const n = P.mats[id] || 0;
    if (!n) return;
    P.coins += n * MATS[id].price;
    delete P.mats[id];
    sfx.play('coin'); save(); ui.refresh();
  },
  upgradeCost(it) { const u = CONFIG.upgrade, k = it.up || 0; return k >= u.max ? null : { coins: Math.round(u.coins[k] * (1 + it.level * 0.25)), shards: u.shards[k] }; },
  upgrade(it) {
    const c = actions.upgradeCost(it);
    if (!c || P.coins < c.coins || (P.mats.shard || 0) < c.shards) return;
    P.coins -= c.coins; addMat('shard', -c.shards);
    it.up = (it.up || 0) + 1;
    ui.log(`<span class="good">Кузнец улучшил оружие:</span> ${it.name} +${it.up}`);
    sfx.play('forge'); recalc(); save(); ui.refresh();
  },
  learn(id) {
    const l = SKILLS[id].learn;
    if (SKILLS[id].cls && SKILLS[id].cls !== cls.id) return;
    if (!l || l.trial || P.skills.includes(id) || P.level < l.level || P.sp < l.sp) return;
    P.sp -= l.sp;
    P.skills.push(id);
    ui.banner(`Изучено: ${SKILLS[id].name}`);
    sfx.play('level'); recalc(); save(); ui.refresh();
  },
  questAccept(id) {
    if (P.quests[id]) return;
    P.quests[id] = { s: 'active', n: 0 };
    ui.log(`Новое поручение: <b>${QUESTS[id].name}</b>. ${QUESTS[id].where}`);
    sfx.play('click'); save(); ui.refresh();
  },
  questClaim(id) { if (P.quests[id]?.s === 'ready') questDone(id); },
  rest(fireId) {
    const f = fireById(fireId);
    if (dist2(P.pos, f) > CONFIG.rest.radius) return;
    P.fire = fireId;
    if (P.combatT > 0) { ui.log('В бою отдохнуть нельзя.'); return; }
    P.resting = fireId; P.hasMove = false; P.attackTarget = null;
    ui.log(`Вы отдыхаете у огня. <b>${f.name}</b> теперь точка возрождения.`);
    save(); ui.refresh();
  },
  reset() {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* нечего стирать */ }
    location.reload();
  },
};
// ----- Качество графики и счётчик кадров -----
const QUALITY_NAMES = ['низкое', 'среднее', 'высокое'];
let quality = 2;
try { const q = +localStorage.getItem('talking-island-quality'); if (q >= 0 && q <= 2 && localStorage.getItem('talking-island-quality') !== null) quality = q; } catch { /* по умолчанию высокое */ }
function applyQuality(q) {
  quality = q;
  try { localStorage.setItem('talking-island-quality', q); } catch { /* не сохранилось: не страшно */ }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, [1, 1.25, 1.5][q]));
  renderer.shadowMap.enabled = q > 0; sun.castShadow = q > 0;
  sun.shadow.mapSize.setScalar([1024, 1024, 2048][q]); sun.shadow.map?.dispose(); sun.shadow.map = null;
  for (const m of world.cover) m.visible = q > 0;             // трава, цветы и пятна теней
  scene.traverse((o) => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; });
  resize();
  const b = document.getElementById('quality'); if (b) b.firstChild.textContent = `Графика: ${QUALITY_NAMES[q]} `;
}
document.getElementById('quality')?.addEventListener('click', () => applyQuality((quality + 2) % 3));
const fpsEl = document.getElementById('fps'); let fpsN = 0, fpsT = performance.now(), fpsLow = 0;
function countFrame() {
  fpsN++;
  const now = performance.now();
  if (now - fpsT < 1000) return;
  const fps = Math.round((fpsN * 1000) / (now - fpsT)); fpsN = 0; fpsT = now;
  if (fpsEl) fpsEl.textContent = `${fps} к/с`;
  // если кадров мало несколько секунд подряд, качество снижается само, один раз за шаг
  fpsLow = fps < 24 && document.visibilityState === 'visible' ? fpsLow + 1 : 0;
  if (fpsLow >= 6 && quality > 0 && !navigator.webdriver) { fpsLow = 0; applyQuality(quality - 1); ui.log(`Мало кадров: графика переключена на «${QUALITY_NAMES[quality]}». Вернуть можно в меню.`); }
}
const ui = new UI({ P, G, actions, world, inCity, inSafe, sfx, screenOf, nearInteract, preview, storyStep: () => storyStep(), storyTarget: () => guide.target, storyNpc: (k) => storyNpc[k] });

// ---------------------------------------------------------------------------
//  Области: круг, конус, прямоугольник (навыки героя и телеграфы врагов)
// ---------------------------------------------------------------------------
function shapeGroup(shape, color, opacity) {
  let geo;
  if (shape.shape === 'circle') geo = new THREE.CircleGeometry(shape.radius, 40);
  else if (shape.shape === 'cone') geo = new THREE.CircleGeometry(shape.range, 32, -shape.angle / 2, shape.angle);
  else { geo = new THREE.PlaneGeometry(shape.length, shape.width); geo.translate(shape.length / 2, 0, 0); }
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 10;
  const g = new THREE.Group();
  g.add(mesh);
  g.userData.mat = mesh.material;
  return g;
}
function placeShape(g, pos, dir, y = 0.09) {
  g.position.set(pos.x, y, pos.z);
  if (dir) g.rotation.y = Math.atan2(-dir.z, dir.x);
}
function inShape(shape, pos, dir, target, tr = 0) {
  const dx = target.x - pos.x, dz = target.z - pos.z, d = Math.hypot(dx, dz);
  if (shape.shape === 'circle') return d <= shape.radius + tr;
  if (shape.shape === 'cone') {
    if (d <= tr + 0.5) return true;
    if (d > shape.range + tr) return false;
    const cos = (dx * dir.x + dz * dir.z) / d;
    return Math.acos(Math.min(1, Math.max(-1, cos))) <= shape.angle / 2 + Math.atan2(tr, d);
  }
  const along = dx * dir.x + dz * dir.z, side = Math.abs(dx * -dir.z + dz * dir.x);
  return along >= -tr && along <= shape.length + tr && side <= shape.width / 2 + tr;
}
function flashShape(shape, pos, dir, color = 0xffd27a, life = 0.28) {
  const g = shapeGroup(shape, color, 0.55);
  placeShape(g, pos, dir, 0.11);
  scene.add(g);
  G.fx.push({ obj: g, t: 0, life, step(k) { g.userData.mat.opacity = 0.55 * (1 - k); } });
}
function telegraph(shape, pos, dir, time, color, onFire, owner = null) {
  const dim = owner ? 1 : 0.4;
  const outline = shapeGroup(shape, color, 0.16 * dim), fill = shapeGroup(shape, color, 0.34 * dim);
  placeShape(outline, pos, dir);
  outline.add(fill);
  fill.position.y = 0.01;
  scene.add(outline);
  const t = { obj: outline, fill, shape, t: 0, time, onFire, owner, pos: { x: pos.x, z: pos.z }, dir: dir ? { x: dir.x, z: dir.z } : null };
  G.telegraphs.push(t);
  return t;
}
function disposeObj(o) {
  scene.remove(o);
  o.traverse((c) => { c.geometry?.dispose(); c.material?.dispose?.(); });
}
const tmpV = new THREE.Vector3();
function floatAt(pos, h, text, clsName) {
  tmpV.set(pos.x, h + groundH(pos.x, pos.z), pos.z).project(camera);
  ui.float((tmpV.x * 0.5 + 0.5) * canvas.clientWidth, (-tmpV.y * 0.5 + 0.5) * canvas.clientHeight, text, clsName);
}

// ---------------------------------------------------------------------------
//  Враги. Запись о враге лёгкая; модель создаётся, когда герой рядом, и убирается, когда он далеко.
// ---------------------------------------------------------------------------
const barBg = new THREE.SpriteMaterial({ color: 0x140c0c, depthTest: false });
const barFg = new THREE.SpriteMaterial({ color: 0xd04a3c, depthTest: false });
const hitGeo = new THREE.CylinderGeometry(1, 1, 1, 8), hitMat = new THREE.MeshBasicMaterial({ visible: false });

function makeEnemy(type, level, x, z, zone, extra = {}) {
  const tpl = ENEMY_TYPES[type] ?? BOSSES[type];
  const e = { type, tpl, level, st: enemyStats(type, level), zone, spawn: { x, z }, pos: new THREE.Vector3(x, 0, z), ry: rand(0, 6),
    state: 'idle', cd: rand(0, 1), windT: 0, wanderT: rand(1, 6), wander: null, stun: 0, deadT: 0, actor: null,
    skillT: 3, cycleI: 0, castT: 0, dir: new THREE.Vector3(0, 0, 1), vulnerable: false, ...extra };
  e.hp = e.st.hp;
  G.enemies.push(e);
  return e;
}
for (const p of packs) for (let i = 0; i < p.count; i++) makeEnemy(p.type, p.level, p.x + rand(-5, 5), p.z + rand(-5, 5), p.zone);
for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283, d = 11 + (i % 3) * 4; makeEnemy(['strongman', 'circuswolf', 'knifer', 'circuswolf'][i % 4], 4, CIRCUS.x + Math.cos(a) * d, CIRCUS.z + Math.sin(a) * d, 's1'); }
for (const [type, b] of Object.entries(BOSSES)) {
  const l = LAIRS[b.lair], e = makeEnemy(type, b.level, l.x, l.z, zoneAt(l.x, l.z), { boss: true });
  if ((G.bossNext[type] || 0) > Date.now()) { e.state = 'dead'; e.deadT = 99; e.hp = 0; }
}

function activate(e) {
  const actor = new Actor(e.tpl.model), tpl = e.tpl;
  actor.root.position.copy(e.pos);
  actor.root.rotation.y = e.ry;
  const hit = new THREE.Mesh(hitGeo, hitMat);
  hit.scale.set(tpl.radius * 1.3, tpl.height, tpl.radius * 1.3);
  hit.position.y = tpl.height / 2;
  hit.userData.enemy = e;
  actor.root.add(hit);
  hitboxes.push(hit);
  const bar = new THREE.Group(), bg = new THREE.Sprite(barBg), fg = new THREE.Sprite(barFg);
  bg.scale.set(1.9, 0.2, 1); fg.scale.set(1.8, 0.12, 1);
  bg.renderOrder = 10; fg.renderOrder = 11;
  bar.add(bg, fg);
  bar.position.y = tpl.height + 0.6;
  bar.visible = false;
  actor.root.add(bar);
  Object.assign(e, { actor, hit, bar, barFg: fg });
  if (e.state === 'dead') actor.root.visible = false;
  scene.add(actor.root);
}
function deactivate(e) {
  hitboxes.splice(hitboxes.indexOf(e.hit), 1);
  scene.remove(e.actor.root);
  if (!e.actor.mixer) e.actor.root.traverse((c) => { if (c.isMesh && c.geometry !== hitGeo) c.geometry.dispose(); });
  for (const m of e.actor.mats) m.dispose();
  e.actor = null; e.hit = null; e.bar = null;
  if (e.state !== 'dead') { e.state = 'idle'; e.pos.set(e.spawn.x, 0, e.spawn.z); e.hp = e.st.hp; }
}

function reviveEnemy(e) {
  e.hp = e.st.hp; e.state = 'idle'; e.stun = 0; e.skillT = 3; e.cycleI = 0; e.vulnerable = false;
  e.pos.set(e.spawn.x, 0, e.spawn.z);
  if (e.actor) { e.actor.revive(); e.actor.root.position.copy(e.pos); }
  if (e.boss) ui.log(`<b>${e.tpl.name}</b> снова в логове.`);
}

function damageEnemy(e, mult, opts = {}) {
  if (e.state === 'dead' || !e.actor || inSafe(P.pos) || inCity(e.pos)) return;
  const s = P.stats, crit = Math.random() < s.crit;
  let dmg = s.atk * mult * rand(0.9, 1.1) * (crit ? 2 : 1) * 100 / (100 + e.st.def);
  if (e.vulnerable) dmg *= VULNERABLE_MULT;
  dmg = Math.max(1, Math.round(dmg));
  e.hp -= dmg;
  e.actor.flash();
  vfx.sparks(e.pos, e.tpl.height * 0.55, crit);
  vfx.ring(e.pos, crit ? 0xffe08a : 0xffffff, 0.3, crit ? 3.4 : 1.9, 0.2);
  if (crit) { vfx.kick(0.22); vfx.flashAt(e.pos, 0xffd27a, 26); vfx.burst(e.pos, { n: 10, y: e.tpl.height * 0.55, color: [2.6, 2.0, 0.8], speed: 7, up: 4, life: 0.35, size: 0.3, grav: 9 }); }
  sfx.play(crit ? 'crit' : 'hit');
  floatAt(e.pos, e.tpl.height + 0.4, crit ? `${dmg}!` : `${dmg}`, crit ? 'crit' : 'dmg');
  if (opts.stun && !e.boss) e.stun = Math.max(e.stun, opts.stun);
  if (e.state === 'idle' || e.state === 'return') e.state = 'chase';
  P.combatT = 5; P.resting = null;
  if (!P.target || P.target.state === 'dead') P.target = e;
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  const st = e.st;
  e.hp = 0; e.state = 'dead'; e.deadT = 0; e.vulnerable = false;
  e.actor.setState('death');
  vfx.burst(e.pos, { n: e.boss ? 90 : 16, y: 1, color: [1.4, 1.3, 1.1], speed: e.boss ? 9 : 4, up: 5, life: 0.9, size: 0.4, grav: 7, radius: e.tpl.radius });
  e.bar.visible = false;
  for (const t of G.telegraphs) if (t.owner === e) t.cancel = true;
  if (P.target === e) P.target = null;
  if (P.attackTarget === e) P.attackTarget = null;
  // добыча
  spawnDrop('coins', e.pos, Math.round(rand(st.coins[0], st.coins[1])));
  if (e.tpl.trophy && Math.random() < MATS[e.tpl.trophy].chance) spawnDrop('mat', e.pos, { id: e.tpl.trophy, n: 1 });
  if (!e.tpl.noRespawn && Math.random() < MATS.shard.chance) spawnDrop('mat', e.pos, { id: 'shard', n: 1 });
  if (!e.boss && !e.tpl.noRespawn && Math.random() < 0.1) spawnDrop('potion', e.pos, Math.random() < 0.7 ? 'hp' : 'mp');
  if (!e.boss && !e.tpl.noRespawn && Math.random() < CONFIG.gearDrop) { const g = rollGear(e.level, cls.id); if (g) spawnDrop('item', e.pos, makeItem(g.id, g.q)); }
  vfx.ring(e.pos, 0xfff2c8, 0.4, e.tpl.radius * 3.4 + 1.5, 0.35); vfx.pillar(e.pos, e.tpl.radius * 0.8, 5, 0xfff2c8, 0.3); vfx.flashAt(e.pos, 0xffe6a8, 18);      // смерть: вспышка и кольцо
  const low = e.level <= P.level - 4;
  gainXp(Math.round(st.xp * (low ? CONFIG.lowLevelXp : 1)), Math.round(st.sp * (low ? CONFIG.lowLevelXp : 1)));
  if (e.boss) {
    const b = e.tpl;
    vfx.pillar(e.pos, 3, 22, 0xff5a3a, 1.4); vfx.ring(e.pos, 0xff6a3a, 2, 18, 0.9); vfx.kick(0.9);
    sfx.play('bossdown');
    for (const [id, n] of Object.entries(b.loot.mats)) spawnDrop('mat', e.pos, { id, n });
    if (!P.bossKills[e.type]) spawnDrop('item', e.pos, makeItem(b.loot.item));           // именная вещь выдаётся один раз
    P.bossKills[e.type] = (P.bossKills[e.type] || 0) + 1;
    G.bossNext[e.type] = Date.now() + b.respawn * 1000;                                  // личный таймер, переживает выход из игры
    clearBossMess(e);
    ui.banner(`${b.name} повержен`);
    ui.log(`<b>${b.name} повержен.</b> Вернётся через ${Math.round(b.respawn / 60)} мин.`);
    questProgress((g) => g.boss === e.type);
  } else if (!e.tpl.noRespawn) {
    questProgress((g) => (g.zone && g.zone === e.zone) || (g.minLevel && e.level >= g.minLevel));
  }
  save();
}

function gainXp(xp, sp) {
  if (sp) P.sp += sp;
  if (xp) floatAt(P.pos, 3.4, `+${xp} опыта`, 'xp');
  if (P.level >= MAX_LEVEL) { P.xp = Math.min(P.xp + xp, xpToNext(MAX_LEVEL)); return; }
  P.xp += xp;
  while (P.level < MAX_LEVEL && P.xp >= xpToNext(P.level)) {
    P.xp -= xpToNext(P.level);
    P.level++;
    recalc();
    P.hp = P.stats.maxHp; P.mp = P.stats.maxMp;
    vfx.pillar(P.pos, 1.8, 16, 0xffd27a, 1.1); vfx.ring(P.pos, 0xffd27a, 0.5, 8, 0.8);
    vfx.burst(P.pos, { n: 40, y: 0.2, color: [2.4, 1.8, 0.7], speed: 5, up: 8, life: 1.1, size: 0.35, grav: 3, radius: 1.2 });
    sfx.play('level');
    ui.banner(`Уровень ${P.level}`);
    ui.log(`<span class="good">Новый уровень: ${P.level}.</span>${P.level === MAX_LEVEL ? ' Наставник готов дать испытание профессии.' : ' Загляни к наставнику: возможно, есть новые умения.'}`);
    ui.refresh();
  }
}

function faceE(e, dx, dz) { e.ry = Math.atan2(dx, dz); e.actor.root.rotation.y = e.ry; }
function moveToward(e, target, speed, dt) {
  const dx = target.x - e.pos.x, dz = target.z - e.pos.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return false;
  const step = Math.min(speed * dt, d);
  e.pos.x += (dx / d) * step; e.pos.z += (dz / d) * step;
  faceE(e, dx, dz);
  e.actor.setState('run');
  return true;
}

// ----- приёмы боссов -------------------------------------------------------------
function blast(shape, pos, dir, power, color = [2.6, 0.8, 0.25]) {
  const reach = shape.radius ?? shape.range ?? shape.length, n = Math.round(reach * 3), pt = { x: 0, z: 0 };
  for (let i = 0, made = 0; i < n * 6 && made < n; i++) {
    pt.x = pos.x + rand(-reach, reach); pt.z = pos.z + rand(-reach, reach);
    if (!inShape(shape, pos, dir, pt)) continue;
    made++;
    vfx.burst(pt, { n: 5, y: 0.2, color, speed: 2, up: 7, life: 0.7, size: 0.7, grav: 6, radius: 0.5 });
  }
  vfx.flashAt(pos, 0xff6a3a, 60);
  vfx.kick(power);
  sfx.play('boom');
}
function clearBossMess(e) {
  for (const w of G.webs) if (w.owner === e) w.life = 0;
  for (const p of G.pools) if (p.owner === e) p.life = 0;
  for (const m of G.enemies) if (m.owner === e && m.state !== 'dead') { m.hp = 0; m.state = 'dead'; m.deadT = 0; m.actor?.setState('death'); if (m.bar) m.bar.visible = false; }
}
function addWeb(e, x, z, a, len, life) {
  const dir = { x: Math.cos(a), z: Math.sin(a) }, from = { x: x - dir.x * len / 2, z: z - dir.z * len / 2 };
  telegraph({ shape: 'rect', length: len, width: 2.2 }, from, dir, BOSS_MOVES.webs.time, 0xf2f2e8, () => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 4.4), new THREE.MeshBasicMaterial({ map: world.webTex, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    m.material.map = world.webTex.clone(); m.material.map.wrapS = THREE.RepeatWrapping; m.material.map.repeat.set(len / 4.4, 1); m.material.map.needsUpdate = true;
    m.position.set(x, 2.2, z); m.rotation.y = -a; m.renderOrder = 8;
    scene.add(m);
    const obs = [];
    for (let t = -len / 2 + 1; t <= len / 2 - 1; t += 1.8) obs.push(world.obst.add(x + dir.x * t, z + dir.z * t, 1.1));
    world.obst.push(P.pos, 0.6);
    G.webs.push({ owner: e, mesh: m, obs, life });
    sfx.play('web');
  }, e);
}
function startMove(e, id) {
  const tpl = e.tpl, mv = BOSS_MOVES[id];
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
  e.dir.set(dx / d, 0, dz / d);
  faceE(e, dx, dz);
  e.actor.setState('idle');
  const hurt = (shape, pos, dir, mult) => { if (inShape(shape, pos, dir, P.pos, 0.4)) damagePlayer(e.st.atk * mult); };
  e.skillT = (mv.cast ?? mv.time ?? 1) + tpl.gap;
  if (mv.kind === 'rest') {
    e.state = 'rest'; e.castT = mv.time; e.vulnerable = true;
    floatAt(e.pos, tpl.height + 1.2, mv.text, 'heal');
    e.skillT = mv.time + 0.4;
    return;
  }
  e.state = 'cast'; e.castT = mv.cast ?? mv.time;
  sfx.play('roar');
  if (mv.kind === 'cone') {
    const shape = { shape: 'cone', range: mv.range, angle: mv.angle };
    e.actor.attack(mv.time);
    telegraph(shape, e.pos, e.dir, mv.time, 0xff4a36, (t) => { flashShape(shape, t.pos, t.dir, 0xff7a4a); blast(shape, t.pos, t.dir, 0.6); hurt(shape, t.pos, t.dir, mv.mult); }, e);
  } else if (mv.kind === 'circles') {
    const shape = { shape: 'circle', radius: mv.radius };
    e.actor.attack(mv.cast);
    for (let i = 0; i < mv.count; i++) G.timers.push({ t: i * mv.gap, fn() {
      if (e.state === 'dead' || P.dead) return;
      const at = { x: P.pos.x + rand(-1.5, 1.5), z: P.pos.z + rand(-1.5, 1.5) };
      telegraph(shape, at, null, mv.time, mv.pool ? 0x8cff4a : 0xff4a36, (t) => {
        blast(shape, t.pos, null, 0.35, mv.pool ? [0.8, 2.6, 0.4] : undefined);
        hurt(shape, t.pos, null, mv.mult);
        if (mv.pool) {
          const g = shapeGroup(shape, 0x6ad82a, 0.4);
          placeShape(g, t.pos, null, 0.08);
          scene.add(g);
          G.pools.push({ owner: e, x: t.pos.x, z: t.pos.z, r: mv.radius, life: mv.pool.life, dps: e.st.atk * mv.pool.dps, obj: g });
        }
      }, e);
    } });
  } else if (mv.kind === 'leap') {
    const shape = { shape: 'circle', radius: mv.radius }, to = { x: P.pos.x, z: P.pos.z };
    e.leap = { fx: e.pos.x, fz: e.pos.z, tx: to.x, tz: to.z, t: 0, start: mv.time - mv.air, air: mv.air };
    e.castT = mv.time + 0.05;
    telegraph(shape, to, null, mv.time, 0xff4a36, (t) => {
      e.pos.set(to.x, 0, to.z); e.actor.root.position.y = 0; e.leap = null;
      flashShape(shape, t.pos, null, 0xff7a4a); blast(shape, t.pos, null, 0.7); vfx.ring(t.pos, 0xff7a3a, 1, mv.radius * 1.3, 0.4);
      hurt(shape, t.pos, null, mv.mult);
    }, e);
  } else if (mv.kind === 'summon') {
    e.actor.attack(mv.cast);
    const alive = G.enemies.filter((m) => m.owner === e && m.state !== 'dead').length;
    ui.banner('Гремлин созывает подмогу');
    for (let i = 0; i < mv.count && alive + i < mv.max; i++) {
      const a = rand(0, 6), m = makeEnemy(mv.type, 4, e.pos.x + Math.cos(a) * 6, e.pos.z + Math.sin(a) * 6, e.zone, { owner: e, state: 'chase' });
      activate(m);
      vfx.burst(m.pos, { n: 14, y: 0.3, color: [1.2, 2, 0.5], speed: 3, up: 4, life: 0.5, size: 0.4 });
    }
  } else if (mv.kind === 'webs') {
    e.actor.attack(mv.cast);
    ui.banner('Паук плетёт сети');
    const near = [...world.passages].sort((a, b) => dist2(a, P.pos) - dist2(b, P.pos)).slice(0, 2);
    for (const p of near) addWeb(e, p.x, p.z, p.a + Math.PI / 2, 12, mv.life);
    const mx = (e.pos.x + P.pos.x) / 2, mz = (e.pos.z + P.pos.z) / 2;
    addWeb(e, mx, mz, Math.atan2(e.dir.z, e.dir.x) + Math.PI / 2, 14, mv.life);
  } else if (mv.kind === 'quake') {
    const shape = { shape: 'circle', radius: mv.radius };
    e.actor.attack(mv.time);
    telegraph(shape, e.pos, null, mv.time, 0xff4a36, (t) => {
      flashShape(shape, t.pos, null, 0xff7a4a); blast(shape, t.pos, null, 0.9); vfx.crack(t.pos, mv.radius, 0xff6a2a, 1.4);
      hurt(shape, t.pos, null, mv.mult);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a3a).multiplyScalar(2.2), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(t.pos.x, 0.14, t.pos.z); ring.renderOrder = 11;
      scene.add(ring);
      G.waves.push({ x: t.pos.x, z: t.pos.z, r: mv.radius, speed: mv.wave.speed, reach: mv.wave.reach, dmg: e.st.atk * mv.wave.mult, hit: false, obj: ring });
    }, e);
  }
}

function updateEnemy(e, dt) {
  const tpl = e.tpl;
  if (e.state === 'dead') {
    e.deadT += dt;
    if (e.actor) { if (e.deadT > 2.4) e.actor.root.visible = false; else e.actor.update(dt); }
    if (e.boss) { if ((G.bossNext[e.type] || 0) <= Date.now() && e.deadT > 3) reviveEnemy(e); }
    else if (tpl.noRespawn) { if (e.deadT > 3) { if (e.actor) deactivate(e); G.enemies.splice(G.enemies.indexOf(e), 1); } }
    else if (e.deadT > 30 + e.level * 2) reviveEnemy(e);
    return;
  }
  if (!e.actor) return;
  e.bar.visible = !e.boss && (e.hp < e.st.hp || P.target === e);
  if (e.bar.visible) {
    const r = Math.max(e.hp / e.st.hp, 0.001);
    e.barFg.scale.x = 1.8 * r;
    e.barFg.center.x = 1 / (2 * r);
  }
  const sync = () => { if (!e.leap && e.state !== 'idle') world.obst.push(e.pos, e.tpl.radius * 0.7); e.actor.root.position.x = e.pos.x; e.actor.root.position.z = e.pos.z; e.actor.update(dt); };
  if (e.stun > 0) { e.stun -= dt; e.actor.setState('idle'); sync(); return; }
  e.cd -= dt;
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, d = Math.hypot(dx, dz);
  const playerSafe = P.dead || inSafe(P.pos);
  const leash = tpl.leash ?? 34;

  switch (e.state) {
    case 'idle':
      e.wanderT -= dt;
      if (e.wanderT <= 0 && !e.boss) { e.wanderT = rand(3, 8); e.wander = { x: e.spawn.x + rand(-5, 5), z: e.spawn.z + rand(-5, 5) }; }
      if (!e.wander || !moveToward(e, e.wander, tpl.speed * 0.3, dt)) { e.wander = null; e.actor.setState('idle'); }
      if (!playerSafe && d < tpl.aggro && e.level > P.level - 6) {
        e.state = 'chase';
        if (e.boss) { ui.banner(tpl.name); P.target = e; sfx.play('roar'); }
      }
      break;
    case 'return':
      e.hp = Math.min(e.st.hp, e.hp + e.st.hp * 0.25 * dt);
      if (!moveToward(e, e.spawn, tpl.speed * 1.4, dt)) e.state = 'idle';
      break;
    case 'chase':
      // мирная зона: погоня обрывается у ворот и у лагеря
      if (playerSafe || dist2(e.pos, e.spawn) > leash || Math.hypot(e.pos.x - city.x, e.pos.z - city.z) < city.r + 3) {
        e.state = 'return';
        if (e.boss) { e.cycleI = 0; e.skillT = 3; e.vulnerable = false; clearBossMess(e); }
        break;
      }
      if (e.boss) {
        e.skillT -= dt;
        if (e.skillT <= 0) { startMove(e, tpl.cycle[e.cycleI++ % tpl.cycle.length]); break; }
      }
      if (d > tpl.range + (tpl.ranged ? 0 : P_RADIUS)) moveToward(e, P.pos, tpl.speed, dt);
      else {
        faceE(e, dx, dz);
        e.actor.setState('idle');
        if (e.cd <= 0) { e.state = 'windup'; e.windT = tpl.windup; e.actor.attack(tpl.windup); }
      }
      break;
    case 'windup':
      e.windT -= dt;
      if (e.windT <= 0) {
        e.state = 'chase'; e.cd = tpl.attackInterval;
        if (tpl.ranged) spawnProjectile(e, dx / (d || 1), dz / (d || 1));
        else if (d <= tpl.range + P_RADIUS + 1.3) damagePlayer(e.st.atk);
      }
      break;
    case 'cast':
      e.castT -= dt;
      if (e.leap) {
        const l = e.leap; l.t += dt;
        if (l.t > l.start) {
          const k = Math.min((l.t - l.start) / l.air, 1);
          e.pos.x = l.fx + (l.tx - l.fx) * k; e.pos.z = l.fz + (l.tz - l.fz) * k;
          e.actor.root.position.y = Math.sin(k * Math.PI) * 7;
        } else e.actor.root.position.y = -Math.sin((l.t / l.start) * Math.PI) * 0.25;
      }
      if (e.castT <= 0) { e.state = 'chase'; e.actor.root.position.y = 0; }
      break;
    case 'rest':
      e.castT -= dt;
      e.actor.setState('idle');
      if (e.castT <= 0) { e.state = 'chase'; e.vulnerable = false; }
      break;
  }
  sync();
}
const P_RADIUS = 0.6;

const PROJ = { orb: 0x4fe0ff, venom: 0x7dff4a, stone: 0x8a8880, arrow: 0x4a3524 };
function spawnProjectile(e, dx, dz) {
  const kind = e.tpl.projectile, solid = kind === 'arrow' || kind === 'stone';
  let m;
  if (kind === 'arrow') m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 5), new THREE.MeshStandardMaterial({ color: PROJ.arrow }));
  else if (kind === 'stone') m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), new THREE.MeshStandardMaterial({ color: PROJ.stone }));
  else m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(PROJ[kind]).multiplyScalar(3) }));
  m.position.set(e.pos.x + dx, 1.5, e.pos.z + dz);
  if (kind === 'arrow') { m.lookAt(m.position.x + dx, 1.5, m.position.z + dz); m.rotateX(Math.PI / 2); }
  scene.add(m);
  const c = new THREE.Color(PROJ[kind]);
  G.projectiles.push({ obj: m, dx, dz, solid, color: [c.r * 2.4, c.g * 2.4, c.b * 2.4], speed: e.tpl.projectileSpeed, dmg: e.st.atk, life: 14 / e.tpl.projectileSpeed + 0.4, poison: kind === 'venom' });
  sfx.play(solid ? 'shoot' : 'cast');
}

// ---------------------------------------------------------------------------
//  Добыча
// ---------------------------------------------------------------------------
function spawnDrop(kind, pos, payload) {
  const color = kind === 'coins' ? 0xe8c25a : kind === 'potion' ? (payload === 'hp' ? 0xd0453a : 0x3a7aff) : kind === 'item' ? 0xff9d42 : 0x9ad0c0;
  const g = new THREE.Group();
  const geo = kind === 'coins' ? new THREE.CylinderGeometry(0.26, 0.26, 0.08, 10) : new THREE.OctahedronGeometry(kind === 'item' ? 0.4 : 0.28);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: kind === 'item' ? 2.6 : 1.4 }));
  m.position.y = 0.6;
  g.add(m);
  if (kind === 'item') {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 7, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.position.y = 3.5;
    g.add(beam);
  }
  g.position.set(pos.x + rand(-1.4, 1.4), 0, pos.z + rand(-1.4, 1.4));
  scene.add(g);
  G.drops.push({ kind, payload, obj: g, spin: m, t: 0 });
}
function pickUp(d) {
  if (d.kind === 'coins') { P.coins += d.payload; floatAt(P.pos, 2.8, `+${d.payload} монет`, 'gold'); sfx.play('coin'); }
  else if (d.kind === 'potion') { if (d.payload === 'hp') P.hpPotions++; else P.mpPotions++; ui.log(`Подобрано: зелье ${d.payload === 'hp' ? 'здоровья' : 'маны'}`); sfx.play('pick'); }
  else if (d.kind === 'mat') { addMat(d.payload.id, d.payload.n); ui.log(`Трофей: ${MATS[d.payload.id].name}${d.payload.n > 1 ? ` ×${d.payload.n}` : ''}`); sfx.play('pick'); }
  else {
    if (P.bag.length >= CONFIG.bagSize) {
      if (!d.warned) { d.warned = true; ui.log('<span class="bad">Сумка полна.</span> Продай лишнее кузнецу.'); }
      return false;
    }
    P.bag.push(d.payload);
    ui.log(`Добыча босса: <span style="color:#ff9d42">${d.payload.name}</span>`);
    sfx.play('quest');
  }
  ui.refresh();
  return true;
}

// ---------------------------------------------------------------------------
//  Герой: урон, смерть, навыки
// ---------------------------------------------------------------------------
function damagePlayer(amount, quiet = false) {
  if (P.dead || inSafe(P.pos)) return;
  if (P.invuln > 0) { if (!quiet) floatAt(P.pos, 2.8, 'Уклонение', 'xp'); return; }
  const dmg = Math.max(1, Math.round(amount * rand(0.9, 1.1) * 100 / (100 + P.stats.def)));
  P.hp -= dmg;
  P.combatT = 5; P.resting = null;
  floatAt(P.pos, 2.8, `-${dmg}`, 'hurt');
  if (!quiet) {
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
  for (const e of G.enemies) if (e.actor && e.state !== 'dead' && inShape(shape, pos, d, e.pos, e.tpl.radius)) damageEnemy(e, mult, opts);
};

function castSkill(id) {
  const s = SKILLS[id];
  if (!P.skills.includes(id)) { ui.log(`Умение «${s.name}» ещё не изучено. Наставник в городе обучает за SP.`); return; }
  if (busy() || (P.cds[id] || 0) > 0) return;
  if (inCity(P.pos)) { floatAt(P.pos, 2.8, 'Мирная зона', 'xp'); return; }
  if (P.mp < s.mp) { floatAt(P.pos, 2.8, 'Мало маны', 'xp'); return; }
  const dir = aimDir().clone();
  P.mp -= s.mp;
  P.cds[id] = s.cd;
  P.hasMove = false; P.resting = null; P.interact = null;
  if (s.type === 'cone') {
    const shape = { shape: 'cone', range: s.range, angle: s.angle }, at = { x: P.pos.x, z: P.pos.z };
    P.lock = 0.3;
    P.actor.attack(0.14);
    sfx.play('swing');
    G.timers.push({ t: 0.14, fn() {                           // звук, эффект и урон приходят в момент удара
      vfx.slash(at, dir, s.range, s.angle, s.color ?? 0xffa53a, 0.32); vfx.slash(at, dir, s.range * 0.8, s.angle * 0.8, 0xfff0c0, 0.24, 1.5);
      vfx.kick(0.15);
      hitAll(shape, at, dir, s.mult, { stun: s.stun });
    } });
  } else if (s.type === 'charge') {
    const shape = { shape: 'rect', length: s.length, width: s.width };
    P.actor.attack(0.12, 'dodge');
    sfx.play('dash');
    vfx.streak(P.pos, dir, s.length, s.width, s.color ?? 0xffb347, 0.45); vfx.streak(P.pos, dir, s.length, s.width * 0.4, 0xfff4d0, 0.3);
    for (let i = 1; i <= 6; i++) vfx.burst({ x: P.pos.x + dir.x * s.length * i / 6, z: P.pos.z + dir.z * s.length * i / 6 }, { n: 6, y: 0.1, color: [1.6, 1.1, 0.5], speed: 3, up: 3, life: 0.5, size: 0.4 });
    vfx.kick(0.3);
    hitAll(shape, P.pos, dir, s.mult);
    P.dashDir.copy(dir); P.dashT = 0.2; P.dashSpeed = (s.length - 1.5) / 0.2; P.invuln = Math.max(P.invuln, 0.25);
  } else if (s.type === 'spin') {
    P.channel = { skill: s, left: s.hits, t: 0 };
    P.actor.attack(s.hits * s.interval * 0.45, 'spin');
  } else if (s.type === 'ground') {
    const shape = { shape: 'circle', radius: s.radius };
    const dx = G.cursor.x - P.pos.x, dz = G.cursor.z - P.pos.z, d = Math.hypot(dx, dz);
    const k = d > s.castRange ? s.castRange / d : 1, at = { x: P.pos.x + dx * k, z: P.pos.z + dz * k };
    P.lock = 0.45;
    P.actor.attack(s.delay * 0.7, 'smash');
    sfx.play('swing');
    telegraph(shape, at, null, s.delay, s.color ?? 0xffc45a, (t) => {
      vfx.crack(t.pos, s.radius, s.color ?? 0xff8a2a); vfx.ring(t.pos, s.color ?? 0xffc45a, s.radius * 0.3, s.radius * 1.3, 0.45); vfx.pillar(t.pos, s.radius * 0.7, 12, s.color ?? 0xffb040, 0.45);
      vfx.burst(t.pos, { n: 70, y: 0.2, color: [2.6, 1.3, 0.4], speed: 9, up: 11, life: 0.9, size: 0.5, grav: 18, radius: s.radius * 0.6 });
      vfx.flashAt(t.pos, 0xffa040, 120); vfx.kick(0.8); sfx.play('boom');
      hitAll(shape, t.pos, null, s.mult, { stun: s.stun });
    });
  } else if (s.type === 'buff') {
    P.rageT = s.time; P.buffSkill = id;
    if (s.heal) { const v = Math.round(P.stats.maxHp * s.heal); P.hp = Math.min(P.stats.maxHp, P.hp + v); floatAt(P.pos, 2.8, `+${v}`, 'heal'); }
    recalc();
    vfx.pillar(P.pos, 1.6, 12, s.color ?? 0xff4a2a, 0.8); vfx.ring(P.pos, s.color ?? 0xff4a2a, 0.5, 6, 0.6);
    sfx.play('roar');
    ui.banner(s.name);
  }
}

function dash() {
  if (busy() || P.dashCd > 0) return;
  const dir = aimDir(), c = CONFIG.dash;
  P.dashDir.copy(dir); P.dashT = c.time; P.dashSpeed = c.distance / c.time;
  P.invuln = Math.max(P.invuln, c.time + 0.14);
  P.dashCd = c.cd;
  P.hasMove = false; P.resting = null; P.interact = null; P.pending = null;
  P.actor.attack(c.time * 0.5, 'dodge');
  sfx.play('dash');
  vfx.streak(P.pos, dir, c.distance, 1.6, 0x8fd0ff, 0.35);
  vfx.burst(P.pos, { n: 12, y: 0.2, color: [0.8, 1.4, 2.4], speed: 3, up: 2, life: 0.4, size: 0.35 });
}

function usePotion(kind = 'hp') {
  const c = CONFIG.potion[kind], hp = kind === 'hp';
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
  const step = Math.min(P.stats.speed * dt, d);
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
  P.lock = Math.max(0, P.lock - dt);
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
  P.mp = Math.min(s.maxMp, P.mp + 2.5 * dt);
  if (P.resting) {
    const f = fireById(P.resting);
    if (dist2(P.pos, f) > CONFIG.rest.radius || P.combatT > 0) { P.resting = null; ui.log('Отдых прерван.'); }
    else {
      P.hp = Math.min(s.maxHp, P.hp + s.maxHp * CONFIG.rest.rate * dt); P.mp = Math.min(s.maxMp, P.mp + s.maxMp * CONFIG.rest.rate * dt);
      if (Math.random() < 0.25) vfx.emit(P.pos.x + rand(-0.6, 0.6), 0.2, P.pos.z + rand(-0.6, 0.6), 0, 1.6, 0, 0.9, 0.25, 0.6, 2.2, 0.8);
      if (P.hp >= s.maxHp && P.mp >= s.maxMp) { P.resting = null; ui.log('Вы полностью отдохнули.'); }
    }
  } else if (P.combatT <= 0) P.hp = Math.min(s.maxHp, P.hp + s.maxHp * 0.006 * dt);

  if (P.channel) {
    const c = P.channel, sk = c.skill;
    if (!P.actor.mixer) P.actor.spin += dt * 24;
    c.t -= dt;
    if (c.t <= 0) {
      c.t = sk.interval; c.left--;
      const shape = { shape: 'circle', radius: sk.radius };
      vfx.slash(P.pos, null, sk.radius, Math.PI * 2, 0xffb347, 0.3, 1.2, 1); vfx.slash(P.pos, null, sk.radius * 0.7, Math.PI * 2, 0xfff0c0, 0.3, 1.7, 1);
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
      if (t.state !== 'dead' && dist2(P.pos, t.pos) <= s.range + t.tpl.radius + 1.2) {
        { const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1; aim.set(dx / d, 0, dz / d);
          if (cls.ranged) vfx.streak(P.pos, aim, d, 0.35, cls.ranged, 0.22); else vfx.slash(P.pos, aim, s.range + 1, 1.5, 0xfff0d0, 0.16); }      // след обычного удара
        damageEnemy(t, 1);
      }
    }
  }

  let moving = false;
  if (P.dashT > 0) {
    P.dashT -= dt;
    P.pos.x += P.dashDir.x * P.dashSpeed * dt; P.pos.z += P.dashDir.z * P.dashSpeed * dt;
    moving = true;
  } else if (P.lock <= 0) {
    if (P.path) {                                            // автопроход по точкам (проверочный замер пути)
      if (dist2(P.pos, P.path[0]) < 0.6) P.path.shift();
      if (!P.path.length) P.path = null; else { P.move.set(P.path[0].x, 0, P.path[0].z); P.hasMove = true; }
    }
    if (held && !P.attackTarget && !P.interact) { P.move.copy(G.cursor); P.hasMove = true; }
    const t = P.attackTarget, it = P.interact;
    if (t) {
      const d = dist2(P.pos, t.pos), reach = s.range + t.tpl.radius;
      if (t.state === 'dead' || !t.actor) P.attackTarget = null;
      else if (d > reach) moving = stepPlayer(t.pos, dt);
      else {
        if (!P.channel) P.actor.root.rotation.y = Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z);
        if (P.atkTimer <= 0 && !P.pending) {
          if (inCity(P.pos)) { P.attackTarget = null; floatAt(P.pos, 2.8, 'Мирная зона', 'xp'); }
          else { P.atkTimer = s.attackInterval; P.actor.attack(s.hitDelay); sfx.play('swing'); P.pending = { t: s.hitDelay, target: t }; }
        }
      }
    } else if (it) {
      if (dist2(P.pos, it) > it.reach) moving = stepPlayer(it, dt);
      else { P.interact = null; P.hasMove = false; P.actor.root.rotation.y = Math.atan2(it.x - P.pos.x, it.z - P.pos.z); if (it.kind === 'node') startGather(it); else { ui.openDialog(it); sfx.play('click'); storyTalk(it); } }
    } else if (P.hasMove) {
      if (dist2(P.pos, P.move) < 0.25) P.hasMove = false;
      else moving = stepPlayer(P.move, dt);
    }
  }
  if (moving && P.resting) { /* уход от огня прервёт отдых по расстоянию */ }

  world.obst.push(P.pos, P_RADIUS);
  const lim = islandR(Math.atan2(P.pos.z, P.pos.x)) - 4, r = Math.hypot(P.pos.x, P.pos.z);
  if (r > lim) { P.pos.x *= lim / r; P.pos.z *= lim / r; }

  P.actor.setState(moving ? 'run' : 'idle');
  P.actor.update(dt);
}

// ---------------------------------------------------------------------------
//  Жители, костры, доска поручений
// ---------------------------------------------------------------------------
function label(text, sub) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.textAlign = 'center'; x.lineJoin = 'round';
  x.font = '600 44px Georgia, serif'; x.lineWidth = 8; x.strokeStyle = 'rgba(0,0,0,0.85)'; x.strokeText(text, 256, 50); x.fillStyle = '#ffe6a8'; x.fillText(text, 256, 50);
  x.font = '500 32px Georgia, serif'; x.lineWidth = 7; x.strokeText(sub, 256, 100); x.fillStyle = '#e8e2d2'; x.fillText(sub, 256, 100);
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
const npcs = [];
for (const def of NPCS) {
  const ox = def.at === 'camp' ? CAMP.x : city.x, oz = def.at === 'camp' ? CAMP.z : city.z;
  const actor = new Actor(def.model), n = { kind: 'npc', def, actor, x: ox + def.x, z: oz + def.z, reach: 3.4 };
  actor.root.position.set(n.x, 0, n.z); actor.root.rotation.y = def.ry;
  const l = label(def.name, def.title); l.position.y = 3.6; actor.root.add(l);
  scene.add(actor.root);
  world.obst.add(n.x, n.z, 0.9);
  clickable(n, n.x, n.z, 1.3, 3);
  npcs.push(n);
}
// Прохожие: гуляют по улицам между случайными точками, с ними нельзя говорить
const STREET = [[0, 30], [0, -30], [30, 0], [-30, 0], [0, 48], [0, -48], [48, 0], [-48, 0], [12, 10], [-11, -12], [10, -13], [-12, 9], [22, -20], [-24, 20], [36, 12], [-36, -12]];
const walkers = ['walker_a', 'walker_b', 'walker_c', 'walker_a', 'walker_b', 'walker_c'].map((key, i) => {
  const actor = new Actor(key), p = STREET[(i * 3) % STREET.length];
  actor.root.position.set(city.x + p[0], 0, city.z + p[1]);
  actor.root.scale.setScalar(0.92 + (i % 3) * 0.05);
  scene.add(actor.root);
  return { actor, pos: actor.root.position, to: null, wait: i * 1.3 };
});
// ----- Стартовая цепочка: кто есть кто, текущий шаг, указатель пути -----
const storyNpc = {};
{ const s = npcs.find((n) => n.def.id === 'sentinel'); if (s) storyNpc.sentinel = s; }
const nearestIdx = (list, p) => list.reduce((b, q, i) => (dist2(q, p) < dist2(list[b], p) ? i : b), 0);
const haltI = nearestIdx(CAMPSITES, CAMP), steadI = nearestIdx(STEADS, { x: (CAMPSITES[haltI].x + CIRCUS.x) / 2, z: (CAMPSITES[haltI].z + CIRCUS.z) / 2 });
const STORY_KEYS = { [`halt${haltI}`]: 'halt', [`stead${steadI}`]: 'stead' };
const storyStep = () => STORY.find((id) => P.quests[id]?.s !== 'done') ?? null;
function storyTalk(it) {                                    // задание «поговорить» засчитывается самим разговором
  if (it.kind !== 'npc') return;
  const id = storyStep(), q = id && QUESTS[id], st = id && P.quests[id];
  if (q && st?.s === 'active' && q.goal.talk && q.goal.talk === it.def.id) { questDone(id); ui.refresh(); }
}
const guide = { target: null, t: 0, dots: null, pillar: null };
{
  const tri = new THREE.CircleGeometry(0.5, 3); tri.rotateX(-Math.PI / 2);
  const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd76a).multiplyScalar(1.6), transparent: true, opacity: 0.85, depthWrite: false });
  guide.dots = new THREE.InstancedMesh(tri, gm, 14); guide.dots.frustumCulled = false; guide.dots.renderOrder = 9; scene.add(guide.dots);
  guide.pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 14, 10, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd76a).multiplyScalar(1.5), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  guide.pillar.renderOrder = 9; scene.add(guide.pillar);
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
    else if (q.goal.talk) tg = storyNpc[q.goal.talk];
    else if (q.goal.boss) tg = CIRCUS;
    else if (q.goal.reach) tg = { x: city.x, z: city.z + city.r };
    else if (q.goal.zone) { let bd = 1e9; for (const e of G.enemies) { if (e.boss || e.zone !== q.goal.zone || e.state === 'dead' || e.level > P.level + 2) continue; const d = dist2(e.spawn, P.pos); if (d < bd) { bd = d; tg = e.spawn; } } }
    guide.target = tg;
  }
  const tg = guide.target, d = tg ? Math.hypot(tg.x - P.pos.x, tg.z - P.pos.z) : 0, show = !!tg && d > 5 && !P.dead;
  guide.dots.visible = guide.pillar.visible = show;
  if (!show) return;
  const dx = (tg.x - P.pos.x) / d, dz = (tg.z - P.pos.z) / d, ph = (G.time * 2.2) % 2.4;
  for (let i = 0; i < 14; i++) {
    const s = 3 + i * 2.4 + ph, k = s < d - 2 ? 1 - i / 16 : 0;
    gObj.position.set(P.pos.x + dx * s, 0.16, P.pos.z + dz * s); gObj.rotation.set(0, Math.atan2(dx, dz) + Math.PI / 6, 0); gObj.scale.setScalar(k); gObj.updateMatrix();
    guide.dots.setMatrixAt(i, gObj.matrix);
  }
  guide.dots.instanceMatrix.needsUpdate = true;
  guide.pillar.position.set(tg.x, 7, tg.z);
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
  floatAt(P.pos, 3, `+${n} ${MATS[c.mat].name}`, 'gold');
  if (cr.lv < CRAFT_MAX) { cr.xp += 10; if (cr.xp >= craftNeed(cr.lv)) { cr.xp -= craftNeed(cr.lv); cr.lv++; ui.banner(`${c.name}: уровень ${cr.lv}`); sfx.play('level'); } }
  ui.log(`${c.name}: ${MATS[c.mat].name} ×${n}`);
  sfx.play('pick'); save(); ui.refresh();
}
// Крестьяне и воины вдоль тропы: одни стоят или сидят и с ними можно поговорить, другие бродят у дома
const FOLK_NAMES = ['Ждан', 'Милава', 'Прохор', 'Услада', 'Гостята', 'Любава', 'Тихон', 'Забава', 'Некрас', 'Веселина', 'Добрыня', 'Ярина'];
const FOLK_LINES = {
  peasant: ['Капуста в этом году уродилась, а волки всё ближе к огородам ходят.', 'До города недалеко: держись камней на тропе, не заплутаешь.', 'Кабаны опять грядки перерыли. Хоть бы кто их проредил.', 'Вечером фонари вдоль тропы зажигаем, чтобы путник не сбился.',
    'У озера не ходи один: зверьё туда на водопой сходится.', 'Алхимик Мирра в городе за шкуры не платит, неси их кузнецу.'],
  soldier: ['Привал. До заката надо быть у южных ворот.', 'Грейся у огня, новобранец. Костёр запомнит тебя, если отдохнёшь.', 'Говорят, на востоке гремлины совсем обнаглели. Без секиры туда не суйся.', 'Мы обоз ждём. Пока сидим, дорогу стережём.'],
};
const folk = world.folk.map((f, i) => {
  const actor = new Actor(f.model);
  actor.root.position.set(f.x, 0, f.z); actor.root.rotation.y = f.ry;
  if (f.scale) actor.root.scale.setScalar(f.scale);
  scene.add(actor.root);
  if (f.talk) {
    const lines = FOLK_LINES[f.kind], name = f.name ?? (f.kind === 'soldier' ? `Воин ${FOLK_NAMES[i % FOLK_NAMES.length]}` : FOLK_NAMES[i % FOLK_NAMES.length]);
    const n = { kind: 'npc', def: { id: STORY_KEYS[f.key] ?? f.key, name, title: f.title ?? (f.kind === 'soldier' ? 'Дозор на привале' : 'Хуторянин'), role: 'folk', lines: [lines[i % lines.length]] }, actor, x: f.x, z: f.z, reach: 3.4 };
    if (n.def.id) storyNpc[n.def.id] = n;
    const l = label(n.def.name, n.def.title); l.position.y = f.sit ? 2.6 : 3.6; actor.root.add(l);
    world.obst.add(f.x, f.z, 0.8);
    clickable(n, f.x, f.z, 1.3, 3);
  }
  return { actor, pos: actor.root.position, home: { x: f.x, z: f.z }, r: f.wander || 0, to: null, wait: i * 0.7 };
});
function updateFolk(dt) {
  for (const w of folk) {
    if (Math.abs(focus.x - w.home.x) > 95 || Math.abs(focus.z - w.home.z) > 95) continue;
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
  if (Math.abs(focus.x - city.x) > 130 || Math.abs(focus.z - city.z) > 130) return;
  for (const w of walkers) {
    if (!w.to) {
      w.wait -= dt;
      w.actor.setState('idle');
      if (w.wait <= 0) { const p = STREET[(Math.random() * STREET.length) | 0]; w.to = { x: city.x + p[0] + rand(-2, 2), z: city.z + p[1] + rand(-2, 2) }; }
    } else {
      const dx = w.to.x - w.pos.x, dz = w.to.z - w.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.6) { w.to = null; w.wait = rand(2, 7); }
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
  const l = label(f.name, 'Отдых и точка возрождения'); l.position.set(f.x, 3.4, f.z); scene.add(l);
}
{
  const o = { kind: 'board', x: city.x + CITY_SPOTS.board.x, z: city.z + CITY_SPOTS.board.z - 1.2, reach: 3.4 };
  clickable(o, o.x, o.z + 1.2, 2, 3.4);
}

// ---------------------------------------------------------------------------
//  Управление
// ---------------------------------------------------------------------------
const ndc = new THREE.Vector2(0, 0.2), raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let held = false;

function setPointer(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
}
function updateCursor() {
  raycaster.setFromCamera(ndc, camera);
  // Курсор на рельефе: несколько раз пересекаем луч с плоскостью на высоте найденной точки
  let gh = groundH(P.pos.x, P.pos.z);
  for (let i = 0; i < 4; i++) {
    groundPlane.constant = -gh;
    if (!raycaster.ray.intersectPlane(groundPlane, G.cursor)) break;
    gh = groundH(G.cursor.x, G.cursor.z);
  }
  G.cursor.y = 0;
  raycaster.ray.origin.y -= gh;                              // дальше выбор врагов и жителей идёт в плоском мире логики
  G.hover = null; G.hoverNpc = null;
  const c = raycaster.intersectObjects(clickables, false)[0];
  if (c) G.hoverNpc = c.object.userData.target;
  else for (const h of raycaster.intersectObjects(hitboxes, false)) {
    if (h.object.userData.enemy.state !== 'dead') { G.hover = h.object.userData.enemy; break; }
  }
  canvas.style.cursor = G.hoverNpc ? 'pointer' : G.hover ? 'crosshair' : 'default';
}
canvas.addEventListener('pointermove', setPointer);
canvas.addEventListener('pointerdown', (ev) => {
  sfx.unlock();
  setPointer(ev);
  updateCursor();
  if (P.dead) return;
  P.path = null; P.gather = null;
  ui.closeDialog();
  if (G.hoverNpc) { P.interact = G.hoverNpc; P.attackTarget = null; held = false; }
  else if (G.hover) { P.target = G.hover; P.attackTarget = G.hover; P.interact = null; P.resting = null; held = false; }
  else {
    held = true;
    P.attackTarget = null; P.interact = null;
    P.move.copy(G.cursor); P.hasMove = true;
    vfx.ring(G.cursor, 0xe8d9a8, 0.9, 0.2, 0.35, 0.12, 1);
  }
});
window.addEventListener('pointerup', () => { held = false; });
canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
canvas.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  zoom = Math.max(0.6, Math.min(1.5, zoom + Math.sign(ev.deltaY) * 0.08));
}, { passive: false });

const BAR_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
const ALT_KEYS = ['KeyQ', 'KeyW', 'KeyE', 'KeyR'];          // прежние клавиши первых четырёх слотов
// ev.code — это место клавиши на клавиатуре, поэтому русская и английская раскладки работают одинаково
window.addEventListener('keydown', (ev) => {
  const typing = ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement;
  if (typing) return;                                         // пока игрок печатает в чат, клавиши идут в текст
  if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  sfx.unlock();
  const c = ev.code;
  let i = BAR_KEYS.indexOf(c);
  if (i < 0) i = ALT_KEYS.indexOf(c);
  if (i >= 0) actions.castSlot(i);
  else if (c === 'Space') { ev.preventDefault(); dash(); }
  else if (c === 'KeyZ') usePotion('hp');
  else if (c === 'KeyX') usePotion('mp');
  else if (c === 'KeyF') actions.interact();
  else if (c === 'KeyI' || c === 'KeyB') ui.toggleWin('inv');
  else if (c === 'KeyP' || c === 'KeyC') ui.toggleWin('char');
  else if (c === 'KeyK') ui.toggleWin('skills');
  else if (c === 'KeyM') ui.toggleWin('map');
  else if (c === 'KeyJ' || c === 'KeyL') ui.toggleWin('quests');
  else if (c === 'Enter' || c === 'NumpadEnter') { ev.preventDefault(); ui.openChat(); }
  else if (c === 'Escape') { if (!ui.closeTop()) { P.target = null; P.attackTarget = null; } }
});

// ---------------------------------------------------------------------------
//  Главный цикл
// ---------------------------------------------------------------------------
const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 40),
  new THREE.MeshBasicMaterial({ color: 0xff5a48, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
targetRing.rotation.x = -Math.PI / 2;
targetRing.renderOrder = 10;
targetRing.visible = false;
scene.add(targetRing);

const focus = new THREE.Vector3().copy(P.pos);

// Время суток: полный круг за 14 минут. Ночь короткая и не тёмная, чтобы бой читался.
const DAY = [
  { t: 0.00, sun: 0xfff0d2, sunI: 2.7, hemi: 0.4, sky: 0xb6cddb, exp: 1.0, az: -0.6, lamp: 0.6 },
  { t: 0.50, sun: 0xfff0d2, sunI: 2.7, hemi: 0.4, sky: 0xb6cddb, exp: 1.0, az: 0.4, lamp: 0.6 },
  { t: 0.62, sun: 0xff9a52, sunI: 2.2, hemi: 0.32, sky: 0xe0a070, exp: 0.95, az: 1.0, lamp: 2.2 },
  { t: 0.70, sun: 0x8aa6e0, sunI: 1.0, hemi: 0.3, sky: 0x2a3a58, exp: 0.62, az: 1.3, lamp: 3.4 },
  { t: 0.88, sun: 0x8aa6e0, sunI: 1.0, hemi: 0.3, sky: 0x2a3a58, exp: 0.62, az: -1.2, lamp: 3.4 },
  { t: 0.95, sun: 0xffb27a, sunI: 2.0, hemi: 0.34, sky: 0xd8a888, exp: 0.9, az: -0.9, lamp: 1.6 },
  { t: 1.00, sun: 0xfff0d2, sunI: 2.7, hemi: 0.4, sky: 0xb6cddb, exp: 1.0, az: -0.6, lamp: 0.6 },
];
const FOG = {                      // оттенок и дальность тумана по звуковому типу района: [цвет, сила оттенка, начало, конец]
  thicket: [0x2c4030, 0.6, 36, 120], forest: [0x6a8a5a, 0.3, 55, 165], mine: [0xa89a80, 0.4, 50, 150], ravine: [0xb09a78, 0.3, 60, 170],
  coast: [0xbfd8e8, 0.3, 80, 230], hills: [0xc0b8a0, 0.2, 70, 200],
};
const hemiLight = scene.children.find((c) => c.isHemisphereLight);
const cA = new THREE.Color(), cB = new THREE.Color(), fogTint = new THREE.Color(0xb6cddb);
let fogMix = 0, fogNear = 70, fogFar = 190, lampPower = 0.6, sunAz = -0.6;
G.dayT = 0.05;
function updateSky(dt, amb) {
  G.dayT = (G.dayT + dt / 840) % 1;
  let i = 0;
  while (DAY[i + 1].t < G.dayT) i++;
  const a = DAY[i], b = DAY[i + 1], k = (G.dayT - a.t) / (b.t - a.t), mix = (x, y) => x + (y - x) * k;
  sun.color.copy(cA.set(a.sun)).lerp(cB.set(b.sun), k);
  sun.intensity = mix(a.sunI, b.sunI);
  hemiLight.intensity = mix(a.hemi, b.hemi);
  renderer.toneMappingExposure = mix(a.exp, b.exp);
  sunAz = mix(a.az, b.az); lampPower = mix(a.lamp, b.lamp);
  const f = FOG[amb], s = 1 - Math.exp(-dt * 0.8);
  fogMix += ((f ? f[1] : 0) - fogMix) * s;
  if (f) fogTint.lerp(cB.set(f[0]), s);
  fogNear += ((f ? f[2] : 70) - fogNear) * s; fogFar += ((f ? f[3] : 190) - fogFar) * s;
  cA.set(a.sky).lerp(cB.set(b.sky), k).lerp(fogTint, fogMix);
  scene.background.copy(cA); scene.fog.color.copy(cA);
  scene.fog.near = fogNear; scene.fog.far = fogFar;
  world.lampGlow.color.set(0xffc46a).multiplyScalar(lampPower);
  world.ripple.offset.x += dt * 0.006; world.ripple.offset.y += dt * 0.004;         // рябь на воде
  world.streamTex.offset.y = (world.streamTex.offset.y + dt * 0.22) % 1;          // течение ручья
  world.foamTex.offset.y = (world.foamTex.offset.y - dt * 0.12) % 1;                // пена ползёт к берегу
  world.foam.material.opacity = 0.6 + Math.sin(G.time * 0.9) * 0.2;
}
const clock = new THREE.Clock();
let frame = 0, saveT = 0, lastZone = '', wasCity = inCity(P.pos);

function step(dt) {
  G.time += dt;
  frame++;

  updateCursor();
  updatePlayer(dt);

  // враги: рядом с героем оживают, вдали засыпают
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i], far = Math.max(Math.abs(e.pos.x - P.pos.x), Math.abs(e.pos.z - P.pos.z));
    if (!e.actor && far < 70) activate(e);
    else if (e.actor && far > 96 && (e.state === 'idle' || e.state === 'dead' || e.state === 'return') && !e.owner) deactivate(e);
    updateEnemy(e, dt);
  }
  const live = G.enemies.filter((e) => e.actor && e.state !== 'dead' && e.state !== 'idle');
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), min = a.tpl.radius + b.tpl.radius;
    if (d < min && d > 0.001 && !a.leap && !b.leap) {
      const push = (min - d) / 2, wa = a.boss ? 0 : 1, wb = b.boss ? 0 : 1;
      a.pos.x -= (dx / d) * push * wa; a.pos.z -= (dz / d) * push * wa;
      b.pos.x += (dx / d) * push * wb; b.pos.z += (dz / d) * push * wb;
    }
  }

  for (let i = G.timers.length - 1; i >= 0; i--) {
    const t = G.timers[i];
    t.t -= dt;
    if (t.t <= 0) { G.timers.splice(i, 1); t.fn(); }
  }
  for (let i = G.telegraphs.length - 1; i >= 0; i--) {
    const t = G.telegraphs[i];
    t.t += dt;
    const k = Math.min(t.t / t.time, 1);
    if (t.shape.shape === 'rect') t.fill.scale.set(k, 1, 1); else t.fill.scale.set(k, 1, k);
    if (t.cancel || k >= 1) {
      G.telegraphs.splice(i, 1);
      disposeObj(t.obj);
      if (!t.cancel) t.onFire(t);
    }
  }
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const p = G.projectiles[i];
    p.life -= dt;
    p.obj.position.x += p.dx * p.speed * dt; p.obj.position.z += p.dz * p.speed * dt;
    if (!p.solid) vfx.emit(p.obj.position.x, 1.5, p.obj.position.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), 0.35, 0.6, p.color[0], p.color[1], p.color[2]);
    const hit = !P.dead && dist2(p.obj.position, P.pos) < 0.95;
    const fizzle = inCity(p.obj.position);                   // снаряды гаснут на границе мирной зоны
    if (hit && !fizzle) { damagePlayer(p.dmg); if (p.poison) P.poisonT = 3; vfx.burst(p.obj.position, { n: p.solid ? 5 : 14, y: 1.4, color: p.color, speed: 5, up: 2, life: 0.4, size: 0.4 }); }
    if (fizzle) vfx.burst(p.obj.position, { n: 8, y: 1.4, color: [1.6, 1.6, 1.6], speed: 2, up: 2, life: 0.4, size: 0.3 });
    if (hit || fizzle || p.life <= 0) { G.projectiles.splice(i, 1); disposeObj(p.obj); }
  }
  // лужи яда, сети, ударные волны
  if (P.poisonT > 0) { P.poisonT -= dt; if (frame % 30 === 0) damagePlayer(4 + P.level, true); }
  for (let i = G.pools.length - 1; i >= 0; i--) {
    const p = G.pools[i];
    p.life -= dt;
    p.obj.userData.mat.opacity = 0.4 * Math.min(1, p.life);
    if (Math.random() < 0.2) vfx.emit(p.x + rand(-p.r, p.r) * 0.7, 0.2, p.z + rand(-p.r, p.r) * 0.7, 0, 1.2, 0, 0.8, 0.4, 0.5, 2, 0.3);
    if (!P.dead && dist2(P.pos, p) < p.r && frame % 20 === 0) damagePlayer(p.dps * (20 / 60), true);
    if (p.life <= 0) { G.pools.splice(i, 1); disposeObj(p.obj); }
  }
  for (let i = G.webs.length - 1; i >= 0; i--) {
    const w = G.webs[i];
    w.life -= dt;
    w.mesh.material.opacity = 0.9 * Math.min(1, w.life);
    if (w.life <= 0) { G.webs.splice(i, 1); for (const o of w.obs) world.obst.remove(o); w.mesh.material.map.dispose(); disposeObj(w.mesh); }
  }
  for (let i = G.waves.length - 1; i >= 0; i--) {
    const w = G.waves[i];
    w.r += w.speed * dt;
    w.obj.scale.setScalar(w.r);
    w.obj.material.opacity = 0.9 * (1 - (w.r / w.reach) * 0.7);
    if (!w.hit && !P.dead && Math.abs(dist2(P.pos, w) - w.r) < 1.2) { if (P.invuln > 0) floatAt(P.pos, 2.8, 'Уклонение', 'xp'); else damagePlayer(w.dmg); w.hit = true; }
    if (w.r >= w.reach) { G.waves.splice(i, 1); disposeObj(w.obj); }
  }
  for (let i = G.fx.length - 1; i >= 0; i--) {
    const f = G.fx[i];
    f.t += dt;
    const k = Math.min(f.t / f.life, 1);
    f.step(k);
    if (k >= 1) { G.fx.splice(i, 1); disposeObj(f.obj); }
  }
  for (let i = G.drops.length - 1; i >= 0; i--) {
    const d = G.drops[i];
    d.t += dt;
    d.spin.rotation.y += dt * 2.5;
    d.spin.position.y = 0.6 + Math.sin(d.t * 3) * 0.12;
    if (!P.dead && d.t > 0.35 && dist2(d.obj.position, P.pos) < CONFIG.pickupRange && pickUp(d)) { G.drops.splice(i, 1); disposeObj(d.obj); }
    else if (d.t > 180) { G.drops.splice(i, 1); disposeObj(d.obj); }
  }

  const tg = P.target;
  targetRing.visible = !!tg && tg.state !== 'dead' && !!tg.actor;
  if (targetRing.visible) {
    targetRing.position.set(tg.pos.x, 0.1, tg.pos.z);
    targetRing.scale.setScalar(tg.tpl.radius * 1.35);
    targetRing.material.color.set(tg.vulnerable ? 0x7dff6a : 0xff5a48);
  }

  // огонь костров и жар кузницы, пыльца
  for (const em of world.emitters) {
    if (Math.abs(em.x - focus.x) > 60 || Math.abs(em.z - focus.z) > 60) continue;
    const forge = em.kind === 'forge';
    for (let i = 0; i < 2; i++) vfx.emit(em.x + rand(-0.3, 0.3) * (forge ? 2 : 1), forge ? 1.4 : 0.3, em.z + rand(-0.3, 0.3), rand(-0.3, 0.3), rand(1.6, 3), rand(-0.3, 0.3), rand(0.45, 0.85), rand(0.6, 0.95), 1.5, 0.5, 0.1);
    if (forge && Math.random() < 0.15) vfx.emit(em.x, 1.5, em.z, rand(-2, 2), rand(2, 5), rand(-2, 2), rand(0.5, 1), 0.14, 3, 1.6, 0.4, 9);
  }
  for (const sm of world.smokes) {
    if (Math.abs(sm.x - focus.x) > 70 || Math.abs(sm.z - focus.z) > 70 || Math.random() > 0.35) continue;
    vfx.emit(sm.x + rand(-0.3, 0.3), 7.5, sm.z + rand(-0.3, 0.3), rand(0.3, 0.9), rand(1.2, 2.2), rand(-0.2, 0.3), rand(2.5, 4.5), rand(1.1, 1.9), 0.55, 0.55, 0.58, -0.4);      // дым из труб
  }
  {
    const zid = zoneAt(focus.x, focus.z), night = lampPower > 0.75, forest = ['n1', 'n2', 'n3', 's3'].includes(zid), lush = ['s1', 's2', 'e1', 'w1', 'n1'].includes(zid);
    const mx = focus.x + rand(-30, 30), mz = focus.z + rand(-22, 18);
    if (night && Math.random() < 0.6) vfx.emit(mx, rand(0.5, 2.6), mz, rand(-0.4, 0.4), rand(-0.1, 0.25), rand(-0.4, 0.4), rand(2, 4), rand(0.16, 0.26), 1.2, 2.6, 0.5);             // светлячки
    else if (!night && lush && Math.random() < 0.35) vfx.emit(mx, rand(0.6, 2.2), mz, rand(-1.4, 1.4), rand(-0.3, 0.6), rand(-1.4, 1.4), rand(1.6, 3), rand(0.2, 0.3), ...(Math.random() < 0.5 ? [2.2, 2.0, 1.2] : [2.2, 1.3, 1.7]));      // бабочки
    if (forest && Math.random() < 0.5) vfx.emit(mx, rand(6, 11), mz, rand(0.4, 1.4), rand(-1.8, -0.9), rand(-0.5, 0.5), rand(3.5, 6), rand(0.22, 0.34), ...(zid === 'n1' ? [1.9, 1.5, 0.4] : [0.9, 1.1, 0.5]), 0.25);      // падающие листья и хвоя
  }
  const flick = 1 + Math.sin(G.time * 9) * 0.15 + Math.sin(G.time * 23) * 0.08;
  for (const l of world.lights) l.intensity = 26 * flick * (0.7 + lampPower * 0.5);
  if (Math.random() < 0.5) vfx.emit(focus.x + rand(-26, 26), rand(0.3, 5), focus.z + rand(-20, 16), rand(0.1, 0.5), rand(-0.1, 0.3), rand(-0.2, 0.2), rand(3, 6), rand(0.1, 0.18), 1.3, 1.2, 0.7);
  vfx.update(dt);
  for (const n of npcs) if (Math.abs(n.x - focus.x) < 60 && Math.abs(n.z - focus.z) < 60) n.actor.update(dt);
  updateWalkers(dt);
  updateSky(dt, inCamp(P.pos) ? 'field' : ZONES[zoneAt(P.pos.x, P.pos.z)].amb);

  // район, мирная зона, поручение «дойти до площади»
  const zid = zoneAt(P.pos.x, P.pos.z), nowCity = zid === 'city';
  G.zoneId = zid;
  G.zone = inCamp(P.pos) ? 'Лагерь дозора' : ZONES[zid].name;
  const zoneKey = inCamp(P.pos) ? 'camp' : zid;
  if (zoneKey !== lastZone) {
    if (lastZone) {
      if (nowCity) { ui.banner(`${city.name} · мирная зона`); sfx.play('bell'); }
      else if (zoneKey === 'camp') ui.banner('Лагерь дозора · безопасно');
      else ui.banner(`${ZONES[zid].name} · ур. ${ZONES[zid].lv[0]}–${ZONES[zid].lv[1]}`);
    }
    lastZone = zoneKey;
    sfx.ambient(zoneKey === 'camp' ? 'field' : ZONES[zid].amb);
  }
  wasCity = nowCity;
  if (P.quests.arrive?.s === 'active' && Math.hypot(P.pos.x - city.x, P.pos.z - city.z) < 20) questDone('arrive');
  if (P.quests.st8?.s === 'active' && Math.hypot(P.pos.x - city.x, P.pos.z - city.z) < 20) questDone('st8');
  updateGuide(dt); updateGather(dt);
  if (P.target && dist2(P.target.pos, P.pos) > 60) P.target = null;      // цель осталась далеко позади: полоса босса и подпись убираются
  if (ui.dialog && dist2(P.pos, ui.dialog) > ui.dialog.reach + 3) ui.closeDialog();

}

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  step(dt);
  for (let i = 1; i < (G.fast || 1); i++) step(0.05);       // ускоренная прокрутка для проверочных прогонов
  const sh = vfx.shake;
  focus.lerp(P.pos, 1 - Math.exp(-dt * 9 * (G.fast || 1)));
  heroU.value.set(P.pos.x, groundH(P.pos.x, P.pos.z), P.pos.z); windU.value = G.time;
  const fh = groundH(focus.x, focus.z);                      // камера и солнце поднимаются вместе с землёй под героем
  camera.position.set(focus.x + rand(-sh, sh), fh + 27 * zoom + rand(-sh, sh), focus.z + 20 * zoom + rand(-sh, sh));
  camera.lookAt(focus.x, fh + 1, focus.z);
  sun.position.set(focus.x + Math.sin(sunAz) * 30, fh + 34, focus.z + Math.cos(sunAz) * 22);
  sun.target.position.set(focus.x, fh, focus.z);

  ui.update();
  if (frame % 6 === 0) ui.drawMinimap();
  if (ui.isOpen('char')) preview.render(dt);
  countFrame();
  if (quality < 2 && !applyQuality.done && world.cover.length) { applyQuality.done = true; applyQuality(quality); }      // трава подгружается позже: применяем сохранённое качество к ней
  saveT += dt;
  if (saveT > 10) { saveT = 0; save(); }

  if (composer && quality > 0) composer.render(); else renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

if (!loaded) ui.log('Вы в лагере дозора на юге Говорящего Острова. Поговорите с дозорным у костра.');
else ui.log(`С возвращением. Уровень ${P.level}, монет: ${P.coins}.`);
window.__game = { P, G, actions, world, npcs, save, data: { TRAIL, CAMP, SPAWN, LAIRS, city }, startMove, makeEnemy, activate, recalc, makeItem, damagePlayer, damageEnemy, spawnProjectile, ui,
  walk(points) { P.path = points.map(([x, z]) => ({ x, z })); P.attackTarget = null; P.interact = null; } };
applyQuality(quality);
document.getElementById('loading')?.classList.add('hidden');
requestAnimationFrame(tick);
=======
import './terrain.js';                                      // первым: рельеф встраивается в материалы до их создания
import { initBase } from './game/base.js';
import { initPacks } from './game/packs.js';
import { initScene } from './game/scene.js';
import { initState } from './game/state.js';
import { initActions } from './game/actions.js';
import { initShapes } from './game/shapes.js';
import { initEnemies } from './game/enemies.js';
import { initLoot } from './game/loot.js';
import { initHero } from './game/hero.js';
import { initFolk } from './game/folk.js';
import { initPortals } from './game/portals.js';
import { initInput } from './game/input.js';
import { initLoop } from './game/loop.js';
import { initCastle } from './castle.js';                 // испытание «Защита замка» и окно «Подземелья»
import { initDaily } from './daily.js';                   // награды за вход и задания дня
import { initLook } from './look.js';
import { initJuice } from './juice.js';
import { initMount } from './mount.js';                   // лошадь: конюшня в городе, клавиша H
import { initFeel } from './feel.js';                     // трава под ногами, следы, след оружия, элита, появление босса
import { initBreakables } from './breakables.js';         // бочки и ящики, которые можно разбить
import { initGearLook } from './gearlook.js';             // надетые шлем и плащ видны на герое
import { initReflect } from './reflect.js';               // отражения в воде                   // отклик ударов, гибель врагов, обводка, силуэт героя, тени облаков                     // внешний вид: оттенок кадра, дождь, подсветка, экран загрузки
import { initWorldNet } from './net-world.js';            // общий мир: чужие герои и чат (только через игровой сервер)
import { initSaveFile } from './savefile.js';
import { initAchievements } from './achievements.js';

// Движок разрезан на части в js/game/. Каждая получает общий объект W и запускается по порядку:
// то, что создано раньше, следующая часть берёт из W; то, что появляется позже или меняется на ходу, читается как W.имя.
// Порядок вызовов менять нельзя.
const W = { impl: {} };
// Функции частей видны всем с самого начала (как при обычном подъёме объявлений): в W лежит переходник, сама функция появляется в W.impl, когда запускается её часть.
for (const name of ['addMat', 'questDone', 'questProgress', 'applyQuality', 'countFrame', 'mulberry32', 'makeEnemy', 'activate', 'deactivate',
  'damageEnemy', 'gainXp', 'startMove', 'updateEnemy', 'spawnProjectile', 'clickable', 'storyTalk', 'updateGuide',
  'startGather', 'updateGather', 'updateWalkers', 'damagePlayer', 'castSkill', 'dash', 'usePotion', 'updatePlayer', 'updateCursor',
  'spawnDrop', 'pickUp', 'generatePacks', 'resize', 'shapeGroup', 'placeShape', 'inShape', 'flashShape', 'telegraph', 'disposeObj',
  'floatAt', 'makeItem', 'recalc', 'syncWeapon', 'save']) W[name] = (...args) => W.impl[name](...args);
await initBase(W);
await initPacks(W);
await initScene(W);
await initState(W);
await initActions(W);
await initShapes(W);
await initEnemies(W);
await initLoot(W);
await initHero(W);
await initFolk(W);
initPortals(W);
await initInput(W);
await initLoop(W);
try { initCastle(W); } catch (err) { console.warn('Испытание «Защита замка» не запустилось:', err); }
try { initDaily(W); } catch (err) { console.warn('Ежедневные задания не запустились:', err); }
if (W.daily) initAchievements(W);
initLook(W);
initJuice(W);
initMount(W);
initFeel(W);
try { initBreakables(W); } catch (err) { console.warn('Ломающиеся предметы не подключились:', err); }
try { initGearLook(W); } catch (err) { console.warn('Вид снаряжения не подключился:', err); }
try { initReflect(W); } catch (err) { console.warn('Отражения в воде не подключились:', err); }
initWorldNet(W);
initSaveFile(W);
>>>>>>> Stashed changes
