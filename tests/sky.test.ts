/**
 * Dashboard sky: the settings sanitizer, the prayer-time calculation (checked against published timetables)
 * and the weather lookup (with a fake Open-Meteo, so no network is needed).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeSky, skyWeather } from '../api/_lib/sky.js';
import { SKY_DEFAULTS, nextPrayer, prayerTimesOn, skyDay, skyOf, skyPosition, type PrayerKey, type SkySettings } from '../shared/sky.js';

/** "HH:MM" in Dhaka (UTC+6 all year) for an instant. */
const dhaka = (ms: number) => new Date(ms + 6 * 3600_000).toISOString().slice(11, 16);
const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const near = (s: SkySettings, ymd: { y: number; m: number; d: number }, want: Record<PrayerKey, string>, tol = 2) => {
  for (const p of prayerTimesOn(s, ymd)) {
    const got = dhaka(p.at);
    assert.ok(Math.abs(mins(got) - mins(want[p.key])) <= tol, `${p.key}: calculated ${got}, timetable ${want[p.key]}`);
  }
};
const DHAKA = { ...SKY_DEFAULTS, lat: 23.7104, lng: 90.40744 };

test('sky settings: anything that is not an object is dropped, missing fields get the Dhaka defaults', () => {
  assert.equal(sanitizeSky(undefined), undefined);
  assert.equal(sanitizeSky('Dhaka'), undefined);
  assert.equal(sanitizeSky([1, 2]), undefined);
  assert.deepEqual(sanitizeSky({}), SKY_DEFAULTS);
  assert.equal(SKY_DEFAULTS.method, 'Karachi');
  assert.equal(SKY_DEFAULTS.madhab, 'hanafi');
  assert.equal(SKY_DEFAULTS.tz, 'Asia/Dhaka');
});

test('sky settings: every field is checked and limited', () => {
  const s = sanitizeSky({
    city: '  <script>alert(1)</script>Chatto\u0007gram   city ' + 'x'.repeat(100), lat: 123, lng: '-74.0060', tz: 'Mars/Olympus',
    method: 'MadeUp', madhab: 'maliki', clock: 12, units: 'k', showPrayers: 'yes', showWeather: false, showHijri: 0, hijriOffset: 9,
    extra: 'dropped',
  })!;
  assert.ok(!/[<>]/.test(s.city), 'no tags');
  assert.ok(!/\u0007/.test(s.city), 'no control characters');
  assert.ok(s.city.startsWith('scriptalert(1)/scriptChattogram city'));
  assert.ok(s.city.length <= 60);
  assert.equal(s.lat, SKY_DEFAULTS.lat, 'latitude out of range → default');
  assert.equal(s.lng, -74.006, 'numeric strings are accepted');
  assert.equal(s.tz, 'Asia/Dhaka', 'unknown time zone → default');
  assert.equal(s.method, 'Karachi');
  assert.equal(s.madhab, 'hanafi');
  assert.equal(s.clock, '12');
  assert.equal(s.units, 'c');
  assert.equal(s.showPrayers, true, 'non-boolean → default');
  assert.equal(s.showWeather, false);
  assert.equal(s.showHijri, true);
  assert.equal(s.hijriOffset, 0, 'offset outside -2…2 → default');
  assert.equal((s as any).extra, undefined);

  const ok = sanitizeSky({ city: 'Doha', lat: 25.2854, lng: 51.531, tz: 'Asia/Qatar', method: 'Qatar', madhab: 'shafi', clock: '24', units: 'f', showPrayers: false, showWeather: true, showHijri: false, hijriOffset: -1 })!;
  assert.deepEqual(ok, { city: 'Doha', lat: 25.2854, lng: 51.531, tz: 'Asia/Qatar', method: 'Qatar', madhab: 'shafi', clock: '24', units: 'f', showPrayers: false, showWeather: true, showHijri: false, hijriOffset: -1 });
  assert.equal(sanitizeSky({ city: '   ' })!.city, 'Dhaka', 'empty name → default');
  assert.deepEqual(skyOf(undefined), SKY_DEFAULTS);
});

test('prayer times: Dhaka, Karachi method, Hanafi Asr, 15 Jan 2026 (published timetable ± 2 minutes)', () => {
  // UmmahAPI / Islamic Foundation style timetable for Dhaka (23.7104, 90.4074), Karachi + Hanafi.
  near(DHAKA, { y: 2026, m: 1, d: 15 }, { fajr: '05:23', sunrise: '06:43', dhuhr: '12:09', asr: '15:57', maghrib: '17:33', isha: '18:52' });
});

test('prayer times: Dhaka, Muslim World League, Shafi Asr, on both solstice seasons (quranmajeed.com ± 2 minutes)', () => {
  const mwl: SkySettings = { ...DHAKA, method: 'MuslimWorldLeague', madhab: 'shafi' };
  near(mwl, { y: 2026, m: 6, d: 21 }, { fajr: '03:44', sunrise: '05:12', dhuhr: '12:00', asr: '15:19', maghrib: '18:49', isha: '20:11' });
  near(mwl, { y: 2026, m: 1, d: 15 }, { fajr: '05:23', sunrise: '06:42', dhuhr: '12:08', asr: '15:12', maghrib: '17:33', isha: '18:48' });
});

