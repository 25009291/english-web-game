import * as THREE from '../vendor/three.module.min.js';
import { createToonMaterial, getOutlineMaterial, getToonGradientMap } from './toonMaterials.js';

export function getToonGradientMapCompat(steps = 4) {
  return getToonGradientMap(steps);
}

function toonMat(color, opts = {}) {
  return createToonMaterial(color, {
    steps: opts.steps ?? 4,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    rimLight: opts.rimLight ?? true,
    rimColor: opts.rimColor ?? 0xe0f2fe,
    rimStrength: opts.rimStrength ?? 0.34,
  });
}

function addOutlineShell(mesh, scale = 1.036) {
  const shell = new THREE.Mesh(mesh.geometry, getOutlineMaterial(0x221e35));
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

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(64, 68, 46, 50, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(30, 41, 59, 0.14)';
  ctx.beginPath();
  ctx.ellipse(64, 42, 46, 32, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createLinearGradient(64, 28, 64, 114);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.42, irisColorHex);
  grad.addColorStop(1, '#93c5fd');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(64, 70, 32, 40, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0b1120';
  ctx.beginPath();
  ctx.ellipse(64, 68, 14, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1e1b2e';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(64, 78, 48, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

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
        body: 0xd97706, accent: 0xfbbf24, sleeve: 0xf8fafc, collar: 0x92400e,
        scarf: 0x0d9488, pants: 0x44403c, boots: 0x57381f, longCoat: false,
      };
    case 'outfit_trench_coat':
      return {
        body: 0xd6b084, accent: 0x92400e, sleeve: 0xc89e6e, collar: 0x1e293b,
        scarf: 0xbe123c, pants: 0x334155, boots: 0x3b2314, longCoat: true,
      };
    case 'outfit_diplomat_blazer':
      return {
        body: 0x1e3a8a, accent: 0xfbbf24, sleeve: 0x1d4ed8, collar: 0xffffff,
        scarf: 0xdc2626, pants: 0x0f172a, boots: 0x1e293b, longCoat: true,
      };
    case 'outfit_surf_hoodie':
      return {
        body: 0x0891b2, accent: 0xfde047, sleeve: 0x06b6d4, collar: 0xecfeff,
        scarf: 0xfbbf24, pants: 0x1e293b, boots: 0xf8fafc, longCoat: false,
      };
    case 'outfit_nyc_jacket':
      return {
        body: 0x7c3aed, accent: 0xfde047, sleeve: 0xf8fafc, collar: 0x5b21b6,
        scarf: 0xf43f5e, pants: 0x1e293b, boots: 0x312e81, longCoat: false,
      };
    case 'outfit_traveler_tee':
    default:
      return {
        body: 0x2563eb, accent: 0xfbbf24, sleeve: 0xf8fafc, collar: 0x0ea5e9,
        scarf: 0x38bdf8, pants: 0x1e293b, boots: 0x452512, longCoat: false,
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
        hairStyle: 'short', hat: 'hat_pilot_cap', emblem: 'security',
      };
    case 'customs':
      return {
        skin: 0xf2c5a6, hair: 0x334155, iris: '#0f766e',
        body: 0x0f766e, accent: 0xfde047, sleeve: 0x115e59, collar: 0xf0fdfa,
        scarf: 0x14b8a6, pants: 0x1e293b, boots: 0x0f172a, longCoat: false,
        hairStyle: 'short', hat: 'hat_pilot_cap', emblem: 'security',
      };
    case 'clara':
      return {
        skin: 0xffe2cc, hair: 0xb45309, iris: '#0284c7',
        body: 0xf43f5e, accent: 0xfde68a, sleeve: 0xfff1f2, collar: 0xffffff,
        scarf: 0xfbbf24, pants: 0x334155, boots: 0x7c2d12, longCoat: true,
        hairStyle: 'long', hat: 'hat_beret_classic', emblem: null,
      };
    case 'helper':
      return {
        skin: 0xe8b896, hair: 0x1f2937, iris: '#059669',
        body: 0x059669, accent: 0xfde047, sleeve: 0x10b981, collar: 0xecfdf5,
        scarf: 0xf59e0b, pants: 0x1f2937, boots: 0x1e293b, longCoat: false,
        hairStyle: 'ponytail', hat: 'hat_merlion_visor', emblem: 'staff',
      };
    case 'uncle':
      return {
        skin: 0xf0bfa0, hair: 0x94a3b8, iris: '#78350f',
        body: 0xfffbeb, accent: 0xd97706, sleeve: 0x92400e, collar: 0xf59e0b,
        scarf: 0xb45309, pants: 0x44403c, boots: 0x292524, longCoat: true,
        hairStyle: 'short', hat: 'barista_cap', emblem: 'staff',
      };
    case 'kiosk_staff':
      return {
        skin: 0xffe0c8, hair: 0x312e81, iris: '#7c3aed',
        body: 0x6d28d9, accent: 0x38bdf8, sleeve: 0xf8fafc, collar: 0xe0e7ff,
        scarf: 0x38bdf8, pants: 0x1e1b4b, boots: 0x1e293b, longCoat: false,
        hairStyle: 'ponytail', hat: null, emblem: 'staff',
      };
    case 'priya':
      return {
        skin: 0xc68e68, hair: 0x111827, iris: '#1d4ed8',
        body: 0x0284c7, accent: 0x38bdf8, sleeve: 0x0369a1, collar: 0xf8fafc,
        scarf: 0xfde047, pants: 0x1e293b, boots: 0x0f172a, longCoat: false,
        hairStyle: 'long', hat: 'hat_starter_cap', emblem: 'staff',
      };
    case 'mei':
      return {
        skin: 0xffe2cc, hair: 0x1e293b, iris: '#6d28d9',
        body: 0x0d9488, accent: 0xfbbf24, sleeve: 0x14b8a6, collar: 0xf0fdfa,
        scarf: 0xfbbf24, pants: 0x1e293b, boots: 0x1e293b, longCoat: true,
        hairStyle: 'long', hat: 'hat_aussie_bucket', emblem: 'staff',
      };
    case 'bus_guide':
      return {
        skin: 0xe6b89c, hair: 0x1e293b, iris: '#0284c7',
        body: 0xea580c, accent: 0xfef08a, sleeve: 0xf97316, collar: 0xffffff,
        scarf: 0xfbbf24, pants: 0x1e293b, boots: 0x0f172a, longCoat: false,
        hairStyle: 'short', hat: 'hat_starter_cap', emblem: 'staff',
      };
    case 'tourist_1':
      return {
        skin: 0xffe3ce, hair: 0x92400e, iris: '#0284c7',
        body: 0xf59e0b, accent: 0x38bdf8, sleeve: 0xfef3c7, collar: 0xffffff,
        scarf: 0x0ea5e9, pants: 0x334155, boots: 0x452512, longCoat: false,
        hairStyle: 'short', hat: 'hat_aussie_bucket', emblem: null,
      };
    case 'tourist_2':
      return {
        skin: 0xffe0c8, hair: 0x4c1d95, iris: '#ec4899',
        body: 0xec4899, accent: 0xfde047, sleeve: 0xfdf2f8, collar: 0xffffff,
        scarf: 0xf472b6, pants: 0x1e293b, boots: 0x4c1d95, longCoat: false,
        hairStyle: 'long', hat: null, emblem: null,
      };
    case 'tourist_3':
      return {
        skin: 0xd9a17a, hair: 0x1e293b, iris: '#059669',
        body: 0x10b981, accent: 0xfde047, sleeve: 0xf8fafc, collar: 0x047857,
        scarf: 0x34d399, pants: 0x334155, boots: 0x292524, longCoat: false,
        hairStyle: 'short', hat: 'hat_nyc_beanie', emblem: null,
      };
    case 'tourist_4':
      return {
        skin: 0xf2c2a2, hair: 0x64748b, iris: '#2563eb',
        body: 0x64748b, accent: 0xfbbf24, sleeve: 0x94a3b8, collar: 0xf1f5f9,
        scarf: 0xbe123c, pants: 0x1e293b, boots: 0x111827, longCoat: true,
        hairStyle: 'short', hat: 'hat_london_bowler', emblem: null,
      };
    case 'tourist_5':
      return {
        skin: 0xffe3ce, hair: 0x7c2d12, iris: '#0ea5e9',
        body: 0x3b82f6, accent: 0xfbbf24, sleeve: 0x93c5fd, collar: 0xffffff,
        scarf: 0xf59e0b, pants: 0x1e3a8a, boots: 0x3b2314, longCoat: false,
        hairStyle: 'ponytail', hat: 'hat_headphones', emblem: null,
      };
    default:
      return {
        skin: 0xffe3ce, hair: 0x3b2b26, iris: '#2563eb',
        ...getOutfitStyle('outfit_traveler_tee'),
        hairStyle: 'traveler', hat: null, emblem: null,
      };
  }
}

function addHatMesh(hatGroup, hatId) {
  hatGroup.clear();
  if (!hatId) return;

  if (hatId === 'hat_starter_cap') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      toonMat(0x2563eb)
    );
    dome.position.y = 0.038;
    addOutlineShell(dome, 1.036);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.028, 0.17), toonMat(0x1d4ed8));
    brim.position.set(0, 0.038, 0.19);
    brim.rotation.x = 0.12;
    const emblem = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 10), toonMat(0xfbbf24));
    emblem.position.set(0, 0.15, 0.16);
    hatGroup.add(dome, brim, emblem);
    return;
  }

  if (hatId === 'hat_merlion_visor') {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.2, 0.07, 18, 1, true),
      toonMat(0x10b981, { side: THREE.DoubleSide })
    );
    band.position.y = 0.072;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.025, 0.18), toonMat(0x059669));
    brim.position.set(0, 0.052, 0.2);
    brim.rotation.x = 0.1;
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), toonMat(0xfef08a));
    crest.position.set(0, 0.095, 0.21);
    hatGroup.add(band, brim, crest);
    return;
  }

  if (hatId === 'hat_pilot_cap') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.095, 20), toonMat(0x1e293b));
    crown.position.y = 0.1;
    addOutlineShell(crown, 1.036);
    const goldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.208, 0.208, 0.028, 20), toonMat(0xfbbf24));
    goldBand.position.y = 0.064;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.024, 0.16), toonMat(0x020617));
    brim.position.set(0, 0.044, 0.19);
    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), toonMat(0xfde047));
    badge.position.set(0, 0.1, 0.22);
    hatGroup.add(crown, goldBand, brim, badge);
    return;
  }

  if (hatId === 'barista_cap') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
      toonMat(0x78350f)
    );
    dome.position.y = 0.048;
    addOutlineShell(dome, 1.036);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.14), toonMat(0x451a03));
    brim.position.set(0, 0.042, 0.17);
    hatGroup.add(dome, brim);
    return;
  }

  if (hatId === 'hat_beret_classic') {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.215, 18, 12), toonMat(0xbe123c));
    puff.scale.set(1.14, 0.42, 1.06);
    puff.position.set(0.03, 0.13, -0.01);
    puff.rotation.z = -0.18;
    addOutlineShell(puff, 1.036);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.045, 8), toonMat(0x881337));
    stem.position.set(0.05, 0.215, -0.01);
    hatGroup.add(puff, stem);
    return;
  }

  if (hatId === 'hat_headphones') {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.022, 10, 24, Math.PI), toonMat(0x334155));
    arch.position.y = 0.02;
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 14), toonMat(0x0ea5e9));
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.21, -0.02, 0.01);
    const cupR = cupL.clone();
    cupR.position.x = 0.21;
    hatGroup.add(arch, cupL, cupR);
    return;
  }

  if (hatId === 'hat_aussie_bucket') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.14, 18), toonMat(0x06b6d4));
    crown.position.y = 0.1;
    addOutlineShell(crown, 1.036);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.024, 20), toonMat(0x0891b2));
    brim.position.y = 0.048;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.024, 18), toonMat(0xfde047));
    stripe.position.y = 0.075;
    hatGroup.add(crown, brim, stripe);
    return;
  }

  if (hatId === 'hat_london_bowler') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.198, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      toonMat(0x1e293b)
    );
    dome.position.y = 0.075;
    addOutlineShell(dome, 1.036);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.27, 0.024, 20), toonMat(0x0f172a));
    brim.position.y = 0.052;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 18), toonMat(0x3b82f6));
    band.position.y = 0.075;
    hatGroup.add(dome, brim, band);
    return;
  }

  if (hatId === 'hat_nyc_beanie') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      toonMat(0x8b5cf6)
    );
    dome.position.y = 0.052;
    addOutlineShell(dome, 1.036);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.035, 10, 20), toonMat(0x6d28d9));
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.058;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), toonMat(0xc4b5fd));
    pom.position.y = 0.25;
    hatGroup.add(dome, cuff, pom);
    return;
  }

  if (hatId === 'hat_oxford_grad') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.085, 16), toonMat(0x1e293b));
    cap.position.y = 0.08;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.024, 0.37), toonMat(0x0f172a));
    board.position.y = 0.14;
    board.rotation.y = Math.PI / 4;
    const tassel = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 0.03), toonMat(0xfbbf24));
    tassel.position.set(0.19, 0.07, 0.04);
    hatGroup.add(cap, board, tassel);
  }
}

