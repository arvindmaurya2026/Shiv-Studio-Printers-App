import {
  InstallmentPlanType,
  InstallmentStatus,
  PaymentMode,
  QuotationInstallment
} from '../types';

const roundCurrency = (value: number): number => {
  const num = Number(value) || 0;
  return Math.max(0, Math.round(num * 100) / 100);
};

export function getInstallmentPaidAmount(inst: QuotationInstallment): number {
  const amt = roundCurrency(inst.amount);
  if (typeof inst.paidAmount === 'number' && !isNaN(inst.paidAmount)) {
    return Math.max(0, Math.min(amt, roundCurrency(inst.paidAmount)));
  }
  if (inst.status === 'Paid') {
    return amt;
  }
  return 0;
}

export function getInstallmentRemaining(inst: QuotationInstallment): number {
  const amt = roundCurrency(inst.amount);
  const paid = getInstallmentPaidAmount(inst);
  return Math.max(0, roundCurrency(amt - paid));
}

export function deriveInstallmentStatus(amount: number, paidAmount: number): InstallmentStatus {
  const safeAmt = roundCurrency(amount);
  const safePaid = roundCurrency(paidAmount);
  if (safeAmt > 0 && safePaid >= safeAmt - 0.01) return 'Paid';
  if (safePaid > 0.01) return 'Partially Paid';
  return 'Pending';
}

export function sanitizeInstallmentForStorage(inst: QuotationInstallment): QuotationInstallment {
  const amt = roundCurrency(inst.amount);
  const paid = getInstallmentPaidAmount(inst);
  const status = deriveInstallmentStatus(amt, paid);

  const clean: QuotationInstallment = {
    id: inst.id,
    label: (inst.label || 'Installment').trim(),
    amount: amt,
    paidAmount: paid,
    status
  };

  if (typeof inst.percentage === 'number' && !isNaN(inst.percentage)) {
    clean.percentage = Math.round(inst.percentage * 100) / 100;
  }
  if (inst.dueDate) {
    clean.dueDate = inst.dueDate;
  }
  if (inst.paidDate) {
    clean.paidDate = inst.paidDate;
  }
  if (inst.paymentMode) {
    clean.paymentMode = inst.paymentMode;
  }
  if (inst.transactionRef) {
    clean.transactionRef = inst.transactionRef;
  }
  return clean;
}

/**
 * Option 1: Fixed Standard 3 Installments (50% - 40% - 10%) of Total Package Amount.
 * If an advance was already paid before or alongside the schedule, it is allocated
 * chronologically starting from First Installment so remaining balances stay accurate.
 */
export function buildStandard504010Plan(params: {
  totalAmount: number;
  advancePaid?: number;
  existingInstallments?: QuotationInstallment[];
  defaultDueDates?: [string?, string?, string?];
}): QuotationInstallment[] {
  const total = roundCurrency(params.totalAmount);
  const p1 = roundCurrency(total * 0.5);
  const p2 = roundCurrency(total * 0.4);
  const p3 = Math.max(0, roundCurrency(total - p1 - p2));

  const specs = [
    { label: 'First Installment (50%)', percentage: 50, amount: p1 },
    { label: 'Second Installment (40%)', percentage: 40, amount: p2 },
    { label: 'Third Installment (10%)', percentage: 10, amount: p3 }
  ];

  let remainingAdvance = Math.min(total, roundCurrency(params.advancePaid || 0));

  return specs.map((spec, idx) => {
    const existing = params.existingInstallments?.[idx];
    const existingPaid = existing ? getInstallmentPaidAmount(existing) : 0;
    const fifoAllocated = Math.min(spec.amount, remainingAdvance);
    remainingAdvance = Math.max(0, roundCurrency(remainingAdvance - fifoAllocated));

    const paidAmount = Math.min(spec.amount, Math.max(fifoAllocated, existingPaid));
    const status = deriveInstallmentStatus(spec.amount, paidAmount);

    return sanitizeInstallmentForStorage({
      id: existing?.id || `inst_std_${idx + 1}`,
      label: spec.label,
      percentage: spec.percentage,
      amount: spec.amount,
      paidAmount,
      dueDate: existing?.dueDate || params.defaultDueDates?.[idx] || '',
      status,
      paidDate: existing?.paidDate,
      paymentMode: existing?.paymentMode,
      transactionRef: existing?.transactionRef
    });
  });
}

