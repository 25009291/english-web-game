import * as THREE from '../vendor/three.module.min.js';
import { getCachedVrm, spawnSkinnedGlb } from './gltfRegistry.js';
import { createToonMaterial, getOutlineMaterial, getToonGradientMap } from './toonMaterials.js';

export function getToonGradientMapCompat(steps = 4) {
  return getToonGradientMap(steps);
}

function toonMat(color, opts = {}) {
  return createToonMaterial(color, {
    steps: opts.steps ?? 4,
    rimLight: opts.rimLight ?? true,
    rimColor: opts.rimColor ?? 0xe0f2fe,
    rimStrength: opts.rimStrength ?? 0.34,
    ...opts,
  });
}

function makeRoleEmblemTexture(type) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 96, 96);
  ctx.beginPath();
  ctx.arc(48, 48, 40, 0, Math.PI * 2);
  ctx.fillStyle = type === 'security' ? '#1e3a8a' : type === 'animal' ? '#db2777' : '#047857';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = type === 'security' ? '#fbbf24' : type === 'animal' ? '#fbcfe8' : '#6ee7b7';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px "Segoe UI Emoji", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(type === 'security' ? '🛡' : type === 'animal' ? '♥' : 'i', 48, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addHatMesh(hatGroup, hatId) {
  hatGroup.clear();
  if (!hatId || hatId === 'hat_starter_cap') {
    if (!hatId) return;
    // Subtle cute travel cap scaled cleanly for VRM anime head
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      toonMat(0x2563eb)
    );
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.11), toonMat(0x1d4ed8));
    brim.position.set(0, 0.0, 0.11);
    brim.rotation.x = 0.14;
    hatGroup.add(dome, brim);
    return;
  }
  if (hatId === 'hat_merlion_visor') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.112, 0.04, 16, 1, true), toonMat(0x10b981, { side: THREE.DoubleSide }));
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.018, 0.11), toonMat(0x059669));
    brim.position.set(0, -0.01, 0.11);
    hatGroup.add(band, brim);
    return;
  }
  if (hatId === 'hat_beret_classic') {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 10), toonMat(0xbe123c));
    puff.scale.set(1.18, 0.42, 1.08);
    puff.rotation.z = -0.18;
    hatGroup.add(puff);
    return;
  }
  if (hatId === 'hat_aussie_bucket') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.08, 16), toonMat(0x06b6d4));
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.016, 18), toonMat(0x0891b2));
    brim.position.y = -0.03;
    hatGroup.add(crown, brim);
    return;
  }
  if (hatId === 'hat_oxford_grad') {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.016, 0.24), toonMat(0x0f172a));
    board.position.y = 0.03;
    board.rotation.y = Math.PI / 4;
    hatGroup.add(board);
    return;
  }
  // Generic stylish headband badge for other hats on VRM
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 18), toonMat(0x3b82f6));
  band.rotation.x = Math.PI / 2;
  hatGroup.add(band);
}

function addAccessoryMesh(bodyAccGroup, accId) {
  bodyAccGroup.clear();
  if (!accId) return;
  if (accId === 'acc_starter_backpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.11), toonMat(0x0d9488));
    pack.position.set(0, 0.0, -0.15);
    pack.castShadow = true;
    bodyAccGroup.add(pack);
    return;
  }
  if (accId === 'acc_camera') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.055), toonMat(0x1e293b));
    body.position.set(0, 0.02, 0.13);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.036, 12), toonMat(0x38bdf8));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.02, 0.16);
    bodyAccGroup.add(body, lens);
    return;
  }
  if (accId === 'acc_passport_bag') {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.05), toonMat(0x92400e));
    pouch.position.set(0.14, -0.12, 0.06);
    bodyAccGroup.add(pouch);
  }
}

