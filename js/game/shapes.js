// Области на земле: круг, конус, прямоугольник (навыки героя и предупреждения об атаках)
// Часть движка: запускается из js/game.js по порядку. Общие вещи лежат в объекте W:
// то, что создано раньше, часть берёт в начале; то, что создаётся позже или меняется на ходу, читается как W.имя.
import * as THREE from 'three';
import { groundH } from '../terrain.js';

export async function initShapes(W) {
  const { canvas, scene, camera, G, ui } = W;
  Object.assign(W.impl, { shapeGroup, placeShape, inShape, flashShape, telegraph, disposeObj, floatAt });

// ---------------------------------------------------------------------------
//  Области: круг, конус, прямоугольник (навыки героя и телеграфы врагов)
// ---------------------------------------------------------------------------
function shapeGroup(shape, color, opacity) {
  let geo;
  if (shape.shape === 'circle') geo = new THREE.CircleGeometry(shape.radius, 40);
  else if (shape.shape === 'cone') geo = new THREE.CircleGeometry(shape.range, 32, -shape.angle / 2, shape.angle);
  else { geo = new THREE.PlaneGeometry(shape.length, shape.width); geo.translate(shape.length / 2, 0, 0); }
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 10;
  const g = new THREE.Group();
  g.add(mesh);
  g.userData.mat = mesh.material;
  return g;
}
function placeShape(g, pos, dir, y = 0.09) {
  g.position.set(pos.x, y, pos.z);
  if (dir) g.rotation.y = Math.atan2(-dir.z, dir.x);
}
function inShape(shape, pos, dir, target, tr = 0) {
  const dx = target.x - pos.x, dz = target.z - pos.z, d = Math.hypot(dx, dz);
  if (shape.shape === 'circle') return d <= shape.radius + tr;
  if (shape.shape === 'cone') {
    if (d <= tr + 0.5) return true;
    if (d > shape.range + tr) return false;
    const cos = (dx * dir.x + dz * dir.z) / d;
    return Math.acos(Math.min(1, Math.max(-1, cos))) <= shape.angle / 2 + Math.atan2(tr, d);
  }
  const along = dx * dir.x + dz * dir.z, side = Math.abs(dx * -dir.z + dz * dir.x);
  return along >= -tr && along <= shape.length + tr && side <= shape.width / 2 + tr;
}
function flashShape(shape, pos, dir, color = 0xffd27a, life = 0.28) {
  const g = shapeGroup(shape, color, 0.55);
  placeShape(g, pos, dir, 0.11);
  scene.add(g);
  G.fx.push({ obj: g, t: 0, life, step(k) { g.userData.mat.opacity = 0.55 * (1 - k); } });
}
function telegraph(shape, pos, dir, time, color, onFire, owner = null) {
  const dim = owner ? 1 : 0.4;
  const outline = shapeGroup(shape, color, 0.16 * dim), fill = shapeGroup(shape, color, 0.34 * dim);
  placeShape(outline, pos, dir);
  outline.add(fill);
  fill.position.y = 0.01;
  scene.add(outline);
  const t = { obj: outline, fill, shape, t: 0, time, onFire, owner, pos: { x: pos.x, z: pos.z }, dir: dir ? { x: dir.x, z: dir.z } : null };
  G.telegraphs.push(t);
  return t;
}
function disposeObj(o) {
  scene.remove(o);
  o.traverse((c) => { c.geometry?.dispose(); c.material?.dispose?.(); });
}
const tmpV = new THREE.Vector3();
function floatAt(pos, h, text, clsName) {
  tmpV.set(pos.x, h + groundH(pos.x, pos.z), pos.z).project(camera);
  ui.float((tmpV.x * 0.5 + 0.5) * canvas.clientWidth, (-tmpV.y * 0.5 + 0.5) * canvas.clientHeight, text, clsName);
  const f = document.getElementById('floaters')?.lastElementChild;      // цифра разлетается в свою сторону (css/juice.css)
  if (f) f.style.setProperty('--dx', `${((Math.random() - 0.5) * 5).toFixed(2)}em`);
}
}
