// Общие данные отражений в воде: текстура отражения, матрица проекции мира на неё и включатель.
// Заполняет js/reflect.js, читает шейдер воды (waterFx в js/world/land.js). Включатель ставится на каждую воду перед её отрисовкой.
import * as THREE from 'three';
export const REFL = { tex: { value: null }, mat: { value: new THREE.Matrix4() }, on: { value: 0 } };
