import React, { useMemo, useState } from 'react';
import {
  Building2,
  UserPlus,
  Calendar,
  Briefcase,
  Upload,
  Plus,
  Trash2,
  IndianRupee,
  X,
  AlertCircle,
  Link as LinkIcon,
  Paperclip,
  Sparkles,
  Users,
  AlertTriangle,
  Save,
  CheckCircle2,
  Search,
  Phone,
  MapPin,
  User
} from 'lucide-react';
import {
  CrewAssignment,
  CrewChargeType,
  ExternalStudio,
  StaffDesignation,
  StaffMember,
  TransferCrewRoleNeed,
  TransferFileCategory,
  TransferOrder,
  TransferOrderEvent,
  TransferOrderFileRef,
  TransferOrderPayment,
  TransferOrderPriority,
  TransferPaymentMode,
  TransferServiceItem,
  TransferWorkRequirement,
  TransferWorkStatus
} from '../types';
import {
  addCrewAssignment,
  addTransferOrder,
  addTransferOrderEvent,
  addTransferWorkRequirement,
  deleteTransferOrderEvent,
  deleteTransferWorkRequirement,
  evaluateOperatorForSlot,
  findCrewScheduleConflicts,
  getAssignmentOrderDocId,
  getAssignmentOrderNumber,
  syncTransferOrderCountsAndTotals,
  updateTransferOrder,
  updateTransferOrderEvent,
  updateTransferWorkRequirement
} from '../dbService';
import { CREW_CHARGE_TYPES, CREW_WORK_TYPES, getAssignmentStatusClass } from './crew/CrewShared';
import { TRANSFER_WORK_STATUSES, getTransferWorkStatusClass } from './transfer/transferUtils';
import StudioRegistrationForm from './studio/StudioRegistrationForm';

interface DraftEventRow {
  localId: string;
  existingId?: string;
  eventName: string;
  eventDate: string;
  reportingTime: string;
  endTime: string;
  venue: string;
  location: string;
  instructions: string;
}

interface DraftWorkReqRow {
  localId: string;
  existingId?: string;
  eventLocalId: string; // '' for Non-Event
  workCategory: string;
  serviceName: string;
  workDescription: string;
  quantity: number;
  requiredPeople: number;
  crewRequirements: TransferCrewRoleNeed[];
  eventDate: string;
  reportingTime: string;
  startTime: string;
  endTime: string;
  venue: string;
  location: string;
  deliveryDeadline: string;
  specialInstructions: string;
  priceInput: string;
  notes: string;
  status: TransferWorkStatus;
}

interface DraftCrewRow {
  localId: string;
  requirementLocalId: string;
  staffId: string;
  designation: string;
  workType: string;
  specificTask: string;
  workDate: string;
  shift: string;
  reportingTime: string;
  startTime: string;
  endTime: string;
  workLocation: string;
  deadline: string;
  specialInstructions: string;
  chargeType: CrewChargeType;
  agreedCharge: string;
}

interface TransferOrderFormProps {
  externalStudios: ExternalStudio[];
  existingOrders: TransferOrder[];
  editingOrder?: TransferOrder | null;
  preselectedStudioId?: string;
  serviceCatalog?: TransferServiceItem[];
  existingEvents?: TransferOrderEvent[];
  existingRequirements?: TransferWorkRequirement[];
  staffMembers?: StaffMember[];
  designations?: StaffDesignation[];
  allCrewAssignments?: CrewAssignment[];
  onClose: () => void;
  onStudioCreated?: (studio: ExternalStudio) => Promise<void> | void;
  onSaved: (result: { order: TransferOrder | null; initialPayment?: TransferOrderPayment }) => void;
}

const FILE_CATEGORIES: TransferFileCategory[] = [
  'Customer Photos',
  'Video Files',
  'PSD / CDR / PDF Files',
  'Reference Images',
  'Other Documents'
];

const PAYMENT_MODES: TransferPaymentMode[] = ['Cash', 'UPI', 'Bank Transfer', 'Other'];

const FALLBACK_CATEGORIES = [
  'Photography',
  'Videography',
  'Crew & Technical Services',
  'Editing & Designing',
  'Printing & Products'
];

function detectFileCategory(fileName: string, mimeType: string): TransferFileCategory {
  const lowerName = fileName.toLowerCase();
  if (
    lowerName.endsWith('.psd') ||
    lowerName.endsWith('.cdr') ||
    lowerName.endsWith('.pdf') ||
    lowerName.endsWith('.ai') ||
    lowerName.endsWith('.eps')
  ) {
    return 'PSD / CDR / PDF Files';
  }
  if (mimeType.startsWith('video/') || /\.(mp4|mov|avi|mkv|mts|m4v)$/.test(lowerName)) {
    return 'Video Files';
  }
  if (mimeType.startsWith('image/') || /\.(jpg|jpeg|png|webp|raw|cr2|nef|arw)$/.test(lowerName)) {
    return lowerName.includes('ref') || lowerName.includes('sample')
      ? 'Reference Images'
      : 'Customer Photos';
  }
  return 'Other Documents';
}

