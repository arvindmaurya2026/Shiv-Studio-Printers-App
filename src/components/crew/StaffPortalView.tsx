import React, { useMemo, useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../../firebase';
import {
  Camera,
  Printer,
  LogOut,
  Sun,
  Moon,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  ClipboardList,
  IndianRupee,
  AlertCircle,
  User,
  MessageSquare,
  RefreshCw,
  X
} from 'lucide-react';
import {
  BusinessSettings,
  CrewAssignment,
  CrewAssignmentStatus,
  StaffMember,
  StaffPayment
} from '../../types';
import { getAssignmentOrderNumber, updateCrewAssignmentStatus } from '../../dbService';
import { getAssignmentStatusClass } from './CrewShared';

interface StaffPortalViewProps {
  staffProfile: StaffMember | null;
  staffNameFallback: string;
  assignments: CrewAssignment[];
  ownPayments: StaffPayment[];
  canViewOwnPayments: boolean;
  settings: BusinessSettings;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  onRefresh: () => Promise<void> | void;
}

const STAFF_UPDATABLE_STATUSES: CrewAssignmentStatus[] = [
  'Assigned',
  'Accepted',
  'In Progress',
  'Completed',
  'Revision Required'
];

export default function StaffPortalView({
  staffProfile,
  staffNameFallback,
  assignments,
  ownPayments,
  canViewOwnPayments,
  settings,
  darkMode,
  setDarkMode,
  onRefresh
}: StaffPortalViewProps) {
  const [activeTab, setActiveTab] = useState<'assignments' | 'payments'>('assignments');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [editingAssignment, setEditingAssignment] = useState<CrewAssignment | null>(null);
  const [nextStatus, setNextStatus] = useState<CrewAssignmentStatus>('In Progress');
  const [remarksInput, setRemarksInput] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const todayStr = new Date().toISOString().split('T')[0];

  const stats = useMemo(() => {
    const active = assignments.filter(a => a.status !== 'Cancelled');
    const inProgress = assignments.filter(
      a => a.status === 'In Progress' || a.status === 'Accepted'
    ).length;
    const completed = assignments.filter(a => a.status === 'Completed').length;
    const upcoming = assignments.filter(
      a =>
        a.status !== 'Completed' &&
        a.status !== 'Cancelled' &&
        ((a.workDate && a.workDate >= todayStr) || (a.deadline && a.deadline >= todayStr))
    ).length;
    return {
      total: active.length,
      inProgress,
      completed,
      upcoming
    };
  }, [assignments, todayStr]);

  const filteredAssignments = useMemo(() => {
    if (statusFilter === 'All') return assignments;
    return assignments.filter(a => a.status === statusFilter);
  }, [assignments, statusFilter]);

  const handleQuickStatus = async (assignment: CrewAssignment, status: CrewAssignmentStatus) => {
    setError(null);
    setSuccess(null);
    setBusyId(assignment.id);
    try {
      await updateCrewAssignmentStatus({
        assignmentId: assignment.id,
        status
      });
      await onRefresh();
      setSuccess(`Updated ${assignment.assignmentCode} status to "${status}".`);
    } catch (err: any) {
      setError(err?.message || 'Failed to update assignment status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleModalStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAssignment) return;
    setError(null);
    setSuccess(null);
    setBusyId(editingAssignment.id);
    try {
      await updateCrewAssignmentStatus({
        assignmentId: editingAssignment.id,
        status: nextStatus,
        staffRemarks: remarksInput
      });
      await onRefresh();
      setSuccess(`Assignment ${editingAssignment.assignmentCode} updated to "${nextStatus}".`);
      setEditingAssignment(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to save work update.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors">
      {/* Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 md:px-8 py-3 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="flex shrink-0">
              <div className="p-1.5 bg-amber-500 text-white rounded-lg">
                <Camera className="h-4 w-4" />
              </div>
              <div className="p-1.5 bg-indigo-600 text-white rounded-lg -ml-1">
                <Printer className="h-4 w-4" />
              </div>
            </div>
            <div className="min-w-0">
              <h1 className="font-black text-xs sm:text-sm text-slate-900 dark:text-white uppercase tracking-tight truncate">
                {settings.businessName || 'Shiv Studio & Printers'}
              </h1>
              <p className="text-[10px] font-extrabold text-amber-600 dark:text-amber-400 uppercase tracking-widest truncate">
                Crew Self-Service Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Toggle Theme"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[38px] rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className="hidden xs:inline sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-3 sm:p-4 md:p-8 space-y-5 sm:space-y-6">
        {/* Own Profile Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            {staffProfile?.photoDataUrl ? (
              <img
                src={staffProfile.photoDataUrl}
                alt={staffProfile.fullName}
                className="h-14 w-14 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="h-14 w-14 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center font-black text-lg shrink-0">
                <User className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                  {staffProfile?.fullName || staffNameFallback}
                </h2>
                {staffProfile?.staffCode && (
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {staffProfile.staffCode}
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                {staffProfile?.primaryDesignation || 'Studio Crew Member'}
              </p>
              {staffProfile?.additionalSkills && staffProfile.additionalSkills.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {staffProfile.additionalSkills.map(sk => (
                    <span
                      key={sk}
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRefresh()}
              className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sync Tasks</span>
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-3.5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 min-w-0">
            <p className="text-[11px] font-extrabold uppercase text-slate-400 truncate">My Active Tasks</p>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{stats.total}</p>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 min-w-0">
            <p className="text-[11px] font-extrabold uppercase text-amber-500 truncate">In Progress / Accepted</p>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{stats.inProgress}</p>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 min-w-0">
            <p className="text-[11px] font-extrabold uppercase text-sky-500 truncate">Upcoming Schedule</p>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{stats.upcoming}</p>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 min-w-0">
            <p className="text-[11px] font-extrabold uppercase text-emerald-500 truncate">Completed</p>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{stats.completed}</p>
          </div>
        </div>

        {/* Portal Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('assignments')}
            className={`flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-xl text-xs font-extrabold cursor-pointer ${
              activeTab === 'assignments'
                ? 'bg-amber-500 text-white dark:bg-indigo-600'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <ClipboardList className="h-4 w-4 shrink-0" />
            <span>My Assignments ({assignments.length})</span>
          </button>

          {canViewOwnPayments && (
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-xl text-xs font-extrabold cursor-pointer ${
                activeTab === 'payments'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
              }`}
            >
              <IndianRupee className="h-4 w-4 shrink-0" />
              <span>My Payments ({ownPayments.length})</span>
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {activeTab === 'assignments' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {['All', ...STAFF_UPDATABLE_STATUSES, 'Cancelled'].map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    statusFilter === st
                      ? 'bg-slate-900 text-white dark:bg-indigo-600'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {filteredAssignments.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-10 text-center text-xs text-slate-400">
                No assignments found for the selected filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredAssignments.map(a => (
                  <div
                    key={a.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 space-y-3 shadow-xs min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 sm:gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-black text-indigo-600 dark:text-indigo-400">
                            {a.assignmentCode}
                          </span>
                          <span className="text-[11px] font-bold text-slate-400">
                            • {getAssignmentOrderNumber(a) || 'Order'}
                          </span>
                        </div>
                        <h3 className="text-sm font-black text-slate-900 dark:text-white mt-0.5 break-words">
                          {a.designation} — {a.specificTask}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                          {a.customerName || a.studioName} • {a.orderWorkTitle} ({a.workType})
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border shrink-0 ${getAssignmentStatusClass(
                          a.status
                        )}`}
                      >
                        {a.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        <span>Work Date: {a.workDate || a.assignedDate}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        <span>
                          {a.reportingTime || a.shift || (a.deadline ? `Due ${a.deadline}` : 'Flexible')}
                        </span>
                      </div>
                      {a.workLocation && (
                        <div className="sm:col-span-2 flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span className="break-words">{a.workLocation}</span>
                        </div>
                      )}
                    </div>

                    {a.specialInstructions && (
                      <div className="text-xs p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40 text-amber-900 dark:text-amber-200">
                        <strong>Instructions: </strong>
                        {a.specialInstructions}
                      </div>
                    )}

                    {a.staffRemarks && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        <strong>My Remarks: </strong>
                        {a.staffRemarks}
                      </div>
                    )}

                    {a.status !== 'Cancelled' && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        {a.status === 'Assigned' && (
                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => handleQuickStatus(a, 'Accepted')}
                            className="px-3 py-1.5 min-h-[36px] rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Accept Task
                          </button>
                        )}
                        {(a.status === 'Assigned' || a.status === 'Accepted' || a.status === 'Revision Required') && (
                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => handleQuickStatus(a, 'In Progress')}
                            className="px-3 py-1.5 min-h-[36px] rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Start Work
                          </button>
                        )}
                        {a.status !== 'Completed' && (
                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => handleQuickStatus(a, 'Completed')}
                            className="px-3 py-1.5 min-h-[36px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Mark Completed
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAssignment(a);
                            setNextStatus(a.status);
                            setRemarksInput(a.staffRemarks || '');
                          }}
                          className="sm:ml-auto inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                        >
                          <MessageSquare className="h-3 w-3" />
                          <span>Update Status / Note</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-xs">
            {ownPayments.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-400">
                No payment records available yet.
              </p>
            ) : (
              <>
                {/* Mobile Card View */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {ownPayments.map(p => (
                    <div key={p.id} className="p-4 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono font-bold text-slate-900 dark:text-white">
                            {p.paymentCode}
                          </p>
                          <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                            {p.taskTitle || 'Studio Compensation'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {p.paymentDate} • {p.chargeType} • {p.paymentMode}
                          </p>
                          {p.transferOrderId && (
                            <p className="text-[11px] text-amber-600 font-bold">{p.transferOrderId}</p>
                          )}
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <p className="font-extrabold text-emerald-600 dark:text-emerald-400">
                            ₹{p.paidAmount.toLocaleString('en-IN')}
                          </p>
                          <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                            Rem: ₹{p.remainingBalance.toLocaleString('en-IN')}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase text-slate-400">
                        <th className="py-3 px-4">Code</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Work / Assignment</th>
                        <th className="py-3 px-4">Type &amp; Mode</th>
                        <th className="py-3 px-4 text-right">Paid</th>
                        <th className="py-3 px-4 text-right">Remaining</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {ownPayments.map(p => (
                        <tr key={p.id}>
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {p.paymentCode}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">{p.paymentDate}</td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-800 dark:text-slate-200">
                              {p.taskTitle || 'Studio Compensation'}
                            </p>
                            {p.transferOrderId && (
                              <p className="text-[11px] text-slate-400">{p.transferOrderId}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                            {p.chargeType} • {p.paymentMode}
                          </td>
                          <td className="py-3 px-4 text-right font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                            ₹{p.paidAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-rose-600 dark:text-rose-400 tabular-nums whitespace-nowrap">
                            ₹{p.remainingBalance.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </main>

      {/* Update Status + Remarks Modal */}
      {editingAssignment && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleModalStatusSubmit}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                Update Task • {editingAssignment.assignmentCode}
              </h3>
              <button
                type="button"
                onClick={() => setEditingAssignment(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-xs space-y-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Work Status
                </label>
                <select
                  value={nextStatus}
                  onChange={e => setNextStatus(e.target.value as CrewAssignmentStatus)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                >
                  {STAFF_UPDATABLE_STATUSES.map(st => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Work Remarks / Note for Admin
                </label>
                <textarea
                  rows={3}
                  value={remarksInput}
                  onChange={e => setRemarksInput(e.target.value)}
                  placeholder="e.g. Raw photos uploaded to NAS Drive folder / Need drone battery check..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAssignment(null)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editingAssignment.id}
                className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
