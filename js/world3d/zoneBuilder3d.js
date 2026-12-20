import * as THREE from '../vendor/three.module.min.js';
import { createChibi3D } from './chibi3d.js';

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.75,
    metalness: opts.metalness ?? 0.05,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

function makeSignTexture(title, subtitle, bg = '#0f172a', fg = '#f8fafc') {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 40px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
  ctx.fillText(title || '', canvas.width / 2, subtitle ? 72 : 96, canvas.width - 56);

  if (subtitle) {
    ctx.globalAlpha = 0.92;
    ctx.font = '600 25px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subtitle, canvas.width / 2, 132, canvas.width - 56);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addTiledFloor(group, width, depth, colorA, colorB, tileSize = 2.5) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.moveTo(128, 0); ctx.lineTo(128, 256);
  ctx.moveTo(0, 128); ctx.lineTo(256, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(width / (tileSize * 2), depth / (tileSize * 2));
  tex.colorSpace = THREE.SRGBColorSpace;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0.02 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.name = 'ground_floor';
  group.add(floor);
  return floor;
}

function addPerimeterCurb(group, width, depth, wallColor) {
  const h = 0.7;
  const t = 0.35;
  const m = mat(wallColor, { roughness: 0.8 });
  const north = new THREE.Mesh(new THREE.BoxGeometry(width + t * 2, h, t), m);
  north.position.set(0, h / 2, -depth / 2 - t / 2);
  north.castShadow = true;
  north.receiveShadow = true;

  const south = new THREE.Mesh(new THREE.BoxGeometry(width + t * 2, 0.3, t), m);
  south.position.set(0, 0.15, depth / 2 + t / 2);

  const west = new THREE.Mesh(new THREE.BoxGeometry(t, h, depth), m);
  west.position.set(-width / 2 - t / 2, h / 2, 0);
  west.castShadow = true;

  const east = west.clone();
  east.position.x = width / 2 + t / 2;

  group.add(north, south, west, east);
}

function addTree(group, x, z, foliageColor = 0x10b981, scale = 1.0) {
  const t = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.3, 8), mat(0x78350f));
  trunk.position.y = 0.65;
  trunk.castShadow = true;
  const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), mat(foliageColor));
  crown.position.y = 1.8;
  crown.castShadow = true;
  const crown2 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 10), mat(foliageColor));
  crown2.position.set(0.45, 2.25, 0.18);
  crown2.castShadow = true;
  t.add(trunk, crown, crown2);
  t.position.set(x, 0, z);
  t.scale.setScalar(scale);
  group.add(t);
}

function addSignBoard(group, sign) {
  const boardGroup = new THREE.Group();
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, sign.y, 8), mat(0x475569, { metalness: 0.4 }));
  postL.position.set(-sign.w * 0.35, sign.y / 2, 0);
  const postR = postL.clone();
  postR.position.x = sign.w * 0.35;

  const backing = new THREE.Mesh(new THREE.BoxGeometry(sign.w, sign.h, 0.12), mat(0x1e293b));
  backing.position.y = sign.y;
  backing.castShadow = true;

  const tex = makeSignTexture(sign.title, sign.subtitle, sign.bg, sign.fg);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(sign.w - 0.08, sign.h - 0.08),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  face.position.set(0, sign.y, 0.07);

  const faceBack = face.clone();
  faceBack.rotation.y = Math.PI;
  faceBack.position.z = -0.07;

  boardGroup.add(postL, postR, backing, face, faceBack);
  boardGroup.position.set(sign.x, 0, sign.z);
  group.add(boardGroup);
}

