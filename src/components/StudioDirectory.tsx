import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Search,
  Edit2,
  Trash2,
  Phone,
  MapPin,
  User,
  ArrowRight,
  AlertCircle,
  ShoppingBag,
  ArrowLeft,
  CheckCircle2,
  IndianRupee,
  Briefcase,
  FileText,
  Power,
  Mail,
  MessageCircle,
  RotateCcw,
  Save,
  Eye
} from 'lucide-react';
import {
  ExternalStudio,
  ExternalStudioStatus,
  TransferOrder,
  TransferOrderPayment,
  TransferWorkRequirement
} from '../types';
import {
  deleteExternalStudio,
  updateExternalStudio,
  updateExternalStudioStatus
} from '../dbService';
import StudioRegistrationForm from './studio/StudioRegistrationForm';
import { getPaymentBadgeClass, getStatusBadgeClass } from './TransferOrderDetails';
import { getTransferWorkStatusClass } from './transfer/transferUtils';

interface StudioDirectoryProps {
  studios: ExternalStudio[];
  transferOrders: TransferOrder[];
  transferOrderPayments?: TransferOrderPayment[];
  transferWorkRequirements?: TransferWorkRequirement[];
  initialSelectedStudioId?: string | null;
  onClearInitialStudio?: () => void;
  embedded?: boolean;
  openCreateNonce?: number;
  onRefresh: () => Promise<void> | void;
  onOpenOrder: (order: TransferOrder) => void;
  onNewOrderForStudio: (studioId: string) => void;
}

type ProfileTab = 'info' | 'orders' | 'finance' | 'work' | 'notes';
type WorkFilter = 'all' | 'completed' | 'pending' | 'cancelled';

interface StudioComputedStats {
  allOrders: TransferOrder[];
  activeOrders: TransferOrder[];
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  totalBusiness: number;
  totalReceived: number;
  advanceReceived: number;
  outstanding: number;
  payments: TransferOrderPayment[];
  workRows: Array<{
    id: string;
    orderDocId: string;
    transferOrderId: string;
    title: string;
    category: string;
    eventName?: string;
    date: string;
    quantity: number;
    price?: number;
    status: string;
    notes?: string;
  }>;
}

function getEffectiveStudioStatus(studio: ExternalStudio): ExternalStudioStatus {
  return studio.status === 'Inactive' ? 'Inactive' : 'Active';
}

function getEffectiveRegDate(studio: ExternalStudio): string {
  if (studio.registrationDate) return studio.registrationDate;
  if (studio.createdAt) return studio.createdAt.split('T')[0];
  return '';
}

function getCityDisplay(studio: ExternalStudio): string {
  return (studio.city || '').trim() || (studio.district || '').trim() || (studio.address || '').trim() || '—';
}

