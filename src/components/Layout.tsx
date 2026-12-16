import React, { useState, useEffect } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { 
  LayoutDashboard, 
  Users, 
  ShoppingCart, 
  ReceiptIndianRupee, 
  TrendingUp, 
  Settings as SettingsIcon, 
  LogOut, 
  Sun, 
  Moon, 
  Menu, 
  X,
  Camera,
  Printer,
  Phone,
  MapPin,
  FileText,
  Package,
  FileCheck2,
  Zap,
  ArrowLeftRight,
  UserCheck,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { BusinessSettings } from '../types';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  settings: BusinessSettings;
}

export default function Layout({ 
  children, 
  activeTab, 
  setActiveTab, 
  darkMode, 
  setDarkMode,
  settings
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth >= 768 && window.innerWidth < 1024;
  });

  useEffect(() => {
    let wasTablet = typeof window !== 'undefined' && window.innerWidth >= 768 && window.innerWidth < 1024;
    const handleResize = () => {
      const w = window.innerWidth;
      const isTablet = w >= 768 && w < 1024;
      if (isTablet !== wasTablet) {
        wasTablet = isTablet;
        setSidebarCollapsed(isTablet);
      }
      if (w >= 768) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleLogout = async () => {
    if (window.confirm('Are you sure you want to logout from the Admin panel?')) {
      await signOut(auth);
    }
  };

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'quicksale', label: 'Quick Sale', icon: Zap },
    { id: 'customers', label: 'Customers (CRM)', icon: Users },
    { id: 'quotations', label: 'Quotations', icon: FileCheck2 },
    { id: 'packages', label: 'Packages', icon: Package },
    { id: 'orders', label: 'Orders & Booking', icon: ShoppingCart },
    { id: 'transferOrders', label: 'Studio Transfer Orders', icon: ArrowLeftRight },
    { id: 'teamCrew', label: 'Team & Crew', icon: UserCheck },
    { id: 'invoices', label: 'Invoices', icon: FileText },
    { id: 'expenses', label: 'Expense Tracker', icon: ReceiptIndianRupee },
    { id: 'reports', label: 'Reports & P&L', icon: TrendingUp },
    { id: 'settings', label: 'Business Settings', icon: SettingsIcon },
  ];

  return (
    <div id="app-root-container" className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-50 dark:bg-slate-950 flex flex-col md:flex-row transition-colors duration-300">
      
      {/* Sidebar for Tablet & Desktop */}
      <aside
        id="desktop-sidebar"
        className={`hidden md:flex flex-col sticky top-0 h-screen bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shrink-0 shadow-xs transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        
        {/* Brand Logo Header */}
        <div
          className={`border-b border-slate-100 dark:border-slate-800 bg-linear-to-r from-amber-500/5 to-indigo-600/5 dark:from-amber-500/10 dark:to-indigo-500/10 flex items-center ${
            sidebarCollapsed ? 'justify-center px-2 py-4 flex-col gap-2' : 'justify-between px-4 py-5'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex shrink-0">
              <div className="p-1.5 bg-amber-500 text-white rounded-lg">
                <Camera className="h-4.5 w-4.5" />
              </div>
              <div className="p-1.5 bg-indigo-600 text-white rounded-lg -ml-1">
                <Printer className="h-4.5 w-4.5" />
              </div>
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <h2 className="font-extrabold text-sm tracking-tight text-slate-800 dark:text-white uppercase truncate">Shiv Studio</h2>
                <span className="text-[10px] font-bold text-indigo-600 dark:text-amber-400 tracking-widest uppercase block truncate">&amp; Printers</span>
              </div>
            )}
          </div>

          <button
            id="desktop-sidebar-collapse-btn"
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation Items */}
        <nav className={`flex-1 py-4 space-y-1 overflow-y-auto ${sidebarCollapsed ? 'px-2' : 'px-3'}`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                id={`sidebar-nav-${item.id}`}
                key={item.id}
                type="button"
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center rounded-xl text-sm font-semibold transition-all duration-200 min-h-[42px] cursor-pointer ${
                  sidebarCollapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3.5 py-2.5 text-left'
                } ${
                  isActive 
                    ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600' 
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400 dark:text-slate-400'}`} />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Footer info & Logout */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 shrink-0">
          {!sidebarCollapsed && (
            <div className="px-2 mb-3">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Log in as</p>
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">{auth.currentUser?.email || 'Admin'}</p>
            </div>
          )}
          
          <div className={`flex items-center gap-2 ${sidebarCollapsed ? 'flex-col' : 'justify-between'}`}>
            <button
              id="theme-toggle-desktop"
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl transition-colors shrink-0 cursor-pointer"
              title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {darkMode ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            </button>
            
            <button
              id="logout-btn-desktop"
              type="button"
              onClick={handleLogout}
              title="Logout"
              className={`flex items-center justify-center gap-2 border border-red-200 dark:border-red-900/30 hover:bg-red-50 dark:hover:bg-red-950/20 text-red-600 dark:text-red-400 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                sidebarCollapsed ? 'p-2 w-full' : 'flex-1 px-3 py-2'
              }`}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && <span>Logout</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Header and Mobile Nav */}
      <div className="flex-1 flex flex-col min-w-0">
        
        {/* Top Header/Bar */}
        <header id="app-top-header" className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 sm:py-3.5 px-3 sm:px-4 md:px-6 sticky top-0 z-40 shadow-xs shrink-0 transition-colors duration-300">
          <div className="flex items-center justify-between gap-2 sm:gap-4 min-w-0">
            
            {/* Mobile Header elements */}
            <div className="flex items-center gap-2 sm:gap-3 md:hidden min-w-0">
              <button
                id="mobile-hamburger-btn"
                type="button"
                aria-label="Open Navigation Menu"
                onClick={() => setMobileMenuOpen(true)}
                className="min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer shrink-0"
              >
                <Menu className="h-5.5 w-5.5" />
              </button>
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex shrink-0">
                  <div className="p-1 bg-amber-500 text-white rounded-md">
                    <Camera className="h-3.5 w-3.5" />
                  </div>
                  <div className="p-1 bg-indigo-600 text-white rounded-md -ml-0.5">
                    <Printer className="h-3.5 w-3.5" />
                  </div>
                </div>
                <div className="min-w-0">
                  <h1 className="font-extrabold text-xs tracking-tight text-slate-800 dark:text-white uppercase leading-none truncate">Shiv Studio</h1>
                  <span className="text-[9px] font-bold text-indigo-600 dark:text-amber-400 tracking-wider uppercase leading-none block truncate mt-0.5">&amp; Printers</span>
                </div>
              </div>
            </div>

            {/* Business Quick Details Header */}
            <div className="hidden md:flex items-center gap-4 lg:gap-6 text-xs text-slate-500 dark:text-slate-400 font-medium min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <MapPin className="h-4 w-4 text-amber-500 shrink-0" />
                <span className="truncate max-w-xs lg:max-w-md">{settings.address}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Phone className="h-4 w-4 text-indigo-500" />
                <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">{settings.mobile}</span>
              </div>
            </div>

            {/* Quick Actions Right Side */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="hidden sm:flex bg-amber-50 dark:bg-amber-950/30 border border-amber-200/50 dark:border-amber-900/30 px-2.5 sm:px-3 py-1 rounded-full text-[10px] md:text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider items-center gap-1.5 shrink-0">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span className="whitespace-nowrap">Fatehpur Control Room</span>
              </div>
              
              {/* Mobile theme toggle */}
              <button
                id="theme-toggle-mobile"
                type="button"
                aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                onClick={() => setDarkMode(!darkMode)}
                className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Sidebar overlay */}
        {mobileMenuOpen && (
          <div
            id="mobile-sidebar-drawer"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-50 flex md:hidden bg-slate-900/60 backdrop-blur-xs transition-opacity"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-[min(18.5rem,85vw)] bg-white dark:bg-slate-900 h-full flex flex-col p-4 sm:p-5 shadow-2xl relative overflow-y-auto overscroll-contain"
            >
              <button
                id="close-mobile-drawer-btn"
                type="button"
                aria-label="Close Navigation Menu"
                onClick={() => setMobileMenuOpen(false)}
                className="absolute top-3 right-3 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                <X className="h-5.5 w-5.5" />
              </button>

              <div className="flex items-center gap-3 mb-5 mt-1 pb-4 border-b border-slate-100 dark:border-slate-800 shrink-0 pr-10">
                <div className="flex shrink-0">
                  <div className="p-1.5 bg-amber-500 text-white rounded-lg">
                    <Camera className="h-4 w-4" />
                  </div>
                  <div className="p-1.5 bg-indigo-600 text-white rounded-lg -ml-1">
                    <Printer className="h-4 w-4" />
                  </div>
                </div>
                <div className="min-w-0">
                  <h2 className="font-extrabold text-sm tracking-tight text-slate-800 dark:text-white uppercase truncate">Shiv Studio</h2>
                  <span className="text-[10px] font-bold text-indigo-600 dark:text-amber-400 tracking-widest uppercase block truncate">&amp; Printers</span>
                </div>
              </div>

              <nav className="flex-1 space-y-1 overflow-y-auto pr-0.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      id={`mobile-nav-${item.id}`}
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold transition-all text-left cursor-pointer ${
                        isActive 
                          ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600' 
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="pt-4 mt-3 border-t border-slate-100 dark:border-slate-800 shrink-0">
                <div className="px-2 mb-3">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Log in as</p>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">{auth.currentUser?.email || 'Admin'}</p>
                </div>
                <button
                  id="mobile-logout-btn"
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 border border-red-200 dark:border-red-900/30 hover:bg-red-50 dark:hover:bg-red-950/20 text-red-600 dark:text-red-400 text-xs font-bold rounded-xl cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Content Area */}
        <main id="app-main-content-scroll" className="flex-1 min-w-0 overflow-x-hidden overflow-y-auto p-3 sm:p-4 md:p-6 bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
          <div className="max-w-7xl mx-auto w-full min-w-0 space-y-4 sm:space-y-6">
            {children}
          </div>
        </main>

        {/* Bottom Footer Details */}
        <footer className="py-3.5 sm:py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 text-center md:text-left text-[11px] sm:text-xs text-slate-400 dark:text-slate-500 flex flex-col md:flex-row justify-between items-center px-4 sm:px-6 gap-1.5 sm:gap-2">
          <p>© 2026 Shiv Studio &amp; Printers. Fatehpur, Uttar Pradesh.</p>
          <p className="font-medium text-slate-500 dark:text-slate-400">
            Khaga, Over Bridge Ke Niche, Fatehpur | Call: {settings.mobile}
          </p>
        </footer>
      </div>

    </div>
  );
}
