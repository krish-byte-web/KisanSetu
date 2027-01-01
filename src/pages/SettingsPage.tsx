import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, HelpCircle, LogOut, ShieldCheck, Trash2, Wifi } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { LangSwitch } from '../components/Shell';
import { VerificationBadge } from '../components/Badges';
import { IndiaAddressPicker, type AddressValue } from '../components/IndiaAddressPicker';

export function SettingsPage({ helpOnly = false }: { helpOnly?: boolean }) {
  const { user, lowData, setLowData, triggerInstallPwa, logout, refreshUser, notify, t } = useApp();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [address, setAddress] = useState<AddressValue>({
    state: user?.state || 'Maharashtra',
    district: user?.district || 'Nashik',
    taluka: user?.taluka || 'Niphad',
    pincode: user?.pincode || '',
    village: user?.village || '',
  });

  const [topic, setTopic] = useState('Order & Payment');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: fullName,
          state: address.state,
          district: address.district,
          taluka: address.taluka,
          pincode: address.pincode,
          village: address.village,
        }),
      });
      await refreshUser();
      notify('Profile updated.', 'success');
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const sendTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/support', { method: 'POST', body: JSON.stringify({ topic, subject, description }) });
      setSubject(''); setDescription('');
      notify('Support ticket submitted to Admin team.', 'success');
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const deleteAccount = async () => {
    if (!window.confirm('Delete your account permanently? Active listings will be archived.')) return;
    try {
      await api('/api/auth/delete-account', { method: 'POST' });
      await logout();
      navigate('/');
      notify('Account deleted per DPDP / Play Store policy.', 'info');
    } catch (err: any) { notify(err.message, 'error'); }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A]">{helpOnly ? t('help') : t('settingsHeading')}</h1>
        <p className="text-xs sm:text-sm text-stone-500">{t('settingsSub')}</p>
      </div>

      {!helpOnly && user && (
        <form onSubmit={saveProfile} className="card-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="font-extrabold text-base">{user.full_name}</div>
              <div className="text-xs text-stone-500 capitalize">+91 {user.mobile || user.mobile_masked} · {user.role} {user.buyer_type ? `(${user.buyer_type})` : ''}</div>
            </div>
            <VerificationBadge tier={user.verification_tier} />
          </div>
          <div className="pt-2 border-t border-stone-100 space-y-3">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">{t('fullNameLabel')}</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={t('fullNameLabel')} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
            </div>
            <IndiaAddressPicker value={address} onChange={setAddress} />
          </div>
          <button className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold cursor-pointer">{t('saveProfileBtn')}</button>
        </form>
      )}

      {/* Accessibility, Language & PWA Controls */}
      {!helpOnly && (
        <div className="card-surface p-5 sm:p-6 space-y-4">
          <h2 className="font-extrabold text-base">App Experience & Accessibility</h2>
          <div className="flex items-center justify-between gap-4 py-2 border-b border-stone-100">
            <div>
              <div className="text-sm font-bold">{t('interfaceLanguage')}</div>
              <div className="text-xs text-stone-500">English · हिन्दी · मराठी</div>
            </div>
            <LangSwitch />
          </div>
          <div className="flex items-center justify-between gap-4 py-2 border-b border-stone-100">
            <div className="flex items-start gap-2.5">
              <Wifi className="w-4 h-4 text-emerald-700 mt-0.5" />
              <div>
                <div className="text-sm font-bold">{t('lowDataMode')}</div>
                <div className="text-xs text-stone-500">{t('lowDataDesc')}</div>
              </div>
            </div>
            <input type="checkbox" checked={lowData} onChange={(e) => setLowData(e.target.checked)} className="w-5 h-5 accent-[#14532D] cursor-pointer" />
          </div>
          <div className="flex items-center justify-between gap-4 py-1">
            <div>
              <div className="text-sm font-bold">Install KisanSetu App (PWA)</div>
              <div className="text-xs text-stone-500">Add full-screen app icon to your Android, iOS, or Desktop home screen.</div>
            </div>
            <button type="button" onClick={triggerInstallPwa} className="px-3.5 py-2 rounded-xl bg-amber-100 text-amber-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
              <Download className="w-3.5 h-3.5" /> Install
            </button>
          </div>
        </div>
      )}

      {/* Help Center & Support Ticket */}
      <form onSubmit={sendTicket} className="card-surface p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 font-extrabold text-base"><HelpCircle className="w-5 h-5 text-[#14532D]" /> {t('supportHeading')}</div>
        <p className="text-xs text-stone-500">Tickets go straight to the Admin moderation & dispute queue.</p>
        <select value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white">
          <option>Order & Payment</option><option>Verification</option><option>Listing Issue</option><option>Account & Privacy</option>
        </select>
        <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Short subject" className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
        <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Explain how we can help..." className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
        <button className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold cursor-pointer">{t('submitTicketBtn')}</button>
      </form>

      {/* Privacy & Account Deletion (DPDP / Play Store compliance) */}
      {!helpOnly && user && (
        <div className="card-surface p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
            <ShieldCheck className="w-4 h-4 text-emerald-700" /> Privacy & Account Controls
          </div>
          <p className="text-xs text-stone-500">Your phone number is masked until an order is accepted. You can sign out or delete your account anytime.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={async () => { await logout(); navigate('/'); }} className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <LogOut className="w-3.5 h-3.5" /> {t('signOut')}
            </button>
            {user.role !== 'admin' && (
              <button type="button" onClick={deleteAccount} className="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-800 border border-red-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" /> {t('deleteAccountBtn')}
              </button>
            )}
          </div>
        </div>
      )}

      {!user && (
        <div className="card-surface p-5 text-center">
          <Link to="/auth" className="inline-block px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold">Sign In / Create Account</Link>
        </div>
      )}
    </div>
  );
}
