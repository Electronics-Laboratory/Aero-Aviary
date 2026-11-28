/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from "react";
import { BirdSpecies, SimulationParameters, StressMetrics } from "../types";
import { Play, Pause, Wind, Snowflake, Eye, Layers, Compass, Camera } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createProceduralTextures, ProceduralTextureSet } from "../three/textures";
import { buildParkEnvironment, ParkEnvironmentHandle } from "../three/parkEnvironment";
import { buildAviaryInterior, AviaryInteriorHandle } from "../three/aviaryInterior";
import { buildAviaryStructure, AviaryStructureHandle } from "../three/aviaryStructure";
import {
  BirdMeshRig,
  createCompositeBirdRig,
  createSharedBirdGeometries,
  SharedBirdGeometries,
} from "../three/birds3D";
import {
  getAviaryRoofHeightAtXZ,
  getDomeHeightScale3D,
  getDomeRadius3D,
  groundHeightAt,
} from "../three/terrainMath";

interface AeroVisualizerProps {
  params: SimulationParameters;
  speciesList: BirdSpecies[];
  onMetricsUpdate: (metrics: StressMetrics) => void;
}

interface Boid {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  speciesId: string;
  color: string;
  category: "canopy-climber" | "high-flyer" | "understory-forager";
  baseSpeed: number;
  scale: number;
  wingPhase: number;
}

interface WindParticle {
  x: number;
  y: number;
  speed: number;
  length: number;
}

type CameraPresetId = "overview" | "entrance" | "boardwalk" | "pylons";

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: {
    label: "Park Valley",
    pos: [28, 18.5, 36],
    target: [0, 3.8, 2],
  },
  entrance: {
    label: "Entrance Gate",
    pos: [9.5, 4.2, 34],
    target: [1.0, 3.4, 15],
  },
  boardwalk: {
    label: "Inside Canopy",
    pos: [3.2, 3.6, 10.5],
    target: [-3.0, 4.8, -5.5],
  },
  pylons: {
    label: "Pylon Anchors",
    pos: [-26.5, 6.8, 17],
    target: [-14, 5.2, 6],
  },
};

