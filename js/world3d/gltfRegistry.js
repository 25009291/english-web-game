import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from '../vendor/addons/utils/SkeletonUtils.js';
import { VRMLoaderPlugin } from '../vendor/three-vrm.module.min.js';

const gltfLoader = new GLTFLoader();
try {
  gltfLoader.register((parser) => new VRMLoaderPlugin(parser));
} catch (err) {
  console.warn('[Chibi3D] VRMLoaderPlugin init failed, using raw GLTFLoader fallback:', err);
}

const ASSET_BASE = './assets/models';

export const WORLD_ASSET_MANIFEST = {
  // Anime Heroine Player (.vrm)
  player_vrm: `${ASSET_BASE}/characters/anime_heroine.vrm`,

  // Rigged Humanoid NPCs (.glb)
  npc_woman_adventurer: `${ASSET_BASE}/characters/npc_woman_adventurer.glb`,
  npc_woman_casual: `${ASSET_BASE}/characters/npc_woman_casual.glb`,
  npc_woman_formal: `${ASSET_BASE}/characters/npc_woman_formal.glb`,
  npc_man_suit: `${ASSET_BASE}/characters/npc_man_suit.glb`,
  npc_man_casual: `${ASSET_BASE}/characters/npc_man_casual.glb`,
  npc_man_worker: `${ASSET_BASE}/characters/npc_man_worker.glb`,

  // Animated Roaming Animals (.glb)
  animal_shiba: `${ASSET_BASE}/animals/shiba.glb`,
  animal_deer: `${ASSET_BASE}/animals/deer.glb`,
  animal_fox: `${ASSET_BASE}/animals/fox.glb`,

  // Fairytale Heritage Village & Real-Life Street Architecture (.glb)
  house_1: `${ASSET_BASE}/buildings/house_1.glb`,
  house_2: `${ASSET_BASE}/buildings/house_2.glb`,
  house_3: `${ASSET_BASE}/buildings/house_3.glb`,
  inn_cafe: `${ASSET_BASE}/buildings/inn_cafe.glb`,
  bell_tower: `${ASSET_BASE}/buildings/bell_tower.glb`,
  windmill: `${ASSET_BASE}/buildings/windmill.glb`,
  gazebo: `${ASSET_BASE}/buildings/gazebo.glb`,
  market_1: `${ASSET_BASE}/buildings/market_1.glb`,
  market_2: `${ASSET_BASE}/buildings/market_2.glb`,
  well: `${ASSET_BASE}/buildings/well.glb`,
  cart: `${ASSET_BASE}/buildings/cart.glb`,
  bench: `${ASSET_BASE}/buildings/bench.glb`,
  fence: `${ASSET_BASE}/buildings/fence.glb`,
  shophouse_balcony: `${ASSET_BASE}/buildings/shophouse_balcony.glb`,
  shophouse_columns: `${ASSET_BASE}/buildings/shophouse_columns.glb`,
  bridge_small: `${ASSET_BASE}/buildings/bridge_small.glb`,
  streetlight: `${ASSET_BASE}/buildings/streetlight.glb`,
  traffic_light: `${ASSET_BASE}/buildings/traffic_light.glb`,

  // Sculpted Nature Trees, Blossoms & Rocks (.glb)
  tree_oak_1: `${ASSET_BASE}/nature/tree_oak_1.glb`,
  tree_oak_2: `${ASSET_BASE}/nature/tree_oak_2.glb`,
  tree_birch: `${ASSET_BASE}/nature/tree_birch.glb`,
  tree_willow: `${ASSET_BASE}/nature/tree_willow.glb`,
  tree_pine: `${ASSET_BASE}/nature/tree_pine.glb`,
  tree_palm: `${ASSET_BASE}/nature/tree_palm.glb`,
  flowers: `${ASSET_BASE}/nature/flowers.glb`,
  bush_berries: `${ASSET_BASE}/nature/bush_berries.glb`,
  lilypad: `${ASSET_BASE}/nature/lilypad.glb`,
  rock_moss_1: `${ASSET_BASE}/nature/rock_moss_1.glb`,
  rock_moss_4: `${ASSET_BASE}/nature/rock_moss_4.glb`,
};

const loadedGltfs = new Map();
let loadedVrm = null;
let loadedCount = 0;
const totalAssetCount = Object.keys(WORLD_ASSET_MANIFEST).length;
let preloadPromise = null;

