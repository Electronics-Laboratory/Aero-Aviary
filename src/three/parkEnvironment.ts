/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from "three";
import { ProceduralTextureSet } from "./textures";
import {
  distToStream,
  groundHeightAt,
  parkPathXAtZ,
  streamCenterXAtZ,
} from "./terrainMath";

export interface ParkEnvironmentHandle {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  entrancePavilion: THREE.Group;
  updateForDomeRadius: (radius3D: number) => void;
  updateWater: (elapsedSec: number) => void;
  dispose: () => void;
}

// Deterministic pseudo-random helper so park trees/rocks stay consistent across rebuilds
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildParkEnvironment(
  textures: ProceduralTextureSet,
  isEngineering: boolean,
  initialDomeRadius: number
): ParkEnvironmentHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const rand = seededRandom(4219);

  // 1. Continuous 240x240 Blended Valley Terrain
  const terrainSize = 240;
  const terrainSegs = 128;
  const terrainGeom = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeom.rotateX(-Math.PI / 2);

  const posAttr = terrainGeom.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    const r = Math.sqrt(x * x + z * z);
    const sDist = distToStream(x, z);
    const pDist = z > 16 && z < 65 ? Math.abs(x - parkPathXAtZ(z)) : 99;

    if (isEngineering) {
      // Subtle dark slate topographic tint in CAD mode
      const contour = Math.abs((y * 1.4) % 1) < 0.08 ? 0.14 : 0.06;
      cTmp.setRGB(0.05 + contour * 0.3, 0.09 + contour * 0.7, 0.16 + contour);
    } else if (sDist < 2.6) {
      // Sandy / wet river pebble bed
      cTmp.setHex(0x4b463b);
    } else if (sDist < 4.5) {
      // Mossy riverbank
      cTmp.setHex(0x2f4d2d);
    } else if (pDist < 1.55) {
      // Warm compacted sandstone gravel park walkway
      cTmp.setHex(0x8e7d63);
    } else if (r < 21) {
      // Lush damp sanctuary forest floor inside dome
      cTmp.setHex(0x2c4b2a).lerp(new THREE.Color(0x3a5a32), Math.min(1, y * 0.25 + 0.3));
    } else if (r < 42) {
      // Sunlit botanical park lawn
      cTmp.setHex(0x486e39).lerp(new THREE.Color(0x5c7f41), 0.35 + 0.3 * Math.sin(x * 0.12));
    } else {
      // Outer coastal woodland hills
      cTmp.setHex(0x2d4a2a).lerp(new THREE.Color(0x3f5d38), Math.min(1, y / 14));
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  terrainGeom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  terrainGeom.computeVertexNormals();
  disposables.push(terrainGeom);

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: isEngineering ? undefined : textures.terrainGrass,
    roughness: isEngineering ? 0.85 : 0.94,
    metalness: isEngineering ? 0.15 : 0.02,
  });
  disposables.push(terrainMat);

  const terrainMesh = new THREE.Mesh(terrainGeom, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Engineering survey grid overlay sitting cleanly above terrain
  if (isEngineering) {
    const gridHelper = new THREE.GridHelper(120, 60, 0x10b981, 0x132744);
    gridHelper.position.y = 0.06;
    const gridMats = Array.isArray(gridHelper.material)
      ? gridHelper.material
      : [gridHelper.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.32;
      disposables.push(m);
    });
    disposables.push(gridHelper.geometry);
    group.add(gridHelper);
  }

  // 2. Winding Creek & Sanctuary Park Lagoon Water Ribbon
  const waterGeom = new THREE.PlaneGeometry(18, 130, 18, 84);
  waterGeom.rotateX(-Math.PI / 2);
  const wPos = waterGeom.attributes.position;
  for (let i = 0; i < wPos.count; i++) {
    const localX = wPos.getX(i);
    const z = wPos.getZ(i);
    const centerX = streamCenterXAtZ(z);
    wPos.setX(i, centerX + localX);
    wPos.setY(i, -0.32);
  }
  waterGeom.computeVertexNormals();
  disposables.push(waterGeom);

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: isEngineering ? 0x0c4a6e : 0x1c6569,
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    transparent: true,
    opacity: isEngineering ? 0.55 : 0.84,
  });
  disposables.push(waterMat);

  const waterMesh = new THREE.Mesh(waterGeom, waterMat);
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // 3. Timber & Stone Entrance Airlock Pavilion (Docked to Aviary Perimeter at +Z)
  const entrancePavilion = buildEntrancePavilion(textures, isEngineering, disposables);
  const placePavilion = (r3D: number) => {
    const px = parkPathXAtZ(r3D + 0.5);
    const pz = r3D + 0.4;
    const py = groundHeightAt(px, pz);
    entrancePavilion.position.set(px, py, pz);
    // Align slightly toward incoming walkway
    const nextX = parkPathXAtZ(pz + 4);
    entrancePavilion.rotation.y = Math.atan2(nextX - px, 4);
  };
  placePavilion(initialDomeRadius);
  group.add(entrancePavilion);

  // 4. Exterior Park Arch Timber Footbridge crossing the stream at z = 34
  if (!isEngineering) {
    const bridgeGroup = buildParkFootbridge(textures, disposables);
    const bx = streamCenterXAtZ(34);
    const bz = 34;
    bridgeGroup.position.set(bx, groundHeightAt(bx, bz) + 0.35, bz);
    group.add(bridgeGroup);
  }

  // 5. Park Pathway Bollard Lights & Benches along the approaching trail
  const parkPropsGroup = buildParkWalkwayProps(textures, isEngineering, disposables);
  group.add(parkPropsGroup);

  // 6. Surrounding Park Forest Groves (InstancedMesh composite trees outside the dome)
  const forestGroup = buildSurroundingParkForest(rand, isEngineering, disposables);
  group.add(forestGroup);

  // 7. Instanced Coastal Granite & Mossy Stream Boulders
  const bouldersGroup = buildInstancedBoulders(rand, isEngineering, disposables);
  group.add(bouldersGroup);

  return {
    group,
    waterMesh,
    entrancePavilion,
    updateForDomeRadius: (radius3D: number) => {
      placePavilion(radius3D);
    },
    updateWater: (elapsedSec: number) => {
      // Subtle gentle water shimmer without vertex allocations
      waterMat.roughness = 0.1 + 0.04 * Math.sin(elapsedSec * 1.8);
      waterMesh.position.y = Math.sin(elapsedSec * 1.1) * 0.02;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

function buildEntrancePavilion(
  textures: ProceduralTextureSet,
  isEngineering: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const pavilion = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: isEngineering ? 0x334155 : 0x7c7568,
    map: isEngineering ? undefined : textures.stoneMasonry,
    roughness: 0.88,
    metalness: 0.05,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    color: isEngineering ? 0x1e293b : 0x784f2f,
    map: isEngineering ? undefined : textures.woodPlank,
    roughness: 0.72,
    metalness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: isEngineering ? 0x38bdf8 : 0xcbe7ea,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.38,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.88,
  });
  disposables.push(stoneMat, timberMat, glassMat, steelMat);

  // Part 1: Stone Entry Deck Plinth (bottom-center grounded)
  const deckGeo = new THREE.BoxGeometry(6.2, 0.36, 4.4);
  disposables.push(deckGeo);
  const deck = new THREE.Mesh(deckGeo, stoneMat);
  deck.position.set(0, 0.18, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  pavilion.add(deck);

  // Part 2: Timber Boarding Floor
  const floorGeo = new THREE.BoxGeometry(5.6, 0.08, 3.8);
  disposables.push(floorGeo);
  const floor = new THREE.Mesh(floorGeo, timberMat);
  floor.position.set(0, 0.4, 0);
  floor.receiveShadow = true;
  pavilion.add(floor);

  // Part 3: 4 Timber & Stone Corner Columns
  const colPostGeo = new THREE.BoxGeometry(0.32, 2.7, 0.32);
  const colPlinthGeo = new THREE.BoxGeometry(0.48, 0.55, 0.48);
  disposables.push(colPostGeo, colPlinthGeo);

  const offsets = [
    [-2.4, -1.5],
    [2.4, -1.5],
    [-2.4, 1.5],
    [2.4, 1.5],
  ];
  for (const [ox, oz] of offsets) {
    const plinth = new THREE.Mesh(colPlinthGeo, stoneMat);
    plinth.position.set(ox, 0.62, oz);
    plinth.castShadow = true;
    pavilion.add(plinth);

    const post = new THREE.Mesh(colPostGeo, timberMat);
    post.position.set(ox, 1.9, oz);
    post.castShadow = true;
    pavilion.add(post);
  }

  // Part 4: Pitched Pergola Roof Beams
  const roofLeftGeo = new THREE.BoxGeometry(3.4, 0.16, 4.4);
  disposables.push(roofLeftGeo);
  const roofL = new THREE.Mesh(roofLeftGeo, timberMat);
  roofL.position.set(-1.45, 3.55, 0);
  roofL.rotation.z = 0.24;
  roofL.castShadow = true;
  pavilion.add(roofL);

  const roofR = new THREE.Mesh(roofLeftGeo, timberMat);
  roofR.position.set(1.45, 3.55, 0);
  roofR.rotation.z = -0.24;
  roofR.castShadow = true;
  pavilion.add(roofR);

  // Part 5: Glass Airlock Vestibule Side & Double-Door Panels (prevents birds escaping!)
  const glassWallGeo = new THREE.BoxGeometry(0.08, 2.4, 2.8);
  const glassDoorGeo = new THREE.BoxGeometry(1.9, 2.35, 0.08);
  disposables.push(glassWallGeo, glassDoorGeo);

  const leftWall = new THREE.Mesh(glassWallGeo, glassMat);
  leftWall.position.set(-2.2, 1.6, 0);
  pavilion.add(leftWall);

  const rightWall = new THREE.Mesh(glassWallGeo, glassMat);
  rightWall.position.set(2.2, 1.6, 0);
  pavilion.add(rightWall);

  const outerDoor = new THREE.Mesh(glassDoorGeo, glassMat);
  outerDoor.position.set(0, 1.6, 1.45);
  pavilion.add(outerDoor);

  const innerDoor = new THREE.Mesh(glassDoorGeo, glassMat);
  innerDoor.position.set(0, 1.6, -1.45);
  pavilion.add(innerDoor);

  // Part 6: Stainless Steel Portal Fascia Arch Sign
  const signGeo = new THREE.BoxGeometry(3.8, 0.48, 0.14);
  disposables.push(signGeo);
  const sign = new THREE.Mesh(signGeo, steelMat);
  sign.position.set(0, 3.1, 1.68);
  pavilion.add(sign);

  return pavilion;
}

function buildParkFootbridge(
  textures: ProceduralTextureSet,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const bridge = new THREE.Group();
  const timberMat = new THREE.MeshStandardMaterial({
    color: 0x7c5534,
    map: textures.woodPlank,
    roughness: 0.74,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.32,
    metalness: 0.85,
  });
  disposables.push(timberMat, steelMat);

  // Arched deck planks across the creek
  const plankGeo = new THREE.BoxGeometry(0.65, 0.14, 2.4);
  disposables.push(plankGeo);
  const steps = 14;
  const span = 10.5;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1) - 0.5;
    const x = t * span;
    const archY = Math.cos(t * Math.PI) * 1.15;
    const plank = new THREE.Mesh(plankGeo, timberMat);
    plank.position.set(x, archY, 0);
    plank.rotation.z = -Math.sin(t * Math.PI) * 0.25;
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);
  }

  // Timber handrail stanchions
  const postGeo = new THREE.CylinderGeometry(0.06, 0.07, 1.1, 6);
  disposables.push(postGeo);
  for (let i = 0; i < 5; i++) {
    const t = i / 4 - 0.5;
    const x = t * (span - 0.8);
    const archY = Math.cos(t * Math.PI) * 1.15;
    for (const zSide of [-1.1, 1.1]) {
      const post = new THREE.Mesh(postGeo, timberMat);
      post.position.set(x, archY + 0.55, zSide);
      post.castShadow = true;
      bridge.add(post);
    }
  }

  // Curved steel tension handrails
  for (const zSide of [-1.1, 1.1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12 - 0.5;
      pts.push(new THREE.Vector3(t * span, Math.cos(t * Math.PI) * 1.15 + 1.05, zSide));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const railGeo = new THREE.TubeGeometry(curve, 16, 0.04, 6, false);
    disposables.push(railGeo);
    const rail = new THREE.Mesh(railGeo, steelMat);
    bridge.add(rail);
  }

  return bridge;
}

