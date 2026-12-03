import { COLUMNS, KEYS, ROWS, TILE } from './icon-index.js';

const cells = new Map(KEYS.map((key, index) => [key, [index % COLUMNS, Math.floor(index / COLUMNS)]]));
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
  const key = cells.has(id) ? id : 'bag';
  const [col, row] = cells.get(key);
  const x = col * 100 / (COLUMNS - 1), y = row * 100 / (ROWS - 1);
  return `<span class="game-icon${variant ? ' '+variant : ''}" aria-hidden="true" data-icon="${key}" data-tone="${tones.get(key) ?? 'metal'}" style="--ix:${x}%;--iy:${y}%;--iw:${COLUMNS*100}%;--ih:${ROWS*100}%"></span>`;
}

export const skillArt = id => art(id);
export const itemArt = item => art(item?.base ?? 'slot-weapon');

export function paintIcon(ctx, id, x, y, size, angle = 0) {
  if (!atlas) {
    atlas = new Image();
    atlas.src = atlasUrl;
  }
  const cell = cells.get(id);
  if (!cell || !atlas.complete || !atlas.naturalWidth) return false;
  const sx = cell[0]*TILE, sy = cell[1]*TILE;
  ctx.save();
  ctx.translate(x,y);
  if (angle) ctx.rotate(angle);
  ctx.drawImage(atlas,sx,sy,TILE,TILE,-size/2,-size/2,size,size);
  ctx.restore();
  return true;
}
