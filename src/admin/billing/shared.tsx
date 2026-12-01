import React, { useEffect, useRef, useState } from 'react';
import { dateLocale } from '../i18n';
import { AdminError, getSessionToken, uiLang } from '../api';
import { translate } from '../i18n';
import { currencyOf, toMajor, toMinor, type BillingConfig, type BillingDoc, type Currency, type PrintLang } from '../../../shared/billing';
import { input } from '../ui';

export type Flash = (k: 'ok' | 'err', t: string) => void;
export type Client = { id: string; name: string; company?: string; phone?: string; email?: string; address?: string; country?: string; currency?: string; alt?: 'bn' | 'ar' | ''; print?: PrintLang; notes?: string; createdAt: string };
export type Summary = {
  id: string; kind: 'invoice' | 'quotation'; number: string | null; status: string; clientId: string; clientName: string;
  currency: string; total: number; paid: number; issueDate: string | null; dueDate: string | null; title: string; updatedAt: string;
  renewals: { title: string; date: string }[];
  receipts?: number;
};

/** Calls /api/billing (same login cookie and CSRF header as the rest of the dashboard). */
export const billingApi = async <T = any,>(action: string, body?: unknown, query = ''): Promise<T> => {
  const post = body !== undefined;
  const token = getSessionToken();
  const r = await fetch(`/api/billing?action=${action}${query}`, {
    method: post ? 'POST' : 'GET',
    credentials: 'include',
    headers: {
      'X-Requested-With': 'portfolio-admin',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(post ? { 'Content-Type': 'application/json' } : {}),
    },
    body: post ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const lang = uiLang();
    // Server messages arrive in English: show them in the dashboard's language (one carries the currency codes).
    const rate = /^Add the exchange rate for (.+) \(BDT per 1 unit\)\.$/.exec(j.error || '');
    const msg = rate ? translate(lang, 'Add the exchange rate for {codes} (BDT per 1 unit).', { codes: rate[1] })
      : j.error ? translate(lang, j.error) : translate(lang, 'Request failed ({status})', { status: r.status });
    throw new AdminError(msg, j.code, r.status);
  }
  return j as T;
};

export const publicLink = (d: Pick<BillingDoc, 'id' | 'token'>) => `${window.location.origin}/i/${d.id}.${d.token}`;

/** Date for the dashboard (its language), or for a client message when a locale is given (the document's language). */
export const fmtDate = (ymd?: string | null, locale?: string) => (ymd ? new Intl.DateTimeFormat(locale || dateLocale(), { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`)) : '—');
export const today = () => new Date().toISOString().slice(0, 10);
export const daysUntil = (ymd: string) => Math.round((Date.parse(`${ymd}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86_400_000);

/** Labels are English dictionary keys: render them as t(st.label) (Bangla in admin/i18n/bn-billing.ts). */
export const STATUS_LABEL: Record<string, { label: string; tone: 'slate' | 'green' | 'red' | 'amber' | 'fuchsia' }> = {
  draft: { label: 'Draft', tone: 'slate' },
  issued: { label: 'Unpaid', tone: 'amber' },
  partially_paid: { label: 'Partly paid', tone: 'fuchsia' },
  paid: { label: 'Paid', tone: 'green' },
  void: { label: 'Void', tone: 'slate' },
  sent: { label: 'Sent', tone: 'fuchsia' },
  accepted: { label: 'Accepted', tone: 'green' },
  rejected: { label: 'Declined', tone: 'red' },
  converted: { label: 'Invoiced', tone: 'green' },
};
export const isOverdue = (s: Pick<Summary, 'kind' | 'status' | 'dueDate'>) => s.kind === 'invoice' && (s.status === 'issued' || s.status === 'partially_paid') && !!s.dueDate && daysUntil(s.dueDate) < 0;

/** A money field typed in major units (35,000.50) and kept in minor units. */
export const MoneyInput = ({ value, currency, onChange, placeholder, className = '' }: { value: number | undefined; currency: Currency; onChange: (minor: number | undefined) => void; placeholder?: string; className?: string }) => {
  const shown = value === undefined ? '' : String(toMajor(value, currency));
  const [text, setText] = useState(shown);
  const last = useRef(value);
  useEffect(() => { if (value !== last.current) { setText(shown); last.current = value; } }, [value, shown]);
  return (
    <input className={`${input} text-right tabular-nums ${className}`} inputMode="decimal" placeholder={placeholder} value={text}
      onChange={e => {
        const t = e.target.value.replace(/[^\d.]/g, '');
        setText(t);
        const v = t === '' ? undefined : toMinor(Number(t), currency);
        last.current = v;
        onChange(v);
      }} />
  );
};

export const curOf = (code: string, cfg: BillingConfig) => currencyOf(code, cfg.currencies);

/** The five print languages, in the order they are offered (labels stay in their own script). */
export const PRINT_OPTIONS: { id: PrintLang; label: string }[] = [
  { id: 'en', label: 'English' }, { id: 'en-bn', label: 'English + বাংলা' }, { id: 'bn', label: 'বাংলা' },
  { id: 'en-ar', label: 'English + العربية' }, { id: 'ar', label: 'العربية' },
];
export const PRINT_HINT: Record<PrintLang, string> = {
  en: 'Everything prints in English.',
  'en-bn': 'English, with the item names, details and terms also in Bangla underneath.',
  bn: 'Everything prints in Bangla, with Bangla digits.',
  'en-ar': 'English, with the item names, details and terms also in Arabic underneath.',
  ar: 'Everything prints in Arabic.',
};
