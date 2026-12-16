import React, { useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Search,
  Edit2,
  Trash2,
  Phone,
  MapPin,
  User,
  X,
  ArrowRight,
  AlertCircle,
  ShoppingBag,
  ArrowLeft
} from 'lucide-react';
import { ExternalStudio, TransferOrder } from '../types';
import { addExternalStudio, updateExternalStudio, deleteExternalStudio } from '../dbService';

interface StudioDirectoryProps {
  studios: ExternalStudio[];
  transferOrders: TransferOrder[];
  onRefresh: () => void;
  onOpenOrder: (order: TransferOrder) => void;
  onNewOrderForStudio: (studioId: string) => void;
}

export default function StudioDirectory({
  studios,
  transferOrders,
  onRefresh,
  onOpenOrder,
  onNewOrderForStudio
}: StudioDirectoryProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingStudio, setEditingStudio] = useState<ExternalStudio | null>(null);
  const [selectedStudioId, setSelectedStudioId] = useState<string | null>(null);

  const [studioName, setStudioName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const studioStats = useMemo(() => {
    const map = new Map<
      string,
      { totalOrders: number; totalBusiness: number; outstanding: number; orders: TransferOrder[] }
    >();
    studios.forEach(s => {
      map.set(s.id, { totalOrders: 0, totalBusiness: 0, outstanding: 0, orders: [] });
    });

    transferOrders.forEach(ord => {
      const current = map.get(ord.studioId) || {
        totalOrders: 0,
        totalBusiness: 0,
        outstanding: 0,
        orders: []
      };
      current.orders.push(ord);
      if (ord.status !== 'Cancelled') {
        current.totalOrders += 1;
        current.totalBusiness += Number(ord.totalAmount) || 0;
        current.outstanding += Number(ord.remainingAmount) || 0;
      }
      map.set(ord.studioId, current);
    });

    return map;
  }, [studios, transferOrders]);

  const resetForm = () => {
    setEditingStudio(null);
    setStudioName('');
    setContactPerson('');
    setMobile('');
    setAddress('');
    setNotes('');
    setError(null);
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (studio: ExternalStudio) => {
    setEditingStudio(studio);
    setStudioName(studio.studioName);
    setContactPerson(studio.contactPerson || '');
    setMobile(studio.mobile || '');
    setAddress(studio.address || '');
    setNotes(studio.notes || '');
    setError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!studioName.trim()) {
      setError('Studio Name is required.');
      return;
    }

    setLoading(true);
    try {
      if (editingStudio) {
        await updateExternalStudio(editingStudio.id, {
          studioName,
          contactPerson,
          mobile,
          address,
          notes
        });
        setSuccess(`Updated studio "${studioName.trim()}".`);
      } else {
        await addExternalStudio({
          studioName,
          contactPerson,
          mobile,
          address,
          notes
        });
        setSuccess(`Added "${studioName.trim()}" to Studio Directory.`);
      }
      setShowForm(false);
      resetForm();
      onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to save studio details.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (studio: ExternalStudio) => {
    const stats = studioStats.get(studio.id);
    if (stats && stats.orders.length > 0) {
      setError(
        `Cannot delete "${studio.studioName}" because it has ${stats.orders.length} linked transfer order(s). Edit it instead.`
      );
      return;
    }
    if (window.confirm(`Remove "${studio.studioName}" from Studio Directory?`)) {
      try {
        await deleteExternalStudio(studio.id);
        setSuccess(`Studio "${studio.studioName}" removed.`);
        if (selectedStudioId === studio.id) setSelectedStudioId(null);
        onRefresh();
      } catch (err: any) {
        setError(err?.message || 'Failed to delete studio.');
      }
    }
  };

  const filteredStudios = studios.filter(s => {
    const q = searchTerm.toLowerCase();
    return (
      s.studioName.toLowerCase().includes(q) ||
      (s.contactPerson || '').toLowerCase().includes(q) ||
      (s.mobile || '').toLowerCase().includes(q) ||
      (s.address || '').toLowerCase().includes(q) ||
      (s.studioCode || '').toLowerCase().includes(q)
    );
  });

  const activeStudio = selectedStudioId ? studios.find(s => s.id === selectedStudioId) || null : null;
  const activeStudioStats = activeStudio ? studioStats.get(activeStudio.id) : null;

  if (activeStudio && activeStudioStats) {
    return (
      <div className="space-y-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedStudioId(null)}
              className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-600 dark:text-slate-300 cursor-pointer min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <span className="text-[10px] font-mono font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                {activeStudio.studioCode}
              </span>
              <h3 className="text-base font-black text-slate-800 dark:text-white truncate">
                {activeStudio.studioName}
              </h3>
              <p className="text-xs text-slate-400">
                {[activeStudio.contactPerson, activeStudio.mobile, activeStudio.address]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNewOrderForStudio(activeStudio.id)}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl cursor-pointer min-h-[42px] shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>New Transfer Order for Studio</span>
          </button>
        </div>

        {/* Studio Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Active Orders</span>
            <p className="text-2xl font-black text-slate-800 dark:text-white mt-1 tabular-nums">
              {activeStudioStats.totalOrders}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Business</span>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums truncate">
              ₹{activeStudioStats.totalBusiness.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Outstanding Amount</span>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums truncate">
              ₹{activeStudioStats.outstanding.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {/* Orders for this Studio */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-amber-500 shrink-0" />
              <span>Transfer Orders from {activeStudio.studioName} ({activeStudioStats.orders.length})</span>
            </h4>
          </div>

          {activeStudioStats.orders.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-400">
              No transfer orders received from this studio yet.
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
                {activeStudioStats.orders.map(ord => (
                  <div
                    key={ord.id}
                    onClick={() => onOpenOrder(ord)}
                    className="p-4 space-y-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 cursor-pointer text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {ord.transferOrderId}
                        </span>
                        <p className="font-bold text-slate-800 dark:text-white mt-0.5">
                          {ord.workTitle}
                        </p>
                        <p className="text-[11px] text-slate-400">{ord.workCategory}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                        {ord.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Order: {ord.orderDate}</span>
                      <span>Due: {ord.deliveryDate || '—'}</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl p-2">
                      <div>
                        <span className="block text-[9px] font-bold uppercase text-slate-400">Total</span>
                        <span className="font-bold text-slate-800 dark:text-white tabular-nums">
                          ₹{ord.totalAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9px] font-bold uppercase text-slate-400">Paid</span>
                        <span className="font-bold text-emerald-600 tabular-nums">
                          ₹{ord.paidAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9px] font-bold uppercase text-slate-400">Balance</span>
                        <span className="font-bold text-amber-600 tabular-nums">
                          ₹{ord.remainingAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-medium">
                  <thead>
                    <tr className="bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase">
                      <th className="py-3 px-4">Order ID</th>
                      <th className="py-3 px-4">Work Category &amp; Title</th>
                      <th className="py-3 px-4">Order / Delivery</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Paid</th>
                      <th className="py-3 px-4 text-right">Remaining</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-slate-600 dark:text-slate-300">
                    {activeStudioStats.orders.map(ord => (
                      <tr
                        key={ord.id}
                        onClick={() => onOpenOrder(ord)}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {ord.transferOrderId}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-800 dark:text-white">{ord.workTitle}</p>
                          <span className="text-[10px] text-slate-400">{ord.workCategory}</span>
                        </td>
                        <td className="py-3 px-4 tabular-nums">
                          <p>{ord.orderDate}</p>
                          <span className="text-[10px] text-slate-400">Due: {ord.deliveryDate}</span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-800 dark:text-white tabular-nums">
                          ₹{ord.totalAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right text-emerald-600 font-bold tabular-nums">
                          ₹{ord.paidAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right text-amber-600 font-bold tabular-nums">
                          ₹{ord.remainingAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 dark:bg-slate-800">
                            {ord.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-bold">
                            Open <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search studios by name, contact, mobile or city..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs dark:text-white min-h-[42px]"
          />
        </div>

        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openCreate())}
          className="flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl cursor-pointer shrink-0 min-h-[42px]"
        >
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span>{showForm ? 'Cancel Form' : 'Add External Studio'}</span>
        </button>
      </div>

      {success && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 text-emerald-700 dark:text-emerald-400 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess(null)} className="font-bold px-2">×</button>
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 text-red-600 dark:text-red-400 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} className="font-bold px-2">×</button>
        </div>
      )}

      {/* Add / Edit Studio Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-4 text-xs font-semibold"
        >
          <h4 className="font-black text-sm uppercase tracking-wider text-slate-800 dark:text-white">
            {editingStudio ? `Edit Studio: ${editingStudio.studioName}` : 'Add New External Studio'}
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                Studio Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Anand Photo Studio"
                value={studioName}
                onChange={(e) => setStudioName(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                Contact Person
              </label>
              <input
                type="text"
                placeholder="Owner / Manager Name"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                Mobile Number
              </label>
              <input
                type="tel"
                placeholder="10-digit mobile number"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                Address
              </label>
              <input
                type="text"
                placeholder="Market, Town / City"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                Notes
              </label>
              <input
                type="text"
                placeholder="Rates, preferences, or remarks..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-300 font-bold cursor-pointer min-h-[42px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer disabled:opacity-50 min-h-[42px]"
            >
              {loading ? 'Saving...' : editingStudio ? 'Save Studio' : 'Add Studio'}
            </button>
          </div>
        </form>
      )}

      {/* Studio Cards */}
      {filteredStudios.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-10 sm:p-12 text-center text-slate-400">
          <Building2 className="h-10 w-10 mx-auto opacity-30 mb-2" />
          <p className="font-extrabold uppercase text-xs">No External Studios Found</p>
          <p className="text-xs mt-1">
            Add partner studios or printing businesses here to reuse their details across transfer orders.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredStudios.map(studio => {
            const stats = studioStats.get(studio.id) || {
              totalOrders: 0,
              totalBusiness: 0,
              outstanding: 0,
              orders: []
            };

            return (
              <div
                key={studio.id}
                onClick={() => setSelectedStudioId(studio.id)}
                className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 hover:border-amber-400 dark:hover:border-indigo-500 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 transition-all cursor-pointer min-w-0"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                      {studio.studioCode}
                    </span>
                    <h4 className="text-base font-black text-slate-800 dark:text-white leading-tight truncate">
                      {studio.studioName}
                    </h4>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openEdit(studio)}
                      className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
                      title="Edit Studio"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(studio)}
                      className="p-2 bg-red-50 hover:bg-red-100 dark:bg-red-950/20 text-red-500 rounded-lg cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
                      title="Delete Studio"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                  {studio.contactPerson && (
                    <p className="flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                        {studio.contactPerson}
                      </span>
                    </p>
                  )}
                  {studio.mobile && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>{studio.mobile}</span>
                    </p>
                  )}
                  {studio.address && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{studio.address}</span>
                    </p>
                  )}
                  {studio.notes && (
                    <p className="text-[11px] italic text-slate-400 pt-1">{studio.notes}</p>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
                  <div className="bg-slate-50 dark:bg-slate-850 rounded-xl p-2 min-w-0">
                    <span className="text-[9px] font-bold text-slate-400 uppercase block truncate">Orders</span>
                    <p className="text-xs sm:text-sm font-black text-slate-800 dark:text-white tabular-nums">{stats.totalOrders}</p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-850 rounded-xl p-2 min-w-0">
                    <span className="text-[9px] font-bold text-slate-400 uppercase block truncate">Business</span>
                    <p className="text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums truncate">
                      ₹{stats.totalBusiness.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-850 rounded-xl p-2 min-w-0">
                    <span className="text-[9px] font-bold text-slate-400 uppercase block truncate">Outstanding</span>
                    <p className="text-xs sm:text-sm font-black text-amber-600 dark:text-amber-400 tabular-nums truncate">
                      ₹{stats.outstanding.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
