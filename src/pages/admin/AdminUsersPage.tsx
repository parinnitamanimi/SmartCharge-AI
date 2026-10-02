import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  BatteryCharging,
  CalendarCheck,
  Zap,
  Mail,
  Phone,
  Shield,
  User,
  ChevronRight,
  X,
} from 'lucide-react';
import { collection, onSnapshot, getDocs, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../services/firebase';
import { UserProfile, EVProfile, Booking, ChargingSession } from '../../types';

export const AdminUsersPage: React.FC = () => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Inspector modal
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [userEV, setUserEV] = useState<EVProfile | null>(null);
  const [userBookings, setUserBookings] = useState<Booking[]>([]);
  const [userSessions, setUserSessions] = useState<ChargingSession[]>([]);
  const [inspectLoading, setInspectLoading] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const loaded = snap.docs.map((d) => d.data() as UserProfile);
        setUsers(loaded);
        setLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'users');
      }
    );
    return () => unsub();
  }, []);

  const handleInspectUser = async (user: UserProfile) => {
    setSelectedUser(user);
    setInspectLoading(true);
    try {
      // 1. Fetch EV Profile
      if (user.evId) {
        const evSnap = await getDocs(
          query(collection(db, 'evProfiles'), where('userId', '==', user.uid))
        );
        if (!evSnap.empty) {
          setUserEV(evSnap.docs[0].data() as EVProfile);
        } else {
          setUserEV(null);
        }
      }

      // 2. Fetch User Bookings
      const bSnap = await getDocs(
        query(collection(db, 'bookings'), where('userId', '==', user.uid))
      );
      setUserBookings(bSnap.docs.map((d) => d.data() as Booking));

      // 3. Fetch User Sessions
      const sSnap = await getDocs(
        query(collection(db, 'chargingSessions'), where('userId', '==', user.uid))
      );
      setUserSessions(sSnap.docs.map((d) => d.data() as ChargingSession));
    } catch (err) {
      console.error(err);
    } finally {
      setInspectLoading(false);
    }
  };

  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <Users className="w-6 h-6 text-emerald-400" />
          <span>Driver Accounts &amp; Telemetry Directory</span>
        </h1>
        <p className="text-xs text-slate-400">
          Supervise candidate accounts, inspect connected EV battery states, and review booking footprints
        </p>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by driver name or registered email..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
        />
      </div>

      {/* Users Table */}
      <div className="glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>{filteredUsers.length} Registered Drivers</span>
          <span className="font-mono">Security: Passwords strictly encrypted in Auth</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400 font-semibold uppercase text-[10px]">
              <tr>
                <th className="pb-3">Driver Name</th>
                <th className="pb-3">Email Address</th>
                <th className="pb-3">Phone</th>
                <th className="pb-3">Role</th>
                <th className="pb-3">Joined Date</th>
                <th className="pb-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono text-slate-300">
              {filteredUsers.map((u) => (
                <tr key={u.uid} className="hover:bg-slate-900/40">
                  <td className="py-3 font-sans font-medium text-white flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center font-bold text-xs text-cyan-300">
                      {u.name.charAt(0)}
                    </div>
                    <span>{u.name}</span>
                  </td>
                  <td className="py-3 text-slate-400">{u.email}</td>
                  <td className="py-3 text-slate-400">{u.phone || '--'}</td>
                  <td className="py-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                        u.role === 'admin'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="py-3 text-slate-500 text-[11px]">
                    {new Date(u.createdAt || Date.now()).toLocaleDateString()}
                  </td>
                  <td className="py-3 text-right font-sans">
                    <button
                      onClick={() => handleInspectUser(u)}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-semibold"
                    >
                      Inspect Profile
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Inspector Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-2xl glass-panel p-6 sm:p-8 rounded-2xl border border-emerald-500/30 shadow-2xl relative max-h-[90vh] overflow-y-auto space-y-6">
            <button
              onClick={() => setSelectedUser(null)}
              className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Profile Overview */}
            <div className="flex items-center gap-3 pb-4 border-b border-slate-800">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center font-extrabold text-lg text-emerald-300">
                {selectedUser.name.charAt(0)}
              </div>
              <div>
                <h3 className="text-base font-bold text-white">{selectedUser.name}</h3>
                <p className="text-xs text-slate-400 font-mono">{selectedUser.email}</p>
              </div>
            </div>

            {inspectLoading ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading driver details...</div>
            ) : (
              <div className="space-y-6">
                {/* EV Telemetry Card */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-400 mb-2 flex items-center gap-1.5">
                    <BatteryCharging className="w-4 h-4" />
                    <span>Associated Electric Vehicle</span>
                  </h4>

                  {userEV ? (
                    <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                      <div>
                        <span className="text-[10px] text-slate-500 block font-sans">MODEL</span>
                        <span className="text-white font-sans font-bold">{userEV.vehicleName}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block font-sans">BATTERY</span>
                        <span className="text-cyan-300">{userEV.batteryCapacity} kWh</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block font-sans">CURRENT SOC</span>
                        <span className="text-emerald-400">{userEV.currentSOC}%</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block font-sans">MAX POWER</span>
                        <span className="text-white">{userEV.maxChargingPower} kW</span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-900/40 text-xs text-slate-400 text-center">
                      No EV Profile linked.
                    </div>
                  )}
                </div>

                {/* Reservation footprint */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-2 flex items-center gap-1.5">
                    <CalendarCheck className="w-4 h-4" />
                    <span>Recent Reservations ({userBookings.length})</span>
                  </h4>

                  {userBookings.length > 0 ? (
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {userBookings.map((b) => (
                        <div
                          key={b.bookingId}
                          className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-xs flex justify-between items-center"
                        >
                          <div>
                            <span className="font-bold text-white block">{b.stationName}</span>
                            <span className="text-[11px] text-slate-400 font-mono">
                              {b.date} • {b.startTime} - {b.endTime}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono bg-slate-800 text-cyan-300">
                            {b.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 italic">No bookings on record.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
