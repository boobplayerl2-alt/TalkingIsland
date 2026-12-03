import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { collectionUrl } from './kaykit-catalog-data.js';

const loader = new GLTFLoader();
const clipLibraries = new Map();
const target = new THREE.Vector3(0, .85, 0);

export async function loadModel(entry) {
  const gltf = await loader.loadAsync(entry.url);
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model, true);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = 1.65 / (Math.max(size.x, size.y, size.z) || 1);
  const group = new THREE.Group();
  group.add(model);
  group.scale.setScalar(scale);
  group.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  return { group, model, clips: gltf.animations };
}

export function disposeModel({ group }) {
  const materials = new Set(), textures = new Set(), images = new Set();
  group.traverse(object => {
    object.geometry?.dispose();
    object.skeleton?.dispose();
    if (object.material) [object.material].flat().forEach(material => materials.add(material));
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value?.isTexture) textures.add(value);
    }
    material.dispose();
  }
  for (const texture of textures) {
    if (texture.image?.close) images.add(texture.image);
    texture.dispose();
  }
  for (const image of images) image.close();
}

function library(rig) {
  if (!clipLibraries.has(rig)) {
    const sets = ['General', 'MovementBasic', 'CombatMelee'];
    if (rig === 'Rig_Medium') sets.push('CombatRanged');
    const base = 'KayKit Character Animations 1.1/Animations/gltf';
    const requests = sets.map(set => loader.loadAsync(collectionUrl(`${base}/${rig}/${rig}_${set}.glb`)));
    clipLibraries.set(rig, Promise.allSettled(requests).then(results => results.flatMap(result => {
      if (result.status !== 'fulfilled') return [];
      const { animations, scene } = result.value;
      disposeModel({ group: scene });
      return animations;
    })));
  }
  return clipLibraries.get(rig);
}

export async function compatibleClips({ model, clips }) {
  const rig = ['Rig_Medium', 'Rig_Large'].find(name => model.getObjectByName(name));
  const all = rig ? [...clips, ...await library(rig)] : clips;
  const names = new Set();
  return all.flatMap(clip => {
    if (names.has(clip.name)) return [];
    const tracks = clip.tracks.filter(track => {
      const { nodeName } = THREE.PropertyBinding.parseTrackName(track.name);
      return THREE.PropertyBinding.findNode(model, nodeName);
    });
    if (!tracks.length) return [];
    names.add(clip.name);
    return [new THREE.AnimationClip(clip.name, clip.duration, tracks)];
  });
}

export function idleIndex(clips) {
  return clips.findIndex(({ name }) => /^idle(?:_a)?$/i.test(name));
}

export function createView(canvas, stage = false) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: stage });
  if (stage) renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .05, 32);
  scene.add(new THREE.HemisphereLight('#fff3ef', '#9994c3', 2.45));
  const key = new THREE.DirectionalLight('#fff3e1', 2.45);
  key.position.set(3, 5, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#d4b8ff', 1.5);
  rim.position.set(-4, 3, -3);
  scene.add(rim);

  if (stage) {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.09, 1.14, .1, 64),
      new THREE.MeshStandardMaterial({ color: '#67518c', roughness: .82 })
    );
    base.position.y = -.052;
    scene.add(base);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.01, 1.025, 64), new THREE.MeshBasicMaterial({ color: '#b097d1' }));
    ring.position.y = .001;
    ring.rotation.x = -Math.PI / 2;
    scene.add(ring);
  }

  let yaw, elevation, distance;
  function reset() {
    yaw = stage ? .43 : .36;
    elevation = stage ? .20 : .10;
    distance = stage ? 4.65 : 3.7;
  }
  reset();

  return {
    scene, reset,
    orbit(horizontal, vertical) {
      yaw += horizontal;
      elevation = THREE.MathUtils.clamp(elevation + vertical, -.35, 1.3);
    },
    zoom(factor) {
      distance = THREE.MathUtils.clamp(distance * factor, 2.25, 8.5);
    },
    resize(width, height) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    render() {
      const radius = distance / Math.min(camera.aspect, 1);
      camera.position.set(
        radius * Math.cos(elevation) * Math.sin(yaw),
        target.y + radius * Math.sin(elevation),
        radius * Math.cos(elevation) * Math.cos(yaw)
      );
      camera.lookAt(target);
      renderer.render(scene, camera);
    }
  };
}
