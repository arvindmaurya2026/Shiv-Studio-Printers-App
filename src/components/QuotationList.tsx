import React, { useState, useEffect } from 'react';
import {
  FileCheck2,
  Plus,
  Search,
  Eye,
  Edit2,
  Trash2,
  X,
  UserPlus,
  Package,
  SlidersHorizontal,
  ShoppingCart,
  CheckCircle2,
  Clock,
  Send,
  AlertTriangle,
  Layers
} from 'lucide-react';
import {
  Quotation,
  QuotationItem,
  QuotationStatus,
  Customer,
  StudioPackage,
  BusinessSettings,
  OrderCategory
} from '../types';
import {
  addCustomer,
  addQuotation,
  updateQuotation,
  deleteQuotation,
  convertQuotationToOrder
} from '../dbService';
import QuotationPrintView from './QuotationPrintView';

interface QuotationListProps {
  quotations: Quotation[];
  customers: Customer[];
  packages: StudioPackage[];
  settings: BusinessSettings;
  onRefresh: () => void;
  initialPackageSelection?: { pkg: StudioPackage; customize: boolean } | null;
  onClearInitialPackage?: () => void;
  onBookingCreated?: () => void;
}

const createEmptyItem = (): QuotationItem => ({
  id: `qitem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  serviceName: '',
  description: '',
  quantity: 1,
  price: 0,
  total: 0
});

const getDefaultValidUntil = (baseDateStr: string) => {
  const d = new Date(baseDateStr || new Date().toISOString().split('T')[0]);
  d.setDate(d.getDate() + 15);
  return d.toISOString().split('T')[0];
};

export default function QuotationList({
  quotations,
  customers,
  packages,
  settings,
  onRefresh,
  initialPackageSelection,
  onClearInitialPackage,
  onBookingCreated
}: QuotationListProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | QuotationStatus>('All');
  const [showForm, setShowForm] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<Quotation | null>(null);
  const [viewingQuotation, setViewingQuotation] = useState<Quotation | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Inline Quick-Add Customer modal
  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustMobile, setNewCustMobile] = useState('');
  const [newCustEmail, setNewCustEmail] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Convert-to-Booking modal
  const [bookingModalQuot, setBookingModalQuot] = useState<Quotation | null>(null);
  const [bookingCategory, setBookingCategory] = useState<OrderCategory>('studio');
  const [bookingServiceType, setBookingServiceType] = useState('Wedding Photography');
  const [bookingDeliveryDate, setBookingDeliveryDate] = useState('');
  const [convertingBooking, setConvertingBooking] = useState(false);

  // Quotation Form States
  const todayStr = new Date().toISOString().split('T')[0];
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [quotationDate, setQuotationDate] = useState(todayStr);
  const [validUntil, setValidUntil] = useState(getDefaultValidUntil(todayStr));
  const [status, setStatus] = useState<QuotationStatus>('Draft');

  // Package / Custom Package Mode
  const [packageMode, setPackageMode] = useState<'package' | 'custom_from_pkg' | 'custom_new'>('package');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [packageName, setPackageName] = useState('');
  const [includedDeliverables, setIncludedDeliverables] = useState('');
  const [items, setItems] = useState<QuotationItem[]>([createEmptyItem()]);
  const [discount, setDiscount] = useState<number>(0);
  const [advanceAmount, setAdvanceAmount] = useState<number>(0);
  const [termsAndConditions, setTermsAndConditions] = useState(settings.termsAndConditions || '');
  const [notes, setNotes] = useState('');

  const activePackages = packages.filter(p => p.status === 'Active');

  const applyPackageSnapshot = (pkg: StudioPackage, customize: boolean) => {
    setSelectedPackageId(pkg.id);
    setPackageMode(customize ? 'custom_from_pkg' : 'package');
    setPackageName(customize ? `${pkg.name} (Custom)` : pkg.name);
    setIncludedDeliverables(pkg.includedDeliverables || '');
    setTermsAndConditions(pkg.termsAndConditions || settings.termsAndConditions || '');

    const mappedItems: QuotationItem[] = (pkg.includedServices || []).map((srv, idx) => {
      const qty = Math.max(1, Number(srv.quantity) || 1);
      const pr = Math.max(0, Number(srv.price) || 0);
      return {
        id: `qitem_${Date.now()}_${idx}`,
        serviceName: srv.serviceName,
        description: srv.description || '',
        quantity: qty,
        price: pr,
        total: qty * pr
      };
    });

    const finalItems = mappedItems.length > 0 ? mappedItems : [
      {
        id: `qitem_${Date.now()}_0`,
        serviceName: pkg.name,
        description: pkg.description || '',
        quantity: 1,
        price: pkg.price,
        total: pkg.price
      }
    ];

    setItems(finalItems);
    const itemsSum = finalItems.reduce((s, it) => s + it.total, 0);
    // Preserve bundled package savings as discount if package price is lower than sum of items
    if (pkg.price > 0 && itemsSum > pkg.price) {
      setDiscount(itemsSum - pkg.price);
    } else {
      setDiscount(0);
    }
  };

  // Handle jump from PackageManager
  useEffect(() => {
    if (initialPackageSelection) {
      resetForm();
      applyPackageSnapshot(initialPackageSelection.pkg, initialPackageSelection.customize);
      setShowForm(true);
      onClearInitialPackage?.();
    }
  }, [initialPackageSelection]);

  const resetForm = () => {
    setEditingQuotation(null);
    setSelectedCustomerId('');
    setQuotationDate(todayStr);
    setValidUntil(getDefaultValidUntil(todayStr));
    setStatus('Draft');
    setPackageMode('package');
    setSelectedPackageId('');
    setPackageName('');
    setIncludedDeliverables('');
    setItems([createEmptyItem()]);
    setDiscount(0);
    setAdvanceAmount(0);
    setTermsAndConditions(settings.termsAndConditions || '');
    setNotes('');
    setError(null);
  };

  const openEditForm = (q: Quotation) => {
    setEditingQuotation(q);
    setSelectedCustomerId(q.customerId);
    setQuotationDate(q.quotationDate);
    setValidUntil(q.validUntil);
    setStatus(q.status);
    setPackageMode(
      q.sourceType === 'package'
        ? 'package'
        : q.sourcePackageId
        ? 'custom_from_pkg'
        : 'custom_new'
    );
    setSelectedPackageId(q.sourcePackageId || '');
    setPackageName(q.packageName || '');
    setIncludedDeliverables(q.includedDeliverables || '');
    setItems(
      q.items && q.items.length > 0
        ? q.items.map(it => ({ ...it }))
        : [createEmptyItem()]
    );
    setDiscount(q.discount || 0);
    setAdvanceAmount(q.advanceAmount || 0);
    setTermsAndConditions(q.termsAndConditions || settings.termsAndConditions || '');
    setNotes(q.notes || '');
    setError(null);
    setShowForm(true);
  };

  const handlePackageModeSwitch = (mode: 'package' | 'custom_from_pkg' | 'custom_new') => {
    setPackageMode(mode);
    if (mode === 'custom_new') {
      setSelectedPackageId('');
      setPackageName('Custom Photography Package');
      if (items.length === 0) setItems([createEmptyItem()]);
    } else if (mode === 'custom_from_pkg' && selectedPackageId) {
      const pkg = packages.find(p => p.id === selectedPackageId);
      if (pkg && !packageName.includes('(Custom)')) {
        setPackageName(`${pkg.name} (Custom)`);
      }
    }
  };

  const handleSelectPackage = (pkgId: string) => {
    setSelectedPackageId(pkgId);
    const pkg = packages.find(p => p.id === pkgId);
    if (pkg) {
      applyPackageSnapshot(pkg, packageMode === 'custom_from_pkg');
    }
  };

  const handleItemChange = (
    idx: number,
    field: 'serviceName' | 'description' | 'quantity' | 'price',
    value: string | number
  ) => {
    setItems(prev =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const updated = { ...item, [field]: value };
        const qty = Math.max(1, Number(updated.quantity) || 1);
        const price = Math.max(0, Number(updated.price) || 0);
        return {
          ...updated,
          quantity: qty,
          price,
          total: qty * price
        };
      })
    );
  };

  const addServiceRow = () => {
    setItems(prev => [...prev, createEmptyItem()]);
  };

  const removeServiceRow = (idx: number) => {
    if (items.length <= 1) return;
    setItems(prev => prev.filter((_, i) => i !== idx));
  };

  // Calculations
  const subtotal = items.reduce((sum, it) => sum + (Number(it.total) || 0), 0);
  const safeDiscount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const finalAmount = Math.max(0, subtotal - safeDiscount);
  const safeAdvance = Math.min(finalAmount, Math.max(0, Number(advanceAmount) || 0));
  const remainingBalance = Math.max(0, finalAmount - safeAdvance);

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim() || !newCustMobile.trim()) return;
    setSavingCustomer(true);
    try {
      const created = await addCustomer({
        name: newCustName.trim(),
        mobile: newCustMobile.trim(),
        email: newCustEmail.trim(),
        address: newCustAddress.trim()
      });
      setNewCustName('');
      setNewCustMobile('');
      setNewCustEmail('');
      setNewCustAddress('');
      setShowNewCustomerModal(false);
      onRefresh();
      setSelectedCustomerId(created.id);
      setSuccess(`Customer "${created.name}" added and selected.`);
    } catch (err: any) {
      setError('Failed to add customer: ' + err.message);
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!selectedCustomerId) {
      setError('Please select a customer or add a new customer.');
      return;
    }

    const validItems = items.filter(it => it.serviceName.trim() !== '');
    if (validItems.length === 0) {
      setError('Please add at least one service item.');
      return;
    }

    const customerObj = customers.find(c => c.id === selectedCustomerId);
    if (!customerObj) {
      setError('Selected customer could not be found.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        customerId: customerObj.id,
        customerName: customerObj.name,
        customerMobile: customerObj.mobile,
        customerAddress: customerObj.address || '',
        quotationDate,
        validUntil,
        status,
        sourceType: packageMode === 'package' ? ('package' as const) : ('custom' as const),
        sourcePackageId: selectedPackageId || undefined,
        packageName: packageName.trim() || undefined,
        isCustomPackage: packageMode !== 'package',
        includedDeliverables: includedDeliverables.trim(),
        items: validItems,
        subtotal,
        discount: safeDiscount,
        finalAmount,
        advanceAmount: safeAdvance,
        remainingBalance,
        termsAndConditions: termsAndConditions.trim(),
        notes: notes.trim()
      };

      if (editingQuotation) {
        await updateQuotation(editingQuotation.id, payload);
        setSuccess(`Quotation ${editingQuotation.quotationNo} updated successfully.`);
      } else {
        const created = await addQuotation(payload);
        setSuccess(`Quotation ${created.quotationNo} created successfully.`);
      }

      setShowForm(false);
      resetForm();
      onRefresh();
    } catch (err: any) {
      setError('Failed to save quotation: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (q: Quotation, nextStatus: QuotationStatus) => {
    try {
      await updateQuotation(q.id, { status: nextStatus });
      setSuccess(`Quotation ${q.quotationNo} marked as ${nextStatus}.`);
      onRefresh();
    } catch (err: any) {
      setError('Failed to update quotation status: ' + err.message);
    }
  };

  const handleDelete = async (q: Quotation) => {
    if (q.linkedOrderId) {
      setError(`Cannot delete ${q.quotationNo} because it is already linked to Booking ${q.linkedOrderId}.`);
      return;
    }
    if (window.confirm(`Are you sure you want to delete Quotation ${q.quotationNo}?`)) {
      try {
        await deleteQuotation(q.id);
        setSuccess(`Quotation ${q.quotationNo} deleted.`);
        onRefresh();
      } catch (err: any) {
        setError('Failed to delete quotation: ' + err.message);
      }
    }
  };

  const openConvertModal = (q: Quotation) => {
    if (q.linkedOrderId) {
      setError(`Booking ${q.linkedOrderId} is already created for Quotation ${q.quotationNo}.`);
      return;
    }
    const defDelivery = new Date();
    defDelivery.setDate(defDelivery.getDate() + 10);
    setBookingModalQuot(q);
    setBookingCategory('studio');
    setBookingServiceType(q.packageName || q.items?.[0]?.serviceName || 'Wedding Photography');
    setBookingDeliveryDate(defDelivery.toISOString().split('T')[0]);
  };

  const handleConvertBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingModalQuot) return;
    setConvertingBooking(true);
    setError(null);
    try {
      const order = await convertQuotationToOrder({
        quotationId: bookingModalQuot.id,
        category: bookingCategory,
        serviceType: bookingServiceType.trim() || 'Studio Package',
        deliveryDate: bookingDeliveryDate
      });
      setBookingModalQuot(null);
      setSuccess(`Booking ${order.orderId} successfully created from Quotation ${bookingModalQuot.quotationNo}!`);
      onRefresh();
      onBookingCreated?.();
    } catch (err: any) {
      setError(err.message || 'Failed to create booking.');
      setBookingModalQuot(null);
    } finally {
      setConvertingBooking(false);
    }
  };

  // Stats
  const totalQuotesValue = quotations.reduce((sum, q) => sum + q.finalAmount, 0);
  const acceptedValue = quotations
    .filter(q => q.status === 'Accepted')
    .reduce((sum, q) => sum + q.finalAmount, 0);
  const pendingValue = quotations
    .filter(q => q.status === 'Draft' || q.status === 'Sent')
    .reduce((sum, q) => sum + q.finalAmount, 0);

  const filteredQuotations = quotations.filter(q => {
    const matchesSearch =
      q.quotationNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      q.customerName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      q.customerMobile?.includes(searchTerm) ||
      (q.packageName && q.packageName.toLowerCase().includes(searchTerm.toLowerCase()));
    if (statusFilter === 'All') return matchesSearch;
    return matchesSearch && q.status === statusFilter;
  });

  const statusPillClass = (st: QuotationStatus) => {
    switch (st) {
      case 'Accepted':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400';
      case 'Sent':
        return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-400';
      case 'Rejected':
        return 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400';
      case 'Expired':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400';
      default:
        return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 rounded-2xl">
        <div>
          <h2 className="text-lg font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <FileCheck2 className="h-5.5 w-5.5 text-amber-500" />
            <span>Professional Quotations</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Build estimates from Studio Packages or Custom Packages, export PDF, share on WhatsApp &amp; convert to Bookings
          </p>
        </div>

        <button
          id="toggle-create-quotation-btn"
          onClick={() => {
            if (showForm) {
              setShowForm(false);
              resetForm();
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
          className="flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
        >
          {showForm ? <X className="h-4.5 w-4.5" /> : <Plus className="h-4.5 w-4.5" />}
          <span>{showForm ? 'Cancel Quotation' : 'Create Quotation'}</span>
        </button>
      </div>

      {/* Feedback */}
      {success && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{success}</span>
          <button onClick={() => setSuccess(null)} className="font-bold text-sm px-2">×</button>
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 text-red-600 dark:text-red-400 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold text-sm px-2">×</button>
        </div>
      )}

      {/* KPI Strip */}
      {!showForm && !viewingQuotation && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 rounded-2xl flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">Total Quoted Value</span>
              <p className="text-2xl font-black text-slate-800 dark:text-white">₹{totalQuotesValue.toLocaleString('en-IN')}</p>
              <span className="text-[10px] text-indigo-500 font-bold block">{quotations.length} quotations</span>
            </div>
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-500 rounded-xl">
              <FileCheck2 className="h-6 w-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 rounded-2xl flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">Active Proposals (Draft/Sent)</span>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400">₹{pendingValue.toLocaleString('en-IN')}</p>
              <span className="text-[10px] text-amber-500 font-bold block">
                {quotations.filter(q => q.status === 'Draft' || q.status === 'Sent').length} awaiting response
              </span>
            </div>
            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 text-amber-500 rounded-xl">
              <Send className="h-6 w-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 rounded-2xl flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">Accepted Quotations</span>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">₹{acceptedValue.toLocaleString('en-IN')}</p>
              <span className="text-[10px] text-emerald-500 font-bold block">
                {quotations.filter(q => q.status === 'Accepted').length} approved deals
              </span>
            </div>
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500 rounded-xl">
              <CheckCircle2 className="h-6 w-6" />
            </div>
          </div>
        </div>
      )}

      {/* Quotation Builder Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-6 space-y-6 text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          <div className="pb-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold text-sm uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-amber-500" />
              <span>{editingQuotation ? `Edit Quotation (${editingQuotation.quotationNo})` : 'New Professional Quotation'}</span>
            </h3>
            <span className="text-[10px] text-slate-400 font-bold">
              {editingQuotation ? editingQuotation.quotationNo : 'QTN-YEAR-XXX auto-generated on save'}
            </span>
          </div>

          {/* 1. Customer & Dates */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-500 dark:text-slate-400">Customer *</label>
                <button
                  type="button"
                  onClick={() => setShowNewCustomerModal(true)}
                  className="text-[11px] font-bold text-amber-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>+ Add New Customer</span>
                </button>
              </div>
              <select
                id="quot-customer-select"
                required
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              >
                <option value="">-- Select Customer --</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.mobile}){c.address ? ` - ${c.address}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Quotation Date *</label>
              <input
                type="date"
                required
                value={quotationDate}
                onChange={(e) => setQuotationDate(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Valid Until *</label>
              <input
                type="date"
                required
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>
          </div>

          {/* 2. Package or Custom Package Selector */}
          <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <Package className="h-4 w-4 text-amber-500" />
                <span>Select Package or Custom Package</span>
              </span>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handlePackageModeSwitch('package')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    packageMode === 'package'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Standard Package
                </button>
                <button
                  type="button"
                  onClick={() => handlePackageModeSwitch('custom_from_pkg')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer flex items-center gap-1 ${
                    packageMode === 'custom_from_pkg'
                      ? 'bg-amber-500 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>Custom From Package</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePackageModeSwitch('custom_new')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    packageMode === 'custom_new'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  + New Custom Package
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {packageMode !== 'custom_new' && (
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    {packageMode === 'package' ? 'Choose Studio Package' : 'Starting Package Template (Original stays unchanged)'}
                  </label>
                  <select
                    value={selectedPackageId}
                    onChange={(e) => handleSelectPackage(e.target.value)}
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                  >
                    <option value="">-- Choose an Active Package --</option>
                    {activePackages.map(pkg => (
                      <option key={pkg.id} value={pkg.id}>
                        {pkg.name} ({pkg.category}) — ₹{pkg.price.toLocaleString('en-IN')}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={packageMode === 'custom_new' ? 'md:col-span-2' : ''}>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  {packageMode === 'package' ? 'Package Title on Quotation' : 'Custom Package Name'}
                </label>
                <input
                  type="text"
                  placeholder="e.g. Custom Wedding & Pre-Wedding Combo"
                  value={packageName}
                  onChange={(e) => setPackageName(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* 3. Services / Line Items Editor */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-amber-500" />
                <span>Services, Quantity &amp; Pricing *</span>
              </h4>
              <button
                type="button"
                onClick={addServiceRow}
                className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Service</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start bg-slate-50 dark:bg-slate-850/60 p-3 rounded-xl border border-slate-200/70 dark:border-slate-800"
                >
                  <div className="md:col-span-3">
                    <label className="block text-[10px] text-slate-400 mb-1">Service Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Drone Photography"
                      value={item.serviceName}
                      onChange={(e) => handleItemChange(idx, 'serviceName', e.target.value)}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-[10px] text-slate-400 mb-1">Description</label>
                    <input
                      type="text"
                      placeholder="Specifications or hours"
                      value={item.description}
                      onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-[10px] text-slate-400 mb-1">Qty</label>
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => handleItemChange(idx, 'quantity', Math.max(1, Number(e.target.value) || 1))}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-slate-400 mb-1">Price (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={item.price}
                      onChange={(e) => handleItemChange(idx, 'price', Math.max(0, Number(e.target.value) || 0))}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-[10px] text-slate-400 mb-1">Total</label>
                    <p className="p-2 font-black text-slate-800 dark:text-white text-xs">
                      ₹{item.total.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="md:col-span-1 flex items-end justify-end pt-4">
                    <button
                      type="button"
                      onClick={() => removeServiceRow(idx)}
                      disabled={items.length <= 1}
                      className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg disabled:opacity-30 cursor-pointer"
                      title="Remove Service"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 4. Totals, Status, Deliverables & Terms */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
            <div className="space-y-4">
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">Included Deliverables</label>
                <textarea
                  rows={2}
                  placeholder="e.g. 1 Karizma Album, 1 Pen Drive, Framed Prints..."
                  value={includedDeliverables}
                  onChange={(e) => setIncludedDeliverables(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-none"
                />
              </div>

              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">Terms &amp; Conditions</label>
                <textarea
                  rows={3}
                  value={termsAndConditions}
                  onChange={(e) => setTermsAndConditions(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">Quotation Status *</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as QuotationStatus)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-bold"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Sent">Sent</option>
                    <option value="Accepted">Accepted</option>
                    <option value="Rejected">Rejected</option>
                    <option value="Expired">Expired</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">Internal Notes</label>
                  <input
                    type="text"
                    placeholder="Event venue or special note"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Pricing Card */}
            <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">
                  Quotation Calculation Summary
                </span>

                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-black text-slate-800 dark:text-white">₹{subtotal.toLocaleString('en-IN')}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 items-center">
                  <label className="text-slate-500">Discount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    max={subtotal}
                    value={discount || ''}
                    onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="0"
                    className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-right font-bold dark:text-white"
                  />
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-700 text-base">
                  <span className="font-black text-slate-800 dark:text-white">Final Amount</span>
                  <span className="font-black text-indigo-600 dark:text-indigo-400">
                    ₹{finalAmount.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 items-center pt-1">
                  <label className="text-slate-500">Advance Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    max={finalAmount}
                    value={advanceAmount || ''}
                    onChange={(e) => setAdvanceAmount(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="0"
                    className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-right font-bold dark:text-white"
                  />
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-700">
                  <span className="font-extrabold text-slate-600 dark:text-slate-300">Remaining Balance</span>
                  <span className="font-black text-amber-600 dark:text-amber-400 text-sm">
                    ₹{remainingBalance.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    resetForm();
                  }}
                  className="px-4 py-2.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="quot-save-btn"
                  type="submit"
                  disabled={loading}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2.5 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Saving...' : editingQuotation ? 'Update Quotation' : 'Save Professional Quotation'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Search & Status Filters */}
      {!showForm && !viewingQuotation && (
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="w-full md:w-96 relative">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search Quote #, Customer, Mobile or Package..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
            {(['All', 'Draft', 'Sent', 'Accepted', 'Rejected', 'Expired'] as const).map(st => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer transition-all ${
                  statusFilter === st
                    ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-800'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Quotations Table */}
      {!showForm && !viewingQuotation && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-semibold">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-850 border-b border-slate-100 dark:border-slate-800 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="px-5 py-4">Quote No &amp; Dates</th>
                  <th className="px-5 py-4">Customer</th>
                  <th className="px-5 py-4">Package / Services</th>
                  <th className="px-5 py-4">Pricing</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Booking Link</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                {filteredQuotations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-slate-400">
                      <FileCheck2 className="h-10 w-10 mx-auto opacity-30 mb-2" />
                      <p className="font-extrabold uppercase text-[10px] tracking-wider">No Quotations Found</p>
                      <p className="text-[11px] opacity-75">Create a quotation from a studio package or build a custom package.</p>
                    </td>
                  </tr>
                ) : (
                  filteredQuotations.map(q => (
                    <tr key={q.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/30 transition-colors">
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="font-mono font-black text-slate-800 dark:text-white block">{q.quotationNo}</span>
                        <span className="text-[10px] text-slate-400 block">
                          Valid: {new Date(q.validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-extrabold text-slate-800 dark:text-white block">{q.customerName}</span>
                        <span className="text-[10px] text-slate-400 block">📞 {q.customerMobile}</span>
                      </td>

                      <td className="px-5 py-4 max-w-[200px]">
                        <span className="font-bold text-slate-800 dark:text-slate-200 block truncate">
                          {q.packageName || 'Custom Services'}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          {q.items?.length || 0} service(s){q.isCustomPackage ? ' • Custom' : ''}
                        </span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="font-black text-slate-800 dark:text-white block">
                          ₹{q.finalAmount.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-amber-500 font-bold block">
                          Bal: ₹{q.remainingBalance.toLocaleString('en-IN')}
                        </span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <select
                          value={q.status}
                          onChange={(e) => handleStatusChange(q, e.target.value as QuotationStatus)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase cursor-pointer ${statusPillClass(q.status)}`}
                        >
                          <option value="Draft">Draft</option>
                          <option value="Sent">Sent</option>
                          <option value="Accepted">Accepted</option>
                          <option value="Rejected">Rejected</option>
                          <option value="Expired">Expired</option>
                        </select>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        {q.linkedOrderId ? (
                          <span className="inline-flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 px-2.5 py-1 rounded-full text-[10px] font-extrabold">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Booked: {q.linkedOrderId}</span>
                          </span>
                        ) : q.status === 'Accepted' ? (
                          <button
                            type="button"
                            onClick={() => openConvertModal(q)}
                            className="inline-flex items-center gap-1 bg-amber-500 hover:bg-amber-600 text-white px-3 py-1 rounded-lg text-[10px] font-extrabold cursor-pointer"
                          >
                            <ShoppingCart className="h-3 w-3" />
                            <span>Create Booking</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400 flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            <span>Accept to Book</span>
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingQuotation(q)}
                            className="p-1.5 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 rounded-lg cursor-pointer"
                            title="Preview / PDF / WhatsApp"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(q)}
                            className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 rounded-lg cursor-pointer"
                            title="Edit Quotation"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(q)}
                            className="p-1.5 bg-red-50 dark:bg-red-950/20 text-red-500 hover:bg-red-100 rounded-lg cursor-pointer"
                            title="Delete Quotation"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Printable Quotation Preview */}
      {viewingQuotation && (
        <QuotationPrintView
          quotation={viewingQuotation}
          settings={settings}
          onClose={() => setViewingQuotation(null)}
        />
      )}

      {/* Quick Add Customer Modal */}
      {showNewCustomerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <UserPlus className="h-4.5 w-4.5 text-amber-500" />
                <span>Add New Customer</span>
              </h3>
              <button onClick={() => setShowNewCustomerModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleQuickAddCustomer} className="space-y-3 text-xs font-semibold">
              <div>
                <label className="block text-slate-500 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="Customer Name"
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  required
                  value={newCustMobile}
                  onChange={(e) => setNewCustMobile(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Email (Optional)</label>
                <input
                  type="email"
                  value={newCustEmail}
                  onChange={(e) => setNewCustEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Address</label>
                <textarea
                  rows={2}
                  value={newCustAddress}
                  onChange={(e) => setNewCustAddress(e.target.value)}
                  placeholder="Khaga, Fatehpur..."
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewCustomerModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCustomer}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {savingCustomer ? 'Saving...' : 'Save & Select'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Convert Accepted Quotation to Booking Modal */}
      {bookingModalQuot && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <ShoppingCart className="h-4.5 w-4.5 text-emerald-500" />
                <span>Convert Quotation to Booking</span>
              </h3>
              <button onClick={() => setBookingModalQuot(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 rounded-xl text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                This will create one official booking in <strong>Orders &amp; Booking</strong> for <strong>{bookingModalQuot.customerName}</strong> (₹{bookingModalQuot.finalAmount.toLocaleString('en-IN')}) and lock {bookingModalQuot.quotationNo} against duplicate bookings.
              </span>
            </div>

            <form onSubmit={handleConvertBooking} className="space-y-3 text-xs font-semibold">
              <div>
                <label className="block text-slate-500 mb-1">Order Category *</label>
                <select
                  value={bookingCategory}
                  onChange={(e) => setBookingCategory(e.target.value as OrderCategory)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                >
                  <option value="studio">Studio Photography</option>
                  <option value="printing">Printing Press</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-500 mb-1">Service Type *</label>
                <input
                  type="text"
                  required
                  value={bookingServiceType}
                  onChange={(e) => setBookingServiceType(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>

              <div>
                <label className="block text-slate-500 mb-1">Expected Delivery Date *</label>
                <input
                  type="date"
                  required
                  value={bookingDeliveryDate}
                  onChange={(e) => setBookingDeliveryDate(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBookingModalQuot(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={convertingBooking}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {convertingBooking ? 'Creating Booking...' : 'Confirm & Create Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
