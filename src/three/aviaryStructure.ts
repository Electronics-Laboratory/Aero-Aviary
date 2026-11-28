/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from "three";
import { SimulationParameters } from "../types";
import { ProceduralTextureSet } from "./textures";
import {
  getAviaryRoofHeightAtXZ,
  getDomeHeightScale3D,
  getDomeRadius3D,
  groundHeightAt,
} from "./terrainMath";

export interface AviaryStructureHandle {
  group: THREE.Group;
  updateStructure: (params: SimulationParameters, isEngineering: boolean) => void;
  dispose: () => void;
}

export function buildAviaryStructure(
  textures: ProceduralTextureSet,
  initialParams: SimulationParameters,
  isEngineering: boolean
): AviaryStructureHandle {
  const group = new THREE.Group();
  let currentChildGroup: THREE.Group | null = null;
  let currentDisposables: Array<{ dispose: () => void }> = [];

  const clearCurrent = () => {
    if (currentChildGroup) {
      group.remove(currentChildGroup);
      currentChildGroup = null;
    }
    currentDisposables.forEach((d) => d.dispose());
    currentDisposables = [];
  };

  const rebuild = (params: SimulationParameters, engMode: boolean) => {
    clearCurrent();

    const subGroup = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];

    const radius3D = getDomeRadius3D(params.areaSqFt);
    const heightScale3D = getDomeHeightScale3D(params.peakHeightFt);

    // 1. Create custom dome geometry grounded neatly into terrain perimeter
    const radialSegs = 44;
    const heightSegs = 22;
    const domeGeom = new THREE.SphereGeometry(
      radius3D,
      radialSegs,
      heightSegs,
      0,
      Math.PI * 2,
      0,
      Math.PI / 2
    );

    const pos = domeGeom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const rCurr = Math.sqrt(x * x + z * z);
      const roofY = getAviaryRoofHeightAtXZ(x, z, params.style, radius3D, heightScale3D);
      const groundY = groundHeightAt(x, z);
      // Blend outer skirt cleanly down into the perimeter stone anchor curb
      const edgeT = Math.min(1, rCurr / radius3D);
      const finalY = edgeT > 0.96 ? THREE.MathUtils.lerp(roofY, groundY + 0.15, (edgeT - 0.96) / 0.04) : Math.max(groundY + 0.2, roofY);
      pos.setY(i, finalY);
    }
    domeGeom.computeVertexNormals();
    disposables.push(domeGeom);

    // Update woven mesh texture repeat from aperture & radius
    const meshRepeatU = Math.round((radius3D * 2.2) * (50 / Math.max(20, params.meshApertureMm)));
    const meshRepeatV = Math.round((heightScale3D * 1.15) * (50 / Math.max(20, params.meshApertureMm)));
    textures.wovenMeshAlpha.repeat.set(
      Math.max(16, Math.min(80, meshRepeatU)),
      Math.max(8, Math.min(40, meshRepeatV))
    );

    // Material finish parameters
    let meshColor = 0xcbd5e1;
    let baseOpacity = 0.42;
    let metalness = 0.88;
    let roughness = 0.25;

    if (params.materialId === "carbon-silk") {
      meshColor = 0x7dd3fc;
      baseOpacity = 0.2;
      metalness = 0.4;
      roughness = 0.3;
    } else if (params.materialId === "synthetic") {
      meshColor = 0x1e293b;
      baseOpacity = 0.52;
      metalness = 0.08;
      roughness = 0.72;
    } else if (params.materialId === "steel-ring") {
      meshColor = 0x94a3b8;
      baseOpacity = 0.62;
      metalness = 0.92;
      roughness = 0.32;
    }

    const ropeOpacityBoost = (params.ropeDiameterMm - 1.0) * 0.12;
    const domeMat = new THREE.MeshStandardMaterial({
      color: engMode ? 0x1e293b : meshColor,
      alphaMap: engMode ? undefined : textures.wovenMeshAlpha,
      transparent: true,
      opacity: engMode ? 0.18 : Math.min(0.85, baseOpacity + ropeOpacityBoost),
      roughness,
      metalness,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    disposables.push(domeMat);

    const domeMesh = new THREE.Mesh(domeGeom, domeMat);
    domeMesh.renderOrder = 2;
    subGroup.add(domeMesh);

    // 2. Stress Wireframe / Architectural Cable Lattice
    const loadRatio = params.windSpeedMph / 120 + params.snowLoadKpa / 3.0;
    const stressHex =
      loadRatio > 0.75 ? 0xef4444 : loadRatio > 0.45 ? 0xf59e0b : 0x10b981;

    const wireGeom = new THREE.WireframeGeometry(domeGeom);
    const wireMat = new THREE.LineBasicMaterial({
      color: engMode ? stressHex : 0xdbeafe,
      transparent: true,
      opacity: engMode ? 0.72 : 0.14,
    });
    disposables.push(wireGeom, wireMat);
    const wireSegments = new THREE.LineSegments(wireGeom, wireMat);
    wireSegments.renderOrder = 3;
    subGroup.add(wireSegments);

    // 3. Snow Load Layer (when snowLoadKpa > 0.05)
    if (params.snowLoadKpa > 0.05) {
      const snowGeom = domeGeom.clone();
      const sPos = snowGeom.attributes.position;
      for (let i = 0; i < sPos.count; i++) {
        sPos.setY(i, sPos.getY(i) + 0.08);
      }
      disposables.push(snowGeom);
      const snowMat = new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.95,
        metalness: 0.0,
        transparent: true,
        opacity: Math.min(0.75, (params.snowLoadKpa / 5.0) * 0.78),
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      disposables.push(snowMat);
      const snowMesh = new THREE.Mesh(snowGeom, snowMat);
      snowMesh.renderOrder = 4;
      subGroup.add(snowMesh);
    }

    // 4. Perimeter Stone Curb Ring anchoring the aviary mesh into the park terrain
    const curbStoneMat = new THREE.MeshStandardMaterial({
      color: engMode ? 0x334155 : 0x716c62,
      map: engMode ? undefined : textures.stoneMasonry,
      roughness: 0.88,
    });
    disposables.push(curbStoneMat);
    const curbSegs = 48;
    const curbBlockGeo = new THREE.BoxGeometry((Math.PI * 2 * radius3D) / curbSegs + 0.25, 0.55, 0.7);
    disposables.push(curbBlockGeo);
    for (let i = 0; i < curbSegs; i++) {
      const theta = (i / curbSegs) * Math.PI * 2;
      // Leave portal gap at the south entrance pavilion (theta around Math.PI / 2)
      const angleDiff = Math.abs(Math.atan2(Math.sin(theta - Math.PI / 2), Math.cos(theta - Math.PI / 2)));
      if (angleDiff < 0.16) continue;

      const cx = radius3D * Math.cos(theta);
      const cz = radius3D * Math.sin(theta);
      const cy = groundHeightAt(cx, cz);

      const block = new THREE.Mesh(curbBlockGeo, curbStoneMat);
      block.position.set(cx, cy + 0.15, cz);
      block.rotation.y = -theta + Math.PI / 2;
      block.receiveShadow = true;
      block.castShadow = !engMode;
      subGroup.add(block);
    }

    // 5. External Guyed Compression Pylons (Carl Stahl Zoo Aviary Architecture)
    const mastRadius = radius3D * 0.93;
    const anchorRadius = radius3D + 5.6;

    const concreteMat = new THREE.MeshStandardMaterial({
      color: engMode ? 0x1e293b : 0x7c7b74,
      map: engMode ? undefined : textures.stoneMasonry,
      roughness: 0.9,
    });
    const pylonSteelMat = new THREE.MeshStandardMaterial({
      color: engMode ? stressHex : 0xd1d5db,
      emissive: engMode ? stressHex : 0x000000,
      emissiveIntensity: engMode ? 0.25 : 0,
      roughness: 0.28,
      metalness: 0.88,
    });
    const capSteelMat = new THREE.MeshStandardMaterial({
      color: engMode ? 0xffffff : 0x334155,
      roughness: 0.25,
      metalness: 0.92,
    });
    const guyCableMat = new THREE.MeshStandardMaterial({
      color: engMode ? 0x38bdf8 : 0x94a3b8,
      roughness: 0.3,
      metalness: 0.85,
    });
    disposables.push(concreteMat, pylonSteelMat, capSteelMat, guyCableMat);

    const pierGeo = new THREE.CylinderGeometry(0.42, 0.58, 1.1, 8);
    const collarGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.35, 8);
    const saddleGeo = new THREE.SphereGeometry(0.34, 10, 10);
    const deadmanGeo = new THREE.BoxGeometry(0.95, 0.65, 0.95);
    disposables.push(pierGeo, collarGeo, saddleGeo, deadmanGeo);

    for (let i = 0; i < params.mastCount; i++) {
      const theta = (i / params.mastCount) * Math.PI * 2;
      const mx = mastRadius * Math.cos(theta);
      const mz = mastRadius * Math.sin(theta);
      const groundY = groundHeightAt(mx, mz);

      // Pylon top reaches or rises slightly above the perimeter membrane edge
      const roofAtMast = getAviaryRoofHeightAtXZ(
        mx,
        mz,
        params.style,
        radius3D,
        heightScale3D
      );
      const topY =
        params.style === "valley-pylon"
          ? Math.max(groundY + 5, roofAtMast + 2.2)
          : Math.max(groundY + 3.5, roofAtMast + 0.9);
      const mastHeight = Math.max(2.5, topY - groundY);

      // Concrete pier base
      const pier = new THREE.Mesh(pierGeo, concreteMat);
      pier.position.set(mx, groundY + 0.3, mz);
      pier.castShadow = !engMode;
      pier.receiveShadow = true;
      subGroup.add(pier);

      // Tapered steel pylon shaft (slightly leaning outward for authentic tension mast look)
      const mastGeo = new THREE.CylinderGeometry(0.14, 0.24, mastHeight, 10);
      disposables.push(mastGeo);
      const mastMesh = new THREE.Mesh(mastGeo, pylonSteelMat);
      const leanOut = 0.65;
      const topX = (mastRadius + leanOut) * Math.cos(theta);
      const topZ = (mastRadius + leanOut) * Math.sin(theta);

      const startV = new THREE.Vector3(mx, groundY + 0.6, mz);
      const endV = new THREE.Vector3(topX, topY, topZ);
      const midV = startV.clone().add(endV).multiplyScalar(0.5);
      mastMesh.position.copy(midV);
      mastMesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        endV.clone().sub(startV).normalize()
      );
      mastMesh.castShadow = !engMode;
      subGroup.add(mastMesh);

      // Mid-shaft tension collar
      const collar = new THREE.Mesh(collarGeo, capSteelMat);
      collar.position.copy(startV.clone().lerp(endV, 0.55));
      collar.quaternion.copy(mastMesh.quaternion);
      subGroup.add(collar);

      // Top clevis saddle ball
      const saddle = new THREE.Mesh(saddleGeo, capSteelMat);
      saddle.position.copy(endV);
      subGroup.add(saddle);

      // Primary ridge cable connecting pylon top toward dome apex / suspension ring
      const apexPt = new THREE.Vector3(
        mx * 0.25,
        getAviaryRoofHeightAtXZ(mx * 0.25, mz * 0.25, params.style, radius3D, heightScale3D),
        mz * 0.25
      );
      const midSpanPt = endV.clone().lerp(apexPt, 0.5);
      midSpanPt.y = Math.max(
        midSpanPt.y,
        getAviaryRoofHeightAtXZ(midSpanPt.x, midSpanPt.z, params.style, radius3D, heightScale3D) + 0.12
      );
      const ridgeCurve = new THREE.QuadraticBezierCurve3(endV, midSpanPt, apexPt);
      const ridgeGeo = new THREE.TubeGeometry(ridgeCurve, 14, 0.045, 5, false);
      disposables.push(ridgeGeo);
      const ridgeCable = new THREE.Mesh(ridgeGeo, guyCableMat);
      subGroup.add(ridgeCable);

      // External Guy-Cable anchored into concrete deadman block in the surrounding park
      const ax = anchorRadius * Math.cos(theta);
      const az = anchorRadius * Math.sin(theta);
      const ay = groundHeightAt(ax, az);

      const deadman = new THREE.Mesh(deadmanGeo, concreteMat);
      deadman.position.set(ax, ay + 0.15, az);
      deadman.rotation.y = -theta;
      deadman.castShadow = !engMode;
      deadman.receiveShadow = true;
      subGroup.add(deadman);

      const anchorPt = new THREE.Vector3(ax, ay + 0.42, az);
      const guyVec = anchorPt.clone().sub(endV);
      const guyLen = guyVec.length();
      const guyGeo = new THREE.CylinderGeometry(0.035, 0.035, guyLen, 5);
      disposables.push(guyGeo);
      const guyMesh = new THREE.Mesh(guyGeo, guyCableMat);
      guyMesh.position.copy(endV.clone().add(anchorPt).multiplyScalar(0.5));
      guyMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), guyVec.normalize());
      subGroup.add(guyMesh);

      // Engineering Force Vector Arrows at pylon crowns
      if (engMode) {
        const windForceX = (params.windSpeedMph / 120) * 2.8;
        const snowForceY = -(1.2 + params.snowLoadKpa * 0.7);
        const dir = new THREE.Vector3(windForceX, snowForceY, 0).normalize();
        const len = 1.6 + loadRatio * 2.4;
        const arrow = new THREE.ArrowHelper(dir, endV, len, stressHex, 0.55, 0.35);
        subGroup.add(arrow);
      }
    }

    currentChildGroup = subGroup;
    currentDisposables = disposables;
    group.add(subGroup);
  };

  rebuild(initialParams, isEngineering);

  return {
    group,
    updateStructure: (params: SimulationParameters, engMode: boolean) => {
      rebuild(params, engMode);
    },
    dispose: () => {
      clearCurrent();
    },
  };
}
