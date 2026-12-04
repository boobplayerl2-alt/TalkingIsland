// Растительность, камни и мелкие стоянки Большой земли — по биомам.
// Вызывается из js/world/mainland.js после основы (js/world/mainland-ground.js).
//
// Модели те же, что у острова: набор KayKit из models/m_kaykit.glb (деревья, кусты, трава, камни, брёвна).
// Отличие в том, что у каждого биома свой «вид» материала: сухой, под снегом, обмёрзший, ледяной, горелый, сумрачный.
// Вид — это копия материала набора с оттенком и, для снега, с побелкой граней, смотрящих вверх.
// Расстановка идёт по сетке со сдвигом и собственным счётчиком случайных чисел: общий rng мира не тратится,
// поэтому правки материка не сдвигают остров. Леса растут пятнами по карте шума, а не ровным ковром.
import * as THREE from 'three';
import { MAIN, HARBOR, mainZoneAt, shoreDist, rowZ1, rowZ2 } from '../mainland-data.js';
import { mainH } from '../terrain-mainland.js';
import { dress } from '../terrain.js';
import { noise } from '../ground.js';
import { loadProp, FILES } from '../assets.js';
import { canvasTex, PI } from './paint.js';

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Породы: [модели набора, высота, к которой приводятся, род]. Род: tree — качается, прозрачнеет над героем, даёт тень-пятно;
// plant — мелочь без тени, скрывается на низком качестве; rock и wood — неподвижные.
const KIND = {
  pine: [['Tree_2_B', 'Tree_2_C', 'Tree_2_D'], 6.2, 'tree'], round: [['Tree_1_A', 'Tree_1_B', 'Tree_1_C'], 5.4, 'tree'], tall: [['Tree_4_A', 'Tree_4_B'], 5.8, 'tree'],
  bare: [['Tree_Bare_1_C', 'Tree_Bare_2_B'], 4.8, 'tree'],
  bush: [['Bush_1_D', 'Bush_3_B', 'Bush_2_D', 'Bush_4_D', 'Bush_2_E'], 0.95, 'plant'], grass: [['Grass_2_C', 'Grass_2_D'], 1.0, 'plant'], tuft: [['Grass_1_C', 'Grass_1_D'], 0.6, 'plant'],
  boulder: [['Rock_1_G', 'Rock_3_G', 'Rock_2_C', 'Rock_3_K'], 1.5, 'rock'], cliff: [['Rock_1_J', 'Rock_3_M', 'Rock_2_E', 'Rock_3_Q', 'Rock_1_N'], 3.2, 'rock'],
  log: [['Wood_Log_A'], 0.55, 'wood'], stack: [['Wood_Log_Stack'], 1.5, 'wood'],
};
// Виды материала: оттенок (умножается на цвет набора в линейном пространстве, поэтому тёмные виды заданы малыми числами)
// и доля снега на гранях, смотрящих вверх. У сухого вида третье число — перекраска: зелень набора одним умножением
// в солому не превратить, поэтому цвет сводится к яркости и красится заново [цвет, доля].
const LOOK = {
  plain: [[1, 1, 1], 0], dry: [[1, 1, 1], 0, [[1.7, 1.25, 0.5], 0.8]], olive: [[1, 1, 1], 0, [[0.95, 1.05, 0.4], 0.65]], sand: [[1.12, 0.98, 0.78], 0],
  snow: [[0.86, 0.94, 0.96], 0.8], frost: [[0.8, 0.9, 1.0], 1], ice: [[0.62, 0.92, 1.25], 0.55],
  ash: [[0.17, 0.18, 0.2], 0], char: [[0.13, 0.08, 0.07], 0], dusk: [[0.26, 0.2, 0.34], 0],
};

