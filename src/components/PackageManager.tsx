import React, { useState } from 'react';
import {
  Package,
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  CheckCircle2,
  XCircle,
  Sparkles,
  FileCheck2,
  Layers,
  Clock,
  SlidersHorizontal
} from 'lucide-react';
import { StudioPackage, PackageServiceItem, PackageStatus, BusinessSettings } from '../types';
import { addPackage, updatePackage, deletePackage } from '../dbService';

interface PackageManagerProps {
  packages: StudioPackage[];
  settings: BusinessSettings;
  onRefresh: () => void;
  onUseInQuotation?: (pkg: StudioPackage, customize: boolean) => void;
}

const PACKAGE_CATEGORIES = [
  'Wedding Package',
  'Pre-Wedding Package',
  'Birthday Package',
  'Baby Shoot Package',
  'Album & Print Package',
  'Commercial / Event',
  'Other'
];

const createEmptyService = (): PackageServiceItem => ({
  id: `srv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  serviceName: '',
  description: '',
  quantity: 1,
  price: 0
});

export default function PackageManager({
  packages,
  settings,
  onRefresh,
  onUseInQuotation
}: PackageManagerProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | PackageStatus>('All');
  const [showForm, setShowForm] = useState(false);
  const [editingPkg, setEditingPkg] = useState<StudioPackage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [category, setCategory] = useState(PACKAGE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState<number>(0);
  const [includedServices, setIncludedServices] = useState<PackageServiceItem[]>([createEmptyService()]);
  const [includedDeliverables, setIncludedDeliverables] = useState('');
  const [validity, setValidity] = useState('30 Days from Quotation Date');
  const [termsAndConditions, setTermsAndConditions] = useState(settings.termsAndConditions || '');
  const [status, setStatus] = useState<PackageStatus>('Active');

  const resetForm = () => {
    setEditingPkg(null);
    setName('');
    setCategory(PACKAGE_CATEGORIES[0]);
    setDescription('');
    setPrice(0);
    setIncludedServices([createEmptyService()]);
    setIncludedDeliverables('');
    setValidity('30 Days from Quotation Date');
    setTermsAndConditions(settings.termsAndConditions || '');
    setStatus('Active');
    setError(null);
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (pkg: StudioPackage) => {
    setEditingPkg(pkg);
    setName(pkg.name);
    setCategory(pkg.category || PACKAGE_CATEGORIES[0]);
    setDescription(pkg.description || '');
    setPrice(pkg.price || 0);
    setIncludedServices(
      pkg.includedServices && pkg.includedServices.length > 0
        ? pkg.includedServices.map(s => ({ ...s }))
        : [createEmptyService()]
    );
    setIncludedDeliverables(pkg.includedDeliverables || '');
    setValidity(pkg.validity || '30 Days');
    setTermsAndConditions(pkg.termsAndConditions || '');
    setStatus(pkg.status || 'Active');
    setError(null);
    setShowForm(true);
  };

  const handleServiceChange = (
    idx: number,
    field: keyof PackageServiceItem,
    value: string | number
  ) => {
    setIncludedServices(prev =>
      prev.map((srv, i) => (i === idx ? { ...srv, [field]: value } : srv))
    );
  };

  const addServiceRow = () => {
    setIncludedServices(prev => [...prev, createEmptyService()]);
  };

  const removeServiceRow = (idx: number) => {
    if (includedServices.length <= 1) return;
    setIncludedServices(prev => prev.filter((_, i) => i !== idx));
  };

  const servicesSum = includedServices.reduce(
    (sum, srv) => sum + (Number(srv.quantity) || 0) * (Number(srv.price) || 0),
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!name.trim()) {
      setError('Package Name is required.');
      return;
    }

    const cleanedServices = includedServices.filter(s => s.serviceName.trim() !== '');
    if (cleanedServices.length === 0) {
      setError('Please include at least one service with a Service Name.');
      return;
    }

    const finalPrice = price > 0 ? price : servicesSum;
    if (finalPrice <= 0) {
      setError('Package Price must be greater than ₹0.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        name: name.trim(),
        category: category.trim(),
        description: description.trim(),
        price: finalPrice,
        includedServices: cleanedServices,
        includedDeliverables: includedDeliverables.trim(),
        validity: validity.trim(),
        termsAndConditions: termsAndConditions.trim(),
        status
      };

      if (editingPkg) {
        await updatePackage(editingPkg.id, payload);
        setSuccess(`Package "${payload.name}" updated. Existing quotations & bookings keep their original pricing.`);
      } else {
        await addPackage(payload);
        setSuccess(`Package "${payload.name}" created and ready for Quotations.`);
      }

      setShowForm(false);
      resetForm();
      onRefresh();
    } catch (err: any) {
      setError('Failed to save package: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (pkg: StudioPackage) => {
    const nextStatus: PackageStatus = pkg.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await updatePackage(pkg.id, { status: nextStatus });
      setSuccess(`Package "${pkg.name}" marked as ${nextStatus}.`);
      onRefresh();
    } catch (err: any) {
      setError('Failed to update status: ' + err.message);
    }
  };

  const handleDelete = async (pkg: StudioPackage) => {
    if (
      window.confirm(
        `Delete package "${pkg.name}"? Any previously created quotations or bookings using this package will remain unaffected.`
      )
    ) {
      try {
        await deletePackage(pkg.id);
        setSuccess(`Package "${pkg.name}" removed.`);
        onRefresh();
      } catch (err: any) {
        setError('Failed to delete package: ' + err.message);
      }
    }
  };

  const filteredPackages = packages.filter(pkg => {
    const matchesSearch =
      pkg.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      pkg.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      pkg.description.toLowerCase().includes(searchTerm.toLowerCase());

    if (statusFilter === 'All') return matchesSearch;
    return matchesSearch && pkg.status === statusFilter;
  });

  const activeCount = packages.filter(p => p.status === 'Active').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 rounded-2xl transition-colors">
        <div>
          <h2 className="text-lg font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Package className="h-5.5 w-5.5 text-amber-500" />
            <span>Photography &amp; Studio Packages</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Manage standardized packages ({activeCount} Active / {packages.length} Total). Price edits never alter past quotations.
          </p>
        </div>

        <button
          id="toggle-create-package-btn"
          onClick={() => (showForm ? setShowForm(false) : openCreateForm())}
          className="flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
        >
          {showForm ? <X className="h-4.5 w-4.5" /> : <Plus className="h-4.5 w-4.5" />}
          <span>{showForm ? 'Cancel Form' : 'Add New Package'}</span>
        </button>
      </div>

      {/* Feedback Alerts */}
      {success && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{success}</span>
          <button onClick={() => setSuccess(null)} className="font-bold text-sm px-2">×</button>
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 text-red-600 dark:text-red-400 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold text-sm px-2">×</button>
        </div>
      )}

      {/* Package Create / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-6 space-y-6 text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          <div className="pb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-extrabold text-sm uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
              <Sparkles className="h-4.5 w-4.5 text-amber-500" />
              <span>{editingPkg ? `Edit Package: ${editingPkg.name}` : 'Create Studio Package'}</span>
            </h3>
            <span className="text-[10px] text-slate-400 font-bold">Reusable in Quotations</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Package Name *</label>
              <input
                id="pkg-name-input"
                type="text"
                required
                placeholder="e.g. Royal Wedding Package"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Package Category *</label>
              <select
                id="pkg-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              >
                {PACKAGE_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Package Status *</label>
              <select
                id="pkg-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as PackageStatus)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-bold"
              >
                <option value="Active">🟢 Active</option>
                <option value="Inactive">⚪ Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1">Package Description</label>
            <textarea
              id="pkg-description-input"
              rows={2}
              placeholder="Overview of photography/videography coverage and highlights..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-none"
            />
          </div>

          {/* Included Services Builder */}
          <div className="space-y-3 bg-slate-50 dark:bg-slate-950/40 p-4 rounded-2xl border border-slate-200/70 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-amber-500" />
                <span>Included Services *</span>
              </h4>
              <button
                type="button"
                onClick={addServiceRow}
                className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Service</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {includedServices.map((srv, idx) => (
                <div
                  key={srv.id}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-800"
                >
                  <div className="md:col-span-4">
                    <label className="block text-[10px] text-slate-400 mb-1">Service Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Candid Photography"
                      value={srv.serviceName}
                      onChange={(e) => handleServiceChange(idx, 'serviceName', e.target.value)}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-[10px] text-slate-400 mb-1">Description</label>
                    <input
                      type="text"
                      placeholder="Coverage details / specs"
                      value={srv.description}
                      onChange={(e) => handleServiceChange(idx, 'description', e.target.value)}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-[10px] text-slate-400 mb-1">Qty</label>
                    <input
                      type="number"
                      min={1}
                      value={srv.quantity}
                      onChange={(e) => handleServiceChange(idx, 'quantity', Math.max(1, Number(e.target.value) || 1))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-slate-400 mb-1">Unit Price (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={srv.price}
                      onChange={(e) => handleServiceChange(idx, 'price', Math.max(0, Number(e.target.value) || 0))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                    />
                  </div>
                  <div className="md:col-span-1 flex items-end justify-end pt-4">
                    <button
                      type="button"
                      onClick={() => removeServiceRow(idx)}
                      disabled={includedServices.length <= 1}
                      className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg disabled:opacity-30 cursor-pointer"
                      title="Remove Service"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-[11px]">
              <span className="text-slate-500">
                Services Total Value: <strong className="text-slate-800 dark:text-white">₹{servicesSum.toLocaleString('en-IN')}</strong>
              </span>
              <button
                type="button"
                onClick={() => setPrice(servicesSum)}
                className="text-indigo-600 dark:text-amber-400 font-bold hover:underline cursor-pointer"
              >
                Use Services Sum as Package Price
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Package Price (₹) *</label>
              <input
                id="pkg-price-input"
                type="number"
                min={0}
                required
                value={price || ''}
                onChange={(e) => setPrice(Math.max(0, Number(e.target.value) || 0))}
                placeholder="e.g. 45000"
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-black text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Package Validity</label>
              <input
                id="pkg-validity-input"
                type="text"
                placeholder="e.g. 30 Days from Quotation Date"
                value={validity}
                onChange={(e) => setValidity(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Included Deliverables</label>
              <textarea
                id="pkg-deliverables-input"
                rows={3}
                placeholder="e.g. 1 Hardcover 40-Page Album, 1 Pen Drive, 2 Framed Prints..."
                value={includedDeliverables}
                onChange={(e) => setIncludedDeliverables(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-none"
              />
            </div>

            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">Terms &amp; Conditions</label>
              <textarea
                id="pkg-terms-input"
                rows={3}
                placeholder="Payment schedule, delivery timelines, travel policy..."
                value={termsAndConditions}
                onChange={(e) => setTermsAndConditions(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              id="pkg-save-btn"
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Saving...' : editingPkg ? 'Update Package' : 'Save Package'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      {!showForm && (
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="w-full md:w-96 relative">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              id="package-search-input"
              type="text"
              placeholder="Search packages by name or category..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            {(['All', 'Active', 'Inactive'] as const).map(st => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  statusFilter === st
                    ? 'bg-amber-500 text-white shadow-xs dark:bg-indigo-600'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-800'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Package Cards Grid */}
      {!showForm && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredPackages.length === 0 ? (
            <div className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-12 text-center text-slate-400">
              <Package className="h-10 w-10 mx-auto opacity-30 mb-2" />
              <p className="font-extrabold uppercase text-xs">No Packages Found</p>
              <p className="text-xs mt-1">Add a photography or printing package to speed up quotation creation.</p>
            </div>
          ) : (
            filteredPackages.map(pkg => (
              <div
                key={pkg.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-indigo-950/40 text-amber-600 dark:text-indigo-400 mb-1.5">
                        {pkg.category}
                      </span>
                      <h3 className="text-base font-black text-slate-800 dark:text-white leading-tight">
                        {pkg.name}
                      </h3>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-xl font-black text-slate-800 dark:text-white">
                        ₹{pkg.price.toLocaleString('en-IN')}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(pkg)}
                        className={`mt-1 inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full cursor-pointer ${
                          pkg.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                        title="Click to toggle Active / Inactive"
                      >
                        {pkg.status === 'Active' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        <span>{pkg.status}</span>
                      </button>
                    </div>
                  </div>

                  {pkg.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {pkg.description}
                    </p>
                  )}

                  {/* Included Services list */}
                  <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-100 dark:border-slate-800 rounded-xl p-3 space-y-1.5">
                    <p className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">
                      Included Services ({pkg.includedServices?.length || 0})
                    </p>
                    <ul className="space-y-1 text-xs">
                      {(pkg.includedServices || []).map((srv, idx) => (
                        <li key={srv.id || idx} className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                          <span className="truncate">
                            • {srv.serviceName} <span className="text-slate-400 text-[10px]">×{srv.quantity}</span>
                          </span>
                          <span className="font-bold shrink-0 text-slate-800 dark:text-white">
                            ₹{(srv.price * srv.quantity).toLocaleString('en-IN')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {pkg.includedDeliverables && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      <strong className="text-slate-700 dark:text-slate-200">Deliverables:</strong> {pkg.includedDeliverables}
                    </p>
                  )}

                  {pkg.validity && (
                    <p className="text-[10px] text-slate-400 flex items-center gap-1 font-semibold">
                      <Clock className="h-3 w-3" />
                      <span>Validity: {pkg.validity}</span>
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {onUseInQuotation && pkg.status === 'Active' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onUseInQuotation(pkg, false)}
                          className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                        >
                          <FileCheck2 className="h-3.5 w-3.5" />
                          <span>Use in Quote</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onUseInQuotation(pkg, true)}
                          className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 text-amber-700 dark:text-amber-400 border border-amber-200/60 dark:border-amber-900/40 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          <span>Customize</span>
                        </button>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditForm(pkg)}
                      className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer"
                      title="Edit Package"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(pkg)}
                      className="p-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/20 text-red-500 rounded-lg cursor-pointer"
                      title="Delete Package"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
