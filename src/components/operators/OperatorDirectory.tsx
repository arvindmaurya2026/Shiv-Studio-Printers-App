import React, { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Edit2,
  Phone,
  CheckCircle2,
  XCircle,
  Calendar,
  Clock,
  Eye,
  X,
  AlertTriangle,
  History,
  ArrowRight,
  SlidersHorizontal,
  Briefcase
} from 'lucide-react';
import {
  CrewAssignment,
  OperatorAvailabilityStatus,
  OperatorReplacementLog,
  StaffDesignation,
  StaffMember,
  StaffStatus
} from '../../types';
import {
  addStaffMember,
  evaluateOperatorForSlot,
  getAssignmentOrderNumber,
  getOperatorDesignations,
  updateOperatorAvailability,
  updateStaffMember
} from '../../dbService';
import { getAssignmentStatusClass } from '../crew/CrewShared';

interface OperatorDirectoryProps {
  operators: StaffMember[];
  designations: StaffDesignation[];
  assignments: CrewAssignment[];
  replacementLogs: OperatorReplacementLog[];
  onRefresh: () => Promise<void> | void;
  onOpenTransferOrder?: (orderDocId: string) => void;
}

const PRESET_SKILLS = [
  'Wedding Shoot',
  'Pre-Wedding',
  'Candid',
  'Cinematography',
  'Drone 4K',
  'Gimbal',
  'Lighting Setup',
  'Sound Recording',
  'Live Streaming',
  'Photo Editing',
  'Video Editing',
  'Reels Editing',
  'Album Designing',
  'Album Printing'
];

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function getAvailabilityBadgeClass(status: string): string {
  switch (status) {
    case 'Available':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50';
    case 'Assigned':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/50';
    case 'Busy':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50';
    case 'On Leave':
      return 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/50';
    case 'Unavailable':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
  }
}

