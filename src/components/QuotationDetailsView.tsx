import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Clock,
  CheckCircle2,
  Eye,
  Share2,
  Download,
  Copy,
  Trash2,
  Edit2,
  ShoppingCart,
  ChevronDown,
  ChevronUp,
  Package,
  Layers,
  Wallet,
  Receipt,
  Sparkles,
  Plus,
  Phone,
  Save,
  AlertTriangle,
  FileCheck2,
  Check
} from 'lucide-react';
import {
  Quotation,
  QuotationStatus,
  QuotationEventItem,
  QuotationInstallment,
  QuotationExpenseItem,
  BusinessSettings,
  Order,
  PaymentRecord,
  Expense
} from '../types';
import { updateQuotation } from '../dbService';

interface QuotationDetailsViewProps {
  quotation: Quotation;
  settings: BusinessSettings;
  orders?: Order[];
  payments?: PaymentRecord[];
  expenses?: Expense[];
  onBack: () => void;
  onEdit: (quotation: Quotation) => void;
  onPreviewClient: (quotation: Quotation) => void;
  onDownloadPdf: (quotation: Quotation) => void;
  onDuplicate: (quotation: Quotation) => void;
  onDelete: (quotation: Quotation) => void;
  onStatusChange: (quotation: Quotation, nextStatus: QuotationStatus) => Promise<void> | void;
  onConvertToBooking: (quotation: Quotation) => void;
  onRefresh: () => void;
}

const JOURNEY_STEPS: QuotationStatus[] = [
  'Draft',
  'Sent',
  'Viewed',
  'Accepted',
  'Booked'
];

