// ============================================================================
//  ПОДЗЕМЕЛЬЕ «КОРОЛЬ ШАХМАТ»: большие каменные шахматы против Тёмного короля.
//  Герой стоит на доске вместо белого короля и ходит как король. Чёрными играет компьютер, их король —
//  Тёмный рыцарь. Мат Тёмному королю: победа и награда. Мат герою, пат, мёртвая позиция или 50 ходов без
//  взятий: игра окончена без награды.
//  Фигуры, доска, флаги и песочные часы: набор KayKit Board Game Bits (models/b_chess.glb, сборка tools/pack-chess.mjs).
//  Доска стоит далеко за краем моря (CHESS.ox/oz), как арена «Защиты замка». Флаг G.chess: движок не тянет героя
//  к острову (js/game/hero.js), район chess в ZONES (js/data.js), камеру ведёт этот модуль (W.camOverride в js/game/loop.js).
//  Вход: окно «Подземелья» (js/castle.js, карточка испытания строится здесь, chessCard). Сложность = глубина расчёта.
//  Проверка из консоли: __game.chess.win() — сразу победа, __game.chess.skip() — пропустить облёт.
// ============================================================================
import * as THREE from 'three';
import { makeFlame, flameTime } from './flame.js';           // языки огня на жаровнях колонн
import { FILES, loadProp, Actor, MANIFEST } from './assets.js';
import { TIERS, tierById, tierOpen, markWon } from './trials.js';

export const CHESS = {
  ox: 4000, oz: -1400,       // центр доски в мире (замок стоит на oz 1400, чертоги на oz 0)
  cell: 3.2,                 // сторона клетки
  piece: 1.75,               // во сколько раз увеличены фигуры набора
  reward: { coins: 5000, xp: 900, sp: 40 },
  // глубина расчёта компьютера и разброс выбора (в сотых пешки) по ступеням
  ai: { normal: { depth: 2, spread: 45, note: 'Тёмный король считает на 2 полухода' },
    heroic: { depth: 3, spread: 15, note: 'Считает на 3 полухода и редко ошибается' },
    nightmare: { depth: 4, spread: 0, note: 'Считает на 4 полухода и не прощает зевков' } },
  intro: 11,                 // длительность облёта при входе, с
  maxPlies: 300,             // предел длины партии: дальше ничья
};
const C = CHESS, S = C.cell;
const LOCAL = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname) || /^(192\.168|10)\./.test(location.hostname) || !!document.querySelector('meta[name="talking-island-static-build"]');
const FILE = FILES.b_chess ?? (LOCAL ? 'models/b_chess.glb' : null);

// ----------------------------------------------------------------------------
//  Правила. Клетка i = r * 8 + c, r = 0 — восьмая горизонталь (сторона чёрных, север), r = 7 — первая (белые, юг).
//  Фигуры: P N B R Q K белые, p n b r q k чёрные, '.' пусто.
// ----------------------------------------------------------------------------
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const PST = {                                                    // бонусы клеток для белых (для чёрных зеркально)
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};
const isW = (p) => p !== '.' && p === p.toUpperCase();
const sideOf = (p) => (p === '.' ? null : isW(p) ? 'w' : 'b');
const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function startPos() {
  const b = [...'rnbqkbnr', ...'pppppppp', ...'.'.repeat(32), ...'PPPPPPPP', ...'RNBQKBNR'];
  return { b, side: 'w', castle: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0, ply: 0 };
}
function attacked(b, i, by) {                                   // бьёт ли сторона by клетку i
  const r = i >> 3, c = i & 7, w = by === 'w';
  const pr = r + (w ? 1 : -1);                                  // пешка бьёт с соседней горизонтали
  for (const dc of [-1, 1]) { const cc = c + dc; if (pr >= 0 && pr < 8 && cc >= 0 && cc < 8 && b[pr * 8 + cc] === (w ? 'P' : 'p')) return true; }
  for (const [dr, dc] of KN) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === (w ? 'N' : 'n')) return true; }
  for (const [dr, dc] of KG) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === (w ? 'K' : 'k')) return true; }
  const ray = (dirs, a, q) => { for (const [dr, dc] of dirs) { let rr = r + dr, cc = c + dc; while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const p = b[rr * 8 + cc]; if (p !== '.') { if (p === a || p === q) return true; break; } rr += dr; cc += dc; } } return false; };
  return ray(DIAG, w ? 'B' : 'b', w ? 'Q' : 'q') || ray(ORTH, w ? 'R' : 'r', w ? 'Q' : 'q');
}
const kingAt = (b, side) => b.indexOf(side === 'w' ? 'K' : 'k');
const inCheck = (s, side = s.side) => attacked(s.b, kingAt(s.b, side), side === 'w' ? 'b' : 'w');
function pseudo(s) {
  const { b, side } = s, out = [], w = side === 'w';
  const add = (from, to, extra) => out.push({ from, to, piece: b[from], cap: b[to], ...extra });
  for (let i = 0; i < 64; i++) {
    const p = b[i]; if (p === '.' || sideOf(p) !== side) continue;
    const t = p.toLowerCase(), r = i >> 3, c = i & 7;
    if (t === 'p') {
      const d = w ? -1 : 1, r1 = r + d, last = w ? 0 : 7;
      if (r1 >= 0 && r1 < 8 && b[r1 * 8 + c] === '.') {
        add(i, r1 * 8 + c, r1 === last ? { promo: w ? 'Q' : 'q' } : {});
        const r2 = r + 2 * d;
        if (r === (w ? 6 : 1) && b[r2 * 8 + c] === '.') add(i, r2 * 8 + c, { double: true });
      }
      for (const dc of [-1, 1]) {
        const cc = c + dc; if (cc < 0 || cc > 7 || r1 < 0 || r1 > 7) continue;
        const to = r1 * 8 + cc, q = b[to];
        if (q !== '.' && sideOf(q) !== side) add(i, to, r1 === last ? { promo: w ? 'Q' : 'q' } : {});
        else if (to === s.ep) add(i, to, { epCap: r * 8 + cc, cap: b[r * 8 + cc] });
      }
    } else if (t === 'n' || t === 'k') {
      for (const [dr, dc] of t === 'n' ? KN : KG) { const rr = r + dr, cc = c + dc; if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue; const q = b[rr * 8 + cc]; if (q === '.' || sideOf(q) !== side) add(i, rr * 8 + cc); }
      if (t === 'k') {                                          // рокировка: король на исходной, путь свободен и не под боем
        const home = w ? 60 : 4, them = w ? 'b' : 'w', cr = s.castle;
        if (i === home && !attacked(b, i, them)) {
          if ((w ? cr.K : cr.k) && b[i + 1] === '.' && b[i + 2] === '.' && b[i + 3] === (w ? 'R' : 'r') && !attacked(b, i + 1, them) && !attacked(b, i + 2, them)) add(i, i + 2, { rook: [i + 3, i + 1] });
          if ((w ? cr.Q : cr.q) && b[i - 1] === '.' && b[i - 2] === '.' && b[i - 3] === '.' && b[i - 4] === (w ? 'R' : 'r') && !attacked(b, i - 1, them) && !attacked(b, i - 2, them)) add(i, i - 2, { rook: [i - 4, i - 1] });
        }
      }
    } else {
      const dirs = t === 'b' ? DIAG : t === 'r' ? ORTH : [...DIAG, ...ORTH];
      for (const [dr, dc] of dirs) { let rr = r + dr, cc = c + dc; while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const q = b[rr * 8 + cc]; if (q === '.') add(i, rr * 8 + cc); else { if (sideOf(q) !== side) add(i, rr * 8 + cc); break; } rr += dr; cc += dc; } }
    }
  }
  return out;
}
function play(s, m) {                                           // новая позиция после хода m
  const b = s.b.slice();
  b[m.to] = m.promo ?? b[m.from]; b[m.from] = '.';
  if (m.epCap != null) b[m.epCap] = '.';
  if (m.rook) { b[m.rook[1]] = b[m.rook[0]]; b[m.rook[0]] = '.'; }
  const castle = { ...s.castle };
  for (const sq of [m.from, m.to]) { if (sq === 60) castle.K = castle.Q = false; if (sq === 4) castle.k = castle.q = false; if (sq === 63) castle.K = false; if (sq === 56) castle.Q = false; if (sq === 7) castle.k = false; if (sq === 0) castle.q = false; }
  const pawn = m.piece.toLowerCase() === 'p';
  return { b, side: s.side === 'w' ? 'b' : 'w', castle, ep: m.double ? (m.from + m.to) >> 1 : -1, half: pawn || m.cap !== '.' ? 0 : s.half + 1, ply: s.ply + 1 };
}
const legal = (s) => pseudo(s).filter((m) => !inCheck(play(s, m), s.side));
function verdict(s) {                                           // null — партия идёт
  const moves = legal(s);
  if (!moves.length) return inCheck(s) ? { end: 'mate', winner: s.side === 'w' ? 'b' : 'w' } : { end: 'stalemate' };
  const rest = s.b.filter((p) => p !== '.' && p.toLowerCase() !== 'k');
  if (!rest.length || (rest.length === 1 && 'nNbB'.includes(rest[0]))) return { end: 'dead' };
  if (s.half >= 100) return { end: 'fifty' };
  if (s.ply >= C.maxPlies) return { end: 'long' };
  return null;
}

