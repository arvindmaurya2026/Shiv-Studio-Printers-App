import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  Plus,
  Search,
  Filter,
  Eye,
  Edit2,
  Printer,
  Clock,
  CheckCircle2,
  Truck,
  IndianRupee,
  PackageCheck,
  Sparkles,
  FileCheck2,
  X,
  RotateCcw,
  AlertTriangle,
  Users,
  CalendarDays,
  FolderKanban
} from 'lucide-react';
import {
  BusinessSettings,
  CrewAssignment,
  ExternalStudio,
  OperatorReplacementLog,
  StaffDesignation,
  StaffMember,
  TransferOrder,
  TransferOrderEvent,
  TransferOrderPayment,
  TransferOrderStatus,
  TransferOrderStatusHistory,
  TransferPaymentStatus,
  TransferServiceItem,
  TransferWorkRequirement
} from '../types';
import { getAssignmentOrderDocId } from '../dbService';
import TransferOrderForm from './TransferOrderForm';
import TransferOrderDetails, {
  getPaymentBadgeClass,
  getStatusBadgeClass
} from './TransferOrderDetails';
import TransferOrderReceiptView from './TransferOrderReceiptView';
import TransferOrderScheduleView from './transfer/TransferOrderScheduleView';
import TransferCategoryManager from './transfer/TransferCategoryManager';
import StudioDirectory from './StudioDirectory';
import OperatorDirectory from './operators/OperatorDirectory';

interface StudioTransferOrdersPageProps {
  externalStudios: ExternalStudio[];
  transferOrders: TransferOrder[];
  transferOrderPayments: TransferOrderPayment[];
  transferOrderStatusHistory: TransferOrderStatusHistory[];
  settings: BusinessSettings;
  designations?: StaffDesignation[];
  staffMembers?: StaffMember[];
  crewAssignments?: CrewAssignment[];
  operatorReplacementLogs?: OperatorReplacementLog[];
  adminEmail?: string;
  transferServiceCatalog?: TransferServiceItem[];
  transferOrderEvents?: TransferOrderEvent[];
  transferWorkRequirements?: TransferWorkRequirement[];
  initialSelectedOrderId?: string | null;
  onClearInitialOrder?: () => void;
  onRefresh: () => Promise<void> | void;
}

type DatePreset = 'all' | 'today' | 'week' | 'month' | 'custom';
type ActiveSubTab = 'studios' | 'orders' | 'operators' | 'schedule' | 'categories';

const WORK_CATEGORIES = [
  'Album Designing',
  'Album Printing',
  'Photo Printing',
  'Photo Frame',
  'LED Frame',
  'Video Editing',
  'Wedding Card Printing',
  'Mug & Sublimation'
];

const ORDER_STATUSES: TransferOrderStatus[] = [
  'New',
  'Accepted',
  'In Progress',
  'On Hold',
  'Ready',
  'Delivered',
  'Cancelled'
];

