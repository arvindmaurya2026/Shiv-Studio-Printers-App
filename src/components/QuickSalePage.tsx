import React, { useMemo, useState, useEffect } from 'react';
import {
  Zap,
  Plus,
  Search,
  Trash2,
  CheckCircle2,
  Clock,
  IndianRupee,
  ShoppingBag,
  Tag,
  Banknote,
  Smartphone,
  Building2,
  CreditCard,
  FileText,
  X
} from 'lucide-react';
import {
  QuickSale,
  QuickSalePaymentMode,
  QuickSalePaymentStatus,
  StudioPackage
} from '../types';
import { addQuickSale, deleteQuickSale } from '../dbService';

interface QuickSalePageProps {
  quickSales: QuickSale[];
  packages?: StudioPackage[];
  onRefresh: () => void;
}

interface PresetProduct {
  name: string;
  suggestedPrice?: number;
}

const DEFAULT_QUICK_PRODUCTS: PresetProduct[] = [
  { name: 'Photo Mug', suggestedPrice: 250 },
  { name: 'Magic Photo Mug', suggestedPrice: 350 },
  { name: 'Photo Frame (8x12)', suggestedPrice: 400 },
  { name: 'Photo Frame (12x18)', suggestedPrice: 700 },
  { name: 'LED Photo Frame', suggestedPrice: 1200 },
  { name: 'Collage Photo Frame', suggestedPrice: 950 },
  { name: 'Magic Cushion / Pillow', suggestedPrice: 450 },
  { name: 'Customized Keychain', suggestedPrice: 120 },
  { name: 'Sublimation T-Shirt', suggestedPrice: 400 },
  { name: 'Customized Sipper Bottle', suggestedPrice: 450 },
  { name: 'Passport Size Photos', suggestedPrice: 100 },
  { name: 'Lamination / Document Print', suggestedPrice: 50 }
];

const QUICK_PAYMENT_MODES: {
  mode: QuickSalePaymentMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { mode: 'Cash', label: 'Cash', icon: Banknote },
  { mode: 'UPI', label: 'UPI', icon: Smartphone },
  { mode: 'Bank Transfer', label: 'Bank Transfer', icon: Building2 },
  { mode: 'Other', label: 'Other', icon: CreditCard }
];

