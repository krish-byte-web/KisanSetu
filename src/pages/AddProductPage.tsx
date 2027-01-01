import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, CheckCircle2, CloudOff, Save, Send, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { localizeUnit } from '../i18n';
import { clearOfflineDraft, compressImageFile, loadOfflineDraft, saveOfflineDraft } from '../lib/image';
import { IndiaAddressPicker, type AddressValue } from '../components/IndiaAddressPicker';

export function AddProductPage() {
  const { user, meta, lang, online, notify, t } = useApp();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [titleHi, setTitleHi] = useState('');
  const [titleMr, setTitleMr] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [variety, setVariety] = useState('');
  const [description, setDescription] = useState('');
  const [listingType, setListingType] = useState<'harvest_ready' | 'future_harvest'>('harvest_ready');
  const [unit, setUnit] = useState('quintal');
  const [estimatedQty, setEstimatedQty] = useState('50');
  const [availableQty, setAvailableQty] = useState('50');
  const [minOrderQty, setMinOrderQty] = useState('2');
  const [expectedPrice, setExpectedPrice] = useState('2100');
  const [negotiable, setNegotiable] = useState(true);
  const [qualityGrade, setQualityGrade] = useState('Grade A');
  const [packaging, setPackaging] = useState('50 kg vented sack');
  const [organicClaim, setOrganicClaim] = useState(false);
  const [address, setAddress] = useState<AddressValue>({
    state: user?.state || 'Maharashtra',
    district: user?.district || 'Nashik',
    taluka: user?.taluka || 'Niphad',
    pincode: user?.pincode || '',
    village: user?.village || '',
  });
  const [expectedHarvestDate, setExpectedHarvestDate] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [cropId, setCropId] = useState('');
  const [crops, setCrops] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);

  useEffect(() => {
    if (meta?.categories?.length && !categoryId) {
      setCategoryId(String(meta.categories[0].id));
    }
  }, [meta, categoryId]);

  useEffect(() => {
    if (user?.role === 'farmer') {
      api<{ crops: any[] }>('/api/farms')
        .then((res) => setCrops(res.crops || []))
        .catch(() => {});
    }
    const existing = loadOfflineDraft();
    if (existing) setHasDraft(true);
  }, [user?.id]);

  const restoreDraft = () => {
    const d = loadOfflineDraft();
    if (!d) return;
    setTitle(d.title || '');
    setTitleHi(d.titleHi || '');
    setTitleMr(d.titleMr || '');
    setCategoryId(d.categoryId || '');
    setVariety(d.variety || '');
    setDescription(d.description || '');
    setListingType(d.listingType || 'harvest_ready');
    setUnit(d.unit || 'quintal');
    setEstimatedQty(d.estimatedQty || '50');
    setAvailableQty(d.availableQty || '50');
    setMinOrderQty(d.minOrderQty || '1');
    setExpectedPrice(d.expectedPrice || '');
    setOrganicClaim(Boolean(d.organicClaim));
    setAddress({
      state: d.state || 'Maharashtra',
      district: d.district || 'Nashik',
      taluka: d.taluka || '',
      pincode: d.pincode || '',
      village: d.village || '',
    });
    setHasDraft(false);
    notify('Offline draft restored.', 'success');
  };

  const handleSaveOffline = () => {
    saveOfflineDraft({
      title, titleHi, titleMr, categoryId, variety, description, listingType, unit, estimatedQty, availableQty,
      minOrderQty, expectedPrice, organicClaim, ...address,
    });
    notify('Draft saved locally on your device — works even offline!', 'success');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1080, 0.72);
      const res = await api<{ url: string; size_bytes: number }>('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ dataUrl: compressed }),
      });
      setImages((prev) => [...prev.slice(0, 5), res.url]);
      notify(`Compressed & uploaded (${Math.round(res.size_bytes / 1024)} KB)`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const submit = async (status: 'active' | 'draft') => {
    if (!online && status === 'active') {
      handleSaveOffline();
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ id: number }>('/api/products', {
        method: 'POST',
        body: JSON.stringify({
          title,
          title_hi: titleHi.trim(),
          title_mr: titleMr.trim(),
          category_id: Number(categoryId),
          crop_id: cropId ? Number(cropId) : null,
          variety,
          description,
          listing_type: listingType,
          unit,
          estimated_qty: Number(estimatedQty || availableQty),
          available_qty: Number(availableQty),
          min_order_qty: Number(minOrderQty),
          expected_price: Number(expectedPrice),
          negotiable,
          quality_grade: qualityGrade,
          packaging,
          organic_claim: organicClaim,
          state: address.state,
          district: address.district,
          taluka: address.taluka,
          pincode: address.pincode,
          village: address.village,
          expected_harvest_date: expectedHarvestDate || null,
          images,
          status,
        }),
      });
      clearOfflineDraft();
      notify(status === 'draft' ? 'Saved as server draft.' : 'Listing published live!', 'success');
      navigate(status === 'draft' ? '/dashboard' : `/products/${res.id}`);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!user || user.role !== 'farmer') {
    return (
      <div className="card-surface p-10 text-center max-w-md mx-auto">
        <h2 className="font-extrabold text-xl">{t('roleFarmer')}</h2>
        <p className="text-sm text-stone-500 mt-1">{t('roleFarmerDesc')}</p>
        <Link to="/auth" className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold">{t('signIn')}</Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">{t('addListing')}</span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A]">{t('addProductTitle')}</h1>
        <p className="text-xs sm:text-sm text-stone-500">{t('addProductSub')}</p>
      </div>

      {hasDraft && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <span className="flex items-center gap-1.5 font-semibold"><CloudOff className="w-4 h-4" /> {t('offlineDraftFound')}</span>
          <div className="flex gap-2">
            <button type="button" onClick={restoreDraft} className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold cursor-pointer">{t('restoreDraftBtn')}</button>
            <button type="button" onClick={() => { clearOfflineDraft(); setHasDraft(false); }} className="px-2 py-1.5 text-amber-900 cursor-pointer">{t('discardBtn')}</button>
          </div>
        </div>
      )}

      <div className="card-surface p-5 sm:p-7 space-y-5">
        {/* Listing State: Harvest Ready vs Future Harvest */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {([
            { id: 'harvest_ready', title: t('harvestReadyNow'), desc: t('harvestReadyDesc') },
            { id: 'future_harvest', title: t('futureExpectedHarvest'), desc: t('futureExpectedDesc') },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setListingType(opt.id)}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                listingType === opt.id ? 'border-[#14532D] bg-emerald-50 ring-1 ring-[#14532D]' : 'border-stone-200 hover:bg-stone-50'
              }`}
            >
              <div className="font-bold text-sm text-stone-900 flex items-center justify-between">
                {opt.title}
                {listingType === opt.id && <CheckCircle2 className="w-4 h-4 text-[#14532D] shrink-0" />}
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5">{opt.desc}</div>
            </button>
          ))}
        </div>

        {/* Basic Info */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('productTitleLabel')} *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('productTitlePlaceholder')} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('titleHiLabel')}</label>
            <input value={titleHi} onChange={(e) => setTitleHi(e.target.value)} placeholder={t('titleHiPlaceholder')} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('titleMrLabel')}</label>
            <input value={titleMr} onChange={(e) => setTitleMr(e.target.value)} placeholder={t('titleMrPlaceholder')} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
          </div>
          <p className="sm:col-span-2 -mt-2 text-[11px] text-stone-500">{t('optionalTitlesHint')}</p>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('categoryLabel')} *</label>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white outline-none">
              {(meta?.categories || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'hi' ? c.name_hi : lang === 'mr' ? c.name_mr : c.name_en} ({t('autoExp')} {c.default_expiry_days}d)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('varietyLabel')}</label>
            <input value={variety} onChange={(e) => setVariety(e.target.value)} placeholder={t('varietyPlaceholder')} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('linkCropLabel')}</label>
            <select value={cropId} onChange={(e) => setCropId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white outline-none">
              <option value="">{t('noneOptional')}</option>
              {crops.map((c) => <option key={c.id} value={c.id}>{c.crop_name} — {c.variety} ({c.current_stage})</option>)}
            </select>
          </div>
        </div>

        {/* Qty & Explicit Price Units */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-stone-100">
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('pricePerUnitLabel')} *</label>
            <input type="number" value={expectedPrice} onChange={(e) => setExpectedPrice(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('unitLabel')} *</label>
            <select value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white outline-none">
              {Object.keys(meta?.units || { kg: 1, quintal: 1, ton: 1, dozen: 1, piece: 1, crate: 1 }).map((k) => (
                <option key={k} value={k}>{localizeUnit(lang, k)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('availableQtyLabel')} *</label>
            <input type="number" value={availableQty} onChange={(e) => setAvailableQty(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('estimatedQtyLabel')}</label>
            <input type="number" value={estimatedQty} onChange={(e) => setEstimatedQty(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('minOrderQtyLabel')}</label>
            <input type="number" value={minOrderQty} onChange={(e) => setMinOrderQty(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('qualityGradeLabel')}</label>
            <input value={qualityGrade} onChange={(e) => setQualityGrade(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none" />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('packagingLabel')}</label>
            <input value={packaging} onChange={(e) => setPackaging(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none" />
          </div>
        </div>

        {/* Location & Expected Harvest */}
        <div className="pt-3 border-t border-stone-100 space-y-3">
          <IndiaAddressPicker value={address} onChange={setAddress} />
          <div className="max-w-xs">
            <label className="block text-xs font-bold text-stone-700 mb-1">{t('expectedHarvestDateLabel')}</label>
            <input type="date" value={expectedHarvestDate} onChange={(e) => setExpectedHarvestDate(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-stone-700 mb-1">{t('descriptionLabel')}</label>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('descriptionPlaceholder')} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#14532D]" />
        </div>

        <div className="flex flex-wrap gap-5 text-xs font-semibold text-stone-700">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={negotiable} onChange={(e) => setNegotiable(e.target.checked)} className="accent-[#14532D] w-4 h-4" />
            {t('priceNegotiableLabel')}
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={organicClaim} onChange={(e) => setOrganicClaim(e.target.checked)} className="accent-[#14532D] w-4 h-4" />
            {t('organicClaimLabel')}
          </label>
        </div>

        {/* Compressed Photo Upload */}
        <div className="pt-2 border-t border-stone-100">
          <label className="block text-xs font-bold text-stone-700 mb-2">{t('photosLabel')}</label>
          <div className="flex flex-wrap gap-3">
            {images.map((url, idx) => (
              <div key={url} className="relative w-20 h-20 rounded-xl overflow-hidden border border-stone-200">
                <img src={url} alt="" className="w-full h-full object-cover" />
                <button type="button" onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
            <label className="w-24 h-20 rounded-xl border-2 border-dashed border-stone-300 hover:border-[#14532D] bg-[#FAF9F5] flex flex-col items-center justify-center gap-1 text-stone-500 hover:text-[#14532D] cursor-pointer text-[11px] font-semibold">
              <Camera className="w-5 h-5" /> {t('uploadBtn')}
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-stone-100">
          <button type="button" onClick={handleSaveOffline} className="px-4 py-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <CloudOff className="w-4 h-4" /> {t('saveDraft')}
          </button>
          <button type="button" disabled={busy || !title.trim()} onClick={() => submit('draft')} className="px-4 py-3 rounded-xl border border-stone-300 hover:bg-stone-50 text-stone-800 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50">
            <Save className="w-4 h-4" /> {t('saveServerDraft')}
          </button>
          <button type="button" disabled={busy || !title.trim()} onClick={() => submit('active')} className="flex-1 py-3 px-5 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50">
            <Send className="w-4 h-4" /> {busy ? '...' : t('publishNow')}
          </button>
        </div>
      </div>
    </div>
  );
}