// Оценка позиции со стороны того, кто ходит
function evaluate(s) {
  let v = 0;
  for (let i = 0; i < 64; i++) {
    const p = s.b[i]; if (p === '.') continue;
    const t = p.toLowerCase();
    if (isW(p)) v += VAL[t] + PST[t][i]; else v -= VAL[t] + PST[t][(7 - (i >> 3)) * 8 + (i & 7)];
  }
  return s.side === 'w' ? v : -v;
}
const order = (moves) => moves.sort((a, b) => ((b.cap !== '.' ? VAL[b.cap.toLowerCase()] * 10 - VAL[b.piece.toLowerCase()] : 0) + (b.promo ? 800 : 0)) - ((a.cap !== '.' ? VAL[a.cap.toLowerCase()] * 10 - VAL[a.piece.toLowerCase()] : 0) + (a.promo ? 800 : 0)));
const MATE = 100000;
function quiesce(s, alpha, beta, left) {
  const stand = evaluate(s);
  if (stand >= beta) return beta;
  if (alpha < stand) alpha = stand;
  if (left <= 0) return alpha;
  for (const m of order(pseudo(s).filter((x) => x.cap !== '.' || x.promo))) {
    const n = play(s, m); if (inCheck(n, s.side)) continue;
    const v = -quiesce(n, -beta, -alpha, left - 1);
    if (v >= beta) return beta;
    if (v > alpha) alpha = v;
  }
  return alpha;
}
function search(s, depth, alpha, beta, ply) {
  if (depth <= 0) return quiesce(s, alpha, beta, 4);
  let any = false;
  for (const m of order(pseudo(s))) {
    const n = play(s, m); if (inCheck(n, s.side)) continue;
    any = true;
    const v = -search(n, depth - 1, -beta, -alpha, ply + 1);
    if (v >= beta) return beta;
    if (v > alpha) alpha = v;
  }
  if (!any) return inCheck(s) ? -MATE + ply : 0;
  return alpha;
}
function bestMove(s, tier) {
  const cfg = C.ai[tier] ?? C.ai.normal;
  const scored = order(legal(s)).map((m) => ({ m, v: -search(play(s, m), cfg.depth - 1, -MATE - 1, MATE + 1, 1) }));
  scored.sort((a, b) => b.v - a.v);
  const top = scored.filter((x) => x.v >= scored[0].v - cfg.spread && (scored[0].v < MATE - 1000 || x.v === scored[0].v));
  return top[Math.floor(Math.random() * top.length)]?.m ?? null;
}

