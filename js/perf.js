// ============================================================================
//  ПРОИЗВОДИТЕЛЬНОСТЬ. Клавиша F3 (или пункт меню «Производительность») показывает панель: кадры в секунду,
//  время кадра, сколько миллисекунд берёт каждая система (мир, отражения, отрисовка, эффекты), число вызовов отрисовки и треугольников.
//  Если на высоком качестве кадров меньше LOW подряд несколько секунд, тяжёлые эффекты выключаются сами по очереди:
//  сначала отражения в воде, потом тени в углах. Об этом пишется в журнал; смена качества в меню всё возвращает.
//  Замеры: W.perf.add(имя, мс) — из js/game/loop.js и модулей с собственным кадром (js/juice.js, js/feel.js).
// ============================================================================
const LOW = 38, HOLD = 6;                                     // порог кадров и сколько секунд он должен держаться

export function initPerf(W) {
  const { renderer, ui } = W;
  const ms = new Map();                                       // имя → сглаженное время, мс
  const add = (name, v) => { const p = ms.get(name); ms.set(name, p === undefined ? v : p + (v - p) * 0.08); };
  const time = (name, fn) => { const t = performance.now(); const r = fn(); add(name, performance.now() - t); return r; };
  renderer.info.autoReset = false;                            // считаем все проходы кадра вместе: сцена, отражения, постобработка

  // панель
  const box = document.createElement('div');
  box.id = 'perf-panel'; box.className = 'skin-panel'; box.hidden = true;
  box.style.cssText = 'position:absolute;left:1em;top:7.5em;z-index:40;min-width:15em;padding:.5em .75em;font:12px/1.45 ui-monospace,Consolas,monospace;pointer-events:none;white-space:pre';
  (document.getElementById('hud') ?? document.body).appendChild(box);
  const toggle = () => { box.hidden = !box.hidden; };
  window.addEventListener('keydown', (ev) => { if (ev.code === 'F3') { ev.preventDefault(); toggle(); } });
  const menu = document.getElementById('menu');
  if (menu) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Производительность (F3)'; b.addEventListener('click', () => { menu.classList.add('hidden'); toggle(); }); menu.insertBefore(b, menu.querySelector('[data-win="help"]')); }

  // счёт кадров и самоподстройка
  let frames = 0, acc = 0, fps = 60, low = 0, last = performance.now(), calls = 0, tris = 0, q0 = W.quality;
  // Разрешение отрисовки на высоком качестве подстраивается, чтобы держать не меньше TARGET кадров: сначала мельче картинка, и только потом выключаются эффекты
  const TARGET = 42, STEPS = [1, 0.85, 0.72, 0.6]; let step = 0, slow = 0; W.resScale = 1;
  const setScale = () => { W.resScale = STEPS[step]; renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5) * W.resScale); W.resize?.(); };
  W.reflectOff = false; W.aoOff = false;
  // Собранные шейдеры не выбрасываются. three.js удаляет шейдер, когда исчез последний материал с ним (добыча подобрана, стая ушла
  // из виду, эффект погас), и собирает заново при следующем появлении: каждый раз рывок на 0,1–0,5 с. Лишняя ссылка держит шейдер до конца игры.
  const kept = new WeakSet();
  let keptN = 0;                                             // потолок на случай, если где-то шейдеры плодятся без конца
  const keepPrograms = () => { for (const p of renderer.info.programs) if (!kept.has(p) && keptN < 400) { kept.add(p); keptN++; p.usedTimes++; } };
  function frameEnd() {
    keepPrograms();
    const now = performance.now(), dt = (now - last) / 1000; last = now;
    frames++; acc += dt;
    calls = renderer.info.render.calls; tris = renderer.info.render.triangles; renderer.info.reset();
    if (W.quality !== q0) { q0 = W.quality; W.reflectOff = false; W.aoOff = false; low = 0; step = 0; slow = 0; W.resScale = 1; }      // игрок сменил качество: всё заново
    if (acc < 0.5) return;
    fps = frames / acc; frames = 0;
    if (W.holdLoading || performance.now() < (W.loadedAt ?? 0) + 8000) low = 0;      // прогрев и первые секунды после него не в счёт (js/preload.js)
    else if (W.quality > 1 && !document.hidden) {
      slow = fps < TARGET ? slow + acc : 0;
      if (slow >= 2.5 && step < STEPS.length - 1) { slow = 0; low = 0; step++; setScale(); }
      low = fps < LOW && step >= STEPS.length - 1 ? low + acc : 0;
      if (low >= HOLD) {
        low = 0;
        if (!W.reflectOff && W.reflect) { W.reflectOff = true; ui.log('Чтобы игра шла плавнее, отражения в воде выключены. Вернуть: смена качества графики в меню.'); }
        else if (!W.aoOff && W.aoPass) { W.aoOff = true; ui.log('Чтобы игра шла плавнее, тени в углах выключены. Вернуть: смена качества графики в меню.'); }
      }
    }
    acc = 0;
    if (!box.hidden) {
      const rows = [...ms.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.padEnd(18)}${v.toFixed(2).padStart(6)} мс`);
      box.textContent = `Кадров в секунду  ${fps.toFixed(0)}\nКадр              ${(1000 / Math.max(1, fps)).toFixed(1)} мс\nВызовов отрисовки ${calls}\nТреугольников     ${(tris / 1000).toFixed(0)} тыс.\n`
        + `Качество          ${['низкое', 'среднее', 'высокое'][W.quality]}\nОтражения         ${W.quality > 1 && !W.reflectOff ? 'вкл' : 'выкл'}\nТени в углах      ${W.quality > 1 && !W.aoOff ? 'вкл' : 'выкл'}\n\n${rows.join('\n')}`;
    }
  }
  const api = { add, time, frameEnd, get fps() { return fps; }, ms };
  W.perf = api;
  return api;
}
