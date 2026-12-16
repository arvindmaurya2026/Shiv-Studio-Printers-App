import React, { useMemo, useState } from 'react';
import {
  FolderKanban,
  Plus,
  Search,
  Edit2,
  Check,
  X,
  Power,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import { TransferServiceItem } from '../../types';
import { addTransferServiceItem, updateTransferServiceItem } from '../../dbService';

interface TransferCategoryManagerProps {
  catalog: TransferServiceItem[];
  onRefresh: () => Promise<void> | void;
}

const CREATE_NEW_CATEGORY_VALUE = '__CREATE_NEW_CATEGORY__';

export default function TransferCategoryManager({
  catalog,
  onRefresh
}: TransferCategoryManagerProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Add New Service Form
  const [categorySelect, setCategorySelect] = useState('Photography');
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [newServiceName, setNewServiceName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Inline Editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState('');
  const [editService, setEditService] = useState('');

  const categories = useMemo(() => {
    const map = new Map<string, number>();
    catalog.forEach(item => {
      map.set(item.categoryName, (map.get(item.categoryName) || 0) + 1);
    });
    return Array.from(map.keys());
  }, [catalog]);

  const stats = useMemo(() => {
    const activeCount = catalog.filter(c => c.isActive).length;
    const customCount = catalog.filter(c => !c.isDefault).length;
    return {
      totalServices: catalog.length,
      totalCategories: categories.length,
      activeCount,
      customCount
    };
  }, [catalog, categories]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return catalog.filter(item => {
      if (selectedCategoryFilter !== 'All' && item.categoryName !== selectedCategoryFilter) {
        return false;
      }
      if (statusFilter === 'active' && !item.isActive) return false;
      if (statusFilter === 'inactive' && item.isActive) return false;
      if (q) {
        const hay = `${item.categoryName} ${item.serviceName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog, selectedCategoryFilter, statusFilter, searchTerm]);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, TransferServiceItem[]>();
    filteredItems.forEach(item => {
      const list = groups.get(item.categoryName) || [];
      list.push(item);
      groups.set(item.categoryName, list);
    });
    return Array.from(groups.entries());
  }, [filteredItems]);

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const resolvedCategory =
      categorySelect === CREATE_NEW_CATEGORY_VALUE ? customCategoryName.trim() : categorySelect.trim();
    const resolvedService = newServiceName.trim();

    if (!resolvedCategory) {
      setError('Please enter a Category Name.');
      return;
    }
    if (!resolvedService) {
      setError('Please enter a Service Name.');
      return;
    }

    setSaving(true);
    try {
      const created = await addTransferServiceItem({
        categoryName: resolvedCategory,
        serviceName: resolvedService
      });
      await onRefresh();
      setNewServiceName('');
      if (categorySelect === CREATE_NEW_CATEGORY_VALUE) {
        setCategorySelect(created.categoryName);
        setCustomCategoryName('');
      }
      setSuccess(`Added "${created.serviceName}" under "${created.categoryName}".`);
    } catch (err: any) {
      setError(err?.message || 'Failed to add service item.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    setError(null);
    setSuccess(null);
    if (!editCategory.trim() || !editService.trim()) {
      setError('Category Name and Service Name are required.');
      return;
    }
    setSaving(true);
    try {
      await updateTransferServiceItem(id, {
        categoryName: editCategory.trim(),
        serviceName: editService.trim()
      });
      await onRefresh();
      setEditingId(null);
      setSuccess('Service updated successfully.');
    } catch (err: any) {
      setError(err?.message || 'Failed to update service.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: TransferServiceItem) => {
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await updateTransferServiceItem(item.id, { isActive: !item.isActive });
      await onRefresh();
      setSuccess(
        `"${item.serviceName}" marked as ${!item.isActive ? 'Active' : 'Inactive'}.`
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to update status.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-3.5">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 min-w-0">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
            Categories
          </p>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1.5 tabular-nums">
            {stats.totalCategories}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 min-w-0">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-amber-500 truncate">
            Total Services
          </p>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1.5 tabular-nums">
            {stats.totalServices}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 min-w-0">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-emerald-500 truncate">
            Active Services
          </p>
          <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1.5 tabular-nums">
            {stats.activeCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 min-w-0">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-indigo-500 truncate">
            Custom Added
          </p>
          <p className="text-xl sm:text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1.5 tabular-nums">
            {stats.customCount}
          </p>
        </div>
      </div>

      {/* Add Category / Service Card */}
      <form
        onSubmit={handleAddService}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-amber-500" />
              <span>Add Custom Service or Category</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Expand the catalog for Transfer Order work requirements without losing default studio services.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
          <div className="md:col-span-4">
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Work Category *
            </label>
            <select
              value={categorySelect}
              onChange={e => setCategorySelect(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              {categories.map(cat => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value={CREATE_NEW_CATEGORY_VALUE}>+ Create New Category</option>
            </select>
          </div>

          {categorySelect === CREATE_NEW_CATEGORY_VALUE && (
            <div className="md:col-span-3">
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                New Category Name *
              </label>
              <input
                type="text"
                placeholder="e.g. Live Broadcast"
                value={customCategoryName}
                onChange={e => setCustomCategoryName(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-amber-300 dark:border-indigo-700 bg-amber-50/40 dark:bg-indigo-950/30 text-slate-900 dark:text-white font-bold"
              />
            </div>
          )}

          <div className={categorySelect === CREATE_NEW_CATEGORY_VALUE ? 'md:col-span-3' : 'md:col-span-6'}>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              Service Name *
            </label>
            <input
              type="text"
              placeholder="e.g. Crane Jib Coverage / Acrylic Photo Print"
              value={newServiceName}
              onChange={e => setNewServiceName(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              <span>{saving ? 'Adding...' : 'Add Service'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between text-xs">
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full md:w-auto">
          <select
            value={selectedCategoryFilter}
            onChange={e => setSelectedCategoryFilter(e.target.value)}
            className="w-full sm:w-auto min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-bold min-h-[40px]"
          >
            <option value="All">All Categories ({categories.length})</option>
            {categories.map(cat => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-3 sm:inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-1">
            {(['all', 'active', 'inactive'] as const).map(st => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg font-bold capitalize cursor-pointer min-h-[32px] ${
                  statusFilter === st
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search category or service..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Grouped Service Lists */}
      {groupedItems.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-8 text-center text-xs text-slate-400">
          No services match your search filters.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedItems.map(([categoryName, items]) => (
            <div
              key={categoryName}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
                  {categoryName}
                </h4>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                  {items.filter(i => i.isActive).length} active / {items.length} total
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {items.map(item => {
                  const isRowEditing = editingId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
                        !item.isActive ? 'opacity-60 bg-slate-50/50 dark:bg-slate-950/30' : ''
                      }`}
                    >
                      {isRowEditing ? (
                        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                          <input
                            type="text"
                            value={editCategory}
                            onChange={e => setEditCategory(e.target.value)}
                            className="w-full sm:w-auto min-w-0 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                            placeholder="Category"
                          />
                          <input
                            type="text"
                            value={editService}
                            onChange={e => setEditService(e.target.value)}
                            className="w-full sm:w-auto sm:flex-1 sm:min-w-[200px] min-w-0 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                            placeholder="Service Name"
                          />
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleSaveEdit(item.id)}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer min-h-[34px]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer min-h-[34px]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {item.serviceName}
                            </span>
                            {!item.isDefault && (
                              <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                                Custom
                              </span>
                            )}
                            {!item.isActive && (
                              <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                                Inactive
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(item.id);
                                setEditCategory(item.categoryName);
                                setEditService(item.serviceName);
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                              title="Edit service"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleToggleActive(item)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                item.isActive
                                  ? 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30'
                                  : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                              }`}
                              title={item.isActive ? 'Deactivate service' : 'Activate service'}
                            >
                              <Power className="h-3 w-3" />
                              <span>{item.isActive ? 'Deactivate' : 'Activate'}</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
