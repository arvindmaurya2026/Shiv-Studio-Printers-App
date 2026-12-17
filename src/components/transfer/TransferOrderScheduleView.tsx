import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Users,
  AlertTriangle,
  CheckCircle2,
  List,
  RotateCcw,
  ExternalLink
} from 'lucide-react';
import {
  CrewAssignment,
  StaffMember,
  TransferOrder,
  TransferOrderEvent,
  TransferServiceItem,
  TransferWorkRequirement,
  TransferWorkStatus
} from '../../types';
import {
  findCrewScheduleConflicts,
  getAssignmentOrderDocId,
  getAssignmentOrderNumber,
  updateTransferWorkRequirementStatus
} from '../../dbService';
import {
  TRANSFER_WORK_STATUSES,
  formatScheduleTimeSummary,
  getRequirementCrewCoverage,
  getTransferWorkStatusClass
} from './transferUtils';

interface TransferOrderScheduleViewProps {
  transferOrders: TransferOrder[];
  events: TransferOrderEvent[];
  workRequirements: TransferWorkRequirement[];
  crewAssignments: CrewAssignment[];
  staffMembers: StaffMember[];
  serviceCatalog: TransferServiceItem[];
  onOpenOrder: (orderDocId: string) => void;
  onRefresh: () => Promise<void> | void;
}

