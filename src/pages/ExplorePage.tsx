import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Filter, Search, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import type { Product } from '../types';
import { ProductCard } from '../components/ProductCard';
import { VoiceSearchButton } from '../components/VoiceSearchButton';
import { ALL_INDIAN_STATES, getDistrictsForState, getTalukasForDistrict } from '../data/indiaLocations';

export function ExplorePage() {
  const { meta, lang, t } = useApp();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [category, setCategory] = useState(params.get('category') || '');
  const [stateFilter, setStateFilter] = useState(params.get('state') || '');
  const [district, setDistrict] = useState(params.get('district') || '');
  const [taluka, setTaluka] = useState(params.get('taluka') || '');
  const [listingType, setListingType] = useState(params.get('listing_type') || '');
  const [organicOnly, setOrganicOnly] = useState(params.get('organic_verified') === 'true');
  const [sort, setSort] = useState(params.get('sort') || 'nearby');
  const [showFilters, setShowFilters] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const districts = stateFilter
    ? getDistrictsForState(stateFilter)
    : Array.from(new Set([...(getDistrictsForState('Maharashtra')), ...(meta?.locations || []).map((l) => l.district)]));
  const talukas = district ? getTalukasForDistrict(district) : [];

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const sp = new URLSearchParams();
      if (q.trim()) sp.set('q', q.trim());
      if (category) sp.set('category', category);
      if (stateFilter) sp.set('state', stateFilter);
      if (district) sp.set('district', district);
      if (taluka) sp.set('taluka', taluka);
      if (listingType) sp.set('listing_type', listingType);
      if (organicOnly) sp.set('organic_verified', 'true');
      if (sort) sp.set('sort', sort);
      try {
        const res = await api<{ products: Product[] }>(`/api/products?${sp.toString()}`);
        setProducts(res.products);
      } catch {
        setProducts([]);
      } finally {
        setLoading(false);
      }
    };
    const timer = setTimeout(load, 150);
    return () => clearTimeout(timer);
  }, [q, category, stateFilter, district, taluka, listingType, organicOnly, sort]);

  const clearAll = () => {
    setQ('');
    setCategory('');
    setStateFilter('');
    setDistrict('');
    setTaluka('');
    setListingType('');
    setOrganicOnly(false);
    setSort('nearby');
    setParams({});
  };

  const activeFilterCount = [category, stateFilter, district, taluka, listingType, organicOnly ? '1' : ''].filter(Boolean).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A]">{t('explore')}</h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">{t('exploreSub')}</p>
        </div>
        <span className="text-xs font-semibold text-stone-500">{loading ? '...' : `${products.length} ${t('activeLotsCount')}`}</span>
      </div>

      {/* Search + Quick Filter Bar */}
      <div className="card-surface p-3 sm:p-4 space-y-3">
        <div className="flex gap-2">
          <div className="flex-1 flex items-center gap-2 rounded-xl border border-stone-200 bg-[#FAF9F5] px-3 focus-within:border-[#14532D] focus-within:bg-white">
            <Search className="w-4 h-4 text-stone-400 shrink-0" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full py-2.5 text-sm bg-transparent outline-none"
            />
            {q && (
              <button type="button" onClick={() => setQ('')} className="text-stone-400 hover:text-stone-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            )}
            <VoiceSearchButton onResult={(txt) => setQ(txt)} className="w-8 h-8" />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition cursor-pointer shrink-0 ${
              showFilters || activeFilterCount > 0
                ? 'bg-[#14532D] text-white border-[#14532D]'
                : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">{t('filtersBtn')}</span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-amber-400 text-[#0A2E19] text-[10px] font-extrabold px-1.5 py-0.2">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Category Pills */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setCategory('')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition shrink-0 cursor-pointer ${
              !category ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
            }`}
          >
            {t('allCategories')}
          </button>
          {(meta?.categories || []).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.slug)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition shrink-0 cursor-pointer ${
                category === cat.slug ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              {lang === 'hi' ? cat.name_hi : lang === 'mr' ? cat.name_mr : cat.name_en}
            </button>
          ))}
        </div>

        {/* Expandable Filter Grid */}
        {showFilters && (
          <div className="pt-3 border-t border-stone-100 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end animate-page-enter">
            <div>
              <label className="block text-[11px] font-bold text-stone-600 mb-1">{t('stateLabel')}</label>
              <select
                value={stateFilter}
                onChange={(e) => { setStateFilter(e.target.value); setDistrict(''); setTaluka(''); }}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-sm outline-none"
              >
                <option value="">{t('allStatesOpt')}</option>
                {ALL_INDIAN_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-stone-600 mb-1">{t('districtLabel')}</label>
              <select
                value={district}
                onChange={(e) => { setDistrict(e.target.value); setTaluka(''); }}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-sm outline-none"
              >
                <option value="">{t('allDistrictsOpt')}</option>
                {districts.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-stone-600 mb-1">{t('talukaLabel')}</label>
              <select
                value={taluka}
                onChange={(e) => setTaluka(e.target.value)}
                disabled={!district}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-sm outline-none disabled:bg-stone-100"
              >
                <option value="">{t('allTalukasOpt')}</option>
                {talukas.map((tk) => <option key={tk} value={tk}>{tk}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-stone-600 mb-1">{t('harvestStatusLabel')}</label>
              <select
                value={listingType}
                onChange={(e) => setListingType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-sm outline-none"
              >
                <option value="">{t('allLotsOpt')}</option>
                <option value="harvest_ready">{t('harvestReady')}</option>
                <option value="future_harvest">{t('futureHarvest')}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-stone-600 mb-1">{t('sortByLabel')}</label>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-sm outline-none"
              >
                <option value="nearby">{t('sortNearby')}</option>
                <option value="price_asc">{t('sortPriceAsc')}</option>
                <option value="price_desc">{t('sortPriceDesc')}</option>
                <option value="newest">{t('sortNewest')}</option>
                <option value="popular">{t('sortPopular')}</option>
              </select>
            </div>
            <div className="flex items-center justify-between gap-2 pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={organicOnly}
                  onChange={(e) => setOrganicOnly(e.target.checked)}
                  className="rounded accent-[#14532D] w-4 h-4"
                />
                {t('organicVerified')}
              </label>
              {activeFilterCount > 0 && (
                <button type="button" onClick={clearAll} className="text-xs font-bold text-red-700 hover:underline cursor-pointer">
                  {t('resetBtn')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="card-surface h-80 animate-pulse bg-stone-100" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="card-surface p-10 text-center">
          <Filter className="w-8 h-8 text-stone-400 mx-auto mb-2" />
          <h3 className="font-bold text-lg text-stone-800">{t('noResultsTitle')}</h3>
          <p className="text-sm text-stone-500 mt-1">{t('noResultsDesc')}</p>
          <button type="button" onClick={clearAll} className="mt-4 px-4 py-2 rounded-xl bg-[#14532D] text-white text-sm font-semibold cursor-pointer">
            {t('clearFiltersBtn')}
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
