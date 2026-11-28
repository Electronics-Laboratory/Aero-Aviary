/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from "three";
import { AviaryStyle } from "../types";
import { ProceduralTextureSet } from "./textures";
import { getAviaryRoofHeightAtXZ, groundHeightAt, streamCenterXAtZ } from "./terrainMath";

export interface AviaryInteriorHandle {
  group: THREE.Group;
  updateLayout: (
    style: AviaryStyle,
    radius3D: number,
    heightScale3D: number
  ) => void;
  updateAnimation: (elapsedSec: number) => void;
  dispose: () => void;
}

interface HeroTreeRecord {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  naturalHeight: number;
}

export function buildAviaryInterior(
  textures: ProceduralTextureSet,
  isEngineering: boolean,
  style: AviaryStyle,
  radius3D: number,
  heightScale3D: number
): AviaryInteriorHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Interior Elevated Timber Canopy Boardwalk & Suspension Bridge
  const boardwalkGroup = buildInteriorBoardwalk(textures, isEngineering, disposables);
  group.add(boardwalkGroup);

  // 2. Interior Waterfall Bluff & Cascading Whitewater Ribbons
  const waterfallMeshes: THREE.Mesh[] = [];
  if (!isEngineering) {
    const wfGroup = buildWaterfallBluff(textures, waterfallMeshes, disposables);
    group.add(wfGroup);
  }

  // 3. Hero Composite Indigenous Canopy Trees (6–9 parts per tree)
  const treeConfigs = [
    { x: -6.2, z: -3.2, h: 10.5, r: 2.9, seed: 1 },
    { x: 5.8, z: 3.4, h: 11.5, r: 3.2, seed: 2 },
    { x: 7.4, z: -6.5, h: 8.8, r: 2.5, seed: 3 },
    { x: -4.8, z: 7.2, h: 8.2, r: 2.3, seed: 4 },
    { x: 0.8, z: -8.5, h: 9.6, r: 2.7, seed: 5 },
  ];

  const heroTrees: HeroTreeRecord[] = [];
  const trunkMat = new THREE.MeshStandardMaterial({
    color: isEngineering ? 0x334155 : 0x543c2c,
    roughness: 0.92,
    wireframe: isEngineering,
  });
  const crownMatMain = new THREE.MeshStandardMaterial({
    color: isEngineering ? 0x0d9488 : 0x1b5c34,
    roughness: 0.82,
    flatShading: true,
    transparent: isEngineering,
    opacity: isEngineering ? 0.25 : 0.96,
    wireframe: isEngineering,
  });
  const crownMatAccent = new THREE.MeshStandardMaterial({
    color: isEngineering ? 0x14b8a6 : 0x2b7340,
    roughness: 0.76,
    flatShading: true,
    transparent: isEngineering,
    opacity: isEngineering ? 0.22 : 0.95,
    wireframe: isEngineering,
  });
  disposables.push(trunkMat, crownMatMain, crownMatAccent);

  for (const tc of treeConfigs) {
    const treeGroup = buildCompositeCanopyTree(
      tc.h,
      tc.r,
      tc.seed,
      trunkMat,
      crownMatMain,
      crownMatAccent,
      isEngineering,
      disposables
    );
    group.add(treeGroup);
    heroTrees.push({
      group: treeGroup,
      baseX: tc.x,
      baseZ: tc.z,
      naturalHeight: tc.h + tc.r * 0.7,
    });
  }

  // 4. Timber Avian Perches & Viewing Deck Station
  const perchGroup = buildAvianPerches(textures, isEngineering, disposables);
  group.add(perchGroup);

  const updateLayout = (
    curStyle: AviaryStyle,
    curRadius: number,
    curHeightScale: number
  ) => {
    const radialFactor = Math.min(1.15, Math.max(0.62, curRadius / 20));
    boardwalkGroup.scale.set(radialFactor, 1, radialFactor);
    perchGroup.scale.set(radialFactor, 1, radialFactor);

    for (const ht of heroTrees) {
      const tx = ht.baseX * radialFactor;
      const tz = ht.baseZ * radialFactor;
      const ty = groundHeightAt(tx, tz);
      const roofY = getAviaryRoofHeightAtXZ(tx, tz, curStyle, curRadius, curHeightScale);
      const maxAllowedHeight = Math.max(2.6, roofY - ty - 1.4);
      const heightRatio = Math.min(1.05, maxAllowedHeight / ht.naturalHeight);
      const xzScale = Math.max(0.48, Math.min(1.05, radialFactor * Math.sqrt(heightRatio)));

      ht.group.position.set(tx, ty - 0.1, tz);
      ht.group.scale.set(xzScale, Math.max(0.35, heightRatio), xzScale);
    }
  };

  updateLayout(style, radius3D, heightScale3D);

  return {
    group,
    updateLayout,
    updateAnimation: (elapsedSec: number) => {
      waterfallMeshes.forEach((wf, idx) => {
        const mat = wf.material as THREE.MeshStandardMaterial;
        mat.opacity = 0.68 + 0.14 * Math.sin(elapsedSec * 6 + idx * 1.4);
      });
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

function buildCompositeCanopyTree(
  height: number,
  radius: number,
  seed: number,
  trunkMat: THREE.Material,
  crownMatMain: THREE.Material,
  crownMatAccent: THREE.Material,
  isEngineering: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const tree = new THREE.Group();

  // Part 1: Flared Buttress Root Collar
  const rootGeo = new THREE.CylinderGeometry(0.28, 0.62, 1.4, 7);
  disposables.push(rootGeo);
  const roots = new THREE.Mesh(rootGeo, trunkMat);
  roots.position.y = 0.7;
  roots.castShadow = !isEngineering;
  tree.add(roots);

  // Part 2: Primary Trunk
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, height * 0.72, 8);
  disposables.push(trunkGeo);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = height * 0.36;
  trunk.castShadow = !isEngineering;
  tree.add(trunk);

  // Part 3 & 4: Two Diverging Upper Boughs
  const limbGeo = new THREE.CylinderGeometry(0.09, 0.16, height * 0.34, 6);
  disposables.push(limbGeo);
  const limbA = new THREE.Mesh(limbGeo, trunkMat);
  limbA.position.set(-radius * 0.25, height * 0.76, radius * 0.12);
  limbA.rotation.z = 0.45;
  limbA.rotation.x = 0.2;
  limbA.castShadow = !isEngineering;
  tree.add(limbA);

  const limbB = new THREE.Mesh(limbGeo, trunkMat);
  limbB.position.set(radius * 0.28, height * 0.73, -radius * 0.14);
  limbB.rotation.z = -0.48;
  limbB.rotation.x = -0.18;
  limbB.castShadow = !isEngineering;
  tree.add(limbB);

  // Parts 5–9: Multi-Cluster Layered Foliage Crown
  const mainCrownGeo = new THREE.DodecahedronGeometry(radius * 0.85, 1);
  const subCrownGeo = new THREE.DodecahedronGeometry(radius * 0.64, 1);
  const topCrownGeo = new THREE.DodecahedronGeometry(radius * 0.56, 1);
  disposables.push(mainCrownGeo, subCrownGeo, topCrownGeo);

  const cMain = new THREE.Mesh(mainCrownGeo, crownMatMain);
  cMain.position.set(0, height * 0.86, 0);
  cMain.scale.set(1.15, 0.72, 1.1);
  cMain.castShadow = !isEngineering;
  cMain.receiveShadow = true;
  tree.add(cMain);

  const cLeft = new THREE.Mesh(subCrownGeo, crownMatAccent);
  cLeft.position.set(-radius * 0.52, height * 0.84, radius * 0.24);
  cLeft.scale.set(1.1, 0.7, 1.0);
  cLeft.castShadow = !isEngineering;
  tree.add(cLeft);

  const cRight = new THREE.Mesh(subCrownGeo, crownMatMain);
  cRight.position.set(radius * 0.55, height * 0.8, -radius * 0.22);
  cRight.scale.set(1.05, 0.68, 1.1);
  cRight.castShadow = !isEngineering;
  tree.add(cRight);

  const cTop = new THREE.Mesh(topCrownGeo, crownMatAccent);
  cTop.position.set(seed % 2 === 0 ? 0.2 : -0.2, height * 0.98, 0.1);
  cTop.scale.set(1.1, 0.65, 1.0);
  cTop.castShadow = !isEngineering;
  tree.add(cTop);

  tree.rotation.y = seed * 1.15;
  return tree;
}

function buildInteriorBoardwalk(
  textures: ProceduralTextureSet,
  isEngineering: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const boardwalk = new THREE.Group();

  const timberMat = new THREE.MeshStandardMaterial({
    color: isEngineering ? 0x334155 : 0x7c5333,
    map: isEngineering ? undefined : textures.woodPlank,
    roughness: 0.76,
    wireframe: isEngineering,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.85,
  });
  disposables.push(timberMat, cableMat);

  // Winding elevated boardwalk path inside the dome from south entrance (+Z) across stream to NW bluff
  const pathPoints = [
    new THREE.Vector3(1.2, 0.55, 16.5),
    new THREE.Vector3(3.4, 0.9, 10.5),
    new THREE.Vector3(1.8, 1.25, 4.2),
    new THREE.Vector3(-2.6, 1.35, -0.5),
    new THREE.Vector3(-6.2, 1.0, -5.5),
    new THREE.Vector3(-2.0, 0.85, -12.5),
  ];

  const curve = new THREE.CatmullRomCurve3(pathPoints);
  const deckSamples = 38;
  const plankGeo = new THREE.BoxGeometry(1.45, 0.1, 0.62);
  const pierGeo = new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6);
  const postGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.95, 6);
  disposables.push(plankGeo, pierGeo, postGeo);

  const leftRailPts: THREE.Vector3[] = [];
  const rightRailPts: THREE.Vector3[] = [];

  for (let i = 0; i <= deckSamples; i++) {
    const t = i / deckSamples;
    const pt = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const yaw = Math.atan2(tangent.x, tangent.z);

    const plank = new THREE.Mesh(plankGeo, timberMat);
    plank.position.copy(pt);
    plank.rotation.y = yaw;
    plank.castShadow = !isEngineering;
    plank.receiveShadow = true;
    boardwalk.add(plank);

    // Normal perpendicular vector in XZ plane for handrail posts
    const nx = Math.cos(yaw) * 0.68;
    const nz = -Math.sin(yaw) * 0.68;

    leftRailPts.push(new THREE.Vector3(pt.x - nx, pt.y + 0.88, pt.z - nz));
    rightRailPts.push(new THREE.Vector3(pt.x + nx, pt.y + 0.88, pt.z + nz));

    if (i % 4 === 0) {
      const groundY = groundHeightAt(pt.x, pt.z);
      const pierH = Math.max(0.4, pt.y - groundY + 0.3);
      const pier = new THREE.Mesh(pierGeo, timberMat);
      pier.scale.y = pierH / 2.2;
      pier.position.set(pt.x, groundY + pierH / 2 - 0.25, pt.z);
      boardwalk.add(pier);

      const postL = new THREE.Mesh(postGeo, timberMat);
      postL.position.set(pt.x - nx, pt.y + 0.48, pt.z - nz);
      boardwalk.add(postL);

      const postR = new THREE.Mesh(postGeo, timberMat);
      postR.position.set(pt.x + nx, pt.y + 0.48, pt.z + nz);
      boardwalk.add(postR);
    }
  }

  // Stainless steel safety handrail cables
  for (const pts of [leftRailPts, rightRailPts]) {
    const railCurve = new THREE.CatmullRomCurve3(pts);
    const railGeo = new THREE.TubeGeometry(railCurve, 40, 0.025, 5, false);
    disposables.push(railGeo);
    const railMesh = new THREE.Mesh(railGeo, cableMat);
    boardwalk.add(railMesh);
  }

  return boardwalk;
}