function buildParkWalkwayProps(
  textures: ProceduralTextureSet,
  isEngineering: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const props = new THREE.Group();
  if (isEngineering) return props;

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x744f32,
    map: textures.woodPlank,
    roughness: 0.78,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2a313a,
    roughness: 0.45,
    metalness: 0.75,
  });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  disposables.push(woodMat, ironMat, lampGlowMat);

  // Bollard path lanterns lining the entrance park walkway
  const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.95, 8);
  const capGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.18, 8);
  disposables.push(postGeo, capGeo);

  for (let z = 25; z <= 58; z += 7.5) {
    const pathX = parkPathXAtZ(z);
    const side = z % 2 === 0 ? 1.85 : -1.85;
    const lx = pathX + side;
    const ly = groundHeightAt(lx, z);

    const bollard = new THREE.Group();
    const post = new THREE.Mesh(postGeo, ironMat);
    post.position.y = 0.47;
    post.castShadow = true;
    bollard.add(post);

    const lantern = new THREE.Mesh(capGeo, lampGlowMat);
    lantern.position.y = 0.98;
    bollard.add(lantern);

    bollard.position.set(lx, ly, z);
    props.add(bollard);
  }

  // Park timber benches overlooking the lagoon & aviary dome
  const seatGeo = new THREE.BoxGeometry(1.8, 0.1, 0.55);
  const legGeo = new THREE.BoxGeometry(0.12, 0.45, 0.48);
  disposables.push(seatGeo, legGeo);

  const benchSpots = [
    { x: parkPathXAtZ(31) + 2.6, z: 31, rot: -0.9 },
    { x: parkPathXAtZ(44) - 2.6, z: 44, rot: 0.8 },
  ];

  for (const b of benchSpots) {
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(seatGeo, woodMat);
    seat.position.y = 0.46;
    seat.castShadow = true;
    bench.add(seat);

    const back = new THREE.Mesh(seatGeo, woodMat);
    back.position.set(0, 0.82, -0.22);
    back.rotation.x = 0.2;
    back.castShadow = true;
    bench.add(back);

    const legL = new THREE.Mesh(legGeo, ironMat);
    legL.position.set(-0.72, 0.22, 0);
    bench.add(legL);

    const legR = new THREE.Mesh(legGeo, ironMat);
    legR.position.set(0.72, 0.22, 0);
    bench.add(legR);

    bench.position.set(b.x, groundHeightAt(b.x, b.z), b.z);
    bench.rotation.y = b.rot;
    props.add(bench);
  }

  return props;
}

