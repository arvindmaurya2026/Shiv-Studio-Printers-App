export type OrderStatus = 'Pending' | 'Processing' | 'Ready' | 'Delivered';
export type OrderCategory = 'studio' | 'printing';

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  email?: string;
  address?: string;
  createdAt: string;
}

export interface Order {
  id: string; // Firestore doc ID
  orderId: string; // Auto-generated human-readable ID e.g., "SHIV-1002"
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerAddress?: string;
  category: OrderCategory;
  serviceType: string; // e.g. Wedding Photography, Pre-Wedding, Visiting Cards, Sublimation Print, etc.
  details: string; // Dimensions, custom notes, paper quality, print count, etc.
  orderDate: string;
  deliveryDate: string;
  totalAmount: number;
  advancePayment: number;
  balancePayment: number;
  status: OrderStatus;
  notes?: string;
  sourceQuotationId?: string;
  sourceQuotationNo?: string;
  packageId?: string;
  packageName?: string;
  packagePrice?: number;
  packageDescription?: string;
  packageServices?: PackageServiceItem[];
  packageDeliverables?: string;
  photoVideoDetails?: string;
  albumDetails?: string;
  mediaCounts?: string;
  packageDuration?: string;
  otherInclusions?: string;
  installmentPlanType?: InstallmentPlanType;
  installments?: QuotationInstallment[];
  advanceDeductedForPlan?: number;
  createdAt: string;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  category: 'Rent' | 'Electricity' | 'Paper & Ink' | 'Equipment' | 'Salaries' | 'Marketing' | 'Tea & Snacks' | 'Other';
  date: string;
  notes?: string;
  createdAt: string;
}

export interface BusinessSettings {
  id: string;
  businessName: string;
  address: string;
  mobile: string;
  email: string;
  gstNo?: string;
  upiId: string; // For UPI payments
  qrCodeUrl?: string; // Text string/URI for payment QR
  logoUrl?: string; // Standard base64 logo or default icon
  termsAndConditions: string;
  studioTermsAndConditions?: string;
  printingTermsAndConditions?: string;
}

export interface Invoice {
  id: string;
  invoiceNo: string;
  customerId: string;
  orderId: string;
  customerName: string;
  mobile: string;
  customerAddress?: string;
  totalAmount: number;
  advanceAmount: number;
  balanceAmount: number;
  invoiceDate: string;
  dueDate: string;
  serviceCategory?: OrderCategory;
  termsAndConditions?: string;
  createdAt: string;
  status: 'Paid' | 'Unpaid' | 'Partially Paid';
}

export type PackageStatus = 'Active' | 'Inactive';

export interface PackageServiceItem {
  id: string;
  serviceName: string;
  description: string;
  quantity: number;
  price: number;
}

export interface StudioPackage {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  displayOrder?: number;
  editedPhotosCount?: string;
  reelsCinemaCount?: string;
  frameDetails?: string;
  customOptionEnabled?: boolean;
  customOptionDetails?: string;
  includedServices: PackageServiceItem[];
  includedDeliverables: string;
  photoVideoDetails?: string;
  albumDetails?: string;
  mediaCounts?: string;
  packageDuration?: string;
  otherInclusions?: string;
  validity: string;
  termsAndConditions: string;
  status: PackageStatus;
  createdAt: string;
  updatedAt: string;
}

export type QuotationStatus =
  | 'Draft'
  | 'Sent'
  | 'Viewed'
  | 'Countered'
  | 'Revised'
  | 'Accepted'
  | 'Booked'
  | 'Rejected'
  | 'Expired';

export interface QuotationItem {
  id: string;
  serviceName: string;
  description: string;
  quantity: number;
  price: number;
  total: number;
}

export interface QuotationEventItem {
  id: string;
  eventName: string;
  date: string;
  time?: string;
  location: string;
}

export type InstallmentStatus = 'Pending' | 'Partially Paid' | 'Paid';
export type InstallmentPlanType = 'none' | 'standard_50_40_10' | 'custom';

