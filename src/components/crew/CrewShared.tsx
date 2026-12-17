import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  X,
  IndianRupee,
  Calendar,
  Clock,
  MapPin,
  UserCheck,
  Info
} from 'lucide-react';
import {
  CrewAssignment,
  CrewAssignmentStatus,
  CrewChargeType,
  DesignationCategory,
  StaffDesignation,
  StaffMember,
  StaffPaymentChargeType,
  StaffPaymentMode,
  TransferOrder,
  TransferOrderEvent,
  TransferWorkRequirement
} from '../../types';
import {
  addCrewAssignment,
  findCrewScheduleConflicts,
  getAssignmentOrderNumber,
  recordStaffPayment,
  updateCrewAssignment
} from '../../dbService';

export const CREW_WORK_TYPES = [
  'Photography',
  'Videography',
  'Drone Coverage',
  'Lighting Setup',
  'Album Designing',
  'Video Editing',
  'Album Printing',
  'Photo Editing',
  'Equipment & Setup',
  'Event Coordination',
  'Other'
] as const;

export const CREW_ASSIGNMENT_STATUSES: CrewAssignmentStatus[] = [
  'Assigned',
  'Accepted',
  'In Progress',
  'Completed',
  'Revision Required',
  'Cancelled'
];

export const CREW_CHARGE_TYPES: CrewChargeType[] = [
  'Per Event',
  'Per Day',
  'Per Work',
  'Custom Amount'
];

export const STAFF_PAYMENT_CHARGE_TYPES: StaffPaymentChargeType[] = [
  'Per Event',
  'Per Day',
  'Per Work',
  'Custom Amount',
  'Fixed Salary'
];

export const STAFF_PAYMENT_MODES: StaffPaymentMode[] = ['Cash', 'UPI', 'Bank Transfer', 'Other'];

export function getAssignmentStatusClass(status: CrewAssignmentStatus): string {
  switch (status) {
    case 'Assigned':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:border-sky-800/60';
    case 'Accepted':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-300 dark:border-indigo-800/60';
    case 'In Progress':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800/60';
    case 'Completed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800/60';
    case 'Revision Required':
      return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800/60';
    case 'Cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800/60';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300';
  }
}

