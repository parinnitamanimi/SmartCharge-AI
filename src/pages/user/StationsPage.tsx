import React, { useState, useMemo } from 'react';
import {
  Search,
  Navigation,
  Sparkles,
  Compass,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  XCircle,
  Loader2,
  MapPin,
  Database,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { StationMap } from '../../components/map/StationMap';
import {
  evaluateAndRankVizagStations,
  loadOfficialVizagStations,
  VizagChargingStation,
} from '../../services/vizagStationDataset';

interface StationsPageProps {
  onNavigate: (route: string) => void;
}

type GpsStatus = 'idle' | 'detecting' | 'granted' | 'denied' | 'unavailable' | 'timeout' | 'unsupported';

export const StationsPage: React.FC<StationsPageProps> = ({ onNavigate }) => {
  const { evProfile } = useAuth();

  // Official Visakhapatnam Excel dataset (37 records, single source of truth)
  const baseStations = useMemo(() => loadOfficialVizagStations(), []);

  // Real browser GPS coordinates ONLY (never hardcoded or simulated)
  const [userCoords, setUserCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  // View mode
  const [viewMode, setViewMode] = useState<'both' | 'map' | 'list'>('both');

  // Search, Filters & Sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedConnector, setSelectedConnector] = useState<string>('all');
  const [compatibilityFilter, setCompatibilityFilter] = useState<'all' | 'compatible' | 'partial_or_unknown'>('all');
  const [minPowerKw, setMinPowerKw] = useState<number>(0);
  const [searchRadiusKm, setSearchRadiusKm] = useState<number>(20);
  const [limitByRadius, setLimitByRadius] = useState<boolean>(true);
  const [sortBy, setSortBy] = useState<'distance' | 'recommendation' | 'power'>('distance');

  // Selected station on map/list
  const [selectedStation, setSelectedStation] = useState<VizagChargingStation | null>(null);

  // Distinct connector types directly from the dataset
  const datasetConnectorTypes = useMemo(() => {
    const set = new Set<string>();
    baseStations.forEach((s) => {
      if (s.chargerType && s.chargerType !== 'Not Available') {
        set.add(s.chargerType);
      }
    });
    return Array.from(set).sort();
  }, [baseStations]);

  // Trigger real Browser Geolocation API
  const handleUseCurrentLocation = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('unsupported');
      setGpsMessage('Geolocation is not supported by your current browser.');
      return;
    }

    setGpsStatus('detecting');
    setGpsMessage('Requesting permission and detecting your actual GPS coordinates...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
        setGpsStatus('granted');
        setGpsMessage(null);
        setSelectedStation(null);
        setLimitByRadius(true);
        setSortBy('distance');
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
          setGpsMessage(
            'Location permission was denied. Enable browser location access and click "Use My Current Location" to search nearby stations by GPS.'
          );
        } else if (err.code === err.TIMEOUT) {
          setGpsStatus('timeout');
          setGpsMessage(
            'GPS detection timed out before a fix could be acquired. Please try again.'
          );
        } else {
          setGpsStatus('unavailable');
          setGpsMessage(
            'Current GPS position is unavailable from your device/network. You can retry GPS detection or browse all Visakhapatnam district stations below.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Enrich dataset stations with Haversine distance (if GPS granted) + EV compatibility + recommendation score
  const evaluatedStations = useMemo(() => {
    return evaluateAndRankVizagStations(baseStations, {
      userCoords,
      evProfile: evProfile || null,
    });
  }, [baseStations, userCoords, evProfile]);

  // Apply Search, Filters & Sort
  const filteredStations = useMemo(() => {
    let result = [...evaluatedStations];

    // 1. Search by name, address, locality, or operator
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.address.toLowerCase().includes(q) ||
          s.locality.toLowerCase().includes(q) ||
          s.operator.toLowerCase().includes(q) ||
          s.chargerType.toLowerCase().includes(q)
      );
    }

    // 2. Connector type filter
    if (selectedConnector !== 'all') {
      result = result.filter((s) => s.chargerType === selectedConnector);
    }

    // 3. Compatibility filter
    if (compatibilityFilter !== 'all') {
      result = result.filter((s) => s.compatibility.status === compatibilityFilter);
    }

    // 4. Charging power filter
    if (minPowerKw > 0) {
      result = result.filter((s) => (s.chargerRatingKw ?? 0) >= minPowerKw);
    }

    // 5. Geographical distance radius filter (applies when GPS coordinates are detected and radius limit is enabled)
    if (userCoords && limitByRadius) {
      result = result.filter(
        (s) => s.distanceKm !== null && s.distanceKm <= searchRadiusKm
      );
    }

    // 6. Sorting
    if (sortBy === 'distance' && userCoords) {
      result.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    } else if (sortBy === 'power') {
      result.sort((a, b) => (b.chargerRatingKw ?? 0) - (a.chargerRatingKw ?? 0));
    } else {
      result.sort((a, b) => {
        if (b.recommendationScore !== a.recommendationScore) {
          return b.recommendationScore - a.recommendationScore;
        }
        return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
      });
    }

    return result;
  }, [
    evaluatedStations,
    searchQuery,
    selectedConnector,
    compatibilityFilter,
    minPowerKw,
    userCoords,
    limitByRadius,
    searchRadiusKm,
    sortBy,
  ]);

  const buildGoogleMapsUrl = (station: VizagChargingStation): string => {
    const origin = userCoords ? `&origin=${userCoords.lat},${userCoords.lon}` : '';
    return `https://www.google.com/maps/dir/?api=1${origin}&destination=${station.latitude},${station.longitude}`;
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setSelectedConnector('all');
    setCompatibilityFilter('all');
    setMinPowerKw(0);
    setSearchRadiusKm(20);
    setLimitByRadius(false);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header & Use My Current Location Action */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Compass className="w-6 h-6 text-cyan-400" />
              <span>Find EV Charging Stations</span>
            </h1>
            <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
              Visakhapatnam District • {baseStations.length} Official Stations
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Official BEE &amp; HPCL Visakhapatnam dataset with Haversine GPS distance calculation, EV connector compatibility, and Google Maps directions
          </p>
        </div>

        {/* GPS Controls & View Switcher */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={gpsStatus === 'detecting'}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/25 flex items-center gap-2 transition-all disabled:opacity-70"
          >
            {gpsStatus === 'detecting' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Detecting GPS...</span>
              </>
            ) : (
              <>
                <Navigation className="w-4 h-4" />
                <span>Use My Current Location</span>
              </>
            )}
          </button>

          {userCoords && (
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={gpsStatus === 'detecting'}
              title="Refresh Current Location"
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-emerald-500/30 text-emerald-300 text-xs font-mono flex items-center gap-1.5 transition-all"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${gpsStatus === 'detecting' ? 'animate-spin' : ''}`} />
              <span>
                {userCoords.lat.toFixed(4)}, {userCoords.lon.toFixed(4)}
              </span>
            </button>
          )}

          {/* View mode toggle */}
          <div className="flex items-center rounded-xl bg-slate-900 border border-slate-800 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('both')}
              className={`px-2.5 py-1.5 rounded-lg ${
                viewMode === 'both' ? 'bg-cyan-500/20 text-cyan-300 font-semibold' : 'text-slate-400'
              }`}
            >
              Split
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`px-2.5 py-1.5 rounded-lg ${
                viewMode === 'map' ? 'bg-cyan-500/20 text-cyan-300 font-semibold' : 'text-slate-400'
              }`}
            >
              Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-2.5 py-1.5 rounded-lg ${
                viewMode === 'list' ? 'bg-cyan-500/20 text-cyan-300 font-semibold' : 'text-slate-400'
              }`}
            >
              List
            </button>
          </div>
        </div>
      </div>

      {/* GPS Status Message / Permission Notice */}
      {gpsMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            gpsStatus === 'detecting'
              ? 'bg-cyan-950/20 border-cyan-500/30 text-cyan-200'
              : 'bg-amber-950/20 border-amber-500/30 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {gpsStatus === 'detecting' ? (
              <Loader2 className="w-4 h-4 animate-spin text-cyan-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{gpsMessage}</span>
          </div>
          {gpsStatus !== 'detecting' && gpsStatus !== 'unsupported' && (
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              className="text-cyan-400 hover:underline font-semibold shrink-0 self-start sm:self-center"
            >
              Retry Location
            </button>
          )}
        </div>
      )}

      {/* EV Profile Compatibility Banner */}
      {!evProfile ? (
        <div className="p-4 rounded-xl bg-slate-900/90 border border-amber-500/30 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-300 block">
                EV Profile Not Configured
              </span>
              <span className="text-slate-400">
                Configure your EV vehicle details and preferred charger interface so ChargeEase can identify compatible, partially compatible, and incompatible Visakhapatnam charging stations.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/ev-profile')}
            className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-semibold shrink-0 transition-all"
          >
            Configure EV Profile
          </button>
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-slate-300">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <span>
              Matching against your EV Profile:{' '}
              <strong className="text-white">{evProfile.vehicleName}</strong>
            </span>
            <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono text-[11px] border border-cyan-500/30">
              {evProfile.chargerType} • Max {evProfile.maxChargingPower} kW
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/ev-profile')}
            className="text-cyan-400 hover:underline text-[11px] font-semibold self-start sm:self-center"
          >
            Edit EV Profile
          </button>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="glass-panel p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          {/* Search by name / address / locality */}
          <div className="sm:col-span-4 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search station name, locality, operator..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Filter by Connector Type */}
          <div className="sm:col-span-3">
            <select
              value={selectedConnector}
              onChange={(e) => setSelectedConnector(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs focus:outline-none focus:border-cyan-500"
            >
              <option value="all">All Connector Types</option>
              {datasetConnectorTypes.map((ct) => (
                <option key={ct} value={ct}>
                  {ct}
                </option>
              ))}
            </select>
          </div>

          {/* Filter by Compatibility */}
          <div className="sm:col-span-2">
            <select
              value={compatibilityFilter}
              onChange={(e) =>
                setCompatibilityFilter(
                  e.target.value as 'all' | 'compatible' | 'partial_or_unknown'
                )
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs focus:outline-none focus:border-cyan-500"
            >
              <option value="all">All Compatibility</option>
              <option value="compatible">Compatible Only</option>
              <option value="partial_or_unknown">Partial / Unknown</option>
            </select>
          </div>

          {/* Filter by Charging Power */}
          <div className="sm:col-span-1">
            <select
              value={minPowerKw}
              onChange={(e) => setMinPowerKw(Number(e.target.value))}
              title="Minimum Charging Power"
              className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs focus:outline-none focus:border-cyan-500"
            >
              <option value={0}>Any kW</option>
              <option value={7.4}>≥7.4kW</option>
              <option value={15}>≥15kW</option>
              <option value={25}>≥25kW</option>
              <option value={60}>≥60kW</option>
              <option value={120}>120kW</option>
            </select>
          </div>

          {/* Sort Order */}
          <div className="sm:col-span-2">
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'distance' | 'recommendation' | 'power')
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-cyan-300 text-xs font-semibold focus:outline-none focus:border-cyan-500"
            >
              <option value="distance" disabled={!userCoords}>
                {userCoords ? 'Nearest Station' : 'Nearest (Detect GPS)'}
              </option>
              <option value="recommendation">Recommended Match</option>
              <option value="power">Highest Power (kW)</option>
            </select>
          </div>
        </div>

        {/* Distance Radius Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-3 border-t border-slate-800/80 text-xs">
          <div className="flex-1 flex flex-wrap items-center gap-3">
            <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
              <span>Search Radius:</span>
            </span>

            <input
              type="range"
              min="5"
              max="100"
              step="5"
              disabled={!userCoords || !limitByRadius}
              value={searchRadiusKm}
              onChange={(e) => {
                setLimitByRadius(true);
                setSearchRadiusKm(parseInt(e.target.value, 10));
              }}
              className="flex-1 min-w-[140px] accent-emerald-400 cursor-pointer disabled:opacity-40"
            />

            <span className="font-mono text-emerald-300 font-bold w-24">
              {!userCoords
                ? 'GPS Needed'
                : limitByRadius
                ? `Within ${searchRadiusKm} km`
                : 'All District'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[5, 10, 20, 50].map((r) => (
              <button
                key={r}
                type="button"
                disabled={!userCoords}
                onClick={() => {
                  setLimitByRadius(true);
                  setSearchRadiusKm(r);
                }}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition-all disabled:opacity-40 ${
                  userCoords && limitByRadius && searchRadiusKm === r
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {r} km
              </button>
            ))}
            <button
              type="button"
              onClick={() => setLimitByRadius(false)}
              className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition-all ${
                !limitByRadius || !userCoords
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              All Visakhapatnam
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area: Interactive Map + Station Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {(viewMode === 'both' || viewMode === 'map') && (
          <div className={viewMode === 'both' ? 'lg:col-span-6 space-y-3' : 'lg:col-span-12 space-y-3'}>
            <StationMap
              userLocation={userCoords}
              stations={filteredStations}
              selectedStation={selectedStation}
              onSelectStation={(st) => setSelectedStation(st)}
            />

            {/* Dataset Provenance & Live Availability Disclaimer */}
            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400 flex items-start gap-2">
              <Database className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                Source: <strong className="text-slate-200">Visakhapatnam_EV_Charging_Stations_Official_Sources.xlsx</strong> (BEE &amp; HPCL Official Lists, 37 records in Visakhapatnam district). Live charger occupancy and tariffs are not provided in the official dataset and are marked as &quot;Not Available&quot;.
              </span>
            </div>
          </div>
        )}

        {(viewMode === 'both' || viewMode === 'list') && (
          <div
            className={`space-y-4 ${
              viewMode === 'both'
                ? 'lg:col-span-6 max-h-[780px] overflow-y-auto pr-1'
                : 'lg:col-span-12'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-400 px-1">
              <span>
                Showing <strong className="text-white">{filteredStations.length}</strong> of{' '}
                {baseStations.length} Visakhapatnam stations
              </span>
              <span className="font-mono">
                {userCoords ? 'Sorted by Haversine GPS' : 'Awaiting GPS Location'}
              </span>
            </div>

            {filteredStations.length === 0 ? (
              <div className="glass-card p-8 rounded-2xl border border-slate-800 text-center text-xs text-slate-300 space-y-3">
                <MapPin className="w-8 h-8 text-amber-400 mx-auto" />
                {userCoords && limitByRadius ? (
                  <>
                    <p className="font-semibold text-sm text-white">
                      No Visakhapatnam stations found within {searchRadiusKm} km of your detected GPS location.
                    </p>
                    <p className="text-slate-400">
                      Your GPS coordinates ({userCoords.lat.toFixed(4)}, {userCoords.lon.toFixed(4)}) may be outside the {searchRadiusKm} km radius or outside Visakhapatnam district.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSearchRadiusKm(50)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold"
                      >
                        Expand to 50 km
                      </button>
                      <button
                        type="button"
                        onClick={() => setLimitByRadius(false)}
                        className="px-3.5 py-2 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-semibold"
                      >
                        Show All 37 Visakhapatnam Stations
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="font-semibold text-sm text-white">
                      No stations match your active search or connector/power filters.
                    </p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="px-3.5 py-2 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-semibold"
                    >
                      Reset Filters
                    </button>
                  </>
                )}
              </div>
            ) : (
              filteredStations.map((station, idx) => {
                const isSelected = selectedStation?.stationId === station.stationId;
                const isTopPick =
                  idx === 0 &&
                  station.compatibility.status === 'compatible' &&
                  sortBy === 'recommendation';

                const compatBadgeStyles =
                  station.compatibility.status === 'compatible'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : station.compatibility.status === 'incompatible'
                    ? 'bg-red-500/15 text-red-300 border-red-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30';

                const CompatIcon =
                  station.compatibility.status === 'compatible'
                    ? CheckCircle2
                    : station.compatibility.status === 'incompatible'
                    ? XCircle
                    : HelpCircle;

                return (
                  <div
                    key={station.stationId}
                    onClick={() => setSelectedStation(station)}
                    className={`glass-card p-5 rounded-2xl cursor-pointer transition-all border ${
                      isSelected
                        ? 'border-cyan-400 shadow-lg shadow-cyan-950/40 bg-slate-900/90'
                        : isTopPick
                        ? 'border-emerald-500/40 bg-emerald-950/10'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-sm text-white">{station.name}</h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${compatBadgeStyles}`}
                          >
                            <CompatIcon className="w-3 h-3" />
                            <span>{station.compatibility.label}</span>
                          </span>
                          {isTopPick && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-cyan-400" />
                              <span>Best Match</span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          {station.address} • {station.locality}, {station.district}
                        </p>
                        <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                          Coordinates: {station.latitude.toFixed(6)}, {station.longitude.toFixed(6)}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-sm font-extrabold text-cyan-300 font-mono block">
                          {station.distanceKm !== null ? `${station.distanceKm} km` : 'Detect GPS'}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {station.distanceKm !== null ? 'Haversine GPS' : 'Distance pending'}
                        </span>
                      </div>
                    </div>

                    {/* Compatibility & Recommendation Reason */}
                    <div className="my-2.5 p-2.5 rounded-lg bg-slate-900/60 border border-slate-800/80 text-[11px] text-slate-300 space-y-1">
                      <div className="flex items-start gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                        <span>{station.compatibility.reason}</span>
                      </div>
                    </div>

                    {/* Official Dataset Attributes Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 my-3 text-[11px] font-mono">
                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                        <span className="text-slate-500 block text-[9px]">OPERATOR</span>
                        <span className="font-bold text-white">
                          {station.operator} ({station.ownership})
                        </span>
                      </div>

                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                        <span className="text-slate-500 block text-[9px]">CHARGING POWER</span>
                        <span className="font-bold text-cyan-300">
                          {station.chargerRatingKw !== null
                            ? `${station.chargerRatingKw} kW`
                            : 'Not Available'}
                        </span>
                      </div>

                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                        <span className="text-slate-500 block text-[9px]">CHARGING POINTS</span>
                        <span className="font-bold text-slate-200">
                          {station.connectorCount !== null
                            ? `${station.connectorCount} Connector${station.connectorCount > 1 ? 's' : ''}`
                            : 'Not Available'}
                        </span>
                      </div>

                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                        <span className="text-slate-500 block text-[9px]">AVAILABILITY</span>
                        <span className="font-bold text-slate-400">
                          {station.availabilityStatus}
                        </span>
                      </div>
                    </div>

                    {/* Footer: Connector Type, Dataset Source & Google Maps Directions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/60 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 text-[10px] font-semibold">
                          {station.chargerType}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-900 text-slate-400 text-[10px] border border-slate-800 font-mono">
                          Source: {station.source}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-900 text-slate-500 text-[10px] border border-slate-800 font-mono">
                          Tariff: {station.tariffStatus}
                        </span>
                      </div>

                      <a
                        href={buildGoogleMapsUrl(station)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs shadow-md flex items-center gap-1.5 transition-all"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Directions</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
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