function addPortalArch(group, x, z, colorHex, targetId) {
  const arch = new THREE.Group();
  const pMat = mat(colorHex, { emissive: colorHex, emissiveIntensity: 0.25, roughness: 0.4 });
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 0.35), pMat);
  left.position.set(-1.55, 1.6, 0);
  left.castShadow = true;
  const right = left.clone();
  right.position.x = 1.55;
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.42, 0.42), pMat);
  top.position.set(0, 3.2, 0);
  top.castShadow = true;

  const pad = new THREE.Mesh(
    new THREE.CircleGeometry(1.35, 24),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.04;
  pad.userData = { interactableId: targetId };

  arch.add(left, right, top, pad);
  arch.position.set(x, 0, z);
  group.add(arch);
  return pad;
}

function buildAirportZone(group, animated) {
  addTiledFloor(group, 26, 22, '#e2e8f0', '#f1f5f9', 2.0);
  addPerimeterCurb(group, 26, 22, '#94a3b8');

  // Back terminal glass wall strip
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(26, 4.2, 0.3), mat(0xcbd5e1, { transparent: true, opacity: 0.55 }));
  backWall.position.set(0, 2.1, -11.0);
  group.add(backWall);

  // Jewel Changi mini indoor waterfall centerpiece (back center)
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.8, 0.5, 24), mat(0x0ea5e9, { roughness: 0.25 }));
  pool.position.set(0, 0.25, -8.2);
  const vortex = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 1.1, 4.2, 16, 1, true),
    mat(0x38bdf8, { transparent: true, opacity: 0.55, emissive: 0x0ea5e9, emissiveIntensity: 0.25 })
  );
  vortex.position.set(0, 2.3, -8.2);
  const ringTop = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.2, 10, 24), mat(0x10b981));
  ringTop.rotation.x = Math.PI / 2;
  ringTop.position.set(0, 4.4, -8.2);
  group.add(pool, vortex, ringTop);
  animated.waterMeshes.push(vortex);

  // Indoor palms
  addTree(group, -10.5, -8.8, 0x10b981, 1.1);
  addTree(group, 10.5, -8.8, 0x059669, 1.1);
  addTree(group, -10.6, 8.2, 0x10b981, 0.9);
  addTree(group, 10.6, 8.2, 0x059669, 0.9);

  // Immigration desk barrier (split around center gate x=[-2, 2])
  const deskMat = mat(0x334155);
  const counterTopMat = mat(0x10b981);
  const leftDesk = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.15, 1.25), deskMat);
  leftDesk.position.set(-6.6, 0.58, 2.1);
  leftDesk.castShadow = true;
  leftDesk.receiveShadow = true;
  const leftTop = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.12, 1.38), counterTopMat);
  leftTop.position.set(-6.6, 1.18, 2.1);

  const rightDesk = leftDesk.clone();
  rightDesk.position.x = 6.6;
  const rightTop = leftTop.clone();
  rightTop.position.x = 6.6;

  // Officer glass booth partition
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.1, 0.08),
    mat(0xe0f2fe, { transparent: true, opacity: 0.45, roughness: 0.1 })
  );
  glass.position.set(-3.2, 1.75, 2.1);
  group.add(leftDesk, leftTop, rightDesk, rightTop, glass);

  // Swinging Immigration Gate (door unlocks on obj_sg_immigration)
  const gatePivot = new THREE.Group();
  gatePivot.position.set(-1.95, 0, 2.1);
  const gateBar = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.1, 0.16), mat(0xef4444, { emissive: 0xef4444, emissiveIntensity: 0.25 }));
  gateBar.position.set(1.95, 0.72, 0);
  gateBar.castShadow = true;
  const gateStripe = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 0.2), mat(0xfef08a));
  gateStripe.position.set(1.95, 0.72, 0);
  gatePivot.add(gateBar, gateStripe);
  group.add(gatePivot);
  animated.doors.push({
    pivot: gatePivot,
    unlockedBy: 'obj_sg_immigration',
    openRotY: -Math.PI * 0.48,
    barMesh: gateBar,
  });

  // SG Arrival Card stand
  const stand = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.25, 0.9), mat(0x0284c7));
  stand.position.set(4.9, 0.62, 6.0);
  stand.castShadow = true;
  const cardStack = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.5), mat(0xfef9c3));
  cardStack.position.set(4.9, 1.32, 6.0);
  cardStack.userData = { interactableId: 'prop_sg_arrival_stand' };
  stand.userData = { interactableId: 'prop_sg_arrival_stand' };
  group.add(stand, cardStack);

  // Two Baggage Carousels (Belt 3 left, Belt 5 right)
  const buildCarousel = (cx, cz, labelColor, bagColor, id) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.6, 2.2), mat(0x1e293b));
    base.position.set(cx, 0.3, cz);
    base.castShadow = true;
    base.userData = { interactableId: id };
    const belt = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 1.8), mat(0x475569));
    belt.position.set(cx, 0.66, cz);
    belt.userData = { interactableId: id };
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.08, 0.18, 2.28), mat(labelColor));
    stripe.position.set(cx, 0.22, cz);

    const bagOrbit = new THREE.Group();
    bagOrbit.position.set(cx, 0.95, cz);
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.54, 0.42), mat(bagColor));
    bag.position.set(1.1, 0, 0);
    bag.castShadow = true;
    bag.userData = { interactableId: id };
    const bag2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.38), mat(0x94a3b8));
    bag2.position.set(-1.1, 0, 0);
    bag2.castShadow = true;
    bagOrbit.add(bag, bag2);

    group.add(base, belt, stripe, bagOrbit);
    animated.carousels.push({ orbit: bagOrbit, baseZ: cz, id });
  };
  buildCarousel(-6.2, -4.7, 0x64748b, 0xf97316, 'prop_sg_belt_3');
  buildCarousel(6.0, -4.7, 0x10b981, 0x2563eb, 'prop_sg_belt_5');

  // Portal to MRT
  addPortalArch(group, 0, -10.2, 0x10b981, 'portal_sg_to_mrt');
}

