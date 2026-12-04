// ============================================================================
//  ПРОФЕССИИ. На 10 уровне герой выбирает одну из двух ветвей своего класса, на 20 и 40 ветвь растёт дальше.
//  Каждая ступень даёт звание, постоянные прибавки (ключи как у древа талантов, js/talents.js) и новое умение.
//  Умения профессий описаны здесь же и добавляются в SKILLS (js/data.js). Логика: js/professions.js.
// ============================================================================

// Ступень: [звание, описание, прибавки, умение]
export const PROFS = {
  berserker: {
    warlord: { name: 'Путь вожака', short: 'Стойкость и толпа', color: '#d8a24a', ranks: [
      ['Вожак', 'Держит удар и ведёт за собой.', { hpPct: 0.1, defPct: 0.1 }, 'warcry'],
      ['Полководец', 'Сметает целые ряды врагов.', { dmgRed: 0.05, hpPct: 0.1, area: 0.1 }, 'shockwave'],
      ['Владыка битвы', 'Поле боя принадлежит ему.', { hpPct: 0.15, dmgRed: 0.06, killHp: 0.02 }, 'titanfall'],
    ] },
    butcher: { name: 'Путь мясника', short: 'Урон и кровь', color: '#d8503a', ranks: [
      ['Мясник', 'Каждый удар пьёт чужую кровь.', { atkPct: 0.12, leech: 0.01 }, 'bloodspin'],
      ['Палач', 'Добивает раненых одним ударом.', { crit: 0.06, critMult: 0.3, execute: 0.2 }, 'execution'],
      ['Жнец', 'Не знает усталости в сече.', { atkPct: 0.2, aspd: 0.12, leech: 0.015 }, 'reaping'],
    ] },
  },
  archer: {
    sniper: { name: 'Путь снайпера', short: 'Точность и криты', color: '#e8d27a', ranks: [
      ['Следопыт', 'Видит слабое место издалека.', { crit: 0.05, critMult: 0.25 }, 'piercer'],
      ['Снайпер', 'Одна стрела — один враг.', { atkPct: 0.12, bossDmg: 0.2 }, 'deadeye'],
      ['Око бури', 'Стрела, которую не остановить.', { crit: 0.08, critMult: 0.5 }, 'stormarrow'],
    ] },
    ranger: { name: 'Путь ловчего', short: 'Скорость и залпы', color: '#8fd08a', ranks: [
      ['Ловчий', 'Стреляет на бегу.', { aspd: 0.1, move: 0.06 }, 'multishot'],
      ['Ветрогон', 'Быстрее ветра и вдвое злее.', { dashCd: 0.25, area: 0.15, aspd: 0.08 }, 'windwalk'],
      ['Тень ветра', 'Буря из стрел вокруг себя.', { aspd: 0.15, skillDmg: 0.2 }, 'arrowstorm'],
    ] },
  },
  mage: {
    pyro: { name: 'Путь пламени', short: 'Огонь по площади', color: '#ff7a3a', ranks: [
      ['Пиромант', 'Огонь слушается с полуслова.', { skillDmg: 0.15 }, 'flamewave'],
      ['Повелитель пламени', 'Его пожар не гаснет.', { area: 0.15, skillDmg: 0.1 }, 'firestorm'],
      ['Архимаг огня', 'Обрушивает небо на землю.', { skillDmg: 0.25, critMult: 0.3 }, 'cataclysm'],
    ] },
    cryo: { name: 'Путь стужи', short: 'Холод и контроль', color: '#8fd0ff', ranks: [
      ['Криомант', 'Сковывает врагов холодом.', { stunDur: 0.25, mpPct: 0.15 }, 'icelance'],
      ['Ледяной чародей', 'Лёд — и щит, и оружие.', { dmgRed: 0.06, cdr: 0.08 }, 'blizzard'],
      ['Архимаг стужи', 'Там, где он прошёл, замирает всё.', { stunDmg: 0.3, skillDmg: 0.2 }, 'absolutezero'],
    ] },
  },
  paladin: {
    templar: { name: 'Путь храмовника', short: 'Защита и лечение', color: '#fff0b0', ranks: [
      ['Храмовник', 'Свет хранит его в бою.', { defPct: 0.15, hpPct: 0.08 }, 'holyshield'],
      ['Страж веры', 'Раны затягиваются на глазах.', { dmgRed: 0.07, hpRegen: 0.003 }, 'judgement'],
      ['Небесный щит', 'Его не сломить.', { hpPct: 0.2, defPct: 0.2 }, 'aegis'],
    ] },
    inquisitor: { name: 'Путь карателя', short: 'Кара светом', color: '#ffc85a', ranks: [
      ['Каратель', 'Свет в его руках жжёт.', { atkPct: 0.12, crit: 0.04 }, 'smite'],
      ['Инквизитор', 'Бьёт оглушённых без жалости.', { skillDmg: 0.15, stunDmg: 0.2 }, 'crusade'],
      ['Светоносец', 'Несёт рассвет тем, кто во тьме.', { atkPct: 0.2, bossDmg: 0.25 }, 'dawn'],
    ] },
  },
  druid: {
    warden: { name: 'Путь хранителя', short: 'Живучесть и корни', color: '#9ad87a', ranks: [
      ['Хранитель рощи', 'Кора крепче брони.', { hpPct: 0.1, hpRegen: 0.002 }, 'barkskin'],
      ['Древень', 'Корни держат врага на месте.', { dmgRed: 0.05, buffDur: 0.2 }, 'entangle'],
      ['Сердце леса', 'Сам лес встаёт за него.', { hpPct: 0.15, killHp: 0.02 }, 'worldtree'],
    ] },
    storm: { name: 'Путь грозы', short: 'Молнии и урон', color: '#b8c8ff', ranks: [
      ['Шаман бурь', 'Зовёт молнию в ладонь.', { skillDmg: 0.12, crit: 0.03 }, 'lightning'],
      ['Громовержец', 'Гром валит врагов с ног.', { area: 0.15, cdr: 0.06 }, 'thunderclap'],
      ['Голос грозы', 'Само небо отвечает ему.', { skillDmg: 0.25, critMult: 0.25 }, 'tempest'],
    ] },
  },
};

