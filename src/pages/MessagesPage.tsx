import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Ban, Flag, Handshake, Lock, Phone, Send } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatINR, formatRelativeDate } from '../i18n';
import { VerificationBadge } from '../components/Badges';

export function MessagesPage() {
  const { user, notify, t } = useApp();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const selectedId = Number(params.get('conv') || 0);

  const [convs, setConvs] = useState<any[]>([]);
  const [thread, setThread] = useState<any>(null);
  const [text, setText] = useState('');
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerQty, setOfferQty] = useState('5');
  const [offerPrice, setOfferPrice] = useState('2000');
  const [offerNote, setOfferNote] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const loadConvs = async () => {
    if (!user) return;
    try {
      const res = await api<{ conversations: any[] }>('/api/conversations');
      setConvs(res.conversations);
      if (!selectedId && res.conversations.length > 0 && window.innerWidth >= 1024) {
        setParams({ conv: String(res.conversations[0].id) }, { replace: true });
      }
    } catch {
      // ignore
    }
  };

  const loadThread = async (convId: number) => {
    if (!convId || !user) return;
    try {
      const res = await api(`/api/conversations/${convId}/messages`);
      setThread(res);
      if (res.product) {
        setOfferPrice(String(res.product.expected_price));
        setOfferQty(String(res.product.min_order_qty || 1));
      }
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => { loadConvs(); }, [user?.id]);
  useEffect(() => { if (selectedId) loadThread(selectedId); }, [selectedId, user?.id]);
  useEffect(() => {
    const handler = () => {
      loadConvs();
      if (selectedId) loadThread(selectedId);
    };
    window.addEventListener('ks:realtime', handler);
    return () => window.removeEventListener('ks:realtime', handler);
  }, [selectedId]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !selectedId) return;
    try {
      await api(`/api/conversations/${selectedId}/messages`, { method: 'POST', body: JSON.stringify({ body: text.trim() }) });
      setText('');
      loadThread(selectedId);
      loadConvs();
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const sendOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !thread?.product) return;
    try {
      await api(`/api/conversations/${selectedId}/offers`, {
        method: 'POST',
        body: JSON.stringify({
          product_id: thread.product.id,
          quantity: Number(offerQty),
          unit: thread.product.unit,
          price_per_unit: Number(offerPrice),
          note: offerNote,
        }),
      });
      setOfferOpen(false);
      setOfferNote('');
      notify('Structured price offer sent!', 'success');
      loadThread(selectedId);
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const respondOffer = async (offerId: number, action: 'accept' | 'reject') => {
    try {
      await api(`/api/offers/${offerId}/respond`, { method: 'POST', body: JSON.stringify({ action }) });
      notify(`Offer ${action}ed.`, 'success');
      loadThread(selectedId);
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const convertOfferToOrder = async (offer: any) => {
    try {
      await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          product_id: offer.product_id,
          offer_id: offer.id,
          quantity: offer.quantity,
          unit: offer.unit,
          delivery_mode: offer.delivery_mode,
          buyer_note: `Converted from accepted offer #${offer.id}`,
        }),
      });
      notify('Order placed at the agreed negotiated price!', 'success');
      navigate('/orders');
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const toggleBlock = async () => {
    if (!thread?.other_party) return;
    try {
      const res = await api<{ blocked: boolean }>('/api/blocks/toggle', { method: 'POST', body: JSON.stringify({ blocked_id: thread.other_party.id }) });
      notify(res.blocked ? 'User blocked.' : 'User unblocked.', 'info');
      loadThread(selectedId);
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const reportUser = async () => {
    if (!thread?.other_party) return;
    try {
      await api('/api/reports', { method: 'POST', body: JSON.stringify({ target_type: 'user', target_id: thread.other_party.id, reason: 'Suspicious chat message' }) });
      notify('Conversation reported to Admin moderation.', 'success');
    } catch (err: any) { notify(err.message, 'error'); }
  };

  if (!user) {
    return (
      <div className="card-surface p-10 text-center max-w-md mx-auto">
        <h2 className="font-extrabold text-xl">Sign in to open Messages</h2>
        <Link to="/auth" className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold">Sign In</Link>
      </div>
    );
  }

  return (
    <div className="card-surface overflow-hidden grid lg:grid-cols-12 h-[calc(100dvh-11.5rem)] lg:h-[calc(100dvh-8rem)] min-h-[480px]">
      {/* Inbox List */}
      <aside className={`lg:col-span-4 border-r border-stone-200 flex flex-col ${selectedId ? 'hidden lg:flex' : 'flex'}`}>
        <div className="px-4 py-3.5 border-b border-stone-200 bg-[#FAF9F5]">
          <h1 className="font-extrabold text-base text-[#17201A]">{t('messagesHeading')}</h1>
          <p className="text-[11px] text-stone-500">{t('messagesSub')}</p>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
          {convs.length === 0 ? (
            <div className="p-8 text-center text-xs text-stone-500">
              No chats yet. Open any produce listing to send an enquiry.
            </div>
          ) : (
            convs.map((c) => {
              const title = user.role === 'farmer' ? (c.business_name || c.buyer_name) : c.farmer_name;
              const active = c.id === selectedId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setParams({ conv: String(c.id) })}
                  className={`w-full text-left px-4 py-3 flex gap-3 hover:bg-stone-50 transition cursor-pointer ${active ? 'bg-emerald-50/70' : ''}`}
                >
                  <img src={c.product_image} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0 border border-stone-200" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-stone-900 truncate">{title}</span>
                      <span className="text-[10px] text-stone-400 shrink-0">{formatRelativeDate(c.last_message_at)}</span>
                    </div>
                    <div className="text-[11px] font-medium text-emerald-800 truncate">{c.product_title || 'General Enquiry'}</div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-xs text-stone-500 truncate">{c.last_message}</span>
                      {c.unread_count > 0 && (
                        <span className="min-w-[18px] h-[18px] rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center px-1 shrink-0">
                          {c.unread_count}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Active Thread */}
      <section className={`lg:col-span-8 flex flex-col min-h-0 ${!selectedId ? 'hidden lg:flex' : 'flex'}`}>
        {!thread ? (
          <div className="flex-1 flex items-center justify-center text-sm text-stone-500 p-6">
            Select a conversation to view messages and price offers.
          </div>
        ) : (
          <>
            <div className="px-4 py-3 border-b border-stone-200 flex items-center justify-between gap-2 bg-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <button type="button" onClick={() => setParams({})} className="lg:hidden p-1.5 rounded-lg hover:bg-stone-100 cursor-pointer">
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-sm text-stone-900 truncate">
                      {thread.other_party?.business_name || thread.other_party?.full_name}
                    </span>
                    <VerificationBadge tier={thread.other_party?.verification_tier} />
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-stone-500">
                    <span>{thread.other_party?.taluka}, {thread.other_party?.district}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      {thread.other_party?.phone_revealed ? <Phone className="w-3 h-3 text-emerald-700" /> : <Lock className="w-3 h-3" />}
                      {thread.other_party?.mobile_masked}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" onClick={reportUser} title="Report" className="p-2 rounded-lg text-stone-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"><Flag className="w-4 h-4" /></button>
                <button type="button" onClick={toggleBlock} title="Block/Unblock" className="p-2 rounded-lg text-stone-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"><Ban className="w-4 h-4" /></button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF9F5]">
              {thread.messages.map((m: any) => {
                const mine = m.sender_id === user.id;
                if (m.message_type === 'product_card' && m.meta?.productId) {
                  return (
                    <Link key={m.id} to={`/products/${m.meta.productId}`} className="block max-w-xs mx-auto card-surface p-2.5 flex gap-3 hover:border-emerald-300">
                      <img src={m.meta.image} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase text-emerald-800">Attached Listing</div>
                        <div className="text-xs font-bold truncate">{m.meta.title}</div>
                        <div className="text-xs font-extrabold text-[#14532D]">{formatINR(m.meta.price)} / {m.meta.unit}</div>
                      </div>
                    </Link>
                  );
                }
                if (m.message_type === 'system') {
                  return (
                    <div key={m.id} className="text-center">
                      <span className="inline-block rounded-full bg-stone-200/70 text-stone-700 text-[11px] font-medium px-3 py-1">
                        {m.body}
                      </span>
                    </div>
                  );
                }
                const linkedOffer = m.message_type === 'offer' ? thread.offers.find((o: any) => o.id === m.meta?.offerId) : null;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[82%] sm:max-w-[68%] rounded-2xl px-3.5 py-2.5 text-sm shadow-xs ${
                      m.message_type === 'offer'
                        ? 'bg-amber-50 border border-amber-300 text-stone-900'
                        : mine
                        ? 'bg-[#14532D] text-white'
                        : 'bg-white border border-stone-200 text-stone-900'
                    }`}>
                      {m.message_type === 'offer' && (
                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1 mb-1">
                          <Handshake className="w-3.5 h-3.5" /> Structured Price Offer
                        </div>
                      )}
                      <div>{m.body}</div>
                      {linkedOffer && (
                        <div className="mt-2 pt-2 border-t border-amber-200 flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white border border-amber-300 text-amber-900">
                            {linkedOffer.status}
                          </span>
                          {linkedOffer.status === 'pending' && linkedOffer.proposed_by !== user.id && (
                            <>
                              <button type="button" onClick={() => respondOffer(linkedOffer.id, 'accept')} className="px-2.5 py-1 rounded-lg bg-[#14532D] text-white text-[11px] font-bold cursor-pointer">Accept</button>
                              <button type="button" onClick={() => respondOffer(linkedOffer.id, 'reject')} className="px-2.5 py-1 rounded-lg bg-white border border-stone-300 text-stone-700 text-[11px] font-bold cursor-pointer">Decline</button>
                            </>
                          )}
                          {linkedOffer.status === 'accepted' && user.role === 'buyer' && (
                            <button type="button" onClick={() => convertOfferToOrder(linkedOffer)} className="px-3 py-1 rounded-lg bg-[#14532D] text-white text-[11px] font-bold cursor-pointer">
                              Convert to Order →
                            </button>
                          )}
                        </div>
                      )}
                      <div className={`text-[10px] mt-1 ${mine && m.message_type !== 'offer' ? 'text-emerald-200' : 'text-stone-400'}`}>
                        {formatRelativeDate(m.created_at)}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            {thread.blocked ? (
              <div className="p-3 bg-red-50 text-red-800 text-xs font-semibold text-center border-t border-red-200">
                Messaging is blocked between these accounts.
              </div>
            ) : (
              <form onSubmit={sendMessage} className="p-3 border-t border-stone-200 bg-white flex items-center gap-2">
                {thread.product && (
                  <button
                    type="button"
                    onClick={() => setOfferOpen(true)}
                    title="Send Price Offer"
                    className="px-3 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Handshake className="w-4 h-4" /> <span className="hidden sm:inline">Make Offer</span>
                  </button>
                )}
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write a message about price, grading, or pickup..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF9F5] text-sm outline-none focus:border-[#14532D]"
                />
                <button className="w-10 h-10 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white flex items-center justify-center shrink-0 cursor-pointer">
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </>
        )}
      </section>

      {offerOpen && thread?.product && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={sendOffer} className="animate-modal-in bg-white w-full max-w-sm rounded-2xl p-5 space-y-3 shadow-2xl">
            <h3 className="font-extrabold text-base">Send Structured Price Offer</h3>
            <p className="text-xs text-stone-500">{thread.product.title} (List: {formatINR(thread.product.expected_price)}/{thread.product.unit})</p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold mb-1">Qty ({thread.product.unit})</label>
                <input type="number" step="0.1" value={offerQty} onChange={(e) => setOfferQty(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm" />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Offer ₹ / {thread.product.unit}</label>
                <input type="number" value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm" />
              </div>
            </div>
            <input value={offerNote} onChange={(e) => setOfferNote(e.target.value)} placeholder="Pickup / payment terms note" className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm" />
            <div className="text-xs font-bold text-[#14532D] bg-emerald-50 rounded-xl px-3 py-2">
              Total offer: {formatINR(Number(offerQty || 0) * Number(offerPrice || 0))}
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setOfferOpen(false)} className="px-4 py-2 rounded-xl bg-stone-100 text-xs font-bold cursor-pointer">Cancel</button>
              <button className="px-4 py-2 rounded-xl bg-[#14532D] text-white text-xs font-bold cursor-pointer">Send Offer</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
