// Травяной ковёр, галька и сборка моделей из библиотек (KayKit и сцена переправы)
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import * as THREE from 'three';
import { dress, groundNormal } from '../terrain.js';
import { onIsland, PONDS, BROOK as BRK, zoneAt } from '../data.js';
import { groundWeights } from '../ground.js';
import { loadProp, FILES } from '../assets.js';
import { MAP_VIEW, R, canvasTex, PI, paintDot } from './paint.js';

function staticInstances(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
  return mesh;
}

export function buildLibrary(W) {
  const { rng, col, city, CH, local, scene, cover, std, refs, part, S3, cr, bridgeRy, nodes, parts, G, blocked } = W;

  // ----- Травяной ковёр и галька: мелочь на поверхности земли -----
  {
    const pos = [], col = [], nor = [];
    for (let b = 0; b < 7; b++) {                             // пучок из семи травинок
      const a = (b / 7) * 6.283 + rng(), r = 0.06 + rng() * 0.16, h = 0.42 + rng() * 0.4, bx = Math.cos(a) * r, bz = Math.sin(a) * r, w = 0.05;
      pos.push(bx - Math.sin(a) * w, 0, bz + Math.cos(a) * w, bx + Math.sin(a) * w, 0, bz - Math.cos(a) * w, bx * 2.3, h, bz * 2.3);
      col.push(0.72, 0.78, 0.7, 0.72, 0.78, 0.7, 1.18, 1.2, 1.0); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const tm = dress(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }), true, false);
    tm.defines.TRAMPLE = 1;                                       // трава приминается под ногами (js/terrain.js, js/feel.js)
    const TINT = [[0.52, 0.72, 0.3], [0.74, 0.74, 0.4], [0.42, 0.6, 0.3], [0.34, 0.5, 0.3]];      // трава луга, сухая, лесная, моховая
    const chunks = new Map(), gw = new Float32Array(8), nv = new THREE.Vector3(), tc = new THREE.Color();
    for (let i = 0; i < 130000; i++) {
      const x = MAP_VIEW.cx + (rng() * 2 - 1) * 1150, z = MAP_VIEW.cz + (rng() * 2 - 1) * 1150;
      if (!onIsland(x, z, 18) || Math.hypot(x - city.x, z - city.z) < city.r + 4) continue;
      groundNormal(x, z, nv); groundWeights(x, z, nv.y, gw);
      const grass = gw[0] + gw[1] * 0.55 + gw[2] * 0.6 + gw[3] * 0.45;
      if (rng() > grass * grass) continue;                    // на дворах, дорогах, песке и камне травы нет
      const k = `${Math.floor(x / CH)},${Math.floor(z / CH)}`;
      if (!chunks.has(k)) chunks.set(k, []);
      const sc = 1.1 + rng() * 1.3, t = [0, 1, 2].map((c) => (gw[0] * TINT[0][c] + gw[1] * TINT[1][c] + gw[2] * TINT[2][c] + gw[3] * TINT[3][c]) / (gw[0] + gw[1] + gw[2] + gw[3]) * (0.9 + rng() * 0.2));
      local.position.set(x, 0, z); local.rotation.set(0, rng() * 6.283, 0); local.scale.set(sc, sc * (0.8 + rng() * 0.5), sc); local.updateMatrix();
      chunks.get(k).push([local.matrix.clone(), t]);
    }
    for (const list of chunks.values()) {
      const im = staticInstances(tg, tm, list.length);
      list.forEach(([m, t], i) => { im.setMatrixAt(i, m); im.setColorAt(i, tc.setRGB(t[0], t[1], t[2], THREE.SRGBColorSpace)); });
      im.receiveShadow = true; im.computeBoundingSphere(); im.boundingSphere.radius += 14; scene.add(im); cover.push(im);
    }
    // галька у воды: озёра и ручей
    const pebG = new THREE.IcosahedronGeometry(0.3, 0), pebM = std({ color: 0xd8d0c2, flatShading: true }), pebs = [];
    for (const p of PONDS) for (let i = 0; i < p.r * 5; i++) { const a = rng() * 6.283, d = p.r + R(-0.5, 5); pebs.push([p.x + Math.cos(a) * d, p.z + Math.sin(a) * d]); }
    for (let k = 1; k < BRK.length; k++) for (let i = 0; i < 70; i++) { const t = rng(), [ax, az] = BRK[k - 1], [bx, bz] = BRK[k], sd = rng() < 0.5 ? -1 : 1, l = Math.hypot(bx - ax, bz - az), o = R(4.5, 9) * sd; pebs.push([ax + (bx - ax) * t - ((bz - az) / l) * o, az + (bz - az) * t + ((bx - ax) / l) * o]); }
    const pim = new THREE.InstancedMesh(pebG, pebM, pebs.length);
    pebs.forEach(([x, z], i) => { const sc = R(0.5, 1.5); local.position.set(x, 0.05, z); local.rotation.set(R(0, 3), R(0, 6), 0); local.scale.set(sc, sc * 0.55, sc * R(0.7, 1.2)); local.updateMatrix(); pim.setMatrixAt(i, local.matrix); pim.setColorAt(i, tc.setHSL(0.09, 0.12, R(0.62, 0.86), THREE.SRGBColorSpace)); });
    pim.castShadow = pim.receiveShadow = true; pim.frustumCulled = false; scene.add(pim);
  }
  // Природа берётся из наборов KayKit; мост, вешки, руины и стенки остаются из сцены переправы: в KayKit их нет
  const KMAP = {                                             // имя в расстановке → [модели KayKit, высота, к которой они приводятся]
    oak: [['Tree_1_A', 'Tree_1_B', 'Tree_1_C'], 5.4], 'willow-green': [['Tree_3_A', 'Tree_3_B', 'Tree_3_C'], 5.0], 'willow-pink': [['Tree_3_B', 'Tree_1_B'], 4.6],
    spruce: [['Tree_2_B', 'Tree_2_C', 'Tree_2_D'], 6.2], 'birch-gold': [['Tree_4_A', 'Tree_4_B'], 5.8], 'rowan-copper': [['Tree_4_B', 'Tree_1_A', 'Tree_Bare_1_C'], 4.8],
    'boulder-cluster': [['Rock_1_G', 'Rock_3_G', 'Rock_2_C', 'Rock_3_K'], 1.5], 'cliff-terrace': [['Rock_1_J', 'Rock_3_M', 'Rock_2_E', 'Rock_3_Q', 'Rock_1_N'], 3.2],
    sedge: [['Grass_2_C', 'Grass_2_D'], 1.0], 'meadow-grass': [['Grass_1_C', 'Grass_1_D'], 0.6], 'meadow-flowers': [['Bush_4_B', 'Bush_2_B'], 0.6], fern: [['Bush_1_D', 'Bush_3_B', 'Bush_2_D', 'Bush_4_D', 'Bush_2_E'], 0.95],
  };
  Promise.all([loadProp(FILES.m_willow), loadProp(FILES.m_kaykit).catch((err) => { console.warn('Набор KayKit не загрузился, природа останется из сцены переправы:', err); return null; })]).then(([gltf, kk]) => {
    gltf.scene.updateMatrixWorld(true); kk?.scene.updateMatrixWorld(true);
    const inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), protos = {};
    const TREES = new Set(['willow-green', 'willow-pink', 'oak', 'spruce', 'birch-gold', 'rowan-copper']), PLANTS = new Set(['meadow-grass', 'meadow-flowers', 'sedge', 'fern']), dressed = new Map();
    const fade = (m, name) => { const tree = TREES.has(name), wind = m.name !== 'Surface' && (tree || PLANTS.has(name)), k = `${m.uuid}${tree}${wind}`; if (!tree && !wind) return m; if (!dressed.has(k)) dressed.set(k, dress(m, wind, tree)); return dressed.get(k); };
    const proto = (name) => {
      if (protos[name]) return protos[name];
      const node = gltf.scene.getObjectByName(name), out = [];
      if (!node) { console.warn('В наборе нет модели', name); return (protos[name] = out); }
      inv.copy(node.matrixWorld).invert();
      node.traverse((o) => { if (o.isMesh) { o.material.alphaToCoverage = false; out.push([o.geometry, fade(o.material, name), new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)]); } });
      return (protos[name] = out);
    };
    const small = new Set(['meadow-grass', 'meadow-flowers', 'sedge', 'fern']);
    const kcache = {};
    const protoK = (kname, name, h) => {                      // модель KayKit, приведённая к нужной высоте
      const key = kname + name;
      if (kcache[key]) return kcache[key];
      const node = kk.scene.getObjectByName(kname), out = [];
      if (node) node.traverse((o) => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const k = h / (o.geometry.boundingBox.max.y - Math.min(0, o.geometry.boundingBox.min.y) || 1); out.push([o.geometry, fade(o.material, name), new THREE.Matrix4().makeScale(k, k, k)]); });
      return (kcache[key] = out);
    };
    const jobs = [];
    for (const p of refs.values()) {
      const km = kk && KMAP[p.name];
      if (!km) { for (const part of proto(p.name)) jobs.push([p, p.list, part]); continue; }
      km[0].forEach((kname, vi) => { const sub = p.list.filter((_, i) => i % km[0].length === vi); if (sub.length) for (const part of protoK(kname, p.name, km[1])) jobs.push([p, sub, part]); });
    }
    for (const [p, list, [geo, mat, mm]] of jobs) {
      const im = staticInstances(geo, mat, list.length);
      list.forEach((matrix, i) => im.setMatrixAt(i, rel.multiplyMatrices(matrix, mm)));
      im.castShadow = !small.has(p.name); im.receiveShadow = true;
      im.computeBoundingSphere(); im.boundingSphere.radius += 14;
      scene.add(im);
      if (small.has(p.name)) cover.push(im);
    }
    // мягкая тень-пятно под каждым деревом: предметы перестают «висеть» над землёй
    {
      const blobTex = canvasTex(64, 64, (x, S) => { const g = x.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(20,34,18,0.62)'); g.addColorStop(0.6, 'rgba(20,34,18,0.3)'); g.addColorStop(1, 'rgba(20,34,18,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }, [1, 1]);
      const bm = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
      const bg = new THREE.PlaneGeometry(1, 1, 3, 3); bg.rotateX(-PI / 2);
      const S3 = new THREE.Vector3(), Pp = new THREE.Vector3(), Qq = new THREE.Quaternion(), I = new THREE.Quaternion();
      for (const p of refs.values()) {
        const r = TREES.has(p.name) ? 3.6 : p.name === 'cliff-terrace' ? 8 : p.name === 'boulder-cluster' ? 3.6 : 0;
        if (!r) continue;
        const im = staticInstances(bg, bm, p.list.length);
        p.list.forEach((matrix, i) => { matrix.decompose(Pp, Qq, S3); im.setMatrixAt(i, rel.compose(Pp.setY(0.09), I, S3.set(r * S3.x, 1, r * S3.x))); });
        im.renderOrder = 3; im.computeBoundingSphere(); im.boundingSphere.radius += 14; scene.add(im); cover.push(im);
      }
    }
    const S = cr.scale, depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.defines = { NO_TERRAIN: 1 };
    for (const [geo, mat, mm] of proto('Walkable_Bridge')) {
      const m2 = mat.clone(); m2.defines = { ...(m2.defines || {}), NO_TERRAIN: 1 };
      const mesh = new THREE.Mesh(geo, m2);
      mesh.customDepthMaterial = depth;
      mesh.position.set(cr.x, 0.05, cr.z); mesh.rotation.y = bridgeRy; mesh.scale.setScalar(S); mesh.updateMatrix();
      mesh.matrix.multiply(mm); mesh.matrixAutoUpdate = false;
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      scene.add(mesh);
    }
    // места сбора: брёвна и руда из набора ресурсов KayKit
    if (kk) for (const nd of nodes) {
      const names = nd.type === 'wood' ? [['Wood_Log_Stack', 1.7, 0, 0]] : nd.type === 'mine' ? [['Stone_Chunks_Large', 2.4, 0, 0], ['Gold_Nuggets', 2.2, 0.5, 0.9], ['Iron_Nuggets', 2.2, -0.6, -0.5]] : null;
      if (!names) continue;
      nd.mesh.clear();
      for (const [kname, sc, ox, oz] of names) { const node = kk.scene.getObjectByName(kname); if (!node) continue; node.traverse((o) => { if (!o.isMesh) return; const m = new THREE.Mesh(o.geometry, o.material); m.scale.setScalar(sc); m.position.set(ox, 0, oz); m.castShadow = m.receiveShadow = true; nd.mesh.add(m); }); }
    }
  }).catch((err) => console.warn('Набор «Ивовая переправа» не загрузился: мир останется без новых деревьев и камней.', err));

  for (const p of parts.values()) {
    const [geo, mat] = G[p.name];
    const im = staticInstances(geo, mat, p.list.length);
    p.list.forEach(([matrix, color], i) => { im.setMatrixAt(i, matrix); if (color) im.setColorAt(i, color); });
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    scene.add(im);
  }
  // полевые цветы на лугах, пастбищах и в садах
  const fp = [], fc = [], tones = [[1, 0.85, 0.2], [1, 0.45, 0.2], [0.75, 0.45, 1], [1, 1, 0.95], [1, 0.6, 0.75]];
  for (let i = 0; i < 1500; i++) {
    const cx = MAP_VIEW.cx + (rng() * 2 - 1) * 1100, cz = MAP_VIEW.cz + (rng() * 2 - 1) * 1100, id = zoneAt(cx, cz);
    if (!['s1', 's2', 'e1', 'w1', 'n1'].includes(id) || blocked(cx, cz, -2)) continue;
    const t = tones[(rng() * tones.length) | 0];
    for (let k = 0; k < 14; k++) { fp.push(cx + R(-1.8, 1.8), R(0.18, 0.38), cz + R(-1.8, 1.8)); fc.push(t[0], t[1], t[2]); }
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
  const flowers = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.26, vertexColors: true, map: canvasTex(32, 32, paintDot), alphaTest: 0.5 }));
  flowers.frustumCulled = false;
  scene.add(flowers);
}
