import { paintIcon } from './icons.js';

const RADIUS = 7;
const offsets = [[0, 0]];
for (const distance of [16, 25]) for (let i = 0; i < 8; i++) {
  const angle = i * Math.PI / 4;
  offsets.push([Math.cos(angle) * distance, Math.sin(angle) * distance]);
}

export function drawCityNpcMarkers(ctx, npcs, mx, mz, icons, covered) {
  const cx = ctx.canvas.width / 2, cy = ctx.canvas.height / 2;
  const limit = Math.min(cx, cy) - RADIUS - 3;
  const marks = [];
  ctx.save();
  for (const npc of npcs) {
    const atX = mx(npc.x), atY = mz(npc.z);
    if (Math.hypot(atX - cx, atY - cy) > limit) continue;
    const position = offsets.find(([dx, dy]) => {
      const x = atX + dx, y = atY + dy;
      return Math.hypot(x - cx, y - cy) <= limit && covered.every(([px, py, radius]) => Math.hypot(x - px, y - py) >= RADIUS + radius + 1);
    });
    if (!position) continue;
    const [dx, dy] = position, x = atX + dx, y = atY + dy;
    marks.push({ x, y, def: npc.def });
    covered.push([x, y, RADIUS]);
    if (dx || dy) {
      ctx.strokeStyle = '#e5c57f'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(atX, atY); ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.fillStyle = '#1c212c'; ctx.strokeStyle = '#ead3a0'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, RADIUS, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    paintIcon(ctx, icons[npc.def.role] ?? 'talk', x, y, 13);
  }
  ctx.restore();
  return marks;
}