function getNpcGlbKey(npcRole) {
  switch (npcRole) {
    case 'officer':
    case 'customs':
      return 'npc_man_suit';
    case 'helper':
    case 'priya':
    case 'mei':
    case 'kiosk_staff':
      return 'npc_woman_formal';
    case 'uncle':
    case 'bus_guide':
      return 'npc_man_worker';
    case 'clara':
      return 'npc_woman_adventurer';
    case 'tourist_2':
    case 'tourist_5':
      return 'npc_woman_casual';
    case 'tourist_1':
    case 'tourist_3':
    case 'tourist_4':
    default:
      return 'npc_man_casual';
  }
}

// Reusable math scratch objects (zero per-frame allocations)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _qRootInv = new THREE.Quaternion();
const _qParentWorld = new THREE.Quaternion();
const _qBoneWorld = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _qTargetWorld = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _qUpperL = new THREE.Quaternion();
const _qUpperR = new THREE.Quaternion();
const _qLegL = new THREE.Quaternion();
const _qLegR = new THREE.Quaternion();
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisY = new THREE.Vector3(0, 1, 0);

function normBoneName(n) {
  return String(n || '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
}

function findFirstChildBone(bone, preferredNames = []) {
  for (const nm of preferredNames) {
    const target = normBoneName(nm);
    const found = bone.children.find((c) => normBoneName(c.name) === target);
    if (found) return found;
  }
  return bone.children.find((c) => c.isBone) || bone.children[0] || null;
}

function captureBoneCalib(charRoot, bone, childBone, fallbackDir, qRootInv) {
  if (!bone || !bone.parent) return null;
  bone.getWorldPosition(_vA);
  charRoot.worldToLocal(_vA);
  let restDir;
  if (childBone) {
    childBone.getWorldPosition(_vB);
    charRoot.worldToLocal(_vB);
    const diff = _vB.sub(_vA);
    restDir = diff.lengthSq() > 1e-8 ? diff.normalize().clone() : fallbackDir.clone();
  } else {
    restDir = fallbackDir.clone();
  }
  bone.getWorldQuaternion(_qBoneWorld);
  const restWorldQuat = qRootInv.clone().multiply(_qBoneWorld);
  bone.parent.getWorldQuaternion(_qParentWorld);
  const parentRestWorldQuatInv = qRootInv.clone().multiply(_qParentWorld).invert();
  return {
    bone,
    restDir,
    curDir: restDir.clone(),
    restWorldQuat,
    parentRestWorldQuatInv,
    restLocalQuat: bone.quaternion.clone(),
    sideSign: restDir.x >= 0 ? 1 : -1,
    hasRestYaw: false,
    curAngle: 0,
  };
}

function mapQuaterniusBones(model, charRoot) {
  const names = {
    hips: 'Hips',
    chest: 'Chest',
    neck: 'Neck',
    head: 'Head',
    upperArmL: 'UpperArm.L',
    lowerArmL: 'LowerArm.L',
    upperArmR: 'UpperArm.R',
    lowerArmR: 'LowerArm.R',
    upperLegL: 'UpperLeg.L',
    lowerLegL: 'LowerLeg.L',
    upperLegR: 'UpperLeg.R',
    lowerLegR: 'LowerLeg.R',
    footL: 'Foot.L',
    footR: 'Foot.R',
  };
  const bones = {};
  const targetMap = {};
  for (const [k, target] of Object.entries(names)) {
    targetMap[normBoneName(target)] = k;
  }
  model.traverse((obj) => {
    const k = targetMap[normBoneName(obj.name)];
    if (k && !bones[k]) bones[k] = obj;
  });

  // Calibrate bone orientations in charRoot's local space so BOTH male & female
  // Quaternius rigs (which have completely different Blender rest quaternions!)
  // animate identically with zero T-pose or flipped legs.
  charRoot.updateMatrixWorld(true);
  charRoot.getWorldQuaternion(_qRootInv).invert();

  const defaultL = new THREE.Vector3(1, 0, 0);
  const defaultR = new THREE.Vector3(-1, 0, 0);
  const defaultDown = new THREE.Vector3(0, -1, 0);
  const defaultUp = new THREE.Vector3(0, 1, 0);

  const upperArmL = captureBoneCalib(charRoot, bones.upperArmL, bones.lowerArmL, defaultL, _qRootInv);
  const upperArmR = captureBoneCalib(charRoot, bones.upperArmR, bones.lowerArmR, defaultR, _qRootInv);
  const lowerArmL = captureBoneCalib(
    charRoot,
    bones.lowerArmL,
    bones.lowerArmL ? findFirstChildBone(bones.lowerArmL, ['Wrist.L', 'Hand.L', 'Middle1.L', 'Index1.L']) : null,
    upperArmL ? upperArmL.restDir : defaultL,
    _qRootInv
  );
  const lowerArmR = captureBoneCalib(
    charRoot,
    bones.lowerArmR,
    bones.lowerArmR ? findFirstChildBone(bones.lowerArmR, ['Wrist.R', 'Hand.R', 'Middle1.R', 'Index1.R']) : null,
    upperArmR ? upperArmR.restDir : defaultR,
    _qRootInv
  );
  const upperLegL = captureBoneCalib(charRoot, bones.upperLegL, bones.lowerLegL, defaultDown, _qRootInv);
  const upperLegR = captureBoneCalib(charRoot, bones.upperLegR, bones.lowerLegR, defaultDown, _qRootInv);
  const lowerLegL = captureBoneCalib(charRoot, bones.lowerLegL, bones.footL, defaultDown, _qRootInv);
  const lowerLegR = captureBoneCalib(charRoot, bones.lowerLegR, bones.footR, defaultDown, _qRootInv);
  const head = captureBoneCalib(charRoot, bones.head, null, defaultUp, _qRootInv);
  const chest = captureBoneCalib(charRoot, bones.chest, bones.neck || bones.head, defaultUp, _qRootInv);

  return {
    raw: bones,
    upperArmL,
    upperArmR,
    lowerArmL,
    lowerArmR,
    upperLegL,
    upperLegR,
    lowerLegL,
    lowerLegR,
    head,
    chest,
  };
}

function applyCharDir(calib, tx, ty, tz, lerpAlpha, outWorldQuat = null, overrideParentWorldQuat = null) {
  if (!calib) return;
  _vDir.set(tx, ty, tz).normalize();
  if (lerpAlpha >= 1) {
    calib.curDir.copy(_vDir);
  } else {
    calib.curDir.lerp(_vDir, lerpAlpha).normalize();
  }
  _qDelta.setFromUnitVectors(calib.restDir, calib.curDir);
  _qTargetWorld.copy(_qDelta).multiply(calib.restWorldQuat);
  if (outWorldQuat) outWorldQuat.copy(_qTargetWorld);
  if (overrideParentWorldQuat) {
    _qParentInv.copy(overrideParentWorldQuat).invert();
    calib.bone.quaternion.copy(_qParentInv).multiply(_qTargetWorld);
  } else {
    calib.bone.quaternion.copy(calib.parentRestWorldQuatInv).multiply(_qTargetWorld);
  }
}

function applyCharAxisAngle(calib, axis, angle) {
  if (!calib) return;
  _qDelta.setFromAxisAngle(axis, angle);
  _qTargetWorld.copy(_qDelta).multiply(calib.restWorldQuat);
  calib.bone.quaternion.copy(calib.parentRestWorldQuatInv).multiply(_qTargetWorld);
}

function addRollingSuitcase(root, colorHex = 0x0284c7) {
  const sc = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.2), toonMat(colorHex, { rimLight: false }));
  body.position.set(0.38, 0.27, -0.28);
  body.castShadow = true;
  const wheelMat = toonMat(0x1e293b, { rimLight: false });
  const wL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10), wheelMat);
  wL.rotation.z = Math.PI / 2;
  wL.position.set(0.26, 0.045, -0.28);
  const wR = wL.clone();
  wR.position.x = 0.5;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.46, 0.03), toonMat(0x94a3b8, { rimLight: false }));
  handle.position.set(0.36, 0.65, -0.22);
  handle.rotation.x = 0.24;
  sc.add(body, wL, wR, handle);
  root.add(sc);
}

