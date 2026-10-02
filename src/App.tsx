import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/common/Navbar';
import { Sidebar } from './components/common/Sidebar';

// Public Pages
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';

// User Pages
import { DashboardPage } from './pages/user/DashboardPage';
import { EVProfilePage } from './pages/user/EVProfilePage';
import { StationsPage } from './pages/user/StationsPage';
import { SmartSchedulerPage } from './pages/user/SmartSchedulerPage';
import { CostCalculatorPage } from './pages/user/CostCalculatorPage';
import { BookingsPage } from './pages/user/BookingsPage';
import { ChargingSimulationPage } from './pages/user/ChargingSimulationPage';
import { ChargingHistoryPage } from './pages/user/ChargingHistoryPage';
import { GridAnalyticsPage } from './pages/user/GridAnalyticsPage';
import { NotificationsPage } from './pages/user/NotificationsPage';
import { ProfilePage } from './pages/user/ProfilePage';

// Admin Pages
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminStationsPage } from './pages/admin/AdminStationsPage';
import { AdminBookingsPage } from './pages/admin/AdminBookingsPage';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';

const AppContent: React.FC = () => {
  const { currentUser, userProfile, isAdmin, loading } = useAuth();

  // Route state
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    return window.location.pathname || '/';
  });

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Sync route with browser history
  useEffect(() => {
    const handlePopState = () => {
      setCurrentRoute(window.location.pathname || '/');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (route: string) => {
    window.history.pushState({}, '', route);
    setCurrentRoute(route);
    setIsSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-400 space-y-4">
        <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 animate-pulse flex items-center justify-center">
          <span className="text-slate-950 font-bold font-mono">EV</span>
        </div>
        <p className="text-xs font-mono tracking-wider text-cyan-400">
          INITIALIZING SMARTCHARGE AI TELEMETRY...
        </p>
      </div>
    );
  }

  // Public Routes without app shell (Navbar + Sidebar)
  if (currentRoute === '/') {
    return <LandingPage onNavigate={navigate} />;
  }
  if (currentRoute === '/login') {
    return <LoginPage onNavigate={navigate} />;
  }
  if (currentRoute === '/register') {
    return <RegisterPage onNavigate={navigate} />;
  }
  if (currentRoute === '/forgot-password') {
    return <ForgotPasswordPage onNavigate={navigate} />;
  }

  // Route Protection: If not logged in and not on a public route, redirect to login
  if (!currentUser) {
    return <LoginPage onNavigate={navigate} />;
  }

  // Admin Route Protection
  const isAdminRoute = currentRoute.startsWith('/admin');
  if (isAdminRoute && !isAdmin) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 space-y-4">
        <div className="p-4 rounded-full bg-red-500/10 border border-red-500/30 text-red-400">
          <span className="text-2xl">🔒</span>
        </div>
        <h2 className="text-lg font-bold text-white">Admin Privileges Required</h2>
        <p className="text-xs text-slate-400 text-center max-w-sm">
          You need an authorized administrator role to access this operations hub. Switch to Admin mode via the top navbar switch to review this panel.
        </p>
        <button
          onClick={() => navigate('/dashboard')}
          className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs"
        >
          Return to Driver Dashboard
        </button>
      </div>
    );
  }

  // Render Core Application with Shell
  const renderCurrentPage = () => {
    switch (currentRoute) {
      // User Pages
      case '/dashboard':
        return <DashboardPage onNavigate={navigate} />;
      case '/ev-profile':
        return <EVProfilePage />;
      case '/stations':
        return <StationsPage onNavigate={navigate} />;
      case '/smart-scheduler':
        return <SmartSchedulerPage onNavigate={navigate} />;
      case '/cost-calculator':
        return <CostCalculatorPage />;
      case '/bookings':
        return <BookingsPage onNavigate={navigate} />;
      case '/charging':
        return <ChargingSimulationPage />;
      case '/history':
        return <ChargingHistoryPage onNavigate={navigate} />;
      case '/grid-analytics':
        return <GridAnalyticsPage />;
      case '/notifications':
        return <NotificationsPage />;
      case '/profile':
        return <ProfilePage />;

      // Admin Pages
      case '/admin':
        return <AdminDashboardPage onNavigate={navigate} />;
      case '/admin/users':
        return <AdminUsersPage />;
      case '/admin/stations':
        return <AdminStationsPage />;
      case '/admin/bookings':
        return <AdminBookingsPage />;
      case '/admin/analytics':
        return <AdminAnalyticsPage />;

      default:
        return <DashboardPage onNavigate={navigate} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <Navbar
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        isSidebarOpen={isSidebarOpen}
        onNavigate={navigate}
        currentRoute={currentRoute}
      />

      {/* Body Layout: Sidebar + Main Workspace */}
      <div className="flex flex-1 relative">
        <Sidebar
          currentRoute={currentRoute}
          onNavigate={navigate}
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
        />

        {/* Content Container (padded left on lg screens to accommodate fixed sidebar) */}
        <main className="flex-1 lg:pl-64 p-4 sm:p-6 lg:p-8 min-h-[calc(100vh-4rem)] max-w-full overflow-x-hidden">
          {renderCurrentPage()}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
