import React, { useState } from 'react';
import { Cpu, ChevronDown, ChevronUp, BookOpen, Layers, Zap } from 'lucide-react';
import { PAPER_BENCHMARKS } from '../../services/mlChargingPredictor';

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
            <span className="font-semibold text-cyan-300">
              ML-Ready Architecture (RF &amp; XGBoost Adapter • Fallback Mode Active)
            </span>
            <span className="ml-2 text-slate-400 hidden sm:inline">
              Based on IEEE Research: &quot;{PAPER_BENCHMARKS.paperTitle}&quot;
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
            <strong className="text-white">Research Grounding &amp; Model Honesty:</strong> Implements the
            12-step charging scheduler, Peak (4 PM–9 PM) to Off-Peak (12 AM–6 AM) load shifting, ±2-hour
            rescheduling, and 12+ engineered features from <em>&quot;{PAPER_BENCHMARKS.paperTitle}&quot;</em>.
            Because trained Palo Alto Random Forest / XGBoost binary weights are not bundled in the browser,
            live predictions run via a <strong className="text-amber-300">transparent physics-informed fallback engine</strong> until an external inference API is connected.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
              <div className="flex items-center gap-1.5 text-cyan-400 font-semibold mb-1">
                <Layers className="w-3.5 h-3.5" />
                <span>Feature Engineering Pipeline</span>
              </div>
              <p className="text-slate-400 text-[11px]">
                Synthesizes station group, energy rate, duration, temperature thermal deviation, day/month/weekend flags, cyclical hour sin/cos, session overlap, and daily session counts.
              </p>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
              <div className="flex items-center gap-1.5 text-emerald-400 font-semibold mb-1">
                <Zap className="w-3.5 h-3.5" />
                <span>Published Paper Benchmarks</span>
              </div>
              <p className="text-slate-400 text-[11px]">
                Reference only (Palo Alto dataset): RF usage acc {PAPER_BENCHMARKS.randomForest.stationUsageAccuracyPct}% (R² {PAPER_BENCHMARKS.randomForest.energyConsumptionR2}), XGBoost usage acc {PAPER_BENCHMARKS.xgboost.stationUsageAccuracyPct}% (R² {PAPER_BENCHMARKS.xgboost.energyConsumptionR2}).
              </p>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
              <div className="flex items-center gap-1.5 text-amber-400 font-semibold mb-1">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Trained Model Plug-in API</span>
              </div>
              <p className="text-slate-400 text-[11px]">
                Configure <code className="text-cyan-300">VITE_ML_INFERENCE_URL</code> or test a live FastAPI/ONNX endpoint directly inside the Smart Scheduler to swap fallback heuristics for trained RF/XGBoost inference.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

