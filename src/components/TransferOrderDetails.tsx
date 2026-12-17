import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Phone,
  MapPin,
  User,
  Calendar,
  Clock,
  Edit2,
  IndianRupee,
  Printer,
  Download,
  CheckCircle2,
  Truck,
  Paperclip,
  ExternalLink,
  Image as ImageIcon,
  FileText,
  History,
  AlertCircle,
  Plus,
  X,
  Trash2,
  MessageCircle,
  RefreshCw,
  Users,
  AlertTriangle,
  ArrowRight
} from 'lucide-react';
import {
  BusinessSettings,
  ExternalStudio,
  TransferOrder,
  TransferOrderEvent,
  TransferOrderFileRef,
  TransferOrderPayment,
  TransferOrderStatus,
  TransferOrderStatusHistory,
  TransferPaymentMode,
  TransferServiceItem,
  TransferWorkRequirement,
  TransferWorkStatus,
  StaffMember,
  StaffDesignation,
  CrewAssignment,
  CrewAssignmentStatus,
  OperatorReplacementLog,
  TransferCrewRoleNeed
} from '../types';
import {
  recordTransferOrderPayment,
  updateTransferOrderStatus,
  updateTransferOrder,
  deleteTransferOrder,
  updateCrewAssignmentStatus,
  deleteCrewAssignment,
  findCrewScheduleConflicts,
  getAssignmentOrderDocId,
  getAssignmentOrderNumber,
  addTransferWorkRequirement,
  updateTransferWorkRequirement,
  updateTransferWorkRequirementStatus,
  deleteTransferWorkRequirement,
  syncTransferOrderCountsAndTotals
} from '../dbService';
import TransferOrderReceiptView from './TransferOrderReceiptView';
import {
  CREW_ASSIGNMENT_STATUSES,
  StaffPaymentModal,
  getAssignmentStatusClass
} from './crew/CrewShared';
import {
  UniversalOperatorAssignmentModal,
  ReplaceOperatorModal
} from './operators/ReusableOperatorAssignment';
import {
  TRANSFER_WORK_STATUSES,
  formatScheduleTimeSummary,
  getRequirementCrewCoverage,
  getTransferWorkStatusClass
} from './transfer/transferUtils';

interface TransferOrderDetailsProps {
  order: TransferOrder;
  studios: ExternalStudio[];
  payments: TransferOrderPayment[];
  statusHistory: TransferOrderStatusHistory[];
  events?: TransferOrderEvent[];
  workRequirements?: TransferWorkRequirement[];
  serviceCatalog?: TransferServiceItem[];
  settings: BusinessSettings;
  staffMembers?: StaffMember[];
  designations?: StaffDesignation[];
  crewAssignments?: CrewAssignment[];
  operatorReplacementLogs?: OperatorReplacementLog[];
  adminEmail?: string;
  onBack: () => void;
  onEdit: (order: TransferOrder) => void;
  onOpenStudioProfile?: (studioId: string) => void;
  onRefresh: () => Promise<void> | void;
  onDeleted: () => void;
}

const ALL_STATUSES: TransferOrderStatus[] = [
  'New',
  'Accepted',
  'In Progress',
  'On Hold',
  'Ready',
  'Delivered',
  'Cancelled'
];

const PAYMENT_MODES: TransferPaymentMode[] = ['Cash', 'UPI', 'Bank Transfer', 'Other'];

