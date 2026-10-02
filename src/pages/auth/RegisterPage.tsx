import React, { useState } from 'react';
import {
  Zap,
  Mail,
  Lock,
  User,
  Phone,
  BatteryCharging,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff,
  Sliders,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ChargerType, ChargingUrgency } from '../../types';

interface RegisterPageProps {
  onNavigate: (route: string) => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({ onNavigate }) => {
  const { register } = useAuth();

  // Driver details
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // EV specifications
  const [vehicleName, setVehicleName] = useState('Tata Nexon EV Max');
  const [batteryCapacity, setBatteryCapacity] = useState<number>(40.5);
  const [currentSOC, setCurrentSOC] = useState<number>(35);
  const [targetSOC, setTargetSOC] = useState<number>(90);
  const [maxChargingPower, setMaxChargingPower] = useState<number>(50);
  const [chargerType, setChargerType] = useState<ChargerType>('DC Fast');
  const [chargingUrgency, setChargingUrgency] = useState<ChargingUrgency>('normal');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validation
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (currentSOC < 0 || currentSOC > 100) {
      setError('Current SOC must be between 0% and 100%.');
      return;
    }
    if (targetSOC < 0 || targetSOC > 100) {
      setError('Target SOC must be between 0% and 100%.');
      return;
    }
    if (targetSOC <= currentSOC) {
      setError('Target SOC must be strictly greater than Current SOC.');
      return;
    }
    if (batteryCapacity <= 0) {
      setError('Battery capacity must be greater than 0 kWh.');
      return;
    }
    if (maxChargingPower <= 0) {
      setError('Maximum charging power must be greater than 0 kW.');
      return;
    }

    setLoading(true);
    try {
      await register(name, email, password, phone, {
        vehicleName,
        batteryCapacity,
        currentSOC,
        targetSOC,
        maxChargingPower,
        chargerType,
        chargingUrgency,
      });
      onNavigate('/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center px-4 py-12 selection:bg-cyan-500 selection:text-black relative overflow-hidden">
      <div className="absolute top-1/4 -right-20 w-80 h-80 bg-cyan-500/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/4 -left-20 w-80 h-80 bg-emerald-500/10 rounded-full blur-[100px] pointer-events-none" />

      <div className="w-full max-w-2xl space-y-6">
        <div className="text-center space-y-2">
          <div
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-emerald-400 p-0.5 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
                <Zap className="w-5 h-5 text-cyan-400 fill-cyan-400" />
              </div>
            </div>
            <span className="text-2xl font-extrabold text-white tracking-tight">SmartCharge AI</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">Register EV Driver Account</h2>
          <p className="text-xs text-slate-400">
            Create your account and configure your vehicle for AI-assisted smart scheduling
          </p>
        </div>

        <div className="glass-panel p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-2xl">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Section 1: User Account Details */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 mb-3 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" />
                <span>1. Driver Credentials</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aditya Sharma"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aditya@example.com"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2 pr-9 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-slate-300"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Confirm Password</label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: EV Profile Details */}
            <div className="pt-4 border-t border-slate-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-3 flex items-center gap-1.5">
                <BatteryCharging className="w-3.5 h-3.5" />
                <span>2. Electric Vehicle Parameters</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Vehicle Model</label>
                  <input
                    type="text"
                    required
                    value={vehicleName}
                    onChange={(e) => setVehicleName(e.target.value)}
                    placeholder="Tata Nexon EV / MG ZS EV / Tesla Model 3"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Charger Type</label>
                  <select
                    value={chargerType}
                    onChange={(e) => setChargerType(e.target.value as ChargerType)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs focus:outline-none focus:border-cyan-500"
                  >
                    <option value="DC Fast">DC Fast (CCS2)</option>
                    <option value="DC Ultra Fast">DC Ultra Fast</option>
                    <option value="AC Fast">AC Fast (Type 2)</option>
                    <option value="AC Slow">AC Slow (15A)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Battery (kWh)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="10"
                    max="150"
                    required
                    value={batteryCapacity}
                    onChange={(e) => setBatteryCapacity(parseFloat(e.target.value) || 0)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Current SOC (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="99"
                    required
                    value={currentSOC}
                    onChange={(e) => setCurrentSOC(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Target SOC (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={targetSOC}
                    onChange={(e) => setTargetSOC(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Max Power (kW)</label>
                  <input
                    type="number"
                    min="3"
                    max="350"
                    required
                    value={maxChargingPower}
                    onChange={(e) => setMaxChargingPower(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Charging Urgency</label>
                  <select
                    value={chargingUrgency}
                    onChange={(e) => setChargingUrgency(e.target.value as ChargingUrgency)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-white text-xs focus:outline-none focus:border-cyan-500"
                  >
                    <option value="normal">Normal (Balanced Grid &amp; Cost)</option>
                    <option value="high">High (Charge Soon)</option>
                    <option value="urgent">Urgent (Immediate Full Throttle)</option>
                    <option value="low">Low (Maximum Tariff Savings)</option>
                  </select>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs shadow-xl shadow-cyan-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>{loading ? 'Creating Profile...' : 'Complete Registration & Launch'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-slate-400">
          Already registered?{' '}
          <button
            onClick={() => onNavigate('/login')}
            className="text-cyan-400 hover:text-cyan-300 font-semibold"
          >
            Sign in here
          </button>
        </p>
      </div>
    </div>
  );
};
