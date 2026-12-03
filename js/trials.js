// ============================================================================
//  ИСПЫТАНИЯ: ступени сложности, очки, звания и таблица рекордов осады.
//  Ступени общие для «Защиты замка» и «Костяных чертогов». Героическая открывается победой на обычной,
//  Кошмар открывается победой на героической. Победа на ступени запоминается в сохранении героя (P.trials).
//  Таблица рекордов осады общая для всех героев этого браузера: localStorage, ключ BOARD_KEY.
//  Баланс правится здесь: множители силы врагов, добычи и награды.
// ============================================================================

// hp, atk: множители силы врагов; lvl: на сколько уровней враги старше; gear: множитель шанса вещи с врага;
// q: на сколько ступеней качества лучше выпавшая вещь; coins: множитель монет с врагов;
// reward: множитель награды за победу; prize: качество гарантированной вещи за победу (−1: нет вещи);
// score: множитель очков в таблице рекордов.
export const TIERS = [
  { id: 'normal', name: 'Обычная', short: 'I', color: '#cfc7b2', hp: 1, atk: 1, lvl: 0, gear: 1, q: 0, coins: 1, reward: 1, prize: -1, score: 1,
    note: 'Враги вашего уровня' },
  { id: 'heroic', name: 'Героическая', short: 'II', color: '#7fb6ff', hp: 1.7, atk: 1.35, lvl: 2, gear: 1.8, q: 1, coins: 1.6, reward: 2, prize: 2, score: 1.6,
    note: 'Враги крепче и на 2 уровня старше. Вещи на ступень лучше, за победу редкая вещь' },
  { id: 'nightmare', name: 'Кошмар', short: 'III', color: '#ff8a6a', hp: 2.6, atk: 1.75, lvl: 4, gear: 2.6, q: 2, coins: 2.4, reward: 3.5, prize: 3, score: 2.4,
    note: 'Враги вдвое крепче и на 4 уровня старше. Вещи на две ступени лучше, за победу эпическая вещь' },
];
export const tierById = (id) => TIERS.find((t) => t.id === id) ?? TIERS[0];

// Открыта ли ступень: первая всегда, следующая после победы на предыдущей. mode: 'castle' или 'dng'
export function tierOpen(P, mode, id) {
  const i = TIERS.findIndex((t) => t.id === id);
  if (i <= 0) return true;
  return !!P.trials?.[mode]?.won?.[TIERS[i - 1].id];
}
export function markWon(P, mode, id) {
  P.trials ??= {}; P.trials[mode] ??= { won: {} }; P.trials[mode].won ??= {};
  const first = !P.trials[mode].won[id];
  P.trials[mode].won[id] = true;
  return first;
}

// Сила врага на ступени: e.st и e.hp правятся на месте, e.tier читает добыча в js/game/enemies.js
export function applyTier(e, T) {
  if (!T || T.id === 'normal') return e;
  e.st = { ...e.st, hp: Math.round(e.st.hp * T.hp), atk: e.st.atk * T.atk };
  e.hp = e.st.hp; e.tier = T;
  return e;
}

// ----- очки осады -----
// Волна даёт 100, победа 500, уцелевший замок до 250, уцелевшие ворота до 150, быстрая победа до 300.
// Сумма умножается на множитель ступени.
export const PAR_TIME = 900;                                   // секунд: быстрее этого начисляется бонус за скорость
export function siegeScore({ waves, won, keep, gate, time, tier }) {
  const T = tierById(tier);
  const base = waves * 100 + (won ? 500 : 0) + Math.round(keep * 250) + Math.round(gate * 150) + (won ? Math.max(0, Math.round((PAR_TIME - time) / 3)) : 0);
  return Math.round(base * T.score);
}
// Оценка забега: S, A, B, C, D
export function siegeGrade({ waves, won, keep, total = 10 }) {
  if (won && keep >= 0.8) return 'S';
  if (won && keep >= 0.45) return 'A';
  if (won) return 'B';
  return waves >= total * 0.6 ? 'C' : 'D';
}
export const GRADE_COLOR = { S: '#ffd36a', A: '#b8f08a', B: '#8fc8ff', C: '#d9c7a0', D: '#b59a8a' };
// Звание по лучшему результату
export const RANKS = [[0, 'Новобранец'], [700, 'Часовой'], [1500, 'Страж стены'], [2600, 'Защитник'], [4000, 'Комендант'], [6000, 'Щит острова'], [8500, 'Легенда стен']];
export function rankOf(score) {
  let i = 0; while (i + 1 < RANKS.length && score >= RANKS[i + 1][0]) i++;
  return { name: RANKS[i][1], index: i, from: RANKS[i][0], to: RANKS[i + 1]?.[0] ?? null, next: RANKS[i + 1]?.[1] ?? null };
}
export const fmtTime = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ----- таблица рекордов -----
const BOARD_KEY = 'talking-island-siege-board';
const BOARD_MAX = 30;
export function loadBoard() {
  try { const b = JSON.parse(localStorage.getItem(BOARD_KEY)); return Array.isArray(b) ? b : []; } catch { return []; }
}
// Записать забег. Возвращает { place, best, board }: место в общей таблице (с 1) и был ли это личный рекорд героя
export function addRecord(rec) {
  const board = loadBoard();
  const mine = board.filter((r) => r.hero === rec.hero);
  const best = !mine.length || rec.score > Math.max(...mine.map((r) => r.score));
  rec.id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  board.push(rec);
  board.sort((a, b) => b.score - a.score || a.time - b.time);
  const kept = board.slice(0, BOARD_MAX);
  try { localStorage.setItem(BOARD_KEY, JSON.stringify(kept)); } catch { /* хранилище недоступно */ }
  const place = kept.findIndex((r) => r.id === rec.id) + 1;
  return { place: place || null, best, board: kept, id: rec.id };
}
export function bestOf(hero) {
  const mine = loadBoard().filter((r) => r.hero === hero);
  return mine.length ? mine.reduce((a, b) => (b.score > a.score ? b : a)) : null;
}
