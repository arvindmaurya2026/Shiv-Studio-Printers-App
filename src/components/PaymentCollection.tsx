import React, { useState, useEffect } from 'react';
import {
  Wallet,
  Plus,
  Search,
  Eye,
  X,
  CheckCircle2,
  ShieldCheck,
  IndianRupee,
  Lock,
  Calendar,
  Layers,
  Save
} from 'lucide-react';
import {
  PaymentRecord,
  PaymentMode,
  Customer,
  Invoice,
  Order,
  BusinessSettings,
  InstallmentPlanType,
  QuotationInstallment
} from '../types';
import { recordPayment, updateOrderInstallmentPlan } from '../dbService';
import PaymentReceiptView from './PaymentReceiptView';
import InstallmentPlanEditor from './InstallmentPlanEditor';
import {
  buildStandard504010Plan,
  getAdvanceBeforeInstallments,
  getInstallmentPaidAmount,
  getInstallmentRemaining,
  sanitizeInstallmentForStorage,
  validateCustomInstallments
} from '../utils/installmentUtils';

interface PaymentCollectionProps {
  payments: PaymentRecord[];
  customers: Customer[];
  invoices: Invoice[];
  orders: Order[];
  settings: BusinessSettings;
  onRefresh: () => void;
  initialOrderSelection?: Order | null;
  onClearInitialOrder?: () => void;
}

const PAYMENT_MODES: PaymentMode[] = ['Cash', 'UPI', 'Bank Transfer', 'Card', 'Other'];

