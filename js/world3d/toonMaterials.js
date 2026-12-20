import * as THREE from '../vendor/three.module.min.js';

let cachedGrad3 = null;
let cachedGrad4 = null;
let cachedOutlineMat = null;
let cachedGlassFacadeTex = null;

/**
 * 3-step or 4-step quantized DataTexture for crisp Genshin-style cel-shading
 */
export function getToonGradientMap(steps = 4) {
  if (steps === 3) {
    if (cachedGrad3) return cachedGrad3;
    const data = new Uint8Array([
      118, 118, 118, 255,
      194, 194, 194, 255,
      255, 255, 255, 255,
    ]);
    const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    cachedGrad3 = tex;
    return tex;
  }

  if (cachedGrad4) return cachedGrad4;
  const data = new Uint8Array([
    102, 102, 102, 255,
    162, 162, 162, 255,
    218, 218, 218, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGrad4 = tex;
  return tex;
}

export function getOutlineMaterial(colorHex = 0x221e35) {
  if (cachedOutlineMat && cachedOutlineMat.color.getHex() === colorHex) {
    return cachedOutlineMat;
  }
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.BackSide,
  });
  if (colorHex === 0x221e35) cachedOutlineMat = mat;
  return mat;
}

/**
 * Creates a stylized Anime MeshToonMaterial with optional Fresnel Rim-Light shader
 */
export function createToonMaterial(color, opts = {}) {
  const steps = opts.steps === 3 ? 3 : 4;
  const mat = new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(steps),
    map: opts.map ?? null,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    depthWrite: opts.depthWrite ?? true,
  });

  if (opts.rimLight) {
    const rimColor = new THREE.Color(opts.rimColor ?? 0xdbeafe);
    const rimStrength = opts.rimStrength ?? 0.36;
    mat.customProgramCacheKey = () => `anime_toon_rim_${rimColor.getHexString()}_${rimStrength.toFixed(2)}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uRimColor = { value: rimColor };
      shader.uniforms.uRimStrength = { value: rimStrength };
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform vec3 uRimColor;
uniform float uRimStrength;`
        )
        .replace(
          '#include <opaque_fragment>',
          `float animeRim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.8);
outgoingLight += uRimColor * animeRim * uRimStrength;
#include <opaque_fragment>`
        );
    };
  }

  return mat;
}

/**
 * Reflective bright daytime curtain-wall glass facade texture & material
 */
export function createGlassFacadeMaterial(tintHex = 0xbae6fd, repeatX = 4, repeatY = 6) {
  if (!cachedGlassFacadeTex) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0.0, '#d8f1ff');
    grad.addColorStop(0.38, '#7cc6f8');
    grad.addColorStop(0.55, '#eef8ff'); // Bright sky reflection streak
    grad.addColorStop(0.76, '#5eaee8');
    grad.addColorStop(1.0, '#a6daf9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle interior horizontal slab shadows
    ctx.fillStyle = 'rgba(30, 64, 110, 0.22)';
    for (let y = 0; y < 256; y += 64) {
      ctx.fillRect(0, y + 48, 256, 16);
    }

    // Crisp white/silver architectural mullions
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.lineWidth = 4;
    for (let x = 0; x <= 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    cachedGlassFacadeTex = tex;
  }

  const texClone = cachedGlassFacadeTex.clone();
  texClone.repeat.set(repeatX, repeatY);
  texClone.needsUpdate = true;

  return new THREE.MeshStandardMaterial({
    color: tintHex,
    map: texClone,
    roughness: 0.14,
    metalness: 0.55,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.08,
  });
}
