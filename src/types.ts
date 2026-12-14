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

