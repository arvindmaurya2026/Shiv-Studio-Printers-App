import React, { useState, useEffect } from 'react';
import { 
  X, 
  User, 
  Phone, 
  MapPin, 
  Camera, 
  Printer, 
  Coins, 
  Calendar, 
  UserPlus,
  PlusCircle,
  FileText,
  Package as PackageIcon,
  Plus,
  Trash2,
  RefreshCw
} from 'lucide-react';
import {
  Customer,
  Order,
  OrderCategory,
  OrderStatus,
  StudioPackage,
  PackageServiceItem,
  InstallmentPlanType,
  QuotationInstallment
} from '../types';
import { addOrder, updateOrder } from '../dbService';
import InstallmentPlanEditor from './InstallmentPlanEditor';
import {
  buildStandard504010Plan,
  getAdvanceBeforeInstallments,
  sanitizeInstallmentForStorage,
  validateCustomInstallments
} from '../utils/installmentUtils';

interface OrderFormProps {
  customers: Customer[];
  packages?: StudioPackage[];
  editingOrder: Order | null;
  onClose: () => void;
  onRefresh: () => void;
  onAddCustomerRedirect: () => void;
}

const STUDIO_SERVICES = [
  'Wedding Photography',
  'Pre-Wedding',
  'Birthday Events',
  'Passport Photos',
  'Album Orders',
  'Photo Frame Orders'
];

const PRINTING_SERVICES = [
  'Visiting Cards',
  'Wedding Cards',
  'Pamphlets',
  'Xerox',
  'Lamination',
  'Sublimation Print'
];

