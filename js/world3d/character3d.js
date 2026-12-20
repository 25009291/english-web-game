import * as THREE from '../vendor/three.module.min.js';

let cachedToonGradient = null;
let cachedOutlineMat = null;

export function getToonGradientMap() {
  if (cachedToonGradient) return cachedToonGradient;
  // 4-step stylized cel-shading ramp (deep shadow -> mid shadow -> lit -> bright rim)
  const data = new Uint8Array([
    105, 105, 105, 255,
    165, 165, 165, 255,
    220, 220, 220, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonGradient = tex;
  return tex;
}

function getOutlineMaterial() {
  if (cachedOutlineMat) return cachedOutlineMat;
  cachedOutlineMat = new THREE.MeshBasicMaterial({
    color: 0x1b1a29,
    side: THREE.BackSide,
  });
  return cachedOutlineMat;
}

function toonMat(color, opts = {}) {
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

function addOutlineShell(mesh, scale = 1.055) {
  const shell = new THREE.Mesh(mesh.geometry, getOutlineMaterial());
  shell.scale.setScalar(scale);
  shell.castShadow = false;
  shell.receiveShadow = false;
  mesh.add(shell);
  return shell;
}

function makeAnimeEyeTexture(irisColorHex = '#2563eb') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  // Sclera oval
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(64, 68, 46, 50, 0, 0, Math.PI * 2);
  ctx.fill();

  // Upper eyelid soft shadow
  ctx.fillStyle = 'rgba(30, 41, 59, 0.16)';
  ctx.beginPath();
  ctx.ellipse(64, 42, 46, 32, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Iris gradient
  const grad = ctx.createLinearGradient(64, 28, 64, 114);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.42, irisColorHex);
  grad.addColorStop(1, '#93c5fd');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(64, 70, 32, 40, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pupil
  ctx.fillStyle = '#0b1120';
  ctx.beginPath();
  ctx.ellipse(64, 68, 14, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Upper eyelash arc (crisp anime ink)
  ctx.strokeStyle = '#1e1b2e';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(64, 78, 48, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  // Bright catchlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(48, 52, 11, 13, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(82, 86, 6.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getOutfitStyle(outfitId) {
  switch (outfitId) {
    case 'outfit_safari_vest':
      return {
        body: 0xd97706,
        accent: 0xfbbf24,
        sleeve: 0xf8fafc,
        collar: 0x92400e,
        scarf: 0x0d9488,
        pants: 0x44403c,
        boots: 0x57381f,
        longCoat: false,
      };
    case 'outfit_trench_coat':
      return {
        body: 0xd6b084,
        accent: 0x92400e,
        sleeve: 0xc89e6e,
        collar: 0x1e293b,
        scarf: 0xbe123c,
        pants: 0x334155,
        boots: 0x3b2314,
        longCoat: true,
      };
    case 'outfit_diplomat_blazer':
      return {
        body: 0x1e3a8a,
        accent: 0xfbbf24,
        sleeve: 0x1d4ed8,
        collar: 0xffffff,
        scarf: 0xdc2626,
        pants: 0x0f172a,
        boots: 0x1e293b,
        longCoat: true,
      };
    case 'outfit_surf_hoodie':
      return {
        body: 0x0891b2,
        accent: 0xfde047,
        sleeve: 0x06b6d4,
        collar: 0xecfeff,
        scarf: 0xfbbf24,
        pants: 0x1e293b,
        boots: 0xf8fafc,
        longCoat: false,
      };
    case 'outfit_nyc_jacket':
      return {
        body: 0x7c3aed,
        accent: 0xfde047,
        sleeve: 0xf8fafc,
        collar: 0x5b21b6,
        scarf: 0xf43f5e,
        pants: 0x1e293b,
        boots: 0x312e81,
        longCoat: false,
      };
    case 'outfit_traveler_tee':
    default:
      // Genshin-inspired sky-blue & gold traveler jacket
      return {
        body: 0x2563eb,
        accent: 0xfbbf24,
        sleeve: 0xf1f5f9,
        collar: 0x0ea5e9,
        scarf: 0x38bdf8,
        pants: 0x1e293b,
        boots: 0x3b2314,
        longCoat: false,
      };
  }
}

function getNpcStyle(npcRole) {
  switch (npcRole) {
    case 'officer':
      return {
        skin: 0xf6d0b4, hair: 0x1e293b, iris: '#1e3a8a',
        body: 0x1e3a8a, accent: 0xfbbf24, sleeve: 0x1d4ed8, collar: 0xe0f2fe,
        scarf: 0x0ea5e9, pants: 0x0f172a, boots: 0x111827, longCoat: true,
        hairStyle: 'short', hat: 'hat_pilot_cap',
      };
    case 'customs':
      return {
        skin: 0xf2c5a6, hair: 0x334155, iris: '#0f766e',
        body: 0x0f766e, accent: 0xfde047, sleeve: 0x115e59, collar: 0xf0fdfa,
        scarf: 0x14b8a6, pants: 0x1e293b, boots: 0x0f172a, longCoat: false,
        hairStyle: 'short', hat: 'hat_pilot_cap',
      };
    case 'clara':
      return {
        skin: 0xffe2cc, hair: 0xb45309, iris: '#0284c7',
        body: 0xf43f5e, accent: 0xfde68a, sleeve: 0xfff1f2, collar: 0xffffff,
        scarf: 0xfbbf24, pants: 0x334155, boots: 0x7c2d12, longCoat: true,
        hairStyle: 'long', hat: 'hat_beret_classic',
      };
    case 'helper':
      return {
        skin: 0xe8b896, hair: 0x1f2937, iris: '#059669',
        body: 0x059669, accent: 0xfde047, sleeve: 0x10b981, collar: 0xecfdf5,
        scarf: 0xf59e0b, pants: 0x1f2937, boots: 0x1e293b, longCoat: false,
        hairStyle: 'ponytail', hat: 'hat_merlion_visor',
      };
    case 'uncle':
      return {
        skin: 0xf0bfa0, hair: 0x94a3b8, iris: '#78350f',
        body: 0xfffbeb, accent: 0xd97706, sleeve: 0x92400e, collar: 0xf59e0b,
        scarf: 0xb45309, pants: 0x44403c, boots: 0x292524, longCoat: true,
        hairStyle: 'short', hat: 'barista_cap',
      };
    case 'kiosk_staff':
      return {
        skin: 0xffe0c8, hair: 0x312e81, iris: '#7c3aed',
        body: 0x6d28d9, accent: 0x38bdf8, sleeve: 0xf8fafc, collar: 0xe0e7ff,
        scarf: 0x38bdf8, pants: 0x1e1b4b, boots: 0x1e293b, longCoat: false,
        hairStyle: 'ponytail', hat: null,
      };
    case 'priya':
      return {
        skin: 0xc68e68, hair: 0x111827, iris: '#1d4ed8',
        body: 0x0284c7, accent: 0x38bdf8, sleeve: 0x0369a1, collar: 0xf8fafc,
        scarf: 0xfde047, pants: 0x1e293b, boots: 0x0f172a, longCoat: false,
        hairStyle: 'long', hat: 'hat_starter_cap',
      };
    case 'mei':
      return {
        skin: 0xffe2cc, hair: 0x1e293b, iris: '#6d28d9',
        body: 0x6d28d9, accent: 0xfbbf24, sleeve: 0x7c3aed, collar: 0xf5f3ff,
        scarf: 0xfbbf24, pants: 0x1e1b4b, boots: 0x1e293b, longCoat: true,
        hairStyle: 'long', hat: null,
      };
    case 'raj':
      return {
        skin: 0xd9a17a, hair: 0x1e293b, iris: '#b45309',
        body: 0xb91c1c, accent: 0xfbbf24, sleeve: 0x991b1b, collar: 0xfef3c7,
        scarf: 0xfbbf24, pants: 0x1f2937, boots: 0x111827, longCoat: false,
        hairStyle: 'short', hat: 'hat_pilot_cap',
      };
    case 'auntie':
      return {
        skin: 0xf2c2a2, hair: 0x334155, iris: '#be123c',
        body: 0xe11d48, accent: 0xfde047, sleeve: 0xf43f5e, collar: 0xfff1f2,
        scarf: 0xfbbf24, pants: 0x334155, boots: 0x1e293b, longCoat: false,
        hairStyle: 'ponytail', hat: null,
      };
    case 'alex':
      return {
        skin: 0xffe0c8, hair: 0x92400e, iris: '#0284c7',
        body: 0xf59e0b, accent: 0x38bdf8, sleeve: 0xd97706, collar: 0xffffff,
        scarf: 0x0ea5e9, pants: 0x1e293b, boots: 0x3b2314, longCoat: false,
        hairStyle: 'short', hat: 'hat_headphones',
      };
    default:
      return {
        skin: 0xffe3ce, hair: 0x3b2b26, iris: '#2563eb',
        ...getOutfitStyle('outfit_traveler_tee'),
        hairStyle: 'traveler', hat: null,
      };
  }
}

function addHatMesh(hatGroup, hatId) {
  hatGroup.clear();
  if (!hatId) return;

  if (hatId === 'hat_starter_cap') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      toonMat(0x2563eb)
    );
    dome.position.y = 0.04;
    addOutlineShell(dome, 1.05);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.032, 0.19), toonMat(0x1d4ed8));
    brim.position.set(0, 0.04, 0.2);
    brim.rotation.x = 0.12;
    const emblem = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), toonMat(0xfbbf24));
    emblem.position.set(0, 0.16, 0.17);
    hatGroup.add(dome, brim, emblem);
    return;
  }

  if (hatId === 'hat_merlion_visor') {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.21, 0.075, 18, 1, true),
      toonMat(0x10b981, { side: THREE.DoubleSide })
    );
    band.position.y = 0.075;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.028, 0.19), toonMat(0x059669));
    brim.position.set(0, 0.055, 0.21);
    brim.rotation.x = 0.1;
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), toonMat(0xfef08a));
    crest.position.set(0, 0.1, 0.22);
    hatGroup.add(band, brim, crest);
    return;
  }

  if (hatId === 'hat_pilot_cap') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.21, 0.1, 20), toonMat(0x1e293b));
    crown.position.y = 0.11;
    addOutlineShell(crown, 1.05);
    const goldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.218, 0.218, 0.03, 20), toonMat(0xfbbf24));
    goldBand.position.y = 0.068;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.026, 0.17), toonMat(0x020617));
    brim.position.set(0, 0.048, 0.2);
    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), toonMat(0xfde047));
    badge.position.set(0, 0.11, 0.23);
    hatGroup.add(crown, goldBand, brim, badge);
    return;
  }

  if (hatId === 'barista_cap') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
      toonMat(0x78350f)
    );
    dome.position.y = 0.05;
    addOutlineShell(dome, 1.05);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.025, 0.15), toonMat(0x451a03));
    brim.position.set(0, 0.045, 0.18);
    hatGroup.add(dome, brim);
    return;
  }

  if (hatId === 'hat_beret_classic') {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.23, 18, 12), toonMat(0xbe123c));
    puff.scale.set(1.14, 0.42, 1.06);
    puff.position.set(0.03, 0.14, -0.01);
    puff.rotation.z = -0.18;
    addOutlineShell(puff, 1.05);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 8), toonMat(0x881337));
    stem.position.set(0.05, 0.23, -0.01);
    hatGroup.add(puff, stem);
    return;
  }

  if (hatId === 'hat_headphones') {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.025, 10, 24, Math.PI), toonMat(0x334155));
    arch.position.y = 0.02;
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.055, 14), toonMat(0x0ea5e9));
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.22, -0.02, 0.01);
    const cupR = cupL.clone();
    cupR.position.x = 0.22;
    hatGroup.add(arch, cupL, cupR);
    return;
  }

  if (hatId === 'hat_aussie_bucket') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.15, 18), toonMat(0x06b6d4));
    crown.position.y = 0.11;
    addOutlineShell(crown, 1.05);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.025, 20), toonMat(0x0891b2));
    brim.position.y = 0.05;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.026, 18), toonMat(0xfde047));
    stripe.position.y = 0.08;
    hatGroup.add(crown, brim, stripe);
    return;
  }

  if (hatId === 'hat_london_bowler') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      toonMat(0x1e293b)
    );
    dome.position.y = 0.08;
    addOutlineShell(dome, 1.05);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.29, 0.026, 20), toonMat(0x0f172a));
    brim.position.y = 0.055;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.212, 0.032, 18), toonMat(0x3b82f6));
    band.position.y = 0.08;
    hatGroup.add(dome, brim, band);
    return;
  }

  if (hatId === 'hat_nyc_beanie') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      toonMat(0x8b5cf6)
    );
    dome.position.y = 0.055;
    addOutlineShell(dome, 1.05);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.038, 10, 20), toonMat(0x6d28d9));
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.06;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 12), toonMat(0xc4b5fd));
    pom.position.y = 0.27;
    hatGroup.add(dome, cuff, pom);
    return;
  }

  if (hatId === 'hat_oxford_grad') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.2, 0.09, 16), toonMat(0x1e293b));
    cap.position.y = 0.085;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.026, 0.39), toonMat(0x0f172a));
    board.position.y = 0.145;
    board.rotation.y = Math.PI / 4;
    const tassel = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.14, 0.032), toonMat(0xfbbf24));
    tassel.position.set(0.2, 0.075, 0.04);
    hatGroup.add(cap, board, tassel);
  }
}