function buildSurroundingParkForest(
  rand: () => number,
  isEngineering: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const forest = new THREE.Group();
  const treeCount = 135;

  // Trunk & 2 foliage tiers rendered via InstancedMesh for crisp 60fps performance
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 4.2, 7);
  trunkGeo.translate(0, 2.1, 0);
  const lowerCrownGeo = new THREE.DodecahedronGeometry(2.1, 1);
  lowerCrownGeo.translate(0, 4.7, 0);
  const upperCrownGeo = new THREE.DodecahedronGeometry(1.5, 1);
  upperCrownGeo.translate(0.25, 6.2, -0.15);
  disposables.push(trunkGeo, lowerCrownGeo, upperCrownGeo);

  const trunkMat = new THREE.MeshStandardMaterial({
    color: isEngineering ? 0x334155 : 0x563f2e,
    roughness: 0.92,
  });
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    flatShading: true,
    transparent: isEngineering,
    opacity: isEngineering ? 0.35 : 1.0,
    wireframe: isEngineering,
  });
  disposables.push(trunkMat, crownMat);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const lowerCrowns = new THREE.InstancedMesh(lowerCrownGeo, crownMat, treeCount);
  const upperCrowns = new THREE.InstancedMesh(upperCrownGeo, crownMat, treeCount);
  trunks.castShadow = !isEngineering;
  lowerCrowns.castShadow = !isEngineering;
  lowerCrowns.receiveShadow = true;
  upperCrowns.castShadow = !isEngineering;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const foliagePalette = isEngineering
    ? [0x0f766e, 0x115e59, 0x1e3a8a]
    : [0x1c4f2d, 0x266235, 0x326e37, 0x224a34, 0x3c763a];

  let placed = 0;
  let attempts = 0;
  while (placed < treeCount && attempts < 1200) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const dist = 28 + rand() * 68;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;

    // Keep clear of stream channel and entrance walkway corridor
    if (distToStream(tx, tz) < 5.2) continue;
    if (tz > 18 && tz < 70 && Math.abs(tx - parkPathXAtZ(tz)) < 4.5) continue;

    const ty = groundHeightAt(tx, tz);
    const scale = 0.78 + rand() * 0.65;
    dummy.position.set(tx, ty - 0.15, tz);
    dummy.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
    dummy.scale.set(scale, scale * (0.9 + rand() * 0.35), scale);
    dummy.updateMatrix();

    trunks.setMatrixAt(placed, dummy.matrix);
    lowerCrowns.setMatrixAt(placed, dummy.matrix);
    upperCrowns.setMatrixAt(placed, dummy.matrix);

    tint.setHex(foliagePalette[Math.floor(rand() * foliagePalette.length)]);
    tint.offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.06);
    lowerCrowns.setColorAt(placed, tint);
    tint.offsetHSL(0, 0, 0.05);
    upperCrowns.setColorAt(placed, tint);

    placed++;
  }

  trunks.count = placed;
  lowerCrowns.count = placed;
  upperCrowns.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  lowerCrowns.instanceMatrix.needsUpdate = true;
  upperCrowns.instanceMatrix.needsUpdate = true;
  if (lowerCrowns.instanceColor) lowerCrowns.instanceColor.needsUpdate = true;
  if (upperCrowns.instanceColor) upperCrowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  lowerCrowns.computeBoundingSphere();
  upperCrowns.computeBoundingSphere();

  forest.add(trunks, lowerCrowns, upperCrowns);
  return forest;
}

