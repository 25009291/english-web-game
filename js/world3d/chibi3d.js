import * as THREE from '../vendor/three.module.min.js';

function makeMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.68,
    metalness: opts.metalness ?? 0.05,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

function getOutfitStyle(outfitId) {
  switch (outfitId) {
    case 'outfit_safari_vest':
      return { body: 0xd97706, sleeve: 0xf8fafc, collar: 0xfbbf24, pants: 0x57534e, longCoat: false, badge: 0xb45309 };
    case 'outfit_trench_coat':
      return { body: 0xd6b084, sleeve: 0xc89e6e, collar: 0x1e293b, pants: 0x334155, longCoat: true, badge: 0x92400e };
    case 'outfit_diplomat_blazer':
      return { body: 0x1e3a8a, sleeve: 0x1e3a8a, collar: 0xffffff, pants: 0x0f172a, longCoat: true, badge: 0xdc2626 };
    case 'outfit_surf_hoodie':
      return { body: 0x0891b2, sleeve: 0x06b6d4, collar: 0xcffafe, pants: 0x1e293b, longCoat: false, badge: 0xcffafe };
    case 'outfit_nyc_jacket':
      return { body: 0x7c3aed, sleeve: 0xf8fafc, collar: 0xddd6fe, pants: 0x1e293b, longCoat: false, badge: 0xfde047 };
    case 'outfit_traveler_tee':
    default:
      return { body: 0x3b82f6, sleeve: 0x2563eb, collar: 0xffffff, pants: 0x334155, longCoat: false, badge: 0x10b981 };
  }
}

function addHatMesh(hatGroup, hatId) {
  hatGroup.clear();
  if (!hatId) return;

  if (hatId === 'hat_starter_cap') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.49, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      makeMat(0x2563eb)
    );
    dome.position.y = 0.08;
    dome.castShadow = true;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.38), makeMat(0x1d4ed8));
    brim.position.set(0, 0.08, 0.42);
    brim.rotation.x = 0.12;
    brim.castShadow = true;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), makeMat(0xf59e0b));
    dot.position.set(0, 0.36, 0.38);
    hatGroup.add(dome, brim, dot);
    return;
  }

  if (hatId === 'hat_merlion_visor') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.18, 18, 1, true), makeMat(0x10b981));
    band.position.y = 0.18;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.4), makeMat(0x059669));
    brim.position.set(0, 0.13, 0.44);
    brim.rotation.x = 0.1;
    const crest = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), makeMat(0xecfdf5));
    crest.position.set(0, 0.22, 0.48);
    hatGroup.add(band, brim, crest);
    return;
  }

  if (hatId === 'hat_pilot_cap') {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.47, 0.22, 20), makeMat(0x1e293b));
    top.position.y = 0.26;
    const goldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.485, 0.485, 0.06, 20), makeMat(0xfbbf24, { metalness: 0.4 }));
    goldBand.position.y = 0.16;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.36), makeMat(0x020617));
    brim.position.set(0, 0.12, 0.42);
    hatGroup.add(top, goldBand, brim);
    return;
  }

  if (hatId === 'hat_beret_classic') {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), makeMat(0xbe123c));
    puff.scale.set(1.1, 0.42, 1.05);
    puff.position.set(0.06, 0.36, -0.02);
    puff.rotation.z = -0.14;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 8), makeMat(0x881337));
    stem.position.set(0.09, 0.56, -0.02);
    hatGroup.add(puff, stem);
    return;
  }

  if (hatId === 'hat_headphones') {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.055, 10, 24, Math.PI), makeMat(0x334155));
    arch.position.y = 0.04;
    const leftCup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 14), makeMat(0x0284c7));
    leftCup.rotation.z = Math.PI / 2;
    leftCup.position.set(-0.5, -0.02, 0);
    const rightCup = leftCup.clone();
    rightCup.position.x = 0.5;
    hatGroup.add(arch, leftCup, rightCup);
    return;
  }

  if (hatId === 'hat_aussie_bucket') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.34, 18), makeMat(0x06b6d4));
    crown.position.y = 0.28;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.06, 20), makeMat(0x0891b2));
    brim.position.y = 0.13;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 18), makeMat(0xfde047));
    stripe.position.y = 0.19;
    hatGroup.add(crown, brim, stripe);
    return;
  }

  if (hatId === 'hat_london_bowler') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.47, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), makeMat(0x1e293b));
    dome.position.y = 0.18;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.64, 0.06, 20), makeMat(0x0f172a));
    brim.position.y = 0.14;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.07, 18), makeMat(0x3b82f6));
    band.position.y = 0.19;
    hatGroup.add(dome, brim, band);
    return;
  }

  if (hatId === 'hat_nyc_beanie') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.48, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), makeMat(0x8b5cf6));
    dome.position.y = 0.12;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.09, 10, 20), makeMat(0x6d28d9));
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.14;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), makeMat(0xa78bfa));
    pom.position.y = 0.62;
    hatGroup.add(dome, cuff, pom);
    return;
  }

  if (hatId === 'hat_oxford_grad') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.2, 16), makeMat(0x1e293b));
    cap.position.y = 0.22;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.86), makeMat(0x0f172a));
    board.position.y = 0.36;
    board.rotation.y = Math.PI / 4;
    const tassel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.08), makeMat(0xfbbf24));
    tassel.position.set(0.45, 0.2, 0.1);
    hatGroup.add(cap, board, tassel);
  }
}

