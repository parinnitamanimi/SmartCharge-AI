import React, { useState, useEffect } from 'react';
import {
  CalendarClock,
  Zap,
  TrendingDown,
  Sparkles,
  ShieldCheck,
  Clock,
  Activity,
  Layers,
  CheckCircle2,
  AlertCircle,
  CalendarCheck,
  Sliders,
  DollarSign,
  Sun,
  Wind,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { EVProfile, GridHourRecord, ChargingStation, ChargingUrgency } from '../../types';
import { generateChargingSchedule, calculateRequiredEnergy } from '../../services/smartScheduler';
import { MLArchitectureNotice } from '../../components/common/MLArchitectureNotice';
import { BookingModal } from '../../components/booking/BookingModal';
import { INITIAL_DEMO_STATIONS, INITIAL_GRID_24H_DATA } from '../../services/demoData';

interface SmartSchedulerPageProps {
  onNavigate: (route: string) => void;
}

export const SmartSchedulerPage: React.FC<SmartSchedulerPageProps> = ({ onNavigate }) => {
  const { evProfile, updateEVProfile } = useAuth();

  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [selectedStation, setSelectedStation] = useState<ChargingStation | null>(null);
  const [gridRecords, setGridRecords] = useState<GridHourRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Editable parameters for schedule exploration
  const [currentSOC, setCurrentSOC] = useState<number>(evProfile?.currentSOC || 35);
  const [targetSOC, setTargetSOC] = useState<number>(evProfile?.targetSOC || 90);
  const [departureTime, setDepartureTime] = useState<string>(
    evProfile?.requiredDepartureTime || '07:30'
  );
  const [urgency, setUrgency] = useState<ChargingUrgency>(
    evProfile?.chargingUrgency || 'normal'
  );

  // Booking modal
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [scheduleBookedToast, setScheduleBookedToast] = useState<string | null>(null);

  // Load Firestore stations & grid demand profiles
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [stSnap, grSnap] = await Promise.all([
          getDocs(collection(db, 'chargingStations')),
          getDocs(collection(db, 'gridData')),
        ]);

        const loadedStations = stSnap.docs.map((d) => d.data() as ChargingStation);
        const finalStations = loadedStations.length > 0 ? loadedStations : (INITIAL_DEMO_STATIONS as ChargingStation[]);
        setStations(finalStations);
        if (finalStations.length > 0) {
          setSelectedStation(finalStations[0]);
        }

        const loadedGrid = grSnap.docs.map((d) => d.data() as GridHourRecord);
        setGridRecords(loadedGrid.length > 0 ? loadedGrid : INITIAL_GRID_24H_DATA);
      } catch (err) {
        console.warn('Note on scheduler data loading (using fallback):', err);
        setStations(INITIAL_DEMO_STATIONS as ChargingStation[]);
        setSelectedStation(INITIAL_DEMO_STATIONS[0] as ChargingStation);
        setGridRecords(INITIAL_GRID_24H_DATA);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  // Sync initial values with evProfile
  useEffect(() => {
    if (evProfile) {
      setCurrentSOC(evProfile.currentSOC);
      setTargetSOC(evProfile.targetSOC);
      setDepartureTime(evProfile.requiredDepartureTime || '07:30');
      setUrgency(evProfile.chargingUrgency || 'normal');
    }
  }, [evProfile]);

  // Construct active EV profile for scheduling
  const activeEV: EVProfile = {
    evId: evProfile?.evId || 'ev-current',
    userId: evProfile?.userId || '',
    vehicleName: evProfile?.vehicleName || 'Tata Nexon EV Max',
    batteryCapacity: evProfile?.batteryCapacity || 40.5,
    currentSOC,
    targetSOC,
    maxChargingPower: evProfile?.maxChargingPower || 50,
    chargerType: evProfile?.chargerType || 'DC Fast',
    batteryVoltage: evProfile?.batteryVoltage || 400,
    preferredChargingTime: evProfile?.preferredChargingTime || '22:00',
    requiredDepartureTime: departureTime,
    chargingUrgency: urgency,
    updatedAt: new Date().toISOString(),
  };

  // Generate Smart Schedule
  const schedule = generateChargingSchedule(
    activeEV,
    gridRecords,
    selectedStation || undefined,
    urgency,
    departureTime
  );

  // Chart data preparing: Grid load and Price by slot
  const chartData = schedule.slots.map((s) => ({
    time: s.timeString,
    gridLoad: s.gridLoadMw,
    price: s.electricityPrice,
    score: s.score,
    renewable: s.renewablePercentage,
    isRecommended: s.isRecommended ? 1 : 0,
  }));

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Toast Alert */}
      {scheduleBookedToast && (
        <div className="fixed bottom-6 right-6 z-50 p-4 rounded-xl bg-emerald-500/90 text-slate-950 font-bold text-xs shadow-2xl flex items-center gap-2 animate-bounce">
          <CheckCircle2 className="w-4 h-4" />
          <span>{scheduleBookedToast}</span>
        </div>
      )}

      {/* Booking Modal */}
      {showBookingModal && selectedStation && (
        <BookingModal
          station={selectedStation}
          initialStartTime={schedule.recommendedStartTime}
          initialEndTime={schedule.recommendedEndTime}
          onClose={() => setShowBookingModal(false)}
          onSuccess={(bId) => {
            setShowBookingModal(false);
            setScheduleBookedToast(`Smart schedule booked! Reference: ${bId}`);
            setTimeout(() => setScheduleBookedToast(null), 4000);
          }}
        />
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <CalendarClock className="w-6 h-6 text-cyan-400" />
            <span>Smart EV Charging Scheduler</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
              Core Engine
            </span>
          </h1>
          <p className="text-xs text-slate-400">
            Multi-objective optimization algorithm balancing dynamic tariffs, grid peak load, green energy, and user departure deadlines
          </p>
        </div>

        <button
          onClick={() => setShowBookingModal(true)}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/25 flex items-center gap-2 transition-all transform hover:-translate-y-0.5"
        >
          <CalendarCheck className="w-4 h-4" />
          <span>Book Recommended Schedule</span>
        </button>
      </div>

      <MLArchitectureNotice />

      {/* Input Parameters Control Bar */}
      <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
          <Sliders className="w-3.5 h-3.5" />
          <span>Scheduler Simulation Inputs &amp; Deadlines</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Target Station */}
          <div>
            <label className="block text-slate-400 mb-1 font-semibold">Target Station</label>
            <select
              value={selectedStation?.stationId || ''}
              onChange={(e) => {
                const found = stations.find((s) => s.stationId === e.target.value);
                if (found) setSelectedStation(found);
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-500"
            >
              {stations.map((st) => (
                <option key={st.stationId} value={st.stationId}>
                  {st.name} ({st.chargingPower} kW)
                </option>
              ))}
            </select>
          </div>

          {/* Departure Deadline */}
          <div>
            <label className="block text-slate-400 mb-1 font-semibold">Departure Deadline</label>
            <input
              type="time"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Urgency */}
          <div>
            <label className="block text-slate-400 mb-1 font-semibold">Charging Urgency</label>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as ChargingUrgency)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-500"
            >
              <option value="normal">Normal (Cost &amp; Grid Equilibrium)</option>
              <option value="high">High (Accelerated Slot Search)</option>
              <option value="urgent">Urgent (Earliest Feasible)</option>
              <option value="low">Low (Maximum Tariff Savings)</option>
            </select>
          </div>

          {/* Target SOC */}
          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-400 font-semibold">SOC Delta</span>
              <span className="font-mono text-cyan-300 font-bold">
                {currentSOC}% → {targetSOC}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="50"
                max="100"
                step="5"
                value={targetSOC}
                onChange={(e) => setTargetSOC(parseInt(e.target.value, 10))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Recommended Output Highlight Panel */}
      <div className="glass-panel p-6 sm:p-8 rounded-2xl border border-cyan-500/40 relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-[100px] pointer-events-none" />

        <div className="relative space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono uppercase tracking-widest text-cyan-400 font-bold">
                  AI SMART CHARGING SCHEDULE RESULT
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-[10px] uppercase border border-emerald-500/30">
                  {schedule.costSavingsPercent}% Saved vs Immediate
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
                Optimized Window: {schedule.recommendedStartTime} — {schedule.recommendedEndTime}
              </h2>
            </div>

            <button
              onClick={() => setShowBookingModal(true)}
              className="py-2.5 px-6 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-extrabold text-xs shadow-lg shadow-cyan-500/30 transition-all flex items-center justify-center gap-2 shrink-0"
            >
              <CalendarCheck className="w-4 h-4" />
              <span>BOOK THIS SCHEDULE</span>
            </button>
          </div>

          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                Start Window
              </span>
              <span className="text-base font-extrabold text-cyan-300 font-mono">
                {schedule.recommendedStartTime}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                Completion
              </span>
              <span className="text-base font-extrabold text-emerald-300 font-mono">
                {schedule.recommendedEndTime}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                Duration
              </span>
              <span className="text-base font-extrabold text-white font-mono">
                {schedule.chargingDurationHours} hrs
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                Required Energy
              </span>
              <span className="text-base font-extrabold text-white font-mono">
                {schedule.requiredEnergyKwh} kWh
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                Estimated Tariff
              </span>
              <span className="text-base font-extrabold text-emerald-400 font-mono">
                ₹{schedule.estimatedCost}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                Grid Condition
              </span>
              <span className="text-xs font-bold text-slate-200 uppercase font-mono mt-1 block">
                {schedule.gridCondition}
              </span>
            </div>
          </div>

          {/* Rationale Banner */}
          <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-slate-300">
              <strong className="text-white">Optimization Rationale: </strong>
              {schedule.reason}
            </div>
          </div>

          {/* Immediate vs Smart Scheduled Comparison */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-xl bg-red-950/20 border border-red-500/20 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-red-400 uppercase text-[11px]">
                  Immediate Unscheduled Charging
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-500/20 text-red-300">
                  Peak Grid Stress
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Start Time:</span>
                <span className="font-mono text-slate-200">
                  {schedule.immediateComparison.startTime}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Est. Charging Cost:</span>
                <span className="font-mono text-red-300 font-bold">
                  ₹{schedule.immediateComparison.estimatedCost}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Grid Strain:</span>
                <span className="font-mono text-red-400">
                  {schedule.immediateComparison.gridCondition}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-400 uppercase text-[11px]">
                  Smart Scheduled Charging
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                  Load Shifted
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Start Time:</span>
                <span className="font-mono text-cyan-300">{schedule.recommendedStartTime}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Est. Charging Cost:</span>
                <span className="font-mono text-emerald-300 font-bold">
                  ₹{schedule.estimatedCost} ({schedule.costSavingsPercent}% Cheaper)
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Grid Strain:</span>
                <span className="font-mono text-emerald-400">{schedule.gridCondition}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 24-Hour Rolling Time Slot Heatmap */}
      <div className="glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">24-Hour Scheduling Matrix &amp; Scores</h3>
            <p className="text-xs text-slate-400">
              Rolling hourly assessment of tariff, grid MW load, and renewable availability
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-cyan-400 inline-block"></span>
              <span>Recommended Slot</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-slate-700 inline-block"></span>
              <span>Regular Slot</span>
            </span>
          </div>
        </div>

        {/* Slot Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
          {schedule.slots.map((slot) => (
            <div
              key={slot.timeString}
              className={`p-2.5 rounded-xl border text-xs font-mono transition-all ${
                slot.isRecommended
                  ? 'bg-cyan-500/20 border-cyan-400 shadow-md shadow-cyan-950/50'
                  : 'bg-slate-900/60 border-slate-800/80 hover:border-slate-700'
              }`}
            >
              <div className="flex justify-between items-center mb-1">
                <span className={`font-bold ${slot.isRecommended ? 'text-cyan-300' : 'text-slate-300'}`}>
                  {slot.timeString}
                </span>
                <span
                  className={`text-[9px] px-1 py-0.2 rounded ${
                    slot.gridStatus === 'PEAK DEMAND'
                      ? 'bg-red-500/20 text-red-400'
                      : slot.gridStatus === 'LOW DEMAND'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {slot.gridStatus === 'PEAK DEMAND' ? 'PEAK' : slot.gridStatus === 'LOW DEMAND' ? 'OFF' : 'MID'}
                </span>
              </div>

              <div className="text-[10px] text-slate-400 space-y-0.5">
                <div>₹{slot.electricityPrice}/kWh</div>
                <div>{slot.renewablePercentage}% Green</div>
                <div className="text-right pt-1 font-bold text-white">Score: {slot.score}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Chart: Tariff Curve and Grid Demand Over Next 24 Hours */}
        <div className="pt-4 border-t border-slate-800">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
            Grid Demand (MW) vs Electricity Tariff (₹/kWh)
          </h4>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="gridLoadGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="priceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#38bdf8',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="gridLoad"
                  name="Grid Demand (MW)"
                  stroke="#0ea5e9"
                  fillOpacity={1}
                  fill="url(#gridLoadGrad)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="price"
                  name="Price (₹/kWh)"
                  stroke="#f59e0b"
                  fillOpacity={1}
                  fill="url(#priceGrad)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
