import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Archive,
  Camera,
  CheckCircle2,
  ClipboardList,
  Eye,
  Heart,
  MessageCircle,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  RefreshCcw,
  Sparkles,
  Sprout,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatINR, formatOrderDateTime, formatRelativeDate, localizePlace, localizeProductTitle, localizeText, localizeUnit, statusLabel } from '../i18n';
import { compressImageFile } from '../lib/image';
import type { MarketPrice, Order, Product, Requirement } from '../types';
import { ProductCard } from '../components/ProductCard';
import { Sparkline } from '../components/Sparkline';
import { StatusPill } from '../components/Badges';
import { IndiaAddressPicker, type AddressValue } from '../components/IndiaAddressPicker';

interface EditFormState {
  title: string;
  title_hi: string;
  title_mr: string;
  category_id: string;
  variety: string;
  description: string;
  listing_type: 'harvest_ready' | 'future_harvest';
  unit: string;
  expected_price: string;
  available_qty: string;
  estimated_qty: string;
  min_order_qty: string;
  quality_grade: string;
  packaging: string;
  freshness_note: string;
  harvest_status: string;
  expected_harvest_date: string;
  expires_at: string;
  status: Product['status'];
  negotiable: boolean;
  organic_claim: boolean;
  address: AddressValue;
  images: string[];
}

function toDateInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function DashboardPage() {
  const { user, meta, lang, notify, t } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [listingTab, setListingTab] = useState('active');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Product | null>(null);
  const [editForm, setEditForm] = useState<EditFormState | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const load = async () => {
    if (!user) return;
    if (user.role === 'admin') {
      navigate('/admin', { replace: true });
      return;
    }
    setLoading(true);
    try {
      const res = await api('/api/dashboard');
      setData(res);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener('ks:realtime', handler);
    return () => window.removeEventListener('ks:realtime', handler);
  }, [user?.id]);

  const mutateListing = async (id: number, body: Record<string, any>, msg: string) => {
    try {
      await api(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
      notify(msg, 'success');
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const openEditModal = (item: Product) => {
    const existingImgs = item.images?.map((im) => im.url).filter(Boolean) || [];
    setEditing(item);
    setEditForm({
      title: item.title || '',
      title_hi: item.title_hi || '',
      title_mr: item.title_mr || '',
      category_id: String(item.category_id || ''),
      variety: item.variety || '',
      description: item.description || '',
      listing_type: item.listing_type === 'future_harvest' ? 'future_harvest' : 'harvest_ready',
      unit: item.unit || 'quintal',
      expected_price: String(item.expected_price ?? ''),
      available_qty: String(item.available_qty ?? ''),
      estimated_qty: item.estimated_qty != null ? String(item.estimated_qty) : '',
      min_order_qty: String(item.min_order_qty ?? 1),
      quality_grade: item.quality_grade || '',
      packaging: item.packaging || '',
      freshness_note: item.freshness_note || '',
      harvest_status: item.harvest_status || '',
      expected_harvest_date: toDateInput(item.expected_harvest_date),
      expires_at: toDateInput(item.expires_at),
      status: item.status,
      negotiable: Boolean(item.negotiable),
      organic_claim: Boolean(item.organic_claim),
      address: {
        state: item.state || 'Maharashtra',
        district: item.district || '',
        taluka: item.taluka || '',
        pincode: item.pincode || '',
        village: item.village || '',
      },
      images: existingImgs.length > 0 ? existingImgs : (item.primary_image ? [item.primary_image] : []),
    });
  };

  const closeEditModal = () => {
    if (savingEdit) return;
    setEditing(null);
    setEditForm(null);
  };

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeEditModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, savingEdit]);

  const handleEditPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editForm) return;
    setUploadingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 1080, 0.72);
      const res = await api<{ url: string; size_bytes: number }>('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ dataUrl: compressed }),
      });
      setEditForm((prev) => prev ? { ...prev, images: [...prev.images.slice(0, 5), res.url] } : prev);
      notify(`Compressed & uploaded (${Math.round(res.size_bytes / 1024)} KB)`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const saveEditListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editForm) return;
    if (!editForm.title.trim()) {
      notify('Product title is required.', 'error');
      return;
    }
    const price = Number(editForm.expected_price);
    const avail = Number(editForm.available_qty);
    if (!Number.isFinite(price) || price <= 0) {
      notify('Expected price must be greater than zero.', 'error');
      return;
    }
    if (!Number.isFinite(avail) || avail < 0) {
      notify('Available quantity cannot be negative.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      await api(`/api/products/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editForm.title.trim(),
          title_hi: editForm.title_hi.trim(),
          title_mr: editForm.title_mr.trim(),
          category_id: Number(editForm.category_id),
          variety: editForm.variety.trim(),
          description: editForm.description,
          listing_type: editForm.listing_type,
          unit: editForm.unit,
          expected_price: price,
          available_qty: avail,
          estimated_qty: editForm.estimated_qty === '' ? null : Number(editForm.estimated_qty),
          min_order_qty: Number(editForm.min_order_qty || 1),
          quality_grade: editForm.quality_grade.trim(),
          packaging: editForm.packaging.trim(),
          freshness_note: editForm.freshness_note.trim(),
          harvest_status: editForm.harvest_status.trim(),
          expected_harvest_date: editForm.expected_harvest_date || null,
          expires_at: editForm.expires_at || undefined,
          status: editForm.status,
          negotiable: editForm.negotiable,
          organic_claim: editForm.organic_claim,
          state: editForm.address.state,
          district: editForm.address.district,
          taluka: editForm.address.taluka,
          pincode: editForm.address.pincode,
          village: editForm.address.village,
          images: editForm.images.length > 0 ? editForm.images : undefined,
        }),
      });
      notify(t('listingUpdatedMsg'), 'success');
      setEditing(null);
      setEditForm(null);
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const respondToRequirement = async (req: Requirement) => {
    if (!user || user.role !== 'farmer') return;
    try {
      const res = await api<{ conversation_id: number }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          farmer_id: user.id,
          buyer_id: req.buyer_id,
          initial_message: `Namaskar! I saw your requirement "${req.title}" (${req.quantity} ${req.unit}). I can supply fresh graded stock.`,
        }),
      });
      navigate(`/messages?conv=${res.conversation_id}`);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const renderRequirementsPanel = (reqs: Requirement[], isBuyer: boolean) => (
    <section className="card-surface p-4 sm:p-6 space-y-3 overflow-hidden min-w-0 border-amber-200 bg-gradient-to-br from-amber-50/50 via-white to-white">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-extrabold text-lg text-[#17201A] flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-amber-600" />
            {t('openBuyerDemands')} ({reqs.length})
          </h2>
          <p className="text-xs text-stone-500">{t('buyerReqsLiveSub')}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isBuyer && (
            <Link to="/requirements?new=1" className="px-3 py-1.5 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-xs font-bold inline-flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> {t('postRequirement')}
            </Link>
          )}
          <Link to="/requirements" className="px-3 py-1.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs font-bold text-[#14532D]">
            {t('viewAllReqsBtn')} →
          </Link>
        </div>
      </div>
      {reqs.length === 0 ? (
        <p className="text-sm text-stone-500 py-3">{t('noReqsYet')}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 max-h-[26rem] overflow-y-auto pr-0.5 min-w-0">
          {reqs.map((req, idx) => {
            const isMine = user?.id === req.buyer_id;
            const isFresh = idx === 0 || (Date.now() - new Date(req.created_at).getTime() < 24 * 60 * 60 * 1000);
            return (
              <div
                key={req.id}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 min-w-0 w-full overflow-hidden ${
                  idx === 0 ? 'bg-amber-50/90 border-amber-400 ring-1 ring-amber-300/60' : 'bg-white border-stone-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <div className="flex items-center gap-1 flex-wrap">
                      {isFresh && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-amber-500 text-white">
                          <Sparkles className="w-2.5 h-2.5" /> {t('latestTag')}
                        </span>
                      )}
                      {isMine && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
                          {t('yourPostTag')}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-stone-400 font-medium">{formatRelativeDate(req.created_at)}</span>
                  </div>
                  <div className="font-bold text-sm text-stone-900 leading-snug">{req.title}</div>
                  {req.description && <p className="text-[11px] text-stone-600 line-clamp-2">{req.description}</p>}
                  <div className="text-[11px] font-semibold text-[#14532D]">
                    {req.quantity} {localizeUnit(lang, req.unit)}
                    {req.district ? ` · ${localizePlace(lang, req.district)}` : ''}
                    {req.target_price ? ` · Target ${formatINR(req.target_price)}/${localizeUnit(lang, req.unit)}` : ''}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
                  <span className="text-[11px] font-semibold text-stone-700 truncate">{req.business_name || req.buyer_name}</span>
                  {!isBuyer && !isMine && (
                    <button
                      type="button"
                      onClick={() => respondToRequirement(req)}
                      className="px-2.5 py-1 rounded-lg bg-[#14532D] hover:bg-[#166534] text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <MessageCircle className="w-3 h-3" /> {t('pitchSupplyBtn')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  if (!user) {
    return (
      <div className="card-surface p-10 text-center max-w-md mx-auto">
        <h2 className="font-extrabold text-xl">Sign in to open your dashboard</h2>
        <Link to="/auth" className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold">
          {t('signIn')}
        </Link>
      </div>
    );
  }

  if (loading || !data) {
    return <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">{[1, 2, 3, 4].map((i) => <div key={i} className="h-28 card-surface animate-pulse bg-stone-100" />)}</div>;
  }

  if (data.role === 'farmer') {
    const allListings: Product[] = data.listings || [];
    const filteredListings = allListings.filter((l) => l.status === listingTab);
    const kpis = [
      { label: t('kpiActiveListings'), value: data.counts.active_listings, icon: Sprout, cls: 'text-emerald-800 bg-emerald-50' },
      { label: t('kpiTotalViews'), value: data.counts.views, icon: Eye, cls: 'text-sky-800 bg-sky-50' },
      { label: t('kpiEnquiries'), value: data.counts.enquiries, icon: MessageSquare, cls: 'text-amber-800 bg-amber-50' },
      { label: t('kpiOpenOrders'), value: data.counts.open_orders, icon: Package, cls: 'text-indigo-800 bg-indigo-50' },
      { label: t('kpiExpiredLots'), value: data.counts.expired, icon: AlertCircle, cls: 'text-orange-800 bg-orange-50' },
      { label: t('kpiPrivateCrops'), value: data.counts.crops, icon: ClipboardList, cls: 'text-teal-800 bg-teal-50' },
    ];

    return (
      <div className="space-y-6 w-full min-w-0">
        {/* Welcome Banner */}
        <div className="card-surface p-4 sm:p-6 overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-white to-emerald-50/60">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">{t('farmerDashboard')}</span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A] mt-0.5">{user.full_name}</h1>
            <p className="text-xs sm:text-sm text-stone-600 mt-0.5">{user.village}, {user.taluka}, {user.district} · {data.counts.farms}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/farm" className="px-4 py-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs sm:text-sm font-bold text-stone-800">
              {t('myFarmsAndCrops')}
            </Link>
            <Link to="/add" className="px-4 py-2.5 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> {t('addListing')}
            </Link>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="card-surface p-4">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center mb-2 ${k.cls}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="text-2xl font-extrabold text-[#17201A]">{k.value}</div>
                <div className="text-[11px] font-medium text-stone-500">{k.label}</div>
              </div>
            );
          })}
        </div>

        {/* Live Buyer Requirements (Top Position — Newest First + All Open) */}
        {renderRequirementsPanel((data.open_requirements || []) as Requirement[], false)}

        {/* My Listings & Automatic Expiry Management */}
        <section className="card-surface p-4 sm:p-6 space-y-4 overflow-hidden min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <h2 className="font-extrabold text-lg text-[#17201A]">{t('myListingsHeading')}</h2>
              <p className="text-xs text-stone-500">{t('myListingsSub')}</p>
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-0.5">
              {['active', 'draft', 'expired', 'sold', 'archived'].map((tab) => {
                const cnt = allListings.filter((l) => l.status === tab).length;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setListingTab(tab)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize border shrink-0 cursor-pointer ${
                      listingTab === tab ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    {statusLabel(lang, tab)} ({cnt})
                  </button>
                );
              })}
            </div>
          </div>

          {filteredListings.length === 0 ? (
            <div className="text-center py-8 text-sm text-stone-500">
              {t('noListingsHere')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 min-w-0">
              {filteredListings.map((item) => (
                <div key={item.id} className="rounded-xl border border-stone-200 bg-[#FAF9F5] p-3 sm:p-3.5 min-w-0 w-full overflow-hidden space-y-2.5">
                  <div className="flex items-start gap-3 min-w-0">
                    <img src={item.primary_image} alt={item.title} className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <Link to={`/products/${item.id}`} className="font-bold text-sm text-stone-900 line-clamp-2 break-words hover:underline min-w-0">
                          {localizeProductTitle(lang, item)}
                        </Link>
                        <div className="shrink-0">
                          <StatusPill status={item.status} />
                        </div>
                      </div>
                      <div className="text-xs font-bold text-[#14532D] mt-0.5 break-words">
                        {formatINR(item.expected_price)} / {localizeUnit(lang, item.unit)} · {item.unreserved_qty} {t('availLabel')}
                      </div>
                      <div className="text-[11px] text-stone-500 mt-0.5 break-words">
                        {item.views_count} {t('viewsLbl')} · {t('expiresLbl')} {new Date(item.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-stone-200/70">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 hover:bg-emerald-50 text-[11px] font-bold cursor-pointer transition"
                    >
                      <Pencil className="w-3 h-3" /> {t('editBtn')}
                    </button>
                    {(item.status === 'expired' || item.status === 'draft') && (
                      <button
                        type="button"
                        onClick={() => mutateListing(item.id, { status: 'active', extend_days: 14 }, 'Extended +14 days & published!')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#14532D] text-white text-[11px] font-bold cursor-pointer"
                      >
                        <RefreshCcw className="w-3 h-3" /> {t('extendPublishBtn')}
                      </button>
                    )}
                    {item.status === 'active' && (
                      <>
                        <button
                          type="button"
                          onClick={() => mutateListing(item.id, { status: 'sold' }, 'Marked as sold.')}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-stone-700 text-[11px] font-bold hover:bg-stone-100 cursor-pointer"
                        >
                          {t('markSoldBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => mutateListing(item.id, { extend_days: 7 }, 'Extended availability +7 days!')}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-bold cursor-pointer"
                        >
                          {t('stillAvailableBtn')}
                        </button>
                      </>
                    )}
                    {item.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={() => mutateListing(item.id, { status: 'archived' }, 'Moved to archive.')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-stone-500 text-[11px] font-semibold cursor-pointer"
                      >
                        <Archive className="w-3 h-3" /> {t('archiveBtn')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bottom Split: Orders + Market Prices */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
          <div className="card-surface p-4 sm:p-5 space-y-3 overflow-hidden min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-extrabold text-base truncate">{t('recentOrders')}</h2>
              <Link to="/orders" className="text-xs font-bold text-[#14532D] hover:underline shrink-0">{t('manageAll')}</Link>
            </div>
            {(data.recent_orders as Order[]).length === 0 ? (
              <p className="text-sm text-stone-500">{t('noOrdersYet')}</p>
            ) : (
              (data.recent_orders as Order[]).map((o) => (
                <Link key={o.id} to="/orders" className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#FAF9F5] border border-stone-200 hover:border-emerald-300 transition min-w-0 overflow-hidden">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm truncate">{localizeText(lang, o.snapshot_title)}</div>
                    <div className="text-[11px] text-stone-500 truncate">{o.order_code} · {o.quantity} {localizeUnit(lang, o.snapshot_unit)} · {formatINR(o.total_amount)} · {formatOrderDateTime(o.created_at, false)}</div>
                  </div>
                  <div className="shrink-0">
                    <StatusPill status={o.status} />
                  </div>
                </Link>
              ))
            )}
          </div>

          <div className="card-surface p-4 sm:p-5 space-y-3 overflow-hidden min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-extrabold text-base flex items-center gap-1.5 min-w-0 truncate"><TrendingUp className="w-4 h-4 text-emerald-700 shrink-0" /> {t('mandiRefs')}</h2>
              <Link to="/market-prices" className="text-xs font-bold text-[#14532D] hover:underline shrink-0">{t('fullChartBtn')}</Link>
            </div>
            {(data.market_snapshot as MarketPrice[]).map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b last:border-0 border-stone-100 min-w-0">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-stone-900 truncate">{localizeText(lang, m.crop_name)}</div>
                  <div className="text-[11px] text-stone-500 truncate">{m.market_name}</div>
                </div>
                <div className="hidden sm:block shrink-0"><Sparkline data={m.trend} width={68} height={24} /></div>
                <div className="font-extrabold text-[#14532D] text-right shrink-0">{formatINR(m.modal_price)}<div className="text-[10px] font-medium text-stone-400">/{m.unit}</div></div>
              </div>
            ))}
          </div>
        </div>

        {/* Edit Listing Modal */}
        {editing && editForm && (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
            onClick={(e) => { if (e.target === e.currentTarget) closeEditModal(); }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-listing-title"
          >
            <form
              onSubmit={saveEditListing}
              className="animate-modal-in w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl bg-white shadow-2xl border border-stone-200 overflow-hidden"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-stone-200 bg-[#FAF9F5] shrink-0">
                <div>
                  <h2 id="edit-listing-title" className="font-extrabold text-lg text-[#17201A] flex items-center gap-2">
                    <Pencil className="w-4 h-4 text-[#14532D]" /> {t('editListingTitle')}
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">{t('editListingSub')}</p>
                </div>
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="w-8 h-8 rounded-lg hover:bg-stone-200/70 flex items-center justify-center text-stone-600 cursor-pointer shrink-0"
                  aria-label={t('cancelBtn')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="p-5 overflow-y-auto space-y-5 flex-1">
                {/* Listing Type Toggle */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {([
                    { id: 'harvest_ready', title: t('harvestReadyNow'), desc: t('harvestReadyDesc') },
                    { id: 'future_harvest', title: t('futureExpectedHarvest'), desc: t('futureExpectedDesc') },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEditForm((prev) => prev ? { ...prev, listing_type: opt.id } : prev)}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        editForm.listing_type === opt.id ? 'border-[#14532D] bg-emerald-50 ring-1 ring-[#14532D]' : 'border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <div className="font-bold text-xs sm:text-sm text-stone-900 flex items-center justify-between gap-2">
                        {opt.title}
                        {editForm.listing_type === opt.id && <CheckCircle2 className="w-4 h-4 text-[#14532D] shrink-0" />}
                      </div>
                      <div className="text-[11px] text-stone-500 mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>

                {/* Basic Info */}
                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('productTitleLabel')} *</label>
                    <input
                      required
                      value={editForm.title}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, title: e.target.value } : prev)}
                      placeholder={t('productTitlePlaceholder')}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('titleHiLabel')}</label>
                    <input
                      value={editForm.title_hi}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, title_hi: e.target.value } : prev)}
                      placeholder={t('titleHiPlaceholder')}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('titleMrLabel')}</label>
                    <input
                      value={editForm.title_mr}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, title_mr: e.target.value } : prev)}
                      placeholder={t('titleMrPlaceholder')}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                  <p className="sm:col-span-2 -mt-2 text-[11px] text-stone-500">{t('optionalTitlesHint')}</p>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('categoryLabel')} *</label>
                    <select
                      value={editForm.category_id}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, category_id: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white outline-none focus:border-[#14532D]"
                    >
                      {(meta?.categories || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'hi' ? c.name_hi : lang === 'mr' ? c.name_mr : c.name_en} ({t('autoExp')} {c.default_expiry_days}d)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('varietyLabel')}</label>
                    <input
                      value={editForm.variety}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, variety: e.target.value } : prev)}
                      placeholder={t('varietyPlaceholder')}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                </div>

                {/* Price, Unit & Stock */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-stone-100">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('pricePerUnitLabel')} *</label>
                    <input
                      required
                      type="number"
                      step="any"
                      min="0.01"
                      value={editForm.expected_price}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, expected_price: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('unitLabel')} *</label>
                    <select
                      value={editForm.unit}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, unit: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white outline-none focus:border-[#14532D]"
                    >
                      {Object.keys(meta?.units || { kg: 1, quintal: 1, ton: 1, dozen: 1, piece: 1, crate: 1 }).map((k) => (
                        <option key={k} value={k}>{localizeUnit(lang, k)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('availableQtyLabel')} *</label>
                    <input
                      required
                      type="number"
                      step="any"
                      min={Number(editing.reserved_qty || 0)}
                      value={editForm.available_qty}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, available_qty: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                    {Number(editing.reserved_qty || 0) > 0 && (
                      <p className="text-[10px] text-amber-700 mt-0.5">{t('reservedQtyHint')}: {editing.reserved_qty}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('estimatedQtyLabel')}</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={editForm.estimated_qty}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, estimated_qty: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('minOrderQtyLabel')}</label>
                    <input
                      type="number"
                      step="any"
                      min="0.1"
                      value={editForm.min_order_qty}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, min_order_qty: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('qualityGradeLabel')}</label>
                    <input
                      value={editForm.quality_grade}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, quality_grade: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('packagingLabel')}</label>
                    <input
                      value={editForm.packaging}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, packaging: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                </div>

                {/* Dates, Harvest Status & Listing Status */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-stone-100">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('harvestStatusInputLabel')}</label>
                    <input
                      value={editForm.harvest_status}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, harvest_status: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('freshnessNoteLabel')}</label>
                    <input
                      value={editForm.freshness_note}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, freshness_note: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('listingStatusLabel')}</label>
                    <select
                      value={editForm.status}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, status: e.target.value as Product['status'] } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white outline-none focus:border-[#14532D]"
                    >
                      {(['active', 'draft', 'sold', 'expired', 'archived'] as const).map((st) => (
                        <option key={st} value={st}>{statusLabel(lang, st)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('expectedHarvestDateLabel')}</label>
                    <input
                      type="date"
                      value={editForm.expected_harvest_date}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, expected_harvest_date: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('expiryDateLabel')}</label>
                    <input
                      type="date"
                      value={editForm.expires_at}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, expires_at: e.target.value } : prev)}
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                    />
                  </div>
                </div>

                {/* Location Picker */}
                <div className="pt-3 border-t border-stone-100">
                  <IndiaAddressPicker
                    value={editForm.address}
                    onChange={(address) => setEditForm((prev) => prev ? { ...prev, address } : prev)}
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">{t('descriptionLabel')}</label>
                  <textarea
                    rows={3}
                    value={editForm.description}
                    onChange={(e) => setEditForm((prev) => prev ? { ...prev, description: e.target.value } : prev)}
                    placeholder={t('descriptionPlaceholder')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]"
                  />
                </div>

                {/* Flags */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-5 text-xs font-semibold text-stone-700">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editForm.negotiable}
                        onChange={(e) => setEditForm((prev) => prev ? { ...prev, negotiable: e.target.checked } : prev)}
                        className="accent-[#14532D] w-4 h-4"
                      />
                      {t('priceNegotiableLabel')}
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editForm.organic_claim}
                        onChange={(e) => setEditForm((prev) => prev ? { ...prev, organic_claim: e.target.checked } : prev)}
                        className="accent-[#14532D] w-4 h-4"
                      />
                      {t('organicClaimLabel')}
                    </label>
                  </div>
                  {editing.organic_verified && editForm.organic_claim !== Boolean(editing.organic_claim) && (
                    <p className="text-[11px] text-amber-700 font-medium">{t('organicResetHint')}</p>
                  )}
                </div>

                {/* Photos */}
                <div className="pt-3 border-t border-stone-100">
                  <label className="block text-xs font-bold text-stone-700 mb-2">{t('photosLabel')}</label>
                  <div className="flex flex-wrap gap-3">
                    {editForm.images.map((url, idx) => (
                      <div key={`${url}-${idx}`} className="relative w-20 h-20 rounded-xl overflow-hidden border border-stone-200">
                        <img src={url} alt="" className="w-full h-full object-cover" />
                        {editForm.images.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setEditForm((prev) => prev ? { ...prev, images: prev.images.filter((_, i) => i !== idx) } : prev)}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                            aria-label="Remove photo"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                    {editForm.images.length < 6 && (
                      <label className="w-24 h-20 rounded-xl border-2 border-dashed border-stone-300 hover:border-[#14532D] bg-[#FAF9F5] flex flex-col items-center justify-center gap-1 text-stone-500 hover:text-[#14532D] cursor-pointer text-[11px] font-semibold">
                        <Camera className="w-5 h-5" /> {uploadingPhoto ? '...' : t('uploadBtn')}
                        <input type="file" accept="image/*" disabled={uploadingPhoto} onChange={handleEditPhotoUpload} className="hidden" />
                      </label>
                    )}
                  </div>
                </div>
              </div>

              {/* Sticky Footer */}
              <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-stone-200 bg-[#FAF9F5] shrink-0">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={savingEdit}
                  className="px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  {t('cancelBtn')}
                </button>
                <button
                  type="submit"
                  disabled={savingEdit || uploadingPhoto || !editForm.title.trim()}
                  className="px-5 py-2.5 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? t('savingBtn') : t('saveChangesBtn')}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // Buyer Dashboard
  return (
    <div className="space-y-6 w-full min-w-0">
      <div className="card-surface p-4 sm:p-6 overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-white to-amber-50/60">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-700 capitalize">{t('buyerDashboard')} ({user.buyer_type || 'buyer'})</span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A] mt-0.5">{user.full_name}</h1>
          <p className="text-xs sm:text-sm text-stone-600 mt-0.5">{user.district}, {user.state}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/requirements" className="px-4 py-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs sm:text-sm font-bold text-stone-800">
            {t('postRequirement')}
          </Link>
          <Link to="/explore" className="px-4 py-2.5 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-xs sm:text-sm font-bold">
            {t('browseMarket')}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: t('kpiOpenOrders'), value: data.counts.active_orders, icon: Package, cls: 'bg-sky-50 text-sky-800' },
          { label: t('kpiCompletedOrders'), value: data.counts.completed_orders, icon: Sprout, cls: 'bg-emerald-50 text-emerald-800' },
          { label: t('kpiSavedWishlist'), value: data.counts.saved_items, icon: Heart, cls: 'bg-red-50 text-red-700' },
          { label: t('kpiOpenRfqs'), value: data.counts.my_requirements, icon: ClipboardList, cls: 'bg-amber-50 text-amber-800' },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="card-surface p-4">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center mb-2 ${k.cls}`}><Icon className="w-4 h-4" /></div>
              <div className="text-2xl font-extrabold">{k.value}</div>
              <div className="text-[11px] font-medium text-stone-500">{k.label}</div>
            </div>
          );
        })}
      </div>

      {/* Live Buyer Requirements (Top Position — Own + All Open, Newest First) */}
      {renderRequirementsPanel((data.open_requirements || []) as Requirement[], true)}

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-extrabold text-lg">{t('recommendedNearby')}</h2>
          <Link to="/explore" className="text-xs font-bold text-[#14532D] hover:underline">{t('seeAll')}</Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(data.recommended as Product[]).map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
        <div className="card-surface p-4 sm:p-5 space-y-3 overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-extrabold text-base truncate">{t('recentOrders')}</h2>
            <Link to="/orders" className="text-xs font-bold text-[#14532D] hover:underline shrink-0">{t('trackAll')}</Link>
          </div>
          {(data.recent_orders as Order[]).length === 0 ? (
            <p className="text-sm text-stone-500">No orders placed yet.</p>
          ) : (
            (data.recent_orders as Order[]).map((o) => (
              <Link key={o.id} to="/orders" className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#FAF9F5] border border-stone-200 hover:border-emerald-300 min-w-0 overflow-hidden">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm truncate">{o.snapshot_title}</div>
                  <div className="text-[11px] text-stone-500 truncate">{o.order_code} · {o.quantity} {o.snapshot_unit} · {formatINR(o.total_amount)} · {formatOrderDateTime(o.created_at, false)}</div>
                </div>
                <div className="shrink-0">
                  <StatusPill status={o.status} />
                </div>
              </Link>
            ))
          )}
        </div>

        <div className="card-surface p-4 sm:p-5 space-y-3 overflow-hidden min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-base">{t('savedWishlist')}</h2>
            <Link to="/wishlist" className="text-xs font-bold text-[#14532D] hover:underline">{t('seeAll')}</Link>
          </div>
          {(data.wishlist as Product[]).length === 0 ? (
            <p className="text-sm text-stone-500">Tap the heart on any listing to save it here.</p>
          ) : (
            (data.wishlist as Product[]).slice(0, 3).map((p) => (
              <Link key={p.id} to={`/products/${p.id}`} className="flex items-center gap-3 p-2.5 rounded-xl bg-[#FAF9F5] border border-stone-200 hover:border-emerald-300">
                <img src={p.primary_image} alt={p.title} className="w-12 h-12 rounded-lg object-cover shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-xs truncate">{p.title}</div>
                  <div className="text-[11px] text-emerald-800 font-bold">{formatINR(p.expected_price)} / {p.unit}</div>
                </div>
              </Link>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
