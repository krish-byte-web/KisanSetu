import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../lib/api';
import { translate } from '../i18n';
import { applyDomTranslation, startAutoTranslator } from '../lib/autoTranslate';
import type { Category, DemoAccount, Lang, LocationEntry, User } from '../types';

interface MetaData {
  categories: Category[];
  locations: LocationEntry[];
  units: Record<string, { label: string; base: string; factor: number }>;
  stats: {
    active_listings: number;
    verified_farmers: number;
    districts_covered: number;
    completed_orders: number;
    open_requirements: number;
  };
  demo_accounts: DemoAccount[];
}

interface ToastMsg {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface AppCtxValue {
  user: User | null;
  authLoading: boolean;
  meta: MetaData | null;
  lang: Lang;
  setLang: (l: Lang) => void;
  lowData: boolean;
  setLowData: (v: boolean) => void;
  online: boolean;
  t: (key: string) => string;
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
  refreshUser: () => Promise<User | null>;
  refreshMeta: () => Promise<void>;
  logout: () => Promise<void>;
  setSessionUser: (user: User, token?: string) => void;
  demoLogin: (userId: number) => Promise<User>;
  canInstallPwa: boolean;
  triggerInstallPwa: () => Promise<void>;
}

const AppContext = createContext<AppCtxValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [meta, setMeta] = useState<MetaData | null>(null);
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem('ks_lang');
    return saved === 'hi' || saved === 'mr' ? saved : 'en';
  });
  const [lowData, setLowDataState] = useState<boolean>(() => localStorage.getItem('ks_low_data') === '1');
  const [online, setOnline] = useState<boolean>(navigator.onLine);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((item) => item.id !== id)), 3800);
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem('ks_lang', l);
    document.documentElement.lang = l === 'hi' ? 'hi-IN' : l === 'mr' ? 'mr-IN' : 'en-IN';
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-IN';
    const stop = startAutoTranslator(() => lang);
    const tmr = setTimeout(() => applyDomTranslation(document.body, lang), 120);
    return () => {
      clearTimeout(tmr);
      stop();
    };
  }, [lang]);

  const setLowData = useCallback((v: boolean) => {
    setLowDataState(v);
    localStorage.setItem('ks_low_data', v ? '1' : '0');
    document.body.classList.toggle('low-data', v);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('low-data', lowData);
  }, [lowData]);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstall);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstall);
    };
  }, []);

  const refreshMeta = useCallback(async () => {
    try {
      const data = await api<MetaData>('/api/meta');
      setMeta(data);
    } catch {
      // ignore offline
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api<{ user: User | null }>('/api/auth/me');
      setUser(data.user);
      return data.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMeta();
    refreshUser();
  }, [refreshMeta, refreshUser]);

  // Real-time SSE listener for notifications/badges
  useEffect(() => {
    if (!user) return;
    const token = getToken();
    const qs = token ? `?token=${encodeURIComponent(token)}` : '';
    const es = new EventSource(`/api/stream${qs}`);
    const bump = () => {
      refreshUser();
      window.dispatchEvent(new CustomEvent('ks:realtime'));
    };
    const onReqPosted = (ev: MessageEvent) => {
      refreshUser();
      refreshMeta();
      window.dispatchEvent(new CustomEvent('ks:realtime', { detail: { type: 'requirement_posted' } }));
      try {
        const d = JSON.parse(ev.data || '{}');
        if (d?.title && d.buyer_id !== user.id && user.role === 'farmer') {
          notify(`New demand: ${d.title} (${d.quantity} ${d.unit})`, 'info');
        }
      } catch {
        // ignore parse error
      }
    };
    es.addEventListener('chat_message', bump);
    es.addEventListener('order_update', bump);
    es.addEventListener('requirement_posted', onReqPosted as EventListener);
    return () => es.close();
  }, [user?.id, user?.role, refreshUser, refreshMeta, notify]);

  const setSessionUser = useCallback((u: User, token?: string) => {
    if (token) setToken(token);
    setUser(u);
    if (u.preferred_language && !localStorage.getItem('ks_lang_manual')) {
      setLangState(u.preferred_language);
    }
  }, []);

  const demoLogin = useCallback(async (userId: number) => {
    const res = await api<{ token: string; user: User }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ user_id: userId }),
    });
    setToken(res.token);
    const full = await refreshUser();
    notify(`Signed in as ${res.user.full_name}`, 'success');
    return full || res.user;
  }, [refreshUser, notify]);

  const logout = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setToken('');
    setUser(null);
    notify('Signed out safely.', 'info');
  }, [notify]);

  const triggerInstallPwa = useCallback(async () => {
    if (!deferredPrompt) {
      notify('Use your browser menu → "Add to Home Screen" / "Install App".', 'info');
      return;
    }
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  }, [deferredPrompt, notify]);

  const t = useCallback((key: string) => translate(lang, key), [lang]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        meta,
        lang,
        setLang,
        lowData,
        setLowData,
        online,
        t,
        notify,
        refreshUser,
        refreshMeta,
        logout,
        setSessionUser,
        demoLogin,
        canInstallPwa: Boolean(deferredPrompt),
        triggerInstallPwa,
      }}
    >
      {children}
      {/* Floating Toast Container */}
      <div className="fixed bottom-24 lg:bottom-6 right-4 z-[80] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`animate-toast-in pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium shadow-lg border backdrop-blur-sm ${
              toast.tone === 'error'
                ? 'bg-red-950/95 text-red-50 border-red-800'
                : toast.tone === 'success'
                ? 'bg-[#14532D]/95 text-emerald-50 border-emerald-700'
                : 'bg-[#17201A]/95 text-stone-50 border-stone-700'
            }`}
          >
            {toast.text}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
