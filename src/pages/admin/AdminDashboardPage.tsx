import React, { useState, useEffect } from 'react';
import {
  Shield,
  Users,
  MapPin,
  CalendarCheck,
  Activity,
  Zap,
  DollarSign,
  TrendingUp,
  Database,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LineChart,
  Line,
} from 'recharts';
import { collection, getDocs, onSnapshot } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { generateFullAdminDemoDataset } from '../../services/demoData';
import { ChargingStation, Booking, ChargingSession, UserProfile } from '../../types';

interface AdminDashboardPageProps {
  onNavigate: (route: string) => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ onNavigate }) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [sessions, setSessions] = useState<ChargingSession[]>([]);
  const [loading, setLoading] = useState(true);

  // Demo seeding state
  const [seeding, setSeeding] = useState(false);
  const [seedStatus, setSeedStatus] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [uSnap, stSnap, bSnap, sSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'chargingStations')),
        getDocs(collection(db, 'bookings')),
        getDocs(collection(db, 'chargingSessions')),
      ]);

      setUsers(uSnap.docs.map((d) => d.data() as UserProfile));
      setStations(stSnap.docs.map((d) => d.data() as ChargingStation));
      setBookings(bSnap.docs.map((d) => d.data() as Booking));
      setSessions(sSnap.docs.map((d) => d.data() as ChargingSession));
    } catch (err) {
      console.error('Error fetching admin stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSeedDemoData = async () => {
    setSeeding(true);
    setSeedStatus(null);
    const res = await generateFullAdminDemoDataset();
    setSeeding(false);
    setSeedStatus(res.message);
    if (res.success) {
      await fetchData();
    }
    setTimeout(() => setSeedStatus(null), 5000);
  };

  // KPIs
  const totalUsers = users.length;
  const totalStations = stations.length;
  const totalBookings = bookings.length;
  const activeBookings = bookings.filter((b) => b.status === 'Active' || b.status === 'Confirmed').length;
  const totalEnergy = Number(
    sessions.reduce((acc, s) => acc + (s.energyConsumed || 0), 0).toFixed(1)
  );
  const totalRevenue = Number(
    bookings
      .filter((b) => b.status !== 'Cancelled')
      .reduce((acc, b) => acc + (b.estimatedCost || 0), 0)
      .toFixed(2)
  );

  // Average station slot utilization %
  const totalSlots = stations.reduce((acc, s) => acc + (s.totalSlots || 0), 0);
  const occupiedSlots = stations.reduce(
    (acc, s) => acc + (s.totalSlots - s.availableSlots),
    0
  );
  const avgUtilization =
    totalSlots > 0 ? Math.round((occupiedSlots / totalSlots) * 100) : 48;

  // Station utilization chart
  const stationChartData = stations.map((s) => ({
    name: s.name.split(' ')[0],
    utilization:
      s.totalSlots > 0
        ? Math.round(((s.totalSlots - s.availableSlots) / s.totalSlots) * 100)
        : 0,
    power: s.chargingPower,
    slots: s.totalSlots,
  }));

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Shield className="w-6 h-6 text-emerald-400" />
            <span>Admin Operations &amp; Grid Control Hub</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              Admin Role
            </span>
          </h1>
          <p className="text-xs text-slate-400">
            Real-time multi-tenant station monitoring, user directories, reservation oversight, and seed controls
          </p>
        </div>

        {/* Load Demo Data Button */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={handleSeedDemoData}
            disabled={seeding}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20 flex items-center gap-2 transition-all disabled:opacity-50"
            title="Populates 8 stations, 10 users, 20 bookings, and history"
          >
            <Database className="w-4 h-4" />
            <span>{seeding ? 'Generating Dataset...' : 'Load Full Demo Dataset'}</span>
          </button>
        </div>
      </div>

      {seedStatus && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{seedStatus}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs">
            <Users className="w-3.5 h-3.5 text-cyan-400" />
            <span>Total Drivers</span>
          </div>
          <div className="text-2xl font-extrabold text-white font-mono">{totalUsers}</div>
          <button
            onClick={() => onNavigate('/admin/users')}
            className="text-[10px] text-cyan-400 hover:underline"
          >
            View directory →
          </button>
        </div>

        <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs">
            <MapPin className="w-3.5 h-3.5 text-emerald-400" />
            <span>Stations</span>
          </div>
          <div className="text-2xl font-extrabold text-emerald-400 font-mono">{totalStations}</div>
          <button
            onClick={() => onNavigate('/admin/stations')}
            className="text-[10px] text-emerald-400 hover:underline"
          >
            Manage hubs →
          </button>
        </div>

        <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs">
            <CalendarCheck className="w-3.5 h-3.5 text-blue-400" />
            <span>All Bookings</span>
          </div>
          <div className="text-2xl font-extrabold text-white font-mono">{totalBookings}</div>
          <span className="text-[10px] text-slate-500">{activeBookings} active</span>
        </div>

        <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs">
            <Activity className="w-3.5 h-3.5 text-amber-400" />
            <span>Avg Utilization</span>
          </div>
          <div className="text-2xl font-extrabold text-amber-300 font-mono">{avgUtilization}%</div>
          <span className="text-[10px] text-slate-500">Slot occupancy</span>
        </div>

        <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs">
            <Zap className="w-3.5 h-3.5 text-purple-400" />
            <span>Delivered Energy</span>
          </div>
          <div className="text-2xl font-extrabold text-purple-300 font-mono">{totalEnergy} kWh</div>
          <span className="text-[10px] text-slate-500">Total sessions</span>
        </div>

        <div className="glass-card p-4 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs">
            <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
            <span>Gross Revenue</span>
          </div>
          <div className="text-2xl font-extrabold text-white font-mono">₹{totalRevenue}</div>
          <span className="text-[10px] text-slate-500">Tariff revenue</span>
        </div>
      </div>

      {/* Admin Quick Action Shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          onClick={() => onNavigate('/admin/stations')}
          className="glass-card p-5 rounded-2xl border border-slate-800 hover:border-cyan-500/40 cursor-pointer transition-all space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white uppercase tracking-wider">Station Network</span>
            <MapPin className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-xs text-slate-400">
            Add new public charging stations, adjust kilowatt power, edit tariffs, or toggle maintenance status.
          </p>
        </div>

        <div
          onClick={() => onNavigate('/admin/users')}
          className="glass-card p-5 rounded-2xl border border-slate-800 hover:border-emerald-500/40 cursor-pointer transition-all space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white uppercase tracking-wider">User Directory</span>
            <Users className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-xs text-slate-400">
            Inspect registered driver accounts, battery models, booking history, and active charging telemetry.
          </p>
        </div>

        <div
          onClick={() => onNavigate('/admin/bookings')}
          className="glass-card p-5 rounded-2xl border border-slate-800 hover:border-purple-500/40 cursor-pointer transition-all space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white uppercase tracking-wider">All Reservations</span>
            <CalendarCheck className="w-4 h-4 text-purple-400" />
          </div>
          <p className="text-xs text-slate-400">
            Filter reservations across all stations by date, user ID, status, and tariff estimates.
          </p>
        </div>
      </div>

      {/* Chart: Station Utilization */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              Charging Station Slot Utilization (%)
            </h3>
            <p className="text-xs text-slate-400">
              Live ratio of occupied charging ports vs total deployed capacity
            </p>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            Firestore Live
          </span>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stationChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="name" stroke="#64748b" tick={{ fontSize: 10 }} />
              <YAxis stroke="#64748b" tick={{ fontSize: 10 }} domain={[0, 100]} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#10b981',
                  borderRadius: '8px',
                  fontSize: '11px',
                }}
              />
              <Bar dataKey="utilization" name="Occupancy (%)" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
