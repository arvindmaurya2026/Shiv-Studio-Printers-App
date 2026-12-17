import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  limit,
  runTransaction
} from 'firebase/firestore';
import { createUserWithEmailAndPassword, signOut as signOutAuth } from 'firebase/auth';
import { db, auth, getSecondaryAuth } from './firebase';
import { 
  Customer, 
  Order, 
  Expense, 
  BusinessSettings, 
  Invoice,
  StudioPackage,
  Quotation,
  PaymentRecord,
  QuickSale,
  OrderCategory,
  InstallmentPlanType,
  QuotationInstallment,
  ExternalStudio,
  TransferOrder,
  TransferOrderPayment,
  TransferOrderStatusHistory,
  TransferOrderStatus,
  TransferPaymentStatus,
  TransferOrderPriority,
  TransferPaymentMode,
  TransferOrderFileRef,
  TransferServiceItem,
  TransferOrderEvent,
  TransferWorkRequirement,
  TransferWorkStatus,
  TransferCrewRoleNeed,
  DesignationCategory,
  StaffDesignation,
  StaffMember,
  StaffStatus,
  StaffPaymentType,
  OperatorAvailabilityStatus,
  ComputedOperatorAvailability,
  AssignmentOrderType,
  CrewAssignment,
  CrewAssignmentStatus,
  CrewChargeType,
  OperatorReplacementLog,
  StaffPayment,
  StaffPaymentChargeType,
  StaffPaymentMode,
  StaffUserLink
} from './types';
import {
  applyPaymentToInstallments,
  sanitizeInstallmentForStorage
} from './utils/installmentUtils';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const DEFAULT_STUDIO_TERMS =
  "1. 50% advance payment is required to confirm event booking.\n2. Photo selection and album layouts must be reviewed and approved before printing.\n3. Remaining balance payment must be cleared prior to final album and video delivery.\n4. Standard editing & album delivery takes 15-30 days after photo selection.\n5. Raw files are provided only if explicitly included in the booking package.";

export const DEFAULT_PRINTING_TERMS =
  "1. 50% advance payment is required for printing and bulk card orders.\n2. Customer must verify spelling, dates, and design proof before final printing.\n3. No corrections or refunds are possible once printing has started after proof approval.\n4. Balance payment must be cleared at the time of delivery/collection.\n5. Standard delivery timelines: Cards (5-10 days), Mug/Sublimation (2-3 days).";

// Default settings for Shiv Studio & Printers
export const DEFAULT_SETTINGS: BusinessSettings = {
  id: "shiv_settings",
  businessName: "Shiv Studio & Printers",
  address: "Kishanpur Road, Over Bridge Ke Niche, Khaga, Fatehpur, Uttar Pradesh - 212655",
  mobile: "7905256355",
  email: "arvindeducation28@gmail.com",
  gstNo: "09ABCDE1234F1Z5",
  upiId: "7905256355@upi",
  termsAndConditions: DEFAULT_STUDIO_TERMS,
  studioTermsAndConditions: DEFAULT_STUDIO_TERMS,
  printingTermsAndConditions: DEFAULT_PRINTING_TERMS,
  logoUrl: "", // Optional base64 or empty
  qrCodeUrl: "" // UPI QR Code string (e.g. upi://pay?pa=7905256355@upi&pn=Shiv%20Studio)
};

export function resolveTermsByServiceType(
  serviceCategory: OrderCategory | undefined,
  settings: Pick<
    BusinessSettings,
    'studioTermsAndConditions' | 'printingTermsAndConditions' | 'termsAndConditions'
  >
): string {
  if (serviceCategory === 'printing') {
    return (
      settings.printingTermsAndConditions ??
      settings.termsAndConditions ??
      DEFAULT_PRINTING_TERMS
    );
  }
  return (
    settings.studioTermsAndConditions ??
    settings.termsAndConditions ??
    DEFAULT_STUDIO_TERMS
  );
}

// Seed Data
const SEED_CUSTOMERS: Omit<Customer, 'id'>[] = [
  { name: "Aditya Pratap Singh", mobile: "9876543210", email: "aditya.singh@gmail.com", address: "GTP Nagar, Khaga, Fatehpur", createdAt: "2026-06-10T10:00:00Z" },
  { name: "Ramesh Kumar Sahu", mobile: "8877665544", email: "ramesh.sahu@yahoo.com", address: "Kishanpur Road, Khaga", createdAt: "2026-06-12T11:30:00Z" },
  { name: "Sita Devi", mobile: "7766554433", email: "sita.devi@outlook.com", address: "Near Over Bridge, Khaga", createdAt: "2026-06-15T09:15:00Z" },
  { name: "Vijay Gupta", mobile: "9415256300", email: "guptavijay@gmail.com", address: "Main Market, Khaga, Fatehpur", createdAt: "2026-06-20T14:20:00Z" }
];

const SEED_ORDERS = (customerIds: string[]): Omit<Order, 'id'>[] => [
  {
    orderId: "SHIV-1001",
    customerId: customerIds[0] || "cust_1",
    customerName: "Aditya Pratap Singh",
    customerMobile: "9876543210",
    customerAddress: "GTP Nagar, Khaga, Fatehpur",
    category: "studio",
    serviceType: "Wedding Photography",
    details: "Premium Wedding Shoot & Full HD Digital Album (30 pages). Delivery includes 1 Hardcover Album and soft copy on USB.",
    orderDate: "2026-06-10",
    deliveryDate: "2026-07-15",
    totalAmount: 35000,
    advancePayment: 15000,
    balancePayment: 20000,
    status: "Processing",
    notes: "Requires drone camera on wedding day (July 2). Half payment advance done.",
    createdAt: "2026-06-10T10:15:00Z"
  },
  {
    orderId: "SHIV-1002",
    customerId: customerIds[1] || "cust_2",
    customerName: "Ramesh Kumar Sahu",
    customerMobile: "8877665544",
    customerAddress: "Kishanpur Road, Khaga",
    category: "printing",
    serviceType: "Wedding Cards",
    details: "400 Premium Wedding Cards with Golden Foil Embossing. Heavy cardstock 300 GSM.",
    orderDate: "2026-06-12",
    deliveryDate: "2026-06-28",
    totalAmount: 14000,
    advancePayment: 7000,
    balancePayment: 7000,
    status: "Ready",
    notes: "Design approved by customer. Ready for printing/collection.",
    createdAt: "2026-06-12T12:00:00Z"
  },
  {
    orderId: "SHIV-1003",
    customerId: customerIds[1] || "cust_2",
    customerName: "Ramesh Kumar Sahu",
    customerMobile: "8877665544",
    customerAddress: "Kishanpur Road, Khaga",
    category: "printing",
    serviceType: "Sublimation Print",
    details: "5 Customized Coffee Mugs with family photo prints for anniversary gifting.",
    orderDate: "2026-06-14",
    deliveryDate: "2026-06-17",
    totalAmount: 1250,
    advancePayment: 1250,
    balancePayment: 0,
    status: "Delivered",
    notes: "Delivered on time. Full payment received on UPI.",
    createdAt: "2026-06-14T09:40:00Z"
  },
  {
    orderId: "SHIV-1004",
    customerId: customerIds[2] || "cust_3",
    customerName: "Sita Devi",
    customerMobile: "7766554433",
    customerAddress: "Near Over Bridge, Khaga",
    category: "studio",
    serviceType: "Passport Photos",
    details: "32 Copies of Passport Size Photos, Matte finish with white background.",
    orderDate: "2026-06-15",
    deliveryDate: "2026-06-15",
    totalAmount: 120,
    advancePayment: 120,
    balancePayment: 0,
    status: "Delivered",
    notes: "Delivered instantly.",
    createdAt: "2026-06-15T09:30:00Z"
  },
  {
    orderId: "SHIV-1005",
    customerId: customerIds[3] || "cust_4",
    customerName: "Vijay Gupta",
    customerMobile: "9415256300",
    customerAddress: "Main Market, Khaga, Fatehpur",
    category: "printing",
    serviceType: "Visiting Cards",
    details: "1000 Matte Laminated Visiting Cards, Dual-sided printing.",
    orderDate: "2026-06-20",
    deliveryDate: "2026-06-25",
    totalAmount: 950,
    advancePayment: 500,
    balancePayment: 450,
    status: "Pending",
    notes: "Logo files emailed. Draft layout review pending.",
    createdAt: "2026-06-20T14:35:00Z"
  }
];

const SEED_EXPENSES: Omit<Expense, 'id'>[] = [
  { title: "Monthly Office Rent", amount: 6500, category: "Rent", date: "2026-06-01", notes: "Paid to landlord.", createdAt: "2026-06-01T08:00:00Z" },
  { title: "HP Photo Ink Cartridges", amount: 4800, category: "Paper & Ink", date: "2026-06-05", notes: "Bought from distributor in Fatehpur.", createdAt: "2026-06-05T12:00:00Z" },
  { title: "Electricity Bill", amount: 2450, category: "Electricity", date: "2026-06-10", notes: "June bill.", createdAt: "2026-06-10T10:00:00Z" },
  { title: "Staff Salary - Studio Assistant", amount: 10000, category: "Salaries", date: "2026-06-15", notes: "Part-time operator.", createdAt: "2026-06-15T18:00:00Z" },
  { title: "Premium Glossy Paper Packs", amount: 3200, category: "Paper & Ink", date: "2026-06-18", notes: "5 Packs of A4 Photo paper.", createdAt: "2026-06-18T11:00:00Z" },
  { title: "Tea & Snacks", amount: 750, category: "Tea & Snacks", date: "2026-06-22", notes: "Monthly staff & customer refreshments.", createdAt: "2026-06-22T17:00:00Z" }
];

/**
 * Check and Seed Database if Empty
 */
export async function checkAndSeedDatabase() {
  try {
    // 1. Business Settings
    const settingsDocRef = doc(db, 'settings', 'shiv_settings');
    const settingsSnap = await getDoc(settingsDocRef);
    if (!settingsSnap.exists()) {
      await setDoc(settingsDocRef, DEFAULT_SETTINGS);
      console.log('Seeded Settings');
    }

    // 2. Customers
    const customersCol = collection(db, 'customers');
    const customersSnap = await getDocs(query(customersCol, limit(1)));
    let currentCustomerIds: string[] = [];

    if (customersSnap.empty) {
      console.log('No customers found. Seeding database...');
      // Add customers and capture IDs
      for (const cust of SEED_CUSTOMERS) {
        const docRef = await addDoc(customersCol, cust);
        currentCustomerIds.push(docRef.id);
      }

      // Add seed orders using these captured IDs
      const ordersCol = collection(db, 'orders');
      const seedOrdersList = SEED_ORDERS(currentCustomerIds);
      const createdOrders: any[] = [];
      for (const ord of seedOrdersList) {
        const docRef = await addDoc(ordersCol, ord);
        createdOrders.push({ id: docRef.id, ...ord });
      }

      // Add seed expenses
      const expensesCol = collection(db, 'expenses');
      for (const exp of SEED_EXPENSES) {
        await addDoc(expensesCol, exp);
      }

      // Add seed invoices linked to the created orders
      const invoicesCol = collection(db, 'invoices');
      const currentYear = new Date().getFullYear();
      
      const seedInvoices = [
        {
          invoiceNo: `INV-${currentYear}-001`,
          customerId: currentCustomerIds[0] || 'cust_1',
          orderId: createdOrders[0]?.orderId || 'SHIV-1001',
          customerName: "Aditya Pratap Singh",
          mobile: "9876543210",
          customerAddress: "GTP Nagar, Khaga, Fatehpur",
          serviceCategory: "studio" as const,
          termsAndConditions: DEFAULT_STUDIO_TERMS,
          totalAmount: 35000,
          advanceAmount: 15000,
          balanceAmount: 20000,
          invoiceDate: "2026-06-10",
          dueDate: "2026-07-10",
          status: "Partially Paid" as const,
          createdAt: "2026-06-10T10:20:00Z"
        },
        {
          invoiceNo: `INV-${currentYear}-002`,
          customerId: currentCustomerIds[1] || 'cust_2',
          orderId: createdOrders[1]?.orderId || 'SHIV-1002',
          customerName: "Ramesh Kumar Sahu",
          mobile: "8877665544",
          customerAddress: "Kishanpur Road, Khaga",
          serviceCategory: "printing" as const,
          termsAndConditions: DEFAULT_PRINTING_TERMS,
          totalAmount: 14000,
          advanceAmount: 7000,
          balanceAmount: 7000,
          invoiceDate: "2026-06-12",
          dueDate: "2026-06-25",
          status: "Partially Paid" as const,
          createdAt: "2026-06-12T12:05:00Z"
        },
        {
          invoiceNo: `INV-${currentYear}-003`,
          customerId: currentCustomerIds[1] || 'cust_2',
          orderId: createdOrders[2]?.orderId || 'SHIV-1003',
          customerName: "Ramesh Kumar Sahu",
          mobile: "8877665544",
          customerAddress: "Kishanpur Road, Khaga",
          serviceCategory: "printing" as const,
          termsAndConditions: DEFAULT_PRINTING_TERMS,
          totalAmount: 1250,
          advanceAmount: 1250,
          balanceAmount: 0,
          invoiceDate: "2026-06-14",
          dueDate: "2026-06-14",
          status: "Paid" as const,
          createdAt: "2026-06-14T09:45:00Z"
        },
        {
          invoiceNo: `INV-${currentYear}-004`,
          customerId: currentCustomerIds[3] || 'cust_4',
          orderId: createdOrders[4]?.orderId || 'SHIV-1005',
          customerName: "Vijay Gupta",
          mobile: "9415256300",
          customerAddress: "Main Market, Khaga, Fatehpur",
          serviceCategory: "printing" as const,
          termsAndConditions: DEFAULT_PRINTING_TERMS,
          totalAmount: 950,
          advanceAmount: 500,
          balanceAmount: 450,
          invoiceDate: "2026-06-20",
          dueDate: "2026-06-30",
          status: "Partially Paid" as const,
          createdAt: "2026-06-20T14:40:00Z"
        }
      ];

      for (const inv of seedInvoices) {
        await addDoc(invoicesCol, inv);
      }

      console.log('Database seeded successfully with invoices!');
    }
  } catch (error) {
    console.error('Error seeding database: ', error);
  }
}

/**
 * Settings Functions
 */
export async function getBusinessSettings(): Promise<BusinessSettings> {
  try {
    const settingsDocRef = doc(db, 'settings', 'shiv_settings');
    const docSnap = await getDoc(settingsDocRef);
    if (docSnap.exists()) {
      const data = docSnap.data() as Partial<BusinessSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...data,
        id: docSnap.id,
        studioTermsAndConditions:
          data.studioTermsAndConditions ?? DEFAULT_STUDIO_TERMS,
        printingTermsAndConditions:
          data.printingTermsAndConditions ?? DEFAULT_PRINTING_TERMS
      } as BusinessSettings;
    }
    return DEFAULT_SETTINGS;
  } catch (e) {
    console.error(e);
    return DEFAULT_SETTINGS;
  }
}

export async function updateBusinessSettings(settings: Omit<BusinessSettings, 'id'>): Promise<void> {
  const settingsDocRef = doc(db, 'settings', 'shiv_settings');
  await setDoc(settingsDocRef, stripUndefined(settings));
}

/**
 * Customers Functions
 */
export async function getCustomers(): Promise<Customer[]> {
  const colRef = collection(db, 'customers');
  const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
  return snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));
}

export async function addCustomer(customer: Omit<Customer, 'id' | 'createdAt'>): Promise<Customer> {
  const colRef = collection(db, 'customers');
  const newCust = {
    ...customer,
    createdAt: new Date().toISOString()
  };
  const docRef = await addDoc(colRef, newCust);
  return { id: docRef.id, ...newCust } as Customer;
}

export async function updateCustomer(id: string, customer: Partial<Customer>): Promise<void> {
  const docRef = doc(db, 'customers', id);
  await updateDoc(docRef, customer);
}

export async function deleteCustomer(id: string): Promise<void> {
  const docRef = doc(db, 'customers', id);
  await deleteDoc(docRef);
}

/**
 * Orders Functions
 */
export async function getOrders(): Promise<Order[]> {
  const colRef = collection(db, 'orders');
  const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
  return snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
}

export async function addOrder(order: Omit<Order, 'id' | 'orderId' | 'createdAt'>): Promise<Order> {
  const colRef = collection(db, 'orders');
  
  // Generate human-readable order ID: SHIV-{Next Number}
  const allOrders = await getOrders();
  let nextNum = 1001;
  if (allOrders.length > 0) {
    const ids = allOrders
      .map(o => parseInt(o.orderId.replace('SHIV-', ''), 10))
      .filter(num => !isNaN(num));
    if (ids.length > 0) {
      nextNum = Math.max(...ids) + 1;
    }
  }
  const orderId = `SHIV-${nextNum}`;

  const newOrder = stripUndefined({
    ...order,
    orderId,
    createdAt: new Date().toISOString()
  });
  const docRef = await addDoc(colRef, newOrder);
  return { id: docRef.id, ...newOrder } as Order;
}

export async function updateOrder(id: string, order: Partial<Order>): Promise<void> {
  const docRef = doc(db, 'orders', id);
  const sanitized = { ...order };
  if (sanitized.installments) {
    sanitized.installments = sanitized.installments.map(sanitizeInstallmentForStorage);
  }
  await updateDoc(docRef, stripUndefined(sanitized));
}

export async function updateOrderInstallmentPlan(params: {
  orderDocId: string;
  installmentPlanType: InstallmentPlanType;
  installments: QuotationInstallment[];
  advanceDeductedForPlan?: number;
}): Promise<void> {
  const docRef = doc(db, 'orders', params.orderDocId);
  await updateDoc(
    docRef,
    stripUndefined({
      installmentPlanType: params.installmentPlanType,
      installments: params.installments.map(sanitizeInstallmentForStorage),
      advanceDeductedForPlan: params.advanceDeductedForPlan
    })
  );
}

export async function deleteOrder(id: string): Promise<void> {
  const docRef = doc(db, 'orders', id);
  await deleteDoc(docRef);
}

/**
 * Expenses Functions
 */
export async function getExpenses(): Promise<Expense[]> {
  const colRef = collection(db, 'expenses');
  const snap = await getDocs(query(colRef, orderBy('date', 'desc')));
  return snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Expense));
}

export async function addExpense(expense: Omit<Expense, 'id' | 'createdAt'>): Promise<Expense> {
  const colRef = collection(db, 'expenses');
  const newExp = {
    ...expense,
    createdAt: new Date().toISOString()
  };
  const docRef = await addDoc(colRef, newExp);
  return { id: docRef.id, ...newExp } as Expense;
}

export async function deleteExpense(id: string): Promise<void> {
  const docRef = doc(db, 'expenses', id);
  await deleteDoc(docRef);
}

/**
 * Invoices Functions
 */
export async function getInvoices(): Promise<Invoice[]> {
  const colRef = collection(db, 'invoices');
  const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
  return snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Invoice));
}

