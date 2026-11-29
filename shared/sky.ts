/**
 * Dashboard sky: the clock, today's prayer times, the sun's path and the weather on the Overview banner
 * (the same idea as the owner's other project). Shared by the dashboard (src/admin/sky.tsx), the server
 * (api/_lib/sky.ts: settings sanitizer and the cached weather lookup) and the tests.
 *
 * Prayer times are calculated on the device with the `adhan` library (no network). The weather comes from
 * Open-Meteo (free, no key) through the server, which keeps a copy for 15 minutes.
 */
import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';

/** The calculation methods adhan offers (its own names), in the order the settings list shows them. */
export const SKY_METHODS = [
  'Karachi', 'MuslimWorldLeague', 'UmmAlQura', 'Egyptian', 'Dubai', 'Qatar', 'Kuwait', 'MoonsightingCommittee',
  'NorthAmerica', 'Singapore', 'Turkey', 'Tehran',
] as const;
export type SkyMethod = (typeof SKY_METHODS)[number];

export type SkySettings = {
  /** Place name shown on the clock ("Dhaka"). */
  city: string;
  lat: number;
  lng: number;
  /** IANA time zone of the place: the clock, the date and the prayer times are shown in it. */
  tz: string;
  method: SkyMethod;
  /** Asr: Hanafi (shadow twice the length, later) or Shafi (Shafi, Maliki, Hanbali). */
  madhab: 'hanafi' | 'shafi';
  clock: '12' | '24';
  units: 'c' | 'f';
  showPrayers: boolean;
  showWeather: boolean;
  showHijri: boolean;
  /** Days added to the calculated (Umm al-Qura) Hijri date to match the local moon sighting, -2…2. */
  hijriOffset: number;
};

/** The owner is in Dhaka: Karachi method and Hanafi Asr, as the Islamic Foundation Bangladesh timetable uses. */
export const SKY_DEFAULTS: SkySettings = {
  city: 'Dhaka', lat: 23.8103, lng: 90.4125, tz: 'Asia/Dhaka', method: 'Karachi', madhab: 'hanafi',
  clock: '12', units: 'c', showPrayers: true, showWeather: true, showHijri: true, hijriOffset: 0,
};

/** Quick picks in the settings: a city fills in its coordinates, time zone and usual method. */
export const SKY_CITIES: { city: string; lat: number; lng: number; tz: string; method: SkyMethod; madhab: SkySettings['madhab'] }[] = [
  { city: 'Dhaka', lat: 23.8103, lng: 90.4125, tz: 'Asia/Dhaka', method: 'Karachi', madhab: 'hanafi' },
  { city: 'Chattogram', lat: 22.3569, lng: 91.7832, tz: 'Asia/Dhaka', method: 'Karachi', madhab: 'hanafi' },
  { city: 'Sylhet', lat: 24.8949, lng: 91.8687, tz: 'Asia/Dhaka', method: 'Karachi', madhab: 'hanafi' },
  { city: 'Rajshahi', lat: 24.3745, lng: 88.6042, tz: 'Asia/Dhaka', method: 'Karachi', madhab: 'hanafi' },
  { city: 'Khulna', lat: 22.8456, lng: 89.5403, tz: 'Asia/Dhaka', method: 'Karachi', madhab: 'hanafi' },
  { city: 'Kolkata', lat: 22.5726, lng: 88.3639, tz: 'Asia/Kolkata', method: 'Karachi', madhab: 'hanafi' },
  { city: 'Karachi', lat: 24.8607, lng: 67.0011, tz: 'Asia/Karachi', method: 'Karachi', madhab: 'hanafi' },
  { city: 'Makkah', lat: 21.4225, lng: 39.8262, tz: 'Asia/Riyadh', method: 'UmmAlQura', madhab: 'shafi' },
  { city: 'Madinah', lat: 24.4672, lng: 39.6111, tz: 'Asia/Riyadh', method: 'UmmAlQura', madhab: 'shafi' },
  { city: 'Riyadh', lat: 24.7136, lng: 46.6753, tz: 'Asia/Riyadh', method: 'UmmAlQura', madhab: 'shafi' },
  { city: 'Doha', lat: 25.2854, lng: 51.531, tz: 'Asia/Qatar', method: 'Qatar', madhab: 'shafi' },
  { city: 'Dubai', lat: 25.2048, lng: 55.2708, tz: 'Asia/Dubai', method: 'Dubai', madhab: 'shafi' },
  { city: 'Kuwait City', lat: 29.3759, lng: 47.9774, tz: 'Asia/Kuwait', method: 'Kuwait', madhab: 'shafi' },
  { city: 'Cairo', lat: 30.0444, lng: 31.2357, tz: 'Africa/Cairo', method: 'Egyptian', madhab: 'shafi' },
  { city: 'Istanbul', lat: 41.0082, lng: 28.9784, tz: 'Europe/Istanbul', method: 'Turkey', madhab: 'hanafi' },
  { city: 'Kuala Lumpur', lat: 3.139, lng: 101.6869, tz: 'Asia/Kuala_Lumpur', method: 'Singapore', madhab: 'shafi' },
  { city: 'Singapore', lat: 1.3521, lng: 103.8198, tz: 'Asia/Singapore', method: 'Singapore', madhab: 'shafi' },
  { city: 'London', lat: 51.5072, lng: -0.1276, tz: 'Europe/London', method: 'MoonsightingCommittee', madhab: 'hanafi' },
  { city: 'New York', lat: 40.7128, lng: -74.006, tz: 'America/New_York', method: 'NorthAmerica', madhab: 'shafi' },
  { city: 'Toronto', lat: 43.6532, lng: -79.3832, tz: 'America/Toronto', method: 'NorthAmerica', madhab: 'hanafi' },
];

