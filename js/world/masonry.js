import { canvasTex } from './paint.js';

export function makeMasonryMaterial() {
  const stone = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4d4d4d'; ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let i = -1; i < 4; i++) {
      const x = i * 64 + (row % 2) * 32, y = row * 32;
      const tone = 173 + ((row * 29 + ((i + 4) % 4) * 17) % 47);
      const light = ctx.createLinearGradient(0, y, 0, y + 32);
      light.addColorStop(0, `rgb(${tone + 20},${tone + 20},${tone + 20})`);
      light.addColorStop(.22, `rgb(${tone},${tone},${tone})`);
      light.addColorStop(.83, `rgb(${tone - 10},${tone - 10},${tone - 10})`);
      light.addColorStop(1, '#7b7b7b');
      ctx.fillStyle = light;
      ctx.beginPath(); ctx.roundRect(x + 1.4, y + 1.4, 61.2, 29.2, 3); ctx.fill();
    }
  }, [1, 1]);
  const materials = new Map();
  return (material) => {
    if (materials.has(material)) return materials.get(material);
    const masonry = material.clone();
    masonry.roughness = .86;
    masonry.customProgramCacheKey = () => 'town-masonry';
    masonry.onBeforeCompile = (shader) => {
      const varyings = 'varying vec3 vStonePosition; varying vec3 vStoneNormal;';
      shader.uniforms.uMasonry = { value: stone };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${varyings}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStonePosition = position; vStoneNormal = normal;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${varyings}\nuniform sampler2D uMasonry;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 sides = abs(vStoneNormal);
          vec2 masonryUV = sides.y > 0.65 ? vStonePosition.xz : (sides.x > sides.z ? vStonePosition.zy : vStonePosition.xy);
          diffuseColor.rgb *= mix(0.55, 1.27, texture2D(uMasonry, masonryUV * 1.1).r);`);
    };
    materials.set(material, masonry);
    return masonry;
  };
}
