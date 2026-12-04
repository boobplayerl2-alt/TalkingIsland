// ============================================================================
//  ЕЖЕДНЕВНОЕ: награды за вход (неделя подряд) и три задания дня.
//  Новый день начинается в полночь по часам игрока. Пропущенный день начинает серию входов заново.
//  Задания выбираются из POOL по дате и имени героя: два обычных и одно трудное, по уровню героя.
//  За все три задания открывается «Сундук дня».
//  События приходят из движка: W.daily.track(вид, сколько, максимум?) — см. kind в POOL.
//  Состояние лежит в P.daily и сохраняется вместе с героем (js/game/state.js, SAVED).
// ============================================================================
import { art } from './icons.js';
import { CONFIG, QUALITY, rollGear } from './data.js';

// kind: kill — любой враг; gather — ресурс с промысла; coins — монеты с добычи; forge — попытка заточки;
// portal — перемещение порталом; boss — босс острова; skel — скелет в Костяных чертогах; dng_boss — Повелитель костей;
// castle_wave — сколько волн отбито в одном забеге «Защиты замка» (берётся лучший); castle_win — победа в «Защите замка».
// min — с какого уровня героя задание может выпасть; hard — трудное (одно в день).
const POOL = [
  { id: 'kill30', kind: 'kill', goal: 30, text: 'Одолейте 30 врагов', icon: 'attack', reward: { coins: 120, xp: 150 } },
  { id: 'gather8', kind: 'gather', goal: 8, text: 'Добудьте 8 ресурсов промыслом', icon: 'wood', reward: { coins: 100, hp: 2 } },
  { id: 'coins250', kind: 'coins', goal: 250, text: 'Соберите 250 монет с добычи', icon: 'coins', reward: { shard: 3, xp: 120 } },
  { id: 'forge2', kind: 'forge', goal: 2, text: 'Дважды заточите оружие у кузнеца', icon: 'smith', reward: { shard: 4 }, min: 3 },
  { id: 'portal2', kind: 'portal', goal: 2, text: 'Дважды переместитесь порталом', icon: 'teleport', reward: { coins: 150, mp: 2 }, min: 3 },
  { id: 'skel40', kind: 'skel', goal: 40, text: 'Повергните 40 скелетов в Костяных чертогах', icon: 'boss-bonelord', reward: { coins: 200, xp: 300 }, min: 4 },
  { id: 'wave5', kind: 'castle_wave', goal: 5, max: true, text: 'Отбейте 5 волн за один забег «Защиты замка»', icon: 'gate', reward: { coins: 220, xp: 300 }, min: 4 },
  { id: 'kill80', kind: 'kill', goal: 80, text: 'Одолейте 80 врагов', icon: 'attack', hard: true, reward: { coins: 260, shard: 4 } },
  { id: 'boss1', kind: 'boss', goal: 1, text: 'Победите любого босса острова', icon: 'bossquest', hard: true, reward: { coins: 300, shard: 5 }, min: 3 },
  { id: 'dngboss', kind: 'dng_boss', goal: 1, text: 'Одолейте Повелителя костей', icon: 'boss-bonelord', hard: true, reward: { coins: 350, shard: 6 }, min: 5 },
  { id: 'castlewin', kind: 'castle_win', goal: 1, text: 'Отстойте замок до конца', icon: 'home', hard: true, reward: { coins: 400, shard: 6 }, min: 5 },
];
// Награды за вход по дням серии. gear: качество гарантированной вещи
const LOGIN = [{ coins: 100 }, { hp: 3, mp: 2 }, { shard: 5 }, { coins: 250 }, { xp: 400 }, { shard: 10, hp: 3 }, { coins: 500, gear: 3 }];
const CHEST = { coins: 200, shard: 3, gear: 1 };               // сундук за все три задания дня

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export function initDaily(W) {
  const { P, ui, sfx } = W;
  const k = () => 1 + 0.12 * (P.level - 1);                     // монеты и опыт растут с уровнем героя
  const scaled = (r) => ({ ...r, coins: r.coins ? Math.round(r.coins * k() / 10) * 10 : 0, xp: r.xp ? Math.round(r.xp * k() / 10) * 10 : 0 });

  // ----- состояние дня -----
  function rollTasks(day) {
    let s = hash(day + '|' + P.name);
    const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) >>> 0) % 10000) / 10000;
    const ok = (t) => (t.min ?? 1) <= P.level;
    const easy = POOL.filter((t) => !t.hard && ok(t)), hard = POOL.filter((t) => t.hard && ok(t));
    const take = (list) => list.splice(Math.floor(rnd() * list.length), 1)[0];
    return [take(easy), take(easy), take(hard)].filter(Boolean).map((t) => ({ id: t.id, n: 0, claimed: false }));
  }
  function freshDay() {
    const today = dayKey();
    P.daily ??= {};
    const d = P.daily;
    d.login ??= { last: '', streak: 0, claimed: '' };
    if (d.day !== today) { d.day = today; d.tasks = rollTasks(today); d.chest = false; }
    if (d.login.last !== today) {                              // первый вход за день: серия растёт или начинается заново
      d.login.streak = d.login.last === yesterday() ? d.login.streak % LOGIN.length + 1 : 1;
      d.login.last = today;
    }
  }
  freshDay();
  const def = (t) => POOL.find((p) => p.id === t.id);
  const loginReady = () => P.daily.login.claimed !== P.daily.day;
  const taskReady = (t) => !t.claimed && t.n >= def(t).goal;
  const chestReady = () => !P.daily.chest && P.daily.tasks.length && P.daily.tasks.every((t) => t.claimed);
  const anyReady = () => loginReady() || P.daily.tasks.some(taskReady) || chestReady();

  // ----- выдача наград -----
  function give(r, why) {
    const got = [];
    if (r.coins) { P.coins += r.coins; got.push(`${r.coins} монет`); }
    if (r.xp) { W.gainXp(r.xp, 0); got.push(`${r.xp} опыта`); }
    if (r.shard) { W.addMat('shard', r.shard); got.push(`обломки железа ×${r.shard}`); }
    if (r.hp) { P.hpPotions += r.hp; got.push(`зелья здоровья ×${r.hp}`); }
    if (r.mp) { P.mpPotions += r.mp; got.push(`зелья маны ×${r.mp}`); }
    if (r.gear != null) {
      const g = rollGear(Math.min(P.level + 1, 40), P.clsId);
      if (g) {
        const it = W.makeItem(g.id, Math.max(r.gear, g.q));
        if (P.bag.length < CONFIG.bagSize) { P.bag.push(it); got.push(`<span style="color:${QUALITY[it.q][1]}">${it.name}</span>`); }
        else { const v = 150 * (it.q + 1); P.coins += v; got.push(`${it.name} (сумка полна, продано за ${v})`); }
      }
    }
    ui.log(`<b>${why}:</b> ${got.join(', ')}`);
    sfx.play('quest'); W.save(); ui.refresh?.();
  }
  const rewardChips = (r) => [
    r.coins && `<span class="chip">${art('coins')}${r.coins}</span>`, r.xp && `<span class="chip">${art('quest')}${r.xp} оп.</span>`,
    r.shard && `<span class="chip">${art('shard')}×${r.shard}</span>`, r.hp && `<span class="chip">${art('hp')}×${r.hp}</span>`,
    r.mp && `<span class="chip">${art('mp')}×${r.mp}</span>`, r.gear != null && `<span class="chip q" style="--qc:${QUALITY[r.gear][1]}">${art('gear')}${QUALITY[r.gear][0].toLowerCase()} вещь</span>`,
  ].filter(Boolean).join('');

  // ----- события из движка -----
  function track(kind, n = 1, isMax = false) {
    if (dayKey() !== P.daily.day) { freshDay(); render(); }
    let changed = false;
    for (const t of P.daily.tasks) {
      const d = def(t);
      if (!d || d.kind !== kind || t.claimed || t.n >= d.goal) continue;
      t.n = Math.min(d.goal, isMax ? Math.max(t.n, n) : t.n + n); changed = true;
      if (t.n >= d.goal) { ui.banner(`Задание дня выполнено: ${d.text}`); sfx.play('quest'); ui.log(`Задание дня выполнено: <b>${d.text}</b>. Награду заберите в окне «Ежедневное».`); }
    }
    if (changed) { badge(); if (open()) render(); }
  }

  // ----- окно -----
  const root = document.getElementById('hud') ?? document.body;
  const win = document.createElement('div');
  win.id = 'daily-win'; win.className = 'skin-panel riveted daily-win'; win.setAttribute('role', 'dialog'); win.setAttribute('aria-label', 'Ежедневное');
  root.appendChild(win);
  const open = () => win.style.display === 'flex';
  function untilMidnight() { const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0); const s = Math.round((m - n) / 1000); return `${Math.floor(s / 3600)} ч ${Math.floor(s / 60) % 60} мин`; }
  function render() {
    const d = P.daily, day = d.login.streak, lr = loginReady();
    const cal = LOGIN.map((r, i) => {
      const n = i + 1, got = n < day || (n === day && !lr), now = n === day && lr, R = scaled(r);
      return `<li class="${got ? 'got' : ''}${now ? ' now' : ''}${n === LOGIN.length ? ' big' : ''}"><small>День ${n}</small><div class="cal-gift">${rewardChips(R)}</div>${got ? `<span class="tick">${art('ready')}</span>` : ''}</li>`;
    }).join('');
    const tasks = d.tasks.map((t, i) => {
      const p = def(t), R = scaled(p.reward), done = t.n >= p.goal;
      return `<li class="${t.claimed ? 'claimed' : done ? 'done' : ''}${p.hard ? ' hard' : ''}">${art(p.icon)}<div class="dt-main"><b>${p.text}</b>${p.hard ? '<em>трудное</em>' : ''}`
        + `<i class="sh-bar"><i style="width:${100 * t.n / p.goal}%"></i></i><span class="dt-n">${t.n} / ${p.goal}</span></div>`
        + `<div class="dt-side"><div class="dt-reward">${rewardChips(R)}</div>${t.claimed ? '<span class="dt-ok">Получено</span>' : `<button type="button" class="btn${done ? ' gold' : ''}" data-task="${i}" ${done ? '' : 'disabled'}>Забрать</button>`}</div></li>`;
    }).join('');
    const C = scaled(CHEST), claimedN = d.tasks.filter((t) => t.claimed).length;
    win.innerHTML = `<header class="trials-head"><h3>Ежедневное</h3><button type="button" class="x" data-a="close" aria-label="Закрыть">×</button></header>
      <div class="trials-body">
        <section class="skin-well daily-cal"><header><h4>Награды за вход</h4><span>Серия: ${day} ${day === 1 ? 'день' : day < 5 ? 'дня' : 'дней'} подряд</span></header>
          <ol class="cal">${cal}</ol>
          <div class="trial-go">${lr ? '<button type="button" class="btn gold" data-a="login">Забрать награду дня</button>' : '<span>Награда за сегодня получена. Пропущенный день начнёт серию заново.</span>'}</div></section>
        <section class="skin-well daily-tasks"><header><h4>Задания дня</h4><span>Новые через ${untilMidnight()}</span></header>
          <ul class="dtasks">${tasks}</ul>
          <div class="chest${chestReady() ? ' ready' : d.chest ? ' open' : ''}">${art('bag')}<div><b>Сундук дня</b><span>${d.chest ? 'Открыт. Завтра будет новый.' : `За все три задания · ${claimedN} из 3`}</span></div><div class="dt-reward">${rewardChips(C)}</div>
            ${d.chest ? '' : `<button type="button" class="btn${chestReady() ? ' gold' : ''}" data-a="chest" ${chestReady() ? '' : 'disabled'}>Открыть</button>`}</div></section>
      </div>`;
  }
  function show() { ui.closeAll?.(); document.getElementById('menu')?.classList.add('hidden'); freshDay(); render(); win.style.display = 'flex'; sfx.play('click'); }
  const hide = () => { win.style.display = 'none'; };
  win.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const d = P.daily;
    if (b.dataset.a === 'close') hide();
    else if (b.dataset.a === 'login' && loginReady()) { d.login.claimed = d.day; give(scaled(LOGIN[d.login.streak - 1]), `Награда за вход, день ${d.login.streak}`); }
    else if (b.dataset.a === 'chest' && chestReady()) { d.chest = true; give(scaled(CHEST), 'Сундук дня'); }
    else if (b.dataset.task != null) { const t = d.tasks[+b.dataset.task]; if (t && taskReady(t)) { t.claimed = true; give(scaled(def(t).reward), `Задание дня «${def(t).text}»`); } }
    else return;
    badge(); if (open()) render();
  });
  window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && open()) { hide(); ev.stopPropagation(); } }, true);

  // ----- кнопка у монет и строка в меню -----
  const btn = document.createElement('button');
  btn.type = 'button'; btn.id = 'btn-daily'; btn.className = 'ibtn'; btn.title = 'Ежедневное'; btn.setAttribute('aria-label', 'Ежедневное');
  btn.innerHTML = `${art('journal')}<i class="dot"></i>`;
  btn.addEventListener('click', () => (open() ? hide() : show()));
  const corner = document.getElementById('corner');
  corner?.insertBefore(btn, document.getElementById('btn-tp') ?? corner.firstChild?.nextSibling ?? null);
  const menu = document.getElementById('menu');
  let mbtn = null;
  if (menu) { mbtn = document.createElement('button'); mbtn.type = 'button'; mbtn.innerHTML = 'Ежедневное <i class="dot"></i>'; mbtn.addEventListener('click', show); menu.insertBefore(mbtn, menu.querySelector('hr')); }
  function badge() { const on = anyReady(); btn.classList.toggle('ready', on); mbtn?.classList.toggle('ready', on); }
  badge();

  // Полночь во время игры: новый день, новые задания
  setInterval(() => { if (dayKey() !== P.daily.day) { freshDay(); badge(); if (open()) render(); ui.log('Наступил новый день: новые задания и награда за вход.'); } else if (open()) render(); }, 30000);
  // Первый вход за день: окно открывается само, когда экран загрузки уже убран
  if (loginReady()) {
    let tries = 0;
    const wait = setInterval(() => {
      const loading = document.getElementById('loading'), busy = loading && !loading.classList.contains('hidden');
      if (++tries > 60) clearInterval(wait);
      else if (!busy && !document.getElementById('game')?.classList.contains('hidden')) { clearInterval(wait); setTimeout(() => { if (!open() && loginReady()) show(); }, 1500); }
    }, 1000);
  }

  const api = { track, show, hide, render, state: () => P.daily, pool: POOL };
  W.daily = api;
  if (window.__game) window.__game.daily = api;
  return api;
}
