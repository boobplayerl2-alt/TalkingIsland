// Разломы: бесконечный спуск. Каждый уровень — одно из подземелий (js/dungeon.js) с новым набором врагов,
// элитой и стражем разлома; на всё даётся время. Пройдя уровень, герой выбирает: глубже или в город.
// Рекорд — самый глубокий пройденный уровень: свой (P.rift), таблица этого компьютера (localStorage) и общий рейтинг сервера.
// Вход: окно «Подземелья» (js/castle.js) зовёт W.rift.card() и W.rift.enter().
import { QUALITY, CONFIG, CLASSES, rollGear } from './data.js';
import { fmtTime } from './trials.js';
import { online, riftGet, riftPost } from './net.js';
import { art } from './icons.js';

const KEY = 'talking-island-rifts-v1';
const LAYOUTS = ['bones', 'mines'];
const BOSSES = ['bonelord', 'forgelord'];
export const riftLimit = (level) => 210 + 10 * Math.min(level, 12);          // секунд на уровень
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function loadRiftBoard() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(d) ? d.filter((r) => r && Number.isInteger(r.level)) : []; } catch { return []; }
}
function saveRiftBoard(list) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50))); } catch { /* без хранилища */ } }

export function initRifts(W) {
  const { P, ui, sfx } = W;
  let run = null;                 // { level, cleared, time, backPos, layout }
  let serverBoard = null, loading = false;

  // ----- окно итога уровня -----
  const box = document.createElement('div');
  box.className = 'skin-panel riveted rift-result'; box.style.display = 'none';
  document.getElementById('game').appendChild(box);
  box.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a; if (!a) return;
    box.style.display = 'none'; sfx.play('click');
    if (a === 'deeper') next(); else W.dungeon.exit();
  });

  function enter() {
    if (W.G.dng) return;
    run = { level: 0, cleared: 0, time: 0, backPos: { x: P.pos.x, z: P.pos.z }, layout: null };
    next();
  }
  async function next() {
    if (!run) return;
    run.level++;
    const layout = LAYOUTS[(Math.random() * LAYOUTS.length) | 0], boss = BOSSES[(Math.random() * BOSSES.length) | 0];
    const rift = { level: run.level, limit: riftLimit(run.level), boss, onWin, onFail, onExit };
    run.switching = true;
    if (W.G.dng) W.dungeon.exit(true);                      // переход между уровнями: без возврата в город
    run.switching = false;
    run.layout = layout;
    await W.dungeon.enter('normal', layout, { rift, backPos: run.backPos });
    if (!W.G.dng) { run = null; return; }                    // не удалось войти (нет моделей)
    W.vfx?.kick?.(0.5); sfx.play('bossintro');
  }

  function reward(level) {
    const parts = [], coins = 60 + 70 * level;
    P.coins += coins; parts.push(`${art('coins')}${coins}`);
    W.gainXp(Math.round(40 * level * Math.max(1, P.level / 2)), level >= 3 ? 5 : 0);
    if (level >= 2 || Math.random() < 0.5) {
      const g = rollGear(Math.min(P.level + 1, 40), P.clsId);
      if (g) {
        const it = W.makeItem(g.id, Math.min(3, Math.max(g.q, 1 + Math.floor(level / 3))));
        if (P.bag.length < CONFIG.bagSize) { P.bag.push(it); parts.push(`<span style="color:${QUALITY[it.q][1]}">${esc(it.name)}</span>`); }
        else { const c = W.actions.itemValue(it); P.coins += c; parts.push(`${esc(it.name)} (сумка полна, продано за ${c})`); }
      }
    }
    return parts;
  }
  function onWin(sec) {
    run.cleared = run.level; run.time += sec;
    const parts = reward(run.level);
    const best = (P.rift?.best || 0) < run.level;
    P.rift = { best: Math.max(P.rift?.best || 0, run.level), time: best ? Math.round(run.time) : P.rift?.time };
    W.save(); ui.refresh();
    sfx.play('bossdown'); ui.banner(`Разлом ${run.level} закрыт`);
    box.innerHTML = `<h3>Разлом ${run.level} закрыт</h3><p>За ${fmtTime(sec)} · всего ${fmtTime(run.time)}${best ? ' · <b>личный рекорд</b>' : ''}</p>
      <div class="rift-reward">${parts.map((p) => `<span>${p}</span>`).join('')}</div>
      <p class="muted small">Следующий уровень: больше врагов, сильнее элита, ${fmtTime(riftLimit(run.level + 1))} на всё.</p>
      <div class="acts"><button type="button" class="btn" data-a="city">В город</button><button type="button" class="btn gold" data-a="deeper">Глубже: уровень ${run.level + 1}</button></div>`;
    box.style.display = 'block';
  }
  function onFail() {
    sfx.play('horn'); ui.banner('Время вышло: разлом схлопнулся');
    ui.log(`Разлом ${run.level} не удержан. ${run.cleared ? `Пройдено уровней: ${run.cleared}.` : ''}`);
    setTimeout(() => { if (W.G.dng) W.dungeon.exit(); }, 1800);
  }
  // забег закончился: выход по лестнице, гибель или провал
  function onExit() {
    if (!run || run.switching) return;
    box.style.display = 'none';
    const r = run; run = null;
    if (!r.cleared) return;
    const rec = { hero: P.name, cls: P.clsId, hlv: P.level, level: r.cleared, time: Math.round(r.time), date: Date.now() };
    const list = loadRiftBoard(); list.push(rec); list.sort((a, b) => b.level - a.level || a.time - b.time); saveRiftBoard(list);
    const place = list.indexOf(rec) + 1;
    ui.log(`Забег по разломам: пройдено уровней ${r.cleared} за ${fmtTime(r.time)}. Место в таблице этого компьютера: ${place}.`);
    if (online) riftPost(rec).then((x) => { if (x?.place) ui.log(`Разломы: место в общем рейтинге сервера ${x.place}.`); serverBoard = null; });
  }

  // ----- карточка в окне «Подземелья» -----
  const rows = (list) => list.slice(0, 5).map((r, i) => `<tr${r.hero === P.name ? ' class="me"' : ''}><td>${i + 1}</td><td>${esc(r.hero)}</td><td>${esc(CLASSES[r.cls]?.name ?? '')}</td><td><b>${r.level}</b></td><td>${fmtTime(r.time)}</td></tr>`).join('');
  function card(here, rerender) {
    if (online && !serverBoard && !loading) { loading = true; riftGet().then((b) => { serverBoard = b ?? []; loading = false; rerender?.(); }); }
    const local = loadRiftBoard(), list = online && serverBoard?.length ? serverBoard : local;
    const can = here && !W.G.dng;
    return `<section class="skin-well trial rift-card">
      <header><h4>Разломы</h4><span>бесконечный спуск · соло</span></header>
      <p>Уровень за уровнем: случайные залы, враги обоих подземелий вперемешку, элита и страж разлома. На уровень даётся от ${fmtTime(riftLimit(1))}. После каждого уровня — награда и выбор: глубже или в город.</p>
      <p class="rift-best">${P.rift?.best ? `Ваш рекорд: <b>уровень ${P.rift.best}</b>${P.rift.time ? ` · ${fmtTime(P.rift.time)}` : ''}` : 'Вы ещё не проходили разломы.'}</p>
      ${list.length ? `<table class="siege-board rift-board"><thead><tr><th>#</th><th>Герой</th><th>Класс</th><th>Уровень</th><th>Время</th></tr></thead><tbody>${rows(list)}</tbody></table><p class="board-foot">${online && serverBoard?.length ? 'Все игроки сервера' : 'Герои этого компьютера'}</p>` : ''}
      <div class="trial-go"><button type="button" class="btn gold" data-a="rift" ${can ? '' : 'disabled'}>Открыть разлом</button><span>${can ? '' : 'Вход в городе.'}</span></div>
    </section>`;
  }

  W.rift = { enter, next, card, get run() { return run; } };
  return W.rift;
}