export async function addInvoice(invoice: Omit<Invoice, 'id' | 'invoiceNo' | 'createdAt'>): Promise<Invoice> {
  const colRef = collection(db, 'invoices');
  
  // Generate invoice number: INV-YYYY-001
  const currentYear = new Date().getFullYear();
  const allInvoices = await getInvoices();
  const prefix = `INV-${currentYear}-`;
  const yearInvoices = allInvoices.filter(inv => inv.invoiceNo && inv.invoiceNo.startsWith(prefix));
  
  let nextNum = 1;
  if (yearInvoices.length > 0) {
    const nums = yearInvoices.map(inv => {
      const parts = inv.invoiceNo.split('-');
      const numPart = parts[parts.length - 1];
      return parseInt(numPart, 10);
    }).filter(n => !isNaN(n));
    if (nums.length > 0) {
      nextNum = Math.max(...nums) + 1;
    }
  }
  const invoiceNo = `${prefix}${String(nextNum).padStart(3, '0')}`;

  const newInvoice = stripUndefined({
    ...invoice,
    invoiceNo,
    createdAt: new Date().toISOString()
  });
  
  const docRef = await addDoc(colRef, newInvoice);
  return { id: docRef.id, ...newInvoice } as Invoice;
}

export async function deleteInvoice(id: string): Promise<void> {
  const docRef = doc(db, 'invoices', id);
  await deleteDoc(docRef);
}

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined)
  ) as T;
}

/**
 * Package Management Functions
 */
const SEED_PACKAGES: Omit<StudioPackage, 'id'>[] = [
  {
    name: "Royal Wedding Package",
    category: "Wedding Package",
    description: "Complete Wedding Day Traditional + Candid Photography & HD Videography with Premium Album.",
    price: 45000,
    includedServices: [
      { id: "pkg_srv_1", serviceName: "Wedding Day Photography (Candid + Traditional)", description: "Full event coverage from Barat to Vidai", quantity: 1, price: 22000 },
      { id: "pkg_srv_2", serviceName: "Full HD Cinematic Videography", description: "Highlight reel + complete wedding video", quantity: 1, price: 15000 },
      { id: "pkg_srv_3", serviceName: "40-Page Premium Karizma Album", description: "Hardcover padded box + matte finish sheets", quantity: 1, price: 8000 }
    ],
    includedDeliverables: "1 Premium 40-Page Album, 1 Full HD Video USB Pen Drive, 2 Framed Couple Portraits (12x18)",
    validity: "30 Days from Quotation Date",
    termsAndConditions: "1. 50% advance at booking confirmation.\n2. 30% on wedding day.\n3. 20% at album & video delivery.",
    status: "Active",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    name: "Romantic Pre-Wedding Shoot",
    category: "Pre-Wedding Package",
    description: "Outdoor couple shoot with cinematic teaser video and edited high-resolution photos.",
    price: 18000,
    includedServices: [
      { id: "pkg_srv_4", serviceName: "1-Day Outdoor Couple Shoot", description: "Multiple outfit changes & creative posing", quantity: 1, price: 10000 },
      { id: "pkg_srv_5", serviceName: "Cinematic Teaser Video (2-3 Mins)", description: "Color graded 4K teaser with licensed music", quantity: 1, price: 8000 }
    ],
    includedDeliverables: "40 Retouched High-Res Photos, 1 Cinematic Teaser Video, Digital Gallery Link",
    validity: "30 Days from Quotation Date",
    termsAndConditions: "1. Location entry fees or travel outside Fatehpur borne by client.\n2. 50% advance required.",
    status: "Active",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    name: "Birthday Celebration Package",
    category: "Birthday Package",
    description: "3-hour birthday party photography coverage with instant digital sharing & mini photo book.",
    price: 7500,
    includedServices: [
      { id: "pkg_srv_6", serviceName: "Event Photography Coverage (3 Hours)", description: "Cake cutting, family portraits & candid moments", quantity: 1, price: 5000 },
      { id: "pkg_srv_7", serviceName: "20-Page Mini Photo Book", description: "Glossy finish printed birthday album", quantity: 1, price: 2500 }
    ],
    includedDeliverables: "All Edited Photos on Drive/WhatsApp + 1 Mini Photo Book",
    validity: "15 Days from Quotation Date",
    termsAndConditions: "1. 50% advance to lock the event slot.\n2. Extra hours billed at ₹1,000/hour.",
    status: "Active",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    name: "Newborn & Baby Shoot Package",
    category: "Baby Shoot Package",
    description: "Safe studio baby photoshoot with themed props, soft lighting, and framed wall prints.",
    price: 6000,
    includedServices: [
      { id: "pkg_srv_8", serviceName: "Indoor Baby Studio Session (2 Hours)", description: "3 theme setups with sanitized baby props", quantity: 1, price: 4200 },
      { id: "pkg_srv_9", serviceName: "Framed Wall Collage (12x18)", description: "Laminated wooden frame print", quantity: 1, price: 1800 }
    ],
    includedDeliverables: "25 Retouched Baby Portraits + 1 Framed 12x18 Collage",
    validity: "15 Days from Quotation Date",
    termsAndConditions: "1. Parents must accompany baby throughout session.\n2. Rescheduling allowed once with 24h notice.",
    status: "Active",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

export async function getPackages(): Promise<StudioPackage[]> {
  const colRef = collection(db, 'packages');
  const existingSnap = await getDocs(query(colRef, limit(1)));
  if (existingSnap.empty) {
    for (const pkg of SEED_PACKAGES) {
      await addDoc(colRef, pkg);
    }
  }
  const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as StudioPackage));
}

export async function addPackage(pkg: Omit<StudioPackage, 'id' | 'createdAt' | 'updatedAt'>): Promise<StudioPackage> {
  const colRef = collection(db, 'packages');
  const now = new Date().toISOString();
  const payload = stripUndefined({
    ...pkg,
    createdAt: now,
    updatedAt: now
  });
  const docRef = await addDoc(colRef, payload);
  return { id: docRef.id, ...payload } as StudioPackage;
}

export async function updatePackage(id: string, pkg: Partial<Omit<StudioPackage, 'id' | 'createdAt'>>): Promise<void> {
  const docRef = doc(db, 'packages', id);
  await updateDoc(docRef, stripUndefined({
    ...pkg,
    updatedAt: new Date().toISOString()
  }));
}

export async function deletePackage(id: string): Promise<void> {
  const docRef = doc(db, 'packages', id);
  await deleteDoc(docRef);
}

/**
 * Quotation Functions
 */
export async function getQuotations(): Promise<Quotation[]> {
  const colRef = collection(db, 'quotations');
  const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Quotation));
}

