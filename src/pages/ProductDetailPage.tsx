import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Flag,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  ShieldCheck,
  Sprout,
  Star,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatINR, localizePlace, localizeProductTitle, localizeUnit } from '../i18n';
import type { CropUpdate, MarketPrice, Product } from '../types';
import { ListingTypeBadge, OrganicBadge, VerificationBadge } from '../components/Badges';
import { Sparkline } from '../components/Sparkline';

const STAGE_ORDER = ['plantation', 'growing', 'flowering', 'fruit_development', 'harvest_ready'];

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, meta, lang, notify, t } = useApp();

  const [data, setData] = useState<{
    product: Product;
    farmer: any;
    crop_updates: CropUpdate[];
    market_reference: MarketPrice | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImg, setActiveImg] = useState('');
  const [orderOpen, setOrderOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  // Order form state with compatible unit conversion!
  const [orderQty, setOrderQty] = useState('5');
  const [orderUnit, setOrderUnit] = useState('quintal');
  const [deliveryMode, setDeliveryMode] = useState('pickup_by_buyer');
  const [whoPays, setWhoPays] = useState('buyer');
  const [buyerNote, setBuyerNote] = useState('');
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reportReason, setReportReason] = useState('Misleading price or quantity');

  useEffect(() => {
    setLoading(true);
    api<any>(`/api/products/${id}`)
      .then((res) => {
        setData(res);
        setActiveImg(res.product.primary_image);
        setOrderUnit(res.product.unit);
        setOrderQty(String(Math.max(res.product.min_order_qty || 1, 1)));
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [id, notify]);

  const compatibleUnits = useMemo(() => {
    if (!data || !meta?.units) return [];
    return Object.entries(meta.units).filter(([, m]) => m.base === data.product.base_unit);
  }, [data, meta]);

  const estimatedSubtotal = useMemo(() => {
    if (!data || !meta?.units?.[orderUnit]) return 0;
    const factor = meta.units[orderUnit].factor;
    const unitPrice = data.product.price_per_base_unit * factor;
    return Math.round(Number(orderQty || 0) * unitPrice);
  }, [data, meta, orderQty, orderUnit]);

  const toggleWishlist = async () => {
    if (!user) return notify('Sign in to save listings.', 'info');
    if (!data) return;
    try {
      const res = await api<{ wishlisted: boolean }>('/api/wishlists/toggle', {
        method: 'POST',
        body: JSON.stringify({ product_id: data.product.id }),
      });
      setData({ ...data, product: { ...data.product, is_wishlisted: res.wishlisted } });
      notify(res.wishlisted ? 'Saved to wishlist' : 'Removed from wishlist', 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const startChat = async () => {
    if (!user) return navigate('/auth');
    if (!data) return;
    if (user.id === data.product.farmer_id) return notify('This is your own listing.', 'info');
    try {
      const res = await api<{ conversation_id: number }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          product_id: data.product.id,
          initial_message: `Namaskar! I am interested in ${data.product.title} (${data.product.unreserved_qty} ${data.product.unit} available). Is the price negotiable?`,
          requested_qty: data.product.min_order_qty,
          unit: data.product.unit,
        }),
      });
      navigate(`/messages?conv=${res.conversation_id}`);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const submitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return navigate('/auth');
    if (!data) return;
    setSubmitting(true);
    try {
      await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          product_id: data.product.id,
          quantity: Number(orderQty),
          unit: orderUnit,
          delivery_mode: deliveryMode,
          who_pays: whoPays,
          delivery_location: deliveryLocation,
          buyer_note: buyerNote,
        }),
      });
      notify('Order request submitted & stock reserved!', 'success');
      setOrderOpen(false);
      navigate('/orders');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return navigate('/auth');
    if (!data) return;
    try {
      await api('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          target_type: 'product',
          target_id: data.product.id,
          reason: reportReason,
          details: `Reported listing ${data.product.title}`,
        }),
      });
      notify('Report sent to Admin moderation queue.', 'success');
      setReportOpen(false);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  if (loading) {
    return <div className="h-96 card-surface animate-pulse bg-stone-100" />;
  }
  if (!data) {
    return (
      <div className="card-surface p-10 text-center">
        <h2 className="font-bold text-lg">Listing not found</h2>
        <Link to="/explore" className="mt-3 inline-block text-emerald-800 font-semibold hover:underline">Back to Marketplace</Link>
      </div>
    );
  }

  const { product, farmer, crop_updates, market_reference } = data;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-[#14532D] cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <button type="button" onClick={() => setReportOpen(true)} className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-red-700 cursor-pointer">
          <Flag className="w-3.5 h-3.5" /> Report listing
        </button>
      </div>

      {/* Main Split Grid */}
      <div className="grid lg:grid-cols-5 gap-6">
        {/* Photo & Timeline Column */}
        <div className="lg:col-span-3 space-y-5">
          <div className="card-surface overflow-hidden">
            <div className="relative aspect-[4/3] bg-stone-100">
              <img src={activeImg || product.primary_image} alt={product.title} className="w-full h-full object-cover" />
              <div className="absolute top-3 left-3 flex flex-wrap gap-2">
                <ListingTypeBadge type={product.listing_type} />
                <OrganicBadge claim={product.organic_claim} verified={product.organic_verified} />
              </div>
              <button
                type="button"
                onClick={toggleWishlist}
                className={`absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border cursor-pointer ${
                  product.is_wishlisted ? 'bg-red-500 text-white border-red-500' : 'bg-white/90 text-stone-700 border-white'
                }`}
              >
                <Heart className={`w-4 h-4 ${product.is_wishlisted ? 'fill-current' : ''}`} />
              </button>
            </div>
            {product.images && product.images.length > 1 && (
              <div className="p-3 flex gap-2 overflow-x-auto">
                {product.images.map((im) => (
                  <button key={im.id} type="button" onClick={() => setActiveImg(im.url)} className={`w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${activeImg === im.url ? 'border-[#14532D]' : 'border-transparent'}`}>
                    <img src={im.url} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Description & Key Specs */}
          <div className="card-surface p-5 sm:p-6 space-y-4">
            <h2 className="font-extrabold text-lg text-[#17201A]">Produce Details</h2>
            <p className="text-sm text-stone-700 leading-relaxed">{product.description}</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
              {[
                { label: 'Variety', value: product.variety || 'Standard' },
                { label: 'Quality Grade', value: product.quality_grade },
                { label: 'Packaging', value: product.packaging },
                { label: 'Estimated Qty', value: `${product.estimated_qty ?? product.available_qty} ${product.unit}` },
                { label: 'Confirmed Unreserved', value: `${product.unreserved_qty} ${product.unit}` },
                { label: 'Reserved in Orders', value: `${product.reserved_qty} ${product.unit}` },
                { label: 'Harvest Status', value: product.harvest_status },
                { label: 'Listing Expires', value: new Date(product.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) },
                { label: 'Last Updated', value: new Date(product.last_updated_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) },
              ].map((spec) => (
                <div key={spec.label} className="rounded-xl bg-[#FAF9F5] border border-stone-200 p-3">
                  <div className="text-[11px] font-medium text-stone-500">{spec.label}</div>
                  <div className="text-xs sm:text-sm font-bold text-stone-900 mt-0.5">{spec.value}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Dated Crop Progress Timeline */}
          <div className="card-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-extrabold text-lg text-[#17201A] flex items-center gap-2">
                  <Sprout className="w-5 h-5 text-[#14532D]" /> Dated Crop Progress Timeline
                </h2>
                <p className="text-xs text-stone-500">Tracked separately from the public sale listing for transparency.</p>
              </div>
            </div>
            {crop_updates.length === 0 ? (
              <p className="text-sm text-stone-500">No dated crop updates uploaded yet for this lot.</p>
            ) : (
              <div className="space-y-4">
                {crop_updates.map((upd, idx) => (
                  <div key={upd.id} className="flex gap-3.5">
                    <div className="flex flex-col items-center">
                      <div className={`w-3 h-3 rounded-full mt-1.5 ${STAGE_ORDER.indexOf(upd.stage) >= 4 ? 'bg-amber-500' : 'bg-[#14532D]'}`} />
                      {idx < crop_updates.length - 1 && <div className="w-0.5 flex-1 bg-stone-200 my-1" />}
                    </div>
                    <div className="flex-1 rounded-xl border border-stone-200 bg-[#FAF9F5] p-3.5 flex flex-col sm:flex-row gap-3">
                      {upd.image_url && (
                        <img src={upd.image_url} alt={upd.stage} className="w-full sm:w-24 h-24 rounded-lg object-cover shrink-0" />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold capitalize px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
                            {upd.stage.replaceAll('_', ' ')}
                          </span>
                          <span className="text-[11px] font-medium text-stone-500 flex items-center gap-1">
                            <Calendar className="w-3 h-3" /> {upd.recorded_date}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-stone-700 mt-1.5">{upd.note}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Action / Pricing / Farmer Trust Column */}
        <div className="lg:col-span-2 space-y-5">
          <div className="card-surface p-5 sm:p-6 space-y-4 lg:sticky lg:top-20">
            <div>
              <div className="text-xs font-semibold text-emerald-800">{product.category_name}</div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#17201A] leading-tight mt-0.5">{localizeProductTitle(lang, product)}</h1>
              <div className="flex items-center gap-1.5 text-xs text-stone-500 mt-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                {product.village}, {localizePlace(lang, product.taluka)}, {localizePlace(lang, product.district)}, {localizePlace(lang, product.state)}{product.pincode ? ` - ${product.pincode}` : ''}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF9F5] border border-stone-200 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#14532D]">
                    {formatINR(product.expected_price)}
                    <span className="text-sm font-medium text-stone-500 ml-1">/ {localizeUnit(lang, product.unit)}</span>
                  </div>
                  <div className="text-xs text-stone-500 mt-0.5">
                    ≈ ₹{product.price_per_base_unit.toFixed(2)} / {localizeUnit(lang, product.base_unit)} · {t('minLabel')} {product.min_order_qty} {localizeUnit(lang, product.unit)}
                  </div>
                </div>
                {product.negotiable && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                    {t('negotiable')}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              {user?.id === product.farmer_id ? (
                <Link
                  to="/dashboard"
                  className="w-full py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold flex items-center justify-center gap-2 transition"
                >
                  This is your listing — Manage in Dashboard
                </Link>
              ) : (
                <>
                  {product.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => (user ? setOrderOpen(true) : navigate('/auth'))}
                      className="w-full py-3 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Package className="w-4 h-4" /> Request Order / Reserve Stock
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={startChat}
                    className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0A2E19] text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" /> Chat & Negotiate Price
                  </button>
                </>
              )}
            </div>

            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 text-xs text-emerald-950 flex gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
              <span>
                <strong>Safeguard:</strong> Phone numbers stay masked until an order is accepted. Payment screenshots are never treated as proof without server verification.
              </span>
            </div>

            {/* Farmer Trust Card */}
            <div className="pt-4 border-t border-stone-100 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link to={`/farmers/${farmer.id}`} className="font-extrabold text-base text-[#17201A] hover:text-[#14532D] hover:underline">
                    {farmer.full_name}
                  </Link>
                  <div className="text-xs text-stone-500 mt-0.5">{farmer.taluka}, {farmer.district} · {farmer.experience_years} yrs exp</div>
                  <div className="mt-1.5"><VerificationBadge tier={farmer.verification_tier} /></div>
                </div>
                <div className="text-right">
                  <div className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2 py-1 text-xs font-bold text-amber-800">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" /> {Number(farmer.rating_avg || 0).toFixed(1)}
                    {Number(farmer.rating_count || 0) > 0 && (
                      <span className="text-[10px] font-medium text-amber-700">({farmer.rating_count})</span>
                    )}
                  </div>
                  <div className="text-[10px] text-stone-500 mt-1">{farmer.completed_orders} completed</div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-stone-600 rounded-xl bg-stone-50 px-3 py-2 border border-stone-200">
                {farmer.phone_revealed ? <Phone className="w-3.5 h-3.5 text-emerald-700" /> : <Lock className="w-3.5 h-3.5 text-stone-400" />}
                <span>
                  {farmer.phone_revealed ? `Direct phone: +91 ${farmer.mobile_masked}` : `Phone masked (${farmer.mobile_masked}) — revealed after order accepted`}
                </span>
              </div>
            </div>

            {/* Mandi Reference Comparison */}
            {market_reference && (
              <div className="pt-4 border-t border-stone-100">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-stone-800 flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-700" /> Nearby Mandi Reference
                    </div>
                    <div className="text-[11px] text-stone-500">{market_reference.market_name}</div>
                  </div>
                  <Sparkline data={market_reference.trend} width={80} height={28} />
                </div>
                <div className="mt-2 flex items-baseline justify-between text-xs">
                  <span className="text-stone-600">Modal: <strong className="text-[#14532D]">{formatINR(market_reference.modal_price)}/{market_reference.unit}</strong></span>
                  <span className="text-stone-500">Range {formatINR(market_reference.min_price)}–{formatINR(market_reference.max_price)}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Order Modal */}
      {orderOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => { if (e.target === e.currentTarget && !submitting) setOrderOpen(false); }}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={submitOrder}
            className="animate-modal-in bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200 bg-[#FAF9F5] shrink-0">
              <h3 className="text-base sm:text-lg font-extrabold text-[#17201A]">Submit Order Request</h3>
              <button type="button" onClick={() => setOrderOpen(false)} className="px-2.5 py-1 rounded-lg text-sm font-bold text-stone-500 hover:bg-stone-200/70 cursor-pointer">Close</button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="text-xs text-stone-600 rounded-xl bg-stone-50 border border-stone-200 p-3">
                <strong>{product.title}</strong> · Price snapshot: {formatINR(product.expected_price)} / {product.unit} (unit conversion automatic).
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Quantity *</label>
                  <input required type="number" step="0.1" min="0.1" value={orderQty} onChange={(e) => setOrderQty(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Unit (Auto-convert)</label>
                  <select value={orderUnit} onChange={(e) => setOrderUnit(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white outline-none">
                    {compatibleUnits.map(([key, u]) => (
                      <option key={key} value={key}>{u.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Delivery / Pickup</label>
                  <select value={deliveryMode} onChange={(e) => setDeliveryMode(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white outline-none">
                    <option value="pickup_by_buyer">Pickup by Buyer</option>
                    <option value="farmer_delivery">Delivery by Farmer</option>
                    <option value="transport_request">Transport Request</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Transport Paid By</label>
                  <select value={whoPays} onChange={(e) => setWhoPays(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white outline-none">
                    <option value="buyer">Buyer</option>
                    <option value="farmer">Farmer</option>
                    <option value="shared">Shared 50/50</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Delivery Location</label>
                <input value={deliveryLocation} onChange={(e) => setDeliveryLocation(e.target.value)} placeholder="Your warehouse / shop / home" className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Notes for Farmer</label>
                <textarea rows={2} value={buyerNote} onChange={(e) => setBuyerNote(e.target.value)} placeholder="Preferred pickup date, grading notes..." className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
              </div>

              <p className="text-[11px] text-stone-500">
                Cancellation rule: Free cancellation before dispatch. Stock is atomically reserved when submitted.
              </p>
            </div>

            {/* Always-Visible Sticky Footer (never hidden below keyboard / bottom bar) */}
            <div className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-stone-200 bg-white shrink-0 space-y-2.5">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-950">Estimated Subtotal</span>
                <span className="text-lg font-extrabold text-[#14532D]">{formatINR(estimatedSubtotal)}</span>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60 shadow-sm"
              >
                {submitting ? 'Reserving Stock...' : 'Confirm Order Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-[60] bg-black/55 flex items-center justify-center p-4">
          <form onSubmit={submitReport} className="bg-white w-full max-w-sm rounded-2xl p-5 space-y-3 shadow-2xl">
            <h3 className="font-extrabold text-base">Report Listing</h3>
            <select value={reportReason} onChange={(e) => setReportReason(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm">
              <option>Misleading price or quantity</option>
              <option>Unverified organic claim</option>
              <option>Suspected spam or duplicate</option>
              <option>Abusive behavior</option>
            </select>
            <div className="flex gap-2 justify-end pt-1">
              <button type="button" onClick={() => setReportOpen(false)} className="px-4 py-2 rounded-xl bg-stone-100 text-xs font-bold cursor-pointer">Cancel</button>
              <button className="px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-bold cursor-pointer">Submit Report</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
