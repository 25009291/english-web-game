import * as THREE from '../vendor/three.module.min.js';
import { createCharacter3D } from './character3d.js';
import { attachGltfFallbackOrLoad } from './gltfRegistry.js';
import { buildInstancedProps3D } from './instancedProps3d.js';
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
  const sunDir = new THREE.Vector3(0.45, 0.58, 0.68).normalize();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(0x2b7bf6) },
      uMidColor: { value: new THREE.Color(0x6ec8ff) },
      uHorizonColor: { value: new THREE.Color(0xd8efff) },
      uSunDir: { value: sunDir },
      uSunColor: { value: new THREE.Color(0xfff5cf) },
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
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 14.0) * 0.24;
        col += vec3(1.0, 0.98, 0.9) * smoothstep(0.9965, 0.9992, sunAmt) * 0.52;
        gl_FragColor = vec4(min(col, vec3(0.98)), 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

function makeStonePaverTexture(repeatX = 18, repeatY = 18) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#efe8dc'; // warm light travertine sandstone
  ctx.fillRect(0, 0, 512, 512);

  const shades = ['#f4efe6', '#ece4d7', '#e7decf', '#f7f3eb'];
  const rowH = 64;
  for (let row = 0; row < 8; row += 1) {
    const offset = (row % 2) * 64;
    for (let col = -1; col < 5; col += 1) {
      const x = col * 128 + offset;
      const y = row * rowH;
      ctx.fillStyle = shades[(row * 3 + col + 8) % shades.length];
      ctx.fillRect(x + 2, y + 2, 124, rowH - 4);
      ctx.strokeStyle = 'rgba(120, 113, 108, 0.2)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, 124, rowH - 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTerrazzoTexture(repeatX = 12, repeatY = 10) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  // Subtle mineral flecks
  for (let i = 0; i < 90; i += 1) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(148,163,184,0.28)' : 'rgba(203,213,225,0.4)';
    ctx.fillRect((i * 53) % 256, (i * 89) % 256, 3, 3);
  }
  ctx.strokeStyle = 'rgba(100,116,139,0.14)';
  ctx.lineWidth = 2;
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

function makeWoodTexture(repeatX = 6, repeatY = 5) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a16207';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#b45309' : '#92400e';
    ctx.fillRect(0, i * 32, 256, 30);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, i * 32 + 30, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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

  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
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
  g.addColorStop(0, 'rgba(224,242,254,0.82)');
  g.addColorStop(0.5, 'rgba(56,189,248,0.62)');
  g.addColorStop(1, 'rgba(240,249,255,0.92)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 65; i += 1) {
    const x = (i * 19.7) % 256;
    const y = (i * 53.1) % 512;
    const w = 2 + (i % 4) * 1.6;
    const h = 48 + (i % 5) * 28;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.82)' : 'rgba(125,211,252,0.58)';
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
  board.position.set(sign.x, sign.y, sign.z);
  board.castShadow = true;
  group.add(board);

  // Subtle glowing edge strip for UnrealBloomPass accent
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.05,
  });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(sign.w + 0.08, 0.06, 0.2), stripMat);
  strip.position.set(sign.x, sign.y - sign.h / 2 - 0.04, sign.z);
  group.add(strip);

  if (addPillars) {
    const h = sign.y - sign.h / 2;
    if (h > 0.25) {
      const pMat = stdMat(0x334155, { metalness: 0.45, roughness: 0.35 });
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, h, 8), pMat);
      pL.position.set(sign.x - sign.w * 0.38, h / 2, sign.z);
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
  inner.castShadow = true;
  inner.receiveShadow = true;
  const beltMat = toon(0x1e293b);
  const beltBox = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.56, 6.4), beltMat);
  beltBox.position.y = 0.28;
  const endN = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.56, 20), beltMat);
  endN.position.set(0, 0.28, -3.2);
  const endS = endN.clone();
  endS.position.z = 3.2;
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(6.1, 0.08, 6.5),
    stdMat(accentHex, { emissive: accentHex, emissiveIntensity: 1.1 })
  );
  trim.position.y = 0.58;
  const arch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 2.2), toon(0x475569));
  arch.position.y = 1.65;
  arch.castShadow = true;
  c.add(beltBox, endN, endS, inner, trim, arch);
  group.add(c);

  const bagColors = [0x2563eb, 0xef4444, 0xf59e0b, 0x10b981, 0x8b5cf6];
  for (let i = 0; i < 6; i += 1) {
    const bag = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.42, 0.84),
      toon(bagColors[(i + (beltLabel === '5' ? 0 : 2)) % bagColors.length])
    );
    body.castShadow = true;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.06), toon(0x0f172a));
    handle.position.set(0, 0.26, 0.24);
    if (beltLabel === '5' && i === 0) {
      body.material.color.setHex(0x0ea5e9);
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.04), stdMat(0xfde047, { emissive: 0xfacc15, emissiveIntensity: 1.3 }));
      tag.position.set(0, 0.22, -0.34);
      bag.add(tag);
    }
    bag.add(body, handle);
    bag.position.y = 0.82;
    c.add(bag);
    animatedSuitcases.push({
      mesh: bag,
      t: i / 6,
      speed: beltLabel === '5' ? 0.072 : -0.066,
      rx: 2.38,
      rz: 3.7,
    });
  }
}

