import * as THREE from '../vendor/three.module.min.js';
import { createToonMaterial } from './toonMaterials.js';

/**
 * High-efficiency InstancedMesh batches for real-world scale repeated props:
 * - Curved multi-segment swaying palm trees (4.5m - 8.2m tall)
 * - Waiting & park benches (0.45m seat height, 1.85m length)
 * - Street & plaza lamp posts (4.6m tall with bloom-ready warm globes)
 * - 3-color recycling bin stations (0.95m tall)
 * - Frameless glass balustrades (1.08m tall)
 * - Low stone floral planters (0.48m stone curb + lush shrubs & pastel flowers)
 */
export function buildInstancedProps3D() {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const colorObj = new THREE.Color();

  // === 1. Curved Multi-Segment Swaying Palm Trees (~52 trees, 4.5m - 8.2m tall) ===
  const palmPositions = [
    // Terminal entry & side promenades
    [-32, 86, 1.0], [32, 86, 1.05], [-32, 62, 0.92], [32, 62, 0.98],
    // Grand boulevard lining East-West road (z = 21 & z = 40)
    [-44, 41, 1.0], [-28, 41, 1.15], [-14, 41, 0.95], [14, 41, 1.08], [28, 41, 1.0], [44, 41, 1.12],
    [-44, 21, 0.96], [-26, 21, 1.05], [26, 21, 1.02], [44, 21, 1.1], [58, 21, 0.92], [90, 21, 1.05],
    // Around Jewel Rain Vortex outer ring (leaving North/South sightlines wide open!)
    [-19, 14, 1.08], [19, 14, 1.12], [-22, 0, 1.0], [22, 0, 1.04], [-19, -15, 1.16], [19, -15, 1.06],
    [-13, -19, 0.9], [13, -19, 0.95],
    // West Security & Baggage outer gardens
    [-52, 24, 1.02], [-74, 24, 1.14], [-108, 20, 1.05], [-112, -2, 1.18], [-110, -24, 0.96],
    // East MRT & Bus Plaza framing
    [54, -8, 1.04], [96, -8, 1.12], [98, 8, 0.95], [52, -28, 1.08], [94, -28, 1.16],
    // North Scenic Park & Kaya Garden Café
    [-38, -46, 1.15], [-16, -46, 0.96], [16, -46, 1.02], [38, -46, 1.18],
    [-44, -66, 1.2], [-36, -82, 1.05], [-10, -76, 1.1], [6, -72, 0.94],
    [34, -64, 1.12], [42, -84, 1.22], [56, -94, 1.08], [-48, -96, 1.16],
    [-28, -104, 1.0], [-4, -104, 1.12], [44, -104, 1.05], [64, -74, 1.1],
    [-68, -68, 1.08], [66, -48, 0.96],
  ];

  const trunkSegGeo = new THREE.CylinderGeometry(0.14, 0.19, 1.5, 7);
  const trunkMat = createToonMaterial(0x8c6244, { steps: 3 });
  const palmSegCount = 4;
  const trunkInst = new THREE.InstancedMesh(trunkSegGeo, trunkMat, palmPositions.length * palmSegCount);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;

  const frondGeo = new THREE.ConeGeometry(0.58, 3.1, 4);
  frondGeo.scale(1.0, 1.0, 0.18);
  frondGeo.translate(0, 1.55, 0);
  const frondMat = createToonMaterial(0x1ea858, { steps: 3, side: THREE.DoubleSide });
  const frondsPerTree = 7;
  const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmPositions.length * frondsPerTree);
  frondInst.castShadow = true;

  const palmCrownMeta = [];

  let tIdx = 0;
  let fIdx = 0;
  palmPositions.forEach(([px, pz, sc], i) => {
    const heightScale = 0.88 + ((i * 7) % 5) * 0.1; // 4.5m - 8.2m
    const curveX = Math.sin(i * 1.9) * 0.14;
    const curveZ = Math.cos(i * 2.3) * 0.1;
    let cx = px;
    let cz = pz;
    let cy = 0;
    for (let s = 0; s < palmSegCount; s += 1) {
      const segH = 1.42 * heightScale * sc;
      dummy.position.set(cx + curveX * s * 0.45, cy + segH * 0.48, cz + curveZ * s * 0.45);
      dummy.rotation.set(curveZ * 0.25 * (s + 1), i * 0.8, -curveX * 0.25 * (s + 1));
      const rScale = (1 - s * 0.13) * sc;
      dummy.scale.set(rScale, heightScale * sc, rScale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(tIdx, dummy.matrix);
      tIdx += 1;
      cy += segH * 0.92;
      cx += curveX * 0.22;
      cz += curveZ * 0.22;
    }

    const crownX = cx + curveX * 0.4;
    const crownY = cy;
    const crownZ = cz + curveZ * 0.4;
    for (let f = 0; f < frondsPerTree; f += 1) {
      const yaw = (f / frondsPerTree) * Math.PI * 2 + (i * 0.45);
      palmCrownMeta.push({
        index: fIdx,
        x: crownX,
        y: crownY,
        z: crownZ,
        yaw,
        sc: sc * (0.9 + (f % 2) * 0.14),
        phase: i * 0.7 + f * 0.35,
      });
      colorObj.setHex(f % 2 === 0 ? 0x16a34a : 0x22c55e);
      frondInst.setColorAt(fIdx, colorObj);
      fIdx += 1;
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
  group.add(trunkInst, frondInst);

  // === 2. Waiting & Park Benches (0.45m seat height, 1.85m length, ~28 benches) ===
  const benchList = [
    // Terminal Hall
    [-10.5, 79.0, 0], [10.5, 79.0, 0], [-10.5, 70.0, Math.PI], [10.5, 70.0, Math.PI],
    [-22.0, 56.0, 0], [22.0, 56.0, 0], [-18.0, 88.0, Math.PI], [18.0, 88.0, Math.PI],
    // Grand Plaza & Rain Vortex viewing ring
    [-16.5, -2.0, Math.PI / 2], [16.5, -2.0, -Math.PI / 2],
    [-16.5, 6.0, Math.PI / 2], [16.5, 6.0, -Math.PI / 2],
    [-12.0, 20.5, 0], [12.0, 20.5, 0],
    // West Immigration & Baggage lounge
    [-46.0, 20.5, 0], [-66.0, 20.5, 0], [-74.0, -6.0, Math.PI / 2], [-104.0, -6.0, Math.PI / 2],
    // East MRT & Bus Plaza
    [52.0, 12.0, 0], [64.0, -8.0, Math.PI / 2], [86.0, 10.0, -Math.PI / 2], [76.2, 19.8, 0],
    // North Scenic Park & Merlion Promenade
    [-2.0, -84.0, 0], [-12.0, -84.0, 0], [34.0, -84.0, 0],
    [-6.0, -62.0, Math.PI / 2], [8.0, -62.0, -Math.PI / 2], [28.0, -98.0, Math.PI],
  ];

  const seatGeo = new THREE.BoxGeometry(1.85, 0.1, 0.52);
  const backGeo = new THREE.BoxGeometry(1.85, 0.36, 0.08);
  const benchLegGeo = new THREE.BoxGeometry(0.1, 0.44, 0.48);
  const woodMat = createToonMaterial(0xb45309, { steps: 3 });
  const darkMetalMat = createToonMaterial(0x334155, { steps: 3 });

  const seatsInst = new THREE.InstancedMesh(seatGeo, woodMat, benchList.length);
  const backsInst = new THREE.InstancedMesh(backGeo, woodMat, benchList.length);
  const legsInst = new THREE.InstancedMesh(benchLegGeo, darkMetalMat, benchList.length * 2);
  seatsInst.castShadow = true;
  seatsInst.receiveShadow = true;
  backsInst.castShadow = true;

  benchList.forEach(([bx, bz, rotY], i) => {
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(bx, 0.45, bz);
    dummy.updateMatrix();
    seatsInst.setMatrixAt(i, dummy.matrix);

    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    dummy.position.set(bx - sinR * 0.24, 0.68, bz - cosR * 0.24);
    dummy.updateMatrix();
    backsInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(bx - cosR * 0.72, 0.22, bz + sinR * 0.72);
    dummy.updateMatrix();
    legsInst.setMatrixAt(i * 2, dummy.matrix);

    dummy.position.set(bx + cosR * 0.72, 0.22, bz - sinR * 0.72);
    dummy.updateMatrix();
    legsInst.setMatrixAt(i * 2 + 1, dummy.matrix);
  });
  group.add(seatsInst, backsInst, legsInst);

  // === 3. Street & Plaza Lamp Posts (4.6m tall with subtle emissive bloom globes, ~34 posts) ===
  const lampList = [
    // East-West Boulevard
    [-84, 39.5], [-56, 39.5], [-32, 39.5], [-8, 39.5], [8, 39.5], [32, 39.5], [56, 39.5], [84, 39.5],
    [-84, 22.5], [-56, 22.5], [-32, 22.5], [-10, 22.5], [10, 22.5], [32, 22.5], [56, 22.5], [84, 22.5],
    // Rain Vortex walkway & North Park Promenade
    [-8, 12], [8, 12], [-8, -12], [8, -12],
    [-8, -42], [8, -42], [-8, -62], [8, -62], [-8, -82], [8, -82],
    // Waterfront Promenade
    [-34, -104], [-14, -104], [6, -104], [26, -104], [46, -104],
    // MRT Approach
    [66, -4], [90, -4], [68, -28],
  ];

  const poleGeo = new THREE.CylinderGeometry(0.065, 0.095, 4.4, 8);
  const globeGeo = new THREE.SphereGeometry(0.24, 12, 10);
  const lampGlobeMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfde047,
    emissiveIntensity: 1.38, // Crisp gentle UnrealBloomPass halo!
    roughness: 0.2,
  });
  const polesInst = new THREE.InstancedMesh(poleGeo, darkMetalMat, lampList.length);
  const globesInst = new THREE.InstancedMesh(globeGeo, lampGlobeMat, lampList.length);
  polesInst.castShadow = true;

  lampList.forEach(([lx, lz], i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(lx, 2.2, lz);
    dummy.updateMatrix();
    polesInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, 4.55, lz);
    dummy.updateMatrix();
    globesInst.setMatrixAt(i, dummy.matrix);
  });
  group.add(polesInst, globesInst);

  // === 4. 3-Color Recycling Bin Stations (0.95m tall, ~16 trios = 48 bins) ===
  const binStations = [
    [-14, 52], [14, 52], [-28, 66], [26, 66],
    [-40, 18], [-72, 18], [-82, -2],
    [-18.5, 18.5], [19.5, 18.5], [-14, -18], [14, -18],
    [54, 18], [84, 16], [70, -10],
    [-18, -56], [16, -78],
  ];
  const binGeo = new THREE.BoxGeometry(0.38, 0.92, 0.38);
  const binMat = createToonMaterial(0xffffff, { steps: 3 });
  const binsInst = new THREE.InstancedMesh(binGeo, binMat, binStations.length * 3);
  binsInst.castShadow = true;
  const binPalette = [0x2563eb, 0xeab308, 0x16a34a];
  binStations.forEach(([sx, sz], i) => {
    for (let c = 0; c < 3; c += 1) {
      const idx = i * 3 + c;
      dummy.position.set(sx + (c - 1) * 0.44, 0.46, sz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      binsInst.setMatrixAt(idx, dummy.matrix);
      colorObj.setHex(binPalette[c]);
      binsInst.setColorAt(idx, colorObj);
    }
  });
  if (binsInst.instanceColor) binsInst.instanceColor.needsUpdate = true;
  group.add(binsInst);

  // === 5. Low Floral Stone Planters (0.48m stone curb + lush shrub & pastel flowers, ~24 beds) ===
  const planterBeds = [
    [-22, 78], [22, 78], [-22, 62], [22, 62],
    [-34, 42], [-18, 42], [18, 42], [34, 42],
    [-24, 12], [24, 12], [-24, -12], [24, -12],
    [-48, -32], [-22, -32], [22, -32], [48, -32],
    [-36, -54], [-10, -50], [10, -50], [34, -54],
    [-18, -94], [6, -94], [38, -94], [52, -72],
  ];
  const curbGeo = new THREE.BoxGeometry(3.4, 0.48, 2.0);
  const curbMat = createToonMaterial(0xe5e7eb, { steps: 3 });
  const shrubGeo = new THREE.DodecahedronGeometry(0.68, 1);
  const shrubMat = createToonMaterial(0x16a34a, { steps: 3 });
  const flowerGeo = new THREE.SphereGeometry(0.14, 8, 8);
  const flowerMat = createToonMaterial(0xffffff, { steps: 3 });

  const curbsInst = new THREE.InstancedMesh(curbGeo, curbMat, planterBeds.length);
  const shrubsInst = new THREE.InstancedMesh(shrubGeo, shrubMat, planterBeds.length * 3);
  const flowersInst = new THREE.InstancedMesh(flowerGeo, flowerMat, planterBeds.length * 4);
  curbsInst.castShadow = true;
  curbsInst.receiveShadow = true;
  shrubsInst.castShadow = true;

  const flowerPalette = [0xf472b6, 0xfef08a, 0xfb923c, 0xa78bfa];
  planterBeds.forEach(([px, pz], i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(px, 0.24, pz);
    dummy.updateMatrix();
    curbsInst.setMatrixAt(i, dummy.matrix);

    for (let s = 0; s < 3; s += 1) {
      dummy.position.set(px + (s - 1) * 0.92, 0.72, pz + (s === 1 ? 0.14 : -0.1));
      const sc = s === 1 ? 1.05 : 0.82;
      dummy.scale.set(sc, sc * 0.78, sc);
      dummy.updateMatrix();
      shrubsInst.setMatrixAt(i * 3 + s, dummy.matrix);
    }
    for (let fl = 0; fl < 4; fl += 1) {
      const fIdx2 = i * 4 + fl;
      dummy.position.set(px + (fl - 1.5) * 0.65, 1.02 + (fl % 2) * 0.12, pz + Math.sin(fl * 2.1) * 0.22);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      flowersInst.setMatrixAt(fIdx2, dummy.matrix);
      colorObj.setHex(flowerPalette[(i + fl) % flowerPalette.length]);
      flowersInst.setColorAt(fIdx2, colorObj);
    }
  });
  if (flowersInst.instanceColor) flowersInst.instanceColor.needsUpdate = true;
  group.add(curbsInst, shrubsInst, flowersInst);

  // === 6. Frameless Glass Balustrades (1.08m tall along North waterfront & plaza borders) ===
  const railSegments = [];
  for (let x = -126; x <= 122; x += 6) {
    railSegments.push([x + 3, -108.5, 0]);
  }
  const railGlassGeo = new THREE.BoxGeometry(5.85, 1.02, 0.1);
  const railGlassMat = new THREE.MeshStandardMaterial({
    color: 0xbbe8ff,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    metalness: 0.25,
  });
  const railCapGeo = new THREE.BoxGeometry(5.92, 0.08, 0.18);
  const glassInst = new THREE.InstancedMesh(railGlassGeo, railGlassMat, railSegments.length);
  const capInst = new THREE.InstancedMesh(railCapGeo, darkMetalMat, railSegments.length);
  railSegments.forEach(([rx, rz, rotY], i) => {
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(rx, 0.52, rz);
    dummy.updateMatrix();
    glassInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(rx, 1.06, rz);
    dummy.updateMatrix();
    capInst.setMatrixAt(i, dummy.matrix);
  });
  group.add(glassInst, capInst);

  // Initial matrix fill for swaying palm fronds
  function updateWind(elapsedTime) {
    for (let i = 0; i < palmCrownMeta.length; i += 1) {
      const m = palmCrownMeta[i];
      const sway = Math.sin(elapsedTime * 1.7 + m.phase) * 0.055;
      dummy.position.set(m.x, m.y, m.z);
      dummy.rotation.set(0, m.yaw, 0);
      dummy.rotateX(1.22 + sway);
      dummy.scale.setScalar(m.sc);
      dummy.updateMatrix();
      frondInst.setMatrixAt(m.index, dummy.matrix);
    }
    frondInst.instanceMatrix.needsUpdate = true;
  }
  updateWind(0);

  return {
    group,
    updateWind,
    instancedBatchCount: 10, // trunks, fronds, seats, backs, legs, poles, globes, bins, curbs, shrubs, flowers, glass, caps
  };
}