function buildMrtZone(group, animated) {
  addTiledFloor(group, 26, 22, '#dbeafe', '#eff6ff', 2.0);
  addPerimeterCurb(group, 26, 22, '#64748b');

  // Yellow tactile safety line near platform edge
  const safetyLine = new THREE.Mesh(new THREE.BoxGeometry(24, 0.04, 0.4), mat(0xfacc15));
  safetyLine.position.set(0, 0.03, -6.5);
  group.add(safetyLine);

  // MRT Track Pit & Sleek Train Car
  const trackBed = new THREE.Mesh(new THREE.BoxGeometry(25, 0.16, 3.6), mat(0x1e293b));
  trackBed.position.set(0, 0.02, -9.2);
  group.add(trackBed);

  const trainGroup = new THREE.Group();
  const trainBody = new THREE.Mesh(new THREE.BoxGeometry(16, 2.5, 2.3), mat(0xf8fafc, { roughness: 0.35 }));
  trainBody.position.set(0, 1.4, -9.0);
  trainBody.castShadow = true;
  const redBand = new THREE.Mesh(new THREE.BoxGeometry(16.05, 0.36, 2.34), mat(0xdc2626));
  redBand.position.set(0, 1.05, -9.0);
  const winMat = mat(0x0ea5e9, { roughness: 0.15, emissive: 0x0284c7, emissiveIntensity: 0.2 });
  for (let wx = -5.6; wx <= 5.6; wx += 2.8) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.8, 2.36), winMat);
    win.position.set(wx, 1.75, -9.0);
    trainGroup.add(win);
  }
  trainGroup.add(trainBody, redBand);
  group.add(trainGroup);
  animated.trainGroup = trainGroup;

  // Fare Gate Wall (split around x=0)
  const wallMat = mat(0x334155);
  const barrierL = new THREE.Mesh(new THREE.BoxGeometry(9.8, 1.05, 0.5), wallMat);
  barrierL.position.set(-7.0, 0.52, 0.95);
  barrierL.castShadow = true;
  const barrierR = barrierL.clone();
  barrierR.position.x = 7.0;
  group.add(barrierL, barrierR);

  // Fare Gate Reader Pillars & Glass Flaps
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, 1.1), mat(0x0284c7));
  pillarL.position.set(-2.0, 0.62, 0.95);
  pillarL.userData = { interactableId: 'prop_mrt_gate' };
  const pillarR = pillarL.clone();
  pillarR.position.x = 2.0;
  group.add(pillarL, pillarR);

  const flapPivot = new THREE.Group();
  flapPivot.position.set(-1.75, 0, 0.95);
  const flap = new THREE.Mesh(
    new THREE.BoxGeometry(3.5, 0.92, 0.14),
    mat(0xef4444, { transparent: true, opacity: 0.85, emissive: 0xef4444, emissiveIntensity: 0.2 })
  );
  flap.position.set(1.75, 0.58, 0);
  flap.userData = { interactableId: 'prop_mrt_gate' };
  flapPivot.add(flap);
  group.add(flapPivot);
  animated.doors.push({
    pivot: flapPivot,
    unlockedBy: 'obj_sg_mrt_gate',
    openRotY: -Math.PI * 0.48,
    barMesh: flap,
  });

  // Blue EZ-Link Ticket Machine Kiosk
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 1.1), mat(0x2563eb));
  kiosk.position.set(-5.8, 1.1, 5.3);
  kiosk.castShadow = true;
  kiosk.userData = { interactableId: 'prop_mrt_kiosk' };
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.85), mat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.45 }));
  screen.position.set(-5.8, 1.45, 5.87);
  screen.userData = { interactableId: 'prop_mrt_kiosk' };
  group.add(kiosk, screen);

  // No Durian sign post
  const durianPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.9, 8), mat(0x64748b));
  durianPost.position.set(-8.8, 0.95, 1.8);
  const durianBoard = new THREE.Mesh(new THREE.CircleGeometry(0.55, 18), mat(0xef4444));
  durianBoard.position.set(-8.8, 2.1, 1.85);
  durianBoard.userData = { interactableId: 'prop_mrt_no_durian' };
  const durianInner = new THREE.Mesh(new THREE.CircleGeometry(0.42, 18), mat(0xffffff));
  durianInner.position.set(-8.8, 2.1, 1.87);
  group.add(durianPost, durianBoard, durianInner);

  // Platform A (wrong) & Platform B (portal to hotel) pads
  addPortalArch(group, -6.4, -5.6, 0x64748b, 'prop_mrt_plat_a');
  addPortalArch(group, 6.4, -5.6, 0xef4444, 'portal_sg_to_hotel');
  addPortalArch(group, 0, 10.1, 0x0284c7, 'portal_mrt_back_airport');
}