function buildShuttleBus36(group, x, z) {
  const busContainer = new THREE.Group();
  busContainer.position.set(x, 0, z);
  const bus = new THREE.Group();

  // 11m real-world length, 2.55m width, 3.1m height
  const body = new THREE.Mesh(new THREE.BoxGeometry(11.0, 2.45, 2.55), toon(0xf97316));
  body.position.y = 1.62;
  body.castShadow = true;
  body.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.26, 2.48), toon(0xf8fafc));
  roof.position.y = 2.96;
  const winBand = new THREE.Mesh(new THREE.BoxGeometry(10.4, 1.0, 2.6), createGlassFacadeMaterial(0x93c5fd, 4, 1));
  winBand.position.y = 1.98;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(11.05, 0.26, 2.58), toon(0xfef08a));
  stripe.position.y = 1.1;

  // Destination LED badge
  const led = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.36, 0.08),
    stdMat(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.3 })
  );
  led.position.set(-5.52, 2.62, 0);
  led.rotation.y = Math.PI / 2;

  // Wheels
  const wheelMat = toon(0x1e293b);
  const hubMat = toon(0xe2e8f0);
  for (const wx of [-3.4, 3.4]) {
    for (const wz of [-1.25, 1.25]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.28, 16), wheelMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.48, wz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 12), hubMat);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(wx, 0.48, wz);
      bus.add(wheel, hub);
    }
  }
  bus.add(body, roof, winBand, stripe, led);
  attachGltfFallbackOrLoad('shuttle_bus', busContainer, bus, { targetHeight: 3.15 });
  group.add(busContainer);
}

function buildMerlionStatue(group, x, z) {
  const m = new THREE.Group();
  m.position.set(x, 0, z);

  // Circular fountain basin (11m diameter)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.42, 12, 36), toon(0xf1f5f9));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.48;
  rim.castShadow = true;
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(5.1, 32),
    stdMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.35, roughness: 0.1, metalness: 0.25, transparent: true, opacity: 0.88 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.36;

  // Pedestal + 6.5m tall stylized white Merlion
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.3, 1.4, 16), toon(0xe2e8f0));
  ped.position.y = 0.7;
  ped.castShadow = true;
  const body = new THREE.Mesh(new THREE.ConeGeometry(1.35, 4.4, 14), toon(0xf8fafc));
  body.position.set(0, 3.3, 0);
  body.rotation.x = -0.14;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.98, 16, 14), toon(0xf8fafc));
  head.position.set(0, 5.45, -0.35);
  head.castShadow = true;
  const mane = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.32, 10, 14), toon(0xe2e8f0));
  mane.position.set(0, 5.45, -0.12);
  // Water jet arc
  const jet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.36, 4.4, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
  );
  jet.position.set(0, 3.5, 1.8);
  jet.rotation.x = 0.88;
  m.add(rim, water, ped, body, head, mane, jet);
  group.add(m);
}

