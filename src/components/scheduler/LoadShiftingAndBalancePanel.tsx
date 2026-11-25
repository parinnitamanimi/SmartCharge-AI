import React from 'react';
import {
  TrendingDown,
  Activity,
  MapPin,
  CheckCircle2,
  ArrowRight,
  Zap,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import { ChargingStation, ScheduleResearchSummary, SmartScheduleSlot } from '../../types';

interface LoadShiftingAndBalancePanelProps {
  slots: SmartScheduleSlot[];
  researchSummary: ScheduleResearchSummary;
  selectedStationId?: string;
  stations: ChargingStation[];
  onSelectStation: (station: ChargingStation) => void;
}

export const LoadShiftingAndBalancePanel: React.FC<LoadShiftingAndBalancePanelProps> = ({
  slots,
  researchSummary,
  selectedStationId,
  stations,
  onSelectStation,
}) => {
  const loadComparisonData = slots.map((s) => ({
    time: s.timeString,
    beforeMw: s.beforeSchedulingLoadMw ?? s.gridLoadMw,
    afterMw: s.afterSchedulingLoadMw ?? s.gridLoadMw,
    period: s.periodClassification,
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Peak (4 PM-9 PM) vs Off-Peak (12 AM-6 AM) Load Shifting Chart */}
      <div className="lg:col-span-7 glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-emerald-400" />
              <span>Peak (4 PM–9 PM) to Off-Peak (12 AM–6 AM) Load Shifting</span>
            </h3>
            <p className="text-xs text-slate-400">
              Grid load comparison before vs after intelligent rescheduling across 24-hour demand periods
            </p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 self-start">
            -{researchSummary.peakLoadReductionMw} MW ({researchSummary.peakLoadReductionPct}% Peak Cut)
          </span>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Before Peak</span>
            <span className="text-sm font-extrabold font-mono text-red-400">
              {researchSummary.beforePeakMw} MW
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">After Scheduling</span>
            <span className="text-sm font-extrabold font-mono text-emerald-400">
              {researchSummary.afterPeakMw} MW
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Peak Reduction</span>
            <span className="text-sm font-extrabold font-mono text-cyan-300">
              {researchSummary.peakLoadReductionPct}%
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Off-Peak Share</span>
            <span className="text-sm font-extrabold font-mono text-emerald-300">
              {researchSummary.offPeakEnergySharePct}%
            </span>
          </div>
        </div>

        {/* Before vs After Chart */}
        <div className="h-60 w-full pt-1">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={loadComparisonData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="beforeSchedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="afterSchedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} />
              <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#10b981',
                  borderRadius: '8px',
                  fontSize: '11px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Area
                type="monotone"
                dataKey="beforeMw"
                name="Before AI Scheduling (MW)"
                stroke="#f43f5e"
                fill="url(#beforeSchedGrad)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="afterMw"
                name="After AI Scheduling (MW)"
                stroke="#10b981"
                fill="url(#afterSchedGrad)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-400" />
            <span>Peak Window: 4 PM–9 PM (16:00–21:00)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Off-Peak Target: 12 AM–6 AM (00:00–06:00)</span>
          </span>
        </div>
      </div>

      {/* Right: Station & Location-Group Load Balancing */}
      <div className="lg:col-span-5 glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            <span>Station &amp; Location-Group Load Balancing</span>
          </h3>
          <p className="text-xs text-slate-400">
            Distributes charging sessions evenly across spatial location groups using predicted usage
          </p>
        </div>

        <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
          {researchSummary.stationLoadBalancing.map((item) => {
            const isSelected = item.stationId === selectedStationId;
            const matchedStation = stations.find((s) => s.stationId === item.stationId);

            return (
              <div
                key={item.stationId}
                className={`p-3 rounded-xl border text-xs transition-all ${
                  isSelected
                    ? 'bg-cyan-500/10 border-cyan-500/40'
                    : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-white truncate">{item.stationName}</span>
                      {item.recommendedForBalancing && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                      <span className="inline-flex items-center gap-1 text-cyan-300">
                        <MapPin className="w-3 h-3" />
                        {item.locationGroup}
                      </span>
                      <span>• {item.availableSlots}/{item.totalSlots} bays</span>
                      <span>• {item.chargingPower} kW</span>
                      {typeof item.distanceKm === 'number' && (
                        <span>• {item.distanceKm} km</span>
                      )}
                    </div>
                  </div>

                  {matchedStation && !isSelected ? (
                    <button
                      type="button"
                      onClick={() => onSelectStation(matchedStation)}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-cyan-500/20 text-cyan-300 border border-slate-700 hover:border-cyan-500/40 text-[10px] font-semibold flex items-center gap-1 shrink-0 transition-all"
                    >
                      <span>Use</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  ) : isSelected ? (
                    <span className="px-2 py-0.5 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold shrink-0">
                      Active
                    </span>
                  ) : null}
                </div>

                {/* Usage + Load-Share Progress */}
                <div className="mt-2.5 grid grid-cols-2 gap-3 text-[10px] font-mono">
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Pred. Usage</span>
                      <span
                        className={
                          item.predictedUsagePct >= 70
                            ? 'text-red-400'
                            : item.predictedUsagePct >= 45
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                        }
                      >
                        {item.predictedUsagePct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          item.predictedUsagePct >= 70
                            ? 'bg-red-400'
                            : item.predictedUsagePct >= 45
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        }`}
                        style={{ width: `${item.predictedUsagePct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Balanced Share</span>
                      <span className="text-cyan-300 flex items-center gap-0.5">
                        <Zap className="w-2.5 h-2.5" />
                        {item.assignedSharePct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-cyan-400"
                        style={{ width: `${Math.min(100, item.assignedSharePct * 3)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
