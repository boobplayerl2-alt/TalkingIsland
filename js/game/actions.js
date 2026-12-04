// Действия, доступные интерфейсу: вещи, умения, торговля, задания, телепорт, качество графики
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import { FORGE, forgeChance, nextRank, reforgeCost, marksOf } from '../forge.js';
import * as THREE from 'three';
import { groundH } from '../terrain.js';
import { CONFIG, CLASSES, SKILLS, ITEMS, SHOP, MATS, QUESTS, BOSSES } from '../data.js';
import { Actor } from '../assets.js';
import { UI } from '../ui.js';

export async function initActions(W) {
  const { SAVE_KEY, dist2, canvas, renderer, scene, camera, sun, world, vfx, sfx, resize, G, clickables, makeItem, cls, P, recalc, syncWeapon, save, fireById,
    inCity, inSafe } = W;
  Object.assign(W.impl, { addMat, questDone, questProgress, applyQuality, countFrame });

// ---------------------------------------------------------------------------
//  Действия, доступные интерфейсу
// ---------------------------------------------------------------------------
function addMat(id, n) { P.mats[id] = (P.mats[id] || 0) + n; if (P.mats[id] <= 0) delete P.mats[id]; }
function giveReward(r, title) {
  if (r.coins) P.coins += r.coins;
  if (r.sp) P.sp += r.sp;
  if (r.horse) P.horse = true;
  if (r.prof) W.prof?.promote(r.prof);                       // ступень профессии: js/professions.js
  const sk = r.skill === 'class' ? cls.slots[4] : r.skill;
  if (sk && !P.skills.includes(sk)) { P.skills.push(sk); ui.banner(`Новый приём: ${SKILLS[sk].name}`); }
  ui.log(`<span class="good">${title}</span>: ${[r.coins && `${r.coins} монет`, r.xp && `${r.xp} опыта`, r.sp && `${r.sp} SP`, r.horse && 'Лошадь теперь ваша. Призыв — H.'].filter(Boolean).join(', ')}`);
  if (r.xp) W.gainXp(r.xp, 0);
  recalc();
}
function questDone(id) {
  const q = QUESTS[id];
  if (P.quests[id]?.s === 'done') return;
  P.quests[id] = { s: 'done', n: P.quests[id]?.n ?? 0 };
  sfx.play('quest');
  giveReward(q.reward, `Поручение выполнено: ${q.name}`);
  W.agathions?.quest(id);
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
    this.actor.root.position.y = -groundH(0, 0);              // шейдер рельефа поднимает модель на высоту земли в точке (0, 0) — там площадь города; опускаем обратно
    this.actor.update(dt);
    this.r.render(this.scene, this.cam);
  },
}; W.preview = preview;
W.pv = preview;
const actions = {
  enterDungeon(tier) { if (tier === undefined && W.castle) W.castle.openWindow('dng'); else W.dungeon.enter(tier); },      // без ступени: окно «Подземелья» с выбором сложности
  // Телепорт из интерфейса: на площадь города или в стартовый лагерь (к костру)
  teleport(id) {
    if (W.startTeleport) return W.startTeleport(id);        // подготовка три секунды и переход через экран загрузки: js/game/portals.js
    if (P.dead) return;
    if (G.dng) W.dungeon.exit(true);
    const f = fireById(id);
    ui.closeAll();
    vfx.pillar(P.pos, 1.2, 9, 0x9fd8ff, 0.5);
    P.pos.set(f.x + 2.5, 0, f.z + 3); P.hasMove = false; P.interact = null; P.target = null;
    vfx.pillar(P.pos, 1.2, 9, 0x9fd8ff, 0.7); vfx.ring(P.pos, 0x9fd8ff, 0.4, 5, 0.5);
    ui.banner(id === 'city' ? 'Площадь города' : 'Стартовый лагерь');
  },
  castSkill: W.castSkill, dash: W.dash, usePotion: W.usePotion,
  castSlot(i) { const id = P.bar[i]; if (id) W.castSkill(id); },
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
    const slot = it.slot === 'ring' ? W.ringSlotFor(it) : it.slot;      // кольцо — вместо более слабого (js/game/state.js)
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
  itemValue: (it) => Math.max(8, Math.round((ITEMS[it.base].price || it.level * 60) * 0.35 * (1 + 0.3 * (it.mods?.length || 0)))),      // свойства (js/affixes.js) поднимают цену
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
    const up = it.up || 0, before = marksOf(it).length;
    W.daily?.track('forge', 1);
    if (Math.random() < forgeChance(it)) {
      it.up = up + 1;
      W.forgeQuestProgress?.(it.up);
      const mark = marksOf(it).length > before ? marksOf(it).pop() : null;
      ui.log(`<span class="good">Заточка удалась:</span> ${it.name} +${it.up}${mark ? `. Открыто свойство «${mark.name}»: ${mark.text}.` : ''}`);
      if (mark) ui.banner(`${it.name} +${it.up} · ${mark.name}`);
      vfx.pillar(P.pos, 0.9, 6, mark ? 0xffe08a : 0xffffff, 0.6); sfx.play('forge');
    } else if (up > FORGE.safe) {
      it.up = up - 1;
      ui.log(`<span class="bad">Заточка сорвалась:</span> ${it.name} откатилось до +${it.up}. Плата потрачена.`); sfx.play('click');
    } else { ui.log(`<span class="bad">Заточка не удалась:</span> ${it.name} осталось +${up}. Плата потрачена.`); sfx.play('click'); }
    recalc(); save(); ui.refresh();
  },
  // Перековка: оружие становится следующим по рангу, качество сохраняется, заточка теряет пару уровней
  reforge(it) {
    const c = reforgeCost(it), next = nextRank(it);
    if (!c || P.level < c.level || P.coins < c.coins || (P.mats.shard || 0) < c.shards) return;
    P.coins -= c.coins; addMat('shard', -c.shards);
    const fresh = makeItem(next, it.q), old = it.name;
    Object.assign(it, { base: fresh.base, name: fresh.name, level: fresh.level, atk: fresh.atk, def: fresh.def, hp: fresh.hp, mp: fresh.mp, crit: fresh.crit, up: Math.max(0, (it.up || 0) - FORGE.reforge.keep) });
    ui.log(`<span class="good">Перековка:</span> ${old} → ${it.name}${it.up ? ` +${it.up}` : ''}.`); ui.banner(`Перековано: ${it.name}`);
    vfx.pillar(P.pos, 1.1, 7, 0xffb060, 0.7); sfx.play('forge'); recalc(); save(); ui.refresh();
  },
  learn(id) {
    const l = SKILLS[id].learn;
    if (SKILLS[id].cls && SKILLS[id].cls !== cls.id) return;
    if (!l || l.trial || l.prof || P.skills.includes(id) || P.level < l.level || P.sp < l.sp) return;
    P.sp -= l.sp;
    P.skills.push(id);
    ui.banner(`Изучено: ${SKILLS[id].name}`);
    sfx.play('level'); recalc(); save(); ui.refresh();
  },
  questAccept(id) {
    if (P.quests[id]) return;
    const q = QUESTS[id];
    P.quests[id] = { s: 'active', n: 0 };
    // испытание профессии и глава Большой земли: победа над боссом, одержанная раньше, засчитывается сразу
    if (q.goal.boss && q.goal.ever && (P.bossKills[q.goal.boss] || 0) > 0) { P.quests[id] = { s: 'ready', n: q.goal.n }; ui.log(`<span class="good">${BOSSES[q.goal.boss]?.name ?? 'Босс'} уже повержен вами</span> — испытание засчитано.`); }
    q.onAccept?.(W);                                          // глава Большой земли: подготовить сцену (js/chapter.js)
    if (q.supplies) for (const [mat, amount] of Object.entries(q.supplies)) addMat(mat, amount);
    if (q.goal.forge) W.forgeQuestProgress?.(Math.max(0, ...[P.equip.weapon, ...P.bag].filter(it => it?.slot === 'weapon' && ITEMS[it.base]?.cls === P.clsId).map(it => it.up || 0)));
    ui.log(`Новое поручение: <b>${q.name}</b>. ${q.where}`);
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
}; W.actions = actions;
// ----- Качество графики и счётчик кадров -----
const QUALITY_NAMES = ['низкое', 'среднее', 'высокое'];
W.quality = 2;
try { const q = +localStorage.getItem('talking-island-quality'); if (q >= 0 && q <= 2 && localStorage.getItem('talking-island-quality') !== null) W.quality = q; } catch { /* по умолчанию высокое */ }
function applyQuality(q) {
  W.quality = q;
  try { localStorage.setItem('talking-island-quality', q); } catch { /* не сохранилось: не страшно */ }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, [1, 1.25, 1.5][q]));
  renderer.shadowMap.enabled = q > 0; sun.castShadow = q > 0;
  sun.shadow.mapSize.setScalar([1024, 1024, 2048][q]); sun.shadow.map?.dispose(); sun.shadow.map = null;
  for (const m of world.cover) m.visible = q > 0;             // трава, цветы и пятна теней
  scene.traverse((o) => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; });
  resize();
  const b = document.getElementById('quality'); if (b) b.firstChild.textContent = `Графика: ${QUALITY_NAMES[q]} `;
}
document.getElementById('quality')?.addEventListener('click', () => applyQuality((W.quality + 2) % 3));
const fpsEl = document.getElementById('fps'); let fpsN = 0, fpsT = performance.now(), fpsLow = 0;
function countFrame() {
  fpsN++;
  const now = performance.now();
  if (now - fpsT < 1000) return;
  const fps = Math.round((fpsN * 1000) / (now - fpsT)); fpsN = 0; fpsT = now;
  if (fpsEl) fpsEl.textContent = `${fps} к/с`;
  // если кадров мало несколько секунд подряд, качество снижается само, один раз за шаг
  fpsLow = fps < 24 && document.visibilityState === 'visible' ? fpsLow + 1 : 0;
  if (W.holdLoading || performance.now() < (W.loadedAt ?? 0) + 8000) fpsLow = 0;      // под экраном загрузки и сразу после него кадров мало из-за прогрева (js/preload.js), это не слабый компьютер
  if (fpsLow >= 6 && W.quality > 0 && !navigator.webdriver) { fpsLow = 0; applyQuality(W.quality - 1); ui.log(`Мало кадров: графика переключена на «${QUALITY_NAMES[W.quality]}». Вернуть можно в меню.`); }
}
const ui = new UI({ previewEquip: (it, slot) => W.previewEquip(it, slot), dungeonDef: () => W.dungeon?.def, eventMarks: () => W.events?.marks() ?? [], stash: () => W.stash, npcRole: (r) => W.npcRoles?.[r], mainland: () => W.mainland, chapterMarks: () => W.chapter?.marks() ?? [], P, G, actions, world, inCity, inSafe, sfx, screenOf, nearInteract, preview, storyStep: () => W.storyStep(), storyTarget: () => W.guide.target, storyNpc: (k) => W.storyNpc[k] }); W.ui = ui;
}