export function buildZone3D(zone, worldState) {
  const group = new THREE.Group();
  const interactableMeshes = new Map();
  const questBadges = new Map();
  const roamingNpcs = [];
  const allNpcEntries = [];
  const animatedSuitcases = [];
  const cloudGroups = [];
  const rippleRings = [];
  let gateLeft = null;
  let gateRight = null;
  let gateOpenProgress = 0;

  // === 1. Always-Daytime GLSL Sky Dome Shader ===
  const skyDome = makeDaytimeSkyDome();
  group.add(skyDome);

  // === 2. Fluffy Cel-Shaded Cumulus Clouds ===
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88, fog: false });
  for (let i = 0; i < 18; i += 1) {
    const cg = new THREE.Group();
    const ang = (i / 18) * Math.PI * 2;
    const dist = 120 + (i % 4) * 32;
    cg.position.set(Math.cos(ang) * dist, 52 + (i % 3) * 11, Math.sin(ang) * dist);
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(8.2, 12, 8), cloudMat);
    p1.scale.set(1.9, 0.62, 1.1);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(6.0, 10, 8), cloudMat);
    p2.position.set(7.5, -0.8, 1.5);
    p2.scale.set(1.5, 0.58, 1.0);
    const p3 = new THREE.Mesh(new THREE.SphereGeometry(5.6, 10, 8), cloudMat);
    p3.position.set(-7.2, -1.1, -1.0);
    p3.scale.set(1.4, 0.54, 1.0);
    cg.add(p1, p2, p3);
    cg.userData = { speed: 0.45 + (i % 4) * 0.16, angle: ang, dist };
    group.add(cg);
    cloudGroups.push(cg);
  }

  // === 3. Real-World Ground Surfaces (288m x 288m — NO green square grid!) ===
  // Warm light sandstone plaza base covering full outdoor world
  const stonePlaza = new THREE.Mesh(
    new THREE.PlaneGeometry(288, 288),
    stdMat(0xffffff, { roughness: 0.72, metalness: 0.02 })
  );
  stonePlaza.material.map = makeStonePaverTexture(24, 24);
  stonePlaza.rotation.x = -Math.PI / 2;
  stonePlaza.receiveShadow = true;
  stonePlaza.name = 'ground_floor';
  group.add(stonePlaza);

  // Soft botanical grass lawns for Park & side landscape islands
  const lawnMat = toon(0x4cc76b, { steps: 3 });
  const lawnRects = [
    [-58, -78, 52, 54], [62, -78, 60, 54], [0, -78, 38, 28],
    [-92, 62, 42, 46], [92, 62, 42, 46],
    [-112, -2, 22, 68], [112, -2, 22, 68],
  ];
  for (const [lx, lz, lw, ld] of lawnRects) {
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(lw, ld), lawnMat);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(lx, 0.015, lz);
    lawn.receiveShadow = true;
    group.add(lawn);
  }

  // Bright sparkling Marina Waterfront Basin at far north (z < -108)
  const marinaWater = new THREE.Mesh(
    new THREE.PlaneGeometry(288, 36),
    stdMat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.14, roughness: 0.1, metalness: 0.35 })
  );
  marinaWater.rotation.x = -Math.PI / 2;
  marinaWater.position.set(0, 0.01, -126);
  group.add(marinaWater);

  // Pearl Terrazzo Terminal Hall Interior Floor (Khu A)
  const termFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(78, 50),
    stdMat(0xffffff, { roughness: 0.32, metalness: 0.05 })
  );
  termFloor.material.map = makeTerrazzoTexture(14, 9);
  termFloor.rotation.x = -Math.PI / 2;
  termFloor.position.set(0, 0.03, 71);
  termFloor.receiveShadow = true;
  group.add(termFloor);

  // Security & Baggage Hall Terrazzo Floor (Khu B)
  const secFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(74, 62),
    stdMat(0xffffff, { roughness: 0.34, metalness: 0.05 })
  );
  secFloor.material.map = makeTerrazzoTexture(12, 10);
  secFloor.rotation.x = -Math.PI / 2;
  secFloor.position.set(-76, 0.03, -2);
  secFloor.receiveShadow = true;
  group.add(secFloor);

  // East-West Asphalt Transit Boulevard (z ∈ [24, 38]) with dashed line + 3 Zebra Crosswalks!
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(264, 14), toon(0x475569));
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(0, 0.025, 31);
  asphalt.receiveShadow = true;
  group.add(asphalt);

  const curbMat = toon(0xfacc15);
  for (const cz of [23.8, 38.2]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(264, 0.14, 0.45), curbMat);
    curb.position.set(0, 0.07, cz);
    group.add(curb);
  }
  const dashMat = toon(0xf8fafc);
  for (let dx = -124; dx <= 124; dx += 8) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.28), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(dx, 0.035, 31);
    group.add(dash);
  }
  // 3 crisp white Zebra Crosswalks connecting Terminal -> Plaza / Security / MRT
  for (const zx of [-58, 0, 64]) {
    for (let s = -2; s <= 2; s += 1) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 11.2), dashMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(zx + s * 2.1, 0.038, 31);
      group.add(stripe);
    }
  }

  // Grand Stone Promenade Carpet straight from Terminal Spawn -> Vortex -> Park
  const promCarpet = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 40), toon(0x0d9488));
  promCarpet.rotation.x = -Math.PI / 2;
  promCarpet.position.set(0, 0.035, 66);
  group.add(promCarpet);

  // === 4. KHU A: VAULTED 12.5m GLASS TERMINAL HALL ===
  const archSteelMat = stdMat(0xe2e8f0, { roughness: 0.28, metalness: 0.45 });
  const glassCurtainMat = createGlassFacadeMaterial(0xdbeafe, 6, 2);
  // Vaulted structural steel ceiling ribs (open front/back for unobstructed camera!)
  for (const az of [48, 60, 72, 84, 94]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(39, 0.65, 8, 28, Math.PI), archSteelMat);
    arch.scale.set(1.0, 0.34, 1.0); // ~13.2m peak height
    arch.position.set(0, 0.2, az);
    arch.castShadow = false;
    group.add(arch);
  }
  // North Terminal Glass Curtain Wall leaving wide open central exit [-6.5, 6.5]
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(31.5, 8.2, 0.38), glassCurtainMat);
  wallL.position.set(-22.25, 4.1, 46.0);
  const wallR = wallL.clone();
  wallR.position.x = 22.25;
  // 2.40m Automatic Glass Sliding Exit Doors (sleek silver transom frame)
  const exitFrameTop = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.28, 0.42), stdMat(0xcbd5e1, { roughness: 0.25, metalness: 0.55 }));
  exitFrameTop.position.set(0, 2.54, 46.0);
  const autoDoorMat = stdMat(0xbae6fd, { transparent: true, opacity: 0.45, roughness: 0.1 });
  const exitGlassL = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.4, 0.12), autoDoorMat);
  exitGlassL.position.set(-5.0, 1.2, 46.0);
  const exitGlassR = exitGlassL.clone();
  exitGlassR.position.x = 5.0;
  group.add(wallL, wallR, exitFrameTop, exitGlassL, exitGlassR);

  // Digital SG Arrival E-Kiosk (Blue)
  const kioskBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 1.6), toon(0x0369a1));
  kioskBase.position.set(13.0, 1.1, 63.9);
  kioskBase.castShadow = true;
  const screenMat = stdMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 1.25 });
  const scrL = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.82), screenMat);
  scrL.position.set(11.9, 1.38, 64.72);
  const scrR = scrL.clone();
  scrR.position.x = 14.1;
  group.add(kioskBase, scrL, scrR);

  // Check-in / SIM & Currency Counter (1.10m real-world height!)
  const simDesk = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.1, 2.6), toon(0xf8fafc));
  simDesk.position.set(-24.8, 0.55, 71.6);
  simDesk.castShadow = true;
  const simTop = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.1, 2.8), toon(0x5b21b6));
  simTop.position.set(-24.8, 1.12, 71.6);
  const simCanopy = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.4, 3.2), toon(0x4c1d95));
  simCanopy.position.set(-24.8, 3.3, 71.6);
  group.add(simDesk, simTop, simCanopy);

  // Restrooms / WC Block
  const wcBlock = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.6, 7.2), toon(0xe2e8f0));
  wcBlock.position.set(31.5, 1.8, 71.8);
  wcBlock.castShadow = true;
  group.add(wcBlock);

  // === 5. KHU B: SECURITY, IMMIGRATION & BAGGAGE HALL ===
  // Immigration Counters (1.10m height) leaving gate [-60.5, -55.5]
  const immL = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1.1, 2.4), toon(0xf8fafc));
  immL.position.set(-68.25, 0.55, 0.1);
  immL.castShadow = true;
  const immTopL = new THREE.Mesh(new THREE.BoxGeometry(15.7, 0.1, 2.6), toon(0x065f46));
  immTopL.position.set(-68.25, 1.12, 0.1);
  const immR = new THREE.Mesh(new THREE.BoxGeometry(14.5, 1.1, 2.4), toon(0xf8fafc));
  immR.position.set(-48.25, 0.55, 0.1);
  immR.castShadow = true;
  const immTopR = new THREE.Mesh(new THREE.BoxGeometry(14.7, 0.1, 2.6), toon(0x065f46));
  immTopR.position.set(-48.25, 1.12, 0.1);
  group.add(immL, immTopL, immR, immTopR);

  // 2.40m Motorized Dual Sliding Glass Gate
  const gateGlassMat = stdMat(0x67e8f9, { transparent: true, opacity: 0.5, emissive: 0x06b6d4, emissiveIntensity: 0.55 });
  gateLeft = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.4, 0.14), gateGlassMat);
  gateLeft.position.set(-59.25, 1.2, 0.1);
  gateRight = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.4, 0.14), gateGlassMat);
  gateRight.position.set(-56.75, 1.2, 0.1);
  group.add(gateLeft, gateRight);

  // Security Screening Arch
  const secArch = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 1.4), toon(0x1e293b));
  secArch.position.set(-67.2, 1.4, 14.5);
  secArch.castShadow = true;
  const secGlow = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 1.46), stdMat(0x10b981, { emissive: 0x10b981, emissiveIntensity: 1.25 }));
  secGlow.position.set(-67.2, 2.75, 14.5);
  group.add(secArch, secGlow);

  // 2 Oval Moving Carousels
  buildOvalCarousel(group, -82.0, -12.0, '3', 0x3b82f6, animatedSuitcases);
  buildOvalCarousel(group, -96.0, -12.0, '5', 0x10b981, animatedSuitcases);

  // Customs Counter + Green Lane Arch
  const cusDesk = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.1, 2.2), toon(0xf8fafc));
  cusDesk.position.set(-88.0, 0.55, -26.7);
  cusDesk.castShadow = true;
  const cusPillarL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.4, 0.6), toon(0x047857));
  cusPillarL.position.set(-92.4, 2.2, -26.8);
  const cusPillarR = cusPillarL.clone();
  cusPillarR.position.x = -83.6;
  group.add(cusDesk, cusPillarL, cusPillarR);

  // === 6. KHU C: 24m JEWEL RAIN VORTEX GEODESIC GLASS DOME ===
  const vortexGroup = new THREE.Group();
  group.add(vortexGroup);
  const poolRim = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.45, 12, 36), toon(0xf1f5f9));
  poolRim.rotation.x = Math.PI / 2;
  poolRim.position.y = 0.4;
  poolRim.castShadow = true;
  const poolWater = new THREE.Mesh(
    new THREE.CircleGeometry(6.7, 36),
    stdMat(0x38bdf8, { emissive: 0x06b6d4, emissiveIntensity: 0.35, roughness: 0.1, metalness: 0.25, transparent: true, opacity: 0.88 })
  );
  poolWater.rotation.x = -Math.PI / 2;
  poolWater.position.y = 0.3;
  vortexGroup.add(poolRim, poolWater);

  // Ripples
  for (let i = 0; i < 3; i += 1) {
    const rr = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.4, 28),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
    );
    rr.rotation.x = -Math.PI / 2;
    rr.position.y = 0.34;
    rr.userData = { phase: i / 3 };
    vortexGroup.add(rr);
    rippleRings.push(rr);
  }

  // Animated 23.5m Waterfall Funnel
  const waterfallTex = makeWaterfallTexture();
  const wfCone = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 1.05, 23.5, 32, 1, true),
    new THREE.MeshBasicMaterial({ map: waterfallTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  wfCone.position.y = 12.0;
  vortexGroup.add(wfCone);

  // Geodesic Glass Dome (wide open South/North central sightlines!)
  const domeGeo = new THREE.SphereGeometry(18.5, 20, 12, 0, Math.PI * 2, 0.16, Math.PI * 0.42);
  const domeGlass = new THREE.Mesh(
    domeGeo,
    stdMat(0xbae6fd, { transparent: true, opacity: 0.22, roughness: 0.08, metalness: 0.45, side: THREE.DoubleSide, depthWrite: false })
  );
  domeGlass.position.y = 8.4;
  const domeWire = new THREE.LineSegments(
    new THREE.WireframeGeometry(domeGeo),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.56 })
  );
  domeWire.position.y = 8.4;
  vortexGroup.add(domeGlass, domeWire);

  // 6 Steel Support Columns at 0°, 60°, 120°, 180°, 240°, 300° (clear North & South sightlines!)
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.56, 11.4, 10), archSteelMat);
    col.position.set(Math.cos(ang) * 16.8, 5.7, Math.sin(ang) * 16.8);
    col.castShadow = true;
    vortexGroup.add(col);
  }

  // Vortex info plaque pedestal
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.05, 0.35), toon(0x0f172a));
  plaque.position.set(0, 0.55, 11.9);
  plaque.castShadow = true;
  const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.72), screenMat);
  plaqueFace.position.set(0, 0.62, 12.1);
  vortexGroup.add(plaque, plaqueFace);

  // === 7. KHU D: 8.5m REFLECTIVE-GLASS MRT PAVILION & 11m SHUTTLE BUS 36 ===
  const mrtBack = new THREE.Mesh(new THREE.BoxGeometry(17.6, 5.8, 1.4), createGlassFacadeMaterial(0x93c5fd, 4, 2));
  mrtBack.position.set(78, 2.9, -22.2);
  mrtBack.castShadow = true;
  const mrtSideL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.2, 7.6), createGlassFacadeMaterial(0xbae6fd, 2, 2));
  mrtSideL.position.set(70.2, 2.6, -17.0);
  const mrtSideR = mrtSideL.clone();
  mrtSideR.position.x = 85.8;
  const mrtCanopy = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.75, 10.6), toon(0x1d4ed8));
  mrtCanopy.position.set(78, 5.85, -17.4);
  mrtCanopy.castShadow = true;
  const mrtCrown = new THREE.Mesh(new THREE.BoxGeometry(14.0, 2.2, 2.6), toon(0x0284c7));
  mrtCrown.position.set(78, 7.3, -18.5);
  group.add(mrtBack, mrtSideL, mrtSideR, mrtCanopy, mrtCrown);

  // Bus Shelter + 11m Shuttle Bus 36
  const shelterBack = new THREE.Mesh(new THREE.BoxGeometry(8.4, 2.4, 0.2), autoDoorMat);
  shelterBack.position.set(76.2, 1.2, 19.2);
  const shelterRoof = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.22, 2.8), toon(0x334155));
  shelterRoof.position.set(76.2, 2.65, 20.0);
  group.add(shelterBack, shelterRoof);
  buildShuttleBus36(group, 76.2, 24.6);

  // === 8. KHU E: KAYA GARDEN CAFÉ & 6.5m MERLION PARK ===
  const cafeDeck = new THREE.Mesh(new THREE.BoxGeometry(19, 0.16, 14), stdMat(0xffffff, { roughness: 0.72 }));
  cafeDeck.material.map = makeWoodTexture(7, 5);
  cafeDeck.position.set(-24.0, 0.08, -61.8);
  cafeDeck.receiveShadow = true;
  const cafeBar = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.1, 2.2), toon(0x78350f));
  cafeBar.position.set(-24.0, 0.62, -65.4);
  cafeBar.castShadow = true;
  const cafeTop = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.12, 2.5), toon(0xfef3c7));
  cafeTop.position.set(-24.0, 1.2, -65.4);
  const cafePergola = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.35, 5.2), toon(0x451a03));
  cafePergola.position.set(-24.0, 3.75, -65.4);
  cafePergola.castShadow = true;
  group.add(cafeDeck, cafeBar, cafeTop, cafePergola);

  // Glowing café lanterns
  const lanternMat = stdMat(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.4 });
  for (let i = -3; i <= 3; i += 1) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), lanternMat);
    l.position.set(-24.0 + i * 1.35, 3.38, -63.4);
    group.add(l);
  }
  for (const [ux, uz, col] of [[-29.5, -57.5, 0xd97706], [-18.5, -57.5, 0x0d9488]]) {
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.08, 14), toon(0xfef3c7));
    tbl.position.set(ux, 0.78, uz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), toon(0x44403c));
    pole.position.set(ux, 1.5, uz);
    const umb = new THREE.Mesh(new THREE.ConeGeometry(2.2, 0.65, 10), toon(col, { side: THREE.DoubleSide }));
    umb.position.set(ux, 2.95, uz);
    umb.castShadow = true;
    group.add(tbl, pole, umb);
  }

  buildMerlionStatue(group, 22.0, -88.0);

  // === 9. Reflective Glass Curtain-Wall Skyline Buildings (18m - 36m tall) ===
  const skylineSpecs = [
    [-124, -46, 22, 34, 18], [-126, 18, 18, 28, 20], [-118, 88, 24, 24, 20],
    [122, -46, 22, 36, 18], [126, 18, 20, 26, 22], [116, 88, 26, 22, 18],
    [-82, 118, 26, 20, 14], [82, 118, 26, 22, 14],
    [-162, -96, 28, 42, 22], [-112, -148, 26, 38, 22], [-44, -156, 32, 46, 24],
    [42, -156, 28, 52, 24], [110, -148, 28, 40, 22], [160, -90, 26, 36, 22],
  ];
  skylineSpecs.forEach(([bx, bz, bw, bh, bd], i) => {
    const facadeMat = createGlassFacadeMaterial(i % 2 === 0 ? 0xdbeafe : 0xbae6fd, Math.max(2, Math.round(bw / 6)), Math.max(3, Math.round(bh / 8)));
    const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), facadeMat);
    tower.position.set(bx, bh / 2, bz);
    tower.receiveShadow = true;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.6, 0.8, bd + 0.6), toon(0x94a3b8));
    crown.position.set(bx, bh + 0.4, bz);
    group.add(tower, crown);
  });

  // === 10. InstancedMesh Repeated Props ===
  const instancedProps = buildInstancedProps3D();
  group.add(instancedProps.group);

  // === 11. All Wayfinding Signs ===
  for (const sign of zone.signs || []) {
    const mounted = sign.id === 'sign_terminal_exit' || sign.id === 'sign_immigration_header' || sign.id === 'sign_mrt_pavilion' || sign.id === 'sign_kaya_cafe' || sign.id === 'sign_checkin_sim' || sign.id === 'sign_restrooms' || sign.id === 'sign_customs_arch';
    addSignBoard(group, sign, !mounted);
  }

  // === 12. Shared 2.5m Glowing Proximity Ring & Active Waypoint Beacon ===
  const proximityRing = new THREE.Group();
  const ringOuter = new THREE.Mesh(
    new THREE.RingGeometry(0.72, 0.92, 32),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.55,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    })
  );
  ringOuter.rotation.x = -Math.PI / 2;
  const ringInner = new THREE.Mesh(
    new THREE.CircleGeometry(0.72, 32),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
  );
  ringInner.rotation.x = -Math.PI / 2;
  proximityRing.add(ringOuter, ringInner);
  proximityRing.position.y = 0.08;
  proximityRing.visible = false;
  group.add(proximityRing);

  // Active Waypoint 3D Beacon Pillar + Floating Player Guide Chevron
  const wpBeacon = new THREE.Group();
  const wpPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.55, 16, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false })
  );
  wpPillar.position.y = 8;
  const wpDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.65, 0),
    stdMat(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.4 })
  );
  wpDiamond.position.y = 3.2;
  wpBeacon.add(wpPillar, wpDiamond);
  wpBeacon.visible = false;
  group.add(wpBeacon);

  const guideChevron = new THREE.Mesh(
    new THREE.ConeGeometry(0.26, 0.65, 4),
    stdMat(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.25 })
  );
  guideChevron.rotation.x = Math.PI / 2;
  guideChevron.visible = false;
  group.add(guideChevron);

  // === 13. All 23+ Interactable NPCs & Props ===
  for (const obj of zone.interactables || []) {
    const markerGroup = new THREE.Group();
    markerGroup.position.set(obj.x, 0, obj.z);

    if (obj.kind === 'npc') {
      const npc = createCharacter3D({
        isNpc: true,
        npcRole: obj.npcRole || 'traveler',
        pose: obj.pose || 'stand',
        hasRollingSuitcase: Boolean(obj.hasRollingSuitcase),
        suitcaseColor: obj.suitcaseColor ?? 0x0284c7,
      });
      npc.rotation.y = obj.rotY ?? 0;
      markerGroup.add(npc);
      const entry = {
        id: obj.id,
        obj,
        group: markerGroup,
        npc,
        isMoving: false,
        wpIndex: 0,
        waypoints: Array.isArray(obj.waypoints) && obj.waypoints.length >= 2 ? obj.waypoints : null,
      };
      allNpcEntries.push(entry);
      if (entry.waypoints) roamingNpcs.push(entry);
      markerGroup.userData = entry;
    } else {
      const padColor = obj.highlightWhenObjectiveMissing ? 0xf59e0b : 0x06b6d4;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1.08, 28),
        stdMat(padColor, { emissive: padColor, emissiveIntensity: 1.05, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      markerGroup.add(ring);
    }

    if (obj.questIcon) {
      const badge = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26, 0),
        stdMat(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 1.4 })
      );
      badge.position.set(0, obj.kind === 'npc' ? 2.48 : 2.1, 0);
      markerGroup.add(badge);
      questBadges.set(obj.id, { mesh: badge, obj });
    }

    group.add(markerGroup);
    interactableMeshes.set(obj.id, markerGroup);
  }

  function update(dt, elapsedTime, currentW3, nearestObj, activeWaypoint, playerPos) {
    // Waterfall flow & mist ripples
    waterfallTex.offset.y += dt * 0.85;
    for (const r of rippleRings) {
      const p = (r.userData.phase + elapsedTime * 0.42) % 1;
      const sc = 1 + p * 3.4;
      r.scale.set(sc, sc, 1);
      r.material.opacity = (1 - p) * 0.58;
    }

    // Drifting clouds
    for (const cg of cloudGroups) {
      cg.userData.angle += dt * 0.008 * cg.userData.speed;
      cg.position.x = Math.cos(cg.userData.angle) * cg.userData.dist;
      cg.position.z = Math.sin(cg.userData.angle) * cg.userData.dist;
    }

    // Wind sway on instanced palm fronds
    instancedProps.updateWind(elapsedTime);

    // Circulating oval baggage carousels
    for (const s of animatedSuitcases) {
      s.t = (s.t + dt * s.speed + 1) % 1;
      const theta = s.t * Math.PI * 2;
      s.mesh.position.x = Math.cos(theta) * s.rx;
      s.mesh.position.z = Math.sin(theta) * s.rz;
      s.mesh.rotation.y = -theta;
    }

    // Immigration dual glass sliding gate
    const done = new Set(currentW3?.completedObjectives || []);
    const targetOpen = done.has('obj_sg_immigration') ? 1 : 0;
    gateOpenProgress += (targetOpen - gateOpenProgress) * Math.min(1, dt * 4.5);
    if (gateLeft && gateRight) {
      gateLeft.position.x = -59.25 - gateOpenProgress * 2.35;
      gateRight.position.x = -56.75 + gateOpenProgress * 2.35;
    }

    // Bob active quest badges
    for (const [, entry] of questBadges.entries()) {
      const show = entry.obj.highlightWhenObjectiveMissing && !done.has(entry.obj.highlightWhenObjectiveMissing);
      entry.mesh.visible = Boolean(show);
      if (show) {
        entry.mesh.rotation.y = elapsedTime * 2.4;
        entry.mesh.position.y = (entry.obj.kind === 'npc' ? 2.48 : 2.1) + Math.sin(elapsedTime * 3.8) * 0.14;
      }
    }

    // 2.5m glowing proximity ring snapping under nearest interactable
    if (nearestObj) {
      const mg = interactableMeshes.get(nearestObj.id);
      const tx = mg ? mg.position.x : nearestObj.x;
      const tz = mg ? mg.position.z : nearestObj.z;
      proximityRing.visible = true;
      proximityRing.position.set(tx, 0.08, tz);
      const pulse = 1.0 + Math.sin(elapsedTime * 5.0) * 0.09;
      proximityRing.scale.set(pulse, 1, pulse);
    } else {
      proximityRing.visible = false;
    }

    // Active Mini-map Waypoint 3D Beacon & Player Guide Chevron
    if (activeWaypoint && playerPos) {
      wpBeacon.visible = true;
      wpBeacon.position.set(activeWaypoint.x, 0, activeWaypoint.z);
      wpDiamond.rotation.y = elapsedTime * 2.5;
      wpDiamond.position.y = 3.2 + Math.sin(elapsedTime * 3.2) * 0.25;

      const dx = activeWaypoint.x - playerPos.x;
      const dz = activeWaypoint.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 4.0) {
        const ang = Math.atan2(dx, dz);
        guideChevron.visible = true;
        guideChevron.position.set(playerPos.x + (dx / dist) * 1.9, 0.52, playerPos.z + (dz / dist) * 1.9);
        guideChevron.rotation.y = ang;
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
    roamingNpcs,
    instancedBatchCount: instancedProps.instancedBatchCount,
    npcCount: allNpcEntries.length,
    update,
    applyTheme() {}, // Always-daytime anime sky!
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
