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
  ChevronRight,
  Shield,
  History,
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
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { ChargingStation, Booking, ChargingSession, GridHourRecord } from '../../types';
import { rankStationsByRecommendation } from '../../services/recommendationEngine';
import { generateChargingSchedule } from '../../services/smartScheduler';
import { INITIAL_DEMO_STATIONS, INITIAL_GRID_24H_DATA } from '../../services/demoData';

interface DashboardPageProps {
  onNavigate: (route: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const { currentUser, userProfile, evProfile } = useAuth();

  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [gridData, setGridData] = useState<GridHourRecord[]>([]);
  const [nextBooking, setNextBooking] = useState<Booking | null>(null);
  const [recentSessions, setRecentSessions] = useState<ChargingSession[]>([]);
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

  // Fetch Firestore stations, grid data, next booking & recent sessions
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

        // Fetch User's upcoming booking and recent charging sessions
        if (currentUser) {
          try {
            const bookingsSnap = await getDocs(
              query(
                collection(db, 'bookings'),
                where('userId', '==', currentUser.uid),
                where('status', 'in', ['Confirmed', 'Pending', 'Active']),
                limit(1)
              )
            );
            if (!bookingsSnap.empty) {
              setNextBooking(bookingsSnap.docs[0].data() as Booking);
            } else {
              setNextBooking(null);
            }

            const sessionsSnap = await getDocs(
              query(
                collection(db, 'chargingSessions'),
                where('userId', '==', currentUser.uid),
                limit(4)
              )
            );
            setRecentSessions(sessionsSnap.docs.map((d) => d.data() as ChargingSession));
          } catch (fetchErr) {
            console.warn('Note loading user specific telemetry:', fetchErr);
          }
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

  // Real Authenticated User Name
  const userName =
    userProfile?.name?.trim() ||
    currentUser?.displayName?.trim() ||
    (currentUser?.email ? currentUser.email.split('@')[0] : 'Driver');

  // EV Status calculations
  const batteryCap = evProfile?.batteryCapacity || 0;
  const currentSoc = evProfile?.currentSOC ?? 0;
  const vehicleStatus = !evProfile
    ? 'Not Configured'
    : currentSoc >= 100
    ? 'Fully Charged'
    : 'Standby / Ready';

  // 24-Hour Demand Prediction Data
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
      isRecommended,
      category: isPeak ? 'Peak' : isOffPeak ? 'Off-Peak' : 'Normal',
    };
  });

  // Grid Load Shifting Data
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

  // Charging Telemetry / Simulation Metrics
  const simVoltage = evProfile?.batteryVoltage || 400;
  const simMaxPower = evProfile?.maxChargingPower || 60;
  const simNominalCurrent = evProfile ? Math.round((simMaxPower * 1000) / simVoltage) : 0;
  const simMode = currentSoc >= 80 ? 'Constant Voltage (CV)' : 'Constant Current (CC)';

  return (
    <div className="space-y-7 max-w-7xl mx-auto">
      {/* 1. WELCOME / USER SUMMARY */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              Live Ecosystem Dashboard
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Welcome back, <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-400">{userName}</span>
            </h1>
            <p className="text-xs text-slate-400 max-w-xl">
              Real-time battery metrics, predictive scheduling, grid load-shifting coordination, and automated cost optimization.
            </p>
          </div>

          {/* Configured EV Status Card */}
          {evProfile ? (
            <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 min-w-[280px] sm:min-w-[340px] space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <BatteryCharging className="w-4 h-4 text-cyan-400" />
                  <span className="font-bold text-sm text-white">{evProfile.vehicleName}</span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                  {vehicleStatus}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Battery Capacity</span>
                  <span className="text-base font-extrabold text-white font-mono">{batteryCap} kWh</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Current SOC</span>
                  <span className="text-base font-extrabold text-cyan-300 font-mono">{currentSoc}%</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(5, currentSoc))}%` }}
                  />
                </div>
                <div className="flex justify-between items-center text-[10px] text-slate-400">
                  <span>Charge: {currentSoc}%</span>
                  <button
                    onClick={() => onNavigate('/ev-profile')}
                    className="text-cyan-400 hover:text-cyan-300 transition-colors font-medium"
                  >
                    Edit Vehicle Profile →
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800/80 text-center sm:text-left flex flex-col sm:flex-row items-center gap-4">
              <div className="p-3 rounded-xl bg-slate-800 text-slate-400 shrink-0">
                <BatteryCharging className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">EV Profile Not Configured</h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure your vehicle to enable battery diagnostics, automated scheduling, and smart telemetry.
                </p>
              </div>
              <button
                onClick={() => onNavigate('/ev-profile')}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shrink-0 transition-all shadow-md shadow-cyan-500/20"
              >
                Configure EV
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. QUICK ACTIONS (Four buttons) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => onNavigate('/stations')}
          className="p-4 rounded-xl bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800 hover:border-cyan-500/40 text-left transition-all group flex flex-col justify-between space-y-3"
        >
          <div className="p-2.5 rounded-lg bg-cyan-500/10 text-cyan-400 w-fit group-hover:scale-105 transition-transform">
            <MapPin className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-sm text-white block group-hover:text-cyan-300 transition-colors">
              Find Station
            </span>
            <span className="text-xs text-slate-400">
              Locate nearby GPS-ranked charging hubs
            </span>
          </div>
        </button>

        <button
          onClick={() => onNavigate('/smart-scheduler')}
          className="p-4 rounded-xl bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800 hover:border-emerald-500/40 text-left transition-all group flex flex-col justify-between space-y-3"
        >
          <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-400 w-fit group-hover:scale-105 transition-transform">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-sm text-white block group-hover:text-emerald-300 transition-colors">
              Smart Scheduler
            </span>
            <span className="text-xs text-slate-400">
              Optimize charging for off-peak green tariffs
            </span>
          </div>
        </button>

        <button
          onClick={() => onNavigate('/bookings')}
          className="p-4 rounded-xl bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800 hover:border-purple-500/40 text-left transition-all group flex flex-col justify-between space-y-3"
        >
          <div className="p-2.5 rounded-lg bg-purple-500/10 text-purple-400 w-fit group-hover:scale-105 transition-transform">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-sm text-white block group-hover:text-purple-300 transition-colors">
              Book Charging
            </span>
            <span className="text-xs text-slate-400">
              Reserve an active charging slot
            </span>
          </div>
        </button>

        <button
          onClick={() => onNavigate('/charging')}
          className="p-4 rounded-xl bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800 hover:border-cyan-500/40 text-left transition-all group flex flex-col justify-between space-y-3"
        >
          <div className="p-2.5 rounded-lg bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-300 w-fit group-hover:scale-105 transition-transform">
            <Play className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-sm text-white block group-hover:text-cyan-300 transition-colors">
              Charging Simulation
            </span>
            <span className="text-xs text-slate-400">
              Simulate CC-CV lithium-ion profile
            </span>
          </div>
        </button>
      </div>

      {/* 3. AI SMART CHARGING RECOMMENDATION */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-white">AI Smart Charging</h2>
              <p className="text-[11px] text-slate-400">Deterministic multi-objective scheduling based on tariff and grid stress analysis</p>
            </div>
          </div>
          {schedule && (
            <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold w-fit">
              {schedule.costSavingsPercent || 22}% Cheaper than Peak
            </span>
          )}
        </div>

        {schedule ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Recommended Window</span>
                <span className="text-base font-extrabold text-cyan-300 font-mono mt-0.5 block">
                  {schedule.recommendedStartTime} – {schedule.recommendedEndTime}
                </span>
                <span className="text-[10px] text-slate-500">{schedule.chargingDurationHours} hrs estimated</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Recommended Station</span>
                <span className="text-sm font-bold text-white truncate mt-0.5 block">
                  {topStation?.name || 'Central Plaza Hub'}
                </span>
                <span className="text-[10px] text-emerald-400 font-mono">
                  {topStation?.distanceKm || 1.8} km away • {topStation?.pricePerKwh || 12.5} ₹/kWh
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Estimated Cost</span>
                <span className="text-base font-extrabold text-white font-mono mt-0.5 block">
                  ₹{schedule.estimatedCost}
                </span>
                <span className="text-[10px] text-slate-500">{schedule.requiredEnergyKwh} kWh needed</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Grid Condition</span>
                <span className="text-xs font-bold text-emerald-400 uppercase mt-1 block">
                  {schedule.gridCondition}
                </span>
                <span className="text-[10px] text-slate-500">Low baseline coincidence load</span>
              </div>
            </div>

            {/* Reason for Recommendation */}
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                  Reason for Recommendation
                </span>
                <p className="text-xs text-slate-200 leading-relaxed italic">
                  &quot;{schedule.reason}&quot;
                </p>
              </div>
              <button
                onClick={() => onNavigate('/smart-scheduler')}
                className="px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-all"
              >
                <span>View Schedule</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 rounded-xl bg-slate-900/40 border border-slate-800/80 text-center space-y-3">
            <p className="text-xs text-slate-400">No charging recommendation available yet. Configure your EV profile to calculate optimal charging schedules.</p>
            <button
              onClick={() => onNavigate('/ev-profile')}
              className="px-4 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-semibold"
            >
              Configure EV Profile
            </button>
          </div>
        )}
      </div>

      {/* 4. CHARGING & GRID ANALYTICS (24-Hour Demand Prediction & Load Shifting) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <span>Charging &amp; Grid Analytics</span>
            </h2>
            <p className="text-xs text-slate-400">
              Simulation-based Demand Analysis &amp; Grid Load Shifting Model
            </p>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
            Simulation Analytics
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 24-HOUR DEMAND PREDICTION */}
          <div className="lg:col-span-6 glass-panel p-5 rounded-2xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  24-Hour Demand Prediction
                </h3>
                <p className="text-[10px] text-slate-400">Simulated metropolitan demand curve</p>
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

            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={demandPredictionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="demandAreaGradDash" x1="0" y1="0" x2="0" y2="1">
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
                    formatter={(val: any) => [`${val} MW`, 'Grid Demand']}
                    labelFormatter={(label) => `Hour: ${label}`}
                  />
                  <Area
                    type="monotone"
                    dataKey="demand"
                    name="Demand (MW)"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    fill="url(#demandAreaGradDash)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
              <span>Optimal charging window: <strong className="text-emerald-400 font-mono">23:00 – 05:00</strong></span>
              <span className="text-[10px] text-slate-500">Illustrative simulation</span>
            </div>
          </div>

          {/* GRID LOAD SHIFTING */}
          <div className="lg:col-span-6 glass-panel p-5 rounded-2xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  Grid Load Shifting
                </h3>
                <p className="text-[10px] text-slate-400">Before vs After smart schedule coordination</p>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold">
                Peak Shaved: -{peakReductionMw} MW ({peakReductionPct}%)
              </span>
            </div>

            <div className="h-52 w-full">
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
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <Line
                    type="monotone"
                    dataKey="beforeAIScheduling"
                    name="Before Smart Scheduling"
                    stroke="#ef4444"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="afterAIScheduling"
                    name="After Smart Scheduling"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
              <span>Coincidence peak reduced from <strong className="text-red-400 font-mono">{immediatePeak} MW</strong> to <strong className="text-emerald-400 font-mono">{smartPeak} MW</strong></span>
              <span className="text-[10px] text-slate-500">Calculated metric</span>
            </div>
          </div>
        </div>
      </div>

      {/* 5. CHARGING STATUS (SIMULATION TELEMETRY) */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
              <Gauge className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-white">Charging Status</h2>
              <p className="text-[11px] text-slate-400">Live vehicle telemetry &amp; CC-CV charging profile status</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('/charging')}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-all"
          >
            <Play className="w-3 h-3 text-cyan-400" />
            <span>Launch Simulation</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Current SOC</span>
            <span className="text-xl font-extrabold text-cyan-300 font-mono mt-0.5 block">{currentSoc}%</span>
            <span className="text-[10px] text-slate-500">Pack charge</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Charging Status</span>
            <span className="text-xs font-bold text-slate-200 uppercase mt-1 block">
              Standby
            </span>
            <span className="text-[10px] text-slate-500">Hardware idle</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Charging Power</span>
            <span className="text-xl font-extrabold text-white font-mono mt-0.5 block">
              {evProfile ? `${simMaxPower} kW` : '-- kW'}
            </span>
            <span className="text-[10px] text-slate-500">Peak rating</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Charging Current</span>
            <span className="text-xl font-extrabold text-white font-mono mt-0.5 block">
              {evProfile ? `${simNominalCurrent} A` : '-- A'}
            </span>
            <span className="text-[10px] text-slate-500">Nominal current</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Charging Voltage</span>
            <span className="text-xl font-extrabold text-amber-400 font-mono mt-0.5 block">
              {simVoltage} V
            </span>
            <span className="text-[10px] text-slate-500">Regulated bus</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Charging Mode</span>
            <span className="text-xs font-bold text-emerald-400 mt-1 block truncate">
              {simMode}
            </span>
            <span className="text-[10px] text-slate-500">&le;80% CC, &gt;80% CV</span>
          </div>
        </div>
      </div>

      {/* 6. UPCOMING BOOKING & 7. RECENT CHARGING HISTORY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* UPCOMING BOOKING */}
        <div className="lg:col-span-5 glass-panel p-6 rounded-2xl border border-slate-800 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Upcoming Booking</h3>
            </div>
            <button
              onClick={() => onNavigate('/bookings')}
              className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors font-medium"
            >
              All Bookings →
            </button>
          </div>

          {nextBooking ? (
            <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="font-bold text-sm text-white">{nextBooking.stationName}</h4>
                  <p className="text-xs text-slate-400">{nextBooking.chargerType}</p>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase">
                  {nextBooking.status}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-mono pt-2 border-t border-slate-800">
                <div>
                  <span className="text-slate-500 block text-[10px]">DATE</span>
                  <span className="text-slate-200">{nextBooking.date}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">TIME</span>
                  <span className="text-cyan-300">{nextBooking.startTime} – {nextBooking.endTime}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">EST. COST</span>
                  <span className="text-emerald-300">₹{nextBooking.estimatedCost}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-slate-900/40 border border-slate-800/80 text-center space-y-3">
              <p className="text-xs text-slate-400">No upcoming charging session</p>
              <button
                onClick={() => onNavigate('/stations')}
                className="px-4 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-semibold"
              >
                Find a Station
              </button>
            </div>
          )}
        </div>

        {/* RECENT CHARGING HISTORY */}
        <div className="lg:col-span-7 glass-panel p-6 rounded-2xl border border-slate-800 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-purple-400" />
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Recent Charging History</h3>
            </div>
            <button
              onClick={() => onNavigate('/history')}
              className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors font-medium"
            >
              View Full History →
            </button>
          </div>

          {recentSessions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400 font-semibold uppercase text-[10px]">
                  <tr>
                    <th className="pb-2">Date</th>
                    <th className="pb-2">Station</th>
                    <th className="pb-2">Energy</th>
                    <th className="pb-2">Charger Type</th>
                    <th className="pb-2 text-right">Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono text-slate-300">
                  {recentSessions.map((s) => (
                    <tr key={s.sessionId} className="hover:bg-slate-900/40">
                      <td className="py-2.5 text-slate-400 font-mono text-[11px]">
                        {new Date(s.startTime).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>
                      <td className="py-2.5 font-sans font-medium text-white">{s.stationName}</td>
                      <td className="py-2.5 text-cyan-300">{s.energyConsumed} kWh</td>
                      <td className="py-2.5 text-slate-400">{s.chargerType}</td>
                      <td className="py-2.5 text-white font-bold text-right">₹{s.cost}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-slate-900/40 border border-slate-800/80 text-center space-y-3">
              <p className="text-xs text-slate-400">No charging history available</p>
              <button
                onClick={() => onNavigate('/history')}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-semibold"
              >
                View Full History
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
