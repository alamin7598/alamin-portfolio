/**
 * Design export: the master prompt lists exactly the chosen modules, no private data ever reaches the prompt or the
 * template, a template applies through the normal site save (compare-and-set) and ignores unknown and private keys,
 * and broken templates are refused. Runs against the shared temporary file store (never assume it is empty).
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import admin from '../api/admin.js';
import { getDoc, putDoc, deleteDoc } from '../api/_lib/store.js';
import { COOKIE, createFirstPassword, loadAuth, signToken } from '../api/_lib/auth.js';
import { buildExport, checkTemplate } from '../api/_lib/export/index.js';
import { PROJECT_STANDARD } from '../api/_lib/export/standard.js';
import {
  PAGE_LABEL, PART_DETAILS, TEMPLATE_KIND, TEMPLATE_MAX_BYTES, TEMPLATE_SCHEMA, applyTemplate, briefFromSite, chosenModules, cleanBrief,
  cleanDomain, diffTemplate, parseTemplate, privateValues, scrubText, type SiteTemplate,
} from '../shared/export.js';
import { FEATURE_MODULES, FEATURES_VERSION, featureOn, partKey } from '../shared/features.js';
import { siteLookOf } from '../shared/siteLook.js';
import { MOBILE_NAV_KEYS } from '../src/data/content.js';
import { MOBILE_NAV_KEYS as OUR_KEYS } from '../shared/export.js';

/* ---------- a minimal Vercel-style request / response ---------- */
type Out = { status: number; body: string };
const call = async (query: Record<string, string>, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Out> => {
  const out: Out = { status: 200, body: '' };
  const req: any = { method: opts.method || 'GET', query, headers: { host: 'example.com', ...(opts.headers || {}) }, socket: { remoteAddress: '10.7.0.' + Math.floor(Math.random() * 250) }, body: opts.body };
  const res: any = {
    statusCode: 200,
    status(c: number) { out.status = c; this.statusCode = c; return this; },
    setHeader() { /* not needed */ }, getHeader() { return undefined; }, hasHeader() { return false; },
    send(b: unknown) { out.body = b === undefined ? '' : String(b); return this; },
    json(b: unknown) { out.body = JSON.stringify(b); return this; },
    end(b?: unknown) { if (b !== undefined) out.body = String(b); return this; },
    redirect() { return this; }, once() { return this; }, on() { return this; },
  };
  await admin(req, res);
  if (res.statusCode !== 200) out.status = res.statusCode;
  return out;
};
let cookie = '';
const asOwner = (body?: unknown) => ({ method: body === undefined ? 'GET' : 'POST', body, headers: { cookie, 'x-requested-with': 'portfolio-admin' } });

const SITE = 'config/site.json';
const PRIVATE_DOCS = ['private/integrations.json', 'billing/config.json'];
let saved: { site: unknown; docs: Record<string, unknown> } = { site: null, docs: {} };

/* Private values seeded everywhere a careless export could pick them up. */
const P = {
  name: 'Zubayer Rahmatullah', brand: 'Rahmatullah Academy', email: 'zubayer.private@example.org', phone: '+880 1711-223344', whatsapp: '8801799001122',
  address: '12 Hidden Lane, Mirpur', facebook: 'https://facebook.com/zubayer.r.private', youtube: 'https://youtube.com/@zubayerprivate',
  bkash: '01755667788', gaId: 'G-PRIV4TE12', pixel: '998877665544', apiKey: 're_test_SECRET_9f8e7d6c5b', googleSecret: 'GOCSPX-supersecret-abc123',
  bank: 'DBBL 1234-5678-9012', telegram: 'zubayer_tg_private',
};
const LEAKS = [P.name, P.brand, P.email, P.phone, '1711223344', P.whatsapp, P.address, P.facebook, P.youtube, P.bkash, P.gaId, P.pixel, P.apiKey, P.googleSecret, P.bank, '123456789012', P.telegram, 'zubayer'];
const assertNoLeak = (text: string, where: string) => {
  for (const x of LEAKS) assert.ok(!text.toLowerCase().includes(x.toLowerCase()), `${where} leaks "${x}"`);
};

const seedSite = (over: Record<string, any> = {}) => ({
  version: 1, projects: [], testimonials: [], rev: 7,
  settings: {
    email: P.email, phone: P.phone, whatsapp: P.whatsapp, website: 'https://zubayer-private.example.org', address: P.address, addressBn: '', addressAr: '',
    facebook: P.facebook, linkedin: '', github: '', youtube: P.youtube, instagram: '', twitter: '', gaId: P.gaId, tracking: { metaPixel: P.pixel },
    profileName: P.name, brandName: P.brand, identity: 'person', features: { off: ['knowledge', 'community'], v: FEATURES_VERSION },
    callMenu: { items: [{ type: 'telegram', value: P.telegram, label: { en: 'Telegram', bn: '', ar: '' } }] },
    siteLangs: { bn: true, ar: true },
    legal: { privacy: { en: `Write to ${P.email} for anything.`, bn: '', ar: '' }, terms: { en: '', bn: '', ar: '' } },
    site: {
      look: { palette: 'ocean', custom: { primary: '#123456', secondary: '#654321' }, theme: 'light', background: 'soft' },
      header: {
        home: true,
        links: [
          { id: 'tutoring', kind: 'page', value: 'teaching', label: { en: 'Classes', bn: 'ক্লাস', ar: '' } },
          { id: 'mail', kind: 'url', value: `mailto:${P.email}`, label: { en: 'Email me', bn: '', ar: '' } },
          { id: 'fb', kind: 'url', value: P.facebook, label: { en: 'Facebook', bn: '', ar: '' } },
          { id: 'about', kind: 'page', value: 'about', label: { en: `About ${P.name}`, bn: '', ar: '' } },
        ],
        book: { show: true, label: { en: 'Book now', bn: '', ar: '' }, action: 'chooser', href: '' },
      },
      footer: { links: [{ id: 'call', kind: 'url', value: 'tel:+8801711223344', label: { en: 'Call', bn: '', ar: '' } }], copyright: { en: `© {year} ${P.name}`, bn: '', ar: '' } },
      heroButtons: [{ show: true, label: { en: 'WhatsApp me', bn: '', ar: '' }, action: 'link', href: `https://wa.me/${P.whatsapp}` }, { show: true, label: { en: 'Services', bn: '', ar: '' }, action: 'service', href: '' }],
      sections: [{ key: 'faq', on: true }, { key: 'services', on: true }, { key: 'blog', on: false }],
      bookingFirst: 'service',
      chooser: { tutoring: { title: { en: 'Classes', bn: '', ar: '' }, desc: { en: `Call ${P.phone} first`, bn: '', ar: '' } }, service: { title: { en: 'Projects', bn: '', ar: '' }, desc: { en: 'Websites and IT', bn: '', ar: '' } } },
      cvUrl: 'https://cv.zubayer-private.example.org/cv.pdf',
    },
  },
  content: {
    services: [{ id: 'web', icon: 'code', accent: '', title: { en: 'Web design', bn: '' }, desc: { en: `Mail ${P.email} or call 01711 223344.`, bn: '' }, points: { en: ['Fast sites', `Ask ${P.name}`], bn: [] } }],
    faqs: [{ id: 'f1', q: { en: 'How do I pay?', bn: '' }, a: { en: `bKash ${P.bkash}, bank ${P.bank}.`, bn: '' } }],
    mobileNav: { enabled: true, items: ['home', 'book', 'contact', 'blog'], desktopButton: false },
    branding: { mark: 'initials', initials: 'ZR', shape: 'rounded', size: 40, ring: false, status: true, showName: true, photo: 'https://img.example.org/zubayer.jpg' },
  },
  appointments: { timezone: 'Asia/Dhaka', types: [], payment: { enabled: true, holdHours: 24, methods: [{ id: 'bkash', label: 'bKash', account: P.bkash, instructions: { en: 'Send money', bn: '' } }], note: { en: '', bn: '' } } },
  ...over,
});

before(async () => {
  saved = { site: (await getDoc(SITE))?.data ?? null, docs: {} };
  for (const p of PRIVATE_DOCS) saved.docs[p] = (await getDoc(p))?.data ?? null;
  if (!(await loadAuth())) await createFirstPassword('a-long-test-password');
  const auth = (await loadAuth())!;
  cookie = `${COOKIE}=${await signToken({ v: 1, epoch: auth.epoch, exp: Math.floor(Date.now() / 1000) + 600 })}`;
  await putDoc('private/integrations.json', { resend: { apiKey: P.apiKey, from: P.email }, google: { clientId: 'cid', clientSecret: P.googleSecret } });
  await putDoc('billing/config.json', { business: { name: P.brand, bank: P.bank, phone: P.phone } });
});
after(async () => {
  if (saved.site) await putDoc(SITE, saved.site); else await deleteDoc(SITE).catch(() => undefined);
  for (const p of PRIVATE_DOCS) { if (saved.docs[p]) await putDoc(p, saved.docs[p]); else await deleteDoc(p).catch(() => undefined); }
});

/* ---------------------------------------------------------------- the standard and the registry */

test('the embedded project standard equals CLAUDE.md sections 1–7 (the built server needs no file)', () => {
  const md = readFileSync(path.join(process.cwd(), 'CLAUDE.md'), 'utf8');
  const want = md.slice(0, md.indexOf('\n## 8.')).trim();
  assert.equal(PROJECT_STANDARD, want, 'CLAUDE.md changed: copy it (up to "## 8.") into api/_lib/export/standard.ts');
  assert.match(PROJECT_STANDARD, /## 7\. Workflow/);
  assert.doesNotMatch(PROJECT_STANDARD, /Open items for this repository/);
});

test('every module part has prompt details and every page a name; phone bar keys match the site', () => {
  for (const m of FEATURE_MODULES) for (const p of m.parts) {
    const k = partKey(m.id, p.id);
    assert.ok(PART_DETAILS[k]?.data, `PART_DETAILS misses ${k}`);
    for (const pg of p.pages || []) assert.ok(PAGE_LABEL[pg], `PAGE_LABEL misses ${pg}`);
  }
  for (const k of Object.keys(PART_DETAILS)) assert.ok(FEATURE_MODULES.some(m => m.parts.some(p => partKey(m.id, p.id) === k)), `stale PART_DETAILS ${k}`);
  assert.deepEqual([...OUR_KEYS], [...MOBILE_NAV_KEYS]);
});

test('brief: fields checked and size-limited; defaults follow this site', () => {
  const b = cleanBrief({ name: ` ${'x'.repeat(200)} `, identity: 'robot', preset: 'evil', langs: { bn: false, ar: true }, domain: 'HTTPS://New-Client.example.com/path?q=1', host: 'mars', notes: 'a\u0000b', off: ['tutoring.students', 'nope', 'services'], sample: 'yes' });
  assert.equal(b.name.length, 80);
  assert.equal(b.identity, 'person');
  assert.equal(b.preset, 'custom');
  assert.deepEqual(b.langs, { bn: false, ar: true });
  assert.equal(b.domain, 'new-client.example.com');
  assert.equal(b.host, 'hostinger');
  assert.equal(b.notes, 'ab');
  assert.deepEqual(b.off, ['services'], 'required parts and unknown ids dropped');
  assert.equal(b.sample, false);
  assert.equal(cleanDomain('javascript:alert(1)'), '');
  const d = briefFromSite({ features: { off: ['tutoring', 'knowledge', 'community'], v: FEATURES_VERSION }, identity: 'organization', siteLangs: { bn: true, ar: false } });
  assert.equal(d.identity, 'organization');
  assert.equal(d.preset, 'service', 'matches the Service business preset');
  assert.deepEqual(d.langs, { bn: true, ar: false });
});

/* ---------------------------------------------------------------- the prompt */

test('the prompt lists exactly the chosen modules and parts (needs respected)', async () => {
  await putDoc(SITE, seedSite());
  const off = ['services', 'knowledge', 'community', 'store', 'team', 'portfolio', 'communication', 'tutoring.attendance', 'tutoring.fees', 'marketing.landing', 'marketing.promos'];
  const { prompt, template } = await buildExport({ name: 'Ustadh Example', identity: 'person', preset: 'teacher', off, host: 'vercel', domain: 'ustadh.example.com' });
  const brief = cleanBrief({ off });
  const chosen = chosenModules({ features: { off: brief.off, v: FEATURES_VERSION } });
  assert.deepEqual(chosen.map(x => x.m.id), ['tutoring', 'marketing']);
  const moduleHeads = [...prompt.matchAll(/^### Module: (.+)$/gm)].map(m => m[1]);
  assert.deepEqual(moduleHeads, ['Tutoring', 'Marketing']);
  const partKeys = [...prompt.matchAll(/^#### Part: .+ \(`([\w.-]+)`\)$/gm)].map(m => m[1]);
  const want = chosen.flatMap(x => x.parts.map(p => partKey(x.m.id, p.id)));
  assert.deepEqual(partKeys, want);
  for (const k of ['tutoring.attendance', 'tutoring.fees', 'marketing.landing', 'marketing.promos', 'services.leads', 'knowledge.books']) assert.ok(!partKeys.includes(k), k);
  // marketing.free-guide needs services.leads, which is off with Services: it is not listed
  assert.ok(!partKeys.includes('marketing.free-guide'));
  assert.ok(!featureOn({ features: { off: brief.off, v: FEATURES_VERSION } }, 'marketing.free-guide'));
  // The rest of the prompt: standard, hosting, identity, look, the template's own modules
  assert.match(prompt, /## 3\. Project rules/);
  assert.match(prompt, /Single storage door|one door|DB_DRIVER/);
  assert.match(prompt, /Hosting: Vercel, with DB_DRIVER=postgres/);
  assert.match(prompt, /Domain: ustadh\.example\.com/);
  assert.match(prompt, /A person: say "I"/);
  assert.match(prompt, /Colour preset: ocean/);
  assert.match(prompt, /Theme: light/);
  assert.doesNotMatch(prompt, /Module: Services/);
  assert.deepEqual(template.features, { off: brief.off, v: FEATURES_VERSION });
  assert.equal(template.kind, TEMPLATE_KIND);
  assert.equal(template.schema, TEMPLATE_SCHEMA);
  // Home sections of modules that are off are not in the prompt's list
  const home = prompt.slice(prompt.indexOf('### Home page'), prompt.indexOf('Hero buttons:'));
  assert.doesNotMatch(home, /Services cards/);
  assert.match(home, /Classes: courses and plans/);
});

test('no private data in the prompt or the template, even with sample content on', async () => {
  await putDoc(SITE, seedSite());
  for (const sample of [false, true]) {
    const r = await buildExport({ name: 'New Client', identity: 'organization', preset: 'everything', off: [], sample, domain: 'client.example.net', notes: 'Wants green colours.' });
    assertNoLeak(r.prompt, `prompt (sample ${sample})`);
    const json = JSON.stringify(r.template);
    assertNoLeak(json, `template (sample ${sample})`);
    // Nothing shaped like an email or a long number either
    assert.doesNotMatch(json, /[\w.-]+@[\w-]+\.[a-z]{2,}/i);
    assert.doesNotMatch(json, /\d{9,}/);
    assert.doesNotMatch(r.prompt, /\+?\d[\d -]{9,}\d/);
    // Links that lead outside the site became placeholders, which are listed for filling in
    const urls = r.template.layout.header.links.filter(l => l.kind === 'url').map(l => l.value);
    assert.deepEqual(urls, ['{{EMAIL_LINK}}', '{{SOCIAL_LINK}}']);
    assert.equal(r.template.layout.footer.links[0].value, '{{PHONE_LINK}}');
    assert.equal(r.template.layout.heroButtons[0].href, '{{WHATSAPP_LINK}}');
    assert.equal(r.template.layout.footer.copyright.en, '© {year} {{NAME}}');
    assert.ok(r.template.placeholders.some(x => x.token === '{{NAME}}'));
    assert.ok(!('cvUrl' in (r.template.layout as object)), 'the CV link is personal');
    assert.equal(r.template.legal.privacy.custom.en, true, 'only whether a custom text exists, never the text');
    assert.match(r.prompt, /Wants green colours\./);
    assert.match(r.prompt, /client\.example\.net/);
    if (sample) {
      assert.equal(r.template.sample!.services[0].title.en, 'Web design');
      assert.match(r.template.sample!.services[0].desc.en, /\{\{EMAIL\}\}/);
      assert.match(r.prompt, /## 15\. Sample public content/);
    } else {
      assert.equal(r.template.sample, undefined);
      assert.doesNotMatch(r.prompt, /Sample public content/);
    }
  }
});

test('scrubbing keeps words whole and leaves dates, versions and colours alone', () => {
  const priv = privateValues({ settings: { profileName: 'Ali', phone: '01711-223344' } });
  assert.equal(scrubText('Ali writes quality code; call 01711223344 or 01711-223344.', priv), '{{NAME}} writes quality code; call {{PHONE}} or {{PHONE}}.');
  assert.equal(scrubText('v0.6.0 on 2026-11-29, colour #0ea5e9, CERT-2026-0001, 390px', priv), 'v0.6.0 on 2026-11-29, colour #0ea5e9, CERT-2026-0001, 390px');
  assert.equal(scrubText('write to a.b@c.org', []), 'write to {{EMAIL}}');
});

/* ---------------------------------------------------------------- templates */

test('template round trip: check, preview, apply through site_save (compare-and-set); unknown and private keys ignored', async () => {
  await putDoc(SITE, seedSite());
  const { template } = await buildExport({ name: 'Shop', identity: 'organization', preset: 'shop', off: ['tutoring', 'knowledge', 'community', 'portfolio'], langs: { bn: false, ar: true } });
  // A fresh site somewhere else: its own contact details and content, the default look
  const fresh = {
    version: 1, projects: [], testimonials: [], rev: 3,
    settings: { email: 'owner@fresh.example', phone: '+8801900000000', identity: 'person', profileName: 'Fresh Owner', site: { cvUrl: 'https://fresh.example/cv.pdf' } },
    content: { services: [{ id: 'own', title: { en: 'Own service', bn: '' } }], faqs: [], branding: { photo: '/api/gallery?id=own', initials: 'FO', mark: 'photo' } },
    appointments: { types: [] },
  };
  await putDoc(SITE, fresh);
  const hacked = {
    ...JSON.parse(JSON.stringify(template)),
    email: 'attacker@evil.example', apiKey: 'sk-live-xyz', payment: { account: '01999999999' }, students: [{ name: 'X' }],
    layout: { ...template.layout, evil: true, header: { ...template.layout.header, links: [...template.layout.header.links, { id: 'x', kind: 'url', value: 'https://evil.example/', label: { en: 'Evil', bn: '', ar: '' } }] } },
  };
  const r = await call({ action: 'exp_template_check' }, asOwner({ template: hacked }));
  assert.equal(r.status, 200, r.body);
  const checked = JSON.parse(r.body);
  for (const k of ['email', 'apiKey', 'payment', 'students', 'layout.evil']) assert.ok(checked.ignored.includes(k), `ignored ${k}`);
  assert.deepEqual(checked.groups, ['look', 'layout', 'features', 'identity', 'languages']);
  assert.doesNotMatch(JSON.stringify(checked.template), /evil|attacker|sk-live|01999999999|\{\{/);
  // Placeholder and outside links are not applied; a link button falls back to the chooser
  assert.ok(checked.template.layout.header.links.every((l: any) => l.kind !== 'url'));
  assert.equal(checked.template.layout.heroButtons[0].action, 'chooser');

  // Preview (the dashboard draws it), then apply like the dashboard does and save through the normal path
  const cur = (await getDoc<any>(SITE))!.data;
  const changes = diffTemplate(cur, checked.template);
  assert.ok(changes.some(c => c.group === 'look' && c.key === 'Colours' && c.to === 'ocean'));
  assert.ok(changes.some(c => c.group === 'identity' && c.to === 'organization'));
  assert.ok(changes.some(c => c.group === 'features' && c.key === 'Turn off' && c.from.includes('tutoring')));
  const next = applyTemplate(cur, checked.template, checked.groups);
  const { rev, ...site } = { ...cur, ...next };
  const saved = await call({ action: 'site_save' }, asOwner({ site, baseRev: rev }));
  assert.equal(saved.status, 200, saved.body);
  const doc = (await getDoc<any>(SITE))!.data;
  assert.equal(doc.rev, rev + 1);
  const look = siteLookOf(doc.settings);
  assert.deepEqual(look.look, template.look);
  assert.equal(look.look.palette, 'ocean');
  assert.equal(look.bookingFirst, 'service');
  assert.deepEqual(look.sections, template.layout.sections);
  const keys = look.sections.map(x => x.key);
  assert.ok(keys.indexOf('faq') < keys.indexOf('services'), 'the order came along');
  assert.equal(look.sections.find(x => x.key === 'blog')!.on, false);
  assert.equal(look.cvUrl, 'https://fresh.example/cv.pdf', 'the CV link stays');
  assert.deepEqual(doc.settings.features, { off: template.features.off, v: FEATURES_VERSION });
  assert.equal(doc.settings.identity, 'organization');
  assert.deepEqual(doc.settings.siteLangs, { bn: false, ar: true });
  // Never touched: contact details, names, content, photo, initials
  assert.equal(doc.settings.email, 'owner@fresh.example');
  assert.equal(doc.settings.phone, '+8801900000000');
  assert.equal(doc.settings.profileName, 'Fresh Owner');
  assert.deepEqual(doc.content.services, fresh.content.services);
  assert.equal(doc.content.branding.photo, '/api/gallery?id=own');
  assert.equal(doc.content.branding.initials, 'FO');
  assert.equal(doc.content.branding.mark, 'initials', 'the logo style comes from the template');
  assert.deepEqual(doc.content.mobileNav, { enabled: true, items: ['home', 'book', 'contact', 'blog'], desktopButton: false });
  assert.doesNotMatch(JSON.stringify(doc), /zubayer|attacker|evil\.example/i);
  // Applying again from the older copy is refused (another tab saved in between)
  const stale = await call({ action: 'site_save' }, asOwner({ site, baseRev: rev }));
  assert.equal(stale.status, 409);
  // Only the chosen groups change
  const onlyLook = applyTemplate<{ settings: any; content: any }>({ settings: { email: 'k@k.example', identity: 'person' }, content: {} }, checked.template, ['look']);
  assert.equal(onlyLook.settings.identity, 'person');
  assert.equal(onlyLook.settings.features, undefined);
  assert.equal(onlyLook.settings.site.look.palette, 'ocean');
  assert.deepEqual(onlyLook.content, {});
});

test('invalid templates are refused with a clear reason', async () => {
  const ok: Partial<SiteTemplate> = { kind: TEMPLATE_KIND, schema: TEMPLATE_SCHEMA, identity: 'person' };
  const bad: [unknown, number, string][] = [
    [null, 400, 'bad_template'], ['text', 400, 'bad_template'], [[ok], 400, 'bad_template'],
    [{ ...ok, kind: 'something-else' }, 400, 'bad_template'],
    [{ ...ok, schema: undefined }, 400, 'bad_schema'], [{ ...ok, schema: '1' }, 400, 'bad_schema'],
    [{ ...ok, schema: TEMPLATE_SCHEMA + 1 }, 400, 'newer_schema'], [{ ...ok, schema: 0 }, 400, 'old_schema'],
    [{ kind: TEMPLATE_KIND, schema: TEMPLATE_SCHEMA, email: 'x@y.example' }, 400, 'empty_template'],
    [{ kind: TEMPLATE_KIND, schema: TEMPLATE_SCHEMA, identity: 'robot', look: { palette: 'neon' } }, 400, 'empty_template'],
    [{ ...ok, notes: 'x'.repeat(TEMPLATE_MAX_BYTES) }, 413, 'too_large'],
  ];
  for (const [template, status, code] of bad) {
    assert.throws(() => checkTemplate(template), (e: any) => e.status === status && e.code === code, JSON.stringify(template)?.slice(0, 80));
  }
  // Through the dashboard API too, and only for the signed-in owner with the CSRF header
  const r = await call({ action: 'exp_template_check' }, asOwner({ template: { kind: 'nope' } }));
  assert.equal(r.status, 400);
  assert.equal((await call({ action: 'exp_template_check' }, { method: 'POST', body: { template: ok } })).status, 401);
  assert.equal((await call({ action: 'exp_build' }, { method: 'POST', body: {}, headers: { cookie } })).status, 403);
  assert.equal((await call({ action: 'exp_build' }, asOwner())).status, 404, 'GET is not an action');
  // A good one passes and lists its groups
  const fine = parseTemplate({ ...ok, features: { off: ['store'] }, languages: { bn: true } });
  assert.deepEqual(fine.template.features, { off: ['store'], v: FEATURES_VERSION });
  assert.deepEqual(fine.template.languages, { bn: true, ar: false });
});

test('exp_build answers the owner with the prompt, the template and file names', async () => {
  await putDoc(SITE, seedSite());
  const r = await call({ action: 'exp_build' }, asOwner({ brief: { name: 'Masjid Noor', identity: 'organization', preset: 'scholar', off: ['services'] } }));
  assert.equal(r.status, 200, r.body);
  const j = JSON.parse(r.body);
  assert.match(j.files.md, /^masjid-noor-\d{4}-\d{2}-\d{2}-master-prompt\.md$/);
  assert.match(j.files.json, /^masjid-noor-\d{4}-\d{2}-\d{2}-template\.json$/);
  assert.match(j.prompt, /^# Master prompt: website for Masjid Noor/);
  assert.match(j.prompt, /an organisation/);
  assertNoLeak(r.body, 'exp_build response');
  // The template it returns is accepted back
  assert.doesNotThrow(() => checkTemplate(j.template));
});
