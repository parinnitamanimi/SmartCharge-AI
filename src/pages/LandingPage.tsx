import React from 'react';
import {
  Zap,
  Cpu,
  MapPin,
  CalendarCheck,
  Calculator,
  Activity,
  ArrowRight,
  ShieldCheck,
  BatteryCharging,
  TrendingDown,
  Layers,
  CheckCircle2,
} from 'lucide-react';

interface LandingPageProps {
  onNavigate: (route: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-cyan-500 selection:text-black">
      {/* Top Navigation */}
      <header className="h-20 border-b border-slate-800/80 px-6 lg:px-12 flex items-center justify-between backdrop-blur-md sticky top-0 z-50 bg-slate-950/80">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-emerald-400 p-0.5 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
              <Zap className="w-5 h-5 text-cyan-400 fill-cyan-400" />
            </div>
          </div>
          <div>
            <span className="font-extrabold text-lg text-white">SmartCharge AI</span>
            <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
              ICIMA-2026
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('/login')}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-900 border border-slate-800 transition-all"
          >
            Sign In
          </button>
          <button
            onClick={() => onNavigate('/register')}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold shadow-lg shadow-cyan-500/25 transition-all flex items-center gap-1.5"
          >
            <span>Get Started</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="relative px-6 lg:px-12 pt-16 pb-20 max-w-7xl mx-auto overflow-hidden">
          {/* Ambient tech glow */}
          <div className="absolute top-10 left-1/2 -translate-x-1/2 w-96 h-96 bg-cyan-500/15 rounded-full blur-[120px] pointer-events-none" />
          <div className="absolute top-40 right-10 w-80 h-80 bg-emerald-500/10 rounded-full blur-[100px] pointer-events-none" />

          <div className="relative text-center max-w-3xl mx-auto space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-xs font-medium tracking-wide">
              <Cpu className="w-3.5 h-3.5" />
              <span>Academic AI-ML Final Year Project • IEEE ICIMA-2026 Research</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-tight">
              Charge Smarter <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-sky-300 to-emerald-400">
                with Intelligent AI Scheduling
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
              Optimize EV charging using intelligent scheduling, real-time station availability,
              GPS-based recommendations, and smart grid load management to reduce electricity costs
              and protect battery health.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
              <button
                onClick={() => onNavigate('/register')}
                className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-sm shadow-xl shadow-cyan-500/30 flex items-center justify-center gap-2 transition-all transform hover:-translate-y-0.5"
              >
                <span>Launch Smart Platform</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onNavigate('/smart-scheduler')}
                className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-cyan-300 border border-cyan-500/30 text-sm font-semibold flex items-center justify-center gap-2 transition-all"
              >
                <span>Explore Smart Scheduler</span>
                <Activity className="w-4 h-4 text-cyan-400" />
              </button>
            </div>

            <p className="text-xs text-slate-500 pt-2">
              &quot;Intelligent Charging. Smarter Energy. Better Mobility.&quot;
            </p>
          </div>

          {/* Research architecture disclaimer banner */}
          <div className="mt-12 p-4 rounded-2xl bg-slate-900/60 border border-slate-800 text-xs text-slate-400 max-w-4xl mx-auto flex items-start gap-3">
            <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-semibold text-white">Project Notice &amp; Research Attribution: </span>
              This application is an academic software implementation and interactive simulation based on the published research paper
              <em> &quot;Smart EV Charging Scheduler using Machine Learning&quot;</em>. It models multi-objective optimization,
              grid peak shaving, dynamic electricity pricing, and battery CC-CV electrochemistry in software without direct physical hardware control.
            </div>
          </div>

          {/* Core Feature Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-16">
            <div className="glass-card p-6 rounded-2xl glass-card-hover border border-slate-800">
              <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center mb-4">
                <Cpu className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Smart Scheduling Engine</h3>
              <p className="text-slate-400 text-xs leading-relaxed">
                Evaluates rolling 24-hour time slots to prioritize off-peak tariffs, high renewable generation,
                and lower grid stress while meeting driver departure deadlines.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl glass-card-hover border border-slate-800">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mb-4">
                <MapPin className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">GPS Recommendation</h3>
              <p className="text-slate-400 text-xs leading-relaxed">
                Uses browser geolocation and the Haversine formula alongside transparent multi-criteria scoring
                (power, distance, availability, price, renewable share) to find ideal stations.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl glass-card-hover border border-slate-800">
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-400 flex items-center justify-center mb-4">
                <BatteryCharging className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">CC-CV Charging Simulation</h3>
              <p className="text-slate-400 text-xs leading-relaxed">
                Faithfully simulates lithium-ion battery physics with Constant Current followed by Constant Voltage
                saturation curves, live current, voltage, and SOC analytics.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl glass-card-hover border border-slate-800">
              <div className="w-12 h-12 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400 flex items-center justify-center mb-4">
                <Activity className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Grid Analytics &amp; Load Shifting</h3>
              <p className="text-slate-400 text-xs leading-relaxed">
                Visualizes simulated 24-hour grid demand profiles, comparing peak stress during immediate charging
                versus balanced distribution through smart scheduled charging.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl glass-card-hover border border-slate-800">
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mb-4">
                <Calculator className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Charging Cost Calculator</h3>
              <p className="text-slate-400 text-xs leading-relaxed">
                Calculates net kWh, charger efficiency losses, and tariff savings across AC Slow, DC Fast,
                and Ultra-Fast charging configurations.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl glass-card-hover border border-slate-800">
              <div className="w-12 h-12 rounded-xl bg-pink-500/10 border border-pink-500/30 text-pink-400 flex items-center justify-center mb-4">
                <CalendarCheck className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Real-time Slot Booking</h3>
              <p className="text-slate-400 text-xs leading-relaxed">
                Full slot reservation backed by Firestore with slot decrementing, conflict prevention,
                in-app notifications, and instant cancellation controls.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-8 px-6 lg:px-12 text-center text-xs text-slate-500">
        <p>SmartCharge AI • Computer Science &amp; AI-ML Final Year Capstone Project</p>
        <p className="mt-1 text-slate-600">
          Supervised learning &amp; multi-objective optimization for grid stability and sustainable mobility.
        </p>
      </footer>
    </div>
  );
};
