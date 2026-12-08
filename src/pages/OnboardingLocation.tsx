import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Check } from 'lucide-react';
import * as API from '../services/api';

type CountryOption = { name: string; isoCode: string; flag: string };
type RegionOption = { name: string; isoCode: string; countryCode: string };

function getCurrentUserId(currentUser: any) {
  return currentUser?.id || API.getUserId() || '';
}

export function OnboardingLocation({
  currentUser,
  onBack,
  onComplete,
}: {
  currentUser?: any;
  onBack?: () => void;
  onComplete?: () => void;
}) {
  const navigate = useNavigate();
  const [countryOptions, setCountryOptions] = useState<CountryOption[]>([]);
  const [regions, setRegions] = useState<RegionOption[]>([]);
  const [selectedCountry, setSelectedCountry] = useState(String(currentUser?.country || currentUser?.country_name || ''));
  const [selectedLocation, setSelectedLocation] = useState(String(currentUser?.city || ''));
  const [locationSearch, setLocationSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingRegions, setLoadingRegions] = useState(false);
  const [error, setError] = useState('');

  const userId = useMemo(() => getCurrentUserId(currentUser), [currentUser]);
  const accountCountry = String(currentUser?.country || currentUser?.country_name || '');
  const countryValue = accountCountry || selectedCountry;
  const normalizedCountryValue = countryValue.trim().toLocaleLowerCase();
  const selectedCountryOption = countryOptions.find((country) =>
    country.name.toLocaleLowerCase() === normalizedCountryValue || country.isoCode.toLocaleLowerCase() === normalizedCountryValue
  );
  const filteredRegions = regions.filter((region) => region.name.toLocaleLowerCase().includes(locationSearch.trim().toLocaleLowerCase()));

  useEffect(() => {
    let cancelled = false;
    void import('country-state-city/lib/country')
      .then(({ default: Country }) => {
        if (cancelled) return;
        const options = Country.getAllCountries()
          .map(({ name, isoCode, flag }) => ({ name, isoCode, flag }))
          .sort((left, right) => left.name.localeCompare(right.name));
        setCountryOptions(options);
      })
      .catch(() => {
        if (!cancelled) setError('Country data could not be loaded. Please refresh and try again.');
      });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (accountCountry) setSelectedCountry(accountCountry);
  }, [accountCountry]);

  useEffect(() => {
    if (!selectedCountryOption) {
      setRegions([]);
      return;
    }

    let cancelled = false;
    setLoadingRegions(true);
    setLocationSearch('');
    setSelectedLocation('');
    void import('country-state-city/lib/state')
      .then(({ getStatesOfCountry }) => {
        if (cancelled) return;
        const countryRegions = getStatesOfCountry(selectedCountryOption.isoCode)
          .map(({ name, isoCode, countryCode }) => ({ name, isoCode, countryCode }))
          .sort((left, right) => left.name.localeCompare(right.name));
        setRegions(countryRegions.length ? countryRegions : [{
          name: selectedCountryOption.name,
          isoCode: selectedCountryOption.isoCode,
          countryCode: selectedCountryOption.isoCode,
        }]);
        setLoadingRegions(false);
      })
      .catch(() => {
        if (cancelled) return;
        setRegions([]);
        setError('Location data could not be loaded. Please try again.');
        setLoadingRegions(false);
      });

    return () => { cancelled = true; };
  }, [selectedCountryOption?.isoCode]);

  const handleFinish = async () => {
    const countryToSave = selectedCountryOption?.name || accountCountry || selectedCountry;
    if (!countryToSave) {
      setError('Please choose your country first.');
      return;
    }
    if (!selectedLocation) {
      setError('Please select a state or region to continue.');
      return;
    }
    if (!userId) {
      setError('We could not find your account. Please sign in again.');
      return;
    }

    setLoading(true);
    try {
      await API.updateUserProfile(userId, {
        country: countryToSave,
        city: selectedLocation,
        travel_destination_city: selectedLocation,
      });

      const storedRaw = sessionStorage.getItem('junto-current-user');
      if (storedRaw) {
        const stored = JSON.parse(storedRaw);
        sessionStorage.setItem('junto-current-user', JSON.stringify({
          ...stored,
          country: countryToSave,
          city: selectedLocation,
          location: selectedLocation,
        }));
      }

      onComplete?.();
    } catch (err: any) {
      setError(err.message || 'Failed to save your location.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="location-onboarding">
      <div className="location-shell">
        <header className="location-progress-row">
          <button type="button" onClick={onBack || (() => navigate('/onboarding/interests'))} className="location-back" aria-label="Go back">
            <ArrowLeft size={19} />
          </button>
          <div className="location-progress-track" aria-label="Step 2 of 2"><div className="location-progress-fill" /></div>
          <span className="location-step-count">2/2</span>
        </header>

        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: 'easeOut' }} className="location-content">
          <div className="location-heading">
            <p className="location-eyebrow">Bring your feed closer</p>
            <h1>Choose your state or region</h1>
            <p className="location-description">Set your home location so we can tailor local events and recommendations.</p>
          </div>

          <div className="location-country-row">
            <span className="location-country-label">Country</span>
            {accountCountry ? (
              <span className="location-country-value">
                {selectedCountryOption?.flag || '🌍'} {selectedCountryOption?.name || accountCountry}
              </span>
            ) : (
              <select
                aria-label="Country"
                value={selectedCountryOption?.isoCode || ''}
                onChange={(event) => {
                  const country = countryOptions.find((option) => option.isoCode === event.target.value);
                  if (country) setSelectedCountry(country.name);
                  setError('');
                }}
                className="location-country-select"
              >
                <option value="">Select country</option>
                {countryOptions.map((country) => <option key={country.isoCode} value={country.isoCode}>{country.flag} {country.name}</option>)}
              </select>
            )}
          </div>

          <label className="location-search-label" htmlFor="location-search">State or region</label>
          <input
            id="location-search"
            className="location-search"
            type="search"
            placeholder={selectedCountryOption ? `Search ${selectedCountryOption.name} states or regions` : 'Choose a country first'}
            value={locationSearch}
            onChange={(event) => setLocationSearch(event.target.value)}
            disabled={!selectedCountryOption || loadingRegions}
          />

          <div className="location-results" aria-label="States and regions">
            {loadingRegions ? (
              <p className="location-status">Loading states and regions…</p>
            ) : !selectedCountryOption ? (
              <p className="location-status">Select your signup country to see its locations.</p>
            ) : filteredRegions.length === 0 ? (
              <p className="location-status">No matching states or regions.</p>
            ) : (
              filteredRegions.map((region, index) => {
                const active = selectedLocation === region.name;
                return (
                  <motion.button
                    key={`${region.countryCode}-${region.isoCode}-${region.name}`}
                    type="button"
                    initial={{ opacity: 0, y: 7 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(index * 0.012, 0.18), duration: 0.2 }}
                    onClick={() => { setSelectedLocation(region.name); setError(''); }}
                    aria-pressed={active}
                    className={`location-option${active ? ' is-selected' : ''}`}
                  >
                    <span>{region.name}</span>
                    {active && <Check size={17} />}
                  </motion.button>
                );
              })
            )}
          </div>

          {error && <p className="location-error" role="alert">{error}</p>}
        </motion.section>

        <footer className="location-footer">
          <p>{selectedLocation ? `Selected: ${selectedLocation}` : 'Select a state or region to continue'}</p>
          <button type="button" onClick={handleFinish} disabled={loading || !selectedLocation || !countryValue} className="location-continue">
            {loading ? 'Saving…' : 'Finish setup'}
            {!loading && <Check size={17} />}
          </button>
        </footer>
      </div>

      <style>{`
        .location-onboarding { min-height:100vh; box-sizing:border-box; padding:22px 24px max(20px,env(safe-area-inset-bottom)); color:#fff; background:radial-gradient(circle at 80% 8%,rgba(247,196,79,.09),transparent 25%),radial-gradient(circle at 12% 90%,rgba(83,126,194,.11),transparent 30%),linear-gradient(145deg,#08142a 0%,#101d38 58%,#091426 100%); }
        .location-shell { width:min(100%,620px); min-height:calc(100vh - 42px); margin:0 auto; display:flex; flex-direction:column; }
        .location-progress-row { display:flex; align-items:center; gap:12px; margin-bottom:clamp(28px,6vh,52px); }
        .location-back { width:38px; height:38px; display:grid; place-items:center; border:1px solid rgba(176,194,225,.13); border-radius:50%; color:#fff; background:rgba(255,255,255,.035); cursor:pointer; transition:transform .18s ease,border-color .18s ease; }
        .location-back:hover { transform:translateX(-2px); border-color:rgba(247,196,79,.38); }
        .location-progress-track { height:4px; flex:1; overflow:hidden; border-radius:999px; background:rgba(255,255,255,.09); }
        .location-progress-fill { width:100%; height:100%; border-radius:999px; background:#f7c44f; }
        .location-step-count { min-width:32px; text-align:right; color:rgba(255,255,255,.48); font-size:12px; }
        .location-content { flex:1; display:flex; flex-direction:column; min-height:0; }
        .location-heading { margin-bottom:24px; }
        .location-eyebrow { margin:0 0 8px; color:#f7c44f; font-size:11px; font-weight:750; text-transform:uppercase; }
        .location-heading h1 { margin:0; color:#fff; font-size:clamp(30px,7vw,38px); line-height:1.08; }
        .location-description { max-width:460px; margin:11px 0 0; color:rgba(255,255,255,.58); font-size:14px; line-height:1.6; }
        .location-country-row { min-height:42px; display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:20px; padding:0 12px; border:1px solid rgba(176,194,225,.11); border-radius:11px; background:rgba(255,255,255,.035); }
        .location-country-label,.location-search-label { display:block; margin-bottom:7px; color:rgba(255,255,255,.48); font-size:12px; font-weight:700; }
        .location-country-label { margin:0; }
        .location-country-value { color:#fff; font-size:13px; font-weight:650; }
        .location-country-select { max-width:72%; height:40px; border:0; outline:0; color:#fff; background:transparent; font-size:13px; text-align:right; }
        .location-country-select option { color:#101d38; }
        .location-search { width:100%; height:48px; box-sizing:border-box; margin-bottom:12px; padding:0 14px; border:1px solid rgba(176,194,225,.14); border-radius:11px; outline:0; color:#fff; background:rgba(5,12,28,.72); font-size:14px; }
        .location-search:focus { border-color:#f7c44f; box-shadow:0 0 0 3px rgba(247,196,79,.08); }
        .location-search:disabled { opacity:.55; }
        .location-results { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; max-height:min(42vh,380px); overflow:auto; padding:1px 3px 4px 1px; overscroll-behavior:contain; }
        .location-option { min-height:48px; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:10px 12px; border:1px solid rgba(176,194,225,.12); border-radius:10px; color:rgba(255,255,255,.8); background:rgba(255,255,255,.035); text-align:left; font-size:13px; cursor:pointer; transition:background .16s ease,border-color .16s ease,transform .16s ease; }
        .location-option:hover { transform:translateY(-1px); border-color:rgba(247,196,79,.38); }
        .location-option.is-selected { border-color:rgba(247,196,79,.72); color:#fff; background:rgba(247,196,79,.13); }
        .location-option svg { flex:none; color:#f7c44f; }
        .location-status { grid-column:1/-1; margin:20px 4px; color:rgba(255,255,255,.5); font-size:13px; }
        .location-error { margin:12px 0 0; color:#ff9c9c; font-size:13px; }
        .location-footer { position:sticky; bottom:0; display:flex; align-items:center; justify-content:space-between; gap:14px; margin-top:18px; padding:16px 0 max(8px,env(safe-area-inset-bottom)); background:linear-gradient(180deg,rgba(9,20,39,0),rgba(9,20,39,.96) 28%); }
        .location-footer p { max-width:52%; overflow:hidden; margin:0; color:rgba(255,255,255,.48); font-size:12px; text-overflow:ellipsis; white-space:nowrap; }
        .location-continue { min-width:150px; height:48px; display:inline-flex; align-items:center; justify-content:center; gap:8px; border:0; border-radius:999px; color:#111827; background:linear-gradient(135deg,#f7d56f,#f7bd32); font-size:13px; font-weight:800; cursor:pointer; box-shadow:0 12px 30px rgba(247,196,79,.14); transition:transform .18s ease,box-shadow .18s ease,opacity .18s ease; }
        .location-continue:hover:not(:disabled) { transform:translateY(-2px); box-shadow:0 16px 36px rgba(247,196,79,.22); }
        .location-continue:disabled { opacity:.42; cursor:not-allowed; box-shadow:none; }
        @media(max-width:560px) { .location-onboarding { padding-top:18px; padding-bottom:max(14px,env(safe-area-inset-bottom)); padding-left:16px!important; padding-right:16px!important; } .location-shell { height:calc(100dvh - 32px); min-height:0; } .location-progress-row { flex:none; margin-bottom:24px; } .location-content { flex:1; min-height:0; overflow:hidden; } .location-heading { flex:none; margin-bottom:18px; } .location-country-row,.location-search { flex:none; } .location-results { flex:1; min-height:0; max-height:none; grid-template-columns:repeat(2,minmax(0,1fr)); grid-auto-rows:minmax(46px,auto); gap:7px; } .location-option { min-height:46px; padding:9px 10px; font-size:12px; } .location-footer { flex:none; margin-top:12px; } .location-footer p { max-width:46%; line-height:1.4; white-space:normal; } .location-continue { min-width:138px; } }
      `}</style>
    </main>
  );
}
