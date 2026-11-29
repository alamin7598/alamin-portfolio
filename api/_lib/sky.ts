/**
 * Dashboard sky (server side): cleans the saved location settings and fetches the current weather from
 * Open-Meteo (free, no key). The weather is kept for 15 minutes per place and given 3 seconds at most:
 * when the service is slow or down the dashboard simply shows no weather (the clock and prayer times are
 * calculated in the browser and keep working).
 */
import { SKY_DEFAULTS, SKY_METHODS, conditionOf, type SkySettings, type SkyWeather } from '../../shared/sky.js';

const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 10_000) / 10_000 : d;
};
export const tzValid = (tz: unknown): tz is string => {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
};

/**
 * Saved `settings.sky`: every field checked and limited; anything wrong falls back to the default (Dhaka).
 * Not an object → undefined (the setting stays unset and the dashboard uses the defaults).
 */
export const sanitizeSky = (raw: unknown): SkySettings | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const d = SKY_DEFAULTS;
  // Plain text only: no tags or control characters, single spaces, at most 60 characters.
  const city = typeof r.city === 'string' ? r.city.replace(/[<>\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
  return {
    city: city || d.city,
    lat: num(r.lat, -90, 90, d.lat),
    lng: num(r.lng, -180, 180, d.lng),
    tz: tzValid(r.tz) ? r.tz : d.tz,
    method: (SKY_METHODS as readonly string[]).includes(r.method as string) ? (r.method as SkySettings['method']) : d.method,
    madhab: r.madhab === 'shafi' || r.madhab === 'hanafi' ? r.madhab : d.madhab,
    clock: r.clock === '24' || r.clock === '12' ? r.clock : d.clock,
    units: r.units === 'f' || r.units === 'c' ? r.units : d.units,
    showPrayers: bool(r.showPrayers, d.showPrayers),
    showWeather: bool(r.showWeather, d.showWeather),
    showHijri: bool(r.showHijri, d.showHijri),
    hijriOffset: Math.round(num(r.hijriOffset, -2, 2, d.hijriOffset)),
  };
};

const TTL = 15 * 60_000;
const cache = new Map<string, { at: number; data: SkyWeather | null }>();

/** Current weather and today's high/low at a place (lat/lng rounded to ~1 km so nearby lookups share one copy). */
export const skyWeather = async (q: { lat?: unknown; lng?: unknown; tz?: unknown; units?: unknown }, fetcher: typeof fetch = fetch): Promise<SkyWeather | null> => {
  const lat = num(q.lat, -90, 90, NaN), lng = num(q.lng, -180, 180, NaN);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const tz = tzValid(q.tz) ? q.tz : 'auto';
  const units: 'c' | 'f' = q.units === 'f' ? 'f' : 'c';
  const key = `${lat.toFixed(2)},${lng.toFixed(2)},${tz},${units}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const url = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lng.toFixed(4),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,wind_speed_10m',
    daily: 'temperature_2m_max,temperature_2m_min', timezone: tz, forecast_days: '1',
    ...(units === 'f' ? { temperature_unit: 'fahrenheit' } : {}),
  }).toString();
  let data: SkyWeather | null = null;
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(3000), headers: { Accept: 'application/json' } });
    if (res.ok) {
      const j = (await res.json()) as { current?: Record<string, number>; daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[] } };
      const c = j.current;
      if (c && typeof c.temperature_2m === 'number' && Number.isFinite(c.temperature_2m)) {
        const r = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : def);
        const temp = Math.round(c.temperature_2m);
        data = {
          temp, feels: r(c.apparent_temperature, temp), humidity: r(c.relative_humidity_2m, 0), wind: r(c.wind_speed_10m, 0),
          cloud: r(c.cloud_cover, 0), isDay: c.is_day === 1, condition: conditionOf(r(c.weather_code, 0)),
          max: r(j.daily?.temperature_2m_max?.[0], temp), min: r(j.daily?.temperature_2m_min?.[0], temp), units,
        };
      }
    }
  } catch { /* offline, slow or blocked: no weather */ }
  // A failure is remembered for 2 minutes only, so a short outage does not hide the weather for long.
  cache.set(key, { at: data ? Date.now() : Date.now() - TTL + 2 * 60_000, data });
  if (cache.size > 200) cache.delete(cache.keys().next().value as string);
  return data;
};
