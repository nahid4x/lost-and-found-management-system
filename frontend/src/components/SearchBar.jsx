import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X, MapPin, Tag, CalendarDays } from 'lucide-react';
import { CATEGORIES } from '../lib/util.js';
import '../styles/searchbar.css';

const RADII = [1, 2, 5, 10, 25, 50];

const pad = (n) => String(n).padStart(2, '0');
/** Local yyyy-mm-dd (toISOString would shift the day for users ahead of UTC, e.g. Dhaka). */
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Default range: the same day last month (clamped to month end) up to today. */
export function defaultRange(today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  const lastDayPrev = new Date(y, m, 0).getDate();
  const from = new Date(y, m - 1, Math.min(today.getDate(), lastDayPrev));
  return { from: iso(from), to: iso(today) };
}

/** Search box for the item lists, with category, From/To date and "near me" filters. */
export default function SearchBar({ q, setQ, f, set, locate, clearLocation, clearAll }) {
  const { t } = useTranslation();
  const def = useMemo(() => defaultRange(), []);

  // Fill last month -> today whenever BOTH dates are empty: first load, after "Clear", and when
  // the parent empties them again (e.g. switching from Lost to Found items).
  // - One set() per pass: if the parent builds the next state from the current one, two calls in
  //   the same pass overwrite each other. The effect runs again after each update and fills "To".
  // - Runs after every render (no deps) so it still notices a parent reset that leaves the
  //   dates "empty -> empty". `tries` stops it if the parent keeps rejecting the value.
  // - Clearing just one field by hand is left alone, so the user can still edit freely.
  const refill = useRef(true);
  const tries = useRef(0);
  useEffect(() => {
    if (f.from && f.to) { refill.current = false; tries.current = 0; return; }
    if (!f.from && !f.to) refill.current = true;
    if (!refill.current || tries.current >= 4) return;
    tries.current += 1;
    if (f.from) set('to', def.to);
    else set('from', def.from);
  });

  // Picking a radius while the location is off: save the radius first, then ask for the
  // location on the next render (never two parent updates in the same pass).
  const want = useRef('');
  useEffect(() => {
    if (want.current && String(f.radiusKm) === want.current) {
      want.current = '';
      locate();
    }
  });

  const radius = String(f.radiusKm || '10');
  const dateChanged = Boolean((f.from && f.from !== def.from) || (f.to && f.to !== def.to));
  const active = Boolean(f.category || f.lat || dateChanged);
  const catName = (k) => t(`cat.${k}`, { defaultValue: CATEGORIES.find((c) => c[0] === k)?.[1] ?? k });

  const onNear = (e) => {
    const v = e.target.value;
    if (!v) { want.current = ''; clearLocation(); return; }
    if (f.lat) { set('radiusKm', v); return; }
    if (String(f.radiusKm) === v) { locate(); return; }
    want.current = v;
    set('radiusKm', v);
  };

  return (
    <form className="sbar" role="search" aria-label={t('items.filters')} onSubmit={(e) => e.preventDefault()}>
      <div className="sbar-main">
        <Search size={20} className="sbar-ic" aria-hidden />
        <input className="sbar-input" type="search" aria-label={t('items.search')} value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} />
        {q && <button type="button" className="sbar-round" aria-label={t('items.clear')} onClick={() => setQ('')}><X size={16} /></button>}
      </div>

      <div className="sbar-filters">
        <div className="sbar-sel">
          <Tag size={16} className="sbar-sel-ic" aria-hidden />
          <select className="select" aria-label={t('items.category')} value={f.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">{t('items.allCategories')}</option>
            {CATEGORIES.map(([k]) => <option key={k} value={k}>{catName(k)}</option>)}
          </select>
        </div>

        {[['from', 'items.fromDate'], ['to', 'items.toDate']].map(([k, label]) => (
          <label key={k} className="sbar-filter sbar-datef">
            <CalendarDays size={16} aria-hidden />
            <span className="sbar-filter-t">{t(label)}</span>
            <input
              type="date"
              value={f[k]}
              min={k === 'to' ? f.from || undefined : undefined}
              max={k === 'from' ? f.to || def.to : def.to}
              onChange={(e) => set(k, e.target.value)}
            />
          </label>
        ))}

        <div className="sbar-sel">
          <MapPin size={16} className="sbar-sel-ic" aria-hidden />
          <select className="select" aria-label={t('items.nearMe')} value={f.lat ? radius : ''} onChange={onNear}>
            <option value="">{t('items.nearMe')}</option>
            {RADII.map((r) => <option key={r} value={String(r)}>{t('items.nearMe')} · {t('items.km', { value: r })}</option>)}
          </select>
        </div>

        {active && <button type="button" className="sbar-clear" onClick={() => { refill.current = true; clearAll(); }}><X size={14} /> {t('items.clear')}</button>}
      </div>
    </form>
  );
}