export function isGltfLoaderReady() {
  return gltfLoader instanceof GLTFLoader;
}

export function getLoadedAssetStats() {
  return {
    loadedCount,
    totalAssetCount,
    vrmReady: Boolean(loadedVrm),
    glbModelCount: loadedGltfs.size,
  };
}

export function getCachedVrm() {
  return loadedVrm;
}

export function getCachedGltf(key) {
  return loadedGltfs.get(key) || null;
}

function loadOne(key, url) {
  return new Promise((resolve) => {
    gltfLoader.load(
      url,
      (gltf) => {
        if (key === 'player_vrm' && gltf?.userData?.vrm) {
          loadedVrm = gltf.userData.vrm;
        }
        loadedGltfs.set(key, gltf);
        resolve(gltf);
      },
      undefined,
      (err) => {
        console.warn(`[Chibi3D] Failed to load ${key} (${url}):`, err?.message || err);
        resolve(null);
      }
    );
  });
}

/**
 * Preloads all curated .vrm / .glb models in parallel and reports progress.
 */
export function preloadWorldAssets(onProgress) {
  if (preloadPromise) return preloadPromise;
  const entries = Object.entries(WORLD_ASSET_MANIFEST);
  loadedCount = 0;

  preloadPromise = Promise.all(
    entries.map(([key, url]) =>
      loadOne(key, url).then((res) => {
        loadedCount += 1;
        onProgress?.(loadedCount, totalAssetCount, key);
        return res;
      })
    )
  ).then(() => getLoadedAssetStats());

  return preloadPromise;
}

/**
 * Clones a loaded static .glb asset, normalizes its height to targetHeight (bottom at y=0),
 * enables shadows, and optionally tints leaf materials (e.g. sakura pink cherry blossoms!).
 */
export function spawnStaticGlb(key, {
  x = 0,
  y = 0,
  z = 0,
  rotY = 0,
  targetHeight = null,
  scale = 1,
  castShadow = true,
  receiveShadow = true,
  tintLeavesHex = null,
} = {}) {
  const gltf = loadedGltfs.get(key);
  if (!gltf?.scene) return null;

  const model = gltf.scene.clone(true);
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;
    if (tintLeavesHex && obj.material) {
      const mName = String(obj.material.name || obj.name || '').toLowerCase();
      if (mName.includes('leaf') || mName.includes('leaves') || mName.includes('foliage') || mName.includes('green') || mName.includes('canopy') || mName.includes('birch')) {
        const clonedMat = obj.material.clone();
        clonedMat.color = new THREE.Color(tintLeavesHex);
        obj.material = clonedMat;
      }
    }
  });

  if (targetHeight && targetHeight > 0) {
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.001) {
      const s = targetHeight / size.y;
      model.scale.setScalar(s);
    }
  } else if (scale !== 1) {
    model.scale.setScalar(scale);
  }

  // Ground cleanly at min.y = 0
  model.updateMatrixWorld(true);
  const afterBox = new THREE.Box3().setFromObject(model);
  model.position.set(x, y - afterBox.min.y, z);
  model.rotation.y = rotY;
  return model;
}

const KNOWN_SKINNED_HEIGHTS = {
  npc_woman_adventurer: 1.84,
  npc_woman_casual: 1.84,
  npc_woman_formal: 1.84,
  npc_man_suit: 1.84,
  npc_man_casual: 1.84,
  npc_man_worker: 1.84,
  animal_shiba: 3.10,
  animal_deer: 4.27,
  animal_fox: 2.68,
};

/**
 * Clones a skinned character or animal .glb with an independent skeleton and exact real-world height!
 */
export function spawnSkinnedGlb(key, targetHeight = 1.66) {
  const gltf = loadedGltfs.get(key);
  if (!gltf?.scene) return null;

  const model = cloneSkinned(gltf.scene);
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    obj.frustumCulled = false;
  });

  const knownH = KNOWN_SKINNED_HEIGHTS[key];
  if (knownH && knownH > 0) {
    model.scale.setScalar(targetHeight / knownH);
    model.position.set(0, 0, 0);
  } else {
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.05 && size.y < 100) {
      model.scale.setScalar(targetHeight / size.y);
      model.updateMatrixWorld(true);
      const afterBox = new THREE.Box3().setFromObject(model);
      model.position.y -= afterBox.min.y;
    }
  }

  return { model, animations: gltf.animations || [] };
}

export function attachGltfFallbackOrLoad() {}
