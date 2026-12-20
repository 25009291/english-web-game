import * as THREE from '../vendor/three.module.min.js';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z) {
  return noise2(x, z) * 0.6 + noise2(x * 2.13, z * 2.13) * 0.28 + noise2(x * 4.3, z * 4.3) * 0.12;
}

export const WATER_LEVEL = -0.36;

// Scenic Arched Bridges spanning the river & lake channels
export const BRIDGES = [
  { id: 'bridge_center', minX: -4.8, maxX: 4.8, minZ: -51.0, maxZ: -35.0, archH: 0.78, axis: 'z' },
  { id: 'bridge_merlion', minX: 16.0, maxX: 28.0, minZ: -78.0, maxZ: -64.0, archH: 0.68, axis: 'z' },
];

export function isOnBridge(x, z) {
  for (const b of BRIDGES) {
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return b;
  }
  return null;
}

/**
 * Signed distance to the carved winding river channel connecting Vortex basin (0, 0)
 * around the northern edge of the village/plaza to the Scenic Mirror Lake.
 */
function riverDepthFactor(x, z) {
  // Northern Scenic Mirror Lake (x ∈ [-46, 56], z ∈ [-112, -74])
  const lx = (x - 8) / 48;
  const lz = (z + 94) / 18.5;
  const lakeDist = Math.hypot(lx, lz);
  const lakeFactor = 1.0 - smoothstep(0.68, 1.08, lakeDist);

  // Winding East-West Stream passing under Center Bridge (z ≈ -43)
  let streamFactor = 0;
  if (x > -52 && x < 54) {
    const streamCenterZ = -43 + Math.sin(x * 0.055) * 3.8;
    const distZ = Math.abs(z - streamCenterZ);
    const halfW = 5.4;
    const edgeFade = smoothstep(-52, -38, x) * (1 - smoothstep(38, 54, x));
    streamFactor = (1.0 - smoothstep(halfW * 0.55, halfW, distZ)) * edgeFade;
  }

  // Short connecting creek from center bridge up to the mirror lake
  let creekFactor = 0;
  if (z > -82 && z < -40) {
    const creekCenterX = 22 + Math.sin((z + 60) * 0.1) * 4.5;
    const distX = Math.abs(x - creekCenterX);
    creekFactor = (1.0 - smoothstep(2.4, 5.2, distX)) * smoothstep(-40, -48, z) * (1 - smoothstep(-76, -82, z));
  }

  return Math.max(lakeFactor, streamFactor, creekFactor);
}

/**
 * Flat terrace mask (1.0 = strictly flat y=0 for terminals, village cottages, roads, MRT)
 */
function flatZoneMask(x, z) {
  const boxMask = (minX, maxX, minZ, maxZ, pad = 6) => {
    const mx = Math.max(minX - x, 0, x - maxX);
    const mz = Math.max(minZ - z, 0, z - maxZ);
    return 1.0 - smoothstep(0, pad, Math.hypot(mx, mz));
  };

  return Math.max(
    // Khu A: Arrival Pavilion & Terminal
    boxMask(-42, 42, 40, 102, 10),
    // East-West Transit Avenue + Zebra Crosswalks
    boxMask(-118, 118, 21, 41, 6),
    // Khu B: Security, Immigration, Baggage & Heritage Village Quarter
    boxMask(-108, -40, -34, 24, 9),
    // Khu C: Grand Stone Plaza & Rain Vortex
    boxMask(-28, 30, -28, 24, 8),
    // Khu D: Cafe Shophouse Street, MRT & Bus Hub
    boxMask(46, 104, -30, 34, 8),
    // Kaya Inn Café terrace
    boxMask(-34, -12, -70, -52, 6),
    // Merlion Peninsula landing
    boxMask(14, 34, -96, -82, 5)
  );
}

/**
 * Deterministic real-world heightfield across [-155, 155].
 */
export function getTerrainHeight(x, z) {
  const flat = flatZoneMask(x, z);
  const rDepth = riverDepthFactor(x, z);

  // Rolling Blossom & Windmill Hill (Northwest)
  const wmx = (x + 80) / 40;
  const wmz = (z + 78) / 36;
  const windmillHill = Math.max(0, 1.0 - Math.hypot(wmx, wmz)) ** 1.65 * 7.2;

  // Sakura Ridge Hill (Northeast)
  const nrx = (x - 86) / 38;
  const nrz = (z + 78) / 34;
  const sakuraHill = Math.max(0, 1.0 - Math.hypot(nrx, nrz)) ** 1.7 * 5.6;

  // Gentle meadow undulations everywhere else outside flat zones
  const softWaves = (fbm(x * 0.022 + 4.1, z * 0.022 + 7.3) - 0.35) * 3.8;

  // Outer perimeter gentle rise leading toward alpine mountains
  const rimDist = Math.max(Math.abs(x), Math.abs(z));
  const rimLift = smoothstep(118, 154, rimDist) * 8.5;

  let h = (windmillHill + sakuraHill + softWaves + rimLift) * (1.0 - flat);
  // Carve winding river & northern mirror lake
  h = h * (1.0 - rDepth) + (-1.58) * rDepth;
  return h;
}

