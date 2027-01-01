import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Lock, MapPin, Phone, Star } from 'lucide-react';
import { api } from '../lib/api';
import { VerificationBadge } from '../components/Badges';
import { ProductCard } from '../components/ProductCard';
import type { Product } from '../types';

export function PublicProfilePage({ kind }: { kind: 'farmer' | 'buyer' }) {
  const { id } = useParams();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    api(`/api/${kind === 'farmer' ? 'farmers' : 'buyers'}/${id}`)
      .then(setData)
      .catch(() => setData(null));
  }, [id, kind]);

  if (!data) return <div className="card-surface p-10 text-center text-sm text-stone-500">Loading profile...</div>;

  const profile = kind === 'farmer' ? data.farmer : data.buyer;

  return (
    <div className="space-y-6">
      <div className="card-surface p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#14532D] text-white text-2xl font-extrabold flex items-center justify-center shrink-0">
            {(profile.business_name || profile.full_name || 'U').slice(0, 1).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#17201A]">{profile.business_name || profile.full_name}</h1>
              <VerificationBadge tier={profile.verification_tier} />
            </div>
            <div className="text-xs text-stone-500 flex items-center gap-1.5 mt-1">
              <MapPin className="w-3.5 h-3.5 text-emerald-700" />
              {profile.village ? `${profile.village}, ` : ''}{profile.taluka}, {profile.district}, {profile.state}
            </div>
            <div className="text-xs text-stone-600 mt-1 inline-flex items-center gap-1">
              {profile.phone_revealed ? <Phone className="w-3.5 h-3.5 text-emerald-700" /> : <Lock className="w-3.5 h-3.5 text-stone-400" />}
              {profile.mobile_masked} {profile.phone_revealed ? '(Revealed via accepted order)' : '(Masked for privacy)'}
            </div>
          </div>
        </div>
        <div className="flex gap-4 text-center">
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2">
            <div className="text-lg font-extrabold text-amber-900 flex items-center justify-center gap-1">
              <Star className="w-4 h-4 fill-amber-400 text-amber-500" /> {Number(profile.rating_avg || 0).toFixed(1)}
            </div>
            <div className="text-[10px] text-stone-600">{profile.rating_count} reviews</div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2">
            <div className="text-lg font-extrabold text-[#14532D]">{profile.completed_orders}</div>
            <div className="text-[10px] text-stone-600">Completed</div>
          </div>
        </div>
      </div>

      {profile.bio && (
        <div className="card-surface p-5 text-sm text-stone-700">{profile.bio}</div>
      )}

      {kind === 'farmer' && (
        <section className="space-y-3">
          <h2 className="font-extrabold text-lg">Active Produce Lots</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(data.listings as Product[]).map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      <section className="card-surface p-5 space-y-3">
        <h2 className="font-extrabold text-lg">Verified Order Reviews</h2>
        {(data.reviews || []).length === 0 ? (
          <p className="text-sm text-stone-500">No verified reviews yet.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {data.reviews.map((r: any) => (
              <div key={r.id} className="rounded-xl bg-[#FAF9F5] border border-stone-200 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-stone-900">{r.reviewer_name}</span>
                  <span className="text-xs font-bold text-amber-700">★ {r.rating}/5</span>
                </div>
                <p className="text-xs text-stone-700 mt-1">{r.comment}</p>
                <div className="text-[10px] text-stone-400 mt-1">Verified order: {r.snapshot_title}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
