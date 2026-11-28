/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BirdSpecies, MeshMaterialSpec, SimulationParameters, StressMetrics } from "../types";
import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck, Scale, Cpu, Wind, Info, Layers } from "lucide-react";

interface EngineeringHudProps {
  params: SimulationParameters;
  metrics: StressMetrics;
  selectedMaterial: MeshMaterialSpec;
  activeBirds: BirdSpecies[];
}

export default function EngineeringHud({ params, metrics, selectedMaterial, activeBirds }: EngineeringHudProps) {
  // Validate safety status
  const safetyFactor = metrics.safetyMargin;
  let safetyStatus: "safe" | "warning" | "critical" = "safe";
  let statusColor = "text-emerald-400 bg-emerald-500/10 border-emerald-500/20";
  let statusIcon = <ShieldCheck className="text-emerald-400 h-5 w-5" />;
  let statusText = "Structural Integrity Verified";

  if (safetyFactor < 1.4) {
    safetyStatus = "critical";
    statusColor = "text-rose-400 bg-rose-500/10 border-rose-500/20";
    statusIcon = <ShieldAlert className="text-rose-400 h-5 w-5" />;
    statusText = "Load Warning: Critical Structural Tension";
  } else if (safetyFactor < 2.0) {
    safetyStatus = "warning";
    statusColor = "text-amber-400 bg-amber-500/10 border-amber-500/20";
    statusIcon = <AlertTriangle className="text-amber-400 h-5 w-5" />;
    statusText = "Caution: Normal Elastic Safety Limits Reduced";
  }

  // Check escape risk / aperture compatibility
  const slipsThroughBirds = activeBirds.filter(
    (bird) => params.meshApertureMm > bird.recommendedMeshApertureMax
  );

  const hasEscapeRisk = slipsThroughBirds.length > 0;

  // Render metric gauges
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4" id="engineering-hud">
      {/* 1. Structural Load Analysis Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2">
            <Layers className="text-blue-400 h-4 w-4" />
            <h3 className="font-semibold text-slate-200 text-sm font-display">Mesh Tension Math</h3>
          </div>
          <span className="text-[10px] font-mono text-slate-500">REAL-TIME VALUES</span>
        </div>

        <div className="space-y-3.5">
          {/* Mesh weight gauge */}
          <div>
            <div className="flex justify-between text-xs text-slate-400 mb-1">
              <span>Dead Weight Load:</span>
              <span className="font-mono text-slate-200">{metrics.totalMeshWeightKg.toLocaleString()} kg</span>
            </div>
            <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
              <div
                className="bg-blue-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, (metrics.totalMeshWeightKg / 30000) * 100)}%` }}
              />
            </div>
          </div>

          {/* Wind drag coefficient */}
          <div className="flex justify-between items-center text-xs">
            <span className="text-slate-400">Mesh Solid Solidity (Cd):</span>
            <span className="font-mono text-slate-300">
              {metrics.windDragFactor} ({Math.round((1 - metrics.windDragFactor) * 100)}% transparent)
            </span>
          </div>

          {/* Tension calculation vs Safety limit */}
          <div>
            <div className="flex justify-between text-xs text-slate-400 mb-1">
              <span>Tensile Strain Force:</span>
              <span className="font-mono text-slate-200">{metrics.actualTensionKn} kN</span>
            </div>
            <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  safetyStatus === "critical"
                    ? "bg-rose-500"
                    : safetyStatus === "warning"
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}
                style={{ width: `${Math.min(100, (metrics.actualTensionKn / metrics.yieldThresholdKn) * 100)}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 mt-1 font-mono">
              <span>0 kN</span>
              <span>Yield Point: {metrics.yieldThresholdKn} kN</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Structural Integrity & Regulatory Status */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2">
            <Scale className="text-teal-400 h-4 w-4" />
            <h3 className="font-semibold text-slate-200 text-sm font-display">Safety Factor Gages</h3>
          </div>
          <span className="text-[10px] font-mono text-teal-500 uppercase tracking-wider">Status Checked</span>
        </div>

        {/* Big safety factor layout */}
        <div className="flex items-center gap-4 my-2">
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-center min-w-[85px]">
            <span className="text-xs text-slate-500 block font-mono">FACTOR</span>
            <span className={`text-2xl font-bold font-mono tracking-tighter ${
              safetyStatus === "critical" ? "text-rose-400" : safetyStatus === "warning" ? "text-amber-400" : "text-emerald-400"
            }`}>
              {metrics.safetyMargin}x
            </span>
          </div>

          <div className="flex flex-col gap-1 text-xs">
            <span className="font-semibold text-slate-200">{statusText}</span>
            <span className="text-slate-400 leading-tight">
              {safetyStatus === "safe" 
                ? "This aviary structure comfortably withstands the active gravity and wind loads." 
                : safetyStatus === "warning"
                ? "Moderate load strain. Increase rope diameter or reduce dome height."
                : "URGENT: Stress force exceeds safety margin limits! Structural failure imminent under simulated storm loads."}
            </span>
          </div>
        </div>

        {/* Dynamic Warning box */}
        <div className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs font-medium leading-tight ${statusColor}`}>
          {statusIcon}
          <span>Safety Standard Factor: {metrics.safetyMargin >= 1.8 ? "APPROVED (Zoo Grade ≥ 1.8)" : "VIOLATION (Substandard < 1.8)"}</span>
        </div>
      </div>

      {/* 3. Avian Escaping & Security Warnings */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2">
            <Cpu className="text-amber-400 h-4 w-4" />
            <h3 className="font-semibold text-slate-200 text-sm font-display">Aperture Escape Risk</h3>
          </div>
          <span className="text-[10px] font-mono text-amber-500">ZOO AUDIT</span>
        </div>

        <div className="space-y-2">
          {hasEscapeRisk ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-start gap-2 text-xs bg-rose-500/10 border border-rose-500/20 text-rose-400 p-2.5 rounded-lg leading-tight">
                <AlertTriangle size={18} className="shrink-0 text-rose-500 mt-0.5" />
                <div>
                  <span className="font-bold block mb-0.5">ESCAPE RISK WARNING</span>
                  Mesh spacing is set to <span className="font-bold underline">{params.meshApertureMm}mm</span>. The following active species will slip through and escape:
                </div>
              </div>
              <div className="max-h-[70px] overflow-y-auto pl-1">
                {slipsThroughBirds.map((b) => (
                  <div key={b.id} className="text-[11px] text-slate-300 font-mono flex items-center gap-1.5 py-0.5">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: b.color }} />
                    <span className="font-semibold">{b.name}</span>
                    <span className="text-slate-500 text-[10px]">
                      (Needs Mesh &le; {b.recommendedMeshApertureMax}mm)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2 text-xs bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-3 rounded-lg leading-snug">
              <CheckCircle2 size={18} className="shrink-0 text-emerald-400 mt-0.5" />
              <div>
                <span className="font-bold block mb-0.5">100% SECURE CONTAINMENT</span>
                Every currently released species contains a body frame wider than the selected {params.meshApertureMm}mm aperture net.
              </div>
            </div>
          )}
        </div>

        {/* Footnote information */}
        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono mt-1">
          <Info size={11} className="text-slate-400" />
          <span>Calculated using active Carl Stahl parameters.</span>
        </div>
      </div>
    </div>
  );
}
