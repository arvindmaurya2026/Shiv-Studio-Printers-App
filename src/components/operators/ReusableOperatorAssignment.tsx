import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Edit2,
  History,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import {
  AssignmentOrderType,
  CrewAssignment,
  CrewAssignmentStatus,
  OperatorReplacementLog,
  StaffDesignation,
  StaffMember,
  TransferOrderEvent,
  TransferWorkRequirement
} from '../../types';
import {
  EvaluatedOperatorSlot,
  addCrewAssignment,
  categorizeOperatorsForSlot,
  findCrewScheduleConflicts,
  getAssignmentOrderDocId,
  getAssignmentOrderNumber,
  getOperatorDesignations,
  replaceOperatorAssignment,
  updateCrewAssignment,
  updateCrewAssignmentStatus,
  deleteCrewAssignment
} from '../../dbService';
import {
  CREW_ASSIGNMENT_STATUSES,
  CREW_WORK_TYPES,
  getAssignmentStatusClass
} from '../crew/CrewShared';
import { getAvailabilityBadgeClass } from './OperatorDirectory';

const QUICK_REPLACEMENT_REASONS = [
  'Emergency Leave',
  'Health / Medical Issue',
  'Schedule Conflict',
  'Transport / Equipment Delay',
  'Client / Studio Request'
];

interface SmartOperatorPickerProps {
  operators: StaffMember[];
  allAssignments: CrewAssignment[];
  selectedStaffId: string;
  onSelectStaff: (staff: StaffMember) => void;
  slot: {
    orderDocId?: string;
    transferOrderDocId?: string;
    workRequirementId?: string;
    workDate?: string;
    deadline?: string;
    shift?: string;
    reportingTime?: string;
    startTime?: string;
    endTime?: string;
    requiredDesignation?: string;
    excludeAssignmentId?: string;
  };
  excludeStaffId?: string;
  overrideConfirmed: boolean;
  onOverrideConfirmedChange: (val: boolean) => void;
  overrideNote: string;
  onOverrideNoteChange: (val: string) => void;
}

