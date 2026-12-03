// Поступательное развитие героя использует события ежедневных заданий.
import { art } from './icons.js';

const series = {
  kill: ['Победы в бою', 'attack', [25, 100, 500]],
  boss: ['Боссы острова', 'bossquest', [1, 5, 15]],
  gather: ['Ресурсы промыслов', 'wood', [10, 50, 200]],
  coins: ['Монеты с добычи', 'coins', [300, 1500, 6000]],
  forge: ['Попытки заточки', 'smith', [3, 12, 35]],
  portal: ['Перемещения порталами', 'teleport', [3, 15, 50]],
  skel: ['Скелеты в чертогах', 'boss-bonelord', [25, 100, 300]],
  dng_boss: ['Победы над Повелителем костей', 'boss-bonelord', [1, 3, 7]],
  castle_wave: ['Волны за один забег', 'gate', [3, 6, 10]],
  castle_win: ['Победы в защите замка', 'home', [1, 3, 7]],
};
export const ACHIEVEMENTS = Object.entries(series).flatMap(([kind, [name, icon, goals]]) =>
  goals.map((goal, tier) => ({ id: `${kind}_${tier + 1}`, kind, name, icon, goal, reward: [80, 190, 450][tier] }))
);

export function initAchievements(W) {
  const { P, ui, sfx } = W;
  const archive = P.daily.achievements ??= { progress: {}, claimed: {} };
  const { progress, claimed } = archive;
  const menu = document.getElementById('menu');
  const entry = document.createElement('button');
  entry.type = 'button';
  entry.innerHTML = `${art('bossquest', 'flat')}Достижения`;
  menu.insertBefore(entry, menu.querySelector('hr'));
  const win = document.createElement('dialog');
  win.id = 'achievements';
  win.className = 'skin-panel';
  win.setAttribute('aria-label', 'Достижения');
  win.style.cssText = 'position:fixed;inset:0;margin:auto;width:min(37em,92vw);max-height:82vh;color:#f1e4c9;padding:1em;overflow:auto;pointer-events:auto;';
  document.getElementById('game').append(win);
  win.addEventListener('keydown', (ev) => ev.stopPropagation());

  const count = (a) => Math.min(progress[a.kind] ?? 0, a.goal);
  function draw() {
    const earned = ACHIEVEMENTS.filter(a => count(a) === a.goal).length;
    win.innerHTML = `<header style="display:flex;align-items:center;justify-content:space-between"><h3>Достижения · ${earned}/${ACHIEVEMENTS.length}</h3>
      <button type="button" class="x" data-ach-close aria-label="Закрыть">${art('close', 'flat')}</button></header>` +
      ACHIEVEMENTS.map(a => `<div class="q" style="display:grid;grid-template-columns:2em 1fr auto;align-items:center;gap:.45em;padding:.35em 0">
        ${art(a.icon)}<span><b>${a.name}</b> <small>${count(a)}/${a.goal}</small></span>
        <button type="button" class="btn" data-ach="${a.id}" ${count(a) < a.goal || claimed[a.id] ? 'disabled' : ''}>
          ${claimed[a.id] ? 'Получено' : `Забрать ${a.reward} монет`}</button></div>`).join('');
  }
  entry.onclick = () => { ui.closeAll?.(); W.daily.hide(); menu.classList.add('hidden'); draw(); win.showModal(); };
  win.addEventListener('click', (ev) => {
    const button = ev.target.closest('button');
    if (button?.hasAttribute('data-ach-close')) { win.close(); return; }
    const a = ACHIEVEMENTS.find(candidate => candidate.id === button?.dataset.ach);
    if (!a || count(a) < a.goal || claimed[a.id]) return;
    claimed[a.id] = true; P.coins += a.reward;
    W.save(); ui.refresh(); sfx.play('quest'); draw();
  });
  const trackDaily = W.daily.track;
  W.daily.track = (kind, n = 1, isMax = false) => {
    trackDaily(kind, n, isMax);
    if (!Object.hasOwn(series, kind) || !Number.isFinite(n) || n <= 0) return;
    const old = progress[kind] ?? 0, value = isMax ? Math.max(old, n) : old + n;
    if (old === value) return;
    progress[kind] = value;
    if (ACHIEVEMENTS.some(a => a.kind === kind && old < a.goal && value >= a.goal)) {
      ui.log(`Открыто достижение: <b>${series[kind][0]}</b>. Награда ждёт в меню.`);
      W.save();
    }
    if (win.open) draw();
  };
}
