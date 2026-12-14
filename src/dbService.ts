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
import { db } from './firebase';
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
  QuotationInstallment
} from './types';
import {
  applyPaymentToInstallments,
  sanitizeInstallmentForStorage
} from './utils/installmentUtils';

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
 * Full Non-Destructive Backup Export
 */
export async function exportFullDatabaseBackup() {
  const [settings, customers, orders, invoices, expenses, packages, quotations, payments, quickSales] = await Promise.all([
    getBusinessSettings(),
    getCustomers(),
    getOrders(),
    getInvoices(),
    getExpenses(),
    getPackages(),
    getQuotations(),
    getPayments(),
    getQuickSales()
  ]);

  return {
    exportedAt: new Date().toISOString(),
    app: 'Shiv Studio & Printers Management',
    version: '1.2',
    collections: {
      settings,
      customers,
      orders,
      invoices,
      expenses,
      packages,
      quotations,
      payments,
      quickSales
    }
  };
}

