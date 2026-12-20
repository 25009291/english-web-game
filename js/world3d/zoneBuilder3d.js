import * as THREE from '../vendor/three.module.min.js';
import { createCharacter3D, upgradeCharacterToGlb } from './character3d.js';
import { getLoadedAssetStats, spawnSkinnedGlb, spawnStaticGlb } from './gltfRegistry.js';
import {
  buildAlpineMountainRing,
  buildGpuGrassField,
  buildReflectiveWaterMesh,
  buildSakuraPetalParticles,
  buildSculptedTerrainMesh,
  getTerrainHeight,
  isGrassSpot,
  WATER_LEVEL,
} from './landscapeShaders3d.js';
import { createGlassFacadeMaterial, createToonMaterial } from './toonMaterials.js';

function toon(color, opts = {}) {
  return createToonMaterial(color, { steps: opts.steps ?? 3, ...opts });
}

function stdMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.1,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    depthWrite: opts.depthWrite ?? true,
  });
}

function makeDaytimeSkyDome() {
  const skyGeo = new THREE.SphereGeometry(430, 32, 20);
  const sunDir = new THREE.Vector3(0.45, 0.52, 0.72).normalize();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(0x3a82ef) },
      uMidColor: { value: new THREE.Color(0x88cfff) },
      uHorizonColor: { value: new THREE.Color(0xe6efff) },
      uSunDir: { value: sunDir },
      uSunColor: { value: new THREE.Color(0xfff1cf) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.25, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 12.0) * 0.26;
        col += vec3(1.0, 0.96, 0.88) * smoothstep(0.996, 0.999, sunAmt) * 0.48;
        gl_FragColor = vec4(min(col, vec3(0.98)), 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

function makeSignTexture(title, subtitle, bg = '#0f172a', fg = '#f8fafc') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  const sheen = ctx.createLinearGradient(0, 0, 0, c.height);
  sheen.addColorStop(0, 'rgba(255,255,255,0.18)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.1)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.58)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 46px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
  ctx.fillText(title || '', c.width / 2, subtitle ? 96 : 128, c.width - 72);
  if (subtitle) {
    ctx.globalAlpha = 0.94;
    ctx.font = '600 30px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subtitle, c.width / 2, 174, c.width - 72);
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
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, 'rgba(224,242,254,0.85)');
  g.addColorStop(0.5, 'rgba(56,189,248,0.62)');
  g.addColorStop(1, 'rgba(240,249,255,0.92)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 65; i += 1) {
    const x = (i * 19.7) % 256;
    const y = (i * 53.1) % 512;
    const w = 2 + (i % 4) * 1.6;
    const h = 48 + (i % 5) * 28;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(125,211,252,0.58)';
    ctx.fillRect(x, y, w, h);
    if (y + h > 512) ctx.fillRect(x, y - 512, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addSignBoard(group, sign, addPillars = true) {
  const tex = makeSignTexture(sign.title, sign.subtitle, sign.bg, sign.fg);
  const faceMat = new THREE.MeshBasicMaterial({ map: tex });
  const frameMat = toon(0x1e293b);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(sign.w, sign.h, 0.18),
    [frameMat, frameMat, frameMat, frameMat, faceMat, faceMat]
  );
  const baseY = getTerrainHeight(sign.x, sign.z);
  board.position.set(sign.x, baseY + sign.y, sign.z);
  board.castShadow = true;
  group.add(board);

  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(sign.w + 0.08, 0.06, 0.2),
    stdMat(0xe0f2fe, { emissive: 0x38bdf8, emissiveIntensity: 1.0 })
  );
  strip.position.set(sign.x, baseY + sign.y - sign.h / 2 - 0.04, sign.z);
  group.add(strip);

  if (addPillars) {
    const h = sign.y - sign.h / 2;
    if (h > 0.25) {
      const pMat = stdMat(0x334155, { metalness: 0.45, roughness: 0.35 });
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, h, 8), pMat);
      pL.position.set(sign.x - sign.w * 0.38, baseY + h / 2, sign.z);
      const pR = pL.clone();
      pR.position.x = sign.x + sign.w * 0.38;
      group.add(pL, pR);
    }
  }
}

