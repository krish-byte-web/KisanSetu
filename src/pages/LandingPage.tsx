import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  ClipboardList,
  Download,
  Globe2,
  MapPin,
  MessageSquareMore,
  Search,
  ShieldCheck,
  Sprout,
  Store,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatINR, localizePlace, localizeText, localizeUnit } from '../i18n';
import type { MarketPrice, Product } from '../types';
import { ProductCard } from '../components/ProductCard';
import { Sparkline } from '../components/Sparkline';
import { VoiceSearchButton } from '../components/VoiceSearchButton';
import { CountUp, Reveal } from '../components/Reveal';

const POLLEN_MOTES = [
  { left: '12%', bottom: '12%', size: 6, delay: '0s', dur: '7s', color: 'rgba(253, 224, 71, 0.7)' },
  { left: '24%', bottom: '18%', size: 4, delay: '1.8s', dur: '9s', color: 'rgba(134, 239, 172, 0.7)' },
  { left: '38%', bottom: '8%', size: 7, delay: '0.6s', dur: '8s', color: 'rgba(251, 191, 36, 0.65)' },
  { left: '54%', bottom: '20%', size: 5, delay: '2.5s', dur: '10s', color: 'rgba(167, 243, 208, 0.75)' },
  { left: '68%', bottom: '14%', size: 8, delay: '1.1s', dur: '7.5s', color: 'rgba(253, 224, 71, 0.65)' },
  { left: '80%', bottom: '22%', size: 5, delay: '3.2s', dur: '8.5s', color: 'rgba(134, 239, 172, 0.75)' },
  { left: '91%', bottom: '10%', size: 6, delay: '2.1s', dur: '9.5s', color: 'rgba(251, 191, 36, 0.7)' },
  { left: '46%', bottom: '28%', size: 4, delay: '4.1s', dur: '8.2s', color: 'rgba(254, 240, 138, 0.65)' },
];

