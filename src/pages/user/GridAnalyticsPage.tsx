import React, { useState, useEffect } from 'react';
import {
  Activity,
  Zap,
  TrendingDown,
  Sun,
  Wind,
  ShieldCheck,
  Layers,
  ArrowRight,
  Info,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { GridHourRecord } from '../../types';
import { INITIAL_GRID_24H_DATA } from '../../services/demoData';

export const GridAnalyticsPage: React.FC = () => {
  const [gridData, setGridData] = useState<GridHourRecord[]>(INITIAL_GRID_24H_DATA);
  const [loading, setLoading] = useState(true);
  const [compareMode, setCompareMode] = useState<'both' | 'immediate' | 'smart'>('both');

  useEffect(() => {
    async function loadGrid() {
      try {
        const snap = await getDocs(collection(db, 'gridData'));
        if (!snap.empty) {
          const loaded = snap.docs.map((d) => d.data() as GridHourRecord);
          loaded.sort((a, b) => a.hour - b.hour);
          setGridData(loaded);
        }
      } catch (err) {
        console.warn('Using baseline grid profile:', err);
      } finally {
        setLoading(false);
      }
    }
    loadGrid();
  }, []);

  // Compute peak load metrics
  const immediatePeak = Math.max(
    ...gridData.map((g) => g.baseDemandMw + g.evDemandImmediateMw)
  );
  const smartPeak = Math.max(
    ...gridData.map((g) => g.baseDemandMw + g.evDemandSmartMw)
  );
  const peakReductionMw = Number((immediatePeak - smartPeak).toFixed(1));
  const peakReductionPct = Number(((peakReductionMw / immediatePeak) * 100).toFixed(1));

  // Shifted energy calculation
  const totalShiftedMw = gridData.reduce((acc, curr) => {
    return acc + Math.max(0, curr.evDemandImmediateMw - curr.evDemandSmartMw);
  }, 0);

  const formattedChartData = gridData.map((g) => {
    const timeLabel = `${g.hour.toString().padStart(2, '0')}:00`;
    return {
      time: timeLabel,
      baseDemand: g.baseDemandMw,
      immediateLoad: Number((g.baseDemandMw + g.evDemandImmediateMw).toFixed(1)),
      smartLoad: Number((g.baseDemandMw + g.evDemandSmartMw).toFixed(1)),
      evImmediate: g.evDemandImmediateMw,
      evSmart: g.evDemandSmartMw,
      solar: g.solarMw,
      wind: g.windMw,
      price: g.electricityPriceKwh,
    };
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Activity className="w-6 h-6 text-cyan-400" />
            <span>Grid Analytics &amp; Load Shifting Simulation</span>
          </h1>
          <p className="text-xs text-slate-400">
            Simulated 24-hour power network profile evaluating peak shaving and renewable solar/wind integration
          </p>
        </div>

        {/* Comparison toggle */}
        <div className="flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5 text-xs">
          <button
            onClick={() => setCompareMode('both')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
              compareMode === 'both' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400'
            }`}
          >
            Overlay Comparison
          </button>
          <button
            onClick={() => setCompareMode('immediate')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
              compareMode === 'immediate' ? 'bg-red-500/20 text-red-300' : 'text-slate-400'
            }`}
          >
            Immediate Charging
          </button>
          <button
            onClick={() => setCompareMode('smart')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
              compareMode === 'smart' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400'
            }`}
          >
            Smart Scheduled
          </button>
        </div>
      </div>

      {/* Mandatory Simulation Badge */}
      <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs text-slate-400 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
        <div>
          <strong className="text-white">Software Simulation Data: </strong>
          All values displayed on this page are software simulations generated in accordance with the ICIMA-2026 IEEE research architecture.
          Peak shaving represents theoretical transformer headroom preservation.
        </div>
      </div>

      {/* High-level KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
            Peak Demand (Immediate)
          </span>
          <div className="text-2xl font-extrabold text-red-400 font-mono">{immediatePeak} MW</div>
          <span className="text-[10px] text-slate-500 font-mono">Evening coincidence peak</span>
        </div>

        <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
            Peak Demand (Smart)
          </span>
          <div className="text-2xl font-extrabold text-emerald-400 font-mono">{smartPeak} MW</div>
          <span className="text-[10px] text-emerald-500/80 font-mono">
            {peakReductionPct}% Shaved
          </span>
        </div>

        <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
            Shifted Off-Peak Energy
          </span>
          <div className="text-2xl font-extrabold text-cyan-300 font-mono">{totalShiftedMw} MWh</div>
          <span className="text-[10px] text-slate-500 font-mono">24h shifted EV load</span>
        </div>

        <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
            Transformer Stress Drop
          </span>
          <div className="text-2xl font-extrabold text-purple-400 font-mono">
            -{peakReductionMw} MW
          </div>
          <span className="text-[10px] text-slate-500 font-mono">Avoided capacity overload</span>
        </div>
      </div>

      {/* Main Comparison Chart */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              24-Hour Network Load Curve: Immediate vs Smart Scheduled Charging
            </h3>
            <p className="text-xs text-slate-400">
              Corresponds to Figure 16 (Peak shaving &amp; load shifting profile)
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-red-400 inline-block"></span>
              <span className="text-slate-300">Immediate Charging Peak</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-emerald-400 inline-block"></span>
              <span className="text-slate-300">Smart Scheduled Load</span>
            </span>
          </div>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={formattedChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="immediateGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f87171" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#f87171" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="smartGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#34d399" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#34d399" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} />
              <YAxis stroke="#64748b" tick={{ fontSize: 10 }} domain={['dataMin - 30', 'dataMax + 20']} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#0284c7',
                  borderRadius: '8px',
                  fontSize: '11px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Area
                type="monotone"
                dataKey="baseDemand"
                name="Base Commercial & Residential (MW)"
                stroke="#64748b"
                fill="transparent"
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
              {(compareMode === 'both' || compareMode === 'immediate') && (
                <Area
                  type="monotone"
                  dataKey="immediateLoad"
                  name="Total Grid with Immediate EV Load (MW)"
                  stroke="#ef4444"
                  fill="url(#immediateGrad)"
                  strokeWidth={2}
                />
              )}
              {(compareMode === 'both' || compareMode === 'smart') && (
                <Area
                  type="monotone"
                  dataKey="smartLoad"
                  name="Total Grid with Smart Scheduled EV Load (MW)"
                  stroke="#10b981"
                  fill="url(#smartGrad)"
                  strokeWidth={2.5}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Renewable Solar & Wind Generation Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Sun className="w-4 h-4 text-amber-400" />
              <Wind className="w-4 h-4 text-cyan-400" />
              <span>Renewable Generation Profile (Solar &amp; Wind MW)</span>
            </h3>
            <span className="text-[10px] font-mono text-slate-400">Hourly Yield</span>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={formattedChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 9 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 9 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#38bdf8',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="solar" name="Solar PV (MW)" fill="#f59e0b" stackId="ren" />
                <Bar dataKey="wind" name="Wind Turbines (MW)" fill="#06b6d4" stackId="ren" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Load Shifting Distribution Analysis */}
        <div className="glass-card p-5 rounded-2xl border border-slate-800 flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Research Impact &amp; Environmental Assessment
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Analysis based on ICIMA-2026 Paper: Section II-B &amp; III-E
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-cyan-400 font-bold block mb-1">Peak Demand Mitigation</span>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                By postponing non-essential EV charging beyond the 18:00 - 22:00 peak hours, the smart scheduler avoids substations exceeding their thermal ratings without requiring capital-intensive grid upgrades.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-emerald-400 font-bold block mb-1">Renewable Energy Absorption</span>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Surplus midday solar and late-night wind power are prioritized, increasing clean energy utilization by over 35% compared to uncontrolled plug-in behavior.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-amber-400 font-bold block mb-1">Dynamic Tariff Elasticity</span>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Time-of-use tariffs incentivize consumers to charge during low-cost valleys, reducing average fleet operating expenses while preserving driver departure deadlines.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