function buildOvalCarousel(group, cx, cz, beltLabel, accentHex, animatedSuitcases) {
  const c = new THREE.Group();
  c.position.set(cx, 0, cz);
  const inner = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.92, 6.4), stdMat(0xcbd5e1, { metalness: 0.45, roughness: 0.3 }));
  inner.position.y = 0.46;
  const beltMat = toon(0x1e293b);
  const beltBox = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.56, 6.4), beltMat);
  beltBox.position.y = 0.28;
  const endN = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.56, 20), beltMat);
  endN.position.set(0, 0.28, -3.2);
  const endS = endN.clone();
  endS.position.z = 3.2;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.08, 6.5), stdMat(accentHex, { emissive: accentHex, emissiveIntensity: 1.0 }));
  trim.position.y = 0.58;
  const arch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 2.2), toon(0x475569));
  arch.position.y = 1.65;
  c.add(beltBox, endN, endS, inner, trim, arch);
  group.add(c);

  const bagColors = [0x2563eb, 0xef4444, 0xf59e0b, 0x10b981, 0x8b5cf6];
  for (let i = 0; i < 6; i += 1) {
    const bag = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.84), toon(bagColors[(i + (beltLabel === '5' ? 0 : 2)) % bagColors.length]));
    body.castShadow = true;
    bag.add(body);
    bag.position.y = 0.82;
    c.add(bag);
    animatedSuitcases.push({ mesh: bag, t: i / 6, speed: beltLabel === '5' ? 0.072 : -0.066, rx: 2.38, rz: 3.7 });
  }
}

function buildShuttleBus36(group, x, z) {
  const bus = new THREE.Group();
  bus.position.set(x, 0, z);
  const body = new THREE.Mesh(new THREE.BoxGeometry(11.0, 2.45, 2.55), toon(0xf97316));
  body.position.y = 1.62;
  body.castShadow = true;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.26, 2.48), toon(0xf8fafc));
  roof.position.y = 2.96;
  const winBand = new THREE.Mesh(new THREE.BoxGeometry(10.4, 1.0, 2.6), createGlassFacadeMaterial(0x93c5fd, 4, 1));
  winBand.position.y = 1.98;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(11.05, 0.26, 2.58), toon(0xfef08a));
  stripe.position.y = 1.1;
  const wheelMat = toon(0x1e293b);
  for (const wx of [-3.4, 3.4]) {
    for (const wz of [-1.25, 1.25]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.28, 16), wheelMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.48, wz);
      bus.add(wheel);
    }
  }
  bus.add(body, roof, winBand, stripe);
  group.add(bus);
}

function buildArchedBridgeDeck(group, x, z, width, length, archH) {
  const bridge = new THREE.Group();
  bridge.position.set(x, 0, z);
  const deckMat = toon(0x9c6644);
  const railMat = toon(0x78350f);
  const segs = 10;
  for (let i = 0; i < segs; i += 1) {
    const t = (i + 0.5) / segs;
    const pz = -length / 2 + t * length;
    const py = Math.sin(t * Math.PI) * archH;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.24, length / segs + 0.14), deckMat);
    plank.position.set(0, py, pz);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);

    // Side posts & warm handrails
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.1, 0.22), railMat);
      post.position.set(side * (width / 2 - 0.18), py + 0.56, pz);
      bridge.add(post);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, length / segs + 0.22), railMat);
      rail.position.set(side * (width / 2 - 0.18), py + 1.05, pz);
      bridge.add(rail);
    }
  }
  group.add(bridge);
}

function buildMerlionStatue(group, x, z) {
  const m = new THREE.Group();
  m.position.set(x, 0, z);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.42, 12, 36), toon(0xf1f5f9));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.48;
  const water = new THREE.Mesh(new THREE.CircleGeometry(5.1, 32), stdMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.35, transparent: true, opacity: 0.88 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.36;
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.3, 1.4, 16), toon(0xe2e8f0));
  ped.position.y = 0.7;
  const body = new THREE.Mesh(new THREE.ConeGeometry(1.35, 4.4, 14), toon(0xf8fafc));
  body.position.set(0, 3.3, 0);
  body.rotation.x = -0.14;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.98, 16, 14), toon(0xf8fafc));
  head.position.set(0, 5.45, -0.35);
  const mane = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.32, 10, 14), toon(0xe2e8f0));
  mane.position.set(0, 5.45, -0.12);
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.36, 4.4, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
  jet.position.set(0, 3.5, 1.8);
  jet.rotation.x = 0.88;
  m.add(rim, water, ped, body, head, mane, jet);
  group.add(m);
}

