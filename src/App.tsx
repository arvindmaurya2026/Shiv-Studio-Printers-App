import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth } from './firebase';
import {
  Customer,
  Order,
  Expense,
  BusinessSettings,
  Invoice,
  StudioPackage,
  Quotation,
  PaymentRecord,
  QuickSale,
  ExternalStudio,
  TransferOrder,
  TransferOrderPayment,
  TransferOrderStatusHistory,
  StaffDesignation,
  StaffMember,
  CrewAssignment,
  OperatorReplacementLog,
  StaffPayment,
  StaffUserLink,
  TransferServiceItem,
  TransferOrderEvent,
  TransferWorkRequirement
} from './types';
import { 
  getCustomers, 
  getOrders, 
  getExpenses, 
  getBusinessSettings, 
  getInvoices,
  getPackages,
  getQuotations,
  getPayments,
  getQuickSales,
  getExternalStudios,
  getTransferOrders,
  getTransferOrderPayments,
  getTransferOrderStatusHistory,
  getTransferServiceCatalog,
  getTransferOrderEvents,
  getTransferWorkRequirements,
  getStaffDesignations,
  getStaffMembers,
  getCrewAssignments,
  getOperatorReplacementLogs,
  getMyStaffProfile,
  getMyCrewAssignments,
  getMyStaffPayments,
  resolveUserSessionRole,
  checkAndSeedDatabase,
  DEFAULT_SETTINGS
} from './dbService';

// Import Components
import Login from './components/Login';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import CustomerList from './components/CustomerList';
import OrderList from './components/OrderList';
import OrderForm from './components/OrderForm';
import InvoiceList from './components/InvoiceList';
import ExpenseTracker from './components/ExpenseTracker';
import Reports from './components/Reports';
import SettingsPage from './components/SettingsPage';
import InvoicePrint from './components/InvoicePrint';
import PackageManager from './components/PackageManager';
import QuotationList from './components/QuotationList';
import PaymentCollection from './components/PaymentCollection';
import QuickSalePage from './components/QuickSalePage';
import StudioTransferOrdersPage from './components/StudioTransferOrdersPage';
import StaffPortalView from './components/crew/StaffPortalView';

