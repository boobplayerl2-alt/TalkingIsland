// Подписи добычи на земле и фильтр добычи.
// Вещи на земле подписаны всегда (цветом качества); Alt показывает и всё прочее: монеты, зелья, материалы.
// Щелчок по подписи ведёт героя к добыче. Клавиша G (или щелчок по плашке под Alt) переключает фильтр:
// отфильтрованные вещи не падают на землю, а сразу превращаются в монеты.
// Зовётся из js/game.js; читает G.drops из js/game/loot.js, оборачивает W.impl.spawnDrop.
import { QUALITY, MATS, ITEMS } from './data.js';

const KEY = 'talking-island-loot-filter';
export const FILTERS = [
  { name: 'Вся добыча', hide: () => false },
  { name: 'Без простых', hide: (it, cls) => it.q < 1 || (it.cls && it.cls !== cls) },
  { name: 'Только редкие и лучше', hide: (it, cls) => it.q < 2 || (it.cls && it.cls !== cls) },
];

export function initLootLabels(W) {
  const { G, P, ui, sfx } = W;
  let level = 0, alt = false;
  try { level = Math.min(FILTERS.length - 1, Math.max(0, +localStorage.getItem(KEY) || 0)); } catch { /* без хранилища */ }

  // ----- фильтр: вещь превращается в монеты, не долетев до земли -----
  const spawn = W.impl.spawnDrop;
  W.impl.spawnDrop = (kind, pos, payload) => {
    if (kind === 'item' && payload && !payload.bossReward && ITEMS[payload.base]?.price > 0 && FILTERS[level].hide(payload, P.clsId)) {
      return spawn('coins', pos, Math.max(3, Math.round(W.actions.itemValue(payload) * 0.6)));
    }
    return spawn(kind, pos, payload);
  };

  // ----- слой подписей -----
  const layer = document.createElement('div');
  layer.id = 'loot-labels';
  const chip = document.createElement('button');
  chip.type = 'button'; chip.id = 'loot-filter'; chip.className = 'hidden';
  document.getElementById('game').append(layer, chip);
  const pool = [];
  const label = (i) => {
    let b = pool[i];
    if (!b) {
      b = pool[i] = document.createElement('button'); b.type = 'button'; b.className = 'll';
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); e.preventDefault();
        const d = b._drop; if (!d) return;
        P.move.copy(d.obj.position); P.hasMove = true; P.attackTarget = null; P.interact = null; P.path = null; P.resting = null;
        sfx.play('click');
      });
      layer.appendChild(b);
    }
    return b;
  };
  const setChip = () => { chip.innerHTML = `Фильтр добычи: <b>${FILTERS[level].name}</b> <small>G</small>`; };
  const cycle = () => {
    level = (level + 1) % FILTERS.length;
    try { localStorage.setItem(KEY, String(level)); } catch { /* без хранилища */ }
    setChip(); ui.log(`Фильтр добычи: ${FILTERS[level].name}.`); sfx.play('click');
  };
  chip.addEventListener('click', cycle); setChip();

  const typing = (e) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  window.addEventListener('keydown', (e) => {
    if (typing(e)) return;
    if (e.key === 'Alt') { e.preventDefault(); alt = true; }
    else if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.metaKey) cycle();
  });
  window.addEventListener('keyup', (e) => { if (e.key === 'Alt') { e.preventDefault(); alt = false; } });
  window.addEventListener('blur', () => { alt = false; });

  const text = (d) => {
    if (d.kind === 'item') { const q = d.payload.q || 0; return [d.payload.name, d.payload.bossReward || ITEMS[d.payload.base]?.price === 0 ? '#ff9d42' : QUALITY[q][1], q]; }
    if (d.kind === 'coins') return [`${d.payload} монет`, '#e8c25a', -1];
    if (d.kind === 'potion') return [d.payload === 'hp' ? 'Зелье здоровья' : 'Зелье маны', d.payload === 'hp' ? '#ff8a7a' : '#8ab4ff', -1];
    return [`${MATS[d.payload.id]?.name ?? 'Материал'}${d.payload.n > 1 ? ` ×${d.payload.n}` : ''}`, '#9ad0c0', -1];
  };

  function update() {
    chip.classList.toggle('hidden', !alt);
    let n = 0;
    if (!P.dead) {
      const placed = [];
      for (const d of G.drops) {
        if (d.kind !== 'item' && !alt) continue;
        if (Math.abs(d.obj.position.x - P.pos.x) > 32 || Math.abs(d.obj.position.z - P.pos.z) > 26) continue;
        const s = ui.g.screenOf(d.obj.position, 1.4);
        if (!s.on) continue;
        const [t, color, q] = text(d), b = label(n++);
        b._drop = d;
        if (b._t !== t) { b.textContent = t; b._t = t; }
        b.style.color = color;
        b.classList.toggle('good', q >= 2);
        let y = s.y;                                        // подписи не налезают друг на друга: сдвигаем вверх
        for (const p of placed) if (Math.abs(p.x - s.x) < 90 && Math.abs(p.y - y) < 20) y = p.y - 21;
        placed.push({ x: s.x, y });
        b.style.transform = `translate(${s.x | 0}px, ${y | 0}px) translate(-50%, -100%)`;
        b.hidden = false;
      }
    }
    for (let i = n; i < pool.length; i++) { pool[i].hidden = true; pool[i]._drop = null; }
  }
  (W.ticks ??= []).push(update);
  W.lootFilter = { get level() { return level; }, set level(v) { level = v; setChip(); }, cycle, FILTERS };
}
