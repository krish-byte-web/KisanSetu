import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, ClipboardList, Clock, MapPin, MessageCircle, Plus, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatINR, formatRelativeDate, localizePlace, localizeUnit } from '../i18n';
import type { Requirement } from '../types';
import { VerificationBadge } from '../components/Badges';

function isRecentReq(iso: string): boolean {
  const t = new Date(iso).getTime();
  return !Number.isNaN(t) && Date.now() - t < 24 * 60 * 60 * 1000;
}

export function RequirementsPage() {
  const { user, meta, lang, notify, t } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [reqs, setReqs] = useState<Requirement[]>([]);
  const [viewTab, setViewTab] = useState<'all' | 'mine'>('all');
  const [justPostedId, setJustPostedId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(() => searchParams.get('new') === '1');
  const [posting, setPosting] = useState(false);
  const [title, setTitle] = useState('');
  const [qty, setQty] = useState('20');
  const [unit, setUnit] = useState('quintal');
  const [targetPrice, setTargetPrice] = useState('');
  const [district, setDistrict] = useState(user?.district || 'Pune');
  const [description, setDescription] = useState('');
  const [neededBy, setNeededBy] = useState('');

  const load = async () => {
    try {
      const res = await api<{ requirements: Requirement[] }>('/api/requirements');
      setReqs(res.requirements || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener('ks:realtime', handler);
    return () => window.removeEventListener('ks:realtime', handler);
  }, []);

  useEffect(() => {
    if (searchParams.get('new') === '1' && user?.role === 'buyer') {
      setShowForm(true);
    }
  }, [searchParams, user?.role]);

  const postReq = async (e: React.FormEvent) => {
    e.preventDefault();
    setPosting(true);
    try {
      const res = await api<{ id: number; requirement?: Requirement }>('/api/requirements', {
        method: 'POST',
        body: JSON.stringify({
          title, quantity: Number(qty), unit, target_price: targetPrice ? Number(targetPrice) : null,
          district, description, needed_by: neededBy || null, category_id: meta?.categories?.[0]?.id || null,
        }),
      });
      if (res.requirement) {
        setReqs((prev) => [res.requirement!, ...prev.filter((item) => item.id !== res.requirement!.id)]);
      } else {
        load();
      }
      setJustPostedId(res.id);
      setViewTab('all');
      setTitle(''); setDescription(''); setTargetPrice(''); setNeededBy(''); setShowForm(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      notify('Buyer requirement posted live for farmers!', 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setPosting(false);
    }
  };

  const respondAsFarmer = async (req: Requirement) => {
    if (!user) return navigate('/auth');
    if (user.role !== 'farmer') return notify('Switch to a Farmer account to pitch supply.', 'info');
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
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const myReqs = user ? reqs.filter((r) => r.buyer_id === user.id) : [];
  const visibleReqs = viewTab === 'mine' && user?.role === 'buyer' ? myReqs : reqs;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-amber-700">
            <ClipboardList className="w-3.5 h-3.5" /> v2.0 Reverse Marketplace (RFQ)
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A]">{t('requirementsHeading')}</h1>
          <p className="text-xs sm:text-sm text-stone-500">{t('buyerReqsLiveSub')}</p>
        </div>
        {user?.role === 'buyer' && (
          <button type="button" onClick={() => setShowForm((v) => !v)} className="px-4 py-2.5 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
            <Plus className="w-4 h-4" /> {t('postRequirement')}
          </button>
        )}
      </div>

      {showForm && user?.role === 'buyer' && (
        <form onSubmit={postReq} className="card-surface p-5 space-y-3 border-2 border-emerald-300 bg-emerald-50/30">
          <div className="grid sm:grid-cols-2 gap-3">
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Need 5 ton Grade A Red Onion" className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm" />
            <input required type="number" step="any" min="0.1" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Quantity" className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm" />
            <select value={unit} onChange={(e) => setUnit(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white">
              <option value="quintal">{localizeUnit(lang, 'quintal')}</option>
              <option value="kg">{localizeUnit(lang, 'kg')}</option>
              <option value="ton">{localizeUnit(lang, 'ton')}</option>
            </select>
            <input type="number" step="any" min="0" value={targetPrice} onChange={(e) => setTargetPrice(e.target.value)} placeholder="Target ₹ / unit (optional)" className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm" />
            <input value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="District" className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm" />
            <input type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm" />
          </div>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Grading, packaging, payment terms..." className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold cursor-pointer">{t('cancelBtn')}</button>
            <button disabled={posting} className="px-5 py-2 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-xs font-bold cursor-pointer disabled:opacity-50">
              {posting ? '...' : 'Publish RFQ'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs (Newest First, All Visible by Default) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setViewTab('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              viewTab === 'all' ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
            }`}
          >
            {t('allRequirementsTab')} ({reqs.length})
          </button>
          {user?.role === 'buyer' && (
            <button
              type="button"
              onClick={() => setViewTab('mine')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                viewTab === 'mine' ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              {t('myPostsTab')} ({myReqs.length})
            </button>
          )}
        </div>
      </div>

      {visibleReqs.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-stone-500">{t('noReqsYet')}</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleReqs.map((r, idx) => {
            const isJustPosted = justPostedId === r.id;
            const isLatest = idx === 0 || isRecentReq(r.created_at);
            const isMine = user?.id === r.buyer_id;
            return (
              <div
                key={r.id}
                className={`card-surface p-5 flex flex-col justify-between gap-4 transition ${
                  isJustPosted
                    ? 'ring-2 ring-emerald-500 border-emerald-400 bg-emerald-50/40'
                    : isLatest
                    ? 'border-amber-300 bg-amber-50/20'
                    : ''
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-center flex-wrap gap-1.5">
                      {isJustPosted ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                          <Sparkles className="w-3 h-3" /> {t('justPostedTag')}
                        </span>
                      ) : isLatest ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500 text-white">
                          <Sparkles className="w-3 h-3" /> {t('latestTag')}
                        </span>
                      ) : null}
                      {isMine && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
                          {t('yourPostTag')}
                        </span>
                      )}
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        {r.buyer_type || 'buyer'} demand
                      </span>
                    </div>
                    <span className="text-xs font-extrabold text-[#14532D]">{r.quantity} {localizeUnit(lang, r.unit)}</span>
                  </div>
                  <h2 className="font-extrabold text-base text-[#17201A] leading-snug">{r.title}</h2>
                  {r.description && <p className="text-xs text-stone-600 leading-relaxed">{r.description}</p>}
                  <div className="flex items-center flex-wrap gap-2 text-[11px] text-stone-500 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                      {r.taluka ? `${localizePlace(lang, r.taluka)}, ` : ''}{localizePlace(lang, r.district)}, {localizePlace(lang, r.state)}
                    </span>
                    {r.target_price ? <span className="font-bold text-stone-800">Target {formatINR(r.target_price)}/{localizeUnit(lang, r.unit)}</span> : null}
                    <span className="inline-flex items-center gap-1 text-stone-400">
                      <Clock className="w-3 h-3" /> {formatRelativeDate(r.created_at)}
                    </span>
                    {r.needed_by && (
                      <span className="inline-flex items-center gap-1 text-stone-500">
                        <Calendar className="w-3 h-3" /> {new Date(r.needed_by).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </span>
                    )}
                  </div>
                </div>
                <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-stone-900 truncate">{r.business_name || r.buyer_name}</div>
                    <div className="mt-0.5"><VerificationBadge tier={r.verification_tier} /></div>
                  </div>
                  {!isMine && (
                    <button
                      type="button"
                      onClick={() => respondAsFarmer(r)}
                      className="px-3 py-2 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> {t('pitchSupplyBtn')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