function addAccessoryMesh(accGroup, headAccGroup, accId) {
  accGroup.clear();
  headAccGroup.clear();
  if (!accId) return;

  if (accId === 'acc_starter_backpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.28), makeMat(0x0d9488));
    pack.position.set(0, 0.92, -0.34);
    pack.castShadow = true;
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.28, 0.09), makeMat(0x115e59));
    pocket.position.set(0, 0.78, -0.5);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.06), makeMat(0xf59e0b));
    buckle.position.set(0, 0.95, 0.28);
    accGroup.add(pack, pocket, buckle);
    return;
  }

  if (accId === 'acc_camera') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.14), makeMat(0x1e293b));
    body.position.set(0, 0.92, 0.31);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 12), makeMat(0x0ea5e9, { metalness: 0.3 }));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.92, 0.4);
    accGroup.add(body, lens);
    return;
  }

  if (accId === 'acc_sunglasses') {
    const leftLens = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.06), makeMat(0x0f172a, { roughness: 0.2, metalness: 0.4 }));
    leftLens.position.set(-0.17, 0.0, 0.44);
    const rightLens = leftLens.clone();
    rightLens.position.x = 0.17;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.05), makeMat(0xf59e0b, { metalness: 0.5 }));
    bridge.position.set(0, 0.02, 0.45);
    headAccGroup.add(leftLens, rightLens, bridge);
    return;
  }

  if (accId === 'acc_passport_bag') {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.12), makeMat(0x92400e));
    pouch.position.set(0.32, 0.72, 0.14);
    pouch.castShadow = true;
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 8, 18), makeMat(0x78350f));
    strap.rotation.y = Math.PI / 2;
    strap.rotation.z = 0.6;
    strap.position.set(0.03, 0.96, 0);
    const emblem = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), makeMat(0xfbbf24));
    emblem.position.set(0.34, 0.73, 0.21);
    accGroup.add(pouch, strap, emblem);
    return;
  }

  if (accId === 'acc_coffee_cup') {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.065, 0.22, 12), makeMat(0xf8fafc));
    cup.position.set(0.46, 0.76, 0.28);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.075, 0.09, 12), makeMat(0xb45309));
    sleeve.position.set(0.46, 0.76, 0.28);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12), makeMat(0x475569));
    lid.position.set(0.46, 0.88, 0.28);
    accGroup.add(cup, sleeve, lid);
    return;
  }

  if (accId === 'acc_red_umbrella') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.35, 8), makeMat(0x78350f));
    shaft.position.set(0.48, 1.38, 0.08);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.34, 14), makeMat(0xdc2626));
    canopy.position.set(0.48, 2.02, 0.08);
    canopy.castShadow = true;
    accGroup.add(shaft, canopy);
    return;
  }

  if (accId === 'acc_oxford_scroll') {
    const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 12), makeMat(0xfef3c7));
    scroll.position.set(0.44, 0.78, 0.22);
    scroll.rotation.z = 0.45;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.07, 12), makeMat(0xec4899));
    ribbon.position.set(0.44, 0.78, 0.22);
    ribbon.rotation.z = 0.45;
    accGroup.add(scroll, ribbon);
  }
}