function createProceduralPlaceholder(isNpc, npcRole) {
  const g = new THREE.Group();
  const col = isNpc
    ? (npcRole === 'officer' ? 0x1e3a8a : npcRole === 'helper' ? 0x059669 : 0xf59e0b)
    : 0x3b82f6;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.72, 6, 10), toonMat(col));
  body.position.y = 0.82;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), toonMat(0xffe4cf));
  head.position.y = 1.46;
  head.castShadow = true;
  g.add(body, head);
  return g;
}

/**
 * Creates either the Player VRM Anime Heroine (~1.66m) or a rigged Quaternius 3D NPC (~1.66m)
 */
export function createCharacter3D({
  equipped = {},
  isNpc = false,
  npcRole = 'traveler',
  pose = 'stand',
  hasRollingSuitcase = false,
  suitcaseColor = 0x0284c7,
  roleEmblem = undefined,
} = {}) {
  const root = new THREE.Group();
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 20),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.22, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  if (pose !== 'sit') root.add(shadowDisc);

  const placeholder = createProceduralPlaceholder(isNpc, npcRole);
  root.add(placeholder);

  const hatGroup = new THREE.Group();
  const bodyAccGroup = new THREE.Group();

  // Role emblem sprite above Security / Staff / Animals
  const finalEmblem = roleEmblem !== undefined
    ? roleEmblem
    : (isNpc && (npcRole === 'officer' || npcRole === 'customs') ? 'security' : isNpc && ['helper', 'priya', 'mei', 'kiosk_staff', 'uncle', 'bus_guide'].includes(npcRole) ? 'staff' : null);
  if (finalEmblem) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeRoleEmblemTexture(finalEmblem),
      transparent: true,
      depthWrite: false,
    }));
    sprite.scale.set(0.38, 0.38, 1);
    sprite.position.set(0, pose === 'sit' ? 1.65 : 2.08, 0);
    root.add(sprite);
  }

  if (hasRollingSuitcase) {
    addRollingSuitcase(root, suitcaseColor);
  }

  root.userData = {
    isNpc,
    npcRole,
    pose,
    walkPhase: Math.random() * Math.PI * 2,
    blinkTimer: 1.5 + Math.random() * 2.5,
    blinkState: 0,
    placeholder,
    vrm: null,
    glbModel: null,
    glbBones: null,
    hatGroup,
    bodyAccGroup,
    equipped,
    isVrmActive: false,
    isGlbActive: false,
  };

  if (isNpc) {
    upgradeCharacterToGlb(root);
  } else {
    upgradePlayerToVrm(root);
  }

  return root;
}

