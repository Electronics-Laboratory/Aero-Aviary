/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from "react";
import { AviaryStyle, BirdSpecies, MeshMaterialSpec, SimulationParameters, StressMetrics } from "./types";
import AeroVisualizer from "./components/AeroVisualizer";
import EngineeringHud from "./components/EngineeringHud";
import CarlStahlTech from "./components/CarlStahlTech";
import GeminiCompanion from "./components/GeminiCompanion";
import { 
  Wind, 
  Snowflake, 
  Settings, 
  Activity, 
  Flame, 
  Compass,
  Info,
  Plus,
  Check,
  Layers,
  ExternalLink,
  RotateCcw,
} from "lucide-react";

// Birds database inspired by Birds of Eden Knysna structures
const BIRDS_DB: BirdSpecies[] = [
  {
    id: "macaw",
    name: "Red-Fronted Macaw",
    scientificName: "Ara rubrogenys",
    category: "canopy-climber",
    avgSpeedMps: 7.2,
    boidScale: 1.4,
    color: "#e11d48", // Rose Red
    recommendedMeshApertureMax: 100, // Large bird, won't slip through
    description: "Endangered Bolivian native. Strong climber. Chews steel meshes with heavy beak action."
  },
  {
    id: "turaco",
    name: "Great Blue Turaco",
    scientificName: "Corythaeola cristata",
    category: "understory-forager",
    avgSpeedMps: 4.8,
    boidScale: 1.1,
    color: "#2563eb", // Royal Blue
    recommendedMeshApertureMax: 60,
    description: "Massive forest canopy dweller. Glides and hops gracefully between branches."
  },
  {
    id: "hornbill",
    name: "Silvery-Cheeked Hornbill",
    scientificName: "Bycanistes brevis",
    category: "canopy-climber",
    avgSpeedMps: 6.5,
    boidScale: 1.3,
    color: "#d97706", // Amber yellow
    recommendedMeshApertureMax: 70,
    description: "Highly social African canopy flyer with massive casque. Feeds on forest fruits."
  },
  {
    id: "swift",
    name: "African Swift",
    scientificName: "Apus active",
    category: "high-flyer",
    avgSpeedMps: 11.5,
    boidScale: 0.8,
    color: "#9333ea", // Purple swooper
    recommendedMeshApertureMax: 25, // Small body, slips through loose nets!
    description: "Extreme high speed flyer. Spends days in structural flight without landing."
  },
  {
    id: "pheasant",
    name: "Golden Pheasant",
    scientificName: "Chrysolophus pictus",
    category: "understory-forager",
    avgSpeedMps: 3.5,
    boidScale: 1.0,
    color: "#ea580c", // Bright orange tail
    recommendedMeshApertureMax: 40,
    description: "Colorful ground bird. Prefers running in understory but flies upward if startled."
  },
  {
    id: "ibis",
    name: "Scarlet Ibis",
    scientificName: "Eudocimus ruber",
    category: "high-flyer",
    avgSpeedMps: 6.0,
    boidScale: 1.15,
    color: "#f43f5e", // Scarlet rose
    recommendedMeshApertureMax: 50,
    description: "Flocks in marsh and canopy structures. Incredibly bright red coloration."
  }
];