function addAccessoryMesh(bodyAccGroup, headAccGroup, accId) {
  bodyAccGroup.clear();
  headAccGroup.clear();
  if (!accId) return;

  if (accId === 'acc_starter_backpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.14), toonMat(0x0d9488));
    pack.position.set(0, 1.04, -0.17);
    pack.castShadow = true;
    addOutlineShell(pack, 1.036);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.11, 0.055), toonMat(0x115e59));
    flap.position.set(0, 1.15, -0.24);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.045), toonMat(0x0f766e));
    pocket.position.set(0, 0.96, -0.245);
    const goldBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.024), toonMat(0xfbbf24));
    goldBuckle.position.set(0, 1.1, -0.27);
    const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.28, 0.13), toonMat(0x115e59));
    strapL.position.set(-0.09, 1.08, 0.01);
    const strapR = strapL.clone();
    strapR.position.x = 0.09;
    bodyAccGroup.add(pack, flap, pocket, goldBuckle, strapL, strapR);
    return;
  }

  if (accId === 'acc_camera') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.065), toonMat(0x1e293b));
    body.position.set(0, 1.02, 0.165);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.042, 12), toonMat(0x38bdf8));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 1.02, 0.205);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.011, 8, 18), toonMat(0x92400e));
    strap.rotation.x = 0.45;
    strap.position.set(0, 1.12, 0.055);
    bodyAccGroup.add(body, lens, strap);
    return;
  }

  if (accId === 'acc_sunglasses') {
    const lensMat = toonMat(0x0f172a);
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.068, 0.024), lensMat);
    left.position.set(-0.075, 0.01, 0.188);
    const right = left.clone();
    right.position.x = 0.075;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.016, 0.018), toonMat(0xfbbf24));
    bridge.position.set(0, 0.02, 0.192);
    headAccGroup.add(left, right, bridge);
    return;
  }

  if (accId === 'acc_passport_bag') {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.06), toonMat(0x92400e));
    pouch.position.set(0.16, 0.83, 0.06);
    addOutlineShell(pouch, 1.04);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.013, 8, 22), toonMat(0x78350f));
    strap.rotation.y = Math.PI / 2;
    strap.rotation.z = 0.55;
    strap.position.set(0.01, 1.02, 0);
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), toonMat(0xfbbf24));
    emblem.position.set(0.16, 0.84, 0.095);
    bodyAccGroup.add(pouch, strap, emblem);
    return;
  }

  if (accId === 'acc_coffee_cup') {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.105, 12), toonMat(0xf8fafc));
    cup.position.set(0.24, 0.86, 0.14);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.042, 12), toonMat(0xb45309));
    sleeve.position.set(0.24, 0.86, 0.14);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.016, 12), toonMat(0x475569));
    lid.position.set(0.24, 0.92, 0.14);
    bodyAccGroup.add(cup, sleeve, lid);
    return;
  }

  if (accId === 'acc_red_umbrella') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.78, 8), toonMat(0x78350f));
    shaft.position.set(0.26, 1.28, 0.05);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.19, 14), toonMat(0xdc2626));
    canopy.position.set(0.26, 1.66, 0.05);
    canopy.castShadow = true;
    addOutlineShell(canopy, 1.03);
    bodyAccGroup.add(shaft, canopy);
    return;
  }

  if (accId === 'acc_oxford_scroll') {
    const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 12), toonMat(0xfef3c7));
    scroll.position.set(0.23, 0.9, 0.11);
    scroll.rotation.z = 0.45;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.035, 12), toonMat(0xec4899));
    ribbon.position.set(0.23, 0.9, 0.11);
    ribbon.rotation.z = 0.45;
    bodyAccGroup.add(scroll, ribbon);
  }
}