/**
 * Walkable height including scenic arched bridges spanning the river.
 */
export function getWalkableHeight(x, z) {
  const baseH = getTerrainHeight(x, z);
  const b = isOnBridge(x, z);
  if (b) {
    const t = b.axis === 'z'
      ? (z - b.minZ) / (b.maxZ - b.minZ)
      : (x - b.minX) / (b.maxX - b.minX);
    const arch = Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * b.archH;
    return Math.max(baseH, arch + 0.06);
  }
  return baseH;
}

export function isWaterBlocked(x, z) {
  if (isOnBridge(x, z)) return false;
  return getTerrainHeight(x, z) < WATER_LEVEL - 0.22;
}

export function isGrassSpot(x, z) {
  if (riverDepthFactor(x, z) > 0.14) return false;
  if (x > -42 && x < 42 && z > 40 && z < 102) return false; // Terminal floor
  if (x > -118 && x < 118 && z > 20 && z < 42) return false; // Asphalt road
  if (x > -104 && x < -42 && z > -28 && z < 22) return false; // Baggage & Village court
  if (x > -24 && x < 24 && z > -24 && z < 22) return false; // Vortex stone plaza
  if (x > 48 && x < 100 && z > -28 && z < 24) return false; // MRT / Bus hub
  if (x > -34 && x < -14 && z > -70 && z < -54) return false; // Kaya Inn terrace
  if (x > 16 && x < 30 && z > -94 && z < -82) return false; // Merlion basin
  if (Math.abs(x) < 5.5 && z > -54 && z < 44) return false; // Central walkway
  return true;
}

function makeGrassDetailTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#efefef';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i += 1) {
    const x = (i * 73.1) % 256;
    const y = (i * 41.7) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.06)';
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 220 x 220 sculpted heightmap terrain with lush vertex-colored biomes
 */
export function buildSculptedTerrainMesh() {
  const size = 310;
  const segs = 220;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const n = hash2(x * 0.13, z * 0.13) * 0.06;
    const isRoad = x > -118 && x < 118 && z > 24 && z < 38;
    const isPlaza =
      (x > -26 && x < 26 && z > -24 && z < 23) ||
      (x > -104 && x < -42 && z > -28 && z < 22) ||
      (x > 48 && x < 100 && z > -26 && z < 22) ||
      (x > -40 && x < 40 && z > 44 && z < 98) ||
      (Math.abs(x) < 5.0 && z > -52 && z < 44);

    if (y < WATER_LEVEL - 0.12) {
      col.setHex(0x6496a3); // Lakebed teal-pebble
    } else if (y < WATER_LEVEL + 0.34) {
      col.setHex(0xe5d5b0); // Soft sandy riverbank
    } else if (isRoad) {
      col.setHex(0x526071); // Boulevard slate
    } else if (isPlaza) {
      col.setHex(0xeee7da); // Bright sandstone plaza
    } else if (y > 4.2) {
      col.setRGB(0.42 + n, 0.72 + n * 0.6, 0.36); // Sunlit golden hillside meadow
    } else if (y > 1.2) {
      col.setRGB(0.32 + n, 0.66 + n * 0.5, 0.33); // Lush rolling meadow
    } else {
      col.setRGB(0.34 + n, 0.68 + n * 0.5, 0.34); // Park turf
    }

    colors[i * 3] = Math.min(1, col.r);
    colors[i * 3 + 1] = Math.min(1, col.g);
    colors[i * 3 + 2] = Math.min(1, col.b);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: makeGrassDetailTexture(),
    roughness: 0.86,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'ground_floor';
  return mesh;
}

/**
 * Multi-layered misty snow-dusted Alpine Mountain Ring framing the horizon
 */