export interface QuotationInstallment {
  id: string;
  label: string;
  percentage?: number;
  amount: number;
  paidAmount?: number;
  dueDate?: string;
  status?: InstallmentStatus;
  paidDate?: string;
  paymentMode?: PaymentMode;
  transactionRef?: string;
}

export interface QuotationExpenseItem {
  id: string;
  title: string;
  category?: string;
  amount: number;
  notes?: string;
}

export interface Quotation {
  id: string;
  quotationNo: string;
  version?: number;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerAddress?: string;
  eventLocation?: string;
  eventSchedule?: QuotationEventItem[];
  quotationDate: string;
  validUntil: string;
  status: QuotationStatus;
  sourceType: 'package' | 'custom' | 'manual';
  sourcePackageId?: string;
  packageName?: string;
  packageDescription?: string;
  isCustomPackage: boolean;
  includedDeliverables?: string;
  photoVideoDetails?: string;
  albumDetails?: string;
  mediaCounts?: string;
  packageDuration?: string;
  otherInclusions?: string;
  items: QuotationItem[];
  subtotal: number;
  discount: number;
  finalAmount: number;
  advanceAmount: number;
  remainingBalance: number;
  paymentPlanType?: InstallmentPlanType;
  paymentPlan?: QuotationInstallment[];
  advanceDeductedForPlan?: number;
  eventExpenses?: QuotationExpenseItem[];
  termsAndConditions: string;
  notes?: string;
  linkedOrderId?: string;
  linkedOrderDocId?: string;
  createdAt: string;
  updatedAt: string;
}

export type PaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'Card' | 'Other';

export interface PaymentRecord {
  id: string;
  receiptNo: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerAddress?: string;
  referenceType: 'invoice' | 'order';
  invoiceId?: string;
  invoiceNo?: string;
  orderId?: string;
  orderDocId?: string;
  totalAmount: number;
  previouslyReceived: number;
  paymentAmount: number;
  remainingBalance: number;
  paymentDate: string;
  paymentMode: PaymentMode;
  transactionRef: string;
  installmentId?: string;
  installmentLabel?: string;
  installmentNumber?: number;
  notes: string;
  createdAt: string;
}

export type QuickSalePaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
export type QuickSalePaymentStatus = 'Paid' | 'Partially Paid' | 'Unpaid';

export interface QuickSale {
  id: string;
  saleId: string;
  productName: string;
  quantity: number;
  sellingPrice: number;
  subtotal: number;
  discount: number;
  finalAmount: number;
  receivedAmount: number;
  paymentMode: QuickSalePaymentMode;
  paymentStatus: QuickSalePaymentStatus;
  saleDate: string;
  saleDateTime: string;
  notes?: string;
  createdAt: string;
}

export type TransferOrderStatus =
  | 'New'
  | 'Accepted'
  | 'In Progress'
  | 'On Hold'
  | 'Ready'
  | 'Delivered'
  | 'Cancelled';

export type TransferPaymentStatus = 'Unpaid' | 'Partially Paid' | 'Paid';

export type TransferOrderPriority = 'Normal' | 'Urgent';

export type TransferPaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';

export type TransferWorkCategory =
  | 'Album Designing'
  | 'Album Printing'
  | 'Photo Printing'
  | 'Photo Frame'
  | 'LED Frame'
  | 'Video Editing'
  | 'Wedding Card Printing'
  | 'Mug & Sublimation'
  | 'Other';

export type TransferFileCategory =
  | 'Customer Photos'
  | 'Video Files'
  | 'PSD / CDR / PDF Files'
  | 'Reference Images'
  | 'Other Documents';

export interface TransferOrderFileRef {
  id: string;
  category: TransferFileCategory;
  fileName: string;
  fileType?: string;
  fileSize?: number;
  fileUrl?: string;
  previewDataUrl?: string;
  notes?: string;
  addedAt: string;
}

export type ExternalStudioStatus = 'Active' | 'Inactive';

