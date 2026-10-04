import React, { useState } from 'react';
import {
  X,
  CalendarCheck,
  Zap,
  Clock,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  BatteryCharging,
} from 'lucide-react';
import {
  doc,
  collection,
  setDoc,
  updateDoc,
  increment,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { ChargingStation, ChargerType, Booking, AppNotification } from '../../types';
import { calculateRequiredEnergy, calculateChargingCost } from '../../services/smartScheduler';

interface BookingModalProps {
  station: ChargingStation | null;
  onClose: () => void;
  onSuccess: (bookingId: string) => void;
  initialStartTime?: string;
  initialEndTime?: string;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  station,
  onClose,
  onSuccess,
  initialStartTime,
  initialEndTime,
}) => {
  const { currentUser, userProfile, evProfile } = useAuth();

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate());
  const defaultDate = tomorrow.toISOString().split('T')[0];

  const [date, setDate] = useState<string>(defaultDate);
  const [startTime, setStartTime] = useState<string>(initialStartTime || '14:00');
  const [endTime, setEndTime] = useState<string>(initialEndTime || '16:00');
  const [selectedCharger, setSelectedCharger] = useState<ChargerType>(
    station?.chargerTypes[0] || 'DC Fast'
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!station) return null;

  // Compute energy and cost estimates
  const batteryCap = evProfile?.batteryCapacity || 40.5;
  const currentSoc = evProfile?.currentSOC || 35;
  const targetSoc = evProfile?.targetSOC || 90;
  const energyKwh = calculateRequiredEnergy(batteryCap, currentSoc, targetSoc);
  const estimatedCost = calculateChargingCost(energyKwh, station.pricePerKwh);
  const durationMinutes = Math.round((energyKwh / (station.chargingPower || 50)) * 60);
  const durationFormatted =
    durationMinutes >= 60
      ? `${Math.floor(durationMinutes / 60)}h ${durationMinutes % 60}m`
      : `${durationMinutes}m`;

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setError('Please sign in to reserve a charging slot.');
      return;
    }
    if (station.availableSlots <= 0) {
      setError('No slots available at this station.');
      return;
    }
    if (startTime >= endTime) {
      setError('End time must be later than start time.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      // 1. Prevent double booking for this user on the same date/station
      const existingQuery = query(
        collection(db, 'bookings'),
        where('userId', '==', currentUser.uid),
        where('stationId', '==', station.stationId),
        where('date', '==', date),
        where('status', 'in', ['Confirmed', 'Pending', 'Active'])
      );
      const existingSnap = await getDocs(existingQuery);
      if (!existingSnap.empty) {
        setError('You already have an active booking at this station on the selected date.');
        setLoading(false);
        return;
      }

      // 2. Generate unique booking ID
      const bookingId = `book-${Date.now()}`;
      const newBooking: Booking = {
        bookingId,
        userId: currentUser.uid,
        userName: userProfile?.name || currentUser.displayName || 'EV Driver',
        userEmail: currentUser.email || '',
        evId: evProfile?.evId || `ev-${currentUser.uid}`,
        stationId: station.stationId,
        stationName: station.name,
        chargerType: selectedCharger,
        date,
        startTime,
        endTime,
        estimatedEnergy: energyKwh,
        estimatedCost,
        status: 'Confirmed',
        createdAt: new Date().toISOString(),
      };

      // 3. Save booking document in Firestore
      await setDoc(doc(db, 'bookings', bookingId), newBooking);

      // 4. Atomically decrease station available slot count
      try {
        await updateDoc(doc(db, 'chargingStations', station.stationId), {
          availableSlots: increment(-1),
        });
      } catch (stErr) {
        console.warn('Note on station slot decrement:', stErr);
      }

      // 5. Create in-app notification
      const notifId = `notif-${Date.now()}`;
      const newNotification: AppNotification = {
        notificationId: notifId,
        userId: currentUser.uid,
        title: 'Booking Confirmed',
        message: `Slot confirmed at ${station.name} on ${date} from ${startTime} to ${endTime}.`,
        type: 'success',
        read: false,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'notifications', notifId), newNotification);

      onSuccess(bookingId);
    } catch (err: unknown) {
      handleFirestoreError(err, OperationType.WRITE, 'bookings');
      setError('Failed to book slot. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-lg glass-panel p-6 sm:p-8 rounded-2xl border border-cyan-500/30 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
            <CalendarCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white tracking-tight">Reserve Charging Slot</h3>
            <p className="text-xs text-slate-400">{station.name}</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleBook} className="space-y-4">
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between text-xs">
            <div>
              <span className="text-slate-400 block text-[11px]">Station Tariff</span>
              <span className="font-mono font-bold text-white">₹{station.pricePerKwh} / kWh</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Available Capacity</span>
              <span className="font-mono font-bold text-emerald-400">
                {station.availableSlots} of {station.totalSlots} Slots Ready
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Power Level</span>
              <span className="font-mono font-bold text-cyan-300">{station.chargingPower} kW</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Reservation Date</label>
              <input
                type="date"
                required
                value={date}
                min={new Date().toISOString().split('T')[0]}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Select Charger</label>
              <select
                value={selectedCharger}
                onChange={(e) => setSelectedCharger(e.target.value as ChargerType)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-500"
              >
                {station.chargerTypes.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Start Time</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Departure / End Time</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          {/* Telemetry & Cost Estimation Summary */}
          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 text-xs space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-white font-semibold">
              <span>Cost &amp; Charging Breakdown</span>
              <span className="text-[10px] text-cyan-400 font-mono">SOC {currentSoc}% → {targetSoc}%</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex justify-between text-slate-400">
                <span>Energy Required:</span>
                <span className="font-mono text-cyan-300 font-semibold">{energyKwh} kWh</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Price per kWh:</span>
                <span className="font-mono text-slate-200 font-semibold">₹{station.pricePerKwh}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Est. Charging Duration:</span>
                <span className="font-mono text-slate-200 font-semibold">~{durationFormatted}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Estimated Charging Cost:</span>
                <span className="font-mono text-emerald-400 font-bold">₹{estimatedCost}</span>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-xs">
              <span className="font-bold text-white uppercase text-[10px]">Total Estimated Cost:</span>
              <span className="font-mono text-base font-extrabold text-emerald-400">₹{estimatedCost}</span>
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || station.availableSlots <= 0}
              className="px-6 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/25 transition-all disabled:opacity-50"
            >
              {loading ? 'Confirming...' : 'Confirm Reservation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
