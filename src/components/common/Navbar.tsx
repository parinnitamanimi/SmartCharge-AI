import React, { useState } from 'react';
import {
  Zap,
  Bell,
  Menu,
  X,
  LogOut,
  Shield,
  User,
  Sliders,
  BatteryMedium,
  CheckCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface NavbarProps {
  onToggleSidebar: () => void;
  isSidebarOpen: boolean;
  onNavigate: (route: string) => void;
  currentRoute: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  onToggleSidebar,
  isSidebarOpen,
  onNavigate,
  currentRoute,
}) => {
  const {
    currentUser,
    userProfile,
    evProfile,
    isAdmin,
    unreadNotificationsCount,
    logout,
    switchRoleForDemo,
  } = useAuth();

  const [showProfileMenu, setShowProfileMenu] = useState(false);

  return (
    <header className="sticky top-0 z-30 h-16 w-full border-b border-slate-800 bg-slate-950/80 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between">
      {/* Left: Mobile hamburger & Logo */}
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleSidebar}
          className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 focus:outline-none"
          aria-label="Toggle Navigation"
        >
          {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        <div
          onClick={() => onNavigate('/dashboard')}
          className="flex items-center gap-2.5 cursor-pointer group"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-600 via-cyan-500 to-emerald-400 p-0.5 flex items-center justify-center shadow-lg shadow-cyan-500/20 group-hover:shadow-cyan-400/40 transition-all">
            <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
              <Zap className="w-5 h-5 text-cyan-400 fill-cyan-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-base tracking-tight text-white">SmartCharge</span>
              <span className="text-xs px-1.5 py-0.5 font-bold uppercase rounded bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                AI
              </span>
            </div>
            <p className="text-[10px] text-slate-400 hidden sm:block tracking-wide">
              Intelligent Charging • Smarter Energy
            </p>
          </div>
        </div>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-2 sm:gap-4">
        {/* EV Battery quick pill */}
        {evProfile && (
          <button
            onClick={() => onNavigate('/ev-profile')}
            className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-cyan-500/30 text-xs text-slate-300 hover:border-cyan-400 transition-all"
            title="View EV Profile"
          >
            <BatteryMedium className="w-4 h-4 text-cyan-400" />
            <span>SOC:</span>
            <span className="font-mono font-bold text-cyan-300">{evProfile.currentSOC}%</span>
          </button>
        )}

        {/* Demo Role Switcher (Academic evaluation convenience) */}
        <div className="flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5 text-xs">
          <button
            onClick={() => switchRoleForDemo('user')}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1 font-medium transition-colors ${
              !isAdmin
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Switch to EV User experience"
          >
            <User className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">EV User</span>
          </button>
          <button
            onClick={() => switchRoleForDemo('admin')}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1 font-medium transition-colors ${
              isAdmin
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Switch to Admin Management experience"
          >
            <Shield className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Admin</span>
          </button>
        </div>

        {/* Notifications Icon with unread badge */}
        <button
          onClick={() => onNavigate('/notifications')}
          className="relative p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent hover:border-slate-800 transition-all"
          aria-label="View notifications"
        >
          <Bell className="w-5 h-5" />
          {unreadNotificationsCount > 0 && (
            <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-cyan-500 text-[10px] font-bold text-slate-950 ring-2 ring-slate-950 animate-pulse">
              {unreadNotificationsCount}
            </span>
          )}
        </button>

        {/* User Profile Menu */}
        <div className="relative">
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex items-center gap-2 p-1.5 rounded-xl text-slate-300 hover:bg-slate-900 border border-transparent hover:border-slate-800 transition-all"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-600 to-blue-700 flex items-center justify-center font-bold text-white text-xs shadow-md">
              {userProfile?.name?.charAt(0) || currentUser?.email?.charAt(0) || 'U'}
            </div>
            <div className="hidden lg:block text-left text-xs leading-tight">
              <div className="font-semibold text-white truncate max-w-[120px]">
                {userProfile?.name || 'EV User'}
              </div>
              <div className="text-[10px] text-cyan-400 uppercase font-mono tracking-wider">
                {isAdmin ? 'Admin' : 'Candidate'}
              </div>
            </div>
          </button>

          {showProfileMenu && (
            <div
              className="absolute right-0 mt-2 w-56 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95 duration-100"
              onClick={() => setShowProfileMenu(false)}
            >
              <div className="px-3 py-2 border-b border-slate-800 text-xs">
                <p className="font-semibold text-white">{userProfile?.name || 'EV Driver'}</p>
                <p className="text-slate-400 truncate text-[11px] font-mono">{currentUser?.email}</p>
                <div className="mt-1 pt-1 border-t border-slate-800/80 text-[10px] text-slate-500 font-mono space-y-0.5">
                  <div className="truncate" title={currentUser?.uid}>UID: {currentUser?.uid}</div>
                  <div className="text-cyan-400">Project: smartcharge-ai</div>
                </div>
              </div>

              <div className="py-1">
                <button
                  onClick={() => onNavigate('/profile')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800/80 rounded-lg text-left"
                >
                  <User className="w-4 h-4 text-cyan-400" />
                  <span>My Profile</span>
                </button>
                <button
                  onClick={() => onNavigate('/ev-profile')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800/80 rounded-lg text-left"
                >
                  <Sliders className="w-4 h-4 text-emerald-400" />
                  <span>EV Vehicle Settings</span>
                </button>
                {isAdmin && (
                  <button
                    onClick={() => onNavigate('/admin')}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-emerald-400 hover:bg-emerald-500/10 rounded-lg text-left"
                  >
                    <Shield className="w-4 h-4 text-emerald-400" />
                    <span>Admin Operations Hub</span>
                  </button>
                )}
              </div>

              <div className="pt-1 border-t border-slate-800">
                <button
                  onClick={async () => {
                    await logout();
                    onNavigate('/login');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg text-left"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
