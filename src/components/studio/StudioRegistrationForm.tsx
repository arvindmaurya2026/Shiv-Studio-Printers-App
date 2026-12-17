import React, { useMemo, useState } from 'react';
import {
  Building2,
  MapPin,
  FileText,
  AlertCircle,
  CheckCircle2,
  X,
  Save
} from 'lucide-react';
import { ExternalStudio, ExternalStudioStatus } from '../../types';
import { addExternalStudio, updateExternalStudio } from '../../dbService';

interface StudioRegistrationFormProps {
  existingStudios: ExternalStudio[];
  editingStudio?: ExternalStudio | null;
  onCancel: () => void;
  onSaved: (studio: ExternalStudio, isEdit: boolean) => Promise<void> | void;
}

const STUDIO_TYPES = [
  'Photography Studio',
  'Photo Lab & Printing',
  'Videography & Editing',
  'Wedding Planner / Agency',
  'Flex & Offset Printing',
  'Corporate / Event Client',
  'Other'
];

export default function StudioRegistrationForm({
  existingStudios,
  editingStudio,
  onCancel,
  onSaved
}: StudioRegistrationFormProps) {
  const isEditing = Boolean(editingStudio);
  const todayStr = new Date().toISOString().split('T')[0];

  const previewStudioCode = useMemo(() => {
    if (editingStudio) return editingStudio.studioCode;
    const nums = existingStudios
      .map(s => parseInt((s.studioCode || '').replace('EXT-', ''), 10))
      .filter(n => !isNaN(n));
    const nextNum = nums.length > 0 ? Math.max(...nums) + 1 : 1;
    return `EXT-${String(nextNum).padStart(3, '0')}`;
  }, [editingStudio, existingStudios]);

  // A. Basic Information
  const [studioName, setStudioName] = useState(editingStudio?.studioName || '');
  const [ownerName, setOwnerName] = useState(editingStudio?.ownerName || '');
  const [contactPerson, setContactPerson] = useState(editingStudio?.contactPerson || '');
  const [mobile, setMobile] = useState(editingStudio?.mobile || '');
  const [whatsapp, setWhatsapp] = useState(editingStudio?.whatsapp || '');
  const [email, setEmail] = useState(editingStudio?.email || '');
  const [studioType, setStudioType] = useState(editingStudio?.studioType || 'Photography Studio');
  const [gstNo, setGstNo] = useState(editingStudio?.gstNo || '');

  // B. Address Information
  const [address, setAddress] = useState(editingStudio?.address || '');
  const [city, setCity] = useState(editingStudio?.city || '');
  const [district, setDistrict] = useState(editingStudio?.district || '');
  const [stateName, setStateName] = useState(editingStudio?.state || '');
  const [pinCode, setPinCode] = useState(editingStudio?.pinCode || '');

  // C. Additional Information
  const [registrationDate, setRegistrationDate] = useState(
    editingStudio?.registrationDate ||
      (editingStudio?.createdAt ? editingStudio.createdAt.split('T')[0] : todayStr)
  );
  const [status, setStatus] = useState<ExternalStudioStatus>(
    editingStudio?.status === 'Inactive' ? 'Inactive' : 'Active'
  );
  const [notes, setNotes] = useState(editingStudio?.notes || '');
  const [internalRemarks, setInternalRemarks] = useState(editingStudio?.internalRemarks || '');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!studioName.trim()) {
      setError('Studio Name is required.');
      return;
    }
    if (!mobile.trim()) {
      setError('Mobile Number is required.');
      return;
    }

    setLoading(true);
    try {
      if (editingStudio) {
        const cleanUpdates = {
          studioName: studioName.trim(),
          ownerName: ownerName.trim(),
          contactPerson: contactPerson.trim(),
          mobile: mobile.trim(),
          whatsapp: whatsapp.trim(),
          email: email.trim(),
          studioType: studioType.trim(),
          gstNo: gstNo.trim().toUpperCase(),
          address: address.trim(),
          city: city.trim(),
          district: district.trim(),
          state: stateName.trim(),
          pinCode: pinCode.trim(),
          registrationDate: registrationDate.trim() || todayStr,
          status,
          notes: notes.trim(),
          internalRemarks: internalRemarks.trim()
        };
        await updateExternalStudio(editingStudio.id, cleanUpdates);
        const updatedStudio: ExternalStudio = {
          ...editingStudio,
          ...cleanUpdates,
          updatedAt: new Date().toISOString()
        };
        await onSaved(updatedStudio, true);
      } else {
        const created = await addExternalStudio({
          studioName,
          ownerName,
          contactPerson,
          mobile,
          whatsapp,
          email,
          studioType,
          gstNo,
          address,
          city,
          district,
          state: stateName,
          pinCode,
          registrationDate: registrationDate || todayStr,
          status,
          notes,
          internalRemarks
        });
        await onSaved(created, false);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to save studio details.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 space-y-5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-xs"
    >
      {/* Top Form Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
            <Building2 className="h-4.5 w-4.5 text-amber-500 shrink-0" />
            <span>
              {isEditing
                ? `Edit Partner Studio (${editingStudio?.studioCode})`
                : 'Register New External Studio'}
            </span>
          </h3>
          <p className="text-[11px] text-slate-400 font-normal mt-0.5">
            Maintain complete partner studio details for reuse across all Studio Transfer Orders.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono font-black text-xs px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800">
            Studio ID: {previewStudioCode}
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-500 cursor-pointer min-w-[38px] min-h-[38px] flex items-center justify-center"
            aria-label="Close Studio Form"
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

      {/* A. Basic Information */}
      <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4">
        <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-200/70 dark:border-slate-800">
          <span className="h-6 w-6 rounded-lg bg-amber-500 dark:bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
            A
          </span>
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
            Basic Information
          </h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="sm:col-span-2">
            <label htmlFor="sd-studio-name" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Studio Name <span className="text-red-500">*</span>
            </label>
            <input
              id="sd-studio-name"
              type="text"
              required
              placeholder="e.g. Verma Digital Studio"
              value={studioName}
              onChange={e => setStudioName(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="sd-owner-name" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Studio Owner Name
            </label>
            <input
              id="sd-owner-name"
              type="text"
              placeholder="e.g. Rajesh Verma"
              value={ownerName}
              onChange={e => setOwnerName(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="sd-contact-person" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Contact Person Name
            </label>
            <input
              id="sd-contact-person"
              type="text"
              placeholder="Manager / Coordinator"
              value={contactPerson}
              onChange={e => setContactPerson(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="sd-mobile" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Mobile Number <span className="text-red-500">*</span>
            </label>
            <input
              id="sd-mobile"
              type="tel"
              required
              placeholder="e.g. 9876543210"
              value={mobile}
              onChange={e => setMobile(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white tabular-nums"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="sd-whatsapp" className="block text-slate-700 dark:text-slate-200 font-bold">
                WhatsApp Number
              </label>
              {mobile.trim() && whatsapp !== mobile.trim() && (
                <button
                  type="button"
                  onClick={() => setWhatsapp(mobile.trim())}
                  className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Same as Mobile
                </button>
              )}
            </div>
            <input
              id="sd-whatsapp"
              type="tel"
              placeholder="WhatsApp number"
              value={whatsapp}
              onChange={e => setWhatsapp(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="sd-email" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Email Address (Optional)
            </label>
            <input
              id="sd-email"
              type="email"
              placeholder="studio@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="sd-studio-type" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Studio Type
            </label>
            <select
              id="sd-studio-type"
              value={STUDIO_TYPES.includes(studioType) ? studioType : 'Other'}
              onChange={e => setStudioType(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            >
              {STUDIO_TYPES.map(t => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sd-gst" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              GST Number (Optional)
            </label>
            <input
              id="sd-gst"
              type="text"
              placeholder="e.g. 09ABCDE1234F1Z5"
              value={gstNo}
              onChange={e => setGstNo(e.target.value.toUpperCase())}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white uppercase font-mono"
            />
          </div>
        </div>
      </div>

      {/* B. Address Information */}
      <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4">
        <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-200/70 dark:border-slate-800">
          <span className="h-6 w-6 rounded-lg bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
            B
          </span>
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-indigo-500" />
            <span>Address Information</span>
          </h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="sm:col-span-2 lg:col-span-5">
            <label htmlFor="sd-address" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Full Address
            </label>
            <input
              id="sd-address"
              type="text"
              placeholder="Shop no., Market, Street / Landmark"
              value={address}
              onChange={e => setAddress(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="sd-city" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              City
            </label>
            <input
              id="sd-city"
              type="text"
              placeholder="e.g. Khaga / Fatehpur"
              value={city}
              onChange={e => setCity(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="sd-district" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              District
            </label>
            <input
              id="sd-district"
              type="text"
              placeholder="e.g. Fatehpur"
              value={district}
              onChange={e => setDistrict(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="sd-state" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              State
            </label>
            <input
              id="sd-state"
              type="text"
              placeholder="e.g. Uttar Pradesh"
              value={stateName}
              onChange={e => setStateName(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="sd-pincode" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              PIN Code
            </label>
            <input
              id="sd-pincode"
              type="text"
              placeholder="e.g. 212655"
              value={pinCode}
              onChange={e => setPinCode(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* C. Additional Information */}
      <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4">
        <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-200/70 dark:border-slate-800">
          <span className="h-6 w-6 rounded-lg bg-emerald-600 text-white text-xs font-black flex items-center justify-center shrink-0">
            C
          </span>
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-emerald-500" />
            <span>Additional Information</span>
          </h4>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="sd-reg-date" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Registration Date
            </label>
            <input
              id="sd-reg-date"
              type="date"
              value={registrationDate}
              onChange={e => setRegistrationDate(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white tabular-nums"
            />
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Studio Status
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['Active', 'Inactive'] as const).map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`py-2.5 rounded-xl font-extrabold text-xs border cursor-pointer flex items-center justify-center gap-1.5 ${
                    status === st
                      ? st === 'Active'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-700 text-white border-slate-700'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {status === st && <CheckCircle2 className="h-3.5 w-3.5" />}
                  <span>{st}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="sd-notes" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Studio Notes
            </label>
            <textarea
              id="sd-notes"
              rows={2}
              placeholder="Agreed rates, album preferences, delivery preferences..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-normal resize-y"
            />
          </div>

          <div>
            <label htmlFor="sd-internal-remarks" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
              Internal Remarks
            </label>
            <textarea
              id="sd-internal-remarks"
              rows={2}
              placeholder="Private studio team remarks, payment behavior, special terms..."
              value={internalRemarks}
              onChange={e => setInternalRemarks(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-normal resize-y"
            />
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={onCancel}
          className="w-full sm:w-auto px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-700 dark:text-slate-300 font-bold cursor-pointer min-h-[42px]"
        >
          Cancel
        </button>
        <button
          id="sd-save-studio-btn"
          type="submit"
          disabled={loading}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold cursor-pointer disabled:opacity-50 min-h-[42px]"
        >
          <Save className="h-4 w-4" />
          <span>{loading ? 'Saving...' : isEditing ? 'Save Studio Profile' : 'Register Studio'}</span>
        </button>
      </div>
    </form>
  );
}
