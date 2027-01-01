import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { ALL_INDIAN_STATES, getDistrictsForState, getTalukasForDistrict } from '../data/indiaLocations';
import { useApp } from '../context/AppContext';

export interface AddressValue {
  state: string;
  district: string;
  taluka: string;
  pincode: string;
  village: string;
}

export function IndiaAddressPicker({
  value,
  onChange,
  required = false,
  compact = false,
}: {
  value: AddressValue;
  onChange: (next: AddressValue) => void;
  required?: boolean;
  compact?: boolean;
}) {
  const { t } = useApp();
  const [customTalukaMode, setCustomTalukaMode] = useState(false);

  const districts = getDistrictsForState(value.state);
  const talukas = getTalukasForDistrict(value.district);
  const isCustomTaluka = customTalukaMode || (value.taluka && !talukas.includes(value.taluka) && talukas.length > 0);

  const handleState = (state: string) => {
    const nextDistricts = getDistrictsForState(state);
    const firstDist = nextDistricts[0] || '';
    const nextTalukas = getTalukasForDistrict(firstDist);
    setCustomTalukaMode(false);
    onChange({
      ...value,
      state,
      district: firstDist,
      taluka: nextTalukas[0] || '',
    });
  };

  const handleDistrict = (district: string) => {
    const nextTalukas = getTalukasForDistrict(district);
    setCustomTalukaMode(false);
    onChange({
      ...value,
      district,
      taluka: nextTalukas[0] || '',
    });
  };

  const handleTalukaSelect = (val: string) => {
    if (val === '__custom__') {
      setCustomTalukaMode(true);
      onChange({ ...value, taluka: '' });
    } else {
      setCustomTalukaMode(false);
      onChange({ ...value, taluka: val });
    }
  };

  const cls = 'w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white outline-none focus:border-[#14532D] focus:ring-2 focus:ring-emerald-100 transition';
  const lbl = 'block text-xs font-bold text-stone-700 mb-1';

  return (
    <div className="space-y-3">
      {!compact && (
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
          <MapPin className="w-3.5 h-3.5" /> {t('addressSection')}
        </div>
      )}

      {/* Strict requested order: 1. State -> 2. District -> 3. Taluka -> 4. PIN Code -> 5. Village (manual entry) */}
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className={lbl}>{t('stateLabel')} {required ? '*' : ''}</label>
          <select required={required} value={value.state} onChange={(e) => handleState(e.target.value)} className={cls}>
            <option value="">{t('selectState')}</option>
            {ALL_INDIAN_STATES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>

        <div>
          <label className={lbl}>{t('districtLabel')} {required ? '*' : ''}</label>
          <select
            required={required}
            disabled={!value.state}
            value={value.district}
            onChange={(e) => handleDistrict(e.target.value)}
            className={`${cls} disabled:bg-stone-100 disabled:text-stone-400`}
          >
            <option value="">{t('selectDistrict')}</option>
            {districts.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        <div>
          <label className={lbl}>{t('talukaLabel')} {required ? '*' : ''}</label>
          {isCustomTaluka ? (
            <div className="flex gap-1.5">
              <input
                required={required}
                value={value.taluka}
                onChange={(e) => onChange({ ...value, taluka: e.target.value })}
                placeholder={t('enterTaluka')}
                className={cls}
              />
              {talukas.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomTalukaMode(false);
                    onChange({ ...value, taluka: talukas[0] || '' });
                  }}
                  className="px-2.5 rounded-xl bg-stone-100 text-xs font-semibold text-stone-700 hover:bg-stone-200 shrink-0 cursor-pointer"
                >
                  List
                </button>
              )}
            </div>
          ) : (
            <select
              required={required}
              disabled={!value.district}
              value={value.taluka}
              onChange={(e) => handleTalukaSelect(e.target.value)}
              className={`${cls} disabled:bg-stone-100 disabled:text-stone-400`}
            >
              <option value="">{t('selectTaluka')}</option>
              {talukas.map((tk) => (
                <option key={tk} value={tk}>{tk}</option>
              ))}
              <option value="__custom__">{t('otherTalukaType')}</option>
            </select>
          )}
        </div>

        <div>
          <label className={lbl}>{t('pincodeLabel')} {required ? '*' : ''}</label>
          <input
            required={required}
            type="text"
            inputMode="numeric"
            maxLength={6}
            pattern="\d{6}"
            value={value.pincode}
            onChange={(e) => onChange({ ...value, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
            placeholder="e.g. 422303"
            className={`${cls} font-mono tracking-wider`}
          />
        </div>

        <div className="sm:col-span-2">
          <label className={lbl}>{t('villageLabel')} {required ? '*' : ''}</label>
          <input
            required={required}
            value={value.village}
            onChange={(e) => onChange({ ...value, village: e.target.value })}
            placeholder={t('villagePlaceholder')}
            className={cls}
          />
        </div>
      </div>
    </div>
  );
}
