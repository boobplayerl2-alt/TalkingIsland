// Порталы: открытие за монеты, список мест, подготовка телепорта и переход через экран загрузки.
// Часть движка: запускается из js/game.js после js/game/folk.js. Облик порталов строит js/world/portals.js.
import { TP_CAST } from '../portals-data.js';

export function initPortals(W) {
  const { P, G, ui, vfx, sfx, world, fireById } = W;
  const portals = world.portals ?? [];
  if (!P.portals || typeof P.portals !== 'object') P.portals = {};
  const OPEN = 0x8fdcff, COLOR = 0x9fd8ff;
  const paint = (p) => { p.open = !!P.portals[p.id]; p.glow.color.setHex(p.open ? OPEN : 0x55607a); p.glow.opacity = p.open ? 0.85 : 0.3; };
  portals.forEach(paint);
  for (const p of portals) W.clickable({ kind: 'tport', portal: p, x: p.x, z: p.z, reach: 3.4 }, p.x, p.z, 1.9, 4.2);

  // ----- список мест в окне телепорта -----
  const nav = document.getElementById('tpmenu');
  const places = () => [{ id: 'city', name: 'Площадь города', open: true }, { id: 'camp', name: 'Стартовый лагерь', open: true }, ...portals.map((p) => ({ id: p.id, name: p.short, open: p.open, price: p.price }))];
  function renderMenu() {
    if (!nav) return;
    nav.innerHTML = places().map((d) => d.open
      ? `<button type="button" data-tp="${d.id}">${d.name}</button>`
      : `<button type="button" disabled title="Найдите портал и откройте его за ${d.price} монет" style="opacity:.45;cursor:default">${d.name} · закрыт</button>`).join('');
  }
  nav?.addEventListener('click', (ev) => { const b = ev.target.closest('button[data-tp]'); if (!b) return; nav.classList.add('hidden'); startTeleport(b.dataset.tp); });
  renderMenu();

  // ----- портал под рукой: закрытый открывается за монеты, открытый показывает список мест -----
  W.portalUse = (p) => {
    if (cast) return;
    if (!p.open) {
      if (P.coins < p.price) { ui.log(`<span class="bad">Не хватает монет</span>: портал открывается за ${p.price}, у вас ${P.coins}.`); sfx.play('click'); return; }
      P.coins -= p.price; P.portals[p.id] = 1; paint(p); renderMenu();
      vfx.pillar(p, 1.6, 8, COLOR, 0.9); vfx.ring(p, COLOR, 0.6, 6, 0.8); sfx.play('quest');
      ui.banner(`Портал открыт · ${p.short}`); ui.log(`<span class="good">Портал открыт</span>: ${p.short}. Теперь сюда можно перемещаться из окна телепорта.`);
      W.save(); ui.refresh?.();
      return;
    }
    sfx.play('click');
    document.getElementById('menu')?.classList.add('hidden'); nav?.classList.remove('hidden');
  };

  // ----- подготовка: три секунды стоим на месте, движение, урон или гибель прерывают -----
  let cast = null, busy = false;
  const bar = document.createElement('div');
  bar.id = 'tpcast'; bar.className = 'skin-panel'; bar.setAttribute('role', 'status');
  bar.style.cssText = 'left:50%;bottom:24%;transform:translateX(-50%);width:17em;padding:.4em .6em .55em;text-align:center;pointer-events:none;display:none;z-index:12';
  bar.innerHTML = '<div data-t style="margin-bottom:.35em"></div><div class="skin-track"><i></i></div>';
  (document.getElementById('hud') ?? document.body).appendChild(bar);
  const barText = bar.querySelector('[data-t]'), barFill = bar.querySelector('i');
  const target = (id) => {
    if (id === 'city' || id === 'camp') { const f = fireById(id); return { name: id === 'city' ? 'Площадь города' : 'Стартовый лагерь', x: f.x + 2.5, z: f.z + 3 }; }
    const p = portals.find((q) => q.id === id);
    return p?.open ? { name: p.short, x: p.x + Math.sin(p.ry) * 3.2, z: p.z + Math.cos(p.ry) * 3.2 } : null;      // выходим перед аркой, со стороны дороги
  };
  function startTeleport(id) {
    if (P.dead || cast || busy) return;
    const dest = target(id);
    if (!dest) { ui.log('Этот портал ещё не открыт.'); return; }
    ui.closeAll(); nav?.classList.add('hidden');
    P.hasMove = false; P.interact = null; P.target = null;
    cast = { dest, t: 0, pulse: 0, hp: P.hp, x: P.pos.x, z: P.pos.z };
    barText.textContent = `Телепорт: ${dest.name}`; barFill.style.width = '0'; bar.style.display = 'block';
    vfx.ring(P.pos, COLOR, 3.4, 0.5, 0.7); sfx.play('click');
  }
  W.startTeleport = startTeleport;
  const stop = (why) => { cast = null; bar.style.display = 'none'; if (why) { ui.log(`Телепорт прерван: ${why}.`); W.floatAt(P.pos, 2.8, 'Прервано', 'xp'); } };

  W.portalsUpdate = (dt) => {
    if (world.portalSwirl) world.portalSwirl.rotation += dt * 0.5;
    for (const p of portals) if (p.open) p.glow.opacity = 0.74 + Math.sin(G.time * 2.2 + p.x) * 0.12;
    if (!cast) return;
    if (P.dead) return stop('герой погиб');
    if (Math.hypot(P.pos.x - cast.x, P.pos.z - cast.z) > 0.35 || P.hasMove) return stop('герой сдвинулся');
    if (P.hp < cast.hp - 0.01) return stop('герой получил урон');      // любое падение здоровья с прошлого кадра
    cast.hp = P.hp;
    cast.t += dt; cast.pulse -= dt;
    const k = Math.min(1, cast.t / TP_CAST);
    barFill.style.width = `${k * 100}%`;
    if (cast.pulse <= 0) {                                    // кольца сходятся к герою всё чаще, к концу поднимается столб света
      cast.pulse = 0.5 - k * 0.3;
      vfx.ring(P.pos, COLOR, 3.2 - k * 1.2, 0.4, 0.5, 0.14 + k * 1.6);
      if (k > 0.45) vfx.pillar(P.pos, 0.5 + k * 0.7, 3 + k * 7, COLOR, 0.45);
    }
    if (k >= 1) { const d = cast.dest; stop(); arrive(d); }
  };

  // ----- переход: экран загрузки закрывает кадр, герой переносится, экран уходит, когда место отрисовано -----
  function arrive(dest) {
    busy = true;
    W.daily?.track('portal', 1);
    const box = document.getElementById('loading'), title = box?.querySelector('h2'), was = title?.textContent;
    if (title) title.textContent = dest.name;
    box?.classList.remove('hidden');
    P.invuln = Math.max(P.invuln || 0, 2.5);                 // пока экран закрыт, героя не бьют
    vfx.pillar(P.pos, 1.3, 10, COLOR, 0.6);
    requestAnimationFrame(() => {
      if (G.dng) W.dungeon.exit(true);
      if (G.castle) W.castle.exit(true);
      P.pos.set(dest.x, 0, dest.z); P.hasMove = false; P.interact = null; P.target = null;
      const t0 = performance.now(); let frames = 0;
      const wait = () => {                                    // ждём, пока камера доедет и кадры пойдут ровно, но не меньше 0,9 с и не больше 4 с
        frames++;
        const dtMs = performance.now() - t0;
        if ((dtMs > 900 && frames > 20) || dtMs > 4000) {
          box?.classList.add('hidden'); if (title) title.textContent = was;
          vfx.pillar(P.pos, 1.3, 10, COLOR, 0.8); vfx.ring(P.pos, COLOR, 0.4, 5.5, 0.6); sfx.play('quest');
          ui.banner(dest.name); busy = false;
        } else requestAnimationFrame(wait);
      };
      requestAnimationFrame(wait);
    });
  }
}
