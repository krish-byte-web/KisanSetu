import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Compass,
  Download,
  Heart,
  Home,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Package,
  Plus,
  Settings,
  ShieldAlert,
  Sprout,
  TrendingUp,
  User as UserIcon,
  WifiOff,
  ClipboardList,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatRelativeDate } from '../i18n';
import type { Lang } from '../types';

const TOP_LEVEL_TABS = new Set([
  '/explore',
  '/orders',
  '/messages',
  '/market-prices',
  '/farm',
  '/requirements',
  '/wishlist',
  '/settings',
]);

function BrandMark() {
  return (
    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#166534] to-[#0F3D21] border border-emerald-300/40 flex items-center justify-center shadow-sm shrink-0">
      <svg viewBox="0 0 36 36" className="w-5 h-5 animate-leaf-sway" aria-hidden="true">
        <path d="M18 29V11" stroke="#FAF9F5" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M18 22c-6 0-10-4-10-10 6 0 10 4 10 10Z" fill="#86EFAC" />
        <path d="M18 17c6.5 0 10.5-4 10.5-10.5-6.5 0-10.5 4-10.5 10.5Z" fill="#FBBF24" />
      </svg>
    </div>
  );
}

export function LangSwitch({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useApp();
  const opts: { code: Lang; label: string }[] = [
    { code: 'en', label: compact ? 'EN' : 'English' },
    { code: 'hi', label: compact ? 'हि' : 'हिन्दी' },
    { code: 'mr', label: compact ? 'म' : 'मराठी' },
  ];
  return (
    <div className="inline-flex rounded-xl bg-stone-100 p-0.5 border border-stone-200" role="group" aria-label="Language selector">
      {opts.map((opt) => (
        <button
          key={opt.code}
          type="button"
          onClick={() => {
            localStorage.setItem('ks_lang_manual', '1');
            setLang(opt.code);
          }}
          className={`px-2 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
            lang === opt.code ? 'bg-white text-[#14532D] shadow-xs' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { user, lang, t, online, logout, refreshUser, canInstallPwa, triggerInstallPwa } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const isLanding = location.pathname === '/';
  const isOnTopLevel = TOP_LEVEL_TABS.has(location.pathname);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [scrollPct, setScrollPct] = useState(0);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - doc.clientHeight;
      setScrollPct(total > 0 ? Math.min(100, (window.scrollY / total) * 100) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [location.pathname]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const openNotifs = async () => {
    setNotifOpen((v) => !v);
    if (!notifOpen && user) {
      try {
        const res = await api<{ notifications: any[] }>('/api/notifications');
        setNotifs(res.notifications || []);
      } catch {
        // ignore
      }
    }
  };

  const markAllRead = async () => {
    try {
      await api('/api/notifications/read-all', { method: 'POST' });
      setNotifs((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      refreshUser();
    } catch {
      // ignore
    }
  };

  const desktopLinks = user?.role === 'farmer'
    ? [
        { to: '/dashboard', label: t('home'), icon: LayoutDashboard },
        { to: '/explore', label: t('explore'), icon: Compass },
        { to: '/farm', label: t('myFarm'), icon: Sprout },
        { to: '/orders', label: t('orders'), icon: Package },
        { to: '/messages', label: t('messages'), icon: MessageSquare, badge: user.unread_messages },
        { to: '/market-prices', label: t('marketPrices'), icon: TrendingUp },
      ]
    : user?.role === 'buyer'
    ? [
        { to: '/dashboard', label: t('home'), icon: LayoutDashboard },
        { to: '/explore', label: t('explore'), icon: Compass },
        { to: '/requirements', label: t('requirements'), icon: ClipboardList },
        { to: '/orders', label: t('orders'), icon: Package },
        { to: '/messages', label: t('messages'), icon: MessageSquare, badge: user.unread_messages },
        { to: '/market-prices', label: t('marketPrices'), icon: TrendingUp },
      ]
    : user?.role === 'admin'
    ? [
        { to: '/admin', label: t('admin'), icon: ShieldAlert },
        { to: '/explore', label: t('explore'), icon: Compass },
        { to: '/orders', label: t('orders'), icon: Package },
        { to: '/market-prices', label: t('marketPrices'), icon: TrendingUp },
      ]
    : [
        { to: '/explore', label: t('explore'), icon: Compass },
        { to: '/requirements', label: t('requirements'), icon: ClipboardList },
        { to: '/market-prices', label: t('marketPrices'), icon: TrendingUp },
        { to: '/help', label: t('help'), icon: Settings },
      ];

  // Role-based 5-tab mobile bottom nav (fixes v1.0 missing Orders & Add confusion!)
  const mobileTabs = user?.role === 'farmer'
    ? [
        { to: '/dashboard', label: t('home'), icon: Home },
        { to: '/explore', label: t('explore'), icon: Compass },
        { to: '/add', label: t('add'), icon: Plus, center: true },
        { to: '/orders', label: t('orders'), icon: Package },
        { to: '/messages', label: t('messages'), icon: MessageSquare, badge: user.unread_messages },
      ]
    : user?.role === 'buyer'
    ? [
        { to: '/dashboard', label: t('home'), icon: Home },
        { to: '/explore', label: t('explore'), icon: Compass },
        { to: '/orders', label: t('orders'), icon: Package },
        { to: '/messages', label: t('messages'), icon: MessageSquare, badge: user.unread_messages },
        { to: '/settings', label: t('profile'), icon: UserIcon },
      ]
    : user?.role === 'admin'
    ? [
        { to: '/admin', label: t('admin'), icon: ShieldAlert },
        { to: '/explore', label: t('explore'), icon: Compass },
        { to: '/orders', label: t('orders'), icon: Package },
        { to: '/market-prices', label: t('marketPrices'), icon: TrendingUp },
        { to: '/settings', label: t('profile'), icon: UserIcon },
      ]
    : [
        { to: '/', label: t('home'), icon: Home },
        { to: '/explore', label: t('explore'), icon: Compass },
        { to: '/market-prices', label: 'Prices', icon: TrendingUp },
        { to: '/requirements', label: 'RFQs', icon: ClipboardList },
        { to: '/auth', label: t('signIn'), icon: UserIcon },
      ];

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip flex flex-col bg-[#FAF9F5]">
      {!online && (
        <div className="bg-amber-700 text-white text-xs font-medium px-4 py-2 text-center flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5" />
          {t('offlineBanner')}
        </div>
      )}

      {/* Responsive Sticky Header */}
      <header className="sticky top-0 z-40 w-full bg-[#FAF9F5]/92 backdrop-blur-md border-b border-[#E7E5DC]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3 min-w-0">
          <Link to={user ? (user.role === 'admin' ? '/admin' : '/') : '/'} className="flex items-center gap-2.5 shrink-0">
            <BrandMark />
            <div className="leading-tight">
              <div className="font-extrabold text-[17px] tracking-tight text-[#14532D]">{t('brand')}</div>
              <div className="hidden sm:block text-[10px] font-medium text-stone-500 -mt-0.5">{t('brandSub')}</div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
            {desktopLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  replace={isOnTopLevel}
                  className={({ isActive }) =>
                    `relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition ${
                      isActive
                        ? 'bg-[#14532D]/10 text-[#14532D]'
                        : 'text-stone-600 hover:text-[#14532D] hover:bg-stone-100'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                  {item.badge ? (
                    <span className="ml-0.5 min-w-[18px] h-[18px] rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center px-1">
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </nav>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2">
            <LangSwitch compact />

            {canInstallPwa && (
              <button
                type="button"
                onClick={triggerInstallPwa}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> {t('installApp')}
              </button>
            )}

            {user?.role === 'farmer' && (
              <Link
                to="/add"
                className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-[#14532D] hover:bg-[#166534] text-white transition"
              >
                <Plus className="w-4 h-4" /> {t('addListing')}
              </Link>
            )}

            {user?.role === 'buyer' && (
              <Link
                to="/wishlist"
                aria-label="Wishlist"
                className="hidden sm:inline-flex w-9 h-9 rounded-xl items-center justify-center text-stone-600 hover:bg-stone-100 hover:text-red-600 transition"
              >
                <Heart className="w-4 h-4" />
              </Link>
            )}

            {user ? (
              <>
                <div className="relative" ref={notifRef}>
                  <button
                    type="button"
                    onClick={openNotifs}
                    aria-label="Notifications"
                    className="relative w-9 h-9 rounded-xl flex items-center justify-center text-stone-700 hover:bg-stone-100 transition cursor-pointer"
                  >
                    <Bell className="w-[18px] h-[18px]" />
                    {user.unread_notifications ? (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-600 ring-2 ring-[#FAF9F5]" />
                    ) : null}
                  </button>
                  {notifOpen && (
                    <div className="absolute right-0 mt-2 w-80 max-w-[90vw] card-surface shadow-xl z-50 overflow-hidden">
                      <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100">
                        <span className="font-bold text-sm">{t('notificationsTitle')}</span>
                        <button type="button" onClick={markAllRead} className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer">
                          {t('markAllRead')}
                        </button>
                      </div>
                      <div className="max-h-80 overflow-y-auto divide-y divide-stone-100">
                        {notifs.length === 0 ? (
                          <div className="p-6 text-center text-xs text-stone-500">{t('allCaughtUp')}</div>
                        ) : (
                          notifs.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                if (n.link) navigate(n.link);
                              }}
                              className={`w-full text-left px-4 py-3 hover:bg-stone-50 transition cursor-pointer ${n.is_read ? '' : 'bg-emerald-50/40'}`}
                            >
                              <div className="text-xs font-bold text-[#17201A]">{n.title}</div>
                              <div className="text-xs text-stone-600 mt-0.5 line-clamp-2">{n.body}</div>
                              <div className="text-[10px] text-stone-400 mt-1">{formatRelativeDate(n.created_at)}</div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <Link
                  to="/settings"
                  className="inline-flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-xl border border-stone-200 bg-white hover:border-emerald-300 transition"
                >
                  <div className="w-7 h-7 rounded-lg bg-emerald-900 text-emerald-50 text-xs font-bold flex items-center justify-center shrink-0">
                    {user.full_name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="hidden md:block text-left leading-tight">
                    <div className="text-xs font-bold text-stone-900 max-w-[110px] truncate">{user.full_name}</div>
                    <div className="text-[10px] text-stone-500 capitalize">
                      {user.role === 'buyer' && user.buyer_type ? user.buyer_type : user.role}
                    </div>
                  </div>
                </Link>

                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    navigate('/');
                  }}
                  title={t('signOut')}
                  aria-label={t('signOut')}
                  className="hidden sm:inline-flex w-9 h-9 rounded-xl items-center justify-center text-stone-500 hover:bg-red-50 hover:text-red-700 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                className="inline-flex items-center px-3.5 py-2 rounded-xl text-sm font-semibold bg-[#14532D] hover:bg-[#166534] text-white transition whitespace-nowrap"
              >
                {t('signIn')}
              </Link>
            )}
          </div>
        </div>
        {/* Mobile/Tablet Quick Links Strip (surfaces Market Prices, My Farm, Buyer Needs, Saved on every screen) */}
        {(user?.role === 'farmer' || user?.role === 'buyer') && (
          <div className="lg:hidden w-full min-w-0 border-t border-[#E7E5DC]/80 bg-[#FAF9F5]/95">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-3 py-1.5 min-w-0">
              {(user.role === 'farmer'
                ? [
                    { to: '/market-prices', label: t('marketPrices'), icon: TrendingUp },
                    { to: '/farm', label: t('myFarm'), icon: Sprout },
                    { to: '/requirements', label: t('requirements'), icon: ClipboardList },
                    { to: '/settings', label: t('settings'), icon: Settings },
                  ]
                : [
                    { to: '/market-prices', label: t('marketPrices'), icon: TrendingUp },
                    { to: '/requirements', label: t('requirements'), icon: ClipboardList },
                    { to: '/wishlist', label: t('wishlist'), icon: Heart },
                    { to: '/settings', label: t('settings'), icon: Settings },
                  ]
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    replace={isOnTopLevel}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 whitespace-nowrap transition ${
                        isActive
                          ? 'bg-[#14532D] text-white border-[#14532D]'
                          : 'bg-white text-stone-700 border-stone-200 hover:border-emerald-300'
                      }`
                    }
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}

        {/* Animated Reading / Scroll Progress Bar */}
        <div className="h-[2.5px] w-full bg-transparent overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#14532D] via-[#22C55E] to-[#D97706] transition-[width] duration-150 ease-out"
            style={{ width: `${scrollPct}%` }}
          />
        </div>
      </header>

      {/* Main Content Area */}
      <main key={location.pathname} className={`flex-1 w-full min-w-0 overflow-x-clip animate-page-enter ${isLanding ? '' : 'max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6'} pb-24 lg:pb-10`}>
        {children}
      </main>

      {/* Footer on Website Landing Page */}
      {isLanding && (
        <footer className="bg-[#0A2E19] text-emerald-50/90 mt-12 pb-24 lg:pb-0">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid gap-8 md:grid-cols-4">
            <div className="md:col-span-2">
              <div className="flex items-center gap-2.5 mb-3">
                <BrandMark />
                <span className="text-xl font-extrabold text-white">{t('brand')}</span>
              </div>
              <p className="text-sm text-emerald-100/75 max-w-md leading-relaxed">
                {t('tagline')}. {t('footerDesc')}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={triggerInstallPwa}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0A2E19] text-xs font-bold cursor-pointer transition"
                >
                  <Download className="w-3.5 h-3.5" /> {t('installApp')} (Android / iOS / Desktop)
                </button>
              </div>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300 mb-3">{t('footerPlatform')}</h3>
              <ul className="space-y-2 text-sm text-emerald-100/80">
                <li><Link to="/explore" className="hover:text-white">{t('footerMarketplace')}</Link></li>
                <li><Link to="/market-prices" className="hover:text-white">{t('footerMandi')}</Link></li>
                <li><Link to="/requirements" className="hover:text-white">{t('footerRfq')}</Link></li>
                <li><Link to="/auth" className="hover:text-white">{t('footerAuth')}</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300 mb-3">{t('footerSafeguards')}</h3>
              <ul className="space-y-2 text-sm text-emerald-100/80">
                <li><Link to="/help" className="hover:text-white">{t('footerHelp')}</Link></li>
                <li><Link to="/settings" className="hover:text-white">{t('footerPrivacy')}</Link></li>
                <li>{t('footerMask')}</li>
                <li>{t('footerPayVerify')}</li>
              </ul>
            </div>
          </div>
          <div className="border-t border-white/10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row gap-2 items-center justify-between text-xs text-emerald-100/60">
              <span>{t('footerCopy')}</span>
              <span>{t('interfaceLanguage')}: {lang === 'hi' ? 'हिन्दी' : lang === 'mr' ? 'मराठी' : 'English'} · PWA</span>
            </div>
          </div>
        </footer>
      )}

      {/* Role-Based Mobile/Tablet Bottom Navigation */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E7E5DC] safe-pb"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 items-center max-w-lg mx-auto h-16 px-1">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            if ((tab as any).center) {
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className="flex flex-col items-center justify-center -mt-4"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#14532D] text-white flex items-center justify-center shadow-lg border-4 border-[#FAF9F5]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-bold text-[#14532D] mt-0.5">{tab.label}</span>
                </NavLink>
              );
            }
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.to === '/'}
                replace={isOnTopLevel}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center py-1.5 min-h-[44px] transition ${
                    isActive ? 'text-[#14532D] font-bold' : 'text-stone-500 font-medium'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] mt-0.5 truncate max-w-full px-1">{tab.label}</span>
                {(tab as any).badge ? (
                  <span className="absolute top-1 right-4 min-w-[16px] h-[16px] rounded-full bg-amber-600 text-white text-[9px] font-bold flex items-center justify-center px-1">
                    {(tab as any).badge}
                  </span>
                ) : null}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