// ----------------------------------------------------------------------------
//  Карточка в окне «Подземелья» (js/castle.js вставляет её как есть; выбор ступени ловит общий обработчик окна)
// ----------------------------------------------------------------------------
export function chessCard(W, pickTier, here) {
  const { P } = W;
  const tier = tierOpen(P, 'chess', pickTier) ? pickTier : 'normal';
  const ready = !!FILE && !!W.chess;
  const cards = TIERS.map((t, i) => {
    const open = tierOpen(P, 'chess', t.id), won = !!P.trials?.chess?.won?.[t.id], on = tier === t.id;
    const foot = !open ? `Победите на сложности «${TIERS[i - 1].name}»` : won ? 'Пройдено' : 'Ещё не пройдено';
    return `<button type="button" role="radio" aria-checked="${on}" class="tier-card${on ? ' on' : ''}${open ? '' : ' locked'}${won ? ' won' : ''}" data-mode="chess" data-tier="${t.id}" style="--tc:${t.color}" ${open ? '' : 'disabled'}>`
      + `<span class="tc-mark">${t.short}</span><b>${t.name}</b><small>${C.ai[t.id].note}</small><em>${foot}</em></button>`;
  }).join('');
  const why = !here ? 'Вход в городе: комендант в Причале Ветров или смотритель Прохор на площади.' : !ready ? 'Нужна модель доски: игра запущена без неё.' : '';
  return `<section class="skin-well trial">
      <header><h4>Король шахмат</h4><span>шахматы · соло</span></header>
      <p>Большие каменные шахматы против Тёмного короля. Вы сами король белых: фигуры ходят по вашему слову, а сами вы шагаете на клетку вокруг. Поставьте мат Тёмному королю — ${C.reward.coins.toLocaleString('ru-RU')} монет.</p>
      <div class="tier-cards" role="radiogroup" aria-label="Сложность">${cards}</div>
      <div class="trial-go"><button type="button" class="btn gold" data-a="chess" ${here && ready ? '' : 'disabled'}>Сесть за доску: ${tierById(tier).name}</button><span>${why}</span></div>
    </section>`;
}

