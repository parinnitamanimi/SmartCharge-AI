import React, { useEffect, useState } from 'react';
import {
  Zap,
  MapPin,
  CalendarClock,
  Activity,
  ArrowRight,
  TrendingDown,
  Clock,
  Sparkles,
  BatteryCharging,
  Gauge,
  Play,
  CalendarCheck,
  CheckCircle2,
  Info,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { ChargingStation, GridHourRecord } from '../../types';
import { rankStationsByRecommendation } from '../../services/recommendationEngine';
import { generateChargingSchedule } from '../../services/smartScheduler';
import { INITIAL_DEMO_STATIONS, INITIAL_GRID_24H_DATA } from '../../services/demoData';

interface DashboardPageProps {
  onNavigate: (route: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const { currentUser, evProfile } = useAuth();

  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [gridData, setGridData] = useState<GridHourRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // User location for recommendation engine
  const [userCoords, setUserCoords] = useState<{ lat: number; lon: number }>({
    lat: 12.9716,
    lon: 77.5946,
  });

  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          });
        },
        (err) => {
          console.log('Using default reference coordinates:', err.message);
        },
        { timeout: 5000 }
      );
    }
  }, []);

  // Fetch Firestore stations and 24-hr grid data
  useEffect(() => {
    async function loadDashboardData() {
      try {
        setLoading(true);

        const [stationsSnap, gridSnap] = await Promise.all([
          getDocs(collection(db, 'chargingStations')),
          getDocs(collection(db, 'gridData')),
        ]);

        const loadedStations = stationsSnap.docs.map((d) => d.data() as ChargingStation);
        setStations(loadedStations.length > 0 ? loadedStations : (INITIAL_DEMO_STATIONS as ChargingStation[]));

        if (!gridSnap.empty) {
          const loadedGrid = gridSnap.docs.map((d) => d.data() as GridHourRecord);
          loadedGrid.sort((a, b) => a.hour - b.hour);
          setGridData(loadedGrid);
        } else {
          setGridData(INITIAL_GRID_24H_DATA);
        }
      } catch (err) {
        console.warn('Note on dashboard data loading (using fallback):', err);
        setStations(INITIAL_DEMO_STATIONS as ChargingStation[]);
        setGridData(INITIAL_GRID_24H_DATA);
      } finally {
        setLoading(false);
      }
    }

    loadDashboardData();
  }, [currentUser]);

  // Rank stations using Recommendation Engine
  const rankedStations = rankStationsByRecommendation(stations, {
    userLat: userCoords.lat,
    userLon: userCoords.lon,
    requiredChargerType: evProfile?.chargerType,
  });

  const topStation = rankedStations.length > 0 ? rankedStations[0].station : null;

  // Run Smart Schedule calculation if profile exists
  const schedule = evProfile
    ? generateChargingSchedule(evProfile, gridData, topStation || undefined)
    : null;

  // 1. EV STATUS Metrics
  const evModel = evProfile?.vehicleName || null;
  const batteryCapacity = evProfile?.batteryCapacity || 0;
  const currentSOC = evProfile?.currentSOC ?? 0;
  // Estimated range based on 6.5 km / kWh efficiency
  const estimatedRange = Math.round(batteryCapacity * (currentSOC / 100) * 6.5);
  const chargingStatus = !evProfile
    ? 'No Profile'
    : currentSOC >= 100
    ? 'Fully Charged'
    : 'Standby (Disconnected)';

  // 3. CHARGING DEMAND PREDICTION Data Prep
  const demandPredictionData = gridData.map((g) => {
    const timeLabel = `${g.hour.toString().padStart(2, '0')}:00`;
    const isPeak = g.hour >= 18 && g.hour <= 22;
    const isOffPeak = g.hour >= 23 || g.hour <= 6;
    const isRecommended = schedule
      ? g.hour >= parseInt(schedule.recommendedStartTime.split(':')[0], 10) &&
        g.hour <= parseInt(schedule.recommendedEndTime.split(':')[0], 10)
      : isOffPeak;

    return {
      time: timeLabel,
      demand: g.totalDemandMw || Number((g.baseDemandMw + g.evDemandImmediateMw).toFixed(1)),
      peakThreshold: isPeak ? 340 : null,
      normalThreshold: !isPeak && !isOffPeak ? 290 : null,
      offPeakThreshold: isOffPeak ? 240 : null,
      isRecommended,
      category: isPeak ? 'Peak' : isOffPeak ? 'Off-Peak' : 'Normal',
    };
  });

  // 4. GRID LOAD SHIFTING Data Prep
  const immediatePeak = Math.max(
    ...gridData.map((g) => g.baseDemandMw + g.evDemandImmediateMw)
  );
  const smartPeak = Math.max(
    ...gridData.map((g) => g.baseDemandMw + g.evDemandSmartMw)
  );
  const peakReductionMw = Number((immediatePeak - smartPeak).toFixed(1));
  const peakReductionPct = Number(((peakReductionMw / (immediatePeak || 1)) * 100).toFixed(1));

  const loadShiftingData = gridData.map((g) => ({
    time: `${g.hour.toString().padStart(2, '0')}:00`,
    beforeAIScheduling: Number((g.baseDemandMw + g.evDemandImmediateMw).toFixed(1)),
    afterAIScheduling: Number((g.baseDemandMw + g.evDemandSmartMw).toFixed(1)),
  }));

  // 5. CHARGING SIMULATION SUMMARY Metrics
  const simNominalVoltage = evProfile?.batteryVoltage || 400;
  const simMaxPowerKw = evProfile?.maxChargingPower || 60;
  const simNominalCurrent = Math.round((simMaxPowerKw * 1000) / simNominalVoltage);
  const simStage = currentSOC >= 80 ? 'Constant Voltage (CV)' : 'Constant Current (CC)';

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <span>Intelligent EV Dashboard</span>
            <span className="text-xs px-2 py-0.5 rounded-full font-bold uppercase bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
              Live
            </span>
          </h1>
          <p className="text-xs text-slate-400">
            Real-time battery metrics, predictive scheduling, grid load shifting, and charging simulation
          </p>
        </div>
      </div>

      {/* Row 1: SECTION 1 (EV STATUS) & SECTION 2 (AI SMART CHARGING RECOMMENDATION) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 1. EV STATUS */}
        <div className="lg:col-span-6 glass-panel p-6 rounded-2xl border border-slate-800 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
                <BatteryCharging className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-white">1. EV Status</h2>
                <p className="text-[11px] text-slate-400">Connected vehicle telemetry and battery state</p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('/ev-profile')}
              className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors font-medium"
            >
              {evProfile ? 'Edit Profile →' : 'Set Up Profile →'}
            </button>
          </div>

          {evProfile ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">EV Model</span>
                  <span className="text-base font-bold text-white">{evModel}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Charging Status</span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-cyan-300 border border-slate-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                    {chargingStatus}
                  </span>
                </div>
              </div>

              {/* Grid of Key Metrics */}
              <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-semibold">Current SOC</span>
                  <span className="text-xl font-extrabold text-cyan-300 font-mono">{currentSOC}%</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-semibold">Battery Capacity</span>
                  <span className="text-xl font-extrabold text-white font-mono">{batteryCapacity} <span className="text-xs font-normal text-slate-400">kWh</span></span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-semibold">Estimated Range</span>
                  <span className="text-xl font-extrabold text-emerald-400 font-mono">~{estimatedRange} <span className="text-xs font-normal text-slate-400">km</span></span>
                </div>
              </div>

              {/* SOC Visual Progress Bar */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                  <span>Charge Level: {currentSOC}%</span>
                  <span>Target: {evProfile.targetSOC || 90}%</span>
                </div>
                <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(5, currentSOC))}%` }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-slate-900/40 border border-slate-800/80 text-center space-y-3">
              <p className="text-xs text-slate-400">No EV Profile Linked. Please configure your vehicle profile to see live telemetry.</p>
              <button
                onClick={() => onNavigate('/ev-profile')}
                className="px-4 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-semibold"
              >
                Configure EV Profile
              </button>
            </div>
          )}
        </div>

        {/* 2. AI SMART CHARGING RECOMMENDATION */}
        <div className="lg:col-span-6 glass-panel p-6 rounded-2xl border border-slate-800 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-white">2. AI Smart Recommendation</h2>
                <p className="text-[11px] text-slate-400">Optimized charging window based on tariffs &amp; grid stress</p>
              </div>
            </div>
            {schedule && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold">
                {schedule.costSavingsPercent || 22}% Cheaper
              </span>
            )}
          </div>

          {schedule ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-semibold">Recommended Time</span>
                  <span className="text-base font-extrabold text-cyan-300 font-mono">
                    {schedule.recommendedStartTime} - {schedule.recommendedEndTime}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-semibold">Predicted Demand</span>
                  <span className="text-xs font-bold text-emerald-400 uppercase block mt-1">
                    {schedule.gridCondition}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-semibold">Estimated Cost</span>
                  <span className="text-base font-extrabold text-white font-mono">
                    ₹{schedule.estimatedCost}
                  </span>
                </div>
              </div>

              {/* Reason for Recommendation */}
              <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                  Reason for Recommendation
                </span>
                <p className="text-xs text-slate-200 leading-relaxed italic">
                  &quot;{schedule.reason}&quot;
                </p>
              </div>

              {/* "View Schedule" button */}
              <button
                onClick={() => onNavigate('/smart-scheduler')}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500/15 to-blue-500/15 hover:from-cyan-500/25 hover:to-blue-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center justify-center gap-2 transition-all"
              >
                <span>View Schedule</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-slate-900/40 border border-slate-800/80 text-center space-y-3">
              <p className="text-xs text-slate-400">Set up your EV Profile to calculate smart charging schedules.</p>
              <button
                onClick={() => onNavigate('/ev-profile')}
                className="px-4 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-semibold"
              >
                Set Up EV Profile
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: SECTION 3 (CHARGING DEMAND PREDICTION) & SECTION 4 (GRID LOAD SHIFTING) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 3. CHARGING DEMAND PREDICTION */}
        <div className="lg:col-span-6 glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-white">3. Charging Demand Prediction</h2>
                <p className="text-[11px] text-slate-400">24-hour demand curve: Peak, Normal &amp; Off-Peak zones</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-mono">
              <span className="flex items-center gap-1 text-red-400">
                <span className="w-2 h-2 rounded-full bg-red-400" /> Peak
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                <span className="w-2 h-2 rounded-full bg-slate-400" /> Normal
              </span>
              <span className="flex items-center gap-1 text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400" /> Off-Peak
              </span>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={demandPredictionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="demandAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 10 }} domain={['dataMin - 20', 'dataMax + 20']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#38bdf8',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                  formatter={(value: any) => [`${value} MW`, 'Grid Demand']}
                  labelFormatter={(label) => `Hour: ${label}`}
                />
                <Area
                  type="monotone"
                  dataKey="demand"
                  name="Demand (MW)"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  fill="url(#demandAreaGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-xs">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold">
                RECOMMENDED PERIOD
              </span>
              <span className="text-slate-300 font-mono font-semibold">
                {schedule?.recommendedStartTime || '23:00'} - {schedule?.recommendedEndTime || '05:00'}
              </span>
            </div>
            <span className="text-[11px] text-slate-400">Off-Peak valley with high wind yield</span>
          </div>
        </div>

        {/* 4. GRID LOAD SHIFTING */}
        <div className="lg:col-span-6 glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-white">4. Grid Load Shifting</h2>
                <p className="text-[11px] text-slate-400">Peak reduction: Before vs After AI scheduling</p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold">
                Peak Shaved: -{peakReductionMw} MW ({peakReductionPct}%)
              </span>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={loadShiftingData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 10 }} domain={['dataMin - 20', 'dataMax + 20']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#a855f7',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                  formatter={(val: any) => [`${val} MW`]}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  dataKey="beforeAIScheduling"
                  name="Before AI Scheduling (Uncontrolled)"
                  stroke="#ef4444"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="afterAIScheduling"
                  name="After AI Scheduling (Smart Shifted)"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-xs">
            <span className="text-slate-300">
              Evening coincidence peak reduced from <strong className="text-red-400 font-mono">{immediatePeak} MW</strong> down to <strong className="text-emerald-400 font-mono">{smartPeak} MW</strong>.
            </span>
            <button
              onClick={() => onNavigate('/grid-analytics')}
              className="text-[11px] text-cyan-400 hover:underline font-medium shrink-0 ml-2"
            >
              Full Analytics →
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: SECTION 5 (CHARGING SIMULATION SUMMARY) */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
              <Gauge className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-white">5. Charging Simulation Summary</h2>
              <p className="text-[11px] text-slate-400">Lithium-ion CC-CV charging profile &amp; electrical state</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('/charging')}
            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-cyan-500/20"
          >
            <Play className="w-3 h-3 fill-slate-950" />
            <span>Launch Simulation</span>
          </button>
        </div>

        {/* The 5 exact fields specified: SOC, Charging Current, DC Voltage, CC-CV Stage, Charging ON/OFF Status */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">SOC</span>
            <span className="text-2xl font-extrabold text-cyan-300 font-mono">{currentSOC}%</span>
            <span className="text-[10px] text-slate-500 block">Battery Charge</span>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Charging Current</span>
            <span className="text-2xl font-extrabold text-white font-mono">{simNominalCurrent} <span className="text-xs font-normal text-slate-400">A</span></span>
            <span className="text-[10px] text-slate-500 block">Nominal Rate</span>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">DC Voltage</span>
            <span className="text-2xl font-extrabold text-amber-400 font-mono">{simNominalVoltage} <span className="text-xs font-normal text-slate-400">V</span></span>
            <span className="text-[10px] text-slate-500 block">Pack Potential</span>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">CC-CV Stage</span>
            <span className="text-sm font-extrabold text-emerald-400 font-mono block mt-1.5">{simStage}</span>
            <span className="text-[10px] text-slate-500 block">&le;80% CC, &gt;80% CV</span>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Charging ON/OFF Status</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold font-mono bg-slate-800 text-slate-300 border border-slate-700 mt-1">
              <span className="w-2 h-2 rounded-full bg-slate-500" />
              OFF (Standby)
            </span>
            <span className="text-[10px] text-slate-500 block">Hardware Standby</span>
          </div>
        </div>
      </div>

      {/* Row 4: SECTION 6 (QUICK ACTIONS) */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-slate-800/80">
          <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">6. Quick Actions</h2>
            <p className="text-[11px] text-slate-400">Instant access to core SmartCharge AI capabilities</p>
          </div>
        </div>

        {/* Four exact buttons: Find Station, Smart Schedule, Book Charging, Start Simulation */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            onClick={() => onNavigate('/stations')}
            className="p-4 rounded-xl bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-cyan-500/40 text-left transition-all group flex flex-col justify-between space-y-3"
          >
            <div className="p-2.5 rounded-lg bg-cyan-500/10 text-cyan-400 w-fit group-hover:scale-105 transition-transform">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-sm text-white block group-hover:text-cyan-300 transition-colors">
                Find Station
              </span>
              <span className="text-xs text-slate-400">
                Explore nearby GPS-ranked charging hubs
              </span>
            </div>
          </button>

          <button
            onClick={() => onNavigate('/smart-scheduler')}
            className="p-4 rounded-xl bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-emerald-500/40 text-left transition-all group flex flex-col justify-between space-y-3"
          >
            <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-400 w-fit group-hover:scale-105 transition-transform">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-sm text-white block group-hover:text-emerald-300 transition-colors">
                Smart Schedule
              </span>
              <span className="text-xs text-slate-400">
                Optimize charging slot for lowest tariffs &amp; green grid
              </span>
            </div>
          </button>

          <button
            onClick={() => onNavigate('/stations')}
            className="p-4 rounded-xl bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-purple-500/40 text-left transition-all group flex flex-col justify-between space-y-3"
          >
            <div className="p-2.5 rounded-lg bg-purple-500/10 text-purple-400 w-fit group-hover:scale-105 transition-transform">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-sm text-white block group-hover:text-purple-300 transition-colors">
                Book Charging
              </span>
              <span className="text-xs text-slate-400">
                Reserve a verified charging port in advance
              </span>
            </div>
          </button>

          <button
            onClick={() => onNavigate('/charging')}
            className="p-4 rounded-xl bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-cyan-500/40 text-left transition-all group flex flex-col justify-between space-y-3"
          >
            <div className="p-2.5 rounded-lg bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-300 w-fit group-hover:scale-105 transition-transform">
              <Play className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-sm text-white block group-hover:text-cyan-300 transition-colors">
                Start Simulation
              </span>
              <span className="text-xs text-slate-400">
                Run interactive CC-CV software simulator
              </span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
