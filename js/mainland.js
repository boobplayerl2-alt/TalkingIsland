// Большая земля в игре: корабль капитана Вереска между Причалом Ветров и гаванью Предела (с 10 уровня),
// доска поручений гавани, мини-карта и большая карта материка. Мир материка: js/world/mainland.js, данные: js/mainland-data.js.
import { ZONES, BOSSES, QUESTS, CONFIG } from './data.js';
import { MAIN, HARBOR, PIER, OUTPOSTS, M_LAIRS, inMainland, onMainland, mainZoneAt } from './mainland-data.js';
import { M_ROADS } from './world/mainland.js';
import { paintIcon } from './icons.js';

export const MAIN_LEVEL = 10;

export function initMainland(W) {
  const { P, ui, sfx, vfx, city } = W;
  const at = (p) => inMainland(p.x, p.z);
  const islandDock = { x: city.x - 3, z: city.z - 24 };

  // ----- переход: затемнение и перенос -----
  const veil = document.createElement('div');
  veil.className = 'sail-veil'; veil.innerHTML = '<div><b></b><span></span></div>';
  document.getElementById('game').appendChild(veil);
  let sailing = false;
  function sail(toMain) {
    if (sailing || P.dead || W.G.dng || W.G.castle) return;
    if (toMain && P.level < MAIN_LEVEL) { ui.log(`<span class="bad">Капитан берёт на борт с ${MAIN_LEVEL} уровня.</span>`); return; }
    sailing = true; ui.closeAll?.(); if (P.mounted) W.mount?.dismount?.();
    veil.querySelector('b').textContent = toMain ? 'Курс на Большую землю' : 'Курс на Говорящий остров';
    veil.querySelector('span').textContent = toMain ? 'Гавань Предела, уровни 11–40' : 'Причал Ветров';
    veil.classList.add('on'); sfx.play('bell');
    setTimeout(() => {
      const d = toMain ? { x: HARBOR.x + 3, z: HARBOR.z + 36 } : { x: islandDock.x + 2, z: islandDock.z + 4 };
      P.pos.set(d.x, 0, d.z); P.hasMove = false; P.target = null; P.attackTarget = null; P.interact = null; P.path = null;
      const fireIsMain = W.fireById(P.fire)?.x < -4500;
      if (toMain && !fireIsMain) P.fire = 'm_harbor';                // возрождение в гавани, пока не отдохнёте у другого костра
      if (!toMain && fireIsMain) P.fire = 'city';
      W.save(); ui.refresh();
      setTimeout(() => { veil.classList.remove('on'); sailing = false; ui.banner(toMain ? HARBOR.name : CONFIG.city.name); vfx?.kick?.(0.2); }, 700);
    }, 1100);
  }

  // ----- жители -----
  (W.npcRoles ??= {}).captain = (n, ctx) => {
    const here = at(P.pos);
    if (here) ctx.row('<b>На Говорящий остров</b><br><span class="small">Обратно в Причал Ветров. Костёр возрождения станет городским.</span>', 'Отплыть', () => sail(false));
    else ctx.row(`<b>На Большую землю</b><br><span class="small">Гавань Предела за западным морем. Пограничье с орками (11–20), Ледяные кряжи (21–30), Мёртвые земли (31–40). Там магистр гильдии даёт вторую и третью профессии.</span>`,
      P.level < MAIN_LEVEL ? `С ${MAIN_LEVEL} уровня` : 'Отплыть', () => sail(true), P.level < MAIN_LEVEL);
  };
  // доска поручений гавани
  const board = { kind: 'board', main: true, x: HARBOR.x + 9, z: HARBOR.z - 20, reach: 3.4 };
  W.clickable(board, board.x, board.z, 2, 3.4);

  // ----- мини-карта материка -----
  const base = (() => {                                     // картинка материка 1 пиксель = 2 м
    const k = 0.5, w = Math.round((MAIN.hw + 80) * 2 * k), h = Math.round((MAIN.hh + 80) * 2 * k), x0 = MAIN.x - MAIN.hw - 80, z0 = MAIN.z - MAIN.hh - 80;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#1c4664'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 3) for (let y = 0; y < h; y += 3) {
      const wx = x0 + x / k, wz = z0 + y / k;
      if (!onMainland(wx, wz)) continue;
      g.fillStyle = onMainland(wx, wz, 22) ? ZONES[mainZoneAt(wx, wz)].tint : '#cdbd8c';
      g.fillRect(x, y, 3, 3);
    }
    g.strokeStyle = '#7a6448'; g.lineWidth = 3.4; g.lineCap = g.lineJoin = 'round';
    for (const pts of M_ROADS) { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo((a - x0) * k, (b - z0) * k) : g.moveTo((a - x0) * k, (b - z0) * k))); g.stroke(); }
    return { c, k, x0, z0 };
  })();
  function mini(x, P2, W2, H2, u) {
    const span = W2 / u * base.k;
    x.fillStyle = '#1c4664'; x.fillRect(0, 0, W2, H2);
    x.drawImage(base.c, (P2.pos.x - base.x0) * base.k - span / 2, (P2.pos.z - base.z0) * base.k - span / 2, span, span, 0, 0, W2, H2);
  }
  // ----- большая карта материка -----
  function bigMap(x, width, height) {
    const pad = 40, s = Math.min((width - pad * 2) / base.c.width, (height - pad * 2) / base.c.height);
    const ox = (width - base.c.width * s) / 2, oy = (height - base.c.height * s) / 2;
    const pt = (wx, wz) => [ox + (wx - base.x0) * base.k * s, oy + (wz - base.z0) * base.k * s];
    x.fillStyle = '#173e4b'; x.fillRect(0, 0, width, height);
    x.imageSmoothingEnabled = true; x.drawImage(base.c, ox, oy, base.c.width * s, base.c.height * s);
    const text = (t, px, py, size, color = '#fff') => { x.font = `600 ${size}px Georgia, serif`; x.textAlign = 'center'; x.lineWidth = 3.5; x.strokeStyle = '#151d25'; x.strokeText(t, px, py); x.fillStyle = color; x.fillText(t, px, py); };
    const pins = [];
    const pin = (name, detail, px, py) => pins.push({ name, detail, x: px, y: py, radius: 12 });
    text('Большая земля', width / 2, 30, 22, '#f5e1b5');
    for (const [id, z] of Object.entries(ZONES)) {
      if (!z.main || id === 'harbor') continue;
      // центр района: среднее по клеткам
      let sx = 0, sz = 0, n = 0;
      for (let i = 0; i < 400; i++) { const wx = MAIN.x + (Math.random() * 2 - 1) * MAIN.hw, wz = MAIN.z + (Math.random() * 2 - 1) * MAIN.hh; if (mainZoneAt(wx, wz) === id && onMainland(wx, wz, 30)) { sx += wx; sz += wz; n++; } }
      if (!n) continue;
      const [px, py] = pt(sx / n, sz / n);
      text(z.name, px, py, 15); text(`${z.lv[0]}–${z.lv[1]}`, px, py + 17, 13, z.lv[0] <= 20 ? '#e5c27c' : z.lv[0] <= 30 ? '#9fd0ff' : '#dc8d70');
      pin(z.name, `Уровни ${z.lv[0]}–${z.lv[1]}`, px, py);
    }
    { const [px, py] = pt(HARBOR.x, HARBOR.z); paintIcon(x, 'city', px, py, 24); text(HARBOR.name, px, py + 26, 14, '#f5e1b5'); pin(HARBOR.name, 'Корабль, магистр гильдии, лавки', px, py); }
    for (const o of OUTPOSTS) { const [px, py] = pt(o.x, o.z); paintIcon(x, 'fire', px, py, 18); pin(o.name, 'Костёр', px, py); }
    for (const [id, b] of Object.entries(BOSSES)) {
      const l = b.lair && M_LAIRS[b.lair]; if (!l) continue;
      const [px, py] = pt(l.x, l.z); paintIcon(x, 'bossquest', px, py, 22); pin(b.name, `Логово босса · уровень ${b.level}`, px, py);
    }
    const [hx, hy] = pt(P.pos.x, P.pos.z); paintIcon(x, 'hero', hx, hy, 26, Math.PI - P.actor.root.rotation.y);
    return pins;
  }

  // метки поручений Большой земли на мини-карте
  const marks = () => Object.entries(P.quests).filter(([id, st]) => QUESTS[id]?.main && st.s === 'ready').map(([, ]) => ({ x: board.x, z: board.z, icon: 'ready' }));

  W.mainland = { at, sail, mini, bigMap, marks, board, PIER };
  return W.mainland;
}