// ----------------------------------------------------------------------------
//  Подземелье
// ----------------------------------------------------------------------------
export function initChess(W) {
  const { P, G, scene, camera, ui, vfx, sfx } = W;
  const canvas = W.renderer?.domElement ?? document.querySelector('canvas');
  const sq = (i) => ({ x: C.ox + ((i & 7) - 3.5) * S, z: C.oz + ((i >> 3) - 3.5) * S });
  const st = {
    built: false, building: null, phase: 'off',               // off | intro | you | anim | ai | over
    tier: 'normal', s: null, sel: -1, moves: [], last: null, back: null, introT: 0, zoom: 1, overT: 0, result: null, lost: [],
  };
  let root = null, lib = null, darkKing = null, tiles = null, marks = null, hourglass = null;
  const pieces = new Map();                                  // клетка → { obj, type } (белый король — сам герой)
  const flying = [];                                         // сбитые фигуры в полёте
  const anims = [];                                          // ходы фигур

  // ----- сборка арены -----
  function stoneTexture() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { const v = 200 + Math.random() * 55 | 0; g.fillStyle = `rgba(${v},${v},${v - 6},0.5)`; const r = Math.random() * 3 + 0.5; g.fillRect(Math.random() * 256, Math.random() * 256, r, r); }
    g.strokeStyle = 'rgba(120,115,110,0.35)'; g.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) { g.beginPath(); let x = Math.random() * 256, y = Math.random() * 256; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 60; y += (Math.random() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function nodeOf(name) { return lib.scene.getObjectByName(name); }
  function pieceMesh(p) {
    const name = `chess_${isW(p) ? 'white' : 'black'}_${{ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }[p.toLowerCase()]}`;
    const o = nodeOf(name).clone(true);
    o.position.set(0, 0, 0); o.scale.setScalar(C.piece);
    if (p.toLowerCase() === 'n') o.rotation.y = isW(p) ? Math.PI : 0;       // кони смотрят на противника
    o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    const g = new THREE.Group(); g.add(o); return g;
  }
  async function build() {
    if (!FILE) throw new Error('нет файла b_chess');
    lib = await loadProp(FILE);
    root = new THREE.Group(); root.name = 'chess'; scene.add(root);
    const tex = stoneTexture();
    const stone = (color, rep = 1) => { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rep, rep); return new THREE.MeshStandardMaterial({ color, map: t, roughness: 0.92, metalness: 0.02 }); };
    const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(C.ox + x, y, C.oz + z); m.castShadow = m.receiveShadow = true; root.add(m); return m; };
    const B = 8 * S;
    // земля двора, три ступени основания, рама доски
    { const g = new THREE.Mesh(new THREE.CircleGeometry(150, 48), new THREE.MeshStandardMaterial({ color: 0x2e2c33, roughness: 1 })); g.rotation.x = -Math.PI / 2; g.position.set(C.ox, -2.2, C.oz); g.receiveShadow = true; root.add(g); }
    box(B + 16, 0.8, B + 16, stone(0x55505a, 6), 0, -1.8, 0);
    box(B + 9, 0.8, B + 9, stone(0x6a6470, 5), 0, -1.1, 0);
    box(B + 2.4, 1.2, B + 2.4, stone(0x8a7f70, 4), 0, -0.62, 0);
    // клетки: светлый и тёмный камень, у каждой свой оттенок
    const tileGeo = new THREE.BoxGeometry(S * 0.97, 0.5, S * 0.97);
    tiles = new THREE.InstancedMesh(tileGeo, stone(0xffffff, 1), 64); tiles.castShadow = false; tiles.receiveShadow = true;
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < 64; i++) {
      const { x, z } = sq(i), light = ((i >> 3) + (i & 7)) % 2 === 0, j = (Math.random() - 0.5) * 0.08;
      m4.makeTranslation(x, -0.25, z); tiles.setMatrixAt(i, m4);
      col.set(light ? 0xd9d0bd : 0x3d3946).offsetHSL(0, 0, j); tiles.setColorAt(i, col);
    }
    root.add(tiles);
    // колонны с жаровнями вокруг доски
    const pillarMat = stone(0x6d6672, 2);
    st.fires = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8, rr = B / 2 + 11;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      box(2.2, 9, 2.2, pillarMat, x, 2.4, z); box(3, 0.7, 3, pillarMat, x, 7.2, z);
      const f = makeFlame(C.ox + x, 7.56, C.oz + z, 1); root.add(f.group);      // на чаше колонны (верх плиты 7,55)
      // свет: источник в сцену не ставится, он попадает в общий запас огней (world.lights, js/game/loop.js), пока идёт партия
      const light = new THREE.PointLight(0xff8a3c, 26, 22, 1.8); light.position.set(C.ox + x, 11.5, C.oz + z);
      st.fires.push({ x: C.ox + x, z: C.oz + z, f, light, spark: Math.random() });
    }
    // флаги сторон по углам, огромные песочные часы и стопка монет у края
    const put = (name, x, z, s, ry = 0) => { const o = nodeOf(name).clone(true); o.scale.setScalar(s); o.position.set(C.ox + x, 0, C.oz + z); o.rotation.y = ry; o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); root.add(o); return o; };
    const e = B / 2 + 2.2;
    put('flag_A_blue', -e, e, 2.6, Math.PI); put('flag_A_blue', e, e, 2.6, Math.PI);
    put('flag_A_red', -e, -e, 2.6); put('flag_A_red', e, -e, 2.6);
    {                                                        // у модели опора на донышке: переворачиваем вокруг середины, иначе часы уходят под пол
      const g = put('hourglass', e + 3.2, 0, 2.2), mid = 1.25 * 2.2, pivot = new THREE.Group();
      pivot.position.set(g.position.x, mid, g.position.z); root.add(pivot); pivot.add(g); g.position.set(0, -mid, 0);
      hourglass = pivot;
    }
    for (let k = 0; k < 7; k++) put('coin_10_gold', -e - 3 + (k % 3) * 0.4, -2 + k * 0.3, 1.6, k).position.y = -0.4 + 0.32 * k;
    // подсветка клеток: выбранная, ходы, последний ход, шах
    const disc = new THREE.CircleGeometry(S * 0.42, 24); disc.rotateX(-Math.PI / 2);
    const ring = new THREE.RingGeometry(S * 0.36, S * 0.47, 28); ring.rotateX(-Math.PI / 2);
    const plate = new THREE.PlaneGeometry(S * 0.96, S * 0.96); plate.rotateX(-Math.PI / 2);
    const mk = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); m.visible = false; m.renderOrder = 3; root.add(m); return m; };
    marks = { sel: mk(plate, 0xffd36a, 0.42), hover: mk(plate, 0xffffff, 0.16), from: mk(plate, 0x9ad07a, 0.26), to: mk(plate, 0x9ad07a, 0.32), check: mk(plate, 0xff3a2a, 0.5), dots: [], rings: [] };
    for (let k = 0; k < 28; k++) { marks.dots.push(mk(disc, 0xffe2a0, 0.5)); marks.rings.push(mk(ring, 0xff6a4a, 0.75)); }
    // Тёмный король: скелет-рыцарь в чёрном
    MANIFEST.chess_dark_king ??= { ...MANIFEST.skel_warrior, scale: (MANIFEST.skel_warrior?.scale ?? 1) * 1.35, tint: 0x5a4a78 };
    try { darkKing = new Actor('chess_dark_king'); root.add(darkKing.root); } catch (err) { console.warn('Тёмный король не появился:', err); }
    root.visible = false;
    st.built = true;
  }

  // ----- фигуры на доске -----
  function place(i, obj) { const { x, z } = sq(i); obj.position.set(x, 0, z); }
  function setupPieces() {
    for (const { obj } of pieces.values()) if (obj !== P.actor.root && obj !== darkKing?.root) root.remove(obj);
    pieces.clear(); flying.length = 0; anims.length = 0;
    for (let i = 0; i < 64; i++) {
      const p = st.s.b[i]; if (p === '.') continue;
      if (p === 'K') { pieces.set(i, { obj: null, type: 'K', hero: true }); continue; }
      if (p === 'k' && darkKing) { place(i, darkKing.root); darkKing.root.rotation.y = 0; darkKing.root.visible = true; darkKing.setState('idle'); darkKing.root.scale.setScalar(1); pieces.set(i, { obj: darkKing.root, type: 'k', actor: darkKing }); continue; }
      const obj = pieceMesh(p); place(i, obj); root.add(obj); pieces.set(i, { obj, type: p });
    }
    heroTo(kingAt(st.s.b, 'w'), true);
  }
  function heroTo(i, snap) {
    const { x, z } = sq(i);
    if (snap) { P.pos.set(x, 0, z); P.hasMove = false; P.actor.root.rotation.y = Math.PI; return; }
    P.move.set(x, 0, z); P.hasMove = true; P.target = null; P.attackTarget = null; P.interact = null;
  }

  // ----- вход и выход -----
  async function enter(tier) {
    if (G.chess || G.dng || G.castle || st.building) return;
    st.tier = tierOpen(P, 'chess', tier) ? tier : 'normal';
    ui.closeAll?.();
    if (!st.built) { ui.banner('Каменная доска поднимается из тумана…'); st.building = build(); try { await st.building; } catch (err) { console.warn('Доска не собралась:', err); ui.log('Доска «Короля шахмат» не загрузилась.'); st.building = null; return; } st.building = null; }
    W.mount?.dismount?.('Лошадь осталась у входа.');
    st.back = { x: P.pos.x, z: P.pos.z };
    G.chess = true; root.visible = true;
    for (const f of st.fires) if (!W.world.lights.includes(f.light)) W.world.lights.push(f.light);
    if (P.dead) { P.dead = false; P.actor.revive?.(); }
    P.hp = P.stats.maxHp; P.mp = P.stats.maxMp;
    newGame();
    startIntro();
    ui.refresh?.();
  }
  function newGame() {
    st.s = startPos(); st.sel = -1; st.moves = []; st.last = null; st.result = null; st.lost = [];
    setupPieces();
    W.focus.copy(P.pos);
    hud.style.display = 'block'; result.style.display = 'none';
    st.phase = 'you'; showHud(); showMarks();
  }
  function exit(silent) {
    if (!G.chess) return;
    G.chess = false; st.phase = 'off'; root.visible = false;
    for (const f of st.fires ?? []) { const i = W.world.lights.indexOf(f.light); if (i >= 0) W.world.lights.splice(i, 1); }
    hud.style.display = 'none'; result.style.display = 'none'; cine.style.display = 'none'; document.body.classList.remove('chess-cine');
    P.hasMove = false; P.target = null; P.interact = null;
    if (!silent && st.back) { P.pos.set(st.back.x + 1.5, 0, st.back.z + 2); W.focus.copy(P.pos); ui.banner('Вы вернулись в город'); }
    ui.refresh?.(); W.save?.();
  }

  // ----- облёт при входе -----
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const V = (x, y, z) => new THREE.Vector3(C.ox + x, y, C.oz + z);
  const introPath = new THREE.CatmullRomCurve3([V(-70, 46, -62), V(10, 40, -78), V(66, 30, -30), V(52, 16, 18), V(14, 5.5, -6), V(-4, 3.6, -17), V(-16, 10, 4), V(0, 38, 35)], false, 'catmullrom', 0.4);
  const introLook = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 0, 0), V(0, 0, -2), V(0, 1, -6), V(0, 2.2, -11.2), V(0, 2.2, -11.2), V(0, 1, -2), V(0, 0, 2.2)], false, 'catmullrom', 0.4);
  const ease = (t) => t * t * (3 - 2 * t);
  function startIntro() {
    st.phase = 'intro'; st.introT = 0; st.saidKing = false;
    document.body.classList.add('chess-cine'); cine.style.display = 'block';
    cine.innerHTML = '<div class="cc-bar top"></div><div class="cc-bar bot"></div><div class="cc-title"><b>Король шахмат</b><span>Каменная доска за краем моря</span></div><div class="cc-skip">Пробел — пропустить</div>';
    sfx.play('bell');
  }
  function endIntro() {
    if (st.phase !== 'intro') return;
    st.phase = 'you'; document.body.classList.remove('chess-cine'); cine.style.display = 'none';
    ui.banner(`Король шахмат · ${tierById(st.tier).name}`);
    ui.log('Вы — белый король. Щёлкните по своей фигуре, затем по подсвеченной клетке. Поставьте мат Тёмному королю.');
    showHud();
  }

  // ----- камера -----
  W.camOverride = (cam, raw) => {
    if (!G.chess) return;
    if (st.phase === 'intro') {
      st.introT += raw;
      const u = Math.min(st.introT / C.intro, 1), e = ease(u);
      introPath.getPointAt(e, camPos); introLook.getPointAt(e, camLook);
      if (!st.saidKing && u > 0.45) { st.saidKing = true; sfx.play('roar'); const t = cine.querySelector('.cc-title'); if (t) { t.innerHTML = `<b>Тёмный король</b><span>Поставьте ему мат. Награда: ${C.reward.coins.toLocaleString('ru-RU')} монет</span>`; t.classList.remove('on'); void t.offsetWidth; t.classList.add('on'); } darkKing?.attack(0.5, 'attack'); }
      cam.position.copy(camPos); cam.lookAt(camLook);
      if (u >= 1) endIntro();
      return;
    }
    // игровой вид с белой стороны; на мате камера медленно облетает поверженного короля
    if (st.phase === 'over' && st.result?.focus != null) {
      st.overT += raw;
      const { x, z } = sq(st.result.focus), a = st.overT * 0.35, d = 11 - Math.min(st.overT, 3);
      camPos.set(x + Math.sin(a) * d, 6.5, z + Math.cos(a) * d); camLook.set(x, 1.6, z);
    } else { camPos.set(C.ox, 38 * st.zoom, C.oz + 6 + 29 * st.zoom); camLook.set(C.ox, 0, C.oz + 2.2); }
    cam.position.lerp(camPos, 1 - Math.exp(-raw * 3)); cam.lookAt(camLook);
  };

  // ----- выбор и ход игрока -----
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function squareAt(ev) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return -1;
    const c = Math.floor((hit.x - C.ox) / S + 4), rr = Math.floor((hit.z - C.oz) / S + 4);
    return c >= 0 && c < 8 && rr >= 0 && rr < 8 ? rr * 8 + c : -1;
  }
  function click(i) {
    if (st.phase !== 'you' || i < 0) return;
    const p = st.s.b[i];
    const m = st.moves.find((x) => x.to === i);
    if (st.sel >= 0 && m) { st.sel = -1; st.moves = []; doMove(m); return; }
    if (p !== '.' && isW(p)) { st.sel = i; st.moves = legal(st.s).filter((x) => x.from === i); sfx.play('click'); }
    else { st.sel = -1; st.moves = []; }
    showMarks();
  }
  canvas?.addEventListener('pointerdown', (ev) => {
    if (!G.chess) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    if (st.phase === 'intro') { endIntro(); return; }
    if (ev.button === 0) click(squareAt(ev));
  }, true);
  canvas?.addEventListener('pointermove', (ev) => { if (!G.chess || !marks) return; const i = st.phase === 'you' ? squareAt(ev) : -1; st.hover = i; showMarks(); }, true);
  canvas?.addEventListener('wheel', (ev) => { if (!G.chess) return; ev.stopImmediatePropagation(); ev.preventDefault(); st.zoom = Math.max(0.7, Math.min(1.3, st.zoom * (ev.deltaY > 0 ? 1.08 : 0.93))); }, { capture: true, passive: false });
  const PASS = new Set(['Escape', 'Enter', 'NumpadEnter', 'Tab', 'F1', 'F2', 'F3', 'F4', 'F5', 'F11', 'F12']);
  window.addEventListener('keydown', (ev) => {
    if (!G.chess) return;
    const typing = ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement;
    if (typing) return;
    if (st.phase === 'intro' && (ev.code === 'Space' || ev.code === 'Escape')) { endIntro(); ev.stopImmediatePropagation(); ev.preventDefault(); return; }
    if (!PASS.has(ev.code)) { ev.stopImmediatePropagation(); if (ev.code === 'Space') ev.preventDefault(); }
  }, true);

  // ----- исполнение хода на доске -----
  function doMove(m) {
    const before = st.s;
    st.s = play(before, m);
    st.last = m; st.phase = 'anim';
    const mover = pieces.get(m.from); pieces.delete(m.from);
    const capSq = m.epCap ?? (m.cap !== '.' ? m.to : -1);
    const victim = capSq >= 0 ? pieces.get(capSq) : null; if (victim) pieces.delete(capSq);
    if (victim) st.lost.push(m.cap);
    const knight = m.piece.toLowerCase() === 'n';
    const dur = mover.hero ? 0 : 0.5 + Math.hypot((m.to & 7) - (m.from & 7), (m.to >> 3) - (m.from >> 3)) * 0.07;
    anims.push({ m, mover, victim, t: 0, dur, arc: knight ? 2.6 : 0.5, hit: false, from: sq(m.from), to: sq(m.to) });
    if (m.rook) { const r = pieces.get(m.rook[0]); pieces.delete(m.rook[0]); anims.push({ m: { from: m.rook[0], to: m.rook[1] }, mover: r, t: -0.25, dur: 0.6, arc: 0.4, from: sq(m.rook[0]), to: sq(m.rook[1]) }); pieces.set(m.rook[1], r); }
    if (m.promo) {                                            // пешка дошла до края: становится ферзём после хода
      const q = pieceMesh(m.promo); q.visible = false; root.add(q);
      anims[anims.indexOf(anims.find((a) => a.mover === mover))].promo = q;
      pieces.set(m.to, { obj: q, type: m.promo });
    } else pieces.set(m.to, mover);
    sfx.play('swing');
    flipGlass();
    st.sel = -1; st.moves = []; showMarks(); showHud();
  }
  function launch(v, from) {                                  // сбитая фигура отлетает с доски
    if (!v?.obj) return;
    const dx = v.obj.position.x - from.x, dz = v.obj.position.z - from.z, d = Math.hypot(dx, dz) || 1;
    if (v.actor) { v.actor.setState('death'); return; }
    flying.push({ obj: v.obj, vx: (dx / d) * 9, vz: (dz / d) * 9, vy: 9, spin: (Math.random() - 0.5) * 14, t: 0 });
    const p = v.obj.position;
    vfx.burst?.(new THREE.Vector3(p.x, 1, p.z), { n: 22, y: 1, color: [2.4, 1.6, 0.8], speed: 6, up: 4, life: 0.6, size: 0.5 });
    vfx.shake = Math.max(vfx.shake ?? 0, 0.25);
    sfx.play('boom');
  }
  function stepAnims(dt) {
    for (const a of anims) {
      a.t += dt;
      if (a.t < 0) continue;
      const mv = a.mover;
      if (mv.hero) {                                          // герой: удар по фигуре на клетке, потом шаг туда
        if (!a.started) { a.started = true; P.actor.root.rotation.y = Math.atan2(a.to.x - a.from.x, a.to.z - a.from.z); if (a.victim) { P.actor.attack(0.3); a.hitAt = 0.3; } else heroTo(a.m.to); }
        if (a.victim && !a.hit && a.t >= a.hitAt) { a.hit = true; launch(a.victim, a.from); heroTo(a.m.to); }
        const { x, z } = a.to;
        if ((a.hit || !a.victim) && Math.hypot(P.pos.x - x, P.pos.z - z) < 0.35) { P.pos.set(x, 0, z); P.hasMove = false; P.actor.root.rotation.y = Math.PI; a.done = true; }
        if (a.t > 6) { P.pos.set(x, 0, z); P.hasMove = false; a.done = true; }
        continue;
      }
      if (mv.actor) {                                         // Тёмный король: удар и шаг
        if (!a.started) { a.started = true; mv.obj.rotation.y = Math.atan2(a.to.x - a.from.x, a.to.z - a.from.z); if (a.victim) mv.actor.attack(0.3); }
        const lead = a.victim ? 0.35 : 0;
        if (a.victim && !a.hit && a.t >= lead) { a.hit = true; launch(a.victim, a.from); }
        const u = Math.min(Math.max((a.t - lead) / 0.7, 0), 1);
        mv.obj.position.set(a.from.x + (a.to.x - a.from.x) * u, 0, a.from.z + (a.to.z - a.from.z) * u);
        mv.actor.setState(u > 0 && u < 1 ? 'run' : 'idle');
        if (u >= 1) { mv.obj.rotation.y = 0; a.done = true; }
        continue;
      }
      const u = Math.min(a.t / a.dur, 1), e = ease(u);
      if (a.victim && !a.hit && u > 0.72) { a.hit = true; launch(a.victim, a.from); }
      mv.obj.position.set(a.from.x + (a.to.x - a.from.x) * e, Math.sin(Math.PI * u) * a.arc, a.from.z + (a.to.z - a.from.z) * e);
      if (u >= 1) {
        a.done = true; vfx.ring?.(new THREE.Vector3(a.to.x, 0.05, a.to.z), 0xe8d9a8, 1.6, 0.3, 0.4, 0.12, 1);
        if (a.promo) { root.remove(mv.obj); a.promo.visible = true; place(a.m.to, a.promo); vfx.burst?.(new THREE.Vector3(a.to.x, 1.5, a.to.z), { n: 30, y: 1.5, color: [2.6, 2.2, 1], speed: 4, up: 5, life: 0.8, size: 0.5 }); sfx.play('level'); }
      }
    }
    for (let k = anims.length - 1; k >= 0; k--) if (anims[k].done) anims.splice(k, 1);
    for (let k = flying.length - 1; k >= 0; k--) {
      const f = flying[k]; f.t += dt; f.vy -= 22 * dt;
      f.obj.position.x += f.vx * dt; f.obj.position.y += f.vy * dt; f.obj.position.z += f.vz * dt;
      f.obj.rotation.x += f.spin * dt; f.obj.rotation.z += f.spin * 0.6 * dt;
      const s = Math.max(0.01, 1 - Math.max(0, f.t - 0.6) * 2); f.obj.scale.setScalar(s);
      if (f.t > 1.2) { root.remove(f.obj); flying.splice(k, 1); }
    }
    if (st.phase === 'anim' && !anims.length) afterMove();
  }
  function afterMove() {
    const v = verdict(st.s);
    if (v) { finish(v); return; }
    if (inCheck(st.s)) { ui.banner(st.s.side === 'w' ? 'Шах вам!' : 'Шах Тёмному королю!'); sfx.play('bell'); }
    if (st.s.side === 'b') {
      st.phase = 'ai'; showHud();
      setTimeout(() => {
        if (!G.chess || st.phase !== 'ai') return;
        const m = bestMove(st.s, st.tier);
        if (m) doMove(m); else finish(verdict(st.s) ?? { end: 'stalemate' });
      }, 650);
    } else { st.phase = 'you'; showHud(); showMarks(); }
  }
  function flipGlass() { if (hourglass) st.glass = { t: 0, from: hourglass.rotation.z, to: hourglass.rotation.z + Math.PI }; }

  // ----- итог -----
  function finish(v) {
    st.phase = 'over'; st.overT = 0;
    const won = v.end === 'mate' && v.winner === 'w', lost = v.end === 'mate' && v.winner === 'b';
    st.result = { won, lost, end: v.end, focus: v.end === 'mate' ? kingAt(st.s.b, won ? 'b' : 'w') : null };
    let reward = null;
    if (won) {
      const r = C.reward, t = tierById(st.tier);
      reward = { coins: r.coins, xp: Math.round(r.xp * t.reward), sp: Math.round(r.sp * t.reward) };
      P.coins += reward.coins; W.gainXp?.(reward.xp, reward.sp);
      const i = TIERS.indexOf(t);
      if (markWon(P, 'chess', t.id) && TIERS[i + 1]) reward.unlock = TIERS[i + 1].name;
      darkKing?.setState('death');
      const { x, z } = sq(st.result.focus);
      for (let k = 0; k < 4; k++) setTimeout(() => vfx.burst?.(new THREE.Vector3(x, 2, z), { n: 40, y: 2, color: [2.8, 2.1, 0.6], speed: 7, up: 7, life: 1.1, size: 0.6 }), k * 350);
      sfx.play('bossdown'); setTimeout(() => sfx.play('quest'), 900);
      W.save?.();
    } else if (lost) { darkKing?.attack(0.4); sfx.play('death'); }
    ui.banner(won ? 'Мат! Тёмный король повержен' : lost ? 'Мат. Тёмный король победил' : 'Ничья');
    const why = { mate: won ? 'Вы поставили мат Тёмному королю.' : 'Тёмный король поставил вам мат.', stalemate: 'Пат: ходить некуда, но шаха нет.', dead: 'На доске не осталось сил для мата.', fifty: 'Пятьдесят ходов без взятий и ходов пешками.', long: 'Партия слишком затянулась.', resign: 'Вы сдались.' }[v.end];
    setTimeout(() => {
      if (!G.chess) return;
      result.innerHTML = `<h3>${won ? 'Победа' : lost || v.end === 'resign' ? 'Поражение' : 'Ничья'}</h3><p>${why}</p>`
        + (reward ? `<p class="cr-reward"><b>+${reward.coins.toLocaleString('ru-RU')}</b> монет · +${reward.xp} опыта · +${reward.sp} очков умений${reward.unlock ? `<br>Открыта сложность «${reward.unlock}»` : ''}</p>` : '')
        + `<p class="cr-moves">Ходов: ${Math.ceil(st.s.ply / 2)} · Сбито фигур: ${st.lost.filter((p) => !isW(p)).length} из 15</p>`
        + '<div class="cr-go"><button type="button" class="btn gold" data-c="again">Новая партия</button><button type="button" class="btn" data-c="leave">В город</button></div>';
      result.style.display = 'block'; showHud();
    }, won || lost ? 2600 : 600);
    st.sel = -1; st.moves = []; showMarks(); showHud();
  }
  function resign() { if (!G.chess || st.phase === 'over' || st.phase === 'intro') return; finish({ end: 'resign' }); }

  // ----- подсветка -----
  function showMarks() {
    if (!marks) return;
    const at = (m, i, y = 0.02) => { const { x, z } = sq(i); m.position.set(x, y, z); m.visible = true; };
    for (const k of ['sel', 'hover', 'from', 'to', 'check']) marks[k].visible = false;
    for (const d of marks.dots) d.visible = false;
    for (const d of marks.rings) d.visible = false;
    if (!G.chess || !st.s) return;
    if (st.last) { at(marks.from, st.last.from, 0.015); at(marks.to, st.last.to, 0.015); }
    if (st.sel >= 0) at(marks.sel, st.sel, 0.025);
    if (st.hover >= 0 && st.phase === 'you') at(marks.hover, st.hover, 0.03);
    st.moves.forEach((m, k) => { if (k < 28) at(m.cap !== '.' ? marks.rings[k] : marks.dots[k], m.to, 0.04); });
    if (st.phase !== 'over' && inCheck(st.s)) at(marks.check, kingAt(st.s.b, st.s.side), 0.02);
  }

  // ----- интерфейс -----
  const css = document.createElement('style');
  css.textContent = `
#chess-hud{position:fixed;top:19em;right:1.2em;z-index:30;min-width:17em;padding:.7em 1.2em .8em;text-align:center;display:none;font-size:calc(var(--s,1)*1em)}
#chess-hud h3{margin:0 0 .15em;font-family:Forum,serif;font-size:1.5em;letter-spacing:.04em;color:#f0dca8}
#chess-hud .ch-turn{font-size:1.05em;color:#e9e2cf}
#chess-hud .ch-turn.ai{color:#c9a0ff}#chess-hud .ch-turn.check{color:#ff8a6a}
#chess-hud .ch-lost{margin-top:.3em;font-size:1.25em;letter-spacing:.06em;min-height:1.2em;color:#d8cfb8}
#chess-hud .ch-lost i{font-style:normal;opacity:.55;font-size:.75em;margin:0 .4em}
#chess-hud .ch-go{margin-top:.5em;display:flex;gap:.5em;justify-content:center}
#chess-hud .ch-go button{font-size:.85em;padding:.3em .9em}
#chess-result{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:40;min-width:24em;padding:1.2em 1.8em;text-align:center;display:none;font-size:calc(var(--s,1)*1em)}
#chess-result h3{font-family:Forum,serif;font-size:2.2em;margin:.1em 0 .3em;color:#f0dca8}
#chess-result p{margin:.4em 0;color:#e2dac6}#chess-result .cr-reward b{color:#ffd56a;font-size:1.3em}
#chess-result .cr-moves{opacity:.7;font-size:.9em}#chess-result .cr-go{display:flex;gap:.6em;justify-content:center;margin-top:.9em}
#chess-cine{position:fixed;inset:0;z-index:35;pointer-events:none;display:none}
#chess-cine .cc-bar{position:absolute;left:0;right:0;height:11vh;background:#000;animation:ccbar .9s ease-out both}
#chess-cine .cc-bar.top{top:0}#chess-cine .cc-bar.bot{bottom:0}
@keyframes ccbar{from{height:0}}
#chess-cine .cc-title{position:absolute;left:0;right:0;bottom:15vh;text-align:center;color:#f3e3b6;text-shadow:0 2px 12px #000;animation:cctitle 1.6s ease-out both}
#chess-cine .cc-title.on{animation:cctitle 1.6s ease-out both}
#chess-cine .cc-title b{display:block;font-family:Forum,serif;font-weight:400;font-size:4.2em;letter-spacing:.08em}
#chess-cine .cc-title span{font-size:1.3em;opacity:.85}
@keyframes cctitle{from{opacity:0;transform:translateY(.6em)}to{opacity:1;transform:none}}
#chess-cine .cc-skip{position:absolute;right:2em;bottom:4vh;color:#bbb;font-size:.95em}
body.chess-cine #chess-hud,body.chess-cine #hud,body.chess-cine #minimap,body.chess-cine .hud{opacity:0;pointer-events:none;transition:opacity .4s}`;
  document.head.appendChild(css);
  const hud = document.createElement('div'); hud.id = 'chess-hud'; hud.className = 'skin-panel riveted';
  const result = document.createElement('div'); result.id = 'chess-result'; result.className = 'skin-panel riveted'; result.setAttribute('role', 'dialog');
  const cine = document.createElement('div'); cine.id = 'chess-cine';
  document.body.append(hud, result, cine);
  const GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', P: '♙', N: '♘', B: '♗', R: '♖', Q: '♕' };
  function showHud() {
    if (!G.chess || !st.s) return;
    const check = st.phase !== 'over' && inCheck(st.s);
    const turn = st.phase === 'over' ? (st.result?.won ? 'Победа: мат Тёмному королю' : st.result?.lost ? 'Поражение: вам поставлен мат' : st.result?.end === 'resign' ? 'Вы сдались' : 'Ничья')
      : st.phase === 'ai' || (st.phase === 'anim' && st.s.side === 'w' && st.last && !isW(st.last.piece)) ? 'Тёмный король думает…'
        : st.s.side === 'w' ? (check ? 'Шах! Ваш ход: спасайте короля' : 'Ваш ход') : 'Ход Тёмного короля';
    const mine = st.lost.filter((p) => !isW(p)).map((p) => GLYPH[p]).join(''), theirs = st.lost.filter((p) => isW(p)).map((p) => GLYPH[p]).join('');
    hud.innerHTML = `<h3>Король шахмат</h3><div class="ch-turn${st.phase === 'ai' ? ' ai' : ''}${check ? ' check' : ''}">${turn}</div>`
      + `<div class="ch-lost">${mine || '—'}<i>${tierById(st.tier).name}</i>${theirs || '—'}</div>`
      + `<div class="ch-go">${st.phase === 'over' ? '' : '<button type="button" class="btn" data-c="resign">Сдаться</button>'}<button type="button" class="btn" data-c="leave">Покинуть доску</button></div>`;
  }
  const onBtn = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const c = b.dataset.c;
    if (c === 'resign') resign();
    else if (c === 'leave') exit(false);
    else if (c === 'again') { result.style.display = 'none'; darkKing?.revive?.(); newGame(); sfx.play('bell'); ui.banner(`Новая партия · ${tierById(st.tier).name}`); }
  };
  hud.addEventListener('click', onBtn); result.addEventListener('click', onBtn);

  // ----- каждый кадр -----
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (!G.chess) return;
    try {
      if (Math.hypot(P.pos.x - C.ox, P.pos.z - C.oz) > 200) { exit(true); return; }      // героя унесло (телепорт, возрождение)
      stepAnims(dt);
      darkKing?.update(dt);
      if (st.glass && hourglass) { st.glass.t += dt; const u = Math.min(st.glass.t / 0.8, 1); hourglass.rotation.z = st.glass.from + (st.glass.to - st.glass.from) * ease(u); if (u >= 1) st.glass = null; }
      flameTime.value = now / 1000;
      for (const f of st.fires ?? []) {
        f.f.tick(flameTime.value);
        if ((f.spark -= dt * 7) <= 0) {                     // искры: мелкие, яркие, взлетают и гаснут; изредка выстреливает крупная
          f.spark = 0.4 + Math.random() * 0.8; const big = Math.random() < 0.15, r = () => Math.random() - 0.5;
          vfx.emit(f.x + r() * 0.9, 8.1, f.z + r() * 0.9, r() * (big ? 2.4 : 1), (big ? 4.5 : 2.6) + Math.random() * 1.8, r() * (big ? 2.4 : 1), 0.7 + Math.random() * 0.8, big ? 0.32 : 0.2, 3, 1.4, 0.35, big ? 1.8 : 0.3);
        }
      }
      if (P.hp < P.stats.maxHp) P.hp = P.stats.maxHp;
    } catch (err) { console.warn('Король шахмат:', err); }
  }
  requestAnimationFrame(frame);

  const api = {
    enter, exit, leave: () => exit(false), resign, state: st, config: C,
    win() { if (G.chess) finish({ end: 'mate', winner: 'w' }); },
    skip: endIntro,
    click,                                                   // для проверки: __game.chess.click(клетка) — то же, что щелчок по клетке
    target: () => null,
    card: (pick, here) => chessCard(W, pick, here),
    // для проверки: найти ход компьютера в позиции
    _rules: { startPos, legal, play, verdict, bestMove, inCheck },
  };
  W.chess = api;
  return api;
}
