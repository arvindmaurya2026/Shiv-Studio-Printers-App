import React, { useMemo, useState } from 'react';
import {
  Users,
  Camera,
  Video,
  Plane,
  Wrench,
  Palette,
  UserCheck,
  UserPlus,
  AlertTriangle,
  Calendar,
  List,
  Plus,
  Search,
  Edit2,
  Trash2,
  Phone,
  IndianRupee,
  CheckCircle2,
  X,
  ChevronLeft,
  ChevronRight,
  Award,
  KeyRound,
  ArrowLeft,
  Clock,
  ExternalLink,
  Upload,
  ShieldCheck,
  RotateCcw
} from 'lucide-react';
import {
  CrewAssignment,
  CrewAssignmentStatus,
  DesignationCategory,
  StaffDesignation,
  StaffMember,
  StaffPayment,
  StaffPaymentType,
  StaffStatus,
  TransferOrder
} from '../../types';
import {
  addStaffDesignation,
  addStaffMember,
  deleteCrewAssignment,
  deleteStaffMember,
  deleteStaffPayment,
  provisionStaffLoginAccount,
  updateCrewAssignmentStatus,
  updateStaffDesignation,
  updateStaffMember
} from '../../dbService';
import {
  CREW_ASSIGNMENT_STATUSES,
  CrewAssignmentModal,
  StaffPaymentModal,
  compressStaffPhoto,
  getAssignmentStatusClass,
  getCategoryColorClass
} from './CrewShared';

interface TeamCrewPageProps {
  designations: StaffDesignation[];
  staffMembers: StaffMember[];
  crewAssignments: CrewAssignment[];
  staffPayments: StaffPayment[];
  transferOrders: TransferOrder[];
  onRefresh: () => Promise<void> | void;
  onOpenTransferOrder: (transferOrderDocId: string) => void;
}

type CrewSubTab = 'dashboard' | 'staff' | 'payments' | 'designations';
type DashboardLayoutMode = 'list' | 'calendar';

const DESIGNATION_CATEGORIES: DesignationCategory[] = [
  'Photography Team',
  'Videography Team',
  'Technical Crew',
  'Editing & Designing Team',
  'Other'
];

