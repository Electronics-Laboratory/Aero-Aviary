/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AviaryStyle } from "../types";

// Convert real-world square footage (default 75,700 sq ft) into 3D scene radius
export function getDomeRadius3D(areaSqFt: number): number {
  const baseRadius = 20 * Math.sqrt(Math.max(10000, areaSqFt) / 75700);
  return Math.max(10, Math.min(26, baseRadius));
}

export function getDomeHeightScale3D(peakHeightFt: number): number {
  return Math.max(3.5, (peakHeightFt / 180) * 14.5);
}

// Winding gorge stream centerline X as a function of Z
export function streamCenterXAtZ(z: number): number {
  return Math.sin(z * 0.065) * 4.5 + Math.cos(z * 0.025) * 2.0 - 1.0;
}

// Distance from (x, z) to the winding stream centerline
export function distToStream(x: number, z: number): number {
  const cx = streamCenterXAtZ(z);
  return Math.abs(x - cx);
}

// Main park walkway centerline X as a function of Z (approaching from +Z)
export function parkPathXAtZ(z: number): number {
  return Math.sin((z - 20) * 0.07) * 5.2 + 3.5;
}

// Continuous terrain height function shared across terrain, trees, pylons, pavilion, and birds
export function groundHeightAt(x: number, z: number): number {
  const r = Math.sqrt(x * x + z * z);

  // Rolling coastal hills rising beyond the park meadow (r > 30)
  const outerHillFactor = Math.max(0, (r - 28) / 55);
  const hills =
    outerHillFactor *
    outerHillFactor *
    (7.5 + 3.5 * Math.sin(x * 0.055 + 0.6) * Math.cos(z * 0.05 - 0.3));

  // Gentle natural terrain undulation across the park & sanctuary floor
  const undulation =
    0.45 * Math.sin(x * 0.09) * Math.cos(z * 0.09) +
    0.25 * Math.sin((x + z) * 0.14);

  // Subtle amphitheater basin inside the aviary core
  const innerBasin = r < 24 ? -0.35 * (1 - r / 24) : 0;

  // Higher rocky bluff on the north-west interior side for the waterfall source
  const dxFall = x + 6;
  const dzFall = z + 11;
  const fallDist = Math.sqrt(dxFall * dxFall + dzFall * dzFall);
  const waterfallBluff = Math.max(0, 1 - fallDist / 7.5) * 3.8;

  // Carve the gorge stream channel smoothly
  const sDist = distToStream(x, z);
  const streamWidth = z > 22 ? 4.8 : 3.2; // widens slightly into an exterior park pond/lagoon
  const streamCarve =
    sDist < streamWidth
      ? -1.25 * Math.cos((sDist / streamWidth) * (Math.PI / 2))
      : 0;

  // Flatten slightly along the entrance plaza (+Z around x=0..4, z=18..28)
  const plazaDist = Math.sqrt(Math.pow(x - 1.5, 2) + Math.pow(z - 22, 2));
  const plazaBlend = Math.max(0, 1 - plazaDist / 8);

  let h = hills + undulation + innerBasin + waterfallBluff + streamCarve;
  h = h * (1 - plazaBlend * 0.65) + 0.18 * plazaBlend;

  return h;
}

// Aviary canopy roof Y height at world (x, z) for a given style, radius, and peak height
export function getAviaryRoofHeightAtXZ(
  x: number,
  z: number,
  style: AviaryStyle,
  radius3D: number,
  heightScale3D: number
): number {
  const rCurr = Math.sqrt(x * x + z * z);
  const t = Math.min(1.0, rCurr / radius3D);
  const basePerimeterY = 0.35;

  switch (style) {
    case "dome":
      return basePerimeterY + heightScale3D * Math.sqrt(Math.max(0, 1 - t * t));
    case "arched-tension": {
      const dFactor = Math.cos(t * Math.PI) * 0.35 + 0.65;
      return basePerimeterY + heightScale3D * (1 - t * t) * dFactor;
    }
    case "valley-pylon": {
      // Catenary valley dipping slightly near center between high perimeter tension pylons
      const catenary = 0.52 + 0.48 * Math.pow(t, 1.6);
      const edgeTaper = t > 0.9 ? 1 - (t - 0.9) * 8.5 : 1;
      return Math.max(1.2, basePerimeterY + heightScale3D * catenary * Math.max(0.15, edgeTaper));
    }
    case "geodesic-web": {
      const segments = 9;
      const segmentIndex = Math.floor(t * segments);
      const tAligned = segmentIndex / segments;
      return basePerimeterY + heightScale3D * Math.sqrt(Math.max(0, 1 - tAligned * tAligned));
    }
    default:
      return basePerimeterY + heightScale3D * Math.sqrt(Math.max(0, 1 - t * t));
  }
}