/**
 * Upgrades the player placeholder to the real sculpted VRM Anime Heroine with spring-bone hair & ribbons!
 */
export function upgradePlayerToVrm(charRoot) {
  const ud = charRoot?.userData;
  if (!ud || ud.isNpc || ud.isVrmActive) return false;
  const vrm = getCachedVrm();
  if (!vrm?.scene) return false;

  vrm.scene.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
    }
  });

  // Normalize height to ~1.66m real-world scale
  vrm.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (size.y > 0.001) {
    vrm.scene.scale.setScalar(1.66 / size.y);
  }
  vrm.scene.updateMatrixWorld(true);
  const afterBox = new THREE.Box3().setFromObject(vrm.scene);
  vrm.scene.position.y -= afterBox.min.y;

  // VRM 1.0 faces +Z (rotate 0 matches our engine's forward!)
  charRoot.remove(ud.placeholder);
  charRoot.add(vrm.scene);

  // Attach live Wardrobe cosmetic mounts onto normalized head & chest bones
  const headBone = vrm.humanoid?.getNormalizedBoneNode?.('head');
  const chestBone = vrm.humanoid?.getNormalizedBoneNode?.('chest');
  if (headBone) {
    ud.hatGroup.position.set(0, 0.14, 0.01);
    headBone.add(ud.hatGroup);
  }
  if (chestBone) {
    ud.bodyAccGroup.position.set(0, 0.04, 0);
    chestBone.add(ud.bodyAccGroup);
  }

  ud.vrm = vrm;
  ud.isVrmActive = true;
  applyCharacterCosmetics3D(charRoot, ud.equipped);
  return true;
}

