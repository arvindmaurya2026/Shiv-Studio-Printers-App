import React, { useState, useEffect, useMemo } from 'react';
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
  Send,
  AlertTriangle,
  Layers,
  Filter,
  CheckSquare,
  Square,
  MapPin,
  Calendar,
  Copy,
  BookOpen,
  Briefcase
} from 'lucide-react';
import {
  Quotation,
  QuotationItem,
  QuotationEventItem,
  QuotationStatus,
  Customer,
  StudioPackage,
  BusinessSettings,
  OrderCategory,
  Order,
  PaymentRecord,
  Expense
} from '../types';
import {
  addCustomer,
  addQuotation,
  updateQuotation,
  deleteQuotation,
  convertQuotationToOrder
} from '../dbService';
import QuotationPrintView from './QuotationPrintView';
import QuotationDetailsView from './QuotationDetailsView';

interface QuotationListProps {
  quotations: Quotation[];
  customers: Customer[];
  packages: StudioPackage[];
  orders?: Order[];
  payments?: PaymentRecord[];
  expenses?: Expense[];
  settings: BusinessSettings;
  onRefresh: () => void;
  initialPackageSelection?: { pkg: StudioPackage; customize: boolean } | null;
  onClearInitialPackage?: () => void;
  onBookingCreated?: () => void;
  onNavigateTab?: (tab: string) => void;
}

const ALL_STATUS_FILTERS: readonly ('All' | QuotationStatus)[] = [
  'All',
  'Draft',
  'Sent',
  'Viewed',
  'Countered',
  'Revised',
  'Accepted',
  'Booked',
  'Rejected'
];

const createEmptyItem = (): QuotationItem => ({
  id: `qitem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  serviceName: '',
  description: '',
  quantity: 1,
  price: 0,
  total: 0
});

const createEmptyEvent = (defaultDate: string, defaultLocation = ''): QuotationEventItem => ({
  id: `qevt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  eventName: '',
  date: defaultDate,
  location: defaultLocation
});

const getDefaultValidUntil = (baseDateStr: string) => {
  const d = new Date(baseDateStr || new Date().toISOString().split('T')[0]);
  d.setDate(d.getDate() + 15);
  return d.toISOString().split('T')[0];
};

const getEffectiveStatus = (q: Quotation): QuotationStatus => {
  if (q.linkedOrderId) return 'Booked';
  return q.status;
};

