// Перенос одного героя в новый слот зала. Формат файла не привязан к ключам аккаунта.
import { CLASSES, ITEMS, EQUIP_SLOTS, SKILLS, QUESTS, MAX_LEVEL, QUALITY } from './data.js';
import { MAX_HEROES } from './lobby.js';
import { validAgathionSave } from './agathion-data.js';
import { STAT_TEXT } from './talents.js';
import { PROFS } from './prof-data.js';

const FORMAT = 'talking-island-hero';
const ROSTER = 'talking-island-roster-v1';
const LEGACY = 'talking-island-save-v1';
const fields = ['xp', 'sp', 'coins', 'hpPotions', 'mpPotions'];
const stats = ['atk', 'def', 'hp', 'mp', 'crit'];
const int = (n, lo = 0, hi = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const record = (obj) => !!obj && typeof obj === 'object' && !Array.isArray(obj);

export function readHeroFile(text, dailyIds) {
  const verify = (ok) => { if (!ok) throw Error('Файл героя повреждён или сохранён в неподдерживаемой версии.'); };
  let file;
  try { file = JSON.parse(text); } catch { verify(false); }
  const d = file?.hero;
  verify(file?.format === FORMAT && file.version === 1 && record(d));
  verify(Object.hasOwn(CLASSES, d.clsId) && int(d.level, 1, MAX_LEVEL) && fields.every(k => int(d[k])));
  verify(typeof d.name === 'string' && d.name.length <= 16 && !!d.name.trim() && !/[\u0000-\u001f]/.test(d.name));
  verify(Array.isArray(d.bag) && d.bag.length <= 100 && record(d.equip) && Object.keys(d.equip).every(k => EQUIP_SLOTS.includes(k)));
  const uids = new Set();
  function item(it, slot) {
    if (it == null && slot) return null;
    verify(record(it) && Object.hasOwn(ITEMS, it.base));
    const b = ITEMS[it.base];
    verify(int(it.uid, 1) && !uids.has(it.uid) && int(it.q, 0, QUALITY.length - 1) && int(it.up, 0, 100));
    verify(!slot || ((slot.startsWith('ring') ? 'ring' : slot) === b.slot && (!b.cls || b.cls === d.clsId)));
    verify(stats.every(key => typeof it[key] === 'number' && Number.isFinite(it[key]) && it[key] >= 0));
    uids.add(it.uid);
    const mods = Array.isArray(it.mods) ? it.mods.slice(0, 4).filter(m => record(m) && Object.hasOwn(STAT_TEXT, m.k) && Number.isFinite(m.v) && Math.abs(m.v) <= 1000).map(m => ({ k: m.k, v: m.v })) : null;
    const name = typeof it.name === 'string' && it.name.length <= 60 && !/[\u0000-\u001f<>&]/.test(it.name) ? it.name : b.name;   // имя со свойствами (js/affixes.js)
    return { uid: it.uid, base: it.base, slot: b.slot, name: mods?.length ? name : b.name, cls: b.cls, level: b.level, q: it.q, up: it.up,
      ...Object.fromEntries(stats.map(key => [key, it[key]])), ...(mods?.length ? { mods } : {}), ...(mods?.length && it.baseName ? { baseName: b.name } : {}) };
  }
  verify(Array.isArray(d.skills) && d.skills.every(k => Object.hasOwn(SKILLS, k)));
  verify(Array.isArray(d.bar) && d.bar.length <= 12 && d.bar.every(k => k === null || Object.hasOwn(SKILLS, k)));
  verify(record(d.quests) && Object.entries(d.quests).every(([k, v]) => Object.hasOwn(QUESTS, k) && record(v) && ['active', 'ready', 'done'].includes(v.s) && int(v.n)));
  for (const key of ['mats', 'bossKills', 'bossWeapons', 'portals', 'bossNext', 'trials', 'crafts', 'daily', 'rift', 'rogue', 'prof']) {
    verify(d[key] === undefined || record(d[key]));
  }
  if (d.crafts) verify(['wood','fish','herb','mine'].every(k => record(d.crafts[k]) && int(d.crafts[k].lv,1) && int(d.crafts[k].xp)));
  if (d.prof) verify(record(d.prof) && Object.hasOwn(PROFS[d.clsId] ?? {}, d.prof.branch) && int(d.prof.rank, 1, 3));      // профессия: js/prof-data.js
  if (d.daily?.tasks) verify(Array.isArray(d.daily.tasks) && d.daily.tasks.every(t => record(t) && typeof t.id === 'string' && (!dailyIds || dailyIds.has(t.id)) && int(t.n)));
  if (d.daily?.achievements) verify(record(d.daily.achievements.progress) && record(d.daily.achievements.claimed));
  if (d.agathions !== undefined) verify(validAgathionSave(d.agathions));
  const hero = { ...d, bag: d.bag.map(it => item(it)), equip: Object.fromEntries(Object.entries(d.equip).map(([k, it]) => [k, item(it, k)])) };
  hero.untracked = Array.isArray(d.untracked) ? d.untracked.filter(k => Object.hasOwn(QUESTS, k)) : [];
  return hero;
}

function rosterEntry(hero) {
  const id = 'h' + Array.from(crypto.getRandomValues(new Uint8Array(7)), b => b.toString(16).padStart(2, '0')).join('');
  return { id, key: `${LEGACY}:${id}`, name: hero.name, cls: hero.clsId };
}

export function initSaveFile(W) {
  const { SAVE_KEY, ui } = W;
  const menu = document.getElementById('menu');
  const file = document.createElement('input');
  file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
  document.getElementById('game').append(file);
  const add = (name, action) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = name;
    b.addEventListener('click', action); menu.insertBefore(b, menu.querySelector('hr'));
  };
  const report = (error) => ui.banner(error.message || 'Не удалось прочитать файл героя.');

  add('Сохранить в файл', () => {
    try {
      W.save();
      const hero = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!hero?.equip) throw Error('Сохранение героя недоступно.');
      const url = URL.createObjectURL(new Blob([JSON.stringify({ format: FORMAT, version: 1, hero }, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url; link.download = `Говорящий остров — ${hero.name.replace(/[\\/:*?"<>|]/g, '_')}.json`;
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { report(error); }
  });
  add('Загрузить из файла', () => file.click());
  file.addEventListener('change', async () => {
    const selected = file.files[0]; file.value = '';
    if (!selected) return;
    try {
      if (selected.size > 1024 * 1024) throw Error('Файл героя слишком большой.');
      const dailyIds = W.daily?.pool && new Set(W.daily.pool.map(t => t.id));
      const hero = readHeroFile(await selected.text(), dailyIds);
      W.save();
      const roster = JSON.parse(localStorage.getItem(ROSTER)) ?? { list: [], active: null, last: null };
      if (!Array.isArray(roster.list)) throw Error('Список героев недоступен.');
      const incoming = rosterEntry(hero), writes = new Map(), current = localStorage.getItem(SAVE_KEY);
      if (current) {
        const now = JSON.parse(current), active = roster.list.find(h => h.id === roster.active);
        const backup = active ?? rosterEntry(now);
        if (!active && now?.equip) roster.list.push(backup);
        if (now?.equip) writes.set(backup.key, current);
      }
      if (roster.list.length >= MAX_HEROES) throw Error('В зале героев нет свободного места для импорта.');
      roster.list.push(incoming);
      roster.active = roster.last = incoming.id;
      writes.set(incoming.key, JSON.stringify(hero));
      writes.set(SAVE_KEY, JSON.stringify(hero));
      writes.set(ROSTER, JSON.stringify(roster));
      const written = [];
      try {
        for (const [key, value] of writes) {
          const previous = localStorage.getItem(key);
          localStorage.setItem(key, value);
          written.push([key, previous]);
        }
      } catch {
        for (const [key, previous] of written.reverse()) {
          if (previous === null) localStorage.removeItem(key); else localStorage.setItem(key, previous);
        }
        throw Error('Не удалось записать героя в хранилище браузера.');
      }
      location.reload();
    } catch (error) { report(error); }
  });
}
