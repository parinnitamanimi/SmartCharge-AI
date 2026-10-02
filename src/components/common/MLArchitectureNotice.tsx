import React, { useState } from 'react';
import { Cpu, ChevronDown, ChevronUp, BookOpen, Layers, Zap } from 'lucide-react';

export const MLArchitectureNotice: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="rounded-xl border border-cyan-500/20 bg-cyan-950/20 backdrop-blur-sm overflow-hidden text-xs">
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-cyan-500/5 transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <div className="p-1 rounded-md bg-cyan-500/20 text-cyan-400">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <span className="font-semibold text-cyan-300">ML Integration Ready Architecture</span>
            <span className="ml-2 text-slate-400 hidden sm:inline">
              Based on IEEE ICIMA-2026 Research: &quot;Smart EV Charging Scheduler using Machine Learning&quot;
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 text-slate-400">
          <span className="text-[11px] uppercase tracking-wider">{isOpen ? 'Hide Specs' : 'View Specs'}</span>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </div>

      {isOpen && (
        <div className="p-4 pt-1 border-t border-cyan-500/10 text-slate-300 space-y-3">
          <p className="leading-relaxed">
            <strong className="text-white">Research Grounding:</strong> Web-based implementation and software simulation
            inspired by the research architecture published in the <em>8th International Conference on Inventive Material Science and Applications (ICIMA-2026)</em>.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
              <div className="flex items-center gap-1.5 text-cyan-400 font-semibold mb-1">
                <Layers className="w-3.5 h-3.5" />
                <span>Multi-Objective Scoring</span>
              </div>
              <p className="text-slate-400 text-[11px]">
                Deterministic weighted optimization synthesizing battery SOC, dynamic electricity tariffs, grid load profiles, and renewable generation ratios.
              </p>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
              <div className="flex items-center gap-1.5 text-emerald-400 font-semibold mb-1">
                <Zap className="w-3.5 h-3.5" />
                <span>Software CC-CV Simulation</span>
              </div>
              <p className="text-slate-400 text-[11px]">
                Simulates real-world lithium-ion battery electrochemistry with constant current transition into constant voltage saturation.
              </p>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
              <div className="flex items-center gap-1.5 text-amber-400 font-semibold mb-1">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Model Plug-in Interface</span>
              </div>
              <p className="text-slate-400 text-[11px]">
                Current implementation uses a transparent smart scheduling engine. A trained ML model can be connected through the prediction API without changing the user interface.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
