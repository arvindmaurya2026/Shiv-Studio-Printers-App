import React from 'react';
// @ts-ignore
import html2pdf from 'html2pdf.js';
import { runWithOklchCleanedStyles } from '../utils/pdfHelper';
import {
  X,
  Printer,
  Download,
  Share2,
  Camera,
  Printer as PrinterIcon,
  Phone,
  MapPin,
  Mail,
  Receipt,
  CheckCircle2
} from 'lucide-react';
import { PaymentRecord, BusinessSettings } from '../types';

interface PaymentReceiptViewProps {
  payment: PaymentRecord;
  settings: BusinessSettings;
  onClose: () => void;
}

export default function PaymentReceiptView({
  payment,
  settings,
  onClose
}: PaymentReceiptViewProps) {
  const [isDownloading, setIsDownloading] = React.useState(false);

  const totalReceivedAfter = payment.previouslyReceived + payment.paymentAmount;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = async () => {
    setIsDownloading(true);
    try {
      const element = document.getElementById('print-payment-receipt-a4');
      if (!element) throw new Error('Receipt element not found');

      const opt = {
        margin: 10,
        filename: `Receipt_${payment.receiptNo}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          logging: false,
          scrollY: 0,
          scrollX: 0
        },
        jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const }
      };

      await runWithOklchCleanedStyles(async () => {
        await html2pdf().set(opt).from(element).save();
      });
    } catch (error) {
      console.error('Receipt PDF failed:', error);
      alert('Failed to generate PDF. Please try Print option.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleWhatsAppShare = () => {
    const cleanPhone = payment.customerMobile.replace(/\D/g, '');
    const formattedMobile = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    const refLabel = payment.invoiceNo
      ? `Invoice ${payment.invoiceNo}${payment.orderId ? ` (Order ${payment.orderId})` : ''}`
      : `Order ${payment.orderId}`;

    const message =
      `*${(settings.businessName || 'SHIV STUDIO & PRINTERS').toUpperCase()}*\n` +
      `🧾 *PAYMENT RECEIPT: ${payment.receiptNo}*\n\n` +
      `Dear *${payment.customerName}*,\n` +
      `We have received your payment. Thank you!\n\n` +
      `• *Reference:* ${refLabel}\n` +
      (payment.installmentLabel ? `• *Installment:* ${payment.installmentLabel}\n` : '') +
      `• *Payment Date:* ${payment.paymentDate}\n` +
      `• *Payment Mode:* ${payment.paymentMode}\n` +
      (payment.transactionRef ? `• *Txn / Ref No:* ${payment.transactionRef}\n` : '') +
      `\n*Account Summary:*\n` +
      `• *Total Bill Amount:* ₹${payment.totalAmount.toLocaleString('en-IN')}\n` +
      `• *Previously Received:* ₹${payment.previouslyReceived.toLocaleString('en-IN')}\n` +
      `• *Paid Now:* ₹${payment.paymentAmount.toLocaleString('en-IN')}\n` +
      `• *Remaining Balance:* ₹${payment.remainingBalance.toLocaleString('en-IN')}\n\n` +
      `Thank you for choosing ${settings.businessName}!\n📞 Contact: ${settings.mobile}`;

    const whatsappUrl = `https://api.whatsapp.com/send?phone=${formattedMobile}&text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  return (
    <div id="payment-receipt-overlay" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xl max-w-3xl mx-auto">
      {/* Control Bar */}
      <div className="bg-slate-100 dark:bg-slate-800 px-3 sm:px-6 py-3 sm:py-4 border-b border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 print:hidden">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Receipt className="h-5 w-5 text-emerald-500 shrink-0" />
            <span className="font-extrabold text-xs sm:text-sm text-slate-800 dark:text-white uppercase tracking-wider truncate">
              Payment Receipt ({payment.receiptNo})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="sm:hidden p-2 min-h-[38px] min-w-[38px] flex items-center justify-center bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 rounded-xl text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 min-h-[38px] bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3 sm:px-4 py-2 rounded-xl shadow-xs cursor-pointer"
          >
            <Printer className="h-4 w-4 shrink-0" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={isDownloading}
            className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 min-h-[38px] bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-3 sm:px-4 py-2 rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>{isDownloading ? 'Generating...' : 'Download PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 min-h-[38px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3 sm:px-4 py-2 rounded-xl shadow-xs cursor-pointer"
          >
            <Share2 className="h-4 w-4 shrink-0" />
            <span>WhatsApp Share</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="hidden sm:flex items-center justify-center p-2 min-h-[38px] min-w-[38px] bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 rounded-xl text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {/* Printable A4 Receipt */}
      <div id="print-payment-receipt-a4" className="print-invoice-target p-4 sm:p-8 bg-white text-slate-800 print:p-0 print:text-black">
        {/* Studio Header */}
        <div className="flex flex-col md:flex-row print:flex-row md:items-start print:items-start justify-between gap-5 sm:gap-6 pb-6 border-b-2 border-slate-200">
          <div className="space-y-3 flex-1">
            <div className="flex items-center gap-3">
              {settings.logoUrl ? (
                <img src={settings.logoUrl} alt="Studio Logo" className="h-12 w-12 object-contain" />
              ) : (
                <div className="flex shrink-0">
                  <div className="p-2 bg-slate-800 text-white rounded-lg">
                    <Camera className="h-5 w-5" />
                  </div>
                  <div className="p-2 bg-slate-800 text-white rounded-lg -ml-1.5">
                    <PrinterIcon className="h-5 w-5" />
                  </div>
                </div>
              )}
              <div>
                <h1 className="text-xl font-black tracking-tight leading-none uppercase">{settings.businessName}</h1>
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Studio &amp; Printing Solutions</span>
              </div>
            </div>

            <div className="text-[11px] text-slate-500 font-semibold space-y-1">
              <p className="flex items-start gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>{settings.address}</span>
              </p>
              <p className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="font-bold">Call: {settings.mobile}</span>
              </p>
              {settings.email && (
                <p className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span>Email: {settings.email}</span>
                </p>
              )}
            </div>
          </div>

          <div className="text-left md:text-right space-y-2 shrink-0 md:w-60">
            <h2 className="text-lg font-black text-emerald-700 tracking-wider uppercase">Payment Receipt</h2>
            <div className="text-xs font-semibold text-slate-600 space-y-1">
              <p>
                <span className="text-slate-400">Receipt No:</span>{' '}
                <strong className="text-slate-800 font-mono">{payment.receiptNo}</strong>
              </p>
              <p>
                <span className="text-slate-400">Payment Date:</span>{' '}
                <strong>{new Date(payment.paymentDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
              </p>
              <p>
                <span className="text-slate-400">Payment Mode:</span>{' '}
                <strong className="text-slate-800">{payment.paymentMode}</strong>
              </p>
              {payment.transactionRef && (
                <p>
                  <span className="text-slate-400">Ref / Txn ID:</span>{' '}
                  <strong className="font-mono text-slate-800">{payment.transactionRef}</strong>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Customer & Reference Row */}
        <div className="py-6 border-b border-slate-100 flex flex-col sm:flex-row justify-between gap-4 text-xs font-semibold">
          <div className="space-y-1">
            <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Received With Thanks From</p>
            <p className="text-sm font-black text-slate-800 leading-tight">{payment.customerName}</p>
            <p className="text-slate-500 font-bold">Phone: {payment.customerMobile}</p>
            {payment.customerAddress && (
              <p className="text-slate-500 max-w-sm font-semibold">Address: {payment.customerAddress}</p>
            )}
          </div>

          <div className="sm:text-right space-y-1">
            <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Against Reference</p>
            {payment.invoiceNo && (
              <p className="text-slate-800 font-bold">
                Invoice: <span className="font-mono">{payment.invoiceNo}</span>
              </p>
            )}
            {payment.orderId && (
              <p className="text-slate-600 font-bold">
                Booking Order: <span className="font-mono">{payment.orderId}</span>
              </p>
            )}
            {payment.installmentLabel && (
              <p className="text-indigo-700 font-extrabold">
                Installment: {payment.installmentLabel}
              </p>
            )}
            <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase mt-1">
              <CheckCircle2 className="h-3 w-3" />
              <span>Payment Verified &amp; Logged</span>
            </span>
          </div>
        </div>

        {/* Financial Breakdown Table */}
        <div className="py-6">
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 sm:p-6 space-y-3 text-xs font-semibold tabular-nums">
            <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200/70">
              <span className="text-slate-500">Total Bill / Invoice Amount</span>
              <span className="text-sm font-black text-slate-800 shrink-0">₹{payment.totalAmount.toLocaleString('en-IN')}</span>
            </div>

            <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200/70">
              <span className="text-slate-500">Previously Received Amount</span>
              <span className="font-bold text-slate-700 shrink-0">₹{payment.previouslyReceived.toLocaleString('en-IN')}</span>
            </div>

            <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200/70 text-emerald-700">
              <span className="font-extrabold">Amount Received Today ({payment.paymentMode})</span>
              <span className="text-base font-black shrink-0">+ ₹{payment.paymentAmount.toLocaleString('en-IN')}</span>
            </div>

            <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200/70">
              <span className="text-slate-500">Total Received Till Date</span>
              <span className="font-bold text-slate-800 shrink-0">₹{totalReceivedAfter.toLocaleString('en-IN')}</span>
            </div>

            <div className="flex justify-between items-center gap-2 pt-1 text-sm font-black">
              <span className="uppercase text-slate-800">Remaining Balance Due</span>
              <span className={`shrink-0 ${payment.remainingBalance > 0 ? 'text-amber-600 text-base' : 'text-emerald-600 text-base'}`}>
                ₹{payment.remainingBalance.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {payment.notes && (
            <div className="mt-4 p-3.5 bg-white border border-slate-200 rounded-xl text-xs">
              <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider mb-0.5">Payment Notes</p>
              <p className="text-slate-700 font-medium">{payment.notes}</p>
            </div>
          )}
        </div>

        {/* Signatures */}
        <div className="pt-8 flex flex-wrap print:flex-nowrap justify-between items-end gap-4 text-[10px] font-bold text-slate-400 uppercase border-t border-slate-100">
          <div>
            <div className="h-10 border-b border-slate-200 w-28 sm:w-36 print:w-36 mb-1" />
            <p>Payer Signature</p>
          </div>
          <div className="text-right">
            <p className="text-slate-800 font-extrabold pb-5">{settings.businessName}</p>
            <p>Authorized Signatory</p>
          </div>
        </div>

        <div className="pt-6 mt-6 border-t border-slate-100 text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider">
          <p>Computer-generated official payment receipt. Thank you for your payment!</p>
        </div>
      </div>
    </div>
  );
}
