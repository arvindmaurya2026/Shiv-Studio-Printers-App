import React, { useMemo, useState } from 'react';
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
  Clock,
  SlidersHorizontal,
  Camera,
  BookOpen,
  Film,
  Image,
  Eye,
  Check,
  AlertCircle,
  Frame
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
  'Wedding',
  'Pre-Wedding',
  'Engagement',
  'Birthday',
  'Baby Shoot',
  'Maternity Shoot',
  'Portrait Photography',
  'Other'
] as const;

function normalizeCategoryForForm(rawCategory?: string): string {
  const val = (rawCategory || '').trim();
  if (!val) return '';

  const exact = PACKAGE_CATEGORIES.find(c => c.toLowerCase() === val.toLowerCase());
  if (exact) return exact;

  const lower = val.toLowerCase();
  if (lower.includes('pre-wedding') || lower.includes('pre wedding')) return 'Pre-Wedding';
  if (lower.includes('wedding')) return 'Wedding';
  if (lower.includes('engagement')) return 'Engagement';
  if (lower.includes('birthday')) return 'Birthday';
  if (lower.includes('baby')) return 'Baby Shoot';
  if (lower.includes('maternity')) return 'Maternity Shoot';
  if (lower.includes('portrait')) return 'Portrait Photography';
  return 'Other';
}

function parseDeliverablesLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map(line => line.replace(/^[\s•*\-]+/, '').trim())
    .filter(Boolean);
}