const ORDINAL_NAMES = [
  'First',
  'Second',
  'Third',
  'Fourth',
  'Fifth',
  'Sixth',
  'Seventh',
  'Eighth',
  'Ninth',
  'Tenth'
];

export function defaultInstallmentLabel(index: number): string {
  const word = ORDINAL_NAMES[index];
  return word ? `${word} Installment` : `Installment ${index + 1}`;
}

/**
 * Option 2: Build or resize Custom Installments splitting targetAmount evenly.
 */
export function buildCustomInstallments(params: {
  count: number;
  targetAmount: number;
  totalPackageAmount: number;
  existingInstallments?: QuotationInstallment[];
  defaultDueDate?: string;
}): QuotationInstallment[] {
  const safeCount = Math.max(1, Math.min(24, Math.floor(params.count) || 1));
  const target = roundCurrency(params.targetAmount);
  const pkgTotal = Math.max(target, roundCurrency(params.totalPackageAmount));
  const baseAmt = Math.floor((target / safeCount) * 100) / 100;

  const rows: QuotationInstallment[] = [];
  let allocated = 0;

  for (let i = 0; i < safeCount; i++) {
    const isLast = i === safeCount - 1;
    const amt = isLast
      ? Math.max(0, roundCurrency(target - allocated))
      : baseAmt;
    allocated = roundCurrency(allocated + amt);

    const existing = params.existingInstallments?.[i];
    const paid = existing ? Math.min(amt, getInstallmentPaidAmount(existing)) : 0;

    rows.push(
      sanitizeInstallmentForStorage({
        id: existing?.id || `inst_cust_${Date.now()}_${i + 1}`,
        label: existing?.label || defaultInstallmentLabel(i),
        percentage: pkgTotal > 0 ? Math.round((amt / pkgTotal) * 1000) / 10 : 0,
        amount: amt,
        paidAmount: paid,
        dueDate: existing?.dueDate || (i === 0 ? params.defaultDueDate || '' : ''),
        status: deriveInstallmentStatus(amt, paid),
        paidDate: existing?.paidDate,
        paymentMode: existing?.paymentMode,
        transactionRef: existing?.transactionRef
      })
    );
  }

  return rows;
}

/**
 * Compute how much advance was already received BEFORE installment payments,
 * so editing a plan mid-stream never double-deducts payments already logged against installments.
 */
export function getAdvanceBeforeInstallments(
  totalPaidOnOrder: number,
  installments?: QuotationInstallment[],
  planType?: InstallmentPlanType
): number {
  const safeTotalPaid = roundCurrency(totalPaidOnOrder);
  if (!installments || installments.length === 0) {
    return safeTotalPaid;
  }
  if (planType === 'standard_50_40_10') {
    // Standard 50-40-10 always schedules 100% of total package amount
    return safeTotalPaid;
  }
  const trackedInstallmentPaid = roundCurrency(
    installments.reduce((sum, inst) => sum + getInstallmentPaidAmount(inst), 0)
  );
  return Math.max(0, roundCurrency(safeTotalPaid - trackedInstallmentPaid));
}

