// ============================================================================
//  ЭФФЕКТЫ: частицы, дуги ударов, трещины, столбы света, вспышки, тряска камеры.
//  Всё нарисовано кодом: текстуры создаются на canvas, формы задаются шейдерами.
//  Цвета умножаются выше 1.0, чтобы постобработка (bloom) давала свечение.
// ============================================================================
import * as THREE from 'three';
import { groundH, TERRAIN_VERT } from './terrain.js';

const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
const R = (a, b) => a + Math.random() * (b - a);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Трещины в земле: ломаные лучи из центра с ответвлениями
function paintCracks(x, S) {
  const c = S / 2;
  const g = x.createRadialGradient(c, c, 0, c, c, S * 0.3);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.strokeStyle = '#fff'; x.lineCap = 'round'; x.shadowColor = '#fff'; x.shadowBlur = 10;
  const branch = (px, py, ang, len, width) => {
    let d = 0;
    while (d < len && width > 0.6) {
      const step = R(10, 26);
      ang += R(-0.55, 0.55);
      const nx = px + Math.cos(ang) * step, ny = py + Math.sin(ang) * step;
      x.lineWidth = width;
      x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke();
      if (Math.random() < 0.22) branch(nx, ny, ang + R(-1.1, 1.1), (len - d) * 0.5, width * 0.6);
      px = nx; py = ny; d += step; width *= 0.9;
    }
  };
  for (let i = 0; i < 13; i++) branch(c, c, (i / 13) * Math.PI * 2 + R(-0.2, 0.2), S * R(0.3, 0.47), R(5, 9));
}

function paintStreak(x, W, H) {
  const g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.75, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,1)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const v = x.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out';
  x.fillStyle = v; x.fillRect(0, 0, W, H);
}

const ARC_VERT = `#include <terrain_h>
varying vec2 vP; void main(){ vP = position.xy; ${TERRAIN_VERT} }`;
const ARC_FRAG = `
  uniform vec3 uColor; uniform float uP, uHalf, uR0, uR1, uFade, uSpin; varying vec2 vP;
  void main(){
    float r = length(vP), a = atan(vP.y, vP.x);
    float rn = clamp((r - uR0) / (uR1 - uR0), 0.0, 1.0);
    float rim = pow(max(rn, 0.0001), 2.2) * smoothstep(1.0, 0.9, rn) + 0.25 * rn * smoothstep(0.0, 0.2, rn);
    float an = (a + uHalf) / (2.0 * uHalf);
    float head = uP * 1.5;
    float trail = an < head ? exp(-(head - an) * 3.2) : 0.0;
    float swirl = pow(max(fract(an * 2.0 - uP * 2.5), 0.0001), 2.5);
    float m = mix(trail, swirl, uSpin);
    gl_FragColor = vec4(max(uColor * rim * m * uFade, 0.0), 1.0);
  }`;
const PILLAR_FRAG = `
  uniform vec3 uColor; uniform float uFade; varying vec2 vUv;
  void main(){ float a = pow(clamp(1.0 - vUv.y, 0.0001, 1.0), 1.6) * uFade; gl_FragColor = vec4(max(uColor * a, 0.0), 1.0); }`;
const UV_VERT = `#include <terrain_h>
varying vec2 vUv; void main(){ vUv = uv; ${TERRAIN_VERT} }`;