function buildHotelZone(group, animated) {
  addTiledFloor(group, 26, 22, '#e0e7ff', '#f5f3ff', 2.0);
  addPerimeterCurb(group, 26, 22, '#6366f1');

  // Waterfront plaza tile strip on left
  const plazaWater = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 22), mat(0x0ea5e9, { roughness: 0.25 }));
  plazaWater.rotation.x = -Math.PI / 2;
  plazaWater.position.set(-8.8, 0.015, -1.2);
  plazaWater.visible = false;

  // Merlion Fountain Basin + Stylized Merlion Statue
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.65, 24), mat(0x0284c7));
  basin.position.set(-6.4, 0.32, -0.2);
  basin.receiveShadow = true;
  basin.userData = { interactableId: 'prop_merlion_statue' };
  const waterSurface = new THREE.Mesh(new THREE.CircleGeometry(2.05, 24), mat(0x38bdf8, { roughness: 0.15, emissive: 0x0284c7, emissiveIntensity: 0.2 }));
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.set(-6.4, 0.66, -0.2);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 1.0, 14), mat(0xcbd5e1));
  plinth.position.set(-6.4, 1.0, -0.2);
  const lionBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.65, 1.2, 8, 14), mat(0xf8fafc));
  lionBody.position.set(-6.4, 2.2, -0.2);
  lionBody.castShadow = true;
  lionBody.userData = { interactableId: 'prop_merlion_statue' };
  const lionHead = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 14), mat(0xf1f5f9));
  lionHead.position.set(-6.15, 3.15, 0.1);
  lionHead.castShadow = true;
  const spray = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 1.7, 10),
    mat(0xe0f2fe, { transparent: true, opacity: 0.72, emissive: 0x38bdf8, emissiveIntensity: 0.35 })
  );
  spray.position.set(-5.3, 2.5, 0.5);
  spray.rotation.z = -1.15;
  group.add(basin, waterSurface, plinth, lionBody, lionHead, spray);
  animated.waterMeshes.push(spray);

  // Palm / garden trees
  addTree(group, -10.5, -7.8, 0x10b981, 1.15);
  addTree(group, -10.2, 3.4, 0x059669, 0.95);
  addTree(group, 10.6, -7.6, 0x10b981, 1.0);

  // Marina Hotel Lobby Carpet
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 11.5), mat(0x7c3aed, { roughness: 0.95 }));
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(5.2, 0.025, 0.5);
  group.add(carpet);

  // Reception Desk
  const desk = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.18, 1.3), mat(0x312e81));
  desk.position.set(4.7, 0.59, -0.85);
  desk.castShadow = true;
  desk.userData = { interactableId: 'npc_hotel_mei' };
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.12, 1.44), mat(0xfbbf24, { metalness: 0.35 }));
  deskTop.position.set(4.7, 1.22, -0.85);
  group.add(desk, deskTop);

  // Gold Luggage Rack next to Raj
  const rackBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 1.5), mat(0xf59e0b, { metalness: 0.4 }));
  rackBase.position.set(9.5, 0.09, 3.0);
  const archFrame = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.06, 8, 18, Math.PI), mat(0xfbbf24, { metalness: 0.5 }));
  archFrame.position.set(9.5, 1.4, 3.0);
  const stackedBag = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 0.48), mat(0x1d4ed8));
  stackedBag.position.set(9.5, 0.46, 3.0);
  stackedBag.castShadow = true;
  group.add(rackBase, archFrame, stackedBag);

  // Portals
  addPortalArch(group, 4.7, -9.8, 0xf59e0b, 'portal_sg_to_hawker');
  addPortalArch(group, -11.5, 7.2, 0x0ea5e9, 'portal_hotel_back_mrt');
}