interface ScheduleEntry {
  key: string;
  isRequirement: boolean;
  requirement?: TransferWorkRequirement;
  order: TransferOrder;
  studioName: string;
  transferOrderDocId: string;
  transferOrderId: string;
  eventName: string;
  workCategory: string;
  serviceName: string;
  scheduleDate: string; // YYYY-MM-DD or ''
  timeSummary: string;
  venueLocation: string;
  requiredPeople: number;
  assignedAssignments: CrewAssignment[];
  missingCount: number;
  hasShortfall: boolean;
  assignmentState: 'None Required' | 'Unassigned' | 'Partially Assigned' | 'Fully Assigned';
  workStatus: TransferWorkStatus;
  overlapWarnings: Array<{ staffName: string; conflictingOrderId: string }>;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function TransferOrderScheduleView({
  transferOrders,
  events,
  workRequirements,
  crewAssignments,
  staffMembers,
  serviceCatalog,
  onOpenOrder,
  onRefresh
}: TransferOrderScheduleViewProps) {
  const todayStr = toIsoDate(new Date());
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'week' | 'month' | 'custom'>('all');
  const [customDate, setCustomDate] = useState('');
  const [studioFilter, setStudioFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [eventFilter, setEventFilter] = useState('All');
  const [staffFilter, setStaffFilter] = useState('All');
  const [assignmentFilter, setAssignmentFilter] = useState<string>('All');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Calendar Month State
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string>(todayStr);

  const orderMap = useMemo(() => {
    const m = new Map<string, TransferOrder>();
    transferOrders.forEach(o => m.set(o.id, o));
    return m;
  }, [transferOrders]);

  const eventMap = useMemo(() => {
    const m = new Map<string, TransferOrderEvent>();
    events.forEach(ev => m.set(ev.id, ev));
    return m;
  }, [events]);

  // Unified Schedule Entries: All TransferWorkRequirements + Legacy orders that have 0 requirements
  const allEntries = useMemo<ScheduleEntry[]>(() => {
    const entries: ScheduleEntry[] = [];
    const reqCountByOrder = new Map<string, number>();

    workRequirements.forEach(req => {
      reqCountByOrder.set(req.transferOrderDocId, (reqCountByOrder.get(req.transferOrderDocId) || 0) + 1);
      const order = orderMap.get(req.transferOrderDocId);
      if (!order || order.status === 'Cancelled') return;

      const linkedEvent = req.eventId ? eventMap.get(req.eventId) : undefined;
      const scheduleDate = req.eventDate || linkedEvent?.eventDate || req.deliveryDeadline || order.deliveryDate || '';
      const timeSummary = formatScheduleTimeSummary({
        reportingTime: req.reportingTime || linkedEvent?.reportingTime,
        startTime: req.startTime,
        endTime: req.endTime || linkedEvent?.endTime
      });
      const venueLocation = [
        req.venue || linkedEvent?.venue,
        req.location || linkedEvent?.location
      ]
        .filter(Boolean)
        .join(', ');

      const coverage = getRequirementCrewCoverage(req, crewAssignments);

      const overlapWarnings: Array<{ staffName: string; conflictingOrderId: string }> = [];
      coverage.linkedAssignments.forEach(ca => {
        const res = findCrewScheduleConflicts(crewAssignments, {
          staffId: ca.staffId,
          orderDocId: order.id,
          transferOrderDocId: order.id,
          workRequirementId: req.id,
          workDate: ca.workDate || scheduleDate,
          deadline: ca.deadline || req.deliveryDeadline,
          shift: ca.shift,
          reportingTime: ca.reportingTime || req.reportingTime,
          startTime: ca.startTime || req.startTime,
          endTime: ca.endTime || req.endTime,
          excludeAssignmentId: ca.id
        });
        res.differentOrderConflicts.forEach(conf => {
          overlapWarnings.push({
            staffName: ca.staffName,
            conflictingOrderId: getAssignmentOrderNumber(conf) || 'Order'
          });
        });
      });

      entries.push({
        key: `req_${req.id}`,
        isRequirement: true,
        requirement: req,
        order,
        studioName: order.studioName,
        transferOrderDocId: order.id,
        transferOrderId: order.transferOrderId,
        eventName: req.eventName || linkedEvent?.eventName || 'Non-Event Work',
        workCategory: req.workCategory,
        serviceName: req.serviceName,
        scheduleDate,
        timeSummary,
        venueLocation,
        requiredPeople: coverage.requiredTotal,
        assignedAssignments: coverage.linkedAssignments,
        missingCount: coverage.missingCount,
        hasShortfall: coverage.hasShortfall,
        assignmentState: coverage.statusSummary,
        workStatus: req.status,
        overlapWarnings
      });
    });

    // Legacy single-category orders with no separate workRequirements
    transferOrders.forEach(order => {
      if (order.status === 'Cancelled') return;
      if ((reqCountByOrder.get(order.id) || 0) > 0) return;

      const linkedAssignments = crewAssignments.filter(
        a => getAssignmentOrderDocId(a) === order.id && a.status !== 'Cancelled'
      );
      const overlapWarnings: Array<{ staffName: string; conflictingOrderId: string }> = [];
      linkedAssignments.forEach(ca => {
        const res = findCrewScheduleConflicts(crewAssignments, {
          staffId: ca.staffId,
          orderDocId: order.id,
          transferOrderDocId: order.id,
          workDate: ca.workDate,
          deadline: ca.deadline,
          shift: ca.shift,
          reportingTime: ca.reportingTime,
          startTime: ca.startTime,
          endTime: ca.endTime,
          excludeAssignmentId: ca.id
        });
        res.differentOrderConflicts.forEach(conf => {
          overlapWarnings.push({
            staffName: ca.staffName,
            conflictingOrderId: getAssignmentOrderNumber(conf) || 'Order'
          });
        });
      });

      const mappedStatus: TransferWorkStatus =
        order.status === 'Delivered'
          ? 'Delivered'
          : order.status === 'Ready'
          ? 'Completed'
          : order.status === 'In Progress'
          ? 'In Progress'
          : linkedAssignments.length > 0
          ? 'Assigned'
          : 'Pending';

      entries.push({
        key: `ord_${order.id}`,
        isRequirement: false,
        order,
        studioName: order.studioName,
        transferOrderDocId: order.id,
        transferOrderId: order.transferOrderId,
        eventName: 'Single-Order Work',
        workCategory: order.workCategory,
        serviceName: order.workTitle,
        scheduleDate: order.deliveryDate || order.orderDate || '',
        timeSummary: '',
        venueLocation: order.address || '',
        requiredPeople: 0,
        assignedAssignments: linkedAssignments,
        missingCount: 0,
        hasShortfall: false,
        assignmentState: linkedAssignments.length > 0 ? 'Fully Assigned' : 'None Required',
        workStatus: mappedStatus,
        overlapWarnings
      });
    });

    return entries.sort((a, b) => (a.scheduleDate || '9999-99-99').localeCompare(b.scheduleDate || '9999-99-99'));
  }, [workRequirements, transferOrders, orderMap, eventMap, crewAssignments]);

  const filterOptions = useMemo(() => {
    const studios = Array.from(new Set(allEntries.map(e => e.studioName).filter(Boolean))).sort();
    const categories = Array.from(
      new Set([
        ...serviceCatalog.map(s => s.categoryName),
        ...allEntries.map(e => e.workCategory).filter(Boolean)
      ])
    ).sort();
    const eventNames = Array.from(new Set(allEntries.map(e => e.eventName).filter(Boolean))).sort();
    return { studios, categories, eventNames };
  }, [allEntries, serviceCatalog]);

  const filteredEntries = useMemo(() => {
    const now = new Date();
    const weekStart = new Date(now);
    const day = weekStart.getDay();
    weekStart.setDate(weekStart.getDate() - (day === 0 ? 6 : day - 1));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const weekStartStr = toIsoDate(weekStart);
    const weekEndStr = toIsoDate(weekEnd);
    const monthPrefix = todayStr.slice(0, 7);

    return allEntries.filter(entry => {
      if (datePreset === 'today' && entry.scheduleDate !== todayStr) return false;
      if (datePreset === 'week' && (entry.scheduleDate < weekStartStr || entry.scheduleDate > weekEndStr)) {
        return false;
      }
      if (datePreset === 'month' && !entry.scheduleDate.startsWith(monthPrefix)) return false;
      if (datePreset === 'custom' && customDate && entry.scheduleDate !== customDate) return false;

      if (studioFilter !== 'All' && entry.studioName !== studioFilter) return false;
      if (categoryFilter !== 'All' && entry.workCategory !== categoryFilter) return false;
      if (eventFilter !== 'All' && entry.eventName !== eventFilter) return false;
      if (
        staffFilter !== 'All' &&
        !entry.assignedAssignments.some(a => a.staffId === staffFilter)
      ) {
        return false;
      }

      if (assignmentFilter === 'VACANT' && !entry.hasShortfall) return false;
      if (assignmentFilter === 'FULLY_ASSIGNED' && entry.assignmentState !== 'Fully Assigned') {
        return false;
      }
      if (
        assignmentFilter !== 'All' &&
        assignmentFilter !== 'VACANT' &&
        assignmentFilter !== 'FULLY_ASSIGNED' &&
        entry.workStatus !== assignmentFilter
      ) {
        return false;
      }

      return true;
    });
  }, [
    allEntries,
    datePreset,
    customDate,
    todayStr,
    studioFilter,
    categoryFilter,
    eventFilter,
    staffFilter,
    assignmentFilter
  ]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, ScheduleEntry[]>();
    filteredEntries.forEach(entry => {
      const key = entry.scheduleDate || 'Unscheduled Date';
      const arr = groups.get(key) || [];
      arr.push(entry);
      groups.set(key, arr);
    });
    return Array.from(groups.entries());
  }, [filteredEntries]);

  const scheduleStats = useMemo(() => {
    const vacant = allEntries.filter(e => e.hasShortfall).length;
    const overlaps = allEntries.filter(e => e.overlapWarnings.length > 0).length;
    const todayItems = allEntries.filter(e => e.scheduleDate === todayStr).length;
    return {
      total: allEntries.length,
      vacant,
      overlaps,
      todayItems
    };
  }, [allEntries, todayStr]);

  // Calendar month cells
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ iso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ iso: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, dayNum: d });
    }
    return cells;
  }, [calendarMonth]);

  const entriesByDay = useMemo(() => {
    const map = new Map<string, ScheduleEntry[]>();
    filteredEntries.forEach(e => {
      if (!e.scheduleDate) return;
      const arr = map.get(e.scheduleDate) || [];
      arr.push(e);
      map.set(e.scheduleDate, arr);
    });
    return map;
  }, [filteredEntries]);

  const handleStatusChange = async (req: TransferWorkRequirement, nextStatus: TransferWorkStatus) => {
    setErrorMsg(null);
    setBusyId(req.id);
    try {
      await updateTransferWorkRequirementStatus(req.id, nextStatus);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update work status.');
    } finally {
      setBusyId(null);
    }
  };

  const resetFilters = () => {
    setDatePreset('all');
    setCustomDate('');
    setStudioFilter('All');
    setCategoryFilter('All');
    setEventFilter('All');
    setStaffFilter('All');
    setAssignmentFilter('All');
  };

  const renderEntryCard = (entry: ScheduleEntry) => (
    <div
      key={entry.key}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenOrder(entry.transferOrderDocId)}
              className="inline-flex items-center gap-1 font-mono text-xs font-black text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              <span>{entry.transferOrderId}</span>
              <ExternalLink className="h-3 w-3" />
            </button>
            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
              {entry.studioName}
            </span>
            {entry.order.isDraft && (
              <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-extrabold">
                DRAFT
              </span>
            )}
            <span className="px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
              {entry.workCategory}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
              {entry.eventName}
            </span>
          </div>

          <p className="text-sm font-black text-slate-800 dark:text-slate-100">
            {entry.serviceName}
            {entry.requirement?.quantity ? (
              <span className="ml-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                (Qty: {entry.requirement.quantity})
              </span>
            ) : null}
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <strong className="text-slate-700 dark:text-slate-200">
                {entry.scheduleDate || 'Unscheduled'}
              </strong>
            </span>
            {entry.timeSummary && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>{entry.timeSummary}</span>
              </span>
            )}
            {entry.venueLocation && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                <span>{entry.venueLocation}</span>
              </span>
            )}
          </div>
        </div>

        {/* Status & Crew Coverage */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {entry.hasShortfall ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px] font-extrabold">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>
                Crew {entry.assignedAssignments.length}/{entry.requiredPeople} (Need {entry.missingCount} more)
              </span>
            </span>
          ) : entry.requiredPeople > 0 ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                Crew {entry.assignedAssignments.length}/{entry.requiredPeople} Assigned
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
              <Users className="h-3.5 w-3.5" />
              <span>{entry.assignedAssignments.length} Crew</span>
            </span>
          )}

          {entry.isRequirement && entry.requirement ? (
            <select
              disabled={busyId === entry.requirement.id}
              value={entry.workStatus}
              onChange={e =>
                handleStatusChange(entry.requirement!, e.target.value as TransferWorkStatus)
              }
              className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer ${getTransferWorkStatusClass(
                entry.workStatus
              )}`}
            >
              {TRANSFER_WORK_STATUSES.map(st => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          ) : (
            <span
              className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border ${getTransferWorkStatusClass(
                entry.workStatus
              )}`}
            >
              {entry.workStatus}
            </span>
          )}
        </div>
      </div>

      {/* Crew & Overlap Details */}
      {(entry.assignedAssignments.length > 0 ||
        (entry.requirement?.crewRequirements && entry.requirement.crewRequirements.length > 0) ||
        entry.overlapWarnings.length > 0) && (
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            {entry.requirement?.crewRequirements?.map(role => (
              <span
                key={role.id}
                className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold"
              >
                Need: {role.count} × {role.designation}
              </span>
            ))}
            {entry.assignedAssignments.map(a => (
              <span
                key={a.id}
                className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/50 font-bold"
              >
                {a.staffName} ({a.designation})
              </span>
            ))}
          </div>

          {entry.overlapWarnings.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 font-extrabold">
              <AlertTriangle className="h-3 w-3" />
              <span>
                Overlap: {entry.overlapWarnings.map(w => `${w.staffName} (${w.conflictingOrderId})`).join(', ')}
              </span>
            </span>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* KPI Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-3.5">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 min-w-0">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
            Scheduled Work Items
          </p>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1.5 tabular-nums">
            {scheduleStats.total}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 min-w-0">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-indigo-500 truncate">
            Scheduled Today
          </p>
          <p className="text-xl sm:text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1.5 tabular-nums">
            {scheduleStats.todayItems}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200/80 dark:border-amber-900/50 p-3.5 sm:p-4 min-w-0">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-amber-600 truncate">
            Vacant / Missing Crew
          </p>
          <p className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400 mt-1.5 tabular-nums">
            {scheduleStats.vacant}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200/80 dark:border-rose-900/50 p-3.5 sm:p-4 min-w-0">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-rose-500 truncate">
            Schedule Overlaps
          </p>
          <p className="text-xl sm:text-2xl font-black text-rose-600 dark:text-rose-400 mt-1.5 tabular-nums">
            {scheduleStats.overlaps}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {/* Filter & View Mode Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 space-y-3 text-xs">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Dates' },
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'This Week' },
                { id: 'month', label: 'This Month' },
                { id: 'custom', label: 'Specific Date' }
              ] as const
            ).map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDatePreset(p.id)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer min-h-[34px] ${
                  datePreset === p.id
                    ? 'bg-slate-900 text-white dark:bg-indigo-600'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {p.label}
              </button>
            ))}
            {datePreset === 'custom' && (
              <input
                type="date"
                value={customDate}
                onChange={e => setCustomDate(e.target.value)}
                className="min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
              />
            )}
          </div>

          <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer min-h-[36px] ${
                viewMode === 'list'
                  ? 'bg-amber-500 text-white dark:bg-indigo-600'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Date-wise Schedule</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer min-h-[36px] ${
                viewMode === 'calendar'
                  ? 'bg-amber-500 text-white dark:bg-indigo-600'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Monthly Calendar</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            value={studioFilter}
            onChange={e => setStudioFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-bold min-h-[40px]"
          >
            <option value="All">All Studios</option>
            {filterOptions.studios.map(s => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-bold min-h-[40px]"
          >
            <option value="All">All Categories</option>
            {filterOptions.categories.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={eventFilter}
            onChange={e => setEventFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-bold min-h-[40px]"
          >
            <option value="All">All Events / Non-Event</option>
            {filterOptions.eventNames.map(ev => (
              <option key={ev} value={ev}>
                {ev}
              </option>
            ))}
          </select>

          <select
            value={staffFilter}
            onChange={e => setStaffFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-bold min-h-[40px]"
          >
            <option value="All">All Staff Members</option>
            {staffMembers.map(st => (
              <option key={st.id} value={st.id}>
                {st.fullName} ({st.primaryDesignation})
              </option>
            ))}
          </select>

          <select
            value={assignmentFilter}
            onChange={e => setAssignmentFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-bold min-h-[40px]"
          >
            <option value="All">All Statuses</option>
            <option value="VACANT">Missing / Vacant Crew Only</option>
            <option value="FULLY_ASSIGNED">Fully Assigned Crew</option>
            {TRANSFER_WORK_STATUSES.map(st => (
              <option key={st} value={st}>
                Work: {st}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={resetFilters}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer min-h-[40px]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* View 1: Date-wise Schedule List */}
      {viewMode === 'list' ? (
        groupedByDate.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-10 text-center text-xs text-slate-400">
            No scheduled transfer order work matches these filters.
          </div>
        ) : (
          <div className="space-y-5">
            {groupedByDate.map(([dateKey, items]) => (
              <div key={dateKey} className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 rounded-xl bg-slate-900 text-white dark:bg-indigo-600 text-xs font-black">
                      {dateKey === todayStr ? `Today • ${dateKey}` : dateKey}
                    </span>
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {items.length} work requirement{items.length === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
                <div className="space-y-2.5">{items.map(renderEntryCard)}</div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* View 2: Monthly Calendar Grid + Selected Day Details */
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3 sm:p-4 space-y-3 sm:space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
                    )
                  }
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                    setSelectedDay(todayStr);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer min-h-[36px]"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
                    )
                  }
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-[10px] font-extrabold uppercase text-slate-400">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {calendarDays.map((cell, idx) => {
                if (!cell.iso || !cell.dayNum) {
                  return <div key={`empty_${idx}`} className="min-h-[52px] md:min-h-[82px] rounded-xl bg-slate-50/40 dark:bg-slate-950/20" />;
                }
                const dayItems = entriesByDay.get(cell.iso) || [];
                const isSelected = selectedDay === cell.iso;
                const isToday = cell.iso === todayStr;
                const hasVacancy = dayItems.some(i => i.hasShortfall);

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDay(cell.iso!)}
                    className={`min-h-[52px] md:min-h-[86px] p-1 md:p-1.5 rounded-xl border text-left flex flex-col justify-between md:justify-start gap-1 transition-colors cursor-pointer min-w-0 ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50/60 dark:border-indigo-500 dark:bg-indigo-950/40'
                        : 'border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-[11px] md:text-xs font-black px-1 md:px-1.5 py-0.5 rounded-md tabular-nums ${
                          isToday
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {hasVacancy && (
                        <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                      )}
                    </div>

                    {/* Compact mobile badge so day cells remain crisp at 320px */}
                    {dayItems.length > 0 && (
                      <div className="md:hidden flex items-center justify-center">
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[9px] font-black tabular-nums ${
                            hasVacancy
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200'
                          }`}
                        >
                          {dayItems.length}
                        </span>
                      </div>
                    )}

                    {/* Detailed desktop/tablet chips */}
                    <div className="hidden md:block space-y-0.5 w-full overflow-hidden">
                      {dayItems.slice(0, 2).map(it => (
                        <div
                          key={it.key}
                          className={`truncate px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            it.hasShortfall
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200'
                          }`}
                        >
                          {it.studioName} • {it.serviceName}
                        </div>
                      ))}
                      {dayItems.length > 2 && (
                        <div className="text-[9px] font-extrabold text-slate-400 px-1">
                          +{dayItems.length - 2} more
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Schedule for {selectedDay} ({(entriesByDay.get(selectedDay) || []).length})
            </h4>
            {(entriesByDay.get(selectedDay) || []).length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 text-center text-xs text-slate-400">
                No scheduled transfer work on {selectedDay}.
              </div>
            ) : (
              <div className="space-y-2.5">
                {(entriesByDay.get(selectedDay) || []).map(renderEntryCard)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
