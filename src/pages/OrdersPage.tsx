import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Calendar, CheckCircle2, CreditCard, Lock, Phone, Star, Truck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatINR, formatOrderDateTime, statusLabel } from '../i18n';
import type { Order } from '../types';
import { StatusPill } from '../components/Badges';

export function OrdersPage() {
  const { user, lang, notify, t } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [payOrder, setPayOrder] = useState<Order | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payType, setPayType] = useState('advance');
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const load = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api<{ orders: Order[] }>(`/api/orders?status=${filter}`);
      setOrders(res.orders);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const h = () => load();
    window.addEventListener('ks:realtime', h);
    return () => window.removeEventListener('ks:realtime', h);
  }, [user?.id, filter]);

  const transition = async (orderId: number, status: string, extra: Record<string, any> = {}) => {
    try {
      await api(`/api/orders/${orderId}/status`, { method: 'POST', body: JSON.stringify({ status, ...extra }) });
      notify(`Order updated to ${statusLabel(lang, status)}.`, 'success');
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payOrder) return;
    try {
      const res = await api<{ order: Order }>(`/api/orders/${payOrder.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(payAmount), payment_type: payType, method: 'upi_demo' }),
      });
      const left = Math.max(0, Number(res.order.total_amount) - Number(res.order.amount_paid));
      notify(
        left === 0
          ? `Payment complete! ${res.order.order_code} is now Full Paid.`
          : `Recorded ${formatINR(Number(payAmount))}. Remaining balance: ${formatINR(left)}.`,
        'success'
      );
      setPayOrder(null);
      load();
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrder) return;
    try {
      await api('/api/reviews', { method: 'POST', body: JSON.stringify({ order_id: reviewOrder.id, rating, comment }) });
      notify('Verified review submitted!', 'success');
      setReviewOrder(null);
      setComment('');
      load();
    } catch (err: any) { notify(err.message, 'error'); }
  };

  if (!user) {
    return (
      <div className="card-surface p-10 text-center max-w-md mx-auto">
        <h2 className="font-extrabold text-xl">Sign in to manage Orders</h2>
        <Link to="/auth" className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold">Sign In</Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">Canonical v2.0 State Machine</span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A]">{t('ordersHeading')}</h1>
          <p className="text-xs text-stone-500">{t('ordersSub')}</p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {['all', 'active', 'pending_confirmation', 'completed', 'disputed', 'cancelled'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold capitalize shrink-0 cursor-pointer ${
              filter === st ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
            }`}
          >
            {st === 'all' ? t('allOrdersTab') : st === 'active' ? t('activeTab') : statusLabel(lang, st)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="h-44 card-surface animate-pulse bg-stone-100" />)}</div>
      ) : orders.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-stone-500">{t('noOrdersYet')}</div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const isSeller = user.id === order.farmer_id;
            const otherParty = isSeller ? order.buyer : order.farmer;
            const remaining = Math.max(0, Number(order.total_amount) - Number(order.amount_paid));
            return (
              <article key={order.id} className="card-surface p-4 sm:p-5 space-y-4 overflow-hidden min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
                  <div className="flex gap-3.5 min-w-0">
                    <img src={order.snapshot_image} alt={order.snapshot_title} className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0 border border-stone-200" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-stone-500">{order.order_code}</span>
                        {user.role === 'farmer' && (
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${isSeller ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-sky-50 text-sky-800 border-sky-200'}`}>
                            {isSeller ? t('sellingTag') : t('buyingTag')}
                          </span>
                        )}
                        <StatusPill status={order.status} />
                        <StatusPill status={order.payment_status === 'paid' && remaining === 0 ? 'full_paid' : (remaining > 0 && order.amount_paid > 0 ? 'partial' : order.payment_status)} />
                      </div>
                      <h2 className="font-extrabold text-base text-[#17201A] mt-1 break-words">{order.snapshot_title}</h2>
                      <div className="text-xs text-stone-600 mt-0.5">
                        {order.accepted_quantity ?? order.quantity} {order.snapshot_unit} × {formatINR(order.snapshot_price_per_unit)} = <strong className="text-[#14532D]">{formatINR(order.total_amount)}</strong>
                      </div>
                      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-stone-500 mt-1">
                        <span>{isSeller ? 'Buyer' : 'Farmer'}: <strong className="text-stone-800">{(otherParty as any)?.business_name || otherParty?.full_name}</strong></span>
                        <span className="inline-flex items-center gap-1">
                          {otherParty?.mobile_masked?.includes('*') ? <Lock className="w-3 h-3" /> : <Phone className="w-3 h-3 text-emerald-700" />}
                          {otherParty?.mobile_masked}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-stone-600">
                          <Calendar className="w-3 h-3 text-emerald-700" />
                          {t('orderedOnLbl')}: <strong className="text-stone-800">{formatOrderDateTime(order.created_at)}</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-left sm:text-right text-xs shrink-0">
                    <div className="text-stone-500">{remaining === 0 ? statusLabel(lang, 'full_paid') : 'Paid'}</div>
                    <div className="text-lg font-extrabold text-[#14532D]">{formatINR(order.amount_paid)}</div>
                    {remaining > 0 ? (
                      <div className="text-[11px] font-semibold text-amber-700">Balance: {formatINR(remaining)}</div>
                    ) : (
                      <div className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> {statusLabel(lang, 'full_paid')}
                      </div>
                    )}
                  </div>
                </div>

                {order.dispute_reason && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span><strong>Dispute:</strong> {order.dispute_reason}</span>
                  </div>
                )}

                {order.delivery && (
                  <div className="rounded-xl bg-[#FAF9F5] border border-stone-200 px-3.5 py-2.5 text-xs flex flex-wrap gap-x-5 gap-y-1 text-stone-700">
                    <span className="inline-flex items-center gap-1 font-semibold"><Truck className="w-3.5 h-3.5 text-emerald-700" /> {order.delivery.mode.replaceAll('_', ' ')}</span>
                    <span>Paid by: <strong className="capitalize">{order.delivery.who_pays}</strong></span>
                    <span>Pickup: {order.delivery.pickup_location}</span>
                    {order.delivery.delivery_location && <span>Drop: {order.delivery.delivery_location}</span>}
                    {order.delivery.estimated_date && (
                      <span>{t('expectedDateLbl')}: <strong>{formatOrderDateTime(order.delivery.estimated_date, false)}</strong></span>
                    )}
                  </div>
                )}

                {/* Multi-payment ledger */}
                {order.payments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {order.payments.map((p) => (
                      <div key={p.id} className="inline-flex items-center gap-2 rounded-lg bg-stone-50 border border-stone-200 px-2.5 py-1.5 text-[11px]">
                        <CreditCard className="w-3 h-3 text-stone-500" />
                        <span className="font-bold">{formatINR(p.amount)}</span>
                        <span className="capitalize text-stone-500">{p.payment_type}</span>
                        <StatusPill status={p.status} />
                        <span className="font-mono text-[10px] text-stone-400">{p.transaction_ref}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Allowed Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100">
                  {order.allowed_transitions.map((next) => (
                    <button
                      key={next}
                      type="button"
                      onClick={() => {
                        if (next === 'partially_accepted') {
                          const v = window.prompt(`Enter accepted quantity (max ${order.quantity} ${order.snapshot_unit}):`, String(Math.max(1, order.quantity - 1)));
                          if (v) transition(order.id, next, { accepted_quantity: Number(v), note: 'Partial quantity accepted' });
                        } else if (next === 'disputed') {
                          const r = window.prompt('Describe quality/weight mismatch reason:');
                          if (r) transition(order.id, next, { note: r });
                        } else {
                          transition(order.id, next);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition cursor-pointer ${
                        next === 'rejected' || next === 'cancelled' || next === 'disputed'
                          ? 'bg-red-50 border border-red-200 text-red-800 hover:bg-red-100'
                          : 'bg-[#14532D] hover:bg-[#166534] text-white'
                      }`}
                    >
                      Mark {statusLabel(lang, next)}
                    </button>
                  ))}

                  {user.id === order.buyer_id && remaining > 0 && !['cancelled', 'rejected'].includes(order.status) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayOrder(order);
                        setPayAmount(String(order.amount_paid > 0 ? remaining : Math.round(order.total_amount * 0.3)));
                        setPayType(order.amount_paid > 0 ? 'remaining' : 'advance');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                    >
                      <CreditCard className="w-3.5 h-3.5" /> Record Demo Payment
                    </button>
                  )}

                  {order.reviews.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {order.reviews.map((rv) => (
                        <span key={rv.id} className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                          <span>{rv.reviewer_name}:</span>
                          <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                          <span>{rv.rating}/5</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {order.can_review && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Star className="w-4 h-4 fill-amber-400 text-amber-500 shrink-0" />
                      {t('ratePromptBanner')}
                    </span>
                    <button
                      type="button"
                      onClick={() => { setReviewOrder(order); setRating(5); }}
                      className="px-3 py-1 rounded-lg bg-[#14532D] text-white text-[11px] font-bold cursor-pointer"
                    >
                      {isSeller ? t('rateBuyerBtn') : t('rateFarmerBtn')}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Demo Payment Modal */}
      {payOrder && (() => {
        const modalRemaining = Math.max(0, Number(payOrder.total_amount) - Number(payOrder.amount_paid));
        return (
          <div
            className="fixed inset-0 z-[60] bg-black/55 flex items-center justify-center p-4"
            onClick={(e) => { if (e.target === e.currentTarget) setPayOrder(null); }}
          >
            <form onSubmit={handlePay} className="animate-modal-in bg-white w-full max-w-sm rounded-2xl p-5 space-y-3 shadow-2xl">
              <h3 className="font-extrabold text-base">Record Demo Payment ({payOrder.order_code})</h3>
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#FAF9F5] border border-stone-200 p-2.5 text-center text-[11px]">
                <div><div className="text-stone-500">Total</div><div className="font-bold text-stone-900">{formatINR(payOrder.total_amount)}</div></div>
                <div><div className="text-stone-500">Paid</div><div className="font-bold text-emerald-800">{formatINR(payOrder.amount_paid)}</div></div>
                <div><div className="text-stone-500">Balance</div><div className="font-extrabold text-amber-800">{formatINR(modalRemaining)}</div></div>
              </div>
              <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                Demo mode: Each payment immediately reduces the order balance until marked <strong>Full Paid</strong>. No real money is charged.
              </p>
              <select value={payType} onChange={(e) => {
                const next = e.target.value;
                setPayType(next);
                if (next === 'full' || next === 'remaining') setPayAmount(String(modalRemaining));
              }} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white">
                <option value="advance">Advance Payment</option>
                <option value="remaining">Remaining Balance</option>
                <option value="full">Full Payment</option>
              </select>
              <input required type="number" min="1" max={modalRemaining} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder={`Amount ₹ (max ${modalRemaining})`} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm" />
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setPayOrder(null)} className="px-4 py-2 rounded-xl bg-stone-100 text-xs font-bold cursor-pointer">Cancel</button>
                <button className="px-4 py-2 rounded-xl bg-[#14532D] text-white text-xs font-bold cursor-pointer">Submit Payment</button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* Verified Bidirectional Review Modal */}
      {reviewOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleReview} className="animate-modal-in bg-white w-full max-w-sm rounded-2xl p-5 space-y-3 shadow-2xl">
            <h3 className="font-extrabold text-base">
              {user.id === reviewOrder.farmer_id ? t('rateBuyerBtn') : t('rateFarmerBtn')} · {reviewOrder.order_code}
            </h3>
            <p className="text-xs text-stone-500">Only completed orders can be reviewed (bidirectional farmer ↔ buyer trust).</p>
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} star`} className="p-1 cursor-pointer active:scale-90 transition">
                    <Star className={`w-8 h-8 ${n <= rating ? 'fill-amber-400 text-amber-500' : 'text-stone-300'}`} />
                  </button>
                ))}
              </div>
              <span className="text-xs font-extrabold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                {rating}/5 · {[t('ratingPoor'), t('ratingFair'), t('ratingGood'), t('ratingVeryGood'), t('ratingExcellent')][rating - 1]}
              </span>
            </div>
            <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share honest feedback on quality, weight accuracy & communication..." className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm" />
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setReviewOrder(null)} className="px-4 py-2 rounded-xl bg-stone-100 text-xs font-bold cursor-pointer">Cancel</button>
              <button className="px-4 py-2 rounded-xl bg-[#14532D] text-white text-xs font-bold cursor-pointer">Post Review</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
