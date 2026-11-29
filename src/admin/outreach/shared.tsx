/** Small pieces both outreach pages use. */
import React from 'react';
import { BiField } from '../ui';
import type { T } from '../i18n';
import type { OutLang, SubStatus, Tri3 } from '../../../shared/outreach';

export type Flash = (k: 'ok' | 'err', t: string) => void;
export const LANG_LABEL: Record<OutLang, string> = { en: 'English', bn: 'বাংলা', ar: 'العربية' };

/** A text in English, Bangla and Arabic (the stored shape always has all three). */
export const TriField = ({ label, value, onChange, rows }: { label: string; value: Tri3; onChange: (v: Tri3) => void; rows?: number }) => (
  <BiField label={label} value={value} rows={rows} onChange={v => onChange({ en: v.en, bn: v.bn, ar: v.ar || '' })} />
);

export const subStatusLabel = (t: T, s: SubStatus) => (s === 'confirmed' ? t('Confirmed') : s === 'pending' ? t('Waiting for confirmation') : t('Unsubscribed'));
export const subTone = (s: SubStatus) => (s === 'confirmed' ? 'green' : s === 'pending' ? 'amber' : 'slate') as 'green' | 'amber' | 'slate';
export const sourceLabel = (t: T, s: string) => (s === 'footer' ? t('Website footer') : s === 'page' ? t('Newsletter page') : s === 'manual' ? t('Added by you') : t('Chat'));
