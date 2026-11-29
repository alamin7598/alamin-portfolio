import React, { useEffect, useMemo, useState } from 'react';
import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, LocateFixed, Moon, MoonStar, Sun, Sunrise, Sunset,
  type LucideIcon,
} from 'lucide-react';
import { adminApi } from './api';
import { Card, Field, Toggle, btnGhost, input } from './ui';
import { useT, type T } from './i18n';
import {
  SKY_CITIES, SKY_METHODS, nextPrayer, skyDay, skyOf, skyPosition, ymdIn,
  type PrayerKey, type SkyCondition, type SkyMethod, type SkySettings, type SkyWeather,
} from '../../shared/sky';
import type { SiteDocT } from './pages';

/*
 * Dashboard sky, as on the owner's other project: a live clock (with the Hijri date), the sun's path between
 * sunrise and sunset (the moon's at night), the current weather and today's five prayer times with the next one
 * highlighted and counting down. Made for the purple Overview banner (white text on the gradient), so it looks
 * the same in the light and the dark theme. Prayer times are calculated here with adhan (no network); the
 * weather comes through /api/admin?action=sky_weather and is simply left out when it cannot be loaded.
 */

const localeOf = (lang: string) => (lang === 'bn' ? 'bn-BD' : lang === 'ar' ? 'ar' : 'en-GB');
/** Latin digits in every language, like the rest of the dashboard. */
const fmt = (lang: string, opts: Intl.DateTimeFormatOptions, extra = '') => {
  const base = localeOf(lang);
  try { return new Intl.DateTimeFormat(`${base}-u-${extra}nu-latn`, opts); } catch { return new Intl.DateTimeFormat(base, opts); }
};

/** Ticks once a second (the clock); everything else is worked out from it. */
const useNow = () => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  return now;
};

const prayerName = (t: T, k: PrayerKey) => ({
  fajr: t('Fajr'), sunrise: t('Sunrise'), dhuhr: t('Dhuhr'), asr: t('Asr'), maghrib: t('Maghrib'), isha: t('Isha'),
}[k]);

const conditionName = (t: T, c: SkyCondition) => ({
  clear: t('Clear sky'), mostlyClear: t('Mostly clear'), partlyCloudy: t('Partly cloudy'), cloudy: t('Cloudy'), fog: t('Foggy'),
  drizzle: t('Drizzle'), rain: t('Rain'), snow: t('Snow'), thunder: t('Thunderstorm'),
}[c]);

export const methodName = (t: T, m: SkyMethod) => ({
  Karachi: t('University of Islamic Sciences, Karachi'), MuslimWorldLeague: t('Muslim World League'), UmmAlQura: t('Umm al-Qura, Makkah'),
  Egyptian: t('Egyptian General Authority of Survey'), Dubai: t('Dubai (UAE)'), Qatar: t('Qatar'), Kuwait: t('Kuwait'),
  MoonsightingCommittee: t('Moonsighting Committee'), NorthAmerica: t('ISNA (North America)'), Singapore: t('Singapore'),
  Turkey: t('Diyanet (Turkey)'), Tehran: t('Institute of Geophysics, Tehran'),
}[m]);

const ICON: Record<SkyCondition, [LucideIcon, LucideIcon]> = {
  clear: [Sun, Moon], mostlyClear: [CloudSun, CloudMoon], partlyCloudy: [CloudSun, CloudMoon], cloudy: [Cloud, Cloud], fog: [CloudFog, CloudFog],
  drizzle: [CloudDrizzle, CloudDrizzle], rain: [CloudRain, CloudRain], snow: [CloudSnow, CloudSnow], thunder: [CloudLightning, CloudLightning],
};

/** "1 h 20 min" / "8 min" until `ms` from `now` (rounded up to the minute, so it never says 0 too early). */
const until = (t: T, ms: number) => {
  const mins = Math.max(0, Math.ceil(ms / 60_000));
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? (m ? t('{h} h {m} min', { h, m }) : t('{h} h', { h })) : t('{m} min', { m });
};

