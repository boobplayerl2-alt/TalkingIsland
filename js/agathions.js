// Призыв, воспитание и слияние. Постоянные данные хранятся вместе с героем.
import { AGATHION_COOLDOWN, AGATHION_MAX, FORMS, FRUITS, MINE_CORE_KILLS, inheritedTraits, newAgathion, newAgathionSave, validAgathionSave } from './agathion-data.js';
import { agathionEffects } from './agathion-effects.js';
import { agathionWindow } from './agathion-window.js';

export function initAgathions(W) {
  const { P, G, ui, world, sfx } = W;
  const state = P.agathions = validAgathionSave(P.agathions) ? P.agathions : newAgathionSave();
  const visual = agathionEffects(W);
  let fusion = null, refresh = 0, recovering = 0, dirty = false;
  const active = () => state.pets[state.active];
  const cooldown = () => Math.max(0, Math.ceil((state.readyAt - Date.now()) / 1000));
  const announce = text => ui.log(text);

  function grant(id, form) {
    if (state.pets[id]) return false;
    state.pets[id] = newAgathion(form);
    state.fruit = Math.min(1000, state.fruit + 1);
    if (id === 'first') state.active = id;
    announce(`Вылупился агатион «${FORMS[form].name}». Коллекция открывается клавишей U.`);
    return true;
  }

  function save() { dirty = false; W.save(); }

  function grow(amount) {
    const pet = active();
    if (!pet || pet.rank >= AGATHION_MAX || pet.growth >= 100) return;
    pet.growth = Math.min(100, pet.growth + amount);
    if (pet.growth === 100) announce(`«${FORMS[pet.form].name}» готов к новому рангу. Выберите плод роста.`);
    dirty = true;
  }

  function inviteFirst() {
    if (P.horse || P.quests.city_courier?.s === 'done') return grant('first', 'spark');
    return false;
  }

  function kill(enemy) {
    if (!enemy.tpl.noRespawn && (enemy.boss || enemy.level >= P.level - 4)) grow(enemy.boss ? 35 : enemy.elite ? 18 : 10);
    if (!state.pets.first || enemy.zone !== 'w3' || enemy.tpl.noRespawn || state.mineKills >= MINE_CORE_KILLS * 3) return;
    state.mineKills++;
    if (!state.pets.second) grant('second', 'dew');
    if (state.mineKills % MINE_CORE_KILLS === 0) { state.cores++; announce('Найдено ядро агатиона. Тип ядра можно выбрать при ритуале.'); }
    dirty = true;
  }

  function quest(id) {
    if (id === 'city_courier' && inviteFirst()) visual.show(active()?.form);
    else if (state.pets.first) {
      grow(22);
      state.fruit = Math.min(1000, state.fruit + 1);
      dirty = true;
    }
  }

  function summon(id) {
    if (id !== null && !Object.hasOwn(state.pets, id)) return;
    if (state.active === id) return;
    fusion = null;
    state.active = id;
    visual.show(active()?.form);
    W.recalc();
    save();
  }

  function fruitCost() { return state.fruit ? 0 : 2; }

  function feedFruit(id, trait) {
    const pet = state.pets[id];
    if (!pet || !Object.hasOwn(FRUITS, trait) || pet.rank >= AGATHION_MAX || pet.growth < 100) return 'Для повышения нужно заполнить шкалу роста.';
    const herbs = fruitCost();
    if (herbs && (P.mats.herb || 0) < herbs) return 'Нужен плод роста или две травы.';
    if (herbs) W.addMat('herb', -herbs);
    else state.fruit--;
    pet.rank++;
    pet.growth = 0;
    pet.traits[trait]++;
    W.recalc(); save();
    sfx.play('level');
    return `${FORMS[pet.form].name} достигает ранга ${pet.rank}. ${FRUITS[trait].bonus}.`;
  }

  function feed(id) {
    const pet = state.pets[id];
    if (!pet || pet.energy >= 100 || !(P.mats.herb > 0)) return 'Нужна трава и неполная шкала выносливости.';
    W.addMat('herb', -1);
    pet.energy = Math.min(100, pet.energy + 30);
    save();
    return 'Агатион поел и восстановил выносливость.';
  }

  function ritualReason(form) {
    if (!Object.hasOwn(FORMS, form)) return 'Выберите стихию.';
    if (Object.hasOwn(state.pets, form)) return 'У вас уже есть агатион этой формы второго поколения.';
    if ((state.pets.first?.rank ?? 0) < 3 || (state.pets.second?.rank ?? 0) < 3) return 'Доведите двух фей первого поколения до 3-го ранга.';
    if (!state.cores) return 'Добудьте ядро в Старых выработках.';
    if (!W.inCity(P.pos) || G.dng || G.castle || P.dead) return 'Ритуал можно провести в Причале Ветров.';
    return '';
  }

  function ritual(form) {
    const reason = ritualReason(form);
    if (reason) return reason;
    state.cores--;
    state.pets[form] = newAgathion(form, 2, 3, inheritedTraits(state.pets.first, state.pets.second));
    save();
    sfx.play('level');
    announce(`Ритуал завершён. Получена фея второго поколения: ${FORMS[form].name}.`);
    return '';
  }

  function castReason(id = state.active) {
    const pet = state.pets[id];
    if (id !== state.active) return 'Сначала призовите агатиона.';
    if (pet?.generation !== 2) return 'Слияние доступно второму поколению.';
    if (P.dead) return 'Слияние доступно живому герою.';
    if (cooldown()) return `До нового слияния: ${cooldown()} с.`;
    if (pet.energy < FORMS[pet.form].cost) return 'Мало выносливости.';
    return '';
  }

  function cast() {
    const reason = castReason();
    if (reason) return reason;
    const pet = active(), info = FORMS[pet.form];
    pet.energy -= info.cost;
    state.readyAt = Date.now() + AGATHION_COOLDOWN * 1000;
    fusion = { form: pet.form, left: info.duration, shield: pet.form === 'stone' ? Math.ceil(P.stats.maxHp * .22) : 0 };
    if (pet.form === 'dew') { P.mp = Math.min(P.stats.maxMp, P.mp + P.stats.maxMp * .35); P.slowT = 0; }
    if (state.effects !== false) visual.cast(pet.form, info.color);
    sfx.play('equip');
    announce(info.fusion);
    save();
    return '';
  }

  function absorb(damage) {
    if (fusion?.form !== 'stone') return damage;
    const amount = Math.min(fusion.shield, damage);
    fusion.shield -= amount;
    if (!fusion.shield) fusion = null;
    return damage - amount;
  }

  function tick(dt) {
    if (fusion && ((fusion.left -= dt) <= 0 || P.dead)) fusion = null;
    visual.update(dt, active()?.form, !!fusion, state.effects !== false);
    refresh += dt;
    if (refresh < .5) return;
    const step = refresh;
    refresh = 0;
    const pet = active();
    if (pet && pet.energy < 100 && !P.dead && !(P.combatT > 0) && !G.dng && !G.castle
      && world.fires.some(f => Math.hypot(f.x - P.pos.x, f.z - P.pos.z) <= 5)) {
      recovering += step;
      if (recovering >= 1) { pet.energy = Math.min(100, pet.energy + 4); recovering -= 1; dirty = true; }
    } else recovering = 0;
    if (dirty) save();
    if (ui.isOpen('agathions')) panel.render();
  }

  inviteFirst();
  if (state.pets.first && (P.quests.st11?.s === 'done' || P.quests.h_w3?.s === 'done') && !state.pets.second) {
    grant('second', 'dew');
    if (state.mineKills < MINE_CORE_KILLS) { state.mineKills = MINE_CORE_KILLS; state.cores = Math.max(1, state.cores); }
  }
  const api = { state, active, cooldown, kill, quest, gather: n => grow(Math.min(16, 5 + n * 2)), summon, feedFruit, fruitCost, feed,
    ritualReason, ritual, castReason, cast, absorb, damageMultiplier: () => fusion?.form === 'spark' ? 1.18 : 1,
    toggleEffects: () => { state.effects = state.effects === false; save(); },
    tick, render: () => panel.render(), onClose: () => panel.onClose() };
  W.agathions = api;
  ui.g.agathions = () => api;
  const panel = agathionWindow(W, api);
  visual.show(active()?.form);
  W.recalc();
  save();
  return api;
}
