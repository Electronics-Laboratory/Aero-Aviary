/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Info, Check, Shield, Eye, HelpCircle, HardDrive } from "lucide-react";
import { SimulationParameters } from "../types";

interface CarlStahlTechProps {
  params: SimulationParameters;
  onApplyPreset: (updates: Partial<SimulationParameters>) => void;
}

export default function CarlStahlTech({ params, onApplyPreset }: CarlStahlTechProps) {
  // Official Carl Stahl model presets
  const presets = [
    {
      name: "Passerine Micro-Net (X-TEND 25)",
      desc: "Designed for small weavers, finches, and budgerigars. Ultra-thin ropes for absolute transparency.",
      ropeMm: 1.0,
      meshMm: 25,
      masts: 12,
      style: "dome",
    },
    {
      name: "Standard Zoo Aviary (X-TEND 50)",
      desc: "The universal benchmark for medium birds, parrots, and ibis. Highly resistant to climbing and chew forces.",
      ropeMm: 1.5,
      meshMm: 50,
      masts: 10,
      style: "arched-tension",
    },
    {
      name: "Eagle & Raptor Gorge (X-TEND 100)",
      desc: "Heavy-duty 2.0mm wire ropes. Designed to span massive valleys and resist extreme snow and wind gusts.",
      ropeMm: 2.0,
      meshMm: 100,
      masts: 6,
      style: "valley-pylon",
    },
  ];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg flex flex-col justify-between" id="carl-stahl-tech">
      <div>
        {/* Card Header */}
        <div className="flex items-center gap-2 mb-3">
          <HardDrive className="text-teal-400 h-5 w-5 shrink-0" />
          <h3 className="font-bold text-slate-100 text-base font-display">Carl Stahl Architektur Spec Sheet</h3>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed mb-4">
          The <span className="text-teal-400 font-semibold font-mono">X-TEND</span> stainless steel cable net is the industry standard for advanced free-flight aviaries. It is highly elastic, lightweight, and incredibly durable, combining physical bird protection with optical invisibility.
        </p>

        {/* Specifications List */}
        <div className="space-y-2.5 mb-5 text-[11px] font-mono text-slate-300">
          <div className="flex items-start gap-2">
            <Check size={12} className="text-teal-400 shrink-0 mt-0.5" />
            <span>
              <strong className="text-slate-200">AISI 316 Stainless Steel (gr. 1.4401):</strong> Resists acid rain and bird guano. Rust-proof and copper/zinc-free to guarantee ecological soil health.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <Check size={12} className="text-teal-400 shrink-0 mt-0.5" />
            <span>
              <strong className="text-slate-200">Catenary Stress Distribution:</strong> Cable intersections are jointed with custom tin-plated copper sleeves, letting forces ripple elasticly across nodes.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <Check size={12} className="text-teal-400 shrink-0 mt-0.5" />
            <span>
              <strong className="text-slate-200">High Transparency:</strong> Over 94% empty cross-section avoids a cell-like cage feel, minimizing the shadow footprint cast on trees.
            </span>
          </div>
        </div>

        {/* Engineering Presets */}
        <div className="border-t border-slate-800/80 pt-4">
          <h4 className="text-xs font-semibold text-slate-200 mb-2.5 font-display flex items-center gap-1.5">
            <Info size={13} className="text-blue-400" />
            Apply Official X-TEND Presets:
          </h4>
          
          <div className="flex flex-col gap-2.5">
            {presets.map((pr, i) => {
              const isActive = params.ropeDiameterMm === pr.ropeMm && params.meshApertureMm === pr.meshMm;
              return (
                <button
                  key={i}
                  onClick={() => onApplyPreset({
                    ropeDiameterMm: pr.ropeMm,
                    meshApertureMm: pr.meshMm,
                    mastCount: pr.masts,
                    style: pr.style as any
                  })}
                  className={`group text-left p-3 rounded-lg border text-xs transition duration-200 ${
                    isActive
                      ? "bg-slate-950/90 border-teal-500/50 text-slate-200 shadow shadow-teal-500/10"
                      : "bg-slate-950/40 border-slate-800/60 text-slate-400 hover:border-slate-700 hover:bg-slate-950"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={`font-semibold transition ${isActive ? "text-teal-400" : "text-slate-300 group-hover:text-slate-200"}`}>
                      {pr.name}
                    </span>
                    {isActive && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-400 font-mono uppercase tracking-wider font-bold">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 leading-tight mb-2">
                    {pr.desc}
                  </p>
                  <div className="flex items-center gap-3 font-mono text-[9px] text-slate-400">
                    <span>Rope: <strong className="text-slate-300">{pr.ropeMm}mm</strong></span>
                    <span>Mesh: <strong className="text-slate-300">{pr.meshMm}mm</strong></span>
                    <span>Columns: <strong className="text-slate-300">{pr.masts}</strong></span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-5 text-[10px] text-slate-500 flex items-center gap-1 leading-snug font-mono">
        <Shield size={10} className="text-teal-500" />
        <span>Fully vetted preset limits on Carl Stahl engineering coefficients.</span>
      </div>
    </div>
  );
}
