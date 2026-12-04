// Статичные детали группируются по модели, а мелкий реквизит и настил — ещё и по участкам.
import * as THREE from 'three';

const FLOOR_TILE = 80;
const DETAIL_TILE = 56;
const DETAIL_DISTANCE = 72;
const DETAIL_SHADOW_DISTANCE = 28;
const TERRAIN_MARGIN = 14;
const detailBatches = new WeakMap();
const matrix = new THREE.Matrix4();
const tint = new THREE.Color(0xa87a4a);
const cameraWorld = new THREE.Vector3();
const small = /(?:barrel|barricade|bench|box_|bucket|crate|flower|haybale|keg|lamp|log_|mug|pottery|torch|weaponrack|mushroom|bush_|pumpkin|wood_log|basket|sack|food_)/i;
const BIG_TILE = 96;                                       // крупный реквизит (телеги, заборы, фонари, постройки) режется на участки, чтобы невидимое не рисовалось

function registerDetail(scene, mesh) {
  let list = detailBatches.get(scene);
  if (!list) {
    list = [];
    detailBatches.set(scene, list);
    const previous = scene.onBeforeRender;
    scene.onBeforeRender = function (renderer, rendered, camera, target) {
      previous.call(this, renderer, rendered, camera, target);
      cameraWorld.setFromMatrixPosition(camera.matrixWorld);
      for (const batch of list) {
        const { center, radius } = batch.boundingSphere;
        const distanceSq = (center.x - cameraWorld.x) ** 2 + (center.z - cameraWorld.z) ** 2;
        const horizontalRadius = radius - TERRAIN_MARGIN;
        batch.visible = distanceSq < (DETAIL_DISTANCE + horizontalRadius) ** 2;
        batch.castShadow = distanceSq < (DETAIL_SHADOW_DISTANCE + horizontalRadius) ** 2;
      }
    };
  }
  list.push(mesh);
}

export function addPropInstances(scene, name, geometry, material, placements, relative) {
  const floor = name.startsWith('floor_'), detail = small.test(name);
  const tile = floor ? FLOOR_TILE : detail ? DETAIL_TILE : BIG_TILE;
  const byTile = new Map();
  for (const placement of placements) {
    const v = placement.elements;
    const key = `${Math.floor(v[12] / tile)},${Math.floor(v[14] / tile)}`;
    if (!byTile.has(key)) byTile.set(key, []);
    byTile.get(key).push(placement);
  }
  for (const group of byTile.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, group.length);
    const dirt = name.startsWith('floor_dirt');
    group.forEach((placement, i) => {
      mesh.setMatrixAt(i, matrix.multiplyMatrices(placement, relative));
      if (dirt) mesh.setColorAt(i, tint);
    });
    mesh.name = name;
    mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;  // матрицы расстановки уже находятся внутри инстансов
    mesh.castShadow = !floor;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += TERRAIN_MARGIN;            // запас для подъёма рельефом и покачивания шейдером
    if (detail) registerDetail(scene, mesh);
    scene.add(mesh);
  }
}
