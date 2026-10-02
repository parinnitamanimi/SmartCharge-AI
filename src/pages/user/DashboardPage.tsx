import React, { useEffect, useState } from 'react';
import {
  Zap,
  MapPin,
  CalendarClock,
  CalendarCheck,
  Activity,
  ArrowRight,
  TrendingDown,
  Clock,
  Sparkles,
  ShieldCheck,
  Layers,
  ChevronRight,
} from 'lucide-react';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { BatteryCard } from '../../components/common/BatteryCard';
import { MLArchitectureNotice } from '../../components/common/MLArchitectureNotice';
import { ChargingStation, Booking, ChargingSession, GridHourRecord } from '../../types';
import { rankStationsByRecommendation } from '../../services/recommendationEngine';
import { generateChargingSchedule } from '../../services/smartScheduler';
import { INITIAL_DEMO_STATIONS, INITIAL_GRID_24H_DATA } from '../../services/demoData';

interface DashboardPageProps {
  onNavigate: (route: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const { currentUser, evProfile } = useAuth();

  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [nextBooking, setNextBooking] = useState<Booking | null>(null);
  const [recentSessions, setRecentSessions] = useState<ChargingSession[]>([]);
  const [gridData, setGridData] = useState<GridHourRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Default coordinate (Bengaluru tech corridor) or user GPS
  const [userCoords, setUserCoords] = useState<{ lat: number; lon: number }>({
    lat: 12.9716,
    lon: 77.5946,
  });

  // Attempt browser geolocation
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
          console.log('Using default reference coordinates for stations:', err.message);
        },
        { timeout: 5000 }
      );
    }
  }, []);

  // Fetch Firestore data
  useEffect(() => {
    async function loadDashboardData() {
      try {
        setLoading(true);

        // 1. Fetch Charging Stations
        const stationsSnap = await getDocs(collection(db, 'chargingStations'));
        const loadedStations = stationsSnap.docs.map((d) => d.data() as ChargingStation);
        setStations(loadedStations.length > 0 ? loadedStations : (INITIAL_DEMO_STATIONS as ChargingStation[]));

        // 2. Fetch Next Booking
        if (currentUser) {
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
          }

          // 3. Fetch Recent Sessions
          const sessionsSnap = await getDocs(
            query(
              collection(db, 'chargingSessions'),
              where('userId', '==', currentUser.uid),
              limit(3)
            )
          );
          setRecentSessions(sessionsSnap.docs.map((d) => d.data() as ChargingSession));
        }

        // 4. Fetch Grid Records
        const gridSnap = await getDocs(collection(db, 'gridData'));
        if (!gridSnap.empty) {
          setGridData(gridSnap.docs.map((d) => d.data() as GridHourRecord));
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
            Real-time battery metrics, predictive scheduling, and grid load-shifting coordination
          </p>
        </div>

        {/* Quick Action Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigate('/stations')}
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm"
          >
            <MapPin className="w-3.5 h-3.5 text-cyan-400" />
            <span>Find Station</span>
          </button>
          <button
            onClick={() => onNavigate('/smart-scheduler')}
            className="px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm"
          >
            <CalendarClock className="w-3.5 h-3.5 text-cyan-400" />
            <span>Smart Schedule</span>
          </button>
          <button
            onClick={() => onNavigate('/charging')}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-all shadow-md shadow-cyan-500/20"
          >
            <Zap className="w-3.5 h-3.5 fill-slate-950" />
            <span>Start CC-CV Simulation</span>
          </button>
        </div>
      </div>

      {/* ML Architecture Notice */}
      <MLArchitectureNotice />

      {/* Primary Row: Battery Visualizer + Smart Recommendation Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Visual Battery Card */}
        <div className="lg:col-span-7">
          <BatteryCard
            evProfile={evProfile}
            onEditClick={() => onNavigate('/ev-profile')}
          />
        </div>

        {/* Right Column: AI Smart Recommendation & Scheduling Snapshot */}
        <div className="lg:col-span-5 flex flex-col justify-between glass-panel p-6 rounded-2xl border border-slate-800 relative overflow-hidden">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Smart Scheduler Rationale</h3>
                  <p className="text-[11px] text-slate-400">Optimal tariff &amp; grid stress window</p>
                </div>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                {schedule?.costSavingsPercent || 18}% Cheaper
              </span>
            </div>

            {schedule ? (
              <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800/80 space-y-3">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Recommended Start</span>
                    <span className="text-base font-extrabold text-cyan-300 font-mono">
                      {schedule.recommendedStartTime}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Est. Completion</span>
                    <span className="text-base font-extrabold text-emerald-300 font-mono">
                      {schedule.recommendedEndTime}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Grid Stress Level</span>
                    <span className="text-xs font-bold text-slate-200 uppercase">
                      {schedule.gridCondition}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Estimated Cost</span>
                    <span className="text-base font-extrabold text-white font-mono">
                      ₹{schedule.estimatedCost}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-300 pt-2 border-t border-slate-800 leading-relaxed italic">
                  &quot;{schedule.reason}&quot;
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Configuring vehicle schedule...</p>
            )}
          </div>

          <div className="pt-4 flex items-center justify-between">
            <button
              onClick={() => onNavigate('/smart-scheduler')}
              className="w-full py-2.5 px-4 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center justify-center gap-2 transition-all"
            >
              <span>View Full 24-Hour Schedule Heatmap</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Secondary Row: Next Reservation & Top Nearby Station */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Next Booking Card */}
        <div className="glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Next Reserved Slot</h3>
            </div>
            <button
              onClick={() => onNavigate('/bookings')}
              className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
            >
              <span>All Bookings</span>
              <ChevronRight className="w-3 h-3" />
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
                  <span className="text-cyan-300">
                    {nextBooking.startTime} - {nextBooking.endTime}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">EST. COST</span>
                  <span className="text-emerald-300">₹{nextBooking.estimatedCost}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-slate-900/40 border border-slate-800/80 text-center space-y-2">
              <p className="text-xs text-slate-400">No active charging reservations.</p>
              <button
                onClick={() => onNavigate('/stations')}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 hover:bg-cyan-500/20"
              >
                Reserve a Slot Now
              </button>
            </div>
          )}
        </div>

        {/* Top Recommended Station */}
        <div className="glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-cyan-400" />
              <h3 className="text-sm font-bold text-white">Top Recommended Station</h3>
            </div>
            <button
              onClick={() => onNavigate('/stations')}
              className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
            >
              <span>View Map</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          {topStation ? (
            <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-sm text-white">{topStation.name}</h4>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 font-bold">
                      AI Rank #1
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate max-w-[240px]">
                    {topStation.address}, {topStation.city}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-emerald-400 font-mono">
                    {topStation.distanceKm} km
                  </span>
                  <span className="block text-[10px] text-slate-500">
                    {topStation.availableSlots}/{topStation.totalSlots} Slots Ready
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono">
                  {topStation.chargingPower} kW
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                  ₹{topStation.pricePerKwh}/kWh
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  {topStation.renewablePercentage}% Green Energy
                </span>
              </div>

              <div className="pt-2 flex items-center justify-between border-t border-slate-800">
                <span className="text-[11px] text-slate-400 italic truncate max-w-[220px]">
                  {topStation.recommendationReason}
                </span>
                <button
                  onClick={() => onNavigate(`/stations`)}
                  className="px-3 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs"
                >
                  Book Slot
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-slate-900/40 border border-slate-800/80 text-center">
              <p className="text-xs text-slate-400">Loading nearby station metrics...</p>
            </div>
          )}
        </div>
      </div>

      {/* Tertiary Row: Recent Charging Sessions Table / Card */}
      <div className="glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-purple-400" />
            <h3 className="text-sm font-bold text-white">Recent Charging Sessions</h3>
          </div>
          <button
            onClick={() => onNavigate('/history')}
            className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
          >
            <span>View Full History</span>
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>

        {recentSessions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400 font-semibold uppercase text-[10px]">
                <tr>
                  <th className="pb-2">Station / Hub</th>
                  <th className="pb-2">Energy (kWh)</th>
                  <th className="pb-2">SOC Delta</th>
                  <th className="pb-2">Charger Type</th>
                  <th className="pb-2">Cost</th>
                  <th className="pb-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono text-slate-300">
                {recentSessions.map((s) => (
                  <tr key={s.sessionId} className="hover:bg-slate-900/40">
                    <td className="py-2.5 font-sans font-medium text-white">{s.stationName}</td>
                    <td className="py-2.5 text-cyan-300">{s.energyConsumed} kWh</td>
                    <td className="py-2.5 text-slate-400">
                      {s.initialSOC}% → <span className="text-emerald-400">{s.finalSOC}%</span>
                    </td>
                    <td className="py-2.5 text-slate-400">{s.chargerType}</td>
                    <td className="py-2.5 text-white font-bold">₹{s.cost}</td>
                    <td className="py-2.5 text-slate-500 text-[11px]">
                      {new Date(s.startTime).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-900/40 text-center text-xs text-slate-400">
            No completed charging sessions recorded yet. Try running the{' '}
            <button
              onClick={() => onNavigate('/charging')}
              className="text-cyan-400 underline hover:text-cyan-300"
            >
              CC-CV Charging Simulator
            </button>
            !
          </div>
        )}
      </div>
    </div>
  );
};