function buildInstancedBoulders(
  rand: () => number,
  isEngineering: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const boulderGroup = new THREE.Group();
  const count = 80;
  const rockGeo = new THREE.DodecahedronGeometry(0.95, 0);
  disposables.push(rockGeo);

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.06,
    flatShading: true,
    wireframe: isEngineering,
  });
  disposables.push(rockMat);

  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, count);
  rocks.castShadow = !isEngineering;
  rocks.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  let placed = 0;
  for (let i = 0; i < count; i++) {
    // Half along the gorge stream banks, half scattered on hills & waterfall bluff
    let rx: number;
    let rz: number;
    if (i < 46) {
      rz = -26 + rand() * 76;
      const side = rand() > 0.5 ? 1 : -1;
      rx = streamCenterXAtZ(rz) + side * (2.4 + rand() * 2.2);
    } else {
      const ang = rand() * Math.PI * 2;
      const dist = 24 + rand() * 44;
      rx = Math.cos(ang) * dist;
      rz = Math.sin(ang) * dist;
    }

    const ry = groundHeightAt(rx, rz);
    const sx = 0.55 + rand() * 1.1;
    const sy = 0.4 + rand() * 0.7;
    const sz = 0.55 + rand() * 1.05;

    dummy.position.set(rx, ry + sy * 0.25, rz);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(placed, dummy.matrix);

    tint.setHex(isEngineering ? 0x475569 : rand() > 0.35 ? 0x6b675e : 0x51594d);
    rocks.setColorAt(placed, tint);
    placed++;
  }

  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere();

  boulderGroup.add(rocks);
  return boulderGroup;
}
