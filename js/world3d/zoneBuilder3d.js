import * as THREE from '../vendor/three.module.min.js';
import { createCharacter3D, getToonGradientMap } from './character3d.js';

function toon(color, opts = {}) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  });
}

function stdMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.65,
    metalness: opts.metalness ?? 0.08,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    depthWrite: opts.depthWrite ?? true,
  });
}

function makeSignTexture(title, subtitle, bg = '#0f172a', fg = '#f8fafc') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top sheen
  const sheen = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(255,255,255,0.48)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 48px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
  ctx.fillText(title || '', canvas.width / 2, subtitle ? 96 : 128, canvas.width - 72);

  if (subtitle) {
    ctx.globalAlpha = 0.94;
    ctx.font = '600 31px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subtitle, canvas.width / 2, 174, canvas.width - 72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSkyTexture(isDark) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  if (isDark) {
    g.addColorStop(0.0, '#070b1a');
    g.addColorStop(0.38, '#102145');
    g.addColorStop(0.56, '#133a5e');
    g.addColorStop(0.75, '#0f172a');
    g.addColorStop(1.0, '#090d16');
  } else {
    g.addColorStop(0.0, '#2b7de9');
    g.addColorStop(0.34, '#60b8f8');
    g.addColorStop(0.50, '#bae6fd');
    g.addColorStop(0.58, '#fef3c7'); // Golden-hour horizon kiss
    g.addColorStop(0.75, '#dbeafe');
    g.addColorStop(1.0, '#bfdbfe');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  if (isDark) {
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (let i = 0; i < 160; i += 1) {
      const sx = (i * 97.3) % 512;
      const sy = (i * 43.7) % 240;
      const r = (i % 5 === 0) ? 1.8 : 0.9;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Glowing moon
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(380, 128, 18, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Soft sun halo
    const sunGrad = ctx.createRadialGradient(390, 200, 8, 390, 200, 110);
    sunGrad.addColorStop(0, 'rgba(255,251,235,0.95)');
    sunGrad.addColorStop(0.3, 'rgba(253,224,71,0.45)');
    sunGrad.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, 512, 512);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeWaterfallTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
  baseGrad.addColorStop(0, 'rgba(186, 230, 253, 0.72)');
  baseGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.56)');
  baseGrad.addColorStop(1, 'rgba(224, 242, 254, 0.85)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 65; i += 1) {
    const x = (i * 19.7) % 256;
    const y = (i * 53.1) % 512;
    const w = 2 + (i % 4) * 1.6;
    const h = 48 + (i % 5) * 28;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.75)' : 'rgba(125,211,252,0.55)';
    ctx.fillRect(x, y, w, h);
    if (y + h > 512) ctx.fillRect(x, y - 512, w, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTiledTexture(colorA, colorB, strokeColor = 'rgba(15,23,42,0.08)', repeatX = 12, repeatY = 12) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.moveTo(128, 0); ctx.lineTo(128, 256);
  ctx.moveTo(0, 128); ctx.lineTo(256, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWoodTexture(repeatX = 6, repeatY = 6) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#92400e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#a16207' : '#854d0e';
    ctx.fillRect(0, i * 32, 256, 30);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, i * 32 + 30, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addPalmTree(group, x, z, scale = 1.0) {
  const t = new THREE.Group();
  const trunkMat = toon(0x7c5338);
  const segs = 4;
  for (let i = 0; i < segs; i += 1) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16 - i * 0.02, 0.2 - i * 0.02, 1.35, 7),
      trunkMat
    );
    seg.position.set(i * 0.05, 0.65 + i * 1.25, 0);
    seg.rotation.z = -0.05;
    seg.castShadow = true;
    t.add(seg);
  }
  const crownTop = new THREE.Group();
  crownTop.position.set(0.18, 5.2, 0);
  const frondMat = toon(0x16a34a, { side: THREE.DoubleSide });
  const frondLightMat = toon(0x22c55e, { side: THREE.DoubleSide });
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.8, 4), i % 2 === 0 ? frondMat : frondLightMat);
    frond.scale.set(1.0, 1.0, 0.22);
    frond.position.set(Math.cos(ang) * 1.15, -0.15, Math.sin(ang) * 1.15);
    frond.rotation.order = 'YXZ';
    frond.rotation.y = -ang + Math.PI / 2;
    frond.rotation.x = 1.28;
    frond.castShadow = true;
    crownTop.add(frond);
  }
  t.add(crownTop);
  t.position.set(x, 0, z);
  t.scale.setScalar(scale);
  group.add(t);
  return t;
}

