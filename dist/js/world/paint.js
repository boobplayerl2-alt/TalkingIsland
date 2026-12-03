// Текстуры, нарисованные кодом, и мелкие помощники для сборки мира
import * as THREE from 'three';

export const PI = Math.PI;
export const R = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];

// ---------------------------------------------------------------------------
//  Текстуры, нарисованные кодом
// ---------------------------------------------------------------------------
export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
export function wrap(S, cx, cy, r, fn) {
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
    if (cx + ox + r < 0 || cx + ox - r > S || cy + oy + r < 0 || cy + oy - r > S) continue;
    fn(cx + ox, cy + oy);
  }
}
export function blotches(x, S, n, tones, rMin, rMax, aMin, aMax) {
  for (let i = 0; i < n; i++) {
    const r = R(rMin, rMax), k = R(0.5, 1), rot = R(0, 3);
    x.globalAlpha = R(aMin, aMax);
    x.fillStyle = pick(tones);
    wrap(S, R(0, S), R(0, S), r, (px, py) => { x.beginPath(); x.ellipse(px, py, r, r * k, rot, 0, 7); x.fill(); });
  }
  x.globalAlpha = 1;
}
export function paintGrass(x, S) {
  x.fillStyle = '#7d9a45'; x.fillRect(0, 0, S, S);
  blotches(x, S, 2600, ['#93ad55', '#6b8c3c', '#a5ba62', '#5f8238', '#b3c26e', '#789844'], 14, 46, 0.06, 0.16);
  blotches(x, S, 3200, ['#8aa64e', '#6f9040', '#9cb35a', '#648a3a'], 4, 16, 0.05, 0.14);
  x.lineCap = 'round';
  for (let i = 0; i < 5600; i++) {
    const len = R(3, 10), ang = -PI / 2 + R(-0.7, 0.7);
    x.globalAlpha = R(0.1, 0.26);
    x.strokeStyle = pick(['#a2b860', '#8fab52', '#b4c270', '#6f9040', '#c0c97c', '#5f8238']);
    x.lineWidth = R(0.6, 1.5);
    wrap(S, R(0, S), R(0, S), 10, (px, py) => { x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len); x.stroke(); });
  }
  x.globalAlpha = 1;
}
// Плоский камень тропы: неровные плиты; края полотна прозрачные
export function paintFlagstones(x, W, H) {
  x.fillStyle = '#cfae72'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { x.globalAlpha = R(0.08, 0.25); x.fillStyle = pick(['#b8945a', '#dcc088', '#c4a468', '#e6cf9c']); const r = R(2, 9), px = R(0, W), py = R(0, H); for (const oy of [-H, 0, H]) { x.beginPath(); x.ellipse(px, py + oy, r, r * R(0.5, 1), R(0, 3), 0, 7); x.fill(); } }
  x.globalAlpha = 1;
  const cols = 5, rows = 8, cw = W / cols, ch = H / rows;
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
    const cx = (gx + 0.5 + (gy % 2 ? 0.25 : -0.25) + R(-0.2, 0.2)) * cw, cy = (gy + 0.5 + R(-0.2, 0.2)) * ch, l = R(196, 232);
    if (Math.random() < 0.45) continue;                      // камни лежат вразброс, между ними песок
    for (const oy of [-H, 0, H]) {
      x.fillStyle = `rgb(${l},${l - 8},${l - 22})`;
      x.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * 6.283 + 0.3, rx = cw * R(0.26, 0.4), ry = ch * R(0.24, 0.36);
        const px = cx + Math.cos(a) * rx, py = cy + oy + Math.sin(a) * ry;
        if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.closePath(); x.fill();
      x.strokeStyle = 'rgba(120,96,60,0.35)'; x.lineWidth = 1.5; x.stroke();
    }
  }
  edgeFade(x, W, H);
}
export function paintDirtRoad(x, W, H) {
  x.fillStyle = '#b89460'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 1400; i++) {
    x.globalAlpha = R(0.1, 0.35); x.fillStyle = pick(['#9a7a4c', '#cdb07e', '#8a6c42', '#d8be8c', '#a88856']);
    const r = R(1, 7), px = R(0, W), py = R(0, H);
    for (const oy of [-H, 0, H]) { x.beginPath(); x.ellipse(px, py + oy, r, r * R(0.5, 1), R(0, 3), 0, 7); x.fill(); }
  }
  x.globalAlpha = 0.22; x.strokeStyle = '#7a5e3a'; x.lineWidth = 5;
  for (const u of [0.36, 0.64]) { x.beginPath(); x.moveTo(W * u, 0); x.lineTo(W * u, H); x.stroke(); }   // колеи
  x.globalAlpha = 1;
  edgeFade(x, W, H);
}
export function edgeFade(x, W, H) {                               // рваные прозрачные обочины
  x.globalCompositeOperation = 'destination-out';
  for (const side of [0, 1]) {
    const g = x.createLinearGradient(side ? W : 0, 0, side ? W * 0.82 : W * 0.18, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(side ? W * 0.82 : 0, 0, W * 0.18, H);
    for (let i = 0; i < 46; i++) { x.beginPath(); x.arc(side ? W - R(0, W * 0.07) : R(0, W * 0.07), R(0, H), R(4, 12), 0, 7); x.fill(); }
  }
  x.globalCompositeOperation = 'source-over';
}
export function paintCobble(x, S) {
  x.fillStyle = '#6a675e'; x.fillRect(0, 0, S, S);
  const n = 9, c = S / n;
  for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
    const l = R(122, 142);
    x.fillStyle = `rgb(${l},${l - 3},${l - 10})`;
    wrap(S, (gx + 0.5 + (gy % 2) * 0.5) * c, (gy + 0.5) * c, c, (px, py) => { x.beginPath(); x.ellipse(px, py, c * R(0.4, 0.47), c * R(0.36, 0.44), R(0, 3), 0, 7); x.fill(); });
  }
}
export function paintStoneWall(x, S) {
  x.fillStyle = '#5a5850'; x.fillRect(0, 0, S, S);
  const rows = 6, h = S / rows;
  for (let r = 0; r < rows; r++) {
    let px = r % 2 ? -h * 0.8 : 0;
    while (px < S) {
      const w = h * R(1.3, 2.2), l = R(120, 165);
      x.fillStyle = `rgb(${l},${l - 4},${l - 14})`;
      x.fillRect(px + 2, r * h + 2, w - 4, h - 4);
      px += w;
    }
  }
  blotches(x, S, 300, ['#4a5a34', '#3a3a34'], 3, 12, 0.06, 0.2);
}
export function paintThatch(x, S) {
  x.fillStyle = '#7d6638'; x.fillRect(0, 0, S, S);
  x.lineCap = 'round';
  for (let i = 0; i < 3800; i++) {
    const px = R(0, S), py = R(0, S), len = R(8, 30);
    x.globalAlpha = R(0.2, 0.6);
    x.strokeStyle = pick(['#a58c4c', '#8c7440', '#c2a85e', '#6d5830', '#b39a58', '#5a4826']);
    x.lineWidth = R(0.7, 1.8);
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + R(-3, 3), py + len); x.stroke();
  }
  x.globalAlpha = 1;
}
export function paintWheat(x, S) {
  x.fillStyle = '#b89a3c'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? 'rgba(90,70,20,0.28)' : 'rgba(240,220,120,0.18)'; x.fillRect(0, (i / 16) * S, S, S / 32); }
  x.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    x.globalAlpha = R(0.2, 0.55); x.strokeStyle = pick(['#d8bc58', '#a88a30', '#e6d27a', '#8a7028']); x.lineWidth = R(0.8, 1.8);
    const px = R(0, S), py = R(0, S);
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + R(-3, 3), py - R(5, 12)); x.stroke();
  }
  x.globalAlpha = 1;
}
export function paintCloth(x, S) {
  x.fillStyle = '#c9bfa6'; x.fillRect(0, 0, S, S);
  blotches(x, S, 500, ['#b3a88e', '#d8d0ba', '#9c917a', '#a89a7c'], 4, 20, 0.08, 0.25);
  x.strokeStyle = 'rgba(70,60,40,0.35)'; x.lineWidth = 2;
  for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo((i / 4) * S, 0); x.lineTo((i / 4) * S, S); x.stroke(); }     // швы
  x.fillStyle = 'rgba(110,80,50,0.5)'; x.fillRect(S * 0.55, S * 0.4, S * 0.16, S * 0.14);                        // заплата
}
export function paintLogs(x, S) {
  const n = 6, h = S / n;
  for (let i = 0; i < n; i++) {
    const g = x.createLinearGradient(0, i * h, 0, (i + 1) * h);
    g.addColorStop(0, '#2a1c11'); g.addColorStop(0.35, '#6b4b2c'); g.addColorStop(0.6, '#5a3e24'); g.addColorStop(1, '#22160d');
    x.fillStyle = g; x.fillRect(0, i * h, S, h);
  }
}
export function paintBirch(x, S) {
  x.fillStyle = '#e6e2d6'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 46; i++) {
    x.globalAlpha = R(0.5, 0.95); x.fillStyle = pick(['#1c1a18', '#3a3632', '#55504a']);
    x.beginPath(); x.ellipse(R(0, S), R(0, S), R(6, 30), R(1.5, 5), R(-0.1, 0.1), 0, 7); x.fill();
  }
  x.globalAlpha = 1;
}
export function paintWeb(x, S) {
  const c = S / 2;
  x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 2; x.shadowColor = '#fff'; x.shadowBlur = 4;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; x.beginPath(); x.moveTo(c, c); x.lineTo(c + Math.cos(a) * c, c + Math.sin(a) * c); x.stroke(); }
  x.lineWidth = 1.3;
  for (let r = 0.14; r < 1; r += 0.13) {
    x.beginPath();
    for (let i = 0; i <= 12; i++) { const a = (i / 12) * 6.283, rr = c * r * (i % 2 ? 0.94 : 1); if (i === 0) x.moveTo(c + rr, c); else x.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); }
    x.stroke();
  }
}
export function paintDot(x, S) {
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#fff'); g.addColorStop(0.6, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
}
export function textTexture(text, fg = '#f0e2b8', bg = '#3a2a1a') {
  return canvasTex(256, 64, (x, W, H) => {
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#1c130b'; x.lineWidth = 6; x.strokeRect(3, 3, W - 6, H - 6);
    x.fillStyle = fg; x.font = '600 30px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, W / 2, H / 2 + 2, W - 24);
  });
}

// ---------------------------------------------------------------------------
//  Сборка мира
// ---------------------------------------------------------------------------
export const MAP_VIEW = { cx: -140, cz: 190, size: 2500 };       // квадрат, в который вписан остров (для карты и слоя оттенков)