// Material specifications
const MATERIALS_DB: MeshMaterialSpec[] = [
  {
    id: "carl-stahl",
    name: "Carl Stahl X-TEND AISI 316",
    maker: "Carl Stahl Architektur",
    material: "Stainless Steel Rope gr. 1.4401",
    weightGsm: 420,
    tensileStrengthKpa: 690000,
    transparencyPercent: 93,
    estimatedLifespanYears: 35,
    corrosionResistance: "Absolute",
    birdChewResistance: "Indestructible",
    description: "Zoo-grade woven cable sleeve netting. Non-toxic to plants and bird lifespans."
  },
  {
    id: "carbon-silk",
    name: "Futuristic Ultra-Carbon Silk",
    maker: "AeroSynthetic Corp",
    material: "Graphene Carbon Fibre 3D",
    weightGsm: 45,
    tensileStrengthKpa: 1950000,
    transparencyPercent: 99,
    estimatedLifespanYears: 20,
    corrosionResistance: "Absolute",
    birdChewResistance: "High",
    description: "Hypothetical extreme-tensile woven silk. Nearly 100% invisible, but sensitive to seismic wear."
  },
  {
    id: "synthetic",
    name: "Synthetic PE Knot Net",
    maker: "BudgetNet Ltd",
    material: "Knitted Polyethylene",
    weightGsm: 180,
    tensileStrengthKpa: 120000,
    transparencyPercent: 88,
    estimatedLifespanYears: 8,
    corrosionResistance: "High",
    birdChewResistance: "Low",
    description: "Flexible economy netting. Easily chewable by macaws/parrots; prone to UV decay."
  },
  {
    id: "steel-ring",
    name: "Heavy Stainless Steel Rings",
    maker: "Traditional Forge",
    material: "Woven Chain-Link Standard",
    weightGsm: 980,
    tensileStrengthKpa: 580000,
    transparencyPercent: 82,
    estimatedLifespanYears: 40,
    corrosionResistance: "High",
    birdChewResistance: "Indestructible",
    description: "Extremely heavy traditional metal wire fence. Intrusive silhouette lowers natural look."
  }
];

