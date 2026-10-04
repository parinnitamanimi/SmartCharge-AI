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
  CheckCircle,
  ChevronDown,
  CheckCircle2,
  AlertTriangle,
  Info,
  CalendarCheck,
  Check,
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
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      ) {
        setShowProfileMenu(false);
      }
      if (
        notifRef.current &&
        !notifRef.current.contains(event.target as Node)
      ) {
        setShowNotifMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch real notifications for the current authenticated user
  useEffect(() => {
    if (!currentUser) return;
    setLoadingNotifs(true);

    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', currentUser.uid)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const loaded = snap.docs.map((d) => d.data() as AppNotification);
        loaded.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
        setNotifications(loaded);
        setLoadingNotifs(false);
      },
      (err) => {
        console.warn('Navbar notification note:', err.message);
        setLoadingNotifs(false);
      }
    );

    return () => unsub();
  }, [currentUser]);

  const markAllRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        batch.update(doc(db, 'notifications', n.notificationId), { read: true });
      });
      await batch.commit();
    } catch (err) {
      console.error('Error marking all notifications read:', err);
    }
  };

  const markAsRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (err) {
      console.error('Error marking notification as read:', err);
    }
  };

  const getNotifIcon = (type: string) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />;
      case 'schedule':
        return <CalendarCheck className="w-4 h-4 text-cyan-400 shrink-0" />;
      default:
        return <Info className="w-4 h-4 text-blue-400 shrink-0" />;
    }
  };

  // Derive dynamic user display name strictly from authenticated account / profile
  const userName =
    userProfile?.name?.trim() ||
    currentUser?.displayName?.trim() ||
    (currentUser?.email ? currentUser.email.split('@')[0] : 'Driver');

  const userInitial = userName.charAt(0).toUpperCase() || 'U';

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
        {/* EV Battery quick pill if configured */}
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

        {/* Role Switcher */}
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

        {/* Notification Icon with Dropdown Panel */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => {
              setShowNotifMenu(!showNotifMenu);
              setShowProfileMenu(false);
            }}
            className={`relative p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-900 border transition-all ${
              showNotifMenu ? 'bg-slate-900 text-white border-slate-800' : 'border-transparent'
            }`}
            aria-label="View notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-cyan-500 text-[10px] font-bold text-slate-950 ring-2 ring-slate-950 animate-pulse">
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          {showNotifMenu && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
              <div className="p-3.5 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-cyan-400" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Notifications
                  </span>
                  {unreadNotificationsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-cyan-300">
                      {unreadNotificationsCount} new
                    </span>
                  )}
                </div>
                {unreadNotificationsCount > 0 && (
                  <button
                    onClick={markAllRead}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-medium"
                  >
                    <Check className="w-3 h-3" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/60">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <div className="w-10 h-10 rounded-full bg-slate-800/80 mx-auto flex items-center justify-center text-slate-400">
                      <Bell className="w-5 h-5" />
                    </div>
                    <p className="text-xs text-slate-300 font-medium">No new notifications</p>
                    <p className="text-[11px] text-slate-500">
                      Booking confirmations, charging status, and schedule alerts will appear here.
                    </p>
                  </div>
                ) : (
                  notifications.slice(0, 6).map((notif) => (
                    <div
                      key={notif.notificationId}
                      onClick={() => markAsRead(notif.notificationId)}
                      className={`p-3 text-xs transition-colors cursor-pointer hover:bg-slate-800/60 flex items-start gap-3 ${
                        !notif.read ? 'bg-cyan-500/5' : ''
                      }`}
                    >
                      {getNotifIcon(notif.type)}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className="font-semibold text-white truncate text-[11px]">
                            {notif.title}
                          </h4>
                          <span className="text-[10px] text-slate-500 shrink-0 font-mono">
                            {new Date(notif.createdAt).toLocaleDateString([], {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                        </div>
                        <p className="text-slate-400 text-[11px] line-clamp-2 mt-0.5 leading-snug">
                          {notif.message}
                        </p>
                      </div>
                      {!notif.read && (
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0 mt-1" />
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="p-2 border-t border-slate-800 bg-slate-950/60 text-center">
                <button
                  onClick={() => {
                    setShowNotifMenu(false);
                    onNavigate('/notifications');
                  }}
                  className="w-full py-1.5 text-xs text-cyan-400 hover:text-cyan-300 font-medium"
                >
                  View All Notifications
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Menu with Dropdown Indicator */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => {
              setShowProfileMenu(!showProfileMenu);
              setShowNotifMenu(false);
            }}
            className={`flex items-center gap-2 p-1.5 rounded-xl text-slate-300 hover:bg-slate-900 border transition-all ${
              showProfileMenu ? 'bg-slate-900 text-white border-slate-800' : 'border-transparent'
            }`}
            aria-expanded={showProfileMenu}
            aria-haspopup="true"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-600 to-blue-700 flex items-center justify-center font-bold text-white text-xs shadow-md">
              {userInitial}
            </div>
            <div className="hidden lg:block text-left text-xs leading-tight">
              <div className="font-semibold text-white truncate max-w-[130px]">
                {userName}
              </div>
              <div className="text-[10px] text-cyan-400 uppercase font-mono tracking-wider">
                {isAdmin ? 'Admin' : 'EV Driver'}
              </div>
            </div>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                showProfileMenu ? 'rotate-180 text-white' : ''
              }`}
            />
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3 py-2.5 border-b border-slate-800 text-xs">
                <p className="font-semibold text-white truncate">{userName}</p>
                <p className="text-slate-400 truncate text-[11px] font-mono">{currentUser?.email}</p>
                <div className="mt-1 pt-1 border-t border-slate-800/80 text-[10px] text-slate-500 font-mono space-y-0.5">
                  <div className="truncate" title={currentUser?.uid}>UID: {currentUser?.uid}</div>
                  <div className="text-cyan-400">Project: smartcharge-ai</div>
                </div>
              </div>

              <div className="py-1">
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    onNavigate('/profile');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800/80 rounded-lg text-left transition-colors"
                >
                  <User className="w-4 h-4 text-cyan-400" />
                  <span>My Profile</span>
                </button>
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    onNavigate('/profile');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800/80 rounded-lg text-left transition-colors"
                >
                  <Sliders className="w-4 h-4 text-emerald-400" />
                  <span>Account Settings</span>
                </button>
                {isAdmin && (
                  <button
                    onClick={() => {
                      setShowProfileMenu(false);
                      onNavigate('/admin');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-emerald-400 hover:bg-emerald-500/10 rounded-lg text-left transition-colors"
                  >
                    <Shield className="w-4 h-4 text-emerald-400" />
                    <span>Admin Operations Hub</span>
                  </button>
                )}
              </div>

              <div className="pt-1 border-t border-slate-800">
                <button
                  onClick={async () => {
                    setShowProfileMenu(false);
                    await logout();
                    onNavigate('/login');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg text-left transition-colors"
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