test('prayer times do not depend on the time zone of the device', () => {
  const before = process.env.TZ;
  const at = (tz: string) => { process.env.TZ = tz; return prayerTimesOn(DHAKA, { y: 2026, m: 1, d: 15 }).map(p => p.at); };
  try {
    const utc = at('UTC');
    assert.deepEqual(at('America/Los_Angeles'), utc);
    assert.deepEqual(at('Pacific/Kiritimati'), utc);
  } finally {
    if (before === undefined) delete process.env.TZ; else process.env.TZ = before;
  }
});

test('next prayer, the countdown target and the sun/moon arc', () => {
  // 15 Jan 2026 in Dhaka.
  const t = (hhmm: string, day = 15) => Date.UTC(2026, 0, day, Number(hhmm.slice(0, 2)) - 6, Number(hhmm.slice(3)));
  const noon = t('13:00');
  const day = skyDay(DHAKA, noon);
  assert.equal(day.key, '2026-1-15');
  assert.equal(nextPrayer(day, noon).key, 'asr');
  assert.equal(nextPrayer(day, t('04:00')).key, 'fajr');
  assert.equal(nextPrayer(day, t('07:00')).key, 'dhuhr', 'sunrise is not a prayer');
  const late = nextPrayer(day, t('22:00'));
  assert.equal(late.key, 'fajr');
  assert.equal(late.at, day.tomorrowFajr, 'after Isha: tomorrow\'s Fajr');
  assert.ok(late.at > t('22:00'));

  const midday = skyPosition(day, day.times.find(p => p.key === 'dhuhr')!.at);
  assert.equal(midday.isDay, true);
  assert.ok(Math.abs(midday.f - 0.5) < 0.02, `sun near the top at Dhuhr (${midday.f})`);
  const evening = skyPosition(day, t('22:00'));
  assert.equal(evening.isDay, false);
  assert.ok(evening.f > 0 && evening.f < 0.5);
  assert.equal(evening.to, day.tomorrowSunrise);
  const dawn = skyPosition(day, t('05:00'));
  assert.equal(dawn.isDay, false);
  assert.ok(dawn.f > 0.5 && dawn.f < 1, 'before sunrise the moon is on the second half of its arc');
  // Late at night in Dhaka is still the same calendar day there, whatever the UTC date.
  assert.equal(skyDay(DHAKA, t('23:30')).key, '2026-1-15');
  assert.equal(skyDay(DHAKA, t('00:30', 16)).key, '2026-1-16');
});

test('weather: read from Open-Meteo once, kept for 15 minutes, nothing on failure', async () => {
  const calls: string[] = [];
  const ok = (async (url: string) => {
    calls.push(url);
    return new Response(JSON.stringify({
      current: { temperature_2m: 24.6, apparent_temperature: 25.2, relative_humidity_2m: 61, is_day: 1, weather_code: 2, cloud_cover: 40, wind_speed_10m: 9.4 },
      daily: { temperature_2m_max: [27.8], temperature_2m_min: [16.2] },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const q = { lat: 23.8103, lng: 90.4125, tz: 'Asia/Dhaka', units: 'c' };
  const w = await skyWeather(q, ok);
  assert.deepEqual(w, { temp: 25, feels: 25, humidity: 61, wind: 9, cloud: 40, isDay: true, condition: 'partlyCloudy', max: 28, min: 16, units: 'c' });
  assert.equal(calls.length, 1);
  assert.ok(calls[0].startsWith('https://api.open-meteo.com/v1/forecast?'));
  assert.ok(calls[0].includes('timezone=Asia%2FDhaka'));
  await skyWeather(q, ok);
  assert.equal(calls.length, 1, 'second look-up comes from the copy');

  const down = (async () => { throw new Error('offline'); }) as typeof fetch;
  assert.equal(await skyWeather({ lat: 25.2854, lng: 51.531, tz: 'Asia/Qatar' }, down), null);
  const bad = (async () => new Response('nope', { status: 500 })) as typeof fetch;
  assert.equal(await skyWeather({ lat: 40.7, lng: -74, tz: 'America/New_York' }, bad), null);
  assert.equal(await skyWeather({ lat: 'x', lng: 1 }, ok), null, 'bad coordinates: no request');
  assert.equal(await skyWeather({ lat: 91, lng: 1 }, ok), null);
  assert.equal(calls.length, 1);
  // Fahrenheit is asked for explicitly and cached separately.
  await skyWeather({ ...q, units: 'f' }, ok);
  assert.equal(calls.length, 2);
  assert.ok(calls[1].includes('temperature_unit=fahrenheit'));
});