export function createChibi3D({
  equipped = {},
  isNpc = false,
  npcRole = 'traveler',
} = {}) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  // Soft shadow disc right under feet for crisp grounding
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 20),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.22, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const skinColor = isNpc && npcRole === 'uncle' ? 0xf2c2a2 : isNpc && npcRole === 'priya' ? 0xc68e68 : isNpc && npcRole === 'raj' ? 0xd9a17a : 0xffe0c8;
  const hairColor = isNpc && npcRole === 'uncle' ? 0x94a3b8 : isNpc && npcRole === 'alex' ? 0x92400e : isNpc && npcRole === 'mei' ? 0x1e293b : 0x3b2b26;
  const skinMat = makeMat(skinColor, { roughness: 0.6 });
  const hairMat = makeMat(hairColor, { roughness: 0.72 });

  const style = isNpc
    ? (() => {
        if (npcRole === 'officer') return { body: 0x1e3a8a, sleeve: 0x1d4ed8, collar: 0xe0f2fe, pants: 0x0f172a, longCoat: false, badge: 0xfbbf24 };
        if (npcRole === 'helper') return { body: 0x10b981, sleeve: 0x059669, collar: 0xffffff, pants: 0x1f2937, longCoat: false, badge: 0xfde047 };
        if (npcRole === 'priya') return { body: 0x0284c7, sleeve: 0x0369a1, collar: 0xf8fafc, pants: 0x1e293b, longCoat: false, badge: 0x38bdf8 };
        if (npcRole === 'mei') return { body: 0x6d28d9, sleeve: 0x7c3aed, collar: 0xf5f3ff, pants: 0x1e1b4b, longCoat: false, badge: 0xfbbf24 };
        if (npcRole === 'raj') return { body: 0xb91c1c, sleeve: 0x991b1b, collar: 0xfef3c7, pants: 0x1f2937, longCoat: false, badge: 0xfbbf24 };
        if (npcRole === 'uncle') return { body: 0xf8fafc, sleeve: 0xe2e8f0, collar: 0xf97316, pants: 0x334155, longCoat: true, badge: 0xea580c };
        if (npcRole === 'auntie') return { body: 0xe11d48, sleeve: 0xf43f5e, collar: 0xfff1f2, pants: 0x334155, longCoat: false, badge: 0xfde047 };
        if (npcRole === 'alex') return { body: 0xf59e0b, sleeve: 0xd97706, collar: 0xffffff, pants: 0x1e293b, longCoat: false, badge: 0x38bdf8 };
        return getOutfitStyle('outfit_traveler_tee');
      })()
    : getOutfitStyle(equipped?.outfit);

  // Legs
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.14, 0.56, 0);
  const legMeshL = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 6, 10), makeMat(style.pants));
  legMeshL.position.y = -0.22;
  legMeshL.castShadow = true;
  const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.32), makeMat(0x1e293b));
  shoeL.position.set(0, -0.46, 0.05);
  shoeL.castShadow = true;
  leftLegPivot.add(legMeshL, shoeL);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.14, 0.56, 0);
  const legMeshR = legMeshL.clone();
  const shoeR = shoeL.clone();
  rightLegPivot.add(legMeshR, shoeR);
  rig.add(leftLegPivot, rightLegPivot);

  // Torso
  const torsoHeight = style.longCoat ? 0.72 : 0.58;
  const torsoMat = makeMat(style.body);
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, style.longCoat ? 0.38 : 0.33, torsoHeight, 14),
    torsoMat
  );
  torso.position.y = 0.85;
  torso.castShadow = true;
  rig.add(torso);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.05, 8, 16), makeMat(style.collar));
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.12;
  rig.add(collar);

  const badge = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), makeMat(style.badge));
  badge.position.set(0.1, 0.96, 0.29);
  rig.add(badge);

  // Arms
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.36, 1.07, 0);
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.28, 6, 10), makeMat(style.sleeve));
  armL.position.y = -0.2;
  armL.castShadow = true;
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), skinMat);
  handL.position.y = -0.4;
  leftArmPivot.add(armL, handL);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.36, 1.07, 0);
  const armR = armL.clone();
  const handR = handL.clone();
  rightArmPivot.add(armR, handR);
  rig.add(leftArmPivot, rightArmPivot);

  // Head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.54, 0);
  rig.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 22, 18), skinMat);
  head.scale.set(1.06, 0.98, 1.0);
  head.castShadow = true;
  headPivot.add(head);

  // Hair cap (back + top)
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.47, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.65),
    hairMat
  );
  hairBack.position.set(0, 0.06, -0.05);
  hairBack.rotation.x = -0.22;
  hairBack.castShadow = true;
  headPivot.add(hairBack);

  const bang = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.2), hairMat);
  bang.position.set(0, 0.22, 0.34);
  bang.rotation.x = -0.18;
  headPivot.add(bang);

  // Eyes & Blush
  const eyeMat = makeMat(0x1e293b, { roughness: 0.2 });
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), eyeMat);
  eyeL.position.set(-0.16, -0.02, 0.42);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.16;

  const glintL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeWhiteMat);
  glintL.position.set(-0.145, 0.01, 0.475);
  const glintR = glintL.clone();
  glintR.position.x = 0.175;

  const blushMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.45 });
  const blushL = new THREE.Mesh(new THREE.CircleGeometry(0.075, 12), blushMat);
  blushL.position.set(-0.27, -0.12, 0.38);
  blushL.rotation.y = -0.45;
  const blushR = blushL.clone();
  blushR.position.x = 0.27;
  blushR.rotation.y = 0.45;

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.08, 0.018, 6, 12, Math.PI),
    makeMat(0x7c2d12)
  );
  smile.position.set(0, -0.14, 0.43);
  smile.rotation.z = Math.PI;

  headPivot.add(eyeL, eyeR, glintL, glintR, blushL, blushR, smile);

  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.18, 0);
  headPivot.add(hatGroup);

  const headAccGroup = new THREE.Group();
  headPivot.add(headAccGroup);

  const bodyAccGroup = new THREE.Group();
  rig.add(bodyAccGroup);

  if (isNpc) {
    if (npcRole === 'officer') {
      addHatMesh(hatGroup, 'hat_pilot_cap');
    } else if (npcRole === 'helper') {
      addHatMesh(hatGroup, 'hat_merlion_visor');
    } else if (npcRole === 'uncle') {
      const chefHat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.34, 14), makeMat(0xffffff));
      chefHat.position.y = 0.36;
      hatGroup.add(chefHat);
    } else if (npcRole === 'alex') {
      addHatMesh(hatGroup, 'hat_headphones');
    } else if (npcRole === 'priya') {
      addHatMesh(hatGroup, 'hat_starter_cap');
    } else if (npcRole === 'raj') {
      const bellCap = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 16), makeMat(0x991b1b));
      bellCap.position.y = 0.28;
      const goldRim = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 16), makeMat(0xfbbf24));
      goldRim.position.y = 0.18;
      hatGroup.add(bellCap, goldRim);
    }
  } else {
    addHatMesh(hatGroup, equipped?.hat);
    addAccessoryMesh(bodyAccGroup, headAccGroup, equipped?.accessory);
  }

  root.userData = {
    rig,
    headPivot,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    torso,
    armL,
    armR,
    collar,
    badge,
    legMeshL,
    legMeshR,
    hatGroup,
    headAccGroup,
    bodyAccGroup,
    walkPhase: 0,
    isNpc,
    npcRole,
  };

  return root;
}