const PAYMENT_TYPES: StaffPaymentType[] = ['Per Event', 'Per Day', 'Per Work', 'Fixed Salary'];

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function TeamCrewPage({
  designations,
  staffMembers,
  crewAssignments,
  staffPayments,
  transferOrders,
  onRefresh,
  onOpenTransferOrder
}: TeamCrewPageProps) {
  const [subTab, setSubTab] = useState<CrewSubTab>('dashboard');
  const [layoutMode, setLayoutMode] = useState<DashboardLayoutMode>('list');
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Dashboard Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [designationFilter, setDesignationFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [orderFilter, setOrderFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Calendar month state
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);

  // Selected Staff Profile (Work History view)
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);

  // Staff Add / Edit Modal
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [sfName, setSfName] = useState('');
  const [sfMobile, setSfMobile] = useState('');
  const [sfPhoto, setSfPhoto] = useState('');
  const [sfPrimaryDesig, setSfPrimaryDesig] = useState('');
  const [sfSkills, setSfSkills] = useState<string[]>([]);
  const [sfStatus, setSfStatus] = useState<StaffStatus>('Active');
  const [sfJoinDate, setSfJoinDate] = useState(new Date().toISOString().split('T')[0]);
  const [sfPayType, setSfPayType] = useState<StaffPaymentType>('Per Event');
  const [sfPayRate, setSfPayRate] = useState('');
  const [sfNotes, setSfNotes] = useState('');
  const [sfAdminRemarks, setSfAdminRemarks] = useState('');
  const [sfLoginEmail, setSfLoginEmail] = useState('');
  const [sfCanViewPayments, setSfCanViewPayments] = useState(false);
  const [sfSaving, setSfSaving] = useState(false);

  // Staff Portal Provisioning Modal
  const [portalModalStaff, setPortalModalStaff] = useState<StaffMember | null>(null);
  const [portalEmail, setPortalEmail] = useState('');
  const [portalPassword, setPortalPassword] = useState('');
  const [portalCanViewPay, setPortalCanViewPay] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);

  // Assignment Modals
  const [assignOrderPickerOpen, setAssignOrderPickerOpen] = useState(false);
  const [pickedOrderForAssign, setPickedOrderForAssign] = useState<TransferOrder | null>(null);
  const [editingAssignment, setEditingAssignment] = useState<CrewAssignment | null>(null);

  // Payment Modal
  const [paymentModalState, setPaymentModalState] = useState<{
    staffId?: string;
    assignment?: CrewAssignment | null;
  } | null>(null);

  // Designations Form
  const [newDesigName, setNewDesigName] = useState('');
  const [newDesigCat, setNewDesigCat] = useState<DesignationCategory>('Photography Team');
  const [renamingDesigId, setRenamingDesigId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [desigBusy, setDesigBusy] = useState(false);

  // Staff Directory search
  const [staffSearch, setStaffSearch] = useState('');
  const [staffCatFilter, setStaffCatFilter] = useState('All');

  const todayStr = toLocalDateStr(new Date());

  const designationCategoryMap = useMemo(() => {
    const map = new Map<string, DesignationCategory>();
    designations.forEach(d => {
      map.set(d.name.toLowerCase(), d.category);
    });
    return map;
  }, [designations]);

  const activeDesignations = useMemo(
    () => designations.filter(d => d.isActive),
    [designations]
  );

  // 9 Crew Dashboard KPIs
  const kpis = useMemo(() => {
    const activeStaff = staffMembers.filter(s => s.status === 'Active');

    const staffHasCategory = (s: StaffMember, cat: DesignationCategory) => {
      const roles = [s.primaryDesignation, ...(s.additionalSkills || [])];
      return roles.some(r => designationCategoryMap.get(r.toLowerCase()) === cat);
    };

    const staffHasRoleName = (s: StaffMember, target: string) => {
      const roles = [s.primaryDesignation, ...(s.additionalSkills || [])];
      return roles.some(r => r.toLowerCase() === target.toLowerCase());
    };

    const photographers = activeStaff.filter(s => staffHasCategory(s, 'Photography Team')).length;
    const videographers = activeStaff.filter(s => staffHasCategory(s, 'Videography Team')).length;
    const droneOperators = activeStaff.filter(s => staffHasRoleName(s, 'Drone Operator')).length;
    const technicalCrew = activeStaff.filter(s => staffHasCategory(s, 'Technical Crew')).length;
    const editorsDesigners = activeStaff.filter(s =>
      staffHasCategory(s, 'Editing & Designing Team')
    ).length;

    const busyStaffIds = new Set(
      crewAssignments
        .filter(a => {
          if (a.status === 'Completed' || a.status === 'Cancelled') return false;
          if (dateFilter) {
            return a.workDate === dateFilter || a.deadline === dateFilter || a.assignedDate === dateFilter;
          }
          return true;
        })
        .map(a => a.staffId)
    );

    const assignedCount = activeStaff.filter(s => busyStaffIds.has(s.id)).length;
    const availableCount = Math.max(0, activeStaff.length - assignedCount);

    const overdueTasks = crewAssignments.filter(
      a =>
        a.deadline &&
        a.deadline < todayStr &&
        a.status !== 'Completed' &&
        a.status !== 'Cancelled'
    ).length;

    return {
      totalActive: activeStaff.length,
      photographers,
      videographers,
      droneOperators,
      technicalCrew,
      editorsDesigners,
      assignedCount,
      availableCount,
      overdueTasks
    };
  }, [staffMembers, crewAssignments, designationCategoryMap, dateFilter, todayStr]);

  const filteredAssignments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return crewAssignments.filter(a => {
      if (designationFilter !== 'All' && a.designation !== designationFilter) return false;
      if (orderFilter !== 'All' && a.transferOrderDocId !== orderFilter) return false;
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (dateFilter) {
        const matchesDate =
          a.workDate === dateFilter ||
          a.deadline === dateFilter ||
          a.assignedDate === dateFilter;
        if (!matchesDate) return false;
      }
      if (q) {
        const hay = [
          a.assignmentCode,
          a.staffName,
          a.designation,
          a.workType,
          a.specificTask,
          a.transferOrderId,
          a.studioName,
          a.workLocation || ''
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [crewAssignments, designationFilter, orderFilter, statusFilter, dateFilter, searchTerm]);

  // Calendar grid helper
  const calendarCells = useMemo(() => {
    const [yStr, mStr] = calendarMonth.split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const monthIdx = (Number(mStr) || 1) - 1;
    const firstDay = new Date(year, monthIdx, 1);
    const startWeekday = firstDay.getDay(); // 0=Sun
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

    const assignmentsByDate = new Map<string, CrewAssignment[]>();
    filteredAssignments.forEach(a => {
      const dKey = a.workDate || a.deadline || a.assignedDate;
      if (!dKey || !dKey.startsWith(calendarMonth)) return;
      const list = assignmentsByDate.get(dKey) || [];
      list.push(a);
      assignmentsByDate.set(dKey, list);
    });

    const cells: Array<{ date: string | null; dayNum?: number; items: CrewAssignment[] }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ date: null, items: [] });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${calendarMonth}-${String(d).padStart(2, '0')}`;
      cells.push({
        date: dateStr,
        dayNum: d,
        items: assignmentsByDate.get(dateStr) || []
      });
    }
    return cells;
  }, [calendarMonth, filteredAssignments]);

  const shiftCalendarMonth = (delta: number) => {
    const [yStr, mStr] = calendarMonth.split('-');
    const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
    setCalendarMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    setSelectedCalendarDate(null);
  };

  const selectedStaff = useMemo(
    () => (selectedStaffId ? staffMembers.find(s => s.id === selectedStaffId) || null : null),
    [selectedStaffId, staffMembers]
  );

  const selectedStaffHistory = useMemo(() => {
    if (!selectedStaff) return null;
    const all = crewAssignments.filter(a => a.staffId === selectedStaff.id);
    const pays = staffPayments.filter(p => p.staffId === selectedStaff.id);
    const completed = all.filter(a => a.status === 'Completed');
    const cancelled = all.filter(a => a.status === 'Cancelled');
    const upcoming = all.filter(
      a =>
        a.status !== 'Completed' &&
        a.status !== 'Cancelled' &&
        ((a.workDate && a.workDate >= todayStr) || (a.deadline && a.deadline >= todayStr))
    );
    const uniqueOrders = new Set(all.map(a => a.transferOrderDocId)).size;
    const totalAgreed = all
      .filter(a => a.status !== 'Cancelled')
      .reduce((s, a) => s + (a.agreedCharge || 0), 0);
    const totalPaid = pays.reduce((s, p) => s + (p.paidAmount || 0), 0);
    const pendingBalance = all
      .filter(a => a.status !== 'Cancelled')
      .reduce((s, a) => s + (a.remainingCharge || 0), 0);

    return {
      all,
      pays,
      completed,
      cancelled,
      upcoming,
      uniqueOrders,
      totalAgreed,
      totalPaid,
      pendingBalance
    };
  }, [selectedStaff, crewAssignments, staffPayments, todayStr]);

  const filteredStaffList = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staffMembers.filter(s => {
      if (staffCatFilter !== 'All') {
        const roles = [s.primaryDesignation, ...(s.additionalSkills || [])];
        const matchesCat = roles.some(
          r => designationCategoryMap.get(r.toLowerCase()) === staffCatFilter
        );
        if (!matchesCat) return false;
      }
      if (q) {
        const hay = [
          s.staffCode,
          s.fullName,
          s.mobile,
          s.primaryDesignation,
          ...(s.additionalSkills || [])
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [staffMembers, staffSearch, staffCatFilter, designationCategoryMap]);

  const openNewStaffForm = () => {
    setEditingStaff(null);
    setSfName('');
    setSfMobile('');
    setSfPhoto('');
    setSfPrimaryDesig(activeDesignations[0]?.name || 'Main Photographer');
    setSfSkills([]);
    setSfStatus('Active');
    setSfJoinDate(todayStr);
    setSfPayType('Per Event');
    setSfPayRate('');
    setSfNotes('');
    setSfAdminRemarks('');
    setSfLoginEmail('');
    setSfCanViewPayments(false);
    setBannerError(null);
    setShowStaffForm(true);
  };

  const openEditStaffForm = (s: StaffMember) => {
    setEditingStaff(s);
    setSfName(s.fullName);
    setSfMobile(s.mobile);
    setSfPhoto(s.photoDataUrl || '');
    setSfPrimaryDesig(s.primaryDesignation);
    setSfSkills(s.additionalSkills || []);
    setSfStatus(s.status);
    setSfJoinDate(s.joiningDate || todayStr);
    setSfPayType(s.paymentType || 'Per Event');
    setSfPayRate(s.paymentRate !== undefined ? String(s.paymentRate) : '');
    setSfNotes(s.notes || '');
    setSfAdminRemarks(s.adminRemarks || '');
    setSfLoginEmail(s.loginEmail || '');
    setSfCanViewPayments(Boolean(s.canViewOwnPayments));
    setBannerError(null);
    setShowStaffForm(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const compressed = await compressStaffPhoto(f);
      setSfPhoto(compressed);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to process photo.');
    }
    e.target.value = '';
  };

  const toggleSkill = (skillName: string) => {
    setSfSkills(prev =>
      prev.includes(skillName) ? prev.filter(s => s !== skillName) : [...prev, skillName]
    );
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    setBannerSuccess(null);
    if (!sfName.trim() || !sfMobile.trim() || !sfPrimaryDesig.trim()) {
      setBannerError('Full Name, Mobile Number, and Primary Designation are required.');
      return;
    }

    const rateVal = sfPayRate.trim() === '' ? undefined : Math.max(0, Number(sfPayRate) || 0);

    setSfSaving(true);
    try {
      if (editingStaff) {
        await updateStaffMember(editingStaff.id, {
          fullName: sfName,
          mobile: sfMobile,
          photoDataUrl: sfPhoto,
          primaryDesignation: sfPrimaryDesig,
          additionalSkills: sfSkills.filter(s => s !== sfPrimaryDesig),
          status: sfStatus,
          joiningDate: sfJoinDate,
          paymentType: sfPayType,
          paymentRate: rateVal === undefined ? null : rateVal,
          notes: sfNotes,
          adminRemarks: sfAdminRemarks,
          loginEmail: sfLoginEmail,
          canViewOwnPayments: sfCanViewPayments
        });
        setBannerSuccess(`Updated profile for ${sfName.trim()}.`);
      } else {
        await addStaffMember({
          fullName: sfName,
          mobile: sfMobile,
          photoDataUrl: sfPhoto,
          primaryDesignation: sfPrimaryDesig,
          additionalSkills: sfSkills.filter(s => s !== sfPrimaryDesig),
          status: sfStatus,
          joiningDate: sfJoinDate,
          paymentType: sfPayType,
          paymentRate: rateVal,
          notes: sfNotes,
          adminRemarks: sfAdminRemarks,
          loginEmail: sfLoginEmail,
          canViewOwnPayments: sfCanViewPayments
        });
        setBannerSuccess(`Added ${sfName.trim()} to Studio Crew.`);
      }
      await onRefresh();
      setShowStaffForm(false);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to save staff profile.');
    } finally {
      setSfSaving(false);
    }
  };

  const handleProvisionPortal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalModalStaff) return;
    setBannerError(null);
    setBannerSuccess(null);
    setPortalBusy(true);
    try {
      const res = await provisionStaffLoginAccount({
        staff: portalModalStaff,
        email: portalEmail,
        password: portalPassword,
        canViewOwnPayments: portalCanViewPay
      });
      await onRefresh();
      setPortalModalStaff(null);
      setPortalPassword('');
      setBannerSuccess(
        res.mode === 'password_created'
          ? `Login account created for ${portalModalStaff.fullName} (${portalEmail}).`
          : `Google sign-in invite linked for ${portalModalStaff.fullName} (${portalEmail}).`
      );
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to provision staff login.');
    } finally {
      setPortalBusy(false);
    }
  };

  const handleAddDesignation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    setBannerSuccess(null);
    if (!newDesigName.trim()) return;
    setDesigBusy(true);
    try {
      await addStaffDesignation({ name: newDesigName, category: newDesigCat });
      setNewDesigName('');
      await onRefresh();
      setBannerSuccess(`Added designation "${newDesigName.trim()}".`);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to add designation.');
    } finally {
      setDesigBusy(false);
    }
  };

  const handleRenameDesignation = async (d: StaffDesignation) => {
    if (!renameValue.trim()) return;
    setDesigBusy(true);
    setBannerError(null);
    try {
      await updateStaffDesignation(d.id, { name: renameValue }, d.name);
      setRenamingDesigId(null);
      setRenameValue('');
      await onRefresh();
      setBannerSuccess(`Renamed designation to "${renameValue.trim()}".`);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to rename designation.');
    } finally {
      setDesigBusy(false);
    }
  };

  const handleToggleDesignation = async (d: StaffDesignation) => {
    setDesigBusy(true);
    setBannerError(null);
    try {
      await updateStaffDesignation(d.id, { isActive: !d.isActive });
      await onRefresh();
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to update designation.');
    } finally {
      setDesigBusy(false);
    }
  };

  const handleSaveAdminRemarks = async (staff: StaffMember, nextRemarks: string) => {
    setBannerError(null);
    try {
      await updateStaffMember(staff.id, { adminRemarks: nextRemarks });
      await onRefresh();
      setBannerSuccess(`Saved Admin Remarks for ${staff.fullName}.`);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to save remarks.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
              <Users className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <span className="truncate">Team &amp; Production Crew Management</span>
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
            Photographers, Videographers, Drone Operators, Light &amp; Technical Crew, Editors, Schedules &amp; Crew Payouts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAssignOrderPickerOpen(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs cursor-pointer"
          >
            <UserCheck className="h-4 w-4 shrink-0" />
            <span>Assign Crew to Order</span>
          </button>
          <button
            type="button"
            onClick={() => setPaymentModalState({})}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs cursor-pointer"
          >
            <IndianRupee className="h-4 w-4 shrink-0" />
            <span>Record Staff Payment</span>
          </button>
          <button
            type="button"
            onClick={openNewStaffForm}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-xs cursor-pointer"
          >
            <UserPlus className="h-4 w-4 shrink-0" />
            <span>Add Staff Member</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-1.5 rounded-2xl w-full sm:w-fit">
        {(
          [
            { id: 'dashboard', label: 'Crew Dashboard & Schedule' },
            { id: 'staff', label: `Staff Profiles (${staffMembers.length})` },
            { id: 'payments', label: `Staff Payments (${staffPayments.length})` },
            { id: 'designations', label: `Designations (${designations.length})` }
          ] as const
        ).map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSubTab(tab.id);
              setSelectedStaffId(null);
            }}
            className={`px-3 sm:px-4 py-2 min-h-[38px] rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              subTab === tab.id
                ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {bannerError && (
        <div className="flex items-center justify-between p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
          <span>{bannerError}</span>
          <button type="button" onClick={() => setBannerError(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {bannerSuccess && (
        <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
          <span>{bannerSuccess}</span>
          <button type="button" onClick={() => setBannerSuccess(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1: CREW DASHBOARD & SCHEDULE */}
      {subTab === 'dashboard' && (
        <div className="space-y-6">
          {/* 9 Required Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-3.5">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-extrabold uppercase text-slate-400 truncate">
                  Total Active Team
                </p>
                <Users className="h-4 w-4 text-slate-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {kpis.totalActive}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-extrabold uppercase text-amber-500 truncate">Photographers</p>
                <Camera className="h-4 w-4 text-amber-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {kpis.photographers}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-extrabold uppercase text-indigo-500 truncate">Videographers</p>
                <Video className="h-4 w-4 text-indigo-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {kpis.videographers}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-extrabold uppercase text-sky-500 truncate">
                  Drone Operators
                </p>
                <Plane className="h-4 w-4 text-sky-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {kpis.droneOperators}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-extrabold uppercase text-cyan-500 truncate">
                  Technical Crew
                </p>
                <Wrench className="h-4 w-4 text-cyan-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {kpis.technicalCrew}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-extrabold uppercase text-teal-500 truncate">
                  Editors &amp; Designers
                </p>
                <Palette className="h-4 w-4 text-teal-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {kpis.editorsDesigners}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-extrabold uppercase text-indigo-600 dark:text-indigo-400 truncate">
                  Currently Assigned
                </p>
                <UserCheck className="h-4 w-4 text-indigo-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tabular-nums">
                {kpis.assignedCount}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200/70 dark:border-emerald-900/40 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-extrabold uppercase text-emerald-600 dark:text-emerald-400 truncate">
                  Available Members
                </p>
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-2 tabular-nums">
                {kpis.availableCount}
              </p>
            </div>

            <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 rounded-2xl border border-rose-200/70 dark:border-rose-900/40 p-3.5 sm:p-4 shadow-xs min-w-0">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-extrabold uppercase text-rose-500 truncate">Overdue Tasks</p>
                <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-rose-600 dark:text-rose-400 mt-2 tabular-nums">
                {kpis.overdueTasks}
              </p>
            </div>
          </div>

          {/* Filters & View Toggle */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 shadow-xs space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 w-full md:max-w-md">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Search crew member, task, studio, order ID..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="grid grid-cols-2 sm:flex items-center w-full sm:w-auto bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => setLayoutMode('list')}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      layoutMode === 'list'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <List className="h-3.5 w-3.5 shrink-0" />
                    <span>Task List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutMode('calendar')}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      layoutMode === 'calendar'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                    <span>Schedule Calendar</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                  Designation
                </label>
                <select
                  value={designationFilter}
                  onChange={e => setDesignationFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-800 dark:text-white"
                >
                  <option value="All">All Designations</option>
                  {designations.map(d => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                  Work / Schedule Date
                </label>
                <input
                  type="date"
                  value={dateFilter}
                  onChange={e => setDateFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                  Transfer Order
                </label>
                <select
                  value={orderFilter}
                  onChange={e => setOrderFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-800 dark:text-white"
                >
                  <option value="All">All Transfer Orders</option>
                  {transferOrders.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.transferOrderId} — {o.studioName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                  Work Status
                </label>
                <select
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-800 dark:text-white"
                >
                  <option value="All">All Work Statuses</option>
                  {CREW_ASSIGNMENT_STATUSES.map(st => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setDesignationFilter('All');
                    setDateFilter('');
                    setOrderFilter('All');
                    setStatusFilter('All');
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Filters</span>
                </button>
              </div>
            </div>
          </div>

          {layoutMode === 'list' ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 shadow-xs overflow-hidden">
              {filteredAssignments.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <UserCheck className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                    {crewAssignments.length === 0
                      ? 'No crew assignments created yet.'
                      : 'No crew assignments match the active filters.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setAssignOrderPickerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Assign Crew to Transfer Order</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Mobile Card View */}
                  <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAssignments.map(a => {
                      const isOverdue =
                        a.deadline &&
                        a.deadline < todayStr &&
                        a.status !== 'Completed' &&
                        a.status !== 'Cancelled';
                      return (
                        <div key={a.id} className="p-4 space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStaffId(a.staffId);
                                  setSubTab('staff');
                                }}
                                className="font-extrabold text-sm text-slate-900 dark:text-white hover:text-amber-600 cursor-pointer text-left truncate block"
                              >
                                {a.staffName}
                              </button>
                              <p className="text-[11px] text-slate-400 font-mono">
                                {a.assignmentCode} •{' '}
                                <button
                                  type="button"
                                  onClick={() => onOpenTransferOrder(a.transferOrderDocId)}
                                  className="font-extrabold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                                >
                                  {a.transferOrderId}
                                </button>
                              </p>
                            </div>
                            <select
                              value={a.status}
                              onChange={async e => {
                                await updateCrewAssignmentStatus({
                                  assignmentId: a.id,
                                  status: e.target.value as CrewAssignmentStatus
                                });
                                await onRefresh();
                              }}
                              className={`px-2 py-1 rounded-full text-[10px] font-extrabold border cursor-pointer shrink-0 ${getAssignmentStatusClass(
                                a.status
                              )}`}
                            >
                              {CREW_ASSIGNMENT_STATUSES.map(st => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold text-[10px]">
                              {a.designation}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {a.studioName}
                            </span>
                          </div>

                          <p className="font-bold text-slate-800 dark:text-slate-200">{a.specificTask}</p>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              Date: <strong className="text-slate-700 dark:text-slate-300">{a.workDate || a.assignedDate}</strong>
                              {a.deadline && (
                                <span className={isOverdue ? ' text-rose-600 font-extrabold' : ''}>
                                  {' '}• Due {a.deadline}{isOverdue ? ' (OVERDUE)' : ''}
                                </span>
                              )}
                            </span>
                            {a.agreedCharge ? (
                              <span className="tabular-nums font-extrabold text-slate-900 dark:text-white">
                                ₹{a.agreedCharge.toLocaleString('en-IN')}{' '}
                                <span className="text-emerald-600 font-bold">
                                  (Paid ₹{(a.paidCharge || 0).toLocaleString('en-IN')})
                                </span>
                              </span>
                            ) : null}
                          </div>

                          <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => setPaymentModalState({ assignment: a })}
                              className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <IndianRupee className="h-3.5 w-3.5" />
                              <span>Pay</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingAssignment(a)}
                              className="p-2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-600 cursor-pointer"
                              title="Edit / Reassign"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteCrewAssignment(a.id);
                                await onRefresh();
                              }}
                              className="p-2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-500 cursor-pointer"
                              title="Remove Assignment"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table View */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase text-slate-500 dark:text-slate-400">
                          <th className="py-3.5 px-4">Crew Member</th>
                          <th className="py-3.5 px-4">Designation &amp; Task</th>
                          <th className="py-3.5 px-4">Transfer Order</th>
                          <th className="py-3.5 px-4">Schedule / Deadline</th>
                          <th className="py-3.5 px-4">Work Status</th>
                          <th className="py-3.5 px-4 text-right">Work Charge</th>
                          <th className="py-3.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredAssignments.map(a => {
                          const isOverdue =
                            a.deadline &&
                            a.deadline < todayStr &&
                            a.status !== 'Completed' &&
                            a.status !== 'Cancelled';
                          return (
                            <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="py-3.5 px-4">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedStaffId(a.staffId);
                                    setSubTab('staff');
                                  }}
                                  className="font-extrabold text-slate-900 dark:text-white hover:text-amber-600 cursor-pointer text-left"
                                >
                                  {a.staffName}
                                </button>
                                <p className="text-[11px] text-slate-400 font-mono">
                                  {a.assignmentCode}
                                </p>
                              </td>
                              <td className="py-3.5 px-4">
                                <span className="inline-block px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold text-[10px]">
                                  {a.designation}
                                </span>
                                <p className="font-bold text-slate-800 dark:text-slate-200 mt-1">
                                  {a.specificTask}
                                </p>
                                <p className="text-[11px] text-slate-400">{a.workType}</p>
                              </td>
                              <td className="py-3.5 px-4">
                                <button
                                  type="button"
                                  onClick={() => onOpenTransferOrder(a.transferOrderDocId)}
                                  className="inline-flex items-center gap-1 font-extrabold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                                >
                                  <span>{a.transferOrderId}</span>
                                  <ExternalLink className="h-3 w-3" />
                                </button>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {a.studioName}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <p className="font-semibold text-slate-700 dark:text-slate-300">
                                  {a.workDate || a.assignedDate}
                                  {a.shift ? ` (${a.shift})` : ''}
                                </p>
                                {a.deadline && (
                                  <p
                                    className={`text-[11px] ${
                                      isOverdue
                                        ? 'text-rose-600 font-extrabold'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    Due: {a.deadline} {isOverdue ? '• OVERDUE' : ''}
                                  </p>
                                )}
                              </td>
                              <td className="py-3.5 px-4">
                                <select
                                  value={a.status}
                                  onChange={async e => {
                                    await updateCrewAssignmentStatus({
                                      assignmentId: a.id,
                                      status: e.target.value as CrewAssignmentStatus
                                    });
                                    await onRefresh();
                                  }}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer ${getAssignmentStatusClass(
                                    a.status
                                  )}`}
                                >
                                  {CREW_ASSIGNMENT_STATUSES.map(st => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums">
                                {a.agreedCharge ? (
                                  <div>
                                    <p className="font-extrabold text-slate-900 dark:text-white">
                                      ₹{a.agreedCharge.toLocaleString('en-IN')}
                                    </p>
                                    <p className="text-[10px] text-emerald-600">
                                      Paid: ₹{(a.paidCharge || 0).toLocaleString('en-IN')}
                                    </p>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setPaymentModalState({ assignment: a })}
                                    className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                                    title="Record Payment for Task"
                                  >
                                    <IndianRupee className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingAssignment(a)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                                    title="Edit / Reassign"
                                  >
                                    <Edit2 className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteCrewAssignment(a.id);
                                      await onRefresh();
                                    }}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                    title="Remove Assignment"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          ) : (
            /* CALENDAR SCHEDULE VIEW */
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>Crew Schedule Calendar — {calendarMonth}</span>
                </h3>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => shiftCalendarMonth(-1)}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const n = new Date();
                      setCalendarMonth(
                        `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`
                      );
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftCalendarMonth(1)}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center text-[10px] sm:text-[11px] font-extrabold uppercase text-slate-400">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                  <div key={day} className="py-1">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-2">
                {calendarCells.map((cell, idx) => {
                  if (!cell.date) {
                    return (
                      <div
                        key={`empty-${idx}`}
                        className="min-h-[48px] sm:min-h-[82px] md:min-h-[92px] rounded-lg sm:rounded-xl bg-slate-50/40 dark:bg-slate-950/20"
                      />
                    );
                  }
                  const isToday = cell.date === todayStr;
                  const isSelected = selectedCalendarDate === cell.date;
                  return (
                    <div
                      key={cell.date}
                      onClick={() => setSelectedCalendarDate(cell.date)}
                      className={`min-h-[48px] sm:min-h-[82px] md:min-h-[96px] p-1 sm:p-2 rounded-lg sm:rounded-xl border text-left transition-all cursor-pointer min-w-0 ${
                        isSelected
                          ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20'
                          : isToday
                          ? 'border-indigo-400 bg-indigo-50/30 dark:bg-indigo-950/20'
                          : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-0.5 sm:mb-1 gap-0.5">
                        <span
                          className={`text-[11px] sm:text-xs font-black ${
                            isToday ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        {cell.items.length > 0 && (
                          <span className="text-[9px] font-black px-1 sm:px-1.5 py-0.5 rounded bg-amber-100 md:bg-slate-100 dark:bg-indigo-900/60 md:dark:bg-slate-800 text-amber-800 md:text-slate-600 dark:text-indigo-200 md:dark:text-slate-300">
                            {cell.items.length}
                          </span>
                        )}
                      </div>
                      <div className="hidden md:block space-y-1">
                        {cell.items.slice(0, 3).map(item => (
                          <div
                            key={item.id}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold truncate border ${getAssignmentStatusClass(
                              item.status
                            )}`}
                            title={`${item.staffName} (${item.designation}) - ${item.transferOrderId}`}
                          >
                            {item.staffName} • {item.designation}
                          </div>
                        ))}
                        {cell.items.length > 3 && (
                          <p className="text-[10px] font-bold text-slate-400">
                            +{cell.items.length - 3} more
                          </p>
                        )}
                      </div>
                      {cell.items.length > 0 && (
                        <div className="md:hidden flex justify-center mt-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500 dark:bg-indigo-400" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {selectedCalendarDate && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <h4 className="text-xs font-black uppercase text-slate-600 dark:text-slate-300">
                    Schedule for {selectedCalendarDate}
                  </h4>
                  {(() => {
                    const dayItems =
                      calendarCells.find(c => c.date === selectedCalendarDate)?.items || [];
                    if (dayItems.length === 0) {
                      return (
                        <p className="text-xs text-slate-400">
                          No crew assignments scheduled on {selectedCalendarDate}.
                        </p>
                      );
                    }
                    return (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {dayItems.map(item => (
                          <div
                            key={item.id}
                            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                          >
                            <div>
                              <p className="font-black text-slate-900 dark:text-white">
                                {item.staffName}{' '}
                                <span className="text-indigo-600 dark:text-indigo-400">
                                  ({item.designation})
                                </span>
                              </p>
                              <p className="text-slate-500">
                                {item.transferOrderId} • {item.studioName} — {item.specificTask}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {[item.shift, item.reportingTime, item.workLocation]
                                  .filter(Boolean)
                                  .join(' • ')}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenTransferOrder(item.transferOrderDocId)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer shrink-0"
                            >
                              Open Order
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: STAFF PROFILES & WORK HISTORY */}
      {subTab === 'staff' && (
        <>
          {selectedStaff && selectedStaffHistory ? (
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-xs space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setSelectedStaffId(null)}
                      className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>
                    {selectedStaff.photoDataUrl ? (
                      <img
                        src={selectedStaff.photoDataUrl}
                        alt={selectedStaff.fullName}
                        className="h-14 w-14 rounded-2xl object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="h-14 w-14 rounded-2xl bg-amber-500/15 text-amber-600 flex items-center justify-center font-black text-xl">
                        {selectedStaff.fullName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-black text-slate-900 dark:text-white">
                          {selectedStaff.fullName}
                        </h2>
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {selectedStaff.staffCode}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                            selectedStaff.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                          }`}
                        >
                          {selectedStaff.status}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                        Primary: {selectedStaff.primaryDesignation} • Joined: {selectedStaff.joiningDate}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" />
                          {selectedStaff.mobile}
                        </span>
                        <span>•</span>
                        <span>
                          {selectedStaff.paymentType}
                          {selectedStaff.paymentRate
                            ? ` (₹${selectedStaff.paymentRate.toLocaleString('en-IN')})`
                            : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditStaffForm(selectedStaff)}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      <span>Edit Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPortalModalStaff(selectedStaff);
                        setPortalEmail(selectedStaff.loginEmail || '');
                        setPortalPassword('');
                        setPortalCanViewPay(Boolean(selectedStaff.canViewOwnPayments));
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Staff Portal Access</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentModalState({ staffId: selectedStaff.id })}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <IndianRupee className="h-3.5 w-3.5" />
                      <span>Pay Staff</span>
                    </button>
                  </div>
                </div>

                {selectedStaff.additionalSkills && selectedStaff.additionalSkills.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-bold text-slate-400 mr-1">Additional Skills:</span>
                    {selectedStaff.additionalSkills.map(sk => (
                      <span
                        key={sk}
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/50"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Staff Work History Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 min-w-0">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400 truncate">Assigned Orders</p>
                  <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                    {selectedStaffHistory.uniqueOrders}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 min-w-0">
                  <p className="text-[10px] font-extrabold uppercase text-emerald-500 truncate">Completed Work</p>
                  <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                    {selectedStaffHistory.completed.length}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 min-w-0">
                  <p className="text-[10px] font-extrabold uppercase text-sky-500 truncate">Upcoming</p>
                  <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                    {selectedStaffHistory.upcoming.length}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 min-w-0">
                  <p className="text-[10px] font-extrabold uppercase text-rose-500 truncate">Cancelled</p>
                  <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                    {selectedStaffHistory.cancelled.length}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 min-w-0">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400 truncate">Agreed Charges</p>
                  <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-1 tabular-nums truncate">
                    ₹{selectedStaffHistory.totalAgreed.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 min-w-0">
                  <p className="text-[10px] font-extrabold uppercase text-emerald-500 truncate">Total Paid</p>
                  <p className="text-base sm:text-lg font-black text-emerald-600 mt-1 tabular-nums truncate">
                    ₹{selectedStaffHistory.totalPaid.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 min-w-0">
                  <p className="text-[10px] font-extrabold uppercase text-rose-500 truncate">Pending</p>
                  <p className="text-base sm:text-lg font-black text-rose-600 mt-1 tabular-nums truncate">
                    ₹{selectedStaffHistory.pendingBalance.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              {/* Admin Remarks Editor */}
              <StaffAdminRemarksCard
                staff={selectedStaff}
                onSave={remarks => handleSaveAdminRemarks(selectedStaff, remarks)}
              />

              {/* Work History Table */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 shadow-xs space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Complete Work History ({selectedStaffHistory.all.length})
                </h3>
                {selectedStaffHistory.all.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">
                    No tasks assigned to {selectedStaff.fullName} yet.
                  </p>
                ) : (
                  <>
                    {/* Mobile Card View */}
                    <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedStaffHistory.all.map(a => (
                        <div key={a.id} className="py-3 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono font-bold text-slate-900 dark:text-white">{a.assignmentCode}</span>
                              <span className="text-slate-400"> • </span>
                              <button
                                type="button"
                                onClick={() => onOpenTransferOrder(a.transferOrderDocId)}
                                className="font-bold text-amber-600 hover:underline cursor-pointer"
                              >
                                {a.transferOrderId}
                              </button>
                              <p className="text-[11px] text-slate-400 truncate">{a.studioName}</p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${getAssignmentStatusClass(
                                a.status
                              )}`}
                            >
                              {a.status}
                            </span>
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-200">{a.designation}</p>
                            <p className="text-[11px] text-slate-500">{a.specificTask}</p>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] text-slate-500">
                              {a.workDate || a.assignedDate}
                              {a.agreedCharge ? ` • ₹${a.agreedCharge.toLocaleString('en-IN')}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => setPaymentModalState({ assignment: a })}
                              className="px-3 py-1.5 min-h-[34px] rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300 text-[11px] font-bold cursor-pointer"
                            >
                              Pay
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table View */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase text-slate-400">
                            <th className="py-2.5 pr-3">Code</th>
                            <th className="py-2.5 pr-3">Order &amp; Studio</th>
                            <th className="py-2.5 pr-3">Role &amp; Task</th>
                            <th className="py-2.5 pr-3">Work Date</th>
                            <th className="py-2.5 pr-3">Status</th>
                            <th className="py-2.5 pr-3 text-right">Charges / Paid</th>
                            <th className="py-2.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {selectedStaffHistory.all.map(a => (
                            <tr key={a.id}>
                              <td className="py-3 pr-3 font-mono font-bold whitespace-nowrap">{a.assignmentCode}</td>
                              <td className="py-3 pr-3">
                                <button
                                  type="button"
                                  onClick={() => onOpenTransferOrder(a.transferOrderDocId)}
                                  className="font-bold text-amber-600 hover:underline cursor-pointer"
                                >
                                  {a.transferOrderId}
                                </button>
                                <p className="text-[11px] text-slate-400">{a.studioName}</p>
                              </td>
                              <td className="py-3 pr-3">
                                <p className="font-bold text-slate-800 dark:text-slate-200">
                                  {a.designation}
                                </p>
                                <p className="text-[11px] text-slate-500">{a.specificTask}</p>
                              </td>
                              <td className="py-3 pr-3 whitespace-nowrap">{a.workDate || a.assignedDate}</td>
                              <td className="py-3 pr-3">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border whitespace-nowrap ${getAssignmentStatusClass(
                                    a.status
                                  )}`}
                                >
                                  {a.status}
                                </span>
                              </td>
                              <td className="py-3 pr-3 text-right tabular-nums whitespace-nowrap">
                                {a.agreedCharge ? (
                                  <>
                                    <span className="font-bold">
                                      ₹{a.agreedCharge.toLocaleString('en-IN')}
                                    </span>
                                    <p className="text-[10px] text-emerald-600">
                                      Paid ₹{(a.paidCharge || 0).toLocaleString('en-IN')}
                                    </p>
                                  </>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => setPaymentModalState({ assignment: a })}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300 text-[11px] font-bold cursor-pointer"
                                >
                                  Pay
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Directory Search & Filter */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 flex flex-col sm:flex-row gap-3 justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={staffSearch}
                    onChange={e => setStaffSearch(e.target.value)}
                    placeholder="Search staff by name, code, mobile, or skill..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <select
                  value={staffCatFilter}
                  onChange={e => setStaffCatFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white"
                >
                  <option value="All">All Crew Teams</option>
                  {DESIGNATION_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {filteredStaffList.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-10 text-center space-y-3">
                  <Users className="h-10 w-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                    {staffMembers.length === 0
                      ? 'No studio staff or crew members added yet.'
                      : 'No staff profiles match your search.'}
                  </p>
                  <button
                    type="button"
                    onClick={openNewStaffForm}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>Add First Crew Member</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredStaffList.map(s => {
                    const activeCount = crewAssignments.filter(
                      a => a.staffId === s.id && a.status !== 'Completed' && a.status !== 'Cancelled'
                    ).length;
                    const completedCount = crewAssignments.filter(
                      a => a.staffId === s.id && a.status === 'Completed'
                    ).length;
                    return (
                      <div
                        key={s.id}
                        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-xs flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              {s.photoDataUrl ? (
                                <img
                                  src={s.photoDataUrl}
                                  alt={s.fullName}
                                  className="h-12 w-12 rounded-xl object-cover border border-slate-200"
                                />
                              ) : (
                                <div className="h-12 w-12 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center font-black text-base">
                                  {s.fullName.charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <h3 className="font-black text-sm text-slate-900 dark:text-white">
                                    {s.fullName}
                                  </h3>
                                  <span className="font-mono text-[10px] text-slate-400">
                                    {s.staffCode}
                                  </span>
                                </div>
                                <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                                  {s.primaryDesignation}
                                </p>
                              </div>
                            </div>

                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                s.status === 'Active'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                              }`}
                            >
                              {s.status}
                            </span>
                          </div>

                          {s.additionalSkills && s.additionalSkills.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {s.additionalSkills.map(sk => (
                                <span
                                  key={sk}
                                  className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                                >
                                  {sk}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl">
                            <div>
                              <span className="text-slate-400 block text-[10px]">Mobile</span>
                              <span className="font-bold">{s.mobile}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Compensation</span>
                              <span className="font-bold">
                                {s.paymentType}
                                {s.paymentRate ? ` • ₹${s.paymentRate.toLocaleString('en-IN')}` : ''}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Active Tasks</span>
                              <span className="font-black text-indigo-600 dark:text-indigo-400">
                                {activeCount}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Completed</span>
                              <span className="font-black text-emerald-600 dark:text-emerald-400">
                                {completedCount}
                              </span>
                            </div>
                          </div>

                          {s.loginEmail && (
                            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">Portal: {s.loginEmail}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setSelectedStaffId(s.id)}
                            className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-800 dark:text-white cursor-pointer"
                          >
                            Work History &amp; Profile
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditStaffForm(s)}
                            className="p-2 rounded-xl text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                            title="Edit Profile"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteStaffMember(s);
                              await onRefresh();
                            }}
                            className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            title="Delete Staff Profile"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* TAB 3: STAFF PAYMENTS */}
      {subTab === 'payments' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 min-w-0">
              <p className="text-[11px] font-extrabold uppercase text-slate-400 truncate">
                Total Payout Records
              </p>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                {staffPayments.length}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200/70 dark:border-emerald-900/40 p-4 min-w-0">
              <p className="text-[11px] font-extrabold uppercase text-emerald-600 truncate">
                Total Staff Paid
              </p>
              <p className="text-xl sm:text-2xl font-black text-emerald-600 mt-1 tabular-nums truncate">
                ₹
                {staffPayments
                  .reduce((s, p) => s + (p.paidAmount || 0), 0)
                  .toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200/70 dark:border-rose-900/40 p-4 min-w-0">
              <p className="text-[11px] font-extrabold uppercase text-rose-500 truncate">
                Pending Assignment Balances
              </p>
              <p className="text-xl sm:text-2xl font-black text-rose-600 mt-1 tabular-nums truncate">
                ₹
                {crewAssignments
                  .filter(a => a.status !== 'Cancelled')
                  .reduce((s, a) => s + (a.remainingCharge || 0), 0)
                  .toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-xs">
            {staffPayments.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <IndianRupee className="h-10 w-10 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  No staff payouts recorded yet.
                </p>
                <button
                  type="button"
                  onClick={() => setPaymentModalState({})}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Record First Staff Payment</span>
                </button>
              </div>
            ) : (
              <>
                {/* Mobile Card View */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {staffPayments.map(p => (
                    <div key={p.id} className="p-4 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono font-bold text-slate-900 dark:text-white">
                            {p.paymentCode} • {p.staffName}
                          </p>
                          <p className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                            {p.taskTitle || 'General Staff Compensation'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {p.paymentDate} • {p.chargeType} • {p.paymentMode}
                          </p>
                          {p.transferOrderId && (
                            <p className="text-[11px] text-amber-600 font-bold">{p.transferOrderId}</p>
                          )}
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <p className="font-extrabold text-emerald-600">
                            ₹{p.paidAmount.toLocaleString('en-IN')}
                          </p>
                          <p className="text-[11px] font-bold text-rose-600">
                            Rem: ₹{p.remainingBalance.toLocaleString('en-IN')}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          Agreed: ₹{p.agreedAmount.toLocaleString('en-IN')}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteStaffPayment(p);
                            await onRefresh();
                          }}
                          className="p-2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-500 cursor-pointer"
                          title="Delete Payment & Reconcile"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase text-slate-500">
                        <th className="py-3.5 px-4">Code</th>
                        <th className="py-3.5 px-4">Staff Member</th>
                        <th className="py-3.5 px-4">Assignment / Order</th>
                        <th className="py-3.5 px-4">Charge Type &amp; Mode</th>
                        <th className="py-3.5 px-4">Date</th>
                        <th className="py-3.5 px-4 text-right">Agreed</th>
                        <th className="py-3.5 px-4 text-right">Paid</th>
                        <th className="py-3.5 px-4 text-right">Remaining</th>
                        <th className="py-3.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {staffPayments.map(p => (
                        <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {p.paymentCode}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-800 dark:text-slate-200">
                            {p.staffName}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-700 dark:text-slate-300">
                              {p.taskTitle || 'General Staff Compensation'}
                            </p>
                            {p.transferOrderId && (
                              <p className="text-[11px] text-amber-600 font-bold">
                                {p.transferOrderId}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-bold">{p.chargeType}</span> • {p.paymentMode}
                            {p.syncedExpenseId && (
                              <span className="block text-[10px] text-emerald-600">
                                Synced to Expense Tracker
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">{p.paymentDate}</td>
                          <td className="py-3.5 px-4 text-right font-semibold tabular-nums whitespace-nowrap">
                            ₹{p.agreedAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3.5 px-4 text-right font-extrabold text-emerald-600 tabular-nums whitespace-nowrap">
                            ₹{p.paidAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-rose-600 tabular-nums whitespace-nowrap">
                            ₹{p.remainingBalance.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteStaffPayment(p);
                                await onRefresh();
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Delete Payment & Reconcile"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: DESIGNATIONS MANAGER */}
      {subTab === 'designations' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddDesignation}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-xs flex flex-col sm:flex-row items-end gap-3 text-xs"
          >
            <div className="flex-1 w-full">
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Custom Designation Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Colorist / LED Wall Operator / Crane Operator"
                value={newDesigName}
                onChange={e => setNewDesigName(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div className="w-full sm:w-64">
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Team Category
              </label>
              <select
                value={newDesigCat}
                onChange={e => setNewDesigCat(e.target.value as DesignationCategory)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
              >
                {DESIGNATION_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={desigBusy}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold cursor-pointer shrink-0"
            >
              + Add Designation
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {DESIGNATION_CATEGORIES.map(cat => {
              const items = designations.filter(d => d.category === cat);
              return (
                <div
                  key={cat}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-xs space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-extrabold border ${getCategoryColorClass(
                        cat
                      )}`}
                    >
                      {cat}
                    </span>
                    <span className="text-xs font-bold text-slate-400">{items.length} roles</span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {items.map(d => (
                      <div key={d.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        {renamingDesigId === d.id ? (
                          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                            <input
                              type="text"
                              value={renameValue}
                              onChange={e => setRenameValue(e.target.value)}
                              className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-indigo-400 bg-white dark:bg-slate-800 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleRenameDesignation(d)}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingDesigId(null)}
                              className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span
                                className={`font-bold break-words ${
                                  d.isActive
                                    ? 'text-slate-800 dark:text-slate-200'
                                    : 'text-slate-400 line-through'
                                }`}
                              >
                                {d.name}
                              </span>
                              {!d.isDefault && (
                                <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                  Custom
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingDesigId(d.id);
                                  setRenameValue(d.name);
                                }}
                                className="px-2.5 py-1.5 min-h-[32px] rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[11px] font-bold cursor-pointer"
                              >
                                Rename
                              </button>
                              <button
                                type="button"
                                disabled={desigBusy}
                                onClick={() => handleToggleDesignation(d)}
                                className={`px-2.5 py-1.5 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer ${
                                  d.isActive
                                    ? 'bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/30'
                                    : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-950/30'
                                }`}
                              >
                                {d.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ADD / EDIT STAFF PROFILE MODAL */}
      {showStaffForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveStaff}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4 shadow-2xl my-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
                <Award className="h-5 w-5 text-amber-500 shrink-0" />
                <span className="truncate">{editingStaff ? `Edit Staff Profile • ${editingStaff.staffCode}` : 'Add Staff / Crew Member'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowStaffForm(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rahul Verma"
                  value={sfName}
                  onChange={e => setSfName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="e.g. 9876543210"
                  value={sfMobile}
                  onChange={e => setSfMobile(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Primary Designation *
                </label>
                <select
                  required
                  value={sfPrimaryDesig}
                  onChange={e => setSfPrimaryDesig(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                >
                  {activeDesignations.map(d => (
                    <option key={d.id} value={d.name}>
                      {d.name} ({d.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Status
                  </label>
                  <select
                    value={sfStatus}
                    onChange={e => setSfStatus(e.target.value as StaffStatus)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Joining Date
                  </label>
                  <input
                    type="date"
                    value={sfJoinDate}
                    onChange={e => setSfJoinDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Payment Type
                </label>
                <select
                  value={sfPayType}
                  onChange={e => setSfPayType(e.target.value as StaffPaymentType)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                >
                  {PAYMENT_TYPES.map(pt => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Payment Rate ₹ (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="Leave blank if flexible"
                  value={sfPayRate}
                  onChange={e => setSfPayRate(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Staff Photo (Optional)
                </label>
                <div className="flex items-center gap-3">
                  {sfPhoto && (
                    <img
                      src={sfPhoto}
                      alt="Staff preview"
                      className="h-10 w-10 rounded-lg object-cover border border-slate-200"
                    />
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{sfPhoto ? 'Change Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {sfPhoto && (
                    <button
                      type="button"
                      onClick={() => setSfPhoto('')}
                      className="text-rose-500 text-[11px] font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Staff Portal Login Email (Optional)
                </label>
                <input
                  type="email"
                  placeholder="staff@gmail.com (for Crew Portal)"
                  value={sfLoginEmail}
                  onChange={e => setSfLoginEmail(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <label className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sfCanViewPayments}
                    onChange={e => setSfCanViewPayments(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>Allow staff to view their own payment history in Portal</span>
                </label>
              </div>
            </div>

            {/* Additional Skills Multi-Select */}
            <div className="text-xs">
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                Additional Skills / Secondary Designations (Select multiple)
              </label>
              <div className="max-h-36 overflow-y-auto p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex flex-wrap gap-1.5">
                {activeDesignations
                  .filter(d => d.name !== sfPrimaryDesig)
                  .map(d => {
                    const selected = sfSkills.includes(d.name);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => toggleSkill(d.name)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {selected ? '✓ ' : '+ '}
                        {d.name}
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Equipment owned, availability, address..."
                  value={sfNotes}
                  onChange={e => setSfNotes(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Admin Remarks
                </label>
                <textarea
                  rows={2}
                  placeholder="Performance feedback, punctuality, reliability notes..."
                  value={sfAdminRemarks}
                  onChange={e => setSfAdminRemarks(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowStaffForm(false)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sfSaving}
                className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {sfSaving ? 'Saving...' : editingStaff ? 'Update Staff Profile' : 'Save Staff Member'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* STAFF PORTAL ACCESS MODAL */}
      {portalModalStaff && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleProvisionPortal}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
                <KeyRound className="h-5 w-5 text-indigo-500 shrink-0" />
                <span className="truncate">Staff Portal Access • {portalModalStaff.fullName}</span>
              </h3>
              <button
                type="button"
                onClick={() => setPortalModalStaff(null)}
                className="p-1.5 text-slate-400 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Authorized staff can view only their own assignments and update their own work status. They cannot view other staff PII or studio financials.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Staff Login Email *
                </label>
                <input
                  type="email"
                  required
                  value={portalEmail}
                  onChange={e => setPortalEmail(e.target.value)}
                  placeholder="crew.member@gmail.com"
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Create Password (Optional — leave blank for Google Sign-In)
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={portalPassword}
                  onChange={e => setPortalPassword(e.target.value)}
                  placeholder="Min 6 characters to create email/password login"
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <label className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={portalCanViewPay}
                  onChange={e => setPortalCanViewPay(e.target.checked)}
                  className="accent-emerald-600"
                />
                <span className="text-slate-700 dark:text-slate-200 font-semibold">
                  Authorize this staff member to view their own payment records
                </span>
              </label>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPortalModalStaff(null)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={portalBusy}
                className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
              >
                {portalBusy ? 'Saving...' : 'Enable Portal Access'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PICK TRANSFER ORDER FOR NEW CREW ASSIGNMENT */}
      {assignOrderPickerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md max-h-[92vh] overflow-y-auto my-auto p-4 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Select Studio Transfer Order
              </h3>
              <button
                type="button"
                onClick={() => setAssignOrderPickerOpen(false)}
                className="p-1.5 text-slate-400 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2">
              {transferOrders.filter(o => o.status !== 'Cancelled').length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  No active Studio Transfer Orders found. Create a Transfer Order first.
                </p>
              ) : (
                transferOrders
                  .filter(o => o.status !== 'Cancelled')
                  .map(o => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        setAssignOrderPickerOpen(false);
                        setPickedOrderForAssign(o);
                      }}
                      className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-500 hover:bg-amber-50/40 dark:hover:bg-slate-800 transition-colors cursor-pointer text-xs"
                    >
                      <div className="flex items-center justify-between font-black text-slate-900 dark:text-white">
                        <span>{o.transferOrderId}</span>
                        <span className="text-amber-600">{o.deliveryDate}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                        {o.studioName} — {o.workTitle}
                      </p>
                    </button>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* CREW ASSIGNMENT MODAL (NEW OR EDIT/REASSIGN) */}
      {(pickedOrderForAssign || editingAssignment) && (
        <CrewAssignmentModal
          order={
            pickedOrderForAssign ||
            transferOrders.find(o => o.id === editingAssignment?.transferOrderDocId) || {
              id: editingAssignment!.transferOrderDocId,
              transferOrderId: editingAssignment!.transferOrderId,
              studioId: '',
              studioName: editingAssignment!.studioName,
              contactPerson: '',
              mobile: '',
              address: '',
              orderDate: editingAssignment!.assignedDate,
              workCategory: editingAssignment!.workType,
              workTitle: editingAssignment!.orderWorkTitle,
              workDescription: '',
              quantity: 1,
              deliveryDate: editingAssignment!.deadline || '',
              priority: 'Normal',
              files: [],
              totalAmount: 0,
              paidAmount: 0,
              remainingAmount: 0,
              status: 'In Progress',
              paymentStatus: 'Unpaid',
              createdAt: '',
              updatedAt: ''
            }
          }
          staffMembers={staffMembers}
          designations={designations}
          allAssignments={crewAssignments}
          editingAssignment={editingAssignment}
          onClose={() => {
            setPickedOrderForAssign(null);
            setEditingAssignment(null);
          }}
          onSaved={onRefresh}
        />
      )}

      {/* STAFF PAYMENT MODAL */}
      {paymentModalState && (
        <StaffPaymentModal
          staffMembers={staffMembers}
          assignments={crewAssignments}
          preselectedStaffId={paymentModalState.staffId}
          preselectedAssignment={paymentModalState.assignment}
          onClose={() => setPaymentModalState(null)}
          onSaved={onRefresh}
        />
      )}
    </div>
  );
}

function StaffAdminRemarksCard({
  staff,
  onSave
}: {
  staff: StaffMember;
  onSave: (remarks: string) => Promise<void>;
}) {
  const [remarks, setRemarks] = useState(staff.adminRemarks || '');
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    setRemarks(staff.adminRemarks || '');
  }, [staff.id, staff.adminRemarks]);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-xs space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <h3 className="font-black uppercase tracking-wider text-slate-500">Admin Remarks</h3>
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            await onSave(remarks);
            setSaving(false);
          }}
          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Remarks'}
        </button>
      </div>
      <textarea
        rows={2}
        value={remarks}
        onChange={e => setRemarks(e.target.value)}
        placeholder="Internal admin remarks on punctuality, output quality, gear care..."
        className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
      />
    </div>
  );
}
