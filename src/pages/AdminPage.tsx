import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  CreditCard,
  Flag,
  Package,
  ShieldAlert,
  Sprout,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatINR, formatRelativeDate } from '../i18n';
import { StatusPill, VerificationBadge } from '../components/Badges';

type AdminTab = 'overview' | 'users' | 'products' | 'orders' | 'payments' | 'mandi' | 'reports' | 'audit';

export function AdminPage() {
  const { user, meta, notify, t } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<any>(null);
  const [intCfg, setIntCfg] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);

  const [mpCrop, setMpCrop] = useState('');
  const [mpMarket, setMpMarket] = useState('');
  const [mpDistrict, setMpDistrict] = useState('Nashik');
  const [mpModal, setMpModal] = useState('');

  const load = async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    try {
      const res = await api('/api/admin/overview');
      setData(res);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    api('/api/config/integrations').then(setIntCfg).catch(() => {});
  }, [user?.id]);

  const syncGovt = async () => {
    setSyncing(true);
    try {
      const res = await api<{ synced: number; message?: string }>('/api/market-prices/sync-govt', {
        method: 'POST',
        body: JSON.stringify({ state: 'Maharashtra', limit: 60 }),
      });
      notify(res.synced > 0 ? `Synced ${res.synced} live AGMARKNET mandi prices!` : (res.message || 'No records.'), 'success');
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSyncing(false);
    }
  };

  const act = async (path: string, method: string, body: any, msg: string) => {
    try {
      await api(path, { method, body: JSON.stringify(body) });
      notify(msg, 'success');
      load();
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const addMarketPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    await act('/api/admin/market-prices', 'POST', {
      category_id: meta?.categories?.[0]?.id || 1,
      crop_name: mpCrop, market_name: mpMarket, district: mpDistrict, modal_price: Number(mpModal),
    }, 'Market reference price added & logged.');
    setMpCrop(''); setMpMarket(''); setMpModal('');
  };

  const deleteMarketPrice = async (id: number, label: string) => {
    if (!window.confirm(`Remove "${label}" from Market Prices?`)) return;
    await act(`/api/admin/market-prices/${id}`, 'DELETE', {}, 'Mandi reference entry removed & logged.');
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="card-surface p-10 text-center max-w-md mx-auto">
        <ShieldAlert className="w-10 h-10 text-red-600 mx-auto mb-2" />
        <h2 className="font-extrabold text-xl">{t('adminOnlyTitle')}</h2>
        <p className="text-sm text-stone-500 mt-1">{t('adminOnlyDesc')}</p>
        <Link to="/auth" className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold">{t('signIn')}</Link>
      </div>
    );
  }

  if (loading || !data) return <div className="h-72 card-surface animate-pulse bg-stone-100" />;

  const maxDistrict = Math.max(1, ...(data.district_activity || []).map((d: any) => d.listings));
  const maxCatViews = Math.max(1, ...(data.category_demand || []).map((c: any) => c.views));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-red-700">
            <ShieldAlert className="w-3.5 h-3.5" /> {t('adminEyebrow')}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A]">{t('adminHeading')}</h1>
          <p className="text-xs text-stone-500">{t('adminSub')}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {([
          ['overview', t('tabOverview')],
          ['users', `${t('tabUsers')} (${data.users.length})`],
          ['products', `${t('tabProducts')} (${data.products.length})`],
          ['orders', `${t('tabOrders')} (${data.orders.length})`],
          ['payments', `${t('tabPayments')} (${data.payments.length})`],
          ['mandi', `${t('tabMandi')} (${(data.market_prices || []).length})`],
          ['reports', `${t('tabReports')} (${data.stats.open_reports + data.stats.open_tickets})`],
          ['audit', `${t('tabAudit')} (${data.audit_logs.length})`],
        ] as [AdminTab, string][]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold shrink-0 cursor-pointer ${
              tab === key ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { label: t('totalUsers'), value: data.stats.users, icon: Users },
              { label: t('activeListings'), value: data.stats.active_listings, icon: Sprout },
              { label: t('disputedOrders'), value: data.stats.disputed_orders, icon: Package },
              { label: t('openReports'), value: data.stats.open_reports, icon: Flag },
              { label: t('completedGmv'), value: formatINR(data.stats.gmv_completed), icon: CreditCard },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <div key={k.label} className="card-surface p-4">
                  <Icon className="w-4 h-4 text-[#14532D] mb-2" />
                  <div className="text-xl sm:text-2xl font-extrabold">{k.value}</div>
                  <div className="text-[11px] text-stone-500">{k.label}</div>
                </div>
              );
            })}
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="card-surface p-5 space-y-3">
              <h2 className="font-extrabold text-sm">{t('districtActivity')}</h2>
              {(data.district_activity || []).map((d: any) => (
                <div key={d.district} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>{d.district}</span>
                    <span className="text-stone-500">{d.listings} lots · {d.views} views</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-stone-100 overflow-hidden">
                    <div className="h-full rounded-full bg-[#14532D]" style={{ width: `${Math.max(8, (d.listings / maxDistrict) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="card-surface p-5 space-y-3">
              <h2 className="font-extrabold text-sm">{t('categoryDemand')}</h2>
              {(data.category_demand || []).map((c: any) => (
                <div key={c.category} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>{c.category}</span>
                    <span className="text-stone-500">{c.views} views</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-stone-100 overflow-hidden">
                    <div className="h-full rounded-full bg-amber-600" style={{ width: `${Math.max(5, (c.views / maxCatViews) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-extrabold text-sm">{t('integrationsTitle')}</h2>
              <button
                type="button"
                disabled={syncing}
                onClick={syncGovt}
                className="px-3 py-1.5 rounded-xl bg-[#14532D] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {syncing ? t('syncingBtn') : t('syncNowBtn')}
              </button>
            </div>
            <div className="grid sm:grid-cols-4 gap-2.5 text-xs">
              {[
                { label: 'AGMARKNET Govt API', ok: intCfg?.govt_mandi_enabled, key: 'DATA_GOV_API_KEY' },
                { label: 'Gemini AI Analyst', ok: intCfg?.gemini_ai_enabled, key: 'GEMINI_API_KEY' },
                { label: 'Real Google OAuth', ok: intCfg?.google_auth_enabled, key: 'GOOGLE_CLIENT_ID' },
                { label: 'Real SMS OTP', ok: intCfg?.sms_provider && intCfg.sms_provider !== 'none', key: 'MSG91 / Fast2SMS / Twilio' },
              ].map((it) => (
                <div key={it.label} className={`rounded-xl border p-3 ${it.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-950' : 'bg-amber-50 border-amber-200 text-amber-950'}`}>
                  <div className="font-bold">{it.ok ? `● ${t('connectedBadge')}` : `○ ${t('keyNeededBadge')}`}</div>
                  <div className="font-semibold mt-0.5">{it.label}</div>
                  <div className="text-[10px] opacity-80 font-mono">{it.key}</div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={addMarketPrice} className="card-surface p-5 space-y-3">
            <h2 className="font-extrabold text-sm">{t('publishMandiRef')}</h2>
            <div className="grid sm:grid-cols-4 gap-2.5">
              <input required value={mpCrop} onChange={(e) => setMpCrop(e.target.value)} placeholder="Crop (e.g. Cotton)" className="px-3 py-2 rounded-xl border border-stone-300 text-sm" />
              <input required value={mpMarket} onChange={(e) => setMpMarket(e.target.value)} placeholder="Mandi (e.g. Wardha APMC)" className="px-3 py-2 rounded-xl border border-stone-300 text-sm" />
              <input required value={mpDistrict} onChange={(e) => setMpDistrict(e.target.value)} placeholder={t('districtLabel')} className="px-3 py-2 rounded-xl border border-stone-300 text-sm" />
              <input required type="number" value={mpModal} onChange={(e) => setMpModal(e.target.value)} placeholder="Modal ₹/quintal" className="px-3 py-2 rounded-xl border border-stone-300 text-sm" />
            </div>
            <button className="px-4 py-2 rounded-xl bg-[#14532D] text-white text-xs font-bold cursor-pointer">{t('addMandiBtn')}</button>

            {/* Quick list of Admin-added entries right underneath for instant removal! */}
            {(data.market_prices || []).filter((mp: any) => mp.source === 'Admin reference update').length > 0 && (
              <div className="pt-3 border-t border-stone-100 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">{t('adminAddedBadge')}</div>
                {(data.market_prices || []).filter((mp: any) => mp.source === 'Admin reference update').map((mp: any) => (
                  <div key={mp.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF9F5] border border-stone-200 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-bold text-stone-900">{mp.crop_name}</span>
                      <span className="text-stone-500"> · {mp.market_name} ({mp.district}) · </span>
                      <span className="font-bold text-[#14532D]">{formatINR(mp.modal_price)}/{mp.unit}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteMarketPrice(mp.id, `${mp.crop_name} @ ${mp.market_name}`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {t('removeBtn')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {tab === 'users' && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
              <tr>
                <th className="p-3">Name</th><th className="p-3">Role</th><th className="p-3">Location</th><th className="p-3">Verification</th><th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.users.map((u: any) => (
                <tr key={u.id}>
                  <td className="p-3"><div className="font-bold">{u.full_name}</div><div className="text-[11px] text-stone-500">{u.mobile}</div></td>
                  <td className="p-3 capitalize">{u.role}{u.buyer_type ? ` (${u.buyer_type})` : ''}</td>
                  <td className="p-3">{u.district}</td>
                  <td className="p-3"><VerificationBadge tier={u.verification_tier} /></td>
                  <td className="p-3 flex flex-wrap gap-1.5">
                    {u.role !== 'admin' && (
                      <>
                        <button type="button" onClick={() => act(`/api/admin/users/${u.id}`, 'PATCH', { verification_tier: 'business_verified' }, 'User upgraded to Business Verified.')} className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 font-bold cursor-pointer">Verify</button>
                        <button type="button" onClick={() => act(`/api/admin/users/${u.id}`, 'PATCH', { is_suspended: !u.is_suspended }, u.is_suspended ? 'User restored.' : 'User suspended.')} className="px-2 py-1 rounded-lg bg-red-50 text-red-800 border border-red-200 font-bold cursor-pointer">
                          {u.is_suspended ? 'Restore' : 'Suspend'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'products' && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
              <tr><th className="p-3">Listing</th><th className="p-3">Farmer</th><th className="p-3">Status</th><th className="p-3">Organic</th><th className="p-3">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.products.map((p: any) => (
                <tr key={p.id}>
                  <td className="p-3"><div className="font-bold">{p.title}</div><div className="text-[11px] text-stone-500">{formatINR(p.expected_price)}/{p.unit} · {p.district}</div></td>
                  <td className="p-3">{p.farmer_name}</td>
                  <td className="p-3"><StatusPill status={p.status} /></td>
                  <td className="p-3">{p.organic_verified ? 'Verified ✓' : (p.organic_claim ? 'Claimed' : '—')}</td>
                  <td className="p-3 flex flex-wrap gap-1.5">
                    {p.organic_claim && !p.organic_verified && (
                      <button type="button" onClick={() => act(`/api/admin/products/${p.id}`, 'PATCH', { organic_verified: true }, 'Organic badge verified.')} className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold cursor-pointer">Verify Organic</button>
                    )}
                    <button type="button" onClick={() => act(`/api/admin/products/${p.id}`, 'PATCH', { status: p.status === 'active' ? 'archived' : 'active' }, 'Listing status updated.')} className="px-2 py-1 rounded-lg bg-stone-100 text-stone-700 font-bold cursor-pointer">
                      {p.status === 'active' ? 'Archive' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-3">
          {data.orders.map((o: any) => (
            <div key={o.id} className="card-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold">{o.order_code}</span>
                  <StatusPill status={o.status} />
                  <StatusPill status={o.payment_status} />
                </div>
                <div className="font-bold text-sm mt-1">{o.snapshot_title} · {formatINR(o.total_amount)}</div>
                {o.dispute_reason && <div className="text-xs text-red-700 mt-0.5">Dispute: {o.dispute_reason}</div>}
              </div>
              {o.status === 'disputed' && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => act(`/api/orders/${o.id}/status`, 'POST', { status: 'completed', note: 'Admin resolved dispute as completed' }, 'Dispute resolved: completed.')} className="px-3 py-1.5 rounded-xl bg-[#14532D] text-white text-xs font-bold cursor-pointer">Resolve Completed</button>
                  <button type="button" onClick={() => act(`/api/orders/${o.id}/status`, 'POST', { status: 'cancelled', note: 'Admin cancelled & released stock' }, 'Dispute cancelled.')} className="px-3 py-1.5 rounded-xl bg-red-50 text-red-800 border border-red-200 text-xs font-bold cursor-pointer">Cancel & Refund</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'payments' && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
              <tr><th className="p-3">Order</th><th className="p-3">Payer</th><th className="p-3">Amount</th><th className="p-3">Ref</th><th className="p-3">Status</th><th className="p-3">Server Verify</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.payments.map((p: any) => (
                <tr key={p.id}>
                  <td className="p-3 font-mono font-bold">{p.order_code}</td>
                  <td className="p-3">{p.payer_name}</td>
                  <td className="p-3 font-bold">{formatINR(p.amount)} ({p.payment_type})</td>
                  <td className="p-3 font-mono text-[11px]">{p.transaction_ref}</td>
                  <td className="p-3"><StatusPill status={p.status} /></td>
                  <td className="p-3 flex gap-1.5">
                    {p.status !== 'paid' && (
                      <button type="button" onClick={() => act(`/api/admin/payments/${p.id}/verify`, 'POST', { status: 'paid' }, 'Payment verified server-side!')} className="px-2.5 py-1 rounded-lg bg-[#14532D] text-white font-bold cursor-pointer">Verify Paid</button>
                    )}
                    {p.status !== 'refunded' && (
                      <button type="button" onClick={() => act(`/api/admin/payments/${p.id}/verify`, 'POST', { status: 'refunded' }, 'Marked refunded.')} className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-900 border border-purple-200 font-bold cursor-pointer">Refund</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'mandi' && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
              <tr>
                <th className="p-3">Crop</th>
                <th className="p-3">Mandi / District</th>
                <th className="p-3">Modal</th>
                <th className="p-3">Source</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {(data.market_prices || []).map((mp: any) => (
                <tr key={mp.id}>
                  <td className="p-3 font-bold">{mp.crop_name}</td>
                  <td className="p-3">{mp.market_name} · <span className="text-stone-500">{mp.district}</span></td>
                  <td className="p-3 font-bold text-[#14532D]">{formatINR(mp.modal_price)}/{mp.unit}</td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      mp.source === 'Admin reference update'
                        ? 'bg-amber-50 text-amber-900 border-amber-200'
                        : String(mp.source).toLowerCase().includes('agmarknet')
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                        : 'bg-stone-100 text-stone-600 border-stone-200'
                    }`}>
                      {mp.source}
                    </span>
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => deleteMarketPrice(mp.id, `${mp.crop_name} @ ${mp.market_name}`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {t('removeBtn')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reports' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="card-surface p-5 space-y-3">
            <h2 className="font-extrabold text-sm">Abuse & Listing Reports</h2>
            {data.reports.map((r: any) => (
              <div key={r.id} className="rounded-xl bg-[#FAF9F5] border border-stone-200 p-3 space-y-1.5 text-xs">
                <div className="flex justify-between"><strong>{r.reason}</strong><StatusPill status={r.status} /></div>
                <div className="text-stone-600">{r.details} — by {r.reporter_name}</div>
                {r.status === 'open' && (
                  <button type="button" onClick={() => act(`/api/admin/reports/${r.id}`, 'PATCH', { status: 'resolved', resolution_note: 'Reviewed by admin' }, 'Report resolved.')} className="px-2.5 py-1 rounded-lg bg-[#14532D] text-white font-bold cursor-pointer inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Mark Resolved
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="card-surface p-5 space-y-3">
            <h2 className="font-extrabold text-sm">Support Tickets</h2>
            {data.tickets.map((t: any) => (
              <div key={t.id} className="rounded-xl bg-[#FAF9F5] border border-stone-200 p-3 space-y-1.5 text-xs">
                <div className="flex justify-between"><strong>{t.subject}</strong><StatusPill status={t.status} /></div>
                <div className="text-stone-600">{t.description}</div>
                {t.status === 'open' && (
                  <button type="button" onClick={() => act(`/api/admin/tickets/${t.id}`, 'PATCH', { status: 'resolved', admin_reply: 'Handled by support team.' }, 'Ticket resolved.')} className="px-2.5 py-1 rounded-lg bg-[#14532D] text-white font-bold cursor-pointer">Resolve</button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="card-surface divide-y divide-stone-100">
          {data.audit_logs.map((log: any) => (
            <div key={log.id} className="px-4 py-3 flex items-start justify-between gap-3 text-xs">
              <div className="flex gap-2.5">
                <Activity className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-stone-900">{log.action}</span> on <span className="font-mono text-stone-600">{log.entity_type} #{log.entity_id}</span>
                  <div className="text-stone-600 mt-0.5">{log.details}</div>
                </div>
              </div>
              <div className="text-right text-[10px] text-stone-400 shrink-0">
                <div>{log.admin_name}</div>
                <div>{formatRelativeDate(log.created_at)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
