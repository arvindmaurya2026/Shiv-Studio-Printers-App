import React, { useState } from 'react';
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
  CheckCircle2,
  FileText,
  Clock,
  AlertCircle
} from 'lucide-react';
import {
  TransferOrder,
  TransferOrderEvent,
  TransferOrderPayment,
  TransferWorkRequirement,
  BusinessSettings
} from '../types';

interface TransferOrderReceiptViewProps {
  mode: 'order' | 'payment';
  order: TransferOrder;
  payment?: TransferOrderPayment | null;
  payments?: TransferOrderPayment[];
  events?: TransferOrderEvent[];
  workRequirements?: TransferWorkRequirement[];
  settings: BusinessSettings;
  onClose: () => void;
}

export default function TransferOrderReceiptView({
  mode,
  order,
  payment,
  payments = [],
  events = [],
  workRequirements = [],
  settings,
  onClose
}: TransferOrderReceiptViewProps) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const isPaymentMode = mode === 'payment' && Boolean(payment);
  const targetElementId = isPaymentMode
    ? 'print-transfer-payment-receipt-a4'
    : 'print-transfer-order-receipt-a4';

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = async () => {
    setIsDownloading(true);
    setPdfError(null);
    try {
      const element = document.getElementById(targetElementId);
      if (!element) throw new Error('Receipt container not found');

      const filename = isPaymentMode && payment
        ? `Transfer_Receipt_${payment.receiptNo}.pdf`
        : `Transfer_Order_${order.transferOrderId}.pdf`;

      const opt = {
        margin: 10,
        filename,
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
    } catch (err) {
      console.error('PDF generation failed:', err);
      setPdfError('Could not generate PDF automatically. Please use the Print button and select Save as PDF.');
    } finally {
      setIsDownloading(false);
    }
  };

  const cleanPhone = (order.mobile || '').replace(/\D/g, '');
  const formattedMobile = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

  const whatsappMessage = isPaymentMode && payment
    ? `*${(settings.businessName || 'SHIV STUDIO & PRINTERS').toUpperCase()}*\n` +
      `🧾 *TRANSFER ORDER PAYMENT RECEIPT: ${payment.receiptNo}*\n\n` +
      `Dear *${payment.studioName}*${payment.contactPerson ? ` (${payment.contactPerson})` : ''},\n` +
      `We have received your payment against Studio Transfer Order *${payment.transferOrderId}*.\n\n` +
      `• *Work:* ${payment.workTitle}\n` +
      `• *Payment Date:* ${payment.paymentDate}\n` +
      `• *Payment Mode:* ${payment.paymentMode}\n` +
      (payment.paymentReference ? `• *Ref No:* ${payment.paymentReference}\n` : '') +
      `\n*Summary:*\n` +
      `• *Total Order Amount:* ₹${payment.totalOrderAmount.toLocaleString('en-IN')}\n` +
      `• *Previously Paid:* ₹${payment.previouslyPaid.toLocaleString('en-IN')}\n` +
      `• *Paid Now:* ₹${payment.amount.toLocaleString('en-IN')}\n` +
      `• *Remaining Balance:* ₹${payment.remainingBalance.toLocaleString('en-IN')}\n\n` +
      `Thank you for partnering with ${settings.businessName}!\n📞 ${settings.mobile}`
    : `*${(settings.businessName || 'SHIV STUDIO & PRINTERS').toUpperCase()}*\n` +
      `📋 *STUDIO TRANSFER ORDER SLIP: ${order.transferOrderId}*\n\n` +
      `Dear *${order.studioName}*${order.contactPerson ? ` (${order.contactPerson})` : ''},\n` +
      `Here are your Studio Transfer Order details:\n\n` +
      (workRequirements.length > 0
        ? `*Services (${workRequirements.length}):*\n` +
          workRequirements
            .map(
              (r, i) =>
                `${i + 1}. ${r.serviceName}${r.eventName ? ` [${r.eventName}]` : ''}${r.eventDate ? ` (${r.eventDate})` : ''} — Qty: ${r.quantity}${r.price !== undefined ? ` • ₹${r.price.toLocaleString('en-IN')}` : ''}`
            )
            .join('\n') +
          `\n\n`
        : `• *Category:* ${order.workCategory}\n• *Work Title:* ${order.workTitle}\n• *Quantity:* ${order.quantity}\n`) +
      `• *Order Date:* ${order.orderDate}\n` +
      `• *Delivery Date:* ${order.deliveryDate}\n` +
      `• *Status:* ${order.status}\n` +
      (order.discount && order.discount > 0
        ? `• *Discount:* ₹${order.discount.toLocaleString('en-IN')}\n`
        : '') +
      `• *Total Amount:* ₹${order.totalAmount.toLocaleString('en-IN')}\n` +
      `• *Paid Amount:* ₹${order.paidAmount.toLocaleString('en-IN')}\n` +
      `• *Remaining Balance:* ₹${order.remainingAmount.toLocaleString('en-IN')}\n\n` +
      `📞 Contact: ${settings.mobile}`;

  const whatsappHref = formattedMobile
    ? `https://api.whatsapp.com/send?phone=${formattedMobile}&text=${encodeURIComponent(whatsappMessage)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(whatsappMessage)}`;

  const encodedUpiMerchant = encodeURIComponent(settings.upiId || '7905256355@upi');
  const encodedBusinessName = encodeURIComponent(settings.businessName || 'Shiv Studio');
  const upiUrl = `upi://pay?pa=${encodedUpiMerchant}&pn=${encodedBusinessName}&am=${order.remainingAmount}&cu=INR`;
  const qrCodeApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=130x130&data=${encodeURIComponent(upiUrl)}`;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xl max-w-3xl mx-auto">
      {/* Control Bar */}
      <div className="bg-slate-100 dark:bg-slate-800 px-3 sm:px-6 py-3 sm:py-4 border-b border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 print:hidden">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            {isPaymentMode ? (
              <Receipt className="h-5 w-5 text-emerald-500 shrink-0" />
            ) : (
              <FileText className="h-5 w-5 text-indigo-500 shrink-0" />
            )}
            <span className="font-extrabold text-xs sm:text-sm text-slate-800 dark:text-white uppercase tracking-wider truncate">
              {isPaymentMode && payment
                ? `Payment Receipt (${payment.receiptNo})`
                : `Transfer Order Receipt (${order.transferOrderId})`}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="sm:hidden p-2 min-h-[38px] min-w-[38px] flex items-center justify-center bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 rounded-xl text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
            title="Close Receipt"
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

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 min-h-[38px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3 sm:px-4 py-2 rounded-xl shadow-xs cursor-pointer"
          >
            <Share2 className="h-4 w-4 shrink-0" />
            <span>WhatsApp Share</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            className="hidden sm:flex items-center justify-center p-2 min-h-[38px] min-w-[38px] bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 rounded-xl text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
            title="Close Receipt"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {pdfError && (
        <div className="m-4 p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs font-semibold flex items-center gap-2 print:hidden">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{pdfError}</span>
        </div>
      )}

      {/* Printable A4 Receipt */}
      <div
        id={targetElementId}
        className="print-invoice-target p-4 sm:p-8 bg-white text-slate-800 print:p-0 print:text-black"
      >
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
                <h1 className="text-xl font-black tracking-tight leading-none uppercase">
                  {settings.businessName}
                </h1>
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">
                  B2B Studio Transfer &amp; Printing Division
                </span>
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

          {isPaymentMode && payment ? (
            <div className="text-left md:text-right space-y-2 shrink-0 md:w-64">
              <h2 className="text-lg font-black text-emerald-700 tracking-wider uppercase">
                Transfer Payment Receipt
              </h2>
              <div className="text-xs font-semibold text-slate-600 space-y-1">
                <p>
                  <span className="text-slate-400">Receipt No:</span>{' '}
                  <strong className="text-slate-800 font-mono">{payment.receiptNo}</strong>
                </p>
                <p>
                  <span className="text-slate-400">Payment Date:</span>{' '}
                  <strong>
                    {new Date(payment.paymentDate).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </strong>
                </p>
                <p>
                  <span className="text-slate-400">Payment Mode:</span>{' '}
                  <strong className="text-slate-800">{payment.paymentMode}</strong>
                </p>
                {payment.paymentReference && (
                  <p>
                    <span className="text-slate-400">Ref / Txn ID:</span>{' '}
                    <strong className="font-mono text-slate-800">{payment.paymentReference}</strong>
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="text-left md:text-right space-y-2 shrink-0 md:w-64">
              <h2 className="text-lg font-black text-indigo-700 tracking-wider uppercase">
                Transfer Order Receipt
              </h2>
              <div className="text-xs font-semibold text-slate-600 space-y-1">
                <p>
                  <span className="text-slate-400">Order ID:</span>{' '}
                  <strong className="text-slate-800 font-mono">{order.transferOrderId}</strong>
                </p>
                <p>
                  <span className="text-slate-400">Order Date:</span>{' '}
                  <strong>{order.orderDate}</strong>
                </p>
                <p>
                  <span className="text-slate-400">Delivery Target:</span>{' '}
                  <strong className="text-slate-800">{order.deliveryDate}</strong>
                </p>
                <p>
                  <span className="text-slate-400">Priority:</span>{' '}
                  <strong className={order.priority === 'Urgent' ? 'text-red-600' : 'text-slate-800'}>
                    {order.priority}
                  </strong>
                </p>
                {order.referenceNumber && (
                  <p>
                    <span className="text-slate-400">Studio Ref:</span>{' '}
                    <strong className="font-mono">{order.referenceNumber}</strong>
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Studio & Order Identity Row */}
        <div className="py-6 border-b border-slate-100 flex flex-col sm:flex-row justify-between gap-4 text-xs font-semibold">
          <div className="space-y-1">
            <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">
              {isPaymentMode ? 'Received With Thanks From Studio' : 'Partner Studio / Business'}
            </p>
            <p className="text-sm font-black text-slate-800 leading-tight">{order.studioName}</p>
            {order.contactPerson && (
              <p className="text-slate-600 font-bold">Contact Person: {order.contactPerson}</p>
            )}
            {order.mobile && <p className="text-slate-500 font-bold">Mobile: {order.mobile}</p>}
            {order.address && <p className="text-slate-500 max-w-sm">Address: {order.address}</p>}
          </div>

          <div className="sm:text-right space-y-1">
            <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">
              Work &amp; Order Reference
            </p>
            <p className="text-slate-800 font-bold">
              Transfer Order: <span className="font-mono">{order.transferOrderId}</span>
            </p>
            <p className="text-slate-600 font-bold">{order.workCategory}</p>
            <p className="text-slate-700 font-extrabold">{order.workTitle}</p>
            <span className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase mt-1">
              <CheckCircle2 className="h-3 w-3" />
              <span>
                {isPaymentMode ? 'Payment Verified' : `Status: ${order.status} • ${order.paymentStatus}`}
              </span>
            </span>
          </div>
        </div>

        {/* Body */}
        {isPaymentMode && payment ? (
          <div className="py-6 space-y-4">
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 sm:p-6 space-y-3 text-xs font-semibold tabular-nums">
              <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200/70">
                <span className="text-slate-500">Total Transfer Order Value</span>
                <span className="text-sm font-black text-slate-800 shrink-0">
                  ₹{payment.totalOrderAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200/70">
                <span className="text-slate-500">Previously Received Amount</span>
                <span className="font-bold text-slate-700 shrink-0">
                  ₹{payment.previouslyPaid.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200/70 text-emerald-700">
                <span className="font-extrabold">Amount Received Now ({payment.paymentMode})</span>
                <span className="text-base font-black shrink-0">+ ₹{payment.amount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-200/70">
                <span className="text-slate-500">Total Paid Till Date</span>
                <span className="font-bold text-slate-800 shrink-0">
                  ₹{(payment.previouslyPaid + payment.amount).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between items-center gap-2 pt-1 text-sm font-black">
                <span className="uppercase text-slate-800">Remaining Balance Due</span>
                <span className={`shrink-0 ${payment.remainingBalance > 0 ? 'text-amber-600 text-base' : 'text-emerald-600 text-base'}`}>
                  ₹{payment.remainingBalance.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {payment.notes && (
              <div className="p-3.5 bg-white border border-slate-200 rounded-xl text-xs">
                <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider mb-0.5">
                  Payment Notes
                </p>
                <p className="text-slate-700 font-medium">{payment.notes}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="py-6 space-y-5">
            {/* Events Summary if multi-event */}
            {events.length > 0 && (
              <div className="border border-slate-200 rounded-2xl overflow-hidden text-xs">
                <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 font-extrabold uppercase text-[10px] text-slate-500 tracking-wider">
                  Scheduled Events / Functions ({events.length})
                </div>
                <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {events.map(ev => (
                    <div key={ev.id} className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-100">
                      <p className="font-extrabold text-slate-800">{ev.eventName}</p>
                      <p className="text-[11px] text-slate-500">
                        {ev.eventDate}
                        {ev.reportingTime ? ` • Report: ${ev.reportingTime}` : ''}
                        {ev.venue ? ` • ${ev.venue}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Work Specification Box */}
            {workRequirements.length > 0 ? (
              <div className="border border-slate-200 rounded-2xl overflow-hidden text-xs">
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex justify-between font-extrabold uppercase text-[10px] text-slate-500 tracking-wider">
                  <span>Work Requirements ({workRequirements.length})</span>
                  <span>Date / Qty / Price</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {workRequirements.map((req, idx) => (
                    <div key={req.id} className="p-3.5 flex flex-col sm:flex-row print:flex-row justify-between items-start gap-3 sm:gap-4">
                      <div className="space-y-0.5 flex-1 min-w-0">
                        <p className="font-black text-slate-800">
                          {idx + 1}. {req.serviceName}{' '}
                          <span className="text-[10px] font-bold text-indigo-700">
                            ({req.workCategory})
                          </span>
                        </p>
                        {req.eventName && (
                          <p className="text-[11px] font-semibold text-slate-600">
                            Event: {req.eventName}
                            {req.venue ? ` • ${req.venue}` : ''}
                          </p>
                        )}
                        {req.workDescription && (
                          <p className="text-[11px] text-slate-500">{req.workDescription}</p>
                        )}
                        {req.crewRequirements && req.crewRequirements.length > 0 && (
                          <p className="text-[10px] text-slate-500">
                            Crew Needed:{' '}
                            {req.crewRequirements
                              .map(c => `${c.count} × ${c.designation}`)
                              .join(', ')}
                          </p>
                        )}
                      </div>
                      <div className="text-left sm:text-right print:text-right shrink-0 space-y-0.5 tabular-nums">
                        <p className="text-[11px] text-slate-600 font-bold">
                          {req.eventDate || req.deliveryDeadline || '—'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Qty: {req.quantity}
                          {req.requiredPeople > 0 ? ` • Crew: ${req.requiredPeople}` : ''}
                        </p>
                        {req.price !== undefined && (
                          <p className="text-xs font-black text-slate-900">
                            ₹{req.price.toLocaleString('en-IN')}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-2xl overflow-hidden text-xs">
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex justify-between font-extrabold uppercase text-[10px] text-slate-500 tracking-wider">
                  <span>Work Particulars</span>
                  <span>Qty &amp; Amount</span>
                </div>
                <div className="p-4 flex flex-col sm:flex-row print:flex-row justify-between items-start gap-3 sm:gap-4">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <p className="text-sm font-black text-slate-800">{order.workTitle}</p>
                    <p className="text-[11px] font-bold text-indigo-700">Category: {order.workCategory}</p>
                    {order.workDescription && (
                      <p className="text-slate-600 whitespace-pre-line leading-relaxed pt-1">
                        {order.workDescription}
                      </p>
                    )}
                    {order.files && order.files.length > 0 && (
                      <p className="text-[11px] text-slate-500 pt-1">
                        <strong>Files / References ({order.files.length}):</strong>{' '}
                        {order.files.map(f => f.fileName).join(', ')}
                      </p>
                    )}
                    {order.fileNotes && (
                      <p className="text-[11px] text-slate-500">
                        <strong>File Notes:</strong> {order.fileNotes}
                      </p>
                    )}
                  </div>
                  <div className="text-left sm:text-right print:text-right shrink-0 tabular-nums">
                    <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold mb-1">
                      Qty: {order.quantity}
                    </span>
                    <p className="text-base font-black text-slate-900">
                      ₹{order.totalAmount.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Financial Summary + UPI QR */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs font-semibold tabular-nums">
              <div className="sm:col-span-8 space-y-2">
                {order.workChargesTotal !== undefined && order.workChargesTotal > 0 && (
                  <div className="flex justify-between gap-2 pb-1.5 border-b border-slate-200/70">
                    <span className="text-slate-500">Total Work Charges</span>
                    <span className="font-bold text-slate-800 shrink-0">
                      ₹{order.workChargesTotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                {order.discount !== undefined && order.discount > 0 && (
                  <div className="flex justify-between gap-2 pb-1.5 border-b border-slate-200/70 text-rose-600">
                    <span>Discount</span>
                    <span className="font-bold shrink-0">- ₹{order.discount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2 pb-1.5 border-b border-slate-200/70">
                  <span className="text-slate-500">Total Order Amount</span>
                  <span className="font-black text-slate-800 shrink-0">₹{order.totalAmount.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between gap-2 pb-1.5 border-b border-slate-200/70 text-emerald-700">
                  <span>Total Paid Amount</span>
                  <span className="font-black shrink-0">₹{order.paidAmount.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between gap-2 pt-1 text-sm font-black">
                  <span className="uppercase text-slate-800">Remaining Balance Due</span>
                  <span className={`shrink-0 ${order.remainingAmount > 0 ? 'text-amber-600 text-base' : 'text-emerald-600 text-base'}`}>
                    ₹{order.remainingAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {order.remainingAmount > 0 && settings.upiId && (
                <div className="sm:col-span-4 flex flex-col items-center text-center border-t sm:border-t-0 sm:border-l border-slate-200 pt-3 sm:pt-0 sm:pl-4">
                  <img
                    src={qrCodeApiUrl}
                    alt="UPI Payment QR"
                    className="h-24 w-24 rounded-lg border border-slate-200 bg-white p-1"
                  />
                  <span className="text-[9px] font-bold text-slate-500 mt-1 break-all">
                    Pay via UPI: {settings.upiId}
                  </span>
                </div>
              )}
            </div>

            {/* Payment History on Order Slip */}
            {payments.length > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider flex items-center gap-1">
                  <Clock className="h-3 w-3" /> Recorded Payments ({payments.length})
                </p>
                <div className="border border-slate-200 rounded-xl overflow-x-auto print:overflow-visible text-[11px]">
                  <table className="w-full min-w-[440px] sm:min-w-0 text-left border-collapse tabular-nums">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[9px] font-extrabold">
                        <th className="py-2 px-3">Receipt</th>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Mode</th>
                        <th className="py-2 px-3">Ref</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payments.map(p => (
                        <tr key={p.id}>
                          <td className="py-2 px-3 font-mono font-bold">{p.receiptNo}</td>
                          <td className="py-2 px-3">{p.paymentDate}</td>
                          <td className="py-2 px-3">{p.paymentMode}</td>
                          <td className="py-2 px-3 font-mono">{p.paymentReference || '—'}</td>
                          <td className="py-2 px-3 text-right font-bold text-emerald-700">
                            ₹{p.amount.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Signatures */}
        <div className="pt-8 flex flex-wrap print:flex-nowrap justify-between items-end gap-4 text-[10px] font-bold text-slate-400 uppercase border-t border-slate-100">
          <div>
            <div className="h-10 border-b border-slate-200 w-28 sm:w-36 print:w-36 mb-1" />
            <p>Partner Studio Signature</p>
          </div>
          <div className="text-right">
            <p className="text-slate-800 font-extrabold pb-5">{settings.businessName}</p>
            <p>Authorized Signatory</p>
          </div>
        </div>

        <div className="pt-6 mt-6 border-t border-slate-100 text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider">
          <p>Computer-generated B2B studio transfer slip. Thank you for working with us!</p>
        </div>
      </div>
    </div>
  );
}
