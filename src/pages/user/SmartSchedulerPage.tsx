import React, { useState, useEffect } from 'react';
import {
  CalendarClock,
  Sparkles,
  CheckCircle2,
  CalendarCheck,
  Sliders,
  MapPin,
  ArrowRight,
  GitBranch,
  LayoutGrid,
  Table2,
  ShieldAlert,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import {
  EVProfile,
  GridHourRecord,
  ChargingStation,
  ChargingUrgency,
  MLModelType,
  MLPredictionResult,
} from '../../types';
import { generateChargingSchedule, calculateRequiredEnergy } from '../../services/smartScheduler';
import {
  extractRawChargingFeatures,
  predictWithTrainedModelAPI,
} from '../../services/mlChargingPredictor';
import { MLArchitectureNotice } from '../../components/common/MLArchitectureNotice';
import { BookingModal } from '../../components/booking/BookingModal';
import { INITIAL_DEMO_STATIONS, INITIAL_GRID_24H_DATA } from '../../services/demoData';
import { MLPredictionPanel } from '../../components/scheduler/MLPredictionPanel';
import { LoadShiftingAndBalancePanel } from '../../components/scheduler/LoadShiftingAndBalancePanel';

interface SmartSchedulerPageProps {
  onNavigate: (route: string) => void;
}

export const SmartSchedulerPage: React.FC<SmartSchedulerPageProps> = ({ onNavigate: _onNavigate }) => {
  const { evProfile } = useAuth();

  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [selectedStation, setSelectedStation] = useState<ChargingStation | null>(null);
  const [gridRecords, setGridRecords] = useState<GridHourRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // User geolocation for nearby station load-balancing calculation
  const [userCoords, setUserCoords] = useState<{ lat: number; lon: number }>({
    lat: 12.9716,
    lon: 77.5946,
  });

  // Editable parameters for schedule exploration
  const [currentSOC, setCurrentSOC] = useState<number>(evProfile?.currentSOC || 35);
  const [targetSOC, setTargetSOC] = useState<number>(evProfile?.targetSOC || 90);
  const [departureTime, setDepartureTime] = useState<string>(
    evProfile?.requiredDepartureTime || '07:30'
  );
  const [urgency, setUrgency] = useState<ChargingUrgency>(
    evProfile?.chargingUrgency || 'normal'
  );

  // Research paper inputs: Requested Start Time, Temperature (°C), Peak Threshold (MW), ML Model
  const [requestedStartTime, setRequestedStartTime] = useState<string>('18:00');
  const [temperatureC, setTemperatureC] = useState<number>(26);
  const [peakThresholdMw, setPeakThresholdMw] = useState<number>(320);
  const [selectedModel, setSelectedModel] = useState<MLModelType>('random_forest');

  // Optional external trained ML inference API hook
  const [mlEndpointUrl, setMlEndpointUrl] = useState<string>('');
  const [externalPrediction, setExternalPrediction] = useState<MLPredictionResult | null>(null);
  const [isTestingEndpoint, setIsTestingEndpoint] = useState(false);
  const [endpointStatusMsg, setEndpointStatusMsg] = useState<string | null>(null);

  // Matrix display mode ('cards' | 'table')
  const [matrixView, setMatrixView] = useState<'cards' | 'table'>('cards');

  // Booking modal
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [scheduleBookedToast, setScheduleBookedToast] = useState<string | null>(null);

  // Browser geolocation for station distance balancing
  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          });
        },
        () => {
          // Keep default reference coordinates silently
        },
        { timeout: 4000 }
      );
    }
  }, []);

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
        const finalStations =
          loadedStations.length > 0 ? loadedStations : (INITIAL_DEMO_STATIONS as ChargingStation[]);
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
      if (evProfile.preferredChargingTime) {
        setRequestedStartTime(evProfile.preferredChargingTime);
      }
    }
  }, [evProfile]);

  // Clear external override if user changes model or station inputs so fallback stays fresh
  useEffect(() => {
    setExternalPrediction(null);
  }, [selectedModel, selectedStation?.stationId, currentSOC, targetSOC, temperatureC, requestedStartTime]);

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
    preferredChargingTime: requestedStartTime,
    requiredDepartureTime: departureTime,
    chargingUrgency: urgency,
    updatedAt: new Date().toISOString(),
  };

  const parsedRequestedHour = parseInt(requestedStartTime.split(':')[0] || '18', 10);
  const requestedStartHour = Number.isNaN(parsedRequestedHour) ? 18 : parsedRequestedHour;

  // Generate Smart Schedule using the 12-step research algorithm
  const schedule = generateChargingSchedule(
    activeEV,
    gridRecords,
    selectedStation || undefined,
    urgency,
    departureTime,
    {
      requestedStartHour,
      temperatureC,
      peakThresholdMw,
      allStations: stations,
      selectedModel,
      userLat: userCoords.lat,
      userLon: userCoords.lon,
      externalPredictionOverride: externalPrediction,
    }
  );

  const researchSummary = schedule.researchSummary;

  const handleTestExternalEndpoint = async () => {
    if (!mlEndpointUrl.trim()) {
      setExternalPrediction(null);
      setEndpointStatusMsg('No endpoint URL provided — using transparent fallback heuristic mode.');
      return;
    }

    setIsTestingEndpoint(true);
    setEndpointStatusMsg(null);
    try {
      const reqEnergy = calculateRequiredEnergy(
        activeEV.batteryCapacity,
        activeEV.currentSOC,
        activeEV.targetSOC
      );
      const raw = extractRawChargingFeatures({
        station: selectedStation || undefined,
        evProfile: activeEV,
        requestedEnergyKwh: reqEnergy,
        chargingDurationHours: schedule.chargingDurationHours,
        startHour: parseInt(schedule.recommendedStartTime.split(':')[0], 10) || requestedStartHour,
        energyRatePerKwh: selectedStation?.pricePerKwh || 11.5,
        temperatureC,
      });

      const res = await predictWithTrainedModelAPI(raw, selectedModel, {
        endpointUrl: mlEndpointUrl.trim(),
      });

      if (res.modelMode === 'trained_api_connected') {
        setExternalPrediction(res);
        setEndpointStatusMsg('Connected to trained ML inference endpoint successfully.');
      } else {
        setExternalPrediction(null);
        setEndpointStatusMsg(
          'Endpoint unreachable or returned an incompatible schema — reverted safely to fallback heuristic mode.'
        );
      }
    } finally {
      setIsTestingEndpoint(false);
    }
  };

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
            ML-ready charging pattern prediction, peak-to-off-peak load shifting (4 PM–9 PM to 12 AM–6 AM), ±2h intelligent rescheduling, and multi-station balancing
          </p>
        </div>

        <button
          onClick={() => setShowBookingModal(true)}
          disabled={loading || !selectedStation}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/25 flex items-center gap-2 transition-all transform hover:-translate-y-0.5 disabled:opacity-50"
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
          <span>Scheduler Simulation Inputs, Thresholds &amp; Environmental Features</span>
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
                  {st.name} ({st.chargingPower} kW • {st.availableSlots}/{st.totalSlots} free)
                </option>
              ))}
            </select>
          </div>

          {/* Requested Start Time */}
          <div>
            <label className="block text-slate-400 mb-1 font-semibold">
              Requested Charging Time
            </label>
            <input
              type="time"
              value={requestedStartTime}
              onChange={(e) => setRequestedStartTime(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
            />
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
              <option value="low">Low (Maximum Off-Peak Savings)</option>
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

          {/* Ambient Temperature Feature */}
          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-400 font-semibold">Ambient Temperature</span>
              <span className="font-mono text-amber-300 font-bold">{temperatureC}°C</span>
            </div>
            <input
              type="range"
              min="-5"
              max="45"
              step="1"
              value={temperatureC}
              onChange={(e) => setTemperatureC(parseInt(e.target.value, 10))}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Peak-Energy Threshold */}
          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-400 font-semibold">Peak Grid Threshold</span>
              <span className="font-mono text-red-300 font-bold">{peakThresholdMw} MW</span>
            </div>
            <input
              type="range"
              min="280"
              max="420"
              step="5"
              value={peakThresholdMw}
              onChange={(e) => setPeakThresholdMw(parseInt(e.target.value, 10))}
              className="w-full accent-red-400 cursor-pointer"
            />
          </div>

          {/* ML Model Adapter */}
          <div>
            <label className="block text-slate-400 mb-1 font-semibold">ML Model Adapter</label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value as MLModelType)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-500"
            >
              <option value="random_forest">
                Random Forest ({externalPrediction?.modelMode === 'trained_api_connected' ? 'API' : 'Fallback'})
              </option>
              <option value="xgboost">
                XGBoost ({externalPrediction?.modelMode === 'trained_api_connected' ? 'API' : 'Fallback'})
              </option>
            </select>
          </div>
        </div>
      </div>

      {/* A. ML Charging Pattern Prediction & Feature Engineering */}
      {researchSummary && (
        <MLPredictionPanel
          mlPrediction={researchSummary.mlPrediction}
          selectedModel={selectedModel}
          onSelectModel={setSelectedModel}
          mlEndpointUrl={mlEndpointUrl}
          onEndpointUrlChange={setMlEndpointUrl}
          onTestEndpoint={handleTestExternalEndpoint}
          isTestingEndpoint={isTestingEndpoint}
          endpointStatusMsg={endpointStatusMsg}
        />
      )}

      {/* B. Recommended Output Highlight Panel + Intelligent Rescheduling Pipeline */}
      <div className="glass-panel p-6 sm:p-8 rounded-2xl border border-cyan-500/40 relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-[100px] pointer-events-none" />

        <div className="relative space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono uppercase tracking-widest text-cyan-400 font-bold">
                  OPTIMIZED CHARGING SCHEDULE &amp; ENERGY SUMMARY
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-[10px] uppercase border border-emerald-500/30">
                  {schedule.costSavingsPercent}% Saved vs Requested Time
                </span>
                {researchSummary && (
                  <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 font-bold text-[10px] uppercase border border-cyan-500/30">
                    {researchSummary.reschedulingStage}
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
                Optimized Window: {schedule.recommendedStartTime} — {schedule.recommendedEndTime}
              </h2>
            </div>

            <button
              onClick={() => setShowBookingModal(true)}
              disabled={!selectedStation}
              className="py-2.5 px-6 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-extrabold text-xs shadow-lg shadow-cyan-500/30 transition-all flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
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
                Required / Pred. Energy
              </span>
              <span className="text-sm font-extrabold text-white font-mono">
                {schedule.requiredEnergyKwh} / {researchSummary?.mlPrediction.predictedEnergyKwh ?? schedule.requiredEnergyKwh} kWh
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

          {/* Intelligent Rescheduling Decision Pipeline (Steps 7-11) */}
          {researchSummary && (
            <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <GitBranch className="w-4 h-4 text-cyan-400" />
                  <span>Intelligent Rescheduling Decision Flow (Peak Threshold → ±2h Window → Off-Peak 12 AM–6 AM)</span>
                </div>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded border self-start ${
                    researchSummary.exceededPeakThreshold
                      ? 'bg-red-500/15 text-red-300 border-red-500/30'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  Requested {researchSummary.requestedStartTime}: {researchSummary.originalSlotGridDemandMw} MW vs{' '}
                  {researchSummary.peakThresholdMw} MW Threshold
                </span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {researchSummary.reschedulingReason}
              </p>

              {/* Nearby Alternative Station Balancing Suggestion */}
              {researchSummary.nearbyAlternativeStation && (
                <div className="p-3 rounded-xl bg-cyan-950/25 border border-cyan-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-cyan-300">
                        Nearby Station Load Balancing Opportunity:
                      </span>{' '}
                      <span className="text-slate-300">
                        {researchSummary.nearbyAlternativeStation.reason}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const alt = stations.find(
                        (s) => s.stationId === researchSummary.nearbyAlternativeStation?.stationId
                      );
                      if (alt) setSelectedStation(alt);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/40 font-semibold text-[11px] flex items-center gap-1 shrink-0 transition-all"
                  >
                    <span>Switch to {researchSummary.nearbyAlternativeStation.stationName}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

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
                  Requested / Unscheduled Charging
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-500/20 text-red-300">
                  {researchSummary?.exceededPeakThreshold ? 'Peak Threshold Exceeded' : 'Baseline'}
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

      {/* C. Peak (4 PM-9 PM) & Off-Peak (12 AM-6 AM) Load Management + Station Load Balancing */}
      {researchSummary && (
        <LoadShiftingAndBalancePanel
          slots={schedule.slots}
          researchSummary={researchSummary}
          selectedStationId={selectedStation?.stationId}
          stations={stations}
          onSelectStation={(st) => setSelectedStation(st)}
        />
      )}

      {/* D. 24-Hour Scheduling Matrix & Prediction Scores */}
      <div className="glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white">24-Hour Scheduling Matrix &amp; Scores</h3>
            <p className="text-xs text-slate-400">
              Rolling hourly assessment of predicted station usage, predicted energy (kWh), grid MW demand, Peak (4 PM–9 PM) / Off-Peak (12 AM–6 AM) period, and suitability score
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded bg-cyan-400 inline-block"></span>
                <span>Recommended</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded bg-emerald-400 inline-block"></span>
                <span>Off-Peak</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded bg-red-400 inline-block"></span>
                <span>Peak</span>
              </span>
            </div>

            <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setMatrixView('cards')}
                className={`px-2.5 py-1 rounded-lg flex items-center gap-1 font-semibold transition-all ${
                  matrixView === 'cards'
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setMatrixView('table')}
                className={`px-2.5 py-1 rounded-lg flex items-center gap-1 font-semibold transition-all ${
                  matrixView === 'table'
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Full Matrix</span>
              </button>
            </div>
          </div>
        </div>

        {/* Slot Cards View OR Full Matrix Table View */}
        {matrixView === 'cards' ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
            {schedule.slots.map((slot) => {
              const isPeakPeriod = slot.periodClassification === 'PEAK (4 PM–9 PM)';
              const isOffPeakPeriod = slot.periodClassification === 'OFF-PEAK (12 AM–6 AM)';

              return (
                <div
                  key={slot.timeString}
                  className={`p-2.5 rounded-xl border text-xs font-mono transition-all ${
                    slot.isRecommended
                      ? 'bg-cyan-500/20 border-cyan-400 shadow-md shadow-cyan-950/50'
                      : slot.exceedsPeakThreshold
                      ? 'bg-red-950/15 border-red-500/25 hover:border-red-500/40'
                      : 'bg-slate-900/60 border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  <div className="flex justify-between items-center mb-1">
                    <span
                      className={`font-bold ${slot.isRecommended ? 'text-cyan-300' : 'text-slate-300'}`}
                    >
                      {slot.timeString}
                    </span>
                    <span
                      className={`text-[9px] px-1 py-0.2 rounded ${
                        isPeakPeriod
                          ? 'bg-red-500/20 text-red-400'
                          : isOffPeakPeriod
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isPeakPeriod ? 'PEAK' : isOffPeakPeriod ? 'OFF' : 'STD'}
                    </span>
                  </div>

                  <div className="text-[10px] text-slate-400 space-y-0.5">
                    <div className="flex justify-between">
                      <span>Grid:</span>
                      <span className={slot.exceedsPeakThreshold ? 'text-red-300' : 'text-slate-300'}>
                        {slot.estimatedGridDemandMw ?? slot.gridLoadMw} MW
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Usage:</span>
                      <span className="text-slate-300">
                        {slot.predictedStationUsagePct ?? '—'}%
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Est kWh:</span>
                      <span className="text-slate-300">{slot.predictedEnergyKwh ?? '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>₹{slot.electricityPrice}</span>
                      <span>{slot.renewablePercentage}% Grn</span>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-slate-800/60">
                      <span className="text-[9px] text-cyan-300 truncate max-w-[60px]">
                        {slot.isRecommended ? 'REC' : slot.withinTwoHourWindow ? '±2h' : ''}
                      </span>
                      <span className="font-bold text-white">Score: {slot.score}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900/90 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                  <th className="py-2.5 px-3">Slot</th>
                  <th className="py-2.5 px-3">Period Classification</th>
                  <th className="py-2.5 px-3">Pred. Station Usage / Avail.</th>
                  <th className="py-2.5 px-3">Pred. Energy (kWh)</th>
                  <th className="py-2.5 px-3">Est. Grid Demand</th>
                  <th className="py-2.5 px-3">Tariff</th>
                  <th className="py-2.5 px-3">Score</th>
                  <th className="py-2.5 px-3">Charging Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono text-[11px]">
                {schedule.slots.map((slot) => {
                  const isPeakPeriod = slot.periodClassification === 'PEAK (4 PM–9 PM)';
                  const isOffPeakPeriod = slot.periodClassification === 'OFF-PEAK (12 AM–6 AM)';
                  return (
                    <tr
                      key={slot.timeString}
                      className={
                        slot.isRecommended
                          ? 'bg-cyan-500/10'
                          : 'hover:bg-slate-900/50 transition-colors'
                      }
                    >
                      <td className="py-2 px-3 font-bold text-white">{slot.timeString}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                            isPeakPeriod
                              ? 'bg-red-500/15 text-red-300 border border-red-500/25'
                              : isOffPeakPeriod
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {slot.periodClassification}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-300">
                        {slot.predictedStationUsagePct}% used ({slot.stationAvailability} bays)
                      </td>
                      <td className="py-2 px-3 text-emerald-300">{slot.predictedEnergyKwh} kWh</td>
                      <td className="py-2 px-3">
                        <span className={slot.exceedsPeakThreshold ? 'text-red-400 font-bold' : 'text-slate-300'}>
                          {slot.estimatedGridDemandMw ?? slot.gridLoadMw} MW
                        </span>
                        {slot.exceedsPeakThreshold && (
                          <ShieldAlert className="w-3 h-3 text-red-400 inline ml-1" />
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-300">₹{slot.electricityPrice}/kWh</td>
                      <td className="py-2 px-3 font-bold text-white">{slot.score}/100</td>
                      <td className="py-2 px-3">
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                            slot.isRecommended
                              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                              : slot.recommendedStatus === 'Peak Threshold Exceeded'
                              ? 'bg-red-500/15 text-red-300'
                              : slot.recommendedStatus === 'Off-Peak Optimal'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {slot.recommendedStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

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

