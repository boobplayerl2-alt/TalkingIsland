import { COLUMNS, KEYS, ROWS, TILE } from './icon-index.js';

const cells = new Map(KEYS.map((key, index) => [key, [index % COLUMNS, Math.floor(index / COLUMNS)]]));
// Значки для ключей без своей картинки: вещи старших ступеней (helmet_9 → helmet_4), секиры Большой земли, умения профессий
export const ICON_ALIAS = {};
function resolve(id) {
  if (cells.has(id)) return id;
  if (ICON_ALIAS[id] && cells.has(ICON_ALIAS[id])) return ICON_ALIAS[id];
  const ax = /^axe_(\d+)$/.exec(id ?? '');
  if (ax) return +ax[1] % 2 ? 'lord_axe' : 'knight_axe';
  const t = /^(.*)_(\d+)$/.exec(id ?? '');
  if (t && +t[2] > 5) { const k = `${t[1]}_${(+t[2] - 1) % 5 + 1 > 2 ? (+t[2] - 1) % 5 + 1 : 5}`; if (cells.has(k)) return k; }
  return null;
}
const tones = new Map();
for (const [tone, list] of Object.entries({
  red: 'hp fireball meteor rage bloodlust bossquest',
  blue: 'mp frostwave dash spark safe lake',
  green: 'poison toughness herb ready focus volley fan arrowrain tumble thornbolt rootgrasp wildleap thornstorm grovepower',
  violet: 'arcane blink teleport',
  gold: 'coins lighthammer blessing consecrate onslaught shieldbash fire rest quest earthshatter charge cleave',
  brown: 'wood pelt bag book journal map home gate mat'
})) for (const id of list.split(' ')) tones.set(id, tone);

const atlasUrl = new URL('../art/icons/kaykit.png', import.meta.url).href;
let atlas;

export function art(id, variant = '') {
  const key = resolve(id) ?? 'bag';
  const [col, row] = cells.get(key);
  const x = col * 100 / (COLUMNS - 1), y = row * 100 / (ROWS - 1);
  return `<span class="game-icon${variant ? ' '+variant : ''}" aria-hidden="true" data-icon="${key}" data-tone="${tones.get(key) ?? tones.get(id) ?? 'metal'}" style="--ix:${x}%;--iy:${y}%;--iw:${COLUMNS*100}%;--ih:${ROWS*100}%"></span>`;
}

export const skillArt = id => art(id);
export const itemArt = item => art(item?.base ?? 'slot-weapon');

export function paintIcon(ctx, id, x, y, size, angle = 0) {
  if (!atlas) {
    atlas = new Image();
    atlas.src = atlasUrl;
  }
  const cell = cells.get(resolve(id));
  if (!cell || !atlas.complete || !atlas.naturalWidth) return false;
  const sx = cell[0]*TILE, sy = cell[1]*TILE;
  ctx.save();
  ctx.translate(x,y);
  if (angle) ctx.rotate(angle);
  ctx.drawImage(atlas,sx,sy,TILE,TILE,-size/2,-size/2,size,size);
  ctx.restore();
  return true;
}