export default function QuickSalePage({
  quickSales,
  packages = [],
  onRefresh
}: QuickSalePageProps) {
  const [showEntryForm, setShowEntryForm] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // History Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [modeFilter, setModeFilter] = useState<'All' | QuickSalePaymentMode>('All');

  // Form States
  const [selectedPreset, setSelectedPreset] = useState('');
  const [productName, setProductName] = useState('');
  const [quantity, setQuantity] = useState<number>(1);
  const [sellingPrice, setSellingPrice] = useState<number>(0);
  const [discount, setDiscount] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState<QuickSalePaymentMode>('Cash');
  const [receiveFullImmediately, setReceiveFullImmediately] = useState(true);
  const [customReceivedAmount, setCustomReceivedAmount] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [liveNow, setLiveNow] = useState(() => new Date());

  // Keep live date & time display updated every 30s
  useEffect(() => {
    const timer = setInterval(() => setLiveNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Combine default retail products, active packages, and previously entered products
  const availableProducts: PresetProduct[] = useMemo(() => {
    const map = new Map<string, PresetProduct>();
    for (const p of DEFAULT_QUICK_PRODUCTS) {
      map.set(p.name.toLowerCase(), p);
    }
    for (const pkg of packages) {
      if (pkg.status === 'Active' && pkg.name) {
        const key = pkg.name.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { name: pkg.name, suggestedPrice: pkg.price });
        }
      }
    }
    for (const qs of quickSales) {
      if (qs.productName) {
        const key = qs.productName.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { name: qs.productName, suggestedPrice: qs.sellingPrice });
        }
      }
    }
    return Array.from(map.values());
  }, [packages, quickSales]);

  // Automatic Calculations
  const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));
  const safePrice = Math.max(0, Number(sellingPrice) || 0);
  const subtotal = Math.round(safeQty * safePrice * 100) / 100;
  const safeDiscount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const finalAmount = Math.max(0, Math.round((subtotal - safeDiscount) * 100) / 100);

  const effectiveReceived = receiveFullImmediately
    ? finalAmount
    : Math.min(finalAmount, Math.max(0, Number(customReceivedAmount) || 0));

  const paymentStatus: QuickSalePaymentStatus =
    finalAmount > 0 && effectiveReceived >= finalAmount - 0.01
      ? 'Paid'
      : effectiveReceived > 0
      ? 'Partially Paid'
      : 'Unpaid';

  const handlePresetSelect = (value: string) => {
    setSelectedPreset(value);
    if (!value) return;
    const found = availableProducts.find(p => p.name === value);
    if (found) {
      setProductName(found.name);
      if (found.suggestedPrice && sellingPrice === 0) {
        setSellingPrice(found.suggestedPrice);
      } else if (found.suggestedPrice) {
        setSellingPrice(found.suggestedPrice);
      }
    }
  };

  const resetForm = () => {
    setSelectedPreset('');
    setProductName('');
    setQuantity(1);
    setSellingPrice(0);
    setDiscount(0);
    setPaymentMode('Cash');
    setReceiveFullImmediately(true);
    setCustomReceivedAmount(0);
    setNotes('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedProduct = productName.trim();
    if (!trimmedProduct) {
      setError('Please select or enter a Product Name.');
      return;
    }
    if (safeQty <= 0) {
      setError('Quantity must be at least 1.');
      return;
    }
    if (safePrice <= 0) {
      setError('Selling Price must be greater than ₹0.');
      return;
    }
    if (discount > subtotal) {
      setError('Discount cannot exceed Subtotal.');
      return;
    }

    setLoading(true);
    try {
      const now = new Date();
      const saleDate = now.toISOString().split('T')[0];
      const saleDateTime = now.toISOString();

      const created = await addQuickSale({
        productName: trimmedProduct,
        quantity: safeQty,
        sellingPrice: safePrice,
        subtotal,
        discount: safeDiscount,
        finalAmount,
        receivedAmount: effectiveReceived,
        paymentMode,
        paymentStatus,
        saleDate,
        saleDateTime,
        notes: notes.trim() || undefined
      });

      setSuccess(
        `Quick Sale ${created.saleId} saved (${created.productName} × ${created.quantity} = ₹${created.finalAmount.toLocaleString('en-IN')} • ${created.paymentStatus} via ${created.paymentMode}).`
      );
      resetForm();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Failed to save Quick Sale.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (sale: QuickSale) => {
    if (
      window.confirm(
        `Delete Quick Sale ${sale.saleId} (${sale.productName} - ₹${sale.finalAmount.toLocaleString('en-IN')})?`
      )
    ) {
      try {
        await deleteQuickSale(sale.id);
        setSuccess(`Quick Sale ${sale.saleId} deleted.`);
        onRefresh();
      } catch (err: any) {
        setError('Failed to delete Quick Sale: ' + err.message);
      }
    }
  };

  // KPI Metrics
  const todayStr = new Date().toISOString().split('T')[0];
  const currentMonthStr = new Date().toISOString().substring(0, 7);

  const todaySales = quickSales.filter(s => s.saleDate === todayStr);
  const todayTotal = todaySales.reduce((sum, s) => sum + (Number(s.finalAmount) || 0), 0);

  const monthSales = quickSales.filter(s => (s.saleDate || s.createdAt).startsWith(currentMonthStr));
  const monthTotal = monthSales.reduce((sum, s) => sum + (Number(s.finalAmount) || 0), 0);

  const allTimeTotal = quickSales.reduce((sum, s) => sum + (Number(s.finalAmount) || 0), 0);

  const filteredSales = quickSales.filter(s => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      s.saleId?.toLowerCase().includes(q) ||
      s.productName?.toLowerCase().includes(q) ||
      (s.notes && s.notes.toLowerCase().includes(q));
    if (modeFilter === 'All') return matchesSearch;
    return matchesSearch && s.paymentMode === modeFilter;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl transition-colors">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Zap className="h-5 w-5 sm:h-5.5 sm:w-5.5 text-amber-500 shrink-0" />
            <span>Quick Sale (Walk-In Counter)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Direct product sales for Photo Mugs, Frames, LED Frames &amp; gifts without customer details
          </p>
        </div>

        <button
          id="toggle-quick-sale-form-btn"
          type="button"
          onClick={() => setShowEntryForm(prev => !prev)}
          className="w-full sm:w-auto min-h-[42px] flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
        >
          {showEntryForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span>{showEntryForm ? 'Hide Quick Sale Form' : 'New Quick Sale'}</span>
        </button>
      </div>

      {/* Feedback Messages */}
      {success && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess(null)} className="font-bold text-sm px-2 cursor-pointer">
            ×
          </button>
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 text-red-600 dark:text-red-400 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-bold text-sm px-2 cursor-pointer">
            ×
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">
              Today&apos;s Quick Sales
            </span>
            <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
              ₹{todayTotal.toLocaleString('en-IN')}
            </p>
            <span className="text-[10px] text-slate-400 font-bold block">
              {todaySales.length} direct sale(s) today
            </span>
          </div>
          <div className="p-2.5 sm:p-3 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500 rounded-xl shrink-0">
            <IndianRupee className="h-5.5 w-5.5 sm:h-6 sm:w-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">
              This Month&apos;s Quick Sales
            </span>
            <p className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white tabular-nums">
              ₹{monthTotal.toLocaleString('en-IN')}
            </p>
            <span className="text-[10px] text-amber-500 font-bold block">
              {monthSales.length} sale(s) in {currentMonthStr}
            </span>
          </div>
          <div className="p-2.5 sm:p-3 bg-amber-50 dark:bg-amber-950/30 text-amber-500 rounded-xl shrink-0">
            <ShoppingBag className="h-5.5 w-5.5 sm:h-6 sm:w-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">
              Total Quick Sale Revenue
            </span>
            <p className="text-xl sm:text-2xl font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
              ₹{allTimeTotal.toLocaleString('en-IN')}
            </p>
            <span className="text-[10px] text-indigo-500 font-bold block">
              {quickSales.length} total recorded sales
            </span>
          </div>
          <div className="p-2.5 sm:p-3 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-500 rounded-xl shrink-0">
            <Zap className="h-5.5 w-5.5 sm:h-6 sm:w-6" />
          </div>
        </div>
      </div>

      {/* Quick Sale Entry Form */}
      {showEntryForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 space-y-5 sm:space-y-6 text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          <div className="pb-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-sm uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                <Zap className="h-4.5 w-4.5 text-amber-500" />
                <span>Record Direct Quick Sale</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                No Customer Name, Mobile Number, or Address required. Auto-generates Sale ID (QS-YEAR-XXX).
              </p>
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
              <Clock className="h-3.5 w-3.5 text-amber-500" />
              <span>
                Auto Date &amp; Time:{' '}
                {liveNow.toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric'
                })}{' '}
                •{' '}
                {liveNow.toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 7 columns: Product & Pricing Inputs */}
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="qs-preset-select" className="block text-slate-500 dark:text-slate-400 mb-1">
                    Select Existing Product (Optional)
                  </label>
                  <select
                    id="qs-preset-select"
                    value={selectedPreset}
                    onChange={(e) => handlePresetSelect(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white cursor-pointer"
                  >
                    <option value="">-- Choose Product or Type Manually --</option>
                    {availableProducts.map(item => (
                      <option key={item.name} value={item.name}>
                        {item.name}
                        {item.suggestedPrice ? ` (₹${item.suggestedPrice})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="qs-product-input" className="block text-slate-500 dark:text-slate-400 mb-1">
                    Product Name *
                  </label>
                  <input
                    id="qs-product-input"
                    type="text"
                    required
                    placeholder="e.g. Photo Mug, LED Frame, 12x18 Frame"
                    value={productName}
                    onChange={(e) => {
                      setProductName(e.target.value);
                      setSelectedPreset('');
                    }}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-bold"
                  />
                </div>
              </div>

              {/* Quick Tap Chips for Most Common Walk-in Items */}
              <div className="flex flex-wrap gap-1.5">
                {DEFAULT_QUICK_PRODUCTS.slice(0, 6).map(item => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => handlePresetSelect(item.name)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                      productName.trim().toLowerCase() === item.name.toLowerCase()
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-slate-50 dark:bg-slate-850 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-300'
                    }`}
                  >
                    <Tag className="h-3 w-3 inline mr-1" />
                    {item.name}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="qs-quantity-input" className="block text-slate-500 dark:text-slate-400 mb-1">
                    Quantity *
                  </label>
                  <input
                    id="qs-quantity-input"
                    type="number"
                    min={1}
                    required
                    value={quantity || ''}
                    onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-black text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="qs-price-input" className="block text-slate-500 dark:text-slate-400 mb-1">
                    Selling Price (₹ per unit) *
                  </label>
                  <input
                    id="qs-price-input"
                    type="number"
                    min={0}
                    step="any"
                    required
                    placeholder="0"
                    value={sellingPrice === 0 ? '' : sellingPrice}
                    onChange={(e) => setSellingPrice(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-black text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="qs-discount-input" className="block text-slate-500 dark:text-slate-400 mb-1">
                    Discount (₹ Optional)
                  </label>
                  <input
                    id="qs-discount-input"
                    type="number"
                    min={0}
                    max={subtotal}
                    step="any"
                    placeholder="0"
                    value={discount === 0 ? '' : discount}
                    onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-bold text-sm"
                  />
                </div>
              </div>

              {/* Payment Mode */}
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1.5">
                  Payment Mode *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {QUICK_PAYMENT_MODES.map(({ mode, label, icon: Icon }) => {
                    const active = paymentMode === mode;
                    return (
                      <button
                        key={mode}
                        id={`qs-mode-${mode.toLowerCase().replace(/\s+/g, '-')}`}
                        type="button"
                        onClick={() => setPaymentMode(mode)}
                        className={`flex items-center justify-center gap-1.5 p-2.5 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-850 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Notes (Optional) */}
              <div>
                <label htmlFor="qs-notes-input" className="block text-slate-500 dark:text-slate-400 mb-1">
                  Notes (Optional)
                </label>
                <input
                  id="qs-notes-input"
                  type="text"
                  placeholder="Optional counter note (e.g. Gift wrap requested, custom print size)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>
            </div>

            {/* Right 5 columns: Auto Calculation Summary & Submit */}
            <div className="lg:col-span-5 bg-slate-50 dark:bg-slate-850/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider">
                    Sale Calculation Summary
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      paymentStatus === 'Paid'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : paymentStatus === 'Partially Paid'
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                        : 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                    }`}
                  >
                    {paymentStatus}
                  </span>
                </div>

                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>
                    Subtotal ({safeQty} × ₹{safePrice.toLocaleString('en-IN')})
                  </span>
                  <span className="font-bold text-slate-800 dark:text-white">
                    ₹{subtotal.toLocaleString('en-IN')}
                  </span>
                </div>

                {safeDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                    <span>Discount Applied</span>
                    <span className="font-bold">- ₹{safeDiscount.toLocaleString('en-IN')}</span>
                  </div>
                )}

                <div className="flex justify-between items-center pt-2.5 border-t border-slate-200 dark:border-slate-700 text-base">
                  <span className="font-black uppercase text-slate-800 dark:text-white">Final Total</span>
                  <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    ₹{finalAmount.toLocaleString('en-IN')}
                  </span>
                </div>

                {/* Immediate Full Receipt Toggle */}
                <div className="pt-2 space-y-2 border-t border-slate-200/70 dark:border-slate-800">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    <input
                      id="qs-full-paid-checkbox"
                      type="checkbox"
                      checked={receiveFullImmediately}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setReceiveFullImmediately(checked);
                        if (!checked) {
                          setCustomReceivedAmount(finalAmount);
                        }
                      }}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Full amount received immediately (Mark Paid)</span>
                  </label>

                  {!receiveFullImmediately && (
                    <div>
                      <label htmlFor="qs-received-input" className="block text-[10.5px] text-slate-500 mb-1">
                        Amount Received Now (₹)
                      </label>
                      <input
                        id="qs-received-input"
                        type="number"
                        min={0}
                        max={finalAmount}
                        step="any"
                        value={customReceivedAmount === 0 ? '' : customReceivedAmount}
                        onChange={(e) =>
                          setCustomReceivedAmount(
                            Math.min(finalAmount, Math.max(0, Number(e.target.value) || 0))
                          )
                        }
                        className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-black dark:text-white"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/30 text-[10.5px] text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>Direct Counter Sale — saves directly without creating any Customer record.</span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    id="qs-submit-btn"
                    type="submit"
                    disabled={loading}
                    className="flex-1 min-h-[44px] flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs py-3 rounded-xl shadow-xs cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{loading ? 'Saving Sale...' : 'Complete Quick Sale'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="min-h-[44px] px-4 py-3 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="w-full md:w-96 relative">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400 pointer-events-none" />
          <input
            id="qs-search-input"
            type="text"
            placeholder="Search Sale ID, Product Name or Notes..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          {(['All', 'Cash', 'UPI', 'Bank Transfer', 'Other'] as const).map(mode => (
            <button
              key={mode}
              type="button"
              onClick={() => setModeFilter(mode)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer shrink-0 ${
                modeFilter === mode
                  ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600'
                  : 'bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-850 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-800'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Sales Ledger Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
            <FileText className="h-4 w-4 text-amber-500 shrink-0" />
            <span>Quick Sales History ({filteredSales.length})</span>
          </h3>
          <span className="text-[11px] font-bold text-slate-400">
            Walk-in retail records (separate from customer bookings)
          </span>
        </div>

        {/* Mobile Cards View */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {filteredSales.length > 0 ? (
            filteredSales.map(sale => {
              const dt = new Date(sale.saleDateTime || sale.createdAt);
              const dateDisplay = isNaN(dt.getTime())
                ? sale.saleDate
                : dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
              const timeDisplay = isNaN(dt.getTime())
                ? ''
                : dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

              return (
                <div key={sale.id} className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-black text-[11px] text-slate-700 dark:text-slate-200">
                          {sale.saleId}
                        </span>
                        <span className="text-[10px] text-slate-400 font-semibold">
                          {dateDisplay}{timeDisplay ? ` • ${timeDisplay}` : ''}
                        </span>
                      </div>
                      <p className="font-extrabold text-sm text-slate-900 dark:text-white mt-0.5">{sale.productName}</p>
                      {sale.notes && (
                        <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{sale.notes}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(sale)}
                      title="Delete Quick Sale"
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-red-50 dark:bg-red-950/20 text-red-500 hover:bg-red-100 rounded-lg cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-extrabold uppercase">
                        {sale.paymentMode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          sale.paymentStatus === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : sale.paymentStatus === 'Partially Paid'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                            : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                        }`}
                      >
                        {sale.paymentStatus}
                      </span>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-black text-sm text-slate-900 dark:text-white">
                        ₹{Number(sale.finalAmount).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {sale.quantity} × ₹{Number(sale.sellingPrice).toLocaleString('en-IN')}
                        {sale.discount > 0 ? ` (-₹${Number(sale.discount).toLocaleString('en-IN')})` : ''}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="text-center py-10 px-4 text-slate-400 dark:text-slate-500">
              <Zap className="h-9 w-9 mx-auto opacity-30 mb-2" />
              <p className="font-extrabold uppercase text-[10px] tracking-wider">
                No Quick Sales Recorded Yet
              </p>
              <p className="text-[11px] font-medium opacity-80">
                Use the form above to log walk-in counter sales without customer details.
              </p>
            </div>
          )}
        </div>

        {/* Desktop & Tablet Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-semibold">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-850 border-b border-slate-100 dark:border-slate-800 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                <th className="px-5 py-3.5">Sale ID &amp; Date/Time</th>
                <th className="px-5 py-3.5">Product Name</th>
                <th className="px-5 py-3.5 text-center">Qty × Rate</th>
                <th className="px-5 py-3.5 text-right">Final Amount</th>
                <th className="px-5 py-3.5 text-center">Payment Mode</th>
                <th className="px-5 py-3.5 text-center">Status</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
              {filteredSales.length > 0 ? (
                filteredSales.map(sale => {
                  const dt = new Date(sale.saleDateTime || sale.createdAt);
                  const dateDisplay = isNaN(dt.getTime())
                    ? sale.saleDate
                    : dt.toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      });
                  const timeDisplay = isNaN(dt.getTime())
                    ? ''
                    : dt.toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit'
                      });

                  return (
                    <tr
                      key={sale.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-850/30 transition-colors"
                    >
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="font-mono font-black text-slate-850 dark:text-white block">
                          {sale.saleId}
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold">
                          {dateDisplay}
                          {timeDisplay ? ` • ${timeDisplay}` : ''}
                        </span>
                      </td>

                      <td className="px-5 py-3.5">
                        <p className="font-extrabold text-slate-800 dark:text-white">{sale.productName}</p>
                        {sale.notes && (
                          <p className="text-[10.5px] text-slate-400 font-medium mt-0.5 max-w-xs truncate">
                            {sale.notes}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-3.5 text-center whitespace-nowrap">
                        <span className="font-bold">
                          {sale.quantity} × ₹{Number(sale.sellingPrice).toLocaleString('en-IN')}
                        </span>
                        {sale.discount > 0 && (
                          <span className="block text-[10px] text-emerald-600 dark:text-emerald-400">
                            Disc: -₹{Number(sale.discount).toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <span className="font-black text-sm text-slate-900 dark:text-white">
                          ₹{Number(sale.finalAmount).toLocaleString('en-IN')}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-center whitespace-nowrap">
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-extrabold uppercase">
                          {sale.paymentMode}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            sale.paymentStatus === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : sale.paymentStatus === 'Partially Paid'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                              : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                          }`}
                        >
                          {sale.paymentStatus}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDelete(sale)}
                          title="Delete Quick Sale"
                          className="p-1.5 bg-red-50 dark:bg-red-950/20 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400 dark:text-slate-500">
                    <Zap className="h-9 w-9 mx-auto opacity-30 mb-2" />
                    <p className="font-extrabold uppercase text-[10px] tracking-wider">
                      No Quick Sales Recorded Yet
                    </p>
                    <p className="text-[11px] font-medium opacity-80">
                      Use the form above to log walk-in counter sales without customer details.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
