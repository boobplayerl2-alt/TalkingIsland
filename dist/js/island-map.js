// Объёмная карта острова. Рельеф и миниатюры рисуются один раз, координаты меток проецируются тем же ракурсом.
import { CONFIG, CAMP, CIRCUS, BROOK, ROADS, PONDS, HAMLETS, STEADS, CAMPSITES, FARM, BELFRY,
  islandR, onIsland, zoneAt, distToRoads } from './data.js';
import { groundH } from './terrain.js';

const yaw = Math.PI / 13;
const cos = Math.cos(yaw), sin = Math.sin(yaw);
const tilt = .72, lift = .77;
const depth = (x, z) => z * cos - x * sin;
const coast = Array.from({ length: 192 }, (_, i) => {
  const a = i / 192 * Math.PI * 2;
  return [Math.cos(a), Math.sin(a), islandR(a)];
});
const colors = {
  city: [150, 131, 96], n3: [64, 86, 62], n2: [78, 111, 65], n1: [119, 142, 79],
  w4: [122, 113, 100], w3: [132, 118, 100], w2: [139, 133, 103], w1: [145, 151, 87],
  s1: [140, 153, 85], s2: [168, 160, 101], s3: [127, 125, 101],
  e1: [128, 148, 79], e2: [158, 125, 87],
};
const hills = [
  // Высоты слегка усилены для чтения рельефа при обзоре всего острова.
  [-720, -65, 155, 108], [-558, 100, 145, 88], [-430, -145, 114, 93],
  [-550, -225, 130, 77], [485, -36, 122, 69], [520, 135, 105, 78],
  [24, -527, 129, 71], [-146, -370, 96, 59], [-50, 1040, 130, 52],
];
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const rand = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };

function elevation(x, z) {
  const edge = islandR(Math.atan2(z, x)) - Math.hypot(x, z);
  if (edge < 0) return 0;
  let hill = 0;
  for (const [hx, hz, r, h] of hills) {
    const d = ((x - hx) ** 2 + (z - hz) ** 2) / (r * r);
    if (d < 7) hill += h * Math.exp(-d);
  }
  return 23 + clamp(edge / 65, 0, 1) * (hill + Math.max(0, groundH(x, z)) * 2.3);
}

function polygon(ctx, points, fill, stroke = '', width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function line(ctx, points, color, width) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}

function cliffColor(x, z, h) {
  const band = zoneAt(x, z), tint = colors[band] ?? colors.s1;
  const t = clamp((h - 110) / 88, 0, .63), rock = [158, 148, 129];
  return tint.map((v, i) => v * (1 - t) + rock[i] * t);
}