export function LandingPage() {
  const { meta, user, lang, t, canInstallPwa, triggerInstallPwa, demoLogin, notify } = useApp();
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState('');
  const [featured, setFeatured] = useState<Product[]>([]);
  const [prices, setPrices] = useState<MarketPrice[]>([]);
  const [heroOffset, setHeroOffset] = useState(0);

  useEffect(() => {
    api<{ products: Product[] }>('/api/products?featured=true')
      .then((res) => setFeatured(res.products.slice(0, 6)))
      .catch(() => {});
    api<{ prices: MarketPrice[] }>('/api/market-prices')
      .then((res) => setPrices(res.prices))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setHeroOffset(Math.min(90, window.scrollY * 0.22));
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/explore?q=${encodeURIComponent(searchText.trim())}`);
  };

  const quickDemo = async (role: 'farmer' | 'buyer') => {
    const acc = meta?.demo_accounts.find((a) => a.role === role);
    if (!acc) return navigate('/auth');
    try {
      await demoLogin(acc.id);
      navigate('/dashboard');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const tickerItems = prices.length ? [...prices, ...prices] : [];
  const catList = meta?.categories || [];
  const catMarquee = catList.length ? [...catList, ...catList] : [];

  return (
    <div className="overflow-x-clip">
      {/* ==================== LIVING ANIMATED HERO ==================== */}
      <section className="relative overflow-hidden bg-[#0A2E19] text-white">
        {/* Parallax + Ken Burns Farm Sunrise */}
        <div
          className="absolute inset-0 will-change-transform"
          style={{ transform: `translate3d(0, ${heroOffset}px, 0)` }}
        >
          <img
            src="/images/hero-farmland.jpg"
            alt="Lush Indian farmland at sunrise"
            className="w-full h-full object-cover object-center opacity-75 animate-ken-burns"
          />
        </div>

        {/* Rich Forest Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0A2E19]/95 via-[#0A2E19]/75 to-[#0A2E19]/25" />

        {/* Animated Morning Sunbeam Sweep */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-y-20 right-0 w-1/2 bg-gradient-to-r from-transparent via-amber-200/20 to-transparent animate-sunbeam"
        />

        {/* Floating Golden Sunlight & Pollen Motes */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {POLLEN_MOTES.map((m, idx) => (
            <span
              key={idx}
              className="animate-pollen absolute rounded-full blur-[0.5px]"
              style={{
                left: m.left,
                bottom: m.bottom,
                width: `${m.size}px`,
                height: `${m.size}px`,
                backgroundColor: m.color,
                boxShadow: `0 0 12px ${m.color}`,
                animationDelay: m.delay,
                animationDuration: m.dur,
              }}
            />
          ))}
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-14 sm:pt-20 lg:pt-24 pb-20 sm:pb-24">
          <div className="max-w-2xl">
            <div className="animate-hero-in inline-flex items-center gap-2 rounded-full bg-white/12 backdrop-blur-md border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-100 mb-5">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
              </span>
              <Sprout className="w-3.5 h-3.5 text-amber-300 animate-leaf-sway" />
              {t('tagline')}
            </div>

            <h1 className="animate-hero-in-delay-1 text-3xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight leading-[1.08] text-white">
              {t('heroTitle')}
            </h1>

            <p className="animate-hero-in-delay-2 mt-4 text-sm sm:text-base lg:text-lg text-emerald-50/90 leading-relaxed max-w-xl">
              {t('heroSubtitle')}
            </p>

            {/* Instant Search Bar */}
            <form onSubmit={handleSearch} className="animate-hero-in-delay-2 mt-7 flex items-center gap-2 bg-white rounded-2xl p-1.5 shadow-2xl max-w-xl transition focus-within:ring-4 focus-within:ring-emerald-400/35">
              <Search className="w-5 h-5 text-stone-400 ml-2.5 shrink-0" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className="w-full py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none bg-transparent"
              />
              <VoiceSearchButton onResult={(txt) => { setSearchText(txt); navigate(`/explore?q=${encodeURIComponent(txt)}`); }} className="w-10 h-10 shrink-0" />
              <button
                type="submit"
                className="btn-shine px-4 sm:px-5 py-2.5 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-sm font-bold transition shrink-0 cursor-pointer active:scale-95"
              >
                {t('searchBtn')}
              </button>
            </form>

            {/* Primary CTA Row with Shine & Glow Pulse */}
            <div className="animate-hero-in-delay-3 mt-5 flex flex-wrap items-center gap-3">
              {user ? (
                <Link
                  to={user.role === 'admin' ? '/admin' : '/dashboard'}
                  className="btn-shine animate-glow-pulse inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0A2E19] text-sm font-extrabold transition hover:scale-[1.03] active:scale-95"
                >
                  {user.role === 'admin' ? t('openAdminPanel') : t('openDashboard')} <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => quickDemo('farmer')}
                    className="btn-shine animate-glow-pulse inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0A2E19] text-sm font-extrabold transition cursor-pointer hover:scale-[1.03] active:scale-95"
                  >
                    {t('tryFarmerApp')} <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => quickDemo('buyer')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-sm font-bold transition cursor-pointer hover:scale-[1.02] active:scale-95"
                  >
                    {t('tryBuyerPortal')}
                  </button>
                </>
              )}
              {canInstallPwa && (
                <button
                  type="button"
                  onClick={triggerInstallPwa}
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-emerald-950/60 border border-emerald-400/30 text-emerald-100 text-xs font-semibold hover:bg-emerald-950 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> {t('installApp')}
                </button>
              )}
            </div>

            {/* Animated KPI Stats Strip */}
            <div className="animate-hero-in-delay-3 mt-9 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-xl">
              <div className="rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 py-2.5 hover:bg-white/20 hover:-translate-y-1 transition duration-300">
                <div className="text-lg sm:text-xl font-extrabold text-white">
                  <CountUp target={meta?.stats.active_listings ?? 12} />
                </div>
                <div className="text-[11px] text-emerald-100/80">{t('statActiveLots')}</div>
              </div>
              <div className="rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 py-2.5 hover:bg-white/20 hover:-translate-y-1 transition duration-300">
                <div className="text-lg sm:text-xl font-extrabold text-white">
                  <CountUp target={meta?.stats.districts_covered ?? 8} />
                </div>
                <div className="text-[11px] text-emerald-100/80">{t('statDistricts')}</div>
              </div>
              <div className="rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 py-2.5 hover:bg-white/20 hover:-translate-y-1 transition duration-300">
                <div className="text-lg sm:text-xl font-extrabold text-white">
                  <CountUp target={meta?.stats.open_requirements ?? 3} />
                </div>
                <div className="text-[11px] text-emerald-100/80">{t('statOpenRfqs')}</div>
              </div>
              <div className="rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 py-2.5 hover:bg-white/20 hover:-translate-y-1 transition duration-300">
                <div className="text-lg sm:text-xl font-extrabold text-white">EN · हि · म</div>
                <div className="text-[11px] text-emerald-100/80">{t('statLanguages')}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Animated Rolling Wave Bottom Edge */}
        <div aria-hidden="true" className="absolute bottom-0 inset-x-0 overflow-hidden leading-none h-10 sm:h-12 pointer-events-none">
          <div className="flex w-[200%] h-full animate-wave-drift">
            <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="w-1/2 h-full fill-[#FAF9F5]">
              <path d="M0,60 C200,115 400,5 600,60 C800,115 1000,5 1200,60 L1200,120 L0,120 Z" />
            </svg>
            <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="w-1/2 h-full fill-[#FAF9F5]">
              <path d="M0,60 C200,115 400,5 600,60 C800,115 1000,5 1200,60 L1200,120 L0,120 Z" />
            </svg>
          </div>
        </div>
      </section>

      {/* ==================== LIVE SCROLLING MANDI TICKER ==================== */}
      {tickerItems.length > 0 && (
        <div className="bg-[#14532D] text-emerald-50 border-y border-emerald-800 overflow-hidden py-2.5">
          <div className="animate-marquee-fast flex items-center gap-8 px-4">
            {tickerItems.map((item, idx) => {
              const up = item.trend.length > 1 ? item.trend[item.trend.length - 1] >= item.trend[0] : true;
              return (
                <Link
                  key={`${item.id}-${idx}`}
                  to="/market-prices"
                  className="inline-flex items-center gap-2 text-xs font-semibold shrink-0 hover:text-amber-300 transition"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span className="text-emerald-200">{item.market_name}:</span>
                  <span className="font-bold text-white">{localizeText(lang, item.crop_name)}</span>
                  <span className="font-extrabold text-amber-300">{formatINR(item.modal_price)}/{localizeUnit(lang, item.unit)}</span>
                  <span className={up ? 'text-emerald-300' : 'text-orange-300'}>{up ? '▲' : '▼'}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== AUTO-SCROLLING CATEGORIES MARQUEE ==================== */}
      {catMarquee.length > 0 && (
        <Reveal direction="scale" className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
          <div className="card-surface p-3 overflow-hidden">
            <div className="animate-marquee gap-3">
              {catMarquee.map((cat, idx) => (
                <Link
                  key={`${cat.id}-${idx}`}
                  to={`/explore?category=${cat.slug}`}
                  className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#FAF9F5] hover:bg-emerald-50 border border-stone-200 hover:border-emerald-400 transition shrink-0 hover:-translate-y-1 hover:shadow-md"
                >
                  <img src={cat.image_url} alt={cat.name_en} className="w-9 h-9 rounded-lg object-cover" />
                  <div className="leading-tight">
                    <div className="text-xs font-bold text-stone-900">
                      {lang === 'hi' ? cat.name_hi : lang === 'mr' ? cat.name_mr : cat.name_en}
                    </div>
                    <div className="text-[10px] text-stone-500">{t('autoExp')} {cat.default_expiry_days}d</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </Reveal>
      )}

      {/* ==================== FEATURED HARVEST LISTINGS ==================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12">
        <Reveal direction="left" className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">{t('freshListings')}</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#17201A] mt-0.5">
              {t('harvestLotsHeading')}
            </h2>
          </div>
          <Link to="/explore" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#14532D] hover:underline group">
            {t('exploreAllLots')} <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1.5" />
          </Link>
        </Reveal>
        <div className="grid gap-4 sm:gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((product, idx) => (
            <Reveal key={product.id} delayMs={idx * 80} direction={idx % 2 === 0 ? 'up' : 'scale'}>
              <ProductCard product={product} />
            </Reveal>
          ))}
        </div>
      </section>

      {/* ==================== CROP TRANSPARENCY EDITORIAL SPLIT ==================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14">
        <div className="card-surface overflow-hidden grid lg:grid-cols-2">
          <Reveal direction="left" className="relative min-h-[280px] lg:min-h-[430px] overflow-hidden">
            <img src="/images/farmer-story.jpg" alt="Farmer sharing dated crop updates" className="w-full h-full object-cover transition-transform duration-700 hover:scale-105" />
            <div className="animate-float-soft absolute bottom-4 left-4 right-4 sm:right-auto bg-white/95 backdrop-blur-md rounded-2xl p-4 border border-stone-200 shadow-2xl max-w-xs">
              <div className="flex items-center gap-2 text-xs font-bold text-[#14532D]">
                <BadgeCheck className="w-4 h-4" /> {t('datedCropTimeline')}
              </div>
              {/* Animated sweeping progress track */}
              <div className="mt-2.5 h-2 rounded-full bg-stone-200 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-[#14532D] via-[#22C55E] to-amber-500 animate-progress-sweep" />
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-stone-600">
                <span>{t('stagePlanted')}</span>
                <span>{t('stageGrowing')}</span>
                <span>{t('stageFlowering')}</span>
                <span className="text-amber-700 font-bold">{t('stageReady')}</span>
              </div>
            </div>
          </Reveal>
          <Reveal direction="right" className="p-6 sm:p-10 flex flex-col justify-center">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-700">{t('builtForAgri')}</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#17201A] mt-2 leading-tight">
              {t('knowTheFarmTitle')}
            </h2>
            <p className="text-sm sm:text-base text-stone-600 mt-3 leading-relaxed">
              {t('knowTheFarmDesc')}
            </p>
            <div className="grid sm:grid-cols-2 gap-3.5 mt-6">
              {[
                { icon: MapPin, title: t('feat1Title'), desc: t('feat1Desc') },
                { icon: MessageSquareMore, title: t('feat2Title'), desc: t('feat2Desc') },
                { icon: ShieldCheck, title: t('feat3Title'), desc: t('feat3Desc') },
                { icon: Globe2, title: t('feat4Title'), desc: t('feat4Desc') },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className="rounded-xl bg-[#FAF9F5] border border-stone-200 p-3.5 hover:border-emerald-400 hover:bg-emerald-50/50 hover:-translate-y-1 transition duration-300">
                    <Icon className="w-4 h-4 text-[#14532D] mb-1.5" />
                    <div className="text-sm font-bold text-stone-900">{feat.title}</div>
                    <div className="text-xs text-stone-600 mt-0.5 leading-relaxed">{feat.desc}</div>
                  </div>
                );
              })}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ==================== ROLE CARDS ==================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14">
        <Reveal direction="scale" className="text-center max-w-2xl mx-auto mb-8">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">{t('onePlatformEyebrow')}</span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#17201A] mt-1">
            {t('onePlatformHeading')}
          </h2>
        </Reveal>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Sprout, title: t('role1Title'), desc: t('role1Desc'), color: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
            { icon: Building2, title: t('role2Title'), desc: t('role2Desc'), color: 'bg-amber-50 text-amber-900 border-amber-200' },
            { icon: Truck, title: t('role3Title'), desc: t('role3Desc'), color: 'bg-sky-50 text-sky-900 border-sky-200' },
            { icon: Store, title: t('role4Title'), desc: t('role4Desc'), color: 'bg-stone-100 text-stone-900 border-stone-200' },
          ].map((card, i) => {
            const Icon = card.icon;
            return (
              <Reveal key={card.title} delayMs={i * 90} direction="up">
                <div className="card-surface card-hover p-5 flex flex-col h-full group">
                  <div className={`w-11 h-11 rounded-xl border flex items-center justify-center mb-3 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3 ${card.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-base text-[#17201A]">{card.title}</h3>
                  <p className="text-xs text-stone-600 mt-1.5 leading-relaxed flex-1">{card.desc}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* ==================== MARKET REFERENCE SNAPSHOT ==================== */}
      <Reveal className="max-w-7xl mx-auto px-4 sm:px-6 pt-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
          <div>
            <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-emerald-800">
              <TrendingUp className="w-3.5 h-3.5" /> {t('mandiRefs')}
            </span>
            <h2 className="text-2xl font-extrabold text-[#17201A] mt-0.5">{t('nearbyModalTrends')}</h2>
          </div>
          <Link to="/market-prices" className="text-sm font-bold text-[#14532D] hover:underline inline-flex items-center gap-1 group">
            {t('viewAllMarkets')} <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {prices.slice(0, 4).map((m, idx) => {
            const up = m.trend.length > 1 ? m.trend[m.trend.length - 1] >= m.trend[0] : true;
            return (
              <Reveal key={m.id} delayMs={idx * 70}>
                <div className="card-surface card-hover p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-stone-900">{localizeText(lang, m.crop_name)}</div>
                      <div className="text-xs text-stone-500">{m.market_name}</div>
                    </div>
                    <Sparkline data={m.trend} width={86} height={30} positive={up} />
                  </div>
                  <div className="flex items-baseline justify-between pt-2 border-t border-stone-100">
                    <div className="text-lg font-extrabold text-[#14532D]">
                      {formatINR(m.modal_price)}<span className="text-[11px] font-medium text-stone-500"> / {localizeUnit(lang, m.unit)}</span>
                    </div>
                    <span className="text-[10px] text-stone-500">{localizePlace(lang, m.district)}</span>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
        <p className="text-[11px] text-stone-500 mt-3">{t('referenceDisclaimer')}</p>
      </Reveal>

      {/* ==================== ANIMATED GRADIENT BOTTOM CTA ==================== */}
      <Reveal direction="scale" className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-4">
        <div className="animate-cta-gradient rounded-3xl bg-gradient-to-br from-[#14532D] via-[#1B7A43] to-[#0A2E19] text-white p-7 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-2xl">
          <div className="max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight">
              {t('bottomCtaTitle')}
            </h2>
            <p className="text-sm text-emerald-100/85 mt-2">
              {t('bottomCtaDesc')}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/auth" className="btn-shine inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0A2E19] font-extrabold text-sm transition hover:scale-[1.03]">
              <Users className="w-4 h-4" /> {t('openSignInDemo')}
            </Link>
            <Link to="/requirements" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white font-bold text-sm transition hover:scale-[1.02]">
              <ClipboardList className="w-4 h-4" /> {t('browseBuyerRfqs')}
            </Link>
          </div>
        </div>
      </Reveal>
    </div>
  );
}
