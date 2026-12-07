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
  SlidersHorizontal,
  Camera,
  BookOpen,
  Film,
  Image,
  Wand2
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
  'Other',
  'Custom'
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
  const [customCategory, setCustomCategory] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState<number>(0);
  const [editedPhotosCount, setEditedPhotosCount] = useState('');
  const [reelsCinemaCount, setReelsCinemaCount] = useState('');
  const [frameDetails, setFrameDetails] = useState('');
  const [customOptionEnabled, setCustomOptionEnabled] = useState(false);
  const [customOptionDetails, setCustomOptionDetails] = useState('');
  const [includedServices, setIncludedServices] = useState<PackageServiceItem[]>([createEmptyService()]);
  const [photoVideoDetails, setPhotoVideoDetails] = useState('');
  const [albumDetails, setAlbumDetails] = useState('');
  const [mediaCounts, setMediaCounts] = useState('');
  const [packageDuration, setPackageDuration] = useState('');
  const [otherInclusions, setOtherInclusions] = useState('');
  const [includedDeliverables, setIncludedDeliverables] = useState('');
  const [validity, setValidity] = useState('30 Days from Quotation Date');
  const [termsAndConditions, setTermsAndConditions] = useState(settings.termsAndConditions || '');
  const [status, setStatus] = useState<PackageStatus>('Active');

  const resetForm = () => {
    setEditingPkg(null);
    setName('');
    setCategory(PACKAGE_CATEGORIES[0]);
    setCustomCategory('');
    setDescription('');
    setPrice(0);
    setEditedPhotosCount('');
    setReelsCinemaCount('');
    setFrameDetails('');
    setCustomOptionEnabled(false);
    setCustomOptionDetails('');
    setIncludedServices([createEmptyService()]);
    setPhotoVideoDetails('');
    setAlbumDetails('');
    setMediaCounts('');
    setPackageDuration('');
    setOtherInclusions('');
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
    const savedCat = pkg.category || PACKAGE_CATEGORIES[0];
    const isStandardCat = PACKAGE_CATEGORIES.filter(c => c !== 'Custom').includes(savedCat);
    if (isStandardCat) {
      setCategory(savedCat);
      setCustomCategory('');
    } else {
      setCategory('Custom');
      setCustomCategory(savedCat === 'Custom' ? '' : savedCat);
    }
    setDescription(pkg.description || '');
    setPrice(pkg.price || 0);
    setEditedPhotosCount(pkg.editedPhotosCount || '');
    setReelsCinemaCount(pkg.reelsCinemaCount || '');
    setFrameDetails(pkg.frameDetails || '');
    setCustomOptionEnabled(Boolean(pkg.customOptionEnabled || pkg.customOptionDetails));
    setCustomOptionDetails(pkg.customOptionDetails || '');
    setIncludedServices(
      pkg.includedServices && pkg.includedServices.length > 0
        ? pkg.includedServices.map(s => ({ ...s, price: 0 }))
        : [createEmptyService()]
    );
    setPhotoVideoDetails(pkg.photoVideoDetails || '');
    setAlbumDetails(pkg.albumDetails || '');
    setMediaCounts(pkg.mediaCounts || '');
    setPackageDuration(pkg.packageDuration || '');
    setOtherInclusions(pkg.otherInclusions || '');
    setIncludedDeliverables(pkg.includedDeliverables || '');
    setValidity(pkg.validity || '30 Days');
    setTermsAndConditions(pkg.termsAndConditions || '');
    setStatus(pkg.status || 'Active');
    setError(null);
    setShowForm(true);
  };

  const handleServiceChange = (
    idx: number,
    field: 'serviceName' | 'description' | 'quantity',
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!name.trim()) {
      setError('Package Name is required.');
      return;
    }

    const resolvedCategory =
      category === 'Custom'
        ? customCategory.trim() || 'Custom'
        : category.trim();

    if (!resolvedCategory) {
      setError('Package Category is required.');
      return;
    }

    const cleanedServices = includedServices
      .filter(s => s.serviceName.trim() !== '')
      .map(s => ({
        ...s,
        price: 0 // Single final package price is used; individual services do not carry prices
      }));

    if (!price || price <= 0) {
      setError('Package Price (₹) must be greater than ₹0.');
      return;
    }

    const combinedMediaFallback = [
      editedPhotosCount.trim() ? `Edited Photos: ${editedPhotosCount.trim()}` : '',
      reelsCinemaCount.trim() ? `Reels / Cinema: ${reelsCinemaCount.trim()}` : ''
    ]
      .filter(Boolean)
      .join(', ');

    setLoading(true);
    try {
      const payload = {
        name: name.trim(),
        category: resolvedCategory,
        description: description.trim(),
        price: Number(price),
        editedPhotosCount: editedPhotosCount.trim(),
        reelsCinemaCount: reelsCinemaCount.trim(),
        frameDetails: frameDetails.trim(),
        customOptionEnabled,
        customOptionDetails: customOptionDetails.trim(),
        includedServices: cleanedServices,
        photoVideoDetails: photoVideoDetails.trim(),
        albumDetails: albumDetails.trim(),
        mediaCounts: combinedMediaFallback || mediaCounts.trim(),
        packageDuration: packageDuration.trim(),
        otherInclusions: otherInclusions.trim(),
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
        setSuccess(`Package "${payload.name}" created with Final Price ₹${payload.price.toLocaleString('en-IN')}.`);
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
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      pkg.name.toLowerCase().includes(term) ||
      pkg.category.toLowerCase().includes(term) ||
      pkg.description.toLowerCase().includes(term) ||
      (pkg.customOptionDetails && pkg.customOptionDetails.toLowerCase().includes(term));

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
            Manage packages ({activeCount} Active / {packages.length} Total) with complete studio details and one final price.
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
            <span className="text-[10px] text-slate-400 font-bold">Single Final Price Package</span>
          </div>

          {/* Section 1: Package Details */}
          <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="h-6 w-6 rounded-lg bg-amber-500 dark:bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                  1
                </span>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
                    Package Details
                  </h4>
                  <p className="text-[10px] text-slate-400 font-semibold">
                    Core package identity, single final price, and overall photography experience
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-100/80 dark:bg-indigo-950/60 text-amber-800 dark:text-indigo-300">
                Single Final Price
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pkg-name-input" className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                  Package Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="pkg-name-input"
                  type="text"
                  required
                  placeholder="e.g. Royal Wedding Gold Package"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label htmlFor="pkg-category-select" className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                  Package Category <span className="text-red-500">*</span>
                </label>
                <select
                  id="pkg-category-select"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                >
                  {PACKAGE_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>
                      {cat === 'Custom' ? 'Custom (Enter Custom Category)' : cat}
                    </option>
                  ))}
                </select>
                {category === 'Custom' && (
                  <input
                    id="pkg-custom-category-input"
                    type="text"
                    placeholder="Type custom category (e.g. Engagement / Corporate)"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    className="mt-2 w-full p-2 bg-amber-50/70 dark:bg-indigo-950/30 border border-amber-300 dark:border-indigo-700 rounded-xl dark:text-white font-bold"
                  />
                )}
              </div>

              <div className="bg-amber-50/80 dark:bg-indigo-950/30 border border-amber-200/80 dark:border-indigo-800/60 p-3 rounded-xl">
                <label
                  htmlFor="pkg-price-input"
                  className="block text-amber-800 dark:text-indigo-300 font-extrabold uppercase text-[10px] tracking-wider mb-1"
                >
                  Package Price (₹) <span className="text-red-500">*</span>
                </label>
                <input
                  id="pkg-price-input"
                  type="number"
                  min={1}
                  required
                  value={price || ''}
                  onChange={(e) => setPrice(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="e.g. 50000"
                  className="w-full p-2 bg-white dark:bg-slate-900 border border-amber-300 dark:border-indigo-700 rounded-lg dark:text-white font-black text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                />
                <span className="text-[10px] text-amber-700/80 dark:text-indigo-300/80 block mt-1">
                  One single final package price only
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="pkg-description-input" className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                Package Overview Description
              </label>
              <textarea
                id="pkg-description-input"
                rows={4}
                placeholder="Explain the overall package, coverage style (candid/cinematic), team size (e.g. 2 photographers + 1 videographer), and general photography experience..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-y focus:outline-hidden focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
              <div>
                <label htmlFor="pkg-status-select" className="block text-slate-500 dark:text-slate-400 mb-1">
                  Package Status *
                </label>
                <select
                  id="pkg-status-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PackageStatus)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white font-bold"
                >
                  <option value="Active">🟢 Active</option>
                  <option value="Inactive">⚪ Inactive</option>
                </select>
              </div>

              <div>
                <label htmlFor="pkg-validity-input" className="block text-slate-500 dark:text-slate-400 mb-1">
                  Package Validity
                </label>
                <input
                  id="pkg-validity-input"
                  type="text"
                  placeholder="e.g. 30 Days from Quotation Date"
                  value={validity}
                  onChange={(e) => setValidity(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="pkg-terms-input" className="block text-slate-500 dark:text-slate-400 mb-1">
                  Terms &amp; Conditions
                </label>
                <textarea
                  id="pkg-terms-input"
                  rows={2}
                  placeholder="Payment schedule, delivery timelines, travel policy..."
                  value={termsAndConditions}
                  onChange={(e) => setTermsAndConditions(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-y"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Delivery Details */}
          <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="h-6 w-6 rounded-lg bg-indigo-600 dark:bg-amber-500 text-white text-xs font-black flex items-center justify-center shrink-0">
                  2
                </span>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                    <span>Delivery Details</span>
                  </h4>
                  <p className="text-[10px] text-slate-400 font-semibold">
                    Services, coverage duration, counts, album, frames, and included deliverables
                  </p>
                </div>
              </div>
              <Camera className="h-4.5 w-4.5 text-amber-500 shrink-0" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pkg-duration-input" className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                  Duration
                </label>
                <input
                  id="pkg-duration-input"
                  type="text"
                  placeholder="e.g. 2 Days / 10 Hours Full Day"
                  value={packageDuration}
                  onChange={(e) => setPackageDuration(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="pkg-edited-photos-input" className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                  Edited Photos Count
                </label>
                <input
                  id="pkg-edited-photos-input"
                  type="text"
                  placeholder="e.g. 300 Edited Photos / Unlimited"
                  value={editedPhotosCount}
                  onChange={(e) => setEditedPhotosCount(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="pkg-reels-cinema-input" className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                  Reels / Cinema Count
                </label>
                <input
                  id="pkg-reels-cinema-input"
                  type="text"
                  placeholder="e.g. 3 Reels + 1 Cinematic Film (4K)"
                  value={reelsCinemaCount}
                  onChange={(e) => setReelsCinemaCount(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pkg-album-input" className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                  Album Details
                </label>
                <textarea
                  id="pkg-album-input"
                  rows={2}
                  placeholder="e.g. 12x36 40-Page Karizma Matte Finish Album with Padded Box"
                  value={albumDetails}
                  onChange={(e) => setAlbumDetails(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-y"
                />
              </div>

              <div>
                <label htmlFor="pkg-frame-input" className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                  Frame Details
                </label>
                <textarea
                  id="pkg-frame-input"
                  rows={2}
                  placeholder="e.g. 2 Wooden Laminated Wall Frames (12x18) + 1 Table Frame"
                  value={frameDetails}
                  onChange={(e) => setFrameDetails(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-y"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pkg-deliverables-input" className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                Included Deliverables <span className="text-[10px] font-normal text-slate-400">(One item per line)</span>
              </label>
              <textarea
                id="pkg-deliverables-input"
                rows={4}
                placeholder={"12×36 Karizma Album (40 Sheets)\n300 Edited High-Res Photos\n2 Wooden Laminated Wall Frames (12x18)\n1 Highlight Film + Full Video on USB"}
                value={includedDeliverables}
                onChange={(e) => setIncludedDeliverables(e.target.value)}
                className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-y focus:outline-hidden focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
              <div>
                <label htmlFor="pkg-photo-video-input" className="block text-slate-500 dark:text-slate-400 mb-1">
                  Photography &amp; Videography Details
                </label>
                <input
                  id="pkg-photo-video-input"
                  type="text"
                  placeholder="e.g. 2 Candid Photographers, Traditional Video, 4K Drone"
                  value={photoVideoDetails}
                  onChange={(e) => setPhotoVideoDetails(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="pkg-other-inclusions-input" className="block text-slate-500 dark:text-slate-400 mb-1">
                  Other Package Inclusions
                </label>
                <input
                  id="pkg-other-inclusions-input"
                  type="text"
                  placeholder="e.g. 64GB USB Pen Drive, Online Cloud Gallery"
                  value={otherInclusions}
                  onChange={(e) => setOtherInclusions(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
                />
              </div>
            </div>

            {/* Included Services (No individual service pricing) */}
            <div className="space-y-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/70 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                    <Layers className="h-4 w-4 text-amber-500" />
                    <span>Included Services</span>
                  </h5>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    List included services and quantities — only the single final package price above applies.
                  </p>
                </div>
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
                    className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start bg-slate-50/70 dark:bg-slate-850/60 p-3 rounded-xl border border-slate-200/70 dark:border-slate-800"
                  >
                    <div className="md:col-span-5">
                      <label className="block text-[10px] text-slate-400 mb-1">Service Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Candid Photography"
                        value={srv.serviceName}
                        onChange={(e) => handleServiceChange(idx, 'serviceName', e.target.value)}
                        className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                      />
                    </div>
                    <div className="md:col-span-5">
                      <label className="block text-[10px] text-slate-400 mb-1">Coverage / Specs</label>
                      <input
                        type="text"
                        placeholder="Coverage details or notes"
                        value={srv.description}
                        onChange={(e) => handleServiceChange(idx, 'description', e.target.value)}
                        className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white"
                      />
                    </div>
                    <div className="md:col-span-1">
                      <label className="block text-[10px] text-slate-400 mb-1">Qty</label>
                      <input
                        type="number"
                        min={1}
                        value={srv.quantity}
                        onChange={(e) => handleServiceChange(idx, 'quantity', Math.max(1, Number(e.target.value) || 1))}
                        className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg dark:text-white text-center"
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
            </div>

            {/* Custom Option */}
            <div className="bg-amber-50/40 dark:bg-indigo-950/20 border border-amber-200/70 dark:border-indigo-900/50 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wand2 className="h-4 w-4 text-amber-500" />
                  <div>
                    <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white">
                      Custom Option
                    </h5>
                    <p className="text-[10px] text-slate-400">
                      Optional customization note or flexible studio option for this package.
                    </p>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200">
                  <input
                    id="pkg-custom-option-toggle"
                    type="checkbox"
                    checked={customOptionEnabled}
                    onChange={(e) => setCustomOptionEnabled(e.target.checked)}
                    className="h-4 w-4 accent-amber-500 rounded cursor-pointer"
                  />
                  <span>Allow Custom Option</span>
                </label>
              </div>

              {customOptionEnabled && (
                <div>
                  <label htmlFor="pkg-custom-option-details" className="block text-slate-500 dark:text-slate-400 mb-1">
                    Custom Option Details
                  </label>
                  <input
                    id="pkg-custom-option-details"
                    type="text"
                    placeholder="e.g. Extra hour / Drone upgrade / Custom album sheet count available on request"
                    value={customOptionDetails}
                    onChange={(e) => setCustomOptionDetails(e.target.value)}
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-amber-200 dark:border-indigo-800 rounded-xl dark:text-white"
                  />
                </div>
              )}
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
              <p className="text-xs mt-1">Add a photography or printing package to speed up quotation and booking creation.</p>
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
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-indigo-950/40 text-amber-600 dark:text-indigo-400">
                          {pkg.category}
                        </span>
                        {pkg.customOptionEnabled && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                            <Wand2 className="h-2.5 w-2.5" />
                            Custom Option
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-black text-slate-800 dark:text-white leading-tight">
                        {pkg.name}
                      </h3>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                        Final Price
                      </span>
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

                  {/* Included Services list (No individual prices) */}
                  {pkg.includedServices && pkg.includedServices.length > 0 && (
                    <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-100 dark:border-slate-800 rounded-xl p-3 space-y-1.5">
                      <p className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">
                        Included Services ({pkg.includedServices.length})
                      </p>
                      <ul className="space-y-1 text-xs">
                        {pkg.includedServices.map((srv, idx) => (
                          <li key={srv.id || idx} className="flex items-start justify-between gap-2 text-slate-700 dark:text-slate-300">
                            <div>
                              <span className="font-bold">• {srv.serviceName}</span>
                              {srv.description && (
                                <span className="text-slate-400 text-[11px]"> — {srv.description}</span>
                              )}
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                              Qty: {srv.quantity}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Complete Package Details */}
                  {(pkg.packageDuration ||
                    pkg.editedPhotosCount ||
                    pkg.reelsCinemaCount ||
                    pkg.albumDetails ||
                    pkg.frameDetails ||
                    pkg.photoVideoDetails ||
                    pkg.mediaCounts ||
                    pkg.otherInclusions ||
                    pkg.customOptionDetails) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-slate-50/60 dark:bg-slate-850/40 border border-slate-100 dark:border-slate-800/80 rounded-xl p-3">
                      {pkg.packageDuration && (
                        <p className="text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-800 dark:text-white inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-amber-500" /> Duration:
                          </strong>{' '}
                          {pkg.packageDuration}
                        </p>
                      )}
                      {pkg.editedPhotosCount && (
                        <p className="text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-800 dark:text-white inline-flex items-center gap-1">
                            <Image className="h-3 w-3 text-amber-500" /> Edited Photos:
                          </strong>{' '}
                          {pkg.editedPhotosCount}
                        </p>
                      )}
                      {pkg.reelsCinemaCount && (
                        <p className="text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-800 dark:text-white inline-flex items-center gap-1">
                            <Film className="h-3 w-3 text-amber-500" /> Reels / Cinema:
                          </strong>{' '}
                          {pkg.reelsCinemaCount}
                        </p>
                      )}
                      {!pkg.editedPhotosCount && !pkg.reelsCinemaCount && pkg.mediaCounts && (
                        <p className="text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-800 dark:text-white inline-flex items-center gap-1">
                            <Film className="h-3 w-3 text-amber-500" /> Photos/Videos:
                          </strong>{' '}
                          {pkg.mediaCounts}
                        </p>
                      )}
                      {pkg.photoVideoDetails && (
                        <p className="sm:col-span-2 text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-800 dark:text-white inline-flex items-center gap-1">
                            <Camera className="h-3 w-3 text-amber-500" /> Photo &amp; Video:
                          </strong>{' '}
                          {pkg.photoVideoDetails}
                        </p>
                      )}
                      {pkg.albumDetails && (
                        <p className="sm:col-span-2 text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-800 dark:text-white inline-flex items-center gap-1">
                            <BookOpen className="h-3 w-3 text-amber-500" /> Album:
                          </strong>{' '}
                          {pkg.albumDetails}
                        </p>
                      )}
                      {pkg.frameDetails && (
                        <p className="sm:col-span-2 text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-800 dark:text-white inline-flex items-center gap-1">
                            <Image className="h-3 w-3 text-amber-500" /> Frame Details:
                          </strong>{' '}
                          {pkg.frameDetails}
                        </p>
                      )}
                      {pkg.otherInclusions && (
                        <p className="sm:col-span-2 text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-800 dark:text-white">Other Inclusions:</strong> {pkg.otherInclusions}
                        </p>
                      )}
                      {pkg.customOptionDetails && (
                        <p className="sm:col-span-2 text-amber-700 dark:text-indigo-300">
                          <strong className="inline-flex items-center gap-1">
                            <Wand2 className="h-3 w-3" /> Custom Option:
                          </strong>{' '}
                          {pkg.customOptionDetails}
                        </p>
                      )}
                    </div>
                  )}

                  {pkg.includedDeliverables && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                      <strong className="text-slate-700 dark:text-slate-200 block">Deliverables:</strong>
                      <p className="whitespace-pre-line leading-relaxed">{pkg.includedDeliverables}</p>
                    </div>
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