function addAccessoryMesh(bodyAccGroup, headAccGroup, accId) {
  bodyAccGroup.clear();
  headAccGroup.clear();
  if (!accId) return;

  if (accId === 'acc_starter_backpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.15), toonMat(0x0d9488));
    pack.position.set(0, 1.07, -0.175);
    pack.castShadow = true;
    addOutlineShell(pack, 1.055);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.12, 0.06), toonMat(0x115e59));
    flap.position.set(0, 1.18, -0.25);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.13, 0.05), toonMat(0x0f766e));
    pocket.position.set(0, 0.99, -0.26);
    const goldBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.025), toonMat(0xfbbf24));
    goldBuckle.position.set(0, 1.13, -0.285);
    // Straps over shoulders
    const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.3, 0.14), toonMat(0x115e59));
    strapL.position.set(-0.095, 1.1, 0.01);
    const strapR = strapL.clone();
    strapR.position.x = 0.095;
    bodyAccGroup.add(pack, flap, pocket, goldBuckle, strapL, strapR);
    return;
  }

  if (accId === 'acc_camera') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.095, 0.07), toonMat(0x1e293b));
    body.position.set(0, 1.04, 0.17);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.045, 12), toonMat(0x38bdf8));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 1.04, 0.215);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 8, 18), toonMat(0x92400e));
    strap.rotation.x = 0.45;
    strap.position.set(0, 1.14, 0.06);
    bodyAccGroup.add(body, lens, strap);
    return;
  }

  if (accId === 'acc_sunglasses') {
    const lensMat = toonMat(0x0f172a);
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.072, 0.025), lensMat);
    left.position.set(-0.08, 0.01, 0.198);
    const right = left.clone();
    right.position.x = 0.08;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.02), toonMat(0xfbbf24));
    bridge.position.set(0, 0.02, 0.202);
    headAccGroup.add(left, right, bridge);
    return;
  }

  if (accId === 'acc_passport_bag') {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.065), toonMat(0x92400e));
    pouch.position.set(0.17, 0.85, 0.06);
    addOutlineShell(pouch, 1.06);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.014, 8, 22), toonMat(0x78350f));
    strap.rotation.y = Math.PI / 2;
    strap.rotation.z = 0.55;
    strap.position.set(0.01, 1.04, 0);
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), toonMat(0xfbbf24));
    emblem.position.set(0.17, 0.86, 0.1);
    bodyAccGroup.add(pouch, strap, emblem);
    return;
  }

  if (accId === 'acc_coffee_cup') {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.11, 12), toonMat(0xf8fafc));
    cup.position.set(0.25, 0.88, 0.15);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.045, 12), toonMat(0xb45309));
    sleeve.position.set(0.25, 0.88, 0.15);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.018, 12), toonMat(0x475569));
    lid.position.set(0.25, 0.94, 0.15);
    bodyAccGroup.add(cup, sleeve, lid);
    return;
  }

  if (accId === 'acc_red_umbrella') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.82, 8), toonMat(0x78350f));
    shaft.position.set(0.27, 1.32, 0.05);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.2, 14), toonMat(0xdc2626));
    canopy.position.set(0.27, 1.72, 0.05);
    canopy.castShadow = true;
    addOutlineShell(canopy, 1.03);
    bodyAccGroup.add(shaft, canopy);
    return;
  }

  if (accId === 'acc_oxford_scroll') {
    const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 12), toonMat(0xfef3c7));
    scroll.position.set(0.24, 0.92, 0.12);
    scroll.rotation.z = 0.45;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.038, 12), toonMat(0xec4899));
    ribbon.position.set(0.24, 0.92, 0.12);
    ribbon.rotation.z = 0.45;
    bodyAccGroup.add(scroll, ribbon);
  }
}