export function validateCustomInstallments(
  installments: QuotationInstallment[],
  targetBalance: number
): { valid: boolean; sum: number; difference: number; error?: string } {
  if (!installments || installments.length === 0) {
    return {
      valid: false,
      sum: 0,
      difference: roundCurrency(targetBalance),
      error: 'Please add at least one installment row.'
    };
  }

  for (let i = 0; i < installments.length; i++) {
    const inst = installments[i];
    if (!inst.label || !inst.label.trim()) {
      return {
        valid: false,
        sum: 0,
        difference: 0,
        error: `Installment #${i + 1} needs a label.`
      };
    }
    const amt = roundCurrency(inst.amount);
    if (amt <= 0 && targetBalance > 0) {
      return {
        valid: false,
        sum: 0,
        difference: 0,
        error: `${inst.label} amount must be greater than ₹0.`
      };
    }
    const alreadyPaid = getInstallmentPaidAmount(inst);
    if (amt + 0.01 < alreadyPaid) {
      return {
        valid: false,
        sum: 0,
        difference: 0,
        error: `${inst.label} amount (₹${amt.toLocaleString('en-IN')}) cannot be less than already paid ₹${alreadyPaid.toLocaleString('en-IN')}.`
      };
    }
  }

  const sum = roundCurrency(installments.reduce((acc, row) => acc + roundCurrency(row.amount), 0));
  const safeTarget = roundCurrency(targetBalance);
  const difference = Math.round((safeTarget - sum) * 100) / 100;

  if (Math.abs(difference) > 0.01) {
    return {
      valid: false,
      sum,
      difference,
      error:
        difference > 0
          ? `Custom installments total ₹${sum.toLocaleString('en-IN')} is ₹${difference.toLocaleString('en-IN')} short of required ₹${safeTarget.toLocaleString('en-IN')}.`
          : `Custom installments total ₹${sum.toLocaleString('en-IN')} exceeds required ₹${safeTarget.toLocaleString('en-IN')} by ₹${Math.abs(difference).toLocaleString('en-IN')}.`
    };
  }

  return { valid: true, sum, difference: 0 };
}

/**
 * Apply a received payment against a chosen installment (supports partial payments and multi-installment overflow).
 */
export function applyPaymentToInstallments(params: {
  installments: QuotationInstallment[];
  targetInstallmentId: string;
  paymentAmount: number;
  paymentDate: string;
  paymentMode: PaymentMode;
  transactionRef: string;
}): {
  updatedInstallments: QuotationInstallment[];
  targetInstallmentLabel: string;
  targetInstallmentNumber: number;
} {
  const {
    installments,
    targetInstallmentId,
    paymentAmount,
    paymentDate,
    paymentMode,
    transactionRef
  } = params;

  let remainingToApply = roundCurrency(paymentAmount);
  const cloned = installments.map(inst => sanitizeInstallmentForStorage(inst));

  const targetIdx = cloned.findIndex(inst => inst.id === targetInstallmentId);
  if (targetIdx === -1) {
    throw new Error('Selected installment could not be found on this booking.');
  }

  const targetInst = cloned[targetIdx];
  const targetRemaining = getInstallmentRemaining(targetInst);
  if (targetRemaining <= 0) {
    throw new Error(`${targetInst.label} is already fully paid.`);
  }

  // First apply against the selected installment
  const appliedToTarget = Math.min(targetRemaining, remainingToApply);
  const newTargetPaid = roundCurrency(getInstallmentPaidAmount(targetInst) + appliedToTarget);
  cloned[targetIdx] = sanitizeInstallmentForStorage({
    ...targetInst,
    paidAmount: newTargetPaid,
    status: deriveInstallmentStatus(targetInst.amount, newTargetPaid),
    paidDate: paymentDate,
    paymentMode,
    transactionRef
  });
  remainingToApply = Math.max(0, roundCurrency(remainingToApply - appliedToTarget));

  // If payment exceeds single installment due, cascade excess cleanly to other unpaid installments
  if (remainingToApply > 0.01) {
    for (let i = 0; i < cloned.length && remainingToApply > 0.01; i++) {
      if (i === targetIdx) continue;
      const inst = cloned[i];
      const rem = getInstallmentRemaining(inst);
      if (rem <= 0) continue;

      const applied = Math.min(rem, remainingToApply);
      const nextPaid = roundCurrency(getInstallmentPaidAmount(inst) + applied);
      cloned[i] = sanitizeInstallmentForStorage({
        ...inst,
        paidAmount: nextPaid,
        status: deriveInstallmentStatus(inst.amount, nextPaid),
        paidDate: paymentDate,
        paymentMode,
        transactionRef
      });
      remainingToApply = Math.max(0, roundCurrency(remainingToApply - applied));
    }
  }

  return {
    updatedInstallments: cloned,
    targetInstallmentLabel: targetInst.label,
    targetInstallmentNumber: targetIdx + 1
  };
}