function readSmallImagePreview(file: File): Promise<string> {
  return new Promise(resolve => {
    if (!file.type.startsWith('image/') || file.size > 4000000) {
      resolve('');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 280;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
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
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        resolve(dataUrl.length <= 150000 ? dataUrl : '');
      };
      img.onerror = () => resolve('');
      img.src = String(reader.result || '');
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

export default function TransferOrderForm({
  externalStudios,
  existingOrders,
  editingOrder,
  preselectedStudioId,
  serviceCatalog = [],
  existingEvents = [],
  existingRequirements = [],
  staffMembers = [],
  designations = [],
  allCrewAssignments = [],
  onClose,
  onStudioCreated,
  onSaved
}: TransferOrderFormProps) {
  const todayStr = new Date().toISOString().split('T')[0];
  const isEditing = Boolean(editingOrder);

  const activeCatalog = useMemo(
    () => serviceCatalog.filter(s => s.isActive),
    [serviceCatalog]
  );

  const catalogCategories = useMemo(() => {
    const set = new Set<string>();
    activeCatalog.forEach(s => set.add(s.categoryName));
    if (set.size === 0) {
      FALLBACK_CATEGORIES.forEach(c => set.add(c));
    }
    return Array.from(set);
  }, [activeCatalog]);

  const previewTransferOrderId = useMemo(() => {
    if (editingOrder) return editingOrder.transferOrderId;
    const year = new Date().getFullYear();
    const prefix = `STO-${year}-`;
    const nums = existingOrders
      .filter(o => o.transferOrderId?.startsWith(prefix))
      .map(o => parseInt(o.transferOrderId.split('-').pop() || '', 10))
      .filter(n => !isNaN(n));
    const nextNum = nums.length > 0 ? Math.max(...nums) + 1 : 1;
    return `${prefix}${String(nextNum).padStart(3, '0')}`;
  }, [editingOrder, existingOrders]);

  const [extraCreatedStudios, setExtraCreatedStudios] = useState<ExternalStudio[]>([]);
  const [studioSearch, setStudioSearch] = useState('');
  const [showRegisterStudioModal, setShowRegisterStudioModal] = useState(false);

  const mergedStudios = useMemo(() => {
    const map = new Map<string, ExternalStudio>();
    externalStudios.forEach(s => map.set(s.id, s));
    extraCreatedStudios.forEach(s => {
      if (!map.has(s.id)) map.set(s.id, s);
    });
    return Array.from(map.values());
  }, [externalStudios, extraCreatedStudios]);

  const initialStudio = useMemo(() => {
    if (editingOrder) return mergedStudios.find(s => s.id === editingOrder.studioId) || null;
    if (preselectedStudioId) return mergedStudios.find(s => s.id === preselectedStudioId) || null;
    return null;
  }, [editingOrder, mergedStudios, preselectedStudioId]);

  // SECTION 1: Registered Partner Studio & Order Dates
  const [selectedStudioId, setSelectedStudioId] = useState(
    editingOrder?.studioId || preselectedStudioId || ''
  );
  const selectedStudioRecord = useMemo(
    () => mergedStudios.find(s => s.id === selectedStudioId) || null,
    [mergedStudios, selectedStudioId]
  );

  const selectableStudios = useMemo(() => {
    const q = studioSearch.trim().toLowerCase();
    return mergedStudios.filter(st => {
      const isActive = st.status !== 'Inactive';
      const isCurrentlySelected = st.id === selectedStudioId;
      if (!isActive && !isCurrentlySelected) return false;
      if (!q) return true;
      const hay = [
        st.studioCode,
        st.studioName,
        st.ownerName || '',
        st.contactPerson,
        st.mobile,
        st.whatsapp || '',
        st.city || '',
        st.address
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [mergedStudios, studioSearch, selectedStudioId]);

  const [studioName, setStudioName] = useState(
    initialStudio?.studioName || editingOrder?.studioName || ''
  );
  const [contactPerson, setContactPerson] = useState(
    initialStudio?.contactPerson || editingOrder?.contactPerson || ''
  );
  const [mobile, setMobile] = useState(initialStudio?.mobile || editingOrder?.mobile || '');
  const [address, setAddress] = useState(initialStudio?.address || editingOrder?.address || '');
  const [studioNotes, setStudioNotes] = useState(
    initialStudio?.notes || editingOrder?.studioNotes || ''
  );
  const [orderDate, setOrderDate] = useState(editingOrder?.orderDate || todayStr);
  const [deliveryDate, setDeliveryDate] = useState(editingOrder?.deliveryDate || todayStr);
  const [priority, setPriority] = useState<TransferOrderPriority>(editingOrder?.priority || 'Normal');
  const [referenceNumber, setReferenceNumber] = useState(editingOrder?.referenceNumber || '');
  const [workTitle, setWorkTitle] = useState(editingOrder?.workTitle || '');
  const [workDescription, setWorkDescription] = useState(editingOrder?.workDescription || '');

  // SECTION 2: Event / Function Details
  const initialOrderEvents = useMemo(
    () =>
      editingOrder
        ? existingEvents.filter(ev => ev.transferOrderDocId === editingOrder.id)
        : [],
    [editingOrder, existingEvents]
  );

  const [draftEvents, setDraftEvents] = useState<DraftEventRow[]>(() =>
    initialOrderEvents.map(ev => ({
      localId: ev.id,
      existingId: ev.id,
      eventName: ev.eventName,
      eventDate: ev.eventDate,
      reportingTime: ev.reportingTime || '',
      endTime: ev.endTime || '',
      venue: ev.venue || '',
      location: ev.location || '',
      instructions: ev.instructions || ''
    }))
  );
  const [deletedEventIds, setDeletedEventIds] = useState<string[]>([]);

  // SECTION 3 & 4: Work Requirements & Crew Requirements
  const initialOrderReqs = useMemo(
    () =>
      editingOrder
        ? existingRequirements.filter(r => r.transferOrderDocId === editingOrder.id)
        : [],
    [editingOrder, existingRequirements]
  );

  const defaultCat = catalogCategories[0] || 'Photography';
  const defaultService =
    activeCatalog.find(s => s.categoryName === defaultCat)?.serviceName ||
    'Traditional Photography';

  const makeBlankRequirement = (cat = defaultCat, svc = defaultService): DraftWorkReqRow => ({
    localId: `tmp_req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    eventLocalId: '',
    workCategory: cat,
    serviceName: svc,
    workDescription: '',
    quantity: 1,
    requiredPeople: 0,
    crewRequirements: [],
    eventDate: '',
    reportingTime: '',
    startTime: '',
    endTime: '',
    venue: '',
    location: '',
    deliveryDeadline: deliveryDate || todayStr,
    specialInstructions: '',
    priceInput: '',
    notes: '',
    status: 'Pending'
  });

  const [draftReqs, setDraftReqs] = useState<DraftWorkReqRow[]>(() => {
    if (initialOrderReqs.length > 0) {
      return initialOrderReqs.map(r => ({
        localId: r.id,
        existingId: r.id,
        eventLocalId: r.eventId || '',
        workCategory: r.workCategory,
        serviceName: r.serviceName,
        workDescription: r.workDescription || '',
        quantity: r.quantity || 1,
        requiredPeople: r.requiredPeople || 0,
        crewRequirements: (r.crewRequirements || []).map(cr => ({ ...cr })),
        eventDate: r.eventDate || '',
        reportingTime: r.reportingTime || '',
        startTime: r.startTime || '',
        endTime: r.endTime || '',
        venue: r.venue || '',
        location: r.location || '',
        deliveryDeadline: r.deliveryDeadline || '',
        specialInstructions: r.specialInstructions || '',
        priceInput: r.price !== undefined ? String(r.price) : '',
        notes: r.notes || '',
        status: r.status || 'Pending'
      }));
    }
    if (editingOrder) {
      // Preserve legacy single-category transfer order cleanly into 1 editable requirement
      return [
        {
          localId: `tmp_req_${Date.now()}`,
          eventLocalId: '',
          workCategory: editingOrder.workCategory || defaultCat,
          serviceName: editingOrder.workTitle || defaultService,
          workDescription: editingOrder.workDescription || '',
          quantity: editingOrder.quantity || 1,
          requiredPeople: 0,
          crewRequirements: [],
          eventDate: '',
          reportingTime: '',
          startTime: '',
          endTime: '',
          venue: '',
          location: '',
          deliveryDeadline: editingOrder.deliveryDate || todayStr,
          specialInstructions: '',
          priceInput: editingOrder.totalAmount > 0 ? String(editingOrder.totalAmount) : '',
          notes: '',
          status:
            editingOrder.status === 'Delivered'
              ? 'Delivered'
              : editingOrder.status === 'Ready'
              ? 'Completed'
              : editingOrder.status === 'In Progress'
              ? 'In Progress'
              : 'Pending'
        }
      ];
    }
    return [makeBlankRequirement()];
  });
  const [deletedReqIds, setDeletedReqIds] = useState<string[]>([]);

  // SECTION 5: Operator / Crew Assignment
  const [draftCrewRows, setDraftCrewRows] = useState<DraftCrewRow[]>([]);

  const activeStaff = useMemo(
    () => staffMembers.filter(s => s.status === 'Active'),
    [staffMembers]
  );

  const activeDesignations = useMemo(
    () => designations.filter(d => d.isActive),
    [designations]
  );

  const existingOrderCrew = useMemo(
    () =>
      editingOrder
        ? allCrewAssignments.filter(a => getAssignmentOrderDocId(a) === editingOrder.id)
        : [],
    [editingOrder, allCrewAssignments]
  );

  // SECTION 6: Pricing & Payments
  const calculatedWorkCharges = useMemo(
    () =>
      Math.round(
        draftReqs
          .filter(r => r.status !== 'Cancelled')
          .reduce((sum, r) => sum + Math.max(0, Number(r.priceInput) || 0), 0) * 100
      ) / 100,
    [draftReqs]
  );

  const [discountInput, setDiscountInput] = useState<string>(
    editingOrder?.discount !== undefined && editingOrder.discount > 0
      ? String(editingOrder.discount)
      : ''
  );
  const [autoSyncTotal, setAutoSyncTotal] = useState<boolean>(
    !editingOrder || calculatedWorkCharges > 0
  );
  const [manualTotalInput, setManualTotalInput] = useState<string>(
    editingOrder ? String(editingOrder.totalAmount) : ''
  );
  const [advanceInput, setAdvanceInput] = useState('');
  const [paymentMode, setPaymentMode] = useState<TransferPaymentMode>('Cash');
  const [paymentDate, setPaymentDate] = useState(todayStr);
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  // SECTION 7: Notes & Attachments
  const [files, setFiles] = useState<TransferOrderFileRef[]>(editingOrder?.files || []);
  const [fileNotes, setFileNotes] = useState(editingOrder?.fileNotes || '');
  const [internalNotes, setInternalNotes] = useState(editingOrder?.internalNotes || '');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const numericDiscount = Math.max(0, Number(discountInput) || 0);
  const autoNetTotal = Math.max(
    0,
    Math.round((calculatedWorkCharges - numericDiscount) * 100) / 100
  );
  const numericTotal =
    autoSyncTotal && calculatedWorkCharges > 0
      ? autoNetTotal
      : Math.max(0, Number(manualTotalInput) || 0);
  const numericAdvance = isEditing
    ? editingOrder?.paidAmount || 0
    : Math.max(0, Number(advanceInput) || 0);
  const calculatedRemaining = Math.max(
    0,
    Math.round((numericTotal - numericAdvance) * 100) / 100
  );

  // Studio Selection Handler
  const handleSelectStudio = (studioId: string, overrideRecord?: ExternalStudio) => {
    setSelectedStudioId(studioId);
    const st = overrideRecord || mergedStudios.find(s => s.id === studioId);
    if (st) {
      setStudioName(st.studioName);
      setContactPerson(st.contactPerson || st.ownerName || '');
      setMobile(st.mobile || '');
      setAddress([st.address, st.city].filter(Boolean).join(', '));
      setStudioNotes(st.notes || '');
    } else if (!isEditing) {
      setStudioName('');
      setContactPerson('');
      setMobile('');
      setAddress('');
      setStudioNotes('');
    }
  };

  // Event Handlers
  const addEventRow = () => {
    setDraftEvents(prev => [
      ...prev,
      {
        localId: `tmp_evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        eventName: '',
        eventDate: orderDate || todayStr,
        reportingTime: '',
        endTime: '',
        venue: '',
        location: '',
        instructions: ''
      }
    ]);
  };

  const updateEventRow = (localId: string, field: keyof DraftEventRow, value: string) => {
    setDraftEvents(prev =>
      prev.map(ev => (ev.localId === localId ? { ...ev, [field]: value } : ev))
    );
    // Keep linked requirements' event dates/venues synced if still matching or empty
    if (field === 'eventDate' || field === 'venue' || field === 'location' || field === 'reportingTime' || field === 'endTime') {
      setDraftReqs(prev =>
        prev.map(r => {
          if (r.eventLocalId !== localId) return r;
          if (!r[field]) {
            return { ...r, [field]: value };
          }
          return r;
        })
      );
    }
  };

  const removeEventRow = (ev: DraftEventRow) => {
    if (ev.existingId) {
      setDeletedEventIds(prev => [...prev, ev.existingId!]);
    }
    setDraftEvents(prev => prev.filter(x => x.localId !== ev.localId));
    setDraftReqs(prev =>
      prev.map(r => (r.eventLocalId === ev.localId ? { ...r, eventLocalId: '' } : r))
    );
  };

  // Work Requirement Handlers
  const servicesForCategory = (catName: string): string[] => {
    const items = activeCatalog.filter(s => s.categoryName === catName).map(s => s.serviceName);
    return items.length > 0 ? items : [];
  };

  const addWorkReqRow = () => {
    setDraftReqs(prev => [...prev, makeBlankRequirement()]);
  };

  const updateWorkReq = (localId: string, patch: Partial<DraftWorkReqRow>) => {
    setDraftReqs(prev =>
      prev.map(r => {
        if (r.localId !== localId) return r;
        const updated = { ...r, ...patch };
        if (patch.workCategory && patch.workCategory !== r.workCategory) {
          const svcs = servicesForCategory(patch.workCategory);
          if (svcs.length > 0 && !svcs.includes(updated.serviceName)) {
            updated.serviceName = svcs[0];
          }
        }
        if (patch.eventLocalId !== undefined) {
          const ev = draftEvents.find(e => e.localId === patch.eventLocalId);
          if (ev) {
            if (!updated.eventDate) updated.eventDate = ev.eventDate;
            if (!updated.reportingTime) updated.reportingTime = ev.reportingTime;
            if (!updated.endTime) updated.endTime = ev.endTime;
            if (!updated.venue) updated.venue = ev.venue;
            if (!updated.location) updated.location = ev.location;
          }
        }
        return updated;
      })
    );
  };

  const removeWorkReq = (req: DraftWorkReqRow) => {
    if (req.existingId) {
      setDeletedReqIds(prev => [...prev, req.existingId!]);
    }
    setDraftReqs(prev => prev.filter(r => r.localId !== req.localId));
    setDraftCrewRows(prev =>
      prev.map(c => (c.requirementLocalId === req.localId ? { ...c, requirementLocalId: '' } : c))
    );
  };

  // Crew Role Needs per Requirement
  const addRoleNeedToReq = (reqLocalId: string) => {
    const defaultRole = activeDesignations[0]?.name || 'Traditional Photographer';
    setDraftReqs(prev =>
      prev.map(r => {
        if (r.localId !== reqLocalId) return r;
        const nextRoles = [
          ...r.crewRequirements,
          {
            id: `role_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            designation: defaultRole,
            count: 1
          }
        ];
        const sumCount = nextRoles.reduce((s, item) => s + item.count, 0);
        return {
          ...r,
          crewRequirements: nextRoles,
          requiredPeople: Math.max(r.requiredPeople, sumCount)
        };
      })
    );
  };

  const updateRoleNeed = (
    reqLocalId: string,
    roleId: string,
    patch: Partial<TransferCrewRoleNeed>
  ) => {
    setDraftReqs(prev =>
      prev.map(r => {
        if (r.localId !== reqLocalId) return r;
        const nextRoles = r.crewRequirements.map(role =>
          role.id === roleId ? { ...role, ...patch } : role
        );
        const sumCount = nextRoles.reduce((s, item) => s + (Number(item.count) || 0), 0);
        return {
          ...r,
          crewRequirements: nextRoles,
          requiredPeople: sumCount
        };
      })
    );
  };

  const removeRoleNeed = (reqLocalId: string, roleId: string) => {
    setDraftReqs(prev =>
      prev.map(r => {
        if (r.localId !== reqLocalId) return r;
        const nextRoles = r.crewRequirements.filter(role => role.id !== roleId);
        const sumCount = nextRoles.reduce((s, item) => s + (Number(item.count) || 0), 0);
        return {
          ...r,
          crewRequirements: nextRoles,
          requiredPeople: sumCount
        };
      })
    );
  };

  // Operator Assignment Handlers (Section 5)
  const addDraftCrewRow = (prelinkedReqLocalId = '') => {
    const req = draftReqs.find(r => r.localId === prelinkedReqLocalId) || draftReqs[0];
    const ev = req?.eventLocalId ? draftEvents.find(e => e.localId === req.eventLocalId) : undefined;
    setDraftCrewRows(prev => [
      ...prev,
      {
        localId: `crew_draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        requirementLocalId: req?.localId || '',
        staffId: '',
        designation: req?.crewRequirements?.[0]?.designation || '',
        workType: req?.workCategory || 'Photography',
        specificTask: req ? `${req.serviceName}${ev?.eventName ? ` — ${ev.eventName}` : ''}` : workTitle || '',
        workDate: req?.eventDate || ev?.eventDate || orderDate || todayStr,
        shift: '',
        reportingTime: req?.reportingTime || ev?.reportingTime || '',
        startTime: req?.startTime || '',
        endTime: req?.endTime || ev?.endTime || '',
        workLocation: [req?.venue || ev?.venue, req?.location || ev?.location].filter(Boolean).join(', '),
        deadline: req?.deliveryDeadline || deliveryDate || '',
        specialInstructions: req?.specialInstructions || '',
        chargeType: 'Per Event',
        agreedCharge: ''
      }
    ]);
  };

  const updateDraftCrewRow = (localId: string, field: keyof DraftCrewRow, value: string) => {
    setDraftCrewRows(prev =>
      prev.map(row => {
        if (row.localId !== localId) return row;
        if (field === 'requirementLocalId') {
          const req = draftReqs.find(r => r.localId === value);
          const ev = req?.eventLocalId
            ? draftEvents.find(e => e.localId === req.eventLocalId)
            : undefined;
          return {
            ...row,
            requirementLocalId: value,
            workType: req?.workCategory || row.workType,
            specificTask: req
              ? `${req.serviceName}${ev?.eventName ? ` — ${ev.eventName}` : ''}`
              : row.specificTask,
            workDate: req?.eventDate || ev?.eventDate || row.workDate,
            reportingTime: req?.reportingTime || ev?.reportingTime || row.reportingTime,
            startTime: req?.startTime || row.startTime,
            endTime: req?.endTime || ev?.endTime || row.endTime,
            workLocation:
              [req?.venue || ev?.venue, req?.location || ev?.location].filter(Boolean).join(', ') ||
              row.workLocation,
            deadline: req?.deliveryDeadline || row.deadline
          };
        }
        if (field === 'staffId') {
          const staff = staffMembers.find(s => s.id === value);
          const nextChargeType: CrewChargeType =
            staff &&
            (staff.paymentType === 'Per Event' ||
              staff.paymentType === 'Per Day' ||
              staff.paymentType === 'Per Work')
              ? staff.paymentType
              : row.chargeType;
          return {
            ...row,
            staffId: value,
            designation: staff ? staff.primaryDesignation : row.designation,
            chargeType: nextChargeType,
            agreedCharge:
              !row.agreedCharge && staff?.paymentRate && staff.paymentRate > 0
                ? String(staff.paymentRate)
                : row.agreedCharge
          };
        }
        return { ...row, [field]: value };
      })
    );
  };

  const removeDraftCrewRow = (localId: string) => {
    setDraftCrewRows(prev => prev.filter(r => r.localId !== localId));
  };

  // Files Handlers
  const handleFilePicker = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const remainingSlots = Math.max(0, 30 - files.length);
    const pickedFiles: File[] = Array.from<File>(fileList).slice(0, remainingSlots);

    const newRefs: TransferOrderFileRef[] = [];
    for (const f of pickedFiles) {
      const cat = detectFileCategory(f.name, f.type);
      const currentThumbCount =
        files.filter(x => Boolean(x.previewDataUrl)).length +
        newRefs.filter(x => Boolean(x.previewDataUrl)).length;
      const previewDataUrl = currentThumbCount < 4 ? await readSmallImagePreview(f) : '';

      newRefs.push({
        id: `file_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        category: cat,
        fileName: f.name,
        fileType: f.type || 'file',
        fileSize: f.size,
        fileUrl: '',
        previewDataUrl,
        notes: '',
        addedAt: new Date().toISOString()
      });
    }

    setFiles(prev => [...prev, ...newRefs]);
    e.target.value = '';
  };

  const addManualFileRow = () => {
    if (files.length >= 30) return;
    setFiles(prev => [
      ...prev,
      {
        id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        category: 'Customer Photos',
        fileName: '',
        fileType: 'reference',
        fileSize: 0,
        fileUrl: '',
        notes: '',
        addedAt: new Date().toISOString()
      }
    ]);
  };

  const updateFileRow = (idx: number, field: keyof TransferOrderFileRef, val: string) => {
    setFiles(prev => prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item)));
  };

  const removeFileRow = (idx: number) => {
    setFiles(prev => prev.filter((_, i) => i !== idx));
  };

  const persistOrder = async (asDraft: boolean) => {
    setError(null);

    if (!selectedStudioId && !isEditing) {
      setError('Please select a registered Partner Studio or click "Register New Studio" first.');
      return;
    }
    if (!studioName.trim()) {
      setError('Please select a valid Partner Studio.');
      return;
    }

    for (let i = 0; i < draftEvents.length; i++) {
      const ev = draftEvents[i];
      if (!ev.eventName.trim() || !ev.eventDate.trim()) {
        setError(`Event #${i + 1}: Event Name and Event Date are required (or remove the empty row).`);
        return;
      }
    }

    const activeReqs = draftReqs.filter(r => r.workCategory.trim() || r.serviceName.trim());
    if (!asDraft && activeReqs.length === 0 && !workTitle.trim()) {
      setError('Please add at least one Work Requirement or enter a Work Title.');
      return;
    }

    for (let i = 0; i < activeReqs.length; i++) {
      const r = activeReqs[i];
      if (!r.workCategory.trim() || !r.serviceName.trim()) {
        setError(`Work Requirement #${i + 1}: Work Category and Service Name are required.`);
        return;
      }
    }

    if (!asDraft && !deliveryDate) {
      setError('Please select a Delivery Date.');
      return;
    }

    if (!asDraft && (!numericTotal || numericTotal <= 0)) {
      setError(
        'Total Order Amount must be greater than ₹0 (add requirement prices or enter Final Amount, or click "Save as Draft").'
      );
      return;
    }

    if (!isEditing && numericAdvance > numericTotal + 0.01) {
      setError('Advance Received cannot exceed Total Order Amount.');
      return;
    }

    if (isEditing && editingOrder && numericTotal < editingOrder.paidAmount) {
      setError(
        `Total Order Amount cannot be less than already paid ₹${editingOrder.paidAmount.toLocaleString('en-IN')}.`
      );
      return;
    }

    for (let i = 0; i < draftCrewRows.length; i++) {
      const row = draftCrewRows[i];
      if (!row.staffId) {
        setError(`Operator Row #${i + 1}: Please select a Staff Member or remove the empty row.`);
        return;
      }
      if (!row.designation.trim()) {
        setError(`Operator Row #${i + 1}: Please select a Designation / Responsibility.`);
        return;
      }
      if (!row.specificTask.trim()) {
        setError(`Operator Row #${i + 1}: Please enter the Specific Task.`);
        return;
      }
    }

    // Derive parent order summary fields seamlessly from requirements when not manually typed
    const uniqueCats = Array.from<string>(
      new Set(activeReqs.map(r => r.workCategory).filter(Boolean))
    );
    const derivedCategory =
      uniqueCats.length === 1
        ? uniqueCats[0]
        : uniqueCats.length > 1
        ? 'Multi-Service Order'
        : asDraft
        ? 'Draft / Pending'
        : 'Other';
    const derivedTitle =
      workTitle.trim() ||
      (activeReqs.length === 1
        ? activeReqs[0].serviceName
        : activeReqs.length > 1
        ? `${activeReqs.length} Services (${activeReqs
            .slice(0, 2)
            .map(r => r.serviceName)
            .join(', ')}${activeReqs.length > 2 ? '...' : ''})`
        : asDraft
        ? 'Draft Transfer Order'
        : 'Studio Transfer Work');
    const derivedQty = Math.max(
      1,
      activeReqs.reduce((s, r) => s + (Number(r.quantity) || 1), 0)
    );
    const validFiles = files.filter(
      f => f.fileName.trim() !== '' || (f.fileUrl || '').trim() !== ''
    );

    setLoading(true);
    try {
      let savedOrderDocId = '';
      let savedOrderCode = '';
      let savedStudioId = selectedStudioId || editingOrder?.studioId || '';
      let savedStudioName = studioName.trim();
      let resultOrder: TransferOrder | null = null;
      let resultInitialPayment: TransferOrderPayment | undefined;

      if (isEditing && editingOrder) {
        await updateTransferOrder(editingOrder.id, {
          studioId: savedStudioId,
          studioName: savedStudioName,
          contactPerson,
          mobile,
          address,
          studioNotes,
          orderDate,
          workCategory: derivedCategory,
          workTitle: derivedTitle,
          workDescription,
          quantity: derivedQty,
          deliveryDate: deliveryDate || orderDate,
          priority,
          referenceNumber,
          files: validFiles,
          fileNotes,
          workChargesTotal: calculatedWorkCharges,
          discount: numericDiscount,
          isDraft: asDraft,
          eventsCount: draftEvents.length,
          requirementsCount: activeReqs.length,
          totalAmount: numericTotal,
          internalNotes
        });
        savedOrderDocId = editingOrder.id;
        savedOrderCode = editingOrder.transferOrderId;
        resultOrder = {
          ...editingOrder,
          studioName: savedStudioName,
          workCategory: derivedCategory,
          workTitle: derivedTitle,
          totalAmount: numericTotal,
          isDraft: asDraft
        };
      } else {
        const res = await addTransferOrder({
          studioId: selectedStudioId,
          createNewStudio: false,
          studioName: savedStudioName,
          contactPerson,
          mobile,
          address,
          studioNotes,
          orderDate,
          workCategory: derivedCategory,
          workTitle: derivedTitle,
          workDescription,
          quantity: derivedQty,
          deliveryDate: deliveryDate || orderDate,
          priority,
          referenceNumber,
          files: validFiles,
          fileNotes,
          workChargesTotal: calculatedWorkCharges,
          discount: numericDiscount,
          isDraft: asDraft,
          eventsCount: draftEvents.length,
          requirementsCount: activeReqs.length,
          totalAmount: numericTotal,
          advanceReceived: numericAdvance,
          paymentMode,
          paymentDate,
          paymentReference,
          paymentNotes,
          internalNotes
        });
        savedOrderDocId = res.order.id;
        savedOrderCode = res.order.transferOrderId;
        savedStudioId = res.order.studioId;
        savedStudioName = res.order.studioName;
        resultOrder = res.order;
        resultInitialPayment = res.initialPayment;
      }

      // 1. Delete removed child records (edit mode)
      for (const delEvId of deletedEventIds) {
        await deleteTransferOrderEvent(delEvId);
      }
      for (const delReqId of deletedReqIds) {
        await deleteTransferWorkRequirement(delReqId);
      }

      // 2. Save Events and build map: localId -> { id, eventName }
      const eventIdMap = new Map<string, { id: string; eventName: string }>();
      for (let i = 0; i < draftEvents.length; i++) {
        const ev = draftEvents[i];
        if (ev.existingId) {
          await updateTransferOrderEvent(ev.existingId, {
            eventName: ev.eventName,
            eventDate: ev.eventDate,
            reportingTime: ev.reportingTime,
            endTime: ev.endTime,
            venue: ev.venue,
            location: ev.location,
            instructions: ev.instructions,
            sortOrder: i + 1
          });
          eventIdMap.set(ev.localId, { id: ev.existingId, eventName: ev.eventName.trim() });
        } else {
          const createdEv = await addTransferOrderEvent({
            transferOrderDocId: savedOrderDocId,
            transferOrderId: savedOrderCode,
            studioId: savedStudioId,
            studioName: savedStudioName,
            eventName: ev.eventName,
            eventDate: ev.eventDate,
            reportingTime: ev.reportingTime,
            endTime: ev.endTime,
            venue: ev.venue,
            location: ev.location,
            instructions: ev.instructions,
            sortOrder: i + 1
          });
          eventIdMap.set(ev.localId, { id: createdEv.id, eventName: createdEv.eventName });
        }
      }

      // 3. Save Work Requirements and build map: localId -> { id, eventId, eventName }
      const reqIdMap = new Map<string, { id: string; eventId?: string; eventName?: string }>();
      for (const r of activeReqs) {
        const resolvedEv = r.eventLocalId ? eventIdMap.get(r.eventLocalId) : undefined;
        const parsedPrice =
          r.priceInput.trim() !== '' && !isNaN(Number(r.priceInput))
            ? Math.max(0, Number(r.priceInput))
            : null;

        if (r.existingId) {
          await updateTransferWorkRequirement(r.existingId, {
            eventId: resolvedEv ? resolvedEv.id : null,
            eventName: resolvedEv ? resolvedEv.eventName : null,
            workCategory: r.workCategory,
            serviceName: r.serviceName,
            workDescription: r.workDescription,
            quantity: r.quantity,
            requiredPeople: r.requiredPeople,
            crewRequirements: r.crewRequirements,
            eventDate: r.eventDate,
            reportingTime: r.reportingTime,
            startTime: r.startTime,
            endTime: r.endTime,
            venue: r.venue,
            location: r.location,
            deliveryDeadline: r.deliveryDeadline,
            specialInstructions: r.specialInstructions,
            price: parsedPrice,
            notes: r.notes,
            status: r.status
          });
          reqIdMap.set(r.localId, {
            id: r.existingId,
            eventId: resolvedEv?.id,
            eventName: resolvedEv?.eventName
          });
        } else {
          const createdReq = await addTransferWorkRequirement({
            transferOrderDocId: savedOrderDocId,
            transferOrderId: savedOrderCode,
            studioId: savedStudioId,
            studioName: savedStudioName,
            eventId: resolvedEv?.id,
            eventName: resolvedEv?.eventName,
            workCategory: r.workCategory,
            serviceName: r.serviceName,
            workDescription: r.workDescription,
            quantity: r.quantity,
            requiredPeople: r.requiredPeople,
            crewRequirements: r.crewRequirements,
            eventDate: r.eventDate,
            reportingTime: r.reportingTime,
            startTime: r.startTime,
            endTime: r.endTime,
            venue: r.venue,
            location: r.location,
            deliveryDeadline: r.deliveryDeadline,
            specialInstructions: r.specialInstructions,
            price: parsedPrice === null ? undefined : parsedPrice,
            notes: r.notes,
            status: r.status
          });
          reqIdMap.set(r.localId, {
            id: createdReq.id,
            eventId: resolvedEv?.id,
            eventName: resolvedEv?.eventName
          });
        }
      }

      // 4. Create Operator / Crew Assignments linked to requirements
      for (const row of draftCrewRows) {
        const matchedStaff = staffMembers.find(s => s.id === row.staffId);
        if (!matchedStaff) continue;
        const resolvedReq = row.requirementLocalId ? reqIdMap.get(row.requirementLocalId) : undefined;
        const agreedNum = row.agreedCharge.trim() ? Number(row.agreedCharge) : undefined;

        await addCrewAssignment({
          transferOrderDocId: savedOrderDocId,
          transferOrderId: savedOrderCode,
          workRequirementId: resolvedReq?.id,
          eventId: resolvedReq?.eventId,
          eventName: resolvedReq?.eventName,
          studioName: savedStudioName,
          orderWorkTitle: derivedTitle,
          staff: matchedStaff,
          designation: row.designation,
          workType: row.workType,
          specificTask: row.specificTask,
          assignedDate: todayStr,
          workDate: row.workDate || undefined,
          shift: row.shift || undefined,
          reportingTime: row.reportingTime || undefined,
          startTime: row.startTime || undefined,
          endTime: row.endTime || undefined,
          workLocation: row.workLocation || undefined,
          deadline: row.deadline || undefined,
          specialInstructions: row.specialInstructions || undefined,
          status: 'Assigned',
          chargeType: agreedNum && agreedNum > 0 ? row.chargeType : undefined,
          agreedCharge: agreedNum && agreedNum > 0 ? agreedNum : undefined
        });
      }

      await syncTransferOrderCountsAndTotals(savedOrderDocId);
      onSaved({ order: resultOrder, initialPayment: resultInitialPayment });
    } catch (err: any) {
      setError(err?.message || 'Failed to save transfer order.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    persistOrder(false);
  };

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 space-y-5 sm:space-y-6 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-xs"
      >
      {/* Top Form Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-amber-500 shrink-0" />
            <span>
              {isEditing
                ? `Edit Transfer Order (${editingOrder?.transferOrderId})`
                : 'New Multi-Service Studio Transfer Order'}
            </span>
          </h3>
          <p className="text-[11px] text-slate-400 font-normal mt-0.5">
            Add multiple events, photography/videography/crew/editing/printing requirements, team assignments, and pricing in one order.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono font-black text-xs px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800">
            ID: {previewTransferOrderId}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-500 cursor-pointer min-w-[38px] min-h-[38px] flex items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-red-50 dark:bg-red-950/25 border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 rounded-xl flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* SECTION 1: External Studio Details */}
      <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-6 w-6 rounded-lg bg-amber-500 dark:bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
              1
            </span>
            <div className="min-w-0">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span>Registered Partner Studio &amp; Order Schedule</span>
              </h4>
              <p className="text-[11px] text-slate-400 font-normal">
                Select a registered studio from Studio Directory or register a new studio once to link orders.
              </p>
            </div>
          </div>

          <button
            id="sto-register-studio-shortcut"
            type="button"
            onClick={() => setShowRegisterStudioModal(true)}
            className="w-full sm:w-auto px-3.5 py-2 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer min-h-[38px] shrink-0"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Register New Studio</span>
          </button>
        </div>

        {/* Searchable Registered Studio Selector */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label htmlFor="sto-studio-search" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Search Registered Studio
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 pointer-events-none" />
              <input
                id="sto-studio-search"
                type="text"
                placeholder="Type studio name, code, mobile or city..."
                value={studioSearch}
                onChange={e => setStudioSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <div className="md:col-span-7">
            <label htmlFor="sto-existing-studio" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Partner Studio {!isEditing && <span className="text-red-500">*</span>}
            </label>
            <select
              id="sto-existing-studio"
              value={selectedStudioId}
              onChange={e => handleSelectStudio(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-bold"
            >
              <option value="">
                -- Select Registered Studio ({selectableStudios.length} matching) --
              </option>
              {selectableStudios.map(st => (
                <option key={st.id} value={st.id}>
                  {st.studioName}
                  {st.city ? ` — ${st.city}` : ''}
                  {st.mobile ? ` (${st.mobile})` : ''} [{st.studioCode}]
                  {st.status === 'Inactive' ? ' (Inactive)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Selected Studio Clean Contact Preview */}
        {selectedStudioRecord ? (
          <div className="bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-900/50 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-black text-[11px] px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300">
                  {selectedStudioRecord.studioCode}
                </span>
                <span className="font-black text-sm text-slate-900 dark:text-white">
                  {selectedStudioRecord.studioName}
                </span>
                {selectedStudioRecord.studioType && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300">
                    {selectedStudioRecord.studioType}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                {(selectedStudioRecord.ownerName || selectedStudioRecord.contactPerson) && (
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    {selectedStudioRecord.ownerName || selectedStudioRecord.contactPerson}
                  </span>
                )}
                {selectedStudioRecord.mobile && (
                  <span className="inline-flex items-center gap-1 tabular-nums font-bold text-slate-700 dark:text-slate-200">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {selectedStudioRecord.mobile}
                  </span>
                )}
                {(selectedStudioRecord.city || selectedStudioRecord.address) && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {[selectedStudioRecord.address, selectedStudioRecord.city, selectedStudioRecord.state]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                )}
              </div>
              {selectedStudioRecord.notes && (
                <p className="text-[11px] italic text-slate-500 dark:text-slate-400 pt-0.5">
                  Note: {selectedStudioRecord.notes}
                </p>
              )}
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold shrink-0 self-start sm:self-center">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Linked Studio</span>
            </span>
          </div>
        ) : isEditing && studioName ? (
          <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 rounded-xl p-3 text-xs text-amber-800 dark:text-amber-200">
            Legacy Studio Record: <strong>{studioName}</strong>
            {mobile ? ` (${mobile})` : ''}. You can keep this legacy snapshot or select a registered studio above.
          </div>
        ) : mergedStudios.length === 0 ? (
          <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 rounded-xl p-3 text-xs text-amber-800 dark:text-amber-200">
            No registered studios yet. Click &ldquo;Register New Studio&rdquo; above to add your first partner studio.
          </div>
        ) : null}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label htmlFor="sto-order-date" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Order Received Date *
            </label>
            <input
              id="sto-order-date"
              type="date"
              required
              value={orderDate}
              onChange={e => setOrderDate(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="sto-delivery-date" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Final Delivery Target
            </label>
            <input
              id="sto-delivery-date"
              type="date"
              value={deliveryDate}
              onChange={e => setDeliveryDate(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="sto-ref-num" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Studio Slip / Ref No.
            </label>
            <input
              id="sto-ref-num"
              type="text"
              placeholder="Optional job slip no."
              value={referenceNumber}
              onChange={e => setReferenceNumber(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>
          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">Priority</label>
            <div className="grid grid-cols-2 gap-2">
              {(['Normal', 'Urgent'] as const).map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`py-2.5 rounded-xl font-extrabold text-xs border cursor-pointer ${
                    priority === p
                      ? p === 'Urgent'
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="sto-work-title" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
            Order Title / Wedding Name (Optional)
          </label>
          <input
            id="sto-work-title"
            type="text"
            placeholder="e.g. Sharma Wedding Multi-Day Coverage"
            value={workTitle}
            onChange={e => setWorkTitle(e.target.value)}
            className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
          />
        </div>
      </div>

      {/* SECTION 2: Event / Function Details */}
      <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-6 w-6 rounded-lg bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
              2
            </span>
            <div className="min-w-0">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                <span>Event / Function Details ({draftEvents.length})</span>
              </h4>
              <p className="text-[11px] text-slate-400 font-normal">
                Add multi-day functions (Haldi, Mehndi, Wedding, Reception) or skip this for album editing &amp; printing orders.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={addEventRow}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-xl text-[11px] font-bold cursor-pointer min-h-[38px]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Another Event</span>
          </button>
        </div>

        {draftEvents.length === 0 ? (
          <p className="text-[11px] text-slate-400 py-2">
            No event functions added yet. Click &ldquo;Add Another Event&rdquo; for date-wise event coverage, or continue directly to Work Requirements for non-event jobs.
          </p>
        ) : (
          <div className="space-y-3">
            {draftEvents.map((ev, idx) => (
              <div
                key={ev.localId}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                    Event #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeEventRow(ev)}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg cursor-pointer"
                    title="Remove Event"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Event / Function Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Haldi / Mehndi / Wedding"
                      value={ev.eventName}
                      onChange={e => updateEventRow(ev.localId, 'eventName', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Event Date *
                    </label>
                    <input
                      type="date"
                      value={ev.eventDate}
                      onChange={e => updateEventRow(ev.localId, 'eventDate', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Reporting Time
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 09:00 AM"
                      value={ev.reportingTime}
                      onChange={e => updateEventRow(ev.localId, 'reportingTime', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      End Time
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 10:30 PM"
                      value={ev.endTime}
                      onChange={e => updateEventRow(ev.localId, 'endTime', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Venue
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Royal Lawn / Hotel Paradise"
                      value={ev.venue}
                      onChange={e => updateEventRow(ev.localId, 'venue', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Location / City
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Khaga / Fatehpur"
                      value={ev.location}
                      onChange={e => updateEventRow(ev.localId, 'location', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Event Instructions
                    </label>
                    <input
                      type="text"
                      placeholder="Dress code, entry gate, setup notes..."
                      value={ev.instructions}
                      onChange={e => updateEventRow(ev.localId, 'instructions', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 3: Work Requirements */}
      <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-6 w-6 rounded-lg bg-amber-600 text-white text-xs font-black flex items-center justify-center shrink-0">
              3
            </span>
            <div className="min-w-0">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <Briefcase className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span>Work Requirements ({draftReqs.length})</span>
              </h4>
              <p className="text-[11px] text-slate-400 font-normal">
                Add unlimited Photography, Videography, Crew, Editing, or Printing requirements with separate dates, deadlines &amp; prices.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={addWorkReqRow}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white px-3.5 py-2 rounded-xl text-[11px] font-bold cursor-pointer min-h-[38px]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Work Requirement</span>
          </button>
        </div>

        <div className="space-y-4">
          {draftReqs.map((req, idx) => {
            const availableServices = servicesForCategory(req.workCategory);
            const allCatOptions = Array.from(
              new Set([...catalogCategories, req.workCategory].filter(Boolean))
            );
            const isCustomService =
              availableServices.length > 0 && !availableServices.includes(req.serviceName);

            return (
              <div
                key={req.localId}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-amber-600 dark:text-amber-400">
                    Work Requirement #{idx + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      value={req.status}
                      onChange={e =>
                        updateWorkReq(req.localId, {
                          status: e.target.value as TransferWorkStatus
                        })
                      }
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border ${getTransferWorkStatusClass(
                        req.status
                      )}`}
                    >
                      {TRANSFER_WORK_STATUSES.map(st => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {draftReqs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeWorkReq(req)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg cursor-pointer"
                        title="Remove Work Requirement"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Work Category *
                    </label>
                    <select
                      value={req.workCategory}
                      onChange={e => updateWorkReq(req.localId, { workCategory: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white font-bold"
                    >
                      {allCatOptions.map(cat => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Service Name *
                    </label>
                    {availableServices.length > 0 ? (
                      <>
                        <select
                          value={isCustomService ? '__CUSTOM__' : req.serviceName}
                          onChange={e => {
                            if (e.target.value === '__CUSTOM__') {
                              updateWorkReq(req.localId, { serviceName: '' });
                            } else {
                              updateWorkReq(req.localId, { serviceName: e.target.value });
                            }
                          }}
                          className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white font-bold"
                        >
                          {availableServices.map(s => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                          <option value="__CUSTOM__">+ Custom Service Name</option>
                        </select>
                        {(isCustomService || req.serviceName === '') && (
                          <input
                            type="text"
                            placeholder="Type custom service..."
                            value={req.serviceName}
                            onChange={e =>
                              updateWorkReq(req.localId, { serviceName: e.target.value })
                            }
                            className="mt-1.5 w-full p-2 bg-white dark:bg-slate-800 border border-amber-300 dark:border-indigo-700 rounded-xl dark:text-white"
                          />
                        )}
                      </>
                    ) : (
                      <input
                        type="text"
                        placeholder="Enter service name..."
                        value={req.serviceName}
                        onChange={e => updateWorkReq(req.localId, { serviceName: e.target.value })}
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Event / Function (Optional)
                    </label>
                    <select
                      value={req.eventLocalId}
                      onChange={e => updateWorkReq(req.localId, { eventLocalId: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    >
                      <option value="">Non-Event / General Service</option>
                      {draftEvents.map(ev => (
                        <option key={ev.localId} value={ev.localId}>
                          {ev.eventName || 'Untitled Event'} {ev.eventDate ? `(${ev.eventDate})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Qty *
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={req.quantity}
                        onChange={e =>
                          updateWorkReq(req.localId, {
                            quantity: Math.max(1, Number(e.target.value) || 1)
                          })
                        }
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Crew Needed
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={req.requiredPeople}
                        onChange={e =>
                          updateWorkReq(req.localId, {
                            requiredPeople: Math.max(0, Number(e.target.value) || 0)
                          })
                        }
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Price ₹ (Opt)
                      </label>
                      <input
                        type="number"
                        min={0}
                        placeholder="0"
                        value={req.priceInput}
                        onChange={e => updateWorkReq(req.localId, { priceInput: e.target.value })}
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white font-bold"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Work / Event Date</label>
                    <input
                      type="date"
                      value={req.eventDate}
                      onChange={e => updateWorkReq(req.localId, { eventDate: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Reporting Time</label>
                    <input
                      type="text"
                      placeholder="09:00 AM"
                      value={req.reportingTime}
                      onChange={e => updateWorkReq(req.localId, { reportingTime: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Start Time</label>
                    <input
                      type="time"
                      value={req.startTime}
                      onChange={e => updateWorkReq(req.localId, { startTime: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">End Time</label>
                    <input
                      type="time"
                      value={req.endTime}
                      onChange={e => updateWorkReq(req.localId, { endTime: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Delivery Deadline</label>
                    <input
                      type="date"
                      value={req.deliveryDeadline}
                      onChange={e => updateWorkReq(req.localId, { deliveryDeadline: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Venue / Location</label>
                    <input
                      type="text"
                      placeholder="Venue / Studio Desk"
                      value={req.venue || req.location}
                      onChange={e => updateWorkReq(req.localId, { venue: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      Work Description
                    </label>
                    <input
                      type="text"
                      placeholder="Specs, album sheets, reel style, print size..."
                      value={req.workDescription}
                      onChange={e => updateWorkReq(req.localId, { workDescription: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      Special Instructions
                    </label>
                    <input
                      type="text"
                      placeholder="Gear, lens, raw backup, output format..."
                      value={req.specialInstructions}
                      onChange={e =>
                        updateWorkReq(req.localId, { specialInstructions: e.target.value })
                      }
                      className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      Optional Notes
                    </label>
                    <input
                      type="text"
                      placeholder="Internal note for this service..."
                      value={req.notes}
                      onChange={e => updateWorkReq(req.localId, { notes: e.target.value })}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl dark:text-white"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Clean Summary Table of Added Requirements */}
        {draftReqs.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100/70 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold uppercase text-slate-500">
                  <th className="py-2 px-3">#</th>
                  <th className="py-2 px-3">Category &amp; Service</th>
                  <th className="py-2 px-3">Event</th>
                  <th className="py-2 px-3">Date / Deadline</th>
                  <th className="py-2 px-3 text-center">Qty / People</th>
                  <th className="py-2 px-3 text-right">Price (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {draftReqs.map((r, i) => {
                  const ev = draftEvents.find(e => e.localId === r.eventLocalId);
                  return (
                    <tr key={r.localId}>
                      <td className="py-2 px-3 font-bold text-slate-400">{i + 1}</td>
                      <td className="py-2 px-3">
                        <span className="font-bold text-slate-900 dark:text-white">{r.serviceName}</span>{' '}
                        <span className="text-slate-400">({r.workCategory})</span>
                      </td>
                      <td className="py-2 px-3">{ev?.eventName || 'Non-Event'}</td>
                      <td className="py-2 px-3">{r.eventDate || r.deliveryDeadline || '—'}</td>
                      <td className="py-2 px-3 text-center">
                        Qty {r.quantity} • {r.requiredPeople} Crew
                      </td>
                      <td className="py-2 px-3 text-right font-bold">
                        {r.priceInput ? `₹${Number(r.priceInput).toLocaleString('en-IN')}` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SECTION 4: Crew Requirements (Role Breakdown per Work Requirement) */}
      <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200/70 dark:border-slate-800">
          <span className="h-6 w-6 rounded-lg bg-teal-600 text-white text-xs font-black flex items-center justify-center shrink-0">
            4
          </span>
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-teal-500" />
              <span>Crew Requirements (Designations &amp; Headcount per Work)</span>
            </h4>
            <p className="text-[11px] text-slate-400 font-normal">
              Define exact role counts per requirement (e.g. 2 Traditional Photographers, 1 Drone Operator, 2 Light Men) to track staffing gaps.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {draftReqs.map((req, idx) => {
            const ev = draftEvents.find(e => e.localId === req.eventLocalId);
            const assignedForReq =
              (req.existingId
                ? existingOrderCrew.filter(
                    a => a.workRequirementId === req.existingId && a.status !== 'Cancelled'
                  ).length
                : 0) + draftCrewRows.filter(c => c.requirementLocalId === req.localId).length;
            const shortfall = Math.max(0, req.requiredPeople - assignedForReq);

            return (
              <div
                key={req.localId}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      #{idx + 1} {req.serviceName || req.workCategory}
                    </span>
                    {ev && (
                      <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                        {ev.eventName} ({ev.eventDate})
                      </span>
                    )}
                    {req.requiredPeople > 0 && shortfall > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold">
                        <AlertTriangle className="h-3 w-3" />
                        Needs {shortfall} more crew ({assignedForReq}/{req.requiredPeople} assigned)
                      </span>
                    )}
                    {req.requiredPeople > 0 && shortfall === 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                        <CheckCircle2 className="h-3 w-3" />
                        {assignedForReq}/{req.requiredPeople} Assigned
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => addRoleNeedToReq(req.localId)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add Needed Role</span>
                  </button>
                </div>

                {req.crewRequirements.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    No role breakdown added yet. Total crew needed: {req.requiredPeople}.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {req.crewRequirements.map(role => (
                      <div
                        key={role.id}
                        className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      >
                        <select
                          value={role.designation}
                          onChange={e =>
                            updateRoleNeed(req.localId, role.id, { designation: e.target.value })
                          }
                          className="flex-1 min-w-0 p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold dark:text-white"
                        >
                          {activeDesignations.map(d => (
                            <option key={d.id} value={d.name}>
                              {d.name}
                            </option>
                          ))}
                          {role.designation &&
                            !activeDesignations.some(d => d.name === role.designation) && (
                              <option value={role.designation}>{role.designation}</option>
                            )}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={role.count}
                          onChange={e =>
                            updateRoleNeed(req.localId, role.id, {
                              count: Math.max(1, Number(e.target.value) || 1)
                            })
                          }
                          className="w-14 p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center font-black dark:text-white"
                          title="Count"
                        />
                        <button
                          type="button"
                          onClick={() => removeRoleNeed(req.localId, role.id)}
                          className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 5: Operator Assignment */}
      <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-6 w-6 rounded-lg bg-sky-600 text-white text-xs font-black flex items-center justify-center shrink-0">
              5
            </span>
            <div className="min-w-0">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                <span>Operator Assignment (Optional)</span>
              </h4>
              <p className="text-[11px] text-slate-400 font-normal">
                Assign available team members to specific work requirements now or later from Order Details.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => addDraftCrewRow()}
            disabled={activeStaff.length === 0}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white px-3.5 py-2 rounded-xl text-[11px] font-bold cursor-pointer min-h-[38px]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Assign Staff Member</span>
          </button>
        </div>

        {activeStaff.length === 0 && (
          <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-800 dark:text-amber-200 font-medium">
            No active operators added yet. Save this order now and add operators from the Operators tab inside Studio Transfer Orders.
          </div>
        )}

        {isEditing && existingOrderCrew.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
              Already Assigned ({existingOrderCrew.length}) — edit/reassign from Order Details
            </p>
            <div className="flex flex-wrap gap-2">
              {existingOrderCrew.map(item => (
                <div
                  key={item.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]"
                >
                  <span className="font-bold text-slate-800 dark:text-white">{item.staffName}</span>
                  <span className="text-slate-400">({item.designation})</span>
                  {item.eventName && <span className="text-indigo-500 font-semibold">[{item.eventName}]</span>}
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getAssignmentStatusClass(item.status)}`}>
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {draftCrewRows.length > 0 && (
          <div className="space-y-3">
            {draftCrewRows.map((row, idx) => {
              const selectedMember = staffMembers.find(s => s.id === row.staffId);
              const conflicts = findCrewScheduleConflicts(allCrewAssignments, {
                staffId: row.staffId,
                orderDocId: editingOrder?.id,
                transferOrderDocId: editingOrder?.id,
                workDate: row.workDate,
                deadline: row.deadline,
                shift: row.shift,
                reportingTime: row.reportingTime,
                startTime: row.startTime,
                endTime: row.endTime
              });
              const slotEval = selectedMember
                ? evaluateOperatorForSlot(selectedMember, allCrewAssignments, {
                    orderDocId: editingOrder?.id,
                    workDate: row.workDate,
                    deadline: row.deadline,
                    shift: row.shift,
                    reportingTime: row.reportingTime,
                    startTime: row.startTime,
                    endTime: row.endTime,
                    requiredDesignation: row.designation
                  })
                : null;

              return (
                <div
                  key={row.localId}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-sky-600 dark:text-sky-400">
                      Operator Assignment #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeDraftCrewRow(row.localId)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {slotEval && (slotEval.category === 'busy' || slotEval.category === 'unavailable') && (
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">Availability Warning ({slotEval.availability}):</span>{' '}
                        {slotEval.conflictReasons.join(' • ')}
                        {conflicts.differentOrderConflicts.length > 0 && (
                          <span>
                            {' '}({conflicts.differentOrderConflicts.map(c => getAssignmentOrderNumber(c)).join(', ')})
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        For Work Requirement
                      </label>
                      <select
                        value={row.requirementLocalId}
                        onChange={e => updateDraftCrewRow(row.localId, 'requirementLocalId', e.target.value)}
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white"
                      >
                        <option value="">General Order Assignment</option>
                        {draftReqs.map((r, rIdx) => (
                          <option key={r.localId} value={r.localId}>
                            #{rIdx + 1} {r.serviceName} {r.eventDate ? `(${r.eventDate})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Staff Member *
                      </label>
                      <select
                        value={row.staffId}
                        onChange={e => updateDraftCrewRow(row.localId, 'staffId', e.target.value)}
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white font-bold"
                      >
                        <option value="">-- Select Staff --</option>
                        {activeStaff.map(st => (
                          <option key={st.id} value={st.id}>
                            {st.fullName} ({st.primaryDesignation})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Designation *
                      </label>
                      <select
                        value={row.designation}
                        onChange={e => updateDraftCrewRow(row.localId, 'designation', e.target.value)}
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white"
                      >
                        <option value="">-- Select Designation --</option>
                        {activeDesignations.map(d => (
                          <option key={d.id} value={d.name}>
                            {d.name} ({d.category})
                          </option>
                        ))}
                        {row.designation && !activeDesignations.some(d => d.name === row.designation) && (
                          <option value={row.designation}>{row.designation}</option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Specific Task *
                      </label>
                      <input
                        type="text"
                        value={row.specificTask}
                        onChange={e => updateDraftCrewRow(row.localId, 'specificTask', e.target.value)}
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">Work Date</label>
                      <input
                        type="date"
                        value={row.workDate}
                        onChange={e => updateDraftCrewRow(row.localId, 'workDate', e.target.value)}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">Start Time</label>
                      <input
                        type="time"
                        value={row.startTime}
                        onChange={e => updateDraftCrewRow(row.localId, 'startTime', e.target.value)}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">End Time</label>
                      <input
                        type="time"
                        value={row.endTime}
                        onChange={e => updateDraftCrewRow(row.localId, 'endTime', e.target.value)}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">Location</label>
                      <input
                        type="text"
                        placeholder="Venue / Desk"
                        value={row.workLocation}
                        onChange={e => updateDraftCrewRow(row.localId, 'workLocation', e.target.value)}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">Charge Type</label>
                      <select
                        value={row.chargeType}
                        onChange={e => updateDraftCrewRow(row.localId, 'chargeType', e.target.value)}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white"
                      >
                        {CREW_CHARGE_TYPES.map(ct => (
                          <option key={ct} value={ct}>
                            {ct}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">Crew Charge ₹</label>
                      <input
                        type="number"
                        min={0}
                        placeholder="Optional"
                        value={row.agreedCharge}
                        onChange={e => updateDraftCrewRow(row.localId, 'agreedCharge', e.target.value)}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <select
                      value={CREW_WORK_TYPES.includes(row.workType as any) ? row.workType : 'Other'}
                      onChange={e => updateDraftCrewRow(row.localId, 'workType', e.target.value)}
                      className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white"
                    >
                      {CREW_WORK_TYPES.map(wt => (
                        <option key={wt} value={wt}>
                          Stream: {wt}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Special instructions for this staff member..."
                      value={row.specialInstructions}
                      onChange={e => updateDraftCrewRow(row.localId, 'specialInstructions', e.target.value)}
                      className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:text-white"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 6: Pricing & Payments */}
      <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-6 w-6 rounded-lg bg-emerald-600 text-white text-xs font-black flex items-center justify-center shrink-0">
              6
            </span>
            <div className="min-w-0">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <IndianRupee className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                <span>Pricing &amp; Payments</span>
              </h4>
              <p className="text-[11px] text-slate-400 font-normal">
                Auto-calculates Total Work Charges minus Discount, or enter a custom lump-sum Final Transfer Order Amount.
              </p>
            </div>
          </div>

          {calculatedWorkCharges > 0 && (
            <label className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoSyncTotal}
                onChange={e => {
                  const checked = e.target.checked;
                  setAutoSyncTotal(checked);
                  if (!checked) setManualTotalInput(String(autoNetTotal));
                }}
                className="rounded accent-emerald-600"
              />
              <span>Auto-calculate Final Amount from Work Charges</span>
            </label>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Total Work Charges (₹)
            </label>
            <div className="p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl font-black text-sm text-slate-800 dark:text-white tabular-nums">
              ₹{calculatedWorkCharges.toLocaleString('en-IN')}
            </div>
          </div>

          <div>
            <label htmlFor="sto-discount" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Discount (₹)
            </label>
            <input
              id="sto-discount"
              type="number"
              min={0}
              placeholder="0"
              value={discountInput}
              onChange={e => setDiscountInput(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-bold text-sm tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="sto-total-amount" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Final Order Amount (₹)
            </label>
            {autoSyncTotal && calculatedWorkCharges > 0 ? (
              <div className="p-2.5 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-xl font-black text-sm text-indigo-700 dark:text-indigo-300 tabular-nums">
                ₹{numericTotal.toLocaleString('en-IN')}
              </div>
            ) : (
              <input
                id="sto-total-amount"
                type="number"
                min={0}
                placeholder="e.g. 25000"
                value={manualTotalInput}
                onChange={e => setManualTotalInput(e.target.value)}
                className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-black text-sm tabular-nums"
              />
            )}
          </div>

          <div>
            <label htmlFor="sto-advance-received" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              {isEditing ? 'Already Paid (₹)' : 'Advance Received (₹)'}
            </label>
            {isEditing ? (
              <div className="p-2.5 bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 rounded-xl font-black text-sm text-emerald-700 dark:text-emerald-400 tabular-nums">
                ₹{(editingOrder?.paidAmount || 0).toLocaleString('en-IN')}
              </div>
            ) : (
              <input
                id="sto-advance-received"
                type="number"
                min={0}
                placeholder="0"
                value={advanceInput}
                onChange={e => setAdvanceInput(e.target.value)}
                className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-bold text-sm tabular-nums"
              />
            )}
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Remaining Amount (Auto)
            </label>
            <div className="p-2.5 bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl font-black text-sm text-amber-700 dark:text-amber-400 tabular-nums">
              ₹{calculatedRemaining.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {!isEditing && numericAdvance > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 border-t border-slate-200/70 dark:border-slate-800">
            <div>
              <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                Payment Mode
              </label>
              <select
                value={paymentMode}
                onChange={e => setPaymentMode(e.target.value as TransferPaymentMode)}
                className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              >
                {PAYMENT_MODES.map(m => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                Payment Date
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={e => setPaymentDate(e.target.value)}
                className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                Payment Ref / UTR
              </label>
              <input
                type="text"
                placeholder="UPI Ref / Cheque"
                value={paymentReference}
                onChange={e => setPaymentReference(e.target.value)}
                className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                Payment Notes
              </label>
              <input
                type="text"
                placeholder="Advance remark..."
                value={paymentNotes}
                onChange={e => setPaymentNotes(e.target.value)}
                className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* SECTION 7: Notes and Attachments */}
      <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="h-6 w-6 rounded-lg bg-slate-700 text-white text-xs font-black flex items-center justify-center shrink-0">
              7
            </span>
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <Paperclip className="h-3.5 w-3.5 text-emerald-500" />
                <span>Notes &amp; Attachments (Optional)</span>
              </h4>
              <p className="text-[11px] text-slate-400 font-normal">
                Attach reference photos/PSD/PDF info, Drive links, folder paths, and overall studio remarks
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>Attach Files</span>
              <input
                type="file"
                multiple
                accept="image/*,video/*,.psd,.cdr,.pdf,.ai,.eps,.zip,.rar"
                onChange={handleFilePicker}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={addManualFileRow}
              className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Drive / Folder Ref</span>
            </button>
          </div>
        </div>

        {files.length > 0 && (
          <div className="space-y-2.5">
            {files.map((fileItem, idx) => (
              <div
                key={fileItem.id}
                className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-xl p-3"
              >
                <div className="md:col-span-3">
                  <select
                    value={fileItem.category}
                    onChange={e => updateFileRow(idx, 'category', e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs dark:text-white"
                  >
                    {FILE_CATEGORIES.map(fc => (
                      <option key={fc} value={fc}>
                        {fc}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-4">
                  <input
                    type="text"
                    placeholder="File Name / Folder Title"
                    value={fileItem.fileName}
                    onChange={e => updateFileRow(idx, 'fileName', e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs dark:text-white"
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-1.5">
                  <LinkIcon className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    placeholder="https://drive.google.com/... or D:\Work\..."
                    value={fileItem.fileUrl || ''}
                    onChange={e => updateFileRow(idx, 'fileUrl', e.target.value)}
                    className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs dark:text-white"
                  />
                </div>
                <div className="md:col-span-1 flex items-center justify-end gap-2">
                  {fileItem.previewDataUrl && (
                    <img
                      src={fileItem.previewDataUrl}
                      alt={fileItem.fileName}
                      className="h-8 w-8 rounded object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => removeFileRow(idx)}
                    className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sto-file-notes" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              File Transfer / Storage Notes
            </label>
            <input
              id="sto-file-notes"
              type="text"
              placeholder="e.g. Raw photos on Drive / Hard Disk #2"
              value={fileNotes}
              onChange={e => setFileNotes(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="sto-work-desc" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Overall Order Summary / Brief
            </label>
            <input
              id="sto-work-desc"
              type="text"
              placeholder="Overall summary for slip/receipt..."
              value={workDescription}
              onChange={e => setWorkDescription(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>
        </div>

        <div>
          <label htmlFor="sto-internal-notes" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
            Internal Studio Remarks
          </label>
          <textarea
            id="sto-internal-notes"
            rows={2}
            placeholder="Internal team notes, packaging instructions, or special studio terms..."
            value={internalNotes}
            onChange={e => setInternalNotes(e.target.value)}
            className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-y font-normal"
          />
        </div>
      </div>

      {/* Form Footer Actions */}
      <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={onClose}
          className="w-full sm:w-auto px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold cursor-pointer min-h-[42px]"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => persistOrder(true)}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-extrabold rounded-xl cursor-pointer disabled:opacity-50 min-h-[42px]"
        >
          <Save className="h-4 w-4" />
          <span>{loading ? 'Saving...' : 'Save as Draft'}</span>
        </button>
        <button
          id="sto-save-order-btn"
          type="submit"
          disabled={loading}
          className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl shadow-xs cursor-pointer disabled:opacity-50 min-h-[42px]"
        >
          {loading
            ? 'Saving...'
            : isEditing
            ? 'Save & Finalize Order'
            : 'Create Transfer Order'}
        </button>
      </div>
    </form>

    {showRegisterStudioModal && (
      <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
        <div className="w-full max-w-4xl my-auto">
          <StudioRegistrationForm
            existingStudios={mergedStudios}
            onCancel={() => setShowRegisterStudioModal(false)}
            onSaved={async (createdStudio) => {
              setExtraCreatedStudios(prev => [createdStudio, ...prev]);
              handleSelectStudio(createdStudio.id, createdStudio);
              setShowRegisterStudioModal(false);
              await onStudioCreated?.(createdStudio);
            }}
          />
        </div>
      </div>
    )}
    </>
  );
}
