import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarCheck,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Clock,
  MapPin,
  User,
  Zap,
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../services/firebase';
import { Booking } from '../../types';

export const AdminBookingsPage: React.FC = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedStation, setSelectedStation] = useState<string>('all');
  const [filterDate, setFilterDate] = useState<string>('');

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'bookings'),
      (snap) => {
        const loaded = snap.docs.map((d) => d.data() as Booking);
        loaded.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
        setBookings(loaded);
        setLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'bookings');
      }
    );
    return () => unsub();
  }, []);

  // Unique station names
  const stationNames = useMemo(() => {
    return Array.from(new Set(bookings.map((b) => b.stationName).filter(Boolean)));
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesUser = b.userName?.toLowerCase().includes(q) || b.userEmail?.toLowerCase().includes(q);
        const matchesStation = b.stationName?.toLowerCase().includes(q);
        if (!matchesUser && !matchesStation) return false;
      }

      // Status
      if (selectedStatus !== 'all' && b.status.toLowerCase() !== selectedStatus.toLowerCase()) {
        return false;
      }

      // Station
      if (selectedStation !== 'all' && b.stationName !== selectedStation) {
        return false;
      }

      // Date
      if (filterDate && b.date !== filterDate) {
        return false;
      }

      return true;
    });
  }, [bookings, searchQuery, selectedStatus, selectedStation, filterDate]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <CalendarCheck className="w-6 h-6 text-emerald-400" />
          <span>Central Reservation &amp; Slot Management</span>
        </h1>
        <p className="text-xs text-slate-400">
          Global supervision of public charging slot allocations, status lifecycle, and load metrics
        </p>
      </div>

      {/* Filter Toolbar */}
      <div className="glass-panel p-4 rounded-2xl border border-slate-800 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
          <div className="sm:col-span-4 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search driver name or station..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={selectedStation}
              onChange={(e) => setSelectedStation(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="all">All Stations</option>
              {stationNames.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="all">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      </div>

      {/* Bookings Table */}
      <div className="glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>{filteredBookings.length} matching reservations</span>
          <span className="font-mono">Live updates</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400 font-semibold uppercase text-[10px]">
              <tr>
                <th className="pb-3">Driver</th>
                <th className="pb-3">Station</th>
                <th className="pb-3">Slot Window</th>
                <th className="pb-3">Est. Energy</th>
                <th className="pb-3">Est. Tariff</th>
                <th className="pb-3">Status</th>
                <th className="pb-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono text-slate-300">
              {filteredBookings.map((b) => (
                <tr key={b.bookingId} className="hover:bg-slate-900/40">
                  <td className="py-3 font-sans">
                    <span className="font-bold text-white block">{b.userName}</span>
                    <span className="text-slate-500 text-[11px] font-mono">{b.userEmail}</span>
                  </td>
                  <td className="py-3 font-sans">
                    <span className="text-slate-200 block">{b.stationName}</span>
                    <span className="text-[10px] text-cyan-400">{b.chargerType}</span>
                  </td>
                  <td className="py-3 text-cyan-300">
                    <span className="block text-white font-sans">{b.date}</span>
                    <span className="text-[11px] text-slate-400">
                      {b.startTime} - {b.endTime}
                    </span>
                  </td>
                  <td className="py-3 text-slate-300">{b.estimatedEnergy} kWh</td>
                  <td className="py-3 text-emerald-400 font-bold">₹{b.estimatedCost}</td>
                  <td className="py-3 font-sans">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                        b.status === 'Confirmed'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : b.status === 'Active'
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                          : b.status === 'Completed'
                          ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                          : 'bg-red-500/20 text-red-400 border border-red-500/30'
                      }`}
                    >
                      {b.status}
                    </span>
                  </td>
                  <td className="py-3 text-slate-500 text-[11px]">
                    {new Date(b.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