/** Weather for the place, refreshed every 15 minutes and when the device comes back online. Null = none to show. */
const useWeather = (s: SkySettings) => {
  const [w, setW] = useState<SkyWeather | null>(null);
  useEffect(() => {
    if (!s.showWeather) { setW(null); return; }
    let live = true;
    const load = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { setW(null); return; }
      const q = `&lat=${encodeURIComponent(s.lat)}&lng=${encodeURIComponent(s.lng)}&tz=${encodeURIComponent(s.tz)}&units=${s.units}`;
      adminApi<{ weather: SkyWeather | null }>('sky_weather', undefined, q).then(r => live && setW(r.weather || null)).catch(() => live && setW(null));
    };
    // A short wait, so typing coordinates in the settings asks once, not for every key.
    const first = window.setTimeout(load, 400);
    const id = window.setInterval(load, 15 * 60_000);
    const off = () => setW(null);
    window.addEventListener('online', load);
    window.addEventListener('offline', off);
    return () => { live = false; window.clearTimeout(first); window.clearInterval(id); window.removeEventListener('online', load); window.removeEventListener('offline', off); };
  }, [s.lat, s.lng, s.tz, s.units, s.showWeather]);
  return w;
};

/** Clouds and rain drifting behind the clock card (still when the device asks for reduced motion). */
const SKY_CSS = `
@keyframes a-sky-drift { from { transform: translateX(-8%); } to { transform: translateX(8%); } }
@keyframes a-sky-rain { to { background-position: -40px 120px; } }
.a-sky-cloud { animation: a-sky-drift 26s ease-in-out infinite alternate; }
.a-sky-cloud-slow { animation-duration: 38s; animation-direction: alternate-reverse; }
.a-sky-rain { background-image: repeating-linear-gradient(105deg, rgb(255 255 255 / .5) 0 1px, transparent 1px 14px); animation: a-sky-rain 1.2s linear infinite; }
@media (prefers-reduced-motion: reduce) { .a-sky-cloud, .a-sky-rain { animation: none; } }
`;
const Clouds = ({ w }: { w: SkyWeather }) => {
  const wet = w.condition === 'rain' || w.condition === 'drizzle' || w.condition === 'thunder' || w.condition === 'snow';
  if (!(w.cloud >= 35 || w.condition === 'cloudy' || w.condition === 'fog' || wet)) return null;
  const strong = w.cloud >= 70 || w.condition === 'cloudy' || wet;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <span className={`a-sky-cloud absolute -top-10 start-[6%] h-20 w-56 rounded-full bg-white blur-2xl ${strong ? 'opacity-25' : 'opacity-15'}`} />
      <span className={`a-sky-cloud a-sky-cloud-slow absolute end-[10%] top-8 h-16 w-64 rounded-full bg-white blur-3xl ${strong ? 'opacity-20' : 'opacity-10'}`} />
      {wet && <span className="a-sky-rain absolute inset-0 opacity-20" />}
    </div>
  );
};

/* The arc: x from 10 to 230, the horizon at y 50, the top at y 10. */
const arcPoint = (f: number) => ({ x: 10 + 220 * f, y: 50 - 40 * Math.sin(Math.PI * f) });
const arcPath = (to = 1) => Array.from({ length: 41 }, (_, i) => arcPoint((i / 40) * to)).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

/**
 * The whole sky block for the Overview banner: clock card (time, date, Hijri date, weather, sun arc) and,
 * under it, today's prayer times. Put it inside the `.admin-hero` section (white text on purple).
 * `sky` is `doc.settings.sky` (missing = Dhaka defaults).
 */
