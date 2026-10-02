import React, { useState } from 'react';
import {
  Calculator,
  Zap,
  TrendingDown,
  Layers,
  ArrowRight,
  BatteryCharging,
  DollarSign,
  Info,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const CostCalculatorPage: React.FC = () => {
  const { evProfile } = useAuth();

  const [batteryCapacity, setBatteryCapacity] = useState<number>(evProfile?.batteryCapacity || 40.5);
  const [currentSOC, setCurrentSOC] = useState<number>(evProfile?.currentSOC || 25);
  const [targetSOC, setTargetSOC] = useState<number>(evProfile?.targetSOC || 90);
  const [efficiency, setEfficiency] = useState<number>(0.92); // 92% default
  const [pricePerKwh, setPricePerKwh] = useState<number>(11.5);

  // Calculations
  const requiredEnergy =
    targetSOC > currentSOC
      ? Number(((batteryCapacity * (targetSOC - currentSOC)) / 100).toFixed(2))
      : 0;

  const energyFromGrid =
    efficiency > 0 ? Number((requiredEnergy / efficiency).toFixed(2)) : 0;

  const energyLosses = Number((energyFromGrid - requiredEnergy).toFixed(2));
  const estimatedCost = Number((energyFromGrid * pricePerKwh).toFixed(2));

  // Comparisons with gasoline and off-peak charging
  const equivalentPetrolLiters = Number((requiredEnergy / 2.2).toFixed(1)); // Approx ~2.2kWh per litre petrol thermal useful work
  const petrolCostEquivalent = Number((equivalentPetrolLiters * 102).toFixed(2)); // Avg ₹102/L
  const estimatedSavings = Math.max(0, petrolCostEquivalent - estimatedCost);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <Calculator className="w-6 h-6 text-cyan-400" />
          <span>EV Charging Cost &amp; Loss Calculator</span>
        </h1>
        <p className="text-xs text-slate-400">
          Compute required energy, thermal inverter conversion losses, and total electricity expenses
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input Parameters Box */}
        <div className="lg:col-span-6 glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-400">
            Calculator Parameters
          </h2>

          <div className="space-y-4 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300 font-semibold">Usable Battery Capacity</span>
                <span className="font-mono text-cyan-300 font-bold">{batteryCapacity} kWh</span>
              </div>
              <input
                type="number"
                min="10"
                max="200"
                step="0.5"
                value={batteryCapacity}
                onChange={(e) => setBatteryCapacity(parseFloat(e.target.value) || 0)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300 font-semibold">Current State of Charge</span>
                <span className="font-mono text-cyan-300 font-bold">{currentSOC}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="95"
                value={currentSOC}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setCurrentSOC(val);
                  if (targetSOC <= val) setTargetSOC(Math.min(100, val + 5));
                }}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300 font-semibold">Target State of Charge</span>
                <span className="font-mono text-emerald-400 font-bold">{targetSOC}%</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                value={targetSOC}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (val > currentSOC) setTargetSOC(val);
                }}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300 font-semibold">Charger Conversion Efficiency</span>
                <span className="font-mono text-amber-300 font-bold">{Math.round(efficiency * 100)}%</span>
              </div>
              <select
                value={efficiency}
                onChange={(e) => setEfficiency(parseFloat(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="0.95">95% (High-Efficiency Level 3 DC Fast)</option>
                <option value="0.92">92% (Standard DC Fast / Inverter)</option>
                <option value="0.88">88% (AC Level 2 Onboard Charger)</option>
                <option value="0.84">84% (AC Level 1 Domestic Slow)</option>
              </select>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300 font-semibold">Electricity Tariff Rate</span>
                <span className="font-mono text-white font-bold">₹{pricePerKwh} / kWh</span>
              </div>
              <input
                type="number"
                min="3"
                max="30"
                step="0.5"
                value={pricePerKwh}
                onChange={(e) => setPricePerKwh(parseFloat(e.target.value) || 0)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>
        </div>

        {/* Calculation Output Visualizer */}
        <div className="lg:col-span-6 space-y-4">
          <div className="glass-panel p-6 rounded-2xl border border-cyan-500/30 space-y-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Estimated Total Charging Cost
              </span>
              <div className="text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-sky-300 to-emerald-400 font-mono mt-1">
                ₹{estimatedCost}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Energy ingested + thermal conversion losses at ₹{pricePerKwh}/kWh
              </p>
            </div>

            {/* Energy Breakdown Stack */}
            <div className="space-y-3 pt-4 border-t border-slate-800 text-xs">
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex justify-between items-center">
                <div className="flex items-center gap-2 text-slate-300">
                  <BatteryCharging className="w-4 h-4 text-cyan-400" />
                  <span>Net Battery Energy:</span>
                </div>
                <span className="font-mono text-cyan-300 font-bold">{requiredEnergy} kWh</span>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex justify-between items-center">
                <div className="flex items-center gap-2 text-slate-300">
                  <Layers className="w-4 h-4 text-amber-400" />
                  <span>Heat &amp; Conversion Losses:</span>
                </div>
                <span className="font-mono text-amber-300 font-bold">{energyLosses} kWh</span>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex justify-between items-center">
                <div className="flex items-center gap-2 text-slate-300">
                  <Zap className="w-4 h-4 text-emerald-400" />
                  <span>Gross Drawn from Grid:</span>
                </div>
                <span className="font-mono text-emerald-300 font-bold">{energyFromGrid} kWh</span>
              </div>
            </div>

            {/* Formula Explanation Callout */}
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80 text-[11px] text-slate-400 space-y-1 font-mono">
              <p className="text-slate-300 font-bold">Standard Mathematical Formulation:</p>
              <p>requiredEnergy = {batteryCapacity} × ({targetSOC} - {currentSOC}) / 100 = {requiredEnergy} kWh</p>
              <p>energyFromGrid = {requiredEnergy} / {efficiency} = {energyFromGrid} kWh</p>
              <p>estimatedCost = {energyFromGrid} × ₹{pricePerKwh} = ₹{estimatedCost}</p>
            </div>
          </div>

          {/* Environmental and Economic Savings Card */}
          <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-500/30 text-xs flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="font-bold text-emerald-400 uppercase text-[10px] tracking-wider">
                ICE Vehicle Fuel Displacement
              </span>
              <p className="text-slate-300 text-[11px]">
                Equivalent petrol cost: ~₹{petrolCostEquivalent} ({equivalentPetrolLiters} L)
              </p>
            </div>
            <div className="text-right">
              <span className="font-bold text-emerald-300 font-mono text-sm">
                +₹{estimatedSavings}
              </span>
              <span className="block text-[10px] text-emerald-500">Savings per full charge</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