export default function OperatorDirectory({
  operators,
  designations,
  assignments,
  replacementLogs,
  onRefresh,
  onOpenTransferOrder
}: OperatorDirectoryProps) {
  const todayStr = getTodayIso();

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | StaffStatus>('All');
  const [availabilityFilter, setAvailabilityFilter] = useState<string>('All');
  const [designationFilter, setDesignationFilter] = useState<string>('All');

  // Add/Edit Operator Modal
  const [showModal, setShowModal] = useState(false);
  const [editingOp, setEditingOp] = useState<StaffMember | null>(null);
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [selectedDesignations, setSelectedDesignations] = useState<string[]>([]);
  const [customDesigInput, setCustomDesigInput] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [customSkillInput, setCustomSkillInput] = useState('');
  const [status, setStatus] = useState<StaffStatus>('Active');
  const [availabilityStatus, setAvailabilityStatus] =
    useState<OperatorAvailabilityStatus>('Available');
  const [unavailableReason, setUnavailableReason] = useState('');
  const [unavailableFrom, setUnavailableFrom] = useState('');
  const [unavailableTo, setUnavailableTo] = useState('');
  const [notes, setNotes] = useState('');

  // Quick Availability Modal
  const [availModalOp, setAvailModalOp] = useState<StaffMember | null>(null);
  const [quickAvStatus, setQuickAvStatus] = useState<OperatorAvailabilityStatus>('Available');
  const [quickAvReason, setQuickAvReason] = useState('');
  const [quickAvFrom, setQuickAvFrom] = useState('');
  const [quickAvTo, setQuickAvTo] = useState('');

  // Operator Profile / Assignment History Modal
  const [viewingOp, setViewingOp] = useState<StaffMember | null>(null);

  const [busy, setBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const activeDesignationNames = useMemo(() => {
    const set = new Set<string>(
      designations.filter(d => d.isActive).map(d => d.name)
    );
    operators.forEach(op => {
      getOperatorDesignations(op).forEach(d => set.add(d));
    });
    return Array.from(set);
  }, [designations, operators]);

  const evaluatedToday = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof evaluateOperatorForSlot> & { activeTasksCount: number }
    >();
    operators.forEach(op => {
      const ev = evaluateOperatorForSlot(op, assignments, { workDate: todayStr });
      const activeTasksCount = assignments.filter(
        a => a.staffId === op.id && a.status !== 'Cancelled' && a.status !== 'Completed'
      ).length;
      map.set(op.id, { ...ev, activeTasksCount });
    });
    return map;
  }, [operators, assignments, todayStr]);

  const stats = useMemo(() => {
    let activeCount = 0;
    let availableToday = 0;
    let busyToday = 0;
    let unavailableCount = 0;

    operators.forEach(op => {
      if (op.status === 'Active') activeCount++;
      const ev = evaluatedToday.get(op.id);
      if (!ev) return;
      if (ev.availability === 'Available') availableToday++;
      else if (ev.availability === 'Busy' || ev.availability === 'Assigned') busyToday++;
      else unavailableCount++;
    });

    return {
      total: operators.length,
      activeCount,
      availableToday,
      busyToday,
      unavailableCount
    };
  }, [operators, evaluatedToday]);

  const filteredOperators = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return operators.filter(op => {
      if (statusFilter !== 'All' && op.status !== statusFilter) return false;
      const opDesigs = getOperatorDesignations(op);
      if (
        designationFilter !== 'All' &&
        !opDesigs.some(d => d.toLowerCase() === designationFilter.toLowerCase())
      ) {
        return false;
      }

      const ev = evaluatedToday.get(op.id);
      if (availabilityFilter !== 'All' && ev) {
        if (availabilityFilter === 'Available' && ev.availability !== 'Available') return false;
        if (
          availabilityFilter === 'BusyToday' &&
          ev.availability !== 'Busy' &&
          ev.availability !== 'Assigned'
        ) {
          return false;
        }
        if (
          availabilityFilter === 'Unavailable' &&
          ev.availability !== 'Unavailable' &&
          ev.availability !== 'On Leave' &&
          ev.availability !== 'Inactive'
        ) {
          return false;
        }
      }

      if (q) {
        const hay = [
          op.staffCode,
          op.fullName,
          op.mobile,
          ...opDesigs,
          ...(op.additionalSkills || []),
          op.notes || ''
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [operators, searchTerm, statusFilter, designationFilter, availabilityFilter, evaluatedToday]);

  const openCreateModal = () => {
    setEditingOp(null);
    setFullName('');
    setMobile('');
    setSelectedDesignations([activeDesignationNames[0] || 'Photographer']);
    setCustomDesigInput('');
    setSkills([]);
    setCustomSkillInput('');
    setStatus('Active');
    setAvailabilityStatus('Available');
    setUnavailableReason('');
    setUnavailableFrom('');
    setUnavailableTo('');
    setNotes('');
    setBannerError(null);
    setShowModal(true);
  };

  const openEditModal = (op: StaffMember) => {
    setEditingOp(op);
    setFullName(op.fullName);
    setMobile(op.mobile);
    setSelectedDesignations(getOperatorDesignations(op));
    setCustomDesigInput('');
    setSkills(op.additionalSkills || []);
    setCustomSkillInput('');
    setStatus(op.status);
    setAvailabilityStatus(op.availabilityStatus || 'Available');
    setUnavailableReason(op.unavailableReason || '');
    setUnavailableFrom(op.unavailableFrom || '');
    setUnavailableTo(op.unavailableTo || '');
    setNotes(op.notes || '');
    setBannerError(null);
    setShowModal(true);
  };

  const toggleDesignation = (name: string) => {
    setSelectedDesignations(prev =>
      prev.includes(name) ? prev.filter(x => x !== name) : [...prev, name]
    );
  };

  const addCustomDesignation = () => {
    const val = customDesigInput.trim();
    if (!val) return;
    if (!selectedDesignations.some(d => d.toLowerCase() === val.toLowerCase())) {
      setSelectedDesignations(prev => [...prev, val]);
    }
    setCustomDesigInput('');
  };

  const toggleSkill = (sk: string) => {
    setSkills(prev => (prev.includes(sk) ? prev.filter(x => x !== sk) : [...prev, sk]));
  };

  const addCustomSkill = () => {
    const val = customSkillInput.trim();
    if (!val) return;
    if (!skills.some(s => s.toLowerCase() === val.toLowerCase())) {
      setSkills(prev => [...prev, val]);
    }
    setCustomSkillInput('');
  };

  const handleSaveOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    setBannerSuccess(null);

    if (!fullName.trim() || !mobile.trim()) {
      setBannerError('Operator Name and Mobile Number are required.');
      return;
    }
    if (selectedDesignations.length === 0) {
      setBannerError('Select at least one Designation for this operator.');
      return;
    }

    setBusy(true);
    try {
      const primary = selectedDesignations[0];
      if (editingOp) {
        await updateStaffMember(editingOp.id, {
          fullName: fullName.trim(),
          mobile: mobile.trim(),
          primaryDesignation: primary,
          designations: selectedDesignations,
          additionalSkills: skills,
          status,
          availabilityStatus,
          unavailableReason: availabilityStatus === 'Available' ? null : unavailableReason,
          unavailableFrom: availabilityStatus === 'Available' ? null : unavailableFrom,
          unavailableTo: availabilityStatus === 'Available' ? null : unavailableTo,
          notes
        });
        setBannerSuccess(`Updated operator "${fullName.trim()}".`);
      } else {
        await addStaffMember({
          fullName: fullName.trim(),
          mobile: mobile.trim(),
          primaryDesignation: primary,
          designations: selectedDesignations,
          additionalSkills: skills,
          status,
          availabilityStatus,
          unavailableReason: availabilityStatus === 'Available' ? undefined : unavailableReason,
          unavailableFrom: availabilityStatus === 'Available' ? undefined : unavailableFrom,
          unavailableTo: availabilityStatus === 'Available' ? undefined : unavailableTo,
          notes
        });
        setBannerSuccess(`Added operator "${fullName.trim()}" to central directory.`);
      }
      await onRefresh();
      setShowModal(false);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to save operator.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (op: StaffMember) => {
    const nextStatus: StaffStatus = op.status === 'Active' ? 'Inactive' : 'Active';
    setBusy(true);
    setBannerError(null);
    try {
      await updateStaffMember(op.id, { status: nextStatus });
      await onRefresh();
      setBannerSuccess(`${op.fullName} marked ${nextStatus}.`);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to update status.');
    } finally {
      setBusy(false);
    }
  };

  const openQuickAvailabilityModal = (op: StaffMember) => {
    setAvailModalOp(op);
    setQuickAvStatus(op.availabilityStatus || 'Available');
    setQuickAvReason(op.unavailableReason || '');
    setQuickAvFrom(op.unavailableFrom || '');
    setQuickAvTo(op.unavailableTo || '');
  };

  const handleSaveQuickAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!availModalOp) return;
    setBusy(true);
    setBannerError(null);
    try {
      await updateOperatorAvailability(availModalOp.id, {
        availabilityStatus: quickAvStatus,
        unavailableReason: quickAvReason,
        unavailableFrom: quickAvFrom,
        unavailableTo: quickAvTo
      });
      await onRefresh();
      setBannerSuccess(`Availability for ${availModalOp.fullName} updated to "${quickAvStatus}".`);
      setAvailModalOp(null);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to update availability.');
    } finally {
      setBusy(false);
    }
  };

  const viewingOpHistory = useMemo(() => {
    if (!viewingOp) return { upcoming: [], previous: [], logs: [] };
    const opAssignments = assignments.filter(a => a.staffId === viewingOp.id);
    const upcoming = opAssignments
      .filter(a => {
        if (a.status === 'Cancelled' || a.status === 'Completed') return false;
        const d = a.workDate || a.deadline || '';
        return !d || d >= todayStr;
      })
      .sort((a, b) => (a.workDate || a.deadline || '9999').localeCompare(b.workDate || b.deadline || '9999'));
    const previous = opAssignments
      .filter(a => !upcoming.some(u => u.id === a.id))
      .sort((a, b) => (b.workDate || b.assignedDate || '').localeCompare(a.workDate || a.assignedDate || ''));
    const logs = replacementLogs
      .filter(l => l.previousOperatorId === viewingOp.id || l.newOperatorId === viewingOp.id)
      .sort((a, b) => b.replacedAt.localeCompare(a.replacedAt));
    return { upcoming, previous, logs };
  }, [viewingOp, assignments, replacementLogs, todayStr]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="h-5 w-5 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>Central Operator Directory</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Register operators once and assign them seamlessly across Studio Transfer Orders and Regular Bookings.
          </p>
        </div>

        <button
          id="op-add-btn"
          type="button"
          onClick={openCreateModal}
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Add Operator</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-3.5">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
            Total Operators
          </p>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1.5 tabular-nums">
            {stats.total}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">{stats.activeCount} Active</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200/70 dark:border-emerald-900/40 p-3.5 sm:p-4 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 truncate">
            Available Today
          </p>
          <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1.5 tabular-nums">
            {stats.availableToday}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Ready to assign</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-sky-200/70 dark:border-sky-900/40 p-3.5 sm:p-4 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400 truncate">
            Assigned Today
          </p>
          <p className="text-xl sm:text-2xl font-black text-sky-600 dark:text-sky-400 mt-1.5 tabular-nums">
            {stats.busyToday}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">On active orders</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200/70 dark:border-rose-900/40 p-3.5 sm:p-4 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-rose-500 truncate">
            Unavailable / Leave
          </p>
          <p className="text-xl sm:text-2xl font-black text-rose-600 dark:text-rose-400 mt-1.5 tabular-nums">
            {stats.unavailableCount}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Leave or Inactive</p>
        </div>
      </div>

      {bannerError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {bannerError}
          </span>
          <button type="button" onClick={() => setBannerError(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {bannerSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {bannerSuccess}
          </span>
          <button type="button" onClick={() => setBannerSuccess(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="sm:col-span-2 relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search operator name, mobile, skill, designation..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
          />
        </div>

        <select
          value={designationFilter}
          onChange={e => setDesignationFilter(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-bold"
        >
          <option value="All">All Designations</option>
          {activeDesignationNames.map(name => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>

        <select
          value={availabilityFilter}
          onChange={e => setAvailabilityFilter(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-bold"
        >
          <option value="All">All Availability (Today)</option>
          <option value="Available">Available Today</option>
          <option value="BusyToday">Assigned / Busy Today</option>
          <option value="Unavailable">Unavailable / On Leave</option>
        </select>

        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value as 'All' | StaffStatus)}
          className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-bold"
        >
          <option value="All">All Statuses</option>
          <option value="Active">Active Only</option>
          <option value="Inactive">Inactive Only</option>
        </select>
      </div>

      {/* Operators List */}
      {filteredOperators.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-10 text-center space-y-3">
          <Users className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
            {operators.length === 0
              ? 'No operators added yet.'
              : 'No operators match the selected filters.'}
          </p>
          {operators.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add First Operator</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredOperators.map(op => {
            const opDesigs = getOperatorDesignations(op);
            const ev = evaluatedToday.get(op.id);
            const avLabel = ev?.availability || (op.status === 'Active' ? 'Available' : 'Inactive');
            const activeTasksCount = ev?.activeTasksCount || 0;

            return (
              <div
                key={op.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {op.staffCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getAvailabilityBadgeClass(
                            avLabel
                          )}`}
                        >
                          {avLabel}
                        </span>
                        {op.status === 'Inactive' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                            Inactive
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-1.5 truncate">
                        {op.fullName}
                      </h3>
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <Phone className="h-3.5 w-3.5 shrink-0" />
                        <span>{op.mobile}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openQuickAvailabilityModal(op)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                      title="Set Availability / Leave"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      <span>Availability</span>
                    </button>
                  </div>

                  {/* Designations */}
                  <div className="flex flex-wrap gap-1.5">
                    {opDesigs.map((d, i) => (
                      <span
                        key={d}
                        className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                          i === 0
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/50'
                            : 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/50'
                        }`}
                      >
                        {d}
                      </span>
                    ))}
                  </div>

                  {/* Additional Skills */}
                  {op.additionalSkills && op.additionalSkills.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {op.additionalSkills.map(sk => (
                        <span
                          key={sk}
                          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Unavailability Note / Today Conflicts */}
                  {ev && ev.conflictReasons.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40 text-[11px] text-amber-800 dark:text-amber-200 space-y-0.5">
                      {ev.conflictReasons.slice(0, 2).map((msg, idx) => (
                        <p key={idx}>{msg}</p>
                      ))}
                    </div>
                  )}

                  {op.notes && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {op.notes}
                    </p>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Briefcase className="h-3.5 w-3.5 text-sky-500" />
                    <span>{activeTasksCount} active task{activeTasksCount === 1 ? '' : 's'}</span>
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setViewingOp(op)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>History</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(op)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleActive(op)}
                      className={`px-2.5 py-1.5 min-h-[34px] rounded-xl font-bold text-[11px] cursor-pointer ${
                        op.status === 'Active'
                          ? 'bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
                      }`}
                      title={op.status === 'Active' ? 'Deactivate Operator' : 'Activate Operator'}
                    >
                      {op.status === 'Active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Operator Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveOperator}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-5 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {editingOp ? `Edit Operator • ${editingOp.staffCode}` : 'Add New Operator'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {bannerError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold">
                {bannerError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Operator Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="e.g. Rajesh Verma"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  value={mobile}
                  onChange={e => setMobile(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                />
              </div>
            </div>

            {/* Multiple Designations */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  Designations (Select one or multiple) *
                </label>
                <span className="text-[11px] text-slate-400">
                  Selected: {selectedDesignations.length}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                {activeDesignationNames.map(dName => {
                  const selected = selectedDesignations.includes(dName);
                  return (
                    <button
                      key={dName}
                      type="button"
                      onClick={() => toggleDesignation(dName)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {dName}
                    </button>
                  );
                })}
                {selectedDesignations
                  .filter(d => !activeDesignationNames.includes(d))
                  .map(customD => (
                    <button
                      key={customD}
                      type="button"
                      onClick={() => toggleDesignation(customD)}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 text-white border border-indigo-600 cursor-pointer"
                    >
                      {customD} ×
                    </button>
                  ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customDesigInput}
                  onChange={e => setCustomDesigInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomDesignation();
                    }
                  }}
                  placeholder="Add custom designation (e.g. Crane Operator)..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={addCustomDesignation}
                  className="px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Additional Skills */}
            <div className="space-y-2">
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                Additional Skills (Select multiple or add custom)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_SKILLS.map(sk => {
                  const active = skills.includes(sk);
                  return (
                    <button
                      key={sk}
                      type="button"
                      onClick={() => toggleSkill(sk)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {sk}
                    </button>
                  );
                })}
                {skills
                  .filter(s => !PRESET_SKILLS.includes(s))
                  .map(customSk => (
                    <button
                      key={customSk}
                      type="button"
                      onClick={() => toggleSkill(customSk)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-600 text-white border border-sky-600 cursor-pointer"
                    >
                      {customSk} ×
                    </button>
                  ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customSkillInput}
                  onChange={e => setCustomSkillInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomSkill();
                    }
                  }}
                  placeholder="Add custom skill (e.g. SublimationMug, Color Grading)..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={addCustomSkill}
                  className="px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Active Status & Availability */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Account Status
                </label>
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value as StaffStatus)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Availability Status
                </label>
                <select
                  value={availabilityStatus}
                  onChange={e => setAvailabilityStatus(e.target.value as OperatorAvailabilityStatus)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold"
                >
                  <option value="Available">Available</option>
                  <option value="Unavailable">Unavailable</option>
                  <option value="On Leave">On Leave</option>
                </select>
              </div>

              {availabilityStatus !== 'Available' && (
                <>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Leave / Unavailable From (Opt)
                    </label>
                    <input
                      type="date"
                      value={unavailableFrom}
                      onChange={e => setUnavailableFrom(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Leave / Unavailable To (Opt)
                    </label>
                    <input
                      type="date"
                      value={unavailableTo}
                      onChange={e => setUnavailableTo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Reason (Optional)
                    </label>
                    <input
                      type="text"
                      value={unavailableReason}
                      onChange={e => setUnavailableReason(e.target.value)}
                      placeholder="e.g. Out of station / Family function"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                </>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Equipment owned, city/locality preference, or working notes..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
              >
                {busy ? 'Saving...' : editingOp ? 'Save Changes' : 'Add Operator'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Availability / Leave Modal */}
      {availModalOp && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveQuickAvailability}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Update Availability
                </h3>
                <p className="text-[11px] text-slate-400">
                  {availModalOp.fullName} ({availModalOp.staffCode})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAvailModalOp(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Availability Status
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Available', 'Unavailable', 'On Leave'] as OperatorAvailabilityStatus[]).map(
                  st => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setQuickAvStatus(st)}
                      className={`py-2.5 px-2 rounded-xl font-extrabold border text-center cursor-pointer ${
                        quickAvStatus === st
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>
            </div>

            {quickAvStatus !== 'Available' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      From Date (Opt)
                    </label>
                    <input
                      type="date"
                      value={quickAvFrom}
                      onChange={e => setQuickAvFrom(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      To Date (Opt)
                    </label>
                    <input
                      type="date"
                      value={quickAvTo}
                      onChange={e => setQuickAvTo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Reason (Optional)
                  </label>
                  <input
                    type="text"
                    value={quickAvReason}
                    onChange={e => setQuickAvReason(e.target.value)}
                    placeholder="e.g. Medical leave / Personal commitment"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAvailModalOp(null)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer"
              >
                {busy ? 'Updating...' : 'Save Availability'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Operator Assignment History & Profile Modal */}
      {viewingOp && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-5 shadow-2xl text-xs">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {viewingOp.staffCode}
                  </span>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                    {viewingOp.fullName}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {viewingOp.mobile} • {getOperatorDesignations(viewingOp).join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingOp(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Upcoming Assignments */}
            <div className="space-y-2.5">
              <h4 className="font-extrabold uppercase tracking-wider text-[11px] text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                <span>Upcoming &amp; Active Assignments ({viewingOpHistory.upcoming.length})</span>
              </h4>
              {viewingOpHistory.upcoming.length === 0 ? (
                <p className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-slate-400">
                  No upcoming assignments scheduled.
                </p>
              ) : (
                <div className="space-y-2">
                  {viewingOpHistory.upcoming.map(a => {
                    const ordNo = getAssignmentOrderNumber(a);
                    const ordType = a.orderType || (a.transferOrderDocId ? 'transfer' : 'booking');
                    return (
                      <div
                        key={a.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                                ordType === 'transfer'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                  : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300'
                              }`}
                            >
                              {ordType === 'transfer' ? 'Transfer Order' : 'Regular Booking'}
                            </span>
                            {ordType === 'transfer' && onOpenTransferOrder && a.transferOrderDocId ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingOp(null);
                                  onOpenTransferOrder(a.transferOrderDocId!);
                                }}
                                className="font-mono font-black text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                              >
                                {ordNo}
                              </button>
                            ) : (
                              <span className="font-mono font-black text-slate-900 dark:text-white">
                                {ordNo}
                              </span>
                            )}
                            <span className="font-bold text-slate-700 dark:text-slate-200">
                              {a.customerName || a.studioName}
                            </span>
                          </div>
                          <p className="font-semibold text-slate-800 dark:text-white">
                            {a.designation} — {a.specificTask}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {a.workDate || a.assignedDate}
                            {(a.reportingTime || a.startTime) &&
                              ` • ${[a.reportingTime, a.startTime, a.endTime].filter(Boolean).join(' ')}`}
                            {a.workLocation && ` • ${a.workLocation}`}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${getAssignmentStatusClass(
                            a.status
                          )}`}
                        >
                          {a.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Previous Assignments */}
            <div className="space-y-2.5">
              <h4 className="font-extrabold uppercase tracking-wider text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                <span>Previous Assignments ({viewingOpHistory.previous.length})</span>
              </h4>
              {viewingOpHistory.previous.length === 0 ? (
                <p className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-slate-400">
                  No completed or past assignments recorded.
                </p>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {viewingOpHistory.previous.map(a => (
                    <div
                      key={a.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-800 dark:text-white">
                            {getAssignmentOrderNumber(a)}
                          </span>
                          <span className="text-slate-500">• {a.customerName || a.studioName}</span>
                        </div>
                        <p className="font-semibold text-slate-700 dark:text-slate-300">
                          {a.designation} — {a.specificTask}
                        </p>
                        <p className="text-[11px] text-slate-400">{a.workDate || a.assignedDate}</p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${getAssignmentStatusClass(
                          a.status
                        )}`}
                      >
                        {a.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Replacement Audit Records involving this Operator */}
            {viewingOpHistory.logs.length > 0 && (
              <div className="space-y-2.5">
                <h4 className="font-extrabold uppercase tracking-wider text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5" />
                  <span>Replacement History ({viewingOpHistory.logs.length})</span>
                </h4>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {viewingOpHistory.logs.map(log => (
                    <div
                      key={log.id}
                      className="p-3 rounded-xl border border-amber-200/70 dark:border-amber-800/40 bg-amber-50/50 dark:bg-amber-950/20 space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{log.previousOperatorName}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-amber-600" />
                          <span className="text-emerald-700 dark:text-emerald-400">
                            {log.newOperatorName}
                          </span>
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
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Order {log.orderNumber} ({log.designation}) • Reason:{' '}
                        <strong>{log.replacementReason}</strong>
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Replaced by {log.replacedBy} • Previous status: {log.previousStatus}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewingOp(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
