import React, { useState, useEffect, useRef } from 'react';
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
  CheckCircle2,
  CalendarCheck,
  AlertTriangle,
  Info,
  Check,
  ChevronDown,
} from 'lucide-react';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { AppNotification } from '../../types';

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
  const [showNotificationPanel, setShowNotificationPanel] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const profileRef = useRef<HTMLDivElement>(null);
  const notificationRef = useRef<HTMLDivElement>(null);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      ) {
        setShowProfileMenu(false);
      }
      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target as Node)
      ) {
        setShowNotificationPanel(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch real user notifications
  useEffect(() => {
    if (!currentUser) return;

    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', currentUser.uid)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const loaded = snap.docs.map((d) => d.data() as AppNotification);
        loaded.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
        setNotifications(loaded.slice(0, 10)); // Top 10 recent
      },
      (err) => {
        console.warn('Note on loading notifications:', err);
      }
    );

    return () => unsub();
  }, [currentUser]);

  const markAsRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (err) {
      console.warn('Could not mark notification as read:', err);
    }
  };

  const markAllAsRead = async () => {
    if (notifications.length === 0) return;
    try {
      const batch = writeBatch(db);
      notifications.filter((n) => !n.read).forEach((n) => {
        batch.update(doc(db, 'notifications', n.notificationId), { read: true });
      });
      await batch.commit();
    } catch (err) {
      console.warn('Could not mark all as read:', err);
    }
  };

  // Derive title from current route
  const getPageTitle = (route: string) => {
    switch (route) {
      case '/dashboard':
        return 'Dashboard';
      case '/ev-profile':
        return 'My EV';
      case '/stations':
        return 'Find Stations';
      case '/smart-scheduler':
        return 'Smart Scheduler';
      case '/bookings':
        return 'Book Charging';
      case '/charging':
        return 'Charging Simulation';
      case '/history':
        return 'Charging History';
      case '/profile':
        return 'My Profile';
      case '/cost-calculator':
        return 'Cost Calculator';
      case '/grid-analytics':
        return 'Grid Analytics';
      case '/notifications':
        return 'Notifications';
      case '/admin':
        return 'Admin Hub';
      case '/admin/users':
        return 'User Directory';
      case '/admin/stations':
        return 'Station Management';
      case '/admin/bookings':
        return 'All Bookings';
      case '/admin/analytics':
        return 'Advanced Analytics';
      default:
        return 'Dashboard';
    }
  };

  // Real authenticated user display name
  const displayName =
    userProfile?.name ||
    currentUser?.displayName ||
    currentUser?.email?.split('@')[0] ||
    'EV Driver';

  return (
    <header className="sticky top-0 z-30 h-16 w-full border-b border-slate-800 bg-slate-950/80 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between">
      {/* Left: Mobile hamburger & Logo & Page Title */}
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
              Intelligent EV Charging
            </p>
          </div>
        </div>

        {/* Dynamic Page Title */}
        <div className="hidden md:flex items-center ml-4 pl-4 border-l border-slate-800">
          <span className="text-sm font-bold text-slate-200">
            {getPageTitle(currentRoute)}
          </span>
        </div>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-2 sm:gap-3">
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

        {/* Notifications Icon with Interactive Dropdown Panel */}
        <div className="relative" ref={notificationRef}>
          <button
            onClick={() => setShowNotificationPanel(!showNotificationPanel)}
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

          {/* Notification Dropdown Panel */}
          {showNotificationPanel && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-3 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 px-1">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-cyan-400" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Notifications
                  </span>
                  {unreadNotificationsCount > 0 && (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-cyan-500/20 text-cyan-300 font-bold">
                      {unreadNotificationsCount} unread
                    </span>
                  )}
                </div>
                {unreadNotificationsCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 font-medium transition-colors"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                {notifications.length > 0 ? (
                  notifications.map((notif) => {
                    const isUnread = !notif.read;
                    return (
                      <div
                        key={notif.notificationId}
                        onClick={() => markAsRead(notif.notificationId)}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isUnread
                            ? 'bg-slate-800/80 border-cyan-500/30'
                            : 'bg-slate-900/40 border-slate-800/60 hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {notif.type === 'success' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : notif.type === 'warning' ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            ) : notif.type === 'schedule' ? (
                              <CalendarCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                            ) : (
                              <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                            )}
                            <h4 className="text-xs font-bold text-white leading-tight">
                              {notif.title}
                            </h4>
                          </div>
                          {isUnread && (
                            <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                          {notif.message}
                        </p>
                        <span className="text-[10px] text-slate-500 font-mono mt-1 block">
                          {new Date(notif.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-8 text-center text-xs text-slate-400">
                    <p>No new notifications</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Menu */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex items-center gap-2 p-1.5 rounded-xl text-slate-300 hover:bg-slate-900 border border-transparent hover:border-slate-800 transition-all"
            aria-label="User menu"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-600 to-blue-700 flex items-center justify-center font-bold text-white text-xs shadow-md">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className="hidden lg:block text-left text-xs leading-tight">
              <div className="font-semibold text-white truncate max-w-[120px]">
                {displayName}
              </div>
              <div className="text-[10px] text-cyan-400 uppercase font-mono tracking-wider">
                {isAdmin ? 'Admin' : 'EV Driver'}
              </div>
            </div>
            <ChevronDown className="w-3 h-3 text-slate-400 hidden sm:block" />
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3 py-2 border-b border-slate-800 text-xs">
                <p className="font-semibold text-white">{displayName}</p>
                <p className="text-slate-400 truncate text-[11px] font-mono">{currentUser?.email}</p>
              </div>

              <div className="py-1">
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    onNavigate('/profile');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800/80 rounded-xl text-left transition-colors"
                >
                  <User className="w-4 h-4 text-cyan-400" />
                  <span>My Profile</span>
                </button>
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    onNavigate('/ev-profile');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800/80 rounded-xl text-left transition-colors"
                >
                  <Sliders className="w-4 h-4 text-emerald-400" />
                  <span>Account Settings</span>
                </button>
              </div>

              <div className="pt-1 border-t border-slate-800">
                <button
                  onClick={async () => {
                    setShowProfileMenu(false);
                    await logout();
                    onNavigate('/login');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-xl text-left transition-colors"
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
