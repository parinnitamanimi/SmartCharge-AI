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
  ChevronRight,
  Sliders,
  Shield,
  Layers,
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
import { collection, query, where, getDocs, limit, orderBy } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { ChargingStation, GridHourRecord, Booking, ChargingSession } from '../../types';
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

  // Fetch Firestore data: Stations, Grid, Next Booking, Recent Sessions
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

        // Fetch user-specific bookings & sessions from Firestore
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
                limit(3)
              )
            );
            setRecentSessions(sessionsSnap.docs.map((d) => d.data() as ChargingSession));
          } catch (userErr) {
            console.warn('Note on user booking/sessions loading:', userErr);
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

  // Welcome user name (from authentic account)
  const userName =
    userProfile?.name ||
    currentUser?.displayName ||
    currentUser?.email?.split('@')[0] ||
    'EV Driver';

  // 24-HOUR DEMAND PREDICTION Data Prep
  const demandPredictionData = gridData.map((g) => {
    const timeLabel = `${g.hour.toString().padStart(2, '0')}:00`;
    const isPeak = g.hour >= 18 && g.hour <= 22;
    const isOffPeak = g.hour >= 23 || g.hour <= 6;
    return {
      time: timeLabel,
      demand: g.totalDemandMw || Number((g.baseDemandMw + g.evDemandImmediateMw).toFixed(1)),
      category: isPeak ? 'Peak' : isOffPeak ? 'Off-Peak' : 'Normal',
    };
  });

  // GRID LOAD SHIFTING Data Prep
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
    beforeSmartScheduling: Number((g.baseDemandMw + g.evDemandImmediateMw).toFixed(1)),
    afterSmartScheduling: Number((g.baseDemandMw + g.evDemandSmartMw).toFixed(1)),
  }));

  // Charging telemetry calculations
  const batteryVoltage = evProfile?.batteryVoltage || 400;
  const maxPower = evProfile?.maxChargingPower || 50;
  const maxCurrent = Math.round((maxPower * 1000) / batteryVoltage);
  const socMode = (evProfile?.currentSOC ?? 0) >= 80 ? 'CV (Constant Voltage)' : 'CC (Constant Current)';

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 1. WELCOME / USER SUMMARY */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <span>Welcome back, {userName}</span>
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Intelligent EV telemetry, optimal charging windows, and grid coordination
            </p>
          </div>

          {evProfile && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-900 text-cyan-300 border border-cyan-500/30 font-mono">
                {evProfile.vehicleName}
              </span>
              <button
                onClick={() => onNavigate('/ev-profile')}
                className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded-lg hover:bg-slate-900 transition-colors"
              >
                Settings →
              </button>
            </div>
          )}
        </div>

        {/* Configured EV Status Overview */}
        {evProfile ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">EV Model</span>
              <span className="text-sm sm:text-base font-bold text-white truncate block">
                {evProfile.vehicleName}
              </span>
              <span className="text-[10px] text-slate-500 font-mono block mt-0.5">
                {evProfile.chargerType}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Battery Capacity</span>
              <span className="text-sm sm:text-base font-extrabold text-white font-mono block">
                {evProfile.batteryCapacity} <span className="text-xs font-normal text-slate-400">kWh</span>
              </span>
              <span className="text-[10px] text-slate-500 font-mono block mt-0.5">
                Max {evProfile.maxChargingPower} kW
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="flex justify-between items-center">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Current SOC</span>
                <span className="text-[10px] font-mono text-cyan-400">Target {evProfile.targetSOC}%</span>
              </div>
              <span className="text-sm sm:text-base font-extrabold text-cyan-300 font-mono block">
                {evProfile.currentSOC}%
              </span>
              <div className="w-full h-1.5 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400"
                  style={{ width: `${Math.min(100, Math.max(5, evProfile.currentSOC))}%` }}
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Vehicle Status</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 mt-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                {evProfile.currentSOC >= 100 ? 'Fully Charged' : 'Standby (Ready)'}
              </span>
              <span className="text-[10px] text-slate-500 font-mono block mt-0.5">
                ~{Math.round(evProfile.batteryCapacity * (evProfile.currentSOC / 100) * 6.5)} km range
              </span>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center space-y-2">
            <p className="text-xs text-slate-400">EV profile not configured.</p>
            <button
              onClick={() => onNavigate('/ev-profile')}
              className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs hover:bg-cyan-400 transition-colors"
            >
              Configure EV Profile
            </button>
          </div>
        )}
      </div>

      {/* 2. QUICK ACTIONS */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          onClick={() => onNavigate('/stations')}
          className="p-4 rounded-xl bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-cyan-500/40 text-left transition-all group flex flex-col justify-between"
        >
          <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 w-fit group-hover:scale-105 transition-transform">
            <MapPin className="w-4 h-4" />
          </div>
          <div className="mt-3">
            <span className="font-bold text-xs text-white block group-hover:text-cyan-300 transition-colors">
              Find Station
            </span>
            <span className="text-[11px] text-slate-400">Nearby GPS stations</span>
          </div>
        </button>

        <button
          onClick={() => onNavigate('/smart-scheduler')}
          className="p-4 rounded-xl bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-emerald-500/40 text-left transition-all group flex flex-col justify-between"
        >
          <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 w-fit group-hover:scale-105 transition-transform">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div className="mt-3">
            <span className="font-bold text-xs text-white block group-hover:text-emerald-300 transition-colors">
              Smart Scheduler
            </span>
            <span className="text-[11px] text-slate-400">Off-peak tariff window</span>
          </div>
        </button>

        <button
          onClick={() => onNavigate('/bookings')}
          className="p-4 rounded-xl bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-purple-500/40 text-left transition-all group flex flex-col justify-between"
        >
          <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400 w-fit group-hover:scale-105 transition-transform">
            <CalendarCheck className="w-4 h-4" />
          </div>
          <div className="mt-3">
            <span className="font-bold text-xs text-white block group-hover:text-purple-300 transition-colors">
              Book Charging
            </span>
            <span className="text-[11px] text-slate-400">Reserve charging slot</span>
          </div>
        </button>

        <button
          onClick={() => onNavigate('/charging')}
          className="p-4 rounded-xl bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-cyan-500/40 text-left transition-all group flex flex-col justify-between"
        >
          <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-300 w-fit group-hover:scale-105 transition-transform">
            <Play className="w-4 h-4" />
          </div>
          <div className="mt-3">
            <span className="font-bold text-xs text-white block group-hover:text-cyan-300 transition-colors">
              Charging Simulation
            </span>
            <span className="text-[11px] text-slate-400">CC-CV simulator</span>
          </div>
        </button>
      </div>

      {/* Row: AI SMART CHARGING & CHARGING STATUS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 3. AI SMART CHARGING */}
        <div className="lg:col-span-6 glass-panel p-6 rounded-2xl border border-slate-800 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-bold text-white">Smart Charging Recommendation</h2>
            </div>
            {schedule && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold">
                {schedule.costSavingsPercent || 22}% Cheaper
              </span>
            )}
          </div>

          {schedule ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Recommended Window</span>
                  <span className="text-sm font-bold text-cyan-300 font-mono">
                    {schedule.recommendedStartTime} – {schedule.recommendedEndTime}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Recommended Station</span>
                  <span className="text-sm font-bold text-white truncate block">
                    {topStation?.name || 'Local Hub Terminal'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Estimated Cost</span>
                  <span className="text-sm font-bold text-emerald-300 font-mono">
                    ₹{schedule.estimatedCost}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Expected Duration</span>
                  <span className="text-sm font-bold text-white font-mono">
                    {Math.round(schedule.chargingDurationHours * 60)} mins
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                  Reason for Recommendation:
                </span>
                <p className="text-[11px] text-slate-300 leading-relaxed italic">
                  &quot;{schedule.reason}&quot;
                </p>
              </div>

              <button
                onClick={() => onNavigate('/smart-scheduler')}
                className="w-full py-2.5 px-4 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center justify-center gap-2 transition-all"
              >
                <span>View Schedule</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="py-8 text-center space-y-2">
              <p className="text-xs text-slate-400">No charging recommendation available yet.</p>
              <button
                onClick={() => onNavigate('/ev-profile')}
                className="text-xs text-cyan-400 hover:underline"
              >
                Configure EV Profile to generate schedule →
              </button>
            </div>
          )}
        </div>

        {/* 4. CHARGING STATUS */}
        <div className="lg:col-span-6 glass-panel p-6 rounded-2xl border border-slate-800 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
                <Gauge className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-bold text-white">Charging Status</h2>
            </div>
            <button
              onClick={() => onNavigate('/charging')}
              className="text-xs text-cyan-400 hover:text-cyan-300 font-medium"
            >
              Open Simulator →
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Current SOC</span>
              <span className="text-xl font-extrabold text-cyan-300 font-mono">
                {evProfile ? `${evProfile.currentSOC}%` : '-- %'}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Status</span>
              <span className="text-xs font-bold text-slate-300 block mt-1">
                {evProfile ? (evProfile.currentSOC >= 100 ? 'Fully Charged' : 'Standby') : 'Inactive'}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Charging Power</span>
              <span className="text-xl font-extrabold text-white font-mono">
                {evProfile ? `${evProfile.maxChargingPower}` : '--'} <span className="text-xs font-normal text-slate-400">kW</span>
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Charging Current</span>
              <span className="text-xl font-extrabold text-white font-mono">
                {evProfile ? `${maxCurrent}` : '--'} <span className="text-xs font-normal text-slate-400">A</span>
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Charging Voltage</span>
              <span className="text-xl font-extrabold text-amber-400 font-mono">
                {batteryVoltage} <span className="text-xs font-normal text-slate-400">V</span>
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Mode</span>
              <span className="text-xs font-extrabold text-emerald-400 font-mono block mt-1">
                {socMode}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Hardware Standby (Simulation ready)</span>
            <button
              onClick={() => onNavigate('/charging')}
              className="text-cyan-400 hover:underline font-semibold"
            >
              Start CC-CV Run →
            </button>
          </div>
        </div>
      </div>

      {/* 5. CHARGING & GRID ANALYTICS (Section 4 & Section 9) */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-purple-400" />
              <span>Charging &amp; Grid Analytics</span>
            </h2>
            <p className="text-xs text-slate-400">
              Simulation-based demand analysis, load shifting, and AI scheduling impact
            </p>
          </div>
          <div className="text-right">
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold">
              Peak Reduction: -{peakReductionMw} MW ({peakReductionPct}%)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 24-Hour Demand Prediction Chart */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-300">24-Hour Charging Demand Prediction</span>
              <div className="flex items-center gap-2 text-[10px] font-mono">
                <span className="text-red-400">• Peak (18:00–22:00)</span>
                <span className="text-emerald-400">• Off-Peak (23:00–06:00)</span>
              </div>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={demandPredictionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gridDemandArea" x1="0" y1="0" x2="0" y2="1">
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
                  />
                  <Area
                    type="monotone"
                    dataKey="demand"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    fill="url(#gridDemandArea)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[10px] text-slate-500 italic">
              *Diurnal simulation demand model for predictive grid optimization
            </p>
          </div>

          {/* Grid Load Shifting Chart */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-300">Load Shifting Comparison</span>
              <span className="text-[10px] text-slate-400 font-mono">Coordinated Smart Shifting</span>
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
                    dataKey="beforeSmartScheduling"
                    name="Before Smart Scheduling"
                    stroke="#ef4444"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="afterSmartScheduling"
                    name="After Smart Scheduling"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[10px] text-slate-500 italic">
              Evening peak shaved from {immediatePeak} MW down to {smartPeak} MW via scheduled off-peak charging
            </p>
          </div>
        </div>
      </div>

      {/* Row: UPCOMING BOOKING & RECENT CHARGING HISTORY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 6. UPCOMING BOOKING */}
        <div className="lg:col-span-6 glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-white">Upcoming Booking</h2>
            </div>
            <button
              onClick={() => onNavigate('/bookings')}
              className="text-xs text-cyan-400 hover:text-cyan-300 font-medium"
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
            <div className="py-8 text-center space-y-3">
              <p className="text-xs text-slate-400">No upcoming charging session</p>
              <button
                onClick={() => onNavigate('/stations')}
                className="px-4 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition-colors"
              >
                Find a Station
              </button>
            </div>
          )}
        </div>

        {/* 7. RECENT CHARGING HISTORY */}
        <div className="lg:col-span-6 glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-bold text-white">Recent Charging History</h2>
            </div>
            <button
              onClick={() => onNavigate('/history')}
              className="text-xs text-cyan-400 hover:text-cyan-300 font-medium"
            >
              View Full History →
            </button>
          </div>

          {recentSessions.length > 0 ? (
            <div className="space-y-2.5">
              {recentSessions.map((s) => (
                <div
                  key={s.sessionId}
                  className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between text-xs"
                >
                  <div>
                    <h4 className="font-semibold text-white">{s.stationName}</h4>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {new Date(s.startTime).toLocaleDateString()} • {s.chargerType}
                    </span>
                  </div>
                  <div className="text-right font-mono">
                    <span className="text-cyan-300 font-bold block">{s.energyConsumed} kWh</span>
                    <span className="text-[10px] text-emerald-400">₹{s.cost}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center space-y-2">
              <p className="text-xs text-slate-400">No charging history available</p>
              <button
                onClick={() => onNavigate('/charging')}
                className="text-xs text-cyan-400 hover:underline"
              >
                Simulate a charging session →
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 8. RESEARCH BASIS FOOTNOTE (Section 8) */}
      <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>
            <strong className="text-slate-300">Research Basis:</strong> SmartCharge AI is inspired by the smart EV charging and scheduling concepts discussed in the IEEE ICIMA-2026 base paper.
          </span>
        </div>
      </div>
    </div>
  );
};