export function createCharacter3D({
  equipped = {},
  isNpc = false,
  npcRole = 'traveler',
} = {}) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  // Soft grounding shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 20),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.24, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const npcCfg = isNpc ? getNpcStyle(npcRole) : null;
  const style = isNpc ? npcCfg : getOutfitStyle(equipped?.outfit);
  const skinColor = isNpc ? npcCfg.skin : 0xffe4cf;
  const hairColor = isNpc ? npcCfg.hair : 0x2f2538;
  const irisHex = isNpc ? npcCfg.iris : '#0284c7';
  const hairStyle = isNpc ? npcCfg.hairStyle : 'traveler';

  const skinMat = toonMat(skinColor);
  const hairMat = toonMat(hairColor);
  const bodyMat = toonMat(style.body);
  const accentMat = toonMat(style.accent);
  const sleeveMat = toonMat(style.sleeve);
  const collarMat = toonMat(style.collar);
  const scarfMat = toonMat(style.scarf);
  const pantsMat = toonMat(style.pants);
  const bootMat = toonMat(style.boots);

  // --- Articulated Legs (~0.80m tall) ---
  function buildLeg(sideSign) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(sideSign * 0.095, 0.80, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.25, 6, 12), pantsMat);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    addOutlineShell(thigh, 1.07);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.37, 0);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.23, 6, 12), pantsMat);
    calf.position.y = -0.16;
    calf.castShadow = true;
    addOutlineShell(calf, 1.07);

    const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.06, 12), accentMat);
    bootCuff.position.y = -0.25;

    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.068, 0.16, 12), bootMat);
    boot.position.y = -0.34;
    boot.castShadow = true;
    addOutlineShell(boot, 1.07);

    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), bootMat);
    toe.scale.set(0.95, 0.65, 1.35);
    toe.position.set(0, -0.39, 0.055);
    toe.castShadow = true;

    kneePivot.add(calf, bootCuff, boot, toe);
    hipPivot.add(thigh, kneePivot);
    return { hipPivot, kneePivot };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  rig.add(leftLeg.hipPivot, rightLeg.hipPivot);

  // --- Torso / Jacket / Coat (~0.48m tall) ---
  const hip = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.17, 0.16, 14), pantsMat);
  hip.position.y = 0.84;
  hip.castShadow = true;
  rig.add(hip);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.156, 0.045, 16), toonMat(0x271e19));
  belt.position.y = 0.90;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.025), accentMat);
  buckle.position.set(0, 0.90, 0.155);
  rig.add(belt, buckle);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.14, 0.36, 14), bodyMat);
  torso.position.y = 1.09;
  torso.castShadow = true;
  addOutlineShell(torso, 1.055);
  rig.add(torso);

  // Coat tail / explorer tunic skirt (flares gracefully)
  const coatTailGroup = new THREE.Group();
  coatTailGroup.position.set(0, 0.92, -0.02);
  const tailGeo = new THREE.BoxGeometry(0.32, style.longCoat ? 0.42 : 0.24, 0.04);
  const coatTail = new THREE.Mesh(tailGeo, bodyMat);
  coatTail.position.set(0, style.longCoat ? -0.19 : -0.1, -0.11);
  coatTail.rotation.x = 0.16;
  coatTail.castShadow = true;
  addOutlineShell(coatTail, 1.05);
  const tailTrim = new THREE.Mesh(new THREE.BoxGeometry(0.325, 0.032, 0.044), accentMat);
  tailTrim.position.set(0, style.longCoat ? -0.38 : -0.2, -0.13);
  coatTailGroup.add(coatTail, tailTrim);
  rig.add(coatTailGroup);

  // Collar + chest emblem
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.032, 8, 16), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.27;
  rig.add(collar);

  const chestDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), accentMat);
  chestDiamond.position.set(0, 1.19, 0.168);
  rig.add(chestDiamond);

  // Flowing Traveler Scarf / Capelet (waves with wind & speed!)
  const scarfNeck = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.036, 8, 18), scarfMat);
  scarfNeck.rotation.x = Math.PI / 2;
  scarfNeck.position.y = 1.26;
  rig.add(scarfNeck);

  const scarfPivot = new THREE.Group();
  scarfPivot.position.set(0.06, 1.24, -0.14);
  const scarfSeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.024), scarfMat);
  scarfSeg1.position.set(0, -0.1, -0.02);
  scarfSeg1.rotation.x = 0.22;
  addOutlineShell(scarfSeg1, 1.07);

  const scarfTipPivot = new THREE.Group();
  scarfTipPivot.position.set(0, -0.2, -0.04);
  const scarfSeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.022), scarfMat);
  scarfSeg2.position.set(0, -0.1, -0.02);
  scarfSeg2.rotation.x = 0.18;
  addOutlineShell(scarfSeg2, 1.07);
  const scarfGold = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.03, 0.026), accentMat);
  scarfGold.position.set(0, -0.2, -0.035);
  scarfTipPivot.add(scarfSeg2, scarfGold);
  scarfPivot.add(scarfSeg1, scarfTipPivot);
  rig.add(scarfPivot);

  // --- Articulated Arms ---
  function buildArm(sideSign) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(sideSign * 0.215, 1.23, 0);

    const shoulderPad = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), bodyMat);
    addOutlineShell(shoulderPad, 1.08);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.17, 5, 10), sleeveMat);
    upperArm.position.y = -0.13;
    upperArm.castShadow = true;
    addOutlineShell(upperArm, 1.07);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.24, 0);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.16, 5, 10), sleeveMat);
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    addOutlineShell(forearm, 1.07);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.044, 0.04, 10), accentMat);
    cuff.position.y = -0.21;

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), skinMat);
    hand.position.y = -0.255;

    elbowPivot.add(forearm, cuff, hand);
    shoulderPivot.add(shoulderPad, upperArm, elbowPivot);
    return { shoulderPivot, elbowPivot };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  rig.add(leftArm.shoulderPivot, rightArm.shoulderPivot);

  // --- Neck & Anime Head (~5.2-head sleek proportions) ---
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.1, 10), skinMat);
  neck.position.y = 1.31;
  rig.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.49, 0.01);
  rig.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 24, 20), skinMat);
  head.scale.set(1.0, 1.04, 0.96);
  head.castShadow = true;
  addOutlineShell(head, 1.045);
  headPivot.add(head);

  // Subtle ears
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), skinMat);
  earL.position.set(-0.192, -0.015, -0.01);
  earL.scale.set(0.55, 0.9, 0.8);
  const earR = earL.clone();
  earR.position.x = 0.192;
  headPivot.add(earL, earR);

  // Anime Painted Eyes + Blinking Eyelids
  const eyeTex = makeAnimeEyeTexture(irisHex);
  const eyeMat = new THREE.MeshBasicMaterial({ map: eyeTex, transparent: true, alphaTest: 0.05 });
  const eyeGeo = new THREE.PlaneGeometry(0.095, 0.105);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.072, -0.015, 0.184);
  eyeL.rotation.y = -0.22;
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.072, -0.015, 0.184);
  eyeR.rotation.y = 0.22;

  const browMat = toonMat(hairColor);
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.01), browMat);
  browL.position.set(-0.072, 0.054, 0.182);
  browL.rotation.z = 0.08;
  browL.rotation.y = -0.2;
  const browR = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.01), browMat);
  browR.position.set(0.072, 0.054, 0.182);
  browR.rotation.z = -0.08;
  browR.rotation.y = 0.2;

  const blushMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.34, depthWrite: false });
  const blushL = new THREE.Mesh(new THREE.CircleGeometry(0.032, 12), blushMat);
  blushL.position.set(-0.115, -0.068, 0.168);
  blushL.rotation.y = -0.45;
  const blushR = blushL.clone();
  blushR.position.x = 0.115;
  blushR.rotation.y = 0.45;

  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0055, 6, 12, Math.PI), toonMat(0x9a3412));
  smile.position.set(0, -0.095, 0.178);
  smile.rotation.z = Math.PI;

  headPivot.add(eyeL, eyeR, browL, browR, blushL, blushR, smile);

  // Layered Genshin-style Hair
  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.214, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.65),
    hairMat
  );
  hairCrown.position.set(0, 0.025, -0.022);
  hairCrown.rotation.x = -0.26;
  hairCrown.castShadow = true;
  addOutlineShell(hairCrown, 1.05);
  headPivot.add(hairCrown);

  // Sweeping side locks & parted front bangs
  const bangL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.19, 6), hairMat);
  bangL.position.set(-0.06, 0.08, 0.165);
  bangL.rotation.set(0.32, 0, 2.75);
  const bangC = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.17, 6), hairMat);
  bangC.position.set(0.015, 0.095, 0.175);
  bangC.rotation.set(0.36, 0, -2.95);
  const bangR = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.19, 6), hairMat);
  bangR.position.set(0.082, 0.078, 0.158);
  bangR.rotation.set(0.3, 0, -2.62);

  const sideLockL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.25, 6), hairMat);
  sideLockL.position.set(-0.185, -0.025, 0.08);
  sideLockL.rotation.set(0.12, 0, 3.04);
  const sideLockR = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.25, 6), hairMat);
  sideLockR.position.set(0.185, -0.025, 0.08);
  sideLockR.rotation.set(0.12, 0, -3.04);

  // Cute ahoge (signature anime strand on top)
  const ahoge = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI * 1.1), hairMat);
  ahoge.position.set(0.02, 0.24, 0.04);
  ahoge.rotation.z = -0.3;
  ahoge.rotation.y = 0.5;
  headPivot.add(bangL, bangC, bangR, sideLockL, sideLockR);
  if (!isNpc) headPivot.add(ahoge);

  // Dynamic swaying back hair / ponytail
  const backHairPivot = new THREE.Group();
  backHairPivot.position.set(0, 0.02, -0.17);
  if (hairStyle === 'long') {
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.09), hairMat);
    cape.position.set(0, -0.2, -0.04);
    cape.rotation.x = 0.16;
    addOutlineShell(cape, 1.05);
    backHairPivot.add(cape);
  } else if (hairStyle === 'ponytail' || hairStyle === 'traveler') {
    const tie = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), accentMat);
    tie.position.set(0, 0.01, -0.03);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 8), hairMat);
    tail.position.set(0, -0.17, -0.08);
    tail.rotation.x = 2.86;
    addOutlineShell(tail, 1.06);
    backHairPivot.add(tie, tail);
  } else {
    const nape = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), hairMat);
    nape.scale.set(1.05, 0.85, 0.72);
    nape.position.set(0, -0.06, -0.02);
    backHairPivot.add(nape);
  }
  headPivot.add(backHairPivot);

  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.115, -0.005);
  headPivot.add(hatGroup);

  const headAccGroup = new THREE.Group();
  headPivot.add(headAccGroup);

  const bodyAccGroup = new THREE.Group();
  rig.add(bodyAccGroup);

  if (isNpc) {
    if (npcCfg.hat) addHatMesh(hatGroup, npcCfg.hat);
    if (npcRole === 'clara') {
      addAccessoryMesh(bodyAccGroup, headAccGroup, 'acc_camera');
    } else if (npcRole === 'uncle') {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.44, 0.035), toonMat(0x78350f));
      apron.position.set(0, 0.90, 0.17);
      rig.add(apron);
    } else if (npcRole === 'officer' || npcRole === 'customs') {
      const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 0), toonMat(0xfde047));
      badge.position.set(0.09, 1.15, 0.175);
      rig.add(badge);
    }
  } else {
    addHatMesh(hatGroup, equipped?.hat);
    addAccessoryMesh(bodyAccGroup, headAccGroup, equipped?.accessory);
  }

  root.userData = {
    rig,
    headPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    torso,
    coatTail,
    coatTailGroup,
    collar,
    chestDiamond,
    scarfNeck,
    scarfPivot,
    scarfTipPivot,
    backHairPivot,
    eyeL,
    eyeR,
    hatGroup,
    headAccGroup,
    bodyAccGroup,
    bodyMat,
    accentMat,
    sleeveMat,
    collarMat,
    scarfMat,
    pantsMat,
    bootMat,
    walkPhase: 0,
    blinkTimer: 1.5 + Math.random() * 2.5,
    blinkState: 0,
    isNpc,
    npcRole,
  };

  return root;
}