export default function OrderForm({ 
  customers, 
  packages = [],
  editingOrder, 
  onClose, 
  onRefresh,
  onAddCustomerRedirect
}: OrderFormProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [category, setCategory] = useState<OrderCategory>('studio');
  const [serviceType, setServiceType] = useState('');
  const [details, setDetails] = useState('');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().split('T')[0]);
  const [deliveryDate, setDeliveryDate] = useState('');
  const [totalAmount, setTotalAmount] = useState<number>(0);
  const [advancePayment, setAdvancePayment] = useState<number>(0);
  const [status, setStatus] = useState<OrderStatus>('Pending');
  const [notes, setNotes] = useState('');

  // Optional Package Selection Snapshot State
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [packageName, setPackageName] = useState('');
  const [packagePrice, setPackagePrice] = useState<number>(0);
  const [packageDescription, setPackageDescription] = useState('');
  const [packageServices, setPackageServices] = useState<PackageServiceItem[]>([]);
  const [packageDeliverables, setPackageDeliverables] = useState('');
  const [photoVideoDetails, setPhotoVideoDetails] = useState('');
  const [albumDetails, setAlbumDetails] = useState('');
  const [mediaCounts, setMediaCounts] = useState('');
  const [packageDuration, setPackageDuration] = useState('');
  const [otherInclusions, setOtherInclusions] = useState('');

  // Optional Installment Plan State
  const [installmentPlanType, setInstallmentPlanType] = useState<InstallmentPlanType>('none');
  const [installments, setInstallments] = useState<QuotationInstallment[]>([]);

  const activePackages = packages.filter(p => p.status === 'Active');

  const formatPackageSpecs = (
    pkgName: string,
    srvList: PackageServiceItem[],
    deliverables: string,
    duration?: string
  ) => {
    const servicesText = srvList
      .filter(s => s.serviceName.trim() !== '')
      .map(s => `${s.serviceName}${s.quantity > 1 ? ` (Qty: ${s.quantity})` : ''}`)
      .join(', ');
    return [
      pkgName ? `Package: ${pkgName}` : '',
      servicesText ? `Includes: ${servicesText}` : '',
      duration ? `Duration: ${duration}` : '',
      deliverables ? `Deliverables: ${deliverables}` : ''
    ]
      .filter(Boolean)
      .join(' | ');
  };

  // Hydrate fields if editing
  useEffect(() => {
    if (editingOrder) {
      setSelectedCustomerId(editingOrder.customerId);
      setCategory(editingOrder.category);
      setServiceType(editingOrder.serviceType);
      setDetails(editingOrder.details);
      setOrderDate(editingOrder.orderDate);
      setDeliveryDate(editingOrder.deliveryDate);
      setTotalAmount(editingOrder.totalAmount);
      setAdvancePayment(editingOrder.advancePayment);
      setStatus(editingOrder.status);
      setNotes(editingOrder.notes || '');
      // Preserve saved package snapshot rather than re-reading live package catalog
      setSelectedPackageId(editingOrder.packageId || '');
      setPackageName(editingOrder.packageName || '');
      setPackagePrice(editingOrder.packagePrice ?? editingOrder.totalAmount ?? 0);
      setPackageDescription(editingOrder.packageDescription || '');
      setPackageServices(
        editingOrder.packageServices ? editingOrder.packageServices.map(s => ({ ...s, price: 0 })) : []
      );
      setPackageDeliverables(editingOrder.packageDeliverables || '');
      setPhotoVideoDetails(editingOrder.photoVideoDetails || '');
      setAlbumDetails(editingOrder.albumDetails || '');
      setMediaCounts(editingOrder.mediaCounts || '');
      setPackageDuration(editingOrder.packageDuration || '');
      setOtherInclusions(editingOrder.otherInclusions || '');
      setInstallmentPlanType(
        editingOrder.installmentPlanType ||
          (editingOrder.installments && editingOrder.installments.length > 0 ? 'custom' : 'none')
      );
      setInstallments(
        editingOrder.installments
          ? editingOrder.installments.map(sanitizeInstallmentForStorage)
          : []
      );
    } else {
      // Set default service type
      setServiceType(STUDIO_SERVICES[0]);
      // Set default delivery date to today + 5 days
      const defDelivery = new Date();
      defDelivery.setDate(defDelivery.getDate() + 5);
      setDeliveryDate(defDelivery.toISOString().split('T')[0]);
      setSelectedPackageId('');
      setPackageName('');
      setPackagePrice(0);
      setPackageDescription('');
      setPackageServices([]);
      setPackageDeliverables('');
      setPhotoVideoDetails('');
      setAlbumDetails('');
      setMediaCounts('');
      setPackageDuration('');
      setOtherInclusions('');
      setInstallmentPlanType('none');
      setInstallments([]);
    }
  }, [editingOrder]);

  // Keep Standard 50-40-10 amounts synchronized when Total Amount or Advance changes
  useEffect(() => {
    if (installmentPlanType === 'standard_50_40_10') {
      setInstallments(prev =>
        buildStandard504010Plan({
          totalAmount,
          advancePaid: advancePayment,
          existingInstallments: prev,
          defaultDueDates: [deliveryDate, deliveryDate, deliveryDate]
        })
      );
    }
  }, [installmentPlanType, totalAmount, advancePayment]);

  // Adjust serviceType if category changes
  const handleCategoryChange = (cat: OrderCategory) => {
    setCategory(cat);
    if (cat === 'studio') {
      setServiceType(STUDIO_SERVICES[0]);
    } else {
      setServiceType(PRINTING_SERVICES[0]);
    }
  };

  const handlePackageSelect = (pkgId: string) => {
    setSelectedPackageId(pkgId);
    if (!pkgId) {
      setPackageName('');
      setPackagePrice(0);
      setPackageDescription('');
      setPackageServices([]);
      setPackageDeliverables('');
      setPhotoVideoDetails('');
      setAlbumDetails('');
      setMediaCounts('');
      setPackageDuration('');
      setOtherInclusions('');
      return;
    }

    const pkg = packages.find(p => p.id === pkgId);
    if (!pkg) return;

    const clonedServices: PackageServiceItem[] =
      pkg.includedServices && pkg.includedServices.length > 0
        ? pkg.includedServices.map((s, idx) => ({
            id: s.id || `ord_srv_${Date.now()}_${idx}`,
            serviceName: s.serviceName,
            description: s.description || '',
            quantity: Math.max(1, Number(s.quantity) || 1),
            price: 0
          }))
        : [
            {
              id: `ord_srv_${Date.now()}_0`,
              serviceName: pkg.name,
              description: pkg.description || '',
              quantity: 1,
              price: 0
            }
          ];

    const resolvedPrice = Math.max(0, Number(pkg.price) || 0);
    const deliverables = pkg.includedDeliverables || '';

    setPackageName(pkg.name);
    setPackagePrice(resolvedPrice);
    setPackageDescription(pkg.description || '');
    setPackageServices(clonedServices);
    setPackageDeliverables(deliverables);
    setPhotoVideoDetails(pkg.photoVideoDetails || '');
    setAlbumDetails(pkg.albumDetails || '');
    setMediaCounts(pkg.mediaCounts || '');
    setPackageDuration(pkg.packageDuration || '');
    setOtherInclusions(pkg.otherInclusions || '');
    setCategory('studio');

    // Match closest studio service category button without restricting manual override
    const haystack = `${pkg.name} ${pkg.category}`.toLowerCase();
    if (haystack.includes('pre-wedding') || haystack.includes('pre wedding')) {
      setServiceType('Pre-Wedding');
    } else if (haystack.includes('birthday')) {
      setServiceType('Birthday Events');
    } else if (haystack.includes('album')) {
      setServiceType('Album Orders');
    } else if (haystack.includes('frame')) {
      setServiceType('Photo Frame Orders');
    } else if (haystack.includes('wedding')) {
      setServiceType('Wedding Photography');
    } else if (!STUDIO_SERVICES.includes(serviceType)) {
      setServiceType(STUDIO_SERVICES[0]);
    }

    setTotalAmount(resolvedPrice);
    setDetails(formatPackageSpecs(pkg.name, clonedServices, deliverables, pkg.packageDuration));
  };

  const handlePackageServiceChange = (
    idx: number,
    field: 'serviceName' | 'description' | 'quantity',
    value: string | number
  ) => {
    const updatedList = packageServices.map((srv, i) => {
      if (i !== idx) return srv;
      if (field === 'quantity') {
        return { ...srv, quantity: Math.max(1, Number(value) || 1) };
      }
      return { ...srv, [field]: String(value) };
    });
    setPackageServices(updatedList);
  };

  const addPackageServiceRow = () => {
    setPackageServices(prev => [
      ...prev,
      {
        id: `ord_srv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        serviceName: '',
        description: '',
        quantity: 1,
        price: 0
      }
    ]);
  };

  const removePackageServiceRow = (idx: number) => {
    setPackageServices(prev => prev.filter((_, i) => i !== idx));
  };

  const balancePayment = Math.max(0, totalAmount - advancePayment);
  const advanceForCustomPlan = getAdvanceBeforeInstallments(
    advancePayment,
    editingOrder?.installments,
    installmentPlanType
  );
  const customTargetBalance = Math.max(0, totalAmount - advanceForCustomPlan);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedCustomerId) {
      setError('Please select a customer or add one first.');
      return;
    }

    if (!serviceType) {
      setError('Please select a service type.');
      return;
    }

    if (!deliveryDate) {
      setError('Please specify a delivery date.');
      return;
    }

    if (installmentPlanType === 'custom') {
      const validation = validateCustomInstallments(installments, customTargetBalance);
      if (!validation.valid) {
        setError(validation.error || 'Custom installment amounts must match the remaining balance.');
        return;
      }
    }

    setLoading(true);

    const selectedCust = customers.find(c => c.id === selectedCustomerId);
    if (!selectedCust) {
      setError('Selected customer could not be found.');
      setLoading(false);
      return;
    }

    const cleanedServices = packageServices
      .filter(s => s.serviceName.trim() !== '')
      .map(s => ({ ...s, price: 0 }));
    const hasPackageData = Boolean(selectedPackageId || packageName.trim() || cleanedServices.length > 0);

    const sanitizedInstallments =
      installmentPlanType === 'none'
        ? []
        : installmentPlanType === 'standard_50_40_10'
        ? buildStandard504010Plan({
            totalAmount,
            advancePaid: advancePayment,
            existingInstallments: installments,
            defaultDueDates: [deliveryDate, deliveryDate, deliveryDate]
          })
        : installments.map(sanitizeInstallmentForStorage);

    const orderData: Omit<Order, 'id' | 'orderId' | 'createdAt'> = {
      customerId: selectedCustomerId,
      customerName: selectedCust.name,
      customerMobile: selectedCust.mobile,
      customerAddress: selectedCust.address,
      category,
      serviceType,
      details,
      orderDate,
      deliveryDate,
      totalAmount,
      advancePayment,
      balancePayment,
      status,
      notes,
      installmentPlanType,
      installments: sanitizedInstallments,
      advanceDeductedForPlan: installmentPlanType === 'custom' ? advanceForCustomPlan : 0,
      ...(hasPackageData
        ? {
            packageId: selectedPackageId || undefined,
            packageName: packageName.trim(),
            packagePrice: Number(packagePrice) || totalAmount,
            packageDescription: packageDescription.trim(),
            packageServices: cleanedServices,
            packageDeliverables: packageDeliverables.trim(),
            photoVideoDetails: photoVideoDetails.trim(),
            albumDetails: albumDetails.trim(),
            mediaCounts: mediaCounts.trim(),
            packageDuration: packageDuration.trim(),
            otherInclusions: otherInclusions.trim()
          }
        : editingOrder && (editingOrder.packageId || editingOrder.packageName)
        ? {
            packageId: '',
            packageName: '',
            packagePrice: 0,
            packageDescription: '',
            packageServices: [],
            packageDeliverables: '',
            photoVideoDetails: '',
            albumDetails: '',
            mediaCounts: '',
            packageDuration: '',
            otherInclusions: ''
          }
        : {})
    };

    try {
      if (editingOrder) {
        await updateOrder(editingOrder.id, orderData);
      } else {
        await addOrder(orderData);
      }
      onRefresh();
      onClose();
    } catch (err: any) {
      setError('Error saving order: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="order-form-panel" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xl transition-colors">
      
      {/* Header */}
      <div className="bg-linear-to-r from-amber-500 via-orange-500 to-indigo-600 px-4 sm:px-6 py-4 text-white flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-black uppercase tracking-wider truncate">
            {editingOrder ? `Edit Booking (${editingOrder.orderId})` : 'New Booking Order'}
          </h2>
          <p className="text-[10px] text-amber-100 tracking-wide font-medium">Shiv Studio &amp; Printers Order Management System</p>
        </div>
        <button 
          id="close-order-form-btn"
          onClick={onClose} 
          className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-lg text-white transition-colors shrink-0 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 sm:space-y-6 text-xs font-semibold text-slate-700 dark:text-slate-300">
        
        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 text-red-600 dark:text-red-400 rounded-xl">
            {error}
          </div>
        )}

        {/* 1. Customer Selection */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs uppercase font-extrabold tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
              <User className="h-4.5 w-4.5 text-amber-500 shrink-0" />
              <span>Customer Information *</span>
            </h3>
            <button
              id="inline-add-customer-btn"
              type="button"
              onClick={onAddCustomerRedirect}
              className="text-[10px] font-bold text-amber-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Register New Customer</span>
            </button>
          </div>

          <div className="relative">
            <select
              id="form-customer-select"
              required
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full p-3 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white appearance-none cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-amber-500"
            >
              <option value="">-- Choose Registered Customer --</option>
              {customers.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.mobile}) {c.address ? `- ${c.address}` : ''}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400">
              ▼
            </div>
          </div>
        </div>

        {/* 1b. Optional Package Selection */}
        <div className="space-y-3 bg-slate-50/70 dark:bg-slate-850/40 p-3.5 sm:p-4 rounded-2xl border border-slate-200/70 dark:border-slate-800/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs uppercase font-extrabold tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
              <PackageIcon className="h-4.5 w-4.5 text-amber-500 shrink-0" />
              <span>Select Studio Package (Optional)</span>
            </h3>
            <span className="text-[10px] font-bold text-slate-400">
              Leave blank for manual entry
            </span>
          </div>

          <div className="relative">
            <select
              id="form-package-select"
              value={selectedPackageId}
              onChange={(e) => handlePackageSelect(e.target.value)}
              className="w-full p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white appearance-none cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-amber-500"
            >
              <option value="">-- No Package (Manual Entry) --</option>
              {selectedPackageId && !activePackages.some(p => p.id === selectedPackageId) && (
                <option value={selectedPackageId}>
                  {packageName || 'Saved Package'} — ₹{(packagePrice || totalAmount).toLocaleString('en-IN')} (Saved)
                </option>
              )}
              {activePackages.map(pkg => (
                <option key={pkg.id} value={pkg.id}>
                  {pkg.name} ({pkg.category}) — ₹{pkg.price.toLocaleString('en-IN')}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400">
              ▼
            </div>
          </div>

          {(selectedPackageId || packageName || packageServices.length > 0) && (
            <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                    Package Name (Editable)
                  </label>
                  <input
                    id="form-package-name"
                    type="text"
                    value={packageName}
                    onChange={(e) => setPackageName(e.target.value)}
                    placeholder="Package name for this booking"
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                    Final Package Price (₹)
                  </label>
                  <input
                    id="form-package-price"
                    type="number"
                    min={0}
                    value={packagePrice || ''}
                    onChange={(e) => {
                      const val = Math.max(0, parseFloat(e.target.value) || 0);
                      setPackagePrice(val);
                      setTotalAmount(val);
                    }}
                    placeholder="₹0"
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-black dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                    Photography &amp; Videography Details
                  </label>
                  <input
                    type="text"
                    value={photoVideoDetails}
                    onChange={(e) => setPhotoVideoDetails(e.target.value)}
                    placeholder="Candid, Traditional, Cinematography, Drone..."
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                    Album Details
                  </label>
                  <input
                    type="text"
                    value={albumDetails}
                    onChange={(e) => setAlbumDetails(e.target.value)}
                    placeholder="e.g. 12x36 Karizma Album"
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                    Photos, Videos &amp; Reels Count
                  </label>
                  <input
                    type="text"
                    value={mediaCounts}
                    onChange={(e) => setMediaCounts(e.target.value)}
                    placeholder="e.g. 500 Photos, 1 Highlight Video, 2 Reels"
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                    Package Duration
                  </label>
                  <input
                    type="text"
                    value={packageDuration}
                    onChange={(e) => setPackageDuration(e.target.value)}
                    placeholder="e.g. 2-Day Coverage"
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                    Important Deliverables
                  </label>
                  <input
                    id="form-package-deliverables"
                    type="text"
                    value={packageDeliverables}
                    onChange={(e) => setPackageDeliverables(e.target.value)}
                    placeholder="e.g. 12×36 Album, 1 Highlight Video"
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                    Other Package Inclusions
                  </label>
                  <input
                    type="text"
                    value={otherInclusions}
                    onChange={(e) => setOtherInclusions(e.target.value)}
                    placeholder="e.g. USB Drive, Framed Portraits"
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] uppercase font-extrabold text-slate-500 dark:text-slate-400">
                    Included Package Services (Editable)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetails(formatPackageSpecs(packageName, packageServices, packageDeliverables, packageDuration))}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Sync to Specifications</span>
                    </button>
                    <button
                      type="button"
                      onClick={addPackageServiceRow}
                      className="inline-flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Service</span>
                    </button>
                  </div>
                </div>

                {packageServices.map((srv, idx) => (
                  <div
                    key={srv.id || idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800"
                  >
                    <input
                      type="text"
                      placeholder="Service Name"
                      value={srv.serviceName}
                      onChange={(e) => handlePackageServiceChange(idx, 'serviceName', e.target.value)}
                      className="sm:col-span-5 p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg text-xs dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Description / Specs"
                      value={srv.description}
                      onChange={(e) => handlePackageServiceChange(idx, 'description', e.target.value)}
                      className="sm:col-span-5 p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg text-xs dark:text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Qty"
                      value={srv.quantity}
                      onChange={(e) => handlePackageServiceChange(idx, 'quantity', e.target.value)}
                      className="sm:col-span-1 p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-center dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => removePackageServiceRow(idx)}
                      className="sm:col-span-1 p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer flex justify-center"
                      title="Remove Service"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 2. Order Classification */}
        <div className="space-y-3">
          <h3 className="text-xs uppercase font-extrabold tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
            <PlusCircle className="h-4.5 w-4.5 text-amber-500" />
            <span>Select Service Classification *</span>
          </h3>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <button
              id="cat-studio-btn"
              type="button"
              onClick={() => handleCategoryChange('studio')}
              className={`p-3 sm:p-3.5 rounded-xl border flex flex-col items-center justify-center text-center gap-1.5 min-h-[44px] transition-all font-extrabold cursor-pointer ${
                category === 'studio'
                  ? 'bg-amber-500 text-white border-amber-500 shadow-md'
                  : 'bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Camera className="h-5.5 w-5.5" />
              <span>Studio Services</span>
            </button>
            <button
              id="cat-printing-btn"
              type="button"
              onClick={() => handleCategoryChange('printing')}
              className={`p-3 sm:p-3.5 rounded-xl border flex flex-col items-center justify-center text-center gap-1.5 min-h-[44px] transition-all font-extrabold cursor-pointer ${
                category === 'printing'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
                  : 'bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Printer className="h-5.5 w-5.5" />
              <span>Printing Press</span>
            </button>
          </div>
        </div>

        {/* 3. Service Sub-type */}
        <div className="space-y-3">
          <label className="block text-slate-500 dark:text-slate-400">Service Category Type *</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {(category === 'studio' ? STUDIO_SERVICES : PRINTING_SERVICES).map((service) => (
              <button
                id={`service-${service.replace(/\s+/g, '-').toLowerCase()}`}
                key={service}
                type="button"
                onClick={() => setServiceType(service)}
                className={`p-2.5 min-h-[42px] rounded-xl text-xs border font-extrabold text-center truncate cursor-pointer ${
                  serviceType === service
                    ? 'bg-slate-800 dark:bg-white text-white dark:text-slate-900 border-slate-850 dark:border-white shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-850/50 border-slate-200/60 dark:border-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {service}
              </button>
            ))}
          </div>
        </div>

        {/* 4. Service Details Specification */}
        <div className="space-y-2">
          <label className="block text-slate-500 dark:text-slate-400">
            Order Specifications &amp; Dimensions *
          </label>
          <textarea
            id="form-order-details"
            required
            rows={3}
            placeholder="e.g. Card size: 300 GSM Matte finish, quantity: 500, photo album style: glossy 30 pages..."
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            className="w-full p-3 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-none"
          />
        </div>

        {/* 5. Schedule & Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              <span>Booking Order Date</span>
            </label>
            <input
              id="form-order-date"
              type="date"
              required
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>
          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              <span>Expected Delivery Date *</span>
            </label>
            <input
              id="form-delivery-date"
              type="date"
              required
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>
        </div>

        {/* 6. Pricing and Payments */}
        <div className="bg-slate-50 dark:bg-slate-850 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-800/60 space-y-4">
          <h3 className="text-xs uppercase font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
            <Coins className="h-4.5 w-4.5 text-amber-500" />
            <span>Pricing &amp; Advanced Payments</span>
          </h3>
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Total Amount (INR) *</label>
              <input
                id="form-total-amount"
                type="number"
                min={0}
                required
                value={totalAmount || ''}
                onChange={(e) => setTotalAmount(parseFloat(e.target.value) || 0)}
                placeholder="₹0"
                className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-xl font-bold dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Advance Payment (INR)</label>
              <input
                id="form-advance-payment"
                type="number"
                min={0}
                value={advancePayment || ''}
                onChange={(e) => setAdvancePayment(parseFloat(e.target.value) || 0)}
                placeholder="₹0"
                className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-xl font-bold dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Balance Due (Auto-calculated)</label>
              <div className="w-full p-2.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-black text-amber-600 dark:text-amber-400 text-sm">
                ₹{balancePayment.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>

        {/* 6b. Optional Installment Payment Plan */}
        <InstallmentPlanEditor
          planType={installmentPlanType}
          installments={installments}
          totalAmount={totalAmount}
          advancePaid={
            installmentPlanType === 'standard_50_40_10'
              ? advancePayment
              : advanceForCustomPlan
          }
          defaultDueDate={deliveryDate}
          allowNone={true}
          onChange={(nextType, nextList) => {
            setInstallmentPlanType(nextType);
            setInstallments(nextList);
          }}
        />

        {/* 7. Status & Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1">Production Stage Status *</label>
            <select
              id="form-order-status"
              required
              value={status}
              onChange={(e) => setStatus(e.target.value as OrderStatus)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white appearance-none cursor-pointer"
            >
              <option value="Pending">🔴 Pending / Draft</option>
              <option value="Processing">🟡 Processing / Active Production</option>
              <option value="Ready">🔵 Ready for Collection</option>
              <option value="Delivered">🟢 Delivered &amp; Closed</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1">Administrative Notes</label>
            <input
              id="form-order-notes"
              type="text"
              placeholder="e.g. Paid via PhonePe, urgent wedding booklet..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row gap-3 sm:justify-end pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            id="form-cancel-btn"
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl cursor-pointer"
          >
            Cancel
          </button>
          <button
            id="form-submit-btn"
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto px-6 py-2.5 min-h-[42px] bg-linear-to-r from-amber-500 to-orange-500 dark:from-indigo-600 dark:to-indigo-500 hover:opacity-95 text-white font-extrabold rounded-xl shadow-md disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileText className="h-4.5 w-4.5" />
            <span>{loading ? 'Processing...' : editingOrder ? 'Update Booking' : 'Save & Book Order'}</span>
          </button>
        </div>

      </form>
    </div>
  );
}
