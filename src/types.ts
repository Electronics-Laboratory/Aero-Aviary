/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AviaryStyle = "dome" | "arched-tension" | "valley-pylon" | "geodesic-web";

export interface MeshMaterialSpec {
  id: string;
  name: string;
  maker: string;
  material: string;
  weightGsm: number; // weight in grams per square meter
  tensileStrengthKpa: number; // strength indicator
  transparencyPercent: number; // optical invisibility
  estimatedLifespanYears: number;
  corrosionResistance: "None" | "Medium" | "High" | "Absolute";
  birdChewResistance: "Low" | "Medium" | "High" | "Indestructible";
  description: string;
}

export interface BirdSpecies {
  id: string;
  name: string;
  scientificName: string;
  category: "canopy-climber" | "high-flyer" | "understory-forager";
  avgSpeedMps: number;
  boidScale: number;
  color: string;
  recommendedMeshApertureMax: number; // millimeters (must not slip through!)
  description: string;
}

export interface SimulationParameters {
  style: AviaryStyle;
  areaSqFt: number; // default 75,700
  peakHeightFt: number; // default 180
  materialId: string;
  ropeDiameterMm: number; // 1.0 to 3.0
  meshApertureMm: number; // 25 to 100
  mastCount: number; // 4 to 20
  windSpeedMph: number; // 0 to 120
  snowLoadKpa: number; // 0 to 5
  seismicFactor: number; // 0 to 1
  selectedBirdIds: string[];
}

export interface StressMetrics {
  totalMeshWeightKg: number;
  windDragFactor: number;
  actualTensionKn: number;
  yieldThresholdKn: number;
  safetyMargin: number; // actual / yield ratio
  isSafe: boolean;
  canopyCoverageSqFt: number;
  avVolumeCuFt: number;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}
