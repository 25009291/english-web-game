import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { createToonMaterial } from './toonMaterials.js';

const gltfLoader = new GLTFLoader();
const gltfCache = new Map();

/**
 * Drop-in .glb asset slots for future real 3D model replacement.
 * Keeping url: null avoids unnecessary 404 requests while using stylized procedural fallbacks.
 */
export const GLTF_ASSET_SLOTS = {
  player: { url: null, targetHeight: 1.68 },
  npc: { url: null, targetHeight: 1.66 },
  palm_tree: { url: null, targetHeight: 6.2 },
  waiting_bench: { url: null, targetHeight: 0.85 },
  shuttle_bus: { url: null, targetHeight: 3.15 },
  luggage_cart: { url: null, targetHeight: 1.05 },
};

export function isGltfLoaderReady() {
  return gltfLoader instanceof GLTFLoader;
}

export function registerGltfAsset(slotName, relativeUrl, targetHeight) {
  if (!GLTF_ASSET_SLOTS[slotName]) {
    GLTF_ASSET_SLOTS[slotName] = { url: null, targetHeight: targetHeight ?? 1.7 };
  }
  GLTF_ASSET_SLOTS[slotName].url = relativeUrl || null;
  if (typeof targetHeight === 'number' && targetHeight > 0) {
    GLTF_ASSET_SLOTS[slotName].targetHeight = targetHeight;
  }
  gltfCache.delete(slotName);
}

function upgradeToAnimeToon(root, rimLight = true) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const srcMat = obj.material;
    if (srcMat && srcMat.color) {
      obj.material = createToonMaterial(srcMat.color.getHex(), {
        steps: 4,
        map: srcMat.map || null,
        transparent: Boolean(srcMat.transparent),
        opacity: srcMat.opacity ?? 1,
        rimLight,
      });
    }
  });
}

export function loadGltfModel(url) {
  if (!url) return Promise.resolve(null);
  if (gltfCache.has(url)) {
    return gltfCache.get(url).then((scene) => (scene ? scene.clone(true) : null));
  }
  const p = new Promise((resolve) => {
    gltfLoader.load(
      url,
      (gltf) => resolve(gltf?.scene || null),
      undefined,
      () => resolve(null)
    );
  });
  gltfCache.set(url, p);
  return p.then((scene) => (scene ? scene.clone(true) : null));
}

/**
 * Keeps fallbackGroup visible immediately; if a real .glb URL is registered for slotName,
 * loads it asynchronously, normalizes its scale to targetHeight, applies anime toon shading,
 * and swaps it in seamlessly.
 */
export function attachGltfFallbackOrLoad(slotName, containerGroup, fallbackGroup, opts = {}) {
  containerGroup.add(fallbackGroup);
  const slot = GLTF_ASSET_SLOTS[slotName];
  const url = opts.url ?? slot?.url;
  if (!url) return;

  const targetHeight = opts.targetHeight ?? slot?.targetHeight ?? 1.68;
  loadGltfModel(url).then((model) => {
    if (!model) return;
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.001) {
      const s = targetHeight / size.y;
      model.scale.setScalar(s);
    }
    const afterBox = new THREE.Box3().setFromObject(model);
    model.position.y -= afterBox.min.y;
    upgradeToAnimeToon(model, opts.rimLight ?? true);
    containerGroup.remove(fallbackGroup);
    containerGroup.add(model);
    opts.onLoaded?.(model);
  });
}