export default function StudioDirectory({
  studios,
  transferOrders,
  transferOrderPayments = [],
  transferWorkRequirements = [],
  initialSelectedStudioId,
  onClearInitialStudio,
  embedded = false,
  openCreateNonce = 0,
  onRefresh,
  onOpenOrder,
  onNewOrderForStudio
}: StudioDirectoryProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [cityFilter, setCityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | ExternalStudioStatus>('All');
  const [regDateFrom, setRegDateFrom] = useState('');
  const [regDateTo, setRegDateTo] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingStudio, setEditingStudio] = useState<ExternalStudio | null>(null);
  const [selectedStudioId, setSelectedStudioId] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<ProfileTab>('info');
  const [workFilter, setWorkFilter] = useState<WorkFilter>('all');

  const [profileNotesDraft, setProfileNotesDraft] = useState('');
  const [profileRemarksDraft, setProfileRemarksDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [togglingStatusId, setTogglingStatusId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (initialSelectedStudioId) {
      setShowForm(false);
      setEditingStudio(null);
      setSelectedStudioId(initialSelectedStudioId);
      setProfileTab('info');
      onClearInitialStudio?.();
    }
  }, [initialSelectedStudioId, onClearInitialStudio]);

  useEffect(() => {
    if (openCreateNonce > 0) {
      setSelectedStudioId(null);
      setEditingStudio(null);
      setError(null);
      setShowForm(true);
    }
  }, [openCreateNonce]);

  const activeStudio = useMemo(
    () => (selectedStudioId ? studios.find(s => s.id === selectedStudioId) || null : null),
    [selectedStudioId, studios]
  );

  useEffect(() => {
    if (activeStudio) {
      setProfileNotesDraft(activeStudio.notes || '');
      setProfileRemarksDraft(activeStudio.internalRemarks || '');
    }
  }, [activeStudio]);

  const studioStats = useMemo(() => {
    const map = new Map<string, StudioComputedStats>();

    const initStats = (): StudioComputedStats => ({
      allOrders: [],
      activeOrders: [],
      totalOrders: 0,
      completedOrders: 0,
      pendingOrders: 0,
      totalBusiness: 0,
      totalReceived: 0,
      advanceReceived: 0,
      outstanding: 0,
      payments: [],
      workRows: []
    });

    studios.forEach(s => {
      map.set(s.id, initStats());
    });

    const cancelledOrderIds = new Set<string>();
    const ordersWithReqs = new Set<string>();

    transferOrders.forEach(ord => {
      if (ord.status === 'Cancelled') cancelledOrderIds.add(ord.id);
      const bucket = map.get(ord.studioId) || initStats();
      bucket.allOrders.push(ord);
      if (ord.status !== 'Cancelled') {
        bucket.activeOrders.push(ord);
        bucket.totalOrders += 1;
        if (ord.status === 'Delivered') {
          bucket.completedOrders += 1;
        } else {
          bucket.pendingOrders += 1;
        }
        const total = Number(ord.totalAmount) || 0;
        const paid = Number(ord.paidAmount) || 0;
        bucket.totalBusiness += total;
        bucket.outstanding += Math.max(0, Math.round((total - paid) * 100) / 100);
      }
      map.set(ord.studioId, bucket);
    });

    // Group deduplicated payment receipts by studio
    const seenPaymentIds = new Set<string>();
    const paymentOrderDocIds = new Set<string>();
    transferOrderPayments.forEach(pay => {
      if (seenPaymentIds.has(pay.id)) return;
      seenPaymentIds.add(pay.id);
      if (pay.transferOrderDocId) paymentOrderDocIds.add(pay.transferOrderDocId);

      const bucket = map.get(pay.studioId) || initStats();
      bucket.payments.push(pay);
      if (!cancelledOrderIds.has(pay.transferOrderDocId)) {
        const amt = Number(pay.amount) || 0;
        bucket.totalReceived += amt;
        const isAdvance =
          Number(pay.previouslyPaid) === 0 ||
          (pay.notes || '').toLowerCase().includes('advance');
        if (isAdvance) {
          bucket.advanceReceived += amt;
        }
      }
      map.set(pay.studioId, bucket);
    });

    // Safe legacy fallback if any historical non-cancelled order has paidAmount > 0 without payment docs
    map.forEach((bucket) => {
      bucket.activeOrders.forEach(ord => {
        if (!paymentOrderDocIds.has(ord.id) && Number(ord.paidAmount) > 0) {
          bucket.totalReceived += Number(ord.paidAmount) || 0;
        }
      });
      bucket.payments.sort((a, b) => (b.paymentDate || b.createdAt).localeCompare(a.paymentDate || a.createdAt));
      bucket.allOrders.sort((a, b) => (b.orderDate || b.createdAt).localeCompare(a.orderDate || a.createdAt));
    });

    // Work history: combine TransferWorkRequirements + legacy order fallback
    transferWorkRequirements.forEach(req => {
      ordersWithReqs.add(req.transferOrderDocId);
      const bucket = map.get(req.studioId) || initStats();
      const parentCancelled = cancelledOrderIds.has(req.transferOrderDocId);
      bucket.workRows.push({
        id: req.id,
        orderDocId: req.transferOrderDocId,
        transferOrderId: req.transferOrderId,
        title: req.serviceName,
        category: req.workCategory,
        eventName: req.eventName,
        date: req.eventDate || req.deliveryDeadline || req.createdAt.split('T')[0],
        quantity: req.quantity || 1,
        price: req.price,
        status: parentCancelled ? 'Cancelled' : req.status,
        notes: req.workDescription || req.notes
      });
      map.set(req.studioId, bucket);
    });

    map.forEach((bucket) => {
      bucket.allOrders.forEach(ord => {
        if (!ordersWithReqs.has(ord.id)) {
          bucket.workRows.push({
            id: `ord_${ord.id}`,
            orderDocId: ord.id,
            transferOrderId: ord.transferOrderId,
            title: ord.workTitle,
            category: ord.workCategory,
            date: ord.deliveryDate || ord.orderDate,
            quantity: ord.quantity || 1,
            price: ord.totalAmount,
            status:
              ord.status === 'Delivered'
                ? 'Delivered'
                : ord.status === 'Ready'
                ? 'Completed'
                : ord.status === 'Cancelled'
                ? 'Cancelled'
                : ord.status === 'In Progress'
                ? 'In Progress'
                : 'Pending',
            notes: ord.workDescription
          });
        }
      });
      bucket.workRows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    });

    return map;
  }, [studios, transferOrders, transferOrderPayments, transferWorkRequirements]);

  const uniqueCities = useMemo(() => {
    const cities = new Set<string>();
    studios.forEach(s => {
      const c = (s.city || '').trim();
      if (c) cities.add(c);
    });
    return Array.from(cities).sort((a, b) => a.localeCompare(b));
  }, [studios]);

  const summaryTotals = useMemo(() => {
    let activeCount = 0;
    let inactiveCount = 0;
    let totalBusiness = 0;
    let totalReceived = 0;
    let totalOutstanding = 0;

    studios.forEach(s => {
      if (getEffectiveStudioStatus(s) === 'Inactive') inactiveCount += 1;
      else activeCount += 1;
      const st = studioStats.get(s.id);
      if (st) {
        totalBusiness += st.totalBusiness;
        totalReceived += st.totalReceived;
        totalOutstanding += st.outstanding;
      }
    });

    return {
      totalStudios: studios.length,
      activeCount,
      inactiveCount,
      totalBusiness,
      totalReceived,
      totalOutstanding
    };
  }, [studios, studioStats]);

  const filteredStudios = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return studios.filter(s => {
      const stStatus = getEffectiveStudioStatus(s);
      const regDate = getEffectiveRegDate(s);
      const cityVal = (s.city || '').trim();

      if (statusFilter !== 'All' && stStatus !== statusFilter) return false;
      if (cityFilter !== 'All' && cityVal !== cityFilter) return false;
      if (regDateFrom && regDate && regDate < regDateFrom) return false;
      if (regDateTo && regDate && regDate > regDateTo) return false;

      if (q) {
        const hay = [
          s.studioCode,
          s.studioName,
          s.ownerName || '',
          s.contactPerson,
          s.mobile,
          s.whatsapp || '',
          s.city || '',
          s.district || '',
          s.address
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [studios, searchTerm, cityFilter, statusFilter, regDateFrom, regDateTo]);

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    cityFilter !== 'All' ||
    statusFilter !== 'All' ||
    regDateFrom !== '' ||
    regDateTo !== '';

  const resetFilters = () => {
    setSearchTerm('');
    setCityFilter('All');
    setStatusFilter('All');
    setRegDateFrom('');
    setRegDateTo('');
  };

  const handleToggleStatus = async (studio: ExternalStudio) => {
    setError(null);
    setSuccess(null);
    const currentStatus = getEffectiveStudioStatus(studio);
    const nextStatus: ExternalStudioStatus = currentStatus === 'Active' ? 'Inactive' : 'Active';
    setTogglingStatusId(studio.id);
    try {
      await updateExternalStudioStatus(studio.id, nextStatus);
      setSuccess(`Marked "${studio.studioName}" as ${nextStatus}.`);
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to update studio status.');
    } finally {
      setTogglingStatusId(null);
    }
  };

  const handleDelete = async (studio: ExternalStudio) => {
    setError(null);
    setSuccess(null);
    const stats = studioStats.get(studio.id);
    const linkedOrderCount = stats?.allOrders.length || 0;
    const linkedPaymentCount = stats?.payments.length || 0;

    if (linkedOrderCount > 0 || linkedPaymentCount > 0) {
      setError(
        `Cannot permanently delete "${studio.studioName}" because it has ${linkedOrderCount} transfer order(s) and ${linkedPaymentCount} payment record(s). Use "Inactive" status to disable new orders while keeping history intact.`
      );
      return;
    }

    if (window.confirm(`Permanently delete "${studio.studioName}" (${studio.studioCode}) from Studio Directory?`)) {
      try {
        await deleteExternalStudio(studio.id);
        setSuccess(`Studio "${studio.studioName}" deleted from Studio Directory.`);
        if (selectedStudioId === studio.id) setSelectedStudioId(null);
        await onRefresh();
      } catch (err: any) {
        setError(err?.message || 'Failed to delete studio.');
      }
    }
  };

  const handleSaveProfileNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudio) return;
    setError(null);
    setSuccess(null);
    setSavingNotes(true);
    try {
      await updateExternalStudio(activeStudio.id, {
        notes: profileNotesDraft,
        internalRemarks: profileRemarksDraft
      });
      setSuccess('Studio notes & remarks updated.');
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to save studio notes.');
    } finally {
      setSavingNotes(false);
    }
  };

  // Show Add / Edit Studio Form
  if (showForm) {
    return (
      <div className="space-y-4">
        <StudioRegistrationForm
          existingStudios={studios}
          editingStudio={editingStudio}
          onCancel={() => {
            setShowForm(false);
            setEditingStudio(null);
          }}
          onSaved={async (savedStudio, isEdit) => {
            await onRefresh();
            setShowForm(false);
            setEditingStudio(null);
            setSelectedStudioId(savedStudio.id);
            setProfileTab('info');
            setSuccess(
              isEdit
                ? `Updated studio profile for "${savedStudio.studioName}".`
                : `Registered new partner studio "${savedStudio.studioName}" (${savedStudio.studioCode}).`
            );
          }}
        />
      </div>
    );
  }

  // Individual Studio Profile View
  const activeStudioStats = activeStudio ? studioStats.get(activeStudio.id) : null;
  if (activeStudio && activeStudioStats) {
    const activeStatus = getEffectiveStudioStatus(activeStudio);
    const activeRegDate = getEffectiveRegDate(activeStudio);
    const waDigits = (activeStudio.whatsapp || activeStudio.mobile || '').replace(/\D/g, '');
    const waHref =
      waDigits.length >= 10
        ? `https://wa.me/${waDigits.length === 10 ? `91${waDigits}` : waDigits}`
        : null;

    const filteredWorkRows = activeStudioStats.workRows.filter(row => {
      if (workFilter === 'all') return true;
      const st = row.status;
      if (workFilter === 'completed') return st === 'Completed' || st === 'Delivered';
      if (workFilter === 'cancelled') return st === 'Cancelled';
      return st !== 'Completed' && st !== 'Delivered' && st !== 'Cancelled';
    });

    return (
      <div className="space-y-5">
        {success && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {success}
            </span>
            <button type="button" onClick={() => setSuccess(null)} className="font-bold px-2 cursor-pointer">
              ×
            </button>
          </div>
        )}
        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/25 border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </span>
            <button type="button" onClick={() => setError(null)} className="font-bold px-2 cursor-pointer">
              ×
            </button>
          </div>
        )}

        {/* Studio Profile Header */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setSelectedStudioId(null);
                setError(null);
              }}
              className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-600 dark:text-slate-300 cursor-pointer min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
              title="Back to Studio Directory"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono font-black px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300">
                  {activeStudio.studioCode}
                </span>
                <span
                  className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
                    activeStatus === 'Active'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50'
                      : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                  }`}
                >
                  {activeStatus}
                </span>
                {activeStudio.studioType && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300">
                    {activeStudio.studioType}
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1 truncate">
                {activeStudio.studioName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {[
                  activeStudio.ownerName || activeStudio.contactPerson,
                  activeStudio.mobile,
                  getCityDisplay(activeStudio) !== '—' ? getCityDisplay(activeStudio) : ''
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold min-h-[40px]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>WhatsApp</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingStudio(activeStudio);
                setShowForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer min-h-[40px]"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>Edit Studio</span>
            </button>
            <button
              type="button"
              disabled={togglingStatusId === activeStudio.id}
              onClick={() => handleToggleStatus(activeStudio)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer min-h-[40px] disabled:opacity-50"
            >
              <Power className="h-3.5 w-3.5" />
              <span>{activeStatus === 'Active' ? 'Deactivate' : 'Activate'}</span>
            </button>
            <button
              id="sd-create-transfer-order-btn"
              type="button"
              onClick={() => onNewOrderForStudio(activeStudio.id)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl cursor-pointer min-h-[40px] shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Create New Transfer Order</span>
            </button>
          </div>
        </div>

        {/* Financial & Order KPI Snapshot */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Orders</span>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
              {activeStudioStats.totalOrders}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Completed Orders</span>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              {activeStudioStats.completedOrders}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Pending Orders</span>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
              {activeStudioStats.pendingOrders}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Business</span>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums truncate">
              ₹{activeStudioStats.totalBusiness.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Payments Received</span>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums truncate">
              ₹{activeStudioStats.totalReceived.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Outstanding Balance</span>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums truncate">
              ₹{activeStudioStats.outstanding.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {/* Profile Navigation Tabs */}
        <div className="flex items-center overflow-x-auto bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-1.5 rounded-2xl gap-1">
          {[
            { id: 'info' as ProfileTab, label: 'A. Studio Info', icon: Building2 },
            {
              id: 'orders' as ProfileTab,
              label: `B. Order History (${activeStudioStats.allOrders.length})`,
              icon: ShoppingBag
            },
            {
              id: 'finance' as ProfileTab,
              label: `C. Financial Summary (${activeStudioStats.payments.length})`,
              icon: IndianRupee
            },
            {
              id: 'work' as ProfileTab,
              label: `D. Work History (${activeStudioStats.workRows.length})`,
              icon: Briefcase
            },
            { id: 'notes' as ProfileTab, label: 'E. Notes', icon: FileText }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = profileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setProfileTab(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer min-h-[38px] ${
                  isActive
                    ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab A: Studio Information */}
        {profileTab === 'info' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
              <h4 className="font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <User className="h-4 w-4 text-amber-500" />
                <span>Basic &amp; Contact Information</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Studio ID</span>
                  <p className="font-mono font-black text-indigo-600 dark:text-indigo-400 mt-0.5">
                    {activeStudio.studioCode}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Studio Type</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                    {activeStudio.studioType || 'Photography Studio'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Owner Name</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                    {activeStudio.ownerName || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Contact Person</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                    {activeStudio.contactPerson || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Mobile Number</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">
                    {activeStudio.mobile || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">WhatsApp Number</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">
                    {activeStudio.whatsapp || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Email Address</span>
                  <p className="font-semibold text-slate-700 dark:text-slate-200 mt-0.5 break-all flex items-center gap-1">
                    {activeStudio.email ? (
                      <>
                        <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span>{activeStudio.email}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">GST Number</span>
                  <p className="font-mono font-bold text-slate-800 dark:text-white mt-0.5">
                    {activeStudio.gstNo || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Registration Date</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">
                    {activeRegDate || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Status</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">{activeStatus}</p>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
              <h4 className="font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <MapPin className="h-4 w-4 text-indigo-500" />
                <span>Address &amp; Additional Details</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Full Address</span>
                  <p className="font-semibold text-slate-800 dark:text-white mt-0.5">
                    {activeStudio.address || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">City</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                    {activeStudio.city || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">District</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                    {activeStudio.district || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">State</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                    {activeStudio.state || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">PIN Code</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5 tabular-nums">
                    {activeStudio.pinCode || '—'}
                  </p>
                </div>
                <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Studio Notes</span>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5 whitespace-pre-line">
                    {activeStudio.notes || 'No studio notes added.'}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Internal Remarks</span>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5 whitespace-pre-line">
                    {activeStudio.internalRemarks || 'No internal remarks.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab B: Order History */}
        {profileTab === 'orders' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-amber-500 shrink-0" />
                <span>
                  Transfer Orders from {activeStudio.studioName} ({activeStudioStats.allOrders.length})
                </span>
              </h4>
              <button
                type="button"
                onClick={() => onNewOrderForStudio(activeStudio.id)}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add New Transfer Order</span>
              </button>
            </div>

            {activeStudioStats.allOrders.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">
                No transfer orders recorded for this studio yet.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
                  {activeStudioStats.allOrders.map(ord => (
                    <div
                      key={ord.id}
                      onClick={() => onOpenOrder(ord)}
                      className="p-4 space-y-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 cursor-pointer text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                            {ord.transferOrderId}
                          </span>
                          <p className="font-bold text-slate-800 dark:text-white mt-0.5">{ord.workTitle}</p>
                          <p className="text-[11px] text-slate-400">{ord.workCategory}</p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${getStatusBadgeClass(
                            ord.status
                          )}`}
                        >
                          {ord.status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>Order: {ord.orderDate}</span>
                        <span>Delivery: {ord.deliveryDate || '—'}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl p-2">
                        <div>
                          <span className="block text-[9px] font-bold uppercase text-slate-400">Total</span>
                          <span className="font-bold text-slate-800 dark:text-white tabular-nums">
                            ₹{ord.totalAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[9px] font-bold uppercase text-slate-400">Paid</span>
                          <span className="font-bold text-emerald-600 tabular-nums">
                            ₹{ord.paidAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[9px] font-bold uppercase text-slate-400">Balance</span>
                          <span className="font-bold text-amber-600 tabular-nums">
                            ₹{ord.remainingAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs font-medium">
                    <thead>
                      <tr className="bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase">
                        <th className="py-3 px-4">Order ID</th>
                        <th className="py-3 px-4">Work Category &amp; Title</th>
                        <th className="py-3 px-4">Order / Delivery</th>
                        <th className="py-3 px-4 text-right">Total</th>
                        <th className="py-3 px-4 text-right">Paid</th>
                        <th className="py-3 px-4 text-right">Remaining</th>
                        <th className="py-3 px-4 text-center">Payment</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-slate-600 dark:text-slate-300">
                      {activeStudioStats.allOrders.map(ord => (
                        <tr
                          key={ord.id}
                          onClick={() => onOpenOrder(ord)}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 cursor-pointer"
                        >
                          <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                            {ord.transferOrderId}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-800 dark:text-white">{ord.workTitle}</p>
                            <span className="text-[10px] text-slate-400">{ord.workCategory}</span>
                          </td>
                          <td className="py-3 px-4 tabular-nums">
                            <p>{ord.orderDate}</p>
                            <span className="text-[10px] text-slate-400">Due: {ord.deliveryDate}</span>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-800 dark:text-white tabular-nums">
                            ₹{ord.totalAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right text-emerald-600 font-bold tabular-nums">
                            ₹{ord.paidAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right text-amber-600 font-bold tabular-nums">
                            ₹{ord.remainingAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getPaymentBadgeClass(
                                ord.paymentStatus
                              )}`}
                            >
                              {ord.paymentStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getStatusBadgeClass(
                                ord.status
                              )}`}
                            >
                              {ord.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-bold">
                              Open <ArrowRight className="h-3.5 w-3.5" />
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* Tab C: Financial Summary */}
        {profileTab === 'finance' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Total Order Value
                </span>
                <p className="text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                  ₹{activeStudioStats.totalBusiness.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Total Amount Received
                </span>
                <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                  ₹{activeStudioStats.totalReceived.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Total Outstanding
                </span>
                <p className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                  ₹{activeStudioStats.outstanding.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Advance Payments
                </span>
                <p className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
                  ₹{activeStudioStats.advanceReceived.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                  <IndianRupee className="h-4 w-4 text-emerald-500" />
                  <span>Recent Payments ({activeStudioStats.payments.length})</span>
                </h4>
              </div>

              {activeStudioStats.payments.length === 0 ? (
                <div className="text-center py-10 text-xs text-slate-400">
                  No payment receipts recorded for this studio yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs font-medium">
                    <thead>
                      <tr className="bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase">
                        <th className="py-3 px-4">Receipt No</th>
                        <th className="py-3 px-4">Order ID</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Mode / Ref</th>
                        <th className="py-3 px-4 text-right">Amount Received</th>
                        <th className="py-3 px-4 text-right">Balance After</th>
                        <th className="py-3 px-4">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-slate-600 dark:text-slate-300">
                      {activeStudioStats.payments.map(pay => {
                        const parentOrder = activeStudioStats.allOrders.find(
                          o => o.id === pay.transferOrderDocId
                        );
                        return (
                          <tr
                            key={pay.id}
                            onClick={() => parentOrder && onOpenOrder(parentOrder)}
                            className={
                              parentOrder
                                ? 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30 cursor-pointer'
                                : ''
                            }
                          >
                            <td className="py-3 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              {pay.receiptNo}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                              {pay.transferOrderId}
                            </td>
                            <td className="py-3 px-4 tabular-nums">{pay.paymentDate}</td>
                            <td className="py-3 px-4">
                              <span className="font-bold text-slate-800 dark:text-white">{pay.paymentMode}</span>
                              {pay.paymentReference && (
                                <span className="block text-[10px] text-slate-400">
                                  Ref: {pay.paymentReference}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                              ₹{pay.amount.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                              ₹{pay.remainingBalance.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4 text-[11px] text-slate-500 max-w-xs truncate">
                              {pay.notes || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab D: Work History */}
        {profileTab === 'work' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-indigo-500" />
                <span>Completed, Pending &amp; Cancelled Work ({filteredWorkRows.length})</span>
              </h4>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all' as WorkFilter, label: 'All' },
                  { id: 'completed' as WorkFilter, label: 'Completed' },
                  { id: 'pending' as WorkFilter, label: 'Pending / Active' },
                  { id: 'cancelled' as WorkFilter, label: 'Cancelled' }
                ].map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setWorkFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                      workFilter === f.id
                        ? 'bg-amber-500 text-white dark:bg-indigo-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredWorkRows.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">
                No work records found for the selected filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-medium">
                  <thead>
                    <tr className="bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase">
                      <th className="py-3 px-4">Order ID</th>
                      <th className="py-3 px-4">Service &amp; Category</th>
                      <th className="py-3 px-4">Event / Date</th>
                      <th className="py-3 px-4 text-center">Qty</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-center">Work Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-slate-600 dark:text-slate-300">
                    {filteredWorkRows.map(row => {
                      const parentOrder = activeStudioStats.allOrders.find(
                        o => o.id === row.orderDocId
                      );
                      return (
                        <tr
                          key={row.id}
                          onClick={() => parentOrder && onOpenOrder(parentOrder)}
                          className={
                            parentOrder
                              ? 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30 cursor-pointer'
                              : ''
                          }
                        >
                          <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                            {row.transferOrderId}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-800 dark:text-white">{row.title}</p>
                            <span className="text-[10px] text-slate-400">{row.category}</span>
                            {row.notes && (
                              <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">{row.notes}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 tabular-nums">
                            {row.eventName && (
                              <span className="block font-bold text-slate-800 dark:text-white">
                                {row.eventName}
                              </span>
                            )}
                            <span>{row.date || '—'}</span>
                          </td>
                          <td className="py-3 px-4 text-center font-bold">{row.quantity}</td>
                          <td className="py-3 px-4 text-right font-bold text-slate-800 dark:text-white tabular-nums">
                            {row.price !== undefined ? `₹${Number(row.price).toLocaleString('en-IN')}` : '—'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getTransferWorkStatusClass(
                                row.status as any
                              )}`}
                            >
                              {row.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab E: Notes */}
        {profileTab === 'notes' && (
          <form
            onSubmit={handleSaveProfileNotes}
            className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-4 text-xs"
          >
            <h4 className="font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-500" />
              <span>Studio Notes &amp; Internal Remarks</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Studio Notes (Shared Rates, Preferences, Terms)
                </label>
                <textarea
                  rows={4}
                  value={profileNotesDraft}
                  onChange={e => setProfileNotesDraft(e.target.value)}
                  placeholder="Enter agreed B2B pricing notes, album preferences, delivery turnaround..."
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white resize-y"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Internal Remarks (Private Studio Team Notes)
                </label>
                <textarea
                  rows={4}
                  value={profileRemarksDraft}
                  onChange={e => setProfileRemarksDraft(e.target.value)}
                  placeholder="Internal notes, payment history reminders, coordination feedback..."
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white resize-y"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingNotes}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{savingNotes ? 'Saving Notes...' : 'Save Studio Notes'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  // Main Studio Directory View
  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header (only when rendered standalone) */}
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                <Building2 className="h-5 w-5 sm:h-6 sm:w-6" />
              </span>
              <span className="truncate">Registered Studios</span>
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
              Register and manage external photography studios, printing partners, order history &amp; B2B ledgers
            </p>
          </div>

          <button
            id="sd-add-new-studio-btn"
            type="button"
            onClick={() => {
              setEditingStudio(null);
              setError(null);
              setShowForm(true);
            }}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition-colors cursor-pointer min-h-[42px] shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Register Studio</span>
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 shadow-xs">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
            Registered Studios
          </p>
          <p className="text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {summaryTotals.totalStudios}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 shadow-xs">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
            Active Studios
          </p>
          <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {summaryTotals.activeCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 shadow-xs">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
            Inactive Studios
          </p>
          <p className="text-xl font-black text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
            {summaryTotals.inactiveCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 shadow-xs">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
            Total Business
          </p>
          <p className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums truncate">
            ₹{summaryTotals.totalBusiness.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 shadow-xs">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
            Payments Received
          </p>
          <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums truncate">
            ₹{summaryTotals.totalReceived.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 shadow-xs">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
            Total Outstanding
          </p>
          <p className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums truncate">
            ₹{summaryTotals.totalOutstanding.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {success && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {success}
          </span>
          <button type="button" onClick={() => setSuccess(null)} className="font-bold px-2 cursor-pointer">
            ×
          </button>
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/25 border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} className="font-bold px-2 cursor-pointer">
            ×
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="sm:col-span-2 relative">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              id="sd-search-input"
              type="text"
              placeholder="Search by Studio Name, ID, Owner, Mobile or City..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white min-h-[40px]"
            />
          </div>

          <select
            aria-label="Filter by City"
            value={cityFilter}
            onChange={e => setCityFilter(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold dark:text-white min-h-[40px]"
          >
            <option value="All">All Cities</option>
            {uniqueCities.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Status"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as 'All' | ExternalStudioStatus)}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold dark:text-white min-h-[40px]"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active Studios</option>
            <option value="Inactive">Inactive Studios</option>
          </select>

          <input
            type="date"
            aria-label="Registration Date From"
            title="Registration Date From"
            value={regDateFrom}
            onChange={e => setRegDateFrom(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white min-h-[40px]"
          />

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Registration Date To"
              title="Registration Date To"
              value={regDateTo}
              onChange={e => setRegDateTo(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white min-h-[40px]"
            />
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="Reset Filters"
                className="p-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl cursor-pointer shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Studio Listing */}
      {filteredStudios.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-10 sm:p-12 text-center text-slate-400 space-y-3">
          <Building2 className="h-10 w-10 mx-auto opacity-30" />
          <p className="font-extrabold uppercase text-xs">No Registered Studios Found</p>
          <p className="text-xs">
            {hasActiveFilters
              ? 'No studios match your current search or filter criteria.'
              : 'Register external photography studios and printing partners to start creating transfer orders.'}
          </p>
          {!hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setEditingStudio(null);
                setError(null);
                setShowForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer min-h-[40px]"
            >
              <Plus className="h-4 w-4" />
              <span>Register First Studio</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs">
          {/* Mobile / Tablet Card View */}
          <div className="lg:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
            {filteredStudios.map(studio => {
              const stats = studioStats.get(studio.id);
              const stStatus = getEffectiveStudioStatus(studio);
              const hasHistory =
                (stats?.allOrders.length || 0) > 0 || (stats?.payments.length || 0) > 0;

              return (
                <div
                  key={studio.id}
                  onClick={() => {
                    setSelectedStudioId(studio.id);
                    setProfileTab('info');
                  }}
                  className="p-4 space-y-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 cursor-pointer text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-black text-indigo-600 dark:text-indigo-400">
                          {studio.studioCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            stStatus === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {stStatus}
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-slate-900 dark:text-white mt-0.5 truncate">
                        {studio.studioName}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {[studio.ownerName || studio.contactPerson, studio.mobile, getCityDisplay(studio)]
                          .filter(v => v && v !== '—')
                          .join(' • ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStudio(studio);
                          setShowForm(true);
                        }}
                        className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer"
                        title="Edit Studio"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(studio)}
                        className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer"
                        title={stStatus === 'Active' ? 'Deactivate' : 'Activate'}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(studio)}
                        className={`p-2 rounded-lg cursor-pointer ${
                          hasHistory
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                            : 'bg-red-50 dark:bg-red-950/25 text-red-500'
                        }`}
                        title={hasHistory ? 'Has linked records — set Inactive instead' : 'Delete Studio'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl p-2.5">
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-400">Total Orders</span>
                      <span className="font-black text-slate-800 dark:text-white tabular-nums">
                        {stats?.totalOrders || 0}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-400">Completed</span>
                      <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {stats?.completedOrders || 0}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-400">Pending</span>
                      <span className="font-black text-amber-600 dark:text-amber-400 tabular-nums">
                        {stats?.pendingOrders || 0}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-400">Business</span>
                      <span className="font-black text-slate-800 dark:text-white tabular-nums">
                        ₹{(stats?.totalBusiness || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-400">Received</span>
                      <span className="font-black text-emerald-600 tabular-nums">
                        ₹{(stats?.totalReceived || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-400">Balance</span>
                      <span className="font-black text-amber-600 tabular-nums">
                        ₹{(stats?.outstanding || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-medium">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                  <th className="py-3.5 px-3">Studio ID</th>
                  <th className="py-3.5 px-3">Studio Name</th>
                  <th className="py-3.5 px-3">Owner / Contact</th>
                  <th className="py-3.5 px-3">Mobile</th>
                  <th className="py-3.5 px-3">City</th>
                  <th className="py-3.5 px-3 text-center">Total Orders</th>
                  <th className="py-3.5 px-3 text-center">Completed</th>
                  <th className="py-3.5 px-3 text-center">Pending</th>
                  <th className="py-3.5 px-3 text-right">Total Business</th>
                  <th className="py-3.5 px-3 text-right">Payments Recd</th>
                  <th className="py-3.5 px-3 text-right">Outstanding</th>
                  <th className="py-3.5 px-3 text-center">Status</th>
                  <th className="py-3.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-slate-600 dark:text-slate-300">
                {filteredStudios.map(studio => {
                  const stats = studioStats.get(studio.id);
                  const stStatus = getEffectiveStudioStatus(studio);
                  const hasHistory =
                    (stats?.allOrders.length || 0) > 0 || (stats?.payments.length || 0) > 0;

                  return (
                    <tr
                      key={studio.id}
                      onClick={() => {
                        setSelectedStudioId(studio.id);
                        setProfileTab('info');
                      }}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-3 font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                        {studio.studioCode}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-extrabold text-slate-900 dark:text-white">{studio.studioName}</p>
                        {studio.studioType && (
                          <span className="text-[10px] text-slate-400">{studio.studioType}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {studio.ownerName || studio.contactPerson || '—'}
                        </p>
                        {studio.ownerName &&
                          studio.contactPerson &&
                          studio.ownerName !== studio.contactPerson && (
                            <span className="text-[10px] text-slate-400">
                              Contact: {studio.contactPerson}
                            </span>
                          )}
                      </td>
                      <td className="py-3.5 px-3 tabular-nums whitespace-nowrap">
                        <p className="font-bold text-slate-800 dark:text-slate-200">
                          {studio.mobile || '—'}
                        </p>
                        {studio.whatsapp && studio.whatsapp !== studio.mobile && (
                          <span className="text-[10px] text-emerald-600">WA: {studio.whatsapp}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">{getCityDisplay(studio)}</td>
                      <td className="py-3.5 px-3 text-center font-black text-slate-900 dark:text-white tabular-nums">
                        {stats?.totalOrders || 0}
                      </td>
                      <td className="py-3.5 px-3 text-center font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {stats?.completedOrders || 0}
                      </td>
                      <td className="py-3.5 px-3 text-center font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                        {stats?.pendingOrders || 0}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                        ₹{(stats?.totalBusiness || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        ₹{(stats?.totalReceived || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-3 text-right font-black text-amber-600 dark:text-amber-400 tabular-nums whitespace-nowrap">
                        ₹{(stats?.outstanding || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            stStatus === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50'
                              : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                          }`}
                        >
                          {stStatus}
                        </span>
                      </td>
                      <td
                        className="py-3.5 px-3 text-right whitespace-nowrap"
                        onClick={e => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStudioId(studio.id);
                              setProfileTab('info');
                            }}
                            className="p-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-lg cursor-pointer"
                            title="View Studio Profile"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStudio(studio);
                              setShowForm(true);
                            }}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer"
                            title="Edit Studio"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={togglingStatusId === studio.id}
                            onClick={() => handleToggleStatus(studio)}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer disabled:opacity-50"
                            title={stStatus === 'Active' ? 'Mark Inactive' : 'Mark Active'}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(studio)}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              hasHistory
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-amber-600'
                                : 'bg-red-50 hover:bg-red-100 dark:bg-red-950/20 text-red-500'
                            }`}
                            title={
                              hasHistory
                                ? 'Cannot delete studio with orders/payments — mark Inactive instead'
                                : 'Delete Studio'
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
