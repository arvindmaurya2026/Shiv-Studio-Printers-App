import React from 'react';
import {
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Split,
  Layers,
  Wallet
} from 'lucide-react';
import { InstallmentPlanType, QuotationInstallment } from '../types';
import {
  buildCustomInstallments,
  buildStandard504010Plan,
  defaultInstallmentLabel,
  deriveInstallmentStatus,
  getInstallmentPaidAmount,
  getInstallmentRemaining,
  sanitizeInstallmentForStorage,
  validateCustomInstallments
} from '../utils/installmentUtils';

interface InstallmentPlanEditorProps {
  planType: InstallmentPlanType;
  installments: QuotationInstallment[];
  totalAmount: number;
  advancePaid?: number;
  defaultDueDate?: string;
  allowNone?: boolean;
  onChange: (planType: InstallmentPlanType, installments: QuotationInstallment[]) => void;
}

export default function InstallmentPlanEditor({
  planType,
  installments,
  totalAmount,
  advancePaid = 0,
  defaultDueDate = '',
  allowNone = true,
  onChange
}: InstallmentPlanEditorProps) {
  const safeTotal = Math.max(0, Number(totalAmount) || 0);
  const safeAdvance = Math.min(safeTotal, Math.max(0, Number(advancePaid) || 0));
  const customTargetAmount = Math.max(0, Math.round((safeTotal - safeAdvance) * 100) / 100);

  const handleSelectPlanType = (nextType: InstallmentPlanType) => {
    if (nextType === 'none') {
      onChange('none', []);
      return;
    }

    if (nextType === 'standard_50_40_10') {
      const built = buildStandard504010Plan({
        totalAmount: safeTotal,
        advancePaid: safeAdvance,
        existingInstallments: planType === 'standard_50_40_10' ? installments : undefined,
        defaultDueDates: [defaultDueDate, defaultDueDate, defaultDueDate]
      });
      onChange('standard_50_40_10', built);
      return;
    }

    // Option 2: Custom Installments
    if (planType === 'custom' && installments.length > 0) {
      onChange('custom', installments);
      return;
    }
    const defaultCount = customTargetAmount > 0 ? 2 : 1;
    const builtCustom = buildCustomInstallments({
      count: defaultCount,
      targetAmount: customTargetAmount,
      totalPackageAmount: safeTotal,
      defaultDueDate
    });
    onChange('custom', builtCustom);
  };

  const handleStandardDateChange = (idx: number, dueDate: string) => {
    const updated = installments.map((inst, i) =>
      i === idx ? sanitizeInstallmentForStorage({ ...inst, dueDate }) : inst
    );
    onChange('standard_50_40_10', updated);
  };

  const handleCustomCountChange = (newCount: number) => {
    const count = Math.max(1, Math.min(12, Math.floor(newCount) || 1));
    const rebuilt = buildCustomInstallments({
      count,
      targetAmount: customTargetAmount,
      totalPackageAmount: safeTotal,
      existingInstallments: installments,
      defaultDueDate
    });
    onChange('custom', rebuilt);
  };

  const handleAddCustomRow = () => {
    const currentSum = installments.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
    const remaining = Math.max(0, Math.round((customTargetAmount - currentSum) * 100) / 100);
    const nextIdx = installments.length;
    const newRow = sanitizeInstallmentForStorage({
      id: `inst_cust_${Date.now()}_${nextIdx + 1}`,
      label: defaultInstallmentLabel(nextIdx),
      amount: remaining,
      percentage: safeTotal > 0 ? Math.round((remaining / safeTotal) * 1000) / 10 : 0,
      paidAmount: 0,
      dueDate: '',
      status: 'Pending'
    });
    onChange('custom', [...installments, newRow]);
  };

  const handleRemoveCustomRow = (idx: number) => {
    if (installments.length <= 1) return;
    const row = installments[idx];
    if (getInstallmentPaidAmount(row) > 0) return;
    const filtered = installments.filter((_, i) => i !== idx);
    onChange('custom', filtered);
  };

  const handleCustomRowChange = (
    idx: number,
    field: 'label' | 'amount' | 'dueDate',
    value: string | number
  ) => {
    const updated = installments.map((inst, i) => {
      if (i !== idx) return inst;
      if (field === 'amount') {
        const nextAmt = Math.max(0, Number(value) || 0);
        const paid = getInstallmentPaidAmount(inst);
        return sanitizeInstallmentForStorage({
          ...inst,
          amount: nextAmt,
          percentage: safeTotal > 0 ? Math.round((nextAmt / safeTotal) * 1000) / 10 : 0,
          status: deriveInstallmentStatus(nextAmt, paid)
        });
      }
      if (field === 'dueDate') {
        return sanitizeInstallmentForStorage({ ...inst, dueDate: String(value) });
      }
      return { ...inst, label: String(value) };
    });
    onChange('custom', updated);
  };

  const handleSplitEvenly = () => {
    const count = Math.max(1, installments.length);
    const rebuilt = buildCustomInstallments({
      count,
      targetAmount: customTargetAmount,
      totalPackageAmount: safeTotal,
      existingInstallments: installments,
      defaultDueDate
    });
    onChange('custom', rebuilt);
  };

  const handleAutoBalanceLastRow = () => {
    if (installments.length === 0) return;
    const lastIdx = installments.length - 1;
    const sumOthers = installments
      .slice(0, lastIdx)
      .reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
    const needed = Math.max(0, Math.round((customTargetAmount - sumOthers) * 100) / 100);
    handleCustomRowChange(lastIdx, 'amount', needed);
  };

  const customValidation = validateCustomInstallments(installments, customTargetAmount);

  return (
    <div className="bg-slate-50/80 dark:bg-slate-850/50 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
            <Wallet className="h-4 w-4 text-amber-500" />
            <span>Installment Payment Plan {allowNone ? '(Optional)' : ''}</span>
          </h4>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
            Choose Standard 3 Installments (50% - 40% - 10%) or Custom Installments. Single payment remains available if skipped.
          </p>
        </div>
      </div>

      {/* Plan Option Selector — strictly the two installment options (+ optional None) */}
      <div className={`grid grid-cols-1 ${allowNone ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2.5`}>
        {allowNone && (
          <button
            type="button"
            id="installment-option-none"
            onClick={() => handleSelectPlanType('none')}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              planType === 'none'
                ? 'bg-slate-800 dark:bg-white text-white dark:text-slate-900 border-slate-800 dark:border-white shadow-xs'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
            }`}
          >
            <span className="text-xs font-extrabold block">No Installment Plan</span>
            <span className={`text-[10px] block mt-0.5 ${planType === 'none' ? 'opacity-80' : 'text-slate-400'}`}>
              Standard single / balance payment
            </span>
          </button>
        )}

        <button
          type="button"
          id="installment-option-standard"
          onClick={() => handleSelectPlanType('standard_50_40_10')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            planType === 'standard_50_40_10'
              ? 'bg-amber-500 dark:bg-indigo-600 text-white border-amber-500 dark:border-indigo-600 shadow-xs'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-300'
          }`}
        >
          <span className="text-xs font-extrabold block">Standard 3 Installments (50% - 40% - 10%)</span>
          <span className={`text-[10px] block mt-0.5 ${planType === 'standard_50_40_10' ? 'text-white/90' : 'text-slate-400'}`}>
            Auto-split 50% + 40% + 10% of total package price
          </span>
        </button>

        <button
          type="button"
          id="installment-option-custom"
          onClick={() => handleSelectPlanType('custom')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            planType === 'custom'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-emerald-300'
          }`}
        >
          <span className="text-xs font-extrabold block">Custom Installments</span>
          <span className={`text-[10px] block mt-0.5 ${planType === 'custom' ? 'text-white/90' : 'text-slate-400'}`}>
            Choose count, custom amounts &amp; separate due dates
          </span>
        </button>
      </div>

      {/* Advance / Package Total Breakdown */}
      {planType !== 'none' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 text-[11px] tabular-nums">
          <div className="min-w-0">
            <span className="text-slate-400 font-bold uppercase text-[9.5px] block">Total Package Amount</span>
            <span className="text-sm font-black text-slate-800 dark:text-white">
              ₹{safeTotal.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="min-w-0">
            <span className="text-slate-400 font-bold uppercase text-[9.5px] block">Advance Already Paid</span>
            <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
              ₹{safeAdvance.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="min-w-0">
            <span className="text-slate-400 font-bold uppercase text-[9.5px] block">
              {planType === 'custom' && safeAdvance > 0 ? 'Balance to Schedule' : 'Remaining Balance'}
            </span>
            <span className="text-sm font-black text-amber-600 dark:text-amber-400">
              ₹{customTargetAmount.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      )}

      {/* OPTION 1: Standard 3 Installments (50% - 40% - 10%) */}
      {planType === 'standard_50_40_10' && (
        <div className="space-y-2.5">
          {safeAdvance > 0 && (
            <div className="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 text-[11px] text-amber-800 dark:text-amber-300 font-semibold">
              Advance of ₹{safeAdvance.toLocaleString('en-IN')} is automatically credited toward the installment schedule below.
            </div>
          )}

          <div className="space-y-2">
            {installments.map((inst, idx) => {
              const paid = getInstallmentPaidAmount(inst);
              const rem = getInstallmentRemaining(inst);
              const pct = inst.percentage ?? (idx === 0 ? 50 : idx === 1 ? 40 : 10);

              return (
                <div
                  key={inst.id || idx}
                  className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3"
                >
                  <div className="md:col-span-5 flex items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-indigo-950/50 text-amber-700 dark:text-indigo-300 font-black text-[11px] shrink-0">
                      {pct}%
                    </span>
                    <div>
                      <p className="text-xs font-extrabold text-slate-800 dark:text-white">{inst.label}</p>
                      {paid > 0 && (
                        <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          Paid: ₹{paid.toLocaleString('en-IN')} • Due: ₹{rem.toLocaleString('en-IN')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="md:col-span-3">
                    <span className="text-[10px] text-slate-400 block">Installment Amount</span>
                    <span className="text-sm font-black text-slate-900 dark:text-white">
                      ₹{Number(inst.amount || 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="md:col-span-4">
                    <label className="block text-[10px] text-slate-400 mb-1 flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      <span>Due Date</span>
                    </label>
                    <input
                      type="date"
                      value={inst.dueDate || ''}
                      onChange={(e) => handleStandardDateChange(idx, e.target.value)}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg text-xs dark:text-white font-semibold"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* OPTION 2: Custom Installments */}
      {planType === 'custom' && (
        <div className="space-y-3">
          {safeAdvance > 0 && (
            <div className="p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">
              Advance of ₹{safeAdvance.toLocaleString('en-IN')} deducted. Custom installments must total the remaining balance of{' '}
              <strong>₹{customTargetAmount.toLocaleString('en-IN')}</strong>.
            </div>
          )}

          {/* Controls: Number of Installments + Add Row + Split Evenly */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3">
            <div className="flex items-center gap-2">
              <label htmlFor="custom-inst-count-select" className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <Layers className="h-3.5 w-3.5 text-emerald-600" />
                <span>Number of Installments:</span>
              </label>
              <select
                id="custom-inst-count-select"
                value={installments.length}
                onChange={(e) => handleCustomCountChange(Number(e.target.value))}
                className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-black dark:text-white cursor-pointer"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSplitEvenly}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
              >
                <Split className="h-3.5 w-3.5" />
                <span>Split Evenly</span>
              </button>
              <button
                type="button"
                id="add-custom-installment-row"
                onClick={handleAddCustomRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </button>
            </div>
          </div>

          {/* Custom Installment Rows */}
          <div className="space-y-2">
            {installments.map((inst, idx) => {
              const paid = getInstallmentPaidAmount(inst);
              const pct = safeTotal > 0 ? Math.round(((Number(inst.amount) || 0) / safeTotal) * 1000) / 10 : 0;

              return (
                <div
                  key={inst.id || idx}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3"
                >
                  <div className="md:col-span-5 min-w-0">
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Installment #{idx + 1} Label ({pct}% of Total)
                    </label>
                    <input
                      type="text"
                      placeholder={`Installment ${idx + 1}`}
                      value={inst.label}
                      onChange={(e) => handleCustomRowChange(idx, 'label', e.target.value)}
                      className="w-full min-w-0 p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg text-xs dark:text-white font-semibold"
                    />
                  </div>

                  <div className="md:col-span-3 min-w-0">
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Amount (₹) {paid > 0 ? `• Min ₹${paid.toLocaleString('en-IN')}` : ''}
                    </label>
                    <input
                      type="number"
                      min={paid}
                      step="any"
                      value={inst.amount === 0 ? '' : inst.amount}
                      placeholder="0"
                      onChange={(e) => handleCustomRowChange(idx, 'amount', Number(e.target.value) || 0)}
                      className="w-full min-w-0 p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg text-xs dark:text-white font-black tabular-nums"
                    />
                  </div>

                  <div className="md:col-span-3 min-w-0">
                    <label className="block text-[10px] text-slate-400 mb-1">Due Date</label>
                    <input
                      type="date"
                      value={inst.dueDate || ''}
                      onChange={(e) => handleCustomRowChange(idx, 'dueDate', e.target.value)}
                      className="w-full min-w-0 p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg text-xs dark:text-white font-semibold"
                    />
                  </div>

                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomRow(idx)}
                      disabled={installments.length <= 1 || paid > 0}
                      title={paid > 0 ? 'Cannot delete row with recorded payments' : 'Remove installment row'}
                      className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Validation & Remaining Balance Bar */}
          <div
            className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${
              customValidation.valid
                ? 'bg-emerald-50/80 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {customValidation.valid ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>
                Scheduled: ₹{customValidation.sum.toLocaleString('en-IN')} / Target: ₹{customTargetAmount.toLocaleString('en-IN')}
                {customValidation.valid
                  ? ' (Exact Match ✓)'
                  : customValidation.difference > 0
                  ? ` — Remaining to allocate: ₹${customValidation.difference.toLocaleString('en-IN')}`
                  : ` — Exceeds target by: ₹${Math.abs(customValidation.difference).toLocaleString('en-IN')}`}
              </span>
            </div>

            {!customValidation.valid && installments.length > 0 && (
              <button
                type="button"
                onClick={handleAutoBalanceLastRow}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer"
              >
                Adjust Last Row to Match
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
