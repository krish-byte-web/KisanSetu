import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import type { Product } from '../types';
import { ProductCard } from '../components/ProductCard';

export function WishlistPage() {
  const { user } = useApp();
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    api<{ items: Product[] }>('/api/wishlists')
      .then((res) => setItems(res.items))
      .finally(() => setLoading(false));
  }, [user?.id]);

  if (!user) {
    return (
      <div className="card-surface p-10 text-center max-w-md mx-auto">
        <h2 className="font-extrabold text-xl">Sign in to view your saved list</h2>
        <Link to="/auth" className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold">Sign In</Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A]">Saved Wishlist</h1>
        <p className="text-xs sm:text-sm text-stone-500">Quick access to harvest lots you are monitoring.</p>
      </div>
      {loading ? (
        <div className="h-64 card-surface animate-pulse bg-stone-100" />
      ) : items.length === 0 ? (
        <div className="card-surface p-10 text-center">
          <Heart className="w-8 h-8 text-stone-300 mx-auto mb-2" />
          <p className="text-sm text-stone-500">No saved produce yet.</p>
          <Link to="/explore" className="mt-3 inline-block px-4 py-2 rounded-xl bg-[#14532D] text-white text-xs font-bold">Explore Marketplace</Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onWishlistChange={(id, wished) => {
                if (!wished) setItems((prev) => prev.filter((item) => item.id !== id));
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