function buildHawkerZone(group, animated) {
  addTiledFloor(group, 26, 22, '#fef3c7', '#fde68a', 2.0);
  addPerimeterCurb(group, 26, 22, '#b45309');

  const buildStall = (sx, sz, awningColor, bodyColor, id) => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.3, 2.2), mat(bodyColor));
    body.position.set(sx, 0.65, sz);
    body.castShadow = true;
    body.userData = { interactableId: id };
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 2.4), mat(0xfefce8));
    top.position.set(sx, 1.36, sz);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.45, 2.8), mat(awningColor));
    roof.position.set(sx, 3.65, sz + 0.15);
    roof.castShadow = true;
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8), mat(0x475569));
    postL.position.set(sx - 2.1, 2.5, sz + 0.9);
    const postR = postL.clone();
    postR.position.x = sx + 2.1;
    group.add(body, top, roof, postL, postR);
  };

  buildStall(-8.0, -7.3, 0xb91c1c, 0x7f1d1d, 'npc_hawker_lim');
  buildStall(0, -7.3, 0xc2410c, 0x7c2d12, 'prop_stall_laksa');
  buildStall(8.0, -7.3, 0x047857, 0x064e3b, 'npc_hawker_auntie');

  // Hanging red & gold lanterns
  for (let lx = -9; lx <= 9; lx += 3.6) {
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 12, 12),
      mat(lx % 7.2 === 0 ? 0xfbbf24 : 0xef4444, { emissive: 0xf59e0b, emissiveIntensity: 0.45 })
    );
    lantern.position.set(lx, 4.1, -3.2);
    group.add(lantern);
    animated.lanterns.push({ mesh: lantern, phase: lx * 0.6 });
  }

  // Dining tables (Table 2 has Chope tissue packet; Table 4 has Alex!)
  const buildTable = (tx, tz, hasTissue, id) => {
    const table = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.14, 18), mat(0x92400e));
    table.position.set(tx, 0.85, tz);
    table.castShadow = true;
    table.receiveShadow = true;
    table.userData = { interactableId: id };
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 0.85, 12), mat(0x451a03));
    leg.position.set(tx, 0.42, tz);
    group.add(table, leg);

    for (const ang of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 12), mat(0xdc2626));
      stool.position.set(tx + Math.cos(ang) * 1.45, 0.25, tz + Math.sin(ang) * 1.45);
      stool.castShadow = true;
      group.add(stool);
    }

    if (hasTissue) {
      const tissue = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.28), mat(0xf8fafc, { emissive: 0x38bdf8, emissiveIntensity: 0.15 }));
      tissue.position.set(tx + 0.15, 1.0, tz);
      tissue.rotation.y = 0.35;
      tissue.userData = { interactableId: id };
      group.add(tissue);
    }
  };
  buildTable(-5.6, 1.4, true, 'prop_chope_table');
  buildTable(5.6, 1.4, false, 'npc_hawker_alex');

  addTree(group, -11.0, 7.6, 0x10b981, 0.9);
  addTree(group, 11.0, 7.6, 0x059669, 0.9);

  addPortalArch(group, 0, 10.1, 0x6366f1, 'portal_hawker_back_hotel');
}