export function buildAlpineMountainRing() {
  const group = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });

  const layers = [
    { count: 22, rMin: 170, rMax: 215, hMin: 34, hMax: 62, sMin: 34, sMax: 52, baseCol: 0x6f8aa6 },
    { count: 26, rMin: 235, rMax: 315, hMin: 58, hMax: 108, sMin: 48, sMax: 78, baseCol: 0x8ea6c2 },
  ];

  layers.forEach((L, li) => {
    for (let i = 0; i < L.count; i += 1) {
      const ang = (i / L.count) * Math.PI * 2 + li * 0.19 + (hash2(i, li) - 0.5) * 0.16;
      const dist = L.rMin + hash2(i + 11, li) * (L.rMax - L.rMin);
      const h = L.hMin + hash2(i + 29, li) * (L.hMax - L.hMin);
      const rad = L.sMin + hash2(i + 47, li) * (L.sMax - L.sMin);

      const g = new THREE.ConeGeometry(rad, h, 8, 3);
      const p = g.attributes.position;
      const cs = new Float32Array(p.count * 3);
      const baseC = new THREE.Color(L.baseCol);
      const snowC = new THREE.Color(0xf4f8ff);
      const forestC = new THREE.Color(0x5b7f6e);
      const tmp = new THREE.Color();

      for (let v = 0; v < p.count; v += 1) {
        let vx = p.getX(v);
        let vy = p.getY(v);
        let vz = p.getZ(v);
        const normH = (vy + h / 2) / h;
        const j = (hash2(vx * 0.17 + i, vz * 0.17 + li) - 0.5) * 7.5 * (1 - normH * 0.6);
        vx += j;
        vz += j * 0.8;
        p.setXYZ(v, vx, vy, vz);

        if (normH > 0.68) {
          tmp.copy(baseC).lerp(snowC, smoothstep(0.68, 0.86, normH));
        } else if (normH < 0.25) {
          tmp.copy(forestC).lerp(baseC, smoothstep(0.05, 0.25, normH));
        } else {
          tmp.copy(baseC);
        }
        cs[v * 3] = tmp.r;
        cs[v * 3 + 1] = tmp.g;
        cs[v * 3 + 2] = tmp.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cs, 3));
      g.computeVertexNormals();

      const m = new THREE.Mesh(g, rockMat);
      m.position.set(Math.cos(ang) * dist, h * 0.44 - 2, Math.sin(ang) * dist);
      m.rotation.y = ang;
      group.add(m);
    }
  });

  // Soft valley mist ribbons hovering near the base of the alpine peaks
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xe6f2ff,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mistRings = [];
  for (let i = 0; i < 3; i += 1) {
    const r = 152 + i * 28;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 14, 16 + i * 6, 36, 1, true), mistMat);
    band.position.y = 8 + i * 5;
    group.add(band);
    mistRings.push(band);
  }

  return {
    group,
    update(dt) {
      mistRings.forEach((b, idx) => {
        b.rotation.y += dt * (0.008 + idx * 0.003);
      });
    },
  };
}

/**
 * 18,000+ wind-swaying 3D GPU Grass Blades in a single InstancedMesh
 */
export function buildGpuGrassField(targetCount = 18000) {
  // 3-segment curved blade tapered to a crisp tip
  const bladeGeo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    -0.065, 0.0, 0.0,   0.065, 0.0, 0.0,   -0.052, 0.22, 0.02,
     0.065, 0.0, 0.0,   0.052, 0.22, 0.02, -0.052, 0.22, 0.02,
    -0.052, 0.22, 0.02, 0.052, 0.22, 0.02, -0.028, 0.44, 0.06,
     0.052, 0.22, 0.02, 0.028, 0.44, 0.06, -0.028, 0.44, 0.06,
    -0.028, 0.44, 0.06, 0.028, 0.44, 0.06,  0.0,   0.64, 0.12,
  ]);
  const uvs = new Float32Array([
    0, 0,   1, 0,   0, 0.35,
    1, 0,   1, 0.35, 0, 0.35,
    0, 0.35, 1, 0.35, 0, 0.72,
    1, 0.35, 1, 0.72, 0, 0.72,
    0, 0.72, 1, 0.72, 0.5, 1.0,
  ]);
  bladeGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  bladeGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  bladeGeo.computeVertexNormals();

  const uTime = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
varying float vGrassH;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vGrassH = uv.y;
vec4 instOrigin = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef USE_INSTANCING
  instOrigin = instanceMatrix * instOrigin;