export function buildZone3D(zone, worldState) {
  const group = new THREE.Group();
  const glbPropsGroup = new THREE.Group();
  const interactableMeshes = new Map();
  const questBadges = new Map();
  const allNpcEntries = [];
  const animalMixers = [];
  const animatedSuitcases = [];
  const cloudGroups = [];
  const rippleRings = [];
  let windmillBladeMesh = null;
  let glbPopulated = false;
  let gateLeft = null;
  let gateRight = null;
  let gateOpenProgress = 0;

  // === 1. Golden-Hour Daytime Anime Sky Dome Shader ===
  group.add(makeDaytimeSkyDome());

  // === 2. Fluffy Cel-Shaded Cumulus Clouds ===
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88, fog: false });
  for (let i = 0; i < 18; i += 1) {
    const cg = new THREE.Group();
    const ang = (i / 18) * Math.PI * 2;
    const dist = 128 + (i % 4) * 34;
    cg.position.set(Math.cos(ang) * dist, 56 + (i % 3) * 12, Math.sin(ang) * dist);
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(9.0, 12, 8), cloudMat);
    p1.scale.set(1.9, 0.58, 1.1);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(6.5, 10, 8), cloudMat);
    p2.position.set(8.0, -0.8, 1.5);
    p2.scale.set(1.5, 0.55, 1.0);
    cg.add(p1, p2);
    cg.userData = { speed: 0.4 + (i % 4) * 0.14, angle: ang, dist };
    group.add(cg);
    cloudGroups.push(cg);
  }

  // === 3. Sculpted 310m Heightmap Terrain + Alpine Mountains + Water + 18,000 GPU Grass + Sakura Petals ===
  const terrainMesh = buildSculptedTerrainMesh();
  group.add(terrainMesh);

  const mountains = buildAlpineMountainRing();
  group.add(mountains.group);

  const water = buildReflectiveWaterMesh();
  group.add(water.mesh);

  const grassField = buildGpuGrassField(18000);
  group.add(grassField.mesh);

  const sakuraPetals = buildSakuraPetalParticles();
  group.add(sakuraPetals.points);

  // Road markings & 3 crisp white Zebra Crosswalks on East-West Transit Avenue (z ∈ [24, 38])
  const dashMat = toon(0xf8fafc);
  const curbMat = toon(0xfacc15);
  for (const cz of [23.8, 38.2]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(236, 0.14, 0.45), curbMat);
    curb.position.set(0, 0.07, cz);
    group.add(curb);
  }
  for (let dx = -112; dx <= 112; dx += 8) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.28), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(dx, 0.06, 31);
    group.add(dash);
  }
  for (const zx of [-58, 0, 64]) {
    for (let s = -2; s <= 2; s += 1) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 11.2), dashMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(zx + s * 2.1, 0.07, 31);
      group.add(stripe);
    }
  }

  // Grand Arrival Carpet
  const promCarpet = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 42), toon(0x0d9488));
  promCarpet.rotation.x = -Math.PI / 2;
  promCarpet.position.set(0, 0.06, 67);
  group.add(promCarpet);

  // Scenic Walkable Arched Bridges spanning the River!
  buildArchedBridgeDeck(group, 0, -43.0, 9.2, 16.0, 0.78);
  buildArchedBridgeDeck(group, 22, -71.0, 8.6, 14.0, 0.68);

  // === 4. KHU A: Airy Glass-and-Timber Arrival Pavilion ===
  const archSteelMat = stdMat(0xe2e8f0, { roughness: 0.28, metalness: 0.45 });
  const glassCurtainMat = createGlassFacadeMaterial(0xdbeafe, 6, 2);
  for (const az of [48, 62, 76, 90]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(39, 0.55, 8, 28, Math.PI), archSteelMat);
    arch.scale.set(1.0, 0.32, 1.0);
    arch.position.set(0, 0.2, az);
    group.add(arch);
  }
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(31.5, 8.2, 0.38), glassCurtainMat);
  wallL.position.set(-22.25, 4.1, 46.0);
  const wallR = wallL.clone();
  wallR.position.x = 22.25;
  const exitFrameTop = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.28, 0.42), stdMat(0xcbd5e1, { roughness: 0.25, metalness: 0.55 }));
  exitFrameTop.position.set(0, 2.54, 46.0);
  group.add(wallL, wallR, exitFrameTop);

  // Blue E-Kiosk + SIM Counter + WC
  const screenMat = stdMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 1.2 });
  const kioskBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 1.6), toon(0x0369a1));
  kioskBase.position.set(13.0, 1.1, 63.9);
  kioskBase.castShadow = true;
  const scrL = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.82), screenMat);
  scrL.position.set(11.9, 1.38, 64.72);
  const scrR = scrL.clone();
  scrR.position.x = 14.1;
  group.add(kioskBase, scrL, scrR);

  const simDesk = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.1, 2.6), toon(0xf8fafc));
  simDesk.position.set(-24.8, 0.55, 71.6);
  const simTop = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.1, 2.8), toon(0x5b21b6));
  simTop.position.set(-24.8, 1.12, 71.6);
  const wcBlock = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.6, 7.2), toon(0xe2e8f0));
  wcBlock.position.set(31.5, 1.8, 71.8);
  group.add(simDesk, simTop, wcBlock);

  // === 5. KHU B: Immigration Gate, Security Arch & Baggage Carousels ===
  const immL = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1.1, 2.4), toon(0xf8fafc));
  immL.position.set(-68.25, 0.55, 0.1);
  const immTopL = new THREE.Mesh(new THREE.BoxGeometry(15.7, 0.1, 2.6), toon(0x065f46));
  immTopL.position.set(-68.25, 1.12, 0.1);
  const immR = new THREE.Mesh(new THREE.BoxGeometry(14.5, 1.1, 2.4), toon(0xf8fafc));
  immR.position.set(-48.25, 0.55, 0.1);
  const immTopR = new THREE.Mesh(new THREE.BoxGeometry(14.7, 0.1, 2.6), toon(0x065f46));
  immTopR.position.set(-48.25, 1.12, 0.1);
  group.add(immL, immTopL, immR, immTopR);

  const gateGlassMat = stdMat(0x67e8f9, { transparent: true, opacity: 0.5, emissive: 0x06b6d4, emissiveIntensity: 0.5 });
  gateLeft = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.4, 0.14), gateGlassMat);
  gateLeft.position.set(-59.25, 1.2, 0.1);
  gateRight = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.4, 0.14), gateGlassMat);
  gateRight.position.set(-56.75, 1.2, 0.1);
  group.add(gateLeft, gateRight);

  const secArch = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 1.4), toon(0x1e293b));
  secArch.position.set(-67.2, 1.4, 14.5);
  const secGlow = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 1.46), stdMat(0x10b981, { emissive: 0x10b981, emissiveIntensity: 1.2 }));
  secGlow.position.set(-67.2, 2.75, 14.5);
  group.add(secArch, secGlow);

  buildOvalCarousel(group, -82.0, -12.0, '3', 0x3b82f6, animatedSuitcases);
  buildOvalCarousel(group, -96.0, -12.0, '5', 0x10b981, animatedSuitcases);

  // === 6. KHU C: 24m Jewel Rain Vortex Geodesic Dome ===
  const vortexGroup = new THREE.Group();
  group.add(vortexGroup);
  const poolRim = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.45, 12, 36), toon(0xf1f5f9));
  poolRim.rotation.x = Math.PI / 2;
  poolRim.position.y = 0.4;
  const poolWater = new THREE.Mesh(new THREE.CircleGeometry(6.7, 36), stdMat(0x38bdf8, { emissive: 0x06b6d4, emissiveIntensity: 0.3, transparent: true, opacity: 0.88 }));
  poolWater.rotation.x = -Math.PI / 2;
  poolWater.position.y = 0.3;
  vortexGroup.add(poolRim, poolWater);

  for (let i = 0; i < 3; i += 1) {
    const rr = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.4, 28), new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    rr.rotation.x = -Math.PI / 2;
    rr.position.y = 0.34;
    rr.userData = { phase: i / 3 };
    vortexGroup.add(rr);
    rippleRings.push(rr);
  }

  const waterfallTex = makeWaterfallTexture();
  const wfCone = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 1.05, 23.5, 32, 1, true),
    new THREE.MeshBasicMaterial({ map: waterfallTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  wfCone.position.y = 12.0;
  vortexGroup.add(wfCone);

  const domeGeo = new THREE.SphereGeometry(18.5, 20, 12, 0, Math.PI * 2, 0.16, Math.PI * 0.42);
  const domeGlass = new THREE.Mesh(domeGeo, stdMat(0xbae6fd, { transparent: true, opacity: 0.2, roughness: 0.08, metalness: 0.4, side: THREE.DoubleSide, depthWrite: false }));
  domeGlass.position.y = 8.4;
  const domeWire = new THREE.LineSegments(new THREE.WireframeGeometry(domeGeo), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
  domeWire.position.y = 8.4;
  vortexGroup.add(domeGlass, domeWire);

  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.56, 11.4, 10), archSteelMat);
    col.position.set(Math.cos(ang) * 16.8, 5.7, Math.sin(ang) * 16.8);
    col.castShadow = true;
    vortexGroup.add(col);
  }

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.05, 0.35), toon(0x0f172a));
  plaque.position.set(0, 0.55, 11.9);
  const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.72), screenMat);
  plaqueFace.position.set(0, 0.62, 12.1);
  vortexGroup.add(plaque, plaqueFace);

  // === 7. KHU D: Glass MRT Pavilion & 11m Shuttle Bus 36 ===
  const mrtBack = new THREE.Mesh(new THREE.BoxGeometry(17.6, 5.8, 1.4), createGlassFacadeMaterial(0x93c5fd, 4, 2));
  mrtBack.position.set(78, 2.9, -22.2);
  const mrtSideL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.2, 7.6), createGlassFacadeMaterial(0xbae6fd, 2, 2));
  mrtSideL.position.set(70.2, 2.6, -17.0);
  const mrtSideR = mrtSideL.clone();
  mrtSideR.position.x = 85.8;
  const mrtCanopy = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.75, 10.6), toon(0x1d4ed8));
  mrtCanopy.position.set(78, 5.85, -17.4);
  group.add(mrtBack, mrtSideL, mrtSideR, mrtCanopy);

  buildShuttleBus36(group, 76.2, 24.6);

  // === 8. KHU E: Merlion Fountain & Kaya Café Lantern Deck ===
  buildMerlionStatue(group, 22.0, -88.0);
  const cafeDeck = new THREE.Mesh(new THREE.BoxGeometry(16, 0.14, 12), toon(0x92400e));
  cafeDeck.position.set(-24.0, 0.07, -60.5);
  cafeDeck.receiveShadow = true;
  group.add(cafeDeck);
  const lanternMat = stdMat(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.35 });
  for (let i = -3; i <= 3; i += 1) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), lanternMat);
    l.position.set(-24.0 + i * 1.45, 3.6, -61.8);
    group.add(l);
  }

  // Group populated with real sculpted .glb models once preload completes!
  group.add(glbPropsGroup);

  function populateRealGlbWorld() {
    if (glbPopulated) return;
    const stats = getLoadedAssetStats();
    if (stats.glbModelCount < 3) return;
    glbPopulated = true;

    const place = (key, x, z, opts = {}) => {
      const y = opts.overrideY ?? getTerrainHeight(x, z);
      const m = spawnStaticGlb(key, { x, y, z, ...opts });
      if (m) glbPropsGroup.add(m);
      return m;
    };

    // --- Heritage Village Cottages, Bell Tower, Wishing Well & Market Stands (Khu B + Meadow Edge) ---
    place('house_1', -54, -27, { targetHeight: 8.6, rotY: 0.35 });
    place('house_2', -68, -24, { targetHeight: 9.2, rotY: 0.1 });
    place('house_3', -38, -24, { targetHeight: 7.4, rotY: -0.45 });
    place('bell_tower', -108, -28, { targetHeight: 16.5, rotY: 0.3 });
    place('well', -42, 6, { targetHeight: 3.1, rotY: 0.4 });
    place('market_1', -38, 14, { targetHeight: 3.4, rotY: Math.PI / 2 });
    place('market_2', -38, 8, { targetHeight: 3.2, rotY: Math.PI / 2 });
    place('cart', -44, -10, { targetHeight: 2.1, rotY: 0.7 });

    // --- Uncle Lim's Kaya Heritage Tavern Café (Khu E) ---
    place('inn_cafe', -24, -67.5, { targetHeight: 10.2, rotY: 0 });
    place('market_1', -32, -60, { targetHeight: 3.2, rotY: 0.3 });

    // --- Scenic Sakura Windmill Hill (NW) & Lakeside Gazebo (NE) ---
    const wm = place('windmill', -80, -80, { targetHeight: 15.8, rotY: 0.45 });
    if (wm) {
      wm.traverse((obj) => {
        if (obj.name.toLowerCase().includes('blade') || obj.name.toLowerCase().includes('sail') || obj.name.toLowerCase().includes('fan')) {
          windmillBladeMesh = obj;
        }
      });
    }
    place('house_1', -96, -64, { targetHeight: 7.8, rotY: 0.8 });
    place('house_2', -62, -92, { targetHeight: 8.2, rotY: -0.35 });
    place('gazebo', 44, -76, { targetHeight: 6.2, rotY: 0.5 });

    // --- European-Singaporean Shophouse Colonnade Boulevard (Khu D) ---
    place('shophouse_balcony', 46, -16, { targetHeight: 11.4, rotY: -Math.PI / 2 });
    place('shophouse_columns', 46, -2, { targetHeight: 10.8, rotY: -Math.PI / 2 });
    place('shophouse_balcony', 102, -16, { targetHeight: 11.8, rotY: Math.PI / 2 });
    place('shophouse_columns', 102, -2, { targetHeight: 11.2, rotY: Math.PI / 2 });

    // --- Real-Life Street Furniture (.glb benches, streetlights, traffic lights, fences) ---
    const streetLights = [
      [-12, 41], [12, 41], [-36, 41], [36, 41], [-64, 41], [64, 41],
      [-14, 21], [20, 21], [-42, 21], [42, 21], [66, 21],
      [-12, 56], [12, 56], [-12, 72], [12, 72],
    ];
    for (const [lx, lz] of streetLights) {
      place('streetlight', lx, lz, { targetHeight: 5.2, rotY: 0 });
    }
    place('traffic_light', -6.5, 22.8, { targetHeight: 4.9, rotY: 0 });
    place('traffic_light', 57.5, 22.8, { targetHeight: 4.9, rotY: Math.PI });
    place('traffic_light', -64.5, 22.8, { targetHeight: 4.9, rotY: 0 });

    const benches = [
      [-10.5, 79, 0], [10.5, 79, 0], [-16.5, -2, Math.PI / 2], [16.5, -2, -Math.PI / 2],
      [-2.0, -56.0, 0], [76.2, 19.8, 0], [42, -62, 0.4], [-34, -56, -0.5],
    ];
    for (const [bx, bz, rotY] of benches) {
      place('bench', bx, bz, { targetHeight: 0.92, rotY });
    }

    // --- Sculpted .glb Trees: Oak, Sakura Pink Cherry-Blossom, Weeping Willow, Pine & Palm ---
    const sakuraSpots = [
      [-70, -68], [-86, -68], [-74, -88], [-90, -82], [-66, -78],
      [-58, -58], [-94, -72], [-44, -64], [74, -68], [86, -76],
      [94, -64], [80, -88], [66, -80], [28, -54], [-18, -48],
    ];
    sakuraSpots.forEach(([tx, tz], i) => {
      place('tree_birch', tx, tz, {
        targetHeight: 6.4 + (i % 4) * 1.1,
        rotY: i * 1.2,
        tintLeavesHex: i % 2 === 0 ? 0xf9a8d4 : 0xfbcfe8,
      });
    });

    const oakSpots = [
      [-32, 62], [32, 62], [-34, 86], [34, 86], [-28, 12], [28, 12],
      [-32, -16], [32, -16], [-52, -32], [-96, 18], [52, 10], [92, 10],
      [-48, -76], [-34, -88], [58, -58], [68, -48],
    ];
    oakSpots.forEach(([tx, tz], i) => {
      place(i % 2 === 0 ? 'tree_oak_1' : 'tree_oak_2', tx, tz, {
        targetHeight: 6.8 + (i % 3) * 1.2,
        rotY: i * 1.5,
      });
    });

    // Weeping Willows beside the River & Mirror Lake
    const willowSpots = [[-16, -34], [14, -34], [-34, -74], [38, -94], [-12, -104], [48, -70]];
    willowSpots.forEach(([tx, tz], i) => {
      place('tree_willow', tx, tz, { targetHeight: 7.4 + (i % 2) * 1.3, rotY: i * 0.9 });
    });

    // Tropical Palms lining Grand Boulevard & Terminal
    const palmSpots = [[-22, 42], [22, 42], [-48, 42], [48, 42], [86, 42], [-86, 42]];
    palmSpots.forEach(([tx, tz], i) => {
      place('tree_palm', tx, tz, { targetHeight: 7.5 + (i % 2) * 0.9, rotY: i * 0.7 });
    });

    // Pine trees ringing the outer hillside meadow
    for (let i = 0; i < 16; i += 1) {
      const ang = (i / 16) * Math.PI * 2 + 0.15;
      const dist = 112 + (i % 3) * 8;
      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist - 6;
      if (getTerrainHeight(px, pz) > 0.2) {
        place('tree_pine', px, pz, { targetHeight: 9.0 + (i % 3) * 2.2, rotY: ang });
      }
    }

    // Floating Lilypads on the river & Mirror Lake
    const lilySpots = [[-12, -43], [14, -44], [22, -62], [-8, -88], [4, -96], [34, -84], [-26, -92]];
    lilySpots.forEach(([lx, lz], i) => {
      place('lilypad', lx, lz, { overrideY: WATER_LEVEL + 0.04, targetHeight: 0.18, rotY: i * 1.1 });
    });

    // Mossy Boulders, Bushes & Scattered Wildflower Clusters
    const rocks = [[-14, -36], [10, -37], [-32, -46], [30, -48], [-64, -84], [62, -78], [42, -98]];
    rocks.forEach(([rx, rz], i) => {
      place(i % 2 === 0 ? 'rock_moss_1' : 'rock_moss_4', rx, rz, { targetHeight: 1.4 + (i % 3) * 0.65, rotY: i * 1.3 });
    });

    let fCount = 0;
    for (let i = 0; i < 120 && fCount < 42; i += 1) {
      const fx = Math.sin(i * 19.7) * 98;
      const fz = Math.cos(i * 23.3) * 90 - 18;
      if (!isGrassSpot(fx, fz) || getTerrainHeight(fx, fz) < 0.08) continue;
      place(i % 3 === 0 ? 'bush_berries' : 'flowers', fx, fz, { targetHeight: i % 3 === 0 ? 1.15 : 0.48, rotY: i * 0.8 });
      fCount += 1;
    }

    // Animated Roaming Fox beside the river willow!
    const foxSpawn = spawnSkinnedGlb('animal_fox', 0.92);
    if (foxSpawn) {
      const fx = -16;
      const fz = -29;
      foxSpawn.model.position.set(fx, getTerrainHeight(fx, fz), fz);
      foxSpawn.model.rotation.y = 0.8;
      glbPropsGroup.add(foxSpawn.model);
      if (foxSpawn.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(foxSpawn.model);
        const clip = foxSpawn.animations.find((c) => c.name.toLowerCase().includes('idle')) || foxSpawn.animations[0];
        mixer.clipAction(clip).play();
        animalMixers.push(mixer);
      }
    }

    // Upgrade all NPC characters & interactive animals (Shiba, Deer) to real .glb models!
    for (const entry of allNpcEntries) {
      if (entry.obj.isAnimal) {
        const animal = spawnSkinnedGlb(entry.obj.animalKey, entry.obj.animalKey === 'animal_deer' ? 1.85 : 0.85);
        if (animal) {
          entry.npc.clear();
          entry.npc.add(animal.model);
          if (animal.animations.length > 0) {
            const mixer = new THREE.AnimationMixer(animal.model);
            const clip = animal.animations.find((c) => c.name.toLowerCase().includes('idle')) || animal.animations[0];
            mixer.clipAction(clip).play();
            animalMixers.push(mixer);
          }
        }
      } else {
        upgradeCharacterToGlb(entry.npc);
      }
    }
  }

  // === Wayfinding Signs ===
  for (const sign of zone.signs || []) {
    const mounted = sign.id === 'sign_terminal_exit' || sign.id === 'sign_immigration_header' || sign.id === 'sign_mrt_pavilion' || sign.id === 'sign_kaya_cafe' || sign.id === 'sign_checkin_sim' || sign.id === 'sign_restrooms' || sign.id === 'sign_customs_arch';
    addSignBoard(group, sign, !mounted);
  }

  // === 2.5m Glowing Proximity Ring & Active Waypoint Beacon ===
  const proximityRing = new THREE.Group();
  const ringOuter = new THREE.Mesh(
    new THREE.RingGeometry(0.72, 0.92, 32),
    stdMat(0x38bdf8, { emissive: 0x38bdf8, emissiveIntensity: 1.5, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
  );
  ringOuter.rotation.x = -Math.PI / 2;
  proximityRing.add(ringOuter);
  proximityRing.visible = false;
  group.add(proximityRing);

  const wpBeacon = new THREE.Group();
  const wpPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.55, 18, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
  wpPillar.position.y = 9;
  const wpDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), stdMat(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
  wpDiamond.position.y = 3.2;
  wpBeacon.add(wpPillar, wpDiamond);
  wpBeacon.visible = false;
  group.add(wpBeacon);

  const guideChevron = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.65, 4), stdMat(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.2 }));
  guideChevron.rotation.x = Math.PI / 2;
  guideChevron.visible = false;
  group.add(guideChevron);

  // === All Interactable NPCs, Animals & Props ===
  for (const obj of zone.interactables || []) {
    const markerGroup = new THREE.Group();
    const gy = getTerrainHeight(obj.x, obj.z);
    markerGroup.position.set(obj.x, gy, obj.z);

    if (obj.kind === 'npc') {
      const npc = createCharacter3D({
        isNpc: true,
        npcRole: obj.npcRole || 'traveler',
        pose: obj.pose || 'stand',
        hasRollingSuitcase: Boolean(obj.hasRollingSuitcase),
        suitcaseColor: obj.suitcaseColor ?? 0x0284c7,
        roleEmblem: obj.isAnimal ? 'animal' : undefined,
      });
      npc.rotation.y = obj.rotY ?? 0;
      markerGroup.add(npc);
      const entry = {
        id: obj.id, obj, group: markerGroup, npc, isMoving: false, wpIndex: 0,
        waypoints: Array.isArray(obj.waypoints) && obj.waypoints.length >= 2 ? obj.waypoints : null,
      };
      allNpcEntries.push(entry);
      markerGroup.userData = entry;
    } else {
      const padColor = obj.highlightWhenObjectiveMissing ? 0xf59e0b : 0x06b6d4;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.08, 28), stdMat(padColor, { emissive: padColor, emissiveIntensity: 1.0, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      markerGroup.add(ring);
    }

    if (obj.questIcon) {
      const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), stdMat(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
      badge.position.set(0, obj.kind === 'npc' ? 2.48 : 2.1, 0);
      markerGroup.add(badge);
      questBadges.set(obj.id, { mesh: badge, obj });
    }

    group.add(markerGroup);
    interactableMeshes.set(obj.id, markerGroup);
  }

  // Try populating immediately if assets already cached
  populateRealGlbWorld();

  function update(dt, elapsedTime, currentW3, nearestObj, activeWaypoint, playerPos) {
    waterfallTex.offset.y += dt * 0.85;
    for (const r of rippleRings) {
      const p = (r.userData.phase + elapsedTime * 0.42) % 1;
      const sc = 1 + p * 3.4;
      r.scale.set(sc, sc, 1);
      r.material.opacity = (1 - p) * 0.58;
    }
    for (const cg of cloudGroups) {
      cg.userData.angle += dt * 0.006 * cg.userData.speed;
      cg.position.x = Math.cos(cg.userData.angle) * cg.userData.dist;
      cg.position.z = Math.sin(cg.userData.angle) * cg.userData.dist;
    }
    if (windmillBladeMesh) {
      windmillBladeMesh.rotation.z -= dt * 0.65;
    }
    grassField.update(elapsedTime);
    water.update(elapsedTime);
    mountains.update(dt);
    sakuraPetals.update(dt, elapsedTime);
    for (const m of animalMixers) m.update(dt);

    for (const s of animatedSuitcases) {
      s.t = (s.t + dt * s.speed + 1) % 1;
      const theta = s.t * Math.PI * 2;
      s.mesh.position.x = Math.cos(theta) * s.rx;
      s.mesh.position.z = Math.sin(theta) * s.rz;
      s.mesh.rotation.y = -theta;
    }

    const done = new Set(currentW3?.completedObjectives || []);
    gateOpenProgress += ((done.has('obj_sg_immigration') ? 1 : 0) - gateOpenProgress) * Math.min(1, dt * 4.5);
    if (gateLeft && gateRight) {
      gateLeft.position.x = -59.25 - gateOpenProgress * 2.35;
      gateRight.position.x = -56.75 + gateOpenProgress * 2.35;
    }

    for (const [, entry] of questBadges.entries()) {
      const show = entry.obj.highlightWhenObjectiveMissing && !done.has(entry.obj.highlightWhenObjectiveMissing);
      entry.mesh.visible = Boolean(show);
      if (show) {
        entry.mesh.rotation.y = elapsedTime * 2.4;
        entry.mesh.position.y = (entry.obj.kind === 'npc' ? 2.48 : 2.1) + Math.sin(elapsedTime * 3.8) * 0.14;
      }
    }

    if (nearestObj) {
      const mg = interactableMeshes.get(nearestObj.id);
      const tx = mg ? mg.position.x : nearestObj.x;
      const tz = mg ? mg.position.z : nearestObj.z;
      const ty = mg ? mg.position.y : getTerrainHeight(tx, tz);
      proximityRing.visible = true;
      proximityRing.position.set(tx, ty + 0.08, tz);
      const pulse = 1.0 + Math.sin(elapsedTime * 5.0) * 0.09;
      proximityRing.scale.set(pulse, 1, pulse);
    } else {
      proximityRing.visible = false;
    }

    if (activeWaypoint && playerPos) {
      const wy = getTerrainHeight(activeWaypoint.x, activeWaypoint.z);
      wpBeacon.visible = true;
      wpBeacon.position.set(activeWaypoint.x, wy, activeWaypoint.z);
      wpDiamond.rotation.y = elapsedTime * 2.5;
      wpDiamond.position.y = 3.2 + Math.sin(elapsedTime * 3.2) * 0.25;
      const dx = activeWaypoint.x - playerPos.x;
      const dz = activeWaypoint.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 4.0) {
        guideChevron.visible = true;
        guideChevron.position.set(playerPos.x + (dx / dist) * 1.9, playerPos.y + 0.52, playerPos.z + (dz / dist) * 1.9);
        guideChevron.rotation.y = Math.atan2(dx, dz);
      } else {
        guideChevron.visible = false;
      }
    } else {
      wpBeacon.visible = false;
      guideChevron.visible = false;
    }
  }

  return {
    group,
    interactableMeshes,
    allNpcEntries,
    grassBladeCount: grassField.count,
    npcCount: allNpcEntries.length,
    populateRealGlbWorld,
    update,
    applyTheme() {},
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