// Умения профессий: learn.prof — ветвь, learn.rank — ступень (1–3)
const S = (cls, prof, rank, o) => ({ cls, learn: { prof, rank }, ...o });
export const PROF_SKILLS = {
  // Берсерк
  warcry: S('berserker', 'warlord', 1, { name: 'Боевой клич', icon: 'rage', type: 'buff', cd: 35, mp: 30, time: 10, atk: 0.2, heal: 0.25, color: 0xffc86a, desc: 'Лечит 25% здоровья и на 10 секунд даёт +20% к урону.' }),
  shockwave: S('berserker', 'warlord', 2, { name: 'Ударная волна', icon: 'earthshatter', type: 'cone', cd: 10, mp: 40, mult: 3.0, range: 11, angle: 1.3, stun: 1.5, desc: 'Волна от удара по земле рвёт строй врагов перед героем и оглушает.' }),
  titanfall: S('berserker', 'warlord', 3, { name: 'Падение титана', icon: 'earthshatter', type: 'ground', cd: 20, mp: 70, mult: 6.0, radius: 8, castRange: 12, delay: 0.7, stun: 2, desc: 'Прыжок-удар по огромной области под курсором.' }),
  bloodspin: S('berserker', 'butcher', 1, { name: 'Кровавый вихрь', icon: 'whirlwind', type: 'spin', cd: 10, mp: 30, mult: 0.9, radius: 5.5, hits: 7, interval: 0.18, desc: 'Семь быстрых ударов по кругу.' }),
  execution: S('berserker', 'butcher', 2, { name: 'Казнь', icon: 'cleave', type: 'cone', cd: 9, mp: 36, mult: 5.5, range: 4.8, angle: 1.0, desc: 'Тяжёлый удар по врагам прямо перед героем.' }),
  reaping: S('berserker', 'butcher', 3, { name: 'Жатва', icon: 'whirlwind', type: 'spin', cd: 16, mp: 60, mult: 1.3, radius: 8, hits: 8, interval: 0.2, desc: 'Восемь широких взмахов: всё вокруг падает, как колосья.' }),
  // Лучник
  piercer: S('archer', 'sniper', 1, { fx: 'arrow', name: 'Бронебойная стрела', icon: 'charge', type: 'cone', cd: 6, mp: 24, mult: 3.2, range: 22, angle: 0.22, color: 0xffe9a8, desc: 'Тяжёлая стрела летит далеко и пробивает всех на линии.' }),
  deadeye: S('archer', 'sniper', 2, { fx: 'wind', name: 'Мёртвый глаз', icon: 'rage', type: 'buff', cd: 40, mp: 35, time: 10, atk: 0.5, haste: 0.1, color: 0xffe9a8, desc: 'На 10 секунд: +50% к урону.' }),
  stormarrow: S('archer', 'sniper', 3, { fx: 'arrow', name: 'Стрела бури', icon: 'earthshatter', type: 'ground', cd: 18, mp: 60, mult: 6.5, radius: 7, castRange: 20, delay: 0.6, stun: 1, color: 0xbfe3ff, desc: 'Стрела с громом бьёт по области вдали.' }),
  multishot: S('archer', 'ranger', 1, { fx: 'arrow', name: 'Мультивыстрел', icon: 'cleave', type: 'cone', cd: 6, mp: 22, mult: 2.2, range: 13, angle: 2.2, color: 0xffd27a, desc: 'Семь стрел почти полукругом.' }),
  windwalk: S('archer', 'ranger', 2, { fx: 'wind', name: 'Шаг ветра', icon: 'dash', type: 'charge', cd: 6, mp: 20, mult: 1.6, length: 14, width: 3, color: 0xbfe3ff, desc: 'Длинный рывок сквозь врагов с уроном по пути.' }),
  arrowstorm: S('archer', 'ranger', 3, { fx: 'arrow', name: 'Буря стрел', icon: 'whirlwind', type: 'spin', cd: 16, mp: 60, mult: 1.1, radius: 9, hits: 8, interval: 0.22, color: 0xffe9a8, desc: 'Стрелы сыплются на всех вокруг героя. Можно двигаться.' }),
  // Маг
  flamewave: S('mage', 'pyro', 1, { fx: 'fire', name: 'Огненная волна', icon: 'cleave', type: 'cone', cd: 7, mp: 28, mult: 2.6, range: 10, angle: 1.6, color: 0xff7a2a, desc: 'Стена пламени перед магом.' }),
  firestorm: S('mage', 'pyro', 2, { fx: 'fire', name: 'Огненный смерч', icon: 'whirlwind', type: 'spin', cd: 14, mp: 50, mult: 1.2, radius: 7, hits: 6, interval: 0.25, color: 0xff5a2a, desc: 'Кольцо огня кружит вокруг мага.' }),
  cataclysm: S('mage', 'pyro', 3, { fx: 'fire', name: 'Катаклизм', icon: 'meteor', type: 'ground', cd: 24, mp: 90, mult: 8.0, radius: 10, castRange: 16, delay: 1.0, stun: 1.5, color: 0xff4a1a, desc: 'Огненный дождь на огромную область.' }),
  icelance: S('mage', 'cryo', 1, { fx: 'frost', name: 'Ледяное копьё', icon: 'frostwave', type: 'cone', cd: 5, mp: 22, mult: 3.0, range: 16, angle: 0.3, stun: 0.8, color: 0x9fd8ff, desc: 'Копьё льда пробивает и замораживает.' }),
  blizzard: S('mage', 'cryo', 2, { fx: 'frost', name: 'Метель', icon: 'whirlwind', type: 'spin', cd: 14, mp: 48, mult: 0.85, radius: 8, hits: 8, interval: 0.25, color: 0xbfe8ff, desc: 'Ледяной ветер вокруг мага.' }),
  absolutezero: S('mage', 'cryo', 3, { fx: 'frost', name: 'Абсолютный ноль', icon: 'frostwave', type: 'ground', cd: 22, mp: 85, mult: 6.0, radius: 9, castRange: 15, delay: 0.7, stun: 3, color: 0xdff4ff, desc: 'Всё в области замерзает на три секунды.' }),
  // Паладин
  holyshield: S('paladin', 'templar', 1, { fx: 'holy', name: 'Святой щит', icon: 'toughness', type: 'buff', cd: 35, mp: 30, time: 12, atk: 0.1, heal: 0.3, color: 0xfff0b0, desc: 'Лечит 30% здоровья и на 12 секунд даёт +10% к урону.' }),
  judgement: S('paladin', 'templar', 2, { fx: 'holy', name: 'Суд', icon: 'lighthammer', type: 'ground', cd: 12, mp: 40, mult: 4.0, radius: 6, castRange: 12, delay: 0.5, stun: 2, color: 0xffe08a, desc: 'Столп света бьёт по области и надолго оглушает.' }),
  aegis: S('paladin', 'templar', 3, { fx: 'holy', name: 'Эгида', icon: 'blessing', type: 'buff', cd: 50, mp: 60, time: 15, atk: 0.3, haste: 0.2, heal: 0.6, color: 0xfff0b0, desc: 'Лечит 60% здоровья и на 15 секунд даёт +30% к урону и скорость.' }),
  smite: S('paladin', 'inquisitor', 1, { fx: 'holy', name: 'Кара', icon: 'shieldbash', type: 'cone', cd: 5, mp: 22, mult: 3.2, range: 6, angle: 1.2, stun: 0.6, color: 0xffe08a, desc: 'Удар светом перед собой.' }),
  crusade: S('paladin', 'inquisitor', 2, { fx: 'holy', name: 'Крестовый натиск', icon: 'onslaught', type: 'charge', cd: 9, mp: 36, mult: 3.0, length: 14, width: 4, color: 0xfff0b0, desc: 'Широкий рывок, сметающий всех на пути.' }),
  dawn: S('paladin', 'inquisitor', 3, { fx: 'holy', name: 'Рассвет', icon: 'consecrate', type: 'spin', cd: 18, mp: 65, mult: 1.4, radius: 9, hits: 6, interval: 0.25, color: 0xffe08a, desc: 'Волны света во все стороны.' }),
  // Друид
  barkskin: S('druid', 'warden', 1, { fx: 'holy', name: 'Дубовая кора', icon: 'toughness', type: 'buff', cd: 35, mp: 30, time: 12, atk: 0.15, heal: 0.3, color: 0xa8f08a, desc: 'Лечит 30% здоровья и на 12 секунд даёт +15% к урону.' }),
  entangle: S('druid', 'warden', 2, { fx: 'wind', name: 'Путы', icon: 'rootgrasp', type: 'ground', cd: 12, mp: 40, mult: 2.5, radius: 7, castRange: 14, delay: 0.4, stun: 2.5, color: 0x6fbf5a, desc: 'Корни держат врагов в области.' }),
  worldtree: S('druid', 'warden', 3, { fx: 'wind', name: 'Мировое древо', icon: 'grovepower', type: 'spin', cd: 18, mp: 60, mult: 1.2, radius: 9, hits: 6, interval: 0.3, color: 0x8fe07a, desc: 'Ветви хлещут всех вокруг друида.' }),
  lightning: S('druid', 'storm', 1, { fx: 'arcane', name: 'Молния', icon: 'thornbolt', type: 'ground', cd: 4, mp: 20, mult: 2.8, radius: 3.5, castRange: 16, delay: 0.15, color: 0xb8c8ff, desc: 'Молния в точку под курсором.' }),
  thunderclap: S('druid', 'storm', 2, { fx: 'arcane', name: 'Раскат грома', icon: 'cleave', type: 'cone', cd: 9, mp: 36, mult: 3.0, range: 9, angle: 2.0, stun: 1, color: 0xd8e0ff, desc: 'Гром перед друидом сбивает с ног.' }),
  tempest: S('druid', 'storm', 3, { fx: 'arcane', name: 'Буря', icon: 'thornstorm', type: 'ground', cd: 22, mp: 85, mult: 7.5, radius: 11, castRange: 16, delay: 0.9, stun: 1.5, color: 0xb8c8ff, desc: 'Гроза над огромной областью.' }),
};
// значки умений профессий берутся у похожих умений (js/icons.js)
export const PROF_ICONS = Object.fromEntries(Object.entries(PROF_SKILLS).map(([id, s]) => [id, s.icon]));

// Прибавки профессии героя: суммы всех пройденных ступеней ветви
export function profMods(P) {
  const out = {}, p = P?.prof, br = p && PROFS[P.clsId]?.[p.branch];
  if (!br) return out;
  for (let i = 0; i < Math.min(p.rank, 3); i++) for (const [k, v] of Object.entries(br.ranks[i][2])) out[k] = (out[k] || 0) + v;
  return out;
}
export const profTitle = (P) => { const p = P?.prof, br = p && PROFS[P.clsId]?.[p.branch]; return br ? br.ranks[Math.min(p.rank, 3) - 1][0] : null; };
// Можно ли иметь умение: умения профессий — только своей ветви и пройденной ступени
export function profSkillOk(id, P) {
  const l = PROF_SKILLS[id]?.learn;
  return !l || (P?.prof?.branch === l.prof && P.prof.rank >= l.rank);
}
