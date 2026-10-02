import React, { useState, useEffect } from 'react';
import {
  CalendarCheck,
  Calendar,
  Clock,
  MapPin,
  Zap,
  XCircle,
  CheckCircle2,
  AlertCircle,
  Filter,
  ArrowRight,
  TrendingDown,
} from 'lucide-react';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  updateDoc,
  increment,
  setDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { Booking, BookingStatus, AppNotification } from '../../types';

interface BookingsPageProps {
  onNavigate: (route: string) => void;
}

export const BookingsPage: React.FC<BookingsPageProps> = ({ onNavigate }) => {
  const { currentUser } = useAuth();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) return;

    const q = query(collection(db, 'bookings'), where('userId', '==', currentUser.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const loaded = snap.docs.map((d) => d.data() as Booking);
        // Sort by date descending
        loaded.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
        setBookings(loaded);
        setLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'bookings');
      }
    );

    return () => unsub();
  }, [currentUser]);

  const handleCancelBooking = async (booking: Booking) => {
    if (booking.status === 'Cancelled' || booking.status === 'Completed') return;
    try {
      // 1. Update status to Cancelled
      await updateDoc(doc(db, 'bookings', booking.bookingId), {
        status: 'Cancelled',
      });

      // 2. Increment back the station available slot
      if (booking.stationId) {
        try {
          await updateDoc(doc(db, 'chargingStations', booking.stationId), {
            availableSlots: increment(1),
          });
        } catch (stErr) {
          console.warn('Note on slot reinstatement:', stErr);
        }
      }

      // 3. Create cancellation notification
      if (currentUser) {
        const notifId = `notif-cancel-${Date.now()}`;
        await setDoc(doc(db, 'notifications', notifId), {
          notificationId: notifId,
          userId: currentUser.uid,
          title: 'Booking Cancelled',
          message: `Your reservation at ${booking.stationName} for ${booking.date} (${booking.startTime}) has been cancelled.`,
          type: 'warning',
          read: false,
          createdAt: new Date().toISOString(),
        } as AppNotification);
      }

      setActionMsg(`Booking for ${booking.stationName} cancelled successfully.`);
      setTimeout(() => setActionMsg(null), 4000);
    } catch (err) {
      console.error('Error cancelling booking:', err);
    }
  };

  const filteredBookings = bookings.filter((b) => {
    if (filterStatus === 'all') return true;
    return b.status.toLowerCase() === filterStatus.toLowerCase();
  });

  const getStatusBadge = (status: BookingStatus) => {
    switch (status) {
      case 'Confirmed':
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'Active':
        return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 animate-pulse';
      case 'Completed':
        return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
      case 'Cancelled':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      default:
        return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <CalendarCheck className="w-6 h-6 text-cyan-400" />
            <span>My Charging Reservations</span>
          </h1>
          <p className="text-xs text-slate-400">
            View upcoming charging windows, inspect past sessions, and manage reservations
          </p>
        </div>

        <button
          onClick={() => onNavigate('/stations')}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/20 flex items-center gap-2 self-start sm:self-auto"
        >
          <Zap className="w-4 h-4 fill-slate-950" />
          <span>Reserve New Slot</span>
        </button>
      </div>

      {actionMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        {['all', 'confirmed', 'active', 'completed', 'cancelled'].map((tab) => (
          <button
            key={tab}
            onClick={() => setFilterStatus(tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
              filterStatus === tab
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            {tab} (
            {tab === 'all'
              ? bookings.length
              : bookings.filter((b) => b.status.toLowerCase() === tab).length}
            )
          </button>
        ))}
      </div>

      {/* Booking List */}
      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading your reservations...</div>
      ) : filteredBookings.length === 0 ? (
        <div className="glass-card p-12 rounded-2xl text-center space-y-3">
          <Calendar className="w-8 h-8 text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-white">No Reservations Found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            You don&apos;t have any reservations matching this status filter.
          </p>
          <button
            onClick={() => onNavigate('/stations')}
            className="px-4 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-semibold"
          >
            Find a Station to Book
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredBookings.map((b) => (
            <div
              key={b.bookingId}
              className="glass-card p-5 rounded-2xl border border-slate-800 space-y-4 hover:border-slate-700 transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-white">{b.stationName}</h3>
                  <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                    <span>{b.chargerType}</span>
                    <span>•</span>
                    <span className="font-mono text-cyan-400">{b.estimatedEnergy} kWh est.</span>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getStatusBadge(
                    b.status
                  )}`}
                >
                  {b.status}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-900/80 border border-slate-800/80 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 block">DATE</span>
                  <span className="text-slate-200">{b.date}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">TIME SLOT</span>
                  <span className="text-cyan-300">
                    {b.startTime} - {b.endTime}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">EST. TARIFF</span>
                  <span className="text-emerald-400 font-bold">₹{b.estimatedCost}</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="text-[11px] text-slate-500 font-mono">
                  Ref: {b.bookingId.slice(0, 14)}...
                </span>

                <div className="flex items-center gap-2">
                  {(b.status === 'Confirmed' || b.status === 'Pending') && (
                    <>
                      <button
                        onClick={() => onNavigate('/charging')}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/20 text-xs font-semibold"
                      >
                        Simulate Charge
                      </button>
                      <button
                        onClick={() => handleCancelBooking(b)}
                        className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
