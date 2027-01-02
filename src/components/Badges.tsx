import { BadgeCheck, ShieldCheck, Sprout, Clock, Sparkles, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { statusLabel } from '../i18n';
import type { VerificationTier } from '../types';

export function VerificationBadge({ tier }: { tier?: VerificationTier }) {
  if (!tier || tier === 'unverified') return null;
  if (tier === 'business_verified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
        <ShieldCheck className="w-3 h-3" /> Business Verified
      </span>
    );
  }
  if (tier === 'community_verified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 border border-teal-200">
        <BadgeCheck className="w-3 h-3" /> Community Verified
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700 border border-stone-200">
      <BadgeCheck className="w-3 h-3" /> Phone OTP
    </span>
  );
}

export function ListingTypeBadge({ type }: { type: 'harvest_ready' | 'future_harvest' }) {
  const { t } = useApp();
  if (type === 'future_harvest') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50/95 px-2.5 py-1 text-[11px] font-bold text-amber-800 border border-amber-200 backdrop-blur-sm">
        <Clock className="w-3 h-3" /> {t('futureHarvest')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50/95 px-2.5 py-1 text-[11px] font-bold text-emerald-900 border border-emerald-200 backdrop-blur-sm">
      <Sprout className="w-3 h-3" /> {t('harvestReady')}
    </span>
  );
}

export function OrganicBadge({ claim, verified }: { claim: boolean; verified: boolean }) {
  const { t } = useApp();
  if (!claim) return null;
  if (verified) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#14532D] px-2 py-0.5 text-[10px] font-semibold text-emerald-50">
        <Sparkles className="w-2.5 h-2.5" /> {t('organicVerified')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 border border-amber-200">
      {t('organicUnverified')}
    </span>
  );
}

export function LocationTierChip({ tier }: { tier?: string }) {
  const { t } = useApp();
  if (!tier) return null;
  const labels: Record<string, { text: string; cls: string }> = {
    same_taluka: { text: t('sameTaluka'), cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    same_district: { text: t('sameDistrict'), cls: 'bg-teal-50 text-teal-800 border-teal-200' },
    same_state: { text: t('sameState'), cls: 'bg-stone-100 text-stone-700 border-stone-200' },
    other_state: { text: t('otherState'), cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  };
  const info = labels[tier];
  if (!info) return null;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${info.cls}`}>
      <MapPin className="w-2.5 h-2.5" /> {info.text}
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const { lang } = useApp();
  const toneMap: Record<string, string> = {
    active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    completed: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    accepted: 'bg-teal-50 text-teal-800 border-teal-200',
    partially_accepted: 'bg-amber-50 text-amber-800 border-amber-200',
    pending_confirmation: 'bg-amber-50 text-amber-800 border-amber-200',
    in_progress: 'bg-sky-50 text-sky-800 border-sky-200',
    ready_for_pickup: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dispatched: 'bg-blue-50 text-blue-800 border-blue-200',
    disputed: 'bg-red-50 text-red-800 border-red-200',
    rejected: 'bg-red-50 text-red-700 border-red-200',
    cancelled: 'bg-stone-100 text-stone-600 border-stone-200',
    expired: 'bg-orange-50 text-orange-800 border-orange-200',
    draft: 'bg-stone-100 text-stone-700 border-stone-200',
    sold: 'bg-emerald-900 text-emerald-50 border-emerald-900',
    archived: 'bg-stone-100 text-stone-500 border-stone-200',
    paid: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    full_paid: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    partial: 'bg-amber-50 text-amber-800 border-amber-200',
    processing: 'bg-sky-50 text-sky-800 border-sky-200',
    pending: 'bg-stone-100 text-stone-600 border-stone-200',
    refunded: 'bg-purple-50 text-purple-800 border-purple-200',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize whitespace-nowrap ${toneMap[status] || 'bg-stone-100 text-stone-700 border-stone-200'}`}>
      {statusLabel(lang, status)}
    </span>
  );
}
