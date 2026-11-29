/** Modules Store rules (shared/features.ts): modules, required and optional parts, needs, presets, old settings. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CURRENT_PHASE, FEATURE_MODULES, PRESETS, cleanFeaturesOff, dependents, featureOfPage, featureOn, featuresOff, moneyOn, pageOn, FEATURES_VERSION, LATER_IDS, cleanFeatures } from '../shared/features.js';
import { moduleOn } from '../shared/modules.js';
import { bookingCategory, typeCategory } from '../shared/appointments.js';

test('every module and part has three languages, unique ids and known needs', () => {
  const ids = new Set<string>();
  for (const m of FEATURE_MODULES) {
    assert.ok(m.name.en && m.name.bn && m.name.ar && m.what.ar, m.id);
    for (const p of m.parts) {
      const k = `${m.id}.${p.id}`;
      assert.ok(!ids.has(k), `duplicate ${k}`);
      ids.add(k);
      assert.ok(p.name.en && p.name.bn && p.name.ar && p.what.en && p.what.bn && p.what.ar, k);
    }
  }
  for (const m of FEATURE_MODULES) for (const p of m.parts) for (const n of p.needs || []) assert.ok(ids.has(n), `${m.id}.${p.id} needs unknown ${n}`);
  for (const pr of PRESETS) for (const x of pr.off) assert.ok(ids.has(x) || FEATURE_MODULES.some(m => m.id === x), `${pr.id}: ${x}`);
});

test('a module switch turns all its parts off; required parts stay on while the module is on', () => {
  assert.equal(featureOn({ features: { off: [] } }, 'tutoring.attendance'), true);
  assert.equal(featureOn({ features: { off: ['tutoring'] } }, 'tutoring.students'), false);
  assert.equal(featureOn({ features: { off: ['tutoring.students'] } }, 'tutoring.students'), true, 'required');
  assert.equal(featureOn({ features: { off: ['tutoring.attendance'] } }, 'tutoring.attendance'), false);
  assert.deepEqual(cleanFeaturesOff(['tutoring.students', 'tutoring', 'nope', 'tutoring', 3]), ['tutoring'], 'required parts and unknown ids are never stored');
});

test('needs: a part is off while a part it needs is off, and the warning lists it', () => {
  const s = { features: { off: ['services.invoices'] } };
  assert.equal(featureOn(s, 'services.amc'), false);
  assert.equal(featureOn(s, 'services.renewals'), false);
  assert.ok(dependents('services.invoices').includes('services.amc'));
  assert.ok(dependents('services').includes('services.amc'));
});

test('phase 2 and 3 parts stay off on a site saved before they were built, until the Modules Store saves again', () => {
  assert.equal(CURRENT_PHASE, 3);
  // saved before phases 2 and 3 (no version): their modules and parts count as off
  assert.equal(featureOn({ features: { off: [] } }, 'knowledge.books'), false);
  assert.equal(featureOn({ features: { off: [] } }, 'store.orders'), false);
  assert.equal(featureOn({ features: { off: [] } }, 'team.logins'), false);
  assert.equal(featureOn(null, 'community'), false);
  assert.equal(featureOn({ features: { off: [] } }, 'tutoring.attendance'), true);
  // saved by the Modules Store with the version: what the owner chose
  assert.equal(featureOn({ features: { off: [], v: FEATURES_VERSION } }, 'knowledge.books'), true);
  assert.equal(featureOn({ features: { off: ['knowledge'], v: FEATURES_VERSION } }, 'knowledge.books'), false);
  assert.ok(LATER_IDS.includes('knowledge') && LATER_IDS.includes('store.orders') && !LATER_IDS.includes('knowledge.books'));
  // the server keeps the version only when the Modules Store sent it (other saves never switch later parts on)
  assert.deepEqual(cleanFeatures({ off: ['bogus', 'tutoring.fees'] }), { off: ['tutoring.fees'] });
  assert.deepEqual(cleanFeatures({ off: [], v: 3 }), { off: [], v: 3 });
  assert.deepEqual(cleanFeatures({ off: [], v: 9 }), { off: [] });
});

test('pages follow their part; Payments and Reports show while any money part is on', () => {
  assert.equal(featureOfPage('attendance'), 'tutoring.attendance');
  assert.equal(featureOfPage('overview'), undefined);
  assert.equal(pageOn({ features: { off: ['tutoring.attendance'] } }, 'attendance'), false);
  assert.equal(pageOn({ features: { off: ['tutoring'] } }, 'settings'), true);
  assert.equal(moneyOn({ features: { off: [] } }), true);
  assert.equal(moneyOn({ features: { off: ['tutoring.fees', 'services.invoices', 'team.pay'] } }), false);
  assert.equal(pageOn({ features: { off: ['tutoring.fees', 'services.invoices', 'team.pay'] } }, 'reports'), false);
});

test('old settings (modulesOff) still work, and old names are answered from the new modules', () => {
  const old = { modulesOff: ['teaching', 'blog', 'leads'] };
  assert.equal(featureOn(old, 'tutoring'), false);
  assert.equal(featureOn(old, 'marketing.blog'), false);
  assert.equal(featureOn(old, 'marketing.free-guide'), false);
  assert.equal(featureOn(old, 'services.clients'), true);
  assert.equal(moduleOn(old, 'teaching'), false);
  assert.equal(moduleOn(old, 'bookings'), true);
  assert.equal(moduleOn({ features: { off: ['tutoring.class-bookings', 'services.service-bookings'] } }, 'bookings'), false);
  assert.ok(featuresOff({}).has('team.website'), '"My team" starts hidden');
  assert.equal(featuresOff({ features: { off: [] } }).has('team.website'), false, 'a saved list is followed as it is');
});

test('booking category: as set, else trial or Quran / class types are tutoring, else service', () => {
  assert.equal(typeCategory({ id: 'web-consultation', title: { en: 'Web', bn: '' } } as any), 'service');
  assert.equal(typeCategory({ id: 'x', trial: true, title: { en: 'X', bn: '' } } as any), 'tutoring');
  assert.equal(typeCategory({ id: 'quran-consultation', title: { en: 'Quran Learning', bn: '' } } as any), 'tutoring');
  assert.equal(typeCategory({ id: 'quran-consultation', category: 'service', title: { en: 'Quran', bn: '' } } as any), 'service');
  assert.equal(bookingCategory({ typeId: 'gone', typeTitle: { en: 'Tajweed class', bn: '' } } as any, []), 'tutoring');
  assert.equal(bookingCategory({ typeId: 'x', category: 'service', typeTitle: { en: 'Class', bn: '' } } as any, []), 'service');
});