export default function PaymentCollection({
  payments,
  customers,
  invoices,
  orders,
  settings,
  onRefresh,
  initialOrderSelection,
  onClearInitialOrder
}: PaymentCollectionProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [modeFilter, setModeFilter] = useState<'All' | PaymentMode>('All');
  const [showForm, setShowForm] = useState(false);
  const [viewingReceipt, setViewingReceipt] = useState<PaymentRecord | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form states
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [referenceType, setReferenceType] = useState<'invoice' | 'order'>('invoice');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [selectedOrderDocId, setSelectedOrderDocId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [transactionRef, setTransactionRef] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedInstallmentId, setSelectedInstallmentId] = useState('');

  // Optional inline installment plan configuration for selected order
  const [editingOrderPlan, setEditingOrderPlan] = useState(false);
  const [savingOrderPlan, setSavingOrderPlan] = useState(false);
  const [draftPlanType, setDraftPlanType] = useState<InstallmentPlanType>('none');
  const [draftInstallments, setDraftInstallments] = useState<QuotationInstallment[]>([]);

  useEffect(() => {
    if (initialOrderSelection) {
      setViewingReceipt(null);
      setError(null);
      setSuccess(null);
      setEditingOrderPlan(false);
      setSelectedCustomerId(initialOrderSelection.customerId);

      const firstPendingInst = (initialOrderSelection.installments || []).find(
        inst => getInstallmentRemaining(inst) > 0
      );

      const matchedInv = invoices.find(inv => inv.orderId === initialOrderSelection.orderId);
      if (matchedInv && Math.max(0, matchedInv.totalAmount - matchedInv.advanceAmount) > 0) {
        setReferenceType('invoice');
        setSelectedInvoiceId(matchedInv.id);
        setSelectedOrderDocId('');
        if (firstPendingInst) {
          setSelectedInstallmentId(firstPendingInst.id);
          setPaymentAmount(
            Math.min(
              Math.max(0, matchedInv.totalAmount - matchedInv.advanceAmount),
              getInstallmentRemaining(firstPendingInst)
            )
          );
        } else {
          setSelectedInstallmentId('');
          setPaymentAmount(Math.max(0, matchedInv.totalAmount - matchedInv.advanceAmount));
        }
      } else {
        setReferenceType('order');
        setSelectedOrderDocId(initialOrderSelection.id);
        setSelectedInvoiceId('');
        if (firstPendingInst) {
          setSelectedInstallmentId(firstPendingInst.id);
          setPaymentAmount(
            Math.min(
              Math.max(0, initialOrderSelection.totalAmount - initialOrderSelection.advancePayment),
              getInstallmentRemaining(firstPendingInst)
            )
          );
        } else {
          setSelectedInstallmentId('');
          setPaymentAmount(
            Math.max(0, initialOrderSelection.totalAmount - initialOrderSelection.advancePayment)
          );
        }
      }
      setShowForm(true);
      onClearInitialOrder?.();
    }
  }, [initialOrderSelection, invoices]);

  // Filtered invoices & orders for chosen customer
  const customerInvoices = invoices.filter(inv => inv.customerId === selectedCustomerId);
  const customerOrders = orders.filter(ord => ord.customerId === selectedCustomerId);

  const selectedInvoice = customerInvoices.find(inv => inv.id === selectedInvoiceId) || null;
  const selectedOrder = customerOrders.find(ord => ord.id === selectedOrderDocId) || null;

  // Linked order for installment resolution (whether paying against invoice or order directly)
  const activeLinkedOrder: Order | null =
    referenceType === 'order'
      ? selectedOrder
      : selectedInvoice
      ? orders.find(o => o.orderId === selectedInvoice.orderId) || null
      : null;

  const orderInstallments = activeLinkedOrder?.installments || [];
  const selectedInstallment =
    orderInstallments.find(inst => inst.id === selectedInstallmentId) || null;

  // Derived bill summary
  const activeTotalAmount =
    referenceType === 'invoice'
      ? selectedInvoice?.totalAmount || 0
      : selectedOrder?.totalAmount || 0;

  const activePreviouslyReceived =
    referenceType === 'invoice'
      ? selectedInvoice?.advanceAmount || 0
      : selectedOrder?.advancePayment || 0;

  const activeRemainingBalance = Math.max(0, activeTotalAmount - activePreviouslyReceived);
  const projectedBalance = Math.max(0, activeRemainingBalance - (Number(paymentAmount) || 0));

  const selectedInstPaidBefore = selectedInstallment ? getInstallmentPaidAmount(selectedInstallment) : 0;
  const selectedInstDueBefore = selectedInstallment ? getInstallmentRemaining(selectedInstallment) : 0;
  const selectedInstDueAfter = Math.max(
    0,
    Math.round((selectedInstDueBefore - (Number(paymentAmount) || 0)) * 100) / 100
  );

  const resetForm = () => {
    setSelectedCustomerId('');
    setReferenceType('invoice');
    setSelectedInvoiceId('');
    setSelectedOrderDocId('');
    setSelectedInstallmentId('');
    setEditingOrderPlan(false);
    setPaymentAmount(0);
    setPaymentDate(new Date().toISOString().split('T')[0]);
    setPaymentMode('UPI');
    setTransactionRef('');
    setNotes('');
    setError(null);
  };

  const handleCustomerChange = (custId: string) => {
    setSelectedCustomerId(custId);
    setSelectedInvoiceId('');
    setSelectedOrderDocId('');
    setSelectedInstallmentId('');
    setEditingOrderPlan(false);
    setPaymentAmount(0);

    const custInvs = invoices.filter(i => i.customerId === custId);
    const custOrds = orders.filter(o => o.customerId === custId);
    if (custInvs.length > 0) {
      setReferenceType('invoice');
    } else if (custOrds.length > 0) {
      setReferenceType('order');
    }
  };

  const handleInvoiceChange = (invId: string) => {
    setSelectedInvoiceId(invId);
    setEditingOrderPlan(false);
    const inv = invoices.find(i => i.id === invId);
    if (inv) {
      const rem = Math.max(0, inv.totalAmount - inv.advanceAmount);
      const linkedOrd = orders.find(o => o.orderId === inv.orderId);
      const firstUnpaid = linkedOrd?.installments?.find(inst => getInstallmentRemaining(inst) > 0);
      if (firstUnpaid) {
        setSelectedInstallmentId(firstUnpaid.id);
        setPaymentAmount(Math.min(rem, getInstallmentRemaining(firstUnpaid)));
      } else {
        setSelectedInstallmentId('');
        setPaymentAmount(rem);
      }
    } else {
      setSelectedInstallmentId('');
      setPaymentAmount(0);
    }
  };

  const handleOrderChange = (ordDocId: string) => {
    setSelectedOrderDocId(ordDocId);
    setEditingOrderPlan(false);
    const ord = orders.find(o => o.id === ordDocId);
    if (ord) {
      const rem = Math.max(0, ord.totalAmount - ord.advancePayment);
      const firstUnpaid = ord.installments?.find(inst => getInstallmentRemaining(inst) > 0);
      if (firstUnpaid) {
        setSelectedInstallmentId(firstUnpaid.id);
        setPaymentAmount(Math.min(rem, getInstallmentRemaining(firstUnpaid)));
      } else {
        setSelectedInstallmentId('');
        setPaymentAmount(rem);
      }
    } else {
      setSelectedInstallmentId('');
      setPaymentAmount(0);
    }
  };

  const handleSelectInstallment = (instId: string) => {
    setSelectedInstallmentId(instId);
    if (!instId) {
      setPaymentAmount(activeRemainingBalance);
      return;
    }
    const inst = orderInstallments.find(i => i.id === instId);
    if (inst) {
      const instRem = getInstallmentRemaining(inst);
      setPaymentAmount(Math.min(activeRemainingBalance, instRem));
    }
  };

  const openOrderPlanEditor = () => {
    if (!activeLinkedOrder) return;
    const currentType =
      activeLinkedOrder.installmentPlanType ||
      (activeLinkedOrder.installments && activeLinkedOrder.installments.length > 0 ? 'custom' : 'none');
    setDraftPlanType(currentType);
    setDraftInstallments(
      activeLinkedOrder.installments
        ? activeLinkedOrder.installments.map(sanitizeInstallmentForStorage)
        : []
    );
    setEditingOrderPlan(true);
    setError(null);
  };

  const handleSaveOrderPlan = async () => {
    if (!activeLinkedOrder) return;
    setError(null);

    const priorAdvance = getAdvanceBeforeInstallments(
      activeLinkedOrder.advancePayment,
      activeLinkedOrder.installments,
      draftPlanType
    );
    const targetCustom = Math.max(0, activeLinkedOrder.totalAmount - priorAdvance);

    if (draftPlanType === 'custom') {
      const validation = validateCustomInstallments(draftInstallments, targetCustom);
      if (!validation.valid) {
        setError(validation.error || 'Custom installment totals must equal remaining balance.');
        return;
      }
    }

    const sanitizedList =
      draftPlanType === 'none'
        ? []
        : draftPlanType === 'standard_50_40_10'
        ? buildStandard504010Plan({
            totalAmount: activeLinkedOrder.totalAmount,
            advancePaid: activeLinkedOrder.advancePayment,
            existingInstallments: draftInstallments,
            defaultDueDates: [
              activeLinkedOrder.deliveryDate,
              activeLinkedOrder.deliveryDate,
              activeLinkedOrder.deliveryDate
            ]
          })
        : draftInstallments.map(sanitizeInstallmentForStorage);

    setSavingOrderPlan(true);
    try {
      await updateOrderInstallmentPlan({
        orderDocId: activeLinkedOrder.id,
        installmentPlanType: draftPlanType,
        installments: sanitizedList,
        advanceDeductedForPlan: draftPlanType === 'custom' ? priorAdvance : 0
      });
      setEditingOrderPlan(false);
      const firstUnpaid = sanitizedList.find(inst => getInstallmentRemaining(inst) > 0);
      if (firstUnpaid) {
        setSelectedInstallmentId(firstUnpaid.id);
        setPaymentAmount(Math.min(activeRemainingBalance, getInstallmentRemaining(firstUnpaid)));
      } else {
        setSelectedInstallmentId('');
      }
      setSuccess(`Installment schedule saved for Booking ${activeLinkedOrder.orderId}.`);
      onRefresh();
    } catch (err: any) {
      setError('Failed to save installment plan: ' + err.message);
    } finally {
      setSavingOrderPlan(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!selectedCustomerId) {
      setError('Please select a customer.');
      return;
    }

    const customerObj = customers.find(c => c.id === selectedCustomerId);
    if (!customerObj) {
      setError('Selected customer could not be found.');
      return;
    }

    if (referenceType === 'invoice' && !selectedInvoice) {
      setError('Please select an Invoice to collect payment against.');
      return;
    }
    if (referenceType === 'order' && !selectedOrder) {
      setError('Please select a Booking / Order to collect payment against.');
      return;
    }

    if (activeRemainingBalance <= 0) {
      setError('This record is already fully paid (₹0 remaining balance).');
      return;
    }

    if (!paymentAmount || paymentAmount <= 0) {
      setError('Payment amount must be greater than ₹0.');
      return;
    }

    if (paymentAmount > activeRemainingBalance) {
      setError(
        `Payment amount (₹${paymentAmount.toLocaleString('en-IN')}) cannot exceed Remaining Balance (₹${activeRemainingBalance.toLocaleString('en-IN')}).`
      );
      return;
    }

    setLoading(true);
    try {
      // Match linked order or invoice if present for consistent updates
      const linkedOrderForInvoice = selectedInvoice
        ? orders.find(o => o.orderId === selectedInvoice.orderId)
        : undefined;
      const linkedInvoiceForOrder = selectedOrder
        ? invoices.find(i => i.orderId === selectedOrder.orderId)
        : undefined;

      const created = await recordPayment({
        customerId: customerObj.id,
        customerName: customerObj.name,
        customerMobile: customerObj.mobile,
        customerAddress: customerObj.address || '',
        referenceType,
        invoiceId: referenceType === 'invoice' ? selectedInvoice?.id : linkedInvoiceForOrder?.id,
        invoiceNo: referenceType === 'invoice' ? selectedInvoice?.invoiceNo : linkedInvoiceForOrder?.invoiceNo,
        orderId: referenceType === 'invoice' ? selectedInvoice?.orderId : selectedOrder?.orderId,
        orderDocId: referenceType === 'order' ? selectedOrder?.id : linkedOrderForInvoice?.id,
        paymentAmount,
        paymentDate,
        paymentMode,
        transactionRef: transactionRef.trim(),
        installmentId: selectedInstallmentId || undefined,
        notes: notes.trim()
      });

      setSuccess(
        `Payment Receipt ${created.receiptNo} recorded for ₹${created.paymentAmount.toLocaleString('en-IN')}. Remaining Balance: ₹${created.remainingBalance.toLocaleString('en-IN')}.`
      );
      setShowForm(false);
      resetForm();
      setViewingReceipt(created);
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Failed to record payment.');
    } finally {
      setLoading(false);
    }
  };

  // KPI metrics
  const totalCollected = payments.reduce((sum, p) => sum + p.paymentAmount, 0);
  const todayStr = new Date().toISOString().split('T')[0];
  const todayCollected = payments
    .filter(p => p.paymentDate === todayStr)
    .reduce((sum, p) => sum + p.paymentAmount, 0);

  const filteredPayments = payments.filter(p => {
    const matchesSearch =
      p.receiptNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.customerName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.customerMobile?.includes(searchTerm) ||
      (p.invoiceNo && p.invoiceNo.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.orderId && p.orderId.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.transactionRef && p.transactionRef.toLowerCase().includes(searchTerm.toLowerCase()));

    if (modeFilter === 'All') return matchesSearch;
    return matchesSearch && p.paymentMode === modeFilter;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Wallet className="h-5.5 w-5.5 text-emerald-500 shrink-0" />
            <span>Payment Collection &amp; Receipts</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Record customer payments, auto-update invoice balances &amp; issue tamper-proof payment receipts
          </p>
        </div>

        <button
          id="toggle-record-payment-btn"
          onClick={() => {
            if (showForm) {
              setShowForm(false);
              resetForm();
            } else {
              resetForm();
              setViewingReceipt(null);
              setShowForm(true);
            }
          }}
          className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-5 py-2.5 min-h-[42px] rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
        >
          {showForm ? <X className="h-4.5 w-4.5" /> : <Plus className="h-4.5 w-4.5" />}
          <span>{showForm ? 'Cancel Entry' : 'Record Payment'}</span>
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
      {!showForm && !viewingReceipt && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 tabular-nums">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">Total Payments Collected</span>
              <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 truncate">₹{totalCollected.toLocaleString('en-IN')}</p>
              <span className="text-[10px] text-slate-400 font-bold block">{payments.length} receipts issued</span>
            </div>
            <div className="p-2.5 sm:p-3 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500 rounded-xl shrink-0">
              <IndianRupee className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">Today's Collection</span>
              <p className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white truncate">₹{todayCollected.toLocaleString('en-IN')}</p>
              <span className="text-[10px] text-indigo-500 font-bold block">Logged on {todayStr}</span>
            </div>
            <div className="p-2.5 sm:p-3 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-500 rounded-xl shrink-0">
              <Calendar className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">Audit Protection</span>
              <p className="text-sm font-black text-slate-800 dark:text-white">Immutable History</p>
              <span className="text-[10px] text-amber-500 font-bold block">Duplicate Txn ID &amp; Overpay Guard Active</span>
            </div>
            <div className="p-2.5 sm:p-3 bg-amber-50 dark:bg-amber-950/30 text-amber-500 rounded-xl shrink-0">
              <ShieldCheck className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
          </div>
        </div>
      )}

      {/* Payment Entry Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 space-y-5 sm:space-y-6 text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          <div className="pb-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold text-sm uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
              <Wallet className="h-5 w-5 text-emerald-500" />
              <span>Collect Customer Payment</span>
            </h3>
            <span className="text-[10px] text-slate-400 font-bold">RCPT-YEAR-XXX auto-generated on save</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left column: Customer, Target & Payment Inputs */}
            <div className="space-y-4">
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">1. Select Customer *</label>
                <select
                  id="pay-customer-select"
                  required
                  value={selectedCustomerId}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                >
                  <option value="">-- Choose Customer --</option>
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.mobile})
                    </option>
                  ))}
                </select>
              </div>

              {/* Reference type toggle */}
              <div className="space-y-1.5">
                <label className="block text-slate-500 dark:text-slate-400">2. Payment Against *</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReferenceType('invoice');
                      setSelectedOrderDocId('');
                      setSelectedInstallmentId('');
                      setEditingOrderPlan(false);
                      setPaymentAmount(0);
                    }}
                    className={`py-2.5 px-3 min-h-[40px] rounded-xl font-bold border cursor-pointer ${
                      referenceType === 'invoice'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Existing Invoice ({customerInvoices.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReferenceType('order');
                      setSelectedInvoiceId('');
                      setSelectedInstallmentId('');
                      setEditingOrderPlan(false);
                      setPaymentAmount(0);
                    }}
                    className={`py-2.5 px-3 min-h-[40px] rounded-xl font-bold border cursor-pointer ${
                      referenceType === 'order'
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Booking / Order ({customerOrders.length})
                  </button>
                </div>
              </div>

              {referenceType === 'invoice' ? (
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">Select Invoice *</label>
                  <select
                    id="pay-invoice-select"
                    required
                    disabled={!selectedCustomerId}
                    value={selectedInvoiceId}
                    onChange={(e) => handleInvoiceChange(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white disabled:opacity-40"
                  >
                    <option value="">
                      {selectedCustomerId ? '-- Choose Invoice --' : 'Select customer first'}
                    </option>
                    {customerInvoices.map(inv => {
                      const rem = Math.max(0, inv.totalAmount - inv.advanceAmount);
                      return (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoiceNo} (Order: {inv.orderId}) — Total: ₹{inv.totalAmount} | Bal: ₹{rem} [{inv.status}]
                        </option>
                      );
                    })}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">Select Booking / Order *</label>
                  <select
                    id="pay-order-select"
                    required
                    disabled={!selectedCustomerId}
                    value={selectedOrderDocId}
                    onChange={(e) => handleOrderChange(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white disabled:opacity-40"
                  >
                    <option value="">
                      {selectedCustomerId ? '-- Choose Booking / Order --' : 'Select customer first'}
                    </option>
                    {customerOrders.map(ord => {
                      const rem = Math.max(0, ord.totalAmount - ord.advancePayment);
                      return (
                        <option key={ord.id} value={ord.id}>
                          {ord.orderId} - {ord.serviceType} — Total: ₹{ord.totalAmount} | Bal: ₹{rem}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {/* Installment Schedule Selection & Optional Setup */}
              {activeLinkedOrder && (
                <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-amber-500" />
                      <span>
                        {orderInstallments.length > 0
                          ? '3. Select Installment Being Paid'
                          : 'Installment Plan (Optional)'}
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => (editingOrderPlan ? setEditingOrderPlan(false) : openOrderPlanEditor())}
                      className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      {editingOrderPlan
                        ? 'Close Plan Editor'
                        : orderInstallments.length > 0
                        ? 'Edit Installment Plan'
                        : '+ Set Up Installment Plan'}
                    </button>
                  </div>

                  {editingOrderPlan ? (
                    <div className="space-y-3">
                      <InstallmentPlanEditor
                        planType={draftPlanType}
                        installments={draftInstallments}
                        totalAmount={activeLinkedOrder.totalAmount}
                        advancePaid={
                          draftPlanType === 'standard_50_40_10'
                            ? activeLinkedOrder.advancePayment
                            : getAdvanceBeforeInstallments(
                                activeLinkedOrder.advancePayment,
                                activeLinkedOrder.installments,
                                draftPlanType
                              )
                        }
                        defaultDueDate={activeLinkedOrder.deliveryDate}
                        allowNone={true}
                        onChange={(nextType, nextList) => {
                          setDraftPlanType(nextType);
                          setDraftInstallments(nextList);
                        }}
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingOrderPlan(false)}
                          className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingOrderPlan}
                          onClick={handleSaveOrderPlan}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>{savingOrderPlan ? 'Saving...' : 'Save Installment Schedule'}</span>
                        </button>
                      </div>
                    </div>
                  ) : orderInstallments.length > 0 ? (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => handleSelectInstallment('')}
                        className={`w-full text-left px-3 py-2 rounded-lg border text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                          selectedInstallmentId === ''
                            ? 'bg-slate-800 dark:bg-white text-white dark:text-slate-900 border-slate-800'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <span>Single / General Payment (All Remaining Balance)</span>
                        <span>₹{activeRemainingBalance.toLocaleString('en-IN')}</span>
                      </button>

                      {orderInstallments.map((inst, idx) => {
                        const paid = getInstallmentPaidAmount(inst);
                        const rem = getInstallmentRemaining(inst);
                        const isPaid = rem <= 0;
                        const isSelected = selectedInstallmentId === inst.id;

                        return (
                          <button
                            key={inst.id || idx}
                            type="button"
                            disabled={isPaid}
                            onClick={() => handleSelectInstallment(inst.id)}
                            className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                              isPaid
                                ? 'bg-slate-100/70 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800/60 opacity-60 cursor-not-allowed'
                                : isSelected
                                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500 ring-1 ring-emerald-500 cursor-pointer'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-400 cursor-pointer'
                            }`}
                          >
                            <div>
                              <p className="text-xs font-extrabold text-slate-800 dark:text-white">
                                #{idx + 1} {inst.label}
                              </p>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                Total: ₹{Number(inst.amount || 0).toLocaleString('en-IN')}
                                {paid > 0 && ` • Paid: ₹${paid.toLocaleString('en-IN')}`}
                                {inst.dueDate && ` • Due: ${inst.dueDate}`}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase ${
                                  inst.status === 'Paid'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                    : inst.status === 'Partially Paid'
                                    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300'
                                    : 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                                }`}
                              >
                                {inst.status || 'Pending'}
                              </span>
                              {!isPaid && (
                                <span className="block text-[11px] font-black text-amber-600 dark:text-amber-400 mt-0.5">
                                  Due: ₹{rem.toLocaleString('en-IN')}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[10.5px] text-slate-400 font-medium">
                      No installment plan attached to {activeLinkedOrder.orderId}. Record a standard single payment below, or click &ldquo;+ Set Up Installment Plan&rdquo;.
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">Payment Amount (₹) *</label>
                  <input
                    id="pay-amount-input"
                    type="number"
                    min={1}
                    max={activeRemainingBalance > 0 ? activeRemainingBalance : undefined}
                    required
                    value={paymentAmount || ''}
                    onChange={(e) => setPaymentAmount(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="Enter amount received"
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-black text-sm"
                  />
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">Payment Date *</label>
                  <input
                    id="pay-date-input"
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">Payment Mode *</label>
                  <select
                    id="pay-mode-select"
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-bold"
                  >
                    {PAYMENT_MODES.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    Transaction ID / Reference No
                  </label>
                  <input
                    id="pay-ref-input"
                    type="text"
                    placeholder="UTR / UPI Ref / Receipt Ref"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">Payment Notes</label>
                <textarea
                  rows={2}
                  placeholder="Optional payment remark (e.g. Second installment received by hand)..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-none"
                />
              </div>
            </div>

            {/* Right column: Live Calculation Panel */}
            <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 rounded-2xl flex flex-col justify-between space-y-5 tabular-nums">
              <div className="space-y-3.5">
                {selectedInstallment && (
                  <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/40 rounded-xl p-3.5 space-y-2 mb-2">
                    <span className="text-[10px] uppercase font-extrabold text-emerald-700 dark:text-emerald-300 tracking-wider block">
                      Selected Installment Breakdown
                    </span>
                    <div className="flex justify-between items-center gap-2 text-[11px]">
                      <span className="font-bold text-slate-700 dark:text-slate-200">{selectedInstallment.label}</span>
                      <span className="font-black text-slate-900 dark:text-white shrink-0">
                        ₹{Number(selectedInstallment.amount || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    {selectedInstPaidBefore > 0 && (
                      <div className="flex justify-between items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-400">
                        <span>Already Paid on Installment</span>
                        <span className="font-bold shrink-0">₹{selectedInstPaidBefore.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center gap-2 text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">Installment Due Now</span>
                      <span className="font-extrabold text-amber-600 dark:text-amber-400 shrink-0">
                        ₹{selectedInstDueBefore.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-between items-center gap-2 pt-1.5 border-t border-emerald-200/70 dark:border-emerald-900/40 text-[11px]">
                      <span className="font-bold text-slate-700 dark:text-slate-200">Installment Status After Payment</span>
                      <span className="font-black text-emerald-700 dark:text-emerald-300">
                        {selectedInstDueAfter === 0
                          ? 'Paid ✓'
                          : (Number(paymentAmount) || 0) > 0
                          ? `Partially Paid (₹${selectedInstDueAfter.toLocaleString('en-IN')} left)`
                          : 'Pending'}
                      </span>
                    </div>
                  </div>
                )}

                <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">
                  Bill &amp; Remaining Balance Summary
                </span>

                <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                  <span className="text-slate-500">Total Bill / Invoice Amount</span>
                  <span className="text-sm font-black text-slate-800 dark:text-white shrink-0">
                    ₹{activeTotalAmount.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                  <span className="text-slate-500">Previously Received Amount</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                    ₹{activePreviouslyReceived.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                  <span className="text-slate-600 dark:text-slate-300 font-extrabold">Current Remaining Balance</span>
                  <span className="text-base font-black text-amber-600 dark:text-amber-400 shrink-0">
                    ₹{activeRemainingBalance.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400">
                  <span className="font-extrabold">Payment Being Recorded</span>
                  <span className="text-sm font-black shrink-0">
                    - ₹{(Number(paymentAmount) || 0).toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex justify-between items-center gap-2 pt-1 text-sm font-black">
                  <span className="uppercase text-slate-800 dark:text-white">New Balance After Payment</span>
                  <span className={`${projectedBalance === 0 ? 'text-emerald-600 text-base' : 'text-amber-600 text-base'} shrink-0`}>
                    ₹{projectedBalance.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/30 p-3 rounded-xl text-[10.5px] text-amber-700 dark:text-amber-300 flex items-start gap-2">
                  <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Once saved, payment receipts are permanently preserved in history and automatically update the associated invoice balance.
                  </span>
                </div>

                <div className="flex flex-col-reverse sm:flex-row gap-2.5">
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
                    id="pay-submit-btn"
                    type="submit"
                    disabled={loading || activeRemainingBalance <= 0}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2.5 min-h-[42px] rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    {loading ? 'Recording Payment...' : 'Save Payment & Generate Receipt'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      {!showForm && !viewingReceipt && (
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="w-full md:w-96 relative">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search Receipt #, Customer, Invoice, Order or Txn ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
            {(['All', ...PAYMENT_MODES] as const).map(mode => (
              <button
                key={mode}
                onClick={() => setModeFilter(mode)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer transition-all ${
                  modeFilter === mode
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-800'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Immutable Payment History Table */}
      {!showForm && !viewingReceipt && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs">
          {/* Mobile Cards (< md) */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/70">
            {filteredPayments.length === 0 ? (
              <div className="text-center py-10 px-4 text-slate-400">
                <Wallet className="h-9 w-9 mx-auto opacity-30 mb-2" />
                <p className="font-extrabold uppercase text-[10px] tracking-wider">No Payment Records Yet</p>
              </div>
            ) : (
              filteredPayments.map(p => (
                <div key={p.id} className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono font-black text-slate-800 dark:text-white text-sm block">{p.receiptNo}</span>
                      <span className="text-[10.5px] text-slate-400 block">
                        {new Date(p.paymentDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} • {p.paymentMode}
                      </span>
                    </div>
                    <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm tabular-nums shrink-0">
                      + ₹{p.paymentAmount.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-800 dark:text-white truncate">{p.customerName}</p>
                      <p className="text-[10.5px] text-slate-400">{p.customerMobile}</p>
                    </div>
                    <div className="text-right tabular-nums text-[11px]">
                      {p.remainingBalance === 0 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-extrabold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Settled</span>
                        </span>
                      ) : (
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          Bal: ₹{p.remainingBalance.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>
                  </div>

                  {(p.invoiceNo || p.orderId || p.installmentLabel || p.transactionRef) && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      {p.invoiceNo && (
                        <span className="bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-400 px-2 py-0.5 rounded-md font-mono font-bold">
                          {p.invoiceNo}
                        </span>
                      )}
                      {p.orderId && (
                        <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md font-mono font-bold">
                          {p.orderId}
                        </span>
                      )}
                      {p.installmentLabel && (
                        <span className="bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-md font-bold">
                          {p.installmentLabel}
                        </span>
                      )}
                      {p.transactionRef && (
                        <span className="text-slate-400 font-mono truncate max-w-full">Ref: {p.transactionRef}</span>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800/60">
                    <button
                      type="button"
                      onClick={() => setViewingReceipt(p)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 rounded-lg font-bold text-[11px] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Receipt / PDF</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop & Tablet Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-semibold">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-850 border-b border-slate-100 dark:border-slate-800 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="px-5 py-4">Receipt No &amp; Date</th>
                  <th className="px-5 py-4">Customer</th>
                  <th className="px-5 py-4">Invoice / Order Ref</th>
                  <th className="px-5 py-4">Mode &amp; Txn ID</th>
                  <th className="px-5 py-4">Paid Amount</th>
                  <th className="px-5 py-4">Balance After</th>
                  <th className="px-5 py-4 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-slate-400">
                      <Wallet className="h-10 w-10 mx-auto opacity-30 mb-2" />
                      <p className="font-extrabold uppercase text-[10px] tracking-wider">No Payment Records Yet</p>
                      <p className="text-[11px] opacity-75">Click "Record Payment" to log customer installments and issue PDF receipts.</p>
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map(p => (
                    <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/30 transition-colors">
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="font-mono font-black text-slate-800 dark:text-white block">{p.receiptNo}</span>
                        <span className="text-[10px] text-slate-400 block">
                          {new Date(p.paymentDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-extrabold text-slate-800 dark:text-white block">{p.customerName}</span>
                        <span className="text-[10px] text-slate-400 block">📞 {p.customerMobile}</span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        {p.invoiceNo && (
                          <span className="bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-400 px-2 py-0.5 rounded-md font-mono font-bold text-[10px] block w-fit mb-0.5">
                            {p.invoiceNo}
                          </span>
                        )}
                        {p.orderId && (
                          <span className="text-[10px] text-slate-400 font-mono block">Order: {p.orderId}</span>
                        )}
                        {p.installmentLabel && (
                          <span className="bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-md font-bold text-[10px] block w-fit mt-0.5">
                            {p.installmentLabel}
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="inline-block bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold">
                          {p.paymentMode}
                        </span>
                        {p.transactionRef && (
                          <span className="text-[10px] text-slate-400 font-mono block mt-0.5">{p.transactionRef}</span>
                        )}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">
                          + ₹{p.paymentAmount.toLocaleString('en-IN')}
                        </span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        {p.remainingBalance === 0 ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-extrabold text-[11px]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Settled (₹0)</span>
                          </span>
                        ) : (
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            ₹{p.remainingBalance.toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => setViewingReceipt(p)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 rounded-lg font-bold text-[11px] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Receipt / PDF</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Receipt Preview Modal */}
      {viewingReceipt && (
        <PaymentReceiptView
          payment={viewingReceipt}
          settings={settings}
          onClose={() => setViewingReceipt(null)}
        />
      )}
    </div>
  );
}