#endif
float windWave = sin(uTime * 2.1 + instOrigin.x * 0.14 + instOrigin.z * 0.11) * 0.16;
float gust = sin(uTime * 0.85 + instOrigin.x * 0.04) * 0.11;
transformed.x += (windWave + gust) * uv.y * uv.y;
transformed.z += cos(uTime * 1.65 + instOrigin.z * 0.15) * 0.09 * uv.y * uv.y;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vGrassH;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 rootCol = vec3(0.18, 0.44, 0.24);
vec3 tipCol = vec3(0.62, 0.90, 0.40);
diffuseColor.rgb *= mix(rootCol, tipCol, smoothstep(0.0, 1.0, vGrassH));`
      );
  };

  // Sample meadow coordinates deterministically
  const coords = [];
  let seed = 1;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  let attempts = 0;
  while (coords.length < targetCount && attempts < targetCount * 6) {
    attempts += 1;
    const x = (rnd() - 0.5) * 240;
    const z = (rnd() - 0.5) * 224 - 10;
    if (!isGrassSpot(x, z)) continue;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.36) continue;
    coords.push([x, y, z, rnd()]);
  }

  const inst = new THREE.InstancedMesh(bladeGeo, mat, coords.length);
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cObj = new THREE.Color();

  for (let i = 0; i < coords.length; i += 1) {
    const [x, y, z, r] = coords[i];
    dummy.position.set(x, y - 0.02, z);
    dummy.rotation.set(0, r * Math.PI * 2, 0);
    const s = 0.72 + r * 0.75;
    dummy.scale.set(s * 1.15, s, s);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);

    const shade = 0.85 + r * 0.3;
    cObj.setRGB(shade, shade * 1.04, shade * 0.92);
    inst.setColorAt(i, cObj);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

  return {
    mesh: inst,
    count: coords.length,
    update(elapsedTime) {
      uTime.value = elapsedTime;
    },
  };
}

/**
 * Animated reflective daytime water shader with sparkling sun highlights & shoreline foam
 */
export function buildReflectiveWaterMesh() {
  const geo = new THREE.PlaneGeometry(240, 145, 64, 48);
  geo.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.58, 0.68).normalize() },
    uShallowColor: { value: new THREE.Color(0x67e8f9) },
    uDeepColor: { value: new THREE.Color(0x1678b5) },
    uSkyColor: { value: new THREE.Color(0xd8f1ff) },
  };

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec3 p = position;
        float w = sin(p.x * 0.32 + uTime * 1.7) * 0.055 + cos(p.z * 0.28 + uTime * 1.4) * 0.045;
        p.y += w;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vWave = w;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyColor;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec2 uv = vWorldPos.xz * 0.25;
        float r1 = sin(uv.x * 3.1 + uTime * 1.6) * cos(uv.y * 2.7 - uTime * 1.3);
        float r2 = sin((uv.x + uv.y) * 4.4 - uTime * 2.0);
        vec3 nrm = normalize(vec3(r1 * 0.08 + r2 * 0.05, 1.0, r2 * 0.08 - r1 * 0.05));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - clamp(dot(nrm, viewDir), 0.0, 1.0), 3.0);

        vec3 base = mix(uDeepColor, uShallowColor, clamp(vWave * 6.0 + 0.52, 0.0, 1.0));
        vec3 col = mix(base, uSkyColor, fresnel * 0.65);

        vec3 halfV = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(nrm, halfV), 0.0), 96.0);
        col += vec3(1.0, 0.98, 0.9) * spec * 0.95;

        // Soft sparkling shoreline ripples
        float foam = smoothstep(0.62, 0.88, abs(r1 + r2) * 0.55);
        col = mix(col, vec3(0.95, 0.99, 1.0), foam * 0.24);

        gl_FragColor = vec4(col, 0.84);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, WATER_LEVEL, -70);
  return {
    mesh,
    update(elapsedTime) {
      uniforms.uTime.value = elapsedTime;
    },
  };
}

/**
 * 450 drifting pastel-pink Sakura cherry-blossom petals & golden sunlight motes
 */
export function buildSakuraPetalParticles() {
  const count = 450;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const velocities = [];

  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 200;
    positions[i * 3 + 1] = 1.0 + Math.random() * 24;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 200 - 16;

    const isPetal = i % 4 !== 0;
    const col = new THREE.Color(isPetal ? (i % 2 === 0 ? 0xfbcfe8 : 0xf9a8d4) : 0xfef08a);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;

    velocities.push({
      vx: 0.45 + Math.random() * 0.7,
      vy: -(0.35 + Math.random() * 0.55),
      vz: 0.2 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.34,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  return {
    points,
    update(dt, elapsedTime) {
      const arr = geo.attributes.position.array;
      for (let i = 0; i < count; i += 1) {
        const v = velocities[i];
        arr[i * 3] += (v.vx + Math.sin(elapsedTime * 1.3 + v.phase) * 0.45) * dt;
        arr[i * 3 + 1] += v.vy * dt;
        arr[i * 3 + 2] += v.vz * dt;
        if (arr[i * 3 + 1] < 0.3) arr[i * 3 + 1] = 20 + Math.random() * 6;
        if (arr[i * 3] > 100) arr[i * 3] = -100;
        if (arr[i * 3 + 2] > 84) arr[i * 3 + 2] = -116;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