export function applyCharacterCosmetics3D(charRoot, equipped = {}) {
  const ud = charRoot?.userData;
  if (!ud || ud.isNpc) return;
  const style = getOutfitStyle(equipped?.outfit);
  ud.bodyMat.color.setHex(style.body);
  ud.accentMat.color.setHex(style.accent);
  ud.sleeveMat.color.setHex(style.sleeve);
  ud.collarMat.color.setHex(style.collar);
  ud.scarfMat.color.setHex(style.scarf);
  ud.pantsMat.color.setHex(style.pants);
  ud.bootMat.color.setHex(style.boots);
  addHatMesh(ud.hatGroup, equipped?.hat);
  addAccessoryMesh(ud.bodyAccGroup, ud.headAccGroup, equipped?.accessory);
}

/**
 * Smooth Genshin-style animation state machine
 * @param {THREE.Object3D} charRoot
 * @param {number} dt delta seconds
 * @param {string} state 'idle' | 'walk' | 'sprint' | 'jump' | 'celebrate'
 * @param {number} elapsedTime total elapsed seconds
 * @param {number} verticalSpeed player vertical velocity for jump poses
 */
export function updateCharacterAnimation(charRoot, dt, state, elapsedTime, verticalSpeed = 0) {
  const ud = charRoot?.userData;
  if (!ud) return;

  const lerp = (curr, target, rate) => curr + (target - curr) * Math.min(1, dt * rate);

  // Natural blinking
  ud.blinkTimer -= dt;
  if (ud.blinkTimer <= 0) {
    ud.blinkState = 0.14;
    ud.blinkTimer = 2.6 + Math.random() * 2.8;
  }
  if (ud.blinkState > 0) {
    ud.blinkState = Math.max(0, ud.blinkState - dt);
    const scaleY = ud.blinkState > 0.03 ? 0.12 : 1.0;
    ud.eyeL.scale.y = scaleY;
    ud.eyeR.scale.y = scaleY;
  } else {
    ud.eyeL.scale.y = 1.0;
    ud.eyeR.scale.y = 1.0;
  }

  // Always animate gentle wind sway on scarf & back hair
  const isFast = state === 'sprint' || state === 'jump';
  const windFreq = isFast ? 12.5 : state === 'walk' ? 7.5 : 2.6;
  const windAmp = isFast ? 0.32 : state === 'walk' ? 0.14 : 0.06;
  const scarfBase = state === 'sprint' ? 0.92 : state === 'walk' ? 0.42 : state === 'jump' ? 0.72 : 0.12;
  ud.scarfPivot.rotation.x = lerp(ud.scarfPivot.rotation.x, scarfBase + Math.sin(elapsedTime * windFreq) * windAmp, 10);
  ud.scarfTipPivot.rotation.x = Math.sin(elapsedTime * windFreq - 0.8) * (windAmp * 1.25);
  ud.backHairPivot.rotation.x = lerp(ud.backHairPivot.rotation.x, (isFast ? 0.42 : state === 'walk' ? 0.2 : 0.04) + Math.sin(elapsedTime * windFreq * 0.9) * 0.06, 8);
  ud.coatTailGroup.rotation.x = lerp(ud.coatTailGroup.rotation.x, isFast ? 0.38 : state === 'walk' ? 0.16 : 0.03, 9);

  if (state === 'celebrate') {
    ud.rig.position.y = Math.abs(Math.sin(elapsedTime * 7.5)) * 0.24;
    ud.rig.rotation.x = lerp(ud.rig.rotation.x, 0, 10);
    ud.leftArm.shoulderPivot.rotation.x = lerp(ud.leftArm.shoulderPivot.rotation.x, -2.6, 12);
    ud.rightArm.shoulderPivot.rotation.x = lerp(ud.rightArm.shoulderPivot.rotation.x, -2.6, 12);
    ud.leftArm.elbowPivot.rotation.x = lerp(ud.leftArm.elbowPivot.rotation.x, -0.3, 12);
    ud.rightArm.elbowPivot.rotation.x = lerp(ud.rightArm.elbowPivot.rotation.x, -0.3, 12);
    ud.leftLeg.hipPivot.rotation.x = Math.sin(elapsedTime * 9) * 0.2;
    ud.rightLeg.hipPivot.rotation.x = -Math.sin(elapsedTime * 9) * 0.2;
    ud.leftLeg.kneePivot.rotation.x = 0.22;
    ud.rightLeg.kneePivot.rotation.x = 0.22;
    ud.headPivot.rotation.z = Math.sin(elapsedTime * 5) * 0.08;
    return;
  }

  if (state === 'jump') {
    const rising = verticalSpeed > 0;
    ud.rig.position.y = lerp(ud.rig.position.y, 0, 14);
    ud.rig.rotation.x = lerp(ud.rig.rotation.x, rising ? -0.06 : 0.08, 10);
    ud.leftLeg.hipPivot.rotation.x = lerp(ud.leftLeg.hipPivot.rotation.x, rising ? -0.58 : -0.22, 10);
    ud.leftLeg.kneePivot.rotation.x = lerp(ud.leftLeg.kneePivot.rotation.x, rising ? 0.85 : 0.45, 10);
    ud.rightLeg.hipPivot.rotation.x = lerp(ud.rightLeg.hipPivot.rotation.x, rising ? 0.35 : 0.14, 10);
    ud.rightLeg.kneePivot.rotation.x = lerp(ud.rightLeg.kneePivot.rotation.x, rising ? 0.55 : 0.28, 10);
    ud.leftArm.shoulderPivot.rotation.x = lerp(ud.leftArm.shoulderPivot.rotation.x, rising ? -0.75 : -1.1, 10);
    ud.rightArm.shoulderPivot.rotation.x = lerp(ud.rightArm.shoulderPivot.rotation.x, rising ? 0.45 : -0.8, 10);
    ud.leftArm.shoulderPivot.rotation.z = lerp(ud.leftArm.shoulderPivot.rotation.z, 0.28, 10);
    ud.rightArm.shoulderPivot.rotation.z = lerp(ud.rightArm.shoulderPivot.rotation.z, -0.28, 10);
    ud.headPivot.rotation.z = lerp(ud.headPivot.rotation.z, 0, 8);
    return;
  }

  if (state === 'walk' || state === 'sprint') {
    const sprint = state === 'sprint';
    ud.walkPhase += dt * (sprint ? 14.5 : 9.2);
    const swingAmp = sprint ? 0.88 : 0.54;
    const armAmp = sprint ? 0.92 : 0.52;
    const swing = Math.sin(ud.walkPhase) * swingAmp;
    const opp = -swing;

    ud.rig.rotation.x = lerp(ud.rig.rotation.x, sprint ? 0.16 : 0.05, 10);
    ud.rig.position.y = Math.abs(Math.sin(ud.walkPhase)) * (sprint ? 0.095 : 0.048);

    ud.leftLeg.hipPivot.rotation.x = swing;
    ud.rightLeg.hipPivot.rotation.x = opp;
    ud.leftLeg.kneePivot.rotation.x = Math.max(0.05, -Math.cos(ud.walkPhase) * (sprint ? 0.95 : 0.52));
    ud.rightLeg.kneePivot.rotation.x = Math.max(0.05, Math.cos(ud.walkPhase) * (sprint ? 0.95 : 0.52));

    ud.leftArm.shoulderPivot.rotation.x = -Math.sin(ud.walkPhase) * armAmp;
    ud.rightArm.shoulderPivot.rotation.x = Math.sin(ud.walkPhase) * armAmp;
    ud.leftArm.shoulderPivot.rotation.z = lerp(ud.leftArm.shoulderPivot.rotation.z, 0.08, 8);
    ud.rightArm.shoulderPivot.rotation.z = lerp(ud.rightArm.shoulderPivot.rotation.z, -0.08, 8);
    ud.leftArm.elbowPivot.rotation.x = sprint ? -0.78 : -0.35;
    ud.rightArm.elbowPivot.rotation.x = sprint ? -0.78 : -0.35;

    ud.headPivot.rotation.z = Math.sin(ud.walkPhase) * 0.04;
    return;
  }

  // Idle gentle breathing
  ud.rig.position.y = lerp(ud.rig.position.y, Math.sin(elapsedTime * 2.1) * 0.018, 8);
  ud.rig.rotation.x = lerp(ud.rig.rotation.x, 0, 10);
  ud.leftLeg.hipPivot.rotation.x = lerp(ud.leftLeg.hipPivot.rotation.x, 0, 10);
  ud.rightLeg.hipPivot.rotation.x = lerp(ud.rightLeg.hipPivot.rotation.x, 0, 10);
  ud.leftLeg.kneePivot.rotation.x = lerp(ud.leftLeg.kneePivot.rotation.x, 0.02, 10);
  ud.rightLeg.kneePivot.rotation.x = lerp(ud.rightLeg.kneePivot.rotation.x, 0.02, 10);
  ud.leftArm.shoulderPivot.rotation.x = lerp(ud.leftArm.shoulderPivot.rotation.x, Math.sin(elapsedTime * 1.8) * 0.03, 8);
  ud.rightArm.shoulderPivot.rotation.x = lerp(ud.rightArm.shoulderPivot.rotation.x, -Math.sin(elapsedTime * 1.8) * 0.03, 8);
  ud.leftArm.shoulderPivot.rotation.z = lerp(ud.leftArm.shoulderPivot.rotation.z, 0.09, 8);
  ud.rightArm.shoulderPivot.rotation.z = lerp(ud.rightArm.shoulderPivot.rotation.z, -0.09, 8);
  ud.leftArm.elbowPivot.rotation.x = lerp(ud.leftArm.elbowPivot.rotation.x, -0.14, 8);
  ud.rightArm.elbowPivot.rotation.x = lerp(ud.rightArm.elbowPivot.rotation.x, -0.14, 8);
  ud.headPivot.rotation.z = lerp(ud.headPivot.rotation.z, Math.sin(elapsedTime * 1.2) * 0.025, 6);
}