export function makeIslandMap(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  const flat = (x, z, h) => [x * cos + z * sin, depth(x, z) * tilt - h * lift];
  const edge = coast.map(([a, b, r]) => flat(a * r, b * r, 0));
  const xs = edge.map(p => p[0]), ys = edge.map(p => p[1]);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const k = Math.min((width - 104) / (right - left), (height - 109) / (bottom - top));
  const ox = width / 2 - (left + right) * k / 2, oy = height / 2 - (top + bottom) * k / 2 + 11;
  const project = (x, z, h = elevation(x, z)) => {
    const [px, py] = flat(x, z, h);
    return [ox + px * k, oy + py * k];
  };
  const ring = (margin, h, dx = 0, dy = 0) => coast.map(([a, b, r]) => {
    const [x, y] = project(a * (r + margin), b * (r + margin), h);
    return [x + dx, y + dy];
  });
  const sea = ctx.createLinearGradient(0, 0, width * .88, height);
  sea.addColorStop(0, '#294e59'); sea.addColorStop(.48, '#173e4b'); sea.addColorStop(1, '#112c39');
  ctx.fillStyle = sea; ctx.fillRect(0, 0, width, height);
  polygon(ctx, ring(155, 0, 11, 12), '#244b52');
  polygon(ctx, ring(105, 0, 7, 7), '#285960');
  polygon(ctx, ring(63, 0, 2, 4), '#356b69');
  polygon(ctx, ring(25, 0), '#528c7c', '#9cbaa0ae', .8);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (let i = 0; i < 460; i++) {
    const x = rand(i, 2) * width, y = rand(i, 7) * height, r = 2 + rand(i, 17) * 13;
    line(ctx, [[x, y], [x + r * .53, y - .55], [x + r, y]], i % 4 ? '#b1c7b312' : '#cbe0c725', i % 4 ? .8 : 1.2);
  }
  // У ближнего берега видна стенка суши, под ней лежат тень и тонкая полоса прибоя.
  polygon(ctx, ring(5, 0, 9, 10), '#10292e88');
  polygon(ctx, ring(9, 0), '#529187', '#d2ccb1b0', 1);
  const shore = coast.map(([a, b, r]) => [a * r, b * r]);
  const walls = [];
  for (let i = 0; i < shore.length; i++) {
    const a = shore[i], b = shore[(i + 1) % shore.length], d = depth((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    const v = Math.round(69 + rand(i, 23) * 27);
    walls.push([d, [project(...a, 23), project(...b, 23), project(...b, 0), project(...a, 0)], `rgb(${v + 20},${v + 8},${v - 9})`]);
  }
  walls.sort((a, b) => a[0] - b[0]);
  for (const [, points, color] of walls) polygon(ctx, points, color, color, .8);

  const facets = [], rings = 29;
  const vertices = Array.from({ length: rings + 1 }, (_, row) => coast.map(([a, b, r], i) => {
    const fraction = row / rings;
    const radial = (row === 0 || row === rings) ? fraction : fraction + (rand(i, row) - .5) * .023;
    const wx = a * r * radial, wz = b * r * radial;
    const h = row === rings ? 23 : elevation(wx, wz);
    return { wx, wz, h, screen: project(wx, wz, h) };
  }));
  const facet = (a, b, c, seed) => {
    const wx = (a.wx + b.wx + c.wx) / 3, wz = (a.wz + b.wz + c.wz) / 3, h = (a.h + b.h + c.h) / 3;
    const dx = (b.wz - a.wz) * (c.h - a.h) - (b.h - a.h) * (c.wz - a.wz);
    const dy = (b.wx - a.wx) * (c.wz - a.wz) - (b.wz - a.wz) * (c.wx - a.wx);
    const dz = (b.h - a.h) * (c.wx - a.wx) - (b.wx - a.wx) * (c.h - a.h);
    const facing = dy < 0 ? -1 : 1;
    const light = (dx * -.46 + dy * .79 + dz * -.40) * facing / (Math.hypot(dx, dy, dz) || 1);
    const distance = islandR(Math.atan2(wz, wx)) - Math.hypot(wx, wz);
    const sand = clamp((42 - distance) / 35, 0, .95);
    const tint = cliffColor(wx, wz, h);
    const paint = .77 + light * .33 + (rand(seed, 3) - .5) * .11;
    const final = tint.map((v, i) => Math.round((v * (1 - sand) + [214, 189, 134][i] * sand) * paint));
    facets.push({ depth: depth(wx, wz) + h * .53, screens: [a.screen, b.screen, c.screen], color: `rgb(${final.join(',')})` });
  };
  for (let row = 1; row <= rings; row++) for (let i = 0; i < coast.length; i++) {
    const next = (i + 1) % coast.length, inner = vertices[row - 1], outer = vertices[row];
    facet(inner[i], outer[i], outer[next], row * 193 + i);
    if (row > 1) facet(inner[i], outer[next], inner[next], (row + 13) * 193 + i);
  }
  facets.sort((a, b) => a.depth - b.depth);
  for (const f of facets) polygon(ctx, f.screens, f.color, f.color, .57);
  polygon(ctx, ring(0, 23), '', '#e7ca8fce', 1.05);

  const route = (pts, inside = false) => {
    const out = [];
    for (let i = 1; i < pts.length; i++) {
      const [x, z] = pts[i - 1], [ex, ez] = pts[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(ex - x, ez - z) / 12));
      for (let j = 0; j < steps; j++) {
        const wx = x + (ex - x) * j / steps, wz = z + (ez - z) * j / steps;
        out.push(inside && !onIsland(wx, wz, 5) ? null : project(wx, wz));
      }
    }
    const [ex, ez] = pts.at(-1);
    out.push(inside && !onIsland(ex, ez, 5) ? null : project(ex, ez));
    return out;
  };
  const trace = (points, color, w) => {
    let active = false;
    ctx.beginPath();
    for (const p of points) {
      if (!p) { active = false; continue; }
      if (active) ctx.lineTo(...p); else { ctx.moveTo(...p); active = true; }
    }
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  };
  const brook = route(BROOK, true);
  trace(brook, '#bca779', 2.9); trace(brook, '#5d9c9b', 1.9); trace(brook, '#b5d5be88', .75);
  for (const road of ROADS) {
    const path = route(road.pts, true), stone = road.kind === 'stone';
    trace(path, '#554b38b9', stone ? 3.2 : 2.5);
    trace(path, stone ? '#dec49b' : '#c1a06f', stone ? 1.75 : 1.25);
  }
  for (const p of PONDS) {
    const bank = Array.from({ length: 24 }, (_, i) => {
      const a = i / 24 * Math.PI * 2;
      return project(p.x + Math.cos(a) * p.r * 1.14, p.z + Math.sin(a) * p.r * 1.14, elevation(p.x, p.z));
    });
    polygon(ctx, bank, '#599c9b', '#b4c29c', 1.45);
  }

  const figures = [];
  const figure = (x, z, draw) => figures.push([depth(x, z), draw]);
  function tree(x, z, size, index, pine) {
    figure(x, z, () => {
      const [px, py] = project(x, z), r = size * .39;
      ctx.fillStyle = '#25392e55'; ctx.beginPath(); ctx.ellipse(px + r * .55, py + 1, r * 1.53, r * .66, -.36, 0, Math.PI * 2); ctx.fill();
      const tone = index % 4;
      const bright = ['#7f9b5b', '#9aa665', '#668c5e', '#8e9d55'][tone], dark = ['#405f49', '#556d48', '#39634e', '#536c42'][tone];
      line(ctx, [[px, py + 1], [px, py - size * .43]], '#654f39', Math.max(1, size * .14));
      if (pine) for (let layer = 0; layer < 3; layer++) {
        const y = py - size * (.29 + layer * .23), w = r * (1 - layer * .21), h = size * .41;
        polygon(ctx, [[px, y - h], [px - w, y], [px + w, y + .5]], dark);
        polygon(ctx, [[px, y - h], [px - w, y], [px + w * .08, y - .45]], bright);
      } else {
        polygon(ctx, [[px - r, py - size * .43], [px - r * .61, py - size * .84], [px + r * .12, py - size],
          [px + r * .83, py - size * .77], [px + r, py - size * .46], [px + r * .33, py - size * .27]], dark);
        polygon(ctx, [[px - r, py - size * .43], [px - r * .61, py - size * .84], [px + r * .12, py - size],
          [px + r * .56, py - size * .66], [px - r * .05, py - size * .46]], bright);
      }
    });
  }
  for (let i = 0; i < 1750; i++) {
    const x = (rand(i, 19) - .51) * 2160, z = (rand(i, 29) - .43) * 2370, id = zoneAt(x, z);
    if (!onIsland(x, z, 63) || id === 'city' || Math.hypot(x - CAMP.x, z - CAMP.z) < 70) continue;
    const forest = id[0] === 'n', meadows = id === 's1' || id === 'w1' || id === 'e1';
    const patch = Math.sin(x * .016 + z * .024) * Math.cos(x * .022 - z * .014);
    if (rand(i, 37) > (forest ? .45 : meadows ? .14 : .085) + patch * .17 || distToRoads(x, z) < 24) continue;
    if (PONDS.some(p => Math.hypot(p.x - x, p.z - z) < p.r + 10)) continue;
    tree(x, z, 4.5 + rand(i, 43) * (forest ? 9 : 6), i, forest || (id[0] === 'w' && i % 2));
  }

  function peak(x, z, r, h, index) {
    figure(x, z - r * .2, () => {
      const base = elevation(x, z), p = (dx, dz, dh = 0) => project(x + dx, z + dz, base + dh);
      const a = p(-r, 12), b = p(-r * .02, r * .67), c = p(r * .82, 8), d = p(r * .16, -r * .49);
      const tip = p(-r * .22, -r * .1, h);
      polygon(ctx, [a, b, p(r * 1.28, r * .85), c], '#2a352d55');
      polygon(ctx, [tip, a, b], index % 3 ? '#a29c85' : '#b0a68d');
      polygon(ctx, [tip, b, c], '#6b6d60'); polygon(ctx, [tip, c, d], '#777b68');
      polygon(ctx, [tip, p(-r * .46, .5, h * .65), p(-r * .13, r * .18, h * .59), p(r * .09, 2, h * .68)], '#d5cab0');
    });
  }
  for (let i = 0; i < hills.length; i++) {
    const [x, z, r, h] = hills[i];
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4 + i, d = (j ? .4 : .12) * r;
      const wx = x + Math.sin(a) * d, wz = z + Math.cos(a) * d;
      if (onIsland(wx, wz, 48)) peak(wx, wz, 24 + rand(i, j) * 24, h * (.41 + rand(j, i) * .45), j);
    }
  }

  function house(x, z, w, d, h, roof = '#ad674c', tower = false) {
    figure(x, z, () => {
      const g = elevation(x, z), p = (a, b, c = 0) => project(x + a, z + b, g + c);
      const a = p(-w, -d, h), b = p(w, -d, h), c = p(w, d, h), e = p(-w, d, h);
      const floorE = p(-w, d), floorC = p(w, d);
      polygon(ctx, [floorE, floorC, p(w * 1.75, d * 1.38), p(w * .3, d * 1.55)], '#2224205e');
      polygon(ctx, [b, c, floorC, p(w, -d)], tower ? '#8c8a78' : '#987b63');
      polygon(ctx, [e, c, floorC, floorE], tower ? '#bab29a' : '#d8bc8e');
      const ridgeA = p(0, -d, h + w * .72), ridgeB = p(0, d, h + w * .72);
      if (tower) {
        const top = p(0, 0, h + w * 1.05);
        polygon(ctx, [a, e, top], '#729291');
        polygon(ctx, [e, c, top], roof); polygon(ctx, [c, b, top], '#364e51');
      } else {
        polygon(ctx, [a, e, ridgeB, ridgeA], roof);
        polygon(ctx, [ridgeA, ridgeB, c, b], '#774a3a');
        polygon(ctx, [e, ridgeB, c], '#c88961');
      }
      if (w >= 11) line(ctx, [p(0, d, h * .23), p(0, d, h * .61)], '#3e3a34', Math.max(.85, w * k * .2));
    });
  }

  const { x: cx, z: cz, r: radius } = CONFIG.city;
  const city = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8) * radius, Math.sin(i * Math.PI / 8) * radius]);
  polygon(ctx, city.map(([x, z]) => project(cx + x, cz + z)), '#b5a17b', '#ddd1ac', 1.55);
  for (const [x, z] of city.filter((_, i) => i % 2 === 0)) house(cx + x, cz + z, 11, 11, 25, '#527d7e', true);
  for (const [x, z, w, roof] of [[-48, -42, 18, '#b27756'], [19,-45,15,'#997d55'], [46,-15,14,'#a86b52'],
    [-39, 28, 15, '#ad7254'], [43,38,19,'#9b6150'], [-12,22,12,'#b67e55'], [6, 62, 14,'#b48258']]) house(cx + x, cz + z, w, w * .8, 24, roof);
  house(cx - 16, cz - 50, 26, 21, 43, '#527d7e', true);
  for (const site of HAMLETS) {
    house(site.x, site.z, 12, 9, 15);
    house(site.x + 14, site.z + 11, 8, 7, 11, '#b28a5d');
  }
  for (const s of STEADS) house(s.x, s.z, 8, 7, 10, '#aa7950');
  for (const s of CAMPSITES) house(s.x, s.z, 6, 5, 7, '#c5ab72');
  house(CAMP.x - 12, CAMP.z + 7, 12, 10, 14, '#b8985b');
  house(CAMP.x + 8, CAMP.z - 10, 8, 8, 22, '#527d7e', true);
  house(BELFRY.x, BELFRY.z, 7, 7, 24, '#4e746c', true);
  house(FARM.x, FARM.z, 14, 10, 15, '#b18459');
  figure(CIRCUS.x, CIRCUS.z, () => {
    const [x, y] = project(CIRCUS.x, CIRCUS.z);
    polygon(ctx, [[x - 11, y + 3], [x - 9, y - 4], [x, y - 13], [x + 9, y - 4], [x + 11, y + 3]], '#d9bc8f', '#694b3b', .8);
    polygon(ctx, [[x - 8, y + 3], [x, y - 13], [x + 3, y + 3]], '#a86252');
  });
  figures.sort((a, b) => a[0] - b[0]);
  for (const [, draw] of figures) draw();

  // Тонкая рамка держит края карты, затемнение по краям оставляет фокус на острове.
  const shade = ctx.createRadialGradient(width * .5, height * .48, height * .29, width * .5, height * .48, width * .64);
  shade.addColorStop(0, '#11192000'); shade.addColorStop(1, '#101720b8');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#c9ae796f'; ctx.lineWidth = 1; ctx.strokeRect(9.5, 9.5, width - 19, height - 19);
  return { canvas, point: project };
}
