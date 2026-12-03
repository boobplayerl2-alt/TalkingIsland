// OBJ нужен для деталей, которые в коллекции вынесены в отдельные файлы.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const lines = text => text.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'));

async function loadText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Файл недоступен: ${url}`);
  return response.text();
}

function relativeUrl(file, base) {
  return new URL(file.replaceAll('\\', '/').split('/').map(encodeURIComponent).join('/'), base);
}

async function loadMaterials(url) {
  const materials = new Map(), textures = new Map();
  let material;
  for (const line of lines(await loadText(url))) {
    const [key, value] = line.split(/\s+(.+)/, 2);
    if (key === 'newmtl') {
      material = new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide });
      materials.set(value, material);
    } else if (material && key === 'Kd') {
      material.color.setRGB(...value.split(/\s+/).map(Number));
    } else if (material && (key === 'd' || key === 'Tr')) {
      const opacity = key === 'd' ? Number(value) : 1 - Number(value);
      material.opacity = opacity;
      material.transparent = opacity < 1;
    } else if (material && key === 'map_Kd') {
      const target = material;
      const imageUrl = relativeUrl(value, url).href;
      if (!textures.has(imageUrl)) {
        textures.set(imageUrl, loader.loadAsync(imageUrl).then(texture => {
          texture.colorSpace = THREE.SRGBColorSpace;
          return texture;
        }).catch(() => null));
      }
      target.map = await textures.get(imageUrl);
    }
  }
  return materials;
}

function appendVertex(list, data, index) {
  const n = Number(index);
  const vertex = data[n < 0 ? data.length + n : n - 1];
  if (vertex) list.push(...vertex);
}

export async function loadOBJ(url) {
  const base = new URL(url, location.href);
  const data = { v: [], vt: [], vn: [] }, groups = new Map();
  const text = lines(await loadText(base));
  const libraries = text.filter(line => /^mtllib\s/.test(line)).map(line => relativeUrl(line.replace(/^mtllib\s+/, ''), base));
  const materials = new Map((await Promise.all(libraries.map(library =>
    loadMaterials(library).catch(() => new Map())
  ))).flatMap(entries => [...entries]));
  let active = '';
  for (const line of text) {
    const [key, ...args] = line.split(/\s+/);
    if (Object.hasOwn(data, key)) {
      data[key].push(args.slice(0, key === 'vt' ? 2 : 3).map(Number));
    } else if (key === 'usemtl') {
      active = args.join(' ');
    } else if (key === 'f') {
      const group = groups.get(active) ?? { positions: [], uvs: [], normals: [] };
      groups.set(active, group);
      const vertices = args.map(value => value.split('/'));
      for (let i = 1; i < vertices.length - 1; i++) {
        for (const [v, vt, vn] of [vertices[0], vertices[i], vertices[i + 1]]) {
          appendVertex(group.positions, data.v, v);
          appendVertex(group.uvs, data.vt, vt);
          appendVertex(group.normals, data.vn, vn);
        }
      }
    }
  }
  const scene = new THREE.Group();
  for (const [name, group] of groups) {
    const { positions, uvs, normals } = group;
    if (!positions.length) continue;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (uvs.length / 2 === positions.length / 3) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    if (normals.length === positions.length) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    else geometry.computeVertexNormals();
    scene.add(new THREE.Mesh(geometry, materials.get(name) ?? new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })));
  }
  if (!scene.children.length) throw new Error('В OBJ нет поверхности');
  return { scene, animations: [] };
}