/**
 * Upgrades an NPC placeholder to its role-matched rigged Quaternius 3D .glb model
 */
export function upgradeCharacterToGlb(charRoot) {
  const ud = charRoot?.userData;
  if (!ud || !ud.isNpc || ud.isGlbActive) return false;
  const key = getNpcGlbKey(ud.npcRole);
  const spawned = spawnSkinnedGlb(key, 1.66);
  if (!spawned) return false;
  charRoot.remove(ud.placeholder);
  charRoot.add(spawned.model);
  ud.glbModel = spawned.model;
  ud.glbBones = mapQuaterniusBones(spawned.model, charRoot);
  ud.isGlbActive = true;
  if (ud.pose === 'sit') {
    spawned.model.position.y -= 0.34;
  }
  // Apply relaxed natural pose immediately on frame 0 so NPCs never flash T-pose
  applyQuaterniusPose(ud, 0, ud.pose === 'sit' ? 'sit' : 'idle', 0, 0, true);
  return true;
}

function applyQuaterniusPose(ud, dt, state, elapsedTime, lookYawOffset, instant = false) {
  const b = ud.glbBones;
  if (!b) return;
  const alpha = instant ? 1 : Math.min(1, dt * 8.5);
  const sL = b.upperArmL ? b.upperArmL.sideSign : 1;
  const sR = b.upperArmR ? b.upperArmR.sideSign : -1;

  if (b.head) {
    const targetYaw = Math.max(-0.85, Math.min(0.85, lookYawOffset || 0));
    b.head.curAngle = instant ? targetYaw : b.head.curAngle + (targetYaw - b.head.curAngle) * Math.min(1, dt * 7.5);
    applyCharAxisAngle(b.head, _axisY, b.head.curAngle);
  }

  if (b.chest) {
    applyCharAxisAngle(b.chest, _axisX, Math.sin(elapsedTime * 1.9) * 0.022);
  }

  if (ud.pose === 'sit') {
    // Seated comfortably on bench: thighs forward (+Z), shins vertical down (-Y), hands resting on lap
    applyCharDir(b.upperLegL, 0.06 * sL, -0.06, 0.99, alpha, _qLegL);
    applyCharDir(b.upperLegR, 0.06 * sR, -0.06, 0.99, alpha, _qLegR);
    applyCharDir(b.lowerLegL, 0.04 * sL, -0.99, 0.06, alpha, null, _qLegL);
    applyCharDir(b.lowerLegR, 0.04 * sR, -0.99, 0.06, alpha, null, _qLegR);
    applyCharDir(b.upperArmL, 0.24 * sL, -0.90, 0.34, alpha, _qUpperL);
    applyCharDir(b.upperArmR, 0.24 * sR, -0.90, 0.34, alpha, _qUpperR);
    applyCharDir(b.lowerArmL, 0.04 * sL, -0.52, 0.85, alpha, null, _qUpperL);
    applyCharDir(b.lowerArmR, 0.04 * sR, -0.52, 0.85, alpha, null, _qUpperR);
    return;
  }

  if (state === 'walk') {
    ud.walkPhase += dt * 8.6;
    const sw = Math.sin(ud.walkPhase) * 0.40;
    const kneeL = Math.max(0.05, -Math.cos(ud.walkPhase) * 0.46);
    const kneeR = Math.max(0.05, Math.cos(ud.walkPhase) * 0.46);
    applyCharDir(b.upperLegL, 0, -Math.cos(sw), Math.sin(sw), 1, _qLegL);
    applyCharDir(b.upperLegR, 0, -Math.cos(-sw), Math.sin(-sw), 1, _qLegR);
    applyCharDir(b.lowerLegL, 0, -Math.cos(sw - kneeL), Math.sin(sw - kneeL), 1, null, _qLegL);
    applyCharDir(b.lowerLegR, 0, -Math.cos(-sw - kneeR), Math.sin(-sw - kneeR), 1, null, _qLegR);
    applyCharDir(b.upperArmL, 0.22 * sL, -0.94, -sw * 0.72, alpha, _qUpperL);
    applyCharDir(b.upperArmR, 0.22 * sR, -0.94, sw * 0.72, alpha, _qUpperR);
    applyCharDir(b.lowerArmL, 0.14 * sL, -0.90, -sw * 0.65 + 0.34, alpha, null, _qUpperL);
    applyCharDir(b.lowerArmR, 0.14 * sR, -0.90, sw * 0.65 + 0.34, alpha, null, _qUpperR);
    return;
  }

  // Stand / Idle (or holding map forward)
  const breathe = Math.sin(elapsedTime * 1.8) * 0.03;
  applyCharDir(b.upperLegL, b.upperLegL?.restDir.x ?? 0, b.upperLegL?.restDir.y ?? -1, b.upperLegL?.restDir.z ?? 0, alpha, _qLegL);
  applyCharDir(b.upperLegR, b.upperLegR?.restDir.x ?? 0, b.upperLegR?.restDir.y ?? -1, b.upperLegR?.restDir.z ?? 0, alpha, _qLegR);
  applyCharDir(b.lowerLegL, b.lowerLegL?.restDir.x ?? 0, b.lowerLegL?.restDir.y ?? -1, b.lowerLegL?.restDir.z ?? 0, alpha, null, _qLegL);
  applyCharDir(b.lowerLegR, b.lowerLegR?.restDir.x ?? 0, b.lowerLegR?.restDir.y ?? -1, b.lowerLegR?.restDir.z ?? 0, alpha, null, _qLegR);

  if (ud.pose === 'map') {
    applyCharDir(b.upperArmL, 0.18 * sL, -0.82, 0.54, alpha, _qUpperL);
    applyCharDir(b.upperArmR, 0.18 * sR, -0.82, 0.54, alpha, _qUpperR);
    applyCharDir(b.lowerArmL, 0.08 * sL, -0.35, 0.93, alpha, null, _qUpperL);
    applyCharDir(b.lowerArmR, 0.08 * sR, -0.35, 0.93, alpha, null, _qUpperR);
  } else {
    applyCharDir(b.upperArmL, 0.24 * sL, -0.96, 0.06 + breathe, alpha, _qUpperL);
    applyCharDir(b.upperArmR, 0.24 * sR, -0.96, 0.06 - breathe, alpha, _qUpperR);
    applyCharDir(b.lowerArmL, 0.16 * sL, -0.95, 0.24 + breathe, alpha, null, _qUpperL);
    applyCharDir(b.lowerArmR, 0.16 * sR, -0.95, 0.24 - breathe, alpha, null, _qUpperR);
  }
}

