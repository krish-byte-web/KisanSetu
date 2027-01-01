import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  LogIn,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sprout,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, setToken } from '../lib/api';
import type { BuyerType, User } from '../types';
import { VerificationBadge } from '../components/Badges';
import { IndiaAddressPicker, type AddressValue } from '../components/IndiaAddressPicker';

interface IntegrationCfg {
  google_auth_enabled: boolean;
  google_client_id: string;
  sms_provider: string;
  otp_dev_fallback: boolean;
  govt_mandi_enabled: boolean;
  gemini_ai_enabled: boolean;
}

export function AuthPage() {
  const { meta, lang, t, demoLogin, refreshUser, notify } = useApp();
  const navigate = useNavigate();

  const [cfg, setCfg] = useState<IntegrationCfg | null>(null);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  // Prominent top tab: Login vs Register
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [loginMethod, setLoginMethod] = useState<'otp' | 'password'>('otp');

  // Login via Phone + OTP (always requires OTP!)
  const [loginMobile, setLoginMobile] = useState('');
  const [loginOtpStep, setLoginOtpStep] = useState<'phone' | 'otp'>('phone');
  const [loginOtp, setLoginOtp] = useState('');
  const [loginDemoOtp, setLoginDemoOtp] = useState('');
  const [loginSmsMode, setLoginSmsMode] = useState<'sms' | 'dev_fallback'>('dev_fallback');

  // Password login (secondary optional)
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register state: Step 1 = Phone OTP verify, Step 2 = Role + Details + India Address
  const [regStep, setRegStep] = useState<'phone' | 'otp' | 'details'>('phone');
  const [regMobile, setRegMobile] = useState('');
  const [regOtp, setRegOtp] = useState('');
  const [regDemoOtp, setRegDemoOtp] = useState('');
  const [regSmsMode, setRegSmsMode] = useState<'sms' | 'dev_fallback'>('dev_fallback');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'farmer' | 'buyer'>('farmer');
  const [buyerType, setBuyerType] = useState<BuyerType>('company');
  const [businessName, setBusinessName] = useState('');
  const [mainCrops, setMainCrops] = useState('');
  const [address, setAddress] = useState<AddressValue>({
    state: 'Maharashtra',
    district: 'Nashik',
    taluka: 'Niphad',
    pincode: '',
    village: '',
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<IntegrationCfg>('/api/config/integrations')
      .then(setCfg)
      .catch(() => {});
  }, []);

  // Initialize REAL Google Identity Services button (shows ONLY user's own device Google accounts!)
  useEffect(() => {
    if (!cfg?.google_auth_enabled || !cfg.google_client_id || !googleBtnRef.current) return;
    let tries = 0;
    const init = () => {
      const g = (window as any).google;
      if (!g?.accounts?.id) {
        if (tries < 20) {
          tries += 1;
          setTimeout(init, 250);
        }
        return;
      }
      googleBtnRef.current!.innerHTML = '';
      g.accounts.id.initialize({
        client_id: cfg.google_client_id,
        callback: async (response: { credential?: string }) => {
          if (!response?.credential) return;
          setBusy(true);
          try {
            const res = await api<{ token: string; user: User }>('/api/auth/google-login', {
              method: 'POST',
              body: JSON.stringify({ credential: response.credential }),
            });
            setToken(res.token);
            const u = await refreshUser();
            notify(`Signed in with Google as ${res.user.full_name}`, 'success');
            navigate(u?.role === 'admin' ? '/admin' : '/dashboard');
          } catch (err: any) {
            notify(err.message, 'error');
            if (err.message.toLowerCase().includes('register')) {
              setAuthTab('register');
              setRegStep('phone');
            }
          } finally {
            setBusy(false);
          }
        },
        auto_select: false,
      });
      g.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: Math.min(380, googleBtnRef.current!.clientWidth || 320),
        text: 'continue_with',
        shape: 'pill',
      });
    };
    init();
  }, [cfg, authTab, navigate, notify, refreshUser]);

  // --- Login via Phone + OTP ---
  const sendLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ demo_otp?: string; exists: boolean; delivery: 'sms' | 'dev_fallback'; message: string }>('/api/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile: loginMobile }),
      });
      if (!res.exists) {
        notify('Mobile not registered yet — switching to Register with OTP verification.', 'info');
        setRegMobile(loginMobile);
        setRegSmsMode(res.delivery);
        if (res.demo_otp) {
          setRegDemoOtp(res.demo_otp);
          setRegOtp(res.demo_otp);
        } else {
          setRegDemoOtp('');
          setRegOtp('');
        }
        setAuthTab('register');
        setRegStep('otp');
        return;
      }
      setLoginSmsMode(res.delivery);
      if (res.demo_otp) {
        setLoginDemoOtp(res.demo_otp);
        setLoginOtp(res.demo_otp);
      } else {
        setLoginDemoOtp('');
        setLoginOtp('');
      }
      setLoginOtpStep('otp');
      notify(res.message, res.delivery === 'sms' ? 'success' : 'info');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const verifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ token?: string; user?: User }>('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile: loginMobile, code: loginOtp, mode: 'login' }),
      });
      if (res.token) {
        setToken(res.token);
        const u = await refreshUser();
        notify(`Welcome back, ${res.user?.full_name}!`, 'success');
        navigate(u?.role === 'admin' ? '/admin' : '/dashboard');
      }
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // --- Register Step 1: Verify Phone via OTP ---
  const sendRegOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ demo_otp?: string; exists: boolean; delivery: 'sms' | 'dev_fallback'; message: string }>('/api/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile: regMobile }),
      });
      if (res.exists) {
        notify('Already registered! Switching to Login with OTP.', 'info');
        setLoginMobile(regMobile);
        setLoginSmsMode(res.delivery);
        if (res.demo_otp) {
          setLoginDemoOtp(res.demo_otp);
          setLoginOtp(res.demo_otp);
        }
        setAuthTab('login');
        setLoginMethod('otp');
        setLoginOtpStep('otp');
        return;
      }
      setRegSmsMode(res.delivery);
      if (res.demo_otp) {
        setRegDemoOtp(res.demo_otp);
        setRegOtp(res.demo_otp);
      } else {
        setRegDemoOtp('');
        setRegOtp('');
      }
      setRegStep('otp');
      notify(res.message, res.delivery === 'sms' ? 'success' : 'info');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const verifyRegOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile: regMobile, code: regOtp, mode: 'register' }),
      });
      setRegStep('details');
      notify('Mobile verified via OTP! Now complete your India address.', 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const completeRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address.state || !address.district || !address.taluka || address.pincode.length !== 6 || !address.village.trim()) {
      notify('Please complete State, District, Taluka, 6-digit PIN Code, and Village.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          mobile: regMobile,
          full_name: fullName,
          email: email.trim() || undefined,
          role,
          buyer_type: role === 'buyer' ? buyerType : undefined,
          preferred_language: lang,
          state: address.state,
          district: address.district,
          taluka: address.taluka,
          pincode: address.pincode,
          village: address.village.trim(),
          business_name: businessName,
          main_crops: mainCrops,
        }),
      });
      setToken(res.token);
      await refreshUser();
      notify('Account created! Welcome to KisanSetu.', 'success');
      navigate('/dashboard');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setToken(res.token);
      const u = await refreshUser();
      notify(`Signed in as ${res.user.full_name}`, 'success');
      navigate(u?.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async (userId: number) => {
    setBusy(true);
    try {
      const u = await demoLogin(userId);
      navigate(u.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const smsLive = Boolean(cfg && cfg.sms_provider !== 'none');

  return (
    <div className="max-w-5xl mx-auto grid lg:grid-cols-5 gap-6 py-2 sm:py-6">
      {/* Main Auth Card */}
      <div className="lg:col-span-3 card-surface p-5 sm:p-8">
        {/* Prominent Login / Register Switcher */}
        <div className="grid grid-cols-2 rounded-2xl bg-stone-100 p-1 border border-stone-200 mb-6">
          <button
            type="button"
            onClick={() => setAuthTab('login')}
            className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              authTab === 'login' ? 'bg-[#14532D] text-white shadow-sm' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <LogIn className="w-4 h-4" /> {t('login')}
          </button>
          <button
            type="button"
            onClick={() => setAuthTab('register')}
            className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              authTab === 'register' ? 'bg-[#14532D] text-white shadow-sm' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <UserPlus className="w-4 h-4" /> {t('register')}
          </button>
        </div>

        <div className="mb-5">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">{t('authEyebrow')}</span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A] mt-0.5">
            {authTab === 'login' ? t('authLoginTitle') : t('authRegisterTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 mt-1">
            {authTab === 'login' ? t('authLoginSub') : t('authRegisterSub')}
          </p>
        </div>

        {/* REAL GOOGLE IDENTITY SERVICES BUTTON (Zero DB email listing!) */}
        <div className="space-y-2">
          {cfg?.google_auth_enabled ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-stone-200 bg-[#FAF9F5] py-3 px-4">
              <div ref={googleBtnRef} className="w-full flex justify-center min-h-[42px]" />
              <p className="text-[11px] text-emerald-800 font-medium mt-1.5 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Real Google OAuth — shows only Google accounts on your device.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-3.5 text-xs text-stone-700 space-y-1">
              <div className="font-bold text-stone-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" /> Real Google Sign-In Ready (Key Required)
              </div>
              <p className="text-[11px] text-stone-600 leading-relaxed">
                For privacy & security, registered users&apos; emails are <strong>never</strong> listed here. Add <code className="bg-white border px-1 rounded">GOOGLE_CLIENT_ID</code> in <code className="bg-white border px-1 rounded">.env</code> (from Google Cloud Console) to activate the official Google button showing only this phone/browser&apos;s own Google account.
              </p>
            </div>
          )}
        </div>

        <div className="relative my-5">
          <div className="border-t border-stone-200" />
          <span className="absolute left-1/2 -translate-x-1/2 -top-2.5 bg-white px-3 text-[11px] font-bold text-stone-400">
            {t('orDivider')}
          </span>
        </div>

        {/* Live SMS Status pill */}
        <div className={`mb-4 rounded-xl px-3 py-2 text-[11px] font-semibold flex items-center justify-between border ${
          smsLive ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}>
          <span>
            {smsLive
              ? `Real SMS OTP Active (${cfg!.sms_provider.toUpperCase()})`
              : 'SMS OTP: Local Dev Fallback (add MSG91 / Fast2SMS / Twilio key in .env for real SMS)'}
          </span>
        </div>

        {/* ==================== LOGIN TAB ==================== */}
        {authTab === 'login' && (
          <div className="space-y-4">
            {loginMethod === 'otp' ? (
              loginOtpStep === 'phone' ? (
                <form onSubmit={sendLoginOtp} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1.5">{t('phoneNumberLabel')}</label>
                    <div className="flex items-center rounded-xl border border-stone-300 bg-white focus-within:border-[#14532D] focus-within:ring-2 focus-within:ring-emerald-100 overflow-hidden">
                      <span className="px-3.5 py-3 text-sm font-bold text-stone-500 bg-stone-50 border-r border-stone-200">+91</span>
                      <input
                        required
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={loginMobile}
                        onChange={(e) => setLoginMobile(e.target.value.replace(/\D/g, ''))}
                        placeholder="9822011101"
                        className="w-full px-3.5 py-3 text-sm outline-none"
                      />
                    </div>
                  </div>
                  <button disabled={busy} className="w-full py-3 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60">
                    <Smartphone className="w-4 h-4" />
                    {busy ? t('sendingBtn') : t('sendOtpBtn')}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={verifyLoginOtp} className="space-y-4">
                  {loginSmsMode === 'dev_fallback' && loginDemoOtp ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                      <strong>{t('demoOtpNotice')}</strong>{' '}
                      <span className="font-mono text-base font-extrabold tracking-widest ml-1">{loginDemoOtp}</span>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
                      Real 6-digit OTP sent via SMS to <strong>+91 {loginMobile}</strong>.
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1.5">{t('enterOtpLabel')} {loginMobile}</label>
                    <input
                      required
                      maxLength={6}
                      inputMode="numeric"
                      value={loginOtp}
                      onChange={(e) => setLoginOtp(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-4 py-3 rounded-xl border border-stone-300 text-center font-mono text-lg tracking-[0.4em] outline-none focus:border-[#14532D]"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setLoginOtpStep('phone')} className="px-4 py-3 rounded-xl bg-stone-100 text-stone-700 text-sm font-semibold cursor-pointer">
                      {t('backBtn')}
                    </button>
                    <button disabled={busy} className="flex-1 py-3 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-sm font-bold cursor-pointer">
                      {busy ? t('verifyingBtn') : t('verifyAndLoginBtn')}
                    </button>
                  </div>
                </form>
              )
            ) : (
              <form onSubmit={handlePasswordLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Mobile / Email</label>
                  <input required value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="admin@kisansetu.demo" className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Password</label>
                  <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
                </div>
                <button disabled={busy} className="w-full py-3 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-sm font-bold cursor-pointer">
                  {busy ? t('verifyingBtn') : t('login')}
                </button>
                <p className="text-[11px] text-stone-500">Demo Admin: admin@kisansetu.demo / admin123</p>
              </form>
            )}

            <button
              type="button"
              onClick={() => setLoginMethod(loginMethod === 'otp' ? 'password' : 'otp')}
              className="w-full text-center text-xs font-semibold text-emerald-800 hover:underline inline-flex items-center justify-center gap-1.5 pt-2 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {loginMethod === 'otp' ? t('usePasswordLink') : `${t('login')} via Phone OTP`}
            </button>
          </div>
        )}

        {/* ==================== REGISTER TAB ==================== */}
        {authTab === 'register' && (
          <div className="space-y-4">
            {regStep === 'phone' ? (
              <form onSubmit={sendRegOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">{t('phoneNumberLabel')} *</label>
                  <div className="flex items-center rounded-xl border border-stone-300 bg-white focus-within:border-[#14532D] focus-within:ring-2 focus-within:ring-emerald-100 overflow-hidden">
                    <span className="px-3.5 py-3 text-sm font-bold text-stone-500 bg-stone-50 border-r border-stone-200">+91</span>
                    <input
                      required
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={regMobile}
                      onChange={(e) => setRegMobile(e.target.value.replace(/\D/g, ''))}
                      placeholder="98XXXXXXXX"
                      className="w-full px-3.5 py-3 text-sm outline-none"
                    />
                  </div>
                </div>
                <button disabled={busy} className="w-full py-3 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer">
                  <Smartphone className="w-4 h-4" />
                  {busy ? t('sendingBtn') : t('sendOtpBtn')}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : regStep === 'otp' ? (
              <form onSubmit={verifyRegOtp} className="space-y-4">
                {regSmsMode === 'dev_fallback' && regDemoOtp ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                    <strong>{t('demoOtpNotice')}</strong>{' '}
                    <span className="font-mono text-base font-extrabold tracking-widest ml-1">{regDemoOtp}</span>
                  </div>
                ) : (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
                    Real 6-digit OTP sent via SMS to <strong>+91 {regMobile}</strong>.
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">{t('enterOtpLabel')} {regMobile}</label>
                  <input
                    required
                    maxLength={6}
                    inputMode="numeric"
                    value={regOtp}
                    onChange={(e) => setRegOtp(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-4 py-3 rounded-xl border border-stone-300 text-center font-mono text-lg tracking-[0.4em] outline-none focus:border-[#14532D]"
                  />
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setRegStep('phone')} className="px-4 py-3 rounded-xl bg-stone-100 text-stone-700 text-sm font-semibold cursor-pointer">
                    {t('backBtn')}
                  </button>
                  <button disabled={busy} className="flex-1 py-3 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-sm font-bold cursor-pointer">
                    {busy ? t('verifyingBtn') : t('verifyOtpBtn')}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={completeRegister} className="space-y-4 animate-page-enter">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-900">
                  <CheckCircle2 className="w-3.5 h-3.5" /> +91 {regMobile} · {t('phoneVerifiedBadge')}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRole('farmer')}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${role === 'farmer' ? 'border-[#14532D] bg-emerald-50 ring-1 ring-[#14532D]' : 'border-stone-200 hover:bg-stone-50'}`}
                  >
                    <Sprout className="w-5 h-5 text-[#14532D] mb-1" />
                    <div className="font-bold text-sm">{t('roleFarmer')}</div>
                    <div className="text-[11px] text-stone-500">{t('roleFarmerDesc')}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('buyer')}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${role === 'buyer' ? 'border-[#14532D] bg-emerald-50 ring-1 ring-[#14532D]' : 'border-stone-200 hover:bg-stone-50'}`}
                  >
                    <Building2 className="w-5 h-5 text-amber-700 mb-1" />
                    <div className="font-bold text-sm">{t('roleBuyer')}</div>
                    <div className="text-[11px] text-stone-500">{t('roleBuyerDesc')}</div>
                  </button>
                </div>

                {role === 'buyer' && (
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1.5">{t('buyerTypeLabel')}</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(['company', 'wholesaler', 'retailer', 'individual'] as BuyerType[]).map((bt) => (
                        <button
                          key={bt}
                          type="button"
                          onClick={() => setBuyerType(bt)}
                          className={`px-2 py-2 rounded-xl border text-xs font-semibold capitalize cursor-pointer ${buyerType === bt ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-white border-stone-200 text-stone-700'}`}
                        >
                          {bt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('fullNameLabel')} *</label>
                    <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Suresh Shinde" className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{t('emailOptionalLabel')}</label>
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@gmail.com" className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
                  </div>
                  {role === 'farmer' ? (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-stone-700 mb-1">{t('mainCropsLabel')}</label>
                      <input value={mainCrops} onChange={(e) => setMainCrops(e.target.value)} placeholder="Onion, Soybean, Tomato" className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
                    </div>
                  ) : (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-stone-700 mb-1">{t('businessNameLabel')}</label>
                      <input value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Agro Mart Pvt Ltd" className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-stone-100">
                  <IndiaAddressPicker value={address} onChange={setAddress} required />
                </div>

                <button disabled={busy} className="w-full py-3 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-sm font-bold cursor-pointer">
                  {busy ? t('creatingBtn') : t('createAccountBtn')}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Instant Demo Accounts Panel */}
      <div className="lg:col-span-2 card-surface p-6 flex flex-col">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 mb-1">
          <UserCheck className="w-4 h-4" /> {t('oneTapTesting')}
        </div>
        <h2 className="text-lg font-extrabold text-[#17201A]">{t('tryAnyRole')}</h2>
        <p className="text-xs text-stone-600 mt-1 mb-4">{t('tryAnyRoleDesc')}</p>

        <div className="space-y-2.5 flex-1">
          {(meta?.demo_accounts || []).map((acc) => (
            <button
              key={acc.id}
              type="button"
              disabled={busy}
              onClick={() => handleDemo(acc.id)}
              className="w-full text-left p-3.5 rounded-xl border border-stone-200 bg-[#FAF9F5] hover:border-[#14532D] hover:bg-emerald-50/50 transition cursor-pointer flex items-center justify-between gap-3 hover:-translate-y-0.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-sm text-stone-900 truncate">{acc.name}</span>
                  {acc.role === 'admin' && <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" />}
                </div>
                <div className="text-[11px] text-stone-500 mt-0.5 capitalize">
                  {acc.role === 'buyer' && acc.buyer_type ? `${acc.buyer_type} buyer` : acc.role} · {acc.location}
                </div>
                <div className="mt-1">
                  <VerificationBadge tier={acc.verification_tier} />
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#14532D] shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
