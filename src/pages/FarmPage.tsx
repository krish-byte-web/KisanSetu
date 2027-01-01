import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Camera, Plus, Sprout, Tractor } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { compressImageFile } from '../lib/image';
import { IndiaAddressPicker, type AddressValue } from '../components/IndiaAddressPicker';

export function FarmPage() {
  const { user, meta, notify, t } = useApp();
  const [farms, setFarms] = useState<any[]>([]);
  const [crops, setCrops] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showFarmForm, setShowFarmForm] = useState(false);
  const [showCropForm, setShowCropForm] = useState(false);
  const [updateCropId, setUpdateCropId] = useState<number | null>(null);

  const [farmName, setFarmName] = useState('');
  const [area, setArea] = useState('');
  const [soil, setSoil] = useState('');
  const [irrigation, setIrrigation] = useState('Drip');
  const [method, setMethod] = useState('Conventional');
  const [farmAddr, setFarmAddr] = useState<AddressValue>({
    state: user?.state || 'Maharashtra',
    district: user?.district || 'Nashik',
    taluka: user?.taluka || 'Niphad',
    pincode: user?.pincode || '',
    village: user?.village || '',
  });

  const [cropName, setCropName] = useState('');
  const [variety, setVariety] = useState('');
  const [farmId, setFarmId] = useState('');
  const [estQty, setEstQty] = useState('');
  const [expectedDate, setExpectedDate] = useState('');

  const [stage, setStage] = useState('growing');
  const [note, setNote] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  const load = async () => {
    if (!user || user.role !== 'farmer') return;
    setLoading(true);
    try {
      const res = await api<{ farms: any[]; crops: any[] }>('/api/farms');
      setFarms(res.farms);
      setCrops(res.crops);
      if (res.farms.length && !farmId) setFarmId(String(res.farms[0].id));
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user?.id]);

  const addFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/farms', {
        method: 'POST',
        body: JSON.stringify({
          farm_name: farmName,
          area_acres: Number(area || 0),
          soil_type: soil,
          irrigation_type: irrigation,
          farming_method: method,
          ...farmAddr,
        }),
      });
      setFarmName(''); setArea(''); setSoil(''); setShowFarmForm(false);
      notify('Farm added!', 'success');
      load();
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const addCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/crops', {
        method: 'POST',
        body: JSON.stringify({
          crop_name: cropName, variety, farm_id: farmId ? Number(farmId) : null,
          estimated_qty: Number(estQty || 0), expected_harvest_date: expectedDate || null,
          category_id: meta?.categories?.[0]?.id || null,
        }),
      });
      setCropName(''); setVariety(''); setEstQty(''); setShowCropForm(false);
      notify('Private crop record created!', 'success');
      load();
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 960, 0.7);
      const res = await api<{ url: string }>('/api/uploads', { method: 'POST', body: JSON.stringify({ dataUrl }) });
      setPhotoUrl(res.url);
      notify('Update photo uploaded.', 'success');
    } catch (err: any) { notify(err.message, 'error'); }
  };

  const addUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateCropId) return;
    try {
      await api(`/api/crops/${updateCropId}/updates`, {
        method: 'POST',
        body: JSON.stringify({ stage, note, image_url: photoUrl }),
      });
      setNote(''); setPhotoUrl(''); setUpdateCropId(null);
      notify('Dated progress update saved & synced to linked listings!', 'success');
      load();
    } catch (err: any) { notify(err.message, 'error'); }
  };

  if (!user || user.role !== 'farmer') {
    return (
      <div className="card-surface p-10 text-center max-w-md mx-auto">
        <h2 className="font-extrabold text-xl">Farmer account required</h2>
        <Link to="/auth" className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold">Sign In</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">{t('myFarm')}</span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17201A]">{t('myFarmsAndCrops')}</h1>
          <p className="text-xs sm:text-sm text-stone-500">v2.0 separates private crop logs from public sale listings. Link any crop when publishing.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setShowFarmForm((v) => !v)} className="px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-xs sm:text-sm font-bold cursor-pointer inline-flex items-center gap-1">
            <Plus className="w-4 h-4" /> {t('addFarmBtn')}
          </button>
          <button type="button" onClick={() => setShowCropForm((v) => !v)} className="px-3.5 py-2 rounded-xl bg-[#14532D] text-white text-xs sm:text-sm font-bold cursor-pointer inline-flex items-center gap-1">
            <Sprout className="w-4 h-4" /> {t('addCropRecordBtn')}
          </button>
        </div>
      </div>

      {showFarmForm && (
        <form onSubmit={addFarm} className="card-surface p-5 space-y-4 animate-page-enter">
          <div className="grid sm:grid-cols-3 gap-3">
            <input required value={farmName} onChange={(e) => setFarmName(e.target.value)} placeholder="Farm name *" className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm" />
            <input type="number" step="0.1" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Area (acres)" className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm" />
            <input value={soil} onChange={(e) => setSoil(e.target.value)} placeholder="Soil type (e.g. Black Cotton)" className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm" />
            <select value={irrigation} onChange={(e) => setIrrigation(e.target.value)} className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white">
              <option>Drip</option><option>Sprinkler</option><option>Flood</option><option>Rainfed</option>
            </select>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white">
              <option>Conventional</option><option>Organic</option><option>Natural</option><option>Low-Residue</option>
            </select>
          </div>
          <IndiaAddressPicker value={farmAddr} onChange={setFarmAddr} />
          <div className="flex justify-end">
            <button className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold cursor-pointer">{t('saveFarmBtn')}</button>
          </div>
        </form>
      )}

      {showCropForm && (
        <form onSubmit={addCrop} className="card-surface p-5 grid sm:grid-cols-3 gap-3">
          <input required value={cropName} onChange={(e) => setCropName(e.target.value)} placeholder="Crop name (e.g. Red Onion) *" className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm" />
          <input value={variety} onChange={(e) => setVariety(e.target.value)} placeholder="Variety" className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm" />
          <select value={farmId} onChange={(e) => setFarmId(e.target.value)} className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white">
            {farms.map((f) => <option key={f.id} value={f.id}>{f.farm_name}</option>)}
          </select>
          <input type="number" value={estQty} onChange={(e) => setEstQty(e.target.value)} placeholder="Est. qty (quintal)" className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm" />
          <input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm" />
          <button className="px-4 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-bold cursor-pointer">{t('saveCropBtn')}</button>
        </form>
      )}

      {loading ? <div className="h-48 card-surface animate-pulse bg-stone-100" /> : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {farms.map((f) => (
              <div key={f.id} className="card-surface p-4 space-y-1.5">
                <div className="flex items-center gap-2 font-extrabold text-sm text-[#14532D]"><Tractor className="w-4 h-4" /> {f.farm_name}</div>
                <div className="text-xs text-stone-600">{f.village}, {f.taluka}, {f.district}</div>
                <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                  {f.area_acres ? <span className="px-2 py-0.5 rounded-full bg-stone-100">{f.area_acres} acres</span> : null}
                  {f.irrigation_type ? <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800">{f.irrigation_type}</span> : null}
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800">{f.farming_method}</span>
                </div>
              </div>
            ))}
          </section>

          <section className="space-y-4">
            <h2 className="font-extrabold text-lg">{t('cropRecordsHeading')}</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {crops.map((crop) => (
                <div key={crop.id} className="card-surface p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-base text-[#17201A]">{crop.crop_name}</div>
                      <div className="text-xs text-stone-500">{crop.variety || 'Standard'} · {crop.farm_name || 'Main Farm'} · Est. {crop.estimated_qty} {crop.unit}</div>
                    </div>
                    <span className="text-[11px] font-bold capitalize px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900">
                      {crop.current_stage.replaceAll('_', ' ')}
                    </span>
                  </div>
                  {crop.expected_harvest_date && (
                    <div className="text-xs text-stone-600 flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5 text-emerald-700" /> Expected Harvest: {crop.expected_harvest_date}</div>
                  )}
                  <div className="space-y-2 pt-2 border-t border-stone-100">
                    {(crop.updates || []).slice(0, 3).map((u: any) => (
                      <div key={u.id} className="flex gap-2.5 text-xs bg-[#FAF9F5] border border-stone-200 rounded-xl p-2.5">
                        {u.image_url && <img src={u.image_url} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" />}
                        <div className="min-w-0">
                          <div className="font-bold capitalize text-stone-900">{u.stage.replaceAll('_', ' ')} · <span className="font-normal text-stone-500">{u.recorded_date}</span></div>
                          <div className="text-stone-600 mt-0.5">{u.note}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setUpdateCropId(crop.id)}
                    className="w-full py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-bold cursor-pointer"
                  >
                    + {t('addProgressUpdateBtn').replace(/^\+\s*/, '')}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {updateCropId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={addUpdate} className="bg-white w-full max-w-md rounded-2xl p-5 space-y-3 shadow-2xl">
            <h3 className="font-extrabold text-lg">Add Crop Stage Update</h3>
            <select value={stage} onChange={(e) => setStage(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white">
              <option value="plantation">Plantation</option>
              <option value="growing">Growing</option>
              <option value="flowering">Flowering</option>
              <option value="fruit_development">Fruit Development</option>
              <option value="harvest_ready">Harvest Ready</option>
            </select>
            <textarea required rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Describe crop health, Brix, curing, sizing..." className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm" />
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-stone-100 text-xs font-bold cursor-pointer">
              <Camera className="w-4 h-4" /> {photoUrl ? 'Photo Ready ✓' : 'Attach Compressed Photo'}
              <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
            </label>
            <div className="flex gap-2 justify-end pt-2">
              <button type="button" onClick={() => setUpdateCropId(null)} className="px-4 py-2 rounded-xl bg-stone-100 text-xs font-bold cursor-pointer">Cancel</button>
              <button className="px-4 py-2 rounded-xl bg-[#14532D] text-white text-xs font-bold cursor-pointer">Save Update</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
