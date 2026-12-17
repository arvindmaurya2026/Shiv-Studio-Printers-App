import React, { useState } from 'react';
import { 
  ShoppingCart, 
  Search, 
  Filter, 
  Plus, 
  Edit2, 
  Trash2, 
  Receipt, 
  Camera, 
  Printer, 
  Calendar,
  IndianRupee,
  CheckCircle2,
  AlertCircle,
  Wallet,
  Package,
  X,
  Users
} from 'lucide-react';
import {
  Order,
  OrderStatus,
  StaffMember,
  StaffDesignation,
  CrewAssignment,
  OperatorReplacementLog
} from '../types';
import { deleteOrder, updateOrder, getAssignmentOrderDocId } from '../dbService';
import { getInstallmentPaidAmount, getInstallmentRemaining } from '../utils/installmentUtils';
import { OrderOperatorAssignmentsModal } from './operators/ReusableOperatorAssignment';

interface OrderListProps {
  orders: Order[];
  staffMembers?: StaffMember[];
  designations?: StaffDesignation[];
  crewAssignments?: CrewAssignment[];
  operatorReplacementLogs?: OperatorReplacementLog[];
  adminEmail?: string;
  onNewOrder: () => void;
  onEditOrder: (order: Order) => void;
  onSelectInvoice: (order: Order) => void;
  onCollectPayment?: (order: Order) => void;
  onRefresh: () => Promise<void> | void;
}

