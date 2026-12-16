import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  Printer,
  TrendingDown,
  BadgeIndianRupee,
  Zap,
  ShoppingCart,
  Wallet,
  ArrowLeftRight
} from 'lucide-react';
import {
  Order,
  Expense,
  Customer,
  QuickSale,
  PaymentRecord,
  PaymentMode,
  TransferOrder,
  TransferOrderPayment
} from '../types';

interface ReportsProps {
  orders: Order[];
  expenses: Expense[];
  customers: Customer[];
  quickSales?: QuickSale[];
  payments?: PaymentRecord[];
  transferOrders?: TransferOrder[];
  transferOrderPayments?: TransferOrderPayment[];
}

export default function Reports({
  orders,
  expenses,
  customers,
  quickSales = [],
  payments = [],
  transferOrders = [],
  transferOrderPayments = []
}: ReportsProps) {
  const [reportTab, setReportTab] = useState<'pl' | 'daily' | 'monthly' | 'payment_modes'>('pl');
  const [paymentModeScope, setPaymentModeScope] = useState<'monthly' | 'daily' | 'all'>('monthly');

  // Dates
  const [selectedDay, setSelectedDay] = useState(new Date().toISOString().split('T')[0]);
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().substring(0, 7)); // "YYYY-MM"

  // Helper to identify non-cancelled transfer orders
  const cancelledTransferDocIds = useMemo(
    () => new Set(transferOrders.filter(o => o.status === 'Cancelled').map(o => o.id)),
    [transferOrders]
  );

  // 1. Daily Sales Report (Orders + Quick Sales + Studio Transfer Orders — strictly non-overlapping collections)
  const dailyOrders = orders.filter(o => o.orderDate === selectedDay);
  const dailyQuickSales = quickSales.filter(q => q.saleDate === selectedDay);
  const dailyTransferOrders = transferOrders.filter(
    t => t.orderDate === selectedDay && t.status !== 'Cancelled'
  );
  const dailyTransferPayments = transferOrderPayments.filter(
    p => p.paymentDate === selectedDay && !cancelledTransferDocIds.has(p.transferOrderDocId)
  );
  const dailyExpenses = expenses.filter(e => e.date === selectedDay);

  const dailyOrderSales = dailyOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const dailyOrderCollected = dailyOrders.reduce((sum, o) => sum + o.advancePayment, 0);
  const dailyQuickSaleRevenue = dailyQuickSales.reduce((sum, q) => sum + q.finalAmount, 0);
  const dailyQuickSaleCollected = dailyQuickSales.reduce(
    (sum, q) => sum + (Number(q.receivedAmount ?? q.finalAmount) || 0),
    0
  );
  const dailyTransferOrderValue = dailyTransferOrders.reduce((sum, t) => sum + t.totalAmount, 0);
  const dailyTransferCollected = dailyTransferPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const dailyTransferPending = dailyTransferOrders.reduce((sum, t) => sum + t.remainingAmount, 0);

  const totalDailySales = dailyOrderSales + dailyQuickSaleRevenue + dailyTransferOrderValue;
  const totalDailyCollected = dailyOrderCollected + dailyQuickSaleCollected + dailyTransferCollected;
  const totalDailyExpenses = dailyExpenses.reduce((sum, e) => sum + e.amount, 0);

  // 2. Monthly Sales Report (Orders + Quick Sales + Studio Transfer Orders)
  const monthlyOrders = orders.filter(o => o.createdAt.startsWith(selectedMonth));
  const monthlyQuickSales = quickSales.filter(q =>
    (q.saleDate || q.createdAt).startsWith(selectedMonth)
  );
  const monthlyAllTransferOrders = transferOrders.filter(t =>
    (t.orderDate || t.createdAt).startsWith(selectedMonth)
  );
  const monthlyActiveTransferOrders = monthlyAllTransferOrders.filter(t => t.status !== 'Cancelled');
  const monthlyTransferPayments = transferOrderPayments.filter(
    p =>
      (p.paymentDate || p.createdAt).startsWith(selectedMonth) &&
      !cancelledTransferDocIds.has(p.transferOrderDocId)
  );
  const monthlyExpenses = expenses.filter(e => e.date.startsWith(selectedMonth));

  const monthlyOrderSales = monthlyOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const monthlyOrderCollected = monthlyOrders.reduce((sum, o) => sum + o.advancePayment, 0);
  const monthlyOrderOutstanding = monthlyOrders.reduce((sum, o) => sum + o.balancePayment, 0);

  const monthlyQuickSaleRevenue = monthlyQuickSales.reduce((sum, q) => sum + q.finalAmount, 0);
  const monthlyQuickSaleCollected = monthlyQuickSales.reduce(
    (sum, q) => sum + (Number(q.receivedAmount ?? q.finalAmount) || 0),
    0
  );

  const monthlyTransferOrderValue = monthlyActiveTransferOrders.reduce(
    (sum, t) => sum + t.totalAmount,
    0
  );
  const monthlyTransferCollected = monthlyTransferPayments.reduce(
    (sum, p) => sum + (Number(p.amount) || 0),
    0
  );
  const monthlyTransferOutstanding = monthlyActiveTransferOrders.reduce(
    (sum, t) => sum + t.remainingAmount,
    0
  );

  const totalMonthlySales = monthlyOrderSales + monthlyQuickSaleRevenue + monthlyTransferOrderValue;
  const totalMonthlyCollected =
    monthlyOrderCollected + monthlyQuickSaleCollected + monthlyTransferCollected;
  const totalMonthlyExpenses = monthlyExpenses.reduce((sum, e) => sum + e.amount, 0);

  // Profit and Loss calculations
  const netProfit = totalMonthlySales - totalMonthlyExpenses;

  // 3. Payment Mode Wise Report (Disjoint collections: Quick Sales + Booking Receipts + Transfer Order Receipts)
  const paymentModeRows = useMemo(() => {
    const modes: PaymentMode[] = ['Cash', 'UPI', 'Bank Transfer', 'Card', 'Other'];

    const scopedQuickSales = quickSales.filter(q => {
      if (paymentModeScope === 'daily') return q.saleDate === selectedDay;
      if (paymentModeScope === 'monthly') return (q.saleDate || q.createdAt).startsWith(selectedMonth);
      return true;
    });

    const scopedPayments = payments.filter(p => {
      if (paymentModeScope === 'daily') return p.paymentDate === selectedDay;
      if (paymentModeScope === 'monthly') return (p.paymentDate || p.createdAt).startsWith(selectedMonth);
      return true;
    });

    const scopedTransferPayments = transferOrderPayments.filter(p => {
      if (cancelledTransferDocIds.has(p.transferOrderDocId)) return false;
      if (paymentModeScope === 'daily') return p.paymentDate === selectedDay;
      if (paymentModeScope === 'monthly') return (p.paymentDate || p.createdAt).startsWith(selectedMonth);
      return true;
    });

    return modes.map(mode => {
      const qsMatches = scopedQuickSales.filter(q => q.paymentMode === mode);
      const payMatches = scopedPayments.filter(p => p.paymentMode === mode);
      const transferMatches = scopedTransferPayments.filter(p => p.paymentMode === mode);

      const quickSaleAmount = qsMatches.reduce(
        (sum, q) => sum + (Number(q.receivedAmount ?? q.finalAmount) || 0),
        0
      );
      const bookingPaymentAmount = payMatches.reduce(
        (sum, p) => sum + (Number(p.paymentAmount) || 0),
        0
      );
      const transferPaymentAmount = transferMatches.reduce(
        (sum, p) => sum + (Number(p.amount) || 0),
        0
      );

      return {
        mode,
        quickSaleCount: qsMatches.length,
        quickSaleAmount,
        bookingPaymentCount: payMatches.length,
        bookingPaymentAmount,
        transferPaymentCount: transferMatches.length,
        transferPaymentAmount,
        totalAmount: quickSaleAmount + bookingPaymentAmount + transferPaymentAmount
      };
    });
  }, [quickSales, payments, transferOrderPayments, cancelledTransferDocIds, paymentModeScope, selectedDay, selectedMonth]);

  const paymentModeTotals = useMemo(() => {
    return paymentModeRows.reduce(
      (acc, r) => ({
        quickSaleCount: acc.quickSaleCount + r.quickSaleCount,
        quickSaleAmount: acc.quickSaleAmount + r.quickSaleAmount,
        bookingPaymentCount: acc.bookingPaymentCount + r.bookingPaymentCount,
        bookingPaymentAmount: acc.bookingPaymentAmount + r.bookingPaymentAmount,
        transferPaymentCount: acc.transferPaymentCount + r.transferPaymentCount,
        transferPaymentAmount: acc.transferPaymentAmount + r.transferPaymentAmount,
        totalAmount: acc.totalAmount + r.totalAmount
      }),
      {
        quickSaleCount: 0,
        quickSaleAmount: 0,
        bookingPaymentCount: 0,
        bookingPaymentAmount: 0,
        transferPaymentCount: 0,
        transferPaymentAmount: 0,
        totalAmount: 0
      }
    );
  }, [paymentModeRows]);

  const handlePrintReport = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl transition-colors">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <TrendingUp className="h-5.5 w-5.5 text-indigo-500 shrink-0" />
            <span>Financial Statements &amp; Sales Reports</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Bookings, Quick Sales, Studio Transfer Orders, payment mode collections &amp; Profit &amp; Loss
          </p>
        </div>
        <button
          id="print-report-btn"
          onClick={handlePrintReport}
          className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 min-h-[42px] rounded-xl shadow-xs transition-colors cursor-pointer shrink-0 print:hidden"
        >
          <Printer className="h-4.5 w-4.5" />
          <span>Print Financial Sheet</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-1.5 rounded-xl print:hidden">
        <button
          id="report-tab-pl"
          onClick={() => setReportTab('pl')}
          className={`py-2.5 px-2 sm:px-3 min-h-[42px] text-[11px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer ${
            reportTab === 'pl'
              ? 'bg-amber-500 text-white shadow-xs'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          📊 Monthly Profit &amp; Loss
        </button>
        <button
          id="report-tab-daily"
          onClick={() => setReportTab('daily')}
          className={`py-2.5 px-2 sm:px-3 min-h-[42px] text-[11px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer ${
            reportTab === 'daily'
              ? 'bg-amber-500 text-white shadow-xs'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          🌅 Daily Sales Report
        </button>
        <button
          id="report-tab-monthly"
          onClick={() => setReportTab('monthly')}
          className={`py-2.5 px-2 sm:px-3 min-h-[42px] text-[11px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer ${
            reportTab === 'monthly'
              ? 'bg-amber-500 text-white shadow-xs'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          📅 Monthly Sales Report
        </button>
        <button
          id="report-tab-payment-modes"
          onClick={() => setReportTab('payment_modes')}
          className={`py-2.5 px-2 sm:px-3 min-h-[42px] text-[11px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer ${
            reportTab === 'payment_modes'
              ? 'bg-amber-500 text-white shadow-xs'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          💳 Payment Mode Report
        </button>
      </div>

      {/* VIEW 1: PROFIT AND LOSS STATEMENT */}
      {reportTab === 'pl' && (
        <div id="print-area-pl" className="space-y-6">
          <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl text-xs font-bold">
            <span className="text-slate-500">Select Auditing Month:</span>
            <input
              id="pl-month-input"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="p-2 min-w-0 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 rounded-2xl flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Total Order &amp; Sales Value</p>
                <h3 className="text-2xl font-black text-slate-800 dark:text-white">
                  ₹{totalMonthlySales.toLocaleString('en-IN')}
                </h3>
                <p className="text-[9.5px] text-slate-400">
                  Bookings: ₹{monthlyOrderSales.toLocaleString('en-IN')} • Quick Sales: ₹{monthlyQuickSaleRevenue.toLocaleString('en-IN')} • Transfers: ₹{monthlyTransferOrderValue.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500 rounded-xl">
                <TrendingUp className="h-6 w-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 rounded-2xl flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Total Shop Overheads</p>
                <h3 className="text-2xl font-black text-red-500">
                  ₹{totalMonthlyExpenses.toLocaleString('en-IN')}
                </h3>
                <p className="text-[9.5px] text-slate-400">Utility bills &amp; salaries</p>
              </div>
              <div className="p-3 bg-red-50 dark:bg-red-950/30 text-red-500 rounded-xl">
                <TrendingDown className="h-6 w-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 rounded-2xl flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Net Income (P&amp;L)</p>
                <h3 className={`text-2xl font-black ${netProfit >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                  ₹{netProfit.toLocaleString('en-IN')}
                </h3>
                <p className="text-[9.5px] text-slate-400">
                  Actual Cash Collected: ₹{totalMonthlyCollected.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="p-3 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-500 rounded-xl">
                <BadgeIndianRupee className="h-6 w-6" />
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 transition-colors space-y-5 sm:space-y-6 tabular-nums">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase tracking-wider">
                Statement of Profit &amp; Loss ({selectedMonth})
              </h3>
              <p className="text-xs text-slate-400">Shiv Studio &amp; Printers | Khaga, Fatehpur, UP</p>
            </div>

            <div className="space-y-3.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <div className="flex justify-between gap-3 border-b border-slate-50 dark:border-slate-800/60 pb-2">
                <span>Revenue (A1): Regular Bookings &amp; Orders ({monthlyOrders.length})</span>
                <span className="font-bold text-slate-850 dark:text-white shrink-0">
                  ₹{monthlyOrderSales.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex justify-between gap-3 border-b border-slate-50 dark:border-slate-800/60 pb-2 pl-3 sm:pl-4 text-slate-500 text-[11px]">
                <span>- Collected advances &amp; payments on orders</span>
                <span className="shrink-0">₹{monthlyOrderCollected.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between gap-3 border-b border-slate-50 dark:border-slate-800/60 pb-2 pl-3 sm:pl-4 text-slate-500 text-[11px]">
                <span>- Outstanding booking balance due</span>
                <span className="shrink-0">₹{monthlyOrderOutstanding.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between gap-3 border-b border-slate-50 dark:border-slate-800/60 pb-2 text-emerald-600 dark:text-emerald-400">
                <span>Revenue (A2): Quick Sales / Walk-In Counter ({monthlyQuickSales.length})</span>
                <span className="font-bold shrink-0">₹{monthlyQuickSaleRevenue.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between gap-3 border-b border-slate-50 dark:border-slate-800/60 pb-2 text-indigo-600 dark:text-indigo-400">
                <span>Revenue (A3): Studio Transfer Orders — External Studios ({monthlyActiveTransferOrders.length} active)</span>
                <span className="font-bold shrink-0">₹{monthlyTransferOrderValue.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between gap-3 border-b border-slate-50 dark:border-slate-800/60 pb-2 pl-3 sm:pl-4 text-emerald-600 dark:text-emerald-400 text-[11px]">
                <span>- Actual payments received from transfer orders ({monthlyTransferPayments.length} receipts)</span>
                <span className="shrink-0">₹{monthlyTransferCollected.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between gap-3 border-b border-slate-50 dark:border-slate-800/60 pb-2 pl-3 sm:pl-4 text-amber-600 dark:text-amber-400 text-[11px]">
                <span>- Pending balance due from external studios</span>
                <span className="shrink-0">₹{monthlyTransferOutstanding.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-2 text-slate-900 dark:text-white font-extrabold">
                <span>Total Combined Revenue (A = A1 + A2 + A3)</span>
                <span className="shrink-0">₹{totalMonthlySales.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-2 text-emerald-700 dark:text-emerald-400 font-bold">
                <span>Total Actual Cash Collected (Orders + Quick Sales + Transfer Receipts)</span>
                <span className="shrink-0">₹{totalMonthlyCollected.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between gap-3 border-b border-slate-50 dark:border-slate-800/60 pb-2 text-red-500">
                <span>Operating Expenses (B): Overheads</span>
                <span className="font-bold shrink-0">₹{totalMonthlyExpenses.toLocaleString('en-IN')}</span>
              </div>

              {monthlyExpenses.map(exp => (
                <div key={exp.id} className="flex justify-between gap-3 border-b border-slate-50/20 pl-3 sm:pl-4 text-[11px] text-slate-400">
                  <span>- {exp.title} ({exp.category})</span>
                  <span className="shrink-0">₹{exp.amount.toLocaleString('en-IN')}</span>
                </div>
              ))}

              <div className="flex justify-between gap-3 border-t-2 border-double border-slate-200 dark:border-slate-800 pt-3 text-sm font-black text-slate-800 dark:text-white">
                <span>Net Estimated Business Profit (A - B)</span>
                <span className={`${netProfit >= 0 ? 'text-emerald-500' : 'text-red-500'} shrink-0`}>
                  ₹{netProfit.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: DAILY SALES REPORT */}
      {reportTab === 'daily' && (
        <div id="print-area-daily" className="space-y-6">
          <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl text-xs font-bold">
            <span className="text-slate-500">Select Business Day:</span>
            <input
              id="daily-ledger-date-input"
              type="date"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className="p-2 min-w-0 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
            />
          </div>

          {/* Daily Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Daily Business</span>
              <p className="text-xl font-black text-slate-900 dark:text-white mt-1">
                ₹{totalDailySales.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-emerald-500 font-bold">
                Collected: ₹{totalDailyCollected.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Bookings &amp; Orders</span>
              <p className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
                ₹{dailyOrderSales.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-slate-400 font-bold">{dailyOrders.length} order(s)</span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Quick Sales (Walk-In)</span>
              <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                ₹{dailyQuickSaleRevenue.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-slate-400 font-bold">{dailyQuickSales.length} direct sale(s)</span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Transfer Orders (Value)</span>
              <p className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
                ₹{dailyTransferOrderValue.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-emerald-500 font-bold block">
                Cash Recd: ₹{dailyTransferCollected.toLocaleString('en-IN')}
              </span>
              {dailyTransferPending > 0 && (
                <span className="text-[10px] text-amber-500 font-bold block">
                  Pending: ₹{dailyTransferPending.toLocaleString('en-IN')}
                </span>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Daily Expenses</span>
              <p className="text-xl font-black text-red-500 mt-1">
                ₹{totalDailyExpenses.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-slate-400 font-bold">{dailyExpenses.length} expense(s)</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Regular Bookings Ledger */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs transition-colors">
              <h3 className="font-extrabold text-xs text-slate-800 dark:text-white uppercase tracking-wider mb-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1.5">
                <ShoppingCart className="h-4 w-4 text-amber-500" />
                <span>Bookings &amp; Orders (₹{dailyOrderSales.toLocaleString('en-IN')})</span>
              </h3>
              {dailyOrders.length === 0 ? (
                <p className="text-center py-8 text-xs text-slate-400 font-semibold">
                  No bookings registered on this day.
                </p>
              ) : (
                <div className="space-y-3 max-h-[300px] overflow-y-auto">
                  {dailyOrders.map(ord => (
                    <div
                      key={ord.id}
                      className="p-3 bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800 rounded-xl flex items-center justify-between text-xs font-semibold"
                    >
                      <div>
                        <p className="font-extrabold text-slate-800 dark:text-white">
                          {ord.orderId} - {ord.customerName}
                        </p>
                        <span className="text-[10px] text-slate-400">{ord.serviceType}</span>
                      </div>
                      <div className="text-right">
                        <p className="text-slate-800 dark:text-white font-extrabold">₹{ord.totalAmount}</p>
                        <span className="text-[10px] text-emerald-500">Adv: ₹{ord.advancePayment}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Sales Ledger */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs transition-colors">
              <h3 className="font-extrabold text-xs text-slate-800 dark:text-white uppercase tracking-wider mb-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-emerald-500" />
                <span>Quick Sales / Walk-In (₹{dailyQuickSaleRevenue.toLocaleString('en-IN')})</span>
              </h3>
              {dailyQuickSales.length === 0 ? (
                <p className="text-center py-8 text-xs text-slate-400 font-semibold">
                  No Quick Sales recorded on this day.
                </p>
              ) : (
                <div className="space-y-3 max-h-[300px] overflow-y-auto">
                  {dailyQuickSales.map(qs => (
                    <div
                      key={qs.id}
                      className="p-3 bg-emerald-50/40 dark:bg-emerald-950/15 border border-emerald-200/50 dark:border-emerald-900/30 rounded-xl flex items-center justify-between text-xs font-semibold"
                    >
                      <div>
                        <p className="font-extrabold text-slate-800 dark:text-white">
                          {qs.saleId} • {qs.productName}
                        </p>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          Qty: {qs.quantity} × ₹{qs.sellingPrice} • {qs.paymentMode}
                        </span>
                      </div>
                      <div className="text-right">
                        <p className="text-emerald-700 dark:text-emerald-400 font-black">
                          ₹{qs.finalAmount.toLocaleString('en-IN')}
                        </p>
                        <span className="text-[10px] uppercase font-bold text-emerald-600">
                          {qs.paymentStatus}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Studio Transfer Orders & Collections Ledger */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs transition-colors">
              <h3 className="font-extrabold text-xs text-slate-800 dark:text-white uppercase tracking-wider mb-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <ArrowLeftRight className="h-4 w-4 text-indigo-500" />
                  <span>Transfer Orders &amp; Collections</span>
                </span>
                <span className="text-emerald-600 dark:text-emerald-400">
                  Recd: ₹{dailyTransferCollected.toLocaleString('en-IN')}
                </span>
              </h3>
              {dailyTransferOrders.length === 0 && dailyTransferPayments.length === 0 ? (
                <p className="text-center py-8 text-xs text-slate-400 font-semibold">
                  No transfer orders or receipts recorded on this day.
                </p>
              ) : (
                <div className="space-y-3 max-h-[300px] overflow-y-auto">
                  {dailyTransferOrders.map(tr => (
                    <div
                      key={tr.id}
                      className="p-3 bg-indigo-50/40 dark:bg-indigo-950/15 border border-indigo-200/50 dark:border-indigo-900/30 rounded-xl flex items-center justify-between text-xs font-semibold"
                    >
                      <div>
                        <p className="font-extrabold text-slate-800 dark:text-white">
                          {tr.transferOrderId} • {tr.studioName}
                        </p>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {tr.workCategory} • {tr.status}
                        </span>
                      </div>
                      <div className="text-right">
                        <p className="text-indigo-700 dark:text-indigo-400 font-black">
                          ₹{tr.totalAmount.toLocaleString('en-IN')}
                        </p>
                        <span className="text-[10px] text-emerald-600 block">
                          Paid: ₹{tr.paidAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  ))}
                  {dailyTransferPayments.map(tp => (
                    <div
                      key={tp.id}
                      className="p-3 bg-emerald-50/30 dark:bg-emerald-950/10 border border-emerald-200/40 dark:border-emerald-900/30 rounded-xl flex items-center justify-between text-xs font-semibold"
                    >
                      <div>
                        <p className="font-extrabold text-slate-800 dark:text-white">
                          Receipt {tp.receiptNo} ({tp.transferOrderId})
                        </p>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {tp.studioName} • {tp.paymentMode}
                        </span>
                      </div>
                      <p className="font-black text-emerald-600 dark:text-emerald-400">
                        +₹{tp.amount.toLocaleString('en-IN')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Overheads ledger list */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs transition-colors">
              <h3 className="font-extrabold text-xs text-slate-800 dark:text-white uppercase tracking-wider mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                Daily Shop Expenses (₹{totalDailyExpenses.toLocaleString('en-IN')})
              </h3>
              {dailyExpenses.length === 0 ? (
                <p className="text-center py-8 text-xs text-slate-400 font-semibold">
                  No expenses recorded on this day.
                </p>
              ) : (
                <div className="space-y-3 max-h-[300px] overflow-y-auto">
                  {dailyExpenses.map(exp => (
                    <div
                      key={exp.id}
                      className="p-3 bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800 rounded-xl flex items-center justify-between text-xs font-semibold"
                    >
                      <div>
                        <p className="font-extrabold text-slate-800 dark:text-white">{exp.title}</p>
                        <span className="text-[10px] text-slate-400">{exp.category}</span>
                      </div>
                      <p className="font-bold text-red-500">₹{exp.amount}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: MONTHLY SALES BREAKDOWN */}
      {reportTab === 'monthly' && (
        <div id="print-area-monthly" className="space-y-6">
          <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl text-xs font-bold">
            <span className="text-slate-500">Select Auditing Month:</span>
            <input
              id="breakdown-month-input"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="p-2 min-w-0 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Combined Monthly Value</span>
              <p className="text-xl font-black text-slate-900 dark:text-white mt-1">
                ₹{totalMonthlySales.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-emerald-500 font-bold">
                Collected: ₹{totalMonthlyCollected.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Regular Bookings &amp; Orders</span>
              <p className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
                ₹{monthlyOrderSales.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-slate-400 font-bold">{monthlyOrders.length} booking(s)</span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Quick Sales (Walk-In)</span>
              <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                ₹{monthlyQuickSaleRevenue.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-slate-400 font-bold">{monthlyQuickSales.length} direct sale(s)</span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Studio Transfer Orders</span>
              <p className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
                ₹{monthlyTransferOrderValue.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-emerald-500 font-bold block">
                Received: ₹{monthlyTransferCollected.toLocaleString('en-IN')}
              </span>
              <span className="text-[10px] text-amber-500 font-bold block">
                Pending: ₹{monthlyTransferOutstanding.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Table 1: Regular Customer Orders & Bookings */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs transition-colors">
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase tracking-wider p-4 pb-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-amber-500 shrink-0" />
                <span>Customer Bookings &amp; Orders — {selectedMonth}</span>
              </span>
              <span className="text-amber-600 dark:text-amber-400 font-black tabular-nums">
                ₹{monthlyOrderSales.toLocaleString('en-IN')}
              </span>
            </h3>

            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
              {monthlyOrders.length === 0 ? (
                <p className="text-center py-8 px-4 text-slate-400">
                  No bookings/orders recorded during this month.
                </p>
              ) : (
                monthlyOrders.map(ord => (
                  <div key={ord.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-slate-800 dark:text-white">
                        {ord.orderId} <span className="font-sans">• {ord.customerName}</span>
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {ord.orderDate} • {ord.serviceType}
                      </p>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <p className="font-black text-slate-800 dark:text-white">₹{ord.totalAmount.toLocaleString('en-IN')}</p>
                      <p className="text-[10.5px] text-emerald-600 font-bold">
                        Paid: ₹{ord.advancePayment.toLocaleString('en-IN')} • {ord.status}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-medium">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-900/50">
                    <th className="py-2.5 px-4">Order ID</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Customer</th>
                    <th className="py-2.5 px-4">Service Category</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">Collected</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="text-slate-600 dark:text-slate-300">
                  {monthlyOrders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-400">
                        No bookings/orders recorded during this month.
                      </td>
                    </tr>
                  ) : (
                    monthlyOrders.map(ord => (
                      <tr key={ord.id} className="border-b border-slate-50 dark:border-slate-800/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                        <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-white">{ord.orderId}</td>
                        <td className="py-3 px-4">{ord.orderDate}</td>
                        <td className="py-3 px-4 font-bold text-slate-800 dark:text-white">{ord.customerName}</td>
                        <td className="py-3 px-4">{ord.serviceType}</td>
                        <td className="py-3 px-4 font-bold text-slate-800 dark:text-white">₹{ord.totalAmount.toLocaleString('en-IN')}</td>
                        <td className="py-3 px-4 text-emerald-600">₹{ord.advancePayment.toLocaleString('en-IN')}</td>
                        <td className="py-3 px-4 uppercase font-extrabold text-[10px]">{ord.status}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 2: Distinct Quick Sales (Direct Counter Sales) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs transition-colors">
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase tracking-wider p-4 pb-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>Quick Sales (Direct Walk-In Without Customer) — {selectedMonth}</span>
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 font-black tabular-nums">
                ₹{monthlyQuickSaleRevenue.toLocaleString('en-IN')}
              </span>
            </h3>

            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
              {monthlyQuickSales.length === 0 ? (
                <p className="text-center py-8 px-4 text-slate-400">
                  No Quick Sales recorded during this month.
                </p>
              ) : (
                monthlyQuickSales.map(qs => (
                  <div key={qs.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-800 dark:text-white truncate">
                        {qs.saleId} • {qs.productName}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {qs.quantity} × ₹{qs.sellingPrice.toLocaleString('en-IN')} • {qs.paymentMode}
                      </p>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <p className="font-black text-emerald-600 dark:text-emerald-400">₹{qs.finalAmount.toLocaleString('en-IN')}</p>
                      <p className="text-[10px] font-bold uppercase text-emerald-600">{qs.paymentStatus}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-medium">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-900/50">
                    <th className="py-2.5 px-4">Sale ID</th>
                    <th className="py-2.5 px-4">Date &amp; Time</th>
                    <th className="py-2.5 px-4">Product Name</th>
                    <th className="py-2.5 px-4 text-center">Qty × Price</th>
                    <th className="py-2.5 px-4 text-right">Final Amount</th>
                    <th className="py-2.5 px-4 text-center">Payment Mode</th>
                    <th className="py-2.5 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="text-slate-600 dark:text-slate-300">
                  {monthlyQuickSales.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-400">
                        No Quick Sales recorded during this month.
                      </td>
                    </tr>
                  ) : (
                    monthlyQuickSales.map(qs => (
                      <tr key={qs.id} className="border-b border-slate-50 dark:border-slate-800/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                        <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-white">{qs.saleId}</td>
                        <td className="py-3 px-4">
                          {new Date(qs.saleDateTime || qs.createdAt).toLocaleString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-800 dark:text-white">{qs.productName}</td>
                        <td className="py-3 px-4 text-center">
                          {qs.quantity} × ₹{qs.sellingPrice.toLocaleString('en-IN')}
                          {qs.discount > 0 && ` (-₹${qs.discount.toLocaleString('en-IN')})`}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-emerald-600 dark:text-emerald-400">
                          ₹{qs.finalAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-center font-bold">{qs.paymentMode}</td>
                        <td className="py-3 px-4 text-center uppercase font-extrabold text-[10px] text-emerald-600">
                          {qs.paymentStatus}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 3: Distinct Studio Transfer Orders (External Studios) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs transition-colors">
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase tracking-wider p-4 pb-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-indigo-500 shrink-0" />
                <span>Studio Transfer Orders (External Studios) — {selectedMonth}</span>
              </span>
              <span className="text-indigo-600 dark:text-indigo-400 font-black tabular-nums">
                Order Value: ₹{monthlyTransferOrderValue.toLocaleString('en-IN')} • Recd: ₹{monthlyTransferCollected.toLocaleString('en-IN')}
              </span>
            </h3>

            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
              {monthlyAllTransferOrders.length === 0 ? (
                <p className="text-center py-8 px-4 text-slate-400">
                  No Studio Transfer Orders recorded during this month.
                </p>
              ) : (
                monthlyAllTransferOrders.map(tr => {
                  const isCancelled = tr.status === 'Cancelled';
                  return (
                    <div key={tr.id} className={`p-4 flex items-center justify-between gap-3 ${isCancelled ? 'opacity-60' : ''}`}>
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-slate-800 dark:text-white">
                          {tr.transferOrderId} <span className="font-sans">• {tr.studioName}</span>
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {tr.orderDate} • {tr.workCategory} • {tr.status}
                        </p>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <p className="font-black text-slate-800 dark:text-white">
                          ₹{tr.totalAmount.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[10.5px] text-emerald-600 font-bold">
                          Paid: ₹{tr.paidAmount.toLocaleString('en-IN')}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-medium">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-900/50">
                    <th className="py-2.5 px-4">Transfer ID</th>
                    <th className="py-2.5 px-4">Order Date</th>
                    <th className="py-2.5 px-4">Studio Name</th>
                    <th className="py-2.5 px-4">Work Category</th>
                    <th className="py-2.5 px-4 text-right">Order Value</th>
                    <th className="py-2.5 px-4 text-right">Paid</th>
                    <th className="py-2.5 px-4 text-right">Pending</th>
                    <th className="py-2.5 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="text-slate-600 dark:text-slate-300">
                  {monthlyAllTransferOrders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-8 text-slate-400">
                        No Studio Transfer Orders recorded during this month.
                      </td>
                    </tr>
                  ) : (
                    monthlyAllTransferOrders.map(tr => {
                      const isCancelled = tr.status === 'Cancelled';
                      return (
                        <tr
                          key={tr.id}
                          className={`border-b border-slate-50 dark:border-slate-800/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 ${
                            isCancelled ? 'opacity-60' : ''
                          }`}
                        >
                          <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-white">
                            {tr.transferOrderId}
                          </td>
                          <td className="py-3 px-4">{tr.orderDate}</td>
                          <td className="py-3 px-4 font-bold text-slate-800 dark:text-white">{tr.studioName}</td>
                          <td className="py-3 px-4">{tr.workCategory}</td>
                          <td className="py-3 px-4 text-right font-bold text-slate-800 dark:text-white">
                            {isCancelled ? (
                              <span className="line-through text-slate-400">
                                ₹{tr.totalAmount.toLocaleString('en-IN')}
                              </span>
                            ) : (
                              `₹${tr.totalAmount.toLocaleString('en-IN')}`
                            )}
                          </td>
                          <td className="py-3 px-4 text-right text-emerald-600 font-bold">
                            ₹{tr.paidAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right text-amber-600 font-bold">
                            {isCancelled ? '₹0' : `₹${tr.remainingAmount.toLocaleString('en-IN')}`}
                          </td>
                          <td className="py-3 px-4 text-center uppercase font-extrabold text-[10px]">
                            {tr.status}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: PAYMENT MODE WISE REPORT */}
      {reportTab === 'payment_modes' && (
        <div id="print-area-payment-modes" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl text-xs font-bold">
            <div className="flex items-center gap-2">
              {(['monthly', 'daily', 'all'] as const).map(scope => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setPaymentModeScope(scope)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    paymentModeScope === scope
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {scope === 'monthly' ? 'Monthly' : scope === 'daily' ? 'Daily' : 'All Time'}
                </button>
              ))}
            </div>

            {paymentModeScope === 'monthly' && (
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Month:</span>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                />
              </div>
            )}

            {paymentModeScope === 'daily' && (
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Day:</span>
                <input
                  type="date"
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(e.target.value)}
                  className="p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                />
              </div>
            )}
          </div>

          {/* Payment Mode Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Collected (All Modes)</span>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                ₹{paymentModeTotals.totalAmount.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-indigo-500 font-bold">
                {paymentModeTotals.quickSaleCount +
                  paymentModeTotals.bookingPaymentCount +
                  paymentModeTotals.transferPaymentCount}{' '}
                transactions
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">From Quick Sales</span>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                ₹{paymentModeTotals.quickSaleAmount.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-slate-400 font-bold">
                {paymentModeTotals.quickSaleCount} walk-in sale(s)
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">From Bookings &amp; Invoices</span>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
                ₹{paymentModeTotals.bookingPaymentAmount.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-slate-400 font-bold">
                {paymentModeTotals.bookingPaymentCount} payment receipt(s)
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-2xl">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">From Transfer Orders</span>
              <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
                ₹{paymentModeTotals.transferPaymentAmount.toLocaleString('en-IN')}
              </p>
              <span className="text-[10px] text-slate-400 font-bold">
                {paymentModeTotals.transferPaymentCount} transfer receipt(s)
              </span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs">
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase tracking-wider p-4 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <Wallet className="h-4 w-4 text-emerald-500 shrink-0" />
              <span>Payment Mode Wise Breakdown</span>
            </h3>

            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/60 text-xs tabular-nums">
              {paymentModeRows.map(row => (
                <div key={row.mode} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-slate-900 dark:text-white text-sm">{row.mode}</span>
                    <span className="font-black text-slate-900 dark:text-white text-sm">
                      ₹{row.totalAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                    <div>
                      <span className="block text-[9.5px] uppercase">Quick Sales</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">₹{row.quickSaleAmount.toLocaleString('en-IN')}</span>
                    </div>
                    <div>
                      <span className="block text-[9.5px] uppercase">Bookings</span>
                      <span className="font-bold text-amber-600 dark:text-amber-400">₹{row.bookingPaymentAmount.toLocaleString('en-IN')}</span>
                    </div>
                    <div>
                      <span className="block text-[9.5px] uppercase">Transfers</span>
                      <span className="font-bold text-indigo-600 dark:text-indigo-400">₹{row.transferPaymentAmount.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>
              ))}
              <div className="p-4 bg-slate-50 dark:bg-slate-850 flex items-center justify-between font-black text-slate-900 dark:text-white text-sm">
                <span>COMBINED TOTAL</span>
                <span>₹{paymentModeTotals.totalAmount.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-semibold">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-900/50">
                    <th className="py-3 px-5">Payment Mode</th>
                    <th className="py-3 px-5 text-right">Quick Sales (Walk-In)</th>
                    <th className="py-3 px-5 text-right">Bookings &amp; Invoices</th>
                    <th className="py-3 px-5 text-right">Studio Transfer Orders</th>
                    <th className="py-3 px-5 text-right">Combined Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                  {paymentModeRows.map(row => (
                    <tr key={row.mode} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                      <td className="py-3.5 px-5 font-extrabold text-slate-900 dark:text-white">{row.mode}</td>
                      <td className="py-3.5 px-5 text-right">
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          ₹{row.quickSaleAmount.toLocaleString('en-IN')}
                        </span>
                        <span className="block text-[10px] text-slate-400">{row.quickSaleCount} sale(s)</span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          ₹{row.bookingPaymentAmount.toLocaleString('en-IN')}
                        </span>
                        <span className="block text-[10px] text-slate-400">{row.bookingPaymentCount} receipt(s)</span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          ₹{row.transferPaymentAmount.toLocaleString('en-IN')}
                        </span>
                        <span className="block text-[10px] text-slate-400">{row.transferPaymentCount} receipt(s)</span>
                      </td>
                      <td className="py-3.5 px-5 text-right font-black text-sm text-slate-900 dark:text-white">
                        ₹{row.totalAmount.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 dark:bg-slate-850 font-black text-slate-900 dark:text-white">
                    <td className="py-3.5 px-5 uppercase">Total</td>
                    <td className="py-3.5 px-5 text-right text-emerald-600 dark:text-emerald-400">
                      ₹{paymentModeTotals.quickSaleAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-5 text-right text-amber-600 dark:text-amber-400">
                      ₹{paymentModeTotals.bookingPaymentAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-5 text-right text-indigo-600 dark:text-indigo-400">
                      ₹{paymentModeTotals.transferPaymentAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-5 text-right text-base">
                      ₹{paymentModeTotals.totalAmount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