export function applyChibiCosmetics3D(chibiRoot, equipped = {}) {
  const ud = chibiRoot?.userData;
  if (!ud || ud.isNpc) return;
  const style = getOutfitStyle(equipped?.outfit);
  ud.torso.material.color.setHex(style.body);
  ud.armL.material.color.setHex(style.sleeve);
  ud.armR.material.color.setHex(style.sleeve);
  ud.collar.material.color.setHex(style.collar);
  ud.badge.material.color.setHex(style.badge);
  ud.legMeshL.material.color.setHex(style.pants);
  ud.legMeshR.material.color.setHex(style.pants);
  addHatMesh(ud.hatGroup, equipped?.hat);
  addAccessoryMesh(ud.bodyAccGroup, ud.headAccGroup, equipped?.accessory);
}

export function updateChibiAnimation(chibiRoot, dt, isMoving, elapsedTime, celebrate = false) {
  const ud = chibiRoot?.userData;
  if (!ud) return;

  if (celebrate) {
    ud.rig.position.y = Math.abs(Math.sin(elapsedTime * 8)) * 0.36;
    ud.leftArmPivot.rotation.x = -2.4;
    ud.rightArmPivot.rotation.x = -2.4;
    ud.leftLegPivot.rotation.x = Math.sin(elapsedTime * 10) * 0.25;
    ud.rightLegPivot.rotation.x = -Math.sin(elapsedTime * 10) * 0.25;
    return;
  }

  if (isMoving) {
    ud.walkPhase += dt * 11;
    const swing = Math.sin(ud.walkPhase) * 0.58;
    ud.leftLegPivot.rotation.x = swing;
    ud.rightLegPivot.rotation.x = -swing;
    ud.leftArmPivot.rotation.x = -swing * 0.85;
    ud.rightArmPivot.rotation.x = swing * 0.85;
    ud.rig.position.y = Math.abs(Math.sin(ud.walkPhase * 2)) * 0.08;
    ud.headPivot.rotation.z = Math.sin(ud.walkPhase) * 0.05;
  } else {
    ud.leftLegPivot.rotation.x *= 0.82;
    ud.rightLegPivot.rotation.x *= 0.82;
    ud.leftArmPivot.rotation.x *= 0.82;
    ud.rightArmPivot.rotation.x *= 0.82;
    ud.rig.position.y = Math.sin(elapsedTime * 2.2) * 0.028;
    ud.headPivot.rotation.z = Math.sin(elapsedTime * 1.4) * 0.02;
  }
}
