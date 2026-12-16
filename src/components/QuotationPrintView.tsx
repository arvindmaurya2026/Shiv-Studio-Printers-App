import React, { useEffect, useRef } from 'react';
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
  FileCheck2,
  CheckCircle2,
  Calendar
} from 'lucide-react';
import { Quotation, BusinessSettings } from '../types';

interface QuotationPrintViewProps {
  quotation: Quotation;
  settings: BusinessSettings;
  onClose: () => void;
  autoDownloadPdf?: boolean;
  previewLabel?: string;
}

export default function QuotationPrintView({
  quotation,
  settings,
  onClose,
  autoDownloadPdf = false,
  previewLabel
}: QuotationPrintViewProps) {
  const [isDownloading, setIsDownloading] = React.useState(false);
  const autoTriggeredRef = useRef(false);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = async () => {
    setIsDownloading(true);
    try {
      const element = document.getElementById('print-quotation-a4');
      if (!element) throw new Error('Quotation element not found');

      const opt = {
        margin: 10,
        filename: `Quotation_${quotation.quotationNo}.pdf`,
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
      console.error('Quotation PDF failed:', error);
      alert('Failed to generate PDF. Please try Print option.');
    } finally {
      setIsDownloading(false);
    }
  };

  useEffect(() => {
    if (autoDownloadPdf && !autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      const timer = setTimeout(() => {
        handleDownloadPDF();
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [autoDownloadPdf]);

  const hasPackage = Boolean(
    quotation.sourcePackageId ||
      quotation.photoVideoDetails ||
      quotation.albumDetails ||
      quotation.mediaCounts ||
      quotation.packageDuration ||
      quotation.otherInclusions ||
      quotation.sourceType === 'package' ||
      (quotation.packageName && quotation.sourceType !== 'manual' && (quotation.items || []).every(it => (Number(it.price) || 0) === 0))
  );

  const includedServicesSummary = (quotation.items || [])
    .map(item => `${item.serviceName}${item.quantity > 1 ? ` (×${item.quantity})` : ''}`)
    .filter(Boolean)
    .join(', ');

  const handleWhatsAppShare = () => {
    const cleanPhone = quotation.customerMobile.replace(/\D/g, '');
    const formattedMobile = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    const itemLines = (quotation.items || [])
      .map((item, idx) => `${idx + 1}. ${item.serviceName} (${item.quantity} × ₹${item.price.toLocaleString('en-IN')}) = ₹${item.total.toLocaleString('en-IN')}`)
      .join('\n');

    const scheduleLines = (quotation.eventSchedule || [])
      .map((ev, idx) => `${idx + 1}. ${ev.eventName} (${ev.date}) - ${ev.location}`)
      .join('\n');

    const packageOrServicesBlock = hasPackage
      ? `• *Package:* ${quotation.packageName || 'Studio Package'}\n` +
        (includedServicesSummary ? `• *Includes:* ${includedServicesSummary}\n` : '') +
        (quotation.includedDeliverables ? `• *Deliverables:* ${quotation.includedDeliverables}\n` : '') +
        `• *Package Price:* ₹${quotation.subtotal.toLocaleString('en-IN')}\n\n`
      : (quotation.packageName ? `• *Package:* ${quotation.packageName}${quotation.isCustomPackage ? ' (Custom)' : ''}\n` : '') +
        `*Services Included:*\n${itemLines}\n\n`;

    const message =
      `*${(settings.businessName || 'SHIV STUDIO & PRINTERS').toUpperCase()}*\n` +
      `📄 *QUOTATION: ${quotation.quotationNo}* (v${quotation.version || 1})\n\n` +
      `Dear *${quotation.customerName}*,\n` +
      `Thank you for your inquiry! Here is your customized quotation:\n\n` +
      (quotation.eventLocation ? `• *Location:* ${quotation.eventLocation}\n` : '') +
      `• *Quotation Date:* ${quotation.quotationDate}\n` +
      `• *Valid Until:* ${quotation.validUntil}\n` +
      `• *Status:* ${quotation.linkedOrderId ? 'Booked' : quotation.status}\n\n` +
      (scheduleLines ? `*Event Schedule:*\n${scheduleLines}\n\n` : '') +
      packageOrServicesBlock +
      (!hasPackage ? `• *Subtotal:* ₹${quotation.subtotal.toLocaleString('en-IN')}\n` : '') +
      (quotation.discount > 0 ? `• *Discount:* -₹${quotation.discount.toLocaleString('en-IN')}\n` : '') +
      `• *Final Amount:* ₹${quotation.finalAmount.toLocaleString('en-IN')}\n` +
      `• *Advance Required:* ₹${quotation.advanceAmount.toLocaleString('en-IN')}\n` +
      `• *Remaining Balance:* ₹${quotation.remainingBalance.toLocaleString('en-IN')}\n\n` +
      `📞 Contact: ${settings.mobile}\n📍 ${settings.address}`;

    const whatsappUrl = `https://api.whatsapp.com/send?phone=${formattedMobile}&text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  const statusBadgeColor = (status: Quotation['status']) => {
    switch (status) {
      case 'Booked':
      case 'Accepted':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'Sent':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'Viewed':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      case 'Countered':
        return 'bg-orange-50 text-orange-700 border-orange-200';
      case 'Revised':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'Rejected':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'Expired':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const displayStatus = quotation.linkedOrderId ? 'Booked' : quotation.status;

  return (
    <div id="quotation-view-overlay" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xl transition-colors max-w-4xl mx-auto">
      {/* Control Bar */}
      <div className="bg-slate-100 dark:bg-slate-800 px-3 sm:px-6 py-3 sm:py-4 border-b border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 print:hidden">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileCheck2 className="h-5 w-5 text-amber-500 shrink-0" />
            <span className="font-extrabold text-xs sm:text-sm text-slate-800 dark:text-white uppercase tracking-wider truncate">
              {previewLabel || 'A4 Professional Quotation'} ({quotation.quotationNo} • v{quotation.version || 1})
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
            className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 min-h-[38px] bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3 sm:px-4 py-2 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Printer className="h-4 w-4 shrink-0" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={isDownloading}
            className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 min-h-[38px] bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-3 sm:px-4 py-2 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>{isDownloading ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 min-h-[38px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3 sm:px-4 py-2 rounded-xl shadow-xs transition-colors cursor-pointer"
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

      {/* Printable A4 Container */}
      <div id="print-quotation-a4" className="print-invoice-target p-4 sm:p-8 bg-white text-slate-800 print:p-0 print:text-black">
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
              {settings.gstNo && (
                <p className="text-[10px] font-bold text-slate-400">GSTIN: {settings.gstNo}</p>
              )}
            </div>
          </div>

          <div className="text-left md:text-right space-y-2 shrink-0 md:w-64">
            <h2 className="text-lg font-black text-indigo-700 tracking-wider uppercase">Quotation</h2>
            <div className="text-xs font-semibold text-slate-600 space-y-1">
              <p>
                <span className="text-slate-400">Quotation No:</span>{' '}
                <strong className="text-slate-800 font-mono">{quotation.quotationNo}</strong>{' '}
                <span className="text-[10px] text-indigo-700 font-bold">(v{quotation.version || 1})</span>
              </p>
              <p>
                <span className="text-slate-400">Date:</span>{' '}
                <strong>{new Date(quotation.quotationDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
              </p>
              <p>
                <span className="text-slate-400">Valid Until:</span>{' '}
                <strong className="text-slate-800">{new Date(quotation.validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
              </p>
              <div className="pt-1">
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${statusBadgeColor(displayStatus)}`}>
                  {displayStatus}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Customer & Package Banner */}
        <div className="py-5 border-b border-slate-100 flex flex-col sm:flex-row justify-between gap-4 text-xs font-semibold">
          <div className="space-y-1">
            <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Quotation Prepared For</p>
            <p className="text-sm font-black text-slate-800 leading-tight">{quotation.customerName}</p>
            <p className="text-slate-500 font-bold">Phone: {quotation.customerMobile}</p>
            {quotation.customerAddress && (
              <p className="text-slate-500 max-w-sm font-semibold">Address: {quotation.customerAddress}</p>
            )}
            {quotation.eventLocation && (
              <p className="text-slate-600 max-w-sm font-bold">Event Location: {quotation.eventLocation}</p>
            )}
          </div>

          <div className="sm:text-right space-y-1.5">
            <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Package Classification</p>
            <span className="inline-block bg-slate-100 text-slate-800 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
              {quotation.packageName
                ? `${quotation.packageName}${quotation.isCustomPackage ? ' (Custom Package)' : ''}`
                : quotation.isCustomPackage
                ? 'Custom Studio Package'
                : 'Custom Service Estimate'}
            </span>
            {quotation.linkedOrderId && (
              <p className="text-[11px] text-emerald-700 font-bold flex items-center sm:justify-end gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Booked Order: {quotation.linkedOrderId}</span>
              </p>
            )}
          </div>
        </div>

        {/* Event Schedule (if present) */}
        {quotation.eventSchedule && quotation.eventSchedule.length > 0 && (
          <div className="py-4 border-b border-slate-100">
            <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold mb-2 flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-indigo-600" />
              <span>Event Schedule</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {quotation.eventSchedule.map((ev, idx) => (
                <div key={ev.id || idx} className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/70 flex justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-slate-800">{ev.eventName}</p>
                    <p className="text-[11px] text-slate-500">{ev.location || 'Venue TBD'}</p>
                  </div>
                  <span className="text-[11px] font-bold text-indigo-700 shrink-0">
                    {ev.date ? new Date(ev.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'TBD'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Line Items Table */}
        <div className="py-5 overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[500px] sm:min-w-0 text-left border-collapse text-xs font-semibold tabular-nums">
            <thead>
              <tr className="border-b-2 border-slate-200 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-2.5 w-10">Sl.</th>
                <th className="py-2.5">Service Name &amp; Description</th>
                <th className="py-2.5 text-center w-16">Qty</th>
                <th className="py-2.5 text-right w-24">Price</th>
                <th className="py-2.5 text-right w-28">Total (INR)</th>
              </tr>
            </thead>
            <tbody className="text-slate-700">
              {hasPackage ? (
                <tr className="border-b border-slate-100">
                  <td className="py-3.5 align-top">01</td>
                  <td className="py-3.5 space-y-1 pr-3">
                    <p className="font-extrabold text-slate-800 text-sm">
                      Package: {quotation.packageName || 'Studio Package'}
                    </p>
                    {includedServicesSummary && (
                      <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
                        <span className="font-bold text-slate-700">Includes:</span> {includedServicesSummary}
                      </p>
                    )}
                    {quotation.includedDeliverables && (
                      <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                        <span className="font-bold text-slate-700">Deliverables:</span> {quotation.includedDeliverables}
                      </p>
                    )}
                  </td>
                  <td className="py-3.5 text-center align-top">1</td>
                  <td className="py-3.5 text-right align-top">₹{quotation.subtotal.toLocaleString('en-IN')}</td>
                  <td className="py-3.5 text-right align-top font-bold text-slate-800">₹{quotation.subtotal.toLocaleString('en-IN')}</td>
                </tr>
              ) : (
                (quotation.items || []).map((item, index) => (
                  <tr key={item.id || index} className="border-b border-slate-100">
                    <td className="py-3.5 align-top">{String(index + 1).padStart(2, '0')}</td>
                    <td className="py-3.5 space-y-0.5 pr-3">
                      <p className="font-extrabold text-slate-800 text-sm">{item.serviceName}</p>
                      {item.description && (
                        <p className="text-[11px] text-slate-400 font-medium leading-relaxed">{item.description}</p>
                      )}
                    </td>
                    <td className="py-3.5 text-center align-top">{item.quantity}</td>
                    <td className="py-3.5 text-right align-top">₹{item.price.toLocaleString('en-IN')}</td>
                    <td className="py-3.5 text-right align-top font-bold text-slate-800">₹{item.total.toLocaleString('en-IN')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {!hasPackage && quotation.includedDeliverables && (
            <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200/70 rounded-xl text-xs">
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-1">Included Deliverables</p>
              <p className="text-slate-700 font-semibold leading-relaxed">{quotation.includedDeliverables}</p>
            </div>
          )}

          {quotation.paymentPlan && quotation.paymentPlan.length > 0 && (
            <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200/70 rounded-xl text-xs">
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-2">Payment Installment Schedule</p>
              <div className="space-y-1.5 tabular-nums">
                {quotation.paymentPlan.map((inst, idx) => (
                  <div key={inst.id || idx} className="flex flex-wrap justify-between gap-2 text-[11px] font-semibold text-slate-700">
                    <span>
                      {idx + 1}. {inst.label}
                      {typeof inst.percentage === 'number' && !inst.label.includes(`${inst.percentage}%`)
                        ? ` (${inst.percentage}%)`
                        : ''}
                      {inst.dueDate ? ` (Due: ${inst.dueDate})` : ''}
                    </span>
                    <span className="font-bold text-slate-900 shrink-0">
                      ₹{Number(inst.amount || 0).toLocaleString('en-IN')}
                      {inst.status && inst.status !== 'Pending' ? ` [${inst.status}]` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Summary & Terms */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-5 border-t border-slate-200">
          <div className="space-y-3">
            {quotation.notes && (
              <div className="space-y-1">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Special Notes</p>
                <p className="text-[11px] text-slate-600 font-medium">{quotation.notes}</p>
              </div>
            )}
            <div className="space-y-1">
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Terms &amp; Conditions</p>
              <div className="text-[10px] text-slate-500 leading-relaxed font-medium whitespace-pre-line">
                {quotation.termsAndConditions || settings.termsAndConditions}
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs font-semibold text-slate-600 tabular-nums">
            <div className="flex justify-between gap-2 border-b border-slate-100 pb-1.5">
              <span>Subtotal</span>
              <span className="text-slate-800 font-bold shrink-0">₹{quotation.subtotal.toLocaleString('en-IN')}</span>
            </div>

            {quotation.discount > 0 && (
              <div className="flex justify-between gap-2 border-b border-slate-100 pb-1.5 text-emerald-600">
                <span>Discount</span>
                <span className="font-bold shrink-0">- ₹{quotation.discount.toLocaleString('en-IN')}</span>
              </div>
            )}

            <div className="flex justify-between gap-2 border-b-2 border-slate-200 py-2 text-sm font-black text-slate-800">
              <span className="uppercase">Final Quoted Amount</span>
              <span className="text-indigo-700 text-base shrink-0">₹{quotation.finalAmount.toLocaleString('en-IN')}</span>
            </div>

            <div className="flex justify-between gap-2 border-b border-slate-100 pb-1.5 pt-1">
              <span>Advance Amount (On Booking)</span>
              <span className="text-emerald-600 font-bold shrink-0">₹{quotation.advanceAmount.toLocaleString('en-IN')}</span>
            </div>

            <div className="flex justify-between gap-2 py-1.5 text-sm font-black text-slate-800">
              <span>Remaining Balance</span>
              <span className="text-amber-600 shrink-0">₹{quotation.remainingBalance.toLocaleString('en-IN')}</span>
            </div>

            <div className="pt-8 text-center flex flex-wrap print:flex-nowrap justify-between items-end gap-4 text-[10px] font-bold text-slate-400 uppercase">
              <div>
                <div className="h-10 border-b border-slate-200 w-28 sm:w-36 print:w-36 mb-1" />
                <p>Customer Acceptance</p>
              </div>
              <div className="text-right">
                <p className="text-slate-800 font-extrabold pb-5">{settings.businessName}</p>
                <p>Authorized Signatory</p>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-6 mt-6 border-t border-slate-100 text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider">
          <p>We look forward to capturing your special moments! Thank you for choosing {settings.businessName}.</p>
        </div>
      </div>
    </div>
  );
}
