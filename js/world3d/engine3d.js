import * as THREE from '../vendor/three.module.min.js';
import { playSound } from '../services/soundFx.js';
import { applyCharacterCosmetics3D, createCharacter3D, updateCharacterAnimation } from './character3d.js';
import { getRegionAt, getRegionById } from './singapore3dData.js';
import { buildZone3D } from './zoneBuilder3d.js';

const PLAYER_RADIUS = 0.42;
const WALK_SPEED = 6.2;
const SPRINT_SPEED = 10.8;
const GRAVITY = 24.0;
const JUMP_SPEED = 9.2;

const DEFAULT_CAM_DIST = 5.4;
const MIN_CAM_DIST = 3.2;
const MAX_CAM_DIST = 9.2;
const MIN_PITCH = -0.14;
const MAX_PITCH = 0.78;
const SHOULDER_HEIGHT = 1.62;

function normalizeAngle(a) {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function lerpAngle(current, target, alpha) {
  const diff = normalizeAngle(target - current);
  return current + diff * alpha;
}

export function createWorld3DEngine({
  container,
  initialZone,
  equipped = {},
  theme = 'light',
  getWorldState,
  getSoundEnabled = () => true,
  onNearestChange,
  onInteract,
  onTelemetry,
  onPointerLockChange,
}) {
  const scene = new THREE.Scene();
  const width = Math.max(container.clientWidth || 800, 320);
  const height = Math.max(container.clientHeight || 500, 360);

  const camera = new THREE.PerspectiveCamera(55, width / height, 0.25, 240);

  let renderer = null;
  let webglAvailable = true;
  let rafId = null;
  let disposed = false;

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);
  } catch (err) {
    webglAvailable = false;
    console.warn('[Chibi3D] WebGL unavailable:', err);
  }

  // Atmospheric Lighting (Genshin golden-hour / Bioluminescent night)
  const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x86efac, 1.05);
  const dirLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 90;
  dirLight.shadow.camera.left = -28;
  dirLight.shadow.camera.right = 28;
  dirLight.shadow.camera.top = 28;
  dirLight.shadow.camera.bottom = -28;
  dirLight.shadow.bias = -0.0005;
  scene.add(hemiLight, dirLight, dirLight.target);

  // Subtle Vortex central accent point light (glows vividly in Night mode)
  const vortexLight = new THREE.PointLight(0x38bdf8, 1.2, 28, 1.4);
  vortexLight.position.set(0, 5.2, 0);
  scene.add(vortexLight);

  let currentDark = theme === 'dark';
  let activeZone = initialZone;
  let zoneBuilt = null;

  function applySceneLighting(isDark) {
    scene.background = new THREE.Color(isDark ? 0x091122 : 0xbae6fd);
    scene.fog = new THREE.FogExp2(isDark ? 0x0d1b33 : 0xdbf0ff, isDark ? 0.0095 : 0.0052);
    hemiLight.color.setHex(isDark ? 0x93c5fd : 0xe0f2fe);
    hemiLight.groundColor.setHex(isDark ? 0x0f172a : 0x9ca3af);
    hemiLight.intensity = isDark ? 0.68 : 1.08;
    dirLight.color.setHex(isDark ? 0xc7d2fe : 0xfff7ed);
    dirLight.intensity = isDark ? 0.72 : 1.42;
    vortexLight.intensity = isDark ? 3.2 : 1.0;
    zoneBuilt?.applyTheme?.(isDark);
  }

  function setTheme(nextTheme) {
    const isDark = nextTheme === 'dark';
    if (isDark === currentDark && zoneBuilt) return;
    currentDark = isDark;
    applySceneLighting(isDark);
  }

  // Player Genshin-stylized 3D Traveler
  const player = createCharacter3D({ equipped, isNpc: false });
  scene.add(player);

  // Camera state
  let cameraYaw = 0;         // 0 faces North (-Z)
  let cameraPitch = 0.22;    // slightly elevated behind shoulder
  let cameraDist = DEFAULT_CAM_DIST;
  let currentCamPos = new THREE.Vector3(0, 3, 44);
  let currentLookAt = new THREE.Vector3(0, 1.6, 36);

  // Physics & animation state
  let velY = 0;
  let isGrounded = true;
  let maxJumpHeight = 0;
  let celebrateUntil = 0;
  let isInputLocked = false;
  let dialogueFocusObj = null;
  let nearestObj = null;
  let elapsedTime = 0;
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
  let pointerDownClient = null;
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
    pointerDownClient = null;
  }

  function isBlocked(x, z, worldState) {
    const b = activeZone.bounds;
    if (x < b.minX + PLAYER_RADIUS || x > b.maxX - PLAYER_RADIUS || z < b.minZ + PLAYER_RADIUS || z > b.maxZ - PLAYER_RADIUS) {
      return true;
    }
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

  function loadZone(zone, spawnOverride = null) {
    activeZone = zone;
    if (zoneBuilt) {
      scene.remove(zoneBuilt.group);
      zoneBuilt.dispose();
      zoneBuilt = null;
    }
    zoneBuilt = buildZone3D(zone, getWorldState?.(), currentDark);
    scene.add(zoneBuilt.group);
    applySceneLighting(currentDark);

    const sp = spawnOverride || zone.spawn || { x: 0, z: 38, rotY: Math.PI };
    player.position.set(sp.x, 0, sp.z);
    player.rotation.y = sp.rotY ?? Math.PI;
    velY = 0;
    isGrounded = true;
    cameraYaw = normalizeAngle((sp.rotY ?? Math.PI) - Math.PI);
    cameraPitch = 0.22;
    cameraDist = DEFAULT_CAM_DIST;
    resetAllInputs();
    updateShadowFollow(true);
    updateCamera(1.0);
  }

  function teleportPlayer(x, z, rotY = Math.PI) {
    player.position.set(x, 0, z);
    player.rotation.y = rotY;
    velY = 0;
    isGrounded = true;
    cameraYaw = normalizeAngle(rotY - Math.PI);
    cameraPitch = 0.22;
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

  function updateShadowFollow(instant = false) {
    const tx = player.position.x;
    const tz = player.position.z;
    const sunOffset = new THREE.Vector3(24, 38, 22);
    if (instant) {
      dirLight.target.position.set(tx, 0, tz);
      dirLight.position.set(tx + sunOffset.x, sunOffset.y, tz + sunOffset.z);
    } else {
      dirLight.target.position.x += (tx - dirLight.target.position.x) * 0.1;
      dirLight.target.position.z += (tz - dirLight.target.position.z) * 0.1;
      dirLight.position.set(
        dirLight.target.position.x + sunOffset.x,
        sunOffset.y,
        dirLight.target.position.z + sunOffset.z
      );
    }
    dirLight.target.updateMatrixWorld();
  }

  function updateCamera(dt) {
    let targetPos = new THREE.Vector3();
    let targetLook = new THREE.Vector3();

    if (isInputLocked && dialogueFocusObj) {
      // Warm over-the-shoulder dialogue framing showing traveler + NPC/prop
      const px = player.position.x;
      const pz = player.position.z;
      const ox = dialogueFocusObj.x;
      const oz = dialogueFocusObj.z;
      const midX = (px + ox) * 0.5;
      const midZ = (pz + oz) * 0.5;
      const dx = ox - px;
      const dz = oz - pz;
      const dist = Math.max(0.5, Math.hypot(dx, dz));
      const nx = dx / dist;
      const nz = dz / dist;
      // Right-hand side perpendicular for Genshin shoulder angle
      const rx = -nz;
      const rz = nx;
      targetPos.set(px - nx * 3.8 + rx * 1.55, player.position.y + 2.35, pz - nz * 3.8 + rz * 1.55);
      targetLook.set(midX, 0.88, midZ);
    } else {
      const fx = -Math.sin(cameraYaw);
      const fz = -Math.cos(cameraYaw);
      const rx = Math.cos(cameraYaw);
      const rz = -Math.sin(cameraYaw);

      const hDist = cameraDist * Math.cos(cameraPitch);
      const vOff = cameraDist * Math.sin(cameraPitch);
      const shoulderOffset = 0.28; // subtle Free Fire / Genshin over-the-right-shoulder offset

      let desiredX = player.position.x - fx * hDist + rx * shoulderOffset;
      let desiredZ = player.position.z - fz * hDist + rz * shoulderOffset;
      let desiredY = Math.max(0.65, player.position.y + SHOULDER_HEIGHT + vOff);

      // Soft pull-in near outer world fence
      const maxWall = 46.0;
      desiredX = Math.max(-maxWall, Math.min(maxWall, desiredX));
      desiredZ = Math.max(-maxWall, Math.min(maxWall, desiredZ));

      targetPos.set(desiredX, desiredY, desiredZ);
      targetLook.set(
        player.position.x + fx * 2.2 + rx * (shoulderOffset * 0.5),
        player.position.y + 1.48,
        player.position.z + fz * 2.2 + rz * (shoulderOffset * 0.5)
      );
    }

    const smooth = dt >= 0.99 ? 1.0 : Math.min(1, dt * 10.5);
    currentCamPos.lerp(targetPos, smooth);
    currentLookAt.lerp(targetLook, smooth);
    camera.position.copy(currentCamPos);
    camera.lookAt(currentLookAt);
  }

  function findNearestInteractable() {
    let best = null;
    let bestDist = Infinity;
    for (const obj of activeZone.interactables || []) {
      const tx = obj.standX ?? obj.x;
      const tz = obj.standZ ?? obj.z;
      const d = Math.min(
        Math.hypot(player.position.x - obj.x, player.position.z - obj.z),
        Math.hypot(player.position.x - tx, player.position.z - tz)
      );
      const r = obj.radius ?? 3.8;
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

  // === Pointer Lock Support ===
  function togglePointerLock() {
    const canvas = renderer?.domElement;
    if (!canvas) return;
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock?.();
    } else {
      canvas.requestPointerLock?.();
    }
  }

  const onLockChange = () => {
    isPointerLocked = Boolean(renderer && document.pointerLockElement === renderer.domElement);
    onPointerLockChange?.(isPointerLocked);
  };
  document.addEventListener('pointerlockchange', onLockChange);

  // === Keyboard Events (Physical e.code for Telex IME Safety) ===
  const isTypingElement = (el) => {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  };

  const onKeyDown = (e) => {
    if (isTypingElement(document.activeElement)) return;
    if (e.code === 'Escape' && isPointerLocked) {
      document.exitPointerLock?.();
      return;
    }
    if (isInputLocked) return;

    if (MOVE_CODES.has(e.code) || e.code === 'Space') {
      e.preventDefault();
    }
    keys.add(e.code);

    if (e.code === 'Space') {
      triggerJump();
    } else if (e.code === 'KeyF' || e.code === 'KeyE') {
      e.preventDefault();
      triggerNearestInteract();
    }
  };

  const onKeyUp = (e) => {
    keys.delete(e.code);
  };

  const onWindowBlur = () => resetAllInputs();
  const onVisibilityChange = () => {
    if (document.hidden) resetAllInputs();
  };
  const onContextMenu = () => resetAllInputs();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('contextmenu', onContextMenu);

  // === Mouse Drag / Pointer Lock Look & Zoom ===
  const onPointerDown = (e) => {
    if (isInputLocked || !renderer) return;
    if (e.target !== renderer.domElement) return;
    if (performance.now() < ignoreClicksUntil) return;
    activeDragPointerId = e.pointerId;
    lastDragPos = { x: e.clientX, y: e.clientY };
    pointerDownClient = { x: e.clientX, y: e.clientY };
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
    const dx = e.clientX - lastDragPos.x;
    const dy = e.clientY - lastDragPos.y;
    lastDragPos = { x: e.clientX, y: e.clientY };
    cameraYaw = normalizeAngle(cameraYaw - dx * 0.0055);
    cameraPitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, cameraPitch + dy * 0.0042));
  };

  const onPointerUp = (e) => {
    if (e.pointerId === activeDragPointerId) {
      activeDragPointerId = null;
      lastDragPos = null;
      pointerDownClient = null;
    }
  };

  const onWheel = (e) => {
    if (isInputLocked) return;
    e.preventDefault();
    cameraDist = Math.max(MIN_CAM_DIST, Math.min(MAX_CAM_DIST, cameraDist + e.deltaY * 0.0045));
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

  // Resize observer
  const onResize = () => {
    if (!renderer || disposed) return;
    const w = Math.max(container.clientWidth || window.innerWidth, 320);
    const h = Math.max(container.clientHeight || 500, 320);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);
  const resizeObs = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
  resizeObs?.observe(container);

  // Project nearby 3D interactables to floating 2D screen badges (with anti-overlap culling)
  const projVec = new THREE.Vector3();
  function updateLabels(worldState) {
    if (!labelCb || !renderer) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const done = new Set(worldState?.completedObjectives || []);
    const candidates = [];

    for (const obj of activeZone.interactables || []) {
      const dist = Math.hypot(player.position.x - obj.x, player.position.z - obj.z);
      const showQuest = Boolean(obj.highlightWhenObjectiveMissing && !done.has(obj.highlightWhenObjectiveMissing));
      if (dist > (showQuest ? 36 : 22)) {
        continue;
      }
      projVec.set(obj.x, obj.kind === 'npc' ? 2.25 : 1.9, obj.z);
      projVec.project(camera);
      if (projVec.z > 1 || projVec.z < -1) continue;
      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h;
      if (sx < 24 || sx > w - 24 || sy < 70 || sy > h - 60) continue;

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

    // Prioritize nearest + active quest badges, cull overlapping labels
    candidates.sort((a, b) => {
      if (a.isNear !== b.isNear) return a.isNear ? -1 : 1;
      if (a.showQuest !== b.showQuest) return a.showQuest ? -1 : 1;
      return a.dist - b.dist;
    });

    const placed = [];
    for (const c of candidates) {
      const estW = Math.max(88, (c.label?.length || 6) * 7.2 + 26);
      const estH = 30;
      const rectC = { l: c.x - estW / 2, r: c.x + estW / 2, t: c.y - estH, b: c.y };
      const collides = placed.some((p) => !(rectC.r + 6 < p.l || rectC.l - 6 > p.r || rectC.b + 4 < p.t || rectC.t - 4 > p.b));
      if (collides && !c.isNear) {
        c.visible = false;
      } else {
        placed.push(rectC);
      }
    }

    labelCb(candidates);
  }

  // Main Game Loop
  function tick(now) {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);

    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTs) / 1000));
    lastFrameTs = now;
    elapsedTime += dt;

    const worldState = getWorldState?.();

    // Camera-relative movement vector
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
      const speed = (isSprinting ? SPRINT_SPEED : WALK_SPEED) * clampedMag;
      tryMovePlayer(moveX * speed * dt, moveZ * speed * dt, worldState);
      const targetRot = Math.atan2(moveX, moveZ);
      player.rotation.y = lerpAngle(player.rotation.y, targetRot, Math.min(1, dt * 13));
    }

    // Gravity & Jump physics
    if (!isGrounded || velY > 0) {
      player.position.y += velY * dt;
      velY -= GRAVITY * dt;
      if (player.position.y > maxJumpHeight) maxJumpHeight = player.position.y;
      if (player.position.y <= 0) {
        player.position.y = 0;
        velY = 0;
        isGrounded = true;
      }
    }

    // Update character animation state machine
    let animState = 'idle';
    if (elapsedTime < celebrateUntil) animState = 'celebrate';
    else if (!isGrounded) animState = 'jump';
    else if (isSprinting) animState = 'sprint';
    else if (isMoving) animState = 'walk';
    updateCharacterAnimation(player, dt, animState, elapsedTime, velY);

    // Subtle idle breathing for NPCs
    if (zoneBuilt?.interactableMeshes) {
      for (const [, mg] of zoneBuilt.interactableMeshes.entries()) {
        if (mg.userData?.npc) {
          updateCharacterAnimation(mg.userData.npc, dt, 'idle', elapsedTime + mg.position.x * 0.13, 0);
        }
      }
    }

    zoneBuilt?.update(dt, elapsedTime, worldState);
    updateShadowFollow(false);
    updateCamera(dt);

    // Check nearest interactable
    const nextNear = isInputLocked ? null : findNearestInteractable();
    if (nextNear?.id !== nearestObj?.id) {
      nearestObj = nextNear;
      onNearestChange?.(nearestObj);
    }

    updateLabels(worldState);

    // Emit telemetry for Mini-Map Radar & Area Banner (~15Hz)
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
        pois: (activeZone.interactables || []).map((o) => ({
          id: o.id,
          x: o.x,
          z: o.z,
          kind: o.kind,
          hasQuest: Boolean(o.highlightWhenObjectiveMissing && !done.has(o.highlightWhenObjectiveMissing)),
        })),
      });
    }

    if (renderer) {
      renderer.render(scene, camera);
    }
  }

  loadZone(initialZone);
  rafId = requestAnimationFrame(tick);

  // Public QA & Debug API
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
        theme: currentDark ? 'dark' : 'light',
        autoSpeakCount: window.__chibiAutoSpeakCount || 0,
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
    triggerJump,
    setSprint(flag) {
      mobileSprint = Boolean(flag);
    },
    setTheme,
  };

  return {
    loadZone,
    teleportPlayer,
    switchToRegion,
    setTheme,
    updateEquipped(nextEquipped) {
      applyCharacterCosmetics3D(player, nextEquipped);
    },
    setJoystick(x, y) {
      joyVec.x = Math.max(-1, Math.min(1, x));
      joyVec.y = Math.max(-1, Math.min(1, y));
    },
    setMobileSprint(flag) {
      mobileSprint = Boolean(flag);
    },
    triggerJump,
    togglePointerLock,
    triggerNearestInteract,
    celebrate(durationSec = 1.8) {
      celebrateUntil = elapsedTime + durationSec;
    },
    setInputLocked(locked, focusObj = null) {
      isInputLocked = Boolean(locked);
      dialogueFocusObj = locked ? focusObj : null;
      if (locked) {
        resetAllInputs();
        if (document.pointerLockElement === renderer?.domElement) {
          document.exitPointerLock?.();
        }
      } else {
        ignoreClicksUntil = performance.now() + 260;
      }
    },
    setLabelCallback(cb) {
      labelCb = cb;
    },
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