function makeRoleEmblemTexture(type) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 96, 96);

  ctx.beginPath();
  ctx.arc(48, 48, 40, 0, Math.PI * 2);
  ctx.fillStyle = type === 'security' ? '#1e3a8a' : '#047857';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = type === 'security' ? '#fbbf24' : '#6ee7b7';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px "Segoe UI Emoji", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(type === 'security' ? '🛡' : 'i', 48, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addRollingSuitcase(root, colorHex = 0x0284c7) {
  const sc = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.2), toonMat(colorHex, { rimLight: false }));
  body.position.set(0.36, 0.28, -0.34);
  body.castShadow = true;
  addOutlineShell(body, 1.036);
  const wheelMat = toonMat(0x1e293b, { rimLight: false });
  const wL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10), wheelMat);
  wL.rotation.z = Math.PI / 2;
  wL.position.set(0.24, 0.045, -0.34);
  const wR = wL.clone();
  wR.position.x = 0.48;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.03), toonMat(0x94a3b8, { rimLight: false }));
  handle.position.set(0.34, 0.68, -0.25);
  handle.rotation.x = 0.25;
  sc.add(body, wL, wR, handle);
  root.add(sc);
  return sc;
}

function addPaperMapProp(rightArmElbowPivot) {
  const mapMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.22, 0.015),
    toonMat(0xfef3c7, { rimLight: false })
  );
  mapMesh.position.set(-0.14, -0.26, 0.14);
  mapMesh.rotation.x = -0.65;
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.05, 0.018),
    toonMat(0x38bdf8, { rimLight: false })
  );
  stripe.position.set(0, 0.02, 0.002);
  mapMesh.add(stripe);
  rightArmElbowPivot.add(mapMesh);
}