export function buildMainFlora(W, mainFree, distToRoads) {
  const { scene, obst, tent, barrel, crate, ref } = W;
  const rnd = mulberry(90210), R = (a, b) => a + rnd() * (b - a), pick = (a) => a[(rnd() * a.length) | 0];
  const CH = 90, jobs = new Map(), local = new THREE.Object3D(), blobs = new Map();
  const put = (kind, look, x, z, s, sy = s, ry = rnd() * 6.283) => {
    const models = KIND[kind][0], model = models[(rnd() * models.length) | 0], cell = `${Math.floor(x / CH)},${Math.floor(z / CH)}`, k = `${kind}|${model}|${look}|${cell}`;
    if (!jobs.has(k)) jobs.set(k, { kind, model, look, list: [] });
    local.position.set(x, 0, z); local.rotation.set(0, ry, 0); local.scale.set(s, sy, s); local.updateMatrix();
    jobs.get(k).list.push(local.matrix.clone());
    const br = KIND[kind][2] === 'tree' ? 3.4 * s : kind === 'cliff' ? 7 * s : kind === 'boulder' ? 3.2 * s : 0;
    if (br) { if (!blobs.has(cell)) blobs.set(cell, []); blobs.get(cell).push([x, z, br]); }
  };
  const tree = (kind, look, x, z, s0 = 1.5, s1 = 2.5) => { const s = R(s0, s1); put(kind, look, x, z, s, s * R(0.9, 1.15)); obst.add(x, z, (kind === 'bare' ? 0.35 : 0.5) * s); };
  const boulder = (look, x, z, s = R(0.7, 1.9)) => { put('boulder', look, x, z, s); if (s > 1.1) obst.add(x, z, s); };
  const cliff = (look, x, z, s = R(0.9, 1.8), tall = R(0.9, 2.2)) => { put('cliff', look, x, z, s, s * tall); obst.add(x, z, s * 2.2); };
  const packNear = (x, z, r) => W.packs.some((p) => Math.abs(p.x - x) < r && Math.abs(p.z - z) < r);
  const steep = (x, z) => Math.hypot(mainH(x + 2, z) - mainH(x - 2, z), mainH(x, z + 2) - mainH(x, z - 2)) / 4;

  // ----- расстановка: сетка 7×7 со сдвигом, в каждой клетке не больше одного предмета -----
  const STEP = 7;
  for (let gz = MAIN.z - MAIN.hh - 40; gz < MAIN.z + MAIN.hh + 40; gz += STEP) for (let gx = MAIN.x - MAIN.hw - 40; gx < MAIN.x + MAIN.hw + 40; gx += STEP) {
    const x = gx + rnd() * STEP, z = gz + rnd() * STEP, r = rnd();
    if (!mainFree(x, z, 2)) continue;
    const road = distToRoads(x, z); if (road < 6.5) continue;
    const dx = x - MAIN.x, dz = z - MAIN.z, id = mainZoneAt(x, z), sd = shoreDist(x, z);
    const F = noise(x * 0.011 + 3, z * 0.011 + 7) * 0.7 + noise(x * 0.031 + 11, z * 0.031 - 5) * 0.3;      // пятна леса
    const r1 = dz - rowZ1(dx), r2 = dz - rowZ2(dx), busy = packNear(x, z, 7), far = road > 20;
    // гребни валов между поясами: гряда скал с просветами, у дорог свободно
    if ((Math.abs(r1) < 20 || Math.abs(r2) < 18) && far && sd > 60) {
      if (r < 0.2 && !busy) { cliff(Math.abs(r1) < 20 ? (r1 < 0 ? 'snow' : 'sand') : (r2 < 0 ? 'ash' : 'snow'), x, z, R(1.1, 2.1), R(1.2, 2.6)); continue; }
      if (r < 0.3) { boulder(Math.abs(r1) < 20 ? 'sand' : 'ash', x, z); continue; }
    }
    // берег: плавник и валуны
    if (sd < 30) {
      if (id === 'm1' || id === 'm2' || id === 'm3') { if (r < 0.012) put('log', 'dry', x, z, R(1.6, 2.6)); else if (r < 0.022) boulder('sand', x, z, R(0.6, 1.3)); }
      else if (r < 0.06) boulder(id > 'm6' ? 'ash' : 'snow', x, z);
      else if (r < 0.075 && !busy) cliff(id > 'm6' ? 'ash' : 'ice', x, z, R(0.8, 1.4));
      continue;
    }
    const wood = (lo, hi) => smooth(lo, hi, F);               // 0 на полянах, 1 в чаще
    let p = 0; const hit = (q) => (p += q, r < p);
    if (id === 'm1') {                                        // Солёные дюны: трава кочками в ложбинах, редкий сухой кустарник
      const low = 1 - smooth(1.5, 3.2, mainH(x, z));
      if (hit(0.26 * low + 0.05)) put(rnd() < 0.75 ? 'grass' : 'bush', 'olive', x, z, R(1.6, 2.8));      // на песке соломенный цвет теряется, поэтому оливковый
      else if (hit(0.018)) put('bush', 'dry', x, z, R(1.4, 2.4));
      else if (hit(0.004) && !busy) tree('bare', 'sand', x, z, 1.2, 1.9);
      else if (hit(0.01)) boulder('sand', x, z, R(0.6, 1.5));
      else if (hit(0.012 * smooth(170, 110, Math.hypot(x - HARBOR.x, z - HARBOR.z))) && !busy) tree('round', 'plain', x, z, 1.4, 2);      // зелень у самой гавани
    } else if (id === 'm2') {                                 // Орочьи пустоши: степь, сухостой, останцы в камнях
      const st = steep(x, z);
      if (st > 0.22 && far) { if (hit(0.3) && !busy) cliff('sand', x, z, R(1, 1.9), R(1, 2)); else if (hit(0.2)) boulder('sand', x, z); }
      else if (hit(0.13)) put(rnd() < 0.7 ? 'grass' : 'tuft', 'dry', x, z, R(1.3, 2.4));
      else if (hit(0.03)) put('bush', 'dry', x, z, R(1.4, 2.6));
      else if (hit(0.014) && !busy) tree('bare', 'sand', x, z);
      else if (hit(0.01 * wood(0.5, 0.7)) && !busy) tree('tall', 'dry', x, z);
      else if (hit(0.022)) boulder('sand', x, z);
      else if (hit(0.0016) && !busy && mainFree(x, z, 8) && road > 16) { tent(x, z, R(0, 6)); barrel(x + 3, z + 2); crate(x - 3, z + 2, R(0, 3)); }
    } else if (id === 'm3') {                                 // Стан вождя: вырубки, пни и штабеля, орочьи стоянки
      if (hit(0.09)) put('grass', 'dry', x, z, R(1.2, 2.2));
      else if (hit(0.03 * wood(0.45, 0.65) + 0.006) && !busy) tree(rnd() < 0.6 ? 'round' : 'tall', 'dry', x, z);
      else if (hit(0.02) && !busy) tree('bare', 'sand', x, z);
      else if (hit(0.014)) put('log', 'plain', x, z, R(1.6, 2.6));
      else if (hit(0.004) && !busy) { put('stack', 'plain', x, z, R(1.3, 1.8)); obst.add(x, z, 1.6); }
      else if (hit(0.022)) boulder('sand', x, z);
      else if (hit(0.008) && !busy && far) cliff('sand', x, z);
      else if (hit(0.0035) && !busy && mainFree(x, z, 8) && road > 16) { tent(x, z, R(0, 6)); barrel(x + 3, z + 2); crate(x - 3, z + 2, R(0, 3)); }
    } else if (id === 'm4') {                                 // Сосновая марь: густой бор пятнами, между ними заснеженные поляны
      const w = wood(0.4, 0.58);
      if (hit(0.5 * w + 0.015)) { if (!busy && steep(x, z) < 0.5) tree('pine', rnd() < 0.45 + 0.4 * (1 - w) ? 'snow' : 'plain', x, z, 1.5, 2.6); }
      else if (hit(0.07 * w + 0.01)) put('bush', rnd() < 0.5 ? 'snow' : 'plain', x, z, R(1.4, 2.4));
      else if (hit(0.05 * w)) put('grass', 'plain', x, z, R(1.2, 2));
      else if (hit(0.008)) put('log', 'snow', x, z, R(1.6, 2.6));
      else if (hit(0.018)) boulder('snow', x, z);
    } else if (id === 'm5') {                                 // Снежные перевалы: скалы по гребням, редкие обмёрзшие ели
      const ridge = 1 - Math.abs(Math.sin(dx * 0.019 + dz * 0.006 + 0.9 * Math.sin(dz * 0.011 + 0.5)));
      if (ridge > 0.86 && far) { if (hit(0.22) && !busy) cliff('snow', x, z, R(1.1, 2.2), R(1.3, 2.8)); else if (hit(0.12)) boulder('snow', x, z); }
      else if (hit(0.045 * wood(0.45, 0.65) + 0.006) && !busy) tree('pine', 'frost', x, z, 1.3, 2.2);
      else if (hit(0.04)) boulder('snow', x, z);
      else if (hit(0.012) && !busy && far) cliff('snow', x, z);
      else if (hit(0.012)) put('bush', 'frost', x, z, R(1.2, 2));
    } else if (id === 'm6') {                                 // Ледник: ледяные глыбы грядами, почти без деревьев
      const w = wood(0.48, 0.62);
      if (hit(0.26 * w + 0.012)) { if (!busy && far) cliff('ice', x, z, R(1, 2), R(1.4, 3.2)); }
      else if (hit(0.05)) boulder('ice', x, z);
      else if (hit(0.014)) boulder('snow', x, z);
      else if (hit(0.004) && !busy) tree('pine', 'frost', x, z, 1.2, 1.8);
    } else if (id === 'm7') {                                 // Пепельный лес: горелый сухостой стеной, обугленные ели
      const w = wood(0.38, 0.56);
      if (hit(0.42 * w + 0.02)) { if (!busy) tree('bare', rnd() < 0.7 ? 'ash' : 'char', x, z, 1.5, 2.8); }
      else if (hit(0.1 * w)) { if (!busy) tree('pine', 'char', x, z, 1.4, 2.3); }
      else if (hit(0.04)) put('bush', 'ash', x, z, R(1.3, 2.2));
      else if (hit(0.012)) put('log', 'char', x, z, R(1.6, 2.8));
      else if (hit(0.02)) boulder('ash', x, z);
    } else if (id === 'm8') {                                 // Курганы: стоячие камни, жухлая трава, редкий сухостой, руины
      if (hit(0.07)) put('grass', 'ash', x, z, R(1.2, 2.2));
      else if (hit(0.024) && !busy) tree('bare', 'ash', x, z, 1.3, 2.2);
      else if (hit(0.03)) boulder('ash', x, z);
      else if (hit(0.014) && !busy && far) cliff('ash', x, z, R(0.6, 0.95), R(2.6, 4.2));       // стоячий камень: узкий и высокий
      else if (hit(0.006) && !busy) { ref('ruined-pillar', x, z, R(1.3, 2)); ref('low-stone-wall', x + 4, z, 1.3, R(0, 6)); obst.add(x, z, 1.4); }
    } else if (id === 'm9') {                                 // Цитадель лича: сумрачные каменные шпили, руины
      const w = wood(0.5, 0.66);
      if (hit(0.1 * w + 0.02)) { if (!busy && far) cliff('dusk', x, z, R(0.9, 1.7), R(1.8, 3.6)); }
      else if (hit(0.05)) boulder('dusk', x, z);
      else if (hit(0.014) && !busy) tree('bare', 'char', x, z, 1.4, 2.4);
      else if (hit(0.006) && !busy) { ref('ruined-pillar', x, z, R(1.3, 2)); ref('low-stone-wall', x + 4, z, 1.3, R(0, 6)); obst.add(x, z, 1.4); }
    }
  }

  // ----- отрисовка: когда набор загрузится, по одному InstancedMesh на модель, вид и участок -----
  // Наружу отдаются помощники расстановки: заставы и логова (js/world/mainland-sites.js) ставят ими свои скалы и деревья,
  // пока набор грузится. rnd и R — тот же счётчик случайных чисел.
  const api = { put, tree, boulder, cliff, rnd, R };
  if (!FILES.m_kaykit) return api;
  loadProp(FILES.m_kaykit).then((kk) => {
    kk.scene.updateMatrixWorld(true);
    const looks = new Map(), rel = new THREE.Matrix4(), protos = new Map();
    const lookMat = (mat, look, wind, fade) => {
      const key = `${mat.uuid}|${look}|${wind}|${fade}`;
      if (looks.has(key)) return looks.get(key);
      const [tint, snow, wash] = LOOK[look], m = wind || fade ? dress(mat, wind, fade) : mat.clone();
      m.color.setRGB(m.color.r * tint[0], m.color.g * tint[1], m.color.b * tint[2]);
      const base = m.onBeforeCompile, baseKey = m.customProgramCacheKey?.() ?? '';
      if (wash) {
        m.onBeforeCompile = (sh, renderer) => {
          base?.(sh, renderer);
          sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) * vec3( ${wash[0].join(', ')} ), ${wash[1].toFixed(2)} );`);
        };
      }
      if (snow) {
        m.onBeforeCompile = (sh, renderer) => {
          base?.(sh, renderer);
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSnowUp;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvSnowUp = objectNormal.y;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSnowUp;')
            .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.9, 0.94, 1.0 ), smoothstep( 0.15, 0.7, vSnowUp ) * ${snow.toFixed(2)} );`);
        };
      }
      m.customProgramCacheKey = () => `mflora|${baseKey}|${snow}|${wash ? look : ''}`;
      looks.set(key, m);
      return m;
    };
    const proto = (model, h) => {
      if (protos.has(model)) return protos.get(model);
      const node = kk.scene.getObjectByName(model), out = [];
      if (node) node.traverse((o) => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const k = h / (o.geometry.boundingBox.max.y - Math.min(0, o.geometry.boundingBox.min.y) || 1); o.material.alphaToCoverage = false; out.push([o.geometry, o.material, new THREE.Matrix4().makeScale(k, k, k)]); });
      else console.warn('В наборе KayKit нет модели', model);
      protos.set(model, out);
      return out;
    };
    for (const job of jobs.values()) {
      const [, h, family] = KIND[job.kind], isTree = family === 'tree', small = family === 'plant';
      for (const [geo, mat, mm] of proto(job.model, h)) {
        const im = new THREE.InstancedMesh(geo, lookMat(mat, job.look, isTree || small, isTree), job.list.length);
        im.matrixAutoUpdate = im.matrixWorldAutoUpdate = false;
        job.list.forEach((matrix, i) => im.setMatrixAt(i, rel.multiplyMatrices(matrix, mm)));
        im.castShadow = !small; im.receiveShadow = true;
        im.computeBoundingSphere(); im.boundingSphere.radius += 26;      // запас на высоту рельефа: её добавляет шейдер
        scene.add(im);
        if (small) W.cover?.push(im);          // W.cover появляется позже в сборке мира, но раньше, чем загрузится набор
      }
    }
    // мягкая тень-пятно под деревьями и камнями
    const blobTex = canvasTex(64, 64, (x, S) => { const g = x.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(18,22,28,0.55)'); g.addColorStop(0.6, 'rgba(18,22,28,0.26)'); g.addColorStop(1, 'rgba(18,22,28,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }, [1, 1]);
    const bm = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
    const bg = new THREE.PlaneGeometry(1, 1, 3, 3); bg.rotateX(-PI / 2);
    for (const list of blobs.values()) {
      const im = new THREE.InstancedMesh(bg, bm, list.length);
      im.matrixAutoUpdate = im.matrixWorldAutoUpdate = false;
      list.forEach(([x, z, r], i) => { local.position.set(x, 0.09, z); local.rotation.set(0, 0, 0); local.scale.set(r, 1, r); local.updateMatrix(); im.setMatrixAt(i, local.matrix); });
      im.renderOrder = 3; im.computeBoundingSphere(); im.boundingSphere.radius += 26; scene.add(im); W.cover?.push(im);
    }
  }).catch((err) => console.warn('Набор KayKit не загрузился: Большая земля останется без деревьев и камней.', err));
  return api;
}
