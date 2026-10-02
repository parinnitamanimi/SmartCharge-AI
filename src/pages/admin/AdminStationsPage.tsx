import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Plus,
  Edit,
  Trash2,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  Zap,
  DollarSign,
  Search,
} from 'lucide-react';
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../services/firebase';
import { ChargingStation, ChargerType, StationStatus } from '../../types';

export const AdminStationsPage: React.FC = () => {
  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStation, setEditingStation] = useState<ChargingStation | null>(null);

  // Form Fields
  const [name, setName] = useState('');
  const [latitude, setLatitude] = useState<number>(12.9716);
  const [longitude, setLongitude] = useState<number>(77.5946);
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [totalSlots, setTotalSlots] = useState<number>(8);
  const [availableSlots, setAvailableSlots] = useState<number>(4);
  const [chargingPower, setChargingPower] = useState<number>(60);
  const [pricePerKwh, setPricePerKwh] = useState<number>(12.0);
  const [renewablePercentage, setRenewablePercentage] = useState<number>(60);
  const [status, setStatus] = useState<StationStatus>('Available');
  const [selectedChargers, setSelectedChargers] = useState<ChargerType[]>(['DC Fast']);
  const [amenitiesInput, setAmenitiesInput] = useState('Coffee Lounge, Free Wi-Fi');

  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'chargingStations'),
      (snap) => {
        const loaded = snap.docs.map((d) => d.data() as ChargingStation);
        setStations(loaded);
        setLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'chargingStations');
      }
    );
    return () => unsub();
  }, []);

  const openAddModal = () => {
    setEditingStation(null);
    setName('');
    setLatitude(12.9716);
    setLongitude(77.5946);
    setAddress('');
    setCity('Bengaluru');
    setTotalSlots(8);
    setAvailableSlots(4);
    setChargingPower(60);
    setPricePerKwh(12.0);
    setRenewablePercentage(60);
    setStatus('Available');
    setSelectedChargers(['DC Fast']);
    setAmenitiesInput('Coffee Lounge, Free Wi-Fi');
    setFormError(null);
    setFormMsg(null);
    setIsModalOpen(true);
  };

  const openEditModal = (st: ChargingStation) => {
    setEditingStation(st);
    setName(st.name);
    setLatitude(st.latitude);
    setLongitude(st.longitude);
    setAddress(st.address);
    setCity(st.city);
    setTotalSlots(st.totalSlots);
    setAvailableSlots(st.availableSlots);
    setChargingPower(st.chargingPower);
    setPricePerKwh(st.pricePerKwh);
    setRenewablePercentage(st.renewablePercentage);
    setStatus(st.status);
    setSelectedChargers(st.chargerTypes);
    setAmenitiesInput(st.amenities.join(', '));
    setFormError(null);
    setFormMsg(null);
    setIsModalOpen(true);
  };

  const handleSaveStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !address) {
      setFormError('Please enter a station name and address.');
      return;
    }
    if (availableSlots > totalSlots) {
      setFormError('Available slots cannot exceed total slots.');
      return;
    }

    setSubmitting(true);
    setFormError(null);

    const stationId = editingStation?.stationId || `station-${Date.now()}`;
    const amenities = amenitiesInput.split(',').map((s) => s.trim()).filter(Boolean);

    const stationDoc: ChargingStation = {
      stationId,
      name,
      latitude,
      longitude,
      address,
      city,
      chargerTypes: selectedChargers.length > 0 ? selectedChargers : ['DC Fast'],
      totalSlots,
      availableSlots,
      chargingPower,
      pricePerKwh,
      rating: editingStation?.rating || 4.7,
      operatingHours: editingStation?.operatingHours || '24/7',
      renewablePercentage,
      estimatedWaitingTime: availableSlots > 0 ? 0 : 15,
      status,
      amenities,
      isDemo: editingStation?.isDemo || false,
    };

    try {
      await setDoc(doc(db, 'chargingStations', stationId), stationDoc, { merge: true });
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save station');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteStation = async (stationId: string) => {
    if (!confirm('Are you sure you want to delete this station from the network?')) return;
    try {
      await deleteDoc(doc(db, 'chargingStations', stationId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `chargingStations/${stationId}`);
    }
  };

  const toggleStatus = async (st: ChargingStation) => {
    const nextStatus: StationStatus =
      st.status === 'Available'
        ? 'Busy'
        : st.status === 'Busy'
        ? 'Maintenance'
        : 'Available';
    try {
      await updateDoc(doc(db, 'chargingStations', st.stationId), {
        status: nextStatus,
      });
    } catch (err) {
      console.error(err);
    }
  };

  const filteredStations = stations.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.address.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <MapPin className="w-6 h-6 text-emerald-400" />
            <span>Station Network Management</span>
          </h1>
          <p className="text-xs text-slate-400">
            Provision stations, toggle operational readiness, update kilowatt rates, and calibrate pricing
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20 flex items-center gap-2 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Station</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter stations by name, city, or address..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
        />
      </div>

      {/* Stations Table */}
      <div className="glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>{filteredStations.length} Total Charging Stations</span>
          <span className="font-mono">Real-time Firestore</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400 font-semibold uppercase text-[10px]">
              <tr>
                <th className="pb-3">Station Name</th>
                <th className="pb-3">Location</th>
                <th className="pb-3">Slots</th>
                <th className="pb-3">Power</th>
                <th className="pb-3">Tariff</th>
                <th className="pb-3">Renewable</th>
                <th className="pb-3">Status</th>
                <th className="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono text-slate-300">
              {filteredStations.map((st) => (
                <tr key={st.stationId} className="hover:bg-slate-900/40">
                  <td className="py-3 font-sans font-medium text-white">
                    <div className="flex items-center gap-2">
                      <span>{st.name}</span>
                      {st.isDemo && (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400">
                          Demo
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 text-slate-400 font-sans truncate max-w-[180px]">
                    {st.address}, {st.city}
                  </td>
                  <td className="py-3">
                    <span
                      className={`font-bold ${
                        st.availableSlots > 0 ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {st.availableSlots}
                    </span>{' '}
                    / {st.totalSlots}
                  </td>
                  <td className="py-3 text-cyan-300 font-bold">{st.chargingPower} kW</td>
                  <td className="py-3 text-white">₹{st.pricePerKwh}/kWh</td>
                  <td className="py-3 text-emerald-400">{st.renewablePercentage}%</td>
                  <td className="py-3 font-sans">
                    <button
                      onClick={() => toggleStatus(st)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase transition-all ${
                        st.status === 'Available'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : st.status === 'Busy'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          : 'bg-red-500/20 text-red-400 border border-red-500/30'
                      }`}
                      title="Click to toggle status"
                    >
                      {st.status}
                    </button>
                  </td>
                  <td className="py-3 text-right font-sans">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => openEditModal(st)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800"
                        title="Edit Station"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteStation(st.stationId)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10"
                        title="Delete Station"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Station Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-2xl glass-panel p-6 sm:p-8 rounded-2xl border border-emerald-500/30 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-white mb-4">
              {editingStation ? 'Edit Charging Station' : 'Add New Public Station'}
            </h3>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveStation} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 font-semibold mb-1">Station Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. SmartCharge Expressway Hub"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Operational Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StationStatus)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Available">Available</option>
                    <option value="Busy">Busy</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="Offline">Offline</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-300 font-semibold mb-1">Street Address</label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Outer Ring Road, Near Junction 4"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={latitude}
                    onChange={(e) => setLatitude(parseFloat(e.target.value) || 0)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={longitude}
                    onChange={(e) => setLongitude(parseFloat(e.target.value) || 0)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Total Slots</label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    required
                    value={totalSlots}
                    onChange={(e) => setTotalSlots(parseInt(e.target.value, 10) || 1)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Available Slots</label>
                  <input
                    type="number"
                    min="0"
                    max={totalSlots}
                    required
                    value={availableSlots}
                    onChange={(e) => setAvailableSlots(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Output Power (kW)</label>
                  <input
                    type="number"
                    min="10"
                    max="350"
                    required
                    value={chargingPower}
                    onChange={(e) => setChargingPower(parseInt(e.target.value, 10) || 22)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Tariff (₹/kWh)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="5"
                    max="30"
                    required
                    value={pricePerKwh}
                    onChange={(e) => setPricePerKwh(parseFloat(e.target.value) || 10)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-300 font-semibold mb-1">
                    Amenities (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={amenitiesInput}
                    onChange={(e) => setAmenitiesInput(e.target.value)}
                    placeholder="Café, Free Wi-Fi, Restrooms, Valet"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1.5 transition-all disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{submitting ? 'Saving...' : 'Save Station'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