export const DashboardSky = ({ sky, className = '' }: { sky?: Partial<SkySettings> | null; className?: string }) => {
  const t = useT();
  const s = useMemo(() => skyOf(sky), [sky]);
  const now = useNow();
  const weather = useWeather(s);
  const today = ymdIn(now, s.tz);
  const dayKey = `${today.y}-${today.m}-${today.d}`;
  // Recalculated when the day changes at the place or the settings change (not every second).
  const day = useMemo(() => skyDay(s, now), [s, dayKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const lang = t.lang;
  const hour12 = s.clock === '12';

  const clock = fmt(lang, { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12, timeZone: s.tz }).formatToParts(now);
  const part = (type: string) => clock.find(p => p.type === type)?.value ?? '';
  const timeOf = (ms: number, short = false) => {
    const p = fmt(lang, { hour: 'numeric', minute: '2-digit', hour12, timeZone: s.tz }).formatToParts(ms);
    const v = (type: string) => p.find(x => x.type === type)?.value ?? '';
    return short || !hour12 ? `${v('hour')}:${v('minute')}` : `${v('hour')}:${v('minute')} ${v('dayPeriod')}`;
  };
  const date = fmt(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: s.tz }).format(now);
  const hijri = s.showHijri ? (() => {
    try {
      // Day, month and year only; the era is added in each language's own words ("AH", "হিজরি", "هـ").
      const p = fmt(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: s.tz }, 'ca-islamic-umalqura-').formatToParts(now + s.hijriOffset * 86400_000);
      const v = (type: string) => p.find(x => x.type === type)?.value ?? '';
      return v('month') && v('year') ? t('{day} {month} {year} AH', { day: v('day'), month: v('month'), year: v('year') }) : '';
    } catch { return ''; }
  })() : '';

  const pos = skyPosition(day, now);
  const body = arcPoint(pos.f);
  const at = (k: PrayerKey) => day.times.find(p => p.key === k)!.at;
  const WIcon = weather ? ICON[weather.condition][weather.isDay ? 0 : 1] : null;
  const night = weather ? !weather.isDay : !pos.isDay;
  const source = t('Prayer times: {method}, Asr {madhab} · Weather: Open-Meteo', { method: methodName(t, s.method), madhab: s.madhab === 'hanafi' ? t('Hanafi') : t('Shafi') });

  return (
    <div className={`space-y-2.5 text-white ${className}`}>
      <style>{SKY_CSS}</style>
      <div className={`relative overflow-hidden rounded-2xl border border-white/15 px-4 py-3 backdrop-blur-md ${night ? 'bg-indigo-950/30' : 'bg-white/[0.08]'}`}>
        {weather && <Clouds w={weather} />}
        <div className="relative flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[0.68rem] font-bold uppercase tracking-[0.14em] text-white/60">{t('{city} · now', { city: s.city })}</p>
            <p className="flex items-baseline gap-1 font-extrabold tabular-nums" dir="ltr">
              <span className="text-[1.7rem] leading-tight tracking-tight">{part('hour')}:{part('minute')}</span>
              <span className="text-sm text-white/55">{part('second')}</span>
              {hour12 && <span className="text-xs font-bold text-white/75">{part('dayPeriod')}</span>}
            </p>
            <p className="truncate text-xs font-semibold text-white/80">{date}</p>
            {hijri && <p className="flex items-center gap-1 truncate text-xs text-[#fde68a]/90"><MoonStar size={12} className="shrink-0" aria-hidden />{hijri}</p>}
          </div>
          {weather && WIcon && (
            <div className="shrink-0 text-end" title={t('Feels like {n}° · Humidity {h}% · Wind {w} km/h', { n: weather.feels, h: weather.humidity, w: weather.wind })}>
              <div className="flex items-center justify-end gap-2">
                <WIcon size={26} className="shrink-0 text-[#fde68a]" aria-hidden />
                <span className="text-2xl font-extrabold leading-tight tabular-nums" dir="ltr">{weather.temp}°{weather.units === 'f' ? 'F' : ''}</span>
              </div>
              <p className="whitespace-nowrap text-[0.72rem] font-semibold leading-tight text-white/80">{conditionName(t, weather.condition)}</p>
              <p className="whitespace-nowrap text-[0.68rem] leading-tight text-white/60 tabular-nums">{t('H {max}° · L {min}°', { max: weather.max, min: weather.min })}</p>
            </div>
          )}
        </div>
        <figure className="relative mt-1.5" dir="ltr" title={`${timeOf(pos.from)} – ${timeOf(pos.to)}`}>
          <svg viewBox="0 0 240 58" className="h-[3.6rem] w-full" role="img" aria-label={pos.isDay ? t("The sun's position in the sky now") : t('Night: time until sunrise')}>
            <defs>
              <radialGradient id="a-sky-glow">
                <stop offset="0" stopColor={pos.isDay ? '#fde68a' : '#e0e7ff'} stopOpacity="0.9" />
                <stop offset="1" stopColor={pos.isDay ? '#fde68a' : '#e0e7ff'} stopOpacity="0" />
              </radialGradient>
            </defs>
            <line x1="2" x2="238" y1="50" y2="50" stroke="white" strokeOpacity="0.22" />
            <path d={arcPath()} fill="none" stroke="white" strokeOpacity="0.28" strokeDasharray="2 3" />
            <path d={arcPath(pos.f)} fill="none" stroke={pos.isDay ? '#fbbf24' : '#c7d2fe'} strokeOpacity="0.95" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx={body.x} cy={body.y} r="11" fill="url(#a-sky-glow)" />
            {pos.isDay
              ? <circle cx={body.x} cy={body.y} r="5" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1.5" />
              : <circle cx={body.x} cy={body.y} r="4.2" fill="#e0e7ff" />}
          </svg>
          <figcaption className="flex items-center justify-between gap-2 text-[0.7rem] font-semibold text-white/75">
            <span className="inline-flex items-center gap-1"><Sunrise size={13} className="text-[#fde68a]" aria-hidden />{t('Sunrise')} <b className="tabular-nums" dir="ltr">{timeOf(now >= at('maghrib') ? day.tomorrowSunrise : at('sunrise'))}</b></span>
            <span className="hidden truncate text-white/60 sm:inline">{pos.isDay ? t('Sunset in {time}', { time: until(t, pos.to - now) }) : t('Sunrise in {time}', { time: until(t, pos.to - now) })}</span>
            <span className="inline-flex items-center gap-1"><Sunset size={13} className="text-[#fda4af]" aria-hidden />{t('Sunset')} <b className="tabular-nums" dir="ltr">{timeOf(at('maghrib'))}</b></span>
          </figcaption>
        </figure>
      </div>
      {s.showPrayers && <PrayerStrip t={t} day={day} now={now} timeOf={timeOf} source={source} city={s.city} />}
    </div>
  );
};

