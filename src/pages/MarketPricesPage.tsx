import { useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw, Search, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatINR, localizePlace, localizeText, localizeUnit } from '../i18n';
import type { MarketPrice } from '../types';
import { Sparkline } from '../components/Sparkline';
import { ALL_INDIAN_STATES, getDistrictsForState } from '../data/indiaLocations';

export function MarketPricesPage() {
  const { user, lang, t, notify } = useApp();
  const [prices, setPrices] = useState<MarketPrice[]>([]);
  const [integrations, setIntegrations] = useState<any>(null);
  const [q, setQ] = useState('');
  const [syncState, setSyncState] = useState('Maharashtra');
  const [district, setDistrict] = useState('');
  const [syncing, setSyncing] = useState(false);

  const [aiResult, setAiResult] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [lastPriceId, setLastPriceId] = useState<number | undefined>(undefined);
  const aiCardRef = useRef<HTMLElement>(null);

  const load = () => {
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    if (district) sp.set('district', district);
    api<{ prices: MarketPrice[]; integrations: any }>(`/api/market-prices?${sp.toString()}`)
      .then((res) => {
        setPrices(res.prices);
        setIntegrations(res.integrations);
      })
      .catch(() => {});
  };

  useEffect(() => { load(); }, [q, district]);

  // All official districts of selected state (ALL 36 districts for Maharashtra!)
  const districts = getDistrictsForState(syncState);

  const handleSyncGovt = async () => {
    if (!user) return notify('Sign in first to sync live AGMARKNET government data.', 'info');
    setSyncing(true);
    try {
      const res = await api<{ synced: number; message?: string }>('/api/market-prices/sync-govt', {
        method: 'POST',
        body: JSON.stringify({ state: syncState, limit: 200 }),
      });
      notify(res.synced > 0 ? `Synced ${res.synced} live AGMARKNET prices for ${syncState}!` : (res.message || 'No new records.'), 'success');
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSyncing(false);
    }
  };

  const runAiAnalysis = async (priceId?: number, overrideLang?: string) => {
    setAiLoading(true);
    setLastPriceId(priceId);
    aiCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try {
      const res = await api('/api/market-prices/ai-insight', {
        method: 'POST',
        body: JSON.stringify({ price_id: priceId, crop_query: q, lang: overrideLang || lang }),
      });
      setAiResult(res);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setAiLoading(false);
    }
  };

  // When user switches EN / HI / MR, automatically refresh displayed AI insight in the new language!
  useEffect(() => {
    if (aiResult && lastPriceId !== undefined) {
      runAiAnalysis(lastPriceId, lang);
    }
  }, [lang]);

  const signalBadge = (signal?: string) => {
    if (signal === 'rising') return 'bg-emerald-100 text-emerald-900 border-emerald-200';
    if (signal === 'falling') return 'bg-orange-100 text-orange-900 border-orange-200';
    if (signal === 'volatile') return 'bg-amber-100 text-amber-900 border-amber-300';
    return 'bg-stone-100 text-stone-700 border-stone-200';
  };

  const signalText = (signal?: string) => {
    if (signal === 'rising') return t('sigRising');
    if (signal === 'falling') return t('sigFalling');
    if (signal === 'volatile') return t('sigVolatile');
    return t('sigStable');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-emerald-800">
            <TrendingUp className="w-3.5 h-3.5" /> {t('mandiRefs')} · AGMARKNET + AI
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A]">{t('marketPrices')}</h1>
        </div>

        {/* Live Govt API Status & Sync */}
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-[11px] font-bold px-2.5 py-1.5 rounded-xl border ${
            integrations?.govt_mandi_enabled ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-amber-50 text-amber-900 border-amber-200'
          }`}>
            {integrations?.govt_mandi_enabled ? `● ${t('agmarknetConnected')}` : `○ ${t('agmarknetKeyNeeded')}`}
          </span>
          <select
            value={syncState}
            onChange={(e) => { setSyncState(e.target.value); setDistrict(''); }}
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold"
          >
            {ALL_INDIAN_STATES.map((s) => <option key={s} value={s}>{localizePlace(lang, s)}</option>)}
          </select>
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncGovt}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? t('syncingBtn') : t('syncLiveGovtBtn')}
          </button>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-950 flex items-start gap-2">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <span>{t('referenceDisclaimer')}</span>
      </div>

      {/* AI / Statistical Market Analysis Card */}
      <section ref={aiCardRef} className="rounded-2xl border border-emerald-800/60 shadow-xl p-5 sm:p-6 bg-gradient-to-br from-[#0A2E19] via-[#14532D] to-[#166534] text-white space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              {integrations?.gemini_ai_enabled ? t('geminiLiveBadge') : t('localStatBadge')}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold mt-0.5">
              {t('instantInsightHeading')} ({lang === 'hi' ? 'हिन्दी' : lang === 'mr' ? 'मराठी' : 'English'})
            </h2>
          </div>
          <button
            type="button"
            disabled={aiLoading}
            onClick={() => runAiAnalysis(prices[0]?.id)}
            className="btn-shine px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0A2E19] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {aiLoading ? t('analyzingBtn') : t('analyzeMarketBtn')}
          </button>
        </div>
        {aiResult ? (
          <div className="rounded-xl bg-white/12 backdrop-blur-sm border border-white/20 p-4 text-xs sm:text-sm leading-relaxed whitespace-pre-line animate-page-enter">
            {aiResult.insight}
            <div className="mt-2 pt-2 border-t border-white/15 text-[10px] text-emerald-100/80 flex flex-wrap justify-between gap-2">
              <span>{t('engineLbl')}: <strong>{aiResult.engine === 'gemini_ai' ? `Gemini AI (${aiResult.model})` : 'Local Statistical Engine'}</strong></span>
              <span>{t('groundedSourceLbl')}: {aiResult.grounded_source}</span>
            </div>
            {aiResult.fallback_reason && (
              <div className="mt-1.5 text-[10px] text-amber-200">{aiResult.fallback_reason}</div>
            )}
          </div>
        ) : (
          <p className="text-xs text-emerald-100/85">{t('aiEmptyHint')}</p>
        )}
      </section>

      {/* Search & ALL Districts Filter (All 36 Maharashtra districts + all India states!) */}
      <div className="card-surface p-3 sm:p-4 flex flex-col sm:flex-row gap-3">
        <div className="flex-1 flex items-center gap-2 rounded-xl border border-stone-200 bg-[#FAF9F5] px-3">
          <Search className="w-4 h-4 text-stone-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('filterCropPlaceholder')} className="w-full py-2 text-sm bg-transparent outline-none" />
        </div>
        <select value={district} onChange={(e) => setDistrict(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-sm outline-none">
          <option value="">{t('allDistrictsOpt')} ({districts.length})</option>
          {districts.map((d) => <option key={d} value={d}>{localizePlace(lang, d)}</option>)}
        </select>
      </div>

      {/* Analyzed Mandi Cards */}
      {prices.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-stone-500">
          {t('noMandiForDistrict')}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {prices.map((m) => {
            const a = m.analysis;
            const up = (a?.pct_change ?? 0) >= 0;
            return (
              <div key={m.id} className="card-surface card-hover p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-extrabold text-base text-[#17201A]">{localizeText(lang, m.crop_name)}</span>
                      {a && (
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${signalBadge(a.signal)}`}>
                          {signalText(a.signal)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">{m.market_name} · {localizePlace(lang, m.district)}</div>
                  </div>
                  <Sparkline data={m.trend} width={88} height={32} positive={up} />
                </div>

                <div className="grid grid-cols-3 gap-2 text-center rounded-xl bg-[#FAF9F5] border border-stone-200 p-2.5 text-xs">
                  <div><div className="text-stone-500 text-[10px]">{t('minLbl')}</div><div className="font-bold">{formatINR(m.min_price)}</div></div>
                  <div><div className="text-emerald-800 text-[10px] font-bold">{t('modalLbl')}</div><div className="font-extrabold text-[#14532D]">{formatINR(m.modal_price)}</div></div>
                  <div><div className="text-stone-500 text-[10px]">{t('maxLbl')}</div><div className="font-bold">{formatINR(m.max_price)}</div></div>
                </div>

                {a && (
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg font-bold ${up ? 'bg-emerald-50 text-emerald-800' : 'bg-orange-50 text-orange-800'}`}>
                      {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {a.pct_change > 0 ? '+' : ''}{a.pct_change}%
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-stone-100 text-stone-700 font-semibold">{t('avgLbl')} {formatINR(a.moving_avg)}</span>
                    <span className="px-2 py-0.5 rounded-lg bg-stone-100 text-stone-700 font-semibold">{t('volLbl')} {a.volatility_pct}%</span>
                    {a.listing_vs_mandi_pct !== null && (
                      <span className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-900 font-semibold">
                        {t('listingsLbl')} {a.listing_vs_mandi_pct > 0 ? '+' : ''}{a.listing_vs_mandi_pct}%
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
                  <span className="text-[10px] text-stone-500 truncate">
                    / {localizeUnit(lang, m.unit)} · {m.is_live_govt ? t('liveGovtLbl') : t('demoRefLbl')} · {m.is_stale ? t('staleLbl') : t('freshLbl')}
                  </span>
                  <button
                    type="button"
                    onClick={() => runAiAnalysis(m.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" /> {t('analyzeBtn')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