function addBushCluster(group, x, z, scale = 1.0, flowerColor = null) {
  const b = new THREE.Group();
  const m1 = toon(0x15803d);
  const m2 = toon(0x22c55e);
  const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 1), m1);
  p1.position.y = 0.5;
  p1.castShadow = true;
  const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 8), m2);
  p2.position.set(0.45, 0.42, 0.22);
  const p3 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), m2);
  p3.position.set(-0.42, 0.36, -0.15);
  b.add(p1, p2, p3);
  if (flowerColor) {
    const fm = toon(flowerColor, { emissive: flowerColor, emissiveIntensity: 0.12 });
    for (let i = 0; i < 4; i += 1) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), fm);
      fl.position.set((i - 1.5) * 0.25, 0.85 + (i % 2) * 0.16, Math.sin(i * 2) * 0.25);
      b.add(fl);
    }
  }
  b.position.set(x, 0, z);
  b.scale.setScalar(scale);
  group.add(b);
}

function addSignBoard(group, sign, addPillars = true) {
  const tex = makeSignTexture(sign.title, sign.subtitle, sign.bg, sign.fg);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(sign.w, sign.h, 0.16),
    [
      stdMat(0x1e293b), stdMat(0x1e293b), stdMat(0x1e293b), stdMat(0x1e293b),
      new THREE.MeshBasicMaterial({ map: tex }),
      new THREE.MeshBasicMaterial({ map: tex }),
    ]
  );
  board.position.set(sign.x, sign.y, sign.z);
  board.castShadow = true;
  group.add(board);

  if (addPillars) {
    const pillarMat = stdMat(0x334155, { metalness: 0.45, roughness: 0.35 });
    const h = sign.y - sign.h / 2;
    if (h > 0.2) {
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, h, 8), pillarMat);
      pL.position.set(sign.x - sign.w * 0.38, h / 2, sign.z);
      const pR = pL.clone();
      pR.position.x = sign.x + sign.w * 0.38;
      group.add(pL, pR);
    }
  }
}

function addLampPost(group, x, z, glowMeshes) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.8, 8), stdMat(0x1e293b, { metalness: 0.5 }));
  post.position.set(x, 1.9, z);
  post.castShadow = true;
  const bulbMat = stdMat(0xfef08a, { emissive: 0xfde047, emissiveIntensity: 0.4 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), bulbMat);
  bulb.position.set(x, 3.95, z);
  glowMeshes.push(bulbMat);
  group.add(post, bulb);
}

function addBench(group, x, z, rotY = 0) {
  const b = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 0.9), stdMat(0xb45309, { roughness: 0.72 }));
  seat.position.y = 0.52;
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.55, 0.12), stdMat(0x92400e));
  back.position.set(0, 0.85, -0.38);
  const legMat = stdMat(0x334155, { metalness: 0.5 });
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.7), legMat);
  legL.position.set(-1.35, 0.26, 0);
  const legR = legL.clone();
  legR.position.x = 1.35;
  b.add(seat, back, legL, legR);
  b.position.set(x, 0, z);
  b.rotation.y = rotY;
  group.add(b);
}

function buildOvalCarousel(group, cx, cz, beltLabel, accentHex, animatedSuitcases) {
  const c = new THREE.Group();
  c.position.set(cx, 0, cz);

  // Inner stainless steel island
  const inner = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.95, 6.2), stdMat(0x94a3b8, { metalness: 0.55, roughness: 0.3 }));
  inner.position.y = 0.475;
  inner.castShadow = true;
  inner.receiveShadow = true;

  // Rounded dark belt ends + straight sides
  const beltMat = stdMat(0x1e293b, { roughness: 0.88 });
  const beltBox = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.62, 6.4), beltMat);
  beltBox.position.y = 0.31;
  beltBox.receiveShadow = true;
  const endN = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 0.62, 20), beltMat);
  endN.position.set(0, 0.31, -3.2);
  const endS = endN.clone();
  endS.position.z = 3.2;

  // Glowing accent trim ring
  const trimMat = stdMat(accentHex, { emissive: accentHex, emissiveIntensity: 0.32 });
  const trim = new THREE.Mesh(new THREE.BoxGeometry(5.92, 0.08, 6.45), trimMat);
  trim.position.y = 0.63;

  // Central steel dispenser arch
  const arch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 2.2), stdMat(0x334155, { metalness: 0.5 }));
  arch.position.y = 1.6;
  arch.castShadow = true;

  c.add(beltBox, endN, endS, inner, trim, arch);
  group.add(c);

  // Circulating 3D suitcases traveling around oval loop
  const bagColors = [0x2563eb, 0xef4444, 0xf59e0b, 0x10b981, 0x8b5cf6];
  for (let i = 0; i < 5; i += 1) {
    const bag = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.44, 0.92),
      toon(bagColors[(i + (beltLabel === '5' ? 0 : 2)) % bagColors.length])
    );
    body.castShadow = true;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.08), stdMat(0x0f172a));
    handle.position.set(0, 0.26, 0.28);
    // Highlight the player's blue suitcase on Belt 5
    if (beltLabel === '5' && i === 0) {
      body.material.color.setHex(0x0ea5e9);
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.04), stdMat(0xfde047, { emissive: 0xfacc15, emissiveIntensity: 0.5 }));
      tag.position.set(0, 0.24, -0.35);
      bag.add(tag);
    }
    bag.add(body, handle);
    bag.position.y = 0.86;
    c.add(bag);
    animatedSuitcases.push({
      mesh: bag,
      t: i / 5,
      speed: beltLabel === '5' ? 0.075 : -0.068,
      rx: 2.35,
      rz: 3.65,
    });
  }
}

