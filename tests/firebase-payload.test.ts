import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DOC_ID_RE,
  LIMITS,
  buildCloudBackupPayload,
  makeBackupDocId,
  sanitizePublicSitePayload,
  stripUndefined,
} from '../src/lib/firebasePayload.js';

test('stripUndefined recursively removes undefined keys and array items while keeping primitives', () => {
  const out = stripUndefined({
    a: 'ok',
    b: undefined,
    c: [1, undefined, { x: 2, y: undefined }],
    d: null,
    e: false,
  });
  assert.deepEqual(out, { a: 'ok', c: [1, { x: 2 }], d: null, e: false });
});

test('sanitizePublicSitePayload strips private keys and enforces blueprint bounds', () => {
  const manyProjects = Array.from({ length: 250 }, (_, i) => ({ id: `p${i}`, title: `Project ${i}` }));
  const payload = sanitizePublicSitePayload(
    {
      version: 1,
      settings: {
        brandName: '  Al Amin Portfolio  ',
        email: 'public@example.com',
        sky: { apiKey: 'secret' },
        notify: { webhook: 'https://private.hook' },
        setup: { completed: true },
        undefField: undefined,
      },
      projects: manyProjects,
      testimonials: [{ id: 't1', quote: 'Great' }],
      categories: [{ id: 'web', label: 'Web' }],
      content: { hero: { en: 'Hello' } },
      appointments: { enabled: true, staticLink: 'https://private.zoom.us/j/123' },
    },
    'admin_uid_123',
  );

  assert.equal(payload.version, 1);
  assert.equal(payload.brandName, 'Al Amin Portfolio');
  assert.equal(payload.updatedBy, 'admin_uid_123');
  assert.equal('sky' in payload.settings, false);
  assert.equal('notify' in payload.settings, false);
  assert.equal('setup' in payload.settings, false);
  assert.equal('undefField' in payload.settings, false);
  assert.equal('staticLink' in payload.appointments, false);
  assert.equal(payload.projects.length, LIMITS.projects);
});

test('sanitizePublicSitePayload rejects invalid UIDs (ID poisoning)', () => {
  assert.throws(() => sanitizePublicSitePayload({}, '../evil$uid'), /Invalid administrator UID/);
  assert.throws(() => sanitizePublicSitePayload({}, 'a'.repeat(129)), /Invalid administrator UID/);
});

test('buildCloudBackupPayload enforces label, version, ownerId, and snapshot key bounds', () => {
  const longLabel = 'L'.repeat(200);
  const payload = buildCloudBackupPayload(
    longLabel,
    '0.7.0-extra-version-string-that-is-far-too-long',
    { settings: { brandName: 'Al Amin', x: undefined }, projects: [] },
    'uid_owner_01',
  );
  assert.equal(payload.ownerId, 'uid_owner_01');
  assert.equal(payload.label.length, LIMITS.label);
  assert.equal(payload.appVersion.length, LIMITS.appVersion);
  assert.ok(Object.keys(payload.siteSnapshot).length <= LIMITS.snapshotKeys);
  assert.equal('x' in (payload.siteSnapshot.settings as Record<string, unknown>), false);
});

test('makeBackupDocId always matches Firestore isValidId regex', () => {
  const id = makeBackupDocId(1700000000000, 'abc123!@#');
  assert.match(id, DOC_ID_RE);
  assert.equal(id, 'bk_1700000000000_abc123');
});
