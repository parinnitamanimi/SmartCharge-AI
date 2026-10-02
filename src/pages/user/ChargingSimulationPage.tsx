import React, { useState, useEffect, useRef } from 'react';
import {
  Zap,
  Play,
  Pause,
  RotateCcw,
  Square,
  BatteryCharging,
  Activity,
  Gauge,
  CheckCircle2,
  Clock,
  Sparkles,
  Save,
  Sliders,
  ShieldCheck,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import { doc, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { ChargingSession, AppNotification } from '../../types';
import { MLArchitectureNotice } from '../../components/common/MLArchitectureNotice';

type SimMode = 'Waiting' | 'CC' | 'CV' | 'Completed';

interface SimDataPoint {
  timeSec: number;
  soc: number;
  currentA: number;
  voltageV: number;
  powerKw: number;
  mode: SimMode;
}

export const ChargingSimulationPage: React.FC = () => {
  const { currentUser, evProfile, updateEVProfile } = useAuth();

  // Simulation Parameters
  const [initialSOC, setInitialSOC] = useState<number>(evProfile?.currentSOC || 35);
  const [targetSOC, setTargetSOC] = useState<number>(evProfile?.targetSOC || 85);
  const [batteryCapacity, setBatteryCapacity] = useState<number>(
    evProfile?.batteryCapacity || 40.5
  );
  const [nominalVoltage, setNominalVoltage] = useState<number>(
    evProfile?.batteryVoltage || 400
  );
  const [chargingPowerKw, setChargingPowerKw] = useState<number>(
    evProfile?.maxChargingPower || 60
  );

  // Live state
  const [currentSOC, setCurrentSOC] = useState<number>(initialSOC);
  const [mode, setMode] = useState<SimMode>('Waiting');
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [simSpeed, setSimSpeed] = useState<number>(5); // 5x speed multiplier for smooth real-time viewing
  const [dataPoints, setDataPoints] = useState<SimDataPoint[]>([]);
  const [sessionSavedToast, setSessionSavedToast] = useState<string | null>(null);

  // Telemetry references
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // CC-CV threshold: typically 80% SOC
  const CC_THRESHOLD_SOC = 80;

  // Compute instantaneous electrical metrics
  const maxCurrent = Number(((chargingPowerKw * 1000) / nominalVoltage).toFixed(1)); // I = P / V

  // Instantaneous voltage and current calculations based on CC-CV curves
  let instVoltage = nominalVoltage;
  let instCurrent = 0;
  let instPower = 0;

  if (mode === 'CC') {
    // Voltage rises slowly towards peak
    const vRise = ((currentSOC - initialSOC) / Math.max(1, CC_THRESHOLD_SOC - initialSOC)) * 25;
    instVoltage = Math.round(nominalVoltage - 15 + vRise);
    instCurrent = maxCurrent;
    instPower = Number(((instVoltage * instCurrent) / 1000).toFixed(1));
  } else if (mode === 'CV') {
    // Constant peak voltage, exponential current tapering
    instVoltage = nominalVoltage + 15; // float cutoff
    const taperProgress =
      (currentSOC - CC_THRESHOLD_SOC) / Math.max(1, targetSOC - CC_THRESHOLD_SOC);
    instCurrent = Math.max(8, Number((maxCurrent * Math.exp(-2.2 * taperProgress)).toFixed(1)));
    instPower = Number(((instVoltage * instCurrent) / 1000).toFixed(1));
  } else if (mode === 'Completed') {
    instVoltage = nominalVoltage + 15;
    instCurrent = 0;
    instPower = 0;
  }

  // Simulation step tick
  useEffect(() => {
    if (isRunning && !isPaused) {
      timerRef.current = setInterval(() => {
        setElapsedSec((prevSec) => {
          const nextSec = prevSec + 1;

          setCurrentSOC((prevSOC) => {
            if (prevSOC >= targetSOC) {
              setMode('Completed');
              setIsRunning(false);
              return targetSOC;
            }

            // Ingestion rate per tick (accelerated by simSpeed)
            const socDelta =
              ((instPower / (batteryCapacity * 3600)) * 100 * simSpeed) || 0.15 * simSpeed;
            const newSOC = Math.min(targetSOC, Number((prevSOC + socDelta).toFixed(2)));

            // Update mode
            if (newSOC >= targetSOC) {
              setMode('Completed');
              setIsRunning(false);
            } else if (newSOC >= CC_THRESHOLD_SOC) {
              setMode('CV');
            } else {
              setMode('CC');
            }

            return newSOC;
          });

          // Append telemetry point
          setDataPoints((prevPts) => {
            const newPt: SimDataPoint = {
              timeSec: nextSec,
              soc: currentSOC,
              currentA: instCurrent,
              voltageV: instVoltage,
              powerKw: instPower,
              mode: mode,
            };
            if (prevPts.length > 60) {
              return [...prevPts.slice(1), newPt];
            }
            return [...prevPts, newPt];
          });

          return nextSec;
        });
      }, 1000 / simSpeed);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, isPaused, targetSOC, instPower, batteryCapacity, simSpeed, currentSOC, mode, instCurrent, instVoltage]);

  // Start Simulation
  const handleStart = () => {
    if (currentSOC >= targetSOC) return;
    setMode(currentSOC >= CC_THRESHOLD_SOC ? 'CV' : 'CC');
    setIsRunning(true);
    setIsPaused(false);
  };

  const handlePause = () => {
    setIsPaused(true);
  };

  const handleResume = () => {
    setIsPaused(false);
  };

  const handleStop = () => {
    setIsRunning(false);
    setIsPaused(false);
    setMode('Completed');
  };

  const handleReset = () => {
    setIsRunning(false);
    setIsPaused(false);
    setCurrentSOC(initialSOC);
    setMode('Waiting');
    setElapsedSec(0);
    setDataPoints([]);
  };

  // Save Completed Session to Firestore
  const handleSaveSession = async () => {
    if (!currentUser) return;
    try {
      const sessionId = `sim-session-${Date.now()}`;
      const energyDelivered = Number(
        (((currentSOC - initialSOC) * batteryCapacity) / 100).toFixed(2)
      );
      const estTariff = Number((energyDelivered * 11.5).toFixed(2));

      const sessionDoc: ChargingSession = {
        sessionId,
        userId: currentUser.uid,
        evId: evProfile?.evId || `ev-${currentUser.uid}`,
        stationId: 'simulated-charger-hub',
        stationName: 'SmartCharge Virtual CC-CV Bench',
        startTime: new Date(Date.now() - elapsedSec * 1000).toISOString(),
        endTime: new Date().toISOString(),
        initialSOC,
        finalSOC: currentSOC,
        energyConsumed: energyDelivered,
        cost: estTariff,
        chargerType: evProfile?.chargerType || 'DC Fast',
        isSimulation: true,
        createdAt: new Date().toISOString(),
      };

      await setDoc(doc(db, 'chargingSessions', sessionId), sessionDoc);

      // Create notification
      const notifId = `notif-sim-${Date.now()}`;
      await setDoc(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: currentUser.uid,
        title: 'Charging Simulation Completed',
        message: `Simulated charge to ${currentSOC}% SOC delivered ${energyDelivered} kWh. Saved to your Charging History.`,
        type: 'success',
        read: false,
        createdAt: new Date().toISOString(),
      } as AppNotification);

      // Sync EV profile current SOC
      await updateEVProfile({ currentSOC });

      setSessionSavedToast(`Simulation saved to Firestore! ${energyDelivered} kWh delivered.`);
      setTimeout(() => setSessionSavedToast(null), 4500);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'chargingSessions');
    }
  };

  const formatSec = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Toast */}
      {sessionSavedToast && (
        <div className="fixed bottom-6 right-6 z-50 p-4 rounded-xl bg-emerald-500/90 text-slate-950 font-bold text-xs shadow-2xl flex items-center gap-2 animate-bounce">
          <CheckCircle2 className="w-4 h-4" />
          <span>{sessionSavedToast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Zap className="w-6 h-6 text-cyan-400" />
            <span>Interactive CC-CV Charging Simulation</span>
          </h1>
          <p className="text-xs text-slate-400">
            Software simulation modeling lithium-ion Constant Current &amp; Constant Voltage dynamics from ICIMA-2026 Paper
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {!isRunning && mode !== 'Completed' && (
            <button
              onClick={handleStart}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/25 flex items-center gap-1.5 transition-all"
            >
              <Play className="w-3.5 h-3.5 fill-slate-950" />
              <span>Start Charging</span>
            </button>
          )}

          {isRunning && !isPaused && (
            <button
              onClick={handlePause}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/25 flex items-center gap-1.5 transition-all"
            >
              <Pause className="w-3.5 h-3.5 fill-slate-950" />
              <span>Pause</span>
            </button>
          )}

          {isRunning && isPaused && (
            <button
              onClick={handleResume}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/25 flex items-center gap-1.5 transition-all"
            >
              <Play className="w-3.5 h-3.5 fill-slate-950" />
              <span>Resume</span>
            </button>
          )}

          {isRunning && (
            <button
              onClick={handleStop}
              className="px-3.5 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/40 text-xs font-semibold flex items-center gap-1.5 transition-all"
            >
              <Square className="w-3.5 h-3.5 fill-red-300" />
              <span>Stop</span>
            </button>
          )}

          <button
            onClick={handleReset}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-all"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          {(mode === 'Completed' || (!isRunning && currentSOC > initialSOC)) && (
            <button
              onClick={handleSaveSession}
              className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save to History</span>
            </button>
          )}
        </div>
      </div>

      {/* Academic disclaimer banner */}
      <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs text-slate-400 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
        <div>
          <strong className="text-white">Software Simulation Only: </strong>
          This interactive module models lithium-ion CC-CV charging curves and battery state-space equations in software.
          It does not physically control charging hardware. Figures 13–15 in the research paper demonstrate the theoretical curves simulated below.
        </div>
      </div>

      {/* Live Simulation Cockpit */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* State of Charge (SOC) */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>Current SOC</span>
            <BatteryCharging className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-emerald-400 font-mono">
            {currentSOC}%
          </div>
          <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden mt-2">
            <div
              className="h-full bg-cyan-400 transition-all duration-300"
              style={{ width: `${currentSOC}%` }}
            />
          </div>
        </div>

        {/* Mode */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>Charging Phase</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div
            className={`text-lg font-bold font-mono ${
              mode === 'CC'
                ? 'text-cyan-300'
                : mode === 'CV'
                ? 'text-amber-300'
                : mode === 'Completed'
                ? 'text-emerald-400'
                : 'text-slate-400'
            }`}
          >
            {mode === 'CC'
              ? 'Constant Current'
              : mode === 'CV'
              ? 'Constant Voltage'
              : mode === 'Completed'
              ? 'Completed'
              : 'Standby'}
          </div>
          <span className="text-[10px] text-slate-500 font-mono">
            {mode === 'CC' ? 'Plateau: ≤80% SOC' : mode === 'CV' ? 'Current Tapering' : 'No Current Flow'}
          </span>
        </div>

        {/* Current (A) */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>Current (I)</span>
            <Gauge className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-extrabold text-white font-mono">{instCurrent} A</div>
          <span className="text-[10px] text-slate-500 font-mono">Simulated Current</span>
        </div>

        {/* Voltage (V) */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>Voltage (V)</span>
            <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-extrabold text-white font-mono">{instVoltage} V</div>
          <span className="text-[10px] text-slate-500 font-mono">Terminal Potential</span>
        </div>

        {/* Ingestion Power (kW) */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>Power (kW)</span>
            <Zap className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-400 font-mono">{instPower} kW</div>
          <span className="text-[10px] text-slate-500 font-mono">P = V × I</span>
        </div>

        {/* Elapsed / Timer */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>Simulation Time</span>
            <Clock className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-extrabold text-white font-mono">
            {formatSec(elapsedSec)}
          </div>
          <div className="flex items-center gap-1 text-[10px] text-slate-400 font-mono">
            <span>Speed:</span>
            <select
              value={simSpeed}
              onChange={(e) => setSimSpeed(parseInt(e.target.value, 10))}
              className="bg-slate-800 text-cyan-300 rounded px-1"
            >
              <option value="1">1x</option>
              <option value="2">2x</option>
              <option value="5">5x</option>
              <option value="10">10x</option>
            </select>
          </div>
        </div>
      </div>

      {/* Simulation Tuning Controls */}
      <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
          <Sliders className="w-3.5 h-3.5 text-cyan-400" />
          <span>Battery Pack &amp; Station Charger Configuration</span>
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs font-mono">
          <div>
            <label className="block text-slate-400 text-[11px] mb-1 font-sans">Initial SOC (%)</label>
            <input
              type="number"
              min="0"
              max="90"
              disabled={isRunning}
              value={initialSOC}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10) || 0;
                setInitialSOC(val);
                setCurrentSOC(val);
              }}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
            />
          </div>

          <div>
            <label className="block text-slate-400 text-[11px] mb-1 font-sans">Target SOC (%)</label>
            <input
              type="number"
              min="50"
              max="100"
              disabled={isRunning}
              value={targetSOC}
              onChange={(e) => setTargetSOC(parseInt(e.target.value, 10) || 90)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
            />
          </div>

          <div>
            <label className="block text-slate-400 text-[11px] mb-1 font-sans">Battery Cap (kWh)</label>
            <input
              type="number"
              min="10"
              max="150"
              disabled={isRunning}
              value={batteryCapacity}
              onChange={(e) => setBatteryCapacity(parseFloat(e.target.value) || 40.5)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
            />
          </div>

          <div>
            <label className="block text-slate-400 text-[11px] mb-1 font-sans">Nominal Voltage (V)</label>
            <input
              type="number"
              min="300"
              max="800"
              disabled={isRunning}
              value={nominalVoltage}
              onChange={(e) => setNominalVoltage(parseInt(e.target.value, 10) || 400)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
            />
          </div>

          <div>
            <label className="block text-slate-400 text-[11px] mb-1 font-sans">Charger Rating (kW)</label>
            <input
              type="number"
              min="20"
              max="250"
              disabled={isRunning}
              value={chargingPowerKw}
              onChange={(e) => setChargingPowerKw(parseInt(e.target.value, 10) || 60)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
            />
          </div>
        </div>
      </div>

      {/* Real-time Telemetry Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Current & Voltage Profile (CC-CV Curve) */}
        <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                Current (A) vs Voltage (V) Dynamics
              </h3>
              <p className="text-[11px] text-slate-400">
                Corresponds to Figures 14 &amp; 15 of Research Paper
              </p>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
              CC-CV Profile
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dataPoints} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="timeSec" stroke="#64748b" tick={{ fontSize: 10 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#38bdf8',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  dataKey="currentA"
                  name="Current (A)"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="voltageV"
                  name="Voltage (V)"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: SOC & Ingestion Power vs Time */}
        <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                SOC (%) &amp; Charging Power (kW) vs Time
              </h3>
              <p className="text-[11px] text-slate-400">
                Corresponds to Figures 13 &amp; 16 of Research Paper
              </p>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
              SOC Trajectory
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dataPoints} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="timeSec" stroke="#64748b" tick={{ fontSize: 10 }} />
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
                <Line
                  type="monotone"
                  dataKey="soc"
                  name="SOC (%)"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="powerKw"
                  name="Power (kW)"
                  stroke="#a855f7"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
