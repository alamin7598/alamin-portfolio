import React, { useCallback, useEffect, useState } from 'react';
import { Award, Ban, Copy, Loader2, Mail, MessageCircle, Plus, Printer, RotateCcw } from 'lucide-react';
import { adminApi } from '../api';
import { Empty, Field, Pill, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import type { Student } from '../../../shared/appointments';
import { CERT_TEMPLATES, certPath, type Certificate, type L3, type TLang } from '../../../shared/tutoring';
import { fmtDay, tx3, waLink, type Flash } from './shared';

export const templateLabel = (t: ReturnType<typeof useT>, x: string) => (x === 'classic' ? t('Classic (gold frame)') : x === 'modern' ? t('Modern (purple)') : t('Minimal'));
const LANGS: { id: TLang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'bn', label: 'বাংলা' }, { id: 'ar', label: 'العربية' }];

/** One certificate: number, state, and print / link / WhatsApp / email / revoke. */
export const CertRow = ({ c, onChange, flash }: { c: Certificate; onChange: (c: Certificate) => void; flash: Flash }) => {
  const t = useT();
  const url = `${window.location.origin}${certPath(c.number)}`;
  const [busy, setBusy] = useState('');
  const revoke = async () => {
    const reason = c.status === 'valid' ? prompt(t('Why is it revoked? (kept privately)')) : '';
    if (c.status === 'valid' && reason === null) return;
    setBusy('revoke');
    try { const r = await adminApi<{ cert: Certificate }>('tut_cert_revoke', { id: c.id, reason }); onChange(r.cert); flash('ok', r.cert.status === 'revoked' ? t('Certificate revoked.') : t('Certificate valid again.')); }
    catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const email = async () => {
    setBusy('email');
    try { await adminApi('tut_cert_email', { id: c.id }); flash('ok', t('Sent by email.')); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const wa = c.phone ? waLink(c.phone, t('Assalamu alaikum {name}. Your certificate for {course} is ready: {link}', { name: c.studentName, course: tx3(c.course, c.lang), link: url })) : '';
  const ic = 'grid h-9 w-9 place-items-center rounded-lg hover:bg-a-hover';
  return (
    <li className="flex flex-wrap items-center gap-2 py-2.5">
      <Award size={16} className={c.status === 'valid' ? 'text-amber-500' : 'text-a-faint'} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-a-ink">{c.studentName} <span className="font-mono text-xs font-normal text-a-faint" dir="ltr">{c.number}</span></div>
        <div className="text-xs text-a-faint">{tx3(c.course, c.lang)} · {fmtDay(c.issuedOn)}{c.hours ? ` · ${t('{n} hours', { n: c.hours })}` : ''}{c.revokeReason ? ` · ${c.revokeReason}` : ''}</div>
      </div>
      <Pill tone={c.status === 'valid' ? 'green' : 'red'}>{c.status === 'valid' ? t('Valid') : t('Revoked')}</Pill>
      <a className={`${ic} text-a-ink-2`} href={`${certPath(c.number)}?print=1${c.lang === 'en' ? '' : `&lang=${c.lang}`}`} target="_blank" rel="noreferrer" title={t('Print / PDF')} aria-label={t('Print / PDF')}><Printer size={15} /></a>
      <button className={`${ic} text-a-ink-2`} title={t('Copy check link')} aria-label={t('Copy check link')} onClick={() => navigator.clipboard.writeText(url).then(() => flash('ok', t('Link copied.')))}><Copy size={15} /></button>
      {wa && <a className={`${ic} text-emerald-600`} href={wa} target="_blank" rel="noreferrer" title="WhatsApp" aria-label="WhatsApp"><MessageCircle size={15} /></a>}
      {c.email && <button className={`${ic} text-a-ink-2`} disabled={!!busy} title={t('Send by email')} aria-label={t('Send by email')} onClick={email}>{busy === 'email' ? <Loader2 size={15} className="animate-spin" /> : <Mail size={15} />}</button>}
      <button className={`${ic} ${c.status === 'valid' ? 'text-rose-500' : 'text-emerald-600'}`} disabled={!!busy} title={c.status === 'valid' ? t('Revoke') : t('Restore')} aria-label={c.status === 'valid' ? t('Revoke') : t('Restore')} onClick={revoke}>{c.status === 'valid' ? <Ban size={15} /> : <RotateCcw size={15} />}</button>
    </li>
  );
};

/** A student's certificates (Students → edit), with "Issue certificate" for a course or plan they finished. */
export const CertificatesPanel = ({ student, flash, plans }: { student: Student; flash: Flash; plans: string[] }) => {
  const t = useT();
  const [list, setList] = useState<Certificate[] | null>(null);
  const [form, setForm] = useState<null | { course: string; hours: number; sessions: number; issuedOn: string; template: string; lang: TLang }>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => adminApi<{ certs: Certificate[] }>('tut_certs').then(r => setList(r.certs.filter(c => c.studentId === student.id))).catch(() => setList([])), [student.id]);
  useEffect(() => { load(); }, [load]);
  const issue = async () => {
    if (!form) return;
    setBusy(true);
    try {
      const course: L3 = { en: form.course, bn: form.course, ar: form.course };
      await adminApi('tut_cert_issue', { studentId: student.id, course, hours: form.hours, sessions: form.sessions, issuedOn: form.issuedOn, template: form.template, lang: form.lang });
      flash('ok', t('Certificate issued.')); setForm(null); load();
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-xl border border-a-line p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-a-ink-2"><Award size={15} />{t('Certificates')}</span>
        {!form && <button className={btnGhost} onClick={() => setForm({ course: student.plan || '', hours: 0, sessions: 0, issuedOn: new Date().toISOString().slice(0, 10), template: '', lang: 'en' })}><Plus size={14} />{t('Issue certificate')}</button>}
      </div>
      {form && (
        <div className="mb-3 grid gap-3 rounded-lg bg-a-soft p-3 sm:grid-cols-2">
          <Field label={t('Course or program')}>
            <input className={input} list="cert-courses" value={form.course} onChange={e => setForm({ ...form, course: e.target.value })} />
            <datalist id="cert-courses">{plans.map(p => <option key={p} value={p} />)}</datalist>
          </Field>
          <Field label={t('Date')}><input type="date" className={input} value={form.issuedOn} onChange={e => setForm({ ...form, issuedOn: e.target.value })} /></Field>
          <Field label={t('Hours (optional)')}><input type="number" min={0} className={input} value={form.hours || ''} onChange={e => setForm({ ...form, hours: Number(e.target.value) })} /></Field>
          <Field label={t('Sessions (optional)')}><input type="number" min={0} className={input} value={form.sessions || ''} onChange={e => setForm({ ...form, sessions: Number(e.target.value) })} /></Field>
          <Field label={t('Design')}><select className={input} value={form.template} onChange={e => setForm({ ...form, template: e.target.value })}><option value="">{t('Default (Settings)')}</option>{CERT_TEMPLATES.map(x => <option key={x} value={x}>{templateLabel(t, x)}</option>)}</select></Field>
          <Field label={t('Language')}><select className={input} value={form.lang} onChange={e => setForm({ ...form, lang: e.target.value as TLang })}>{LANGS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Field>
          <div className="flex gap-2 sm:col-span-2">
            <button className={btnPrimary} disabled={busy || form.course.trim().length < 2} onClick={issue}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Award size={14} />}{t('Issue')}</button>
            <button className={btnGhost} onClick={() => setForm(null)}>{t('Cancel')}</button>
          </div>
        </div>
      )}
      {!list ? <Loader2 className="animate-spin text-fuchsia-500" /> : !list.length ? <p className="text-xs text-a-faint">{t('No certificates yet.')}</p>
        : <ul className="divide-y divide-a-line">{list.map(c => <CertRow key={c.id} c={c} flash={flash} onChange={nc => setList(l => (l || []).map(x => (x.id === nc.id ? nc : x)))} />)}</ul>}
    </div>
  );
};

export const CertEmpty = () => { const t = useT(); return <Empty>{t('No certificates yet.')}</Empty>; };
