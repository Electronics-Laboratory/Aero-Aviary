/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from "three";

export interface ProceduralTextureSet {
  terrainGrass: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  stoneMasonry: THREE.CanvasTexture;
  wovenMeshAlpha: THREE.CanvasTexture;
  skyNatural: THREE.CanvasTexture;
  skyEngineering: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // 1. Forest & Park Grass Texture
  const grassCanvas = document.createElement("canvas");
  grassCanvas.width = 512;
  grassCanvas.height = 512;
  const gCtx = grassCanvas.getContext("2d")!;
  gCtx.fillStyle = "#3f5d38";
  gCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 1 + Math.random() * 3;
    const h = 2 + Math.random() * 6;
    const shade = Math.random();
    gCtx.fillStyle =
      shade > 0.65
        ? "rgba(104, 145, 78, 0.28)"
        : shade > 0.3
        ? "rgba(44, 72, 39, 0.32)"
        : "rgba(86, 75, 48, 0.22)";
    gCtx.fillRect(x, y, w, h);
  }
  const terrainGrass = new THREE.CanvasTexture(grassCanvas);
  terrainGrass.colorSpace = THREE.SRGBColorSpace;
  terrainGrass.wrapS = THREE.RepeatWrapping;
  terrainGrass.wrapT = THREE.RepeatWrapping;
  terrainGrass.repeat.set(22, 22);
  terrainGrass.anisotropy = maxAniso;

  // 2. Timber Boardwalk Plank Texture
  const woodCanvas = document.createElement("canvas");
  woodCanvas.width = 512;
  woodCanvas.height = 512;
  const wCtx = woodCanvas.getContext("2d")!;
  wCtx.fillStyle = "#6d4c33";
  wCtx.fillRect(0, 0, 512, 512);
  const plankCount = 8;
  const plankH = 512 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y = p * plankH;
    const toneOffset = (Math.random() - 0.5) * 20;
    wCtx.fillStyle = `rgb(${112 + toneOffset}, ${78 + toneOffset * 0.7}, ${52 + toneOffset * 0.5})`;
    wCtx.fillRect(0, y + 2, 512, plankH - 4);
    // Grain lines
    for (let g = 0; g < 24; g++) {
      wCtx.strokeStyle = `rgba(42, 24, 14, ${0.12 + Math.random() * 0.14})`;
      wCtx.lineWidth = 1 + Math.random() * 1.5;
      wCtx.beginPath();
      const gy = y + 4 + Math.random() * (plankH - 8);
      wCtx.moveTo(0, gy);
      wCtx.bezierCurveTo(170, gy + (Math.random() - 0.5) * 6, 340, gy + (Math.random() - 0.5) * 6, 512, gy);
      wCtx.stroke();
    }
    // Plank gap
    wCtx.fillStyle = "#2b1c12";
    wCtx.fillRect(0, y, 512, 3);
  }
  const woodPlank = new THREE.CanvasTexture(woodCanvas);
  woodPlank.colorSpace = THREE.SRGBColorSpace;
  woodPlank.wrapS = THREE.RepeatWrapping;
  woodPlank.wrapT = THREE.RepeatWrapping;
  woodPlank.repeat.set(2, 6);
  woodPlank.anisotropy = maxAniso;

  // 3. Coastal Sandstone / Masonry Texture
  const stoneCanvas = document.createElement("canvas");
  stoneCanvas.width = 512;
  stoneCanvas.height = 512;
  const sCtx = stoneCanvas.getContext("2d")!;
  sCtx.fillStyle = "#6c6960";
  sCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rad = 1 + Math.random() * 5;
    const v = 80 + Math.floor(Math.random() * 65);
    sCtx.fillStyle = `rgba(${v + 4}, ${v}, ${v - 8}, 0.25)`;
    sCtx.beginPath();
    sCtx.arc(x, y, rad, 0, Math.PI * 2);
    sCtx.fill();
  }
  const stoneMasonry = new THREE.CanvasTexture(stoneCanvas);
  stoneMasonry.colorSpace = THREE.SRGBColorSpace;
  stoneMasonry.wrapS = THREE.RepeatWrapping;
  stoneMasonry.wrapT = THREE.RepeatWrapping;
  stoneMasonry.repeat.set(3, 3);
  stoneMasonry.anisotropy = maxAniso;

  // 4. Woven Diamond X-TEND Stainless Steel Cable Mesh Alpha Texture
  const meshCanvas = document.createElement("canvas");
  meshCanvas.width = 256;
  meshCanvas.height = 256;
  const mCtx = meshCanvas.getContext("2d")!;
  mCtx.fillStyle = "#000000";
  mCtx.fillRect(0, 0, 256, 256);
  mCtx.strokeStyle = "#ffffff";
  mCtx.lineWidth = 5;
  // Crisp diamond lattice tileable across 256x256
  for (let offset = -256; offset <= 512; offset += 64) {
    mCtx.beginPath();
    mCtx.moveTo(offset, 0);
    mCtx.lineTo(offset + 256, 256);
    mCtx.stroke();

    mCtx.beginPath();
    mCtx.moveTo(offset, 256);
    mCtx.lineTo(offset + 256, 0);
    mCtx.stroke();
  }
  const wovenMeshAlpha = new THREE.CanvasTexture(meshCanvas);
  wovenMeshAlpha.wrapS = THREE.RepeatWrapping;
  wovenMeshAlpha.wrapT = THREE.RepeatWrapping;
  wovenMeshAlpha.repeat.set(44, 16);
  wovenMeshAlpha.anisotropy = maxAniso;

  // 5. Natural Golden-Hour Coastal Sanctuary Sky Gradient
  const skyNatCanvas = document.createElement("canvas");
  skyNatCanvas.width = 32;
  skyNatCanvas.height = 512;
  const snCtx = skyNatCanvas.getContext("2d")!;
  const snGrad = snCtx.createLinearGradient(0, 0, 0, 512);
  snGrad.addColorStop(0.0, "#1c3c5c"); // Zenith coastal azure
  snGrad.addColorStop(0.35, "#4c7a9b"); // Mid sky
  snGrad.addColorStop(0.55, "#a9c4cb"); // Soft sunlit mist
  snGrad.addColorStop(0.68, "#e6c69c"); // Warm golden horizon glow
  snGrad.addColorStop(1.0, "#243428"); // Ground bounce
  snCtx.fillStyle = snGrad;
  snCtx.fillRect(0, 0, 32, 512);
  const skyNatural = new THREE.CanvasTexture(skyNatCanvas);
  skyNatural.colorSpace = THREE.SRGBColorSpace;

  // 6. Engineering CAD Sky Gradient
  const skyEngCanvas = document.createElement("canvas");
  skyEngCanvas.width = 32;
  skyEngCanvas.height = 512;
  const seCtx = skyEngCanvas.getContext("2d")!;
  const seGrad = seCtx.createLinearGradient(0, 0, 0, 512);
  seGrad.addColorStop(0.0, "#050b18");
  seGrad.addColorStop(0.55, "#0b172d");
  seGrad.addColorStop(0.75, "#11223d");
  seGrad.addColorStop(1.0, "#060b14");
  seCtx.fillStyle = seGrad;
  seCtx.fillRect(0, 0, 32, 512);
  const skyEngineering = new THREE.CanvasTexture(skyEngCanvas);
  skyEngineering.colorSpace = THREE.SRGBColorSpace;

  // 7. Radial Contact Shadow Texture
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext("2d")!;
  const shGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 64);
  shGrad.addColorStop(0, "rgba(0, 0, 0, 0.55)");
  shGrad.addColorStop(0.5, "rgba(0, 0, 0, 0.22)");
  shGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  return {
    terrainGrass,
    woodPlank,
    stoneMasonry,
    wovenMeshAlpha,
    skyNatural,
    skyEngineering,
    contactShadow,
    dispose: () => {
      terrainGrass.dispose();
      woodPlank.dispose();
      stoneMasonry.dispose();
      wovenMeshAlpha.dispose();
      skyNatural.dispose();
      skyEngineering.dispose();
      contactShadow.dispose();
    },
  };
}
