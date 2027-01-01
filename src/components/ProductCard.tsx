import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Heart, MapPin, MessageCircle, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatINR, localizePlace, localizeProductTitle, localizeText, localizeUnit } from '../i18n';
import type { Product } from '../types';
import { ListingTypeBadge, LocationTierChip, OrganicBadge } from './Badges';

export function ProductCard({ product, onWishlistChange }: { product: Product; onWishlistChange?: (id: number, wished: boolean) => void }) {
  const { user, lang, notify, t, lowData } = useApp();
  const [wished, setWished] = useState(Boolean(product.is_wishlisted));
  const [pop, setPop] = useState(false);

  const toggleWish = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      notify('Sign in to save produce to your wishlist.', 'info');
      return;
    }
    try {
      const res = await api<{ wishlisted: boolean }>('/api/wishlists/toggle', {
        method: 'POST',
        body: JSON.stringify({ product_id: product.id }),
      });
      setWished(res.wishlisted);
      setPop(false);
      requestAnimationFrame(() => setPop(true));
      onWishlistChange?.(product.id, res.wishlisted);
      notify(res.wishlisted ? 'Saved to wishlist' : 'Removed from wishlist', 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <article className="card-surface card-hover overflow-hidden flex flex-col group min-w-0">
      <Link to={`/products/${product.id}`} className="card-sheen relative block aspect-[4/3] bg-stone-100 overflow-hidden">
        <img
          src={product.primary_image}
          alt={product.title}
          loading={lowData ? 'lazy' : 'eager'}
          className="w-full h-full object-cover group-hover:scale-[1.07] transition-transform duration-500 ease-out"
        />
        <div className="absolute inset-x-0 top-0 p-2.5 flex items-start justify-between gap-2">
          <ListingTypeBadge type={product.listing_type} />
          <button
            type="button"
            onClick={toggleWish}
            aria-label="Save to wishlist"
            className={`w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-md border transition cursor-pointer active:scale-90 ${
              pop ? 'animate-heart-pop' : ''
            } ${
              wished ? 'bg-red-500 text-white border-red-500' : 'bg-white/90 text-stone-700 border-white/60 hover:bg-white'
            }`}
          >
            <Heart className={`w-4 h-4 ${wished ? 'fill-current' : ''}`} />
          </button>
        </div>
        {product.organic_claim && (
          <div className="absolute bottom-2.5 left-2.5">
            <OrganicBadge claim={product.organic_claim} verified={product.organic_verified} />
          </div>
        )}
      </Link>

      <div className="p-3.5 sm:p-4 flex flex-col flex-1">
        <div className="flex items-start justify-between gap-2 mb-1">
          <Link to={`/products/${product.id}`} className="font-bold text-[15px] leading-snug text-[#17201A] group-hover:text-[#14532D] line-clamp-2">
            {localizeProductTitle(lang, product)}
          </Link>
        </div>

        <div className="flex items-center flex-wrap gap-1.5 text-xs text-stone-500 mb-2.5">
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            {product.taluka ? `${localizePlace(lang, product.taluka)}, ` : ''}{localizePlace(lang, product.district)}
          </span>
          {product.location_tier && <LocationTierChip tier={product.location_tier} />}
        </div>

        <div className="flex items-baseline justify-between gap-2 mt-auto pt-2.5 border-t border-stone-100">
          <div>
            <div className="text-lg font-extrabold text-[#14532D] leading-none">
              {formatINR(product.expected_price)}
              <span className="text-xs font-medium text-stone-500 ml-1">/ {localizeUnit(lang, product.unit)}</span>
            </div>
            <div className="text-[11px] text-stone-500 mt-1">
              {product.unreserved_qty} {localizeUnit(lang, product.unit)} {t('availLabel')} · {t('minLabel')} {product.min_order_qty} {localizeUnit(lang, product.unit)}
            </div>
          </div>
          {product.negotiable && (
            <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full shrink-0">
              {t('negotiable')}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-stone-500 mt-2.5">
          <span className="truncate font-medium text-stone-700">
            {product.farmer_name || 'Farmer'}
            {product.farmer_rating ? (
              <span className="inline-flex items-center gap-0.5 ml-1.5 text-amber-700 font-semibold">
                <Star className="w-3 h-3 fill-amber-400 text-amber-500" /> {Number(product.farmer_rating).toFixed(1)}
              </span>
            ) : null}
          </span>
          <span className="inline-flex items-center gap-1 shrink-0">
            <Calendar className="w-3 h-3" />
            {product.listing_type === 'future_harvest' && product.expected_harvest_date
              ? `${t('estLabel')} ${new Date(product.expected_harvest_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
              : localizeText(lang, product.freshness_note)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-3">
          <Link
            to={`/products/${product.id}`}
            className="text-center text-xs font-semibold py-2 px-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 transition min-h-[38px] flex items-center justify-center"
          >
            {t('viewDetails')}
          </Link>
          <Link
            to={`/products/${product.id}?action=enquire`}
            className="text-center text-xs font-semibold py-2 px-2.5 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white transition min-h-[38px] flex items-center justify-center gap-1"
          >
            <MessageCircle className="w-3.5 h-3.5" /> {t('enquireBtn')}
          </Link>
        </div>
      </div>
    </article>
  );
}