export function getStatusBadgeClass(status: TransferOrderStatus): string {
  switch (status) {
    case 'New':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:border-sky-800/60';
    case 'Accepted':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-300 dark:border-indigo-800/60';
    case 'In Progress':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800/60';
    case 'On Hold':
      return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800/60';
    case 'Ready':
      return 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-900/30 dark:text-teal-300 dark:border-teal-800/60';
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800/60';
    case 'Cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800/60';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export function getPaymentBadgeClass(status: string): string {
  switch (status) {
    case 'Paid':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800/60';
    case 'Partially Paid':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800/60';
    default:
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800/60';
  }
}

export default function TransferOrderDetails({
  order,
  studios,
  payments,
  statusHistory,
  events = [],
  workRequirements = [],
  serviceCatalog = [],
  settings,
  staffMembers = [],
  designations = [],
  crewAssignments = [],
  operatorReplacementLogs = [],
  adminEmail = 'Admin',
  onBack,
  onEdit,
  onOpenStudioProfile,
  onRefresh,
  onDeleted
}: TransferOrderDetailsProps) {
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Crew Assignment, Replacement & Payment Modals
  const [showCrewModal, setShowCrewModal] = useState(false);
  const [editingCrewAssignment, setEditingCrewAssignment] = useState<CrewAssignment | null>(null);
  const [crewModalRequirement, setCrewModalRequirement] = useState<TransferWorkRequirement | null>(null);
  const [replacingAssignment, setReplacingAssignment] = useState<CrewAssignment | null>(null);
  const [payingAssignment, setPayingAssignment] = useState<CrewAssignment | null>(null);

  // Quick Add/Edit Work Requirement Modal
  const [showReqModal, setShowReqModal] = useState(false);
  const [editingReq, setEditingReq] = useState<TransferWorkRequirement | null>(null);
  const [reqEventId, setReqEventId] = useState('');
  const [reqCategory, setReqCategory] = useState('Photography');
  const [reqService, setReqService] = useState('Traditional Photography');
  const [reqDesc, setReqDesc] = useState('');
  const [reqQty, setReqQty] = useState(1);
  const [reqPeople, setReqPeople] = useState(1);
  const [reqDate, setReqDate] = useState('');
  const [reqReportTime, setReqReportTime] = useState('');
  const [reqStartTime, setReqStartTime] = useState('');
  const [reqEndTime, setReqEndTime] = useState('');
  const [reqVenue, setReqVenue] = useState('');
  const [reqDeadline, setReqDeadline] = useState('');
  const [reqInstructions, setReqInstructions] = useState('');
  const [reqPrice, setReqPrice] = useState('');
  const [reqNotes, setReqNotes] = useState('');
  const [reqRoles, setReqRoles] = useState<TransferCrewRoleNeed[]>([]);

  // Payment Modal State
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [payAmount, setPayAmount] = useState<string>(String(order.remainingAmount || ''));
  const [payMode, setPayMode] = useState<TransferPaymentMode>('UPI');
  const [payDate, setPayDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [payRef, setPayRef] = useState<string>('');
  const [payNotes, setPayNotes] = useState<string>('');

  // Status Modal State
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [nextStatus, setNextStatus] = useState<TransferOrderStatus>(order.status);
  const [statusNote, setStatusNote] = useState('');

  // Delete Confirm State
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Receipt Viewer State
  const [receiptModal, setReceiptModal] = useState<{
    mode: 'order' | 'payment';
    payment?: TransferOrderPayment | null;
  } | null>(null);

  // Image Preview Lightbox
  const [previewFile, setPreviewFile] = useState<TransferOrderFileRef | null>(null);

  const matchedStudio = useMemo(
    () => studios.find(s => s.id === order.studioId),
    [studios, order.studioId]
  );

  const orderPayments = useMemo(
    () =>
      payments
        .filter(p => p.transferOrderDocId === order.id)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [payments, order.id]
  );

  const orderHistory = useMemo(
    () =>
      statusHistory
        .filter(h => h.transferOrderDocId === order.id)
        .sort((a, b) => (b.changedAt || '').localeCompare(a.changedAt || '')),
    [statusHistory, order.id]
  );

  const orderCrewAssignments = useMemo(
    () =>
      crewAssignments
        .filter(a => getAssignmentOrderDocId(a) === order.id)
        .sort((a, b) => (a.workDate || a.assignedDate || '').localeCompare(b.workDate || b.assignedDate || '')),
    [crewAssignments, order.id]
  );

  const orderReplacementLogs = useMemo(
    () =>
      operatorReplacementLogs
        .filter(l => l.orderDocId === order.id)
        .sort((a, b) => b.replacedAt.localeCompare(a.replacedAt)),
    [operatorReplacementLogs, order.id]
  );

  const orderEvents = useMemo(
    () =>
      events
        .filter(ev => ev.transferOrderDocId === order.id)
        .sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || '')),
    [events, order.id]
  );

  const orderRequirements = useMemo(
    () =>
      workRequirements
        .filter(r => r.transferOrderDocId === order.id)
        .sort((a, b) =>
          (a.eventDate || a.deliveryDeadline || a.createdAt || '').localeCompare(
            b.eventDate || b.deliveryDeadline || b.createdAt || ''
          )
        ),
    [workRequirements, order.id]
  );

  const activeCatalog = useMemo(() => serviceCatalog.filter(s => s.isActive), [serviceCatalog]);
  const catalogCategories = useMemo(
    () => Array.from(new Set(activeCatalog.map(s => s.categoryName))),
    [activeCatalog]
  );
  const activeDesignations = useMemo(() => designations.filter(d => d.isActive), [designations]);

  const deadlineMeta = useMemo(() => {
    if (!order.deliveryDate) return null;
    if (order.status === 'Delivered' || order.status === 'Cancelled') {
      return {
        label: order.status === 'Delivered' ? 'Delivered' : 'Cancelled',
        tone: 'text-slate-500 dark:text-slate-400'
      };
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(order.deliveryDate + 'T00:00:00');
    const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      return {
        label: `Overdue by ${Math.abs(diffDays)} day${Math.abs(diffDays) === 1 ? '' : 's'}`,
        tone: 'text-rose-600 dark:text-rose-400 font-bold'
      };
    }
    if (diffDays === 0) {
      return { label: 'Due Today', tone: 'text-amber-600 dark:text-amber-400 font-bold' };
    }
    if (diffDays === 1) {
      return { label: 'Due Tomorrow', tone: 'text-amber-600 dark:text-amber-400 font-semibold' };
    }
    return { label: `${diffDays} days remaining`, tone: 'text-emerald-600 dark:text-emerald-400' };
  }, [order.deliveryDate, order.status]);

  const paidPercent = useMemo(() => {
    if (!order.totalAmount || order.totalAmount <= 0) return 0;
    return Math.min(100, Math.round((order.paidAmount / order.totalAmount) * 100));
  }, [order.totalAmount, order.paidAmount]);

  const openAddPayment = () => {
    setBannerError(null);
    setBannerSuccess(null);
    setPayAmount(order.remainingAmount > 0 ? String(order.remainingAmount) : '');
    setPayMode('UPI');
    setPayDate(new Date().toISOString().split('T')[0]);
    setPayRef('');
    setPayNotes('');
    setShowPaymentModal(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    setBannerSuccess(null);
    const numericAmt = Number(payAmount);
    if (!numericAmt || numericAmt <= 0) {
      setBannerError('Please enter a valid payment amount greater than ₹0.');
      return;
    }

    setBusyAction(true);
    try {
      const savedPayment = await recordTransferOrderPayment({
        transferOrderDocId: order.id,
        amount: numericAmt,
        paymentMode: payMode,
        paymentDate: payDate,
        paymentReference: payRef,
        notes: payNotes
      });
      await onRefresh();
      setShowPaymentModal(false);
      setBannerSuccess(`Payment ${savedPayment.receiptNo} of ₹${savedPayment.amount.toLocaleString('en-IN')} recorded.`);
      setReceiptModal({ mode: 'payment', payment: savedPayment });
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to record transfer order payment.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleQuickStatusChange = async (targetStatus: TransferOrderStatus, noteText?: string) => {
    setBannerError(null);
    setBannerSuccess(null);
    setBusyAction(true);
    try {
      await updateTransferOrderStatus({
        orderDocId: order.id,
        toStatus: targetStatus,
        note: noteText || `Status updated to ${targetStatus}`
      });
      await onRefresh();
      setShowStatusModal(false);
      setStatusNote('');
      setBannerSuccess(`Order status updated to "${targetStatus}".`);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to update status.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteOrder = async () => {
    setBannerError(null);
    setBusyAction(true);
    try {
      await deleteTransferOrder(order.id);
      onDeleted();
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to delete transfer order.');
      setBusyAction(false);
    }
  };

  const handlePrintPaymentReceipt = () => {
    setBannerError(null);
    if (orderPayments.length === 0) {
      setBannerError('No payment receipts exist yet for this transfer order. Record a payment first.');
      return;
    }
    setReceiptModal({ mode: 'payment', payment: orderPayments[0] });
  };

  const handleCrewStatusChange = async (assignment: CrewAssignment, nextCrewStatus: CrewAssignmentStatus) => {
    setBannerError(null);
    setBannerSuccess(null);
    setBusyAction(true);
    try {
      await updateCrewAssignmentStatus({
        assignmentId: assignment.id,
        status: nextCrewStatus
      });
      await onRefresh();
      setBannerSuccess(`${assignment.staffName}'s work status updated to "${nextCrewStatus}".`);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to update crew work status.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRemoveCrewAssignment = async (assignment: CrewAssignment) => {
    if (!window.confirm(`Remove ${assignment.staffName} (${assignment.designation}) from ${order.transferOrderId}?`)) {
      return;
    }
    setBannerError(null);
    setBannerSuccess(null);
    setBusyAction(true);
    try {
      await deleteCrewAssignment(assignment.id);
      await onRefresh();
      setBannerSuccess(`Removed ${assignment.staffName} from this order.`);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to remove crew assignment.');
    } finally {
      setBusyAction(false);
    }
  };

  const whatsappHref = useMemo(() => {
    const cleanPhone = (order.mobile || '').replace(/\D/g, '');
    if (!cleanPhone) return null;
    const phoneWithCode = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const msg = `Hello ${order.studioName}, update on Transfer Order ${order.transferOrderId} (${order.workTitle}): Status is ${order.status}. Total: ₹${order.totalAmount.toLocaleString('en-IN')}, Paid: ₹${order.paidAmount.toLocaleString('en-IN')}, Remaining: ₹${order.remainingAmount.toLocaleString('en-IN')}.`;
    return `https://wa.me/${phoneWithCode}?text=${encodeURIComponent(msg)}`;
  }, [order]);

  return (
    <div className="space-y-6">
      {/* Top Back & Action Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
              title="Back to Transfer Orders"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight break-words">
                  {order.transferOrderId}
                </h2>
                {order.isDraft && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                    DRAFT
                  </span>
                )}
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${getStatusBadgeClass(
                    order.status
                  )}`}
                >
                  {order.status}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${getPaymentBadgeClass(
                    order.paymentStatus
                  )}`}
                >
                  {order.paymentStatus}
                </span>
                {order.priority === 'Urgent' && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-600 text-white">
                    URGENT
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 mt-1 break-words">
                {order.workTitle} • <span className="text-amber-600 dark:text-amber-400">{order.workCategory}</span>
                {orderRequirements.length > 0 && (
                  <span className="ml-2 text-xs text-slate-500">
                    ({orderEvents.length} Event{orderEvents.length === 1 ? '' : 's'} • {orderRequirements.length} Service{orderRequirements.length === 1 ? '' : 's'})
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {order.isDraft && (
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  if (order.totalAmount <= 0) {
                    onEdit(order);
                    return;
                  }
                  setBusyAction(true);
                  try {
                    await updateTransferOrder(order.id, { isDraft: false });
                    await onRefresh();
                    setBannerSuccess('Draft finalized into an active Transfer Order.');
                  } catch (err: any) {
                    setBannerError(err?.message || 'Could not finalize draft.');
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Finalize Draft</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(order)}
              className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[38px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
            >
              <Edit2 className="h-3.5 w-3.5 shrink-0" />
              <span>Edit Order</span>
            </button>

            {order.status !== 'Cancelled' && order.remainingAmount > 0 && (
              <button
                type="button"
                onClick={openAddPayment}
                className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <IndianRupee className="h-3.5 w-3.5 shrink-0" />
                <span>Add Payment</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setNextStatus(order.status);
                setStatusNote('');
                setShowStatusModal(true);
              }}
              className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" />
              <span>Change Status</span>
            </button>

            {order.status !== 'Ready' && order.status !== 'Delivered' && order.status !== 'Cancelled' && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => handleQuickStatusChange('Ready', 'Marked as Ready for delivery')}
                className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[38px] rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Mark as Ready</span>
              </button>
            )}

            {order.status !== 'Delivered' && order.status !== 'Cancelled' && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => handleQuickStatusChange('Delivered', 'Delivered to external studio')}
                className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[38px] rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <Truck className="h-3.5 w-3.5 shrink-0" />
                <span>Mark as Delivered</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setReceiptModal({ mode: 'order' })}
              className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[38px] rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span>Print Order Receipt</span>
            </button>

            <button
              type="button"
              onClick={handlePrintPaymentReceipt}
              className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[38px] rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-xs font-bold transition-colors cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span>Print Payment Receipt</span>
            </button>

            <button
              type="button"
              onClick={() => setReceiptModal({ mode: 'order' })}
              className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[38px] rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-xs font-bold transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span>Download PDF</span>
            </button>
          </div>
        </div>

        {bannerError && (
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-semibold">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{bannerError}</span>
            </div>
            <button type="button" onClick={() => setBannerError(null)} className="cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {bannerSuccess && (
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{bannerSuccess}</span>
            </div>
            <button type="button" onClick={() => setBannerSuccess(null)} className="cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 sm:gap-6">
        {/* Left 2 Columns */}
        <div className="xl:col-span-2 space-y-5 sm:space-y-6 min-w-0">
          {/* Studio & Order Overview */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {/* Studio Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 shadow-xs space-y-3 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>Studio Information</span>
                </h3>
                {matchedStudio && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {matchedStudio.studioCode}
                    </span>
                    {matchedStudio.status === 'Inactive' && (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        Inactive
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div>
                <p className="text-base font-extrabold text-slate-900 dark:text-white break-words">
                  {matchedStudio?.studioName || order.studioName}
                </p>
                {(matchedStudio?.ownerName || matchedStudio?.contactPerson || order.contactPerson) && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5 mt-1">
                    <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {matchedStudio?.ownerName
                        ? `${matchedStudio.ownerName}${matchedStudio.contactPerson && matchedStudio.contactPerson !== matchedStudio.ownerName ? ` (Contact: ${matchedStudio.contactPerson})` : ''}`
                        : matchedStudio?.contactPerson || order.contactPerson}
                    </span>
                  </p>
                )}
                {(matchedStudio?.mobile || order.mobile) && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5 mt-1">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <a href={`tel:${matchedStudio?.mobile || order.mobile}`} className="hover:underline font-semibold">
                      {matchedStudio?.mobile || order.mobile}
                    </a>
                  </p>
                )}
                {(matchedStudio?.city || matchedStudio?.address || order.address) && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5 mt-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span className="break-words">
                      {[matchedStudio?.address || order.address, matchedStudio?.city].filter(Boolean).join(', ')}
                    </span>
                  </p>
                )}
              </div>
              {(order.studioNotes || matchedStudio?.notes) && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-slate-700 dark:text-slate-300">Studio Notes: </span>
                  {order.studioNotes || matchedStudio?.notes}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {matchedStudio && onOpenStudioProfile && (
                  <button
                    type="button"
                    onClick={() => onOpenStudioProfile(matchedStudio.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span>Open Studio Profile</span>
                  </button>
                )}
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-colors"
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Send WhatsApp Update</span>
                  </a>
                )}
              </div>
            </div>

            {/* Order Specs & Deadline */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 shadow-xs space-y-3 min-w-0">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-indigo-500 shrink-0" />
                <span>Order &amp; Delivery Schedule</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Order Received</p>
                  <p className="font-extrabold text-slate-800 dark:text-white mt-0.5 flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <span>{order.orderDate}</span>
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Delivery Deadline</p>
                  <p className="font-extrabold text-slate-800 dark:text-white mt-0.5 flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-amber-500" />
                    <span>{order.deliveryDate}</span>
                  </p>
                  {deadlineMeta && <p className={`text-[10px] mt-0.5 ${deadlineMeta.tone}`}>{deadlineMeta.label}</p>}
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Quantity</p>
                  <p className="font-extrabold text-slate-800 dark:text-white mt-0.5">{order.quantity}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Reference No.</p>
                  <p className="font-extrabold text-slate-800 dark:text-white mt-0.5 truncate">
                    {order.referenceNumber || '—'}
                  </p>
                </div>
              </div>
              {order.workDescription && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Work Description</p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">
                    {order.workDescription}
                  </p>
                </div>
              )}
              {order.internalNotes && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Internal Remarks</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-line">
                    {order.internalNotes}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Events & Functions Section */}
          {orderEvents.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-indigo-500" />
                  <span>Scheduled Events / Functions ({orderEvents.length})</span>
                </h3>
                <button
                  type="button"
                  onClick={() => onEdit(order)}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Edit Events
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {orderEvents.map(ev => (
                  <div
                    key={ev.id}
                    className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {ev.eventName}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                        {ev.eventDate}
                      </span>
                    </div>
                    {(ev.reportingTime || ev.endTime) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatScheduleTimeSummary({
                          reportingTime: ev.reportingTime,
                          endTime: ev.endTime
                        })}
                      </p>
                    )}
                    {(ev.venue || ev.location) && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Venue: {[ev.venue, ev.location].filter(Boolean).join(', ')}
                      </p>
                    )}
                    {ev.instructions && (
                      <p className="text-[11px] text-slate-500 italic">{ev.instructions}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Work Requirements Section (Multi-Service & Independent Work Status) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-amber-500" />
                  <span>Work Requirements ({orderRequirements.length})</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Each work requirement tracks its own status &amp; crew coverage independently. Completing one work never auto-completes others.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const defaultCat = catalogCategories[0] || 'Photography';
                  const defaultSvc =
                    activeCatalog.find(s => s.categoryName === defaultCat)?.serviceName ||
                    'Traditional Photography';
                  setEditingReq(null);
                  setReqEventId('');
                  setReqCategory(defaultCat);
                  setReqService(defaultSvc);
                  setReqDesc('');
                  setReqQty(1);
                  setReqPeople(0);
                  setReqDate(order.orderDate || '');
                  setReqReportTime('');
                  setReqStartTime('');
                  setReqEndTime('');
                  setReqVenue('');
                  setReqDeadline(order.deliveryDate || '');
                  setReqInstructions('');
                  setReqPrice('');
                  setReqNotes('');
                  setReqRoles([]);
                  setShowReqModal(true);
                }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Work Requirement</span>
              </button>
            </div>

            {orderRequirements.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-500 dark:text-slate-400">
                Single-service order ({order.workCategory} — {order.workTitle}). Click &ldquo;Add Work Requirement&rdquo; or &ldquo;Edit Order&rdquo; to break this into multiple services, dates, or crew requirements.
              </div>
            ) : (
              <div className="space-y-3">
                {orderRequirements.map(req => {
                  const coverage = getRequirementCrewCoverage(req, orderCrewAssignments);
                  const timeStr = formatScheduleTimeSummary({
                    reportingTime: req.reportingTime,
                    startTime: req.startTime,
                    endTime: req.endTime
                  });

                  return (
                    <div
                      key={req.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                              {req.requirementCode}
                            </span>
                            <span className="text-sm font-black text-slate-900 dark:text-white">
                              {req.serviceName}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              {req.workCategory}
                            </span>
                            {req.eventName && (
                              <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                                {req.eventName}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>Qty: <strong className="text-slate-700 dark:text-slate-200">{req.quantity}</strong></span>
                            {req.eventDate && (
                              <span>Date: <strong className="text-slate-700 dark:text-slate-200">{req.eventDate}</strong></span>
                            )}
                            {timeStr && <span>{timeStr}</span>}
                            {(req.venue || req.location) && (
                              <span>Venue: <strong className="text-slate-700 dark:text-slate-200">{[req.venue, req.location].filter(Boolean).join(', ')}</strong></span>
                            )}
                            {req.deliveryDeadline && (
                              <span>Deadline: <strong className="text-slate-700 dark:text-slate-200">{req.deliveryDeadline}</strong></span>
                            )}
                            {req.price !== undefined && (
                              <span>Charge: <strong className="text-emerald-600 dark:text-emerald-400">₹{req.price.toLocaleString('en-IN')}</strong></span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            disabled={busyAction}
                            value={req.status}
                            onChange={async e => {
                              const nextSt = e.target.value as TransferWorkStatus;
                              setBusyAction(true);
                              setBannerError(null);
                              try {
                                await updateTransferWorkRequirementStatus(req.id, nextSt);
                                await onRefresh();
                                setBannerSuccess(`${req.serviceName} status set to "${nextSt}".`);
                              } catch (err: any) {
                                setBannerError(err?.message || 'Failed to update work status.');
                              } finally {
                                setBusyAction(false);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer ${getTransferWorkStatusClass(
                              req.status
                            )}`}
                          >
                            {TRANSFER_WORK_STATUSES.map(st => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingCrewAssignment(null);
                              setCrewModalRequirement(req);
                              setShowCrewModal(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>Assign Crew</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingReq(req);
                              setReqEventId(req.eventId || '');
                              setReqCategory(req.workCategory);
                              setReqService(req.serviceName);
                              setReqDesc(req.workDescription || '');
                              setReqQty(req.quantity || 1);
                              setReqPeople(req.requiredPeople || 0);
                              setReqDate(req.eventDate || '');
                              setReqReportTime(req.reportingTime || '');
                              setReqStartTime(req.startTime || '');
                              setReqEndTime(req.endTime || '');
                              setReqVenue(req.venue || '');
                              setReqDeadline(req.deliveryDeadline || '');
                              setReqInstructions(req.specialInstructions || '');
                              setReqPrice(req.price !== undefined ? String(req.price) : '');
                              setReqNotes(req.notes || '');
                              setReqRoles(req.crewRequirements || []);
                              setShowReqModal(true);
                            }}
                            className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 cursor-pointer"
                            title="Edit Requirement"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={async () => {
                              if (!window.confirm(`Remove requirement "${req.serviceName}"?`)) return;
                              setBusyAction(true);
                              try {
                                await deleteTransferWorkRequirement(req.id);
                                await syncTransferOrderCountsAndTotals(order.id);
                                await onRefresh();
                                setBannerSuccess(`Removed "${req.serviceName}".`);
                              } catch (err: any) {
                                setBannerError(err?.message || 'Failed to remove requirement.');
                              } finally {
                                setBusyAction(false);
                              }
                            }}
                            className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            title="Remove Requirement"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {req.workDescription && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">{req.workDescription}</p>
                      )}

                      {/* Crew Needed vs Assigned Vacancy Warning */}
                      {(coverage.requiredTotal > 0 || coverage.assignedCount > 0) && (
                        <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {coverage.roleBreakdown.map((rb, idx) => (
                              <span
                                key={`${rb.designation}_${idx}`}
                                className={`px-2 py-0.5 rounded font-bold ${
                                  rb.missing > 0
                                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                }`}
                              >
                                {rb.designation}: {rb.assigned}/{rb.required}
                              </span>
                            ))}
                            {coverage.linkedAssignments.map(ca => (
                              <span
                                key={ca.id}
                                className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-semibold"
                              >
                                {ca.staffName}
                              </span>
                            ))}
                          </div>

                          {coverage.hasShortfall ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-extrabold">
                              <AlertTriangle className="h-3 w-3" />
                              Needs {coverage.missingCount} more crew ({coverage.assignedCount}/{coverage.requiredTotal})
                            </span>
                          ) : coverage.requiredTotal > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 font-extrabold">
                              <CheckCircle2 className="h-3 w-3" />
                              Crew Complete ({coverage.assignedCount}/{coverage.requiredTotal})
                            </span>
                          ) : null}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Files & References Section */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Paperclip className="h-4 w-4 text-amber-500" />
                <span>Files &amp; References ({(order.files || []).length})</span>
              </h3>
              <button
                type="button"
                onClick={() => onEdit(order)}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                + Manage Files
              </button>
            </div>

            {order.fileNotes && (
              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40 text-xs text-amber-900 dark:text-amber-200">
                <span className="font-bold">Folder / Source Notes: </span>
                {order.fileNotes}
              </div>
            )}

            {!order.files || order.files.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">
                No file references or sample images attached to this transfer order.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {order.files.map((file) => (
                  <div
                    key={file.id}
                    className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
                  >
                    {file.previewDataUrl ? (
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="h-12 w-12 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer"
                        title="Click to preview image"
                      >
                        <img
                          src={file.previewDataUrl}
                          alt={file.fileName}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="h-12 w-12 rounded-lg bg-slate-200/70 dark:bg-slate-700/70 flex items-center justify-center shrink-0 text-slate-500 dark:text-slate-300">
                        {file.category === 'Reference Images' || file.category === 'Customer Photos' ? (
                          <ImageIcon className="h-5 w-5" />
                        ) : (
                          <FileText className="h-5 w-5" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                        {file.category}
                      </span>
                      <p className="text-xs font-bold text-slate-800 dark:text-white truncate mt-1">
                        {file.fileName}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                        {file.fileSize ? <span>{Math.max(1, Math.round(file.fileSize / 1024))} KB</span> : null}
                        {file.fileUrl && (
                          <a
                            href={file.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
                          >
                            <span>Open Link</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      {file.notes && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {file.notes}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Crew Assignment Section */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-sky-500" />
                  <span>Crew Assignment ({orderCrewAssignments.length})</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Each crew member's work status is tracked independently from the overall transfer order status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingCrewAssignment(null);
                  setCrewModalRequirement(null);
                  setShowCrewModal(true);
                }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Assign Crew Member</span>
              </button>
            </div>

            {orderCrewAssignments.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No crew members assigned to this transfer order yet. Assign only the required specialists.
              </p>
            ) : (
              <div className="space-y-3">
                {orderCrewAssignments.map((ca) => {
                  const conflictInfo = findCrewScheduleConflicts(crewAssignments, {
                    staffId: ca.staffId,
                    orderDocId: order.id,
                    transferOrderDocId: order.id,
                    workRequirementId: ca.workRequirementId,
                    workDate: ca.workDate,
                    deadline: ca.deadline,
                    shift: ca.shift,
                    reportingTime: ca.reportingTime,
                    startTime: ca.startTime,
                    endTime: ca.endTime,
                    excludeAssignmentId: ca.id
                  });
                  const hasConflict = conflictInfo.differentOrderConflicts.length > 0;
                  const firstConflictOrderNo = conflictInfo.differentOrderConflicts[0]
                    ? getAssignmentOrderNumber(conflictInfo.differentOrderConflicts[0])
                    : '';

                  return (
                    <div
                      key={ca.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                              {ca.assignmentCode}
                            </span>
                            <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {ca.staffName}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/50">
                              {ca.designation}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {ca.workType}
                            </span>
                            {ca.replacedAt && ca.previousOperatorName && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                                Replaced {ca.previousOperatorName}
                              </span>
                            )}
                            {hasConflict && (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
                                title={`Overlap with ${conflictInfo.differentOrderConflicts.map(c => getAssignmentOrderNumber(c)).join(', ')}`}
                              >
                                <AlertTriangle className="h-3 w-3" />
                                Overlap ({firstConflictOrderNo})
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Task: {ca.specificTask}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Work status for ${ca.staffName}`}
                            disabled={busyAction}
                            value={ca.status}
                            onChange={(e) =>
                              handleCrewStatusChange(ca, e.target.value as CrewAssignmentStatus)
                            }
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer ${getAssignmentStatusClass(
                              ca.status
                            )}`}
                          >
                            {CREW_ASSIGNMENT_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>

                          {ca.status !== 'Cancelled' && ca.status !== 'Completed' && (
                            <button
                              type="button"
                              onClick={() => setReplacingAssignment(ca)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50 text-[11px] font-extrabold cursor-pointer"
                              title="Emergency Replace Operator"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>Replace</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setEditingCrewAssignment(ca);
                              setCrewModalRequirement(null);
                              setShowCrewModal(true);
                            }}
                            className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 cursor-pointer"
                            title="Edit / Reassign Crew"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setPayingAssignment(ca)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 text-[11px] font-bold cursor-pointer"
                            title="Record Crew Work Payment"
                          >
                            <IndianRupee className="h-3 w-3" />
                            <span>Pay</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleRemoveCrewAssignment(ca)}
                            className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            title="Remove Crew Assignment"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {ca.eventName && <span>Event: <strong className="text-indigo-600 dark:text-indigo-300">{ca.eventName}</strong></span>}
                        {ca.workDate && <span>Work Date: <strong className="text-slate-700 dark:text-slate-200">{ca.workDate}</strong></span>}
                        {ca.shift && <span>Shift: <strong className="text-slate-700 dark:text-slate-200">{ca.shift}</strong></span>}
                        {ca.reportingTime && <span>Reporting: <strong className="text-slate-700 dark:text-slate-200">{ca.reportingTime}</strong></span>}
                        {(ca.startTime || ca.endTime) && <span>Time: <strong className="text-slate-700 dark:text-slate-200">{[ca.startTime, ca.endTime].filter(Boolean).join(' – ')}</strong></span>}
                        {ca.workLocation && <span>Location: <strong className="text-slate-700 dark:text-slate-200">{ca.workLocation}</strong></span>}
                        {ca.deadline && <span>Deadline: <strong className="text-slate-700 dark:text-slate-200">{ca.deadline}</strong></span>}
                        {ca.agreedCharge !== undefined && ca.agreedCharge > 0 && (
                          <span>
                            Charge ({ca.chargeType || 'Fixed'}):{' '}
                            <strong className="text-slate-800 dark:text-white">
                              ₹{ca.agreedCharge.toLocaleString('en-IN')}
                            </strong>{' '}
                            • Paid: <strong className="text-emerald-600 dark:text-emerald-400">₹{(ca.paidCharge || 0).toLocaleString('en-IN')}</strong>
                            {(ca.remainingCharge || 0) > 0 && (
                              <> • Bal: <strong className="text-rose-600 dark:text-rose-400">₹{(ca.remainingCharge || 0).toLocaleString('en-IN')}</strong></>
                            )}
                          </span>
                        )}
                      </div>

                      {ca.specialInstructions && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-bold">Instructions:</span> {ca.specialInstructions}
                        </p>
                      )}
                      {ca.staffRemarks && (
                        <p className="text-[11px] text-indigo-600 dark:text-indigo-300">
                          <span className="font-bold">Staff Remark:</span> {ca.staffRemarks}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {(orderCrewAssignments.length > 0 || orderReplacementLogs.length > 0) && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-amber-500" />
                  <span>Operator Assignment &amp; Replacement History</span>
                </h4>
                <div className="space-y-2">
                  {orderCrewAssignments.map(ca => (
                    <div
                      key={`hist_${ca.id}`}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 text-[11px] flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-slate-800 dark:text-white">
                          {ca.assignmentCode} ({ca.designation}):
                        </span>{' '}
                        Initial: <strong>{ca.initialOperatorName || ca.staffName}</strong> ({ca.assignedDate}) →
                        Current: <strong className="text-sky-600 dark:text-sky-400">{ca.staffName}</strong>
                      </div>
                      <span className="font-extrabold text-slate-600 dark:text-slate-300">
                        Status: {ca.status}
                      </span>
                    </div>
                  ))}
                  {orderReplacementLogs.map(log => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40 text-[11px] space-y-0.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{log.previousOperatorName}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-amber-600" />
                          <span className="text-emerald-700 dark:text-emerald-400">{log.newOperatorName}</span>
                          <span className="text-slate-400 font-mono">({log.logCode})</span>
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(log.replacedAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">
                        Reason: <strong>{log.replacementReason}</strong> • Previous status: {log.previousStatus} • Replaced by: {log.replacedBy}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Payment History Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <IndianRupee className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>Payment History ({orderPayments.length})</span>
              </h3>
              {order.status !== 'Cancelled' && order.remainingAmount > 0 && (
                <button
                  type="button"
                  onClick={openAddPayment}
                  className="flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Record Payment</span>
                </button>
              )}
            </div>

            {orderPayments.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No payments recorded yet for this transfer order.
              </p>
            ) : (
              <>
                {/* Mobile Card View */}
                <div className="md:hidden space-y-3">
                  {orderPayments.map((pay) => (
                    <div
                      key={pay.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-extrabold text-slate-900 dark:text-white">
                            {pay.receiptNo}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {pay.paymentDate} • {pay.paymentMode}
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="font-black text-emerald-600 dark:text-emerald-400">
                            ₹{pay.amount.toLocaleString('en-IN')}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Bal: ₹{pay.remainingBalance.toLocaleString('en-IN')}
                          </p>
                        </div>
                      </div>
                      {(pay.paymentReference || pay.notes) && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                          {pay.paymentReference && <p>Ref: {pay.paymentReference}</p>}
                          {pay.notes && <p>{pay.notes}</p>}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setReceiptModal({ mode: 'payment', payment: pay })}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Print / PDF Receipt</span>
                      </button>
                    </div>
                  ))}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase text-slate-400">
                        <th className="py-2.5 pr-3">Receipt No.</th>
                        <th className="py-2.5 pr-3">Date</th>
                        <th className="py-2.5 pr-3">Mode &amp; Ref</th>
                        <th className="py-2.5 pr-3 text-right">Amount</th>
                        <th className="py-2.5 pr-3 text-right">Balance After</th>
                        <th className="py-2.5 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {orderPayments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 pr-3 font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                            {pay.receiptNo}
                          </td>
                          <td className="py-3 pr-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{pay.paymentDate}</td>
                          <td className="py-3 pr-3">
                            <span className="font-bold text-slate-800 dark:text-slate-200">{pay.paymentMode}</span>
                            {pay.paymentReference && (
                              <p className="text-[11px] text-slate-400">Ref: {pay.paymentReference}</p>
                            )}
                            {pay.notes && <p className="text-[11px] text-slate-400">{pay.notes}</p>}
                          </td>
                          <td className="py-3 pr-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                            ₹{pay.amount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 pr-3 text-right font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                            ₹{pay.remainingBalance.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setReceiptModal({ mode: 'payment', payment: pay })}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                            >
                              <Printer className="h-3 w-3" />
                              <span>Print / PDF</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Column: Financial Summary & Status Timeline */}
        <div className="space-y-5 sm:space-y-6 min-w-0">
          {/* Price & Payment Summary */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 shadow-xs space-y-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Price &amp; Payment Summary
            </h3>

            <div className="space-y-2.5 text-sm">
              {order.workChargesTotal !== undefined && order.workChargesTotal > 0 && (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Total Work Charges</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums shrink-0">
                    ₹{order.workChargesTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              {order.discount !== undefined && order.discount > 0 && (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20">
                  <span className="text-xs font-bold text-amber-700 dark:text-amber-300">Discount</span>
                  <span className="font-bold text-amber-700 dark:text-amber-300 tabular-nums shrink-0">
                    - ₹{order.discount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Final Order Amount</span>
                <span className="font-black text-slate-900 dark:text-white tabular-nums shrink-0">
                  ₹{order.totalAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30">
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Paid Amount</span>
                <span className="font-black text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                  ₹{order.paidAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30">
                <span className="text-xs font-bold text-rose-700 dark:text-rose-300">Remaining Balance</span>
                <span className="font-black text-rose-700 dark:text-rose-300 tabular-nums shrink-0">
                  ₹{order.remainingAmount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                <span>Collection Progress</span>
                <span>{paidPercent}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${paidPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Order Status History Timeline */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-xs space-y-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <History className="h-4 w-4 text-indigo-500" />
              <span>Status History</span>
            </h3>

            {orderHistory.length === 0 ? (
              <p className="text-xs text-slate-400">No status transitions logged yet.</p>
            ) : (
              <div className="space-y-3">
                {orderHistory.map((item) => (
                  <div
                    key={item.id}
                    className="relative pl-4 border-l-2 border-indigo-200 dark:border-indigo-800 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {item.fromStatus} → {item.toStatus}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(item.changedAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                    </div>
                    {item.note && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.note}</p>
                    )}
                    {item.changedBy && (
                      <p className="text-[10px] text-slate-400">By {item.changedBy}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Danger Zone: Delete Order */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-xs">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold transition-colors cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete Transfer Order</span>
              </button>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  Delete {order.transferOrderId}? Existing payment receipts remain archived for audit safety.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleDeleteOrder}
                    className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleRecordPayment}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                Collect Payment • {order.transferOrderId}
              </h3>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-semibold">Remaining Balance</span>
              <span className="font-black text-rose-600 dark:text-rose-400 text-sm tabular-nums">
                ₹{order.remainingAmount.toLocaleString('en-IN')}
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Payment Amount (₹) *
                </label>
                <button
                  type="button"
                  onClick={() => setPayAmount(String(order.remainingAmount))}
                  className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Fill Full Balance
                </button>
              </div>
              <input
                type="number"
                min="1"
                max={order.remainingAmount}
                step="0.01"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Payment Mode
                </label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as TransferPaymentMode)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Payment Reference / UTR / Txn ID (Optional)
              </label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="e.g. UPI-432198765"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Payment Notes (Optional)
              </label>
              <input
                type="text"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="e.g. Second installment on delivery"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
              >
                {busyAction ? 'Saving...' : 'Save & Generate Receipt'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Change Status Modal */}
      {showStatusModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Update Order Status
              </h3>
              <button
                type="button"
                onClick={() => setShowStatusModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                New Status
              </label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as TransferOrderStatus)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white"
              >
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Status Note (Optional)
              </label>
              <textarea
                rows={3}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="e.g. Album printing completed and quality checked"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowStatusModal(false)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => handleQuickStatusChange(nextStatus, statusNote)}
                className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
              >
                {busyAction ? 'Updating...' : 'Update Status'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Preview Lightbox */}
      {previewFile && previewFile.previewDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto my-auto p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {previewFile.fileName}
              </p>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={previewFile.previewDataUrl}
              alt={previewFile.fileName}
              className="w-full max-h-[70vh] object-contain rounded-xl bg-slate-100 dark:bg-slate-800"
            />
          </div>
        </div>
      )}

      {/* Order / Payment Receipt Print & PDF Modal */}
      {receiptModal && (
        <TransferOrderReceiptView
          mode={receiptModal.mode}
          order={order}
          payment={receiptModal.payment}
          payments={orderPayments}
          events={orderEvents}
          workRequirements={orderRequirements}
          settings={settings}
          onClose={() => setReceiptModal(null)}
        />
      )}

      {/* Smart Operator Assignment Add / Edit Modal */}
      {showCrewModal && (
        <UniversalOperatorAssignmentModal
          orderType="transfer"
          orderDocId={order.id}
          orderNumber={order.transferOrderId}
          partnerOrCustomerName={order.studioName}
          orderWorkTitle={order.workTitle}
          defaultWorkDate={order.orderDate}
          defaultDeadline={order.deliveryDate}
          defaultWorkLocation={order.address}
          operators={staffMembers}
          designations={designations}
          allAssignments={crewAssignments}
          editingAssignment={editingCrewAssignment}
          workRequirements={orderRequirements}
          events={orderEvents}
          preselectedRequirement={crewModalRequirement}
          onClose={() => {
            setShowCrewModal(false);
            setEditingCrewAssignment(null);
            setCrewModalRequirement(null);
          }}
          onSaved={async () => {
            await onRefresh();
            setBannerSuccess(
              editingCrewAssignment
                ? 'Operator assignment updated.'
                : 'Operator assigned to transfer order.'
            );
          }}
        />
      )}

      {/* Emergency Operator Replacement Modal */}
      {replacingAssignment && (
        <ReplaceOperatorModal
          assignment={replacingAssignment}
          operators={staffMembers}
          allAssignments={crewAssignments}
          adminEmail={adminEmail}
          onClose={() => setReplacingAssignment(null)}
          onReplaced={async msg => {
            await onRefresh();
            setBannerSuccess(msg);
          }}
        />
      )}

      {/* Add / Edit Work Requirement Modal */}
      {showReqModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <form
            onSubmit={async e => {
              e.preventDefault();
              if (!reqCategory.trim() || !reqService.trim()) {
                setBannerError('Work Category and Service Name are required.');
                return;
              }
              setBusyAction(true);
              setBannerError(null);
              try {
                const matchedEv = orderEvents.find(ev => ev.id === reqEventId);
                const parsedPrice =
                  reqPrice.trim() !== '' && !isNaN(Number(reqPrice))
                    ? Math.max(0, Number(reqPrice))
                    : null;

                if (editingReq) {
                  await updateTransferWorkRequirement(editingReq.id, {
                    eventId: matchedEv ? matchedEv.id : null,
                    eventName: matchedEv ? matchedEv.eventName : null,
                    workCategory: reqCategory,
                    serviceName: reqService,
                    workDescription: reqDesc,
                    quantity: reqQty,
                    requiredPeople: reqPeople,
                    crewRequirements: reqRoles,
                    eventDate: reqDate,
                    reportingTime: reqReportTime,
                    startTime: reqStartTime,
                    endTime: reqEndTime,
                    venue: reqVenue,
                    deliveryDeadline: reqDeadline,
                    specialInstructions: reqInstructions,
                    price: parsedPrice,
                    notes: reqNotes
                  });
                } else {
                  await addTransferWorkRequirement({
                    transferOrderDocId: order.id,
                    transferOrderId: order.transferOrderId,
                    studioId: order.studioId,
                    studioName: order.studioName,
                    eventId: matchedEv?.id,
                    eventName: matchedEv?.eventName,
                    workCategory: reqCategory,
                    serviceName: reqService,
                    workDescription: reqDesc,
                    quantity: reqQty,
                    requiredPeople: reqPeople,
                    crewRequirements: reqRoles,
                    eventDate: reqDate,
                    reportingTime: reqReportTime,
                    startTime: reqStartTime,
                    endTime: reqEndTime,
                    venue: reqVenue,
                    deliveryDeadline: reqDeadline,
                    specialInstructions: reqInstructions,
                    price: parsedPrice === null ? undefined : parsedPrice,
                    notes: reqNotes,
                    status: 'Pending'
                  });
                }
                await syncTransferOrderCountsAndTotals(order.id);
                await onRefresh();
                setShowReqModal(false);
                setBannerSuccess(editingReq ? 'Work requirement updated.' : 'Work requirement added.');
              } catch (err: any) {
                setBannerError(err?.message || 'Failed to save work requirement.');
              } finally {
                setBusyAction(false);
              }
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4 shadow-2xl my-auto text-xs"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                {editingReq ? `Edit ${editingReq.requirementCode}` : `Add Work Requirement • ${order.transferOrderId}`}
              </h3>
              <button
                type="button"
                onClick={() => setShowReqModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Work Category *</label>
                <select
                  value={reqCategory}
                  onChange={e => {
                    const nextCat = e.target.value;
                    setReqCategory(nextCat);
                    const svcs = activeCatalog.filter(s => s.categoryName === nextCat);
                    if (svcs.length > 0) setReqService(svcs[0].serviceName);
                  }}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                >
                  {Array.from(new Set([...catalogCategories, reqCategory].filter(Boolean))).map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Service Name *</label>
                <select
                  value={
                    activeCatalog.some(s => s.categoryName === reqCategory && s.serviceName === reqService)
                      ? reqService
                      : '__CUSTOM__'
                  }
                  onChange={e => {
                    if (e.target.value !== '__CUSTOM__') setReqService(e.target.value);
                    else setReqService('');
                  }}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                >
                  {activeCatalog
                    .filter(s => s.categoryName === reqCategory)
                    .map(s => (
                      <option key={s.id} value={s.serviceName}>{s.serviceName}</option>
                    ))}
                  <option value="__CUSTOM__">+ Custom Service Name</option>
                </select>
                {!activeCatalog.some(s => s.categoryName === reqCategory && s.serviceName === reqService) && (
                  <input
                    type="text"
                    placeholder="Type custom service..."
                    value={reqService}
                    onChange={e => setReqService(e.target.value)}
                    className="mt-1.5 w-full p-2 rounded-xl border border-amber-300 dark:border-indigo-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                )}
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Linked Event</label>
                <select
                  value={reqEventId}
                  onChange={e => {
                    setReqEventId(e.target.value);
                    const ev = orderEvents.find(x => x.id === e.target.value);
                    if (ev) {
                      if (!reqDate) setReqDate(ev.eventDate);
                      if (!reqVenue) setReqVenue(ev.venue || ev.location || '');
                    }
                  }}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">Non-Event / General Work</option>
                  {orderEvents.map(ev => (
                    <option key={ev.id} value={ev.id}>{ev.eventName} ({ev.eventDate})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Qty</label>
                <input
                  type="number"
                  min={1}
                  value={reqQty}
                  onChange={e => setReqQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Crew Needed</label>
                <input
                  type="number"
                  min={0}
                  value={reqPeople}
                  onChange={e => setReqPeople(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Price ₹ (Opt)</label>
                <input
                  type="number"
                  min={0}
                  value={reqPrice}
                  onChange={e => setReqPrice(e.target.value)}
                  placeholder="Optional"
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Work Date</label>
                <input
                  type="date"
                  value={reqDate}
                  onChange={e => setReqDate(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Deadline</label>
                <input
                  type="date"
                  value={reqDeadline}
                  onChange={e => setReqDeadline(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Reporting Time (e.g. 09:00 AM)"
                value={reqReportTime}
                onChange={e => setReqReportTime(e.target.value)}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              <input
                type="time"
                value={reqStartTime}
                onChange={e => setReqStartTime(e.target.value)}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              <input
                type="time"
                value={reqEndTime}
                onChange={e => setReqEndTime(e.target.value)}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Venue / Location"
                value={reqVenue}
                onChange={e => setReqVenue(e.target.value)}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-200">Required Roles</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = [
                      ...reqRoles,
                      {
                        id: `role_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                        designation: activeDesignations[0]?.name || 'Traditional Photographer',
                        count: 1
                      }
                    ];
                    setReqRoles(next);
                    setReqPeople(next.reduce((s, r) => s + r.count, 0));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-bold cursor-pointer"
                >
                  + Add Role
                </button>
              </div>
              {reqRoles.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {reqRoles.map(role => (
                    <div key={role.id} className="flex items-center gap-2">
                      <select
                        value={role.designation}
                        onChange={e => {
                          setReqRoles(prev =>
                            prev.map(r => (r.id === role.id ? { ...r, designation: e.target.value } : r))
                          );
                        }}
                        className="flex-1 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      >
                        {activeDesignations.map(d => (
                          <option key={d.id} value={d.name}>{d.name}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={role.count}
                        onChange={e => {
                          const cnt = Math.max(1, Number(e.target.value) || 1);
                          const next = reqRoles.map(r => (r.id === role.id ? { ...r, count: cnt } : r));
                          setReqRoles(next);
                          setReqPeople(next.reduce((s, r) => s + r.count, 0));
                        }}
                        className="w-14 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center font-bold text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = reqRoles.filter(r => r.id !== role.id);
                          setReqRoles(next);
                          setReqPeople(next.reduce((s, r) => s + r.count, 0));
                        }}
                        className="p-1 text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Work Description"
                value={reqDesc}
                onChange={e => setReqDesc(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Special Instructions"
                value={reqInstructions}
                onChange={e => setReqInstructions(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowReqModal(false)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
              >
                {busyAction ? 'Saving...' : editingReq ? 'Save Requirement' : 'Add Requirement'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Crew Task Payment Modal */}
      {payingAssignment && (
        <StaffPaymentModal
          staffMembers={staffMembers}
          assignments={crewAssignments}
          preselectedStaffId={payingAssignment.staffId}
          preselectedAssignment={payingAssignment}
          onClose={() => setPayingAssignment(null)}
          onSaved={async () => {
            await onRefresh();
            setBannerSuccess(`Recorded payment for ${payingAssignment.staffName}.`);
          }}
        />
      )}
    </div>
  );
}