export function applyCharacterCosmetics3D(charRoot, equipped = {}) {
  const ud = charRoot?.userData;
  if (!ud || ud.isNpc) return;
  ud.equipped = equipped || {};
  addHatMesh(ud.hatGroup, ud.equipped?.hat);
  addAccessoryMesh(ud.bodyAccGroup, ud.equipped?.accessory);
}

/**
 * Drives real VRM humanoid bones + spring-bone hair physics, OR rigged Quaternius NPC bones!
 */
export function updateCharacterAnimation(
  charRoot,
  dt,
  state,
  elapsedTime,
  verticalSpeed = 0,
  lookYawOffset = 0
) {
  const ud = charRoot?.userData;
  if (!ud) return;

  const lerp = (curr, target, rate) => curr + (target - curr) * Math.min(1, dt * rate);

  // Blinking timer
  ud.blinkTimer -= dt;
  if (ud.blinkTimer <= 0) {
    ud.blinkState = 0.14;
    ud.blinkTimer = 2.6 + Math.random() * 2.8;
  }
  let blinkAmt = 0;
  if (ud.blinkState > 0) {
    ud.blinkState = Math.max(0, ud.blinkState - dt);
    blinkAmt = ud.blinkState > 0.03 ? 1.0 : 0.0;
  }

  // === REAL VRM ANIME HEROINE ANIMATION ===
  if (ud.isVrmActive && ud.vrm?.humanoid) {
    const hum = ud.vrm.humanoid;
    const g = (name) => hum.getNormalizedBoneNode?.(name);
    const lArm = g('leftUpperArm');
    const rArm = g('rightUpperArm');
    const lFore = g('leftLowerArm');
    const rFore = g('rightLowerArm');
    const lLeg = g('leftUpperLeg');
    const rLeg = g('rightUpperLeg');
    const lKnee = g('leftLowerLeg');
    const rKnee = g('rightLowerLeg');
    const spine = g('spine');
    const hips = g('hips');
    const head = g('head');

    // Note: VRM 1.0 normalized T-pose arms extend along +X (left) and -X (right).
    // Negative Z rotation lowers left arm; positive Z rotation lowers right arm.
    if (state === 'glide') {
      // Infinity-Nikki breeze float-glide pose: arms gracefully outstretched!
      if (lArm) { lArm.rotation.z = lerp(lArm.rotation.z, -0.18, 8); lArm.rotation.x = lerp(lArm.rotation.x, -0.15, 8); }
      if (rArm) { rArm.rotation.z = lerp(rArm.rotation.z, 0.18, 8); rArm.rotation.x = lerp(rArm.rotation.x, -0.15, 8); }
      if (lFore) lFore.rotation.z = lerp(lFore.rotation.z, -0.12, 8);
      if (rFore) rFore.rotation.z = lerp(rFore.rotation.z, 0.12, 8);
      if (lLeg) lLeg.rotation.x = lerp(lLeg.rotation.x, 0.22 + Math.sin(elapsedTime * 3.5) * 0.08, 8);
      if (rLeg) rLeg.rotation.x = lerp(rLeg.rotation.x, -0.18 - Math.sin(elapsedTime * 3.5) * 0.08, 8);
      if (lKnee) lKnee.rotation.x = lerp(lKnee.rotation.x, -0.35, 8);
      if (rKnee) rKnee.rotation.x = lerp(rKnee.rotation.x, -0.18, 8);
      if (spine) spine.rotation.x = lerp(spine.rotation.x, -0.12, 8);
    } else if (state === 'celebrate') {
      if (lArm) { lArm.rotation.z = lerp(lArm.rotation.z, 0.85, 10); lArm.rotation.x = lerp(lArm.rotation.x, 0, 10); }
      if (rArm) { rArm.rotation.z = lerp(rArm.rotation.z, -0.85, 10); rArm.rotation.x = lerp(rArm.rotation.x, 0, 10); }
      if (spine) spine.rotation.x = lerp(spine.rotation.x, -0.05, 8);
      if (hips) hips.position.y = Math.abs(Math.sin(elapsedTime * 7)) * 0.06;
    } else if (state === 'jump') {
      const rising = verticalSpeed > 0;
      if (lArm) { lArm.rotation.z = lerp(lArm.rotation.z, -0.65, 10); lArm.rotation.x = lerp(lArm.rotation.x, rising ? -0.3 : 0.2, 10); }
      if (rArm) { rArm.rotation.z = lerp(rArm.rotation.z, 0.65, 10); rArm.rotation.x = lerp(rArm.rotation.x, rising ? -0.3 : 0.2, 10); }
      if (lLeg) lLeg.rotation.x = lerp(lLeg.rotation.x, rising ? 0.52 : 0.18, 10);
      if (rLeg) rLeg.rotation.x = lerp(rLeg.rotation.x, rising ? -0.25 : -0.1, 10);
      if (lKnee) lKnee.rotation.x = lerp(lKnee.rotation.x, -0.68, 10);
      if (rKnee) rKnee.rotation.x = lerp(rKnee.rotation.x, -0.34, 10);
    } else if (state === 'walk' || state === 'sprint') {
      const sprint = state === 'sprint';
      ud.walkPhase += dt * (sprint ? 14.0 : 9.4);
      const sw = Math.sin(ud.walkPhase) * (sprint ? 0.72 : 0.44);
      if (lArm) { lArm.rotation.z = lerp(lArm.rotation.z, -1.24, 10); lArm.rotation.x = -sw * 0.78; }
      if (rArm) { rArm.rotation.z = lerp(rArm.rotation.z, 1.24, 10); rArm.rotation.x = sw * 0.78; }
      if (lFore) lFore.rotation.x = sprint ? 0.65 : 0.25;
      if (rFore) rFore.rotation.x = sprint ? 0.65 : 0.25;
      if (lLeg) lLeg.rotation.x = sw;
      if (rLeg) rLeg.rotation.x = -sw;
      if (lKnee) lKnee.rotation.x = -Math.max(0.04, Math.cos(ud.walkPhase) * (sprint ? 0.72 : 0.42));
      if (rKnee) rKnee.rotation.x = -Math.max(0.04, -Math.cos(ud.walkPhase) * (sprint ? 0.72 : 0.42));
      if (spine) spine.rotation.x = lerp(spine.rotation.x, sprint ? 0.14 : 0.05, 8);
    } else {
      // Relaxed anime idle pose
      if (lArm) { lArm.rotation.z = lerp(lArm.rotation.z, -1.32, 10); lArm.rotation.x = lerp(lArm.rotation.x, Math.sin(elapsedTime * 1.8) * 0.04, 8); }
      if (rArm) { rArm.rotation.z = lerp(rArm.rotation.z, 1.32, 10); rArm.rotation.x = lerp(rArm.rotation.x, -Math.sin(elapsedTime * 1.8) * 0.04, 8); }
      if (lFore) { lFore.rotation.x = lerp(lFore.rotation.x, 0.16, 8); lFore.rotation.z = lerp(lFore.rotation.z, 0, 8); }
      if (rFore) { rFore.rotation.x = lerp(rFore.rotation.x, 0.16, 8); rFore.rotation.z = lerp(rFore.rotation.z, 0, 8); }
      if (lLeg) lLeg.rotation.x = lerp(lLeg.rotation.x, 0, 10);
      if (rLeg) rLeg.rotation.x = lerp(rLeg.rotation.x, 0, 10);
      if (lKnee) lKnee.rotation.x = lerp(lKnee.rotation.x, 0, 10);
      if (rKnee) rKnee.rotation.x = lerp(rKnee.rotation.x, 0, 10);
      if (spine) {
        spine.rotation.x = lerp(spine.rotation.x, Math.sin(elapsedTime * 2.0) * 0.025, 8);
      }
    }

    if (head) {
      head.rotation.z = Math.sin(elapsedTime * 1.4) * 0.025;
    }

    ud.vrm.expressionManager?.setValue?.('blink', blinkAmt);
    ud.vrm.expressionManager?.setValue?.('happy', state === 'celebrate' ? 1.0 : 0.15);
    ud.vrm.update(dt);
    return;
  }

  // === RIGGED QUATERNIUS 3D .GLB NPC ANIMATION ===
  if (ud.isGlbActive && ud.glbBones) {
    applyQuaterniusPose(ud, dt, state, elapsedTime, lookYawOffset, false);
  }
}
