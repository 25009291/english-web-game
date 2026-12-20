import * as THREE from '../vendor/three.module.min.js';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';
import { playSound } from '../services/soundFx.js';
import { applyCharacterCosmetics3D, createCharacter3D, updateCharacterAnimation, upgradePlayerToVrm } from './character3d.js';
import { getLoadedAssetStats, isGltfLoaderReady, preloadWorldAssets } from './gltfRegistry.js';
import { getWalkableHeight, isWaterBlocked } from './landscapeShaders3d.js';
import { getRegionAt, getRegionById, MAP_WAYPOINTS, WORLD_HALF_SIZE } from './singapore3dData.js';
import { buildZone3D } from './zoneBuilder3d.js';

const PLAYER_RADIUS = 0.42;
const WALK_SPEED = 6.6;
const SPRINT_SPEED = 11.8;
const GRAVITY = 24.0;
const JUMP_SPEED = 9.2;
const BLOOM_STRENGTH = 0.24;

const DEFAULT_CAM_DIST = 5.6;
const MIN_CAM_DIST = 3.2;
const MAX_CAM_DIST = 9.8;
const MIN_PITCH = -0.12;
const MAX_PITCH = 0.78;
const SHOULDER_HEIGHT = 1.60;

function normalizeAngle(a) {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function lerpAngle(current, target, alpha) {
  return current + normalizeAngle(target - current) * alpha;
}

export function createWorld3DEngine({
  container,
  initialZone,
  equipped = {},
  getWorldState,
  getSoundEnabled = () => true,
  onNearestChange,
  onInteract,
  onTelemetry,
  onPointerLockChange,
  onAssetProgress,
}) {
  const scene = new THREE.Scene();
  const width = Math.max(container.clientWidth || 800, 320);
  const height = Math.max(container.clientHeight || 500, 360);

  const camera = new THREE.PerspectiveCamera(55, width / height, 0.25, 520);

  // Always-Daytime Anime Sky & Pastel Horizon Depth Fog
  scene.background = new THREE.Color(0xd8efff);
  scene.fog = new THREE.FogExp2(0xd8efff, 0.0021);

  let renderer = null;
  let composer = null;
  let bloomPass = null;
  let bloomEnabled = false;
  let webglAvailable = true;
  let rafId = null;
  let disposed = false;

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Subtle UnrealBloomPass (0.24) for lamps, LED signs & proximity ring
    try {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), BLOOM_STRENGTH, 0.42, 0.88);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      bloomEnabled = true;
    } catch (bloomErr) {
      console.warn('[Chibi3D] Post-processing bloom unavailable, falling back to direct render:', bloomErr);
      composer = null;
      bloomPass = null;
      bloomEnabled = false;
    }
  } catch (err) {
    webglAvailable = false;
    console.warn('[Chibi3D] WebGL unavailable:', err);
  }

  // Luminous Daytime Golden-Hour Lighting (Blue sky + warm ground + golden sunlight)
  const hemiLight = new THREE.HemisphereLight(0xc8ecff, 0xf2dfc6, 1.12);
  const dirLight = new THREE.DirectionalLight(0xfff1cf, 1.52);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 140;
  dirLight.shadow.camera.left = -42;
  dirLight.shadow.camera.right = 42;
  dirLight.shadow.camera.top = 42;
  dirLight.shadow.camera.bottom = -42;
  dirLight.shadow.bias = -0.0005;
  scene.add(hemiLight, dirLight, dirLight.target);

  let activeZone = initialZone;
  let zoneBuilt = null;
  let activeWaypoint = null;

  // Player Real-Scale (~1.68m) Anime Character
  const player = createCharacter3D({ equipped, isNpc: false });
  scene.add(player);

  // Camera state
  let cameraYaw = 0;
  let cameraPitch = 0.21;
  let cameraDist = DEFAULT_CAM_DIST;
  const currentCamPos = new THREE.Vector3(0, 3, 88);
  const currentLookAt = new THREE.Vector3(0, 1.5, 80);

  // Physics & interaction state
  let velY = 0;
  let isGrounded = true;
  let maxJumpHeight = 0;
  let celebrateUntil = 0;
  let isInputLocked = false;
  let dialogueFocusObj = null;
  let nearestObj = null;
  let elapsedTime = 0;
  let isGliding = false;
  let mobileJumpHeld = false;
  let assetsLoaded = false;
  let assetsReadyPromise = null;
  let lastFrameTs = performance.now();
  let lastTelemetryTs = 0;
  let labelCb = null;

  // Input state (physical e.code — immune to Vietnamese Telex IME!)
  const keys = new Set();
  const joyVec = { x: 0, y: 0 };
  let mobileSprint = false;
  let isPointerLocked = false;
  let activeDragPointerId = null;
  let lastDragPos = null;
  let ignoreClicksUntil = 0;

  const MOVE_CODES = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  ]);

  function resetAllInputs() {
    keys.clear();
    joyVec.x = 0;
    joyVec.y = 0;
    mobileSprint = false;
    activeDragPointerId = null;
    lastDragPos = null;
  }

  function isBlocked(x, z, worldState) {
    const b = activeZone.bounds;
    if (x < b.minX + PLAYER_RADIUS || x > b.maxX - PLAYER_RADIUS || z < b.minZ + PLAYER_RADIUS || z > b.maxZ - PLAYER_RADIUS) {
      return true;
    }
    if (isWaterBlocked(x, z)) return true;
    const done = new Set(worldState?.completedObjectives || []);
    for (const col of activeZone.colliders || []) {
      if (col.unlockedBy && done.has(col.unlockedBy)) continue;
      if (
        x + PLAYER_RADIUS > col.minX &&
        x - PLAYER_RADIUS < col.maxX &&
        z + PLAYER_RADIUS > col.minZ &&
        z - PLAYER_RADIUS < col.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  function tryMovePlayer(dx, dz, worldState) {
    const nx = player.position.x + dx;
    const nz = player.position.z + dz;
    if (!isBlocked(nx, nz, worldState)) {
      player.position.x = nx;
      player.position.z = nz;
      return;
    }
    if (!isBlocked(nx, player.position.z, worldState)) {
      player.position.x = nx;
    } else if (!isBlocked(player.position.x, nz, worldState)) {
      player.position.z = nz;
    }
  }

  function triggerJump() {
    if (isInputLocked || !isGrounded) return;
    velY = JUMP_SPEED;
    isGrounded = false;
    playSound('jump', getSoundEnabled());
  }

  function setWaypoint(wpOrId) {
    if (!wpOrId) {
      activeWaypoint = null;
      return;
    }
    if (typeof wpOrId === 'string') {
      activeWaypoint = MAP_WAYPOINTS[wpOrId] || null;
    } else if (typeof wpOrId.x === 'number' && typeof wpOrId.z === 'number') {
      activeWaypoint = wpOrId;
    }
  }

  function clearWaypoint() {
    activeWaypoint = null;
  }

  function updateShadowFollow(instant = false) {
    const tx = player.position.x;
    const tz = player.position.z;
    const sunOffsetX = 36;
    const sunOffsetY = 58;
    const sunOffsetZ = 42;
    if (instant) {
      dirLight.target.position.set(tx, 0, tz);
      dirLight.position.set(tx + sunOffsetX, sunOffsetY, tz + sunOffsetZ);
    } else {
      dirLight.target.position.x += (tx - dirLight.target.position.x) * 0.1;
      dirLight.target.position.z += (tz - dirLight.target.position.z) * 0.1;
      dirLight.position.set(
        dirLight.target.position.x + sunOffsetX,
        sunOffsetY,
        dirLight.target.position.z + sunOffsetZ
      );
    }
    dirLight.target.updateMatrixWorld();
  }

  function updateCamera(dt) {
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();

    if (isInputLocked && dialogueFocusObj) {
      const mg = zoneBuilt?.interactableMeshes?.get(dialogueFocusObj.id);
      const ox = mg ? mg.position.x : dialogueFocusObj.x;
      const oz = mg ? mg.position.z : dialogueFocusObj.z;
      const px = player.position.x;
      const pz = player.position.z;
      const dx = ox - px;
      const dz = oz - pz;
      const dist = Math.max(0.6, Math.hypot(dx, dz));
      const nx = dx / dist;
      const nz = dz / dist;
      const rx = -nz;
      const rz = nx;
      targetPos.set(px - nx * 3.6 + rx * 1.45, player.position.y + 2.25, pz - nz * 3.6 + rz * 1.45);
      targetLook.set((px + ox) * 0.5, 0.92, (pz + oz) * 0.5);
    } else {
      const fx = -Math.sin(cameraYaw);
      const fz = -Math.cos(cameraYaw);
      const rx = Math.cos(cameraYaw);
      const rz = -Math.sin(cameraYaw);
      const hDist = cameraDist * Math.cos(cameraPitch);
      const vOff = cameraDist * Math.sin(cameraPitch);
      const shoulderOffset = 0.28;

      const clampLim = 132;
      const desiredX = Math.max(-clampLim, Math.min(clampLim, player.position.x - fx * hDist + rx * shoulderOffset));
      const desiredZ = Math.max(-clampLim, Math.min(clampLim, player.position.z - fz * hDist + rz * shoulderOffset));
      const desiredY = Math.max(0.75, player.position.y + SHOULDER_HEIGHT + vOff);

      targetPos.set(desiredX, desiredY, desiredZ);
      targetLook.set(
        player.position.x + fx * 2.2 + rx * (shoulderOffset * 0.5),
        player.position.y + 1.46,
        player.position.z + fz * 2.2 + rz * (shoulderOffset * 0.5)
      );
    }

    const smooth = dt >= 0.99 ? 1.0 : Math.min(1, dt * 10.5);
    currentCamPos.lerp(targetPos, smooth);
    currentLookAt.lerp(targetLook, smooth);
    camera.position.copy(currentCamPos);
    camera.lookAt(currentLookAt);
  }

  function loadZone(zone, spawnOverride = null) {
    activeZone = zone;
    if (zoneBuilt) {
      scene.remove(zoneBuilt.group);
      zoneBuilt.dispose();
      zoneBuilt = null;
    }
    zoneBuilt = buildZone3D(zone, getWorldState?.());
    scene.add(zoneBuilt.group);

    const sp = spawnOverride || zone.spawn || { x: 0, z: 82, rotY: Math.PI };
    player.position.set(sp.x, getWalkableHeight(sp.x, sp.z), sp.z);
    player.rotation.y = sp.rotY ?? Math.PI;
    velY = 0;
    isGrounded = true;
    cameraYaw = normalizeAngle((sp.rotY ?? Math.PI) - Math.PI);
    cameraPitch = 0.21;
    cameraDist = DEFAULT_CAM_DIST;
    resetAllInputs();
    updateShadowFollow(true);
    updateCamera(1.0);
  }

  function teleportPlayer(x, z, rotY = Math.PI) {
    player.position.set(x, getWalkableHeight(x, z), z);
    player.rotation.y = rotY;
    velY = 0;
    isGrounded = true;
    cameraYaw = normalizeAngle(rotY - Math.PI);
    cameraPitch = 0.21;
    resetAllInputs();
    updateShadowFollow(true);
    updateCamera(1.0);
  }

  function switchToRegion(regionId) {
    const r = getRegionById(regionId);
    if (!r) return;
    teleportPlayer(r.teleport.x, r.teleport.z, r.teleport.rotY);
    playSound('click', getSoundEnabled());
  }

  function getLiveObjPos(obj) {
    const mg = zoneBuilt?.interactableMeshes?.get(obj.id);
    if (mg) return { x: mg.position.x, y: mg.position.y, z: mg.position.z };
    return { x: obj.x, y: getWalkableHeight(obj.x, obj.z), z: obj.z };
  }

  function findNearestInteractable() {
    let best = null;
    let bestDist = Infinity;
    for (const obj of activeZone.interactables || []) {
      const live = getLiveObjPos(obj);
      const tx = obj.standX ?? live.x;
      const tz = obj.standZ ?? live.z;
      const d = Math.min(
        Math.hypot(player.position.x - live.x, player.position.z - live.z),
        Math.hypot(player.position.x - tx, player.position.z - tz)
      );
      const r = obj.kind === 'npc' ? (obj.radius ?? 2.5) : (obj.radius ?? 3.0);
      if (d <= r && d < bestDist) {
        best = obj;
        bestDist = d;
      }
    }
    return best;
  }

  function triggerNearestInteract() {
    const obj = findNearestInteractable();
    if (obj && typeof onInteract === 'function') {
      onInteract(obj);
      return true;
    }
    return false;
  }

  function interactById(id) {
    const obj = (activeZone.interactables || []).find((o) => o.id === id);
    if (!obj) return false;
    onInteract?.(obj);
    return true;
  }

  // Roaming NPC patrol & natural head-tracking
  function updateNpcs(dt) {
    if (!zoneBuilt) return;

    for (const entry of zoneBuilt.allNpcEntries || []) {
      const g = entry.group;
      const npc = entry.npc;
      const distToPlayer = Math.hypot(player.position.x - g.position.x, player.position.z - g.position.z);
      const isFocused = dialogueFocusObj?.id === entry.id;
      const shouldPause = isFocused || distToPlayer < 3.2;

      let animState = 'idle';
      if (entry.waypoints && !shouldPause) {
        const target = entry.waypoints[entry.wpIndex];
        const dx = target.x - g.position.x;
        const dz = target.z - g.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.35) {
          entry.wpIndex = (entry.wpIndex + 1) % entry.waypoints.length;
        } else {
          const speed = 1.6;
          g.position.x += (dx / dist) * speed * dt;
          g.position.z += (dz / dist) * speed * dt;
          g.position.y = getWalkableHeight(g.position.x, g.position.z);
          npc.rotation.y = lerpAngle(npc.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 8));
          animState = 'walk';
        }
      } else {
        g.position.y = getWalkableHeight(g.position.x, g.position.z);
      }

      // Head-tracking toward player when within 4.5m
      let lookYawOffset = 0;
      if (distToPlayer < 4.5) {
        const angToPlayer = Math.atan2(player.position.x - g.position.x, player.position.z - g.position.z);
        lookYawOffset = normalizeAngle(angToPlayer - npc.rotation.y);
      }

      updateCharacterAnimation(npc, dt, animState, elapsedTime + g.position.x * 0.11, 0, lookYawOffset);
    }
  }

  // Pointer Lock
  function togglePointerLock() {
    const canvas = renderer?.domElement;
    if (!canvas) return;
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    else canvas.requestPointerLock?.();
  }
  const onLockChange = () => {
    isPointerLocked = Boolean(renderer && document.pointerLockElement === renderer.domElement);
    onPointerLockChange?.(isPointerLocked);
  };
  document.addEventListener('pointerlockchange', onLockChange);

  const isTypingElement = (el) => {
    if (!el) return false;
    return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable;
  };

  const onKeyDown = (e) => {
    if (isTypingElement(document.activeElement)) return;
    if (e.code === 'Escape' && isPointerLocked) {
      document.exitPointerLock?.();
      return;
    }
    if (isInputLocked) return;
    if (MOVE_CODES.has(e.code) || e.code === 'Space') e.preventDefault();
    keys.add(e.code);
    if (e.code === 'Space') triggerJump();
    else if (e.code === 'KeyF' || e.code === 'KeyE') {
      e.preventDefault();
      triggerNearestInteract();
    }
  };
  const onKeyUp = (e) => { keys.delete(e.code); };
  const onWindowBlur = () => resetAllInputs();
  const onVisibilityChange = () => { if (document.hidden) resetAllInputs(); };
  const onContextMenu = () => resetAllInputs();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('contextmenu', onContextMenu);

  const onPointerDown = (e) => {
    if (isInputLocked || !renderer || e.target !== renderer.domElement) return;
    if (performance.now() < ignoreClicksUntil) return;
    activeDragPointerId = e.pointerId;
    lastDragPos = { x: e.clientX, y: e.clientY };
    renderer.domElement.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (isInputLocked || !renderer) return;
    if (isPointerLocked) {
      cameraYaw = normalizeAngle(cameraYaw - (e.movementX || 0) * 0.0038);
      cameraPitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, cameraPitch + (e.movementY || 0) * 0.003));
      return;
    }
    if (activeDragPointerId === null || e.pointerId !== activeDragPointerId || !lastDragPos) return;
    cameraYaw = normalizeAngle(cameraYaw - (e.clientX - lastDragPos.x) * 0.0055);
    cameraPitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, cameraPitch + (e.clientY - lastDragPos.y) * 0.0042));
    lastDragPos = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e) => {
    if (e.pointerId === activeDragPointerId) {
      activeDragPointerId = null;
      lastDragPos = null;
    }
  };
  const onWheel = (e) => {
    if (isInputLocked) return;
    e.preventDefault();
    cameraDist = Math.max(MIN_CAM_DIST, Math.min(MAX_CAM_DIST, cameraDist + e.deltaY * 0.0048));
  };

  if (renderer) {
    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('lostpointercapture', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
  }

  const onResize = () => {
    if (!renderer || disposed) return;
    const w = Math.max(container.clientWidth || window.innerWidth, 320);
    const h = Math.max(container.clientHeight || 500, 320);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer?.setSize(w, h);
    bloomPass?.setSize(w, h);
  };
  window.addEventListener('resize', onResize);
  const resizeObs = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
  resizeObs?.observe(container);

  const projVec = new THREE.Vector3();
  function updateLabels(worldState) {
    if (!labelCb || !renderer) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const done = new Set(worldState?.completedObjectives || []);
    const candidates = [];

    for (const obj of activeZone.interactables || []) {
      const live = getLiveObjPos(obj);
      const dist = Math.hypot(player.position.x - live.x, player.position.z - live.z);
      const showQuest = Boolean(obj.highlightWhenObjectiveMissing && !done.has(obj.highlightWhenObjectiveMissing));
      if (dist > (showQuest ? 48 : 26)) continue;
      const labelOffsetY = obj.isAnimal
        ? (obj.animalKey === 'animal_deer' ? 2.15 : 1.18)
        : (obj.kind === 'npc' ? 2.38 : 2.0);
      projVec.set(live.x, (live.y || 0) + labelOffsetY, live.z);
      projVec.project(camera);
      if (projVec.z > 1 || projVec.z < -1) continue;
      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h;
      if (sx < 24 || sx > w - 24 || sy < 72 || sy > h - 62) continue;

      candidates.push({
        id: obj.id,
        obj,
        label: obj.shortLabel || obj.label,
        x: sx,
        y: sy,
        dist,
        isNear: nearestObj?.id === obj.id,
        showQuest,
        visible: true,
      });
    }

    candidates.sort((a, b) => {
      if (a.isNear !== b.isNear) return a.isNear ? -1 : 1;
      if (a.showQuest !== b.showQuest) return a.showQuest ? -1 : 1;
      return a.dist - b.dist;
    });

    const placed = [];
    for (const c of candidates) {
      const estW = Math.max(88, (c.label?.length || 6) * 7.2 + 26);
      const estH = 30;
      const rC = { l: c.x - estW / 2, r: c.x + estW / 2, t: c.y - estH, b: c.y };
      const collides = placed.some((p) => !(rC.r + 6 < p.l || rC.l - 6 > p.r || rC.b + 4 < p.t || rC.t - 4 > p.b));
      if (collides && !c.isNear) c.visible = false;
      else placed.push(rC);
    }
    labelCb(candidates);
  }

  function tick(now) {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);

    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTs) / 1000));
    lastFrameTs = now;
    elapsedTime += dt;

    const worldState = getWorldState?.();

    let inputRight = 0;
    let inputFwd = 0;
    if (!isInputLocked) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) inputFwd += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) inputFwd -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) inputRight += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) inputRight -= 1;
      inputRight += joyVec.x;
      inputFwd -= joyVec.y;
    }

    const inputMag = Math.hypot(inputRight, inputFwd);
    const isMoving = inputMag > 0.08;
    const isSprinting = isMoving && (keys.has('ShiftLeft') || keys.has('ShiftRight') || mobileSprint);

    if (isMoving) {
      const clampedMag = Math.min(1, inputMag);
      const nr = inputRight / inputMag;
      const nf = inputFwd / inputMag;
      const fx = -Math.sin(cameraYaw);
      const fz = -Math.cos(cameraYaw);
      const rx = Math.cos(cameraYaw);
      const rz = -Math.sin(cameraYaw);
      const moveX = fx * nf + rx * nr;
      const moveZ = fz * nf + rz * nr;
      const speed = (isGliding ? 8.4 : isSprinting ? SPRINT_SPEED : WALK_SPEED) * clampedMag;
      tryMovePlayer(moveX * speed * dt, moveZ * speed * dt, worldState);
      player.rotation.y = lerpAngle(player.rotation.y, Math.atan2(moveX, moveZ), Math.min(1, dt * 13));
    }

    const groundY = getWalkableHeight(player.position.x, player.position.z);
    if (!isGrounded || velY > 0 || player.position.y > groundY + 0.08) {
      player.position.y += velY * dt;
      velY -= GRAVITY * dt;
      const holdGlide = keys.has('Space') || mobileJumpHeld;
      if (velY < 0 && holdGlide && player.position.y > groundY + 0.25) {
        isGliding = true;
        velY = Math.max(velY, -2.1);
      } else {
        isGliding = false;
      }
      if (player.position.y - groundY > maxJumpHeight) maxJumpHeight = player.position.y - groundY;
      if (player.position.y <= groundY) {
        player.position.y = groundY;
        velY = 0;
        isGrounded = true;
        isGliding = false;
      }
    } else {
      player.position.y = groundY;
      isGliding = false;
    }

    // Auto-clear pinned waypoint on arrival
    if (activeWaypoint) {
      const wd = Math.hypot(player.position.x - activeWaypoint.x, player.position.z - activeWaypoint.z);
      if (wd < 5.5) activeWaypoint = null;
    }

    let animState = 'idle';
    if (elapsedTime < celebrateUntil) animState = 'celebrate';
    else if (isGliding) animState = 'glide';
    else if (!isGrounded) animState = 'jump';
    else if (isSprinting) animState = 'sprint';
    else if (isMoving) animState = 'walk';
    updateCharacterAnimation(player, dt, animState, elapsedTime, velY, 0);

    updateNpcs(dt);

    const nextNear = isInputLocked ? null : findNearestInteractable();
    if (nextNear?.id !== nearestObj?.id) {
      nearestObj = nextNear;
      onNearestChange?.(nearestObj);
    }

    zoneBuilt?.update(dt, elapsedTime, worldState, nearestObj, activeWaypoint, player.position);
    updateShadowFollow(false);
    updateCamera(dt);
    updateLabels(worldState);

    if (onTelemetry && now - lastTelemetryTs > 66) {
      lastTelemetryTs = now;
      const done = new Set(worldState?.completedObjectives || []);
      onTelemetry({
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        rotY: player.rotation.y,
        cameraYaw,
        region: getRegionAt(player.position.x, player.position.z),
        isSprinting,
        isAirborne: !isGrounded,
        isPointerLocked,
        waypoint: activeWaypoint,
        pois: (activeZone.interactables || []).map((o) => {
          const live = getLiveObjPos(o);
          return {
            id: o.id,
            x: live.x,
            z: live.z,
            kind: o.kind,
            roleGroup: o.roleGroup || null,
            hasQuest: Boolean(o.highlightWhenObjectiveMissing && !done.has(o.highlightWhenObjectiveMissing)),
          };
        }),
      });
    }

    if (composer) composer.render();
    else if (renderer) renderer.render(scene, camera);
  }

  loadZone(initialZone);
  assetsReadyPromise = preloadWorldAssets((doneCount, totalCount) => {
    onAssetProgress?.(doneCount, totalCount);
  }).then((stats) => {
    if (!disposed) {
      upgradePlayerToVrm(player);
      zoneBuilt?.populateRealGlbWorld?.();
      assetsLoaded = true;
      onAssetProgress?.(stats.totalAssetCount, stats.totalAssetCount);
    }
    return stats;
  });
  rafId = requestAnimationFrame(tick);

  window.__chibi3d = {
    getDebugState() {
      const reg = getRegionAt(player.position.x, player.position.z);
      return {
        zoneId: activeZone.id,
        regionId: reg.id,
        regionName: reg.nameVi,
        playerX: Number(player.position.x.toFixed(3)),
        playerY: Number(player.position.y.toFixed(3)),
        playerZ: Number(player.position.z.toFixed(3)),
        playerRotY: Number(player.rotation.y.toFixed(3)),
        cameraYaw: Number(cameraYaw.toFixed(3)),
        cameraPitch: Number(cameraPitch.toFixed(3)),
        cameraDist: Number(cameraDist.toFixed(3)),
        maxJumpHeight: Number(maxJumpHeight.toFixed(3)),
        isGrounded,
        isInputLocked,
        nearestId: nearestObj?.id || null,
        webglAvailable,
        hasGltfLoader: isGltfLoaderReady(),
        assetsLoaded,
        vrmReady: Boolean(player.userData?.isVrmActive),
        glbModelCount: getLoadedAssetStats().glbModelCount,
        grassBladeCount: zoneBuilt?.grassBladeCount || 0,
        terrainReady: true,
        isGliding,
        bloomEnabled,
        bloomStrength: bloomPass ? BLOOM_STRENGTH : 0,
        worldSize: WORLD_HALF_SIZE * 2,
        npcCount: zoneBuilt?.npcCount || 0,
        hasWaypoint: Boolean(activeWaypoint),
        waypointLabel: activeWaypoint?.labelVi || null,
        theme: 'daylight',
        autoSpeakCount: window.__chibiAutoSpeakCount || 0,
      };
    },
    getNpcDebugPosition(id) {
      const entry = (zoneBuilt?.allNpcEntries || []).find((e) => e.id === id);
      if (!entry) return null;
      return {
        x: Number(entry.group.position.x.toFixed(3)),
        z: Number(entry.group.position.z.toFixed(3)),
        headYaw: Number(entry.npc.userData.headPivot.rotation.y.toFixed(3)),
      };
    },
    rotateCamera(dYaw, dPitch = 0) {
      cameraYaw = normalizeAngle(cameraYaw + dYaw);
      cameraPitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, cameraPitch + dPitch));
      updateCamera(1.0);
    },
    setCameraAngles(yaw, pitch, dist) {
      if (typeof yaw === 'number') cameraYaw = normalizeAngle(yaw);
      if (typeof pitch === 'number') cameraPitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitch));
      if (typeof dist === 'number') cameraDist = Math.max(MIN_CAM_DIST, Math.min(MAX_CAM_DIST, dist));
      updateCamera(1.0);
    },
    teleportPlayer,
    switchToRegion,
    interactById,
    setWaypoint,
    clearWaypoint,
    triggerJump,
    whenAssetsReady() {
      return assetsReadyPromise || Promise.resolve(getLoadedAssetStats());
    },
    setMobileJumpHeld(flag) { mobileJumpHeld = Boolean(flag); },
    setSprint(flag) { mobileSprint = Boolean(flag); },
    setTheme() {}, // Always-daytime anime sky!
  };

  return {
    loadZone,
    teleportPlayer,
    switchToRegion,
    setWaypoint,
    clearWaypoint,
    setTheme() {},
    updateEquipped(nextEquipped) {
      applyCharacterCosmetics3D(player, nextEquipped);
    },
    setJoystick(x, y) {
      joyVec.x = Math.max(-1, Math.min(1, x));
      joyVec.y = Math.max(-1, Math.min(1, y));
    },
    setMobileSprint(flag) { mobileSprint = Boolean(flag); },
    triggerJump,
    togglePointerLock,
    triggerNearestInteract,
    celebrate(durationSec = 1.8) { celebrateUntil = elapsedTime + durationSec; },
    setInputLocked(locked, focusObj = null) {
      isInputLocked = Boolean(locked);
      dialogueFocusObj = locked ? focusObj : null;
      if (locked) {
        resetAllInputs();
        if (document.pointerLockElement === renderer?.domElement) document.exitPointerLock?.();
      } else {
        ignoreClicksUntil = performance.now() + 260;
      }
    },
    setLabelCallback(cb) { labelCb = cb; },
    dispose() {
      disposed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('pointerlockchange', onLockChange);
      resizeObs?.disconnect();
      composer?.dispose?.();
      if (renderer) {
        const dom = renderer.domElement;
        dom.removeEventListener('pointerdown', onPointerDown);
        dom.removeEventListener('pointermove', onPointerMove);
        dom.removeEventListener('pointerup', onPointerUp);
        dom.removeEventListener('pointercancel', onPointerUp);
        dom.removeEventListener('lostpointercapture', onPointerUp);
        dom.removeEventListener('wheel', onWheel);
        renderer.dispose();
        dom.remove();
      }
      zoneBuilt?.dispose();
      delete window.__chibi3d;
    },
  };
}