/** Saved settings (possibly partial or from an older version) with the defaults filled in. */
export const skyOf = (s?: Partial<SkySettings> | null): SkySettings => ({ ...SKY_DEFAULTS, ...(s || {}) });

export const PRAYER_KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type PrayerKey = (typeof PRAYER_KEYS)[number];
export type PrayerTime = { key: PrayerKey; at: number };

/** Calendar date (y, m 1-12, d) of an instant in a time zone. */
export const ymdIn = (ms: number, tz: string) => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(ms);
  const n = (t: string) => Number(p.find(x => x.type === t)?.value);
  return { y: n('year'), m: n('month'), d: n('day') };
};

/**
 * Prayer times for the calendar day `ymd` at the given place. adhan reads the date's local year/month/day,
 * so the date is built at local noon: the result does not depend on the time zone of the device.
 */
export const prayerTimesOn = (s: SkySettings, ymd: { y: number; m: number; d: number }): PrayerTime[] => {
  const params = (CalculationMethod[s.method] || CalculationMethod.Karachi)();
  params.madhab = s.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const pt = new PrayerTimes(new Coordinates(s.lat, s.lng), new Date(ymd.y, ymd.m - 1, ymd.d, 12), params);
  return PRAYER_KEYS.map(key => ({ key, at: pt[key].getTime() }));
};

/** Today's times at the place, plus tomorrow's Fajr and sunrise (for the countdown and the night arc after Isha). */
export const skyDay = (s: SkySettings, now = Date.now()) => {
  const today = ymdIn(now, s.tz);
  const next = ymdIn(Date.UTC(today.y, today.m - 1, today.d, 12) + 86400_000, 'UTC');
  const prev = ymdIn(Date.UTC(today.y, today.m - 1, today.d, 12) - 86400_000, 'UTC');
  const times = prayerTimesOn(s, today);
  const tomorrow = prayerTimesOn(s, next);
  const yesterday = prayerTimesOn(s, prev);
  const at = (list: PrayerTime[], k: PrayerKey) => list.find(p => p.key === k)!.at;
  return {
    key: `${today.y}-${today.m}-${today.d}`,
    times,
    tomorrowFajr: at(tomorrow, 'fajr'),
    tomorrowSunrise: at(tomorrow, 'sunrise'),
    yesterdaySunset: at(yesterday, 'maghrib'),
  };
};
export type SkyDay = ReturnType<typeof skyDay>;

/** The next of the five prayers (sunrise is not a prayer) after `now`; after Isha, tomorrow's Fajr. */
export const nextPrayer = (day: SkyDay, now: number): PrayerTime =>
  day.times.find(p => p.key !== 'sunrise' && p.at > now) ?? { key: 'fajr', at: day.tomorrowFajr };

/**
 * Where the sun (by day) or the moon (by night) is on its arc, 0…1: from sunrise to sunset, or from sunset
 * to the next sunrise.
 */
export const skyPosition = (day: SkyDay, now: number) => {
  const at = (k: PrayerKey) => day.times.find(p => p.key === k)!.at;
  const sunrise = at('sunrise'), sunset = at('maghrib');
  const isDay = now >= sunrise && now < sunset;
  const from = isDay ? sunrise : now < sunrise ? day.yesterdaySunset : sunset;
  const to = isDay ? sunset : now < sunrise ? sunrise : day.tomorrowSunrise;
  return { isDay, from, to, f: Math.min(1, Math.max(0, (now - from) / (to - from))) };
};

export type SkyCondition = 'clear' | 'mostlyClear' | 'partlyCloudy' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'thunder';

/** WMO weather code (Open-Meteo) → condition. */
export const conditionOf = (code: number): SkyCondition => {
  if (code === 0) return 'clear';
  if (code === 1) return 'mostlyClear';
  if (code === 2) return 'partlyCloudy';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'thunder';
  return 'partlyCloudy';
};

export type SkyWeather = {
  temp: number; feels: number; humidity: number; wind: number; cloud: number; isDay: boolean;
  condition: SkyCondition; max: number; min: number; units: 'c' | 'f';
};
