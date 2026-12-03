// Выбор героя в зале героев и общие мелкие помощники
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import { CONFIG, CLASSES } from '../data.js';
import { chooseHero } from '../lobby.js';

export async function initBase(W) {
  Object.assign(W.impl, { mulberry32 });


// Героя выбирают в зале героев (js/lobby.js): у каждого героя своё сохранение под своим ключом.
const HERO0 = await chooseHero();
const SAVE_KEY = HERO0.key ?? 'talking-island-save-v1'; W.SAVE_KEY = SAVE_KEY;
function readSave() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); return d && d.equip ? d : null; } catch { return null; } }
const SAVE0 = readSave();
const HERO = SAVE0 ? { cls: SAVE0.clsId ?? HERO0.cls ?? 'berserker', name: SAVE0.name ?? HERO0.name ?? CLASSES[SAVE0.clsId ?? 'berserker'].name } : HERO0; W.HERO = HERO;
document.getElementById('loading')?.classList.remove('hidden');
await new Promise((r) => setTimeout(r, 30));                // дать экрану показать «Мир загружается», мир строится не мгновенно
const rand = (a, b) => a + Math.random() * (b - a); W.rand = rand;
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z); W.dist2 = dist2;
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const city = CONFIG.city; W.city = city;
}