export async function addQuotation(
  quotation: Omit<Quotation, 'id' | 'quotationNo' | 'createdAt' | 'updatedAt'>
): Promise<Quotation> {
  const colRef = collection(db, 'quotations');
  const currentYear = new Date().getFullYear();
  const allQuotations = await getQuotations();
  const prefix = `QTN-${currentYear}-`;
  const yearQuotations = allQuotations.filter(q => q.quotationNo && q.quotationNo.startsWith(prefix));

  let nextNum = 1;
  if (yearQuotations.length > 0) {
    const nums = yearQuotations
      .map(q => parseInt(q.quotationNo.split('-').pop() || '', 10))
      .filter(n => !isNaN(n));
    if (nums.length > 0) {
      nextNum = Math.max(...nums) + 1;
    }
  }
  const quotationNo = `${prefix}${String(nextNum).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const newQuotation = stripUndefined({
    ...quotation,
    quotationNo,
    createdAt: now,
    updatedAt: now
  });

  const docRef = await addDoc(colRef, newQuotation);
  return { id: docRef.id, ...newQuotation } as Quotation;
}

export async function updateQuotation(
  id: string,
  updates: Partial<Omit<Quotation, 'id' | 'quotationNo' | 'createdAt'>>
): Promise<void> {
  const docRef = doc(db, 'quotations', id);
  await updateDoc(docRef, stripUndefined({
    ...updates,
    updatedAt: new Date().toISOString()
  }));
}

export async function deleteQuotation(id: string): Promise<void> {
  const docRef = doc(db, 'quotations', id);
  await deleteDoc(docRef);
}

export async function convertQuotationToOrder(params: {
  quotationId: string;
  category: OrderCategory;
  serviceType: string;
  deliveryDate: string;
}): Promise<Order> {
  const { quotationId, category, serviceType, deliveryDate } = params;

  // Determine next SHIV-XXXX order number safely before atomic transaction
  const existingOrders = await getOrders();
  let nextNum = 1001;
  if (existingOrders.length > 0) {
    const ids = existingOrders
      .map(o => parseInt(o.orderId.replace('SHIV-', ''), 10))
      .filter(num => !isNaN(num));
    if (ids.length > 0) {
      nextNum = Math.max(...ids) + 1;
    }
  }
  const orderId = `SHIV-${nextNum}`;

  const quotRef = doc(db, 'quotations', quotationId);
  const newOrderRef = doc(collection(db, 'orders'));

  const createdOrder = await runTransaction(db, async (transaction) => {
    const quotSnap = await transaction.get(quotRef);
    if (!quotSnap.exists()) {
      throw new Error('Quotation record could not be found.');
    }
    const quotData = quotSnap.data() as Omit<Quotation, 'id'>;

    if (quotData.linkedOrderId) {
      throw new Error(`Booking ${quotData.linkedOrderId} has already been created for this quotation. Duplicate bookings are not allowed.`);
    }
    if (quotData.status !== 'Accepted') {
      throw new Error('Only Accepted quotations can be converted into a booking.');
    }

    const itemsSummary = (quotData.items || [])
      .map(item => `${item.serviceName} (Qty: ${item.quantity} × ₹${item.price})`)
      .join('; ');
    const detailsText = [
      quotData.packageName ? `Package: ${quotData.packageName}` : '',
      itemsSummary,
      quotData.includedDeliverables ? `Deliverables: ${quotData.includedDeliverables}` : ''
    ]
      .filter(Boolean)
      .join(' | ');

    const hasPkg = Boolean(quotData.sourcePackageId || (quotData.packageName && quotData.sourceType !== 'manual'));
    const mappedPkgServices = (quotData.items || []).map((item, idx) => ({
      id: item.id || `ord_srv_${idx}`,
      serviceName: item.serviceName,
      description: item.description || '',
      quantity: item.quantity || 1,
      price: item.price || 0
    }));

    const now = new Date().toISOString();
    const orderPayload: Omit<Order, 'id'> = stripUndefined({
      orderId,
      customerId: quotData.customerId,
      customerName: quotData.customerName,
      customerMobile: quotData.customerMobile,
      customerAddress: quotData.customerAddress || '',
      category,
      serviceType: serviceType || quotData.packageName || 'Studio Package',
      details: detailsText || `Converted from Quotation ${quotData.quotationNo}`,
      orderDate: now.split('T')[0],
      deliveryDate,
      totalAmount: quotData.finalAmount,
      advancePayment: quotData.advanceAmount,
      balancePayment: Math.max(0, quotData.finalAmount - quotData.advanceAmount),
      status: 'Pending',
      notes: `Auto-booked from Quotation ${quotData.quotationNo}${quotData.notes ? ` — ${quotData.notes}` : ''}`,
      sourceQuotationId: quotationId,
      sourceQuotationNo: quotData.quotationNo,
      ...(quotData.paymentPlan && quotData.paymentPlan.length > 0
        ? {
            installmentPlanType: quotData.paymentPlanType || 'custom',
            installments: quotData.paymentPlan.map(sanitizeInstallmentForStorage),
            advanceDeductedForPlan: quotData.advanceDeductedForPlan
          }
        : {}),
      ...(hasPkg
        ? {
            packageId: quotData.sourcePackageId,
            packageName: quotData.packageName,
            packagePrice: quotData.finalAmount,
            packageDescription: quotData.packageDescription,
            packageServices: mappedPkgServices,
            packageDeliverables: quotData.includedDeliverables,
            photoVideoDetails: quotData.photoVideoDetails,
            albumDetails: quotData.albumDetails,
            mediaCounts: quotData.mediaCounts,
            packageDuration: quotData.packageDuration,
            otherInclusions: quotData.otherInclusions
          }
        : {}),
      createdAt: now
    });

    transaction.set(newOrderRef, orderPayload);
    transaction.update(quotRef, {
      linkedOrderId: orderId,
      linkedOrderDocId: newOrderRef.id,
      status: 'Booked',
      updatedAt: now
    });

    return { id: newOrderRef.id, ...orderPayload } as Order;
  });

  return createdOrder;
}

/**
 * Payment Collection Functions (Append-only & Protected)
 */
export async function getPayments(): Promise<PaymentRecord[]> {
  const colRef = collection(db, 'payments');
  const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as PaymentRecord));
}

export async function recordPayment(input: {
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerAddress?: string;
  referenceType: 'invoice' | 'order';
  invoiceId?: string;
  invoiceNo?: string;
  orderId?: string;
  orderDocId?: string;
  paymentAmount: number;
  paymentDate: string;
  paymentMode: PaymentRecord['paymentMode'];
  transactionRef: string;
  installmentId?: string;
  notes: string;
}): Promise<PaymentRecord> {
  if (!input.paymentAmount || input.paymentAmount <= 0) {
    throw new Error('Payment amount must be greater than ₹0.');
  }

  const trimmedRef = (input.transactionRef || '').trim();
  const existingPayments = await getPayments();

  // Duplicate transaction reference protection
  if (trimmedRef) {
    const duplicateRef = existingPayments.find(
      p => p.transactionRef && p.transactionRef.trim().toLowerCase() === trimmedRef.toLowerCase()
    );
    if (duplicateRef) {
      throw new Error(
        `Duplicate Transaction ID/Reference "${trimmedRef}" already recorded under Receipt ${duplicateRef.receiptNo}.`
      );
    }
  }

  // Duplicate rapid submission protection (same target, same amount, same date, same mode within 2 minutes)
  const twoMinutesAgo = Date.now() - 2 * 60 * 1000;
  const rapidDuplicate = existingPayments.find(p => {
    const createdMs = new Date(p.createdAt).getTime();
    const sameTarget =
      (input.referenceType === 'invoice' && p.invoiceId === input.invoiceId) ||
      (input.referenceType === 'order' && p.orderDocId === input.orderDocId);
    return (
      sameTarget &&
      p.paymentAmount === input.paymentAmount &&
      p.paymentDate === input.paymentDate &&
      p.paymentMode === input.paymentMode &&
      (p.installmentId || '') === (input.installmentId || '') &&
      !isNaN(createdMs) &&
      createdMs >= twoMinutesAgo
    );
  });

  if (rapidDuplicate) {
    throw new Error(
      `A matching payment of ₹${input.paymentAmount.toLocaleString('en-IN')} (${input.paymentMode}) was just recorded (${rapidDuplicate.receiptNo}). Duplicate entry prevented.`
    );
  }

  // Generate unique Receipt Number: RCPT-YYYY-001
  const currentYear = new Date().getFullYear();
  const prefix = `RCPT-${currentYear}-`;
  const yearPayments = existingPayments.filter(p => p.receiptNo && p.receiptNo.startsWith(prefix));
  let nextNum = 1;
  if (yearPayments.length > 0) {
    const nums = yearPayments
      .map(p => parseInt(p.receiptNo.split('-').pop() || '', 10))
      .filter(n => !isNaN(n));
    if (nums.length > 0) {
      nextNum = Math.max(...nums) + 1;
    }
  }
  const receiptNo = `${prefix}${String(nextNum).padStart(3, '0')}`;

  const newPaymentRef = doc(collection(db, 'payments'));

  const savedPayment = await runTransaction(db, async (transaction) => {
    let totalAmount = 0;
    let previouslyReceived = 0;
    let remainingBefore = 0;
    let resolvedOrderId = input.orderId;
    let resolvedInvoiceId = input.invoiceId;
    let resolvedInvoiceNo = input.invoiceNo;

    let invoiceSnapData: Invoice | null = null;
    let orderSnapData: Order | null = null;
    let quotSnapData: Quotation | null = null;

    const invRef = input.invoiceId ? doc(db, 'invoices', input.invoiceId) : null;
    const ordRef = input.orderDocId ? doc(db, 'orders', input.orderDocId) : null;

    if (invRef) {
      const invSnap = await transaction.get(invRef);
      if (invSnap.exists()) {
        invoiceSnapData = { id: invSnap.id, ...invSnap.data() } as Invoice;
      }
    }
    if (ordRef) {
      const ordSnap = await transaction.get(ordRef);
      if (ordSnap.exists()) {
        orderSnapData = { id: ordSnap.id, ...ordSnap.data() } as Order;
      }
    }

    const quotRef = orderSnapData?.sourceQuotationId
      ? doc(db, 'quotations', orderSnapData.sourceQuotationId)
      : null;
    if (quotRef) {
      const qSnap = await transaction.get(quotRef);
      if (qSnap.exists()) {
        quotSnapData = { id: qSnap.id, ...qSnap.data() } as Quotation;
      }
    }

    // Apply installment update if an installment was targeted and order has installments
    let updatedOrderInstallments: QuotationInstallment[] | undefined;
    let resolvedInstallmentLabel: string | undefined;
    let resolvedInstallmentNumber: number | undefined;

    if (input.installmentId && orderSnapData?.installments && orderSnapData.installments.length > 0) {
      const appliedResult = applyPaymentToInstallments({
        installments: orderSnapData.installments,
        targetInstallmentId: input.installmentId,
        paymentAmount: input.paymentAmount,
        paymentDate: input.paymentDate,
        paymentMode: input.paymentMode,
        transactionRef: trimmedRef
      });
      updatedOrderInstallments = appliedResult.updatedInstallments;
      resolvedInstallmentLabel = appliedResult.targetInstallmentLabel;
      resolvedInstallmentNumber = appliedResult.targetInstallmentNumber;
    }

    if (input.referenceType === 'invoice') {
      if (!invoiceSnapData) {
        throw new Error('Selected invoice record was not found.');
      }
      totalAmount = invoiceSnapData.totalAmount;
      previouslyReceived = invoiceSnapData.advanceAmount;
      remainingBefore = Math.max(0, totalAmount - previouslyReceived);

      if (input.paymentAmount > remainingBefore + 0.01) {
        throw new Error(
          `Payment amount (₹${input.paymentAmount.toLocaleString('en-IN')}) exceeds remaining invoice balance (₹${remainingBefore.toLocaleString('en-IN')}).`
        );
      }

      const newReceived = Math.min(totalAmount, previouslyReceived + input.paymentAmount);
      const newBalance = Math.max(0, totalAmount - newReceived);
      const newStatus: Invoice['status'] =
        newBalance === 0 ? 'Paid' : newReceived > 0 ? 'Partially Paid' : 'Unpaid';

      if (invRef) {
        transaction.update(invRef, {
          advanceAmount: newReceived,
          balanceAmount: newBalance,
          status: newStatus
        });
      }

      // Sync linked order balance & installments safely
      if (ordRef && orderSnapData) {
        const orderUpdates: Record<string, any> = {};
        if (orderSnapData.totalAmount === invoiceSnapData.totalAmount) {
          const syncedOrderReceived = Math.min(orderSnapData.totalAmount, newReceived);
          const syncedOrderBal = Math.max(0, orderSnapData.totalAmount - syncedOrderReceived);
          orderUpdates.advancePayment = syncedOrderReceived;
          orderUpdates.balancePayment = syncedOrderBal;
        }
        if (updatedOrderInstallments) {
          orderUpdates.installments = updatedOrderInstallments;
        }
        if (Object.keys(orderUpdates).length > 0) {
          transaction.update(ordRef, orderUpdates);
        }
      }

      // Sync linked quotation payment plan if applicable
      if (quotRef && quotSnapData && updatedOrderInstallments) {
        transaction.update(quotRef, {
          paymentPlan: updatedOrderInstallments,
          updatedAt: new Date().toISOString()
        });
      }

      resolvedOrderId = invoiceSnapData.orderId;
      resolvedInvoiceId = invoiceSnapData.id;
      resolvedInvoiceNo = invoiceSnapData.invoiceNo;

      const now = new Date().toISOString();
      const paymentPayload = stripUndefined({
        receiptNo,
        customerId: input.customerId,
        customerName: input.customerName,
        customerMobile: input.customerMobile,
        customerAddress: input.customerAddress || invoiceSnapData.customerAddress || '',
        referenceType: 'invoice' as const,
        invoiceId: resolvedInvoiceId,
        invoiceNo: resolvedInvoiceNo,
        orderId: resolvedOrderId,
        orderDocId: input.orderDocId,
        totalAmount,
        previouslyReceived,
        paymentAmount: input.paymentAmount,
        remainingBalance: newBalance,
        paymentDate: input.paymentDate,
        paymentMode: input.paymentMode,
        transactionRef: trimmedRef,
        installmentId: input.installmentId || undefined,
        installmentLabel: resolvedInstallmentLabel,
        installmentNumber: resolvedInstallmentNumber,
        notes: (input.notes || '').trim(),
        createdAt: now
      });

      transaction.set(newPaymentRef, paymentPayload);
      return { id: newPaymentRef.id, ...paymentPayload } as PaymentRecord;
    } else {
      if (!orderSnapData) {
        throw new Error('Selected booking/order record was not found.');
      }
      totalAmount = orderSnapData.totalAmount;
      previouslyReceived = orderSnapData.advancePayment;
      remainingBefore = Math.max(0, totalAmount - previouslyReceived);

      if (input.paymentAmount > remainingBefore + 0.01) {
        throw new Error(
          `Payment amount (₹${input.paymentAmount.toLocaleString('en-IN')}) exceeds remaining booking balance (₹${remainingBefore.toLocaleString('en-IN')}).`
        );
      }

      const newReceived = Math.min(totalAmount, previouslyReceived + input.paymentAmount);
      const newBalance = Math.max(0, totalAmount - newReceived);

      if (ordRef) {
        transaction.update(
          ordRef,
          stripUndefined({
            advancePayment: newReceived,
            balancePayment: newBalance,
            installments: updatedOrderInstallments
          })
        );
      }

      // Sync linked quotation payment plan if applicable
      if (quotRef && quotSnapData && updatedOrderInstallments) {
        transaction.update(quotRef, {
          paymentPlan: updatedOrderInstallments,
          updatedAt: new Date().toISOString()
        });
      }

      // Sync linked invoice if matched and totals align
      if (invRef && invoiceSnapData && invoiceSnapData.totalAmount === orderSnapData.totalAmount) {
        const invStatus: Invoice['status'] =
          newBalance === 0 ? 'Paid' : newReceived > 0 ? 'Partially Paid' : 'Unpaid';
        transaction.update(invRef, {
          advanceAmount: newReceived,
          balanceAmount: newBalance,
          status: invStatus
        });
        resolvedInvoiceId = invoiceSnapData.id;
        resolvedInvoiceNo = invoiceSnapData.invoiceNo;
      }

      const now = new Date().toISOString();
      const paymentPayload = stripUndefined({
        receiptNo,
        customerId: input.customerId,
        customerName: input.customerName,
        customerMobile: input.customerMobile,
        customerAddress: input.customerAddress || orderSnapData.customerAddress || '',
        referenceType: 'order' as const,
        invoiceId: resolvedInvoiceId,
        invoiceNo: resolvedInvoiceNo,
        orderId: orderSnapData.orderId,
        orderDocId: orderSnapData.id,
        totalAmount,
        previouslyReceived,
        paymentAmount: input.paymentAmount,
        remainingBalance: newBalance,
        paymentDate: input.paymentDate,
        paymentMode: input.paymentMode,
        transactionRef: trimmedRef,
        installmentId: input.installmentId || undefined,
        installmentLabel: resolvedInstallmentLabel,
        installmentNumber: resolvedInstallmentNumber,
        notes: (input.notes || '').trim(),
        createdAt: now
      });

      transaction.set(newPaymentRef, paymentPayload);
      return { id: newPaymentRef.id, ...paymentPayload } as PaymentRecord;
    }
  });

  return savedPayment;
}

/**
 * Quick Sale Functions (Direct Walk-In Sales Without Customer Details)
 */
export async function getQuickSales(): Promise<QuickSale[]> {
  const colRef = collection(db, 'quickSales');
  const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as QuickSale));
}

export async function addQuickSale(
  sale: Omit<QuickSale, 'id' | 'saleId' | 'createdAt'>
): Promise<QuickSale> {
  const colRef = collection(db, 'quickSales');
  const currentYear = new Date().getFullYear();
  const existingSales = await getQuickSales();
  const prefix = `QS-${currentYear}-`;
  const yearSales = existingSales.filter(s => s.saleId && s.saleId.startsWith(prefix));

  let nextNum = 1;
  if (yearSales.length > 0) {
    const nums = yearSales
      .map(s => parseInt(s.saleId.split('-').pop() || '', 10))
      .filter(n => !isNaN(n));
    if (nums.length > 0) {
      nextNum = Math.max(...nums) + 1;
    }
  }
  const saleId = `${prefix}${String(nextNum).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const payload = stripUndefined({
    ...sale,
    saleId,
    createdAt: now
  });

  const docRef = await addDoc(colRef, payload);
  return { id: docRef.id, ...payload } as QuickSale;
}

export async function deleteQuickSale(id: string): Promise<void> {
  const docRef = doc(db, 'quickSales', id);
  await deleteDoc(docRef);
}

/**
 * Studio Transfer Orders Module Functions
 * Collections:
 * - externalStudios
 * - transferOrders
 * - transferOrderPayments
 * - transferOrderStatusHistory
 */

export function computeTransferPaymentStatus(
  totalAmount: number,
  paidAmount: number
): TransferPaymentStatus {
  if (paidAmount <= 0) return 'Unpaid';
  if (totalAmount > 0 && paidAmount >= totalAmount) return 'Paid';
  return 'Partially Paid';
}

export async function getExternalStudios(): Promise<ExternalStudio[]> {
  const path = 'externalStudios';
  try {
    const colRef = collection(db, path);
    const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as ExternalStudio));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addExternalStudio(input: {
  studioName: string;
  ownerName?: string;
  contactPerson?: string;
  mobile?: string;
  whatsapp?: string;
  email?: string;
  studioType?: string;
  gstNo?: string;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  pinCode?: string;
  notes?: string;
  internalRemarks?: string;
  registrationDate?: string;
  status?: 'Active' | 'Inactive';
}): Promise<ExternalStudio> {
  const studioName = input.studioName.trim();
  if (!studioName) {
    throw new Error('Studio Name is required.');
  }

  const existing = await getExternalStudios();
  let nextNum = 1;
  if (existing.length > 0) {
    const nums = existing
      .map(s => parseInt((s.studioCode || '').replace('EXT-', ''), 10))
      .filter(n => !isNaN(n));
    if (nums.length > 0) {
      nextNum = Math.max(...nums) + 1;
    }
  }
  const studioCode = `EXT-${String(nextNum).padStart(3, '0')}`;
  const now = new Date().toISOString();
  const todayDate = now.split('T')[0];

  const payload = stripUndefined({
    studioCode,
    studioName,
    ownerName: (input.ownerName || '').trim(),
    contactPerson: (input.contactPerson || '').trim(),
    mobile: (input.mobile || '').trim(),
    whatsapp: (input.whatsapp || '').trim(),
    email: (input.email || '').trim(),
    studioType: (input.studioType || '').trim(),
    gstNo: (input.gstNo || '').trim().toUpperCase(),
    address: (input.address || '').trim(),
    city: (input.city || '').trim(),
    district: (input.district || '').trim(),
    state: (input.state || '').trim(),
    pinCode: (input.pinCode || '').trim(),
    notes: (input.notes || '').trim(),
    internalRemarks: (input.internalRemarks || '').trim(),
    registrationDate: (input.registrationDate || todayDate).trim(),
    status: input.status === 'Inactive' ? ('Inactive' as const) : ('Active' as const),
    createdAt: now,
    updatedAt: now
  });

  const path = 'externalStudios';
  try {
    const docRef = await addDoc(collection(db, path), payload);
    return { id: docRef.id, ...payload } as ExternalStudio;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExternalStudio(
  id: string,
  updates: Partial<Omit<ExternalStudio, 'id' | 'studioCode' | 'createdAt'>>
): Promise<void> {
  const path = `externalStudios/${id}`;
  try {
    const cleanUpdates: Record<string, any> = {
      updatedAt: new Date().toISOString()
    };
    if (updates.studioName !== undefined) cleanUpdates.studioName = updates.studioName.trim();
    if (updates.ownerName !== undefined) cleanUpdates.ownerName = updates.ownerName.trim();
    if (updates.contactPerson !== undefined) cleanUpdates.contactPerson = updates.contactPerson.trim();
    if (updates.mobile !== undefined) cleanUpdates.mobile = updates.mobile.trim();
    if (updates.whatsapp !== undefined) cleanUpdates.whatsapp = updates.whatsapp.trim();
    if (updates.email !== undefined) cleanUpdates.email = updates.email.trim();
    if (updates.studioType !== undefined) cleanUpdates.studioType = updates.studioType.trim();
    if (updates.gstNo !== undefined) cleanUpdates.gstNo = updates.gstNo.trim().toUpperCase();
    if (updates.address !== undefined) cleanUpdates.address = updates.address.trim();
    if (updates.city !== undefined) cleanUpdates.city = updates.city.trim();
    if (updates.district !== undefined) cleanUpdates.district = updates.district.trim();
    if (updates.state !== undefined) cleanUpdates.state = updates.state.trim();
    if (updates.pinCode !== undefined) cleanUpdates.pinCode = updates.pinCode.trim();
    if (updates.notes !== undefined) cleanUpdates.notes = updates.notes.trim();
    if (updates.internalRemarks !== undefined) cleanUpdates.internalRemarks = updates.internalRemarks.trim();
    if (updates.registrationDate !== undefined) cleanUpdates.registrationDate = updates.registrationDate.trim();
    if (updates.status !== undefined) {
      cleanUpdates.status = updates.status === 'Inactive' ? 'Inactive' : 'Active';
    }

    await updateDoc(doc(db, 'externalStudios', id), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateExternalStudioStatus(
  id: string,
  status: 'Active' | 'Inactive'
): Promise<void> {
  return updateExternalStudio(id, { status });
}

export async function deleteExternalStudio(id: string): Promise<void> {
  const path = `externalStudios/${id}`;
  try {
    const [linkedOrdersSnap, linkedPaymentsSnap] = await Promise.all([
      getDocs(query(collection(db, 'transferOrders'), where('studioId', '==', id))),
      getDocs(query(collection(db, 'transferOrderPayments'), where('studioId', '==', id)))
    ]);

    if (!linkedOrdersSnap.empty || !linkedPaymentsSnap.empty) {
      throw new Error(
        `Cannot permanently delete this studio because it has ${linkedOrdersSnap.size} transfer order(s) and ${linkedPaymentsSnap.size} payment record(s). Please set its status to Inactive instead.`
      );
    }

    await deleteDoc(doc(db, 'externalStudios', id));
  } catch (error: any) {
    if (error instanceof Error && error.message.includes('Cannot permanently delete this studio')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getTransferOrders(): Promise<TransferOrder[]> {
  const path = 'transferOrders';
  try {
    const colRef = collection(db, path);
    const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as TransferOrder));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getTransferOrderPayments(): Promise<TransferOrderPayment[]> {
  const path = 'transferOrderPayments';
  try {
    const colRef = collection(db, path);
    const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as TransferOrderPayment));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getTransferOrderStatusHistory(): Promise<TransferOrderStatusHistory[]> {
  const path = 'transferOrderStatusHistory';
  try {
    const colRef = collection(db, path);
    const snap = await getDocs(query(colRef, orderBy('changedAt', 'desc')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as TransferOrderStatusHistory));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function generateNextTransferOrderId(existingOrders: TransferOrder[]): string {
  const currentYear = new Date().getFullYear();
  const prefix = `STO-${currentYear}-`;
  const yearOrders = existingOrders.filter(
    o => o.transferOrderId && o.transferOrderId.startsWith(prefix)
  );
  let nextNum = 1;
  if (yearOrders.length > 0) {
    const nums = yearOrders
      .map(o => parseInt(o.transferOrderId.split('-').pop() || '', 10))
      .filter(n => !isNaN(n));
    if (nums.length > 0) {
      nextNum = Math.max(...nums) + 1;
    }
  }
  return `${prefix}${String(nextNum).padStart(3, '0')}`;
}

function generateNextTransferReceiptNo(existingPayments: TransferOrderPayment[]): string {
  const currentYear = new Date().getFullYear();
  const prefix = `TOR-${currentYear}-`;
  const yearPayments = existingPayments.filter(
    p => p.receiptNo && p.receiptNo.startsWith(prefix)
  );
  let nextNum = 1;
  if (yearPayments.length > 0) {
    const nums = yearPayments
      .map(p => parseInt(p.receiptNo.split('-').pop() || '', 10))
      .filter(n => !isNaN(n));
    if (nums.length > 0) {
      nextNum = Math.max(...nums) + 1;
    }
  }
  return `${prefix}${String(nextNum).padStart(3, '0')}`;
}

function sanitizeFilesForStorage(files: TransferOrderFileRef[] = []): TransferOrderFileRef[] {
  return files.slice(0, 30).map(f =>
    stripUndefined({
      id: f.id || `file_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      category: f.category || 'Other Documents',
      fileName: (f.fileName || 'Attachment').slice(0, 200),
      fileType: (f.fileType || '').slice(0, 100),
      fileSize: typeof f.fileSize === 'number' && f.fileSize >= 0 ? f.fileSize : 0,
      fileUrl: (f.fileUrl || '').slice(0, 1000),
      previewDataUrl:
        f.previewDataUrl && f.previewDataUrl.length <= 180000 ? f.previewDataUrl : '',
      notes: (f.notes || '').slice(0, 500),
      addedAt: f.addedAt || new Date().toISOString()
    })
  );
}

export async function addTransferOrder(input: {
  studioId?: string;
  createNewStudio?: boolean;
  studioName: string;
  contactPerson?: string;
  mobile?: string;
  address?: string;
  studioNotes?: string;
  orderDate: string;
  workCategory: string;
  customWorkCategory?: string;
  workTitle: string;
  workDescription?: string;
  quantity: number;
  deliveryDate: string;
  priority: TransferOrderPriority;
  referenceNumber?: string;
  files?: TransferOrderFileRef[];
  fileNotes?: string;
  workChargesTotal?: number;
  discount?: number;
  isDraft?: boolean;
  eventsCount?: number;
  requirementsCount?: number;
  totalAmount: number;
  advanceReceived: number;
  paymentMode: TransferPaymentMode;
  paymentDate: string;
  paymentReference?: string;
  paymentNotes?: string;
  internalNotes?: string;
}): Promise<{
  order: TransferOrder;
  createdStudio?: ExternalStudio;
  initialPayment?: TransferOrderPayment;
}> {
  const studioName = input.studioName.trim();
  if (!studioName) {
    throw new Error('Studio Name is required.');
  }
  const totalAmount = Math.max(0, Number(input.totalAmount) || 0);
  if (!input.isDraft && totalAmount <= 0) {
    throw new Error('Total Order Amount must be greater than ₹0 (or save as Draft).');
  }
  const advanceReceived = Math.max(0, Number(input.advanceReceived) || 0);
  if (advanceReceived > totalAmount + 0.01) {
    throw new Error('Advance Received cannot exceed Total Order Amount.');
  }

  let resolvedStudioId = (input.studioId || '').trim();
  let createdStudio: ExternalStudio | undefined;

  if (!resolvedStudioId || input.createNewStudio) {
    createdStudio = await addExternalStudio({
      studioName,
      contactPerson: input.contactPerson,
      mobile: input.mobile,
      address: input.address,
      notes: input.studioNotes
    });
    resolvedStudioId = createdStudio.id;
  }

  const [existingOrders, existingPayments] = await Promise.all([
    getTransferOrders(),
    advanceReceived > 0 ? getTransferOrderPayments() : Promise.resolve([])
  ]);

  const transferOrderId = generateNextTransferOrderId(existingOrders);
  const paidAmount = Math.min(totalAmount, advanceReceived);
  const remainingAmount = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);
  const paymentStatus = computeTransferPaymentStatus(totalAmount, paidAmount);
  const now = new Date().toISOString();

  const resolvedCategory =
    input.workCategory === 'Other' && input.customWorkCategory?.trim()
      ? input.customWorkCategory.trim()
      : input.workCategory.trim();

  const orderPayload = stripUndefined({
    transferOrderId,
    studioId: resolvedStudioId,
    studioName,
    contactPerson: (input.contactPerson || '').trim(),
    mobile: (input.mobile || '').trim(),
    address: (input.address || '').trim(),
    studioNotes: (input.studioNotes || '').trim(),
    orderDate: input.orderDate,
    workCategory: resolvedCategory || 'Multi-Service',
    customWorkCategory: (input.customWorkCategory || '').trim(),
    workTitle: (input.workTitle || resolvedCategory || 'Studio Work').trim(),
    workDescription: (input.workDescription || '').trim(),
    quantity: Math.max(1, Number(input.quantity) || 1),
    deliveryDate: input.deliveryDate || input.orderDate,
    priority: input.priority || 'Normal',
    referenceNumber: (input.referenceNumber || '').trim(),
    files: sanitizeFilesForStorage(input.files || []),
    fileNotes: (input.fileNotes || '').trim(),
    workChargesTotal:
      input.workChargesTotal !== undefined ? Math.max(0, Number(input.workChargesTotal) || 0) : undefined,
    discount: input.discount !== undefined ? Math.max(0, Number(input.discount) || 0) : undefined,
    isDraft: input.isDraft !== undefined ? Boolean(input.isDraft) : undefined,
    eventsCount: input.eventsCount !== undefined ? Math.max(0, Number(input.eventsCount) || 0) : undefined,
    requirementsCount:
      input.requirementsCount !== undefined ? Math.max(0, Number(input.requirementsCount) || 0) : undefined,
    totalAmount,
    paidAmount,
    remainingAmount,
    status: 'New' as TransferOrderStatus,
    paymentStatus,
    internalNotes: (input.internalNotes || '').trim(),
    createdAt: now,
    updatedAt: now
  });

  let savedOrder: TransferOrder;
  try {
    const docRef = await addDoc(collection(db, 'transferOrders'), orderPayload);
    savedOrder = { id: docRef.id, ...orderPayload } as TransferOrder;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'transferOrders');
  }

  // Record initial status history
  try {
    await addDoc(collection(db, 'transferOrderStatusHistory'), {
      transferOrderDocId: savedOrder.id,
      transferOrderId: savedOrder.transferOrderId,
      fromStatus: 'Created',
      toStatus: 'New' as TransferOrderStatus,
      note: input.isDraft ? 'Transfer order saved as Draft' : 'Transfer order received and logged',
      changedBy: auth.currentUser?.email || 'Admin',
      changedAt: now
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'transferOrderStatusHistory');
  }

  let initialPayment: TransferOrderPayment | undefined;
  if (paidAmount > 0) {
    const receiptNo = generateNextTransferReceiptNo(existingPayments);
    const paymentPayload = stripUndefined({
      receiptNo,
      transferOrderDocId: savedOrder.id,
      transferOrderId: savedOrder.transferOrderId,
      studioId: resolvedStudioId,
      studioName,
      contactPerson: (input.contactPerson || '').trim(),
      mobile: (input.mobile || '').trim(),
      address: (input.address || '').trim(),
      workTitle: savedOrder.workTitle,
      totalOrderAmount: totalAmount,
      previouslyPaid: 0,
      amount: paidAmount,
      remainingBalance: remainingAmount,
      paymentMode: input.paymentMode || 'Cash',
      paymentDate: input.paymentDate || input.orderDate,
      paymentReference: (input.paymentReference || '').trim(),
      notes: (input.paymentNotes || 'Advance payment at order creation').trim(),
      createdAt: now
    });

    try {
      const payRef = await addDoc(collection(db, 'transferOrderPayments'), paymentPayload);
      initialPayment = { id: payRef.id, ...paymentPayload } as TransferOrderPayment;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'transferOrderPayments');
    }
  }

  return {
    order: savedOrder,
    createdStudio,
    initialPayment
  };
}

export async function updateTransferOrder(
  id: string,
  updates: {
    studioId?: string;
    studioName?: string;
    contactPerson?: string;
    mobile?: string;
    address?: string;
    studioNotes?: string;
    orderDate?: string;
    workCategory?: string;
    customWorkCategory?: string;
    workTitle?: string;
    workDescription?: string;
    quantity?: number;
    deliveryDate?: string;
    priority?: TransferOrderPriority;
    referenceNumber?: string;
    files?: TransferOrderFileRef[];
    fileNotes?: string;
    workChargesTotal?: number;
    discount?: number;
    isDraft?: boolean;
    eventsCount?: number;
    requirementsCount?: number;
    totalAmount?: number;
    internalNotes?: string;
  }
): Promise<void> {
  const orderRef = doc(db, 'transferOrders', id);
  try {
    await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(orderRef);
      if (!snap.exists()) {
        throw new Error('Transfer order record not found.');
      }
      const existing = snap.data() as Omit<TransferOrder, 'id'>;
      const nextTotal =
        updates.totalAmount !== undefined
          ? Math.max(0, Number(updates.totalAmount) || 0)
          : existing.totalAmount;

      if (nextTotal < existing.paidAmount) {
        throw new Error(
          `Total Amount (₹${nextTotal.toLocaleString('en-IN')}) cannot be less than already paid amount (₹${existing.paidAmount.toLocaleString('en-IN')}).`
        );
      }

      const nextRemaining = Math.max(0, Math.round((nextTotal - existing.paidAmount) * 100) / 100);
      const nextPaymentStatus = computeTransferPaymentStatus(nextTotal, existing.paidAmount);

      const resolvedCategory =
        updates.workCategory !== undefined
          ? updates.workCategory === 'Other' && updates.customWorkCategory?.trim()
            ? updates.customWorkCategory.trim()
            : updates.workCategory.trim()
          : existing.workCategory;

      const patch = stripUndefined({
        studioId: updates.studioId !== undefined ? updates.studioId : existing.studioId,
        studioName: updates.studioName !== undefined ? updates.studioName.trim() : existing.studioName,
        contactPerson:
          updates.contactPerson !== undefined ? updates.contactPerson.trim() : existing.contactPerson,
        mobile: updates.mobile !== undefined ? updates.mobile.trim() : existing.mobile,
        address: updates.address !== undefined ? updates.address.trim() : existing.address,
        studioNotes: updates.studioNotes !== undefined ? updates.studioNotes.trim() : existing.studioNotes,
        orderDate: updates.orderDate !== undefined ? updates.orderDate : existing.orderDate,
        workCategory: resolvedCategory,
        customWorkCategory:
          updates.customWorkCategory !== undefined
            ? updates.customWorkCategory.trim()
            : existing.customWorkCategory,
        workTitle: updates.workTitle !== undefined ? updates.workTitle.trim() : existing.workTitle,
        workDescription:
          updates.workDescription !== undefined
            ? updates.workDescription.trim()
            : existing.workDescription,
        quantity:
          updates.quantity !== undefined ? Math.max(1, Number(updates.quantity) || 1) : existing.quantity,
        deliveryDate: updates.deliveryDate !== undefined ? updates.deliveryDate : existing.deliveryDate,
        priority: updates.priority !== undefined ? updates.priority : existing.priority,
        referenceNumber:
          updates.referenceNumber !== undefined
            ? updates.referenceNumber.trim()
            : existing.referenceNumber,
        files:
          updates.files !== undefined
            ? sanitizeFilesForStorage(updates.files)
            : existing.files || [],
        fileNotes: updates.fileNotes !== undefined ? updates.fileNotes.trim() : existing.fileNotes,
        workChargesTotal:
          updates.workChargesTotal !== undefined
            ? Math.max(0, Number(updates.workChargesTotal) || 0)
            : existing.workChargesTotal,
        discount:
          updates.discount !== undefined ? Math.max(0, Number(updates.discount) || 0) : existing.discount,
        isDraft: updates.isDraft !== undefined ? Boolean(updates.isDraft) : existing.isDraft,
        eventsCount:
          updates.eventsCount !== undefined ? Math.max(0, Number(updates.eventsCount) || 0) : existing.eventsCount,
        requirementsCount:
          updates.requirementsCount !== undefined
            ? Math.max(0, Number(updates.requirementsCount) || 0)
            : existing.requirementsCount,
        totalAmount: nextTotal,
        remainingAmount: nextRemaining,
        paymentStatus: nextPaymentStatus,
        internalNotes:
          updates.internalNotes !== undefined ? updates.internalNotes.trim() : existing.internalNotes,
        updatedAt: new Date().toISOString()
      });

      transaction.update(orderRef, patch);
    });
  } catch (error: any) {
    if (error instanceof Error && (error.message.includes('cannot be less') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `transferOrders/${id}`);
  }
}

export async function updateTransferOrderStatus(params: {
  orderDocId: string;
  toStatus: TransferOrderStatus;
  note?: string;
}): Promise<void> {
  const orderRef = doc(db, 'transferOrders', params.orderDocId);
  const historyRef = doc(collection(db, 'transferOrderStatusHistory'));
  const now = new Date().toISOString();

  try {
    await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(orderRef);
      if (!snap.exists()) {
        throw new Error('Transfer order record not found.');
      }
      const existing = snap.data() as Omit<TransferOrder, 'id'>;
      const fromStatus = existing.status;

      transaction.update(orderRef, {
        status: params.toStatus,
        updatedAt: now
      });

      transaction.set(historyRef, {
        transferOrderDocId: params.orderDocId,
        transferOrderId: existing.transferOrderId,
        fromStatus,
        toStatus: params.toStatus,
        note: (params.note || '').trim(),
        changedBy: auth.currentUser?.email || 'Admin',
        changedAt: now
      });
    });
  } catch (error: any) {
    if (error instanceof Error && error.message.includes('not found')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `transferOrders/${params.orderDocId}`);
  }
}

export async function recordTransferOrderPayment(input: {
  transferOrderDocId: string;
  amount: number;
  paymentMode: TransferPaymentMode;
  paymentDate: string;
  paymentReference?: string;
  notes?: string;
}): Promise<TransferOrderPayment> {
  const amount = Math.round((Number(input.amount) || 0) * 100) / 100;
  if (!amount || amount <= 0) {
    throw new Error('Payment amount must be greater than ₹0.');
  }

  const trimmedRef = (input.paymentReference || '').trim();
  const existingPayments = await getTransferOrderPayments();

  if (trimmedRef) {
    const duplicateRef = existingPayments.find(
      p => p.paymentReference && p.paymentReference.trim().toLowerCase() === trimmedRef.toLowerCase()
    );
    if (duplicateRef) {
      throw new Error(
        `Duplicate Payment Reference "${trimmedRef}" already recorded under Receipt ${duplicateRef.receiptNo}.`
      );
    }
  }

  const twoMinutesAgo = Date.now() - 2 * 60 * 1000;
  const rapidDuplicate = existingPayments.find(p => {
    const createdMs = new Date(p.createdAt).getTime();
    return (
      p.transferOrderDocId === input.transferOrderDocId &&
      p.amount === amount &&
      p.paymentDate === input.paymentDate &&
      p.paymentMode === input.paymentMode &&
      !isNaN(createdMs) &&
      createdMs >= twoMinutesAgo
    );
  });

  if (rapidDuplicate) {
    throw new Error(
      `A matching payment of ₹${amount.toLocaleString('en-IN')} (${input.paymentMode}) was just recorded (${rapidDuplicate.receiptNo}).`
    );
  }

  const receiptNo = generateNextTransferReceiptNo(existingPayments);
  const orderRef = doc(db, 'transferOrders', input.transferOrderDocId);
  const newPaymentRef = doc(collection(db, 'transferOrderPayments'));

  try {
    const saved = await runTransaction(db, async (transaction) => {
      const orderSnap = await transaction.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Transfer order record not found.');
      }

      const orderData = orderSnap.data() as Omit<TransferOrder, 'id'>;
      if (orderData.status === 'Cancelled') {
        throw new Error('Cannot record payment for a cancelled transfer order.');
      }

      const totalAmount = Math.max(0, Number(orderData.totalAmount) || 0);
      const previouslyPaid = Math.max(0, Number(orderData.paidAmount) || 0);
      const remainingBefore = Math.max(0, Math.round((totalAmount - previouslyPaid) * 100) / 100);

      if (amount > remainingBefore + 0.01) {
        throw new Error(
          `Payment amount (₹${amount.toLocaleString('en-IN')}) exceeds remaining balance (₹${remainingBefore.toLocaleString('en-IN')}).`
        );
      }

      const newPaidAmount = Math.min(totalAmount, Math.round((previouslyPaid + amount) * 100) / 100);
      const newRemaining = Math.max(0, Math.round((totalAmount - newPaidAmount) * 100) / 100);
      const newPaymentStatus = computeTransferPaymentStatus(totalAmount, newPaidAmount);
      const now = new Date().toISOString();

      transaction.update(orderRef, {
        paidAmount: newPaidAmount,
        remainingAmount: newRemaining,
        paymentStatus: newPaymentStatus,
        updatedAt: now
      });

      const paymentPayload = stripUndefined({
        receiptNo,
        transferOrderDocId: input.transferOrderDocId,
        transferOrderId: orderData.transferOrderId,
        studioId: orderData.studioId,
        studioName: orderData.studioName,
        contactPerson: orderData.contactPerson || '',
        mobile: orderData.mobile || '',
        address: orderData.address || '',
        workTitle: orderData.workTitle,
        totalOrderAmount: totalAmount,
        previouslyPaid,
        amount,
        remainingBalance: newRemaining,
        paymentMode: input.paymentMode,
        paymentDate: input.paymentDate,
        paymentReference: trimmedRef,
        notes: (input.notes || '').trim(),
        createdAt: now
      });

      transaction.set(newPaymentRef, paymentPayload);
      return { id: newPaymentRef.id, ...paymentPayload } as TransferOrderPayment;
    });

    return saved;
  } catch (error: any) {
    if (
      error instanceof Error &&
      (error.message.includes('exceeds') ||
        error.message.includes('not found') ||
        error.message.includes('cancelled'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `transferOrderPayments`);
  }
}

export async function deleteTransferOrder(id: string): Promise<void> {
  const path = `transferOrders/${id}`;
  try {
    const [eventsSnap, reqSnap] = await Promise.all([
      getDocs(query(collection(db, 'transferOrderEvents'), where('transferOrderDocId', '==', id))),
      getDocs(query(collection(db, 'transferWorkRequirements'), where('transferOrderDocId', '==', id)))
    ]);
    await Promise.all([
      ...eventsSnap.docs.map(d => deleteDoc(doc(db, 'transferOrderEvents', d.id))),
      ...reqSnap.docs.map(d => deleteDoc(doc(db, 'transferWorkRequirements', d.id)))
    ]);
    await deleteDoc(doc(db, 'transferOrders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * ============================================================================
 * Multi-Service Catalog, Events & Work Requirements for Transfer Orders
 * ============================================================================
 */
function slugifyCatalogKey(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);
}

export const DEFAULT_TRANSFER_SERVICE_CATALOG: Array<{
  id: string;
  categoryName: string;
  serviceName: string;
}> = [
  // PHOTOGRAPHY
  ...[
    'Traditional Photography',
    'Candid Photography',
    'Cinematic Photography',
    'Wedding Photography',
    'Pre-Wedding Photography',
    'Engagement Photography',
    'Ring Ceremony Photography',
    'Haldi Photography',
    'Mehndi Photography',
    'Birthday Photography',
    'Baby Photography',
    'Maternity Photography',
    'Portrait Photography',
    'Model Photography',
    'Product Photography',
    'Outdoor Photography',
    'Drone Photography',
    'Other Photography'
  ].map(serviceName => ({
    id: `svc_photo_${slugifyCatalogKey(serviceName)}`,
    categoryName: 'Photography',
    serviceName
  })),
  // VIDEOGRAPHY
  ...[
    'Traditional Videography',
    'Cinematic Videography',
    'Wedding Cinematography',
    'Pre-Wedding Videography',
    'Engagement Videography',
    'Event Videography',
    'Drone Videography',
    'Gimbal Videography',
    'Live Streaming',
    'Documentary Video',
    'Full Event Video',
    'Wedding Highlight',
    'Wedding Teaser',
    'Wedding Trailer',
    'Short Reels',
    'Other Videography'
  ].map(serviceName => ({
    id: `svc_video_${slugifyCatalogKey(serviceName)}`,
    categoryName: 'Videography',
    serviceName
  })),
  // CREW & TECHNICAL SERVICES
  ...[
    'Photographer',
    'Candid Photographer',
    'Videographer',
    'Cinematographer',
    'Drone Operator',
    'Gimbal Operator',
    'Light Man',
    'Camera Assistant',
    'Video Assistant',
    'Sound Operator',
    'Live Streaming Operator',
    'Production Assistant',
    'Event Coordinator'
  ].map(serviceName => ({
    id: `svc_crew_${slugifyCatalogKey(serviceName)}`,
    categoryName: 'Crew & Technical Services',
    serviceName
  })),
  // EDITING & DESIGNING
  ...[
    'Photo Editing',
    'Photo Retouching',
    'Color Grading',
    'Video Editing',
    'Reels Editing',
    'Wedding Teaser Editing',
    'Wedding Trailer Editing',
    'Wedding Highlight Editing',
    'Album Designing',
    'Album Layout Correction'
  ].map(serviceName => ({
    id: `svc_edit_${slugifyCatalogKey(serviceName)}`,
    categoryName: 'Editing & Designing',
    serviceName
  })),
  // PRINTING & PRODUCTS
  ...[
    'Photo Printing',
    'Album Printing',
    'Photo Frame',
    'LED Frame',
    'Wedding Card Printing',
    'Mug & Sublimation',
    'T-Shirt Printing',
    'Other Printing Work'
  ].map(serviceName => ({
    id: `svc_print_${slugifyCatalogKey(serviceName)}`,
    categoryName: 'Printing & Products',
    serviceName
  }))
];

export async function getTransferServiceCatalog(): Promise<TransferServiceItem[]> {
  const path = 'transferServiceCatalog';
  try {
    const colRef = collection(db, path);
    const probe = await getDocs(query(colRef, limit(1)));
    if (probe.empty) {
      const now = new Date().toISOString();
      await Promise.all(
        DEFAULT_TRANSFER_SERVICE_CATALOG.map(item =>
          setDoc(doc(db, path, item.id), {
            categoryName: item.categoryName,
            serviceName: item.serviceName,
            isDefault: true,
            isActive: true,
            createdAt: now,
            updatedAt: now
          })
        )
      );
    }
    const snap = await getDocs(colRef);
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as TransferServiceItem));
    const groupOrder: Record<string, number> = {
      Photography: 1,
      Videography: 2,
      'Crew & Technical Services': 3,
      'Editing & Designing': 4,
      'Printing & Products': 5
    };
    return list.sort((a, b) => {
      const gDiff = (groupOrder[a.categoryName] || 99) - (groupOrder[b.categoryName] || 99);
      if (gDiff !== 0) return gDiff;
      const catDiff = a.categoryName.localeCompare(b.categoryName);
      if (catDiff !== 0) return catDiff;
      return a.serviceName.localeCompare(b.serviceName);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addTransferServiceItem(input: {
  categoryName: string;
  serviceName: string;
}): Promise<TransferServiceItem> {
  const categoryName = input.categoryName.trim();
  const serviceName = input.serviceName.trim();
  if (!categoryName || !serviceName) {
    throw new Error('Category Name and Service Name are required.');
  }

  const existing = await getTransferServiceCatalog();
  const duplicate = existing.find(
    item =>
      item.serviceName.trim().toLowerCase() === serviceName.toLowerCase() &&
      item.categoryName.trim().toLowerCase() === categoryName.toLowerCase()
  );
  if (duplicate) {
    throw new Error(
      `Service "${duplicate.serviceName}" already exists under "${duplicate.categoryName}".`
    );
  }
  const sameServiceOtherCat = existing.find(
    item => item.serviceName.trim().toLowerCase() === serviceName.toLowerCase()
  );
  if (sameServiceOtherCat) {
    throw new Error(
      `An equivalent service "${sameServiceOtherCat.serviceName}" already exists under "${sameServiceOtherCat.categoryName}".`
    );
  }

  const now = new Date().toISOString();
  const payload = {
    categoryName,
    serviceName,
    isDefault: false,
    isActive: true,
    createdAt: now,
    updatedAt: now
  };
  try {
    const docRef = await addDoc(collection(db, 'transferServiceCatalog'), payload);
    return { id: docRef.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'transferServiceCatalog');
  }
}

export async function updateTransferServiceItem(
  id: string,
  updates: {
    categoryName?: string;
    serviceName?: string;
    isActive?: boolean;
  }
): Promise<void> {
  const path = `transferServiceCatalog/${id}`;
  try {
    const existingAll = await getTransferServiceCatalog();
    const target = existingAll.find(item => item.id === id);
    if (!target) {
      throw new Error('Service item not found.');
    }

    const nextCategory =
      updates.categoryName !== undefined ? updates.categoryName.trim() : target.categoryName;
    const nextService =
      updates.serviceName !== undefined ? updates.serviceName.trim() : target.serviceName;
    if (!nextCategory || !nextService) {
      throw new Error('Category Name and Service Name cannot be empty.');
    }

    const dup = existingAll.find(
      item =>
        item.id !== id &&
        item.serviceName.trim().toLowerCase() === nextService.toLowerCase() &&
        item.categoryName.trim().toLowerCase() === nextCategory.toLowerCase()
    );
    if (dup) {
      throw new Error(`Service "${dup.serviceName}" already exists under "${dup.categoryName}".`);
    }

    const patch: Record<string, any> = {
      updatedAt: new Date().toISOString()
    };
    if (updates.categoryName !== undefined) patch.categoryName = nextCategory;
    if (updates.serviceName !== undefined) patch.serviceName = nextService;
    if (updates.isActive !== undefined) patch.isActive = updates.isActive;

    await updateDoc(doc(db, 'transferServiceCatalog', id), patch);
  } catch (error: any) {
    if (error instanceof Error && (error.message.includes('already exists') || error.message.includes('cannot be empty') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getTransferOrderEvents(): Promise<TransferOrderEvent[]> {
  const path = 'transferOrderEvents';
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as TransferOrderEvent))
      .sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addTransferOrderEvent(input: {
  id?: string;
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
}): Promise<TransferOrderEvent> {
  if (!input.eventName.trim() || !input.eventDate.trim()) {
    throw new Error('Event Name and Event Date are required.');
  }
  const existing = await getTransferOrderEvents();
  const orderEvents = existing.filter(e => e.transferOrderDocId === input.transferOrderDocId);
  const eventCode = `EVT-${String(orderEvents.length + 1).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const payload = stripUndefined({
    eventCode,
    transferOrderDocId: input.transferOrderDocId,
    transferOrderId: input.transferOrderId,
    studioId: input.studioId,
    studioName: input.studioName,
    eventName: input.eventName.trim(),
    eventDate: input.eventDate.trim(),
    reportingTime: (input.reportingTime || '').trim() || undefined,
    endTime: (input.endTime || '').trim() || undefined,
    venue: (input.venue || '').trim() || undefined,
    location: (input.location || '').trim() || undefined,
    instructions: (input.instructions || '').trim() || undefined,
    sortOrder: input.sortOrder ?? orderEvents.length + 1,
    createdAt: now,
    updatedAt: now
  });

  try {
    if (input.id && /^[a-zA-Z0-9_-]+$/.test(input.id)) {
      await setDoc(doc(db, 'transferOrderEvents', input.id), payload);
      return { id: input.id, ...payload } as TransferOrderEvent;
    }
    const docRef = await addDoc(collection(db, 'transferOrderEvents'), payload);
    return { id: docRef.id, ...payload } as TransferOrderEvent;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'transferOrderEvents');
  }
}

export async function updateTransferOrderEvent(
  id: string,
  updates: {
    eventName?: string;
    eventDate?: string;
    reportingTime?: string;
    endTime?: string;
    venue?: string;
    location?: string;
    instructions?: string;
    sortOrder?: number;
  }
): Promise<void> {
  const path = `transferOrderEvents/${id}`;
  try {
    const ref = doc(db, 'transferOrderEvents', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Event not found.');
    const existing = snap.data() as Omit<TransferOrderEvent, 'id'>;
    const now = new Date().toISOString();

    const nextDoc = stripUndefined({
      eventCode: existing.eventCode,
      transferOrderDocId: existing.transferOrderDocId,
      transferOrderId: existing.transferOrderId,
      studioId: existing.studioId,
      studioName: existing.studioName,
      eventName: updates.eventName !== undefined ? updates.eventName.trim() : existing.eventName,
      eventDate: updates.eventDate !== undefined ? updates.eventDate.trim() : existing.eventDate,
      reportingTime:
        updates.reportingTime !== undefined
          ? updates.reportingTime.trim() || undefined
          : existing.reportingTime,
      endTime:
        updates.endTime !== undefined ? updates.endTime.trim() || undefined : existing.endTime,
      venue: updates.venue !== undefined ? updates.venue.trim() || undefined : existing.venue,
      location:
        updates.location !== undefined ? updates.location.trim() || undefined : existing.location,
      instructions:
        updates.instructions !== undefined
          ? updates.instructions.trim() || undefined
          : existing.instructions,
      sortOrder: updates.sortOrder !== undefined ? updates.sortOrder : existing.sortOrder,
      createdAt: existing.createdAt,
      updatedAt: now
    });

    await setDoc(ref, nextDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransferOrderEvent(eventId: string): Promise<void> {
  const path = `transferOrderEvents/${eventId}`;
  try {
    await deleteDoc(doc(db, 'transferOrderEvents', eventId));
    // Unlink any work requirements pointing to this event
    const reqSnap = await getDocs(
      query(collection(db, 'transferWorkRequirements'), where('eventId', '==', eventId))
    );
    const now = new Date().toISOString();
    await Promise.all(
      reqSnap.docs.map(d => {
        const existing = d.data() as Omit<TransferWorkRequirement, 'id'>;
        const cleaned = stripUndefined({
          ...existing,
          eventId: undefined,
          eventName: undefined,
          updatedAt: now
        });
        return setDoc(doc(db, 'transferWorkRequirements', d.id), cleaned);
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getTransferWorkRequirements(): Promise<TransferWorkRequirement[]> {
  const path = 'transferWorkRequirements';
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as TransferWorkRequirement))
      .sort((a, b) =>
        (a.eventDate || a.deliveryDeadline || a.createdAt || '').localeCompare(
          b.eventDate || b.deliveryDeadline || b.createdAt || ''
        )
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function sanitizeCrewRequirements(items: TransferCrewRoleNeed[] = []): TransferCrewRoleNeed[] {
  return items
    .filter(item => item.designation && item.designation.trim() && Number(item.count) > 0)
    .slice(0, 15)
    .map(item => ({
      id: item.id || `role_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      designation: item.designation.trim().slice(0, 120),
      count: Math.max(1, Math.round(Number(item.count) || 1))
    }));
}

export async function addTransferWorkRequirement(input: {
  id?: string;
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
  crewRequirements?: TransferCrewRoleNeed[];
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
  status?: TransferWorkStatus;
}): Promise<TransferWorkRequirement> {
  if (!input.workCategory.trim() || !input.serviceName.trim()) {
    throw new Error('Work Category and Service Name are required.');
  }

  const existing = await getTransferWorkRequirements();
  const orderReqs = existing.filter(r => r.transferOrderDocId === input.transferOrderDocId);
  const requirementCode = `WRK-${String(orderReqs.length + 1).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const sanitizedRoles = sanitizeCrewRequirements(input.crewRequirements || []);
  const roleCountSum = sanitizedRoles.reduce((sum, r) => sum + r.count, 0);
  const effectivePeople = Math.max(
    roleCountSum,
    Math.max(0, Math.round(Number(input.requiredPeople) || 0))
  );

  const cleanPrice =
    input.price !== undefined &&
    input.price !== null &&
    String(input.price).trim() !== '' &&
    !isNaN(Number(input.price)) &&
    Number(input.price) >= 0
      ? Math.round(Number(input.price) * 100) / 100
      : undefined;

  const payload = stripUndefined({
    requirementCode,
    transferOrderDocId: input.transferOrderDocId,
    transferOrderId: input.transferOrderId,
    studioId: input.studioId,
    studioName: input.studioName,
    eventId: (input.eventId || '').trim() || undefined,
    eventName: (input.eventName || '').trim() || undefined,
    workCategory: input.workCategory.trim(),
    serviceName: input.serviceName.trim(),
    workDescription: (input.workDescription || '').trim() || undefined,
    quantity: Math.max(1, Math.round(Number(input.quantity) || 1)),
    requiredPeople: effectivePeople,
    crewRequirements: sanitizedRoles,
    eventDate: (input.eventDate || '').trim() || undefined,
    reportingTime: (input.reportingTime || '').trim() || undefined,
    startTime: (input.startTime || '').trim() || undefined,
    endTime: (input.endTime || '').trim() || undefined,
    venue: (input.venue || '').trim() || undefined,
    location: (input.location || '').trim() || undefined,
    deliveryDeadline: (input.deliveryDeadline || '').trim() || undefined,
    specialInstructions: (input.specialInstructions || '').trim() || undefined,
    price: cleanPrice,
    notes: (input.notes || '').trim() || undefined,
    status: input.status || ('Pending' as TransferWorkStatus),
    createdAt: now,
    updatedAt: now
  });

  try {
    if (input.id && /^[a-zA-Z0-9_-]+$/.test(input.id)) {
      await setDoc(doc(db, 'transferWorkRequirements', input.id), payload);
      return { id: input.id, ...payload } as TransferWorkRequirement;
    }
    const docRef = await addDoc(collection(db, 'transferWorkRequirements'), payload);
    return { id: docRef.id, ...payload } as TransferWorkRequirement;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'transferWorkRequirements');
  }
}

export async function updateTransferWorkRequirement(
  id: string,
  updates: {
    eventId?: string | null;
    eventName?: string | null;
    workCategory?: string;
    serviceName?: string;
    workDescription?: string;
    quantity?: number;
    requiredPeople?: number;
    crewRequirements?: TransferCrewRoleNeed[];
    eventDate?: string;
    reportingTime?: string;
    startTime?: string;
    endTime?: string;
    venue?: string;
    location?: string;
    deliveryDeadline?: string;
    specialInstructions?: string;
    price?: number | null;
    notes?: string;
    status?: TransferWorkStatus;
  }
): Promise<void> {
  const path = `transferWorkRequirements/${id}`;
  try {
    const ref = doc(db, 'transferWorkRequirements', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error('Work requirement not found.');
    }
    const existing = snap.data() as Omit<TransferWorkRequirement, 'id'>;
    const now = new Date().toISOString();

    const nextRoles =
      updates.crewRequirements !== undefined
        ? sanitizeCrewRequirements(updates.crewRequirements)
        : existing.crewRequirements || [];
    const roleSum = nextRoles.reduce((sum, r) => sum + r.count, 0);
    const rawPeople =
      updates.requiredPeople !== undefined
        ? Math.max(0, Math.round(Number(updates.requiredPeople) || 0))
        : existing.requiredPeople;
    const effectivePeople = Math.max(roleSum, rawPeople);

    let nextPrice = existing.price;
    if (updates.price === null) {
      nextPrice = undefined;
    } else if (updates.price !== undefined && !isNaN(Number(updates.price))) {
      nextPrice = Math.max(0, Math.round(Number(updates.price) * 100) / 100);
    }

    const nextDoc = stripUndefined({
      requirementCode: existing.requirementCode,
      transferOrderDocId: existing.transferOrderDocId,
      transferOrderId: existing.transferOrderId,
      studioId: existing.studioId,
      studioName: existing.studioName,
      eventId:
        updates.eventId === null
          ? undefined
          : updates.eventId !== undefined
          ? updates.eventId.trim() || undefined
          : existing.eventId,
      eventName:
        updates.eventName === null
          ? undefined
          : updates.eventName !== undefined
          ? updates.eventName.trim() || undefined
          : existing.eventName,
      workCategory:
        updates.workCategory !== undefined ? updates.workCategory.trim() : existing.workCategory,
      serviceName:
        updates.serviceName !== undefined ? updates.serviceName.trim() : existing.serviceName,
      workDescription:
        updates.workDescription !== undefined
          ? updates.workDescription.trim() || undefined
          : existing.workDescription,
      quantity:
        updates.quantity !== undefined
          ? Math.max(1, Math.round(Number(updates.quantity) || 1))
          : existing.quantity,
      requiredPeople: effectivePeople,
      crewRequirements: nextRoles,
      eventDate:
        updates.eventDate !== undefined ? updates.eventDate.trim() || undefined : existing.eventDate,
      reportingTime:
        updates.reportingTime !== undefined
          ? updates.reportingTime.trim() || undefined
          : existing.reportingTime,
      startTime:
        updates.startTime !== undefined ? updates.startTime.trim() || undefined : existing.startTime,
      endTime: updates.endTime !== undefined ? updates.endTime.trim() || undefined : existing.endTime,
      venue: updates.venue !== undefined ? updates.venue.trim() || undefined : existing.venue,
      location:
        updates.location !== undefined ? updates.location.trim() || undefined : existing.location,
      deliveryDeadline:
        updates.deliveryDeadline !== undefined
          ? updates.deliveryDeadline.trim() || undefined
          : existing.deliveryDeadline,
      specialInstructions:
        updates.specialInstructions !== undefined
          ? updates.specialInstructions.trim() || undefined
          : existing.specialInstructions,
      price: nextPrice,
      notes: updates.notes !== undefined ? updates.notes.trim() || undefined : existing.notes,
      status: updates.status !== undefined ? updates.status : existing.status,
      createdAt: existing.createdAt,
      updatedAt: now
    });

    await setDoc(ref, nextDoc);
  } catch (error: any) {
    if (error instanceof Error && error.message.includes('not found')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTransferWorkRequirementStatus(
  id: string,
  status: TransferWorkStatus
): Promise<void> {
  return updateTransferWorkRequirement(id, { status });
}

export async function deleteTransferWorkRequirement(id: string): Promise<void> {
  const path = `transferWorkRequirements/${id}`;
  try {
    await deleteDoc(doc(db, 'transferWorkRequirements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncTransferOrderCountsAndTotals(orderDocId: string): Promise<void> {
  try {
    const [eventsSnap, reqSnap] = await Promise.all([
      getDocs(query(collection(db, 'transferOrderEvents'), where('transferOrderDocId', '==', orderDocId))),
      getDocs(query(collection(db, 'transferWorkRequirements'), where('transferOrderDocId', '==', orderDocId)))
    ]);
    const reqs = reqSnap.docs.map(d => d.data() as TransferWorkRequirement);
    const workChargesTotal = reqs
      .filter(r => r.status !== 'Cancelled')
      .reduce((sum, r) => sum + (Number(r.price) || 0), 0);

    await updateDoc(doc(db, 'transferOrders', orderDocId), {
      eventsCount: eventsSnap.size,
      requirementsCount: reqs.length,
      workChargesTotal: Math.round(workChargesTotal * 100) / 100,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    console.warn('Could not sync transfer order summary counts:', error);
  }
}

/**
 * ============================================================================
 * Photography, Videography & Production Crew Management Module
 * Collections:
 * - staffDesignations
 * - staffMembers
 * - staffUsers
 * - staffEmailInvites
 * - admins
 * - crewAssignments
 * - staffPayments
 * ============================================================================
 */

export const DEFAULT_STAFF_DESIGNATIONS: Array<{
  id: string;
  name: string;
  category: DesignationCategory;
}> = [
  // Photography Team
  { id: 'desig_photographer', name: 'Photographer', category: 'Photography Team' },
  { id: 'desig_main_photographer', name: 'Main Photographer', category: 'Photography Team' },
  { id: 'desig_traditional_photographer', name: 'Traditional Photographer', category: 'Photography Team' },
  { id: 'desig_candid_photographer', name: 'Candid Photographer', category: 'Photography Team' },
  { id: 'desig_prewedding_photographer', name: 'Pre-Wedding Photographer', category: 'Photography Team' },
  { id: 'desig_portrait_photographer', name: 'Portrait Photographer', category: 'Photography Team' },
  // Videography Team
  { id: 'desig_videographer', name: 'Videographer', category: 'Videography Team' },
  { id: 'desig_main_videographer', name: 'Main Videographer', category: 'Videography Team' },
  { id: 'desig_traditional_videographer', name: 'Traditional Videographer', category: 'Videography Team' },
  { id: 'desig_cinematographer', name: 'Cinematographer', category: 'Videography Team' },
  { id: 'desig_drone_operator', name: 'Drone Operator', category: 'Videography Team' },
  { id: 'desig_gimbal_operator', name: 'Gimbal Operator', category: 'Videography Team' },
  // Technical Crew
  { id: 'desig_light_man', name: 'Light Man', category: 'Technical Crew' },
  { id: 'desig_camera_assistant', name: 'Camera Assistant', category: 'Technical Crew' },
  { id: 'desig_video_assistant', name: 'Video Assistant', category: 'Technical Crew' },
  { id: 'desig_sound_operator', name: 'Sound Operator', category: 'Technical Crew' },
  { id: 'desig_live_streaming_operator', name: 'Live Streaming Operator', category: 'Technical Crew' },
  { id: 'desig_production_assistant', name: 'Production Assistant', category: 'Technical Crew' },
  { id: 'desig_equipment_assistant', name: 'Equipment Assistant', category: 'Technical Crew' },
  // Editing & Designing Team
  { id: 'desig_photo_editor', name: 'Photo Editor', category: 'Editing & Designing Team' },
  { id: 'desig_video_editor', name: 'Video Editor', category: 'Editing & Designing Team' },
  { id: 'desig_reels_editor', name: 'Reels Editor', category: 'Editing & Designing Team' },
  { id: 'desig_album_designer', name: 'Album Designer', category: 'Editing & Designing Team' },
  { id: 'desig_graphic_designer', name: 'Graphic Designer', category: 'Editing & Designing Team' },
  { id: 'desig_printing_operator', name: 'Printing Operator', category: 'Editing & Designing Team' },
  { id: 'desig_album_printing_operator', name: 'Album Printing Operator', category: 'Editing & Designing Team' },
  // Other
  { id: 'desig_event_coordinator', name: 'Event Coordinator', category: 'Other' },
  { id: 'desig_delivery_staff', name: 'Delivery Staff', category: 'Other' },
  { id: 'desig_other', name: 'Other', category: 'Other' }
];

export type SessionRoleResult =
  | { role: 'admin' }
  | { role: 'staff'; staffLink: StaffUserLink }
  | { role: 'unauthorized'; reason: string };

export async function resolveUserSessionRole(user: {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}): Promise<SessionRoleResult> {
  // 1. Check explicit Staff User link first
  try {
    const staffUserSnap = await getDoc(doc(db, 'staffUsers', user.uid));
    if (staffUserSnap.exists()) {
      const link = staffUserSnap.data() as StaffUserLink;
      if (!link.isActive) {
        return {
          role: 'unauthorized',
          reason: 'Your staff crew account is currently deactivated. Contact Studio Admin.'
        };
      }
      return { role: 'staff', staffLink: link };
    }
  } catch (err) {
    console.warn('Staff link check skipped or denied:', err);
  }

  // 2. Check Admin bootstrap emails or explicit /admins/{uid}
  const normalizedEmail = (user.email || '').trim().toLowerCase();
  if (
    (normalizedEmail === 'arvindeducation28@gmail.com' && user.emailVerified) ||
    normalizedEmail === 'admin@shivstudio.com'
  ) {
    return { role: 'admin' };
  }

  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) {
      return { role: 'admin' };
    }
  } catch (err) {
    console.warn('Admin doc check failed:', err);
  }

  // 3. Check verified Staff Email Invite (e.g. Staff signing in with Google)
  if (normalizedEmail && user.emailVerified) {
    try {
      const inviteSnap = await getDoc(doc(db, 'staffEmailInvites', normalizedEmail));
      if (inviteSnap.exists()) {
        const invite = inviteSnap.data() as {
          staffId: string;
          email: string;
          staffName: string;
          isActive: boolean;
          canViewOwnPayments: boolean;
        };
        if (!invite.isActive) {
          return {
            role: 'unauthorized',
            reason: 'Your staff crew invitation is inactive. Contact Studio Admin.'
          };
        }
        const now = new Date().toISOString();
        const linkPayload: StaffUserLink = {
          uid: user.uid,
          staffId: invite.staffId,
          email: normalizedEmail,
          staffName: invite.staffName,
          isActive: true,
          canViewOwnPayments: Boolean(invite.canViewOwnPayments),
          createdAt: now,
          updatedAt: now
        };
        await setDoc(doc(db, 'staffUsers', user.uid), linkPayload);
        await updateDoc(doc(db, 'staffMembers', invite.staffId), {
          authUid: user.uid,
          updatedAt: now
        });
        return { role: 'staff', staffLink: linkPayload };
      }
    } catch (err) {
      console.warn('Staff invite check failed:', err);
    }
  }

  return {
    role: 'unauthorized',
    reason:
      'This account is not authorized as an Admin or active Staff Member. Sign in with the studio Admin account or ask Admin to enable your Staff Login email.'
  };
}

/**
 * Staff Designations
 */
export async function getStaffDesignations(): Promise<StaffDesignation[]> {
  const path = 'staffDesignations';
  try {
    const colRef = collection(db, path);
    const snap = await getDocs(colRef);
    const existingIds = new Set(snap.docs.map(d => d.id));
    const missingDefaults = DEFAULT_STAFF_DESIGNATIONS.filter(item => !existingIds.has(item.id));
    if (missingDefaults.length > 0) {
      const now = new Date().toISOString();
      await Promise.all(
        missingDefaults.map(item =>
          setDoc(doc(db, path, item.id), {
            name: item.name,
            category: item.category,
            isDefault: true,
            isActive: true,
            createdAt: now,
            updatedAt: now
          }).catch(() => {})
        )
      );
    }
    const finalSnap = missingDefaults.length > 0 ? await getDocs(colRef) : snap;
    const items = finalSnap.docs.map(d => ({ id: d.id, ...d.data() } as StaffDesignation));
    const categoryOrder: Record<DesignationCategory, number> = {
      'Photography Team': 1,
      'Videography Team': 2,
      'Technical Crew': 3,
      'Editing & Designing Team': 4,
      Other: 5
    };
    return items.sort((a, b) => {
      const catDiff = (categoryOrder[a.category] || 99) - (categoryOrder[b.category] || 99);
      if (catDiff !== 0) return catDiff;
      return a.name.localeCompare(b.name);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addStaffDesignation(input: {
  name: string;
  category: DesignationCategory;
}): Promise<StaffDesignation> {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Designation name is required.');
  }
  const existing = await getStaffDesignations();
  const duplicate = existing.find(d => d.name.toLowerCase() === name.toLowerCase());
  if (duplicate) {
    throw new Error(`Designation "${duplicate.name}" already exists.`);
  }
  const now = new Date().toISOString();
  const payload = {
    name,
    category: input.category,
    isDefault: false,
    isActive: true,
    createdAt: now,
    updatedAt: now
  };
  try {
    const docRef = await addDoc(collection(db, 'staffDesignations'), payload);
    return { id: docRef.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'staffDesignations');
  }
}

export async function updateStaffDesignation(
  id: string,
  updates: { name?: string; category?: DesignationCategory; isActive?: boolean },
  previousName?: string
): Promise<void> {
  const path = `staffDesignations/${id}`;
  try {
    const cleanName = updates.name !== undefined ? updates.name.trim() : undefined;
    if (updates.name !== undefined && !cleanName) {
      throw new Error('Designation name cannot be empty.');
    }
    const patch: Record<string, any> = {
      updatedAt: new Date().toISOString()
    };
    if (cleanName !== undefined) patch.name = cleanName;
    if (updates.category !== undefined) patch.category = updates.category;
    if (updates.isActive !== undefined) patch.isActive = updates.isActive;

    await updateDoc(doc(db, 'staffDesignations', id), patch);

    // Sync renamed designation onto existing staff profiles if name changed
    if (cleanName && previousName && cleanName !== previousName) {
      const staffSnap = await getDocs(collection(db, 'staffMembers'));
      const now = new Date().toISOString();
      const syncPromises: Promise<void>[] = [];
      staffSnap.docs.forEach(sDoc => {
        const sData = sDoc.data() as Omit<StaffMember, 'id'>;
        const primaryChanged = sData.primaryDesignation === previousName;
        const skills = sData.additionalSkills || [];
        const skillChanged = skills.includes(previousName);
        if (primaryChanged || skillChanged) {
          syncPromises.push(
            updateDoc(doc(db, 'staffMembers', sDoc.id), {
              primaryDesignation: primaryChanged ? cleanName : sData.primaryDesignation,
              additionalSkills: skillChanged
                ? skills.map(sk => (sk === previousName ? cleanName : sk))
                : skills,
              updatedAt: now
            })
          );
        }
      });
      await Promise.all(syncPromises);
    }
  } catch (error: any) {
    if (error instanceof Error && error.message.includes('cannot be empty')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Staff Members (Team & Crew Profiles)
 */
export async function getStaffMembers(): Promise<StaffMember[]> {
  const path = 'staffMembers';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as StaffMember));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getMyStaffProfile(authUid: string): Promise<StaffMember | null> {
  const path = 'staffMembers';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('authUid', '==', authUid), limit(1))
    );
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...d.data() } as StaffMember;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function generateNextStaffCode(existingStaff: StaffMember[]): string {
  let nextNum = 1;
  if (existingStaff.length > 0) {
    const nums = existingStaff
      .map(s => parseInt((s.staffCode || '').replace('STF-', ''), 10))
      .filter(n => !isNaN(n));
    if (nums.length > 0) {
      nextNum = Math.max(...nums) + 1;
    }
  }
  return `STF-${String(nextNum).padStart(3, '0')}`;
}

export async function addStaffMember(input: {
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
  joiningDate?: string;
  paymentType?: StaffPaymentType;
  paymentRate?: number;
  notes?: string;
  adminRemarks?: string;
  loginEmail?: string;
  canViewOwnPayments?: boolean;
}): Promise<StaffMember> {
  const fullName = input.fullName.trim();
  const mobile = input.mobile.trim();
  if (!fullName || !mobile) {
    throw new Error('Operator Name and Mobile Number are required.');
  }
  const normalizedDesignations = Array.from(
    new Set(
      [input.primaryDesignation, ...(input.designations || [])]
        .map(d => d.trim())
        .filter(Boolean)
    )
  ).slice(0, 25);

  const primary = normalizedDesignations[0] || input.primaryDesignation.trim();
  if (!primary) {
    throw new Error('At least one Designation is required.');
  }

  const existing = await getStaffMembers();
  const staffCode = generateNextStaffCode(existing);
  const now = new Date().toISOString();
  const cleanEmail = (input.loginEmail || '').trim().toLowerCase();

  const cleanRate =
    input.paymentRate !== undefined &&
    input.paymentRate !== null &&
    String(input.paymentRate).trim() !== '' &&
    !isNaN(Number(input.paymentRate)) &&
    Number(input.paymentRate) >= 0
      ? Number(input.paymentRate)
      : undefined;

  const payload = stripUndefined({
    staffCode,
    fullName,
    mobile,
    photoDataUrl:
      input.photoDataUrl && input.photoDataUrl.length <= 180000 ? input.photoDataUrl : undefined,
    primaryDesignation: primary,
    designations: normalizedDesignations,
    additionalSkills: Array.from(
      new Set((input.additionalSkills || []).map(s => s.trim()).filter(Boolean))
    ).slice(0, 30),
    status: input.status || 'Active',
    availabilityStatus: input.availabilityStatus || 'Available',
    unavailableReason: (input.unavailableReason || '').trim() || undefined,
    unavailableFrom: (input.unavailableFrom || '').trim() || undefined,
    unavailableTo: (input.unavailableTo || '').trim() || undefined,
    joiningDate: input.joiningDate || now.split('T')[0],
    paymentType: input.paymentType || 'Per Event',
    paymentRate: cleanRate,
    notes: (input.notes || '').trim(),
    adminRemarks: (input.adminRemarks || '').trim(),
    loginEmail: cleanEmail || undefined,
    canViewOwnPayments: Boolean(input.canViewOwnPayments),
    createdAt: now,
    updatedAt: now
  });

  try {
    const docRef = await addDoc(collection(db, 'staffMembers'), payload);
    const savedStaff = { id: docRef.id, ...payload } as StaffMember;

    if (cleanEmail) {
      await setDoc(doc(db, 'staffEmailInvites', cleanEmail), {
        staffId: savedStaff.id,
        email: cleanEmail,
        staffName: savedStaff.fullName,
        isActive: savedStaff.status === 'Active',
        canViewOwnPayments: Boolean(savedStaff.canViewOwnPayments),
        updatedAt: now
      });
    }

    return savedStaff;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'staffMembers');
  }
}

export async function updateStaffMember(
  id: string,
  updates: {
    fullName?: string;
    mobile?: string;
    photoDataUrl?: string;
    primaryDesignation?: string;
    designations?: string[];
    additionalSkills?: string[];
    status?: StaffStatus;
    availabilityStatus?: OperatorAvailabilityStatus;
    unavailableReason?: string | null;
    unavailableFrom?: string | null;
    unavailableTo?: string | null;
    joiningDate?: string;
    paymentType?: StaffPaymentType;
    paymentRate?: number | null;
    notes?: string;
    adminRemarks?: string;
    loginEmail?: string;
    canViewOwnPayments?: boolean;
  }
): Promise<void> {
  const path = `staffMembers/${id}`;
  try {
    const docRef = doc(db, 'staffMembers', id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      throw new Error('Operator record not found.');
    }
    const existing = { id: snap.id, ...snap.data() } as StaffMember;
    const now = new Date().toISOString();

    const nextEmail =
      updates.loginEmail !== undefined
        ? updates.loginEmail.trim().toLowerCase()
        : (existing.loginEmail || '').trim().toLowerCase();

    const nextStatus = updates.status ?? existing.status;
    const nextCanView =
      updates.canViewOwnPayments !== undefined
        ? updates.canViewOwnPayments
        : Boolean(existing.canViewOwnPayments);
    const nextName =
      updates.fullName !== undefined ? updates.fullName.trim() : existing.fullName;

    let nextRate = existing.paymentRate;
    if (updates.paymentRate === null) {
      nextRate = undefined;
    } else if (updates.paymentRate !== undefined && !isNaN(Number(updates.paymentRate))) {
      nextRate = Math.max(0, Number(updates.paymentRate));
    }

    const nextPrimary =
      updates.primaryDesignation !== undefined
        ? updates.primaryDesignation.trim()
        : updates.designations && updates.designations.length > 0
        ? updates.designations[0].trim()
        : existing.primaryDesignation;

    const nextDesignations =
      updates.designations !== undefined
        ? Array.from(new Set([nextPrimary, ...updates.designations].map(d => d.trim()).filter(Boolean))).slice(0, 25)
        : existing.designations
        ? Array.from(new Set([nextPrimary, ...existing.designations].map(d => d.trim()).filter(Boolean))).slice(0, 25)
        : [nextPrimary];

    const nextAvailability =
      updates.availabilityStatus !== undefined
        ? updates.availabilityStatus
        : existing.availabilityStatus || 'Available';

    const cleanDoc = stripUndefined({
      staffCode: existing.staffCode,
      fullName: nextName,
      mobile: updates.mobile !== undefined ? updates.mobile.trim() : existing.mobile,
      photoDataUrl:
        updates.photoDataUrl !== undefined
          ? updates.photoDataUrl && updates.photoDataUrl.length <= 180000
            ? updates.photoDataUrl
            : undefined
          : existing.photoDataUrl,
      primaryDesignation: nextPrimary,
      designations: nextDesignations,
      additionalSkills:
        updates.additionalSkills !== undefined
          ? Array.from(new Set(updates.additionalSkills.map(s => s.trim()).filter(Boolean))).slice(0, 30)
          : existing.additionalSkills || [],
      status: nextStatus,
      availabilityStatus: nextAvailability,
      unavailableReason:
        updates.unavailableReason === null || nextAvailability === 'Available'
          ? undefined
          : updates.unavailableReason !== undefined
          ? updates.unavailableReason.trim() || undefined
          : existing.unavailableReason,
      unavailableFrom:
        updates.unavailableFrom === null || nextAvailability === 'Available'
          ? undefined
          : updates.unavailableFrom !== undefined
          ? updates.unavailableFrom.trim() || undefined
          : existing.unavailableFrom,
      unavailableTo:
        updates.unavailableTo === null || nextAvailability === 'Available'
          ? undefined
          : updates.unavailableTo !== undefined
          ? updates.unavailableTo.trim() || undefined
          : existing.unavailableTo,
      joiningDate: updates.joiningDate !== undefined ? updates.joiningDate : existing.joiningDate,
      paymentType: updates.paymentType !== undefined ? updates.paymentType : existing.paymentType,
      paymentRate: nextRate,
      notes: updates.notes !== undefined ? updates.notes.trim() : existing.notes,
      adminRemarks:
        updates.adminRemarks !== undefined ? updates.adminRemarks.trim() : existing.adminRemarks,
      loginEmail: nextEmail || undefined,
      authUid: existing.authUid,
      canViewOwnPayments: nextCanView,
      createdAt: existing.createdAt,
      updatedAt: now
    });

    await setDoc(docRef, cleanDoc);

    // Sync RBAC invite & active staffUser link
    const oldEmail = (existing.loginEmail || '').trim().toLowerCase();
    if (oldEmail && oldEmail !== nextEmail) {
      await deleteDoc(doc(db, 'staffEmailInvites', oldEmail)).catch(() => {});
    }
    if (nextEmail) {
      await setDoc(doc(db, 'staffEmailInvites', nextEmail), {
        staffId: id,
        email: nextEmail,
        staffName: nextName,
        isActive: nextStatus === 'Active',
        canViewOwnPayments: nextCanView,
        updatedAt: now
      });
    }
    if (existing.authUid) {
      await updateDoc(doc(db, 'staffUsers', existing.authUid), {
        staffName: nextName,
        email: nextEmail || existing.loginEmail || '',
        isActive: nextStatus === 'Active',
        canViewOwnPayments: nextCanView,
        updatedAt: now
      }).catch(() => {});
    }
  } catch (error: any) {
    if (error instanceof Error && error.message.includes('not found')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOperatorAvailability(
  staffId: string,
  input: {
    availabilityStatus: OperatorAvailabilityStatus;
    unavailableReason?: string;
    unavailableFrom?: string;
    unavailableTo?: string;
  }
): Promise<void> {
  return updateStaffMember(staffId, {
    availabilityStatus: input.availabilityStatus,
    unavailableReason: input.availabilityStatus === 'Available' ? null : (input.unavailableReason || ''),
    unavailableFrom: input.availabilityStatus === 'Available' ? null : (input.unavailableFrom || ''),
    unavailableTo: input.availabilityStatus === 'Available' ? null : (input.unavailableTo || '')
  });
}

export async function provisionStaffLoginAccount(input: {
  staff: StaffMember;
  email: string;
  password?: string;
  canViewOwnPayments: boolean;
}): Promise<{ mode: 'password_created' | 'invite_linked'; uid?: string }> {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('Staff login email is required.');
  }
  const now = new Date().toISOString();

  await setDoc(doc(db, 'staffEmailInvites', cleanEmail), {
    staffId: input.staff.id,
    email: cleanEmail,
    staffName: input.staff.fullName,
    isActive: input.staff.status === 'Active',
    canViewOwnPayments: input.canViewOwnPayments,
    updatedAt: now
  });

  if (input.password && input.password.trim().length >= 6) {
    const secondaryAuth = getSecondaryAuth();
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      cleanEmail,
      input.password.trim()
    );
    const staffUid = cred.user.uid;
    await signOutAuth(secondaryAuth);

    await setDoc(doc(db, 'staffUsers', staffUid), {
      uid: staffUid,
      staffId: input.staff.id,
      email: cleanEmail,
      staffName: input.staff.fullName,
      isActive: input.staff.status === 'Active',
      canViewOwnPayments: input.canViewOwnPayments,
      createdAt: now,
      updatedAt: now
    });

    await updateDoc(doc(db, 'staffMembers', input.staff.id), {
      loginEmail: cleanEmail,
      authUid: staffUid,
      canViewOwnPayments: input.canViewOwnPayments,
      updatedAt: now
    });

    return { mode: 'password_created', uid: staffUid };
  }

  await updateDoc(doc(db, 'staffMembers', input.staff.id), {
    loginEmail: cleanEmail,
    canViewOwnPayments: input.canViewOwnPayments,
    updatedAt: now
  });

  return { mode: 'invite_linked' };
}

export async function deleteStaffMember(staff: StaffMember): Promise<void> {
  const path = `staffMembers/${staff.id}`;
  try {
    await deleteDoc(doc(db, 'staffMembers', staff.id));
    if (staff.loginEmail) {
      await deleteDoc(doc(db, 'staffEmailInvites', staff.loginEmail.toLowerCase())).catch(() => {});
    }
    if (staff.authUid) {
      await deleteDoc(doc(db, 'staffUsers', staff.authUid)).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Crew Assignments & Conflict Detection
 */
export async function getCrewAssignments(): Promise<CrewAssignment[]> {
  const path = 'crewAssignments';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as CrewAssignment));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getMyCrewAssignments(staffId: string): Promise<CrewAssignment[]> {
  const path = 'crewAssignments';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('staffId', '==', staffId))
    );
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as CrewAssignment))
      .sort((a, b) => (b.workDate || b.assignedDate || '').localeCompare(a.workDate || a.assignedDate || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const clean = timeStr.trim().toUpperCase();
  const match = clean.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const period = match[3];
  if (isNaN(hours) || isNaN(mins) || mins < 0 || mins > 59) return null;
  if (period === 'PM' && hours < 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  if (!period && (hours < 0 || hours > 23)) return null;
  return hours * 60 + mins;
}

function getEffectiveTimeWindow(
  startStr?: string,
  endStr?: string,
  reportingStr?: string
): { start: number; end: number } | null {
  const s = parseTimeToMinutes(startStr) ?? parseTimeToMinutes(reportingStr);
  if (s === null) return null;
  const eRaw = parseTimeToMinutes(endStr);
  if (eRaw === null) {
    // Default 2-hour block when only a reporting/start time is set
    return { start: s, end: s + 120 };
  }
  const end = eRaw <= s ? eRaw + 24 * 60 : eRaw;
  return { start: s, end };
}

function timesOverlap(
  aStart?: string,
  aEnd?: string,
  bStart?: string,
  bEnd?: string,
  aReporting?: string,
  bReporting?: string
): boolean | null {
  const w1 = getEffectiveTimeWindow(aStart, aEnd, aReporting);
  const w2 = getEffectiveTimeWindow(bStart, bEnd, bReporting);
  if (!w1 || !w2) return null;
  return w1.start < w2.end && w2.start < w1.end;
}

export function getAssignmentOrderDocId(a: Partial<CrewAssignment>): string {
  return (a.orderDocId || a.transferOrderDocId || '').trim();
}

export function getAssignmentOrderNumber(a: Partial<CrewAssignment>): string {
  return (a.orderNumber || a.transferOrderId || '').trim();
}

export function getOperatorDesignations(op: StaffMember): string[] {
  return Array.from(
    new Set([op.primaryDesignation, ...(op.designations || [])].map(s => s.trim()).filter(Boolean))
  );
}

export function doesOperatorMatchRole(op: StaffMember, requiredRole?: string): boolean {
  const req = (requiredRole || '').trim().toLowerCase();
  if (!req) return true;

  const allTags = [
    ...getOperatorDesignations(op),
    ...(op.additionalSkills || [])
  ].map(s => s.trim().toLowerCase());

  if (allTags.some(tag => tag === req || tag.includes(req) || req.includes(tag))) {
    return true;
  }

  // Keyword matching (e.g., "Photographer" matches "Candid Photographer", "Video" matches "Videographer")
  const tokens = req.split(/[\s/,&-]+/).filter(t => t.length >= 4);
  if (tokens.length > 0) {
    return allTags.some(tag => tokens.some(tok => tag.includes(tok)));
  }
  return false;
}

export function isOperatorMarkedUnavailableOnDate(
  op: StaffMember,
  targetDate?: string
): { unavailable: boolean; status: 'Unavailable' | 'On Leave' | null; reason?: string } {
  const av = op.availabilityStatus || 'Available';
  if (av === 'Available') {
    return { unavailable: false, status: null };
  }
  const from = (op.unavailableFrom || '').trim();
  const to = (op.unavailableTo || '').trim();
  const checkDate = (targetDate || '').trim();

  if (checkDate && (from || to)) {
    const afterFrom = !from || checkDate >= from;
    const beforeTo = !to || checkDate <= to;
    if (!(afterFrom && beforeTo)) {
      return { unavailable: false, status: null };
    }
  }
  return {
    unavailable: true,
    status: av === 'On Leave' ? 'On Leave' : 'Unavailable',
    reason: op.unavailableReason
  };
}

export function findCrewScheduleConflicts(
  allAssignments: CrewAssignment[],
  candidate: {
    staffId: string;
    orderDocId?: string;
    transferOrderDocId?: string;
    workRequirementId?: string;
    workDate?: string;
    deadline?: string;
    shift?: string;
    reportingTime?: string;
    startTime?: string;
    endTime?: string;
    excludeAssignmentId?: string;
  }
): {
  differentOrderConflicts: CrewAssignment[];
  sameOrderOtherRoles: CrewAssignment[];
  sameDateOtherAssignments: CrewAssignment[];
} {
  if (!candidate.staffId) {
    return { differentOrderConflicts: [], sameOrderOtherRoles: [], sameDateOtherAssignments: [] };
  }

  const candidateOrderId = (candidate.orderDocId || candidate.transferOrderDocId || '').trim();
  const targetDate = (candidate.workDate || '').trim();
  const targetDeadline = (candidate.deadline || '').trim();
  const targetShift = (candidate.shift || '').trim().toLowerCase();

  const activeForStaff = allAssignments.filter(a => {
    if (candidate.excludeAssignmentId && a.id === candidate.excludeAssignmentId) return false;
    if (a.staffId !== candidate.staffId) return false;
    if (a.status === 'Cancelled' || a.status === 'Completed') return false;
    return true;
  });

  const differentOrderConflicts: CrewAssignment[] = [];
  const sameOrderOtherRoles: CrewAssignment[] = [];
  const sameDateOtherAssignments: CrewAssignment[] = [];

  activeForStaff.forEach(existing => {
    const existingOrderId = getAssignmentOrderDocId(existing);
    const isSameOrder = Boolean(candidateOrderId) && existingOrderId === candidateOrderId;

    const existingDate = (existing.workDate || '').trim();
    const existingDeadline = (existing.deadline || '').trim();

    const dateOverlap =
      (targetDate && existingDate && targetDate === existingDate) ||
      (targetDate && !existingDate && existingDeadline && targetDate === existingDeadline) ||
      (!targetDate && targetDeadline && existingDate && targetDeadline === existingDate) ||
      (!targetDate && !existingDate && targetDeadline && existingDeadline && targetDeadline === existingDeadline);

    if (isSameOrder) {
      sameOrderOtherRoles.push(existing);
      const isDifferentReq =
        Boolean(candidate.workRequirementId) &&
        Boolean(existing.workRequirementId) &&
        candidate.workRequirementId !== existing.workRequirementId;
      if (isDifferentReq && dateOverlap) {
        const timeCheck = timesOverlap(
          candidate.startTime,
          candidate.endTime,
          existing.startTime,
          existing.endTime,
          candidate.reportingTime,
          existing.reportingTime
        );
        if (timeCheck === true) {
          differentOrderConflicts.push(existing);
        }
      }
      return;
    }

    if (dateOverlap) {
      const existingShift = (existing.shift || '').trim().toLowerCase();
      const distinctShifts =
        targetShift &&
        existingShift &&
        targetShift !== 'full day' &&
        existingShift !== 'full day' &&
        targetShift !== existingShift;

      const timeCheck = timesOverlap(
        candidate.startTime,
        candidate.endTime,
        existing.startTime,
        existing.endTime,
        candidate.reportingTime,
        existing.reportingTime
      );

      if (timeCheck === false || distinctShifts) {
        sameDateOtherAssignments.push(existing);
        return;
      }
      differentOrderConflicts.push(existing);
    }
  });

  return { differentOrderConflicts, sameOrderOtherRoles, sameDateOtherAssignments };
}

export interface EvaluatedOperatorSlot {
  operator: StaffMember;
  availability: ComputedOperatorAvailability;
  category:
    | 'matching_available'
    | 'other_available'
    | 'busy'
    | 'unavailable';
  matchesRole: boolean;
  conflicts: CrewAssignment[];
  sameDateOtherAssignments: CrewAssignment[];
  sameOrderRoles: CrewAssignment[];
  conflictReasons: string[];
}

export function evaluateOperatorForSlot(
  operator: StaffMember,
  allAssignments: CrewAssignment[],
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
  }
): EvaluatedOperatorSlot {
  const effectiveDate = (slot.workDate || slot.deadline || new Date().toISOString().split('T')[0]).trim();
  const matchesRole = doesOperatorMatchRole(operator, slot.requiredDesignation);
  const conflictCheck = findCrewScheduleConflicts(allAssignments, {
    staffId: operator.id,
    orderDocId: slot.orderDocId || slot.transferOrderDocId,
    transferOrderDocId: slot.transferOrderDocId || slot.orderDocId,
    workRequirementId: slot.workRequirementId,
    workDate: slot.workDate,
    deadline: slot.deadline,
    shift: slot.shift,
    reportingTime: slot.reportingTime,
    startTime: slot.startTime,
    endTime: slot.endTime,
    excludeAssignmentId: slot.excludeAssignmentId
  });

  const conflictReasons: string[] = [];

  if (operator.status === 'Inactive') {
    conflictReasons.push('Operator profile is marked Inactive.');
    return {
      operator,
      availability: 'Inactive',
      category: 'unavailable',
      matchesRole,
      conflicts: conflictCheck.differentOrderConflicts,
      sameDateOtherAssignments: conflictCheck.sameDateOtherAssignments,
      sameOrderRoles: conflictCheck.sameOrderOtherRoles,
      conflictReasons
    };
  }

  const manualCheck = isOperatorMarkedUnavailableOnDate(operator, effectiveDate);
  if (manualCheck.unavailable && manualCheck.status) {
    const windowText =
      operator.unavailableFrom || operator.unavailableTo
        ? ` (${[operator.unavailableFrom, operator.unavailableTo].filter(Boolean).join(' to ')})`
        : '';
    conflictReasons.push(
      `${manualCheck.status}${windowText}${manualCheck.reason ? `: ${manualCheck.reason}` : ''}`
    );
    return {
      operator,
      availability: manualCheck.status,
      category: 'unavailable',
      matchesRole,
      conflicts: conflictCheck.differentOrderConflicts,
      sameDateOtherAssignments: conflictCheck.sameDateOtherAssignments,
      sameOrderRoles: conflictCheck.sameOrderOtherRoles,
      conflictReasons
    };
  }

  if (conflictCheck.differentOrderConflicts.length > 0) {
    conflictCheck.differentOrderConflicts.forEach(c => {
      const ordNo = getAssignmentOrderNumber(c);
      const timeInfo =
        c.startTime || c.endTime
          ? ` (${[c.startTime, c.endTime].filter(Boolean).join('–')})`
          : c.reportingTime
          ? ` (${c.reportingTime})`
          : '';
      conflictReasons.push(
        `Already assigned to ${ordNo} • ${c.customerName || c.studioName}${timeInfo}`
      );
    });
    return {
      operator,
      availability: 'Busy',
      category: 'busy',
      matchesRole,
      conflicts: conflictCheck.differentOrderConflicts,
      sameDateOtherAssignments: conflictCheck.sameDateOtherAssignments,
      sameOrderRoles: conflictCheck.sameOrderOtherRoles,
      conflictReasons
    };
  }

  const hasNonOverlappingSameDay = conflictCheck.sameDateOtherAssignments.length > 0;
  return {
    operator,
    availability: hasNonOverlappingSameDay ? 'Assigned' : 'Available',
    category: matchesRole ? 'matching_available' : 'other_available',
    matchesRole,
    conflicts: [],
    sameDateOtherAssignments: conflictCheck.sameDateOtherAssignments,
    sameOrderRoles: conflictCheck.sameOrderOtherRoles,
    conflictReasons: hasNonOverlappingSameDay
      ? [
          `Has ${conflictCheck.sameDateOtherAssignments.length} non-overlapping task(s) on ${effectiveDate}.`
        ]
      : []
  };
}

export function categorizeOperatorsForSlot(
  operators: StaffMember[],
  allAssignments: CrewAssignment[],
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
  }
): {
  matchingAvailable: EvaluatedOperatorSlot[];
  otherAvailable: EvaluatedOperatorSlot[];
  busy: EvaluatedOperatorSlot[];
  unavailable: EvaluatedOperatorSlot[];
  allEvaluated: EvaluatedOperatorSlot[];
} {
  const evaluated = operators
    .filter(op => op.status === 'Active')
    .map(op => evaluateOperatorForSlot(op, allAssignments, slot));

  return {
    matchingAvailable: evaluated.filter(e => e.category === 'matching_available'),
    otherAvailable: evaluated.filter(e => e.category === 'other_available'),
    busy: evaluated.filter(e => e.category === 'busy'),
    unavailable: evaluated.filter(e => e.category === 'unavailable'),
    allEvaluated: evaluated
  };
}

function generateNextAssignmentCode(existingAssignments: CrewAssignment[]): string {
  const currentYear = new Date().getFullYear();
  const prefix = `CRW-${currentYear}-`;
  const yearItems = existingAssignments.filter(
    a => a.assignmentCode && a.assignmentCode.startsWith(prefix)
  );
  let nextNum = 1;
  if (yearItems.length > 0) {
    const nums = yearItems
      .map(a => parseInt(a.assignmentCode.split('-').pop() || '', 10))
      .filter(n => !isNaN(n));
    if (nums.length > 0) {
      nextNum = Math.max(...nums) + 1;
    }
  }
  return `${prefix}${String(nextNum).padStart(3, '0')}`;
}

export async function addCrewAssignment(input: {
  orderType?: AssignmentOrderType;
  orderDocId?: string;
  orderNumber?: string;
  customerName?: string;
  transferOrderDocId?: string;
  transferOrderId?: string;
  workRequirementId?: string;
  eventId?: string;
  eventName?: string;
  studioName?: string;
  orderWorkTitle: string;
  staff: StaffMember;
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
  status?: CrewAssignmentStatus;
  chargeType?: CrewChargeType;
  agreedCharge?: number;
  conflictOverridden?: boolean;
  conflictOverrideNote?: string;
}): Promise<CrewAssignment> {
  if (!input.staff?.id) {
    throw new Error('Operator is required.');
  }
  if (!input.designation.trim() || !input.specificTask.trim()) {
    throw new Error('Designation and Work / Responsibility are required.');
  }

  const orderType: AssignmentOrderType = input.orderType || 'transfer';
  const resolvedOrderDocId = (input.orderDocId || input.transferOrderDocId || '').trim();
  const resolvedOrderNumber = (input.orderNumber || input.transferOrderId || '').trim();
  const resolvedPartnerName = (input.customerName || input.studioName || '').trim() || 'Studio Client';

  if (!resolvedOrderDocId || !resolvedOrderNumber) {
    throw new Error('Linked order ID and order number are required.');
  }

  const existing = await getCrewAssignments();
  const assignmentCode = generateNextAssignmentCode(existing);
  const now = new Date().toISOString();

  const agreed =
    input.agreedCharge !== undefined && !isNaN(Number(input.agreedCharge)) && Number(input.agreedCharge) > 0
      ? Math.round(Number(input.agreedCharge) * 100) / 100
      : undefined;

  const payload = stripUndefined({
    assignmentCode,
    orderType,
    orderDocId: resolvedOrderDocId,
    orderNumber: resolvedOrderNumber,
    customerName: resolvedPartnerName,
    transferOrderDocId: orderType === 'transfer' ? resolvedOrderDocId : undefined,
    transferOrderId: orderType === 'transfer' ? resolvedOrderNumber : undefined,
    workRequirementId: (input.workRequirementId || '').trim() || undefined,
    eventId: (input.eventId || '').trim() || undefined,
    eventName: (input.eventName || '').trim() || undefined,
    studioName: resolvedPartnerName,
    orderWorkTitle: input.orderWorkTitle.trim() || 'Studio Service',
    staffId: input.staff.id,
    staffCode: input.staff.staffCode,
    staffName: input.staff.fullName,
    staffMobile: input.staff.mobile,
    designation: input.designation.trim(),
    workType: (input.workType || 'General Production').trim(),
    specificTask: input.specificTask.trim(),
    assignedDate: input.assignedDate || now.split('T')[0],
    workDate: (input.workDate || '').trim() || undefined,
    shift: (input.shift || '').trim() || undefined,
    reportingTime: (input.reportingTime || '').trim() || undefined,
    startTime: (input.startTime || '').trim() || undefined,
    endTime: (input.endTime || '').trim() || undefined,
    workLocation: (input.workLocation || '').trim() || undefined,
    deadline: (input.deadline || '').trim() || undefined,
    specialInstructions: (input.specialInstructions || '').trim() || undefined,
    status: input.status || ('Assigned' as CrewAssignmentStatus),
    chargeType: agreed !== undefined ? input.chargeType || 'Per Event' : input.chargeType,
    agreedCharge: agreed,
    paidCharge: agreed !== undefined ? 0 : undefined,
    remainingCharge: agreed !== undefined ? agreed : undefined,
    initialOperatorId: input.staff.id,
    initialOperatorCode: input.staff.staffCode,
    initialOperatorName: input.staff.fullName,
    initialAssignedAt: now,
    conflictOverridden: input.conflictOverridden ? true : undefined,
    conflictOverrideNote: (input.conflictOverrideNote || '').trim() || undefined,
    createdAt: now,
    updatedAt: now
  });

  try {
    const docRef = await addDoc(collection(db, 'crewAssignments'), payload);
    return { id: docRef.id, ...payload } as CrewAssignment;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'crewAssignments');
  }
}

export async function updateCrewAssignment(
  id: string,
  updates: {
    staff?: StaffMember;
    workRequirementId?: string | null;
    eventId?: string | null;
    eventName?: string | null;
    designation?: string;
    workType?: string;
    specificTask?: string;
    assignedDate?: string;
    workDate?: string;
    shift?: string;
    reportingTime?: string;
    startTime?: string;
    endTime?: string;
    workLocation?: string;
    deadline?: string;
    specialInstructions?: string;
    status?: CrewAssignmentStatus;
    staffRemarks?: string;
    chargeType?: CrewChargeType;
    agreedCharge?: number | null;
    conflictOverridden?: boolean;
    conflictOverrideNote?: string;
  }
): Promise<void> {
  const path = `crewAssignments/${id}`;
  try {
    await runTransaction(db, async transaction => {
      const ref = doc(db, 'crewAssignments', id);
      const snap = await transaction.get(ref);
      if (!snap.exists()) {
        throw new Error('Operator assignment not found.');
      }
      const existing = { id: snap.id, ...snap.data() } as CrewAssignment;
      const now = new Date().toISOString();

      const paidCharge = existing.paidCharge ?? 0;
      let nextAgreed = existing.agreedCharge;
      if (updates.agreedCharge === null) {
        nextAgreed = paidCharge > 0 ? paidCharge : undefined;
      } else if (updates.agreedCharge !== undefined && !isNaN(Number(updates.agreedCharge))) {
        nextAgreed = Math.max(paidCharge, Math.round(Number(updates.agreedCharge) * 100) / 100);
      }

      const nextRemaining =
        nextAgreed !== undefined
          ? Math.max(0, Math.round((nextAgreed - paidCharge) * 100) / 100)
          : existing.remainingCharge;

      const nextDoc = stripUndefined({
        assignmentCode: existing.assignmentCode,
        orderType: existing.orderType || (existing.transferOrderDocId ? 'transfer' : 'booking'),
        orderDocId: existing.orderDocId || existing.transferOrderDocId,
        orderNumber: existing.orderNumber || existing.transferOrderId,
        customerName: existing.customerName || existing.studioName,
        transferOrderDocId: existing.transferOrderDocId,
        transferOrderId: existing.transferOrderId,
        workRequirementId:
          updates.workRequirementId === null
            ? undefined
            : updates.workRequirementId !== undefined
            ? updates.workRequirementId.trim() || undefined
            : existing.workRequirementId,
        eventId:
          updates.eventId === null
            ? undefined
            : updates.eventId !== undefined
            ? updates.eventId.trim() || undefined
            : existing.eventId,
        eventName:
          updates.eventName === null
            ? undefined
            : updates.eventName !== undefined
            ? updates.eventName.trim() || undefined
            : existing.eventName,
        studioName: existing.studioName,
        orderWorkTitle: existing.orderWorkTitle,
        staffId: updates.staff ? updates.staff.id : existing.staffId,
        staffCode: updates.staff ? updates.staff.staffCode : existing.staffCode,
        staffName: updates.staff ? updates.staff.fullName : existing.staffName,
        staffMobile: updates.staff ? updates.staff.mobile : existing.staffMobile,
        designation:
          updates.designation !== undefined ? updates.designation.trim() : existing.designation,
        workType: updates.workType !== undefined ? updates.workType.trim() : existing.workType,
        specificTask:
          updates.specificTask !== undefined ? updates.specificTask.trim() : existing.specificTask,
        assignedDate:
          updates.assignedDate !== undefined ? updates.assignedDate : existing.assignedDate,
        workDate:
          updates.workDate !== undefined ? updates.workDate.trim() || undefined : existing.workDate,
        shift: updates.shift !== undefined ? updates.shift.trim() || undefined : existing.shift,
        reportingTime:
          updates.reportingTime !== undefined
            ? updates.reportingTime.trim() || undefined
            : existing.reportingTime,
        startTime:
          updates.startTime !== undefined ? updates.startTime.trim() || undefined : existing.startTime,
        endTime:
          updates.endTime !== undefined ? updates.endTime.trim() || undefined : existing.endTime,
        workLocation:
          updates.workLocation !== undefined
            ? updates.workLocation.trim() || undefined
            : existing.workLocation,
        deadline:
          updates.deadline !== undefined ? updates.deadline.trim() || undefined : existing.deadline,
        specialInstructions:
          updates.specialInstructions !== undefined
            ? updates.specialInstructions.trim() || undefined
            : existing.specialInstructions,
        status: updates.status !== undefined ? updates.status : existing.status,
        staffRemarks:
          updates.staffRemarks !== undefined
            ? updates.staffRemarks.trim() || undefined
            : existing.staffRemarks,
        chargeType: updates.chargeType !== undefined ? updates.chargeType : existing.chargeType,
        agreedCharge: nextAgreed,
        paidCharge: nextAgreed !== undefined ? paidCharge : existing.paidCharge,
        remainingCharge: nextRemaining,
        initialOperatorId: existing.initialOperatorId,
        initialOperatorCode: existing.initialOperatorCode,
        initialOperatorName: existing.initialOperatorName,
        initialAssignedAt: existing.initialAssignedAt,
        previousOperatorId: existing.previousOperatorId,
        previousOperatorName: existing.previousOperatorName,
        previousStatus: existing.previousStatus,
        replacedAt: existing.replacedAt,
        replacementReason: existing.replacementReason,
        replacedBy: existing.replacedBy,
        replacementCount: existing.replacementCount,
        conflictOverridden:
          updates.conflictOverridden !== undefined
            ? updates.conflictOverridden
            : existing.conflictOverridden,
        conflictOverrideNote:
          updates.conflictOverrideNote !== undefined
            ? updates.conflictOverrideNote.trim() || undefined
            : existing.conflictOverrideNote,
        createdAt: existing.createdAt,
        updatedAt: now
      });

      transaction.set(ref, nextDoc);
    });
  } catch (error: any) {
    if (error instanceof Error && error.message.includes('not found')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getOperatorReplacementLogs(): Promise<OperatorReplacementLog[]> {
  const path = 'operatorReplacementLogs';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('replacedAt', 'desc')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as OperatorReplacementLog));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function generateNextReplacementLogCode(existingLogs: OperatorReplacementLog[]): string {
  const year = new Date().getFullYear();
  const prefix = `RPL-${year}-`;
  const nums = existingLogs
    .filter(l => l.logCode && l.logCode.startsWith(prefix))
    .map(l => parseInt(l.logCode.split('-').pop() || '', 10))
    .filter(n => !isNaN(n));
  const nextNum = nums.length > 0 ? Math.max(...nums) + 1 : 1;
  return `${prefix}${String(nextNum).padStart(3, '0')}`;
}

export async function replaceOperatorAssignment(params: {
  assignmentId: string;
  newOperator: StaffMember;
  newDesignation?: string;
  reason: string;
  replacedBy: string;
  newStatus?: CrewAssignmentStatus;
  conflictOverridden?: boolean;
  conflictOverrideNote?: string;
}): Promise<OperatorReplacementLog> {
  const reason = params.reason.trim();
  if (!reason) {
    throw new Error('Replacement reason is required.');
  }
  if (!params.newOperator?.id) {
    throw new Error('Replacement operator must be selected.');
  }

  const existingLogs = await getOperatorReplacementLogs();
  const logCode = generateNextReplacementLogCode(existingLogs);
  const logRef = doc(collection(db, 'operatorReplacementLogs'));
  const assignmentRef = doc(db, 'crewAssignments', params.assignmentId);

  try {
    const createdLog = await runTransaction(db, async transaction => {
      const aSnap = await transaction.get(assignmentRef);
      if (!aSnap.exists()) {
        throw new Error('Operator assignment not found.');
      }
      const existing = { id: aSnap.id, ...aSnap.data() } as CrewAssignment;
      if (existing.staffId === params.newOperator.id) {
        throw new Error('Replacement operator must be different from the currently assigned operator.');
      }

      const now = new Date().toISOString();
      const nextStatus: CrewAssignmentStatus = params.newStatus || 'Assigned';
      const nextDesignation = (params.newDesignation || existing.designation).trim();
      const orderType: AssignmentOrderType =
        existing.orderType || (existing.transferOrderDocId ? 'transfer' : 'booking');
      const orderDocId = getAssignmentOrderDocId(existing);
      const orderNumber = getAssignmentOrderNumber(existing);
      const customerOrStudioName = existing.customerName || existing.studioName;

      const updatedAssignment = stripUndefined({
        assignmentCode: existing.assignmentCode,
        orderType,
        orderDocId,
        orderNumber,
        customerName: customerOrStudioName,
        transferOrderDocId: existing.transferOrderDocId,
        transferOrderId: existing.transferOrderId,
        workRequirementId: existing.workRequirementId,
        eventId: existing.eventId,
        eventName: existing.eventName,
        studioName: existing.studioName,
        orderWorkTitle: existing.orderWorkTitle,
        staffId: params.newOperator.id,
        staffCode: params.newOperator.staffCode,
        staffName: params.newOperator.fullName,
        staffMobile: params.newOperator.mobile,
        designation: nextDesignation,
        workType: existing.workType,
        specificTask: existing.specificTask,
        assignedDate: existing.assignedDate,
        workDate: existing.workDate,
        shift: existing.shift,
        reportingTime: existing.reportingTime,
        startTime: existing.startTime,
        endTime: existing.endTime,
        workLocation: existing.workLocation,
        deadline: existing.deadline,
        specialInstructions: existing.specialInstructions,
        status: nextStatus,
        staffRemarks: existing.staffRemarks,
        chargeType: existing.chargeType,
        agreedCharge: existing.agreedCharge,
        paidCharge: existing.paidCharge,
        remainingCharge: existing.remainingCharge,
        initialOperatorId: existing.initialOperatorId || existing.staffId,
        initialOperatorCode: existing.initialOperatorCode || existing.staffCode,
        initialOperatorName: existing.initialOperatorName || existing.staffName,
        initialAssignedAt: existing.initialAssignedAt || existing.createdAt,
        previousOperatorId: existing.staffId,
        previousOperatorName: existing.staffName,
        previousStatus: existing.status,
        replacedAt: now,
        replacementReason: reason,
        replacedBy: (params.replacedBy || 'Admin').trim(),
        replacementCount: (existing.replacementCount || 0) + 1,
        conflictOverridden: params.conflictOverridden ? true : existing.conflictOverridden,
        conflictOverrideNote:
          (params.conflictOverrideNote || '').trim() || existing.conflictOverrideNote,
        createdAt: existing.createdAt,
        updatedAt: now
      });

      const logPayload = stripUndefined({
        logCode,
        assignmentId: existing.id,
        assignmentCode: existing.assignmentCode,
        orderType,
        orderDocId,
        orderNumber,
        customerOrStudioName,
        workTitle: existing.orderWorkTitle,
        workDate: existing.workDate,
        reportingTime: existing.reportingTime,
        designation: nextDesignation,
        previousOperatorId: existing.staffId,
        previousOperatorCode: existing.staffCode,
        previousOperatorName: existing.staffName,
        newOperatorId: params.newOperator.id,
        newOperatorCode: params.newOperator.staffCode,
        newOperatorName: params.newOperator.fullName,
        previousStatus: existing.status,
        newStatus: nextStatus,
        replacementReason: reason,
        replacedBy: (params.replacedBy || 'Admin').trim(),
        replacedAt: now,
        conflictOverridden: params.conflictOverridden ? true : undefined
      });

      transaction.set(assignmentRef, updatedAssignment);
      transaction.set(logRef, logPayload);

      return { id: logRef.id, ...logPayload } as OperatorReplacementLog;
    });

    return createdLog;
  } catch (error: any) {
    if (
      error instanceof Error &&
      (error.message.includes('not found') ||
        error.message.includes('different') ||
        error.message.includes('required'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'operatorReplacementLogs');
  }
}

export async function updateCrewAssignmentStatus(params: {
  assignmentId: string;
  status: CrewAssignmentStatus;
  staffRemarks?: string;
}): Promise<void> {
  const path = `crewAssignments/${params.assignmentId}`;
  try {
    const patch: Record<string, any> = {
      status: params.status,
      updatedAt: new Date().toISOString()
    };
    if (params.staffRemarks !== undefined) {
      patch.staffRemarks = params.staffRemarks.trim();
    }
    await updateDoc(doc(db, 'crewAssignments', params.assignmentId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCrewAssignment(id: string): Promise<void> {
  const path = `crewAssignments/${id}`;
  try {
    await deleteDoc(doc(db, 'crewAssignments', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Staff Payments & Optional Expense Tracker Sync
 */
export async function getStaffPayments(): Promise<StaffPayment[]> {
  const path = 'staffPayments';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as StaffPayment));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getMyStaffPayments(staffId: string): Promise<StaffPayment[]> {
  const path = 'staffPayments';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('staffId', '==', staffId))
    );
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as StaffPayment))
      .sort((a, b) => (b.paymentDate || b.createdAt || '').localeCompare(a.paymentDate || a.createdAt || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function generateNextStaffPaymentCode(existing: StaffPayment[]): string {
  const currentYear = new Date().getFullYear();
  const prefix = `SPAY-${currentYear}-`;
  const yearItems = existing.filter(p => p.paymentCode && p.paymentCode.startsWith(prefix));
  let nextNum = 1;
  if (yearItems.length > 0) {
    const nums = yearItems
      .map(p => parseInt(p.paymentCode.split('-').pop() || '', 10))
      .filter(n => !isNaN(n));
    if (nums.length > 0) {
      nextNum = Math.max(...nums) + 1;
    }
  }
  return `${prefix}${String(nextNum).padStart(3, '0')}`;
}

export async function recordStaffPayment(input: {
  staff: StaffMember;
  assignmentId?: string;
  chargeType: StaffPaymentChargeType;
  agreedAmount: number;
  paidAmount: number;
  paymentDate: string;
  paymentMode: StaffPaymentMode;
  paymentReference?: string;
  notes?: string;
  alsoLogExpense?: boolean;
}): Promise<StaffPayment> {
  const paidAmt = Math.round((Number(input.paidAmount) || 0) * 100) / 100;
  const agreedAmt = Math.round((Number(input.agreedAmount) || 0) * 100) / 100;

  if (paidAmt <= 0) {
    throw new Error('Paid Amount must be greater than ₹0.');
  }

  const existingPayments = await getStaffPayments();
  const paymentCode = generateNextStaffPaymentCode(existingPayments);
  const newPaymentRef = doc(collection(db, 'staffPayments'));
  const expenseRef = input.alsoLogExpense ? doc(collection(db, 'expenses')) : null;
  const now = new Date().toISOString();

  try {
    const saved = await runTransaction(db, async transaction => {
      let assignmentData: CrewAssignment | null = null;
      const assignmentRef = input.assignmentId
        ? doc(db, 'crewAssignments', input.assignmentId)
        : null;

      if (assignmentRef) {
        const aSnap = await transaction.get(assignmentRef);
        if (!aSnap.exists()) {
          throw new Error('Linked crew assignment could not be found.');
        }
        assignmentData = { id: aSnap.id, ...aSnap.data() } as CrewAssignment;
      }

      let effectiveAgreed = agreedAmt;
      let remainingAfter = Math.max(0, Math.round((effectiveAgreed - paidAmt) * 100) / 100);

      if (assignmentRef && assignmentData) {
        const prevPaid = assignmentData.paidCharge || 0;
        const baseAgreed =
          agreedAmt > 0 ? agreedAmt : assignmentData.agreedCharge || prevPaid + paidAmt;
        effectiveAgreed = Math.max(baseAgreed, prevPaid + paidAmt);
        const nextPaid = Math.round((prevPaid + paidAmt) * 100) / 100;
        remainingAfter = Math.max(0, Math.round((effectiveAgreed - nextPaid) * 100) / 100);

        const mappedChargeType: CrewChargeType =
          input.chargeType === 'Fixed Salary' ? 'Custom Amount' : input.chargeType;

        transaction.update(assignmentRef, {
          chargeType: mappedChargeType,
          agreedCharge: effectiveAgreed,
          paidCharge: nextPaid,
          remainingCharge: remainingAfter,
          updatedAt: now
        });
      } else if (effectiveAgreed < paidAmt) {
        effectiveAgreed = paidAmt;
        remainingAfter = 0;
      }

      if (expenseRef) {
        const ordRefLabel = assignmentData ? getAssignmentOrderNumber(assignmentData) : '';
        const expTitle = assignmentData
          ? `Crew Payment: ${input.staff.fullName} (${ordRefLabel || assignmentData.assignmentCode} • ${paymentCode})`
          : `Staff Payment: ${input.staff.fullName} (${paymentCode})`;
        const expNotes = [
          input.chargeType,
          input.paymentMode,
          input.paymentReference ? `Ref: ${input.paymentReference.trim()}` : '',
          input.notes ? input.notes.trim() : ''
        ]
          .filter(Boolean)
          .join(' | ');

        transaction.set(expenseRef, {
          title: expTitle.slice(0, 200),
          amount: paidAmt,
          category: 'Salaries',
          date: input.paymentDate,
          notes: expNotes.slice(0, 500),
          createdAt: now
        });
      }

      const paymentPayload = stripUndefined({
        paymentCode,
        staffId: input.staff.id,
        staffName: input.staff.fullName,
        assignmentId: assignmentData?.id,
        assignmentCode: assignmentData?.assignmentCode,
        transferOrderDocId: assignmentData?.transferOrderDocId,
        transferOrderId: assignmentData?.transferOrderId,
        taskTitle: assignmentData
          ? `${assignmentData.designation} — ${assignmentData.specificTask}`
          : undefined,
        chargeType: input.chargeType,
        agreedAmount: effectiveAgreed,
        paidAmount: paidAmt,
        remainingBalance: remainingAfter,
        paymentDate: input.paymentDate,
        paymentMode: input.paymentMode,
        paymentReference: (input.paymentReference || '').trim() || undefined,
        notes: (input.notes || '').trim() || undefined,
        syncedExpenseId: expenseRef ? expenseRef.id : undefined,
        createdAt: now
      });

      transaction.set(newPaymentRef, paymentPayload);
      return { id: newPaymentRef.id, ...paymentPayload } as StaffPayment;
    });

    return saved;
  } catch (error: any) {
    if (error instanceof Error && error.message.includes('not found')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'staffPayments');
  }
}

export async function deleteStaffPayment(payment: StaffPayment): Promise<void> {
  const path = `staffPayments/${payment.id}`;
  try {
    await runTransaction(db, async transaction => {
      const payRef = doc(db, 'staffPayments', payment.id);
      const aRef = payment.assignmentId ? doc(db, 'crewAssignments', payment.assignmentId) : null;
      const expRef = payment.syncedExpenseId ? doc(db, 'expenses', payment.syncedExpenseId) : null;

      if (aRef) {
        const aSnap = await transaction.get(aRef);
        if (aSnap.exists()) {
          const aData = aSnap.data() as Omit<CrewAssignment, 'id'>;
          const prevPaid = aData.paidCharge || 0;
          const nextPaid = Math.max(0, Math.round((prevPaid - payment.paidAmount) * 100) / 100);
          const agreed = aData.agreedCharge ?? 0;
          const nextRemaining = Math.max(0, Math.round((agreed - nextPaid) * 100) / 100);
          transaction.update(aRef, {
            paidCharge: nextPaid,
            remainingCharge: nextRemaining,
            updatedAt: new Date().toISOString()
          });
        }
      }

      if (expRef) {
        transaction.delete(expRef);
      }
      transaction.delete(payRef);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Full Non-Destructive Backup Export
 */
export async function exportFullDatabaseBackup() {
  const [
    settings,
    customers,
    orders,
    invoices,
    expenses,
    packages,
    quotations,
    payments,
    quickSales,
    externalStudios,
    transferOrders,
    transferOrderPayments,
    transferOrderStatusHistory,
    transferServiceCatalog,
    transferOrderEvents,
    transferWorkRequirements,
    staffDesignations,
    staffMembers,
    crewAssignments,
    operatorReplacementLogs,
    staffPayments
  ] = await Promise.all([
    getBusinessSettings(),
    getCustomers(),
    getOrders(),
    getInvoices(),
    getExpenses(),
    getPackages(),
    getQuotations(),
    getPayments(),
    getQuickSales(),
    getExternalStudios(),
    getTransferOrders(),
    getTransferOrderPayments(),
    getTransferOrderStatusHistory(),
    getTransferServiceCatalog(),
    getTransferOrderEvents(),
    getTransferWorkRequirements(),
    getStaffDesignations(),
    getStaffMembers(),
    getCrewAssignments(),
    getOperatorReplacementLogs(),
    getStaffPayments()
  ]);

  return {
    exportedAt: new Date().toISOString(),
    app: 'Shiv Studio & Printers Management',
    version: '1.6',
    collections: {
      settings,
      customers,
      orders,
      invoices,
      expenses,
      packages,
      quotations,
      payments,
      quickSales,
      externalStudios,
      transferOrders,
      transferOrderPayments,
      transferOrderStatusHistory,
      transferServiceCatalog,
      transferOrderEvents,
      transferWorkRequirements,
      staffDesignations,
      staffMembers,
      crewAssignments,
      operatorReplacementLogs,
      staffPayments
    }
  };
}