export function buildZone3D(zone) {
  const group = new THREE.Group();
  const animated = {
    waterMeshes: [],
    doors: [],
    carousels: [],
    lanterns: [],
    questRings: [],
    trainGroup: null,
  };
  const labelAnchors = [];
  const npcMeshes = new Map();

  if (zone.id === 'sg_zone_airport') buildAirportZone(group, animated);
  else if (zone.id === 'sg_zone_mrt') buildMrtZone(group, animated);
  else if (zone.id === 'sg_zone_hotel') buildHotelZone(group, animated);
  else buildHawkerZone(group, animated);

  // 3D English Signboards
  for (const sign of zone.signs || []) {
    addSignBoard(group, sign);
  }

  // NPCs, glowing interaction rings & floating label anchors
  for (const obj of zone.interactables || []) {
    const ringColor = obj.kind === 'portal' ? 0x22c55e : obj.kind === 'npc' ? 0x2563eb : 0xf59e0b;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.92, 24),
      new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(obj.x, 0.05, obj.z);
    ring.userData = { interactableId: obj.id };
    group.add(ring);

    animated.questRings.push({
      mesh: ring,
      obj,
      baseScale: 1,
    });

    if (obj.kind === 'npc') {
      const npc = createChibi3D({ isNpc: true, npcRole: obj.npcRole });
      npc.position.set(obj.x, 0, obj.z);
      npc.rotation.y = obj.rotY ?? 0;
      npc.traverse((child) => {
        if (child.isMesh) child.userData.interactableId = obj.id;
      });
      group.add(npc);
      npcMeshes.set(obj.id, npc);
    }

    labelAnchors.push({
      id: obj.id,
      obj,
      worldPos: new THREE.Vector3(
        obj.x,
        obj.kind === 'npc' ? 2.55 : obj.kind === 'portal' ? 3.55 : 2.15,
        obj.z
      ),
    });
  }

  return {
    group,
    animated,
    labelAnchors,
    npcMeshes,
  };
}
