/**
 * Website settings (shared/siteLook.ts): the sanitizer used by site_save, the home sections registry, the booking
 * chooser's category filter, the call menu and the colour scales' contrast rules.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_LOOK, HOME_SECTIONS, callChannelsOf, chooserCategories, cleanCallMenu, cleanSections, cleanSiteLook, contrast,
  defaultSections, isSafeHref, linkHref, lookCss, scaleOf, siteLookOf, typesOfCategory, visibleSections, DARK_PAGE,
} from '../shared/siteLook.js';
import { sanitizeSiteSettings } from '../api/_lib/siteLook.js';
import type { AppointmentType } from '../shared/appointments.js';

test('an empty or broken setting gives the defaults, and the default look adds no CSS (no visual change)', () => {
  assert.deepEqual(cleanSiteLook(undefined), DEFAULT_SITE_LOOK);
  assert.deepEqual(cleanSiteLook('nonsense'), DEFAULT_SITE_LOOK);
  assert.deepEqual(siteLookOf({}), DEFAULT_SITE_LOOK);
  assert.equal(DEFAULT_SITE_LOOK.look.palette, 'brand');
  assert.equal(DEFAULT_SITE_LOOK.look.theme, 'dark');
  assert.equal(DEFAULT_SITE_LOOK.look.background, 'aurora');
  assert.equal(lookCss(DEFAULT_SITE_LOOK.look), '');
  assert.match(lookCss({ ...DEFAULT_SITE_LOOK.look, palette: 'ocean' }), /--color-fuchsia-600:#/);
});

test('the default home sections keep the order the home page had before', () => {
  const before = ['hero', 'finder', 'glance', 'services', 'teaching', 'projects', 'reviews', 'blog', 'faq', 'leadMagnet', 'contact'];
  const shown = visibleSections(defaultSections(), {}, () => false);
  assert.deepEqual(shown, before);
  assert.deepEqual(defaultSections().map(s => s.key), HOME_SECTIONS.map(s => s.key));
});

test('sections: unknown keys dropped, duplicates once, hero locked first, missing ones back in their place', () => {
  const out = cleanSections([{ key: 'contact', on: true }, { key: 'evil', on: true }, { key: 'faq', on: false }, { key: 'faq', on: true }, { key: 'hero', on: false }]);
  assert.equal(out[0].key, 'hero');
  assert.equal(out[0].on, true);
  assert.equal(out.filter(s => s.key === 'faq').length, 1);
  assert.equal(out.find(s => s.key === 'faq')!.on, false);
  assert.ok(!out.some(s => s.key === 'evil'));
  assert.equal(out.length, HOME_SECTIONS.length);
  // Upcoming sections render only once a component is registered; switched-off modules never render.
  const list = cleanSections([]);
  assert.ok(!visibleSections(list, {}).includes('team'), 'team.website starts off');
  assert.ok(visibleSections(list, {}, k => k === 'programs').includes('programs'));
  assert.ok(!visibleSections(list, {}, () => false).includes('programs'));
  assert.ok(!visibleSections(list, { features: { off: ['marketing.blog'] } }).includes('blog'));
  assert.ok(!visibleSections(list, { features: { off: ['tutoring'] } }).includes('teaching'));
});

test('links and buttons: only safe addresses, at most five, names size-limited', () => {
  assert.ok(isSafeHref('https://example.com/x'));
  assert.ok(isSafeHref('/about'));
  assert.ok(isSafeHref('#contact'));
  assert.ok(isSafeHref('tel:+8801850539299'));
  for (const bad of ['javascript:alert(1)', '//evil.com', 'http://plain.com', 'data:text/html,x', 'https://x.com/"><script>']) assert.ok(!isSafeHref(bad), bad);
  const many = Array.from({ length: 9 }, (_, i) => ({ id: `x${i}`, kind: 'page', value: 'blog', label: { en: 'A'.repeat(99) } }));
  const s = cleanSiteLook({
    header: { links: [...many, { kind: 'url', value: 'javascript:alert(1)', label: { en: 'x' } }] },
    heroButtons: [{ show: true, action: 'link', href: 'javascript:alert(1)' }, { show: false, action: 'bogus' }],
    look: { palette: 'ocean', custom: { primary: 'red', secondary: '#ABCDEF' }, theme: 'neon', background: 'pattern' },
    cvUrl: 'javascript:alert(1)', bookingFirst: 'service',
  });
  assert.equal(s.header.links.length, 5);
  assert.equal(s.header.links[0].label.en.length, 40);
  assert.equal(s.heroButtons[0].action, 'chooser'); // a link button without a safe address falls back
  assert.equal(s.heroButtons[0].href, '');
  assert.equal(s.heroButtons[1].action, 'service');
  assert.equal(s.heroButtons[1].show, false);
  assert.deepEqual(s.look, { palette: 'ocean', custom: { primary: '#d946ef', secondary: '#abcdef' }, theme: 'dark', background: 'pattern' });
  assert.equal(s.cvUrl, '');
  assert.equal(s.bookingFirst, 'service');
  // A link to a switched-off module is left out of the menu.
  assert.equal(linkHref({ kind: 'page', value: 'teaching' }, { features: { off: ['tutoring'] } }), '');
  assert.equal(linkHref({ kind: 'page', value: 'teaching' }, {}), '/teaching');
  assert.equal(linkHref({ kind: 'section', value: 'contact' }, {}), '#contact');
});

test('site_save sanitizer cleans settings.site and settings.callMenu only when sent', () => {
  const a: Record<string, unknown> = { email: 'x@y.z' };
  sanitizeSiteSettings(a);
  assert.ok(!('site' in a) && !('callMenu' in a));
  const b: Record<string, unknown> = { site: { look: { palette: 'sunset' }, extra: 'dropped' }, callMenu: [{ type: 'phone', value: '+880 1850-539299' }, { type: 'email', value: 'not-an-email' }] };
  sanitizeSiteSettings(b);
  assert.equal((b.site as any).look.palette, 'sunset');
  assert.ok(!('extra' in (b.site as any)));
  assert.deepEqual((b.callMenu as any).items.map((x: any) => x.type), ['phone']);
});

const type = (id: string, more: Partial<AppointmentType> = {}): AppointmentType => ({
  id, active: true, title: { en: id, bn: id }, desc: { en: '', bn: '' }, duration: 30, price: 0, provider: 'jitsi', staticLink: '', color: '#d946ef', ...more,
});

test('booking chooser: categories with active types, first choice first; one left = no chooser', () => {
  const types = [type('quran-trial', { trial: true }), type('web-consultation', { category: 'service' }), type('ai', { category: 'service', active: false })];
  assert.deepEqual(chooserCategories(types, {}), ['tutoring', 'service']);
  assert.deepEqual(chooserCategories(types, {}, 'service'), ['service', 'tutoring']);
  assert.deepEqual(typesOfCategory(types, 'service').map(t => t.id), ['web-consultation']);
  assert.deepEqual(typesOfCategory(types, 'tutoring').map(t => t.id), ['quran-trial']);
  // Service bookings switched off in the Modules Store, or no active service type: only tutoring.
  assert.deepEqual(chooserCategories(types, { features: { off: ['services.service-bookings'] } }), ['tutoring']);
  assert.deepEqual(chooserCategories([types[0]], {}), ['tutoring']);
  assert.deepEqual(chooserCategories([], {}), []);
});

test('colour scales keep text readable: white on 600/700, light shades on the dark page', () => {
  for (const c of ['#ffff00', '#d946ef', '#10b981', '#000080', '#f5f5f5']) {
    const s = scaleOf(c);
    assert.ok(contrast(s[600], '#ffffff') >= 4.5, `600 of ${c}`);
    assert.ok(contrast(s[700], '#ffffff') >= 4.5, `700 of ${c}`);
    assert.ok(contrast(s[500], '#ffffff') >= 3, `500 of ${c}`);
    assert.ok(contrast(s[400], DARK_PAGE) >= 4.5, `400 of ${c}`);
    assert.ok(contrast(s[300], DARK_PAGE) >= 4.5, `300 of ${c}`);
  }
});

test('call menu: own list when set, else the profile phone, WhatsApp and email', () => {
  const profile = { phone: '+880 1850-539299', whatsapp: '8801850539299', email: 'me@example.com' };
  assert.deepEqual(callChannelsOf(profile).map(c => c.href), ['https://wa.me/8801850539299', 'tel:+8801850539299', 'mailto:me@example.com']);
  const own = callChannelsOf({ ...profile, callMenu: { items: [{ type: 'telegram', value: '@alamin_bd', label: { en: 'Telegram', bn: '', ar: '' } }] } });
  assert.deepEqual(own.map(c => c.href), ['https://t.me/alamin_bd']);
  assert.equal(cleanCallMenu({ items: Array.from({ length: 20 }, () => ({ type: 'phone', value: '01850539299' })) }).items.length, 8);
});

test('a saved order without contact keeps contact & booking last', () => {
  const out = cleanSections([{ key: 'faq', on: true }, { key: 'finder', on: false }]);
  assert.equal(out[out.length - 1].key, 'contact');
  assert.deepEqual(out.slice(0, 3).map(s => s.key), ['hero', 'faq', 'leadMagnet']);
});