function buildWaterfallBluff(
  textures: ProceduralTextureSet,
  waterfallMeshes: THREE.Mesh[],
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const wfGroup = new THREE.Group();

  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0x5c5950,
    map: textures.stoneMasonry,
    roughness: 0.92,
    flatShading: true,
  });
  const cascadeMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.2,
    roughness: 0.18,
    transparent: true,
    opacity: 0.74,
  });
  disposables.push(cliffMat, cascadeMat);

  // Stacked cliff ledge boulders at the stream head inside the dome
  const ledgeGeo = new THREE.DodecahedronGeometry(2.1, 0);
  disposables.push(ledgeGeo);
  const rocks = [
    { x: -6.2, z: -11.5, sx: 1.5, sy: 1.1, sz: 1.3 },
    { x: -3.8, z: -12.4, sx: 1.3, sy: 0.9, sz: 1.2 },
    { x: -7.5, z: -9.5, sx: 1.1, sy: 0.8, sz: 1.1 },
  ];
  for (const r of rocks) {
    const m = new THREE.Mesh(ledgeGeo, cliffMat);
    const gy = groundHeightAt(r.x, r.z);
    m.position.set(r.x, gy + r.sy * 0.4, r.z);
    m.scale.set(r.sx, r.sy, r.sz);
    m.castShadow = true;
    m.receiveShadow = true;
    wfGroup.add(m);
  }

  // Flowing whitewater cascade ribbons spilling into the interior creek
  const streamX = streamCenterXAtZ(-9.5);
  const ribbonGeo = new THREE.CylinderGeometry(0.45, 0.85, 3.6, 8, 1, true);
  disposables.push(ribbonGeo);

  for (let i = 0; i < 2; i++) {
    const ribbon = new THREE.Mesh(ribbonGeo, cascadeMat);
    ribbon.position.set(streamX - 0.6 + i * 0.9, 1.35, -10.2 + i * 0.35);
    ribbon.rotation.x = 0.48;
    ribbon.rotation.z = -0.15;
    wfGroup.add(ribbon);
    waterfallMeshes.push(ribbon);
  }

  return wfGroup;
}

function buildAvianPerches(
  textures: ProceduralTextureSet,
  isEngineering: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const perches = new THREE.Group();
  if (isEngineering) return perches;

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b4a30,
    map: textures.woodPlank,
    roughness: 0.85,
  });
  const postGeo = new THREE.CylinderGeometry(0.08, 0.11, 3.2, 6);
  const barGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6);
  barGeo.rotateZ(Math.PI / 2);
  disposables.push(woodMat, postGeo, barGeo);

  const spots = [
    { x: 4.5, z: -2.2 },
    { x: -1.5, z: 5.5 },
    { x: 8.5, z: 1.8 },
  ];
  for (const s of spots) {
    const gy = groundHeightAt(s.x, s.z);
    const perch = new THREE.Group();
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.y = 1.6;
    post.castShadow = true;
    perch.add(post);

    const bar = new THREE.Mesh(barGeo, woodMat);
    bar.position.y = 3.1;
    bar.castShadow = true;
    perch.add(bar);

    perch.position.set(s.x, gy, s.z);
    perches.add(perch);
  }

  return perches;
}