export interface ExternalStudio {
  id: string;
  studioCode: string;
  studioName: string;
  ownerName?: string;
  contactPerson: string;
  mobile: string;
  whatsapp?: string;
  email?: string;
  studioType?: string;
  gstNo?: string;
  address: string;
  city?: string;
  district?: string;
  state?: string;
  pinCode?: string;
  notes?: string;
  internalRemarks?: string;
  registrationDate?: string;
  status?: ExternalStudioStatus;
  createdAt: string;
  updatedAt: string;
}

export type TransferWorkStatus =
  | 'Pending'
  | 'Assigned'
  | 'In Progress'
  | 'Completed'
  | 'Revision Required'
  | 'Delivered'
  | 'Cancelled';

export interface TransferServiceItem {
  id: string;
  categoryName: string;
  serviceName: string;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TransferOrderEvent {
  id: string;
  eventCode: string;
  transferOrderDocId: string;
  transferOrderId: string;
  studioId: string;
  studioName: string;
  eventName: string;
  eventDate: string;
  reportingTime?: string;
  endTime?: string;
  venue?: string;
  location?: string;
  instructions?: string;
  sortOrder?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TransferCrewRoleNeed {
  id: string;
  designation: string;
  count: number;
}

export interface TransferWorkRequirement {
  id: string;
  requirementCode: string;
  transferOrderDocId: string;
  transferOrderId: string;
  studioId: string;
  studioName: string;
  eventId?: string;
  eventName?: string;
  workCategory: string;
  serviceName: string;
  workDescription?: string;
  quantity: number;
  requiredPeople: number;
  crewRequirements: TransferCrewRoleNeed[];
  eventDate?: string;
  reportingTime?: string;
  startTime?: string;
  endTime?: string;
  venue?: string;
  location?: string;
  deliveryDeadline?: string;
  specialInstructions?: string;
  price?: number;
  notes?: string;
  status: TransferWorkStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TransferOrder {
  id: string;
  transferOrderId: string;
  studioId: string;
  studioName: string;
  contactPerson: string;
  mobile: string;
  address: string;
  studioNotes?: string;
  orderDate: string;
  workCategory: string;
  customWorkCategory?: string;
  workTitle: string;
  workDescription: string;
  quantity: number;
  deliveryDate: string;
  priority: TransferOrderPriority;
  referenceNumber?: string;
  files: TransferOrderFileRef[];
  fileNotes?: string;
  workChargesTotal?: number;
  discount?: number;
  isDraft?: boolean;
  eventsCount?: number;
  requirementsCount?: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: TransferOrderStatus;
  paymentStatus: TransferPaymentStatus;
  internalNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransferOrderPayment {
  id: string;
  receiptNo: string;
  transferOrderDocId: string;
  transferOrderId: string;
  studioId: string;
  studioName: string;
  contactPerson: string;
  mobile: string;
  address?: string;
  workTitle: string;
  totalOrderAmount: number;
  previouslyPaid: number;
  amount: number;
  remainingBalance: number;
  paymentMode: TransferPaymentMode;
  paymentDate: string;
  paymentReference: string;
  notes: string;
  createdAt: string;
}

export interface TransferOrderStatusHistory {
  id: string;
  transferOrderDocId: string;
  transferOrderId: string;
  fromStatus: string;
  toStatus: TransferOrderStatus;
  note?: string;
  changedBy?: string;
  changedAt: string;
}

export type DesignationCategory =
  | 'Photography Team'
  | 'Videography Team'
  | 'Technical Crew'
  | 'Editing & Designing Team'
  | 'Other';

export interface StaffDesignation {
  id: string;
  name: string;
  category: DesignationCategory;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type StaffPaymentType = 'Fixed Salary' | 'Per Event' | 'Per Day' | 'Per Work';
export type StaffStatus = 'Active' | 'Inactive';
export type OperatorAvailabilityStatus = 'Available' | 'Unavailable' | 'On Leave';
export type ComputedOperatorAvailability =
  | 'Available'
  | 'Assigned'
  | 'Busy'
  | 'Unavailable'
  | 'On Leave'
  | 'Inactive';

export interface StaffMember {
  id: string;
  staffCode: string;
  fullName: string;
  mobile: string;
  photoDataUrl?: string;
  primaryDesignation: string;
  designations?: string[];
  additionalSkills: string[];
  status: StaffStatus;
  availabilityStatus?: OperatorAvailabilityStatus;
  unavailableReason?: string;
  unavailableFrom?: string;
  unavailableTo?: string;
  joiningDate: string;
  paymentType: StaffPaymentType;
  paymentRate?: number;
  notes?: string;
  adminRemarks?: string;
  loginEmail?: string;
  authUid?: string;
  canViewOwnPayments?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AssignmentOrderType = 'transfer' | 'booking' | 'other';

export type CrewAssignmentStatus =
  | 'Assigned'
  | 'Accepted'
  | 'In Progress'
  | 'Completed'
  | 'Revision Required'
  | 'Cancelled';

export type CrewChargeType = 'Per Event' | 'Per Day' | 'Per Work' | 'Custom Amount';

export interface CrewAssignment {
  id: string;
  assignmentCode: string;
  orderType?: AssignmentOrderType;
  orderDocId?: string;
  orderNumber?: string;
  customerName?: string;
  transferOrderDocId?: string;
  transferOrderId?: string;
  workRequirementId?: string;
  eventId?: string;
  eventName?: string;
  studioName: string;
  orderWorkTitle: string;
  staffId: string;
  staffCode?: string;
  staffName: string;
  staffMobile?: string;
  designation: string;
  workType: string;
  specificTask: string;
  assignedDate: string;
  workDate?: string;
  shift?: string;
  reportingTime?: string;
  startTime?: string;
  endTime?: string;
  workLocation?: string;
  deadline?: string;
  specialInstructions?: string;
  status: CrewAssignmentStatus;
  staffRemarks?: string;
  chargeType?: CrewChargeType;
  agreedCharge?: number;
  paidCharge?: number;
  remainingCharge?: number;
  initialOperatorId?: string;
  initialOperatorCode?: string;
  initialOperatorName?: string;
  initialAssignedAt?: string;
  previousOperatorId?: string;
  previousOperatorName?: string;
  previousStatus?: CrewAssignmentStatus;
  replacedAt?: string;
  replacementReason?: string;
  replacedBy?: string;
  replacementCount?: number;
  conflictOverridden?: boolean;
  conflictOverrideNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OperatorReplacementLog {
  id: string;
  logCode: string;
  assignmentId: string;
  assignmentCode: string;
  orderType: AssignmentOrderType;
  orderDocId: string;
  orderNumber: string;
  customerOrStudioName: string;
  workTitle: string;
  workDate?: string;
  reportingTime?: string;
  designation: string;
  previousOperatorId: string;
  previousOperatorCode?: string;
  previousOperatorName: string;
  newOperatorId: string;
  newOperatorCode?: string;
  newOperatorName: string;
  previousStatus: CrewAssignmentStatus;
  newStatus: CrewAssignmentStatus;
  replacementReason: string;
  replacedBy: string;
  replacedAt: string;
  conflictOverridden?: boolean;
}

export type StaffPaymentChargeType =
  | 'Per Event'
  | 'Per Day'
  | 'Per Work'
  | 'Custom Amount'
  | 'Fixed Salary';

export type StaffPaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';

export interface StaffPayment {
  id: string;
  paymentCode: string;
  staffId: string;
  staffName: string;
  assignmentId?: string;
  assignmentCode?: string;
  transferOrderDocId?: string;
  transferOrderId?: string;
  taskTitle?: string;
  chargeType: StaffPaymentChargeType;
  agreedAmount: number;
  paidAmount: number;
  remainingBalance: number;
  paymentDate: string;
  paymentMode: StaffPaymentMode;
  paymentReference?: string;
  notes?: string;
  syncedExpenseId?: string;
  createdAt: string;
}

export interface StaffUserLink {
  uid: string;
  staffId: string;
  email: string;
  staffName: string;
  isActive: boolean;
  canViewOwnPayments: boolean;
  createdAt: string;
  updatedAt: string;
}