export function buildZone3D(zone, worldState, isDark = false) {
  const group = new THREE.Group();
  const interactableMeshes = new Map();
  const questBadges = new Map();
  const glowMeshes = [];
  const animatedSuitcases = [];
  const cloudGroups = [];
  const skylineWindowMats = [];
  let skyMesh = null;
  let domeGlassMat = null;
  let waterfallTex = null;
  let mistPoolMat = null;
  let rippleRings = [];
  let gateLeft = null;
  let gateRight = null;
  let gateOpenProgress = 0;

  // === 1. Sky Dome ===
  const skyMat = new THREE.MeshBasicMaterial({ map: makeSkyTexture(isDark), side: THREE.BackSide, fog: false });
  skyMesh = new THREE.Mesh(new THREE.SphereGeometry(185, 24, 16), skyMat);
  group.add(skyMesh);

  // === 2. Drifting Stylized Clouds ===
  const cloudMat = new THREE.MeshBasicMaterial({
    color: isDark ? 0x334155 : 0xffffff,
    transparent: true,
    opacity: isDark ? 0.28 : 0.82,
    fog: false,
  });
  for (let i = 0; i < 12; i += 1) {
    const cg = new THREE.Group();
    const ang = (i / 12) * Math.PI * 2;
    const dist = 62 + (i % 3) * 18;
    cg.position.set(Math.cos(ang) * dist, 34 + (i % 4) * 5, Math.sin(ang) * dist);
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(4.2, 10, 8), cloudMat);
    p1.scale.set(1.8, 0.65, 1.0);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(3.2, 10, 8), cloudMat);
    p2.position.set(3.8, -0.6, 0.8);
    p2.scale.set(1.5, 0.6, 1.0);
    const p3 = new THREE.Mesh(new THREE.SphereGeometry(2.8, 10, 8), cloudMat);
    p3.position.set(-3.6, -0.8, -0.6);
    p3.scale.set(1.4, 0.55, 1.0);
    cg.add(p1, p2, p3);
    cg.userData = { speed: 0.9 + (i % 3) * 0.45, angle: ang };
    group.add(cg);
    cloudGroups.push(cg);
  }

  // === 3. Distant Singapore Skyline Ring ===
  const skylineColors = [0x64748b, 0x475569, 0x334155];
  for (let i = 0; i < 24; i += 1) {
    const ang = (i / 24) * Math.PI * 2;
    const dist = 76 + (i % 3) * 12;
    const h = 18 + (i * 13) % 34;
    const w = 7 + (i % 4) * 2.5;
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, w),
      stdMat(skylineColors[i % skylineColors.length], { roughness: 0.5, metalness: 0.35 })
    );
    tower.position.set(Math.cos(ang) * dist, h / 2 - 1, Math.sin(ang) * dist);
    tower.lookAt(0, h / 2 - 1, 0);
    group.add(tower);

    // Subtle lit window bands
    const winMat = new THREE.MeshBasicMaterial({
      color: isDark ? 0xfde68a : 0xe0f2fe,
      transparent: true,
      opacity: isDark ? 0.55 : 0.25,
    });
    skylineWindowMats.push(winMat);
    const winStrip = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.72, h * 0.68), winMat);
    winStrip.position.set(0, 1.2, w / 2 + 0.05);
    tower.add(winStrip);
  }

  // === 4. Expansive 96m x 96m Ground & Sub-Area Pavements ===
  // Base sunlit marble floor for interior airport footprint
  const marbleTex = makeTiledTexture('#f8fafc', '#e2e8f0', 'rgba(15,23,42,0.06)', 16, 12);
  const concourseFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 64),
    stdMat(0xffffff, { roughness: 0.42, metalness: 0.06 })
  );
  concourseFloor.material.map = marbleTex;
  concourseFloor.rotation.x = -Math.PI / 2;
  concourseFloor.position.set(0, 0, 16);
  concourseFloor.receiveShadow = true;
  concourseFloor.name = 'ground_floor';
  group.add(concourseFloor);

  // Khu E: Lush tropical outdoor lawn + bright granite promenade
  const grassTex = makeTiledTexture('#4ade80', '#22c55e', 'rgba(21,128,61,0.12)', 18, 8);
  const plazaGrass = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 36),
    stdMat(0xffffff, { roughness: 0.92, metalness: 0 })
  );
  plazaGrass.material.map = grassTex;
  plazaGrass.rotation.x = -Math.PI / 2;
  plazaGrass.position.set(0, 0.005, -30);
  plazaGrass.receiveShadow = true;
  plazaGrass.name = 'ground_floor';
  group.add(plazaGrass);

  // Main grand stone boulevard connecting Concourse -> Rain Vortex -> MRT Plaza
  const stoneTex = makeTiledTexture('#f1f5f9', '#cbd5e1', 'rgba(15,23,42,0.09)', 4, 18);
  const mainWalkway = new THREE.Mesh(
    new THREE.PlaneGeometry(10.5, 86),
    stdMat(0xffffff, { roughness: 0.55 })
  );
  mainWalkway.material.map = stoneTex;
  mainWalkway.rotation.x = -Math.PI / 2;
  mainWalkway.position.set(0, 0.02, -2);
  mainWalkway.receiveShadow = true;
  group.add(mainWalkway);

  // Cross-hallway carpet linking Khu B (Immigration) <-> Khu C (Vortex) <-> Khu D (Baggage)
  const crossWalk = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 6.2),
    stdMat(0x0ea5e9, { roughness: 0.65, transparent: true, opacity: 0.2 })
  );
  crossWalk.rotation.x = -Math.PI / 2;
  crossWalk.position.set(0, 0.022, 13.5);
  group.add(crossWalk);

  // Emerald welcome carpet straight from Spawn to Vortex entrance
  const welcomeCarpet = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 22),
    stdMat(0x059669, { roughness: 0.85 })
  );
  welcomeCarpet.rotation.x = -Math.PI / 2;
  welcomeCarpet.position.set(0, 0.026, 29);
  welcomeCarpet.receiveShadow = true;
  group.add(welcomeCarpet);

  // Subtle gold perimeter borders along carpet
  const goldStripL = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 22), stdMat(0xfbbf24));
  goldStripL.rotation.x = -Math.PI / 2;
  goldStripL.position.set(-1.9, 0.028, 29);
  const goldStripR = goldStripL.clone();
  goldStripR.position.x = 1.9;
  group.add(goldStripL, goldStripR);

  // Low modern glass perimeter railing around the 96m x 96m district
  const railGlassMat = stdMat(0xbae6fd, { transparent: true, opacity: 0.35, roughness: 0.15, metalness: 0.2 });
  const railPostMat = stdMat(0x475569, { metalness: 0.5 });
  const addFence = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(len, 1.1, 0.14), railGlassMat);
    panel.position.set((x1 + x2) / 2, 0.55, (z1 + z2) / 2);
    panel.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.22), railPostMat);
    rail.position.set((x1 + x2) / 2, 1.12, (z1 + z2) / 2);
    rail.rotation.y = panel.rotation.y;
    group.add(panel, rail);
  };
  addFence(-46.5, 46.5, 46.5, 46.5);
  addFence(-46.5, -46.5, 46.5, -46.5);
  addFence(-46.5, -46.5, -46.5, 46.5);
  addFence(46.5, -46.5, 46.5, 46.5);

  // === 5. KHU A: ARRIVAL CONCOURSE ARCHITECTURE ===
  // Grand Welcome Gantry overhead
  const gantryMat = stdMat(0x1e293b, { metalness: 0.55, roughness: 0.3 });
  const gPillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 6.2, 12), gantryMat);
  gPillarL.position.set(-5.2, 3.1, 24.5);
  gPillarL.castShadow = true;
  const gPillarR = gPillarL.clone();
  gPillarR.position.x = 5.2;
  group.add(gPillarL, gPillarR);

  // Arrival Card Blue E-Kiosk
  const kioskBase = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.3, 1.4), stdMat(0x0369a1, { roughness: 0.35, metalness: 0.3 }));
  kioskBase.position.set(9.5, 1.15, 29.0);
  kioskBase.castShadow = true;
  const kioskScreenMat = stdMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.55 });
  glowMeshes.push(kioskScreenMat);
  const kioskScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), kioskScreenMat);
  kioskScreen.position.set(8.6, 1.45, 29.72);
  const kioskScreen2 = kioskScreen.clone();
  kioskScreen2.position.x = 10.4;
  group.add(kioskBase, kioskScreen, kioskScreen2);

  // SIM & Currency Exchange Booth
  const simBooth = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.25, 3.8), stdMat(0xf8fafc, { roughness: 0.4 }));
  simBooth.position.set(-18.8, 0.625, 32.2);
  simBooth.castShadow = true;
  const simTop = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.14, 4.0), stdMat(0x5b21b6));
  simTop.position.set(-18.8, 1.28, 32.2);
  const simGlass = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.6, 0.12), railGlassMat);
  simGlass.position.set(-18.8, 2.15, 34.0);
  const simRoof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.45, 4.4), stdMat(0x4c1d95));
  simRoof.position.set(-18.8, 3.4, 32.2);
  group.add(simBooth, simTop, simGlass, simRoof);

  // Concourse Seating Benches & Decorative Palms
  addBench(group, 15.8, 34.8, 0);
  addBench(group, -9.5, 37.0, 0);
  addBench(group, 9.5, 37.0, 0);
  addPalmTree(group, -16.5, 40.5, 0.95);
  addPalmTree(group, 16.5, 40.5, 0.95);
  addPalmTree(group, -15.5, 24.0, 0.88);
  addPalmTree(group, 15.5, 24.0, 0.88);

  // === 6. KHU B: IMMIGRATION HALL (WEST-CENTRAL) ===
  const immDeskMat = stdMat(0xf8fafc, { roughness: 0.4 });
  const immTopMat = stdMat(0x065f46, { roughness: 0.4, metalness: 0.15 });
  // Left & Right Immigration Booth counters leaving central dual sliding gate open at [-27.2, -22.8]
  const deskL = new THREE.Mesh(new THREE.BoxGeometry(14.5, 1.22, 2.6), immDeskMat);
  deskL.position.set(-34.6, 0.61, 0.4);
  deskL.castShadow = true;
  const topL = new THREE.Mesh(new THREE.BoxGeometry(14.7, 0.14, 2.8), immTopMat);
  topL.position.set(-34.6, 1.25, 0.4);
  const deskR = new THREE.Mesh(new THREE.BoxGeometry(8.1, 1.22, 2.6), immDeskMat);
  deskR.position.set(-18.6, 0.61, 0.4);
  deskR.castShadow = true;
  const topR = new THREE.Mesh(new THREE.BoxGeometry(8.3, 0.14, 2.8), immTopMat);
  topR.position.set(-18.6, 1.25, 0.4);
  group.add(deskL, topL, deskR, topR);

  // Glass booths + glowing LED status pillars
  const ledGreenMat = stdMat(0x10b981, { emissive: 0x10b981, emissiveIntensity: 0.6 });
  glowMeshes.push(ledGreenMat);
  for (const bx of [-38, -33, -28.8, -19.5]) {
    const boothGlass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, 2.4), railGlassMat);
    boothGlass.position.set(bx, 2.2, 0.4);
    const ledPillar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.28), stdMat(0x1e293b));
    ledPillar.position.set(bx, 1.6, 1.9);
    const ledCap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, 0.32), ledGreenMat);
    ledCap.position.set(bx, 3.35, 1.9);
    group.add(boothGlass, ledPillar, ledCap);
  }

  // Motorized Dual Sliding Glass Doors at Immigration Gate [-27.2, -22.8]
  const doorMat = stdMat(0x67e8f9, { transparent: true, opacity: 0.48, emissive: 0x06b6d4, emissiveIntensity: 0.25 });
  gateLeft = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.6, 0.16), doorMat);
  gateLeft.position.set(-26.08, 1.3, 0.4);
  gateRight = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.6, 0.16), doorMat);
  gateRight.position.set(-23.92, 1.3, 0.4);
  group.add(gateLeft, gateRight);

  // E-Gate biometric pillar
  const egatePillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 1.1), stdMat(0x0f172a));
  egatePillar.position.set(-18.4, 1.1, 8.4);
  egatePillar.castShadow = true;
  const egateGlow = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 0.08), kioskScreenMat);
  egateGlow.position.set(-18.4, 1.6, 8.98);
  group.add(egatePillar, egateGlow);

  // === 7. KHU C: JEWEL RAIN VORTEX ATRIUM (CENTERPIECE 18m DOME) ===
  const vortexCenter = new THREE.Group();
  vortexCenter.position.set(0, 0, 0);
  group.add(vortexCenter);

  // Terraced circular garden rings surrounding the pool
  const ring1 = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 9.2, 0.22, 32), stdMat(0x16a34a, { roughness: 0.9 }));
  ring1.position.y = 0.11;
  ring1.receiveShadow = true;
  const woodBridgeDeck = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 0.26, 7.6),
    stdMat(0xffffff, { roughness: 0.72 })
  );
  woodBridgeDeck.material.map = makeWoodTexture(4, 3);
  woodBridgeDeck.position.set(0, 0.13, 8.4);
  woodBridgeDeck.receiveShadow = true;
  vortexCenter.add(ring1, woodBridgeDeck);

  // Glowing central mist pool basin
  const poolRim = new THREE.Mesh(new THREE.TorusGeometry(4.65, 0.34, 12, 36), stdMat(0xe2e8f0, { roughness: 0.35 }));
  poolRim.rotation.x = Math.PI / 2;
  poolRim.position.y = 0.36;
  const deckSignStand = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.95, 0.25), stdMat(0x0f172a, { roughness: 0.4 }));
  deckSignStand.position.set(0, 0.65, 6.8);
  deckSignStand.castShadow = true;
  const deckSignGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.62), stdMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.35 }));
  deckSignGlow.position.set(0, 0.72, 6.94);
  vortexCenter.add(deckSignStand, deckSignGlow);
  mistPoolMat = stdMat(0x38bdf8, {
    emissive: 0x06b6d4,
    emissiveIntensity: isDark ? 0.75 : 0.22,
    transparent: true,
    opacity: 0.86,
    roughness: 0.12,
    metalness: 0.25,
  });
  const poolSurface = new THREE.Mesh(new THREE.CircleGeometry(4.6, 32), mistPoolMat);
  poolSurface.rotation.x = -Math.PI / 2;
  poolSurface.position.y = 0.28;
  vortexCenter.add(poolRim, poolSurface);

  // Animated expanding ripple rings in the mist pool
  for (let i = 0; i < 3; i += 1) {
    const rr = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.15, 28),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    rr.rotation.x = -Math.PI / 2;
    rr.position.y = 0.32;
    rr.userData = { phase: i / 3 };
    vortexCenter.add(rr);
    rippleRings.push(rr);
  }

  // Massive Animated Cascading Rain Vortex Waterfall funnel (17.5m tall!)
  waterfallTex = makeWaterfallTexture();
  const waterfallMat = new THREE.MeshBasicMaterial({
    map: waterfallTex,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const waterfallCone = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 0.78, 17.5, 28, 1, true), waterfallMat);
  waterfallCone.position.y = 9.0;
  const waterfallCore = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.75, 17.5, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })
  );
  waterfallCore.position.y = 9.0;
  vortexCenter.add(waterfallCone, waterfallCore);

  // 18m Geodesic Glass Dome elevated cleanly on sculpted perimeter arches
  domeGlassMat = stdMat(isDark ? 0x0ea5e9 : 0xbae6fd, {
    transparent: true,
    opacity: isDark ? 0.18 : 0.22,
    roughness: 0.08,
    metalness: 0.35,
    emissive: isDark ? 0x0284c7 : 0x000000,
    emissiveIntensity: isDark ? 0.32 : 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const domeGeo = new THREE.SphereGeometry(13.8, 18, 10, 0, Math.PI * 2, 0.16, Math.PI * 0.42);
  const domeGlass = new THREE.Mesh(domeGeo, domeGlassMat);
  domeGlass.position.y = 6.2;
  const domeWire = new THREE.LineSegments(
    new THREE.WireframeGeometry(domeGeo),
    new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.48 })
  );
  domeWire.position.y = 6.2;
  vortexCenter.add(domeGlass, domeWire);

  // 6 sculpted white steel dome support columns arranged around ring (wide open South/North central sightlines!)
  const archColMat = stdMat(0xf1f5f9, { roughness: 0.3, metalness: 0.35 });
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 8.8, 10), archColMat);
    col.position.set(Math.cos(ang) * 12.6, 4.4, Math.sin(ang) * 12.6);
    col.castShadow = true;
    vortexCenter.add(col);
  }

  // Terraced tropical palms & pastel orchids around the Rain Vortex
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2 + 0.3;
    const px = Math.cos(ang) * 7.6;
    const pz = Math.sin(ang) * 7.6;
    if (pz > 4.2 && Math.abs(px) < 4.5) continue; // Keep south viewing deck open!
    addPalmTree(vortexCenter, px, pz, 0.85 + (i % 2) * 0.2);
    addBushCluster(vortexCenter, Math.cos(ang + 0.2) * 6.5, Math.sin(ang + 0.2) * 6.5, 0.9, i % 2 === 0 ? 0xf472b6 : 0xfef08a);
  }

  // === 8. KHU D: BAGGAGE CLAIM & CUSTOMS (EAST) ===
  buildOvalCarousel(group, 25.0, 2.0, '3', 0x3b82f6, animatedSuitcases);
  buildOvalCarousel(group, 37.0, 2.0, '5', 0x10b981, animatedSuitcases);

  // Lost & Found / Customs Counter
  const lfDesk = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.15, 1.9), stdMat(0xf8fafc));
  lfDesk.position.set(31.0, 0.575, -8.5);
  lfDesk.castShadow = true;
  const lfTop = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.14, 2.1), stdMat(0x0f766e));
  lfTop.position.set(31.0, 1.2, -8.5);
  group.add(lfDesk, lfTop);

  // Green / Red Customs Archways leading North to Zone E
  const archGreenL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.4, 0.8), stdMat(0x047857));
  archGreenL.position.set(26.5, 2.2, -12.6);
  const archGreenR = archGreenL.clone();
  archGreenR.position.x = 35.5;
  const archRed = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.4, 0.8), stdMat(0xb91c1c));
  archRed.position.set(42.0, 2.2, -12.6);
  group.add(archGreenL, archGreenR, archRed);

  // === 9. KHU E: OUTDOOR KAYA CAFÉ & MRT PLAZA (NORTH) ===
  // Palm boulevard lining the north promenade
  for (const bz of [-18.5, -26.5, -33.5]) {
    addPalmTree(group, -6.4, bz, 1.05);
    addPalmTree(group, 6.4, bz, 1.05);
    addLampPost(group, -5.6, bz + 3.2, glowMeshes);
    addLampPost(group, 5.6, bz + 3.2, glowMeshes);
  }
  addBushCluster(group, -10.5, -18.0, 1.2, 0xfbbf24);
  addBushCluster(group, 11.5, -18.0, 1.2, 0xf43f5e);
  addBushCluster(group, 16.5, -28.0, 1.3, 0xa78bfa);

  // Outdoor Kaya Toast & Kopi Café timber deck + pergola
  const cafeDeck = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.16, 12.5), stdMat(0xffffff, { roughness: 0.78 }));
  cafeDeck.material.map = makeWoodTexture(6, 5);
  cafeDeck.position.set(-14.0, 0.08, -27.2);
  cafeDeck.receiveShadow = true;
  group.add(cafeDeck);

  // Espresso bar counter
  const cafeBar = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.15, 2.0), stdMat(0x78350f));
  cafeBar.position.set(-14.0, 0.65, -30.2);
  cafeBar.castShadow = true;
  const cafeCounterTop = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.14, 2.3), stdMat(0xfef3c7));
  cafeCounterTop.position.set(-14.0, 1.25, -30.2);
  const cafeRoof = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.35, 4.8), stdMat(0x451a03));
  cafeRoof.position.set(-14.0, 3.8, -30.2);
  cafeRoof.castShadow = true;
  group.add(cafeBar, cafeCounterTop, cafeRoof);

  for (const px of [-18.2, -9.8]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.7, 8), stdMat(0x292524));
    p.position.set(px, 1.85, -31.8);
    const p2 = p.clone();
    p2.position.z = -28.6;
    group.add(p, p2);
  }

  // Striped café parasols + round outdoor tables
  for (const [tx, tz, pColor] of [[-19.5, -24.2, 0xd97706], [-8.6, -23.5, 0x0d9488]]) {
    const tblTop = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 14), stdMat(0xfef3c7));
    tblTop.position.set(tx, 0.85, tz);
    const tblLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.8, 8), stdMat(0x292524));
    tblLeg.position.set(tx, 0.45, tz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), stdMat(0x44403c));
    pole.position.set(tx, 1.6, tz);
    const umbrella = new THREE.Mesh(new THREE.ConeGeometry(2.1, 0.65, 10), toon(pColor, { side: THREE.DoubleSide }));
    umbrella.position.set(tx, 2.95, tz);
    umbrella.castShadow = true;
    group.add(tblTop, tblLeg, pole, umbrella);
  }

  // Warm glowing café string lanterns
  const lanternMat = stdMat(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 0.72 });
  glowMeshes.push(lanternMat);
  for (let i = -3; i <= 3; i += 1) {
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), lanternMat);
    lantern.position.set(-14.0 + i * 1.25, 3.38, -28.2);
    group.add(lantern);
  }

  // Changi MRT Station Glass Entrance Pavilion (North Center)
  const mrtBack = new THREE.Mesh(new THREE.BoxGeometry(13.2, 4.6, 1.2), stdMat(0x1e293b, { metalness: 0.45 }));
  mrtBack.position.set(0, 2.3, -43.2);
  mrtBack.castShadow = true;
  const mrtSideL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.2, 5.2), railGlassMat);
  mrtSideL.position.set(-5.8, 2.1, -39.6);
  const mrtSideR = mrtSideL.clone();
  mrtSideR.position.x = 5.8;
  const mrtCanopy = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.55, 8.6), stdMat(0x1d4ed8, { metalness: 0.35, roughness: 0.25 }));
  mrtCanopy.position.set(0, 4.65, -39.8);
  mrtCanopy.castShadow = true;
  // Sleek stainless MRT turnstile pillars
  for (const fx of [-2.4, -0.8, 0.8, 2.4]) {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.0, 1.35), stdMat(0x94a3b8, { metalness: 0.7, roughness: 0.2 }));
    flap.position.set(fx, 0.5, -37.2);
    group.add(flap);
  }
  group.add(mrtBack, mrtSideL, mrtSideR, mrtCanopy);

  // === 10. All Crisp CanvasTexture Signs ===
  for (const sign of zone.signs || []) {
    const isWallMount = sign.id === 'sign_immigration_header' || sign.id === 'sign_mrt_pavilion' || sign.id === 'sign_kaya_cafe' || sign.id === 'sign_sim_booth' || sign.id === 'sign_concourse_welcome' || sign.id === 'sign_customs_arch';
    addSignBoard(group, sign, !isWallMount);
  }

  // === 11. Ambient Drifting Golden Light-Motes ===
  const moteCount = 160;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i += 1) {
    motePositions[i * 3] = (Math.random() - 0.5) * 68;
    motePositions[i * 3 + 1] = 1.0 + Math.random() * 14;
    motePositions[i * 3 + 2] = (Math.random() - 0.5) * 68;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: isDark ? 0x67e8f9 : 0xfef08a,
    size: isDark ? 0.34 : 0.24,
    transparent: true,
    opacity: isDark ? 0.85 : 0.65,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  // === 12. Interactable NPCs & glowing ring markers ===
  for (const obj of zone.interactables || []) {
    const markerGroup = new THREE.Group();
    markerGroup.position.set(obj.x, 0, obj.z);

    if (obj.kind === 'npc') {
      const npc = createCharacter3D({ isNpc: true, npcRole: obj.npcRole || 'traveler' });
      npc.rotation.y = obj.rotY ?? 0;
      markerGroup.add(npc);
      markerGroup.userData.npc = npc;
    } else {
      // Glowing interaction pad ring on the ground
      const padColor = obj.highlightWhenObjectiveMissing ? 0xf59e0b : 0x06b6d4;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.25, 24),
        new THREE.MeshBasicMaterial({ color: padColor, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      markerGroup.add(ring);
    }

    // Floating Genshin-style golden quest diamond badge
    if (obj.questIcon) {
      const badge = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 0),
        toon(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 0.55 })
      );
      badge.position.set(0, obj.kind === 'npc' ? 2.45 : 2.15, 0);
      markerGroup.add(badge);
      questBadges.set(obj.id, { mesh: badge, obj });
    }

    group.add(markerGroup);
    interactableMeshes.set(obj.id, markerGroup);
  }

  function applyTheme(nextDark) {
    skyMesh.material.map?.dispose();
    skyMesh.material.map = makeSkyTexture(nextDark);
    skyMesh.material.needsUpdate = true;

    cloudMat.color.setHex(nextDark ? 0x334155 : 0xffffff);
    cloudMat.opacity = nextDark ? 0.28 : 0.82;

    skylineWindowMats.forEach((m) => {
      m.color.setHex(nextDark ? 0xfde68a : 0xe0f2fe);
      m.opacity = nextDark ? 0.58 : 0.24;
    });

    domeGlassMat.color.setHex(nextDark ? 0x0ea5e9 : 0xbae6fd);
    domeGlassMat.emissive.setHex(nextDark ? 0x0284c7 : 0x000000);
    domeGlassMat.emissiveIntensity = nextDark ? 0.34 : 0;

    mistPoolMat.emissiveIntensity = nextDark ? 0.78 : 0.22;
    moteMat.color.setHex(nextDark ? 0x67e8f9 : 0xfef08a);
    moteMat.size = nextDark ? 0.34 : 0.24;
    moteMat.opacity = nextDark ? 0.85 : 0.65;

    glowMeshes.forEach((m) => {
      m.emissiveIntensity = nextDark ? 0.95 : 0.45;
    });
  }

  function update(dt, elapsedTime, currentW3) {
    const done = new Set(currentW3?.completedObjectives || []);

    // Animate Rain Vortex waterfall flow
    if (waterfallTex) {
      waterfallTex.offset.y += dt * 0.85;
    }

    // Expanding mist pool ripples
    for (const r of rippleRings) {
      const p = (r.userData.phase + elapsedTime * 0.42) % 1;
      const sc = 1 + p * 3.1;
      r.scale.set(sc, sc, 1);
      r.material.opacity = (1 - p) * 0.55;
    }

    // Drifting clouds
    for (const cg of cloudGroups) {
      cg.userData.angle += dt * 0.012 * cg.userData.speed;
      const dist = Math.hypot(cg.position.x, cg.position.z);
      cg.position.x = Math.cos(cg.userData.angle) * dist;
      cg.position.z = Math.sin(cg.userData.angle) * dist;
    }

    // Ambient floating light-motes
    const posArr = moteGeo.attributes.position.array;
    for (let i = 0; i < moteCount; i += 1) {
      posArr[i * 3 + 1] += dt * (0.22 + (i % 5) * 0.06);
      if (posArr[i * 3 + 1] > 15) posArr[i * 3 + 1] = 1.0;
    }
    moteGeo.attributes.position.needsUpdate = true;

    // Circulating oval baggage carousels
    for (const s of animatedSuitcases) {
      s.t = (s.t + dt * s.speed + 1) % 1;
      const theta = s.t * Math.PI * 2;
      s.mesh.position.x = Math.cos(theta) * s.rx;
      s.mesh.position.z = Math.sin(theta) * s.rz;
      s.mesh.rotation.y = -theta;
    }

    // Smoothly slide Immigration dual glass gates open when objective completed
    const isGateOpen = done.has('obj_sg_immigration');
    const targetOpen = isGateOpen ? 1 : 0;
    gateOpenProgress += (targetOpen - gateOpenProgress) * Math.min(1, dt * 4.5);
    if (gateLeft && gateRight) {
      gateLeft.position.x = -26.08 - gateOpenProgress * 2.1;
      gateRight.position.x = -23.92 + gateOpenProgress * 2.1;
    }

    // Bob active quest badges & hide completed ones
    for (const [, entry] of questBadges.entries()) {
      const obj = entry.obj;
      const show = obj.highlightWhenObjectiveMissing && !done.has(obj.highlightWhenObjectiveMissing);
      entry.mesh.visible = Boolean(show);
      if (show) {
        entry.mesh.rotation.y = elapsedTime * 2.4;
        entry.mesh.position.y = (obj.kind === 'npc' ? 2.45 : 2.15) + Math.sin(elapsedTime * 3.8) * 0.14;
      }
    }
  }

  return {
    group,
    interactableMeshes,
    applyTheme,
    update,
    dispose() {
      group.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const m of mats) {
            if (m.map) m.map.dispose();
            m.dispose();
          }
        }
      });
    },
  };
}