export default function QuotationList({
  quotations,
  customers,
  packages,
  orders = [],
  payments = [],
  expenses = [],
  settings,
  onRefresh,
  initialPackageSelection,
  onClearInitialPackage,
  onBookingCreated,
  onNavigateTab
}: QuotationListProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | QuotationStatus>('All');
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [packageTypeFilter, setPackageTypeFilter] = useState<'all' | 'standard' | 'custom'>('all');
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [dateToFilter, setDateToFilter] = useState('');

  // Multi-select mode
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatusTarget, setBulkStatusTarget] = useState<QuotationStatus>('Sent');

  // Active sub-screens
  const [showForm, setShowForm] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<Quotation | null>(null);
  const [selectedQuotationId, setSelectedQuotationId] = useState<string | null>(null);
  const [printPreviewState, setPrintPreviewState] = useState<{
    quotation: Quotation;
    autoDownloadPdf?: boolean;
    previewLabel?: string;
  } | null>(null);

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
  const [version, setVersion] = useState<number>(1);
  const [eventLocation, setEventLocation] = useState('');
  const [eventSchedule, setEventSchedule] = useState<QuotationEventItem[]>([]);

  // Package / Custom Package Mode
  const [packageMode, setPackageMode] = useState<'package' | 'custom_from_pkg' | 'custom_new'>('package');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [packageName, setPackageName] = useState('');
  const [packageDescription, setPackageDescription] = useState('');
  const [photoVideoDetails, setPhotoVideoDetails] = useState('');
  const [albumDetails, setAlbumDetails] = useState('');
  const [mediaCounts, setMediaCounts] = useState('');
  const [packageDuration, setPackageDuration] = useState('');
  const [otherInclusions, setOtherInclusions] = useState('');
  const [packageFinalPrice, setPackageFinalPrice] = useState<number>(0);
  const [includedDeliverables, setIncludedDeliverables] = useState('');
  const [items, setItems] = useState<QuotationItem[]>([createEmptyItem()]);
  const [discount, setDiscount] = useState<number>(0);
  const [advanceAmount, setAdvanceAmount] = useState<number>(0);
  const [termsAndConditions, setTermsAndConditions] = useState(settings.termsAndConditions || '');
  const [notes, setNotes] = useState('');

  const activePackages = packages.filter(p => p.status === 'Active');

  const selectedQuotation = useMemo(
    () => (selectedQuotationId ? quotations.find(q => q.id === selectedQuotationId) || null : null),
    [quotations, selectedQuotationId]
  );

  const applyPackageSnapshot = (pkg: StudioPackage, customize: boolean) => {
    setSelectedPackageId(pkg.id);
    setPackageMode(customize ? 'custom_from_pkg' : 'package');
    setPackageName(customize ? `${pkg.name} (Custom)` : pkg.name);
    setPackageDescription(pkg.description || '');
    setPhotoVideoDetails(pkg.photoVideoDetails || '');
    setAlbumDetails(pkg.albumDetails || '');
    setMediaCounts(pkg.mediaCounts || '');
    setPackageDuration(pkg.packageDuration || '');
    setOtherInclusions(pkg.otherInclusions || '');
    setPackageFinalPrice(Math.max(0, Number(pkg.price) || 0));
    setIncludedDeliverables(pkg.includedDeliverables || '');
    setTermsAndConditions(pkg.termsAndConditions || settings.termsAndConditions || '');

    const mappedItems: QuotationItem[] = (pkg.includedServices || []).map((srv, idx) => {
      const qty = Math.max(1, Number(srv.quantity) || 1);
      return {
        id: `qitem_${Date.now()}_${idx}`,
        serviceName: srv.serviceName,
        description: srv.description || '',
        quantity: qty,
        price: 0,
        total: 0
      };
    });

    const finalItems = mappedItems.length > 0 ? mappedItems : [
      {
        id: `qitem_${Date.now()}_0`,
        serviceName: pkg.name,
        description: pkg.description || '',
        quantity: 1,
        price: 0,
        total: 0
      }
    ];

    setItems(finalItems);
    setDiscount(0);
  };

  // Handle jump from PackageManager
  useEffect(() => {
    if (initialPackageSelection) {
      resetForm();
      applyPackageSnapshot(initialPackageSelection.pkg, initialPackageSelection.customize);
      setSelectedQuotationId(null);
      setPrintPreviewState(null);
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
    setVersion(1);
    setEventLocation('');
    setEventSchedule([]);
    setPackageMode('package');
    setSelectedPackageId('');
    setPackageName('');
    setPackageDescription('');
    setPhotoVideoDetails('');
    setAlbumDetails('');
    setMediaCounts('');
    setPackageDuration('');
    setOtherInclusions('');
    setPackageFinalPrice(0);
    setIncludedDeliverables('');
    setItems([createEmptyItem()]);
    setDiscount(0);
    setAdvanceAmount(0);
    setTermsAndConditions(settings.termsAndConditions || '');
    setNotes('');
    setError(null);
  };

  const openEditForm = (q: Quotation) => {
    const resolvedMode: 'package' | 'custom_from_pkg' | 'custom_new' =
      q.sourceType === 'package'
        ? 'package'
        : q.sourcePackageId || q.photoVideoDetails || q.albumDetails || q.packageDuration || q.mediaCounts || q.otherInclusions
        ? 'custom_from_pkg'
        : 'custom_new';

    setEditingQuotation(q);
    setSelectedCustomerId(q.customerId);
    setQuotationDate(q.quotationDate);
    setValidUntil(q.validUntil);
    setStatus(q.status);
    setVersion(q.version || 1);
    setEventLocation(q.eventLocation || '');
    setEventSchedule(
      q.eventSchedule && q.eventSchedule.length > 0
        ? q.eventSchedule.map(ev => ({ ...ev }))
        : []
    );
    setPackageMode(resolvedMode);
    setSelectedPackageId(q.sourcePackageId || '');
    setPackageName(q.packageName || '');
    setPackageDescription(q.packageDescription || '');
    setPhotoVideoDetails(q.photoVideoDetails || '');
    setAlbumDetails(q.albumDetails || '');
    setMediaCounts(q.mediaCounts || '');
    setPackageDuration(q.packageDuration || '');
    setOtherInclusions(q.otherInclusions || '');
    setPackageFinalPrice(Math.max(0, Number(q.subtotal) || 0));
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

  const addEventScheduleRow = () => {
    setEventSchedule(prev => [...prev, createEmptyEvent(quotationDate, eventLocation)]);
  };

  const updateEventScheduleRow = (
    idx: number,
    field: 'eventName' | 'date' | 'location',
    value: string
  ) => {
    setEventSchedule(prev =>
      prev.map((ev, i) => (i === idx ? { ...ev, [field]: value } : ev))
    );
  };

  const removeEventScheduleRow = (idx: number) => {
    setEventSchedule(prev => prev.filter((_, i) => i !== idx));
  };

  // Calculations
  const isPackagePriceMode = packageMode !== 'custom_new';
  const subtotal = isPackagePriceMode
    ? Math.max(0, Number(packageFinalPrice) || 0)
    : items.reduce((sum, it) => sum + (Number(it.total) || 0), 0);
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

    const cleanedSchedule = eventSchedule.filter(ev => ev.eventName.trim() !== '');
    const resolvedLocation = eventLocation.trim() || cleanedSchedule[0]?.location || customerObj.address || '';

    const normalizedItems = isPackagePriceMode
      ? validItems.map(it => ({ ...it, price: 0, total: 0 }))
      : validItems;

    setLoading(true);
    try {
      const payload = {
        version: Math.max(1, Number(version) || 1),
        customerId: customerObj.id,
        customerName: customerObj.name,
        customerMobile: customerObj.mobile,
        customerAddress: customerObj.address || '',
        eventLocation: resolvedLocation,
        eventSchedule: cleanedSchedule.length > 0 ? cleanedSchedule : undefined,
        quotationDate,
        validUntil,
        status,
        sourceType: packageMode === 'package' ? ('package' as const) : ('custom' as const),
        sourcePackageId: selectedPackageId || undefined,
        packageName: packageName.trim() || undefined,
        packageDescription: packageDescription.trim() || undefined,
        isCustomPackage: packageMode !== 'package',
        includedDeliverables: includedDeliverables.trim(),
        photoVideoDetails: photoVideoDetails.trim() || undefined,
        albumDetails: albumDetails.trim() || undefined,
        mediaCounts: mediaCounts.trim() || undefined,
        packageDuration: packageDuration.trim() || undefined,
        otherInclusions: otherInclusions.trim() || undefined,
        items: normalizedItems,
        subtotal,
        discount: safeDiscount,
        finalAmount,
        advanceAmount: safeAdvance,
        remainingBalance,
        paymentPlanType: editingQuotation?.paymentPlanType,
        paymentPlan: editingQuotation?.paymentPlan,
        advanceDeductedForPlan: editingQuotation?.advanceDeductedForPlan,
        eventExpenses: editingQuotation?.eventExpenses,
        termsAndConditions: termsAndConditions.trim(),
        notes: notes.trim()
      };

      if (editingQuotation) {
        await updateQuotation(editingQuotation.id, payload);
        setSuccess(`Quotation ${editingQuotation.quotationNo} updated successfully.`);
        setSelectedQuotationId(editingQuotation.id);
      } else {
        const created = await addQuotation(payload);
        setSuccess(`Quotation ${created.quotationNo} created successfully.`);
        setSelectedQuotationId(created.id);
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

  const handleDuplicate = async (q: Quotation) => {
    setError(null);
    setSuccess(null);
    try {
      const today = new Date().toISOString().split('T')[0];
      const duplicated = await addQuotation({
        version: (q.version || 1) + 1,
        customerId: q.customerId,
        customerName: q.customerName,
        customerMobile: q.customerMobile,
        customerAddress: q.customerAddress || '',
        eventLocation: q.eventLocation || '',
        eventSchedule: q.eventSchedule ? q.eventSchedule.map(ev => ({ ...ev })) : undefined,
        quotationDate: today,
        validUntil: getDefaultValidUntil(today),
        status: 'Draft',
        sourceType: q.sourceType,
        sourcePackageId: q.sourcePackageId,
        packageName: q.packageName,
        packageDescription: q.packageDescription,
        isCustomPackage: q.isCustomPackage,
        includedDeliverables: q.includedDeliverables || '',
        photoVideoDetails: q.photoVideoDetails,
        albumDetails: q.albumDetails,
        mediaCounts: q.mediaCounts,
        packageDuration: q.packageDuration,
        otherInclusions: q.otherInclusions,
        items: (q.items || []).map(it => ({ ...it })),
        subtotal: q.subtotal,
        discount: q.discount,
        finalAmount: q.finalAmount,
        advanceAmount: q.advanceAmount,
        remainingBalance: q.remainingBalance,
        paymentPlanType: q.paymentPlanType,
        paymentPlan: q.paymentPlan
          ? q.paymentPlan.map(p => ({ ...p, paidAmount: 0, status: 'Pending' as const }))
          : undefined,
        advanceDeductedForPlan: q.advanceDeductedForPlan,
        eventExpenses: q.eventExpenses ? q.eventExpenses.map(e => ({ ...e })) : undefined,
        termsAndConditions: q.termsAndConditions,
        notes: q.notes ? `${q.notes} (Duplicated from ${q.quotationNo})` : `Duplicated from ${q.quotationNo}`
      });
      setSuccess(`Duplicated ${q.quotationNo} as ${duplicated.quotationNo} (v${duplicated.version || 1}).`);
      setSelectedQuotationId(duplicated.id);
      onRefresh();
    } catch (err: any) {
      setError('Failed to duplicate quotation: ' + err.message);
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
        if (selectedQuotationId === q.id) {
          setSelectedQuotationId(null);
        }
        onRefresh();
      } catch (err: any) {
        setError('Failed to delete quotation: ' + err.message);
      }
    }
  };

  const toggleSelectCard = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleBulkStatusApply = async () => {
    if (selectedIds.length === 0) return;
    setError(null);
    let updatedCount = 0;
    for (const id of selectedIds) {
      const q = quotations.find(item => item.id === id);
      if (q && !q.linkedOrderId) {
        await updateQuotation(q.id, { status: bulkStatusTarget });
        updatedCount++;
      }
    }
    setSuccess(`Updated ${updatedCount} quotation(s) to ${bulkStatusTarget}.`);
    setSelectedIds([]);
    setSelectMode(false);
    onRefresh();
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const deletable = selectedIds
      .map(id => quotations.find(q => q.id === id))
      .filter((q): q is Quotation => Boolean(q && !q.linkedOrderId));
    if (deletable.length === 0) {
      setError('Selected quotations are already booked and cannot be deleted.');
      return;
    }
    if (!window.confirm(`Delete ${deletable.length} selected non-booked quotation(s)?`)) return;
    for (const q of deletable) {
      await deleteQuotation(q.id);
    }
    setSuccess(`Deleted ${deletable.length} quotation(s).`);
    setSelectedIds([]);
    setSelectMode(false);
    onRefresh();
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

  // KPIs
  const totalQuotesValue = quotations.reduce((sum, q) => sum + q.finalAmount, 0);
  const acceptedOrBookedValue = quotations
    .filter(q => {
      const st = getEffectiveStatus(q);
      return st === 'Accepted' || st === 'Booked';
    })
    .reduce((sum, q) => sum + q.finalAmount, 0);
  const activePipelineValue = quotations
    .filter(q => {
      const st = getEffectiveStatus(q);
      return st === 'Draft' || st === 'Sent' || st === 'Viewed' || st === 'Countered' || st === 'Revised';
    })
    .reduce((sum, q) => sum + q.finalAmount, 0);

  const filteredQuotations = quotations.filter(q => {
    const effStatus = getEffectiveStatus(q);
    const term = searchTerm.trim().toLowerCase();
    const eventsText = (q.eventSchedule || []).map(ev => `${ev.eventName} ${ev.location}`).join(' ').toLowerCase();
    const matchesSearch =
      !term ||
      q.quotationNo?.toLowerCase().includes(term) ||
      q.customerName?.toLowerCase().includes(term) ||
      q.customerMobile?.includes(searchTerm) ||
      (q.packageName && q.packageName.toLowerCase().includes(term)) ||
      (q.eventLocation && q.eventLocation.toLowerCase().includes(term)) ||
      (q.customerAddress && q.customerAddress.toLowerCase().includes(term)) ||
      eventsText.includes(term);

    const matchesStatus = statusFilter === 'All' || effStatus === statusFilter;

    const matchesPackageType =
      packageTypeFilter === 'all' ||
      (packageTypeFilter === 'standard' && !q.isCustomPackage) ||
      (packageTypeFilter === 'custom' && q.isCustomPackage);

    const matchesDateFrom = !dateFromFilter || q.quotationDate >= dateFromFilter;
    const matchesDateTo = !dateToFilter || q.quotationDate <= dateToFilter;

    return matchesSearch && matchesStatus && matchesPackageType && matchesDateFrom && matchesDateTo;
  });

  const statusBadgeClass = (st: QuotationStatus) => {
    switch (st) {
      case 'Booked':
        return 'bg-emerald-600 text-white border-emerald-600';
      case 'Accepted':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/60';
      case 'Sent':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/30 dark:text-indigo-400 dark:border-indigo-800/60';
      case 'Viewed':
        return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/30 dark:text-sky-400 dark:border-sky-800/60';
      case 'Countered':
        return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/30 dark:text-orange-400 dark:border-orange-800/60';
      case 'Revised':
        return 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/30 dark:text-purple-400 dark:border-purple-800/60';
      case 'Rejected':
        return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800/60';
      case 'Expired':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/60';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    }
  };

  const activeFiltersCount =
    (packageTypeFilter !== 'all' ? 1 : 0) + (dateFromFilter ? 1 : 0) + (dateToFilter ? 1 : 0);

  return (
    <div className="space-y-6">
      {/* Top Navigation Tabs: Quotations | Bookings | Library */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-3 rounded-2xl">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
          <button
            type="button"
            onClick={() => {
              setSelectedQuotationId(null);
              setPrintPreviewState(null);
              setShowForm(false);
            }}
            className="flex items-center gap-2 px-3.5 sm:px-4 py-2 min-h-[40px] rounded-xl text-xs font-extrabold bg-amber-500 dark:bg-indigo-600 text-white shadow-xs cursor-pointer shrink-0"
          >
            <FileCheck2 className="h-4 w-4" />
            <span>Quotations</span>
            <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[10px]">{quotations.length}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.('orders')}
            className="flex items-center gap-2 px-3.5 sm:px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors shrink-0"
          >
            <Briefcase className="h-4 w-4 text-slate-400" />
            <span>Bookings</span>
            {orders.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px]">
                {orders.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.('packages')}
            className="flex items-center gap-2 px-3.5 sm:px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors shrink-0"
          >
            <BookOpen className="h-4 w-4 text-slate-400" />
            <span>Library</span>
            {packages.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px]">
                {packages.length}
              </span>
            )}
          </button>
        </div>

        <button
          id="toggle-create-quotation-btn"
          type="button"
          onClick={() => {
            if (showForm) {
              setShowForm(false);
              resetForm();
            } else {
              setSelectedQuotationId(null);
              setPrintPreviewState(null);
              resetForm();
              setShowForm(true);
            }
          }}
          className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 min-h-[42px] rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
        >
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span>{showForm ? 'Cancel Quotation' : 'New Quotation'}</span>
        </button>
      </div>

      {/* Feedback */}
      {success && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess(null)} className="font-bold text-sm px-2 cursor-pointer">×</button>
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 text-red-600 dark:text-red-400 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-bold text-sm px-2 cursor-pointer">×</button>
        </div>
      )}

      {/* Print / Client Preview Screen */}
      {printPreviewState && (
        <QuotationPrintView
          quotation={printPreviewState.quotation}
          settings={settings}
          autoDownloadPdf={printPreviewState.autoDownloadPdf}
          previewLabel={printPreviewState.previewLabel}
          onClose={() => setPrintPreviewState(null)}
        />
      )}

      {/* Quotation Details Screen */}
      {!showForm && !printPreviewState && selectedQuotation && (
        <QuotationDetailsView
          quotation={selectedQuotation}
          settings={settings}
          orders={orders}
          payments={payments}
          expenses={expenses}
          onBack={() => setSelectedQuotationId(null)}
          onEdit={(q) => openEditForm(q)}
          onPreviewClient={(q) =>
            setPrintPreviewState({ quotation: q, previewLabel: 'Client Preview' })
          }
          onDownloadPdf={(q) =>
            setPrintPreviewState({ quotation: q, autoDownloadPdf: true, previewLabel: 'PDF Export' })
          }
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
          onStatusChange={handleStatusChange}
          onConvertToBooking={openConvertModal}
          onRefresh={onRefresh}
        />
      )}

      {/* Quotation Builder / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 space-y-5 sm:space-y-6 text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          <div className="pb-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold text-sm uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-amber-500 shrink-0" />
              <span>{editingQuotation ? `Edit Quotation (${editingQuotation.quotationNo})` : 'New Professional Quotation'}</span>
            </h3>
            <span className="text-[10px] text-slate-400 font-bold">
              {editingQuotation ? `${editingQuotation.quotationNo} • v${version}` : 'QTN-YEAR-XXX auto-generated on save'}
            </span>
          </div>

          {/* 1. Customer, Dates, Version & Primary Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="sm:col-span-2 min-w-0">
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

            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Event Location</label>
              <input
                type="text"
                placeholder="City / Venue"
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Version</label>
              <input
                type="number"
                min={1}
                value={version}
                onChange={(e) => setVersion(Math.max(1, Number(e.target.value) || 1))}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-bold"
              />
            </div>
          </div>

          {/* Event Schedule Builder (Optional) */}
          <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-amber-500" />
                <span>Event Schedule (Dates, Events &amp; Venues)</span>
              </span>
              <button
                type="button"
                onClick={addEventScheduleRow}
                className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Event</span>
              </button>
            </div>

            {eventSchedule.length === 0 ? (
              <p className="text-[11px] text-slate-400 font-semibold">
                Optional: Click &ldquo;Add Event&rdquo; to list multi-day ceremonies (e.g. Haldi, Sangeet, Wedding, Reception) with dates and locations.
              </p>
            ) : (
              <div className="space-y-2">
                {eventSchedule.map((ev, idx) => (
                  <div key={ev.id} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Event Name (e.g. Wedding Ceremony)"
                      value={ev.eventName}
                      onChange={(e) => updateEventScheduleRow(idx, 'eventName', e.target.value)}
                      className="md:col-span-5 p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                    <input
                      type="date"
                      value={ev.date}
                      onChange={(e) => updateEventScheduleRow(idx, 'date', e.target.value)}
                      className="md:col-span-3 p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Location / Venue"
                      value={ev.location}
                      onChange={(e) => updateEventScheduleRow(idx, 'location', e.target.value)}
                      className="md:col-span-3 p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => removeEventScheduleRow(idx)}
                      className="md:col-span-1 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer flex justify-center"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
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

            {isPackagePriceMode && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">Single Final Package Price (₹) *</label>
                    <input
                      type="number"
                      min={0}
                      required
                      placeholder="e.g. 45000"
                      value={packageFinalPrice || ''}
                      onChange={(e) => setPackageFinalPrice(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full p-2.5 bg-white dark:bg-slate-900 border border-amber-300 dark:border-indigo-700 rounded-xl dark:text-white font-black"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">Package Duration</label>
                    <input
                      type="text"
                      placeholder="e.g. 2 Days / 1 Full Event"
                      value={packageDuration}
                      onChange={(e) => setPackageDuration(e.target.value)}
                      className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">Number of Photos / Videos / Reels</label>
                    <input
                      type="text"
                      placeholder="e.g. 300 Edited Photos, 1 Full Film, 3 Reels"
                      value={mediaCounts}
                      onChange={(e) => setMediaCounts(e.target.value)}
                      className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">Package Description (Saved in App Details)</label>
                  <input
                    type="text"
                    placeholder="Overall coverage overview..."
                    value={packageDescription}
                    onChange={(e) => setPackageDescription(e.target.value)}
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">Photography &amp; Videography Details</label>
                    <input
                      type="text"
                      placeholder="Candid, Traditional, Drone..."
                      value={photoVideoDetails}
                      onChange={(e) => setPhotoVideoDetails(e.target.value)}
                      className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">Album Details</label>
                    <input
                      type="text"
                      placeholder="12x36 40-Sheet Karizma Album"
                      value={albumDetails}
                      onChange={(e) => setAlbumDetails(e.target.value)}
                      className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">Other Package Inclusions</label>
                    <input
                      type="text"
                      placeholder="Pre-wedding, Pen Drive, Wall Frame..."
                      value={otherInclusions}
                      onChange={(e) => setOtherInclusions(e.target.value)}
                      className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 3. Services / Line Items Editor */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-amber-500" />
                <span>
                  {isPackagePriceMode
                    ? 'Included Package Services (Single Final Package Price Applies) *'
                    : 'Services, Quantity & Pricing *'}
                </span>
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
                  <div className={isPackagePriceMode ? 'md:col-span-4' : 'md:col-span-3'}>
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
                  <div className={isPackagePriceMode ? 'md:col-span-5' : 'md:col-span-4'}>
                    <label className="block text-[10px] text-slate-400 mb-1">Description</label>
                    <input
                      type="text"
                      placeholder="Specifications or hours"
                      value={item.description}
                      onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                  </div>
                  <div className={isPackagePriceMode ? 'md:col-span-2' : 'md:col-span-1'}>
                    <label className="block text-[10px] text-slate-400 mb-1">Qty</label>
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => handleItemChange(idx, 'quantity', Math.max(1, Number(e.target.value) || 1))}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                  </div>
                  {!isPackagePriceMode && (
                    <>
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
                    </>
                  )}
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
                    <option value="Viewed">Viewed</option>
                    <option value="Countered">Countered</option>
                    <option value="Revised">Revised</option>
                    <option value="Accepted">Accepted</option>
                    <option value="Booked">Booked</option>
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
            <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 rounded-2xl space-y-4 flex flex-col justify-between tabular-nums">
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

              <div className="flex flex-col-reverse sm:flex-row gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    resetForm();
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="quot-save-btn"
                  type="submit"
                  disabled={loading}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2.5 min-h-[42px] rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Saving...' : editingQuotation ? 'Update Quotation' : 'Save Professional Quotation'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Quotation List Main Content */}
      {!showForm && !selectedQuotation && !printPreviewState && (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 tabular-nums">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">Total Quoted Value</span>
                <p className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white truncate">₹{totalQuotesValue.toLocaleString('en-IN')}</p>
                <span className="text-[10px] text-indigo-500 font-bold block">{quotations.length} quotations</span>
              </div>
              <div className="p-2.5 sm:p-3 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-500 rounded-xl shrink-0">
                <FileCheck2 className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">Active Proposals</span>
                <p className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400 truncate">₹{activePipelineValue.toLocaleString('en-IN')}</p>
                <span className="text-[10px] text-amber-500 font-bold block">
                  {quotations.filter(q => {
                    const st = getEffectiveStatus(q);
                    return st === 'Draft' || st === 'Sent' || st === 'Viewed' || st === 'Countered' || st === 'Revised';
                  }).length} in quotation pipeline
                </span>
              </div>
              <div className="p-2.5 sm:p-3 bg-amber-50 dark:bg-amber-950/30 text-amber-500 rounded-xl shrink-0">
                <Send className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">Accepted &amp; Booked</span>
                <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 truncate">₹{acceptedOrBookedValue.toLocaleString('en-IN')}</p>
                <span className="text-[10px] text-emerald-500 font-bold block">
                  {quotations.filter(q => {
                    const st = getEffectiveStatus(q);
                    return st === 'Accepted' || st === 'Booked';
                  }).length} confirmed deals
                </span>
              </div>
              <div className="p-2.5 sm:p-3 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500 rounded-xl shrink-0">
                <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
            </div>
          </div>

          {/* Search, Filter Button, Select Button & Status Filter Pills */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="flex-1 relative min-w-0">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search Quote #, Customer, Event, Location or Package..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowFiltersPanel(prev => !prev)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                    showFiltersPanel || activeFiltersCount > 0
                      ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                      : 'bg-slate-50 dark:bg-slate-850 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <Filter className="h-3.5 w-3.5" />
                  <span>Filter{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectMode(prev => !prev);
                    setSelectedIds([]);
                  }}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                    selectMode
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-slate-50 dark:bg-slate-850 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>{selectMode ? 'Done Selecting' : 'Select'}</span>
                </button>
              </div>
            </div>

            {/* Collapsible Advanced Filters */}
            {showFiltersPanel && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Package Type</label>
                  <select
                    value={packageTypeFilter}
                    onChange={(e) => setPackageTypeFilter(e.target.value as 'all' | 'standard' | 'custom')}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-semibold"
                  >
                    <option value="all">All Packages</option>
                    <option value="standard">Standard Packages</option>
                    <option value="custom">Custom Packages</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">From Date</label>
                  <input
                    type="date"
                    value={dateFromFilter}
                    onChange={(e) => setDateFromFilter(e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">To Date</label>
                  <input
                    type="date"
                    value={dateToFilter}
                    onChange={(e) => setDateToFilter(e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => {
                      setPackageTypeFilter('all');
                      setDateFromFilter('');
                      setDateToFilter('');
                    }}
                    className="w-full p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              </div>
            )}

            {/* Status Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {ALL_STATUS_FILTERS.map(st => {
                const count =
                  st === 'All'
                    ? quotations.length
                    : quotations.filter(q => getEffectiveStatus(q) === st).length;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer transition-all flex items-center gap-1.5 ${
                      statusFilter === st
                        ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-850 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <span>{st}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${statusFilter === st ? 'bg-white/20' : 'bg-slate-200/70 dark:bg-slate-800'}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Bulk Selection Toolbar */}
            {selectMode && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        selectedIds.length === filteredQuotations.length
                          ? []
                          : filteredQuotations.map(q => q.id)
                      )
                    }
                    className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    {selectedIds.length === filteredQuotations.length ? 'Deselect All' : 'Select All Visible'}
                  </button>
                  <span className="font-semibold text-slate-500">
                    {selectedIds.length} selected
                  </span>
                </div>

                {selectedIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={bulkStatusTarget}
                      onChange={(e) => setBulkStatusTarget(e.target.value as QuotationStatus)}
                      className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 font-bold dark:text-white"
                    >
                      <option value="Draft">Draft</option>
                      <option value="Sent">Sent</option>
                      <option value="Viewed">Viewed</option>
                      <option value="Countered">Countered</option>
                      <option value="Revised">Revised</option>
                      <option value="Accepted">Accepted</option>
                      <option value="Rejected">Rejected</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleBulkStatusApply}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                    >
                      Apply Status
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkDelete}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                    >
                      Delete Selected
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quotation Cards Grid */}
          {filteredQuotations.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-12 text-center text-slate-400">
              <FileCheck2 className="h-10 w-10 mx-auto opacity-30 mb-2" />
              <p className="font-extrabold uppercase text-xs tracking-wider">No Quotations Found</p>
              <p className="text-xs opacity-75 mt-1">
                Try adjusting your search or filter criteria, or create a new quotation.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredQuotations.map(q => {
                const effStatus = getEffectiveStatus(q);
                const isSelected = selectedIds.includes(q.id);
                const primaryEvent = q.eventSchedule?.[0];
                const eventTitle =
                  primaryEvent?.eventName || q.packageName || q.items?.[0]?.serviceName || 'Custom Services';
                const eventCount = q.eventSchedule?.length || 0;
                const resolvedLocation =
                  q.eventLocation || primaryEvent?.location || q.customerAddress || 'Location not specified';

                return (
                  <div
                    key={q.id}
                    onClick={() => {
                      if (selectMode) {
                        toggleSelectCard(q.id);
                      } else {
                        setSelectedQuotationId(q.id);
                      }
                    }}
                    className={`group bg-white dark:bg-slate-900 border rounded-2xl p-5 space-y-4 cursor-pointer transition-all hover:shadow-md ${
                      isSelected
                        ? 'border-amber-500 ring-2 ring-amber-500/20 dark:border-indigo-500'
                        : 'border-slate-200/80 dark:border-slate-800/80 hover:border-amber-300 dark:hover:border-indigo-700'
                    }`}
                  >
                    {/* Card Top: Customer Name, Quote No, Version & Status */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          {selectMode && (
                            <span className="text-amber-500 dark:text-indigo-400 shrink-0">
                              {isSelected ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
                            </span>
                          )}
                          <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                            {q.customerName}
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            {q.quotationNo}
                          </span>
                          <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                            v{q.version || 1}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border shrink-0 ${statusBadgeClass(effStatus)}`}
                      >
                        {effStatus}
                      </span>
                    </div>

                    {/* Event Details & Location */}
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-850/70 border border-slate-200/60 dark:border-slate-800 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-800 dark:text-slate-100 truncate">
                          {eventTitle}
                        </span>
                        {eventCount > 1 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100/70 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 shrink-0">
                            +{eventCount - 1} more
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 truncate max-w-[60%]">
                          <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{resolvedLocation}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            {new Date(primaryEvent?.date || q.quotationDate).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric'
                            })}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Total Amount & Card Actions */}
                    <div className="flex items-end justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                          Total Amount
                        </span>
                        <p className="text-lg font-black text-slate-900 dark:text-white leading-tight">
                          ₹{q.finalAmount.toLocaleString('en-IN')}
                        </p>
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          {q.linkedOrderId
                            ? `Booking: ${q.linkedOrderId}`
                            : `Valid till ${new Date(q.validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}
                        </span>
                      </div>

                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!q.linkedOrderId && effStatus === 'Accepted' && (
                          <button
                            type="button"
                            onClick={() => openConvertModal(q)}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-extrabold flex items-center gap-1 cursor-pointer"
                            title="Create Booking"
                          >
                            <ShoppingCart className="h-3 w-3" />
                            <span>Book</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrintPreviewState({ quotation: q, previewLabel: 'Client Preview' })}
                          className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 cursor-pointer"
                          title="Preview as Client / PDF"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(q)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                          title="Duplicate"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditForm(q)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                          title="Edit"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(q)}
                          className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/20 text-red-500 hover:bg-red-100 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Quick Add Customer Modal */}
      {showNewCustomerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <UserPlus className="h-4.5 w-4.5 text-amber-500 shrink-0" />
                <span>Add New Customer</span>
              </h3>
              <button type="button" onClick={() => setShowNewCustomerModal(false)} className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer">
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
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewCustomerModal(false)}
                  className="w-full sm:w-auto px-4 py-2 min-h-[40px] bg-slate-100 dark:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCustomer}
                  className="w-full sm:w-auto px-5 py-2 min-h-[40px] bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <ShoppingCart className="h-4.5 w-4.5 text-emerald-500 shrink-0" />
                <span>Convert Quotation to Booking</span>
              </h3>
              <button type="button" onClick={() => setBookingModalQuot(null)} className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer">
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

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBookingModalQuot(null)}
                  className="w-full sm:w-auto px-4 py-2 min-h-[40px] bg-slate-100 dark:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={convertingBooking}
                  className="w-full sm:w-auto px-5 py-2 min-h-[40px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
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