/** Today's five prayers as one segmented group; the next one is white and counts down. */
const PrayerStrip = ({ t, day, now, timeOf, source, city }: { t: T; day: ReturnType<typeof skyDay>; now: number; timeOf: (ms: number, short?: boolean) => string; source: string; city: string }) => {
  const next = nextPrayer(day, now);
  // After Isha the strip shows tomorrow's Fajr in the Fajr cell.
  const five = day.times.filter(p => p.key !== 'sunrise').map(p => (p.key === next.key && next.at === day.tomorrowFajr ? next : p));
  return (
    <ul className="grid grid-cols-5 gap-1 rounded-xl border border-white/15 bg-white/10 p-1 backdrop-blur-md" title={source} aria-label={t("Today's prayer times ({city})", { city })}>
      {five.map(p => {
        const isNext = p.key === next.key;
        const past = !isNext && p.at <= now;
        return (
          <li key={p.key} aria-current={isNext ? 'time' : undefined}
            className={`flex min-w-0 flex-col items-center justify-center rounded-lg px-1 py-1.5 text-center leading-tight ${isNext ? 'bg-white text-purple-900 shadow-[0_8px_20px_-10px_rgb(0_0_0/0.5)]' : 'text-white'} ${past ? 'opacity-55' : ''}`}>
            <span className={`max-w-full truncate text-[0.68rem] font-semibold ${isNext ? 'text-fuchsia-700' : 'text-white/75'}`}>{prayerName(t, p.key)}</span>
            <span className="text-sm font-bold tabular-nums" dir="ltr">{timeOf(p.at, true)}</span>
            {isNext && <span className="max-w-full truncate text-[0.62rem] font-semibold text-purple-700/80">{t('in {time}', { time: until(t, p.at - now) })}</span>}
          </li>
        );
      })}
    </ul>
  );
};

/* ============ Settings: Profile & business → Dashboard clock ============ */