function buildInitialDeliverablesText(pkg: StudioPackage): string {
  const existingDeliverables = (pkg.includedDeliverables || '').trim();
  const existingLines = parseDeliverablesLines(existingDeliverables);

  // If the package already has multi-line deliverables, preserve them directly.
  if (existingLines.length > 0) {
    // Also merge any service names from legacy includedServices that aren't already listed.
    const normalizedSet = new Set(existingLines.map(l => l.toLowerCase()));
    const extraServiceLines = (pkg.includedServices || [])
      .map(s => (s.serviceName || '').trim())
      .filter(name => name && !normalizedSet.has(name.toLowerCase()));

    return [...existingLines, ...extraServiceLines].join('\n');
  }

  // Fallback for older packages created only with includedServices rows
  const serviceLines = (pkg.includedServices || [])
    .map(s => {
      const name = (s.serviceName || '').trim();
      const desc = (s.description || '').trim();
      if (!name) return '';
      return desc ? `${name} (${desc})` : name;
    })
    .filter(Boolean);

  return serviceLines.join('\n');
}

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
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    category?: string;
    price?: string;
  }>({});
  const [success, setSuccess] = useState<string | null>(null);

  // Section 1: Package Information
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [description, setDescription] = useState('');

  // Section 2: Delivery Details (All optional)
  const [packageDuration, setPackageDuration] = useState('');
  const [editedPhotosCount, setEditedPhotosCount] = useState('');
  const [reelsCinemaCount, setReelsCinemaCount] = useState('');
  const [albumDetails, setAlbumDetails] = useState('');
  const [frameDetails, setFrameDetails] = useState('');
  const [includedDeliverables, setIncludedDeliverables] = useState('');

  const resetForm = () => {
    setEditingPkg(null);
    setName('');
    setCategory('');
    setPriceInput('');
    setDescription('');
    setPackageDuration('');
    setEditedPhotosCount('');
    setReelsCinemaCount('');
    setAlbumDetails('');
    setFrameDetails('');
    setIncludedDeliverables('');
    setError(null);
    setFieldErrors({});
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (pkg: StudioPackage) => {
    setEditingPkg(pkg);
    setName(pkg.name || '');
    setCategory(normalizeCategoryForForm(pkg.category));
    setPriceInput(pkg.price ? String(pkg.price) : '');
    setDescription(pkg.description || '');
    setPackageDuration(pkg.packageDuration || '');
    setEditedPhotosCount(pkg.editedPhotosCount || '');
    setReelsCinemaCount(pkg.reelsCinemaCount || '');
    setAlbumDetails(pkg.albumDetails || '');
    setFrameDetails(pkg.frameDetails || '');
    setIncludedDeliverables(buildInitialDeliverablesText(pkg));
    setError(null);
    setFieldErrors({});
    setShowForm(true);
  };

  const parsedPreviewLines = useMemo(
    () => parseDeliverablesLines(includedDeliverables),
    [includedDeliverables]
  );

  const numericPrice = useMemo(() => {
    const val = Number(priceInput);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [priceInput]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const nextFieldErrors: { name?: string; category?: string; price?: string } = {};

    if (!name.trim()) {
      nextFieldErrors.name = 'Please enter a Package Name (e.g. Wedding Premium Package).';
    }

    if (!category.trim()) {
      nextFieldErrors.category = 'Please select a Package Category.';
    }

    const finalPrice = Number(priceInput);
    if (!priceInput.trim() || !Number.isFinite(finalPrice) || finalPrice <= 0) {
      nextFieldErrors.price = 'Please enter a valid Package Final Price greater than ₹0.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError('Please fill in all required fields highlighted below.');
      return;
    }

    setFieldErrors({});

    const cleanedLines = parseDeliverablesLines(includedDeliverables);
    const syncedServices: PackageServiceItem[] = cleanedLines.map((line, idx) => ({
      id: `srv_${Date.now()}_${idx}`,
      serviceName: line,
      description: '',
      quantity: 1,
      price: 0
    }));

    const combinedMediaCounts = [
      editedPhotosCount.trim() ? editedPhotosCount.trim() : '',
      reelsCinemaCount.trim() ? reelsCinemaCount.trim() : ''
    ]
      .filter(Boolean)
      .join(' • ');

    setLoading(true);
    try {
      const payload: Omit<StudioPackage, 'id' | 'createdAt' | 'updatedAt'> = {
        name: name.trim(),
        category: category.trim(),
        description: description.trim(),
        price: finalPrice,
        packageDuration: packageDuration.trim(),
        editedPhotosCount: editedPhotosCount.trim(),
        reelsCinemaCount: reelsCinemaCount.trim(),
        albumDetails: albumDetails.trim(),
        frameDetails: frameDetails.trim(),
        includedDeliverables: cleanedLines.join('\n'),
        includedServices: syncedServices,
        mediaCounts: combinedMediaCounts || editingPkg?.mediaCounts || '',
        photoVideoDetails: editingPkg?.photoVideoDetails || '',
        otherInclusions: editingPkg?.otherInclusions || '',
        customOptionEnabled: editingPkg?.customOptionEnabled ?? false,
        customOptionDetails: editingPkg?.customOptionDetails || '',
        validity: editingPkg?.validity || '30 Days from Quotation Date',
        termsAndConditions:
          editingPkg?.termsAndConditions ||
          settings.studioTermsAndConditions ||
          settings.termsAndConditions ||
          '',
        status: editingPkg?.status || 'Active'
      };

      if (editingPkg) {
        await updatePackage(editingPkg.id, payload);
        setSuccess(
          `Package "${payload.name}" updated. Existing quotations & bookings keep their original pricing.`
        );
      } else {
        await addPackage(payload);
        setSuccess(
          `Package "${payload.name}" created with Final Price ₹${payload.price.toLocaleString('en-IN')}.`
        );
      }

      setShowForm(false);
      resetForm();
      onRefresh();
    } catch (err: any) {
      setError('Failed to save package: ' + (err?.message || 'Unknown error'));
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
      setError('Failed to update status: ' + (err?.message || 'Unknown error'));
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
        setError('Failed to delete package: ' + (err?.message || 'Unknown error'));
      }
    }
  };

  const filteredPackages = packages.filter(pkg => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      pkg.name.toLowerCase().includes(term) ||
      pkg.category.toLowerCase().includes(term) ||
      (pkg.description || '').toLowerCase().includes(term) ||
      (pkg.includedDeliverables || '').toLowerCase().includes(term);

    if (statusFilter === 'All') return matchesSearch;
    return matchesSearch && pkg.status === statusFilter;
  });

  const activeCount = packages.filter(p => p.status === 'Active').length;
  const hasAnyDeliveryDetail =
    Boolean(packageDuration.trim()) ||
    Boolean(editedPhotosCount.trim()) ||
    Boolean(reelsCinemaCount.trim()) ||
    Boolean(albumDetails.trim()) ||
    Boolean(frameDetails.trim()) ||
    parsedPreviewLines.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 rounded-2xl transition-colors">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Package className="h-5 w-5 sm:h-5.5 sm:w-5.5 text-amber-500 shrink-0" />
            <span>Photography &amp; Studio Packages</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Manage packages ({activeCount} Active / {packages.length} Total) with simple studio details and one final price.
          </p>
        </div>

        <button
          id="toggle-create-package-btn"
          type="button"
          onClick={() => {
            if (showForm) {
              setShowForm(false);
              resetForm();
            } else {
              openCreateForm();
            }
          }}
          className="w-full sm:w-auto min-h-[42px] flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
        >
          {showForm ? <X className="h-4.5 w-4.5" /> : <Plus className="h-4.5 w-4.5" />}
          <span>{showForm ? 'Cancel Form' : 'Add New Package'}</span>
        </button>
      </div>

      {/* Feedback Alerts */}
      {success && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 text-emerald-700 dark:text-emerald-400 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess(null)} className="font-bold text-sm px-2 cursor-pointer">
            ×
          </button>
        </div>
      )}
      {error && (
        <div className="p-3.5 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 text-red-600 dark:text-red-400 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="font-bold text-sm px-2 cursor-pointer">
            ×
          </button>
        </div>
      )}

      {/* Simple Two-Section Package Form + Live Package Preview */}
      {showForm && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Left: Two-Section Form */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 space-y-5 sm:space-y-6 text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            <div className="pb-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                  <Sparkles className="h-4.5 w-4.5 text-amber-500 shrink-0" />
                  <span className="break-words">{editingPkg ? `Edit Package: ${editingPkg.name}` : 'Create New Package'}</span>
                </h3>
                <p className="text-[11px] text-slate-400 font-normal mt-0.5">
                  Fill in the package info and delivery details below, then check the live preview before saving.
                </p>
              </div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-100/80 dark:bg-indigo-950/60 text-amber-800 dark:text-indigo-300 shrink-0">
                Single Final Price Only
              </span>
            </div>

            {/* SECTION 1: Package Information */}
            <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                <span className="h-6 w-6 rounded-lg bg-amber-500 dark:bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                  1
                </span>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
                    Package Information
                  </h4>
                  <p className="text-[11px] text-slate-400 font-normal">
                    Basic package name, category, single final price, and description
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Package Name */}
                <div className="md:col-span-2">
                  <label htmlFor="pkg-name-input" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    Package Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="pkg-name-input"
                    type="text"
                    placeholder="e.g. Wedding Premium Package"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (fieldErrors.name) setFieldErrors(prev => ({ ...prev, name: undefined }));
                    }}
                    className={`w-full p-2.5 bg-white dark:bg-slate-900 border rounded-xl dark:text-white focus:outline-hidden focus:ring-2 ${
                      fieldErrors.name
                        ? 'border-red-400 focus:ring-red-400'
                        : 'border-slate-200 dark:border-slate-800 focus:ring-amber-500'
                    }`}
                  />
                  {fieldErrors.name && (
                    <p className="text-[11px] text-red-500 mt-1 font-semibold">{fieldErrors.name}</p>
                  )}
                </div>

                {/* 2. Package Category */}
                <div>
                  <label htmlFor="pkg-category-select" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    Package Category <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="pkg-category-select"
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      if (fieldErrors.category) setFieldErrors(prev => ({ ...prev, category: undefined }));
                    }}
                    className={`w-full p-2.5 bg-white dark:bg-slate-900 border rounded-xl dark:text-white focus:outline-hidden focus:ring-2 ${
                      fieldErrors.category
                        ? 'border-red-400 focus:ring-red-400'
                        : 'border-slate-200 dark:border-slate-800 focus:ring-amber-500'
                    }`}
                  >
                    <option value="">Select Category...</option>
                    {PACKAGE_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.category && (
                    <p className="text-[11px] text-red-500 mt-1 font-semibold">{fieldErrors.category}</p>
                  )}
                </div>

                {/* 3. Package Final Price */}
                <div>
                  <label htmlFor="pkg-price-input" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    Package Final Price (₹) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-slate-400 font-black text-sm">₹</span>
                    <input
                      id="pkg-price-input"
                      type="number"
                      min={1}
                      step="1"
                      placeholder="e.g. 45000"
                      value={priceInput}
                      onChange={(e) => {
                        setPriceInput(e.target.value);
                        if (fieldErrors.price) setFieldErrors(prev => ({ ...prev, price: undefined }));
                      }}
                      className={`w-full pl-7 pr-3 py-2.5 bg-white dark:bg-slate-900 border rounded-xl dark:text-white font-black text-sm focus:outline-hidden focus:ring-2 ${
                        fieldErrors.price
                          ? 'border-red-400 focus:ring-red-400'
                          : 'border-slate-200 dark:border-slate-800 focus:ring-amber-500'
                      }`}
                    />
                  </div>
                  {fieldErrors.price ? (
                    <p className="text-[11px] text-red-500 mt-1 font-semibold">{fieldErrors.price}</p>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-1 font-normal">
                      Enter one total INR price for the whole package (no individual item pricing).
                    </p>
                  )}
                </div>
              </div>

              {/* 4. Package Description */}
              <div>
                <label htmlFor="pkg-description-input" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  Package Description
                </label>
                <textarea
                  id="pkg-description-input"
                  rows={4}
                  placeholder="Describe what this package includes, coverage style (candid/traditional), team size, and overall experience for the client..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-y focus:outline-hidden focus:ring-2 focus:ring-amber-500 font-normal leading-relaxed"
                />
              </div>
            </div>

            {/* SECTION 2: Delivery Details */}
            <div className="bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <span className="h-6 w-6 rounded-lg bg-indigo-600 dark:bg-amber-500 text-white text-xs font-black flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
                      Delivery Details
                    </h4>
                    <p className="text-[11px] text-slate-400 font-normal">
                      Optional shoot duration, deliverables, album, frames, and included services
                    </p>
                  </div>
                </div>
                <Camera className="h-4.5 w-4.5 text-amber-500 shrink-0" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* 5. Shoot Duration */}
                <div>
                  <label htmlFor="pkg-duration-input" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    Shoot Duration
                  </label>
                  <input
                    id="pkg-duration-input"
                    type="text"
                    placeholder="e.g. 4–5 Hours"
                    value={packageDuration}
                    onChange={(e) => setPackageDuration(e.target.value)}
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* 6. Edited Photos */}
                <div>
                  <label htmlFor="pkg-edited-photos-input" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    Edited Photos
                  </label>
                  <input
                    id="pkg-edited-photos-input"
                    type="text"
                    placeholder="e.g. 50 Edited Photos"
                    value={editedPhotosCount}
                    onChange={(e) => setEditedPhotosCount(e.target.value)}
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* 7. Reels / Videos */}
                <div>
                  <label htmlFor="pkg-reels-cinema-input" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    Reels / Videos
                  </label>
                  <input
                    id="pkg-reels-cinema-input"
                    type="text"
                    placeholder="e.g. 2 Reels + 1 Cinematic Video"
                    value={reelsCinemaCount}
                    onChange={(e) => setReelsCinemaCount(e.target.value)}
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 8. Album Details */}
                <div>
                  <label htmlFor="pkg-album-input" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    Album Details
                  </label>
                  <input
                    id="pkg-album-input"
                    type="text"
                    placeholder="e.g. 12×36 Album, 20 Sheets"
                    value={albumDetails}
                    onChange={(e) => setAlbumDetails(e.target.value)}
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* 9. Frame Details */}
                <div>
                  <label htmlFor="pkg-frame-input" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    Frame Details
                  </label>
                  <input
                    id="pkg-frame-input"
                    type="text"
                    placeholder="e.g. 12×18 Premium Frame"
                    value={frameDetails}
                    onChange={(e) => setFrameDetails(e.target.value)}
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* 10. Other Included Services / Deliverables */}
              <div>
                <label htmlFor="pkg-deliverables-input" className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  Other Included Services / Deliverables{' '}
                  <span className="text-[10px] font-normal text-slate-400">
                    (Enter one service or item per line)
                  </span>
                </label>
                <textarea
                  id="pkg-deliverables-input"
                  rows={5}
                  placeholder={
                    'Traditional Photography\nTraditional Videography\nCandid Photography\nDrone Coverage\nFamily Portraits\nAll Edited Photos'
                  }
                  value={includedDeliverables}
                  onChange={(e) => setIncludedDeliverables(e.target.value)}
                  className="w-full p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white resize-y focus:outline-hidden focus:ring-2 focus:ring-amber-500 font-normal leading-relaxed"
                />
                <p className="text-[10px] text-slate-400 mt-1 font-normal">
                  Each line automatically appears as an included service in quotations and bookings.
                </p>
              </div>
            </div>

            {/* Form Actions */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
                className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="pkg-save-btn"
                type="submit"
                disabled={loading}
                className="w-full sm:w-auto min-h-[42px] px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Saving...' : editingPkg ? 'Save Changes' : 'Save Package'}
              </button>
            </div>
          </form>

          {/* Right: Live Package Preview before saving */}
          <div className="xl:col-span-5 xl:sticky xl:top-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 space-y-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Eye className="h-4.5 w-4.5 text-amber-500" />
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
                  Package Preview
                </h4>
              </div>
              <span className="text-[10px] font-bold text-slate-400">Live Summary</span>
            </div>

            {/* Preview Header */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 bg-slate-50/80 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800 rounded-2xl p-4">
              <div className="space-y-1.5 min-w-0">
                <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-100/80 dark:bg-indigo-950/60 text-amber-700 dark:text-indigo-300">
                  {category || 'Select Category'}
                </span>
                <h3 className="text-base font-black text-slate-800 dark:text-white break-words">
                  {name.trim() || 'Package Name Preview'}
                </h3>
              </div>

              <div className="sm:text-right shrink-0">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                  Final Price
                </span>
                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  ₹{numericPrice.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {/* Preview Description */}
            <div className="space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Package Description
              </p>
              {description.trim() ? (
                <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                  {description.trim()}
                </p>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  Add a package description to show what this package covers.
                </p>
              )}
            </div>

            {/* Preview Delivery Details */}
            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Delivery Details
              </p>

              {!hasAnyDeliveryDetail ? (
                <p className="text-xs text-slate-400 italic">
                  Optional delivery details (duration, photos, reels, album, frames, and services) will appear here as you type.
                </p>
              ) : (
                <div className="space-y-3">
                  {(packageDuration.trim() ||
                    editedPhotosCount.trim() ||
                    reelsCinemaCount.trim() ||
                    albumDetails.trim() ||
                    frameDetails.trim()) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      {packageDuration.trim() && (
                        <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-100 dark:border-slate-800 rounded-xl p-2.5">
                          <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                            <Clock className="h-3 w-3 text-amber-500" /> Shoot Duration
                          </span>
                          <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                            {packageDuration.trim()}
                          </p>
                        </div>
                      )}

                      {editedPhotosCount.trim() && (
                        <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-100 dark:border-slate-800 rounded-xl p-2.5">
                          <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                            <Image className="h-3 w-3 text-amber-500" /> Edited Photos
                          </span>
                          <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                            {editedPhotosCount.trim()}
                          </p>
                        </div>
                      )}

                      {reelsCinemaCount.trim() && (
                        <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-100 dark:border-slate-800 rounded-xl p-2.5 sm:col-span-2">
                          <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                            <Film className="h-3 w-3 text-amber-500" /> Reels / Videos
                          </span>
                          <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                            {reelsCinemaCount.trim()}
                          </p>
                        </div>
                      )}

                      {albumDetails.trim() && (
                        <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-100 dark:border-slate-800 rounded-xl p-2.5 sm:col-span-2">
                          <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                            <BookOpen className="h-3 w-3 text-amber-500" /> Album Details
                          </span>
                          <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                            {albumDetails.trim()}
                          </p>
                        </div>
                      )}

                      {frameDetails.trim() && (
                        <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-100 dark:border-slate-800 rounded-xl p-2.5 sm:col-span-2">
                          <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                            <Frame className="h-3 w-3 text-amber-500" /> Frame Details
                          </span>
                          <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                            {frameDetails.trim()}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {parsedPreviewLines.length > 0 && (
                    <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-100 dark:border-slate-800 rounded-xl p-3 space-y-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                        Included Services / Deliverables ({parsedPreviewLines.length})
                      </span>
                      <ul className="space-y-1.5 text-xs">
                        {parsedPreviewLines.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-slate-700 dark:text-slate-200 font-semibold">
                            <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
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
                type="button"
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
            filteredPackages.map(pkg => {
              const cardServiceLines = buildInitialDeliverablesText(pkg)
                .split(/\r?\n/)
                .map(s => s.trim())
                .filter(Boolean);

              return (
                <div
                  key={pkg.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-4 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-indigo-950/40 text-amber-600 dark:text-indigo-400 mb-1.5">
                          {pkg.category}
                        </span>
                        <h3 className="text-base font-black text-slate-800 dark:text-white leading-tight break-words">
                          {pkg.name}
                        </h3>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                          Final Price
                        </span>
                        <p className="text-xl font-black text-slate-800 dark:text-white tabular-nums">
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
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed whitespace-pre-line">
                        {pkg.description}
                      </p>
                    )}

                    {/* Delivery Details */}
                    {(pkg.packageDuration ||
                      pkg.editedPhotosCount ||
                      pkg.reelsCinemaCount ||
                      pkg.albumDetails ||
                      pkg.frameDetails ||
                      pkg.mediaCounts) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-slate-50/70 dark:bg-slate-850/40 border border-slate-100 dark:border-slate-800/80 rounded-xl p-3">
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
                          <p className="text-slate-600 dark:text-slate-300 sm:col-span-2">
                            <strong className="text-slate-800 dark:text-white inline-flex items-center gap-1">
                              <Film className="h-3 w-3 text-amber-500" /> Reels / Videos:
                            </strong>{' '}
                            {pkg.reelsCinemaCount}
                          </p>
                        )}
                        {!pkg.editedPhotosCount && !pkg.reelsCinemaCount && pkg.mediaCounts && (
                          <p className="text-slate-600 dark:text-slate-300 sm:col-span-2">
                            <strong className="text-slate-800 dark:text-white inline-flex items-center gap-1">
                              <Film className="h-3 w-3 text-amber-500" /> Media:
                            </strong>{' '}
                            {pkg.mediaCounts}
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
                              <Frame className="h-3 w-3 text-amber-500" /> Frame:
                            </strong>{' '}
                            {pkg.frameDetails}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Included Services / Deliverables */}
                    {cardServiceLines.length > 0 && (
                      <div className="bg-slate-50 dark:bg-slate-850/60 border border-slate-100 dark:border-slate-800 rounded-xl p-3 space-y-1.5">
                        <p className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">
                          Included Services / Deliverables ({cardServiceLines.length})
                        </p>
                        <ul className="space-y-1 text-xs">
                          {cardServiceLines.map((line, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-slate-700 dark:text-slate-300">
                              <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                              <span className="font-semibold">{line}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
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
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