const statusBadgeStyle = (status: QuotationStatus) => {
  switch (status) {
    case 'Booked':
      return 'bg-emerald-600 text-white border-emerald-600';
    case 'Accepted':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60';
    case 'Sent':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60';
    case 'Viewed':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60';
    case 'Countered':
      return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/60';
    case 'Revised':
      return 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/60';
    case 'Rejected':
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60';
    case 'Expired':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
};

function buildDefaultPaymentPlan(q: Quotation): QuotationInstallment[] {
  const total = Math.max(0, Number(q.finalAmount) || 0);
  const adv = Math.min(total, Math.max(0, Number(q.advanceAmount) || 0));
  if (total === 0) {
    return [
      { id: 'inst_1', label: 'Booking Advance', percentage: 100, amount: 0, dueDate: q.quotationDate, status: 'Pending' }
    ];
  }

  if (adv > 0 && adv < total) {
    const remaining = total - adv;
    const secondPart = Math.round(remaining * 0.6);
    const finalPart = Math.max(0, remaining - secondPart);
    return [
      {
        id: 'inst_1',
        label: 'Booking Confirmation Advance',
        percentage: Math.round((adv / total) * 100),
        amount: adv,
        dueDate: q.validUntil,
        status: q.linkedOrderId ? 'Paid' : 'Pending'
      },
      {
        id: 'inst_2',
        label: 'Event Shoot Day Milestone',
        percentage: Math.round((secondPart / total) * 100),
        amount: secondPart,
        dueDate: q.eventSchedule?.[0]?.date || q.validUntil,
        status: 'Pending'
      },
      {
        id: 'inst_3',
        label: 'Final Album & Deliverable Handover',
        percentage: Math.max(0, 100 - Math.round((adv / total) * 100) - Math.round((secondPart / total) * 100)),
        amount: finalPart,
        status: 'Pending'
      }
    ];
  }

  const part1 = Math.round(total * 0.3);
  const part2 = Math.round(total * 0.4);
  const part3 = Math.max(0, total - part1 - part2);
  return [
    { id: 'inst_1', label: 'Booking Advance (30%)', percentage: 30, amount: part1, dueDate: q.validUntil, status: 'Pending' },
    { id: 'inst_2', label: 'Event Day Shoot (40%)', percentage: 40, amount: part2, dueDate: q.eventSchedule?.[0]?.date || q.validUntil, status: 'Pending' },
    { id: 'inst_3', label: 'Final Delivery (30%)', percentage: 30, amount: part3, status: 'Pending' }
  ];
}

export default function QuotationDetailsView({
  quotation,
  settings,
  orders = [],
  payments = [],
  expenses = [],
  onBack,
  onEdit,
  onPreviewClient,
  onDownloadPdf,
  onDuplicate,
  onDelete,
  onStatusChange,
  onConvertToBooking,
  onRefresh
}: QuotationDetailsViewProps) {
  const [termsExpanded, setTermsExpanded] = useState(false);
  const [savingSection, setSavingSection] = useState<string | null>(null);
  const [sectionFeedback, setSectionFeedback] = useState<string | null>(null);

  // Event expenses inline editor state
  const [editingExpenses, setEditingExpenses] = useState(false);
  const [expenseDrafts, setExpenseDrafts] = useState<QuotationExpenseItem[]>(
    quotation.eventExpenses || []
  );

  // Payment plan inline editor state
  const [editingPlan, setEditingPlan] = useState(false);
  const [planDrafts, setPlanDrafts] = useState<QuotationInstallment[]>(
    quotation.paymentPlan && quotation.paymentPlan.length > 0
      ? quotation.paymentPlan
      : buildDefaultPaymentPlan(quotation)
  );

  // Event schedule inline editor state
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [scheduleDrafts, setScheduleDrafts] = useState<QuotationEventItem[]>(() => {
    if (quotation.eventSchedule && quotation.eventSchedule.length > 0) {
      return quotation.eventSchedule;
    }
    return [
      {
        id: 'evt_default_1',
        eventName: quotation.packageName || 'Primary Studio / Event Shoot',
        date: quotation.quotationDate,
        location: quotation.eventLocation || quotation.customerAddress || 'Studio / Client Venue'
      }
    ];
  });

  // Linked booking & payment records from Firebase
  const linkedOrder = useMemo(() => {
    return orders.find(
      o =>
        (quotation.linkedOrderDocId && o.id === quotation.linkedOrderDocId) ||
        (quotation.linkedOrderId && o.orderId === quotation.linkedOrderId) ||
        o.sourceQuotationId === quotation.id
    );
  }, [orders, quotation]);

  const linkedPayments = useMemo(() => {
    if (!linkedOrder && !quotation.linkedOrderId) return [];
    return payments.filter(
      p =>
        (linkedOrder && p.orderDocId === linkedOrder.id) ||
        (quotation.linkedOrderId && p.orderId === quotation.linkedOrderId)
    );
  }, [payments, linkedOrder, quotation.linkedOrderId]);

  const linkedStudioExpenses = useMemo(() => {
    const qNo = quotation.quotationNo?.toLowerCase();
    const ordId = quotation.linkedOrderId?.toLowerCase();
    return expenses.filter(ex => {
      const hay = `${ex.title} ${ex.notes || ''}`.toLowerCase();
      return (qNo && hay.includes(qNo)) || (ordId && hay.includes(ordId));
    });
  }, [expenses, quotation.quotationNo, quotation.linkedOrderId]);

  // Financial figures
  const totalAmount = Number(quotation.finalAmount) || 0;
  const recordedPaymentsSum = linkedPayments.reduce((s, p) => s + (Number(p.paymentAmount) || 0), 0);
  const paidInstallmentsSum = (quotation.paymentPlan || [])
    .filter(inst => inst.status === 'Paid')
    .reduce((s, inst) => s + (Number(inst.amount) || 0), 0);

  const paidAmount = linkedOrder
    ? Math.max(Number(linkedOrder.advancePayment) || 0, recordedPaymentsSum)
    : paidInstallmentsSum;
  const dueAmount = Math.max(0, totalAmount - paidAmount);

  // Validity countdown
  const validityInfo = useMemo(() => {
    const validDate = new Date(quotation.validUntil);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    validDate.setHours(0, 0, 0, 0);
    const diffDays = Math.round((validDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (isNaN(diffDays)) {
      return { label: quotation.validUntil, expired: false, urgent: false };
    }
    if (diffDays < 0) {
      return { label: `Expired ${Math.abs(diffDays)} day(s) ago`, expired: true, urgent: false };
    }
    if (diffDays === 0) {
      return { label: 'Expires today', expired: false, urgent: true };
    }
    return {
      label: `${diffDays} day(s) remaining`,
      expired: false,
      urgent: diffDays <= 3
    };
  }, [quotation.validUntil]);

  // Resolved event schedule for display
  const displayedEvents: QuotationEventItem[] = useMemo(() => {
    if (quotation.eventSchedule && quotation.eventSchedule.length > 0) {
      return quotation.eventSchedule;
    }
    return [
      {
        id: 'evt_fallback',
        eventName: quotation.packageName || quotation.items?.[0]?.serviceName || 'Photography Assignment',
        date: quotation.quotationDate,
        location: quotation.eventLocation || quotation.customerAddress || 'Location not specified'
      }
    ];
  }, [quotation]);

  // Resolved payment plan for display
  const displayedPlan: QuotationInstallment[] = useMemo(() => {
    if (quotation.paymentPlan && quotation.paymentPlan.length > 0) {
      return quotation.paymentPlan;
    }
    return buildDefaultPaymentPlan(quotation);
  }, [quotation]);

  // Event expenses totals
  const customExpensesTotal = (quotation.eventExpenses || []).reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const studioExpensesTotal = linkedStudioExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const totalEventExpenses = customExpensesTotal + studioExpensesTotal;

  const effectiveStatus: QuotationStatus = quotation.linkedOrderId ? 'Booked' : quotation.status;
  const activeStepIndex =
    effectiveStatus === 'Countered' || effectiveStatus === 'Revised'
      ? 2
      : JOURNEY_STEPS.indexOf(effectiveStatus);

  const isPackageQuote = Boolean(
    quotation.sourcePackageId ||
      quotation.photoVideoDetails ||
      quotation.albumDetails ||
      quotation.mediaCounts ||
      quotation.packageDuration ||
      quotation.otherInclusions ||
      quotation.sourceType === 'package' ||
      (quotation.packageName && quotation.sourceType !== 'manual' && (quotation.items || []).every(it => (Number(it.price) || 0) === 0))
  );

  const handleWhatsAppShare = () => {
    const cleanPhone = (quotation.customerMobile || '').replace(/\D/g, '');
    const formattedMobile = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    const eventsText = displayedEvents
      .map(
        (ev, i) =>
          `${i + 1}. ${ev.eventName} — ${ev.date}${ev.location ? ` (${ev.location})` : ''}`
      )
      .join('\n');

    const includedServicesNames = (quotation.items || [])
      .map(item => `${item.serviceName}${item.quantity > 1 ? ` (×${item.quantity})` : ''}`)
      .filter(Boolean)
      .join(', ');

    const itemLines = (quotation.items || [])
      .map((item, idx) => `${idx + 1}. ${item.serviceName} (${item.quantity} × ₹${item.price.toLocaleString('en-IN')}) = ₹${item.total.toLocaleString('en-IN')}`)
      .join('\n');

    const servicesSection = isPackageQuote
      ? `• *Package:* ${quotation.packageName || 'Studio Package'}\n` +
        (includedServicesNames ? `• *Includes:* ${includedServicesNames}\n` : '') +
        (quotation.includedDeliverables ? `• *Deliverables:* ${quotation.includedDeliverables}\n` : '') +
        `• *Final Price:* ₹${totalAmount.toLocaleString('en-IN')}\n\n`
      : (quotation.packageName ? `• *Package:* ${quotation.packageName}${quotation.isCustomPackage ? ' (Custom)' : ''}\n` : '') +
        `*Services Included:*\n${itemLines}\n\n`;

    const message =
      `*${(settings.businessName || 'SHIV STUDIO & PRINTERS').toUpperCase()}*\n` +
      `📄 *QUOTATION: ${quotation.quotationNo}* (v${quotation.version || 1})\n\n` +
      `Dear *${quotation.customerName}*,\n` +
      `Here are the details for your photography quotation:\n\n` +
      `• *Valid Until:* ${quotation.validUntil}\n` +
      `• *Status:* ${effectiveStatus}\n\n` +
      `*Event Schedule:*\n${eventsText}\n\n` +
      servicesSection +
      (!isPackageQuote ? `• *Subtotal:* ₹${quotation.subtotal.toLocaleString('en-IN')}\n` : '') +
      (quotation.discount > 0 ? `• *Discount:* -₹${quotation.discount.toLocaleString('en-IN')}\n` : '') +
      `• *Grand Total:* ₹${totalAmount.toLocaleString('en-IN')}\n` +
      `• *Paid Amount:* ₹${paidAmount.toLocaleString('en-IN')}\n` +
      `• *Due Amount:* ₹${dueAmount.toLocaleString('en-IN')}\n\n` +
      `📞 Contact: ${settings.mobile}\n📍 ${settings.address}`;

    const whatsappUrl = `https://api.whatsapp.com/send?phone=${formattedMobile}&text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  const saveSchedule = async () => {
    setSavingSection('schedule');
    try {
      const cleaned = scheduleDrafts.filter(s => s.eventName.trim() !== '');
      await updateQuotation(quotation.id, {
        eventSchedule: cleaned,
        eventLocation: cleaned[0]?.location || quotation.eventLocation || ''
      });
      setEditingSchedule(false);
      setSectionFeedback('Event schedule updated.');
      onRefresh();
    } finally {
      setSavingSection(null);
    }
  };

  const saveExpenses = async () => {
    setSavingSection('expenses');
    try {
      const cleaned = expenseDrafts.filter(ex => ex.title.trim() !== '');
      await updateQuotation(quotation.id, { eventExpenses: cleaned });
      setEditingExpenses(false);
      setSectionFeedback('Event expenses updated.');
      onRefresh();
    } finally {
      setSavingSection(null);
    }
  };

  const applyInstallmentPreset = (preset: '50-50' | '30-40-30' | '25-50-25') => {
    const total = totalAmount;
    if (preset === '50-50') {
      const p1 = Math.round(total * 0.5);
      setPlanDrafts([
        { id: `inst_${Date.now()}_1`, label: 'Booking Confirmation (50%)', percentage: 50, amount: p1, dueDate: quotation.validUntil, status: 'Pending' },
        { id: `inst_${Date.now()}_2`, label: 'Final Delivery Balance (50%)', percentage: 50, amount: Math.max(0, total - p1), status: 'Pending' }
      ]);
    } else if (preset === '30-40-30') {
      const p1 = Math.round(total * 0.3);
      const p2 = Math.round(total * 0.4);
      setPlanDrafts([
        { id: `inst_${Date.now()}_1`, label: 'Booking Advance (30%)', percentage: 30, amount: p1, dueDate: quotation.validUntil, status: 'Pending' },
        { id: `inst_${Date.now()}_2`, label: 'Event Day Shoot (40%)', percentage: 40, amount: p2, dueDate: displayedEvents[0]?.date || quotation.validUntil, status: 'Pending' },
        { id: `inst_${Date.now()}_3`, label: 'Album & Final Delivery (30%)', percentage: 30, amount: Math.max(0, total - p1 - p2), status: 'Pending' }
      ]);
    } else {
      const p1 = Math.round(total * 0.25);
      const p2 = Math.round(total * 0.5);
      setPlanDrafts([
        { id: `inst_${Date.now()}_1`, label: 'Token Booking (25%)', percentage: 25, amount: p1, dueDate: quotation.validUntil, status: 'Pending' },
        { id: `inst_${Date.now()}_2`, label: 'Pre-Event / Shoot Day (50%)', percentage: 50, amount: p2, dueDate: displayedEvents[0]?.date || quotation.validUntil, status: 'Pending' },
        { id: `inst_${Date.now()}_3`, label: 'Delivery Handover (25%)', percentage: 25, amount: Math.max(0, total - p1 - p2), status: 'Pending' }
      ]);
    }
  };

  const savePlan = async () => {
    setSavingSection('plan');
    try {
      const cleaned = planDrafts.filter(p => p.label.trim() !== '');
      await updateQuotation(quotation.id, { paymentPlan: cleaned });
      setEditingPlan(false);
      setSectionFeedback('Payment plan updated.');
      onRefresh();
    } finally {
      setSavingSection(null);
    }
  };

  const toggleInstallmentPaid = async (instId: string) => {
    const basePlan = quotation.paymentPlan && quotation.paymentPlan.length > 0 ? quotation.paymentPlan : displayedPlan;
    const nextPlan: QuotationInstallment[] = basePlan.map(inst =>
      inst.id === instId
        ? { ...inst, status: inst.status === 'Paid' ? 'Pending' : 'Paid' }
        : inst
    );
    setSavingSection('plan');
    try {
      await updateQuotation(quotation.id, { paymentPlan: nextPlan });
      setPlanDrafts(nextPlan);
      onRefresh();
    } finally {
      setSavingSection(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Action Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-indigo-400 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Quotations</span>
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                {quotation.customerName}
              </h2>
              <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                {quotation.quotationNo}
              </span>
              <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                v{quotation.version || 1}
              </span>
              <span className={`text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${statusBadgeStyle(effectiveStatus)}`}>
                {effectiveStatus}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5 text-slate-400" />
                {quotation.customerMobile}
              </span>
              {(quotation.eventLocation || quotation.customerAddress) && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {quotation.eventLocation || quotation.customerAddress}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                Issued {new Date(quotation.quotationDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onPreviewClient(quotation)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview as Client</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>WhatsApp Share</span>
            </button>

            <button
              type="button"
              onClick={() => onDownloadPdf(quotation)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={() => onDuplicate(quotation)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Duplicate</span>
            </button>

            <button
              type="button"
              onClick={() => onEdit(quotation)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={() => onDelete(quotation)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-950/50 text-red-600 dark:text-red-400 text-xs font-bold cursor-pointer transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {sectionFeedback && (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-between">
            <span>{sectionFeedback}</span>
            <button type="button" onClick={() => setSectionFeedback(null)} className="px-2">×</button>
          </div>
        )}

        {/* Journey Status & Progress Indicator */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Quotation Status Journey
              </span>
              {(effectiveStatus === 'Countered' || effectiveStatus === 'Revised') && (
                <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${statusBadgeStyle(effectiveStatus)}`}>
                  {effectiveStatus}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!quotation.linkedOrderId && (
                <select
                  value={quotation.status}
                  onChange={(e) => onStatusChange(quotation, e.target.value as QuotationStatus)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 dark:text-white cursor-pointer"
                >
                  <option value="Draft">Draft</option>
                  <option value="Sent">Sent</option>
                  <option value="Viewed">Viewed</option>
                  <option value="Countered">Countered</option>
                  <option value="Revised">Revised</option>
                  <option value="Accepted">Accepted</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Expired">Expired</option>
                </select>
              )}

              {quotation.linkedOrderId ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Booked: {quotation.linkedOrderId}</span>
                </span>
              ) : quotation.status === 'Accepted' ? (
                <button
                  type="button"
                  onClick={() => onConvertToBooking(quotation)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                >
                  <ShoppingCart className="h-3.5 w-3.5" />
                  <span>Create Booking</span>
                </button>
              ) : null}
            </div>
          </div>

          {effectiveStatus === 'Rejected' || effectiveStatus === 'Expired' ? (
            <div className="p-3 rounded-xl bg-red-50/80 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 flex items-center gap-2 text-xs font-bold text-red-700 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Status is marked as <strong>{effectiveStatus}</strong>. You can revise or duplicate this quotation to send an updated proposal.
              </span>
            </div>
          ) : (
            <div className="px-2 sm:px-6 pb-1">
              <div className="flex items-start justify-between w-full">
                {JOURNEY_STEPS.map((step, index) => {
                  const isCompleted = activeStepIndex >= index;
                  const isPrevLineDone = index > 0 && activeStepIndex >= index;
                  const isNextLineDone = index < JOURNEY_STEPS.length - 1 && activeStepIndex > index;
                  const canClick = !quotation.linkedOrderId && step !== 'Booked';

                  return (
                    <div key={step} className="flex-1 flex flex-col items-center relative">
                      {/* Left half connector */}
                      {index > 0 && (
                        <div
                          className={`absolute top-4 sm:top-4.5 right-1/2 left-0 h-0.5 transition-colors ${
                            isPrevLineDone ? 'bg-blue-600 dark:bg-blue-500' : 'bg-slate-200 dark:bg-slate-700'
                          }`}
                        />
                      )}
                      {/* Right half connector */}
                      {index < JOURNEY_STEPS.length - 1 && (
                        <div
                          className={`absolute top-4 sm:top-4.5 left-1/2 right-0 h-0.5 transition-colors ${
                            isNextLineDone ? 'bg-blue-600 dark:bg-blue-500' : 'bg-slate-200 dark:bg-slate-700'
                          }`}
                        />
                      )}

                      <button
                        type="button"
                        disabled={!canClick}
                        onClick={() => {
                          if (canClick) {
                            onStatusChange(quotation, step);
                          }
                        }}
                        title={canClick ? `Mark as ${step}` : step}
                        className={`relative z-10 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all ${
                          isCompleted
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 text-slate-400'
                        } ${canClick ? 'cursor-pointer hover:scale-105' : 'cursor-default'}`}
                      >
                        {isCompleted ? (
                          <Check className="h-4 w-4 stroke-[2.75]" />
                        ) : (
                          <span className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600" />
                        )}
                      </button>

                      <span
                        className={`mt-2 text-[11px] sm:text-xs font-extrabold text-center ${
                          isCompleted
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {step}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Financial Summary & Validity Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
            Total Quoted Amount
          </span>
          <p className="text-2xl font-black text-slate-900 dark:text-white">
            ₹{totalAmount.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
            {quotation.discount > 0
              ? `Includes ₹${quotation.discount.toLocaleString('en-IN')} discount`
              : `${quotation.items?.length || 0} service item(s)`}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
            Paid Amount
          </span>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
            ₹{paidAmount.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
            {linkedPayments.length > 0
              ? `${linkedPayments.length} payment receipt(s) recorded`
              : linkedOrder
              ? `Synced from Order ${linkedOrder.orderId}`
              : `Booking advance requested: ₹${quotation.advanceAmount.toLocaleString('en-IN')}`}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
            Due Amount
          </span>
          <p className="text-2xl font-black text-amber-600 dark:text-amber-400">
            ₹{dueAmount.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
            {dueAmount === 0 ? 'Fully Settled' : 'Balance to be collected'}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
            Quotation Validity
          </span>
          <p className="text-base font-black text-slate-900 dark:text-white">
            {new Date(quotation.validUntil).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric'
            })}
          </p>
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-bold ${
              validityInfo.expired
                ? 'text-red-600 dark:text-red-400'
                : validityInfo.urgent
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            <Clock className="h-3 w-3" />
            <span>{validityInfo.label}</span>
          </span>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          {/* Event Schedule */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                <Calendar className="h-4 w-4 text-amber-500" />
                <span>Event Schedule &amp; Locations</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingSchedule(prev => !prev)}
                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {editingSchedule ? 'Close Editor' : 'Manage Schedule'}
              </button>
            </div>

            {editingSchedule ? (
              <div className="space-y-3">
                {scheduleDrafts.map((ev, idx) => (
                  <div
                    key={ev.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 text-xs"
                  >
                    <input
                      type="text"
                      placeholder="Event Name (e.g. Haldi & Mehendi)"
                      value={ev.eventName}
                      onChange={(e) =>
                        setScheduleDrafts(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, eventName: e.target.value } : item))
                        )
                      }
                      className="sm:col-span-4 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 dark:text-white font-semibold"
                    />
                    <input
                      type="date"
                      value={ev.date}
                      onChange={(e) =>
                        setScheduleDrafts(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, date: e.target.value } : item))
                        )
                      }
                      className="sm:col-span-3 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 dark:text-white font-semibold"
                    />
                    <input
                      type="text"
                      placeholder="Venue / City"
                      value={ev.location}
                      onChange={(e) =>
                        setScheduleDrafts(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, location: e.target.value } : item))
                        )
                      }
                      className="sm:col-span-4 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 dark:text-white font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => setScheduleDrafts(prev => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer flex items-center justify-center"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setScheduleDrafts(prev => [
                        ...prev,
                        {
                          id: `evt_${Date.now()}`,
                          eventName: '',
                          date: quotation.quotationDate,
                          location: quotation.eventLocation || ''
                        }
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Event</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingSection === 'schedule'}
                    onClick={saveSchedule}
                    className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingSection === 'schedule' ? 'Saving...' : 'Save Schedule'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {displayedEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-850/70 border border-slate-200/70 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white">{ev.eventName}</p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 shrink-0">
                        {ev.date
                          ? new Date(ev.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                          : 'Date TBD'}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>{ev.location || 'Location TBD'}</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Package Details & Included Services */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                <Package className="h-4 w-4 text-amber-500" />
                <span>Package Details &amp; Included Services</span>
              </h3>

              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                <Sparkles className="h-3 w-3" />
                <span>
                  {quotation.packageName || 'Custom Services'}
                  {quotation.isCustomPackage ? ' • Custom Package' : ' • Studio Package'}
                </span>
              </span>
            </div>

            {(quotation.packageDescription ||
              quotation.packageDuration ||
              quotation.mediaCounts ||
              quotation.photoVideoDetails ||
              quotation.albumDetails ||
              quotation.otherInclusions) && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-850/70 border border-slate-200/70 dark:border-slate-800 space-y-2 text-xs">
                {quotation.packageDescription && (
                  <p className="font-semibold text-slate-700 dark:text-slate-200">{quotation.packageDescription}</p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  {quotation.packageDuration && (
                    <div>
                      <span className="font-extrabold text-slate-400 uppercase text-[10px] block">Duration</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{quotation.packageDuration}</span>
                    </div>
                  )}
                  {quotation.mediaCounts && (
                    <div>
                      <span className="font-extrabold text-slate-400 uppercase text-[10px] block">Photos / Videos / Reels</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{quotation.mediaCounts}</span>
                    </div>
                  )}
                  {quotation.photoVideoDetails && (
                    <div>
                      <span className="font-extrabold text-slate-400 uppercase text-[10px] block">Photography &amp; Videography</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{quotation.photoVideoDetails}</span>
                    </div>
                  )}
                  {quotation.albumDetails && (
                    <div>
                      <span className="font-extrabold text-slate-400 uppercase text-[10px] block">Album Details</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{quotation.albumDetails}</span>
                    </div>
                  )}
                  {quotation.otherInclusions && (
                    <div className="sm:col-span-2">
                      <span className="font-extrabold text-slate-400 uppercase text-[10px] block">Other Inclusions</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{quotation.otherInclusions}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">
                    <th className="py-2.5 pr-3">Service</th>
                    <th className="py-2.5 text-center w-16">Qty</th>
                    {isPackageQuote ? (
                      <th className="py-2.5 text-right w-28">Status</th>
                    ) : (
                      <>
                        <th className="py-2.5 text-right w-24">Rate</th>
                        <th className="py-2.5 text-right w-28">Total</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {(quotation.items || []).map((item, idx) => (
                    <tr key={item.id || idx}>
                      <td className="py-3 pr-3">
                        <p className="font-extrabold text-slate-800 dark:text-white">{item.serviceName}</p>
                        {item.description && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.description}</p>
                        )}
                      </td>
                      <td className="py-3 text-center font-bold text-slate-600 dark:text-slate-300">{item.quantity}</td>
                      {isPackageQuote ? (
                        <td className="py-3 text-right">
                          <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold uppercase">
                            Included
                          </span>
                        </td>
                      ) : (
                        <>
                          <td className="py-3 text-right font-semibold text-slate-600 dark:text-slate-300">
                            ₹{item.price.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 text-right font-black text-slate-900 dark:text-white">
                            ₹{item.total.toLocaleString('en-IN')}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {quotation.includedDeliverables && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-850/70 border border-slate-200/70 dark:border-slate-800 space-y-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Layers className="h-3.5 w-3.5 text-amber-500" />
                  <span>Included Deliverables</span>
                </span>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 leading-relaxed">
                  {quotation.includedDeliverables}
                </p>
              </div>
            )}
          </div>

          {/* Payment Plan with Installment Options */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                <Wallet className="h-4 w-4 text-amber-500" />
                <span>Payment Plan &amp; Installment Options</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPlanDrafts(displayedPlan);
                  setEditingPlan(prev => !prev);
                }}
                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {editingPlan ? 'Cancel Edit' : 'Customize Installments'}
              </button>
            </div>

            {editingPlan ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-bold text-slate-400 uppercase text-[10px]">Quick Presets:</span>
                  <button
                    type="button"
                    onClick={() => applyInstallmentPreset('50-50')}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    50% / 50%
                  </button>
                  <button
                    type="button"
                    onClick={() => applyInstallmentPreset('30-40-30')}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    30% / 40% / 30%
                  </button>
                  <button
                    type="button"
                    onClick={() => applyInstallmentPreset('25-50-25')}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    25% / 50% / 25%
                  </button>
                </div>

                {planDrafts.map((inst, idx) => (
                  <div
                    key={inst.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 text-xs"
                  >
                    <input
                      type="text"
                      placeholder="Milestone Label"
                      value={inst.label}
                      onChange={(e) =>
                        setPlanDrafts(prev =>
                          prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                        )
                      }
                      className="sm:col-span-5 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 dark:text-white font-semibold"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Amount"
                      value={inst.amount}
                      onChange={(e) =>
                        setPlanDrafts(prev =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  amount: Math.max(0, Number(e.target.value) || 0),
                                  percentage: totalAmount > 0 ? Math.round(((Number(e.target.value) || 0) / totalAmount) * 100) : 0
                                }
                              : row
                          )
                        )
                      }
                      className="sm:col-span-3 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 dark:text-white font-bold"
                    />
                    <input
                      type="date"
                      value={inst.dueDate || ''}
                      onChange={(e) =>
                        setPlanDrafts(prev =>
                          prev.map((row, i) => (i === idx ? { ...row, dueDate: e.target.value } : row))
                        )
                      }
                      className="sm:col-span-3 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 dark:text-white font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => setPlanDrafts(prev => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer flex items-center justify-center"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setPlanDrafts(prev => [
                        ...prev,
                        { id: `inst_${Date.now()}`, label: 'Milestone Payment', percentage: 0, amount: 0, status: 'Pending' }
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Installment</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingSection === 'plan'}
                    onClick={savePlan}
                    className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingSection === 'plan' ? 'Saving...' : 'Save Payment Plan'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {displayedPlan.map((inst, idx) => {
                  const pct =
                    typeof inst.percentage === 'number'
                      ? inst.percentage
                      : totalAmount > 0
                      ? Math.round((inst.amount / totalAmount) * 100)
                      : 0;
                  const isPaid = inst.status === 'Paid';
                  return (
                    <div
                      key={inst.id || idx}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-850/70 border border-slate-200/70 dark:border-slate-800"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            #{idx + 1} • {pct}%
                          </span>
                          <p className="text-xs font-extrabold text-slate-900 dark:text-white">{inst.label}</p>
                        </div>
                        {inst.dueDate && (
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Target Date: {new Date(inst.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-sm font-black text-slate-900 dark:text-white">
                          ₹{Number(inst.amount || 0).toLocaleString('en-IN')}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleInstallmentPaid(inst.id)}
                          disabled={savingSection === 'plan'}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase cursor-pointer transition-colors ${
                            isPaid
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                          }`}
                        >
                          {isPaid ? 'Paid' : 'Pending'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Pricing Breakdown, Event Expenses, Terms & Notes */}
        <div className="space-y-6">
          {/* Pricing Breakdown & Grand Total */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 space-y-3 text-xs">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <FileCheck2 className="h-4 w-4 text-amber-500" />
              <span>Pricing Breakdown</span>
            </h3>

            <div className="flex justify-between font-semibold text-slate-600 dark:text-slate-300">
              <span>Services Subtotal</span>
              <span className="font-bold text-slate-900 dark:text-white">₹{quotation.subtotal.toLocaleString('en-IN')}</span>
            </div>

            {quotation.discount > 0 && (
              <div className="flex justify-between font-semibold text-emerald-600 dark:text-emerald-400">
                <span>Package / Special Discount</span>
                <span className="font-bold">- ₹{quotation.discount.toLocaleString('en-IN')}</span>
              </div>
            )}

            <div className="flex justify-between items-center pt-2.5 border-t border-slate-200 dark:border-slate-700 text-sm">
              <span className="font-black uppercase text-slate-800 dark:text-white">Grand Total</span>
              <span className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                ₹{totalAmount.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="pt-2 space-y-1.5 border-t border-slate-100 dark:border-slate-800 text-[11px]">
              <div className="flex justify-between text-slate-500 dark:text-slate-400 font-semibold">
                <span>Requested Booking Advance</span>
                <span className="font-bold text-slate-700 dark:text-slate-200">₹{quotation.advanceAmount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-slate-500 dark:text-slate-400 font-semibold">
                <span>Total Paid Till Date</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">₹{paidAmount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-slate-700 dark:text-slate-200 font-extrabold">
                <span>Current Due Balance</span>
                <span className="text-amber-600 dark:text-amber-400">₹{dueAmount.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* Event Expenses */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                <Receipt className="h-4 w-4 text-amber-500" />
                <span>Event Expenses</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setExpenseDrafts(quotation.eventExpenses || []);
                  setEditingExpenses(prev => !prev);
                }}
                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {editingExpenses ? 'Close' : '+ Add / Edit'}
              </button>
            </div>

            {editingExpenses ? (
              <div className="space-y-2.5">
                {expenseDrafts.map((ex, idx) => (
                  <div key={ex.id} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      placeholder="Expense (e.g. Drone / Travel)"
                      value={ex.title}
                      onChange={(e) =>
                        setExpenseDrafts(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                        )
                      }
                      className="col-span-6 p-2 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 dark:text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="₹"
                      value={ex.amount || ''}
                      onChange={(e) =>
                        setExpenseDrafts(prev =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, amount: Math.max(0, Number(e.target.value) || 0) } : item
                          )
                        )
                      }
                      className="col-span-4 p-2 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 dark:text-white font-bold text-right"
                    />
                    <button
                      type="button"
                      onClick={() => setExpenseDrafts(prev => prev.filter((_, i) => i !== idx))}
                      className="col-span-2 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer flex justify-center"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setExpenseDrafts(prev => [
                        ...prev,
                        { id: `qexp_${Date.now()}`, title: '', amount: 0 }
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Row</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingSection === 'expenses'}
                    onClick={saveExpenses}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Save className="h-3 w-3" />
                    <span>{savingSection === 'expenses' ? 'Saving...' : 'Save'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {(quotation.eventExpenses || []).length === 0 && linkedStudioExpenses.length === 0 ? (
                  <p className="text-[11px] text-slate-400 font-semibold py-2">
                    No event-specific expenses added yet (e.g. crew, travel, drone rental, album printing).
                  </p>
                ) : (
                  <>
                    {(quotation.eventExpenses || []).map((ex) => (
                      <div key={ex.id} className="flex justify-between items-center text-slate-700 dark:text-slate-300">
                        <span className="font-semibold truncate pr-2">{ex.title}</span>
                        <span className="font-extrabold">₹{Number(ex.amount || 0).toLocaleString('en-IN')}</span>
                      </div>
                    ))}
                    {linkedStudioExpenses.map((ex) => (
                      <div key={ex.id} className="flex justify-between items-center text-slate-700 dark:text-slate-300">
                        <span className="font-semibold truncate pr-2">
                          {ex.title} <span className="text-[10px] text-slate-400">({ex.category})</span>
                        </span>
                        <span className="font-extrabold">₹{Number(ex.amount || 0).toLocaleString('en-IN')}</span>
                      </div>
                    ))}
                  </>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                  <div className="flex justify-between font-bold text-slate-700 dark:text-slate-200">
                    <span>Total Event Expenses</span>
                    <span>₹{totalEventExpenses.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between font-extrabold text-emerald-600 dark:text-emerald-400">
                    <span>Estimated Net Margin</span>
                    <span>₹{(totalAmount - totalEventExpenses).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Expandable Terms & Conditions */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setTermsExpanded(prev => !prev)}
              className="w-full px-5 py-4 flex items-center justify-between text-left cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-850/40 transition-colors"
            >
              <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
                Terms &amp; Conditions
              </span>
              {termsExpanded ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>
            {termsExpanded && (
              <div className="px-5 pb-5 pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                {quotation.termsAndConditions || settings.termsAndConditions || 'Standard studio terms & conditions apply.'}
              </div>
            )}
          </div>

          {quotation.notes && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                Studio Notes
              </span>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{quotation.notes}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