export default function App() {
  // Master parameters corresponding to SimulationParameters
  const [params, setParams] = useState<SimulationParameters>({
    style: "dome",
    areaSqFt: 75700, // Birds of Eden standard square footage
    peakHeightFt: 180, // Birds of Eden peak height
    materialId: "carl-stahl",
    ropeDiameterMm: 1.5,
    meshApertureMm: 50,
    mastCount: 10,
    windSpeedMph: 24, // gentle breeze default
    snowLoadKpa: 0.0, // none default
    seismicFactor: 0.1,
    selectedBirdIds: ["macaw", "turaco", "hornbill", "ibis"]
  });

  // Output calculated dynamic metrics
  const [metrics, setMetrics] = useState<StressMetrics>({
    totalMeshWeightKg: 0,
    windDragFactor: 0,
    actualTensionKn: 0,
    yieldThresholdKn: 0,
    safetyMargin: 0,
    isSafe: true,
    canopyCoverageSqFt: 0,
    avVolumeCuFt: 0
  });

  const handleApplyPreset = (updates: Partial<SimulationParameters>) => {
    setParams((prev) => ({ ...prev, ...updates }));
  };

  const selectedMaterial = MATERIALS_DB.find((m) => m.id === params.materialId) || MATERIALS_DB[0];
  const activeBirds = BIRDS_DB.filter((b) => params.selectedBirdIds.includes(b.id));

  const toggleBirdId = (id: string) => {
    setParams((prev) => {
      const ids = prev.selectedBirdIds.includes(id)
        ? prev.selectedBirdIds.filter((bid) => bid !== id)
        : [...prev.selectedBirdIds, id];
      return { ...prev, selectedBirdIds: ids };
    });
  };

  const handleResetDefaults = () => {
    setParams({
      style: "dome",
      areaSqFt: 75700,
      peakHeightFt: 180,
      materialId: "carl-stahl",
      ropeDiameterMm: 1.5,
      meshApertureMm: 50,
      mastCount: 10,
      windSpeedMph: 24,
      snowLoadKpa: 0.0,
      seismicFactor: 0.1,
      selectedBirdIds: ["macaw", "turaco", "hornbill", "ibis"],
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans" id="aerosanctuary-app">
      {/* 1. Clean 3-Zone Top Bar */}
      <header className="bg-slate-950/95 border-b border-slate-800/80 sticky top-0 z-50 px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          <a
            href="#aerosanctuary-app"
            className="text-xl font-bold font-display tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            AeroSanctuary
          </a>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400">
            <a href="#aviary-sim-container" className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              Park Arena
            </a>
            <a href="#engineering-hud" className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              Tension HUD
            </a>
            <a href="#carl-stahl-tech" className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              X-TEND Specs
            </a>
            <a href="#gemini-companion" className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              AI Advisor
            </a>
          </nav>

          <button
            onClick={handleResetDefaults}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw size={13} />
            Reset Park
          </button>
        </div>
      </header>

      {/* 2. Architectural Park Sanctuary Context */}
      <section className="bg-slate-900/70 border-b border-slate-800/60 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 text-xs">
          <div className="flex-1 space-y-1.5 max-w-3xl leading-relaxed">
            <div className="flex items-center gap-2 text-[11px] text-emerald-400 font-medium">
              <Compass size={13} />
              <span>Coastal Gorge Free-Flight Park</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">Birds of Eden &amp; Carl Stahl X-TEND Benchmark</span>
            </div>
            <p className="text-slate-300">
              Explore a full-scale free-flight sanctuary aviary blended directly into surrounding coastal woodland terrain. Follow the gravel park trail across the creek footbridge into the timber airlock gatehouse, inspect the elevated canopy boardwalks and external guyed compression pylons, and test live wind, snow, and avian containment physics.
            </p>
          </div>
          <div className="flex items-center gap-3 bg-slate-950 p-3 rounded-lg border border-slate-800 shrink-0">
            <Layers className="text-teal-400 h-5 w-5 shrink-0" />
            <div className="text-[11px] font-mono tabular-nums">
              <div className="text-slate-200 font-semibold">Reference Park Scale</div>
              <div className="text-slate-400">Span: 75,700 sq ft (2.3 ha)</div>
              <div className="text-slate-400">Apex: 180 ft · Gorge Canopy</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Main Bento Dashboard */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Input Panel & Wildlife Selections (Span 5 on large screen) */}
        <div className="lg:col-span-5 space-y-6 flex flex-col justify-start">
          
          {/* Parameters Configuration Box */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2 mb-1 border-b border-slate-800 pb-2">
              <Settings className="text-blue-400 h-4.5 w-4.5" />
              <h2 className="font-bold text-slate-100 text-sm font-display uppercase tracking-wide">Aviary Structural Inputs</h2>
            </div>

            {/* Shape Select */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider font-mono">
                Suspension Architecture Style
              </label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { id: "dome", label: "Single-Span Dome", tip: "Continuous mesh arch" },
                  { id: "arched-tension", label: "Arched Tension Network", tip: "Archways backed net" },
                  { id: "valley-pylon", label: "Valley Pylon Susp.", tip: "Pylons suspend canyon" },
                  { id: "geodesic-web", label: "Geodesic Web Sub", tip: "Triangulated shell" }
                ].map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setParams((prev) => ({ ...prev, style: st.id as AviaryStyle }))}
                    className={`p-2.5 rounded-lg border text-left flex flex-col transition font-medium ${
                      params.style === st.id
                        ? "bg-slate-950 border-teal-500/50 text-slate-100 shadow shadow-teal-500/15"
                        : "bg-slate-950/40 border-slate-850 text-slate-400 hover:border-slate-800 hover:text-slate-200"
                    }`}
                  >
                    <span className="font-semibold block">{st.label}</span>
                    <span className="text-[9px] text-slate-500 mt-1 leading-none">{st.tip}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-slate-800/60 pt-3">
              {/* Footprint Area Slider */}
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="text-slate-400 font-semibold uppercase">Area (Ft&sup2;)</span>
                  <span className="text-teal-400 font-bold">{params.areaSqFt.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min="10000"
                  max="120000"
                  step="2500"
                  value={params.areaSqFt}
                  onChange={(e) => setParams((prev) => ({ ...prev, areaSqFt: Number(e.target.value) }))}
                  className="w-full h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer"
                />
              </div>

              {/* Peak Height Slider */}
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="text-slate-400 font-semibold uppercase">Peak Height (Ft)</span>
                  <span className="text-teal-400 font-bold">{params.peakHeightFt} ft</span>
                </div>
                <input
                  type="range"
                  min="30"
                  max="250"
                  step="5"
                  value={params.peakHeightFt}
                  onChange={(e) => setParams((prev) => ({ ...prev, peakHeightFt: Number(e.target.value) }))}
                  className="w-full h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer"
                />
              </div>
            </div>

            {/* Mesh Net Specifications (Carl Stahl Ropes) */}
            <div className="border-t border-slate-800/60 pt-3.5 space-y-3">
              <div className="text-[11px] text-slate-450 uppercase font-bold tracking-widest font-mono">Mesh Specifications (Carl Stahl)</div>
              
              {/* Material Dropdown */}
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-mono text-slate-500">Mesh Material Vendor Selection</label>
                <select
                  value={params.materialId}
                  onChange={(e) => setParams((prev) => ({ ...prev, materialId: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 py-2 px-2.5 rounded-lg text-slate-200 text-xs focus:ring-1 focus:ring-teal-500"
                >
                  {MATERIALS_DB.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.material})
                    </option>
                  ))}
                </select>
              </div>

              {/* Spec sliders */}
              <div className="grid grid-cols-3 gap-3">
                {/* Rope size */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-slate-500">Rope</span>
                    <strong className="text-slate-300 tabular-nums">{params.ropeDiameterMm.toFixed(1)}mm</strong>
                  </div>
                  <input
                    type="range"
                    min="1.0"
                    max="3.0"
                    step="0.5"
                    value={params.ropeDiameterMm}
                    onChange={(e) => setParams((prev) => ({ ...prev, ropeDiameterMm: Number(e.target.value) }))}
                    className="w-full h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer"
                  />
                </div>

                {/* Aperture */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-slate-500">Mesh</span>
                    <strong className="text-slate-300 tabular-nums">{params.meshApertureMm}mm</strong>
                  </div>
                  <input
                    type="range"
                    min="25"
                    max="100"
                    step="5"
                    value={params.meshApertureMm}
                    onChange={(e) => setParams((prev) => ({ ...prev, meshApertureMm: Number(e.target.value) }))}
                    className="w-full h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer"
                  />
                </div>

                {/* Guyed Pylon Count */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-slate-500">Pylons</span>
                    <strong className="text-slate-300 tabular-nums">{params.mastCount}</strong>
                  </div>
                  <input
                    type="range"
                    min="4"
                    max="20"
                    step="2"
                    value={params.mastCount}
                    onChange={(e) => setParams((prev) => ({ ...prev, mastCount: Number(e.target.value) }))}
                    className="w-full h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Weather Load Simulators */}
            <div className="border-t border-slate-800/60 pt-3.5 space-y-3">
              <div className="text-[11px] text-slate-450 uppercase font-bold tracking-widest font-mono">Simulate Climate Loads</div>
              
              <div className="grid grid-cols-2 gap-4">
                {/* Wind force */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-mono text-slate-500">
                    <span className="flex items-center gap-1">
                      <Wind size={11} className="text-cyan-400" />
                      Wind Gale force
                    </span>
                    <strong className="text-cyan-400">{params.windSpeedMph} MPH</strong>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="120"
                    step="4"
                    value={params.windSpeedMph}
                    onChange={(e) => setParams((prev) => ({ ...prev, windSpeedMph: Number(e.target.value) }))}
                    className="w-full h-1 bg-slate-950 rounded-lg appearance-none"
                  />
                </div>

                {/* Snow accumulation */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-mono text-slate-500">
                    <span className="flex items-center gap-1">
                      <Snowflake size={11} className="text-sky-400" />
                      Snow Load factor
                    </span>
                    <strong className="text-sky-400">{params.snowLoadKpa} kPa</strong>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="5"
                    step="0.5"
                    value={params.snowLoadKpa}
                    onChange={(e) => setParams((prev) => ({ ...prev, snowLoadKpa: Number(e.target.value) }))}
                    className="w-full h-1 bg-slate-950 rounded-lg appearance-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Species Release Control Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm space-y-3.5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-800">
                <h3 className="font-bold text-slate-100 text-sm font-display tracking-wide">Wildlife Population Controls</h3>
                <span className="text-[11px] text-emerald-400 font-mono tabular-nums">
                  {params.selectedBirdIds.length} active species
                </span>
              </div>

              <p className="text-[11px] text-slate-400 leading-tight mb-3">
                Release indigenous and exotic sanctuary species inside the canopy dome. Verify mesh aperture stays smaller than the smallest bird's frame.
              </p>

              <div className="grid grid-cols-2 gap-2.5 max-h-[190px] overflow-y-auto pr-1">
                {BIRDS_DB.map((bird) => {
                  const isReleased = params.selectedBirdIds.includes(bird.id);
                  return (
                    <button
                      key={bird.id}
                      onClick={() => toggleBirdId(bird.id)}
                      className={`p-2.5 rounded-lg border text-left flex flex-col justify-between transition group h-[82px] ${
                        isReleased
                          ? "bg-slate-950 border-emerald-500/40 text-slate-200"
                          : "bg-slate-950/40 border-slate-850 text-slate-500 hover:border-slate-800 hover:text-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="font-semibold text-[11px] tracking-tight truncate max-w-[85%]">{bird.name}</span>
                        <span
                          className={`h-2.5 w-2.5 rounded-sm shrink-0 transition ${
                            isReleased ? "opacity-100" : "opacity-35"
                          }`}
                          style={{ backgroundColor: bird.color }}
                        />
                      </div>
                      
                      <span className="text-[9px] font-mono text-slate-500 block italic leading-none my-1">{bird.scientificName}</span>
                      
                      <div className="flex items-center justify-between mt-auto">
                        <span className="text-[8px] font-mono bg-slate-900 border border-slate-800 px-1 py-0.5 rounded uppercase leading-none text-slate-400">
                          {bird.category.replace("-", " ")}
                        </span>
                        {isReleased ? (
                          <Check size={9} className="text-emerald-400 shrink-0" />
                        ) : (
                          <Plus size={9} className="text-slate-600 group-hover:text-slate-400 shrink-0" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono mt-2 pt-2.5 border-t border-slate-850">
              <Info size={11} className="text-slate-400 shrink-0" />
              <span>Boids physics steering shifts depending on category habitats (e.g. Climbers play low, Swift scales skyward).</span>
            </div>
          </div>
        </div>

        {/* Right Column: Dynamic Visualizer, HUD, specs, and Gemini Advisor (Col Span 7) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          
          {/* Main Visualizer Placed on Target */}
          <AeroVisualizer
            params={params}
            speciesList={BIRDS_DB}
            onMetricsUpdate={(newMetrics) => setMetrics(newMetrics)}
          />

          {/* Dynamic math stress analysis telemetry HUD */}
          <EngineeringHud
            params={params}
            metrics={metrics}
            selectedMaterial={selectedMaterial}
            activeBirds={activeBirds}
          />

          {/* Split layout: Carl Stahl Spec sheets VS Gemini AI Advisor */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Carl Stahl spec details presets */}
            <CarlStahlTech
              params={params}
              onApplyPreset={(presetUpdates) => handleApplyPreset(presetUpdates)}
            />

            {/* AI Assistant advisor block */}
            <GeminiCompanion
              params={params}
              onApplyAIAdvice={(adviceUpdates) => handleApplyPreset(adviceUpdates)}
            />
          </div>
        </div>
      </main>

      {/* 4. Footer credits bar */}
      <footer className="bg-slate-900 border-t border-slate-800 mt-12 py-6 px-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 font-mono text-[10.5px]">
          <div className="flex items-center gap-2">
            <span>AeroSanctuary Platform</span>
            <span className="text-slate-700">|</span>
            <span>All rights reserved &copy; 2026</span>
          </div>
          
          <div className="flex items-center gap-3">
            <span className="text-slate-605">References: Birds of Eden Sanctuary, Carl Stahl Architekts (Zoo Volieren)</span>
            <a 
              href="https://carlstahl-architektur.com/en/produkte-anwendungen/zooanlagen/freiflugvolieren"
              target="_blank"
              rel="noreferrer noopener"
              className="text-teal-400 hover:underline flex items-center gap-1 shrink-0"
            >
              Carl Stahl <ExternalLink size={10} />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
