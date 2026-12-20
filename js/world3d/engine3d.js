import * as THREE from '../vendor/three.module.min.js';
import { applyChibiCosmetics3D, createChibi3D, updateChibiAnimation } from './chibi3d.js';
import { buildZone3D } from './zoneBuilder3d.js';

const PLAYER_RADIUS = 0.48;
const MOVE_SPEED = 5.4;

export function createWorld3DEngine({
  container,
  initialZone,
  equipped = {},
  theme = 'light',
  getWorldState,
  onNearestChange,
  onInteract,
}) {
  let scene = new THREE.Scene();
  let camera = null;
  let renderer = null;
  let webglAvailable = true;
  let rafId = null;
  let disposed = false;

  const width = Math.max(container.clientWidth || 800, 320);
  const height = Math.max(container.clientHeight || 500, 360);

  camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 120);
  camera.position.set(0, 11.5, 18);

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);
  } catch (err) {
    webglAvailable = false;
    console.warn('[Chibi3D] WebGL unavailable, using clean 2D fallback canvas:', err);
  }

  // Lighting (synced with Light/Dark theme)
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.0);
  const dirLight = new THREE.DirectionalLight(0xfff7ed, 1.15);
  dirLight.position.set(14, 24, 16);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 65;
  dirLight.shadow.camera.left = -18;
  dirLight.shadow.camera.right = 18;
  dirLight.shadow.camera.top = 18;
  dirLight.shadow.camera.bottom = -18;
  scene.add(hemiLight, dirLight);

  function setTheme(nextTheme) {
    const isDark = nextTheme === 'dark';
    scene.background = new THREE.Color(isDark ? 0x0f172a : 0xdbeafe);
    scene.fog = new THREE.Fog(isDark ? 0x0f172a : 0xdbeafe, 28, 62);
    hemiLight.intensity = isDark ? 0.62 : 1.05;
    hemiLight.color.setHex(isDark ? 0x93c5fd : 0xffffff);
    dirLight.intensity = isDark ? 0.8 : 1.2;
    dirLight.color.setHex(isDark ? 0xfde68a : 0xfff7ed);
  }
  setTheme(theme);

  // Target marker ring for click-to-walk
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.48, 20),
    new THREE.MeshBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.06;
  targetRing.visible = false;
  scene.add(targetRing);

  // Player Chibi 3D
  const player = createChibi3D({ equipped, isNpc: false });
  scene.add(player);

  // World state & zone data
  let activeZone = initialZone;
  let zoneBuilt = null;
  let walkTarget = null;       // { x, z }
  let pendingInteractObj = null;
  let dialogueFocusObj = null;
  let nearestObj = null;
  let celebrateUntil = 0;
  let isInputLocked = false;
  let elapsedTime = 0;
  let lastFrameTs = performance.now();
  let stuckTimer = 0;
  let ignoreClicksUntil = 0;
  let pointerDownPos = null;

  // Keyboard & virtual joystick input state
  const keys = new Set();
  const joyVec = { x: 0, y: 0 }; // x = right, y = down
  const MOVE_CODES = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  ]);

  function clearWalkTarget() {
    walkTarget = null;
    pendingInteractObj = null;
    stuckTimer = 0;
    targetRing.visible = false;
  }

  function resetAllInputs() {
    keys.clear();
    joyVec.x = 0;
    joyVec.y = 0;
    pointerDownPos = null;
    clearWalkTarget();
  }

  function loadZone(zone) {
    if (zoneBuilt?.group) {
      scene.remove(zoneBuilt.group);
    }
    activeZone = zone;
    zoneBuilt = buildZone3D(zone);
    scene.add(zoneBuilt.group);

    player.position.set(zone.spawn.x, 0, zone.spawn.z);
    player.rotation.y = zone.spawn.rotY ?? Math.PI;
    walkTarget = null;
    pendingInteractObj = null;
    dialogueFocusObj = null;
    stuckTimer = 0;
    targetRing.visible = false;
    nearestObj = null;
    updateNearest();
    onNearestChange?.(null);

    // Snap camera immediately on zone load
    camera.position.set(player.position.x, 11.2, player.position.z + 12.2);
    camera.lookAt(player.position.x, 0.9, player.position.z - 0.8);
  }

  function isColliderActive(col, worldState) {
    if (!col.unlockedBy) return true;
    const completed = worldState?.completedObjectives || [];
    return !completed.includes(col.unlockedBy);
  }

  function hitsAnyCollider(nx, nz, worldState) {
    const b = activeZone.bounds;
    if (nx < b.minX + PLAYER_RADIUS || nx > b.maxX - PLAYER_RADIUS) return true;
    if (nz < b.minZ + PLAYER_RADIUS || nz > b.maxZ - PLAYER_RADIUS) return true;

    for (const col of activeZone.colliders || []) {
      if (!isColliderActive(col, worldState)) continue;
      const closestX = Math.max(col.minX, Math.min(nx, col.maxX));
      const closestZ = Math.max(col.minZ, Math.min(nz, col.maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      if (dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS) {
        return true;
      }
    }
    return false;
  }

  function tryMovePlayer(dx, dz) {
    const worldState = getWorldState?.() || {};
    const curX = player.position.x;
    const curZ = player.position.z;
    let moved = false;

    if (!hitsAnyCollider(curX + dx, curZ, worldState)) {
      player.position.x = curX + dx;
      moved = true;
    }
    if (!hitsAnyCollider(player.position.x, curZ + dz, worldState)) {
      player.position.z = curZ + dz;
      moved = true;
    }
    return moved;
  }

  function updateNearest() {
    let best = null;
    let bestDist = Infinity;
    for (const obj of activeZone.interactables || []) {
      const d = Math.hypot(player.position.x - obj.x, player.position.z - obj.z);
      if (d <= (obj.radius || 2.8) && d < bestDist) {
        best = obj;
        bestDist = d;
      }
    }
    if (best?.id !== nearestObj?.id) {
      nearestObj = best;
      onNearestChange?.(best);
    }
  }

  function triggerInteract(targetObj = nearestObj) {
    if (!targetObj || isInputLocked) return;
    walkTarget = null;
    pendingInteractObj = null;
    targetRing.visible = false;
    onInteract?.(targetObj);
  }

  function walkToObject(obj) {
    if (!obj || isInputLocked) return;
    const d = Math.hypot(player.position.x - obj.x, player.position.z - obj.z);
    if (d <= (obj.radius || 2.8)) {
      triggerInteract(obj);
      return;
    }
    const tx = obj.standX ?? obj.x;
    const tz = obj.standZ ?? (obj.z + 1.4);
    walkTarget = { x: tx, z: tz };
    pendingInteractObj = obj;
    targetRing.position.set(obj.x, 0.06, obj.z);
    targetRing.visible = true;
  }

  // Raycasting pointer click/tap on 3D canvas
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function onCanvasPointerDown(e) {
    if (!renderer || isInputLocked || e.button !== 0) {
      pointerDownPos = null;
      return;
    }
    pointerDownPos = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
  }

  function onCanvasPointerUp(e) {
    if (!renderer || isInputLocked || !pointerDownPos) {
      pointerDownPos = null;
      return;
    }
    const start = pointerDownPos;
    pointerDownPos = null;
    if (e.pointerId !== start.pointerId || e.button !== 0) return;
    if (performance.now() < ignoreClicksUntil) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return;

    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    if (!zoneBuilt) return;
    const hits = raycaster.intersectObjects(zoneBuilt.group.children, true);
    for (const hit of hits) {
      const id = hit.object?.userData?.interactableId;
      if (id) {
        const obj = (activeZone.interactables || []).find((o) => o.id === id);
        if (obj) {
          walkToObject(obj);
          return;
        }
      }
      if (hit.object?.name === 'ground_floor') {
        const b = activeZone.bounds;
        const tx = Math.max(b.minX + PLAYER_RADIUS, Math.min(b.maxX - PLAYER_RADIUS, hit.point.x));
        const tz = Math.max(b.minZ + PLAYER_RADIUS, Math.min(b.maxZ - PLAYER_RADIUS, hit.point.z));
        walkTarget = { x: tx, z: tz };
        pendingInteractObj = null;
        stuckTimer = 0;
        targetRing.position.set(tx, 0.06, tz);
        targetRing.visible = true;
        return;
      }
    }
  }

  if (renderer) {
    renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
    renderer.domElement.addEventListener('pointerup', onCanvasPointerUp);
  }

  // Keyboard listeners (uses physical e.code so Vietnamese Telex/VNI IME never traps keys!)
  function onKeyDown(e) {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const code = e.code;
    if (MOVE_CODES.has(code)) {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (!isInputLocked) {
        keys.add(code);
        clearWalkTarget();
      }
      e.preventDefault();
    } else if ((code === 'KeyE' || code === 'Enter' || code === 'Space') && !isInputLocked && nearestObj) {
      if (tag === 'BUTTON') return;
      e.preventDefault();
      triggerInteract(nearestObj);
    }
  }

  function onKeyUp(e) {
    if (e.code) {
      keys.delete(e.code);
    }
  }

  function onVisibilityChange() {
    if (document.hidden) {
      resetAllInputs();
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', resetAllInputs);
  window.addEventListener('contextmenu', resetAllInputs);
  document.addEventListener('visibilitychange', onVisibilityChange);

  // ResizeObserver for crisp PC/Mobile sizing
  function handleResize() {
    if (disposed || !renderer) return;
    const w = Math.max(container.clientWidth || 320, 320);
    const h = Math.max(container.clientHeight || 360, 320);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(handleResize) : null;
  if (resizeObserver) resizeObserver.observe(container);
  window.addEventListener('resize', handleResize);

  // Floating 3D-to-2D labels updater
  let labelCallback = null;
  const projVec = new THREE.Vector3();

  function updateProjectedLabels() {
    if (!labelCallback || !zoneBuilt || !renderer) return;
    const w = renderer.domElement.clientWidth || 1;
    const h = renderer.domElement.clientHeight || 1;
    const worldState = getWorldState?.() || {};
    const completed = new Set(worldState.completedObjectives || []);
    const inv = new Set(worldState.inventory || []);
    const candidates = [];

    for (const anchor of zoneBuilt.labelAnchors) {
      projVec.copy(anchor.worldPos).project(camera);
      const inFrustum = projVec.z < 1 && projVec.z > -1;
      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h;
      const obj = anchor.obj;
      const dist = Math.hypot(player.position.x - obj.x, player.position.z - obj.z);
      const prereqObjOk = !obj.requiresObjective || completed.has(obj.requiresObjective);
      const prereqItemOk = !obj.requiresItem || inv.has(obj.requiresItem);
      const isActionableQuest = Boolean(
        obj.highlightWhenObjectiveMissing &&
        !completed.has(obj.highlightWhenObjectiveMissing) &&
        prereqObjOk &&
        prereqItemOk
      );
      const isNear = nearestObj?.id === obj.id;
      const inBounds = inFrustum && sx >= 52 && sx <= w - 52 && sy >= 54 && sy <= h - 42;
      const shouldShow = inBounds && (isNear || isActionableQuest || (prereqObjOk && dist <= 7.2));

      candidates.push({
        id: obj.id,
        label: obj.shortLabel || obj.label,
        kind: obj.kind,
        x: sx,
        y: sy,
        dist,
        visible: shouldShow,
        showQuest: isActionableQuest,
        isNear,
        obj,
      });
    }

    // Priority sort & 2D anti-overlap culling/nudging
    const sorted = candidates
      .filter((c) => c.visible)
      .sort((a, b) => {
        if (a.isNear !== b.isNear) return a.isNear ? -1 : 1;
        if (a.showQuest !== b.showQuest) return a.showQuest ? -1 : 1;
        return a.dist - b.dist;
      });

    const placed = [];
    for (const c of sorted) {
      let cy = c.y;
      let collides = placed.some((p) => Math.abs(c.x - p.x) < 126 && Math.abs(cy - p.y) < 32);
      if (collides) {
        const shifted = cy - 34;
        if (shifted >= 54 && !placed.some((p) => Math.abs(c.x - p.x) < 126 && Math.abs(shifted - p.y) < 32)) {
          cy = shifted;
          collides = false;
        }
      }
      if (collides) {
        c.visible = false;
      } else {
        c.y = cy;
        placed.push({ x: c.x, y: c.y });
      }
    }

    labelCallback(candidates);
  }

  // Main animation loop
  function tick(now) {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);

    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTs) / 1000));
    lastFrameTs = now;
    elapsedTime += dt;

    const worldState = getWorldState?.() || {};
    const completed = new Set(worldState.completedObjectives || []);

    // Movement vector (physical e.code)
    let ix = 0;
    let iz = 0;
    let usingWalkTarget = false;
    if (!isInputLocked) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) iz -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) iz += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;

      if (Math.hypot(joyVec.x, joyVec.y) > 0.12) {
        ix = joyVec.x;
        iz = joyVec.y;
        clearWalkTarget();
      }

      if (ix === 0 && iz === 0 && walkTarget) {
        usingWalkTarget = true;
        const dx = walkTarget.x - player.position.x;
        const dz = walkTarget.z - player.position.z;
        const dist = Math.hypot(dx, dz);
        if (pendingInteractObj) {
          const objDist = Math.hypot(pendingInteractObj.x - player.position.x, pendingInteractObj.z - player.position.z);
          if (objDist <= (pendingInteractObj.radius || 2.8) * 0.85) {
            triggerInteract(pendingInteractObj);
            usingWalkTarget = false;
          }
        }
        if (walkTarget) {
          if (dist < 0.25) {
            clearWalkTarget();
            usingWalkTarget = false;
          } else {
            ix = dx / dist;
            iz = dz / dist;
          }
        }
      }
    }

    const len = Math.hypot(ix, iz);
    let isMoving = false;
    if (len > 0.01) {
      const prevX = player.position.x;
      const prevZ = player.position.z;
      const nx = ix / Math.max(1, len);
      const nz = iz / Math.max(1, len);
      isMoving = tryMovePlayer(nx * MOVE_SPEED * dt, nz * MOVE_SPEED * dt);
      const movedDist = Math.hypot(player.position.x - prevX, player.position.z - prevZ);
      if (usingWalkTarget) {
        if (movedDist < MOVE_SPEED * dt * 0.2) {
          stuckTimer += dt;
          if (stuckTimer > 0.22) {
            clearWalkTarget();
            isMoving = false;
          }
        } else {
          stuckTimer = 0;
        }
      }
      const targetAngle = Math.atan2(nx, nz);
      let diff = targetAngle - player.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.rotation.y += diff * Math.min(1, dt * 14);
    }

    const celebrating = elapsedTime < celebrateUntil;
    updateChibiAnimation(player, dt, isMoving, elapsedTime, celebrating);

    // Animate zone props, doors, carousels, water, lanterns, NPCs
    if (zoneBuilt) {
      const { animated, npcMeshes } = zoneBuilt;

      for (const npc of npcMeshes.values()) {
        updateChibiAnimation(npc, dt, false, elapsedTime + npc.position.x, false);
      }

      for (const d of animated.doors) {
        const open = completed.has(d.unlockedBy);
        const goalRot = open ? d.openRotY : 0;
        d.pivot.rotation.y += (goalRot - d.pivot.rotation.y) * Math.min(1, dt * 5);
        if (d.barMesh) {
          d.barMesh.material.color.setHex(open ? 0x10b981 : 0xef4444);
          d.barMesh.material.emissive.setHex(open ? 0x10b981 : 0xef4444);
        }
      }

      for (const c of animated.carousels) {
        c.orbit.rotation.y += dt * 0.9;
      }

      for (const w of animated.waterMeshes) {
        w.scale.y = 0.94 + Math.sin(elapsedTime * 7) * 0.08;
      }

      for (const l of animated.lanterns) {
        l.mesh.position.y = 4.1 + Math.sin(elapsedTime * 2 + l.phase) * 0.09;
      }

      for (const r of animated.questRings) {
        const isQuest = Boolean(r.obj.highlightWhenObjectiveMissing && !completed.has(r.obj.highlightWhenObjectiveMissing));
        const isNear = nearestObj?.id === r.obj.id;
        const pulse = isQuest ? 1 + Math.sin(elapsedTime * 5) * 0.14 : isNear ? 1.15 : 1;
        r.mesh.scale.setScalar(pulse);
        r.mesh.material.opacity = isQuest ? 0.92 : isNear ? 0.95 : 0.42;
      }
    }

    if (targetRing.visible) {
      targetRing.rotation.z += dt * 2.2;
      const p = 0.92 + Math.sin(elapsedTime * 8) * 0.1;
      targetRing.scale.setScalar(p);
    }

    updateNearest();

    // Isometric smooth follow camera (+ zoomed framing when talking to NPC)
    let targetCamX = player.position.x * 0.85;
    let targetCamY = 10.6;
    let targetCamZ = player.position.z * 0.85 + 11.4;
    let lookX = player.position.x;
    let lookZ = player.position.z - 0.8;

    if (dialogueFocusObj) {
      lookX = (player.position.x + dialogueFocusObj.x) * 0.5;
      lookZ = (player.position.z + dialogueFocusObj.z) * 0.5;
      targetCamX = lookX;
      targetCamY = 6.2;
      targetCamZ = lookZ + 7.4;
    }

    camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 6);
    camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 6);
    camera.position.z += (targetCamZ - camera.position.z) * Math.min(1, dt * 6);
    camera.lookAt(lookX, 1.0, lookZ);

    if (renderer) {
      renderer.render(scene, camera);
    }
    updateProjectedLabels();
  }

  loadZone(initialZone);
  rafId = requestAnimationFrame(tick);

  const api = {
    webglAvailable,
    loadZone,
    setTheme,
    setJoystick(x, y) {
      joyVec.x = Math.max(-1, Math.min(1, x));
      joyVec.y = Math.max(-1, Math.min(1, y));
    },
    setInputLocked(locked, focusObj = null) {
      const wasLocked = isInputLocked;
      isInputLocked = Boolean(locked);
      dialogueFocusObj = focusObj;
      if (locked) {
        resetAllInputs();
      } else if (wasLocked) {
        resetAllInputs();
        ignoreClicksUntil = performance.now() + 260;
      }
    },
    updateEquipped(nextEquipped) {
      applyChibiCosmetics3D(player, nextEquipped);
    },
    celebrate(seconds = 2.0) {
      celebrateUntil = elapsedTime + seconds;
    },
    setLabelCallback(cb) {
      labelCallback = cb;
    },
    walkToObject,
    triggerNearestInteract: () => triggerInteract(nearestObj),
    interactById(id) {
      const obj = (activeZone.interactables || []).find((o) => o.id === id);
      if (obj) triggerInteract(obj);
    },
    teleportPlayer(x, z) {
      player.position.set(x, 0, z);
      updateNearest();
    },
    getDebugState() {
      return {
        zoneId: activeZone?.id,
        playerX: Number(player.position.x.toFixed(2)),
        playerZ: Number(player.position.z.toFixed(2)),
        nearestId: nearestObj?.id || null,
        isInputLocked,
        webglAvailable,
      };
    },
    dispose() {
      disposed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', resetAllInputs);
      window.removeEventListener('contextmenu', resetAllInputs);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', handleResize);
      if (resizeObserver) resizeObserver.disconnect();
      if (renderer) {
        renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
        renderer.domElement.removeEventListener('pointerup', onCanvasPointerUp);
        renderer.dispose();
        renderer.domElement.remove();
      }
      if (window.__chibi3d === api) {
        delete window.__chibi3d;
      }
    },
  };

  window.__chibi3d = api;
  return api;
}
