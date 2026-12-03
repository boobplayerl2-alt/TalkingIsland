// Общие материалы и детали: модели, палатки, прилавки, бочки, вывески
// Часть сборки мира: вызывается из js/world.js. Общие вещи приходят и уходят через объект W.
import * as THREE from 'three';
import { loadProp, FILES } from '../assets.js';
import { canvasTex, paintThatch, paintLogs, paintStoneWall, paintCloth, PI, textTexture, R } from './paint.js';

export function buildKit(W) {
  const { std, add, obst, scene, lights, emitters, fires } = W;

  // Реквизит из наборов KayKit: имя узла из библиотек m_town, m_camp, m_kaykit. Места копятся здесь, а рисуются разом
  // в js/world/props.js, когда библиотеки загрузятся. KK: библиотеки есть (игра запущена из папки).
  const KK = !!FILES.m_town, kjobs = new Map();
  const kprop = (name, x, z, ry = 0, s = 1, y = 0) => {
    if (!kjobs.has(name)) kjobs.set(name, []);
    kjobs.get(name).push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)));
  };
  // ----- общие материалы и детали ------------------------------------------------
  const thatch = std({ map: canvasTex(256, 256, paintThatch, [1, 1]), roughness: 1 });
  const logs = std({ map: canvasTex(256, 256, paintLogs, [1, 1]) });
  const wallMat = std({ map: canvasTex(256, 256, paintStoneWall, [2, 1]) });
  const wood = std({ color: 0x5a3f26 }), darkWood = std({ color: 0x2c1e12 }), stone = std({ color: 0x8a8880, flatShading: true });
  const iron = std({ color: 0x3a3c40, metalness: 0.7, roughness: 0.45 });
  const cloth = std({ map: canvasTex(128, 128, paintCloth), side: THREE.DoubleSide, roughness: 1 });
  const coal = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a1a).multiplyScalar(2.6) });

  function barrel(x, z, s = 1) {                            // бочка с железными обручами
    if (KK) { kprop('barrel', x, z, x * 3, 5.2 * s); obst.add(x, z, 0.5 * s); return; }
    add(new THREE.CylinderGeometry(0.36 * s, 0.33 * s, 0.9 * s, 10), wood, x, 0.45 * s, z);
    for (const y of [0.18, 0.45, 0.72]) add(new THREE.CylinderGeometry(0.378 * s, 0.378 * s, 0.05, 10), iron, x, y * s, z);
    obst.add(x, z, 0.5 * s);
  }
  function crate(x, z, ry = 0, s = 0.8) { if (KK) { kprop('crate_A_big', x, z, ry, s * 4.6); obst.add(x, z, s * 0.7); return; } add(new THREE.BoxGeometry(s, s, s), logs, x, s / 2, z).rotation.y = ry; obst.add(x, z, s * 0.7); }
  // Модель автора игры. onLoad получает готовый объект; при сбое срабатывает запасной вариант из кода.
  function userModel(key, x, z, ry, scale, onLoad, onFail) {
    loadProp(FILES[key]).then((gltf) => {
      const m = gltf.scene.clone(true);
      m.position.set(x, 0, z); m.rotation.y = ry; m.scale.setScalar(scale);
      m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      scene.add(m);
      onLoad?.(m);
    }).catch((err) => { console.warn('Модель не загрузилась, остаётся вариант из кода:', key, err); onFail?.(); });
  }
  const US = 1.3;                                           // модели автора сделаны в метрах, мир игры крупнее
  function campfire(x, z, id, name) {
    if (KK) {                                                // костёр из набора: камни кругом, поленья, табуреты
      for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; kprop('Rock_2_C', x + Math.cos(a) * 1.15, z + Math.sin(a) * 1.15, a * 3, 0.42); }
      for (let i = 0; i < 3; i++) kprop('Wood_Log_A', x, z, (i / 3) * PI, 0.9, 0.1);
      for (const a of [0.5, 2.6, 4.4]) { kprop('stool', x + Math.cos(a) * 3.1, z + Math.sin(a) * 3.1, a, 1.2); obst.add(x + Math.cos(a) * 3.1, z + Math.sin(a) * 3.1, 0.6); }
      const light = new THREE.PointLight(0xff8a3c, 26, 18, 1.8); light.position.set(x, 1.3, z); scene.add(light); lights.push(light);
      obst.add(x, z, 1.2); emitters.push({ kind: 'fire', x, z }); fires.push({ id, name, x, z });
      return;
    }
    const own = [];                                          // запасной костёр из кода: виден, пока не загрузилась модель
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; own.push(add(new THREE.DodecahedronGeometry(0.22, 0), stone, x + Math.cos(a) * 0.75, 0.1, z + Math.sin(a) * 0.75)); }
    for (let i = 0; i < 4; i++) { const m = add(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 5), darkWood, x, 0.3, z); m.rotation.set(0.9, (i / 4) * PI * 2, 0, 'YXZ'); own.push(m); }
    add(new THREE.SphereGeometry(0.28, 8, 6), coal, x, 0.2, z).castShadow = false;
    for (const m of own) m.visible = false;
    userModel('m_campfire', x, z, 0, US, null, () => { for (const m of own) m.visible = true; });
    const light = new THREE.PointLight(0xff8a3c, 26, 18, 1.8);
    light.position.set(x, 1.3, z);
    scene.add(light);
    lights.push(light);
    obst.add(x, z, 0.95);
    obst.add(x - 1.7 * US, z + 0.5 * US, 0.8); obst.add(x + 1.7 * US, z + 0.5 * US, 0.8); obst.add(x, z - 1.45 * US, 0.9);      // скамьи: по бокам и сзади, спереди свободный подход
    emitters.push({ kind: 'fire', x, z });
    fires.push({ id, name, x, z });
  }
  // Палатка с провисшим полотном: конёк и скаты прогибаются между кольями
  function tent(x, z, ry) {
    if (KK) { kprop('tent', x, z, ry, 9.2); obst.add(x, z, 2.2); return; }
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = ry;
    const Ln = 4.2, Hh = 2.3, Wd = 1.9, nu = 10, nv = 6;
    for (const side of [-1, 1]) {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const u = i / nu, v = j / nv, sag = Math.sin(PI * u);
        const ridge = Hh - 0.3 * sag;
        pos.push(side * Wd * v, ridge * (1 - v) - 0.32 * sag * Math.sin(PI * v), (u - 0.5) * Ln);
        uv.push(u, v);
        if (i < nu && j < nv) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, cloth); m.castShadow = m.receiveShadow = true; g.add(m);
    }
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.05, 0.06, Hh + 0.25, 5), wood, 0, (Hh + 0.25) / 2, s * Ln / 2, g);
      for (const w of [-1, 1]) { const rope = add(new THREE.CylinderGeometry(0.012, 0.012, 2.4, 3), darkWood, w * 1.4, 1.05, s * (Ln / 2 + 0.75), g); rope.rotation.set(s * 0.6, 0, -w * 0.75); }
    }
    scene.add(g);
    for (const t of [-1.3, 0, 1.3]) obst.add(x + Math.sin(ry) * t, z + Math.cos(ry) * t, 1.5);
  }
  function sign(x, z, ry, text, h = 2.6) {                  // вывеска или указатель на столбе
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    add(new THREE.CylinderGeometry(0.08, 0.1, h, 6), wood, 0, h / 2, 0, g);
    const board = add(new THREE.BoxGeometry(2.6, 0.7, 0.08), new THREE.MeshStandardMaterial({ map: textTexture(text), roughness: 0.9 }), 0, h - 0.3, 0.1, g);
    board.rotation.z = R(-0.04, 0.04);
    scene.add(g);
    obst.add(x, z, 0.4);
  }
  const winGlow = new THREE.SpriteMaterial({ map: canvasTex(64, 64, (x, S) => { const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }), color: 0xffb45a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  // Готовая модель KayKit. Если файл не загрузится, на её месте останется пустое место с препятствием.
  function model(key, x, z, ry, scale, r, y = 0) {
    if (r) obst.add(x, z, r, true);
    if (r >= 4 && key !== 'mine' && key !== 'windmill') for (const [fx, fz, h] of [[0, 0.72, 2.3], [0.62, -0.2, 2.6], [-0.62, -0.2, 2.6]]) {      // тёплый свет из окон: ореолы у стен
      const sp = new THREE.Sprite(winGlow), c = Math.cos(ry), s = Math.sin(ry);
      sp.position.set(x + (fx * c + fz * s) * r, h, z + (-fx * s + fz * c) * r); sp.scale.setScalar(5.2); sp.renderOrder = 6; scene.add(sp);
    }
    loadProp(FILES[key]).then((gltf) => {
      const m = gltf.scene.clone(true);
      m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(scale);
      m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      scene.add(m);
    }).catch((err) => console.warn('Постройка не загрузилась:', key, err));
  }
  function gableRoof(parent, w, d, h, overhang = 0.6) {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2 - overhang, 0); sh.lineTo(w / 2 + overhang, 0); sh.lineTo(0, h); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: d + overhang * 2, bevelEnabled: false });
    geo.translate(0, 0, -d / 2 - overhang);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.35, uv.getY(i) * 0.35);
    const m = new THREE.Mesh(geo, thatch); m.castShadow = m.receiveShadow = true; parent.add(m);
    return m;
  }
  // Прилавок торговца: стол, полосатый навес, товар
  function stall(x, z, ry, color, goods) {      // запасной прилавок из кода
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    add(new THREE.BoxGeometry(3.4, 0.14, 1.3), wood, 0, 1.0, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(0.07, 0.07, 3, 5), darkWood, sx * 1.6, 1.5, sz * 0.6, g);
    const canopy = new THREE.PlaneGeometry(3.8, 2.1, 8, 4), p = canopy.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, -0.28 * Math.sin((p.getX(i) / 3.8 + 0.5) * PI) * Math.sin((p.getY(i) / 2.1 + 0.5) * PI));
    canopy.computeVertexNormals();
    const cm = add(canopy, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 1 }), 0, 3.02, 0, g);
    cm.rotation.x = -PI / 2 + 0.12;
    goods(g);
    scene.add(g);
  }
  const stallObst = (x, z, ry) => { obst.add(x, z, 1.5); obst.add(x + Math.cos(ry) * 1.6, z - Math.sin(ry) * 1.6, 1.1); obst.add(x - Math.cos(ry) * 1.6, z + Math.sin(ry) * 1.6, 1.1); };

  Object.assign(W, { KK, kprop, kjobs, winGlow, wallMat, wood, darkWood, stone, iron, coal, barrel, crate, userModel, US, campfire, tent, sign, model, stall, stallObst });
}