const PAYMENT_STATUSES: TransferPaymentStatus[] = ['Unpaid', 'Partially Paid', 'Paid'];

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function StudioTransferOrdersPage({
  externalStudios,
  transferOrders,
  transferOrderPayments,
  transferOrderStatusHistory,
  settings,
  designations = [],
  staffMembers = [],
  crewAssignments = [],
  operatorReplacementLogs = [],
  adminEmail = 'Admin',
  transferServiceCatalog = [],
  transferOrderEvents = [],
  transferWorkRequirements = [],
  initialSelectedOrderId,
  onClearInitialOrder,
  onRefresh
}: StudioTransferOrdersPageProps) {
  const [subTab, setSubTab] = useState<ActiveSubTab>('orders');
  const [showForm, setShowForm] = useState(false);
  const [editingOrder, setEditingOrder] = useState<TransferOrder | null>(null);
  const [preselectedStudioId, setPreselectedStudioId] = useState<string | undefined>(undefined);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [pendingStudioProfileId, setPendingStudioProfileId] = useState<string | null>(null);
  const [openStudioCreateNonce, setOpenStudioCreateNonce] = useState(0);
  const [quickReceiptOrder, setQuickReceiptOrder] = useState<TransferOrder | null>(null);
  const [recentPaymentToast, setRecentPaymentToast] = useState<{
    order: TransferOrder;
    payment: TransferOrderPayment;
  } | null>(null);

  useEffect(() => {
    if (initialSelectedOrderId) {
      setSubTab('orders');
      setShowForm(false);
      setEditingOrder(null);
      setSelectedOrderId(initialSelectedOrderId);
      onClearInitialOrder?.();
    }
  }, [initialSelectedOrderId, onClearInitialOrder]);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [studioFilter, setStudioFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');

  const selectedOrder = useMemo(
    () => (selectedOrderId ? transferOrders.find((o) => o.id === selectedOrderId) || null : null),
    [selectedOrderId, transferOrders]
  );

  const crewCountByOrder = useMemo(() => {
    const map = new Map<string, number>();
    crewAssignments.forEach(a => {
      const ordId = getAssignmentOrderDocId(a);
      if (ordId && a.status !== 'Cancelled') {
        map.set(ordId, (map.get(ordId) || 0) + 1);
      }
    });
    return map;
  }, [crewAssignments]);

  const eventsCountByOrder = useMemo(() => {
    const map = new Map<string, number>();
    transferOrderEvents.forEach(ev => {
      map.set(ev.transferOrderDocId, (map.get(ev.transferOrderDocId) || 0) + 1);
    });
    return map;
  }, [transferOrderEvents]);

  const reqsByOrder = useMemo(() => {
    const map = new Map<string, TransferWorkRequirement[]>();
    transferWorkRequirements.forEach(req => {
      const list = map.get(req.transferOrderDocId) || [];
      list.push(req);
      map.set(req.transferOrderDocId, list);
    });
    return map;
  }, [transferWorkRequirements]);

  const reqCountByOrder = useMemo(() => {
    const map = new Map<string, number>();
    reqsByOrder.forEach((list, orderId) => {
      map.set(orderId, list.length);
    });
    return map;
  }, [reqsByOrder]);

  const uniqueStudioNames = useMemo(() => {
    const names = new Set<string>();
    externalStudios.forEach((s) => {
      if (s.studioName) names.add(s.studioName);
    });
    transferOrders.forEach((o) => {
      if (o.studioName) names.add(o.studioName);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [externalStudios, transferOrders]);

  const uniqueCategories = useMemo(() => {
    const cats = new Set<string>(WORK_CATEGORIES);
    transferServiceCatalog.forEach((item) => {
      if (item.isActive && item.categoryName) cats.add(item.categoryName);
    });
    transferOrders.forEach((o) => {
      if (o.workCategory) cats.add(o.workCategory);
    });
    transferWorkRequirements.forEach((r) => {
      if (r.workCategory) cats.add(r.workCategory);
    });
    return Array.from(cats);
  }, [transferServiceCatalog, transferOrders, transferWorkRequirements]);

  const dateFilteredOrders = useMemo(() => {
    if (datePreset === 'all') return transferOrders;

    const now = new Date();
    const todayStr = toLocalIsoDate(now);

    if (datePreset === 'today') {
      return transferOrders.filter((o) => o.orderDate === todayStr);
    }
    if (datePreset === 'week') {
      const start = new Date(now);
      const day = start.getDay();
      const diff = day === 0 ? 6 : day - 1;
      start.setDate(start.getDate() - diff);
      const startStr = toLocalIsoDate(start);
      return transferOrders.filter((o) => o.orderDate >= startStr && o.orderDate <= todayStr);
    }
    if (datePreset === 'month') {
      const monthPrefix = todayStr.slice(0, 7);
      return transferOrders.filter((o) => (o.orderDate || '').startsWith(monthPrefix));
    }
    if (datePreset === 'custom') {
      return transferOrders.filter((o) => {
        if (customFrom && o.orderDate < customFrom) return false;
        if (customTo && o.orderDate > customTo) return false;
        return true;
      });
    }
    return transferOrders;
  }, [transferOrders, datePreset, customFrom, customTo]);

  // 8 Dashboard KPI Cards
  const summaryStats = useMemo(() => {
    const base = dateFilteredOrders;
    const nonCancelled = base.filter((o) => o.status !== 'Cancelled');

    const totalOrders = base.length;
    const newOrders = base.filter((o) => o.status === 'New').length;
    const acceptedOrders = base.filter((o) => o.status === 'Accepted').length;
    const inProgressOrders = base.filter(
      (o) => o.status === 'In Progress' || o.status === 'On Hold'
    ).length;
    const readyOrders = base.filter((o) => o.status === 'Ready').length;
    const deliveredOrders = base.filter((o) => o.status === 'Delivered').length;

    const pendingPayments = nonCancelled.reduce(
      (sum, o) => sum + (Number(o.remainingAmount) || 0),
      0
    );
    const totalRevenue = nonCancelled.reduce(
      (sum, o) => sum + (Number(o.totalAmount) || 0),
      0
    );
    const totalCollected = nonCancelled.reduce(
      (sum, o) => sum + (Number(o.paidAmount) || 0),
      0
    );

    return {
      totalOrders,
      newOrders,
      acceptedOrders,
      inProgressOrders,
      readyOrders,
      deliveredOrders,
      pendingPayments,
      totalRevenue,
      totalCollected
    };
  }, [dateFilteredOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return dateFilteredOrders.filter((o) => {
      const orderReqs = reqsByOrder.get(o.id) || [];
      if (studioFilter !== 'All' && o.studioName !== studioFilter) return false;
      if (categoryFilter !== 'All') {
        const matchesMainCat = o.workCategory === categoryFilter;
        const matchesReqCat = orderReqs.some((r) => r.workCategory === categoryFilter);
        if (!matchesMainCat && !matchesReqCat) return false;
      }
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (paymentFilter !== 'All' && o.paymentStatus !== paymentFilter) return false;
      if (q) {
        const reqText = orderReqs
          .map((r) => `${r.workCategory} ${r.serviceName} ${r.eventName || ''} ${r.venueLocation || ''}`)
          .join(' ');
        const hay = [
          o.transferOrderId,
          o.studioName,
          o.contactPerson,
          o.mobile,
          o.workTitle,
          o.workCategory,
          o.referenceNumber || '',
          reqText
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    dateFilteredOrders,
    reqsByOrder,
    studioFilter,
    categoryFilter,
    statusFilter,
    paymentFilter,
    searchTerm
  ]);

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    datePreset !== 'all' ||
    studioFilter !== 'All' ||
    categoryFilter !== 'All' ||
    statusFilter !== 'All' ||
    paymentFilter !== 'All';

  const resetFilters = () => {
    setSearchTerm('');
    setDatePreset('all');
    setCustomFrom('');
    setCustomTo('');
    setStudioFilter('All');
    setCategoryFilter('All');
    setStatusFilter('All');
    setPaymentFilter('All');
  };

  const openNewOrderForm = (studioId?: string) => {
    setSubTab('orders');
    setSelectedOrderId(null);
    setEditingOrder(null);
    setPreselectedStudioId(studioId);
    setShowForm(true);
  };

  const openRegisterStudio = () => {
    setShowForm(false);
    setEditingOrder(null);
    setPreselectedStudioId(undefined);
    setSelectedOrderId(null);
    setPendingStudioProfileId(null);
    setSubTab('studios');
    setOpenStudioCreateNonce((n) => n + 1);
  };

  // Render Add / Edit Form
  if (showForm) {
    return (
      <TransferOrderForm
        externalStudios={externalStudios}
        existingOrders={transferOrders}
        editingOrder={editingOrder}
        preselectedStudioId={preselectedStudioId}
        staffMembers={staffMembers}
        designations={designations}
        allCrewAssignments={crewAssignments}
        serviceCatalog={transferServiceCatalog}
        existingEvents={transferOrderEvents}
        existingRequirements={transferWorkRequirements}
        onClose={() => {
          setShowForm(false);
          setEditingOrder(null);
          setPreselectedStudioId(undefined);
        }}
        onStudioCreated={async () => {
          await onRefresh();
        }}
        onSaved={async (result) => {
          await onRefresh();
          setShowForm(false);
          setEditingOrder(null);
          setPreselectedStudioId(undefined);
          if (result.order) {
            setSubTab('orders');
            setSelectedOrderId(result.order.id);
            if (result.initialPayment) {
              setRecentPaymentToast({
                order: result.order,
                payment: result.initialPayment
              });
            }
          }
        }}
      />
    );
  }

  // Render Transfer Order Details Page
  if (selectedOrder) {
    return (
      <div className="space-y-4">
        {recentPaymentToast && recentPaymentToast.order.id === selectedOrder.id && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200 text-xs font-bold">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                Transfer Order {recentPaymentToast.order.transferOrderId} created with advance receipt{' '}
                {recentPaymentToast.payment.receiptNo} (₹
                {recentPaymentToast.payment.amount.toLocaleString('en-IN')}).
              </span>
            </div>
            <button
              type="button"
              onClick={() => setRecentPaymentToast(null)}
              className="p-1 text-emerald-600 hover:text-emerald-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <TransferOrderDetails
          order={selectedOrder}
          studios={externalStudios}
          payments={transferOrderPayments}
          statusHistory={transferOrderStatusHistory}
          settings={settings}
          staffMembers={staffMembers}
          designations={designations}
          crewAssignments={crewAssignments}
          operatorReplacementLogs={operatorReplacementLogs}
          adminEmail={adminEmail}
          events={transferOrderEvents}
          workRequirements={transferWorkRequirements}
          serviceCatalog={transferServiceCatalog}
          onBack={() => {
            setSelectedOrderId(null);
            setRecentPaymentToast(null);
          }}
          onEdit={(ord) => {
            setEditingOrder(ord);
            setShowForm(true);
          }}
          onOpenStudioProfile={(studioId) => {
            setSelectedOrderId(null);
            setRecentPaymentToast(null);
            setSubTab('studios');
            setPendingStudioProfileId(studioId);
          }}
          onRefresh={onRefresh}
          onDeleted={async () => {
            setSelectedOrderId(null);
            await onRefresh();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Module Header & Two Separate Action Buttons */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                <ArrowLeftRight className="h-5 w-5 sm:h-6 sm:w-6" />
              </span>
              <span className="truncate">Studio Transfer Orders</span>
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
              Manage registered partner studios, receive multi-service B2B orders, track crew &amp; collect payments
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex items-center gap-2.5 shrink-0">
            <button
              id="sto-register-studio-btn"
              type="button"
              onClick={openRegisterStudio}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition-colors cursor-pointer min-h-[42px] shrink-0"
            >
              <Building2 className="h-4 w-4" />
              <span>Register Studio</span>
            </button>

            <button
              id="sto-new-transfer-order-btn"
              type="button"
              onClick={() => openNewOrderForm()}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white text-xs font-extrabold shadow-sm transition-colors cursor-pointer min-h-[42px] shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>New Transfer Order</span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex items-center overflow-x-auto bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-1.5 rounded-2xl gap-1 max-w-full shadow-xs">
          <button
            id="sto-tab-studios"
            type="button"
            onClick={() => setSubTab('studios')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer min-h-[40px] ${
              subTab === 'studios'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Building2 className="h-3.5 w-3.5 shrink-0" />
            <span>Registered Studios ({externalStudios.length})</span>
          </button>

          <button
            id="sto-tab-orders"
            type="button"
            onClick={() => setSubTab('orders')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer min-h-[40px] ${
              subTab === 'orders'
                ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
            <span>Transfer Orders ({transferOrders.length})</span>
          </button>

          <button
            id="sto-tab-operators"
            type="button"
            onClick={() => setSubTab('operators')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer min-h-[40px] ${
              subTab === 'operators'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>Operators ({staffMembers.length})</span>
          </button>

          <button
            id="sto-tab-schedule"
            type="button"
            onClick={() => setSubTab('schedule')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer min-h-[40px] ${
              subTab === 'schedule'
                ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5 shrink-0" />
            <span>Calendar &amp; Schedule</span>
          </button>

          <button
            id="sto-tab-categories"
            type="button"
            onClick={() => setSubTab('categories')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer min-h-[40px] ${
              subTab === 'categories'
                ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FolderKanban className="h-3.5 w-3.5 shrink-0" />
            <span>Categories &amp; Services</span>
          </button>
        </div>
      </div>

      {subTab === 'studios' ? (
        <StudioDirectory
          embedded
          studios={externalStudios}
          transferOrders={transferOrders}
          transferOrderPayments={transferOrderPayments}
          transferWorkRequirements={transferWorkRequirements}
          initialSelectedStudioId={pendingStudioProfileId}
          onClearInitialStudio={() => setPendingStudioProfileId(null)}
          openCreateNonce={openStudioCreateNonce}
          onRefresh={onRefresh}
          onOpenOrder={(ord) => {
            setSelectedOrderId(ord.id);
            setSubTab('orders');
          }}
          onNewOrderForStudio={(studioId) => openNewOrderForm(studioId)}
        />
      ) : subTab === 'operators' ? (
        <OperatorDirectory
          operators={staffMembers}
          designations={designations}
          assignments={crewAssignments}
          replacementLogs={operatorReplacementLogs}
          onRefresh={onRefresh}
          onOpenTransferOrder={(orderDocId) => {
            setSelectedOrderId(orderDocId);
            setSubTab('orders');
          }}
        />
      ) : subTab === 'schedule' ? (
        <TransferOrderScheduleView
          transferOrders={transferOrders}
          events={transferOrderEvents}
          workRequirements={transferWorkRequirements}
          crewAssignments={crewAssignments}
          staffMembers={staffMembers}
          serviceCatalog={transferServiceCatalog}
          onOpenOrder={(orderDocId) => {
            setSelectedOrderId(orderDocId);
            setSubTab('orders');
          }}
          onRefresh={onRefresh}
        />
      ) : subTab === 'categories' ? (
        <TransferCategoryManager
          catalog={transferServiceCatalog}
          onRefresh={onRefresh}
        />
      ) : (
        <>
          {/* 8 Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-3.5">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
                  Total Transfer Orders
                </p>
                <ArrowLeftRight className="h-4 w-4 text-slate-400 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {summaryStats.totalOrders}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-sky-500 truncate">
                  New Orders
                </p>
                <Sparkles className="h-4 w-4 text-sky-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {summaryStats.newOrders}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-indigo-500 truncate">
                  Accepted Orders
                </p>
                <FileCheck2 className="h-4 w-4 text-indigo-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {summaryStats.acceptedOrders}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-amber-500 truncate">
                  In Progress Orders
                </p>
                <Clock className="h-4 w-4 text-amber-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {summaryStats.inProgressOrders}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-teal-500 truncate">
                  Ready for Delivery
                </p>
                <PackageCheck className="h-4 w-4 text-teal-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {summaryStats.readyOrders}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-emerald-500 truncate">
                  Delivered Orders
                </p>
                <Truck className="h-4 w-4 text-emerald-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {summaryStats.deliveredOrders}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200/70 dark:border-rose-900/40 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-rose-500 truncate">
                  Pending Payments
                </p>
                <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
              </div>
              <p className="text-lg sm:text-2xl font-black text-rose-600 dark:text-rose-400 mt-2 tabular-nums truncate">
                ₹{summaryStats.pendingPayments.toLocaleString('en-IN')}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200/70 dark:border-emerald-900/40 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 truncate">
                  Total Revenue
                </p>
                <IndianRupee className="h-4 w-4 text-emerald-500 shrink-0" />
              </div>
              <p className="text-lg sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-2 tabular-nums truncate">
                ₹{summaryStats.totalRevenue.toLocaleString('en-IN')}
              </p>
              <p className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums truncate">
                Collected: ₹{summaryStats.totalCollected.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {/* Search & Filters Panel */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs space-y-3.5">
            {/* Date Preset Bar & Search */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Dates' },
                    { id: 'today', label: 'Today' },
                    { id: 'week', label: 'This Week' },
                    { id: 'month', label: 'This Month' },
                    { id: 'custom', label: 'Custom Date Range' }
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setDatePreset(preset.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer min-h-[34px] ${
                      datePreset === preset.id
                        ? 'bg-slate-900 text-white dark:bg-indigo-600'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-80">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search ID, studio, title, mobile..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[40px]"
                />
              </div>
            </div>

            {datePreset === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-3 pt-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-slate-500 shrink-0">From:</span>
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-white"
                  />
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-slate-500 shrink-0">To:</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-white"
                  />
                </div>
              </div>
            )}

            {/* Dropdown Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                  Studio Name
                </label>
                <select
                  value={studioFilter}
                  onChange={(e) => setStudioFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white min-h-[40px]"
                >
                  <option value="All">All Studios</option>
                  {uniqueStudioNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                  Work Category
                </label>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white min-h-[40px]"
                >
                  <option value="All">All Categories</option>
                  {uniqueCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                  Order Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white min-h-[40px]"
                >
                  <option value="All">All Order Statuses</option>
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                  Payment Status
                </label>
                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white min-h-[40px]"
                >
                  <option value="All">All Payment Statuses</option>
                  {PAYMENT_STATUSES.map((ps) => (
                    <option key={ps} value={ps}>
                      {ps}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer min-h-[40px]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset Filters</span>
                  </button>
                ) : (
                  <div className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-slate-400 text-xs font-semibold min-h-[40px]">
                    <Filter className="h-3.5 w-3.5" />
                    <span>{filteredOrders.length} Orders Shown</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Transfer Orders Table / Mobile Cards */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 shadow-xs overflow-hidden">
            {filteredOrders.length === 0 ? (
              <div className="p-8 sm:p-10 text-center space-y-3">
                <ArrowLeftRight className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  {transferOrders.length === 0
                    ? 'No studio transfer orders recorded yet.'
                    : 'No transfer orders match the selected filters.'}
                </p>
                {transferOrders.length === 0 && (
                  <button
                    type="button"
                    onClick={() => openNewOrderForm()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer min-h-[42px]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Receive First Transfer Order</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Mobile Transfer Order Cards */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredOrders.map((ord) => (
                    <div
                      key={ord.id}
                      onClick={() => setSelectedOrderId(ord.id)}
                      className="p-4 space-y-3 hover:bg-amber-50/40 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-black text-sm text-slate-900 dark:text-white">
                              {ord.transferOrderId}
                            </span>
                            {ord.isDraft && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                                DRAFT
                              </span>
                            )}
                            {ord.priority === 'Urgent' && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-600 text-white">
                                URGENT
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                            {ord.studioName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {ord.workTitle} • {ord.workCategory}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${getStatusBadgeClass(
                              ord.status
                            )}`}
                          >
                            {ord.status}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${getPaymentBadgeClass(
                              ord.paymentStatus
                            )}`}
                          >
                            {ord.paymentStatus}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                          Order: {ord.orderDate}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                          Due: {ord.deliveryDate || '—'}
                        </span>
                        {(reqCountByOrder.get(ord.id) || 0) > 0 && (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold">
                            {reqCountByOrder.get(ord.id)} Services
                            {(eventsCountByOrder.get(ord.id) || 0) > 0
                              ? ` • ${eventsCountByOrder.get(ord.id)} Events`
                              : ''}
                          </span>
                        )}
                        {(crewCountByOrder.get(ord.id) || 0) > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-bold">
                            <Users className="h-2.5 w-2.5" />
                            {crewCountByOrder.get(ord.id)} Crew
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 dark:bg-slate-800/50 rounded-xl p-2.5">
                        <div className="min-w-0">
                          <span className="block text-[9px] font-bold uppercase text-slate-400">Total</span>
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                            ₹{ord.totalAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[9px] font-bold uppercase text-slate-400">Paid</span>
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            ₹{ord.paidAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[9px] font-bold uppercase text-slate-400">Balance</span>
                          <span className="text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                            ₹{ord.remainingAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-2 pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedOrderId(ord.id)}
                          className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold cursor-pointer min-h-[38px]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOrder(ord);
                            setShowForm(true);
                          }}
                          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer min-h-[38px]"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuickReceiptOrder(ord)}
                          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer min-h-[38px]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>Receipt</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop & Tablet Transfer Orders Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-3.5 px-4">Transfer Order ID</th>
                        <th className="py-3.5 px-4">Studio Name</th>
                        <th className="py-3.5 px-4">Work Category</th>
                        <th className="py-3.5 px-4">Order Date</th>
                        <th className="py-3.5 px-4">Delivery Date</th>
                        <th className="py-3.5 px-4 text-right">Total Amount</th>
                        <th className="py-3.5 px-4 text-right">Paid Amount</th>
                        <th className="py-3.5 px-4 text-right">Remaining</th>
                        <th className="py-3.5 px-4">Order Status</th>
                        <th className="py-3.5 px-4">Payment Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {filteredOrders.map((ord) => (
                        <tr
                          key={ord.id}
                          onClick={() => setSelectedOrderId(ord.id)}
                          className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-black text-slate-900 dark:text-white">
                                {ord.transferOrderId}
                              </span>
                              {ord.isDraft && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                                  DRAFT
                                </span>
                              )}
                              {ord.priority === 'Urgent' && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-600 text-white">
                                  URGENT
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                              {ord.workTitle}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {(reqCountByOrder.get(ord.id) || 0) > 0 && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                                  {reqCountByOrder.get(ord.id)} Services
                                  {(eventsCountByOrder.get(ord.id) || 0) > 0
                                    ? ` • ${eventsCountByOrder.get(ord.id)} Events`
                                    : ''}
                                </span>
                              )}
                              {(crewCountByOrder.get(ord.id) || 0) > 0 && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                                  <Users className="h-2.5 w-2.5" />
                                  {crewCountByOrder.get(ord.id)} Crew
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-800 dark:text-slate-200">{ord.studioName}</p>
                            {(ord.contactPerson || ord.mobile) && (
                              <p className="text-[11px] text-slate-400">
                                {[ord.contactPerson, ord.mobile].filter(Boolean).join(' • ')}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-700 dark:text-slate-300">
                            {ord.workCategory}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                            {ord.orderDate}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                            {ord.deliveryDate}
                          </td>
                          <td className="py-3.5 px-4 text-right font-extrabold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                            ₹{ord.totalAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap tabular-nums">
                            ₹{ord.paidAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap tabular-nums">
                            ₹{ord.remainingAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border ${getStatusBadgeClass(
                                ord.status
                              )}`}
                            >
                              {ord.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border ${getPaymentBadgeClass(
                                ord.paymentStatus
                              )}`}
                            >
                              {ord.paymentStatus}
                            </span>
                          </td>
                          <td
                            className="py-3.5 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setSelectedOrderId(ord.id)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                                title="View Order Details"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOrder(ord);
                                  setShowForm(true);
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                                title="Edit Order"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setQuickReceiptOrder(ord)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                                title="Print / Download Order Receipt"
                              >
                                <Printer className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Quick Order Receipt Modal */}
      {quickReceiptOrder && (
        <TransferOrderReceiptView
          mode="order"
          order={quickReceiptOrder}
          payments={transferOrderPayments.filter(
            (p) => p.transferOrderDocId === quickReceiptOrder.id
          )}
          events={transferOrderEvents.filter(
            (e) => e.transferOrderDocId === quickReceiptOrder.id
          )}
          workRequirements={transferWorkRequirements.filter(
            (r) => r.transferOrderDocId === quickReceiptOrder.id
          )}
          settings={settings}
          onClose={() => setQuickReceiptOrder(null)}
        />
      )}
    </div>
  );
}
