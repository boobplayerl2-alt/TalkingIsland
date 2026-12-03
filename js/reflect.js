// ============================================================================
//  ОТРАЖЕНИЯ В ВОДЕ. Когда рядом с героем озеро или море, сцена ещё раз рисуется из зеркальной камеры
//  (под поверхностью воды, вверх ногами) в маленькую текстуру, и вода смешивает её со своим цветом:
//  в озере видны берег, деревья, дома, сам герой, рябь отражение колышет.
//  Рисуется в треть разрешения, только на высоком качестве графики, только для одной воды — ближайшей к герою.
//  Зеркальная камера и косая плоскость отсечения — по образцу Reflector из three.js.
//  Шейдер воды: waterFx в js/world/land.js, общие данные: js/world/refl-u.js. Зовётся из js/game/loop.js перед кадром.
// ============================================================================
import * as THREE from 'three';
import { REFL } from './world/refl-u.js';
import { PONDS, ZONES, zoneAt } from './data.js';
import { groundH } from './terrain.js';

export function initReflect(W) {
  const { scene, renderer, camera, G } = W;
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  REFL.tex.value = rt.texture;
  const vcam = new THREE.PerspectiveCamera();
  const waters = [];                                          // { mesh, pond?, sea? }
  scene.traverse((o) => { if (o.isMesh && o.material?.customProgramCacheKey?.() === 'waterFx') waters.push(o); });
  let active = null, ready = false, h = 0;
  for (const m of waters) m.onBeforeRender = () => { REFL.on.value = ready && m === active ? 1 : 0; };

  const N = new THREE.Vector3(0, 1, 0), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const cPos = new THREE.Vector3(), look = new THREE.Vector3(), tgt = new THREE.Vector3(), rot = new THREE.Matrix4();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  function pick() {                                           // какая вода сейчас в кадре: ближайшее озеро или море у берега
    const f = W.focus;
    let best = null, bd = 1e9;
    for (const m of waters) {
      const p = m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere);
      const c = p.center.clone().applyMatrix4(m.matrixWorld), r = p.radius * Math.max(m.scale.x, m.scale.y, m.scale.z);
      const d = Math.max(0, Math.hypot(c.x - f.x, c.z - f.z) - r);
      if (r > 400) {                                          // море: только когда герой у берега
        if (ZONES[zoneAt(f.x, f.z)]?.amb !== 'coast') continue;
        if (bd > 30) { best = m; bd = 30; }
      } else if (d < 45 && d < bd) { best = m; bd = d; }
    }
    return best;
  }
  function update() {
    ready = false;
    if (W.quality < 2 || G.dng || G.castle || !waters.length) return;
    active = pick();
    if (!active) return;
    // высота воды: у озёр своя (без подъёма рельефом), у моря — по рельефу под фокусом камеры
    const nt = active.material.defines?.NO_TERRAIN !== undefined;
    h = active.getWorldPosition(cPos).y + (nt ? 0 : groundH(W.focus.x, W.focus.z));
    const w = Math.max(1, Math.floor(renderer.domElement.width / 3)), hh = Math.max(1, Math.floor(renderer.domElement.height / 3));
    if (rt.width !== w || rt.height !== hh) rt.setSize(w, hh);
    // зеркальная камера: отражение позиции и точки взгляда относительно плоскости y = h
    camera.updateMatrixWorld();
    cPos.setFromMatrixPosition(camera.matrixWorld);
    if (cPos.y <= h) return;
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(cPos);
    vcam.position.set(cPos.x, 2 * h - cPos.y, cPos.z);
    tgt.set(look.x, 2 * h - look.y, look.z);
    vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(N);
    vcam.lookAt(tgt);
    vcam.near = camera.near; vcam.far = 160;
    vcam.updateMatrixWorld();
    vcam.projectionMatrix.copy(camera.projectionMatrix);
    REFL.mat.value.copy(bias).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    // косая плоскость отсечения: под водой ничего не рисуется
    plane.setFromNormalAndCoplanarPoint(N, cPos.set(0, h, 0)).applyMatrix4(vcam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const pm = vcam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + pm[8]) / pm[0], (Math.sign(clip.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    pm[2] = clip.x; pm[6] = clip.y; pm[10] = clip.z + 1 - 0.003; pm[14] = clip.w;
    // рисуем без воды и без пересчёта теней
    const vis = waters.map((m) => m.visible); for (const m of waters) m.visible = false;
    const prevRT = renderer.getRenderTarget(), shadowAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, vcam);
    renderer.setRenderTarget(prevRT); renderer.shadowMap.autoUpdate = shadowAuto;
    waters.forEach((m, i) => { m.visible = vis[i]; });
    ready = true;
  }
  const api = { update, waters, rt, state: () => ({ active: active?.uuid, ready, h }) };
  W.reflect = api; W.reflectUpdate = update;
  return api;
}
