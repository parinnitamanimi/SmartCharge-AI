import React, { useState, useEffect } from 'react';
import {
  BatteryCharging,
  Zap,
  Sliders,
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Save,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BatteryCard } from '../../components/common/BatteryCard';
import { ChargerType, ChargingUrgency, EVProfile } from '../../types';

export const EVProfilePage: React.FC = () => {
  const { evProfile, updateEVProfile } = useAuth();

  const [vehicleName, setVehicleName] = useState('');
  const [batteryCapacity, setBatteryCapacity] = useState<number>(40.5);
  const [currentSOC, setCurrentSOC] = useState<number>(35);
  const [targetSOC, setTargetSOC] = useState<number>(90);
  const [maxChargingPower, setMaxChargingPower] = useState<number>(50);
  const [chargerType, setChargerType] = useState<ChargerType>('DC Fast');
  const [batteryVoltage, setBatteryVoltage] = useState<number>(400);
  const [preferredChargingTime, setPreferredChargingTime] = useState('22:00');
  const [requiredDepartureTime, setRequiredDepartureTime] = useState('07:30');
  const [chargingUrgency, setChargingUrgency] = useState<ChargingUrgency>('normal');

  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync state when evProfile loads
  useEffect(() => {
    if (evProfile) {
      setVehicleName(evProfile.vehicleName);
      setBatteryCapacity(evProfile.batteryCapacity);
      setCurrentSOC(evProfile.currentSOC);
      setTargetSOC(evProfile.targetSOC);
      setMaxChargingPower(evProfile.maxChargingPower);
      setChargerType(evProfile.chargerType);
      setBatteryVoltage(evProfile.batteryVoltage || 400);
      setPreferredChargingTime(evProfile.preferredChargingTime || '22:00');
      setRequiredDepartureTime(evProfile.requiredDepartureTime || '07:30');
      setChargingUrgency(evProfile.chargingUrgency || 'normal');
    }
  }, [evProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    // Validation
    if (currentSOC < 0 || currentSOC > 100) {
      setErrorMsg('Current SOC must be between 0% and 100%.');
      return;
    }
    if (targetSOC < 0 || targetSOC > 100) {
      setErrorMsg('Target SOC must be between 0% and 100%.');
      return;
    }
    if (targetSOC <= currentSOC) {
      setErrorMsg('Target SOC must be greater than current SOC.');
      return;
    }
    if (batteryCapacity <= 0) {
      setErrorMsg('Battery capacity must be greater than 0 kWh.');
      return;
    }
    if (maxChargingPower <= 0) {
      setErrorMsg('Max charging power must be greater than 0 kW.');
      return;
    }

    setSaving(true);
    try {
      await updateEVProfile({
        vehicleName,
        batteryCapacity,
        currentSOC,
        targetSOC,
        maxChargingPower,
        chargerType,
        batteryVoltage,
        preferredChargingTime,
        requiredDepartureTime,
        chargingUrgency,
      });
      setSuccessMsg('EV parameters and battery telemetry updated successfully!');
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update EV profile');
    } finally {
      setSaving(false);
    }
  };

  // Preview object for real-time visualization as user slides/types
  const livePreviewProfile: EVProfile = {
    evId: evProfile?.evId || 'preview',
    userId: evProfile?.userId || '',
    vehicleName,
    batteryCapacity,
    currentSOC,
    targetSOC,
    maxChargingPower,
    chargerType,
    batteryVoltage,
    preferredChargingTime,
    requiredDepartureTime,
    chargingUrgency,
    updatedAt: new Date().toISOString(),
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <span>Electric Vehicle Profile &amp; Battery Telemetry</span>
        </h1>
        <p className="text-xs text-slate-400">
          Configure battery capacity, state of charge, onboard charger limits, and travel schedules
        </p>
      </div>

      {/* Live Preview Card */}
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
          Live Telemetry Preview
        </h2>
        <BatteryCard evProfile={livePreviewProfile} />
      </div>

      {/* Edit Form */}
      <div className="glass-panel p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-xl">
        {successMsg && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Vehicle Name / Model</label>
              <input
                type="text"
                required
                value={vehicleName}
                onChange={(e) => setVehicleName(e.target.value)}
                placeholder="e.g. Tata Nexon EV Max"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Standard Charger Interface</label>
              <select
                value={chargerType}
                onChange={(e) => setChargerType(e.target.value as ChargerType)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-500"
              >
                <option value="DC Fast">DC Fast (CCS2)</option>
                <option value="DC Ultra Fast">DC Ultra Fast (350A)</option>
                <option value="AC Fast">AC Fast (Type 2 - 22kW)</option>
                <option value="AC Slow">AC Slow (Single Phase 15A)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Usable Battery Capacity (kWh)</label>
              <input
                type="number"
                step="0.1"
                min="5"
                max="200"
                required
                value={batteryCapacity}
                onChange={(e) => setBatteryCapacity(parseFloat(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Max Vehicle Ingestion Rate (kW)</label>
              <input
                type="number"
                min="3"
                max="350"
                required
                value={maxChargingPower}
                onChange={(e) => setMaxChargingPower(parseInt(e.target.value, 10) || 0)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Nominal Battery Pack Voltage (V)</label>
              <input
                type="number"
                min="48"
                max="1000"
                required
                value={batteryVoltage}
                onChange={(e) => setBatteryVoltage(parseInt(e.target.value, 10) || 400)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Charging Priority / Urgency</label>
              <select
                value={chargingUrgency}
                onChange={(e) => setChargingUrgency(e.target.value as ChargingUrgency)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-500"
              >
                <option value="normal">Normal (Equilibrium Cost &amp; Load)</option>
                <option value="high">High (Charge Promptly)</option>
                <option value="urgent">Urgent (Immediate Unconstrained)</option>
                <option value="low">Low (Maximum Off-Peak Shift)</option>
              </select>
            </div>
          </div>

          {/* Interactive SOC Sliders */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" />
              <span>Interactive SOC Targets</span>
            </h3>

            {/* Current SOC Slider */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">Current Battery SOC</span>
                <span className="font-mono font-bold text-cyan-400">{currentSOC}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="95"
                value={currentSOC}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setCurrentSOC(val);
                  if (targetSOC <= val) {
                    setTargetSOC(Math.min(100, val + 10));
                  }
                }}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            {/* Target SOC Slider */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">Target Battery SOC</span>
                <span className="font-mono font-bold text-emerald-400">{targetSOC}%</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                value={targetSOC}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (val > currentSOC) {
                    setTargetSOC(val);
                  }
                }}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>
          </div>

          {/* Schedule Window Preferences */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Preferred Charging Start Window
              </label>
              <input
                type="time"
                value={preferredChargingTime}
                onChange={(e) => setPreferredChargingTime(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Mandatory Departure Deadline
              </label>
              <input
                type="time"
                value={requiredDepartureTime}
                onChange={(e) => setRequiredDepartureTime(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="py-2.5 px-6 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/20 transition-all flex items-center gap-2 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving Telemetry...' : 'Save EV Settings'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