import { Camera, Printer, Loader2, ShoppingCart, Wallet, ShieldAlert, LogOut } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loading, setLoading] = useState(true);

  // Database States
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [packages, setPackages] = useState<StudioPackage[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [quickSales, setQuickSales] = useState<QuickSale[]>([]);
  const [externalStudios, setExternalStudios] = useState<ExternalStudio[]>([]);
  const [transferOrders, setTransferOrders] = useState<TransferOrder[]>([]);
  const [transferOrderPayments, setTransferOrderPayments] = useState<TransferOrderPayment[]>([]);
  const [transferOrderStatusHistory, setTransferOrderStatusHistory] = useState<TransferOrderStatusHistory[]>([]);
  const [transferServiceCatalog, setTransferServiceCatalog] = useState<TransferServiceItem[]>([]);
  const [transferOrderEvents, setTransferOrderEvents] = useState<TransferOrderEvent[]>([]);
  const [transferWorkRequirements, setTransferWorkRequirements] = useState<TransferWorkRequirement[]>([]);
  const [staffDesignations, setStaffDesignations] = useState<StaffDesignation[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [crewAssignments, setCrewAssignments] = useState<CrewAssignment[]>([]);
  const [operatorReplacementLogs, setOperatorReplacementLogs] = useState<OperatorReplacementLog[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_SETTINGS);

  // RBAC & Staff Portal States
  const [sessionRole, setSessionRole] = useState<'admin' | 'staff' | 'unauthorized' | null>(null);
  const [sessionErrorReason, setSessionErrorReason] = useState<string>('');
  const [staffLink, setStaffLink] = useState<StaffUserLink | null>(null);
  const [myStaffProfile, setMyStaffProfile] = useState<StaffMember | null>(null);
  const [myCrewAssignments, setMyCrewAssignments] = useState<CrewAssignment[]>([]);
  const [myStaffPayments, setMyStaffPayments] = useState<StaffPayment[]>([]);

  // App Navigation States
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('shiv_studio_theme') === 'dark';
  });

  // Form Panel Toggles
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<Order | null>(null);
  const [pendingPackageQuote, setPendingPackageQuote] = useState<{ pkg: StudioPackage; customize: boolean } | null>(null);
  const [ordersSubTab, setOrdersSubTab] = useState<'list' | 'payments'>('list');
  const [pendingPaymentOrder, setPendingPaymentOrder] = useState<Order | null>(null);
  const [pendingTransferOrderId, setPendingTransferOrderId] = useState<string | null>(null);

  // 1. Firebase Authentication Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setSessionRole(null);
        setSessionErrorReason('');
        setStaffLink(null);
        setMyStaffProfile(null);
        setMyCrewAssignments([]);
        setMyStaffPayments([]);
      }
      setAuthChecked(true);
    });
    return unsubscribe;
  }, []);

  // 2. Fetch Data from Firestore once user is authenticated
  const fetchAllData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const roleCheck = await resolveUserSessionRole(user);

      if (roleCheck.role === 'unauthorized') {
        setSessionRole('unauthorized');
        setSessionErrorReason(
          roleCheck.reason || 'Your account does not have permission to access Shiv Studio & Printers.'
        );
        return;
      }

      if (roleCheck.role === 'staff' && roleCheck.staffLink) {
        const link = roleCheck.staffLink;
        setSessionRole('staff');
        setStaffLink(link);

        const [profile, ownAssignments, fetchedSettings, ownPays] = await Promise.all([
          getMyStaffProfile(user.uid),
          getMyCrewAssignments(link.staffId),
          getBusinessSettings(),
          link.canViewOwnPayments ? getMyStaffPayments(link.staffId) : Promise.resolve([])
        ]);

        setMyStaffProfile(profile);
        setMyCrewAssignments(ownAssignments);
        setSettings(fetchedSettings);
        setMyStaffPayments(ownPays);
        return;
      }

      // Admin Session
      setSessionRole('admin');
      await checkAndSeedDatabase();

      const [
        fetchedCustomers,
        fetchedOrders,
        fetchedExpenses,
        fetchedSettings,
        fetchedInvoices,
        fetchedPackages,
        fetchedQuotations,
        fetchedPayments,
        fetchedQuickSales,
        fetchedExternalStudios,
        fetchedTransferOrders,
        fetchedTransferOrderPayments,
        fetchedTransferOrderStatusHistory,
        fetchedTransferServiceCatalog,
        fetchedTransferOrderEvents,
        fetchedTransferWorkRequirements,
        fetchedDesignations,
        fetchedStaffMembers,
        fetchedCrewAssignments,
        fetchedReplacementLogs
      ] = await Promise.all([
        getCustomers(),
        getOrders(),
        getExpenses(),
        getBusinessSettings(),
        getInvoices(),
        getPackages(),
        getQuotations(),
        getPayments(),
        getQuickSales(),
        getExternalStudios(),
        getTransferOrders(),
        getTransferOrderPayments(),
        getTransferOrderStatusHistory(),
        getTransferServiceCatalog(),
        getTransferOrderEvents(),
        getTransferWorkRequirements(),
        getStaffDesignations(),
        getStaffMembers(),
        getCrewAssignments(),
        getOperatorReplacementLogs()
      ]);

      setCustomers(fetchedCustomers);
      setOrders(fetchedOrders);
      setExpenses(fetchedExpenses);
      setSettings(fetchedSettings);
      setInvoices(fetchedInvoices);
      setPackages(fetchedPackages);
      setQuotations(fetchedQuotations);
      setPayments(fetchedPayments);
      setQuickSales(fetchedQuickSales);
      setExternalStudios(fetchedExternalStudios);
      setTransferOrders(fetchedTransferOrders);
      setTransferOrderPayments(fetchedTransferOrderPayments);
      setTransferOrderStatusHistory(fetchedTransferOrderStatusHistory);
      setTransferServiceCatalog(fetchedTransferServiceCatalog);
      setTransferOrderEvents(fetchedTransferOrderEvents);
      setTransferWorkRequirements(fetchedTransferWorkRequirements);
      setStaffDesignations(fetchedDesignations);
      setStaffMembers(fetchedStaffMembers);
      setCrewAssignments(fetchedCrewAssignments);
      setOperatorReplacementLogs(fetchedReplacementLogs);
    } catch (e: any) {
      console.error('Error fetching data: ', e);
      if (e?.message && sessionRole === null) {
        setSessionErrorReason(e.message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchAllData();
    }
  }, [user]);

  // 3. Dark Mode Handler
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('shiv_studio_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage quota/privacy errors
    }
  }, [darkMode]);

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-slate-800 dark:text-white font-semibold transition-colors">
        <div className="text-center space-y-4">
          <Loader2 className="h-10 w-10 text-amber-500 animate-spin mx-auto" />
          <p className="text-xs uppercase tracking-widest text-slate-500 dark:text-slate-400">Verifying Credentials...</p>
        </div>
      </div>
    );
  }

  // If not logged in, render Secure Login Component
  if (!user) {
    return <Login onLoginSuccess={() => {}} />;
  }

  // Render Loading spinner during initial data fetch
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center transition-colors">
        <div className="text-center space-y-3 font-semibold">
          <div className="flex justify-center mb-2">
            <div className="p-2 bg-amber-500 text-white rounded-lg animate-bounce">
              <Camera className="h-6 w-6" />
            </div>
            <div className="p-2 bg-indigo-600 text-white rounded-lg -ml-1.5 animate-bounce [animation-delay:0.2s]">
              <Printer className="h-6 w-6" />
            </div>
          </div>
          <h2 className="text-sm font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">Shiv Studio &amp; Printers</h2>
          <p className="text-[10px] text-slate-400 uppercase tracking-widest flex items-center justify-center gap-1">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
            <span>Syncing Cloud Storage...</span>
          </p>
        </div>
      </div>
    );
  }

  if (sessionRole === 'unauthorized') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 transition-colors">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-rose-500/15 text-rose-500 dark:text-rose-400 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white">Access Restricted</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {sessionErrorReason ||
              'This account is not authorized for Shiv Studio & Printers. Please contact Studio Admin.'}
          </p>
          <p className="text-[11px] text-slate-500 font-mono">{user.email}</p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  if (sessionRole === 'staff') {
    return (
      <StaffPortalView
        staffProfile={myStaffProfile}
        staffNameFallback={staffLink?.staffName || user.displayName || user.email || 'Crew Member'}
        assignments={myCrewAssignments}
        ownPayments={myStaffPayments}
        canViewOwnPayments={Boolean(staffLink?.canViewOwnPayments)}
        settings={settings}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        onRefresh={fetchAllData}
      />
    );
  }

  return (
    <Layout 
      activeTab={activeTab} 
      setActiveTab={(tab) => {
        setActiveTab(tab);
        setShowOrderForm(false);
        setEditingOrder(null);
        setViewingInvoice(null);
        setOrdersSubTab('list');
        setPendingPaymentOrder(null);
      }} 
      darkMode={darkMode} 
      setDarkMode={setDarkMode}
      settings={settings}
    >
      
      {/* Dynamic Tabs Renderer */}
      
      {/* 1. DASHBOARD VIEW */}
      {activeTab === 'dashboard' && (
        <Dashboard 
          customers={customers}
          orders={orders}
          expenses={expenses}
          invoices={invoices}
          quickSales={quickSales}
          setActiveTab={setActiveTab}
          onQuickSale={() => {
            setActiveTab('quicksale');
          }}
          onNewOrder={() => {
            setActiveTab('orders');
            setShowOrderForm(true);
            setEditingOrder(null);
          }}
          onNewCustomer={() => {
            setActiveTab('customers');
          }}
          onNewExpense={() => {
            setActiveTab('expenses');
          }}
        />
      )}

      {/* QUICK SALE VIEW */}
      {activeTab === 'quicksale' && (
        <QuickSalePage
          quickSales={quickSales}
          packages={packages}
          onRefresh={fetchAllData}
        />
      )}

      {/* 2. CUSTOMERS VIEW */}
      {activeTab === 'customers' && (
        <CustomerList 
          customers={customers}
          orders={orders}
          onRefresh={fetchAllData}
          onSelectOrder={(order) => {
            setViewingInvoice(order);
          }}
          setActiveTab={setActiveTab}
        />
      )}

      {/* 3. ORDERS VIEW */}
      {activeTab === 'orders' && (
        <div className="space-y-6">
          
          {/* Booking Order Modal/Form Overlay */}
          {showOrderForm && (
            <OrderForm 
              customers={customers}
              packages={packages}
              editingOrder={editingOrder}
              onClose={() => {
                setShowOrderForm(false);
                setEditingOrder(null);
              }}
              onRefresh={fetchAllData}
              onAddCustomerRedirect={() => {
                setActiveTab('customers');
              }}
            />
          )}

          {/* Printable Invoice Overlay */}
          {viewingInvoice && (
            <InvoicePrint 
              order={viewingInvoice}
              settings={settings}
              customers={customers}
              onClose={() => setViewingInvoice(null)}
            />
          )}

          {/* Sub-navigation inside Orders & Booking */}
          {!showOrderForm && !viewingInvoice && (
            <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-1.5 rounded-2xl w-full sm:w-fit max-w-full">
              <button
                id="orders-subtab-list"
                type="button"
                onClick={() => {
                  setOrdersSubTab('list');
                  setPendingPaymentOrder(null);
                }}
                className={`flex-1 sm:flex-initial min-h-[40px] flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                  ordersSubTab === 'list'
                    ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <ShoppingCart className="h-4 w-4 shrink-0" />
                <span>Orders &amp; Bookings</span>
              </button>
              <button
                id="orders-subtab-payments"
                type="button"
                onClick={() => setOrdersSubTab('payments')}
                className={`flex-1 sm:flex-initial min-h-[40px] flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                  ordersSubTab === 'payments'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Wallet className="h-4 w-4 shrink-0" />
                <span>Payment Collect</span>
              </button>
            </div>
          )}

          {/* Display general list when form is closed */}
          {!showOrderForm && !viewingInvoice && ordersSubTab === 'list' && (
            <OrderList 
              orders={orders}
              staffMembers={staffMembers}
              designations={staffDesignations}
              crewAssignments={crewAssignments}
              operatorReplacementLogs={operatorReplacementLogs}
              adminEmail={user?.email || 'Admin'}
              onNewOrder={() => {
                setEditingOrder(null);
                setShowOrderForm(true);
              }}
              onEditOrder={(order) => {
                setEditingOrder(order);
                setShowOrderForm(true);
              }}
              onSelectInvoice={(order) => {
                setViewingInvoice(order);
              }}
              onCollectPayment={(order) => {
                setPendingPaymentOrder(order);
                setOrdersSubTab('payments');
              }}
              onRefresh={fetchAllData}
            />
          )}

          {/* Payment Collect embedded inside Orders & Booking */}
          {!showOrderForm && !viewingInvoice && ordersSubTab === 'payments' && (
            <PaymentCollection
              payments={payments}
              customers={customers}
              invoices={invoices}
              orders={orders}
              settings={settings}
              onRefresh={fetchAllData}
              initialOrderSelection={pendingPaymentOrder}
              onClearInitialOrder={() => setPendingPaymentOrder(null)}
            />
          )}

        </div>
      )}

      {/* 3B. STUDIO TRANSFER ORDERS VIEW */}
      {activeTab === 'transferOrders' && (
        <StudioTransferOrdersPage
          externalStudios={externalStudios}
          transferOrders={transferOrders}
          transferOrderPayments={transferOrderPayments}
          transferOrderStatusHistory={transferOrderStatusHistory}
          settings={settings}
          designations={staffDesignations}
          staffMembers={staffMembers}
          crewAssignments={crewAssignments}
          operatorReplacementLogs={operatorReplacementLogs}
          adminEmail={user?.email || 'Admin'}
          transferServiceCatalog={transferServiceCatalog}
          transferOrderEvents={transferOrderEvents}
          transferWorkRequirements={transferWorkRequirements}
          initialSelectedOrderId={pendingTransferOrderId}
          onClearInitialOrder={() => setPendingTransferOrderId(null)}
          onRefresh={fetchAllData}
        />
      )}

      {/* 4. INVOICES VIEW */}
      {activeTab === 'invoices' && (
        <InvoiceList 
          invoices={invoices}
          customers={customers}
          orders={orders}
          settings={settings}
          onRefresh={fetchAllData}
        />
      )}

      {/* NEW: PACKAGES VIEW */}
      {activeTab === 'packages' && (
        <PackageManager
          packages={packages}
          settings={settings}
          onRefresh={fetchAllData}
          onUseInQuotation={(pkg, customize) => {
            setPendingPackageQuote({ pkg, customize });
            setActiveTab('quotations');
          }}
        />
      )}

      {/* NEW: QUOTATIONS VIEW */}
      {activeTab === 'quotations' && (
        <QuotationList
          quotations={quotations}
          customers={customers}
          packages={packages}
          orders={orders}
          payments={payments}
          expenses={expenses}
          settings={settings}
          onRefresh={fetchAllData}
          initialPackageSelection={pendingPackageQuote}
          onClearInitialPackage={() => setPendingPackageQuote(null)}
          onNavigateTab={(tab) => setActiveTab(tab)}
        />
      )}

      {/* 5. EXPENSE TRACKER VIEW */}
      {activeTab === 'expenses' && (
        <ExpenseTracker 
          expenses={expenses}
          onRefresh={fetchAllData}
        />
      )}

      {/* 5. AUDITING REPORTS VIEW */}
      {activeTab === 'reports' && (
        <Reports 
          orders={orders}
          expenses={expenses}
          customers={customers}
          quickSales={quickSales}
          payments={payments}
          transferOrders={transferOrders}
          transferOrderPayments={transferOrderPayments}
        />
      )}

      {/* 6. BUSINESS SETTINGS VIEW */}
      {activeTab === 'settings' && (
        <SettingsPage 
          settings={settings}
          onRefresh={fetchAllData}
        />
      )}

    </Layout>
  );
}
