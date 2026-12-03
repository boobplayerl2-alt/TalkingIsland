// Земля, море и дороги
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import * as THREE from 'three';
import { windU } from '../terrain.js';
import { onIsland, ZONES, zoneAt, LAIRS, CAMP, BROOK, HAMLETS, STEADS, CAMPSITES, PONDS, CIRCUS, islandR, ROADS } from '../data.js';
import { makeGroundMaterial, noise as gnoise, groundWeights } from '../ground.js';
import { groundNormal, groundShade } from '../terrain.js';
import { REFL } from './refl-u.js';
import { MAP_VIEW, canvasTex, R, PI, wrap, blotches, pick, paintFlagstones, paintDirtRoad } from './paint.js';

// Живая вода для моря, озёр и ручья: второй слой ряби навстречу первому, блики низкого солнца и медленные светлые пятна.
// Время берётся из того же счётчика, что и ветер. glint — яркость бликов.
function waterFx(mat, glint = 0.5) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = windU; sh.uniforms.uGlint = { value: glint }; sh.uniforms.uRefl = REFL.tex; sh.uniforms.uReflMat = REFL.mat; sh.uniforms.uReflOn = REFL.on;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaterP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterP;\nuniform float uGlint;\nuniform sampler2D uRefl;\nuniform mat4 uReflMat;\nuniform float uReflOn;\n#ifndef WIND\nuniform float uWind;\n#endif')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
	{ vec3 n2 = texture2D( normalMap, vWaterP.xz * 0.047 + vec2( -uWind * 0.013, uWind * 0.009 ) ).xyz * 2.0 - 1.0;
	normal = normalize( normal + tbn * vec3( n2.xy * 0.55, 0.0 ) ); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
	{ float g1 = texture2D( normalMap, vWaterP.xz * 0.118 + uWind * vec2( 0.021, 0.013 ) ).r;
	float g2 = texture2D( normalMap, vWaterP.xz * 0.083 - uWind * vec2( 0.017, 0.023 ) ).g;
	float sp = smoothstep( 0.31, 0.39, g1 * g2 );
	float swell = texture2D( normalMap, vWaterP.xz * 0.011 + uWind * 0.004 ).r;
	diffuseColor.rgb = mix( diffuseColor.rgb * 0.82, diffuseColor.rgb * 1.12 + vec3( 0.0, 0.07, 0.06 ), smoothstep( 0.35, 0.65, swell ) );
	totalEmissiveRadiance += vec3( 1.0, 0.92, 0.78 ) * sp * uGlint * 1.8; }
	if ( uReflOn > 0.5 ) {                                   // отражение берегов, деревьев и героя (js/reflect.js), рябь его колышет
		vec4 rc = uReflMat * vec4( vWaterP, 1.0 );
		vec2 ruv = rc.xy / rc.w + normal.xy * 0.045;
		vec3 rcol = texture2D( uRefl, clamp( ruv, 0.002, 0.998 ) ).rgb;
		float fres = 0.42 + 0.5 * pow( 1.0 - clamp( abs( dot( normalize( vViewPosition ), normal ) ), 0.0, 1.0 ), 2.0 );
		diffuseColor.rgb *= 1.0 - 0.22 * fres;
		totalEmissiveRadiance += rcol * fres * 0.6;
	}`);
  };
  mat.customProgramCacheKey = () => 'waterFx';
  return mat;
}

export function buildLand(W) {
  const { layer, std, scene } = W;

  // ----- земля, оттенки районов, море ----------------------------------------
  layer(new THREE.PlaneGeometry(3800, 3800), std({ color: 0x4f6a3a, roughness: 1 }), MAP_VIEW.cx, MAP_VIEW.cz, -3, 0);      // дно под морем: ниже русла ручья и озёр
  const tint = canvasTex(1024, 1024, (x, S) => {
    const u = S / MAP_VIEW.size, toPx = (v, c) => (v - c + MAP_VIEW.size / 2) * u;
    for (let wx = MAP_VIEW.cx - 1250; wx < MAP_VIEW.cx + 1250; wx += 13) for (let wz = MAP_VIEW.cz - 1250; wz < MAP_VIEW.cz + 1250; wz += 13) {
      if (!onIsland(wx, wz, -30)) continue;
      const sand = !onIsland(wx, wz, 22);
      x.globalAlpha = sand ? 0.95 : R(0.4, 0.62);
      x.fillStyle = sand ? '#cdbd8c' : ZONES[zoneAt(wx, wz)].tint;
      x.beginPath(); x.arc(toPx(wx, MAP_VIEW.cx), toPx(wz, MAP_VIEW.cz), 11 * u, 0, 7); x.fill();
    }
    x.globalAlpha = 0.8;
    for (const [l, color] of [[LAIRS.gremlin, '#5a4630'], [LAIRS.spider, '#262c22'], [LAIRS.gnome, '#7c7870'], [{ ...CAMP, r: 31 }, '#6e5a3c']]) {
      x.fillStyle = color; x.beginPath(); x.arc(toPx(l.x, MAP_VIEW.cx), toPx(l.z, MAP_VIEW.cz), l.r * u, 0, 7); x.fill();
    }
    x.globalAlpha = 0.9; x.strokeStyle = '#c9b584'; x.lineWidth = 15 * u; x.lineCap = x.lineJoin = 'round';
    x.beginPath(); BROOK.forEach(([bx, bz], i) => { if (i === 0) x.moveTo(toPx(bx, MAP_VIEW.cx), toPx(bz, MAP_VIEW.cz)); else x.lineTo(toPx(bx, MAP_VIEW.cx), toPx(bz, MAP_VIEW.cz)); }); x.stroke();
    for (const [list, color, pad, al] of [[[...HAMLETS, ...STEADS, ...CAMPSITES], '#b39a68', 3, 0.75], [PONDS, '#d2c08e', 5, 0.85], [[{ ...CIRCUS, r: 30 }], '#c9b07a', 4, 0.8]]) for (const q of list) {
      x.globalAlpha = al; x.fillStyle = color; x.beginPath(); x.arc(toPx(q.x, MAP_VIEW.cx), toPx(q.z, MAP_VIEW.cz), (q.r + pad) * u, 0, 7); x.fill();
    }
    // одно размытие всего слоя вместо размытия каждого мазка
    const copy = document.createElement('canvas'); copy.width = copy.height = S;
    copy.getContext('2d').drawImage(x.canvas, 0, 0);
    x.globalAlpha = 1; x.clearRect(0, 0, S, S); x.filter = 'blur(5px)'; x.drawImage(copy, 0, 0); x.filter = 'none';
  });
  // мелкая фактура поверх оттенка района: стебли, камешки, пятна. Без неё земля выглядит ровной заливкой.
  const detail = canvasTex(512, 512, (x, S) => {
    x.lineCap = 'round';
    for (let i = 0; i < 2600; i++) {
      const light = Math.random() < 0.5, len = R(3, 9), ang = -PI / 2 + R(-0.8, 0.8), px = R(0, S), py = R(0, S);
      x.globalAlpha = R(0.1, 0.3); x.strokeStyle = light ? '#fff6c8' : '#1c2410'; x.lineWidth = R(0.7, 1.6);
      wrap(S, px, py, 10, (qx, qy) => { x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.cos(ang) * len, qy + Math.sin(ang) * len); x.stroke(); });
    }
    blotches(x, S, 900, ['#10180a', '#fff2c0', '#2a2014'], 3, 16, 0.03, 0.1);
    for (let i = 0; i < 160; i++) { x.globalAlpha = R(0.25, 0.55); x.fillStyle = pick(['#8a887e', '#5c5a52', '#a6a294']); const r = R(1, 3), px = R(0, S), py = R(0, S); wrap(S, px, py, r, (qx, qy) => { x.beginPath(); x.arc(qx, qy, r, 0, 7); x.fill(); }); }
  }, [190, 190]);
  // Земля: плитки 250×250 с сеткой через 4 единицы. Высоту добавляет шейдер рельефа, нормали для света считаем здесь.
  {
    const TILE = 250, SEG = 62, half = MAP_VIEW.size / 2, x0 = MAP_VIEW.cx - half, z0 = MAP_VIEW.cz - half, nv = new THREE.Vector3();
    const mats = [[makeGroundMaterial(), 0, 0]], gw = new Float32Array(8);
    for (let tz = 0; tz < MAP_VIEW.size / TILE; tz++) for (let tx = 0; tx < MAP_VIEW.size / TILE; tx++) {
      const ox = x0 + tx * TILE, oz = z0 + tz * TILE;
      let land = false;
      for (let i = 0; i <= 4 && !land; i++) for (let j = 0; j <= 4; j++) if (onIsland(ox + (i / 4) * TILE, oz + (j / 4) * TILE, -30)) { land = true; break; }
      if (!land) continue;
      const pos = [], nor = [], uv = [], col = [], idx = [], sa = [], sb = [], n1 = SEG + 1;
      for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) {
        const x = ox + (i / SEG) * TILE, z = oz + (j / SEG) * TILE;
        groundNormal(x, z, nv);
        const sh = groundShade(x, z, nv);
        const tone = sh * (0.93 + gnoise(x * 0.021, z * 0.021) * 0.14);      // крупные светлые и тёмные пятна поверх отмывки
        groundWeights(x, z, nv.y, gw); sa.push(gw[0], gw[1], gw[2], gw[3]); sb.push(gw[4], gw[5], gw[6], gw[7]);
        pos.push(x, 0, z); nor.push(nv.x, nv.y, nv.z); col.push(tone, tone, tone * 0.97); uv.push((x - x0) / MAP_VIEW.size, 1 - (z - z0) / MAP_VIEW.size);
      }
      for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * n1 + i; idx.push(a, a + n1, a + 1, a + 1, a + n1, a + n1 + 1); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setAttribute('splatA', new THREE.Float32BufferAttribute(sa, 4)); geo.setAttribute('splatB', new THREE.Float32BufferAttribute(sb, 4));
      geo.setIndex(idx);
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(ox + TILE / 2, 5, oz + TILE / 2), TILE * 0.72 + 14);
      for (const [mat, y, order] of mats) { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.receiveShadow = true; m.renderOrder = order; scene.add(m); }
    }
  }

  const sea = new THREE.Shape();
  sea.moveTo(-3000, -3000); sea.lineTo(3000, -3000); sea.lineTo(3000, 3000); sea.lineTo(-3000, 3000); sea.closePath();
  const hole = new THREE.Path();
  for (let i = 0; i <= 220; i++) {
    const a = (i / 220) * PI * 2, r = islandR(a) + 4;
    if (i === 0) hole.moveTo(Math.cos(a) * r, Math.sin(a) * r); else hole.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  sea.holes.push(hole);
  const ripple = canvasTex(256, 256, (x, S) => {              // карта нормалей ряби, считается из нарисованных бугров
    x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) {
      const r = R(6, 26), px = R(0, S), py = R(0, S), up = Math.random() < 0.5;
      wrap(S, px, py, r, (qx, qy) => { const g = x.createRadialGradient(qx, qy, 0, qx, qy, r); g.addColorStop(0, up ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(128,128,128,0)'); x.fillStyle = g; x.fillRect(qx - r, qy - r, r * 2, r * 2); });
    }
    const img = x.getImageData(0, 0, S, S), d = img.data, hgt = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) hgt[i] = d[i * 4] / 255;
    for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) {
      const dx = hgt[y * S + ((xx + 1) % S)] - hgt[y * S + ((xx + S - 1) % S)], dy = hgt[((y + 1) % S) * S + xx] - hgt[((y + S - 1) % S) * S + xx], i = (y * S + xx) * 4;
      d[i] = 128 + dx * 420; d[i + 1] = 128 + dy * 420; d[i + 2] = 255; d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }, [260, 260]);
  ripple.colorSpace = THREE.NoColorSpace;
  const water = new THREE.Mesh(new THREE.ShapeGeometry(sea), new THREE.MeshStandardMaterial({ color: 0x2a6f98, roughness: 0.12, metalness: 0.15, normalMap: ripple, normalScale: new THREE.Vector2(0.7, 0.7), transparent: true, opacity: 0.93, side: THREE.DoubleSide }));
  waterFx(water.material, 0.55);
  water.rotation.x = PI / 2;                                // форма задана в (x, z); поворот кладёт её на землю без зеркала по z
  water.position.y = 0.06;
  water.renderOrder = 5;
  scene.add(water);
  // пена: лента вдоль берега, её текстура ползёт к суше
  const foamTex = canvasTex(256, 64, (x, W, H) => {
    for (const [y0, a] of [[8, 0.95], [30, 0.55], [50, 0.3]]) {
      x.fillStyle = `rgba(255,255,255,${a})`; x.beginPath(); x.moveTo(0, y0);
      for (let px = 0; px <= W; px += 8) x.lineTo(px, y0 + Math.sin((px / W) * Math.PI * 6 + y0) * 3 + R(-1.5, 1.5));
      for (let px = W; px >= 0; px -= 8) x.lineTo(px, y0 + 5 + Math.sin((px / W) * Math.PI * 4 + y0) * 2.5);
      x.fill();
    }
  }, [1, 1]);
  const fpos = [], fuv = [], fidx = [], FN = 420;
  for (let i = 0; i <= FN; i++) {
    const a = (i / FN) * PI * 2, r = islandR(a);
    fpos.push(Math.cos(a) * (r + 1.5), 0, Math.sin(a) * (r + 1.5), Math.cos(a) * (r + 13), 0, Math.sin(a) * (r + 13));
    fuv.push(i / 2.5, 0, i / 2.5, 1);
    if (i < FN) fidx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
  fgeo.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2));
  fgeo.setIndex(fidx);
  const foam = new THREE.Mesh(fgeo, new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
  foam.position.y = 0.09; foam.renderOrder = 6;
  scene.add(foam);

  // ----- дороги: ленты вдоль ломаных ------------------------------------------
  const roadMat = {
    stone: std({ map: canvasTex(256, 512, paintFlagstones, [1, 1]), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    dirt: std({ map: canvasTex(256, 512, paintDirtRoad, [1, 1]), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
  };
  for (const road of ROADS) {
    const curve = new THREE.CatmullRomCurve3(road.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.3);
    const n = Math.ceil(curve.getLength() / 2.5), pts = curve.getSpacedPoints(n), pos = [], uv = [], idx = [];
    let dist = 0;
    for (let i = 0; i <= n; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, n)], o = pts[Math.max(i - 1, 0)];
      const tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1;
      if (i > 0) dist += p.distanceTo(pts[i - 1]);
      let w = road.width;
      if (road.id === 'trail') w *= 1 + 0.9 * Math.max(0, 1 - Math.max(0, p.z - 66) / 60);       // у ворот тропа расширяется
      w *= 0.55;
      pos.push(p.x - (tz / tl) * w, 0, p.z + (tx / tl) * w, p.x + (tz / tl) * w, 0, p.z - (tx / tl) * w);
      uv.push(0, dist / 11, 1, dist / 11);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, roadMat[road.kind]);
    m.material.side = THREE.DoubleSide;
    m.position.y = 0.08; m.receiveShadow = true; m.renderOrder = 2;
    scene.add(m);
  }

  Object.assign(W, { ripple, water, foamTex, foam, waterFx });
}
