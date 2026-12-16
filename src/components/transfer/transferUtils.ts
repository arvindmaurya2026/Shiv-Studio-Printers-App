import {
  CrewAssignment,
  TransferCrewRoleNeed,
  TransferOrderEvent,
  TransferWorkRequirement,
  TransferWorkStatus
} from '../../types';

export const TRANSFER_WORK_STATUSES: TransferWorkStatus[] = [
  'Pending',
  'Assigned',
  'In Progress',
  'Completed',
  'Revision Required',
  'Delivered',
  'Cancelled'
];

export function getTransferWorkStatusClass(status: TransferWorkStatus): string {
  switch (status) {
    case 'Pending':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    case 'Assigned':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:border-sky-800/60';
    case 'In Progress':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800/60';
    case 'Completed':
      return 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-900/30 dark:text-teal-300 dark:border-teal-800/60';
    case 'Revision Required':
      return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800/60';
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800/60';
    case 'Cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800/60';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300';
  }
}

export interface CrewRoleCoverageItem {
  designation: string;
  required: number;
  assigned: number;
  missing: number;
}

export interface RequirementCrewCoverage {
  requiredTotal: number;
  assignedCount: number;
  missingCount: number;
  roleBreakdown: CrewRoleCoverageItem[];
  hasShortfall: boolean;
  statusSummary: 'None Required' | 'Unassigned' | 'Partially Assigned' | 'Fully Assigned';
  linkedAssignments: CrewAssignment[];
}

export function getRequirementCrewCoverage(
  req: Pick<TransferWorkRequirement, 'id' | 'requiredPeople' | 'crewRequirements'>,
  crewAssignments: CrewAssignment[]
): RequirementCrewCoverage {
  const linkedAssignments = crewAssignments.filter(
    a => a.workRequirementId === req.id && a.status !== 'Cancelled'
  );
  const roles: TransferCrewRoleNeed[] = req.crewRequirements || [];
  const roleCountSum = roles.reduce((sum, r) => sum + (Number(r.count) || 0), 0);
  const requiredTotal = Math.max(roleCountSum, Math.max(0, Number(req.requiredPeople) || 0));
  const assignedCount = linkedAssignments.length;

  const roleBreakdown: CrewRoleCoverageItem[] = roles.map(role => {
    const reqCount = Math.max(0, Number(role.count) || 0);
    const matched = linkedAssignments.filter(
      a => a.designation.trim().toLowerCase() === role.designation.trim().toLowerCase()
    ).length;
    return {
      designation: role.designation,
      required: reqCount,
      assigned: matched,
      missing: Math.max(0, reqCount - matched)
    };
  });

  const missingFromRoles = roleBreakdown.reduce((sum, item) => sum + item.missing, 0);
  const missingFromHeadcount = Math.max(0, requiredTotal - assignedCount);
  const missingCount = Math.max(missingFromRoles, missingFromHeadcount);
  const hasShortfall = requiredTotal > 0 && missingCount > 0;

  let statusSummary: RequirementCrewCoverage['statusSummary'] = 'None Required';
  if (requiredTotal > 0) {
    if (assignedCount === 0) {
      statusSummary = 'Unassigned';
    } else if (hasShortfall) {
      statusSummary = 'Partially Assigned';
    } else {
      statusSummary = 'Fully Assigned';
    }
  } else if (assignedCount > 0) {
    statusSummary = 'Fully Assigned';
  }

  return {
    requiredTotal,
    assignedCount,
    missingCount,
    roleBreakdown,
    hasShortfall,
    statusSummary,
    linkedAssignments
  };
}

export function formatEventLabel(event?: TransferOrderEvent | null): string {
  if (!event) return 'Non-Event / General Work';
  return `${event.eventName}${event.eventDate ? ` (${event.eventDate})` : ''}`;
}

export function formatScheduleTimeSummary(params: {
  reportingTime?: string;
  startTime?: string;
  endTime?: string;
}): string {
  const parts: string[] = [];
  if (params.reportingTime) parts.push(`Report: ${params.reportingTime}`);
  if (params.startTime && params.endTime) {
    parts.push(`${params.startTime} – ${params.endTime}`);
  } else if (params.startTime) {
    parts.push(`Starts: ${params.startTime}`);
  } else if (params.endTime) {
    parts.push(`Ends: ${params.endTime}`);
  }
  return parts.join(' • ');
}
