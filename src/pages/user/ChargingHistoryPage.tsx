import React, { useState, useEffect } from 'react';
import {
  History,
  Zap,
  BatteryCharging,
  DollarSign,
  Clock,
  Calendar,
  Layers,
  ArrowRight,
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
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { ChargingSession } from '../../types';

interface ChargingHistoryPageProps {
  onNavigate: (route: string) => void;
}

export const ChargingHistoryPage: React.FC<ChargingHistoryPageProps> = ({ onNavigate }) => {
  const { currentUser } = useAuth();
  const [sessions, setSessions] = useState<ChargingSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUser) return;

    const q = query(
      collection(db, 'chargingSessions'),
      where('userId', '==', currentUser.uid)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const loaded = snap.docs.map((d) => d.data() as ChargingSession);
        loaded.sort((a, b) => (b.startTime > a.startTime ? 1 : -1));
        setSessions(loaded);
        setLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'chargingSessions');
      }
    );

    return () => unsub();
  }, [currentUser]);

  // Aggregate metrics
  const totalSessions = sessions.length;
  const totalEnergy = Number(
    sessions.reduce((acc, s) => acc + (s.energyConsumed || 0), 0).toFixed(1)
  );
  const totalSpent = Number(
    sessions.reduce((acc, s) => acc + (s.cost || 0), 0).toFixed(2)
  );

  // Compute average duration in minutes
  const totalDurationMinutes = sessions.reduce((acc, s) => {
    const start = new Date(s.startTime).getTime();
    const end = new Date(s.endTime).getTime();
    const mins = Math.max(15, Math.round((end - start) / 60000));
    return acc + mins;
  }, 0);
  const avgDurationMinutes = totalSessions > 0 ? Math.round(totalDurationMinutes / totalSessions) : 45;

  // Chart data: session timeline
  const chartData = [...sessions].reverse().map((s, idx) => ({
    name: `Sess ${idx + 1}`,
    energy: s.energyConsumed,
    cost: s.cost,
    date: new Date(s.startTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    socDelta: s.finalSOC - s.initialSOC,
  }));

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <History className="w-6 h-6 text-cyan-400" />
            <span>Charging Session Records &amp; Analytics</span>
          </h1>
          <p className="text-xs text-slate-400">
            Historical energy intake, tariff receipts, and battery health telemetry logged to Firestore
          </p>
        </div>

        <button
          onClick={() => onNavigate('/charging')}
          className="px-4 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center gap-1.5 transition-all self-start sm:self-auto"
        >
          <Zap className="w-4 h-4 text-cyan-400" />
          <span>Launch CC-CV Simulator</span>
        </button>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center gap-2 text-slate-400 text-xs">
            <Layers className="w-4 h-4 text-cyan-400" />
            <span>Total Sessions</span>
          </div>
          <div className="text-3xl font-extrabold text-white font-mono">{totalSessions}</div>
          <span className="text-[10px] text-slate-500">Completed charges</span>
        </div>

        <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center gap-2 text-slate-400 text-xs">
            <BatteryCharging className="w-4 h-4 text-emerald-400" />
            <span>Total Delivered</span>
          </div>
          <div className="text-3xl font-extrabold text-emerald-400 font-mono">
            {totalEnergy} <span className="text-xs font-normal text-slate-400">kWh</span>
          </div>
          <span className="text-[10px] text-slate-500">Cumulative energy</span>
        </div>

        <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center gap-2 text-slate-400 text-xs">
            <DollarSign className="w-4 h-4 text-amber-400" />
            <span>Total Spent</span>
          </div>
          <div className="text-3xl font-extrabold text-white font-mono">₹{totalSpent}</div>
          <span className="text-[10px] text-slate-500">Lifetime charging cost</span>
        </div>

        <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center gap-2 text-slate-400 text-xs">
            <Clock className="w-4 h-4 text-purple-400" />
            <span>Average Duration</span>
          </div>
          <div className="text-3xl font-extrabold text-purple-300 font-mono">
            {avgDurationMinutes}m
          </div>
          <span className="text-[10px] text-slate-500">Per plug-in event</span>
        </div>
      </div>

      {/* Historical Trend Charts */}
      {sessions.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Delivered Energy per Session (kWh)
            </h3>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#38bdf8',
                      borderRadius: '8px',
                      fontSize: '11px',
                    }}
                  />
                  <Bar dataKey="energy" name="Energy (kWh)" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-card p-5 rounded-2xl border border-slate-800 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Charging Tariff &amp; Cost Trend (₹)
            </h3>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#10b981',
                      borderRadius: '8px',
                      fontSize: '11px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="cost"
                    name="Cost (₹)"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={{ fill: '#10b981', r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Historical Sessions Table */}
      <div className="glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
        <h3 className="text-sm font-bold text-white">All Completed Sessions</h3>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading session history...</div>
        ) : sessions.length === 0 ? (
          <div className="p-8 rounded-xl bg-slate-900/40 text-center text-xs text-slate-400 space-y-2">
            <p>No historical charging sessions recorded yet.</p>
            <button
              onClick={() => onNavigate('/charging')}
              className="px-3.5 py-1.5 rounded-lg bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 font-semibold"
            >
              Run a Charging Simulation
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400 font-semibold uppercase text-[10px]">
                <tr>
                  <th className="pb-3">Station / Hub</th>
                  <th className="pb-3">Type</th>
                  <th className="pb-3">Delivered</th>
                  <th className="pb-3">SOC Range</th>
                  <th className="pb-3">Billed Tariff</th>
                  <th className="pb-3">Date &amp; Time</th>
                  <th className="pb-3">Mode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono text-slate-300">
                {sessions.map((s) => (
                  <tr key={s.sessionId} className="hover:bg-slate-900/40">
                    <td className="py-3 font-sans font-medium text-white">{s.stationName}</td>
                    <td className="py-3 text-slate-400">{s.chargerType}</td>
                    <td className="py-3 text-cyan-300 font-bold">{s.energyConsumed} kWh</td>
                    <td className="py-3 text-slate-400">
                      {s.initialSOC}% → <span className="text-emerald-400 font-bold">{s.finalSOC}%</span>
                    </td>
                    <td className="py-3 text-white font-bold">₹{s.cost}</td>
                    <td className="py-3 text-slate-500 text-[11px]">
                      {new Date(s.startTime).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3">
                      {s.isSimulation ? (
                        <span className="px-2 py-0.5 rounded text-[9px] bg-purple-500/20 text-purple-300 border border-purple-500/30">
                          Simulation
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          Live Slot
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