// Pre-allocated math helpers for zero per-frame GC in the render loop
const _lookTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const testCanvas = document.createElement("canvas");
    const gl = testCanvas.getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export default function AeroVisualizer({
  params,
  speciesList,
  onMetricsUpdate,
}: AeroVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const threeContainerRef = useRef<HTMLDivElement | null>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [visualMode, setVisualMode] = useState<"natural" | "engineering">("natural");
  const [dimensionMode, setDimensionMode] = useState<"2D" | "3D">("3D");
  const [activePreset, setActivePreset] = useState<CameraPresetId>("overview");
  const [contextLost, setContextLost] = useState<boolean>(false);

  // Mutable refs so render loop and WebGL instance remain stable across UI updates
  const paramsRef = useRef<SimulationParameters>(params);
  paramsRef.current = params;

  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;

  const visualModeRef = useRef<"natural" | "engineering">(visualMode);
  visualModeRef.current = visualMode;

  const onMetricsUpdateRef = useRef(onMetricsUpdate);
  onMetricsUpdateRef.current = onMetricsUpdate;

  const boidsRef = useRef<Boid[]>([]);
  const windParticlesRef = useRef<WindParticle[]>([]);
  const cameraTransitionRef = useRef<{
    active: boolean;
    pos: [number, number, number];
    target: [number, number, number];
  }>({
    active: false,
    pos: CAMERA_PRESETS.overview.pos,
    target: CAMERA_PRESETS.overview.target,
  });

  // Persistent Three.js scene handles
  const threeHandlesRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    textures: ProceduralTextureSet;
    skySphere: THREE.Mesh;
    skyMat: THREE.MeshBasicMaterial;
    sunLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    parkEnv: ParkEnvironmentHandle;
    aviaryInterior: AviaryInteriorHandle;
    aviaryStructure: AviaryStructureHandle;
    windGroup: THREE.Group;
    birdGeos: SharedBirdGeometries;
    birdRigs: BirdMeshRig[];
    birdRootGroup: THREE.Group;
    builtMode: "natural" | "engineering";
  } | null>(null);

  const currentBirdsJson = JSON.stringify(params.selectedBirdIds);

  // Initialize 2D wind streaks
  useEffect(() => {
    const particles: WindParticle[] = [];
    for (let i = 0; i < 40; i++) {
      particles.push({
        x: Math.random() * 800,
        y: Math.random() * 350,
        speed: 2 + Math.random() * 5,
        length: 15 + Math.random() * 25,
      });
    }
    windParticlesRef.current = particles;
  }, []);

  // Sync / Initialize Boids population in world 3D coordinates (centered at 0,0)
  useEffect(() => {
    const targetBoidsCount = 54;
    const activeSpecies = speciesList.filter((s) =>
      params.selectedBirdIds.includes(s.id)
    );

    if (activeSpecies.length === 0) {
      boidsRef.current = [];
      syncBirdRigsToBoids();
      return;
    }

    const r3D = getDomeRadius3D(params.areaSqFt) * 0.72;
    const h3D = getDomeHeightScale3D(params.peakHeightFt);
    const currentBoids = [...boidsRef.current];

    if (
      currentBoids.length === 0 ||
      currentBoids.some((b) => !params.selectedBirdIds.includes(b.speciesId))
    ) {
      const newBoids: Boid[] = [];
      for (let i = 0; i < targetBoidsCount; i++) {
        const sp = activeSpecies[i % activeSpecies.length];
        const angle = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * r3D;
        const bx = Math.cos(angle) * rad;
        const bz = Math.sin(angle) * rad;
        const gy = groundHeightAt(bx, bz);
        const roofY = getAviaryRoofHeightAtXZ(bx, bz, params.style, r3D / 0.72, h3D);
        const by = THREE.MathUtils.lerp(gy + 1.8, Math.max(gy + 2.4, roofY - 1.2), Math.random());

        newBoids.push({
          x: bx,
          y: by,
          z: bz,
          vx: (Math.random() - 0.5) * 0.14,
          vy: (Math.random() - 0.5) * 0.04,
          vz: (Math.random() - 0.5) * 0.14,
          speciesId: sp.id,
          color: sp.color,
          category: sp.category,
          baseSpeed: sp.avgSpeedMps * 0.022,
          scale: sp.boidScale,
          wingPhase: Math.random() * Math.PI * 2,
        });
      }
      boidsRef.current = newBoids;
    } else {
      boidsRef.current = currentBoids.map((b, i) => {
        if (!params.selectedBirdIds.includes(b.speciesId)) {
          const sp = activeSpecies[i % activeSpecies.length];
          return {
            ...b,
            speciesId: sp.id,
            color: sp.color,
            category: sp.category,
            scale: sp.boidScale,
            baseSpeed: sp.avgSpeedMps * 0.022,
          };
        }
        return b;
      });
    }

    syncBirdRigsToBoids();
  }, [currentBirdsJson, speciesList]);

  const syncBirdRigsToBoids = () => {
    const handles = threeHandlesRef.current;
    if (!handles) return;

    const boids = boidsRef.current;
    const { birdRootGroup, birdGeos, birdRigs } = handles;

    // Add missing rigs if needed
    while (birdRigs.length < boids.length) {
      const b = boids[birdRigs.length];
      const rig = createCompositeBirdRig(b.color, b.scale, birdGeos);
      birdRootGroup.add(rig.group);
      birdRigs.push(rig);
    }

    // Update visibility, colors, and scale
    for (let i = 0; i < birdRigs.length; i++) {
      const rig = birdRigs[i];
      if (i < boids.length) {
        const b = boids[i];
        rig.group.visible = true;
        rig.bodyMat.color.set(b.color);
        rig.wingMat.color.set(b.color);
        rig.group.scale.setScalar(b.scale * 0.92);
      } else {
        rig.group.visible = false;
      }
    }
  };

  // Real-time structural engineering equations
  const calculateRealTimeMetrics = (curParams: SimulationParameters) => {
    const area = curParams.areaSqFt;
    const heightFt = curParams.peakHeightFt;

    const baseRadius = Math.sqrt(area / Math.PI);
    const heightRatio = heightFt / baseRadius;
    const meshFactor = 1 + heightRatio * heightRatio * 0.6;
    const aviarySurfaceAreaSqFt = area * meshFactor;

    let baseGsm = 450;
    if (curParams.materialId === "carbon-silk") baseGsm = 45;
    else if (curParams.materialId === "steel-ring") baseGsm = 950;
    else if (curParams.materialId === "synthetic") baseGsm = 180;

    const scaleFactor = curParams.ropeDiameterMm * curParams.ropeDiameterMm;
    const densityFactor = 50 / curParams.meshApertureMm;
    const totalGsm = baseGsm * scaleFactor * densityFactor;

    const aviarySurfaceAreaSqM = aviarySurfaceAreaSqFt * 0.092903;
    const finalMeshWeightKg = (aviarySurfaceAreaSqM * totalGsm) / 1000;

    let transparencyFactor = 0.9;
    if (curParams.materialId === "carbon-silk") transparencyFactor = 0.98;
    else if (curParams.materialId === "steel-ring") transparencyFactor = 0.82;
    else if (curParams.materialId === "synthetic") transparencyFactor = 0.88;

    const calculatedTransparency = Math.max(
      0.7,
      transparencyFactor -
        curParams.ropeDiameterMm * 0.03 +
        curParams.meshApertureMm * 0.001
    );

    const speedLimitMps = curParams.windSpeedMph * 0.44704;
    const solidFraction = 1 - calculatedTransparency;
    const dynamicWindLoads =
      (0.5 * 1.2 * speedLimitMps * speedLimitMps * solidFraction * (aviarySurfaceAreaSqM / 20)) /
      1000;

    const snowAccumulationKn =
      curParams.snowLoadKpa * aviarySurfaceAreaSqM * (solidFraction * 1.5);

    const baselineSteelTensionKn = (finalMeshWeightKg * 9.81 * 0.7) / 1000;
    const liveLoadTensionKn = dynamicWindLoads + snowAccumulationKn;
    const actualTensionKn = Math.max(
      5,
      baselineSteelTensionKn * scaleFactor + liveLoadTensionKn
    );

    let materialKpa = 620000;
    if (curParams.materialId === "carbon-silk") materialKpa = 1800000;
    else if (curParams.materialId === "synthetic") materialKpa = 110000;

    const wireArea = (Math.PI * Math.pow(curParams.ropeDiameterMm / 1000, 2)) / 4;
    const yieldStrengthKn =
      materialKpa * wireArea * (10000 / curParams.meshApertureMm) * 110;

    const safetyMargin = yieldStrengthKn / Math.max(1, actualTensionKn);
    const isSafe = safetyMargin > 1.8;
    const avVolumeCuFt = 0.5 * Math.PI * Math.pow(baseRadius, 2) * heightFt;

    onMetricsUpdateRef.current({
      totalMeshWeightKg: Math.round(finalMeshWeightKg),
      windDragFactor: Number(solidFraction.toFixed(3)),
      actualTensionKn: Number(actualTensionKn.toFixed(1)),
      yieldThresholdKn: Number(yieldStrengthKn.toFixed(1)),
      safetyMargin: Number(safetyMargin.toFixed(2)),
      isSafe,
      canopyCoverageSqFt: Math.round(aviarySurfaceAreaSqFt),
      avVolumeCuFt: Math.round(avVolumeCuFt),
    });
  };

  // Update 3D Boids physics in real-world aviary dome coordinates
  const updateSimulation = (deltaSec: number) => {
    const curParams = paramsRef.current;
    const boids = boidsRef.current;
    const dtScale = Math.min(2.2, Math.max(0.4, deltaSec * 60));

    const radius3D = getDomeRadius3D(curParams.areaSqFt);
    const heightScale3D = getDomeHeightScale3D(curParams.peakHeightFt);
    const activeBirdIds = curParams.selectedBirdIds;

    if (boids.length > 0 && activeBirdIds.length > 0) {
      const visualRange = 4.2;
      const minDistance = 1.45;
      const cohStrength = 0.0045;
      const algStrength = 0.045;
      const sepStrength = 0.065;

      for (let i = 0; i < boids.length; i++) {
        const b = boids[i];
        let cx = 0,
          cy = 0,
          cz = 0;
        let avx = 0,
          avy = 0,
          avz = 0;
        let sx = 0,
          sy = 0,
          sz = 0;
        let count = 0;

        for (let j = 0; j < boids.length; j++) {
          if (i === j) continue;
          const other = boids[j];
          const dx = other.x - b.x;
          const dy = other.y - b.y;
          const dz = other.z - b.z;
          const distSq = dx * dx + dy * dy + dz * dz;

          if (distSq < visualRange * visualRange && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            cx += other.x;
            cy += other.y;
            cz += other.z;
            avx += other.vx;
            avy += other.vy;
            avz += other.vz;
            count++;

            if (dist < minDistance) {
              sx -= dx / dist;
              sy -= dy / dist;
              sz -= dz / dist;
            }
          }
        }

        if (count > 0) {
          b.vx += (cx / count - b.x) * cohStrength * dtScale;
          b.vy += (cy / count - b.y) * cohStrength * dtScale;
          b.vz += (cz / count - b.z) * cohStrength * dtScale;

          b.vx += (avx / count - b.vx) * algStrength * dtScale;
          b.vy += (avy / count - b.vy) * algStrength * dtScale;
          b.vz += (avz / count - b.vz) * algStrength * dtScale;
        }

        b.vx += sx * sepStrength * dtScale;
        b.vy += sy * sepStrength * dtScale;
        b.vz += sz * sepStrength * dtScale;

        const gy = groundHeightAt(b.x, b.z);
        const roofY = getAviaryRoofHeightAtXZ(
          b.x,
          b.z,
          curParams.style,
          radius3D,
          heightScale3D
        );

        // Species vertical habitat preference
        let preferredY = gy + 4.5;
        if (b.category === "high-flyer") {
          preferredY = THREE.MathUtils.lerp(gy + 3.0, roofY - 1.5, 0.72);
        } else if (b.category === "canopy-climber") {
          preferredY = THREE.MathUtils.lerp(gy + 2.2, roofY - 1.5, 0.44);
        } else {
          preferredY = gy + 2.2;
        }
        b.vy += (preferredY - b.y) * 0.004 * dtScale;

        // Hard containment inside the X-TEND mesh dome & above ground
        if (b.y > roofY - 1.1) {
          b.vy -= 0.035 * dtScale;
          if (b.y > roofY - 0.35) {
            b.y = roofY - 0.35;
            b.vy = -Math.abs(b.vy) * 0.7;
          }
        }
        if (b.y < gy + 1.2) {
          b.vy += 0.035 * dtScale;
          if (b.y < gy + 0.7) {
            b.y = gy + 0.7;
            b.vy = Math.abs(b.vy) * 0.7;
          }
        }

        // Radial dome perimeter steering
        const rFoot = Math.sqrt(b.x * b.x + b.z * b.z);
        const safeR = radius3D - 2.2;
        if (rFoot > safeR && rFoot > 0.01) {
          const pushIn = 0.035 * dtScale;
          b.vx -= (b.x / rFoot) * pushIn;
          b.vz -= (b.z / rFoot) * pushIn;
        }

        // Gentle wind gust drift inside canopy
        if (curParams.windSpeedMph > 25) {
          b.vx += (curParams.windSpeedMph / 120) * 0.008 * dtScale;
        }

        // Speed clamp
        const maxSpeed = b.baseSpeed * 1.6;
        const minSpeed = b.baseSpeed * 0.45;
        const curSpeed = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
        if (curSpeed > maxSpeed && curSpeed > 0) {
          const f = maxSpeed / curSpeed;
          b.vx *= f;
          b.vy *= f;
          b.vz *= f;
        } else if (curSpeed < minSpeed && curSpeed > 0) {
          const f = minSpeed / curSpeed;
          b.vx *= f;
          b.vy *= f;
          b.vz *= f;
        }

        b.wingPhase += (0.24 + curSpeed * 1.4) * dtScale;
        b.x += b.vx * dtScale;
        b.y += b.vy * dtScale;
        b.z += b.vz * dtScale;
      }
    }

    // 2D wind streaks update
    const windSpeed = curParams.windSpeedMph;
    for (const p of windParticlesRef.current) {
      p.x += p.speed * (1 + windSpeed / 30) * dtScale;
      if (p.x > 820) {
        p.x = -20;
        p.y = 70 + Math.random() * 270;
      }
    }

    calculateRealTimeMetrics(curParams);
  };

  // Initialize WebGLRenderer & Full Park Aviary Scene ONCE when in 3D mode
  useEffect(() => {
    if (dimensionMode !== "3D") {
      if (threeHandlesRef.current) {
        const h = threeHandlesRef.current;
        h.controls.dispose();
        h.parkEnv.dispose();
        h.aviaryInterior.dispose();
        h.aviaryStructure.dispose();
        h.birdGeos.dispose();
        h.birdRigs.forEach((r) => {
          r.bodyMat.dispose();
          r.wingMat.dispose();
        });
        h.textures.dispose();
        h.skySphere.geometry.dispose();
        h.skyMat.dispose();
        h.windGroup.children.forEach((c) => {
          const l = c as THREE.Line;
          l.geometry.dispose();
          (l.material as THREE.Material).dispose();
        });
        h.renderer.dispose();
        if (threeContainerRef.current) {
          threeContainerRef.current.innerHTML = "";
        }
        threeHandlesRef.current = null;
      }
      return;
    }

    const container = threeContainerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 450;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", handleContextRestored);

    const scene = new THREE.Scene();

    // Procedural Studio / Outdoor Reflection Map via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const textures = createProceduralTextures(renderer);
    const isEng = visualModeRef.current === "engineering";

    // Atmospheric Horizon Fog + Sky Sphere
    const fogColor = isEng ? 0x091326 : 0xbccbb8;
    scene.background = new THREE.Color(fogColor);
    scene.fog = new THREE.FogExp2(fogColor, isEng ? 0.008 : 0.0085);

    const skyGeo = new THREE.SphereGeometry(165, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: isEng ? textures.skyEngineering : textures.skyNatural,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skySphere = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skySphere);

    // Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.2, 420);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.485; // Keep camera gracefully above ground
    controls.minDistance = 6;
    controls.maxDistance = 88;
    controls.addEventListener("start", () => {
      cameraTransitionRef.current.active = false;
    });
    controls.update();

    // 3-Point Warm/Cool Park Lighting Rig (only 1 shadow caster for peak performance)
    const hemiLight = new THREE.HemisphereLight(
      isEng ? 0x38bdf8 : 0xbad7eb,
      isEng ? 0x0f172a : 0x36492c,
      isEng ? 1.1 : 1.05
    );
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(
      isEng ? 0x67e8f9 : 0xffe4b8,
      isEng ? 1.8 : 2.35
    );
    sunLight.position.set(36, 48, 28);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 140;
    const shadowExtent = 34;
    sunLight.shadow.camera.left = -shadowExtent;
    sunLight.shadow.camera.right = shadowExtent;
    sunLight.shadow.camera.top = shadowExtent;
    sunLight.shadow.camera.bottom = -shadowExtent;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(
      isEng ? 0x6366f1 : 0x8fb8d8,
      0.8
    );
    rimLight.position.set(-34, 22, -32);
    scene.add(rimLight);

    // Build Park Environment, Interior Habitat, and Aviary Dome Structure
    const curParams = paramsRef.current;
    const radius3D = getDomeRadius3D(curParams.areaSqFt);
    const heightScale3D = getDomeHeightScale3D(curParams.peakHeightFt);

    const parkEnv = buildParkEnvironment(textures, isEng, radius3D);
    scene.add(parkEnv.group);

    const aviaryInterior = buildAviaryInterior(
      textures,
      isEng,
      curParams.style,
      radius3D,
      heightScale3D
    );
    scene.add(aviaryInterior.group);

    const aviaryStructure = buildAviaryStructure(textures, curParams, isEng);
    scene.add(aviaryStructure.group);

    // Birds Root Group & Initial Pool
    const birdGeos = createSharedBirdGeometries();
    const birdRootGroup = new THREE.Group();
    scene.add(birdRootGroup);

    // Wind streamlines sweeping through the park sky
    const windGroup = new THREE.Group();
    const windLineMat = new THREE.LineBasicMaterial({
      color: isEng ? 0x38bdf8 : 0xf1f5f9,
      transparent: true,
      opacity: 0.2,
    });
    for (let w = 0; w < 14; w++) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(3.2 + Math.random() * 2.5, 0, 0),
      ]);
      const line = new THREE.Line(lineGeo, windLineMat);
      line.position.set(
        (Math.random() - 0.5) * 56,
        3 + Math.random() * 14,
        (Math.random() - 0.5) * 56
      );
      windGroup.add(line);
    }
    scene.add(windGroup);

    threeHandlesRef.current = {
      renderer,
      scene,
      camera,
      controls,
      textures,
      skySphere,
      skyMat,
      sunLight,
      hemiLight,
      rimLight,
      parkEnv,
      aviaryInterior,
      aviaryStructure,
      windGroup,
      birdGeos,
      birdRigs: [],
      birdRootGroup,
      builtMode: isEng ? "engineering" : "natural",
    };

    syncBirdRigsToBoids();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!threeContainerRef.current || !threeHandlesRef.current) return;
      const w = threeContainerRef.current.clientWidth;
      const h = threeContainerRef.current.clientHeight;
      if (w <= 0 || h <= 0) return;
      threeHandlesRef.current.camera.aspect = w / h;
      threeHandlesRef.current.camera.updateProjectionMatrix();
      threeHandlesRef.current.renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Continuous Animation Loop with proper Software-WebGL pacing
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      if (isPlayingRef.current) {
        updateSimulation(delta);
      }

      // Smooth exponential camera preset transition
      const trans = cameraTransitionRef.current;
      if (trans.active) {
        _desiredCamPos.set(trans.pos[0], trans.pos[1], trans.pos[2]);
        _desiredTarget.set(trans.target[0], trans.target[1], trans.target[2]);
        const lambda = 5.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, lambda, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, lambda, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, lambda, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, lambda, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, lambda, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, lambda, delta);

        if (
          camera.position.distanceTo(_desiredCamPos) < 0.08 &&
          controls.target.distanceTo(_desiredTarget) < 0.08
        ) {
          trans.active = false;
        }
      }

      controls.update();

      // Update Bird Rigs without allocating objects
      const handles = threeHandlesRef.current;
      if (handles) {
        const boids = boidsRef.current;
        for (let i = 0; i < boids.length && i < handles.birdRigs.length; i++) {
          const b = boids[i];
          const rig = handles.birdRigs[i];
          rig.group.position.set(b.x, b.y, b.z);
          _lookTarget.set(b.x + b.vx * 10, b.y + b.vy * 10, b.z + b.vz * 10);
          rig.group.lookAt(_lookTarget);
          const flap = Math.sin(b.wingPhase) * 0.78;
          rig.leftWing.rotation.z = flap;
          rig.rightWing.rotation.z = -flap;
        }

        handles.parkEnv.updateWater(elapsed);
        handles.aviaryInterior.updateAnimation(elapsed);

        // Wind particle streaks
        const windSpeed = paramsRef.current.windSpeedMph;
        const windOpacity = windSpeed > 5 ? (windSpeed / 120) * 0.35 + 0.08 : 0;
        handles.windGroup.children.forEach((child) => {
          const line = child as THREE.Line;
          (line.material as THREE.LineBasicMaterial).opacity = windOpacity;
          if (isPlayingRef.current) {
            line.position.x += (0.18 + windSpeed * 0.008) * Math.max(0.5, delta * 60);
            if (line.position.x > 28) {
              line.position.x = -28;
              line.position.y = 3 + Math.random() * 14;
              line.position.z = (Math.random() - 0.5) * 52;
            }
          }
        });
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", handleContextRestored);

      if (threeHandlesRef.current) {
        const h = threeHandlesRef.current;
        h.controls.dispose();
        h.parkEnv.dispose();
        h.aviaryInterior.dispose();
        h.aviaryStructure.dispose();
        h.birdGeos.dispose();
        h.birdRigs.forEach((r) => {
          r.bodyMat.dispose();
          r.wingMat.dispose();
        });
        h.textures.dispose();
        h.skySphere.geometry.dispose();
        h.skyMat.dispose();
        h.windGroup.children.forEach((c) => {
          const l = c as THREE.Line;
          l.geometry.dispose();
          (l.material as THREE.Material).dispose();
        });
        h.renderer.dispose();
        threeHandlesRef.current = null;
      }
      if (threeContainerRef.current) {
        threeContainerRef.current.innerHTML = "";
      }
    };
  }, [dimensionMode]);

  // Synchronize 3D structural & scenic updates smoothly WITHOUT tearing down the WebGLRenderer
  useEffect(() => {
    const handles = threeHandlesRef.current;
    if (!handles || dimensionMode !== "3D") return;

    const isEng = visualMode === "engineering";
    const radius3D = getDomeRadius3D(params.areaSqFt);
    const heightScale3D = getDomeHeightScale3D(params.peakHeightFt);

    // Rebuild terrain/environment only if switching between Natural Park and Engineering CAD modes
    if (handles.builtMode !== visualMode) {
      handles.scene.remove(handles.parkEnv.group);
      handles.parkEnv.dispose();
      const newParkEnv = buildParkEnvironment(handles.textures, isEng, radius3D);
      handles.scene.add(newParkEnv.group);
      handles.parkEnv = newParkEnv;

      handles.scene.remove(handles.aviaryInterior.group);
      handles.aviaryInterior.dispose();
      const newInterior = buildAviaryInterior(
        handles.textures,
        isEng,
        params.style,
        radius3D,
        heightScale3D
      );
      handles.scene.add(newInterior.group);
      handles.aviaryInterior = newInterior;

      const fogColor = isEng ? 0x091326 : 0xbccbb8;
      handles.scene.background = new THREE.Color(fogColor);
      handles.scene.fog = new THREE.FogExp2(fogColor, isEng ? 0.008 : 0.0085);
      handles.skyMat.map = isEng
        ? handles.textures.skyEngineering
        : handles.textures.skyNatural;
      handles.skyMat.needsUpdate = true;

      handles.hemiLight.color.setHex(isEng ? 0x38bdf8 : 0xbad7eb);
      handles.hemiLight.groundColor.setHex(isEng ? 0x0f172a : 0x36492c);
      handles.sunLight.color.setHex(isEng ? 0x67e8f9 : 0xffe4b8);
      handles.sunLight.intensity = isEng ? 1.8 : 2.35;
      handles.rimLight.color.setHex(isEng ? 0x6366f1 : 0x8fb8d8);
      handles.builtMode = visualMode;
    } else {
      handles.parkEnv.updateForDomeRadius(radius3D);
      handles.aviaryInterior.updateLayout(params.style, radius3D, heightScale3D);
    }

    handles.aviaryStructure.updateStructure(params, isEng);
  }, [
    dimensionMode,
    visualMode,
    params.style,
    params.areaSqFt,
    params.peakHeightFt,
    params.materialId,
    params.ropeDiameterMm,
    params.meshApertureMm,
    params.mastCount,
    params.windSpeedMph,
    params.snowLoadKpa,
  ]);

  // Dedicated 2D Cross-Section Park Sanctuary Render Loop when dimensionMode === "2D"
  useEffect(() => {
    if (dimensionMode !== "2D") return;

    let animId = 0;
    let lastTime = performance.now();

    const loop2D = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (isPlayingRef.current) {
        updateSimulation(dt);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const w = 800;
        const h = 450;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) render2D(ctx, w, h);
      }

      animId = requestAnimationFrame(loop2D);
    };

    animId = requestAnimationFrame(loop2D);
    return () => cancelAnimationFrame(animId);
  }, [dimensionMode]);

  // 2D Park-Blended Cross-Section Renderer
  const render2D = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    const curParams = paramsRef.current;
    const isNatural = visualModeRef.current === "natural";

    if (isNatural) {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, "#1c3c5c");
      bgGrad.addColorStop(0.55, "#4c7a9b");
      bgGrad.addColorStop(0.85, "#c5b99b");
      bgGrad.addColorStop(1, "#2a3f28");
      ctx.fillStyle = bgGrad;
    } else {
      ctx.fillStyle = "#091120";
    }
    ctx.fillRect(0, 0, width, height);

    const floorY = height - 62;
    const radius3D = getDomeRadius3D(curParams.areaSqFt);
    const heightScale3D = getDomeHeightScale3D(curParams.peakHeightFt);
    const visualSpanHalf = Math.min(310, (radius3D / 26) * 320);
    const centerX = width / 2;

    const getAviary2DY = (px: number): number => {
      const worldX = ((px - centerX) / visualSpanHalf) * radius3D;
      const roof3D = getAviaryRoofHeightAtXZ(
        worldX,
        0,
        curParams.style,
        radius3D,
        heightScale3D
      );
      return floorY - (roof3D / 19) * 280;
    };

    if (isNatural) {
      // Distant Coastal Hills blended around the park
      ctx.fillStyle = "rgba(44, 72, 46, 0.45)";
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      for (let x = 0; x <= width; x += 20) {
        const hill = Math.sin(x * 0.012) * 35 + Math.cos(x * 0.025) * 18 + 65;
        ctx.lineTo(x, floorY - hill);
      }
      ctx.lineTo(width, floorY);
      ctx.closePath();
      ctx.fill();

      // Exterior park tree silhouettes flanking the aviary dome
      const outerTrees = [42, 78, 720, 762];
      for (const tx of outerTrees) {
        ctx.fillStyle = "rgba(38, 68, 42, 0.72)";
        ctx.beginPath();
        ctx.arc(tx, floorY - 58, 28, 0, Math.PI * 2);
        ctx.arc(tx - 16, floorY - 40, 20, 0, Math.PI * 2);
        ctx.arc(tx + 16, floorY - 40, 20, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = "rgba(16, 185, 129, 0.08)";
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
    }

    // Interior Sanctuary Trees & Gorge Boardwalk
    if (isNatural) {
      const trees = [
        { x: centerX - 110, h: 135, r: 38 },
        { x: centerX + 15, h: 165, r: 46 },
        { x: centerX + 125, h: 120, r: 34 },
      ];
      for (const t of trees) {
        ctx.fillStyle = "#543c2c";
        ctx.fillRect(t.x - 5, floorY - t.h, 10, t.h);
        ctx.fillStyle = "rgba(27, 92, 52, 0.85)";
        ctx.beginPath();
        ctx.arc(t.x, floorY - t.h, t.r, 0, Math.PI * 2);
        ctx.arc(t.x - t.r * 0.5, floorY - t.h + 10, t.r * 0.75, 0, Math.PI * 2);
        ctx.arc(t.x + t.r * 0.5, floorY - t.h + 10, t.r * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }

      // Elevated timber boardwalk inside
      ctx.fillStyle = "#7c5333";
      ctx.fillRect(centerX - 150, floorY - 18, 300, 5);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(centerX - 150, floorY - 30);
      ctx.lineTo(centerX + 150, floorY - 30);
      ctx.stroke();
    }

    // Masts & External Guy-Cables
    const mastCount = curParams.mastCount;
    const leftX = centerX - visualSpanHalf;
    const rightX = centerX + visualSpanHalf;
    const mastStep = (rightX - leftX) / Math.max(1, mastCount - 1);
    const loadRatio = curParams.windSpeedMph / 120 + curParams.snowLoadKpa / 3.0;
    const stressColor =
      loadRatio > 0.75 ? "#ef4444" : loadRatio > 0.45 ? "#f59e0b" : "#10b981";

    for (let m = 0; m < mastCount; m++) {
      const mx = leftX + m * mastStep;
      const topY = getAviary2DY(mx) - 10;

      ctx.strokeStyle = isNatural ? "#cbd5e1" : stressColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(mx, floorY);
      ctx.lineTo(mx, topY);
      ctx.stroke();

      // External guy cables at outer pylons anchored into park concrete blocks
      if (m === 0 || m === mastCount - 1) {
        const anchorX = m === 0 ? mx - 48 : mx + 48;
        ctx.strokeStyle = isNatural ? "rgba(226, 232, 240, 0.55)" : "#38bdf8";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(mx, topY);
        ctx.lineTo(anchorX, floorY);
        ctx.stroke();

        ctx.fillStyle = "#64748b";
        ctx.fillRect(anchorX - 6, floorY - 6, 12, 8);
      }
    }

    // Mesh Canopy Curve
    ctx.strokeStyle = isNatural ? "rgba(226, 232, 240, 0.75)" : stressColor;
    ctx.lineWidth = Math.max(1.5, curParams.ropeDiameterMm);
    ctx.beginPath();
    for (let x = leftX; x <= rightX; x += 6) {
      const py = getAviary2DY(x);
      if (x === leftX) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.stroke();

    // Snow Accumulation on 2D Profile
    if (curParams.snowLoadKpa > 0.1) {
      ctx.fillStyle = "rgba(241, 245, 249, 0.85)";
      ctx.beginPath();
      for (let x = leftX; x <= rightX; x += 6) {
        const py = getAviary2DY(x);
        if (x === leftX) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      for (let x = rightX; x >= leftX; x -= 6) {
        const py = getAviary2DY(x);
        const t = (x - centerX) / visualSpanHalf;
        const thick = (2 + curParams.snowLoadKpa * 3.5) * Math.max(0, 1 - t * t);
        ctx.lineTo(x, py - thick);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Wind Streaks
    if (curParams.windSpeedMph > 5) {
      ctx.strokeStyle = isNatural
        ? "rgba(241, 245, 249, 0.28)"
        : "rgba(56, 189, 248, 0.35)";
      ctx.lineWidth = 1.2;
      for (const p of windParticlesRef.current) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.length, p.y);
        ctx.stroke();
      }
    }

    // 2D Projected Birds
    for (const b of boidsRef.current) {
      const bx = centerX + (b.x / radius3D) * visualSpanHalf;
      const by = floorY - (b.y / 19) * 280;
      const ang = Math.atan2(-b.vy, b.vx);
      const wing = Math.sin(b.wingPhase) * b.scale * 5.5;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ang);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, b.scale * 4.5, b.scale * 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-4, wing);
      ctx.moveTo(0, 0);
      ctx.lineTo(-4, -wing);
      ctx.stroke();
      ctx.restore();
    }

    // Continuous Blended Park Ground & Stream Basin
    if (isNatural) {
      const grassGrad = ctx.createLinearGradient(0, floorY, 0, height);
      grassGrad.addColorStop(0, "#3f6336");
      grassGrad.addColorStop(1, "#1e321b");
      ctx.fillStyle = grassGrad;
      ctx.fillRect(0, floorY, width, height - floorY);

      // Stream lagoon cross-section
      ctx.fillStyle = "#1c6569";
      ctx.fillRect(centerX - 42, floorY + 2, 84, 14);
    } else {
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(width, floorY);
      ctx.stroke();
    }
  };

  const handleSelectCameraPreset = (presetId: CameraPresetId) => {
    setActivePreset(presetId);
    const p = CAMERA_PRESETS[presetId];
    cameraTransitionRef.current = {
      active: true,
      pos: p.pos,
      target: p.target,
    };
  };

  return (
    <div
      id="aviary-sim-container"
      className="flex flex-col rounded-xl overflow-hidden bg-slate-900 border border-slate-800 shadow-2xl relative"
    >
      {/* Clean Single-Row Viewport Control Bar */}
      <div
        id="aviary-sim-controlbar"
        className="flex flex-wrap items-center justify-between px-4 py-2.5 bg-slate-950 border-b border-slate-800 text-xs gap-2"
      >
        <div className="flex items-center gap-3">
          <Compass size={15} className="text-emerald-400 shrink-0" />
          <span className="font-semibold text-slate-100 tracking-tight font-display whitespace-nowrap">
            AeroSanctuary Park Aviary
          </span>
          <span className="hidden sm:inline text-slate-500 text-[11px] whitespace-nowrap">
            Coastal Gorge &amp; Forest Canopy
          </span>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {/* Dimension mode selector: 3D Park vs 2D Cross-Section */}
          <div className="flex items-center bg-slate-900 rounded-lg p-0.5 border border-slate-800">
            <button
              id="set-dim-3d"
              onClick={() => setDimensionMode("3D")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors font-medium whitespace-nowrap shrink-0 ${
                dimensionMode === "3D"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              3D Park
            </button>
            <button
              id="set-dim-2d"
              onClick={() => setDimensionMode("2D")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors font-medium whitespace-nowrap shrink-0 ${
                dimensionMode === "2D"
                  ? "bg-slate-800 text-slate-100 shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              2D Profile
            </button>
          </div>

          {/* Visual Mode selector */}
          <div className="flex items-center bg-slate-900 rounded-lg p-0.5 border border-slate-800">
            <button
              id="set-mode-natural"
              onClick={() => setVisualMode("natural")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors font-medium whitespace-nowrap shrink-0 ${
                visualMode === "natural"
                  ? "bg-teal-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Eye size={13} />
              Park View
            </button>
            <button
              id="set-mode-engineering"
              onClick={() => setVisualMode("engineering")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors font-medium whitespace-nowrap shrink-0 ${
                visualMode === "engineering"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Layers size={13} />
              Stress CAD
            </button>
          </div>

          <button
            id="toggle-sim-playback"
            onClick={() => setIsPlaying(!isPlaying)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-colors font-medium whitespace-nowrap shrink-0 ${
              isPlaying
                ? "bg-slate-900 border border-slate-700 text-amber-400 hover:bg-slate-800"
                : "bg-emerald-600 hover:bg-emerald-500 text-white"
            }`}
          >
            {isPlaying ? <Pause size={12} /> : <Play size={12} />}
            {isPlaying ? "Pause" : "Resume"}
          </button>
        </div>
      </div>

      {/* Main Viewport Housing */}
      <div
        id="aviary-viewport-housing"
        className="relative aspect-[16/9] w-full bg-slate-950 flex items-center justify-center"
      >
        {dimensionMode === "2D" ? (
          <canvas
            id="aviary-2d-canvas"
            ref={canvasRef}
            className="w-full h-full block"
            title="AeroSanctuary Park Cross-Section Profile"
          />
        ) : (
          <div
            id="aviary-3d-webgl-container"
            ref={threeContainerRef}
            className="w-full h-full block cursor-grab active:cursor-grabbing outline-none overflow-hidden select-none"
            title="Drag to orbit, scroll to zoom, right-drag to pan"
          />
        )}

        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90 text-slate-300 text-xs font-mono">
            3D WebGL context paused. Restoring park sanctuary viewport...
          </div>
        )}

        {/* Climate Load Indicators (Top-Right, pointer-events-none, no backdrop-blur over WebGL) */}
        <div
          id="dynamic-stress-alerts"
          className="absolute top-3 right-3 flex flex-col gap-1.5 pointer-events-none text-right font-mono text-[10px]"
        >
          {params.windSpeedMph > 25 && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950/85 border border-amber-500/30 text-amber-300 font-medium">
              <Wind size={12} />
              Wind Shear: {params.windSpeedMph} mph
            </div>
          )}
          {params.snowLoadKpa > 0.5 && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950/85 border border-sky-500/30 text-sky-300 font-medium">
              <Snowflake size={12} />
              Snow Load: {params.snowLoadKpa} kPa
            </div>
          )}
        </div>

        {/* Bottom Camera Vantage Bar for 3D Park Inspection (Solid rgba surface, zero backdrop-filter) */}
        {dimensionMode === "3D" && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-slate-950/90 border border-slate-800 rounded-lg p-1 shadow-lg max-w-[95%] overflow-x-auto">
            <span className="hidden sm:flex items-center gap-1 px-2 text-[10px] font-mono text-slate-400 whitespace-nowrap shrink-0">
              <Camera size={11} className="text-emerald-400" />
              Vantage
            </span>
            {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((presetId) => (
              <button
                key={presetId}
                onClick={() => handleSelectCameraPreset(presetId)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activePreset === presetId
                    ? "bg-emerald-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {CAMERA_PRESETS[presetId].label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
