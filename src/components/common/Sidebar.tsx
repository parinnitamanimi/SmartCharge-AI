import React from 'react';
import {
  LayoutDashboard,
  BatteryCharging,
  MapPin,
  CalendarClock,
  CalendarCheck,
  Zap,
  History,
  Shield,
  Users,
  Activity,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRoute,
  onNavigate,
  isOpen,
  onClose,
}) => {
  const { isAdmin } = useAuth();

  const handleNav = (route: string) => {
    onNavigate(route);
    onClose();
  };

  // Exactly the 7 items requested in exact order
  const userNavItems = [
    { label: 'Dashboard', icon: LayoutDashboard, route: '/dashboard' },
    { label: 'My EV', icon: BatteryCharging, route: '/ev-profile' },
    { label: 'Find Stations', icon: MapPin, route: '/stations' },
    { label: 'Smart Scheduler', icon: CalendarClock, route: '/smart-scheduler' },
    { label: 'Book Charging', icon: CalendarCheck, route: '/bookings' },
    { label: 'Charging Simulation', icon: Zap, route: '/charging' },
    { label: 'Charging History', icon: History, route: '/history' },
  ];

  const adminNavItems = [
    { label: 'Admin Hub', icon: Shield, route: '/admin' },
    { label: 'User Directory', icon: Users, route: '/admin/users' },
    { label: 'Station Management', icon: MapPin, route: '/admin/stations' },
    { label: 'All Bookings', icon: CalendarCheck, route: '/admin/bookings' },
    { label: 'Advanced Analytics', icon: Activity, route: '/admin/analytics' },
  ];

  return (
    <>
      {/* Mobile Backdrop overlay */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed top-16 bottom-0 left-0 z-40 w-64 border-r border-slate-800 bg-slate-950/95 backdrop-blur-md p-4 flex flex-col justify-between transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } overflow-y-auto`}
      >
        <div className="space-y-6">
          {/* Brand Subtitle Header */}
          <div className="px-3 pt-1">
            <h2 className="text-xs font-extrabold uppercase tracking-widest text-white">
              SmartCharge AI
            </h2>
            <p className="text-[10px] text-cyan-400 font-medium">
              Intelligent EV Charging
            </p>
          </div>

          {/* EV User Navigation */}
          <div>
            <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              User Experience
            </div>
            <nav className="space-y-1">
              {userNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentRoute === item.route;
                return (
                  <button
                    key={item.route}
                    onClick={() => handleNav(item.route)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-sm shadow-cyan-950/40'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        className={`w-4 h-4 ${
                          isActive ? 'text-cyan-400' : 'text-slate-400'
                        }`}
                      />
                      <span>{item.label}</span>
                    </div>

                    {isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Admin Operations Section (Only shown if authorized admin) */}
          {isAdmin && (
            <div className="pt-3 border-t border-slate-800/80">
              <div className="px-3 mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                <span>Admin Operations</span>
                <Shield className="w-3 h-3" />
              </div>
              <nav className="space-y-1">
                {adminNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentRoute === item.route;
                  return (
                    <button
                      key={item.route}
                      onClick={() => handleNav(item.route)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                        isActive
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-sm shadow-emerald-950/40'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 ${
                          isActive ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          )}
        </div>

        {/* Minimal Footer */}
        <div className="pt-4 border-t border-slate-800/60 text-center">
          <p className="text-[10px] text-slate-600 font-mono">
            SmartCharge AI Platform v2.4
          </p>
        </div>
      </aside>
    </>
  );
};
