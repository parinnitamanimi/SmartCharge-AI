import React, { useState } from 'react';
import {
  Cpu,
  ChevronDown,
  ChevronUp,
  Thermometer,
  BatteryCharging,
  Activity,
  Link2,
  AlertTriangle,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import { MLModelType, MLPredictionResult } from '../../types';
import { PAPER_BENCHMARKS } from '../../services/mlChargingPredictor';

interface MLPredictionPanelProps {
  mlPrediction: MLPredictionResult;
  selectedModel: MLModelType;
  onSelectModel: (model: MLModelType) => void;
  mlEndpointUrl: string;
  onEndpointUrlChange: (url: string) => void;
  onTestEndpoint: () => void;
  isTestingEndpoint: boolean;
  endpointStatusMsg: string | null;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const MLPredictionPanel: React.FC<MLPredictionPanelProps> = ({
  mlPrediction,
  selectedModel,
  onSelectModel,
  mlEndpointUrl,
  onEndpointUrlChange,
  onTestEndpoint,
  isTestingEndpoint,
  endpointStatusMsg,
}) => {
  const [showFeatures, setShowFeatures] = useState(false);
  const [showApiHook, setShowApiHook] = useState(false);

  const { rawFeatures, engineeredFeatures, rfFallbackEstimate, xgbFallbackEstimate } = mlPrediction;
  const isTrainedApi = mlPrediction.modelMode === 'trained_api_connected';

  return (
    <div className="glass-card p-5 sm:p-6 rounded-2xl border border-slate-800 space-y-5">
      {/* Header + Model Mode Badge */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-white">
              ML Charging Pattern Prediction (RF &amp; XGBoost Architecture)
            </h2>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase border ${
                isTrainedApi
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              {isTrainedApi ? 'Trained Model API Active' : 'Fallback Heuristic Mode'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Predicts station usage/occupancy and temperature-adjusted EV energy consumption (kWh) using the 12+ engineered features from the IEEE study.
          </p>
        </div>

        {/* Model Selector */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelectModel('random_forest')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              selectedModel === 'random_forest'
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            Random Forest
          </button>
          <button
            type="button"
            onClick={() => onSelectModel('xgboost')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              selectedModel === 'xgboost'
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            XGBoost
          </button>
        </div>
      </div>

      {/* Explicit Model Honesty Banner */}
      <div
        className={`p-3 rounded-xl border text-[11px] flex items-start gap-2.5 ${
          isTrainedApi
            ? 'bg-emerald-950/25 border-emerald-500/30 text-emerald-200'
            : 'bg-amber-950/20 border-amber-500/25 text-amber-200/90'
        }`}
      >
        {isTrainedApi ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        )}
        <div className="space-y-0.5">
          <div className="font-semibold">
            {mlPrediction.modelLabel}
          </div>
          <p className="text-slate-300/90 leading-relaxed">{mlPrediction.disclaimer}</p>
        </div>
      </div>

      {/* Live Fallback / API Predictions + Side-by-side RF vs XGBoost Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
            <span>Predicted Station Usage</span>
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-extrabold font-mono text-cyan-300">
              {mlPrediction.predictedStationUsagePct}%
            </span>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                mlPrediction.predictedUsageLevel === 'High'
                  ? 'bg-red-500/20 text-red-300'
                  : mlPrediction.predictedUsageLevel === 'Moderate'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {mlPrediction.predictedUsageLevel}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">
            {isTrainedApi ? 'Trained model inference' : 'Demonstration fallback estimate'}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
            <span>Predicted Energy (Grid Draw)</span>
            <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-extrabold font-mono text-emerald-300">
              {mlPrediction.predictedEnergyKwh} kWh
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              (Net: {rawFeatures.requestedEnergyKwh} kWh)
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">
            Includes {rawFeatures.temperatureC}°C thermal factor ({engineeredFeatures.thermalLossFactor}x)
          </p>
        </div>

        <div
          className={`p-3.5 rounded-xl border ${
            selectedModel === 'random_forest'
              ? 'bg-cyan-950/25 border-cyan-500/40'
              : 'bg-slate-900/80 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
            <span>RF Adapter Output</span>
            <span className="text-[9px] font-mono text-cyan-400">
              {isTrainedApi ? 'API' : 'FALLBACK'}
            </span>
          </div>
          <div className="text-xs font-mono text-white space-y-0.5">
            <div>Usage: {rfFallbackEstimate.usagePct}%</div>
            <div>Energy: {rfFallbackEstimate.energyKwh} kWh</div>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">
            Paper benchmark: 87.25% acc • R² 0.9995*
          </p>
        </div>

        <div
          className={`p-3.5 rounded-xl border ${
            selectedModel === 'xgboost'
              ? 'bg-cyan-950/25 border-cyan-500/40'
              : 'bg-slate-900/80 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
            <span>XGBoost Adapter Output</span>
            <span className="text-[9px] font-mono text-cyan-400">
              {isTrainedApi ? 'API' : 'FALLBACK'}
            </span>
          </div>
          <div className="text-xs font-mono text-white space-y-0.5">
            <div>Usage: {xgbFallbackEstimate.usagePct}%</div>
            <div>Energy: {xgbFallbackEstimate.energyKwh} kWh</div>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">
            Paper benchmark: 85.05% acc • R² 0.9989*
          </p>
        </div>
      </div>

      {/* Published Paper Benchmark Footnote + Expandable Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-[11px]">
        <span className="text-slate-400">
          *Paper-reported metrics on <strong className="text-slate-300">Palo Alto dataset</strong> (reference only, not live web accuracy).
        </span>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowFeatures(!showFeatures)}
            className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-semibold"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{showFeatures ? 'Hide Engineered Features' : 'Inspect 12+ Features'}</span>
            {showFeatures ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowApiHook(!showApiHook)}
            className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-semibold"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{showApiHook ? 'Hide Model API Hook' : 'Connect Trained Model API'}</span>
          </button>
        </div>
      </div>

      {/* Expandable 12+ Paper Features & Feature Engineering Inspector */}
      {showFeatures && (
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <Thermometer className="w-3.5 h-3.5" />
              <span>Input &amp; Engineered Feature Vector (Recommended Slot)</span>
            </h4>
            <span className="text-[10px] font-mono text-slate-400">
              Location Group: {rawFeatures.locationGroup}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] font-mono">
            <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
              <span className="text-slate-500 block text-[10px]">Station</span>
              <span className="text-slate-200 truncate block" title={rawFeatures.stationName}>
                {rawFeatures.stationName}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
              <span className="text-slate-500 block text-[10px]">Location Group</span>
              <span className="text-cyan-300">{rawFeatures.locationGroup}</span>
            </div>
            <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
              <span className="text-slate-500 block text-[10px]">Energy / Duration</span>
              <span className="text-slate-200">
                {rawFeatures.requestedEnergyKwh} kWh / {rawFeatures.chargingDurationHours}h
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
              <span className="text-slate-500 block text-[10px]">Temp / Rate</span>
              <span className="text-slate-200">
                {rawFeatures.temperatureC}°C / ₹{rawFeatures.energyRatePerKwh}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
              <span className="text-slate-500 block text-[10px]">Day / Month / Wkend</span>
              <span className="text-slate-200">
                {DAY_NAMES[rawFeatures.dayOfWeek]} • M{rawFeatures.month} •{' '}
                {rawFeatures.isWeekend ? 'Wknd' : 'Wkday'}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
              <span className="text-slate-500 block text-[10px]">Hours / Overlap / Daily</span>
              <span className="text-slate-200">
                {rawFeatures.startHour}h–{rawFeatures.endHour}h • {rawFeatures.sessionOverlap}/
                {rawFeatures.dailyStationSessions}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono pt-1">
            <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800/80">
              <span className="text-slate-500 block text-[10px]">Cyclical Hour (sin/cos)</span>
              <span className="text-emerald-300">
                {engineeredFeatures.hourSin}, {engineeredFeatures.hourCos}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800/80">
              <span className="text-slate-500 block text-[10px]">Thermal Loss Factor</span>
              <span className="text-amber-300">
                {engineeredFeatures.thermalLossFactor}x (Δ{engineeredFeatures.tempDeviationFromOptimalC}°C)
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800/80">
              <span className="text-slate-500 block text-[10px]">Occupancy Pressure</span>
              <span className="text-cyan-300">
                {engineeredFeatures.occupancyPressureRatio} (Peak: {engineeredFeatures.peakSessionPressure})
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800/80">
              <span className="text-slate-500 block text-[10px]">Rate / kW Ratio</span>
              <span className="text-slate-200">{engineeredFeatures.effectiveRatePerKw}</span>
            </div>
          </div>
        </div>
      )}

      {/* Expandable External ML Inference Endpoint Plug-in */}
      {showApiHook && (
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5 text-xs">
          <div className="font-semibold text-white">
            External Trained RF / XGBoost Inference Endpoint (Optional)
          </div>
          <p className="text-[11px] text-slate-400">
            Point to a FastAPI / scikit-learn / XGBoost microservice accepting{' '}
            <code className="text-cyan-300">POST /predict</code> with raw &amp; engineered features. Leave blank to continue using the transparent fallback estimator.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={mlEndpointUrl}
              onChange={(e) => onEndpointUrlChange(e.target.value)}
              placeholder="e.g. https://your-ml-service.example.com"
              className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
            />
            <button
              type="button"
              onClick={onTestEndpoint}
              disabled={isTestingEndpoint}
              className="px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 font-semibold text-xs transition-all disabled:opacity-50"
            >
              {isTestingEndpoint ? 'Querying...' : 'Query Trained API'}
            </button>
          </div>
          {endpointStatusMsg && (
            <p className="text-[11px] text-slate-300 font-mono">{endpointStatusMsg}</p>
          )}
        </div>
      )}

      {/* Reference Benchmark Summary Strip */}
      <div className="p-3 rounded-xl bg-slate-900/50 border border-slate-800/80 text-[11px] text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span>
          <strong className="text-slate-200">Published IEEE Paper Benchmarks (Reference Only):</strong>{' '}
          {PAPER_BENCHMARKS.datasetName}
        </span>
        <span className="font-mono text-slate-300">
          RF: {PAPER_BENCHMARKS.randomForest.stationUsageAccuracyPct}% / R²{' '}
          {PAPER_BENCHMARKS.randomForest.energyConsumptionR2} | XGB: {PAPER_BENCHMARKS.xgboost.stationUsageAccuracyPct}% / R²{' '}
          {PAPER_BENCHMARKS.xgboost.energyConsumptionR2}
        </span>
      </div>
    </div>
  );
};