export default function OrderList({ 
  orders, 
  staffMembers = [],
  designations = [],
  crewAssignments = [],
  operatorReplacementLogs = [],
  adminEmail = 'Admin',
  onNewOrder, 
  onEditOrder, 
  onSelectInvoice,
  onCollectPayment,
  onRefresh 
}: OrderListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [viewingPackageOrder, setViewingPackageOrder] = useState<Order | null>(null);
  const [viewingInstallmentsOrder, setViewingInstallmentsOrder] = useState<Order | null>(null);
  const [managingOperatorsOrder, setManagingOperatorsOrder] = useState<Order | null>(null);

  const operatorsByOrderDocId = React.useMemo(() => {
    const map = new Map<string, CrewAssignment[]>();
    crewAssignments.forEach(a => {
      if (a.status === 'Cancelled') return;
      const docId = getAssignmentOrderDocId(a);
      if (!docId) return;
      const arr = map.get(docId) || [];
      arr.push(a);
      map.set(docId, arr);
    });
    return map;
  }, [crewAssignments]);

  // Filter calculations
  const filteredOrders = orders.filter(o => {
    const matchesSearch = 
      o.orderId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.customerMobile.includes(searchQuery) ||
      o.serviceType.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
    const matchesCategory = categoryFilter === 'all' || o.category === categoryFilter;

    return matchesSearch && matchesStatus && matchesCategory;
  });

  const handleDelete = async (id: string, orderId: string) => {
    if (window.confirm(`Are you sure you want to delete order ${orderId}? This cannot be undone.`)) {
      try {
        await deleteOrder(id);
        onRefresh();
      } catch (err: any) {
        alert('Failed to delete order: ' + err.message);
      }
    }
  };

  const handleStatusChange = async (id: string, newStatus: OrderStatus) => {
    try {
      await updateOrder(id, { status: newStatus });
      onRefresh();
    } catch (err: any) {
      alert('Failed to update status: ' + err.message);
    }
  };

  const getStatusBadgeStyles = (status: OrderStatus) => {
    switch (status) {
      case 'Pending':
        return 'bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 border border-red-200/40 dark:border-red-900/40';
      case 'Processing':
        return 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border border-amber-200/40 dark:border-amber-900/40';
      case 'Ready':
        return 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border border-indigo-200/40 dark:border-indigo-900/40';
      case 'Delivered':
        return 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-200/40 dark:border-emerald-900/40';
    }
  };

  return (
    <div className="space-y-4">
      
      {/* Title & Action Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl transition-colors">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <ShoppingCart className="h-5.5 w-5.5 text-amber-500 shrink-0" />
            <span>Studio &amp; Printing Orders</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">Manage live bookings, workflow schedules, payments, and generated invoices</p>
        </div>
        <button
          id="list-add-order-btn"
          onClick={onNewOrder}
          className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs px-4 py-2.5 min-h-[42px] rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="h-4.5 w-4.5" />
          <span>Book New Service</span>
        </button>
      </div>

      {/* Filters Area */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl transition-colors text-xs font-semibold">
        
        {/* Search */}
        <div className="sm:col-span-2 relative min-w-0">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="h-4 w-4" />
          </div>
          <input
            id="order-search-input"
            type="text"
            placeholder="Search by ID, customer name, service..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-hidden text-slate-800 dark:text-white transition-all"
          />
        </div>

        {/* Category filter */}
        <div className="relative">
          <select
            id="filter-category-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white appearance-none cursor-pointer"
          >
            <option value="all">All Service Sectors</option>
            <option value="studio">Studio Services</option>
            <option value="printing">Printing Press</option>
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
            ▼
          </div>
        </div>

        {/* Status filter */}
        <div className="relative">
          <select
            id="filter-status-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white appearance-none cursor-pointer"
          >
            <option value="all">All Work Statuses</option>
            <option value="Pending">🔴 Pending</option>
            <option value="Processing">🟡 Processing</option>
            <option value="Ready">🔵 Ready for Delivery</option>
            <option value="Delivered">🟢 Delivered</option>
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
            ▼
          </div>
        </div>

      </div>

      {/* Orders List Layout */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs transition-colors">
        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/70">
          {filteredOrders.length === 0 ? (
            <div className="text-center py-10 px-4 text-xs text-slate-400">
              No studio or printing orders matching your search queries.
            </div>
          ) : (
            filteredOrders.map((ord) => {
              const balance = ord.balancePayment;
              const assignedOps = operatorsByOrderDocId.get(ord.id) || [];
              return (
                <div key={ord.id} className="p-4 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-extrabold text-slate-800 dark:text-white font-mono text-sm">
                          {ord.orderId}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-full ${
                            ord.category === 'studio'
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                              : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400'
                          }`}
                        >
                          {ord.category === 'studio' ? <Camera className="h-3 w-3" /> : <Printer className="h-3 w-3" />}
                          {ord.category.toUpperCase()}
                        </span>
                      </div>
                      <p className="font-extrabold text-slate-800 dark:text-white text-sm mt-1 truncate">
                        {ord.customerName}
                      </p>
                      <p className="text-[11px] text-slate-400">{ord.customerMobile}</p>
                    </div>
                    <select
                      aria-label={`Order status for ${ord.orderId}`}
                      value={ord.status}
                      onChange={(e) => handleStatusChange(ord.id, e.target.value as OrderStatus)}
                      className={`p-1.5 pr-6 min-h-[36px] rounded-lg text-[10px] font-extrabold uppercase tracking-wide cursor-pointer focus:outline-hidden shrink-0 ${getStatusBadgeStyles(ord.status)}`}
                    >
                      <option value="Pending">🔴 Pending</option>
                      <option value="Processing">🟡 Process</option>
                      <option value="Ready">🔵 Ready</option>
                      <option value="Delivered">🟢 Done</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <p className="font-bold text-slate-800 dark:text-white">{ord.serviceType}</p>
                    {ord.packageName && (
                      <button
                        type="button"
                        onClick={() => setViewingPackageOrder(ord)}
                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer max-w-full"
                      >
                        <Package className="h-3 w-3 shrink-0" />
                        <span className="truncate">{ord.packageName}</span>
                      </button>
                    )}
                    {ord.details && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                        {ord.details}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                    <div className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>
                        Del: {new Date(ord.deliveryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                    <div className="text-right tabular-nums">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold mr-2">
                        Total: ₹{ord.totalAmount.toLocaleString('en-IN')}
                      </span>
                      {balance > 0 ? (
                        <span className="text-amber-600 dark:text-amber-400 font-extrabold">
                          Bal: ₹{balance.toLocaleString('en-IN')}
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400 font-black uppercase">
                          Paid
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setManagingOperatorsOrder(ord)}
                      className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-md cursor-pointer ${
                        assignedOps.length > 0
                          ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/50'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Users className="h-3 w-3 shrink-0" />
                      <span>
                        {assignedOps.length > 0
                          ? `${assignedOps.length} Operator${assignedOps.length > 1 ? 's' : ''}: ${assignedOps.map(a => a.staffName).join(', ')}`
                          : 'Assign Operator'}
                      </span>
                    </button>

                    {ord.installments && ord.installments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setViewingInstallmentsOrder(ord)}
                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                      >
                        <Wallet className="h-3 w-3 shrink-0" />
                        <span>
                          {ord.installmentPlanType === 'standard_50_40_10' ? '50-40-10' : 'Custom'} •{' '}
                          {ord.installments.filter(i => i.status === 'Paid').length}/{ord.installments.length} Paid
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setManagingOperatorsOrder(ord)}
                      className="px-3 min-h-[38px] bg-sky-600 hover:bg-sky-700 text-white rounded-lg inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Operators</span>
                    </button>
                    {onCollectPayment && (
                      <button
                        type="button"
                        onClick={() => onCollectPayment(ord)}
                        className="px-3 min-h-[38px] bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>Pay</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectInvoice(ord)}
                      className="px-3 min-h-[38px] bg-amber-500 hover:bg-amber-600 text-white rounded-lg inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      <span>Bill</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditOrder(ord)}
                      className="p-2 min-w-[38px] min-h-[38px] bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg inline-flex items-center justify-center cursor-pointer"
                      title="Edit booking"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ord.id, ord.orderId)}
                      className="p-2 min-w-[38px] min-h-[38px] bg-red-50 hover:bg-red-100 dark:bg-red-950/20 text-red-500 rounded-lg inline-flex items-center justify-center cursor-pointer"
                      title="Delete booking"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop & Tablet Table View (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-900/50">
                <th className="py-3 px-4">Order ID &amp; Date</th>
                <th className="py-3 px-4">Customer Details</th>
                <th className="py-3 px-4">Service Details</th>
                <th className="py-3 px-4">Target Delivery</th>
                <th className="py-3 px-4">Financial Summary</th>
                <th className="py-3 px-4">Production Stage</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400">
                    No studio or printing orders matching your search queries.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => {
                  const balance = ord.balancePayment;
                  const assignedOps = operatorsByOrderDocId.get(ord.id) || [];
                  return (
                    <tr key={ord.id} className="border-b border-slate-50 dark:border-slate-800/40 hover:bg-slate-50/40 dark:hover:bg-slate-800/25 transition-colors">
                      
                      {/* 1. Order ID & date */}
                      <td className="py-3.5 px-4">
                        <p className="font-extrabold text-slate-800 dark:text-white font-mono text-sm">{ord.orderId}</p>
                        <span className="text-[10px] text-slate-400">Booked {new Date(ord.createdAt).toLocaleDateString('en-IN')}</span>
                      </td>

                      {/* 2. Customer contact */}
                      <td className="py-3.5 px-4">
                        <p className="font-extrabold text-slate-800 dark:text-white leading-tight">{ord.customerName}</p>
                        <span className="text-[10px] text-slate-400">{ord.customerMobile}</span>
                      </td>

                      {/* 3. Service classified */}
                      <td className="py-3.5 px-4 max-w-[200px]">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className={`inline-flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-full ${
                            ord.category === 'studio' 
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400' 
                              : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400'
                          }`}>
                            {ord.category === 'studio' ? <Camera className="h-3 w-3" /> : <Printer className="h-3 w-3" />}
                            {ord.category.toUpperCase()}
                          </span>
                          <span className="font-bold text-slate-800 dark:text-white truncate">{ord.serviceType}</span>
                        </div>
                        {ord.packageName && (
                          <button
                            type="button"
                            onClick={() => setViewingPackageOrder(ord)}
                            className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                            title="View complete saved package details"
                          >
                            <Package className="h-3 w-3 shrink-0" />
                            <span className="truncate max-w-[160px]">{ord.packageName}</span>
                          </button>
                        )}
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 line-clamp-2 leading-snug">{ord.details}</p>
                        {assignedOps.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setManagingOperatorsOrder(ord)}
                            className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:underline cursor-pointer max-w-full"
                            title={assignedOps.map(a => `${a.staffName} (${a.designation})`).join(', ')}
                          >
                            <Users className="h-3 w-3 shrink-0" />
                            <span className="truncate max-w-[160px]">
                              {assignedOps.length} Op: {assignedOps.map(a => a.staffName).join(', ')}
                            </span>
                          </button>
                        )}
                      </td>

                      {/* 4. Target dates */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                          <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold">{new Date(ord.deliveryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                        </div>
                      </td>

                      {/* 5. Payments breakdown */}
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-500 dark:text-slate-400 text-[10px]">Total: ₹{ord.totalAmount.toLocaleString('en-IN')}</p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {balance > 0 ? (
                            <>
                              <span className="text-amber-600 dark:text-amber-400 font-extrabold text-xs">Bal: ₹{balance.toLocaleString('en-IN')}</span>
                              <span className="text-[9px] bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border border-amber-200/20 px-1.5 py-0.2 rounded-full font-bold uppercase tracking-wide">Due</span>
                            </>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400 font-black text-xs uppercase flex items-center gap-0.5">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Paid
                            </span>
                          )}
                        </div>
                        {ord.installments && ord.installments.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setViewingInstallmentsOrder(ord)}
                            className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                            title="View installment schedule"
                          >
                            <Wallet className="h-3 w-3 shrink-0" />
                            <span>
                              {ord.installmentPlanType === 'standard_50_40_10' ? '50-40-10' : 'Custom'} •{' '}
                              {ord.installments.filter(i => i.status === 'Paid').length}/{ord.installments.length} Paid
                            </span>
                          </button>
                        )}
                      </td>

                      {/* 6. Live status select */}
                      <td className="py-3.5 px-4">
                        <div className="relative">
                          <select
                            id={`status-dropdown-${ord.id}`}
                            value={ord.status}
                            onChange={(e) => handleStatusChange(ord.id, e.target.value as OrderStatus)}
                            className={`p-1.5 pr-6 rounded-lg text-[10px] font-extrabold uppercase tracking-wide cursor-pointer focus:outline-hidden ${getStatusBadgeStyles(ord.status)}`}
                          >
                            <option value="Pending">🔴 Pending</option>
                            <option value="Processing">🟡 Process</option>
                            <option value="Ready">🔵 Ready</option>
                            <option value="Delivered">🟢 Done</option>
                          </select>
                        </div>
                      </td>

                      {/* 7. Action items */}
                      <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <button
                          id={`assign-operators-btn-${ord.id}`}
                          type="button"
                          onClick={() => setManagingOperatorsOrder(ord)}
                          className="p-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg transition-colors border border-sky-500/20 inline-flex items-center cursor-pointer"
                          title="Assign / Replace Operators"
                        >
                          <Users className="h-3.5 w-3.5" />
                        </button>
                        {onCollectPayment && (
                          <button
                            id={`collect-payment-btn-${ord.id}`}
                            onClick={() => onCollectPayment(ord)}
                            className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors border border-emerald-500/20 inline-flex items-center cursor-pointer"
                            title="Collect Payment"
                          >
                            <Wallet className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          id={`invoice-btn-${ord.id}`}
                          onClick={() => onSelectInvoice(ord)}
                          className="p-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg transition-colors border border-amber-400/20 inline-flex items-center"
                          title="Generate Invoice / Receipt"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                        </button>
                        <button
                          id={`edit-order-btn-${ord.id}`}
                          onClick={() => onEditOrder(ord)}
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 hover:text-slate-800 dark:text-slate-300 rounded-lg transition-colors border border-slate-200/50 dark:border-slate-750 inline-flex items-center"
                          title="Edit booking"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          id={`delete-order-btn-${ord.id}`}
                          onClick={() => handleDelete(ord.id, ord.orderId)}
                          className="p-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/20 dark:hover:bg-red-950/40 text-red-500 rounded-lg transition-colors border border-red-200/20 inline-flex items-center"
                          title="Delete booking"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Complete Saved Package Details Modal */}
      {viewingPackageOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="min-w-0">
                <h3 className="font-black text-sm text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Package className="h-4.5 w-4.5 text-amber-500 shrink-0" />
                  <span className="truncate">{viewingPackageOrder.packageName}</span>
                </h3>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Booking {viewingPackageOrder.orderId} • Final Price: ₹{(viewingPackageOrder.packagePrice ?? viewingPackageOrder.totalAmount).toLocaleString('en-IN')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingPackageOrder(null)}
                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {viewingPackageOrder.packageDescription && (
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{viewingPackageOrder.packageDescription}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 dark:bg-slate-850/60 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-800">
              {viewingPackageOrder.packageDuration && (
                <p><strong className="text-slate-800 dark:text-white">Duration:</strong> {viewingPackageOrder.packageDuration}</p>
              )}
              {viewingPackageOrder.mediaCounts && (
                <p><strong className="text-slate-800 dark:text-white">Photos/Videos/Reels:</strong> {viewingPackageOrder.mediaCounts}</p>
              )}
              {viewingPackageOrder.photoVideoDetails && (
                <p className="sm:col-span-2"><strong className="text-slate-800 dark:text-white">Photo &amp; Video:</strong> {viewingPackageOrder.photoVideoDetails}</p>
              )}
              {viewingPackageOrder.albumDetails && (
                <p className="sm:col-span-2"><strong className="text-slate-800 dark:text-white">Album Details:</strong> {viewingPackageOrder.albumDetails}</p>
              )}
              {viewingPackageOrder.packageDeliverables && (
                <p className="sm:col-span-2"><strong className="text-slate-800 dark:text-white">Deliverables:</strong> {viewingPackageOrder.packageDeliverables}</p>
              )}
              {viewingPackageOrder.otherInclusions && (
                <p className="sm:col-span-2"><strong className="text-slate-800 dark:text-white">Other Inclusions:</strong> {viewingPackageOrder.otherInclusions}</p>
              )}
            </div>

            {viewingPackageOrder.packageServices && viewingPackageOrder.packageServices.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Included Services</p>
                <ul className="space-y-1 max-h-44 overflow-y-auto pr-1">
                  {viewingPackageOrder.packageServices.map((srv, idx) => (
                    <li key={srv.id || idx} className="flex justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-850">
                      <span>
                        <strong className="text-slate-800 dark:text-white">{srv.serviceName}</strong>
                        {srv.description ? ` — ${srv.description}` : ''}
                      </span>
                      <span className="font-bold text-slate-500 shrink-0">Qty: {srv.quantity}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewingPackageOrder(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Installment Schedule Modal */}
      {viewingInstallmentsOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="min-w-0">
                <h3 className="font-black text-sm text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Wallet className="h-4.5 w-4.5 text-emerald-500 shrink-0" />
                  <span className="truncate">Installment Schedule — {viewingInstallmentsOrder.orderId}</span>
                </h3>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {viewingInstallmentsOrder.customerName} •{' '}
                  {viewingInstallmentsOrder.installmentPlanType === 'standard_50_40_10'
                    ? 'Standard 3 Installments (50% - 40% - 10%)'
                    : 'Custom Installment Plan'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingInstallmentsOrder(null)}
                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {(viewingInstallmentsOrder.installments || []).map((inst, idx) => {
                const paid = getInstallmentPaidAmount(inst);
                const rem = getInstallmentRemaining(inst);
                return (
                  <div
                    key={inst.id || idx}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-extrabold text-slate-800 dark:text-white">
                        #{idx + 1} {inst.label}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {inst.dueDate
                          ? `Due: ${new Date(inst.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
                          : 'No due date set'}
                        {paid > 0 && ` • Paid: ₹${paid.toLocaleString('en-IN')}`}
                        {rem > 0 && ` • Due: ₹${rem.toLocaleString('en-IN')}`}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-black text-slate-900 dark:text-white">
                        ₹{Number(inst.amount || 0).toLocaleString('en-IN')}
                      </p>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase ${
                          inst.status === 'Paid'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : inst.status === 'Partially Paid'
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                        }`}
                      >
                        {inst.status || 'Pending'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewingInstallmentsOrder(null)}
                className="w-full sm:w-auto px-4 py-2 min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                Close
              </button>
              {onCollectPayment && viewingInstallmentsOrder.balancePayment > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const ord = viewingInstallmentsOrder;
                    setViewingInstallmentsOrder(null);
                    onCollectPayment(ord);
                  }}
                  className="w-full sm:w-auto px-4 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  Collect Installment Payment
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Order Operators Assignment & Replacement Modal */}
      {managingOperatorsOrder && (
        <OrderOperatorAssignmentsModal
          orderType="booking"
          orderDocId={managingOperatorsOrder.id}
          orderNumber={managingOperatorsOrder.orderId}
          partnerOrCustomerName={managingOperatorsOrder.customerName}
          orderWorkTitle={managingOperatorsOrder.serviceType}
          defaultWorkDate={managingOperatorsOrder.orderDate}
          defaultDeadline={managingOperatorsOrder.deliveryDate}
          operators={staffMembers}
          designations={designations}
          allAssignments={crewAssignments}
          replacementLogs={operatorReplacementLogs}
          adminEmail={adminEmail}
          onClose={() => setManagingOperatorsOrder(null)}
          onRefresh={onRefresh}
        />
      )}

    </div>
  );
}
