import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_BILLING, mergeBilling, publicInvoiceSummary, type BillingDoc } from '../shared/billing.js';
import { categories, defaultSettings, mergeSiteSettings } from '../src/data/siteData.js';
import { defaultLeadMagnet } from '../src/data/content.js';

const sampleInvoice = (over: Partial<BillingDoc> = {}): BillingDoc => ({
  id: 'inv_1',
  kind: 'invoice',
  number: 'INV-2026-0001',
  token: 'secret123',
  status: 'issued',
  currency: 'BDT',
  alt: 'bn',
  issueDate: '2026-11-30',
  dueDate: '2026-12-07',
  clientId: 'cli_1',
  client: { name: 'Rahim', email: 'rahim@example.com', phone: '+8801711000000' },
  lines: [{ id: 'l1', title: 'Website', qty: 1, price: 20_000_00 }],
  discount: { type: 'amount', value: 0 },
  tax: { rate: 0, label: 'VAT' },
  fx: { rates: {}, cardFeePct: 0 },
  showBdt: false,
  payments: [],
  notes: '',
  terms: '',
  createdAt: '2026-11-30T00:00:00Z',
  updatedAt: '2026-11-30T00:00:00Z',
  ...over,
});

test('defaultSettings and mergeSiteSettings backfill empty profile, trilingual addresses and SEO', () => {
  assert.equal(defaultSettings.profileName, 'Al Amin');
  assert.ok(defaultSettings.addressBn && defaultSettings.addressBn.includes('উত্তরা'));
  assert.ok(defaultSettings.addressAr && defaultSettings.addressAr.includes('دكا'));
  assert.ok(defaultSettings.seo?.description?.en);
  assert.ok(defaultSettings.seo?.image);
  for (const c of categories) {
    assert.ok(c.label.en && c.label.bn && c.label.ar, `category ${c.id} has EN/BN/AR`);
  }
  assert.equal(defaultLeadMagnet.points.en.length, 3);
  assert.equal(defaultLeadMagnet.points.bn.length, 3);
  assert.equal(defaultLeadMagnet.points.ar.length, 3);

  // Saved doc with blank fields inherits defaults; custom values win
  const merged = mergeSiteSettings({ profileName: '', addressBn: '', addressAr: '', email: 'custom@example.com' });
  assert.equal(merged.profileName, 'Al Amin');
  assert.equal(merged.addressBn, defaultSettings.addressBn);
  assert.equal(merged.addressAr, defaultSettings.addressAr);
  assert.equal(merged.email, 'custom@example.com');

  const custom = mergeSiteSettings({ profileName: 'Custom Name', addressBn: 'ঢাকা' });
  assert.equal(custom.profileName, 'Custom Name');
  assert.equal(custom.addressBn, 'ঢাকা');
});

test('DEFAULT_BILLING and mergeBilling fill company contact, trilingual address and payment methods', () => {
  assert.ok(DEFAULT_BILLING.company.phone);
  assert.ok(DEFAULT_BILLING.company.email);
  assert.ok(DEFAULT_BILLING.company.address);
  assert.ok(DEFAULT_BILLING.company.addressAlt);
  assert.ok(DEFAULT_BILLING.company.addressAr);
  assert.ok(DEFAULT_BILLING.company.nameAr);
  assert.ok(DEFAULT_BILLING.methods.length >= 4);

  const merged = mergeBilling({ company: { ...DEFAULT_BILLING.company, phone: '', email: '', address: '' } });
  assert.equal(merged.company.phone, DEFAULT_BILLING.company.phone);
  assert.equal(merged.company.email, DEFAULT_BILLING.company.email);
  assert.equal(merged.company.address, DEFAULT_BILLING.company.address);
});

test('publicInvoiceSummary tracks unpaid, partial and paid states with WhatsApp notify link and final receipt', () => {
  const unpaid = publicInvoiceSummary(sampleInvoice(), DEFAULT_BILLING, 'bn');
  assert.equal(unpaid.state, 'unpaid');
  assert.equal(unpaid.paid, 0);
  assert.equal(unpaid.remaining, 20_000_00);
  assert.equal(unpaid.latestReceipt, null);
  assert.ok(unpaid.notifyWhatsAppUrl?.startsWith('https://wa.me/8801850539299?text='));
  assert.match(decodeURIComponent(unpaid.notifyWhatsAppUrl!), /INV-2026-0001/);

  const partial = publicInvoiceSummary(sampleInvoice({
    status: 'partially_paid',
    payments: [{ id: 'p1', number: 'RCT-2026-0001', amount: 10_000_00, method: 'bKash', paidAt: '2026-11-30T10:00:00Z' }],
  }), DEFAULT_BILLING, 'en');
  assert.equal(partial.state, 'partial');
  assert.equal(partial.paid, 10_000_00);
  assert.equal(partial.remaining, 10_000_00);
  assert.equal(partial.latestReceipt?.number, 'RCT-2026-0001');
  assert.ok(partial.notifyWhatsAppUrl);

  const paid = publicInvoiceSummary(sampleInvoice({
    status: 'paid',
    payments: [
      { id: 'p1', number: 'RCT-2026-0001', amount: 10_000_00, method: 'bKash', paidAt: '2026-11-30T10:00:00Z' },
      { id: 'p2', number: 'RCT-2026-0002', amount: 10_000_00, method: 'Bangla QR', paidAt: '2026-11-30T12:00:00Z' },
    ],
  }), DEFAULT_BILLING, 'ar');
  assert.equal(paid.state, 'paid');
  assert.equal(paid.remaining, 0);
  assert.equal(paid.latestReceipt?.number, 'RCT-2026-0002');
  assert.equal(paid.notifyWhatsAppUrl, null);
});