export class VFX {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.shake = 0;
    this.texCracks = canvasTexture(512, 512, paintCracks);
    this.texStreak = canvasTexture(256, 64, paintStreak);
    this.light = new THREE.PointLight(0xffb060, 0, 34, 1.6);
    scene.add(this.light);
    this.initParticles();
    // Якоря шейдеров дуги удара и светового столба. У каждой дуги свой материал, он удаляется вместе с ней, и three.js забывал шейдер:
    // следующий взмах собирал его заново (рывок кадра). Пока в сцене лежит хоть один материал с тем же кодом, шейдер остаётся собранным.
    // Якорь — треугольник нулевой площади, на экране его нет.
    const anchorGeo = new THREE.BufferGeometry();
    anchorGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
    anchorGeo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2));
    for (const [vertexShader, fragmentShader, uniforms] of [
      [ARC_VERT, ARC_FRAG, { uColor: { value: new THREE.Color(0, 0, 0) }, uP: { value: 0 }, uHalf: { value: 1 }, uR0: { value: 0 }, uR1: { value: 1 }, uFade: { value: 0 }, uSpin: { value: 0 } }],
      [UV_VERT, PILLAR_FRAG, { uColor: { value: new THREE.Color(0, 0, 0) }, uFade: { value: 0 } }]]) {
      const m = new THREE.Mesh(anchorGeo, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide }));
      m.frustumCulled = false; scene.add(m);
    }
  }

  // ----- частицы: один буфер на все искры, огонь и пыль ---------------------
  initParticles() {
    const N = (this.N = 2200);
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3);
    this.size = new Float32Array(N); this.alpha = new Float32Array(N);
    this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.max = new Float32Array(N);
    this.grav = new Float32Array(N); this.size0 = new Float32Array(N);
    this.next = 0;
    const geo = new THREE.BufferGeometry();
    const attr = (name, arr, n) => {
      const a = new THREE.BufferAttribute(arr, n);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
    };
    attr('position', this.pos, 3); attr('pcolor', this.col, 3); attr('psize', this.size, 1); attr('palpha', this.alpha, 1);
    this.pmat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 800 } },
      vertexShader: `#include <terrain_h>
        attribute vec3 pcolor; attribute float psize, palpha; uniform float scale; varying vec3 vC; varying float vA;
        void main(){ vC = pcolor; vA = palpha; ${TERRAIN_VERT}
          gl_PointSize = psize * scale / -mv.z; }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(max(vC * a * a * vA, 0.0), 1.0); }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.points = new THREE.Points(geo, this.pmat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    this.scene.add(this.points);
  }

  setViewport(height, fov, pixelRatio) {
    this.pmat.uniforms.scale.value = (height * pixelRatio) / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
  }

  emit(x, y, z, vx, vy, vz, life, size, r, g, b, grav = 0) {
    const i = this.next; this.next = (i + 1) % this.N;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.life[i] = this.max[i] = life; this.size0[i] = size; this.grav[i] = grav;
  }

  // o: { n, y, color:[r,g,b], speed, up, life, size, grav, radius }
  burst(p, o) {
    const [r, g, b] = o.color;
    for (let i = 0; i < o.n; i++) {
      const a = R(0, 6.283), s = R(0.3, 1) * (o.speed ?? 4), rad = R(0, o.radius ?? 0.2);
      this.emit(p.x + Math.cos(a) * rad, (o.y ?? 0.3) + R(0, 0.3), p.z + Math.sin(a) * rad,
        Math.cos(a) * s, R(0.3, 1) * (o.up ?? 3), Math.sin(a) * s,
        R(0.6, 1) * (o.life ?? 0.6), R(0.6, 1) * (o.size ?? 0.4), r, g, b, o.grav ?? 9);
    }
  }

  sparks(p, y, crit) {
    this.burst(p, { n: crit ? 22 : 9, y, color: crit ? [3, 2.2, 0.6] : [2.2, 1.5, 0.7], speed: crit ? 8 : 5, up: 3.5, life: 0.4, size: crit ? 0.42 : 0.3, grav: 12 });
    if (crit) this.flashAt(p, 0xffd27a, 40);
  }

  // ----- меши с временем жизни ------------------------------------------------
  add(obj, life, step) {
    obj.traverse((o) => { o.renderOrder = 12; });
    this.scene.add(obj);
    this.items.push({ obj, t: 0, life, step });
  }

  // Дуга удара. spin = 1 превращает её в круговой вихрь.
  slash(p, dir, range, angle, color, life = 0.3, y = 1.15, spin = 0) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: hdr(color, 1.9) }, uP: { value: 0 }, uHalf: { value: angle / 2 },
        uR0: { value: range * 0.3 }, uR1: { value: range }, uFade: { value: 1 }, uSpin: { value: spin } },
      vertexShader: ARC_VERT, fragmentShader: ARC_FRAG,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(range * 0.3, range, 48, 1, -angle / 2, angle), mat);
    mesh.rotation.x = -Math.PI / 2;
    const g = new THREE.Group();
    g.add(mesh);
    g.position.set(p.x, y, p.z);
    if (dir) g.rotation.y = Math.atan2(-dir.z, dir.x);
    this.add(g, life, (k) => { mat.uniforms.uP.value = k; mat.uniforms.uFade.value = 1 - k * k; });
  }

  ring(p, color, r0, r1, life, y = 0.14, power = 2.4) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), new THREE.MeshBasicMaterial({
      color: hdr(color, power), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, y, p.z);
    this.add(m, life, (k) => { m.scale.setScalar(r0 + (r1 - r0) * (1 - (1 - k) * (1 - k))); m.material.opacity = 1 - k; });
  }

  crack(p, radius, color, life = 1.8) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.5, radius * 2.5), new THREE.MeshBasicMaterial({
      map: this.texCracks, color: hdr(color, 3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = R(0, 6);
    m.position.set(p.x, 0.1, p.z);
    this.add(m, life, (k) => { m.material.opacity = Math.pow(1 - k, 1.5); });
  }

  pillar(p, radius, height, color, life = 0.6) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: hdr(color, 2.6) }, uFade: { value: 1 } },
      vertexShader: UV_VERT, fragmentShader: PILLAR_FRAG,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 28, 1, true), mat);
    m.position.set(p.x, height / 2, p.z);
    this.add(m, life, (k) => { mat.uniforms.uFade.value = 1 - k; m.scale.set(1 - k * 0.5, 1, 1 - k * 0.5); });
  }

  streak(p, dir, length, width, color, life = 0.4) {
    const geo = new THREE.PlaneGeometry(length, width);
    geo.translate(length / 2, 0, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: this.texStreak, color: hdr(color, 2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    const g = new THREE.Group();
    g.add(m);
    g.position.set(p.x, 0.16, p.z);
    g.rotation.y = Math.atan2(-dir.z, dir.x);
    this.add(g, life, (k) => { m.material.opacity = 1 - k; });
  }

  flashAt(p, color, intensity) {
    this.light.color.set(color);
    this.light.position.set(p.x, 2.5 + groundH(p.x, p.z), p.z);
    this.light.intensity = intensity;
  }

  kick(amount) { this.shake = Math.max(this.shake, amount); }

  update(dt) {
    const { pos, vel, life, max, grav, size, size0, alpha, N } = this;
    const drag = 1 - Math.min(1.6 * dt, 1);
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) { alpha[i] = 0; continue; }
      const j = i * 3, k = life[i] / max[i];
      vel[j + 1] -= grav[i] * dt;
      vel[j] *= drag; vel[j + 2] *= drag;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
      if (pos[j + 1] < 0.03 && grav[i] > 0) { pos[j + 1] = 0.03; vel[j + 1] *= -0.3; }
      alpha[i] = k * Math.min(1, (1 - k) * 8);
      size[i] = size0[i] * (0.45 + 0.55 * k);
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.pcolor.needsUpdate = a.psize.needsUpdate = a.palpha.needsUpdate = true;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const f = this.items[i];
      f.t += dt;
      const k = Math.min(f.t / f.life, 1);
      f.step(k);
      if (k >= 1) {
        this.items.splice(i, 1);
        this.scene.remove(f.obj);
        f.obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
      }
    }
    this.light.intensity *= Math.exp(-dt * 9);
    this.shake *= Math.exp(-dt * 7);
  }
}
