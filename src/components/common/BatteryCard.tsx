import React from 'react';
import { BatteryCharging, Zap, Clock, ShieldCheck, ArrowRight } from 'lucide-react';
import { EVProfile } from '../../types';
import { calculateRequiredEnergy, estimateChargingDuration } from '../../services/smartScheduler';

interface BatteryCardProps {
  evProfile: EVProfile | null;
  onEditClick?: () => void;
}

export const BatteryCard: React.FC<BatteryCardProps> = ({ evProfile, onEditClick }) => {
  if (!evProfile) {
    return (
      <div className="glass-card p-6 rounded-2xl border border-cyan-500/20 text-center">
        <p className="text-slate-400">No EV Profile configured yet.</p>
      </div>
    );
  }

  const requiredEnergy = calculateRequiredEnergy(
    evProfile.batteryCapacity,
    evProfile.currentSOC,
    evProfile.targetSOC
  );

  const durationHours = estimateChargingDuration(
    requiredEnergy,
    evProfile.maxChargingPower || 50
  );

  const hours = Math.floor(durationHours);
  const minutes = Math.round((durationHours - hours) * 60);

  // SOC status colors
  const getSOCColor = (soc: number) => {
    if (soc <= 20) return 'from-red-500 to-amber-500';
    if (soc <= 50) return 'from-amber-500 to-cyan-500';
    return 'from-cyan-500 to-emerald-400';
  };

  return (
    <div className="glass-panel p-6 rounded-2xl relative overflow-hidden border border-cyan-500/30 shadow-xl shadow-cyan-950/20">
      {/* Background glow accent */}
      <div className="absolute -top-12 -right-12 w-48 h-48 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
            <BatteryCharging className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white tracking-wide">{evProfile.vehicleName}</h3>
            <p className="text-xs text-slate-400">
              {evProfile.batteryCapacity} kWh Pack • {evProfile.chargerType} • {evProfile.maxChargingPower} kW Max
            </p>
          </div>
        </div>

        {onEditClick && (
          <button
            onClick={onEditClick}
            className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-400 hover:text-cyan-300 border border-cyan-500/20 flex items-center gap-1 transition-all"
          >
            <span>Edit EV</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Visual Battery Bar */}
      <div className="space-y-2 mb-6">
        <div className="flex justify-between items-baseline">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Current State of Charge (SOC)
          </span>
          <span className="text-2xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-emerald-400 font-mono">
            {evProfile.currentSOC}%
          </span>
        </div>

        {/* Battery Container graphic */}
        <div className="relative w-full h-7 bg-slate-900/90 rounded-lg p-1 border border-slate-700/80 shadow-inner flex items-center">
          <div
            className={`h-full rounded-md bg-gradient-to-r ${getSOCColor(
              evProfile.currentSOC
            )} transition-all duration-700 shadow-md relative`}
            style={{ width: `${Math.min(100, Math.max(5, evProfile.currentSOC))}%` }}
          >
            {/* Shimmer line */}
            <div className="absolute inset-0 bg-white/10 rounded-md" />
          </div>

          {/* Target marker indicator */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-emerald-400 z-10 flex flex-col items-center justify-start pointer-events-none"
            style={{ left: `${evProfile.targetSOC}%` }}
            title={`Target: ${evProfile.targetSOC}%`}
          >
            <div className="w-2 h-2 -mt-1 bg-emerald-400 rotate-45" />
          </div>
        </div>

        <div className="flex justify-between text-[11px] text-slate-500 font-mono">
          <span>0%</span>
          <span className="text-emerald-400 font-semibold">Target: {evProfile.targetSOC}%</span>
          <span>100%</span>
        </div>
      </div>

      {/* Numerical Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800">
        <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs mb-1">
            <Zap className="w-3.5 h-3.5 text-cyan-400" />
            <span>Target SOC</span>
          </div>
          <div className="text-base font-bold text-white font-mono">{evProfile.targetSOC}%</div>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs mb-1">
            <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
            <span>Required Energy</span>
          </div>
          <div className="text-base font-bold text-emerald-300 font-mono">
            {requiredEnergy} <span className="text-xs font-normal text-slate-400">kWh</span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs mb-1">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>Est. Duration</span>
          </div>
          <div className="text-base font-bold text-white font-mono">
            {hours > 0 ? `${hours}h ` : ''}
            {minutes}m
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs mb-1">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
            <span>Urgency</span>
          </div>
          <div className="text-xs font-bold uppercase tracking-wider text-cyan-300 mt-1">
            {evProfile.chargingUrgency}
          </div>
        </div>
      </div>
    </div>
  );
};
