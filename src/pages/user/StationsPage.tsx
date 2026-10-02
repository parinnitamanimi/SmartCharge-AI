import React, { useState, useEffect, useMemo } from 'react';
import {
  MapPin,
  Search,
  SlidersHorizontal,
  Navigation,
  Sparkles,
  Zap,
  Clock,
  Compass,
  CheckCircle,
  ExternalLink,
  ChevronDown,
  CalendarCheck,
  List,
  Map as MapIcon,
  RefreshCw,
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { ChargingStation, ChargerType } from '../../types';
import { calculateHaversineDistance, rankStationsByRecommendation } from '../../services/recommendationEngine';
import { StationMap } from '../../components/map/StationMap';
import { BookingModal } from '../../components/booking/BookingModal';
import { INITIAL_DEMO_STATIONS } from '../../services/demoData';

interface StationsPageProps {
  onNavigate: (route: string) => void;
}

export const StationsPage: React.FC<StationsPageProps> = ({ onNavigate }) => {
  const { evProfile } = useAuth();

  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [loading, setLoading] = useState(true);

  // GPS Coordinates & Status
  const [userCoords, setUserCoords] = useState<{ lat: number; lon: number }>({
    lat: 12.9716,
    lon: 77.5946,
  });
  const [gpsStatus, setGpsStatus] = useState<'pending' | 'granted' | 'denied'>('pending');
  const [gpsErrorMsg, setGpsErrorMsg] = useState<string | null>(null);

  // View mode
  const [viewMode, setViewMode] = useState<'both' | 'map' | 'list'>('both');

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChargerType, setSelectedChargerType] = useState<string>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<string>('all');
  const [maxPrice, setMaxPrice] = useState<number>(20);
  const [maxDistance, setMaxDistance] = useState<number>(30);
  const [sortBy, setSortBy] = useState<'recommendation' | 'distance' | 'price' | 'availability'>('recommendation');

  // Booking & Selection
  const [selectedStation, setSelectedStation] = useState<ChargingStation | null>(null);
  const [bookingStation, setBookingStation] = useState<ChargingStation | null>(null);
  const [bookingToast, setBookingToast] = useState<string | null>(null);

  // Request GPS Location
  const requestGPSLocation = () => {
    if ('geolocation' in navigator) {
      setGpsStatus('pending');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          });
          setGpsStatus('granted');
          setGpsErrorMsg(null);
        },
        (err) => {
          console.warn('Geolocation warning:', err.message);
          setGpsStatus('denied');
          setGpsErrorMsg(
            'GPS permission was not granted. Using default metropolitan coordinates (Bengaluru Hub). You can still search and view stations accurately.'
          );
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    } else {
      setGpsStatus('denied');
      setGpsErrorMsg('Geolocation is not supported by your browser.');
    }
  };

  useEffect(() => {
    requestGPSLocation();
  }, []);

  // Fetch Firestore Charging Stations in Real Time
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'chargingStations'),
      (snap) => {
        const loaded = snap.docs.map((d) => d.data() as ChargingStation);
        if (loaded.length > 0) {
          setStations(loaded);
        } else {
          setStations(INITIAL_DEMO_STATIONS as ChargingStation[]);
        }
        setLoading(false);
      },
      (err) => {
        console.warn('Using baseline stations fallback:', err.message);
        setStations(INITIAL_DEMO_STATIONS as ChargingStation[]);
        setLoading(false);
      }
    );

    return () => unsub();
  }, []);

  // Compute recommendation ranking and distance
  const ranked = useMemo(() => {
    return rankStationsByRecommendation(stations, {
      userLat: userCoords.lat,
      userLon: userCoords.lon,
      requiredChargerType: evProfile?.chargerType,
    });
  }, [stations, userCoords, evProfile?.chargerType]);

  // Filter & Sort
  const filteredStations = useMemo(() => {
    let result = ranked.map((r) => r.station);

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.address.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q)
      );
    }

    // Charger Type
    if (selectedChargerType !== 'all') {
      result = result.filter((s) => s.chargerTypes.includes(selectedChargerType as ChargerType));
    }

    // Availability
    if (availabilityFilter === 'available') {
      result = result.filter((s) => s.availableSlots > 0 && s.status === 'Available');
    }

    // Price
    result = result.filter((s) => s.pricePerKwh <= maxPrice);

    // Distance
    result = result.filter((s) => (s.distanceKm || 0) <= maxDistance);

    // Sorting
    if (sortBy === 'distance') {
      result.sort((a, b) => (a.distanceKm || 0) - (b.distanceKm || 0));
    } else if (sortBy === 'price') {
      result.sort((a, b) => a.pricePerKwh - b.pricePerKwh);
    } else if (sortBy === 'availability') {
      result.sort((a, b) => b.availableSlots - a.availableSlots);
    } else {
      // Sort by Recommendation score
      result.sort((a, b) => (b.recommendationScore || 0) - (a.recommendationScore || 0));
    }

    return result;
  }, [ranked, searchQuery, selectedChargerType, availabilityFilter, maxPrice, maxDistance, sortBy]);

  const handleGetDirections = (station: ChargingStation) => {
    const osmUrl = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${userCoords.lat},${userCoords.lon}%3B${station.latitude},${station.longitude}`;
    window.open(osmUrl, '_blank');
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Toast Alert */}
      {bookingToast && (
        <div className="fixed bottom-6 right-6 z-50 p-4 rounded-xl bg-emerald-500/90 text-slate-950 font-bold text-xs shadow-2xl flex items-center gap-2 animate-bounce">
          <CheckCircle className="w-4 h-4" />
          <span>{bookingToast}</span>
        </div>
      )}

      {/* Booking Modal */}
      {bookingStation && (
        <BookingModal
          station={bookingStation}
          onClose={() => setBookingStation(null)}
          onSuccess={(bId) => {
            setBookingStation(null);
            setBookingToast(`Slot reserved successfully! Booking Ref: ${bId}`);
            setTimeout(() => setBookingToast(null), 4000);
          }}
        />
      )}

      {/* Page Title & GPS Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Compass className="w-6 h-6 text-cyan-400" />
            <span>Charging Station Finder &amp; GPS Locator</span>
          </h1>
          <p className="text-xs text-slate-400">
            Real-time Leaflet &amp; OpenStreetMap telemetry with dynamic Haversine distance and multi-factor recommendation
          </p>
        </div>

        {/* GPS location pill */}
        <div className="flex items-center gap-2">
          <button
            onClick={requestGPSLocation}
            className={`px-3 py-1.5 rounded-full border text-xs flex items-center gap-2 font-mono transition-all ${
              gpsStatus === 'granted'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
            }`}
            title="Refresh GPS Coordinates"
          >
            <Navigation
              className={`w-3.5 h-3.5 ${
                gpsStatus === 'granted' ? 'text-emerald-400 animate-pulse' : 'text-slate-400'
              }`}
            />
            <span>
              {gpsStatus === 'granted'
                ? `GPS: ${userCoords.lat.toFixed(3)}, ${userCoords.lon.toFixed(3)}`
                : 'Locate Me'}
            </span>
          </button>

          {/* View mode toggle */}
          <div className="flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5 text-xs">
            <button
              onClick={() => setViewMode('both')}
              className={`px-2 py-1 rounded-md ${
                viewMode === 'both' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400'
              }`}
            >
              Split
            </button>
            <button
              onClick={() => setViewMode('map')}
              className={`px-2 py-1 rounded-md ${
                viewMode === 'map' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400'
              }`}
            >
              Map
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-2 py-1 rounded-md ${
                viewMode === 'list' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400'
              }`}
            >
              List
            </button>
          </div>
        </div>
      </div>

      {/* GPS Status note if denied */}
      {gpsErrorMsg && (
        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-xs text-slate-400 flex items-center justify-between">
          <span>{gpsErrorMsg}</span>
          <button
            onClick={requestGPSLocation}
            className="text-cyan-400 hover:underline font-semibold ml-2"
          >
            Retry GPS
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="glass-panel p-4 rounded-2xl border border-slate-800 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          {/* Search box */}
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search station name, address, hub..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Charger Type Filter */}
          <div className="sm:col-span-3">
            <select
              value={selectedChargerType}
              onChange={(e) => setSelectedChargerType(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs focus:outline-none focus:border-cyan-500"
            >
              <option value="all">All Charger Types</option>
              <option value="DC Fast">DC Fast (50kW+)</option>
              <option value="DC Ultra Fast">DC Ultra Fast (120kW+)</option>
              <option value="AC Fast">AC Fast (22kW)</option>
              <option value="AC Slow">AC Slow (3.3kW)</option>
            </select>
          </div>

          {/* Availability Filter */}
          <div className="sm:col-span-2">
            <select
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs focus:outline-none focus:border-cyan-500"
            >
              <option value="all">All Status</option>
              <option value="available">Ready Slots Only</option>
            </select>
          </div>

          {/* Sort Option */}
          <div className="sm:col-span-2">
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as 'recommendation' | 'distance' | 'price' | 'availability'
                )
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-cyan-300 text-xs font-semibold focus:outline-none focus:border-cyan-500"
            >
              <option value="recommendation">AI Recommended</option>
              <option value="distance">Nearest Distance</option>
              <option value="price">Lowest Price</option>
              <option value="availability">Most Slots Ready</option>
            </select>
          </div>
        </div>

        {/* Sliders for Price & Distance */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80 text-xs">
          <div className="flex items-center gap-3">
            <span className="text-slate-400 w-24 shrink-0">Max Tariff:</span>
            <input
              type="range"
              min="8"
              max="25"
              step="0.5"
              value={maxPrice}
              onChange={(e) => setMaxPrice(parseFloat(e.target.value))}
              className="flex-1 accent-cyan-400 cursor-pointer"
            />
            <span className="font-mono text-cyan-300 font-bold w-16 text-right">
              ₹{maxPrice}/kWh
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-slate-400 w-24 shrink-0">Max Radius:</span>
            <input
              type="range"
              min="5"
              max="50"
              step="5"
              value={maxDistance}
              onChange={(e) => setMaxDistance(parseInt(e.target.value, 10))}
              className="flex-1 accent-emerald-400 cursor-pointer"
            />
            <span className="font-mono text-emerald-300 font-bold w-16 text-right">
              {maxDistance} km
            </span>
          </div>
        </div>
      </div>

      {/* Main Content Area: Map and/or List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Interactive Leaflet Map */}
        {(viewMode === 'both' || viewMode === 'map') && (
          <div className={viewMode === 'both' ? 'lg:col-span-6' : 'lg:col-span-12'}>
            <StationMap
              userLocation={userCoords}
              stations={filteredStations}
              selectedStation={selectedStation}
              onSelectStation={(st) => setSelectedStation(st)}
              onBookStation={(st) => setBookingStation(st)}
            />
          </div>
        )}

        {/* Station Cards List */}
        {(viewMode === 'both' || viewMode === 'list') && (
          <div
            className={`space-y-4 ${
              viewMode === 'both'
                ? 'lg:col-span-6 max-h-[750px] overflow-y-auto pr-1'
                : 'lg:col-span-12'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-400 px-1">
              <span>Showing {filteredStations.length} matching stations</span>
              <span className="font-mono">Refreshed live via Firestore</span>
            </div>

            {filteredStations.length === 0 ? (
              <div className="glass-card p-8 rounded-2xl text-center text-xs text-slate-400 space-y-2">
                <p>No charging stations match your filter parameters.</p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedChargerType('all');
                    setAvailabilityFilter('all');
                    setMaxPrice(25);
                    setMaxDistance(50);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-semibold"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredStations.map((station, idx) => {
                const isTopPick = idx === 0 && sortBy === 'recommendation';
                const isSelected = selectedStation?.stationId === station.stationId;

                return (
                  <div
                    key={station.stationId}
                    onClick={() => setSelectedStation(station)}
                    className={`glass-card p-5 rounded-2xl cursor-pointer transition-all border ${
                      isSelected
                        ? 'border-cyan-400 shadow-lg shadow-cyan-950/40 bg-slate-900/90'
                        : isTopPick
                        ? 'border-cyan-500/40 bg-cyan-950/10'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-sm text-white">{station.name}</h3>
                          {isTopPick && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-cyan-400" />
                              <span>AI Recommended</span>
                            </span>
                          )}
                          {station.isDemo && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 font-mono">
                              Demo Station
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {station.address}, {station.city}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-sm font-extrabold text-cyan-300 font-mono block">
                          {station.distanceKm ?? '--'} km
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">Haversine GPS</span>
                      </div>
                    </div>

                    {/* AI Recommendation Reason */}
                    {station.recommendationReason && (
                      <div className="my-2 p-2 rounded-lg bg-slate-900/60 border border-slate-800/80 text-[11px] text-slate-300 italic flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>{station.recommendationReason}</span>
                      </div>
                    )}

                    {/* Station Metrics Badges */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 my-3 text-[11px] font-mono">
                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                        <span className="text-slate-500 block text-[9px]">SLOTS READY</span>
                        <span
                          className={`font-bold ${
                            station.availableSlots > 0 ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {station.availableSlots} / {station.totalSlots}
                        </span>
                      </div>

                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                        <span className="text-slate-500 block text-[9px]">CHARGING POWER</span>
                        <span className="font-bold text-cyan-300">{station.chargingPower} kW</span>
                      </div>

                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                        <span className="text-slate-500 block text-[9px]">TARIFF / KWH</span>
                        <span className="font-bold text-white">₹{station.pricePerKwh}</span>
                      </div>

                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                        <span className="text-slate-500 block text-[9px]">EST. WAIT</span>
                        <span className="font-bold text-slate-300">{station.estimatedWaitingTime}m</span>
                      </div>
                    </div>

                    {/* Charger Types & Renewable share */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/60 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {station.chargerTypes.map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]"
                          >
                            {t}
                          </span>
                        ))}
                        <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px] border border-emerald-500/20 font-mono">
                          {station.renewablePercentage}% Renewable
                        </span>
                      </div>

                      {/* Station Cost & Charging Estimate when selected */}
                    {isSelected && (
                      <div className="mt-3 p-3.5 rounded-xl bg-slate-900 border border-cyan-500/30 space-y-2 text-xs font-mono">
                        <div className="flex items-center justify-between text-slate-300 font-sans font-bold">
                          <span className="flex items-center gap-1.5 text-cyan-400">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Station Cost &amp; Energy Estimate</span>
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {evProfile ? evProfile.vehicleName : 'Default 40.5 kWh'}
                          </span>
                        </div>

                        {evProfile ? (
                          (() => {
                            const reqKwh = Number(
                              ((evProfile.batteryCapacity * Math.max(0, (evProfile.targetSOC || 90) - evProfile.currentSOC)) / 100).toFixed(1)
                            );
                            const estCost = Math.round(reqKwh * station.pricePerKwh);
                            const effectivePower = Math.min(station.chargingPower, evProfile.maxChargingPower || station.chargingPower);
                            const estMins = Math.round((reqKwh / (effectivePower || 50)) * 60);

                            return (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                                <div>
                                  <span className="text-slate-400 block text-[10px]">Energy Required:</span>
                                  <span className="text-cyan-300 font-bold">{reqKwh} kWh</span>
                                </div>
                                <div>
                                  <span className="text-slate-400 block text-[10px]">Price per kWh:</span>
                                  <span className="text-white font-bold">₹{station.pricePerKwh}</span>
                                </div>
                                <div>
                                  <span className="text-slate-400 block text-[10px]">Est. Duration:</span>
                                  <span className="text-slate-200 font-bold">{estMins} mins</span>
                                </div>
                                <div>
                                  <span className="text-slate-400 block text-[10px]">Total Est. Cost:</span>
                                  <span className="text-emerald-400 font-bold text-xs">₹{estCost}</span>
                                </div>
                              </div>
                            );
                          })()
                        ) : (
                          <div className="text-[11px] text-slate-400 italic">
                            Configure your EV Profile to calculate exact energy requirement and cost for this station.
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Buttons */}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleGetDirections(station);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1 transition-all"
                          title="Open OpenStreetMap Navigation"
                        >
                          <Navigation className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Directions</span>
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setBookingStation(station);
                          }}
                          disabled={station.availableSlots <= 0}
                          className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs shadow-md transition-all disabled:opacity-50"
                        >
                          Book Slot
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
