/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from "three";

export interface BirdMeshRig {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  wingMat: THREE.MeshStandardMaterial;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
}

export interface SharedBirdGeometries {
  bodyGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  beakGeo: THREE.BufferGeometry;
  tailGeo: THREE.BufferGeometry;
  leftWingGeo: THREE.BufferGeometry;
  rightWingGeo: THREE.BufferGeometry;
  dispose: () => void;
}

export function createSharedBirdGeometries(): SharedBirdGeometries {
  const bodyGeo = new THREE.ConeGeometry(0.16, 0.65, 6);
  bodyGeo.rotateX(Math.PI / 2);

  const headGeo = new THREE.SphereGeometry(0.13, 8, 8);

  const beakGeo = new THREE.ConeGeometry(0.06, 0.22, 5);
  beakGeo.rotateX(Math.PI / 2);

  // Tapered swept wing shapes using Extrude/Plane shape
  const leftShape = new THREE.Shape();
  leftShape.moveTo(0, 0.14);
  leftShape.lineTo(-0.62, 0.04);
  leftShape.lineTo(-0.52, -0.14);
  leftShape.lineTo(0, -0.08);
  leftShape.closePath();
  const leftWingGeo = new THREE.ShapeGeometry(leftShape);
  leftWingGeo.rotateX(-Math.PI / 2);

  const rightShape = new THREE.Shape();
  rightShape.moveTo(0, 0.14);
  rightShape.lineTo(0.62, 0.04);
  rightShape.lineTo(0.52, -0.14);
  rightShape.lineTo(0, -0.08);
  rightShape.closePath();
  const rightWingGeo = new THREE.ShapeGeometry(rightShape);
  rightWingGeo.rotateX(-Math.PI / 2);

  const tailShape = new THREE.Shape();
  tailShape.moveTo(-0.06, 0);
  tailShape.lineTo(-0.16, -0.34);
  tailShape.lineTo(0.16, -0.34);
  tailShape.lineTo(0.06, 0);
  tailShape.closePath();
  const tailGeo = new THREE.ShapeGeometry(tailShape);
  tailGeo.rotateX(-Math.PI / 2);

  return {
    bodyGeo,
    headGeo,
    beakGeo,
    tailGeo,
    leftWingGeo,
    rightWingGeo,
    dispose: () => {
      bodyGeo.dispose();
      headGeo.dispose();
      beakGeo.dispose();
      tailGeo.dispose();
      leftWingGeo.dispose();
      rightWingGeo.dispose();
    },
  };
}

export function createCompositeBirdRig(
  colorHex: string,
  scale: number,
  geos: SharedBirdGeometries
): BirdMeshRig {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.55,
    metalness: 0.06,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.45,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const beakMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.35,
    metalness: 0.12,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.6,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
  });

  // Part 1: Fuselage body
  const body = new THREE.Mesh(geos.bodyGeo, bodyMat);
  body.castShadow = true;
  group.add(body);

  // Part 2: Head
  const head = new THREE.Mesh(geos.headGeo, bodyMat);
  head.position.set(0, 0.04, 0.3);
  group.add(head);

  // Part 3: Beak
  const beak = new THREE.Mesh(geos.beakGeo, beakMat);
  beak.position.set(0, 0.02, 0.46);
  group.add(beak);

  // Part 4: Articulated Left Wing
  const leftWing = new THREE.Mesh(geos.leftWingGeo, wingMat);
  leftWing.position.set(-0.07, 0.04, 0.05);
  leftWing.castShadow = true;
  group.add(leftWing);

  // Part 5: Articulated Right Wing
  const rightWing = new THREE.Mesh(geos.rightWingGeo, wingMat);
  rightWing.position.set(0.07, 0.04, 0.05);
  rightWing.castShadow = true;
  group.add(rightWing);

  // Part 6: Tail Fan
  const tail = new THREE.Mesh(geos.tailGeo, tailMat);
  tail.position.set(0, 0.02, -0.28);
  group.add(tail);

  group.scale.setScalar(scale * 0.92);

  return {
    group,
    bodyMat,
    wingMat,
    leftWing,
    rightWing,
  };
}
