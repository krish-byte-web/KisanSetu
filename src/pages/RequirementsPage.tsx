import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, MapPin, MessageCircle, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatINR } from '../i18n';
import type { Requirement } from '../types';
import { VerificationBadge } from '../components/Badges';

export function RequirementsPage() {
  const { user, meta, notify, t } = useApp();
  const navigate = useNavigate();
  const [reqs, setReqs] = useState<Requirement[]>([]);
  const [showForm, setShowForm] = useState(false);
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
      setReqs(res.requirements);
    } catch {
      // ignore
    }
  };

  useEffect(() => { load(); }, []);

  const postReq = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/requirements', {
        method: 'POST',
        body: JSON.stringify({
          title, quantity: Number(qty), unit, target_price: targetPrice ? Number(targetPrice) : null,
          district, description, needed_by: neededBy || null, category_id: meta?.categories?.[0]?.id || null,
        }),
      });
      setTitle(''); setDescription(''); setTargetPrice(''); setShowForm(false);
      notify('Buyer requirement posted live for farmers!', 'success');
      load();
    } catch (err: any) { notify(err.message, 'error'); }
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-amber-700">
            <ClipboardList className="w-3.5 h-3.5" /> v2.0 Reverse Marketplace (RFQ)
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A]">{t('requirementsHeading')}</h1>
          <p className="text-xs sm:text-sm text-stone-500">{t('requirementsSub')}</p>
        </div>
        {user?.role === 'buyer' && (
          <button type="button" onClick={() => setShowForm((v) => !v)} className="px-4 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> {t('postRequirement')}
          </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={postReq} className="card-surface p-5 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Need 5 ton Grade A Red Onion" className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
            <input required type="number" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Quantity" className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
            <select value={unit} onChange={(e) => setUnit(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white">
              <option value="quintal">quintal</option><option value="kg">kg</option><option value="ton">ton</option>
            </select>
            <input type="number" value={targetPrice} onChange={(e) => setTargetPrice(e.target.value)} placeholder="Target ₹ / unit (optional)" className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
            <input value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="District" className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
            <input type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
          </div>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Grading, packaging, payment terms..." className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl bg-stone-100 text-xs font-bold cursor-pointer">Cancel</button>
            <button className="px-4 py-2 rounded-xl bg-[#14532D] text-white text-xs font-bold cursor-pointer">Publish RFQ</button>
          </div>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {reqs.map((r) => (
          <div key={r.id} className="card-surface p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                  {r.buyer_type || 'buyer'} demand
                </span>
                <span className="text-xs font-bold text-[#14532D]">{r.quantity} {r.unit}</span>
              </div>
              <h2 className="font-extrabold text-base text-[#17201A] leading-snug">{r.title}</h2>
              <p className="text-xs text-stone-600 leading-relaxed">{r.description}</p>
              <div className="flex items-center flex-wrap gap-2 text-[11px] text-stone-500 pt-1">
                <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-emerald-700" /> {r.district}, {r.state}</span>
                {r.target_price ? <span className="font-bold text-stone-800">Target {formatINR(r.target_price)}/{r.unit}</span> : null}
              </div>
            </div>
            <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-stone-900 truncate">{r.business_name || r.buyer_name}</div>
                <div className="mt-0.5"><VerificationBadge tier={r.verification_tier} /></div>
              </div>
              {user?.id !== r.buyer_id && (
                <button
                  type="button"
                  onClick={() => respondAsFarmer(r)}
                  className="px-3 py-2 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Pitch Supply
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