export function SmartOperatorPicker({
  operators,
  allAssignments,
  selectedStaffId,
  onSelectStaff,
  slot,
  excludeStaffId,
  overrideConfirmed,
  onOverrideConfirmedChange,
  overrideNote,
  onOverrideNoteChange
}: SmartOperatorPickerProps) {
  const [search, setSearch] = useState('');
  const [showUnavailable, setShowUnavailable] = useState(true);

  const categorized = useMemo(() => {
    const baseOperators = excludeStaffId
      ? operators.filter(op => op.id !== excludeStaffId)
      : operators;
    return categorizeOperatorsForSlot(baseOperators, allAssignments, slot);
  }, [operators, allAssignments, slot, excludeStaffId]);

  const filterList = (list: EvaluatedOperatorSlot[]) => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(item => {
      const hay = [
        item.operator.fullName,
        item.operator.staffCode,
        item.operator.mobile,
        ...getOperatorDesignations(item.operator),
        ...(item.operator.additionalSkills || [])
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  };

  const matchingAvail = filterList(categorized.matchingAvailable);
  const otherAvail = filterList(categorized.otherAvailable);
  const busyList = filterList(categorized.busy);
  const unavailList = filterList(categorized.unavailable);

  const selectedEvaluated = useMemo(
    () => categorized.allEvaluated.find(e => e.operator.id === selectedStaffId) || null,
    [categorized.allEvaluated, selectedStaffId]
  );

  const needsOverride = Boolean(
    selectedEvaluated &&
      (selectedEvaluated.category === 'busy' || selectedEvaluated.category === 'unavailable')
  );

  const renderOperatorOption = (item: EvaluatedOperatorSlot) => {
    const isSelected = item.operator.id === selectedStaffId;
    const desigs = getOperatorDesignations(item.operator);
    const skills = item.operator.additionalSkills || [];

    return (
      <button
        key={item.operator.id}
        type="button"
        onClick={() => {
          onSelectStaff(item.operator);
          if (item.category !== 'busy' && item.category !== 'unavailable') {
            onOverrideConfirmedChange(false);
          }
        }}
        className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer space-y-1 ${
          isSelected
            ? 'border-sky-500 bg-sky-50/80 dark:border-indigo-500 dark:bg-indigo-950/50 ring-2 ring-sky-500/20'
            : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="font-extrabold text-slate-900 dark:text-white text-xs">
              {item.operator.fullName}
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              {item.operator.staffCode}
            </span>
            {item.matchesRole && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[9px] font-black uppercase">
                Best Match
              </span>
            )}
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${getAvailabilityBadgeClass(
              item.availability
            )}`}
          >
            {item.availability}
          </span>
        </div>

        <div className="flex flex-wrap gap-1 text-[10px]">
          {desigs.slice(0, 3).map(d => (
            <span
              key={d}
              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold"
            >
              {d}
            </span>
          ))}
          {skills.slice(0, 3).map(sk => (
            <span
              key={sk}
              className="px-1.5 py-0.5 rounded bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-300"
            >
              {sk}
            </span>
          ))}
        </div>

        {item.conflictReasons.length > 0 && (
          <p
            className={`text-[10px] font-semibold ${
              item.category === 'busy' || item.category === 'unavailable'
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-sky-600 dark:text-sky-400'
            }`}
          >
            {item.conflictReasons[0]}
          </p>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Filter operators by name, role or skill..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
          />
        </div>
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 cursor-pointer">
          <input
            type="checkbox"
            checked={showUnavailable}
            onChange={e => setShowUnavailable(e.target.checked)}
            className="rounded border-slate-300"
          />
          <span>Show Busy / On Leave</span>
        </label>
      </div>

      {categorized.matchingAvailable.length === 0 && (
        <div className="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/50 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          <span>
            No available operator matching{' '}
            <strong>{slot.requiredDesignation || 'this role'}</strong> is free for this slot. You
            can pick another available operator below or override a busy operator with confirmation.
          </span>
        </div>
      )}

      <div className="max-h-64 overflow-y-auto space-y-3 pr-1">
        {matchingAvail.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              1. Matching Designation / Skills &amp; Available ({matchingAvail.length})
            </p>
            <div className="space-y-1.5">{matchingAvail.map(renderOperatorOption)}</div>
          </div>
        )}

        {otherAvail.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-sky-600 dark:text-sky-400">
              2. Other Available Operators ({otherAvail.length})
            </p>
            <div className="space-y-1.5">{otherAvail.map(renderOperatorOption)}</div>
          </div>
        )}

        {showUnavailable && busyList.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
              3. Already Assigned / Schedule Conflict ({busyList.length})
            </p>
            <div className="space-y-1.5">{busyList.map(renderOperatorOption)}</div>
          </div>
        )}

        {showUnavailable && unavailList.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
              4. Unavailable / On Leave ({unavailList.length})
            </p>
            <div className="space-y-1.5">{unavailList.map(renderOperatorOption)}</div>
          </div>
        )}

        {matchingAvail.length === 0 &&
          otherAvail.length === 0 &&
          (!showUnavailable || (busyList.length === 0 && unavailList.length === 0)) && (
            <p className="p-4 text-center text-xs text-slate-400">
              No active operators match your search.
            </p>
          )}
      </div>

      {/* Conflict / Unavailability Warning + Admin Override Gate */}
      {needsOverride && selectedEvaluated && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 space-y-2.5 text-xs">
          <div className="flex items-start gap-2 text-rose-800 dark:text-rose-200">
            <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-extrabold">
                Warning: {selectedEvaluated.operator.fullName} is currently marked &ldquo;
                {selectedEvaluated.availability}&rdquo;
              </p>
              <ul className="list-disc pl-4 text-[11px] space-y-0.5">
                {selectedEvaluated.conflictReasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          </div>

          <label className="flex items-start gap-2 p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-rose-200/70 dark:border-rose-800/40 cursor-pointer">
            <input
              type="checkbox"
              checked={overrideConfirmed}
              onChange={e => onOverrideConfirmedChange(e.target.checked)}
              className="mt-0.5 rounded border-rose-400 text-rose-600"
            />
            <span className="text-[11px] font-bold text-slate-800 dark:text-white">
              Admin Override: Confirm assigning {selectedEvaluated.operator.fullName} despite schedule
              conflict / unavailability.
            </span>
          </label>

          {overrideConfirmed && (
            <input
              type="text"
              value={overrideNote}
              onChange={e => onOverrideNoteChange(e.target.value)}
              placeholder="Optional override note (e.g. Operator agreed to manage evening shift)"
              className="w-full px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
          )}
        </div>
      )}
    </div>
  );
}

interface UniversalOperatorAssignmentModalProps {
  orderType: AssignmentOrderType;
  orderDocId: string;
  orderNumber: string;
  partnerOrCustomerName: string;
  orderWorkTitle: string;
  defaultWorkDate?: string;
  defaultDeadline?: string;
  defaultWorkLocation?: string;
  operators: StaffMember[];
  designations: StaffDesignation[];
  allAssignments: CrewAssignment[];
  editingAssignment?: CrewAssignment | null;
  workRequirements?: TransferWorkRequirement[];
  events?: TransferOrderEvent[];
  preselectedRequirement?: TransferWorkRequirement | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function UniversalOperatorAssignmentModal({
  orderType,
  orderDocId,
  orderNumber,
  partnerOrCustomerName,
  orderWorkTitle,
  defaultWorkDate = '',
  defaultDeadline = '',
  defaultWorkLocation = '',
  operators,
  designations,
  allAssignments,
  editingAssignment,
  workRequirements = [],
  events = [],
  preselectedRequirement = null,
  onClose,
  onSaved
}: UniversalOperatorAssignmentModalProps) {
  const activeDesignations = useMemo(() => {
    const set = new Set<string>(designations.filter(d => d.isActive).map(d => d.name));
    operators.forEach(op => getOperatorDesignations(op).forEach(d => set.add(d)));
    return Array.from(set);
  }, [designations, operators]);

  const initialReq = useMemo(() => {
    if (editingAssignment?.workRequirementId) {
      return workRequirements.find(r => r.id === editingAssignment.workRequirementId) || null;
    }
    return preselectedRequirement || null;
  }, [editingAssignment, workRequirements, preselectedRequirement]);

  const initialReqEvent = useMemo(() => {
    if (!initialReq?.eventId) return null;
    return events.find(ev => ev.id === initialReq.eventId) || null;
  }, [initialReq, events]);

  const [workRequirementId, setWorkRequirementId] = useState(
    editingAssignment?.workRequirementId || preselectedRequirement?.id || ''
  );
  const [staffId, setStaffId] = useState(editingAssignment?.staffId || '');
  const [designation, setDesignation] = useState(
    editingAssignment?.designation ||
      initialReq?.crewRequirements?.[0]?.designation ||
      activeDesignations[0] ||
      'Photographer'
  );
  const [workType, setWorkType] = useState(
    editingAssignment?.workType ||
      initialReq?.workCategory ||
      (orderType === 'booking' ? 'Event Coverage' : 'Photography')
  );
  const [specificTask, setSpecificTask] = useState(
    editingAssignment?.specificTask ||
      initialReq?.serviceName ||
      orderWorkTitle ||
      'Main Work Coverage'
  );
  const [workDate, setWorkDate] = useState(
    editingAssignment?.workDate || initialReq?.eventDate || initialReqEvent?.eventDate || defaultWorkDate
  );
  const [deadline, setDeadline] = useState(
    editingAssignment?.deadline || initialReq?.deliveryDeadline || defaultDeadline
  );
  const [shift, setShift] = useState(editingAssignment?.shift || '');
  const [reportingTime, setReportingTime] = useState(
    editingAssignment?.reportingTime || initialReq?.reportingTime || initialReqEvent?.reportingTime || ''
  );
  const [startTime, setStartTime] = useState(
    editingAssignment?.startTime || initialReq?.startTime || ''
  );
  const [endTime, setEndTime] = useState(
    editingAssignment?.endTime || initialReq?.endTime || initialReqEvent?.endTime || ''
  );
  const [workLocation, setWorkLocation] = useState(
    editingAssignment?.workLocation ||
      [initialReq?.venue || initialReqEvent?.venue, initialReq?.location || initialReqEvent?.location]
        .filter(Boolean)
        .join(', ') ||
      defaultWorkLocation
  );
  const [specialInstructions, setSpecialInstructions] = useState(
    editingAssignment?.specialInstructions || initialReq?.specialInstructions || ''
  );
  const [status, setStatus] = useState<CrewAssignmentStatus>(editingAssignment?.status || 'Assigned');

  const [overrideConfirmed, setOverrideConfirmed] = useState(false);
  const [overrideNote, setOverrideNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedOperator = useMemo(
    () => operators.find(o => o.id === staffId) || null,
    [operators, staffId]
  );

  const slotEval = useMemo(() => {
    if (!selectedOperator) return null;
    return categorizeOperatorsForSlot([selectedOperator], allAssignments, {
      orderDocId,
      workRequirementId: workRequirementId || undefined,
      workDate: workDate || undefined,
      deadline: deadline || undefined,
      shift: shift || undefined,
      reportingTime: reportingTime || undefined,
      startTime: startTime || undefined,
      endTime: endTime || undefined,
      requiredDesignation: designation,
      excludeAssignmentId: editingAssignment?.id
    }).allEvaluated[0] || null;
  }, [
    selectedOperator,
    allAssignments,
    orderDocId,
    workRequirementId,
    workDate,
    deadline,
    shift,
    reportingTime,
    startTime,
    endTime,
    designation,
    editingAssignment
  ]);

  const handleRequirementChange = (nextReqId: string) => {
    setWorkRequirementId(nextReqId);
    const req = workRequirements.find(r => r.id === nextReqId);
    if (!req) return;
    const ev = req.eventId ? events.find(x => x.id === req.eventId) : undefined;
    setWorkType(req.workCategory || workType);
    setSpecificTask(req.serviceName || specificTask);
    if (req.crewRequirements?.[0]?.designation) {
      setDesignation(req.crewRequirements[0].designation);
    }
    if (req.eventDate || ev?.eventDate) setWorkDate(req.eventDate || ev?.eventDate || '');
    if (req.reportingTime || ev?.reportingTime) {
      setReportingTime(req.reportingTime || ev?.reportingTime || '');
    }
    if (req.startTime) setStartTime(req.startTime);
    if (req.endTime || ev?.endTime) setEndTime(req.endTime || ev?.endTime || '');
    if (req.deliveryDeadline) setDeadline(req.deliveryDeadline);
    const loc = [req.venue || ev?.venue, req.location || ev?.location].filter(Boolean).join(', ');
    if (loc) setWorkLocation(loc);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedOperator) {
      setError('Please select an operator.');
      return;
    }
    if (!designation.trim() || !specificTask.trim()) {
      setError('Designation and Work / Responsibility are required.');
      return;
    }
    const requiresOverride =
      slotEval && (slotEval.category === 'busy' || slotEval.category === 'unavailable');
    if (requiresOverride && !overrideConfirmed) {
      setError(
        'Please tick the Admin Override confirmation box to assign an operator with a conflict or unavailability.'
      );
      return;
    }

    setBusy(true);
    try {
      const matchedReq = workRequirements.find(r => r.id === workRequirementId);
      if (editingAssignment) {
        await updateCrewAssignment(editingAssignment.id, {
          staff: selectedOperator,
          workRequirementId: matchedReq ? matchedReq.id : null,
          eventId: matchedReq?.eventId || null,
          eventName: matchedReq?.eventName || null,
          designation,
          workType,
          specificTask,
          workDate,
          shift,
          reportingTime,
          startTime,
          endTime,
          workLocation,
          deadline,
          specialInstructions,
          status,
          conflictOverridden: requiresOverride ? true : undefined,
          conflictOverrideNote: requiresOverride ? overrideNote : undefined
        });
      } else {
        await addCrewAssignment({
          orderType,
          orderDocId,
          orderNumber,
          customerName: partnerOrCustomerName,
          transferOrderDocId: orderType === 'transfer' ? orderDocId : undefined,
          transferOrderId: orderType === 'transfer' ? orderNumber : undefined,
          workRequirementId: matchedReq?.id,
          eventId: matchedReq?.eventId,
          eventName: matchedReq?.eventName,
          studioName: partnerOrCustomerName,
          orderWorkTitle,
          staff: selectedOperator,
          designation,
          workType,
          specificTask,
          assignedDate: new Date().toISOString().split('T')[0],
          workDate,
          shift,
          reportingTime,
          startTime,
          endTime,
          workLocation,
          deadline,
          specialInstructions,
          status,
          conflictOverridden: requiresOverride ? true : undefined,
          conflictOverrideNote: requiresOverride ? overrideNote : undefined
        });
      }
      await onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save operator assignment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-4 shadow-2xl text-xs"
      >
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-sky-500 shrink-0" />
              <span>
                {editingAssignment
                  ? `Edit Assignment • ${editingAssignment.assignmentCode}`
                  : `Assign Operator • ${orderNumber}`}
              </span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              {partnerOrCustomerName} • {orderWorkTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {orderType === 'transfer' && workRequirements.length > 0 && (
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Work Requirement / Event (Optional)
            </label>
            <select
              value={workRequirementId}
              onChange={e => handleRequirementChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              <option value="">General Order Assignment</option>
              {workRequirements.map(r => (
                <option key={r.id} value={r.id}>
                  {r.requirementCode} • {r.serviceName} {r.eventDate ? `(${r.eventDate})` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Assigned Designation *
            </label>
            <select
              required
              value={designation}
              onChange={e => setDesignation(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              {activeDesignations.map(d => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
              {designation && !activeDesignations.includes(designation) && (
                <option value={designation}>{designation}</option>
              )}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Work Category / Type *
            </label>
            <select
              value={workType}
              onChange={e => setWorkType(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              {Array.from(new Set([...CREW_WORK_TYPES, workType].filter(Boolean))).map(wt => (
                <option key={wt} value={wt}>
                  {wt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Specific Work / Task *
            </label>
            <input
              type="text"
              required
              value={specificTask}
              onChange={e => setSpecificTask(e.target.value)}
              placeholder="e.g. Haldi & Sangeet Candid Shoot"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
            />
          </div>
        </div>

        {/* Date, Reporting & Schedule Times */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Work Date
            </label>
            <input
              type="date"
              value={workDate}
              onChange={e => setWorkDate(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Reporting Time
            </label>
            <input
              type="text"
              value={reportingTime}
              onChange={e => setReportingTime(e.target.value)}
              placeholder="e.g. 09:00 AM"
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Start Time
            </label>
            <input
              type="time"
              value={startTime}
              onChange={e => setStartTime(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              End Time
            </label>
            <input
              type="time"
              value={endTime}
              onChange={e => setEndTime(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Shift (Opt)
            </label>
            <select
              value={shift}
              onChange={e => setShift(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="">Any / Flexible</option>
              <option value="Morning">Morning</option>
              <option value="Afternoon">Afternoon</option>
              <option value="Evening">Evening</option>
              <option value="Full Day">Full Day</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Work Location / Venue (Optional)
            </label>
            <input
              type="text"
              value={workLocation}
              onChange={e => setWorkLocation(e.target.value)}
              placeholder="e.g. Royal Palace Lawn, Khaga"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Assignment Status
            </label>
            <select
              value={status}
              onChange={e => setStatus(e.target.value as CrewAssignmentStatus)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              {CREW_ASSIGNMENT_STATUSES.map(st => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Smart Operator Picker */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="font-black uppercase tracking-wider text-[11px] text-slate-700 dark:text-slate-200">
              Select Operator (Smart Availability Check) *
            </label>
            {selectedOperator && (
              <span className="text-[11px] font-extrabold text-sky-600 dark:text-sky-400">
                Selected: {selectedOperator.fullName}
              </span>
            )}
          </div>
          <SmartOperatorPicker
            operators={operators}
            allAssignments={allAssignments}
            selectedStaffId={staffId}
            onSelectStaff={op => setStaffId(op.id)}
            slot={{
              orderDocId,
              workRequirementId: workRequirementId || undefined,
              workDate: workDate || undefined,
              deadline: deadline || undefined,
              shift: shift || undefined,
              reportingTime: reportingTime || undefined,
              startTime: startTime || undefined,
              endTime: endTime || undefined,
              requiredDesignation: designation,
              excludeAssignmentId: editingAssignment?.id
            }}
            overrideConfirmed={overrideConfirmed}
            onOverrideConfirmedChange={setOverrideConfirmed}
            overrideNote={overrideNote}
            onOverrideNoteChange={setOverrideNote}
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
            Instructions for Operator (Optional)
          </label>
          <input
            type="text"
            value={specialInstructions}
            onChange={e => setSpecialInstructions(e.target.value)}
            placeholder="e.g. Carry 85mm lens & backup batteries"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !selectedOperator}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
          >
            {busy
              ? 'Saving...'
              : editingAssignment
              ? 'Update Assignment'
              : 'Confirm & Assign Operator'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface ReplaceOperatorModalProps {
  assignment: CrewAssignment;
  operators: StaffMember[];
  allAssignments: CrewAssignment[];
  adminEmail: string;
  onClose: () => void;
  onReplaced: (msg: string) => Promise<void> | void;
}

export function ReplaceOperatorModal({
  assignment,
  operators,
  allAssignments,
  adminEmail,
  onClose,
  onReplaced
}: ReplaceOperatorModalProps) {
  const [newOperatorId, setNewOperatorId] = useState('');
  const [reason, setReason] = useState('');
  const [overrideConfirmed, setOverrideConfirmed] = useState(false);
  const [overrideNote, setOverrideNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedReplacement = useMemo(
    () => operators.find(op => op.id === newOperatorId) || null,
    [operators, newOperatorId]
  );

  const replacementEval = useMemo(() => {
    if (!selectedReplacement) return null;
    return categorizeOperatorsForSlot([selectedReplacement], allAssignments, {
      orderDocId: getAssignmentOrderDocId(assignment),
      workRequirementId: assignment.workRequirementId,
      workDate: assignment.workDate,
      deadline: assignment.deadline,
      shift: assignment.shift,
      reportingTime: assignment.reportingTime,
      startTime: assignment.startTime,
      endTime: assignment.endTime,
      requiredDesignation: assignment.designation,
      excludeAssignmentId: assignment.id
    }).allEvaluated[0] || null;
  }, [selectedReplacement, allAssignments, assignment]);

  const handleConfirmReplacement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedReplacement) {
      setError('Please select a replacement operator.');
      return;
    }
    if (!reason.trim()) {
      setError('Please enter the reason for replacing this operator.');
      return;
    }
    const needsOverride =
      replacementEval &&
      (replacementEval.category === 'busy' || replacementEval.category === 'unavailable');
    if (needsOverride && !overrideConfirmed) {
      setError(
        'Please confirm Admin Override before replacing with a busy or unavailable operator.'
      );
      return;
    }

    setBusy(true);
    try {
      await replaceOperatorAssignment({
        assignmentId: assignment.id,
        newOperator: selectedReplacement,
        reason: reason.trim(),
        replacedBy: adminEmail || 'Admin',
        newStatus: 'Assigned',
        conflictOverridden: needsOverride ? true : undefined,
        conflictOverrideNote: needsOverride ? overrideNote : undefined
      });
      await onReplaced(
        `Replaced ${assignment.staffName} with ${selectedReplacement.fullName}. Full assignment history preserved.`
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to replace operator.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <form
        onSubmit={handleConfirmReplacement}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-4 shadow-2xl text-xs"
      >
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <RefreshCw className="h-5 w-5 text-amber-500 shrink-0" />
              <span>Emergency Operator Replacement</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {assignment.assignmentCode} • Order {getAssignmentOrderNumber(assignment)} (
              {assignment.designation})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Current Operator Summary */}
        <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/50 space-y-1">
          <p className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
            Currently Assigned Operator (History Will Be Preserved)
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-black text-slate-900 dark:text-white">
              {assignment.staffName}{' '}
              <span className="text-xs font-semibold text-slate-500">({assignment.designation})</span>
            </p>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getAssignmentStatusClass(
                assignment.status
              )}`}
            >
              {assignment.status}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            Task: {assignment.specificTask}
            {assignment.workDate && ` • ${assignment.workDate}`}
            {(assignment.reportingTime || assignment.startTime) &&
              ` • ${[assignment.reportingTime, assignment.startTime, assignment.endTime]
                .filter(Boolean)
                .join(' ')}`}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Smart Replacement Picker */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="font-black uppercase tracking-wider text-[11px] text-slate-700 dark:text-slate-200">
              Select Replacement Operator *
            </label>
            {selectedReplacement && (
              <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                New Operator: {selectedReplacement.fullName}
              </span>
            )}
          </div>

          <SmartOperatorPicker
            operators={operators}
            allAssignments={allAssignments}
            selectedStaffId={newOperatorId}
            onSelectStaff={op => setNewOperatorId(op.id)}
            excludeStaffId={assignment.staffId}
            slot={{
              orderDocId: getAssignmentOrderDocId(assignment),
              workRequirementId: assignment.workRequirementId,
              workDate: assignment.workDate,
              deadline: assignment.deadline,
              shift: assignment.shift,
              reportingTime: assignment.reportingTime,
              startTime: assignment.startTime,
              endTime: assignment.endTime,
              requiredDesignation: assignment.designation,
              excludeAssignmentId: assignment.id
            }}
            overrideConfirmed={overrideConfirmed}
            onOverrideConfirmedChange={setOverrideConfirmed}
            overrideNote={overrideNote}
            onOverrideNoteChange={setOverrideNote}
          />
        </div>

        {/* Replacement Reason */}
        <div className="space-y-2">
          <label className="block font-bold text-slate-700 dark:text-slate-300">
            Reason for Replacement *
          </label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REPLACEMENT_REASONS.map(r => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  reason === r
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <textarea
            required
            rows={2}
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="Describe why the operator is being replaced..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !selectedReplacement}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white font-extrabold cursor-pointer"
          >
            {busy ? 'Replacing...' : 'Confirm Operator Replacement'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface OrderOperatorAssignmentsModalProps {
  orderType: AssignmentOrderType;
  orderDocId: string;
  orderNumber: string;
  partnerOrCustomerName: string;
  orderWorkTitle: string;
  defaultWorkDate?: string;
  defaultDeadline?: string;
  operators: StaffMember[];
  designations: StaffDesignation[];
  allAssignments: CrewAssignment[];
  replacementLogs: OperatorReplacementLog[];
  adminEmail: string;
  onClose: () => void;
  onRefresh: () => Promise<void> | void;
}

export function OrderOperatorAssignmentsModal({
  orderType,
  orderDocId,
  orderNumber,
  partnerOrCustomerName,
  orderWorkTitle,
  defaultWorkDate,
  defaultDeadline,
  operators,
  designations,
  allAssignments,
  replacementLogs,
  adminEmail,
  onClose,
  onRefresh
}: OrderOperatorAssignmentsModalProps) {
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<CrewAssignment | null>(null);
  const [replacingAssignment, setReplacingAssignment] = useState<CrewAssignment | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const orderAssignments = useMemo(
    () => allAssignments.filter(a => getAssignmentOrderDocId(a) === orderDocId),
    [allAssignments, orderDocId]
  );

  const orderReplacementLogs = useMemo(
    () =>
      replacementLogs
        .filter(l => l.orderDocId === orderDocId)
        .sort((a, b) => b.replacedAt.localeCompare(a.replacedAt)),
    [replacementLogs, orderDocId]
  );

  const handleStatusChange = async (a: CrewAssignment, nextSt: CrewAssignmentStatus) => {
    setBusyId(a.id);
    setErrorMsg(null);
    try {
      await updateCrewAssignmentStatus({ assignmentId: a.id, status: nextSt });
      await onRefresh();
      setBannerMsg(`${a.staffName}'s status set to "${nextSt}".`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (a: CrewAssignment) => {
    if (!window.confirm(`Remove ${a.staffName} from ${orderNumber}?`)) return;
    setBusyId(a.id);
    setErrorMsg(null);
    try {
      await deleteCrewAssignment(a.id);
      await onRefresh();
      setBannerMsg(`Removed ${a.staffName} from ${orderNumber}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to remove assignment.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-5 shadow-2xl text-xs">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="h-5 w-5 text-sky-500 shrink-0" />
              <span>Operators Assigned • {orderNumber}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {partnerOrCustomerName} • {orderWorkTitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingAssignment(null);
                setShowAssignModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Assign Operator</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {bannerMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {bannerMsg}
            </span>
            <button type="button" onClick={() => setBannerMsg(null)} className="cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold">
            {errorMsg}
          </div>
        )}

        {orderAssignments.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/40 text-center space-y-2.5">
            <Users className="h-9 w-9 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="font-bold text-slate-600 dark:text-slate-300">
              No operators assigned to this booking yet.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingAssignment(null);
                setShowAssignModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Assign First Operator</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {orderAssignments.map(ca => {
              const conflictInfo = findCrewScheduleConflicts(allAssignments, {
                staffId: ca.staffId,
                orderDocId,
                workDate: ca.workDate,
                deadline: ca.deadline,
                shift: ca.shift,
                reportingTime: ca.reportingTime,
                startTime: ca.startTime,
                endTime: ca.endTime,
                excludeAssignmentId: ca.id
              });

              return (
                <div
                  key={ca.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                          {ca.assignmentCode}
                        </span>
                        <span className="text-sm font-black text-slate-900 dark:text-white">
                          {ca.staffName}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/50">
                          {ca.designation}
                        </span>
                        {ca.replacedAt && ca.previousOperatorName && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Replaced {ca.previousOperatorName}
                          </span>
                        )}
                        {conflictInfo.differentOrderConflicts.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                            <AlertTriangle className="h-3 w-3" />
                            Conflict ({getAssignmentOrderNumber(conflictInfo.differentOrderConflicts[0])})
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-slate-700 dark:text-slate-200">
                        {ca.specificTask}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {ca.workDate && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" /> {ca.workDate}
                          </span>
                        )}
                        {(ca.reportingTime || ca.startTime || ca.endTime) && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {[ca.reportingTime, ca.startTime, ca.endTime].filter(Boolean).join(' • ')}
                          </span>
                        )}
                        {ca.workLocation && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {ca.workLocation}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        disabled={busyId === ca.id}
                        value={ca.status}
                        onChange={e =>
                          handleStatusChange(ca, e.target.value as CrewAssignmentStatus)
                        }
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer ${getAssignmentStatusClass(
                          ca.status
                        )}`}
                      >
                        {CREW_ASSIGNMENT_STATUSES.map(st => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>

                      {ca.status !== 'Cancelled' && ca.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => setReplacingAssignment(ca)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50 text-[11px] font-extrabold cursor-pointer"
                          title="Replace Operator"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Replace</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setEditingAssignment(ca);
                          setShowAssignModal(true);
                        }}
                        className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title="Edit Assignment"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={busyId === ca.id}
                        onClick={() => handleDelete(ca)}
                        className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-rose-500 cursor-pointer"
                        title="Remove Assignment"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Complete Order-Level Assignment & Replacement History */}
        {(orderAssignments.length > 0 || orderReplacementLogs.length > 0) && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <h4 className="font-extrabold uppercase tracking-wider text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-amber-500" />
              <span>Assignment &amp; Replacement History</span>
            </h4>
            <div className="space-y-2">
              {orderAssignments.map(ca => (
                <div
                  key={`hist_${ca.id}`}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 text-[11px] flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-bold text-slate-800 dark:text-white">
                      {ca.assignmentCode} ({ca.designation}):
                    </span>{' '}
                    Initial:{' '}
                    <strong>{ca.initialOperatorName || ca.staffName}</strong> ({ca.assignedDate}) →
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
                  className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40 text-[11px] space-y-0.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>{log.previousOperatorName}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-amber-600" />
                      <span className="text-emerald-700 dark:text-emerald-400">
                        {log.newOperatorName}
                      </span>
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
                    Reason: <strong>{log.replacementReason}</strong> • Previous status:{' '}
                    {log.previousStatus} • Replaced by: {log.replacedBy}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {showAssignModal && (
        <UniversalOperatorAssignmentModal
          orderType={orderType}
          orderDocId={orderDocId}
          orderNumber={orderNumber}
          partnerOrCustomerName={partnerOrCustomerName}
          orderWorkTitle={orderWorkTitle}
          defaultWorkDate={defaultWorkDate}
          defaultDeadline={defaultDeadline}
          operators={operators}
          designations={designations}
          allAssignments={allAssignments}
          editingAssignment={editingAssignment}
          onClose={() => {
            setShowAssignModal(false);
            setEditingAssignment(null);
          }}
          onSaved={async () => {
            await onRefresh();
            setBannerMsg(
              editingAssignment
                ? 'Operator assignment updated.'
                : 'Operator assigned successfully.'
            );
          }}
        />
      )}

      {replacingAssignment && (
        <ReplaceOperatorModal
          assignment={replacingAssignment}
          operators={operators}
          allAssignments={allAssignments}
          adminEmail={adminEmail}
          onClose={() => setReplacingAssignment(null)}
          onReplaced={async msg => {
            await onRefresh();
            setBannerMsg(msg);
          }}
        />
      )}
    </div>
  );
}