export function getCategoryColorClass(cat: DesignationCategory): string {
  switch (cat) {
    case 'Photography Team':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50';
    case 'Videography Team':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/50';
    case 'Technical Crew':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/50';
    case 'Editing & Designing Team':
      return 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/50';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export function compressStaffPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 260;
        let w = img.width;
        let h = img.height;
        if (w > h && w > maxDim) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else if (h >= w && h > maxDim) {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

interface CrewAssignmentModalProps {
  order: TransferOrder;
  staffMembers: StaffMember[];
  designations: StaffDesignation[];
  allAssignments: CrewAssignment[];
  editingAssignment?: CrewAssignment | null;
  workRequirements?: TransferWorkRequirement[];
  events?: TransferOrderEvent[];
  preselectedRequirement?: TransferWorkRequirement | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function CrewAssignmentModal({
  order,
  staffMembers,
  designations,
  allAssignments,
  editingAssignment,
  workRequirements = [],
  events = [],
  preselectedRequirement = null,
  onClose,
  onSaved
}: CrewAssignmentModalProps) {
  const activeStaff = useMemo(
    () =>
      staffMembers.filter(
        s => s.status === 'Active' || (editingAssignment && s.id === editingAssignment.staffId)
      ),
    [staffMembers, editingAssignment]
  );

  const activeDesignations = useMemo(
    () => designations.filter(d => d.isActive),
    [designations]
  );

  const initialRequirement = useMemo(() => {
    if (editingAssignment?.workRequirementId) {
      return workRequirements.find(r => r.id === editingAssignment.workRequirementId) || null;
    }
    return preselectedRequirement || null;
  }, [editingAssignment, workRequirements, preselectedRequirement]);

  const initialReqEvent = useMemo(() => {
    if (!initialRequirement?.eventId) return null;
    return events.find(ev => ev.id === initialRequirement.eventId) || null;
  }, [initialRequirement, events]);

  const [workRequirementId, setWorkRequirementId] = useState<string>(
    editingAssignment?.workRequirementId || preselectedRequirement?.id || ''
  );
  const [staffId, setStaffId] = useState(editingAssignment?.staffId || '');
  const [designation, setDesignation] = useState(
    editingAssignment?.designation ||
      initialRequirement?.crewRequirements?.[0]?.designation ||
      ''
  );
  const [workType, setWorkType] = useState(
    editingAssignment?.workType || initialRequirement?.workCategory || 'Photography'
  );
  const [customWorkType, setCustomWorkType] = useState('');
  const [specificTask, setSpecificTask] = useState(
    editingAssignment?.specificTask ||
      (initialRequirement
        ? `${initialRequirement.serviceName}${initialRequirement.eventName ? ` — ${initialRequirement.eventName}` : ''}`
        : '')
  );
  const [assignedDate, setAssignedDate] = useState(
    editingAssignment?.assignedDate || new Date().toISOString().split('T')[0]
  );
  const [workDate, setWorkDate] = useState(
    editingAssignment?.workDate ||
      initialRequirement?.eventDate ||
      initialReqEvent?.eventDate ||
      order.orderDate ||
      ''
  );
  const [shift, setShift] = useState(editingAssignment?.shift || '');
  const [reportingTime, setReportingTime] = useState(
    editingAssignment?.reportingTime ||
      initialRequirement?.reportingTime ||
      initialReqEvent?.reportingTime ||
      ''
  );
  const [startTime, setStartTime] = useState(
    editingAssignment?.startTime || initialRequirement?.startTime || ''
  );
  const [endTime, setEndTime] = useState(
    editingAssignment?.endTime ||
      initialRequirement?.endTime ||
      initialReqEvent?.endTime ||
      ''
  );
  const [workLocation, setWorkLocation] = useState(
    editingAssignment?.workLocation ||
      [
        initialRequirement?.venue || initialReqEvent?.venue,
        initialRequirement?.location || initialReqEvent?.location
      ]
        .filter(Boolean)
        .join(', ')
  );
  const [deadline, setDeadline] = useState(
    editingAssignment?.deadline ||
      initialRequirement?.deliveryDeadline ||
      order.deliveryDate ||
      ''
  );
  const [specialInstructions, setSpecialInstructions] = useState(
    editingAssignment?.specialInstructions ||
      initialRequirement?.specialInstructions ||
      ''
  );
  const [status, setStatus] = useState<CrewAssignmentStatus>(
    editingAssignment?.status || 'Assigned'
  );
  const [chargeType, setChargeType] = useState<CrewChargeType>(
    editingAssignment?.chargeType || 'Per Event'
  );
  const [agreedChargeInput, setAgreedChargeInput] = useState<string>(
    editingAssignment?.agreedCharge !== undefined ? String(editingAssignment.agreedCharge) : ''
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedRequirement = useMemo(
    () => workRequirements.find(r => r.id === workRequirementId) || null,
    [workRequirements, workRequirementId]
  );

  const selectedStaff = useMemo(
    () => staffMembers.find(s => s.id === staffId) || null,
    [staffMembers, staffId]
  );

  const staffSkillSuggestions = useMemo(() => {
    if (!selectedStaff) return [];
    return Array.from(
      new Set([selectedStaff.primaryDesignation, ...(selectedStaff.additionalSkills || [])].filter(Boolean))
    );
  }, [selectedStaff]);

  const conflictReport = useMemo(
    () =>
      findCrewScheduleConflicts(allAssignments, {
        staffId,
        transferOrderDocId: order.id,
        workRequirementId: workRequirementId || undefined,
        workDate,
        deadline,
        shift,
        startTime,
        endTime,
        excludeAssignmentId: editingAssignment?.id
      }),
    [
      allAssignments,
      staffId,
      order.id,
      workRequirementId,
      workDate,
      deadline,
      shift,
      startTime,
      endTime,
      editingAssignment?.id
    ]
  );

  const handleRequirementChange = (nextReqId: string) => {
    setWorkRequirementId(nextReqId);
    const req = workRequirements.find(r => r.id === nextReqId);
    if (!req) return;
    const ev = req.eventId ? events.find(e => e.id === req.eventId) : undefined;
    if (req.workCategory) setWorkType(req.workCategory);
    setSpecificTask(`${req.serviceName}${req.eventName ? ` — ${req.eventName}` : ''}`);
    if (req.eventDate || ev?.eventDate) setWorkDate(req.eventDate || ev?.eventDate || '');
    if (req.reportingTime || ev?.reportingTime) setReportingTime(req.reportingTime || ev?.reportingTime || '');
    if (req.startTime) setStartTime(req.startTime);
    if (req.endTime || ev?.endTime) setEndTime(req.endTime || ev?.endTime || '');
    const loc = [req.venue || ev?.venue, req.location || ev?.location].filter(Boolean).join(', ');
    if (loc) setWorkLocation(loc);
    if (req.deliveryDeadline) setDeadline(req.deliveryDeadline);
    if (req.specialInstructions && !specialInstructions) {
      setSpecialInstructions(req.specialInstructions);
    }
    if (!designation && req.crewRequirements?.[0]?.designation) {
      setDesignation(req.crewRequirements[0].designation);
    }
  };

  const handleStaffChange = (nextStaffId: string) => {
    setStaffId(nextStaffId);
    const matched = staffMembers.find(s => s.id === nextStaffId);
    if (matched) {
      if (!editingAssignment || !designation) {
        setDesignation(matched.primaryDesignation);
      }
      if (!editingAssignment && matched.paymentRate && matched.paymentRate > 0) {
        setAgreedChargeInput(String(matched.paymentRate));
        if (
          matched.paymentType === 'Per Event' ||
          matched.paymentType === 'Per Day' ||
          matched.paymentType === 'Per Work'
        ) {
          setChargeType(matched.paymentType);
        }
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedStaff) {
      setError('Please select a Staff Member.');
      return;
    }
    if (!designation.trim()) {
      setError('Please select or enter a Designation / Responsibility.');
      return;
    }
    if (!specificTask.trim()) {
      setError('Please enter the Specific Task for this crew member.');
      return;
    }

    const resolvedWorkType =
      workType === 'Other' && customWorkType.trim() ? customWorkType.trim() : workType;
    const parsedCharge =
      agreedChargeInput.trim() === '' ? undefined : Math.max(0, Number(agreedChargeInput) || 0);

    const linkedEventId = selectedRequirement?.eventId || editingAssignment?.eventId || null;
    const linkedEventName = selectedRequirement?.eventName || editingAssignment?.eventName || null;

    setSaving(true);
    try {
      if (editingAssignment) {
        await updateCrewAssignment(editingAssignment.id, {
          staff: selectedStaff,
          workRequirementId: workRequirementId || null,
          eventId: linkedEventId,
          eventName: linkedEventName,
          designation,
          workType: resolvedWorkType,
          specificTask,
          assignedDate,
          workDate,
          shift,
          reportingTime,
          startTime,
          endTime,
          workLocation,
          deadline,
          specialInstructions,
          status,
          chargeType,
          agreedCharge: parsedCharge === undefined ? null : parsedCharge
        });
      } else {
        await addCrewAssignment({
          transferOrderDocId: order.id,
          transferOrderId: order.transferOrderId,
          workRequirementId: workRequirementId || undefined,
          eventId: linkedEventId || undefined,
          eventName: linkedEventName || undefined,
          studioName: order.studioName,
          orderWorkTitle: order.workTitle,
          staff: selectedStaff,
          designation,
          workType: resolvedWorkType,
          specificTask,
          assignedDate,
          workDate,
          shift,
          reportingTime,
          startTime,
          endTime,
          workLocation,
          deadline,
          specialInstructions,
          status,
          chargeType,
          agreedCharge: parsedCharge
        });
      }
      await onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save crew assignment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-5 shadow-2xl my-auto"
      >
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-amber-500 shrink-0" />
              <span className="truncate">
                {editingAssignment
                  ? `Edit / Reassign Crew • ${editingAssignment.assignmentCode}`
                  : `Assign Crew Member • ${order.transferOrderId}`}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {order.studioName} — {order.workTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
            {error}
          </div>
        )}

        {/* Conflict & Multi-Responsibility Warnings */}
        {conflictReport.differentOrderConflicts.length > 0 && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 text-xs space-y-1">
            <div className="flex items-center gap-2 font-extrabold">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                Schedule Overlap Warning: {selectedStaff?.fullName} already has scheduled work on{' '}
                {workDate || deadline}!
              </span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
              {conflictReport.differentOrderConflicts.map(c => (
                <li key={c.id}>
                  <span className="font-bold">{getAssignmentOrderNumber(c)}</span> ({c.customerName || c.studioName}) —{' '}
                  {c.designation}: {c.specificTask}
                  {c.shift ? ` [${c.shift}]` : ''}
                  {c.reportingTime ? ` @ ${c.reportingTime}` : ''}
                </li>
              ))}
            </ul>
            <p className="text-[11px] italic">
              You can still save if assigning intentionally across shifts or overlapping responsibilities.
            </p>
          </div>
        )}

        {conflictReport.sameOrderOtherRoles.length > 0 && (
          <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 text-indigo-800 dark:text-indigo-200 text-xs flex items-start gap-2">
            <Info className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {selectedStaff?.fullName} already has {conflictReport.sameOrderOtherRoles.length}{' '}
                other role(s) on this order:
              </p>
              <p className="text-[11px] mt-0.5">
                {conflictReport.sameOrderOtherRoles
                  .map(r => `${r.designation} (${r.specificTask})`)
                  .join(' • ')}
              </p>
            </div>
          </div>
        )}

        {workRequirements.length > 0 && (
          <div className="text-xs">
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Link to Work Requirement (Recommended)
            </label>
            <select
              value={workRequirementId}
              onChange={e => handleRequirementChange(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              <option value="">-- General / Order-Level Crew Assignment --</option>
              {workRequirements.map(req => (
                <option key={req.id} value={req.id}>
                  {req.requirementCode} • {req.serviceName}
                  {req.eventName ? ` [${req.eventName}]` : ''}
                  {req.eventDate ? ` (${req.eventDate})` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Select Staff Member *
            </label>
            <select
              required
              value={staffId}
              onChange={e => handleStaffChange(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              <option value="">-- Choose Crew Member --</option>
              {activeStaff.map(st => (
                <option key={st.id} value={st.id}>
                  {st.fullName} — {st.primaryDesignation} ({st.staffCode})
                </option>
              ))}
            </select>
            {staffSkillSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {staffSkillSuggestions.map(sk => (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => setDesignation(sk)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                      designation === sk
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {sk}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Designation / Responsibility *
            </label>
            <select
              required
              value={designation}
              onChange={e => setDesignation(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              <option value="">-- Select Responsibility --</option>
              {activeDesignations.map(d => (
                <option key={d.id} value={d.name}>
                  {d.name} ({d.category})
                </option>
              ))}
              {designation && !activeDesignations.some(d => d.name === designation) && (
                <option value={designation}>{designation}</option>
              )}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Work Stream / Department *
            </label>
            <select
              value={CREW_WORK_TYPES.includes(workType as any) ? workType : 'Other'}
              onChange={e => setWorkType(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              {CREW_WORK_TYPES.map(wt => (
                <option key={wt} value={wt}>
                  {wt}
                </option>
              ))}
              {workType && !CREW_WORK_TYPES.includes(workType as any) && (
                <option value={workType}>{workType}</option>
              )}
            </select>
            {workType === 'Other' && (
              <input
                type="text"
                placeholder="Specify work type..."
                value={customWorkType}
                onChange={e => setCustomWorkType(e.target.value)}
                className="mt-1.5 w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            )}
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Specific Task *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Baraat Candid Coverage / 40-Sheet Album Layout"
              value={specificTask}
              onChange={e => setSpecificTask(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Assigned Date *
            </label>
            <input
              type="date"
              required
              value={assignedDate}
              onChange={e => setAssignedDate(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Work / Event Date (Optional)
            </label>
            <input
              type="date"
              value={workDate}
              onChange={e => setWorkDate(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Shift (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Full Day / Morning / Evening / Night"
              value={shift}
              onChange={e => setShift(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Reporting Time (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. 09:30 AM"
              value={reportingTime}
              onChange={e => setReportingTime(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Start Time (Opt.)
              </label>
              <input
                type="time"
                value={startTime}
                onChange={e => setStartTime(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                End Time (Opt.)
              </label>
              <input
                type="time"
                value={endTime}
                onChange={e => setEndTime(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Work Location (Optional)
            </label>
            <input
              type="text"
              placeholder="Venue / Studio Editing Desk"
              value={workLocation}
              onChange={e => setWorkLocation(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Task Deadline (Optional)
            </label>
            <input
              type="date"
              value={deadline}
              onChange={e => setDeadline(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Assignment Status
            </label>
            <select
              value={status}
              onChange={e => setStatus(e.target.value as CrewAssignmentStatus)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              {CREW_ASSIGNMENT_STATUSES.map(st => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Charge Type (Opt.)
              </label>
              <select
                value={chargeType}
                onChange={e => setChargeType(e.target.value as CrewChargeType)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {CREW_CHARGE_TYPES.map(ct => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Work Charge ₹ (Opt.)
              </label>
              <input
                type="number"
                min={0}
                placeholder="Optional"
                value={agreedChargeInput}
                onChange={e => setAgreedChargeInput(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
              />
            </div>
          </div>
        </div>

        <div className="text-xs">
          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
            Special Instructions
          </label>
          <textarea
            rows={2}
            placeholder="Lens/drone battery notes, dress code, album layout specs, or client brief..."
            value={specialInstructions}
            onChange={e => setSpecialInstructions(e.target.value)}
            className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
          >
            {saving
              ? 'Saving...'
              : editingAssignment
              ? 'Update Crew Assignment'
              : 'Assign Crew Member'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface StaffPaymentModalProps {
  staffMembers: StaffMember[];
  assignments: CrewAssignment[];
  preselectedStaffId?: string;
  preselectedAssignment?: CrewAssignment | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function StaffPaymentModal({
  staffMembers,
  assignments,
  preselectedStaffId,
  preselectedAssignment,
  onClose,
  onSaved
}: StaffPaymentModalProps) {
  const [staffId, setStaffId] = useState(
    preselectedAssignment?.staffId || preselectedStaffId || ''
  );
  const [assignmentId, setAssignmentId] = useState(preselectedAssignment?.id || '');
  const [chargeType, setChargeType] = useState<StaffPaymentChargeType>(
    preselectedAssignment?.chargeType || 'Per Event'
  );
  const [agreedAmount, setAgreedAmount] = useState<string>(() => {
    if (preselectedAssignment?.agreedCharge !== undefined) {
      return String(preselectedAssignment.agreedCharge);
    }
    const matchedStaff = staffMembers.find(
      s => s.id === (preselectedAssignment?.staffId || preselectedStaffId)
    );
    return matchedStaff?.paymentRate ? String(matchedStaff.paymentRate) : '';
  });
  const [paidAmount, setPaidAmount] = useState<string>(() => {
    if (preselectedAssignment?.remainingCharge !== undefined && preselectedAssignment.remainingCharge > 0) {
      return String(preselectedAssignment.remainingCharge);
    }
    return '';
  });
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState<StaffPaymentMode>('UPI');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');
  const [alsoLogExpense, setAlsoLogExpense] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedStaff = useMemo(
    () => staffMembers.find(s => s.id === staffId) || null,
    [staffMembers, staffId]
  );

  const staffAssignments = useMemo(
    () =>
      assignments.filter(
        a => a.staffId === staffId && a.status !== 'Cancelled'
      ),
    [assignments, staffId]
  );

  const selectedAssignment = useMemo(
    () => staffAssignments.find(a => a.id === assignmentId) || null,
    [staffAssignments, assignmentId]
  );

  const previewRemaining = useMemo(() => {
    const agreed = Number(agreedAmount) || 0;
    const prevPaid = selectedAssignment?.paidCharge || 0;
    const payNow = Number(paidAmount) || 0;
    return Math.max(0, Math.round((agreed - (prevPaid + payNow)) * 100) / 100);
  }, [agreedAmount, paidAmount, selectedAssignment]);

  const handleAssignmentSelect = (nextAssignmentId: string) => {
    setAssignmentId(nextAssignmentId);
    const found = staffAssignments.find(a => a.id === nextAssignmentId);
    if (found) {
      if (found.chargeType) setChargeType(found.chargeType);
      if (found.agreedCharge !== undefined) {
        setAgreedAmount(String(found.agreedCharge));
      }
      if (found.remainingCharge !== undefined && found.remainingCharge > 0) {
        setPaidAmount(String(found.remainingCharge));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedStaff) {
      setError('Please select a Staff Member.');
      return;
    }
    const payNum = Number(paidAmount);
    if (!payNum || payNum <= 0) {
      setError('Paid Amount must be greater than ₹0.');
      return;
    }

    setSaving(true);
    try {
      await recordStaffPayment({
        staff: selectedStaff,
        assignmentId: assignmentId || undefined,
        chargeType,
        agreedAmount: Number(agreedAmount) || payNum,
        paidAmount: payNum,
        paymentDate,
        paymentMode,
        paymentReference,
        notes,
        alsoLogExpense
      });
      await onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to record staff payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
            <IndianRupee className="h-5 w-5 text-emerald-500 shrink-0" />
            <span className="truncate">Record Staff Payment / Work Charge</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
            {error}
          </div>
        )}

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Staff Member *
            </label>
            <select
              required
              disabled={Boolean(preselectedAssignment)}
              value={staffId}
              onChange={e => {
                setStaffId(e.target.value);
                setAssignmentId('');
              }}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              <option value="">-- Select Staff Member --</option>
              {staffMembers.map(s => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.primaryDesignation})
                </option>
              ))}
            </select>
          </div>

          {staffAssignments.length > 0 && (
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Link to Assignment (Optional)
              </label>
              <select
                disabled={Boolean(preselectedAssignment)}
                value={assignmentId}
                onChange={e => handleAssignmentSelect(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">General / Salary Payment (No specific task)</option>
                {staffAssignments.map(a => (
                  <option key={a.id} value={a.id}>
                    {getAssignmentOrderNumber(a)} • {a.designation}: {a.specificTask}
                    {a.agreedCharge ? ` (Rem: ₹${(a.remainingCharge ?? a.agreedCharge).toLocaleString('en-IN')})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {selectedAssignment && (
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between text-[11px]">
              <span className="text-slate-500">
                Already Paid on Task:{' '}
                <strong className="text-emerald-600">
                  ₹{(selectedAssignment.paidCharge || 0).toLocaleString('en-IN')}
                </strong>
              </span>
              <span className="text-slate-500">
                Remaining After This:{' '}
                <strong className="text-rose-600">
                  ₹{previewRemaining.toLocaleString('en-IN')}
                </strong>
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Charge Type *
              </label>
              <select
                value={chargeType}
                onChange={e => setChargeType(e.target.value as StaffPaymentChargeType)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
              >
                {STAFF_PAYMENT_CHARGE_TYPES.map(ct => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Total Agreed Charge (₹)
              </label>
              <input
                type="number"
                min={0}
                placeholder="Same as paid if blank"
                value={agreedAmount}
                onChange={e => setAgreedAmount(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Paid Amount (₹) *
              </label>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                placeholder="0"
                value={paidAmount}
                onChange={e => setPaidAmount(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-black"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Payment Date *
              </label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={e => setPaymentDate(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Payment Mode
              </label>
              <select
                value={paymentMode}
                onChange={e => setPaymentMode(e.target.value as StaffPaymentMode)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
              >
                {STAFF_PAYMENT_MODES.map(pm => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Reference / UTR (Opt.)
              </label>
              <input
                type="text"
                placeholder="UPI ref or slip no."
                value={paymentReference}
                onChange={e => setPaymentReference(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Payment Notes
            </label>
            <input
              type="text"
              placeholder="e.g. Drone coverage charge for Verma Wedding"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={alsoLogExpense}
              onChange={e => setAlsoLogExpense(e.target.checked)}
              className="mt-0.5 rounded accent-emerald-600"
            />
            <span className="text-[11px] text-slate-600 dark:text-slate-300">
              <strong className="text-slate-800 dark:text-white">
                Sync to Shop Expense Tracker (Salaries)
              </strong>{' '}
              — creates one linked overhead entry without touching customer collections or transfer revenue.
            </span>
          </label>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Recording...' : 'Save Staff Payment'}
          </button>
        </div>
      </form>
    </div>
  );
}
