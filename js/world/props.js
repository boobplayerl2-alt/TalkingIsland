// Реквизит из наборов KayKit по всему острову: заборы, скамьи, фонари, телеги, стога, палатки, бочки, грядки.
// Места набирают помощники в js/world/kit.js и js/world/trail.js (W.kprop), здесь они рисуются разом, когда библиотеки загрузятся.
import * as THREE from 'three';
import { loadProp, FILES } from '../assets.js';
import { dress, windAmp } from '../terrain.js';

export function buildProps(W) {
  const { scene, kjobs } = W;
  if (!kjobs.size) return;
  Promise.all([loadProp(FILES.m_town), loadProp(FILES.m_camp), loadProp(FILES.m_kaykit)]).then((libs) => {
    libs.forEach((l) => l.scene.updateMatrixWorld(true));
    const inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), M = new THREE.Matrix4();
    const mats = new Map(), matFor = (m, name, flat) => {      // «имя|flat»: предмет лежит на заданной высоте (вода озера), рельеф его не сдвигает; растения и флаги качаются
      const a = windAmp(name), k = m.uuid + a + (flat ? 'f' : ''); if (!a && !flat) return m;
      if (!mats.has(k)) { const c = a ? dress(m, true, false, a) : m.clone(); if (flat) c.defines = { ...(c.defines || {}), NO_TERRAIN: '' }; mats.set(k, c); }
      return mats.get(k);
    };
    for (const [key, list] of kjobs) {
      const [name, flat] = key.split('|');
      let node = null; for (const l of libs) { node = l.scene.getObjectByName(name); if (node) break; }
      if (!node) { console.warn('В библиотеках нет предмета', name); continue; }
      inv.copy(node.matrixWorld).invert();
      node.traverse((o) => {
        if (!o.isMesh) return;
        rel.multiplyMatrices(inv, o.matrixWorld);
        const im = new THREE.InstancedMesh(o.geometry, matFor(o.material, name, flat), list.length);
        list.forEach((m, i) => im.setMatrixAt(i, M.multiplyMatrices(m, rel)));
        if (name.startsWith('floor_dirt')) { const c = new THREE.Color(0xa87a4a); for (let i = 0; i < list.length; i++) im.setColorAt(i, c); }      // земля набора серая: подкрашиваем в бурый
        im.castShadow = !name.startsWith('floor_'); im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
      });
    }
  }).catch((err) => console.warn('Реквизит из наборов не загрузился:', err));
}