/** A number field that can be typed freely ("-", "23.") and is saved once it is a valid number in range. */
const NumField = ({ label: l, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) => {
  const [text, setText] = useState(String(value));
  useEffect(() => { if (Number(text) !== value) setText(String(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const bad = text.trim() === '' || !Number.isFinite(Number(text)) || Number(text) < min || Number(text) > max;
  return (
    <Field label={l} hint={bad ? `${min} … ${max}` : undefined}>
      <input className={`${input} ${bad ? 'border-rose-400' : ''}`} inputMode="decimal" dir="ltr" value={text}
        onChange={e => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() && Number.isFinite(n) && n >= min && n <= max) onChange(Math.round(n * 10_000) / 10_000); }}
        onBlur={() => bad && setText(String(value))} />
    </Field>
  );
};

const ZONES: string[] = (() => {
  try { return (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') || []; } catch { return []; }
})();

/**
 * Where the dashboard clock is and how it shows the prayer times and weather. Saved with the other site
 * settings (settings.sky, cleaned on the server in api/_lib/sky.ts). Shows a live preview of the banner block.
 */
export const SkySettingsCard = ({ doc, update }: { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void }) => {
  const t = useT();
  const s = skyOf(doc.settings.sky);
  const set = (patch: Partial<SkySettings>) => update({ settings: { ...doc.settings, sky: { ...s, ...patch } } });
  const [locating, setLocating] = useState(false);
  const [locErr, setLocErr] = useState('');
  const preset = SKY_CITIES.find(c => c.city === s.city && Math.abs(c.lat - s.lat) < 0.01 && Math.abs(c.lng - s.lng) < 0.01);
  const zones = ZONES.includes(s.tz) || !ZONES.length ? ZONES : [s.tz, ...ZONES];
  const locate = () => {
    if (!navigator.geolocation) { setLocErr(t('This browser cannot share its location.')); return; }
    setLocating(true); setLocErr('');
    navigator.geolocation.getCurrentPosition(
      p => {
        setLocating(false);
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        set({ lat: Math.round(p.coords.latitude * 10_000) / 10_000, lng: Math.round(p.coords.longitude * 10_000) / 10_000, ...(tz ? { tz } : {}) });
      },
      () => { setLocating(false); setLocErr(t('Could not get your location. Allow location access or type the coordinates.')); },
      { timeout: 10_000, maximumAge: 600_000 },
    );
  };
  const select = `${input} pe-8`;
  return (
    <Card title={t('Dashboard clock, prayer times and weather')} hint={t('Shown on the Overview banner. Prayer times are calculated on your device; the weather comes from Open-Meteo. Only you see this place: it is never shown on the website.')}>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Quick pick')} hint={t('Fills in the place, time zone and the usual calculation method.')}>
              <select className={select} value={preset?.city || ''} onChange={e => { const c = SKY_CITIES.find(x => x.city === e.target.value); if (c) set({ ...c }); }}>
                <option value="">{t('Choose a city…')}</option>
                {SKY_CITIES.map(c => <option key={c.city} value={c.city}>{c.city}</option>)}
              </select>
            </Field>
            <Field label={t('City name')}>
              <input className={input} maxLength={60} value={s.city} onChange={e => set({ city: e.target.value })} />
            </Field>
            <NumField label={t('Latitude')} value={s.lat} min={-90} max={90} onChange={lat => set({ lat })} />
            <NumField label={t('Longitude')} value={s.lng} min={-180} max={180} onChange={lng => set({ lng })} />
            <Field label={t('Time zone')}>
              {zones.length
                ? <select className={select} dir="ltr" value={s.tz} onChange={e => set({ tz: e.target.value })}>{zones.map(z => <option key={z} value={z}>{z}</option>)}</select>
                : <input className={input} dir="ltr" value={s.tz} onChange={e => set({ tz: e.target.value })} />}
            </Field>
            <div className="flex flex-col justify-end">
              <button type="button" className={btnGhost} onClick={locate} disabled={locating}><LocateFixed size={15} />{locating ? t('Finding you…') : t('Use my current location')}</button>
              {locErr && <p className="mt-1.5 text-[0.8rem] text-rose-500" role="alert">{locErr}</p>}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Calculation method')}>
              <select className={select} value={s.method} onChange={e => set({ method: e.target.value as SkyMethod })}>
                {SKY_METHODS.map(m => <option key={m} value={m}>{methodName(t, m)}</option>)}
              </select>
            </Field>
            <Field label={t('Asr time')}>
              <select className={select} value={s.madhab} onChange={e => set({ madhab: e.target.value as SkySettings['madhab'] })}>
                <option value="hanafi">{t('Hanafi (later Asr)')}</option>
                <option value="shafi">{t('Shafi, Maliki, Hanbali (earlier Asr)')}</option>
              </select>
            </Field>
            <Field label={t('Clock')}>
              <select className={select} value={s.clock} onChange={e => set({ clock: e.target.value as SkySettings['clock'] })}>
                <option value="12">{t('12-hour (3:45 PM)')}</option>
                <option value="24">{t('24-hour (15:45)')}</option>
              </select>
            </Field>
            <Field label={t('Temperature')}>
              <select className={select} value={s.units} onChange={e => set({ units: e.target.value as SkySettings['units'] })}>
                <option value="c">{t('Celsius (°C)')}</option>
                <option value="f">{t('Fahrenheit (°F)')}</option>
              </select>
            </Field>
            <Field label={t('Hijri date adjustment')} hint={t('Add or take away days when the local moon sighting differs from the calculated date.')}>
              <select className={select} value={s.hijriOffset} onChange={e => set({ hijriOffset: Number(e.target.value) })}>
                {[-2, -1, 0, 1, 2].map(n => <option key={n} value={n}>{n === 0 ? t('As calculated') : n > 0 ? t('+{n} day(s)', { n }) : t('{n} day(s)', { n })}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex flex-col gap-3">
            <Toggle checked={s.showPrayers} onChange={v => set({ showPrayers: v })}>{t('Show prayer times')}</Toggle>
            <Toggle checked={s.showWeather} onChange={v => set({ showWeather: v })}>{t('Show the weather')}</Toggle>
            <Toggle checked={s.showHijri} onChange={v => set({ showHijri: v })}>{t('Show the Hijri date')}</Toggle>
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-sm font-semibold text-a-ink-2">{t('Preview')}</div>
          <div className="admin-hero rounded-[1.25rem] p-3">
            <DashboardSky sky={s} />
          </div>
        </div>
      </div>
    </Card>
  );
};