/**
 * Creates a real-scale (~1.68m tall) anime cel-shaded character with cute chibi head & rim lighting.
 */
export function createCharacter3D({
  equipped = {},
  isNpc = false,
  npcRole = 'traveler',
  pose = 'stand', // 'stand' | 'sit' | 'map'
  hasRollingSuitcase = false,
  suitcaseColor = 0x0284c7,
  roleEmblem = undefined,
} = {}) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  // Soft grounding shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.34, 20),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.22, depthWrite: false })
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

  const skinMat = toonMat(skinColor, { rimStrength: 0.32 });
  const hairMat = toonMat(hairColor, { rimStrength: 0.38 });
  const bodyMat = toonMat(style.body, { rimStrength: 0.42 });
  const accentMat = toonMat(style.accent, { rimStrength: 0.28 });
  const sleeveMat = toonMat(style.sleeve, { rimStrength: 0.35 });
  const collarMat = toonMat(style.collar, { rimStrength: 0.3 });
  const scarfMat = toonMat(style.scarf, { rimStrength: 0.4 });
  const pantsMat = toonMat(style.pants, { rimStrength: 0.28 });
  const bootMat = toonMat(style.boots, { rimStrength: 0.22 });

  // --- Articulated Legs (~0.78m tall) ---
  function buildLeg(sideSign) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(sideSign * 0.09, 0.78, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.24, 6, 12), pantsMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    addOutlineShell(thigh, 1.045);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.36, 0);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.22, 6, 12), pantsMat);
    calf.position.y = -0.155;
    calf.castShadow = true;
    addOutlineShell(calf, 1.045);

    const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.058, 0.055, 12), accentMat);
    bootCuff.position.y = -0.245;

    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.065, 0.155, 12), bootMat);
    boot.position.y = -0.335;
    boot.castShadow = true;
    addOutlineShell(boot, 1.045);

    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), bootMat);
    toe.scale.set(0.95, 0.65, 1.35);
    toe.position.set(0, -0.38, 0.052);
    toe.castShadow = true;

    kneePivot.add(calf, bootCuff, boot, toe);
    hipPivot.add(thigh, kneePivot);
    return { hipPivot, kneePivot };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  rig.add(leftLeg.hipPivot, rightLeg.hipPivot);

  // --- Torso / Jacket / Coat (~0.48m tall) ---
  const hip = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.165, 0.15, 14), pantsMat);
  hip.position.y = 0.82;
  hip.castShadow = true;
  rig.add(hip);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.042, 16), toonMat(0x271e19, { rimLight: false }));
  belt.position.y = 0.88;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.048, 0.024), accentMat);
  buckle.position.set(0, 0.88, 0.15);
  rig.add(belt, buckle);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.135, 0.34, 14), bodyMat);
  torso.position.y = 1.06;
  torso.castShadow = true;
  addOutlineShell(torso, 1.036);
  rig.add(torso);

  const coatTailGroup = new THREE.Group();
  coatTailGroup.position.set(0, 0.90, -0.02);
  const coatTail = new THREE.Mesh(new THREE.BoxGeometry(0.30, style.longCoat ? 0.4 : 0.22, 0.038), bodyMat);
  coatTail.position.set(0, style.longCoat ? -0.18 : -0.095, -0.105);
  coatTail.rotation.x = 0.16;
  coatTail.castShadow = true;
  addOutlineShell(coatTail, 1.036);
  const tailTrim = new THREE.Mesh(new THREE.BoxGeometry(0.305, 0.03, 0.042), accentMat);
  tailTrim.position.set(0, style.longCoat ? -0.36 : -0.19, -0.125);
  coatTailGroup.add(coatTail, tailTrim);
  rig.add(coatTailGroup);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 8, 16), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.23;
  rig.add(collar);

  const chestDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), accentMat);
  chestDiamond.position.set(0, 1.16, 0.16);
  rig.add(chestDiamond);

  const scarfNeck = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.032, 8, 18), scarfMat);
  scarfNeck.rotation.x = Math.PI / 2;
  scarfNeck.position.y = 1.225;
  rig.add(scarfNeck);

  const scarfPivot = new THREE.Group();
  scarfPivot.position.set(0.055, 1.2, -0.135);
  const scarfSeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.2, 0.022), scarfMat);
  scarfSeg1.position.set(0, -0.09, -0.018);
  scarfSeg1.rotation.x = 0.22;
  addOutlineShell(scarfSeg1, 1.045);

  const scarfTipPivot = new THREE.Group();
  scarfTipPivot.position.set(0, -0.19, -0.036);
  const scarfSeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.2, 0.02), scarfMat);
  scarfSeg2.position.set(0, -0.09, -0.018);
  scarfSeg2.rotation.x = 0.18;
  addOutlineShell(scarfSeg2, 1.045);
  const scarfGold = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.028, 0.024), accentMat);
  scarfGold.position.set(0, -0.18, -0.032);
  scarfTipPivot.add(scarfSeg2, scarfGold);
  scarfPivot.add(scarfSeg1, scarfTipPivot);
  rig.add(scarfPivot);

  // --- Articulated Arms ---
  function buildArm(sideSign) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(sideSign * 0.205, 1.195, 0);

    const shoulderPad = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 10), bodyMat);
    addOutlineShell(shoulderPad, 1.045);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.16, 5, 10), sleeveMat);
    upperArm.position.y = -0.125;
    upperArm.castShadow = true;
    addOutlineShell(upperArm, 1.045);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.23, 0);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.15, 5, 10), sleeveMat);
    forearm.position.y = -0.115;
    forearm.castShadow = true;
    addOutlineShell(forearm, 1.045);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.042, 0.036, 10), accentMat);
    cuff.position.y = -0.2;

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), skinMat);
    hand.position.y = -0.245;

    elbowPivot.add(forearm, cuff, hand);
    shoulderPivot.add(shoulderPad, upperArm, elbowPivot);
    return { shoulderPivot, elbowPivot };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  rig.add(leftArm.shoulderPivot, rightArm.shoulderPivot);

  // --- Neck & Cute Chibi-Anime Head (top ~1.68m total standing height!) ---
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.09, 10), skinMat);
  neck.position.y = 1.28;
  rig.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.47, 0.01);
  rig.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.188, 24, 20), skinMat);
  head.scale.set(1.02, 1.04, 0.96);
  head.castShadow = true;
  addOutlineShell(head, 1.034);
  headPivot.add(head);

  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), skinMat);
  earL.position.set(-0.185, -0.014, -0.01);
  earL.scale.set(0.55, 0.9, 0.8);
  const earR = earL.clone();
  earR.position.x = 0.185;
  headPivot.add(earL, earR);

  const eyeTex = makeAnimeEyeTexture(irisHex);
  const eyeMat = new THREE.MeshBasicMaterial({ map: eyeTex, transparent: true, alphaTest: 0.05 });
  const eyeGeo = new THREE.PlaneGeometry(0.092, 0.10);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.07, -0.014, 0.178);
  eyeL.rotation.y = -0.22;
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.07, -0.014, 0.178);
  eyeR.rotation.y = 0.22;

  const browMat = toonMat(hairColor, { rimLight: false });
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.011, 0.01), browMat);
  browL.position.set(-0.07, 0.052, 0.175);
  browL.rotation.z = 0.08;
  browL.rotation.y = -0.2;
  const browR = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.011, 0.01), browMat);
  browR.position.set(0.07, 0.052, 0.175);
  browR.rotation.z = -0.08;
  browR.rotation.y = 0.2;

  const blushMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.34, depthWrite: false });
  const blushL = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), blushMat);
  blushL.position.set(-0.11, -0.064, 0.162);
  blushL.rotation.y = -0.45;
  const blushR = blushL.clone();
  blushR.position.x = 0.11;
  blushR.rotation.y = 0.45;

  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.005, 6, 12, Math.PI), toonMat(0x9a3412, { rimLight: false }));
  smile.position.set(0, -0.09, 0.172);
  smile.rotation.z = Math.PI;

  headPivot.add(eyeL, eyeR, browL, browR, blushL, blushR, smile);

  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.206, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.65),
    hairMat
  );
  hairCrown.position.set(0, 0.022, -0.02);
  hairCrown.rotation.x = -0.26;
  hairCrown.castShadow = true;
  addOutlineShell(hairCrown, 1.036);
  headPivot.add(hairCrown);

  const bangL = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.18, 6), hairMat);
  bangL.position.set(-0.058, 0.075, 0.158);
  bangL.rotation.set(0.32, 0, 2.75);
  const bangC = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.16, 6), hairMat);
  bangC.position.set(0.014, 0.09, 0.168);
  bangC.rotation.set(0.36, 0, -2.95);
  const bangR = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.18, 6), hairMat);
  bangR.position.set(0.078, 0.074, 0.152);
  bangR.rotation.set(0.3, 0, -2.62);

  const sideLockL = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.24, 6), hairMat);
  sideLockL.position.set(-0.178, -0.024, 0.075);
  sideLockL.rotation.set(0.12, 0, 3.04);
  const sideLockR = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.24, 6), hairMat);
  sideLockR.position.set(0.178, -0.024, 0.075);
  sideLockR.rotation.set(0.12, 0, -3.04);

  const ahoge = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.011, 6, 12, Math.PI * 1.1), hairMat);
  ahoge.position.set(0.02, 0.22, 0.04);
  ahoge.rotation.z = -0.3;
  ahoge.rotation.y = 0.5;
  headPivot.add(bangL, bangC, bangR, sideLockL, sideLockR);
  if (!isNpc) headPivot.add(ahoge);

  const backHairPivot = new THREE.Group();
  backHairPivot.position.set(0, 0.02, -0.16);
  if (hairStyle === 'long') {
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.42, 0.085), hairMat);
    cape.position.set(0, -0.19, -0.04);
    cape.rotation.x = 0.16;
    addOutlineShell(cape, 1.036);
    backHairPivot.add(cape);
  } else if (hairStyle === 'ponytail' || hairStyle === 'traveler') {
    const tie = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), accentMat);
    tie.position.set(0, 0.01, -0.028);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 8), hairMat);
    tail.position.set(0, -0.16, -0.075);
    tail.rotation.x = 2.86;
    addOutlineShell(tail, 1.045);
    backHairPivot.add(tie, tail);
  } else {
    const nape = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), hairMat);
    nape.scale.set(1.05, 0.85, 0.72);
    nape.position.set(0, -0.06, -0.02);
    backHairPivot.add(nape);
  }
  headPivot.add(backHairPivot);

  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.11, -0.005);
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
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.032), toonMat(0x78350f));
      apron.position.set(0, 0.88, 0.16);
      rig.add(apron);
    } else if (npcRole === 'officer' || npcRole === 'customs') {
      const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), toonMat(0xfde047));
      badge.position.set(0.085, 1.12, 0.168);
      rig.add(badge);
    }
    const finalEmblem = roleEmblem === undefined ? npcCfg.emblem : roleEmblem;
    if (finalEmblem === 'security' || finalEmblem === 'staff') {
      const spriteMat = new THREE.SpriteMaterial({
        map: makeRoleEmblemTexture(finalEmblem),
        transparent: true,
        depthWrite: false,
      });
      const emblemSprite = new THREE.Sprite(spriteMat);
      emblemSprite.scale.set(0.38, 0.38, 1);
      emblemSprite.position.set(0, pose === 'sit' ? 1.72 : 2.02, 0);
      root.add(emblemSprite);
    }
  } else {
    addHatMesh(hatGroup, equipped?.hat);
    addAccessoryMesh(bodyAccGroup, headAccGroup, equipped?.accessory);
  }

  if (hasRollingSuitcase) {
    addRollingSuitcase(root, suitcaseColor);
  }

  if (pose === 'map') {
    addPaperMapProp(rightArm.elbowPivot);
  }

  if (pose === 'sit') {
    rig.position.y = -0.34;
    shadowDisc.visible = false;
    leftLeg.hipPivot.rotation.x = -Math.PI / 2 + 0.08;
    rightLeg.hipPivot.rotation.x = -Math.PI / 2 + 0.08;
    leftLeg.kneePivot.rotation.x = Math.PI / 2 - 0.08;
    rightLeg.kneePivot.rotation.x = Math.PI / 2 - 0.08;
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
    walkPhase: Math.random() * Math.PI * 2,
    blinkTimer: 1.5 + Math.random() * 2.5,
    blinkState: 0,
    isNpc,
    npcRole,
    pose,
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
 * Smooth Genshin-style animation state machine with natural blinking & NPC head-tracking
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

  // Smooth head-tracking toward player
  const clampedLook = Math.max(-0.95, Math.min(0.95, lookYawOffset || 0));
  ud.headPivot.rotation.y = lerp(ud.headPivot.rotation.y, clampedLook, 7.5);

  const isFast = state === 'sprint' || state === 'jump';
  const windFreq = isFast ? 12.5 : state === 'walk' ? 7.5 : 2.6;
  const windAmp = isFast ? 0.30 : state === 'walk' ? 0.13 : 0.055;
  const scarfBase = state === 'sprint' ? 0.88 : state === 'walk' ? 0.40 : state === 'jump' ? 0.68 : 0.10;
  ud.scarfPivot.rotation.x = lerp(ud.scarfPivot.rotation.x, scarfBase + Math.sin(elapsedTime * windFreq) * windAmp, 10);
  ud.scarfTipPivot.rotation.x = Math.sin(elapsedTime * windFreq - 0.8) * (windAmp * 1.2);
  ud.backHairPivot.rotation.x = lerp(ud.backHairPivot.rotation.x, (isFast ? 0.4 : state === 'walk' ? 0.18 : 0.04) + Math.sin(elapsedTime * windFreq * 0.9) * 0.055, 8);
  ud.coatTailGroup.rotation.x = lerp(ud.coatTailGroup.rotation.x, isFast ? 0.36 : state === 'walk' ? 0.15 : 0.03, 9);

  if (ud.pose === 'sit' && state === 'idle') {
    ud.rig.position.y = -0.34 + Math.sin(elapsedTime * 1.9) * 0.012;
    ud.leftLeg.hipPivot.rotation.x = -Math.PI / 2 + 0.08;
    ud.rightLeg.hipPivot.rotation.x = -Math.PI / 2 + 0.08;
    ud.leftLeg.kneePivot.rotation.x = Math.PI / 2 - 0.08;
    ud.rightLeg.kneePivot.rotation.x = Math.PI / 2 - 0.08;
    ud.leftArm.shoulderPivot.rotation.x = lerp(ud.leftArm.shoulderPivot.rotation.x, -0.32, 8);
    ud.rightArm.shoulderPivot.rotation.x = lerp(ud.rightArm.shoulderPivot.rotation.x, -0.32, 8);
    ud.headPivot.rotation.z = Math.sin(elapsedTime * 1.1) * 0.025;
    return;
  }

  if (state === 'celebrate') {
    ud.rig.position.y = Math.abs(Math.sin(elapsedTime * 7.5)) * 0.24;
    ud.rig.rotation.x = lerp(ud.rig.rotation.x, 0, 10);
    ud.leftArm.shoulderPivot.rotation.x = lerp(ud.leftArm.shoulderPivot.rotation.x, -2.55, 12);
    ud.rightArm.shoulderPivot.rotation.x = lerp(ud.rightArm.shoulderPivot.rotation.x, -2.55, 12);
    ud.leftArm.elbowPivot.rotation.x = lerp(ud.leftArm.elbowPivot.rotation.x, -0.3, 12);
    ud.rightArm.elbowPivot.rotation.x = lerp(ud.rightArm.elbowPivot.rotation.x, -0.3, 12);
    ud.leftLeg.hipPivot.rotation.x = Math.sin(elapsedTime * 9) * 0.2;
    ud.rightLeg.hipPivot.rotation.x = -Math.sin(elapsedTime * 9) * 0.2;
    ud.leftLeg.kneePivot.rotation.x = 0.2;
    ud.rightLeg.kneePivot.rotation.x = 0.2;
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
    const swingAmp = sprint ? 0.86 : 0.52;
    const armAmp = sprint ? 0.90 : 0.50;
    const swing = Math.sin(ud.walkPhase) * swingAmp;
    const opp = -swing;

    ud.rig.rotation.x = lerp(ud.rig.rotation.x, sprint ? 0.15 : 0.05, 10);
    ud.rig.position.y = Math.abs(Math.sin(ud.walkPhase)) * (sprint ? 0.09 : 0.045);

    ud.leftLeg.hipPivot.rotation.x = swing;
    ud.rightLeg.hipPivot.rotation.x = opp;
    ud.leftLeg.kneePivot.rotation.x = Math.max(0.05, -Math.cos(ud.walkPhase) * (sprint ? 0.92 : 0.48));
    ud.rightLeg.kneePivot.rotation.x = Math.max(0.05, Math.cos(ud.walkPhase) * (sprint ? 0.92 : 0.48));

    ud.leftArm.shoulderPivot.rotation.x = -Math.sin(ud.walkPhase) * armAmp;
    ud.rightArm.shoulderPivot.rotation.x = Math.sin(ud.walkPhase) * armAmp;
    ud.leftArm.shoulderPivot.rotation.z = lerp(ud.leftArm.shoulderPivot.rotation.z, 0.08, 8);
    ud.rightArm.shoulderPivot.rotation.z = lerp(ud.rightArm.shoulderPivot.rotation.z, -0.08, 8);
    ud.leftArm.elbowPivot.rotation.x = sprint ? -0.75 : -0.32;
    ud.rightArm.elbowPivot.rotation.x = sprint ? -0.75 : -0.32;

    ud.headPivot.rotation.z = Math.sin(ud.walkPhase) * 0.04;
    return;
  }

  // Idle pose (with map-reading arm pose support)
  ud.rig.position.y = lerp(ud.rig.position.y, Math.sin(elapsedTime * 2.1) * 0.016, 8);
  ud.rig.rotation.x = lerp(ud.rig.rotation.x, 0, 10);
  ud.leftLeg.hipPivot.rotation.x = lerp(ud.leftLeg.hipPivot.rotation.x, 0, 10);
  ud.rightLeg.hipPivot.rotation.x = lerp(ud.rightLeg.hipPivot.rotation.x, 0, 10);
  ud.leftLeg.kneePivot.rotation.x = lerp(ud.leftLeg.kneePivot.rotation.x, 0.02, 10);
  ud.rightLeg.kneePivot.rotation.x = lerp(ud.rightLeg.kneePivot.rotation.x, 0.02, 10);
  if (ud.pose === 'map') {
    ud.leftArm.shoulderPivot.rotation.x = lerp(ud.leftArm.shoulderPivot.rotation.x, -0.82, 8);
    ud.rightArm.shoulderPivot.rotation.x = lerp(ud.rightArm.shoulderPivot.rotation.x, -0.88, 8);
    ud.leftArm.elbowPivot.rotation.x = lerp(ud.leftArm.elbowPivot.rotation.x, -0.65, 8);
    ud.rightArm.elbowPivot.rotation.x = lerp(ud.rightArm.elbowPivot.rotation.x, -0.62, 8);
  } else {
    ud.leftArm.shoulderPivot.rotation.x = lerp(ud.leftArm.shoulderPivot.rotation.x, Math.sin(elapsedTime * 1.8) * 0.028, 8);
    ud.rightArm.shoulderPivot.rotation.x = lerp(ud.rightArm.shoulderPivot.rotation.x, -Math.sin(elapsedTime * 1.8) * 0.028, 8);
    ud.leftArm.elbowPivot.rotation.x = lerp(ud.leftArm.elbowPivot.rotation.x, -0.14, 8);
    ud.rightArm.elbowPivot.rotation.x = lerp(ud.rightArm.elbowPivot.rotation.x, -0.14, 8);
  }
  ud.leftArm.shoulderPivot.rotation.z = lerp(ud.leftArm.shoulderPivot.rotation.z, 0.09, 8);
  ud.rightArm.shoulderPivot.rotation.z = lerp(ud.rightArm.shoulderPivot.rotation.z, -0.09, 8);
  ud.headPivot.rotation.z = lerp(ud.headPivot.rotation.z, Math.sin(elapsedTime * 1.2) * 0.022, 6);
}
