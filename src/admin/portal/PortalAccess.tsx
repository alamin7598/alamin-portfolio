import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Link2, Loader2, Mail, MessageCircle, ShieldOff, Trash2, Wallet, X } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Pill, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { featureOn } from '../../../shared/features';
import type { Student } from '../../../shared/appointments';
import type { FeeClaim, PortalAccessInfo, TLang } from '../../../shared/portal';
import { fmtDay, fmtWhen, monthLabel, money, waLink, type Flash, type PageProps } from '../tutoring/shared';

/**
 * Tutoring → Students → a student: their private portal link. Making a link shows it once (only a hash is kept), to
 * copy, send on WhatsApp or by email; "Revoke" stops every link and signs every device out.
 */
export const PortalAccessPanel = ({ student, flash }: { student: Pick<Student, 'id' | 'name' | 'email' | 'phone'>; flash: Flash }) => {
  const t = useT();
  const [info, setInfo] = useState<PortalAccessInfo | null | undefined>(undefined);
  const [mail, setMail] = useState(false);
  const [url, setUrl] = useState('');
  const [lang, setLang] = useState<TLang>('en');
  const [busy, setBusy] = useState('');
  const load = useCallback(() => adminApi<{ access: PortalAccessInfo | null; mail: boolean }>('portal_access', undefined, `&studentId=${encodeURIComponent(student.id)}`)
    .then(r => { setInfo(r.access); setMail(r.mail); }).catch(e => { setInfo(null); flash('err', e.message); }), [student.id, flash]);
  useEffect(() => { load(); }, [load]);
  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); try { await fn(); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); } };
  const create = () => run('create', async () => { const r = await adminApi<{ url: string; access: PortalAccessInfo }>('portal_link_create', { studentId: student.id, lang }); setUrl(r.url); setInfo(r.access); });
  const email = () => run('email', async () => { const r = await adminApi<{ access: PortalAccessInfo }>('portal_link_email', { studentId: student.id, lang }); setInfo(r.access); flash('ok', t('The portal link was emailed to {email}.', { email: student.email })); });
  const revoke = () => confirm(t('Revoke {name}’s portal access? Every link stops working and every device is signed out.', { name: student.name })) && run('revoke', async () => { const r = await adminApi<{ access: PortalAccessInfo }>('portal_revoke', { studentId: student.id }); setInfo(r.access); setUrl(''); flash('ok', t('Portal access revoked.')); });
  const remove = (linkId: string) => run(linkId, async () => { const r = await adminApi<{ access: PortalAccessInfo }>('portal_link_remove', { studentId: student.id, linkId }); setInfo(r.access); });
  const copy = async () => { try { await navigator.clipboard.writeText(url); flash('ok', t('Link copied.')); } catch { flash('err', t('Copy failed. Select the link and copy it.')); } };
  const wa = student.phone ? waLink(student.phone, `${t('Assalamu alaikum. Your student portal (classes, fees and courses):')} ${url}`) : '';
  return (
    <div className="rounded-xl border border-a-line p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-a-ink-2"><KeyRound size={15} />{t('Student portal')}
        {info === undefined ? <Loader2 size={14} className="animate-spin" /> : info?.active ? <Pill tone="green">{t('Active')}</Pill> : info?.revokedAt ? <Pill tone="red">{t('Revoked')}</Pill> : <Pill tone="slate">{t('No access yet')}</Pill>}
      </div>
      <p className="mb-3 text-xs text-a-faint">{t('A private link signs the student in to their own portal: classes, attendance, fees with receipts, certificates and courses. Only they see their data.')}</p>
      {info?.lastSeenAt && <p className="mb-2 text-xs text-a-muted">{t('Last opened {when}', { when: fmtWhen(info.lastSeenAt) })}</p>}
      {!!info?.links.length && (
        <ul className="mb-3 divide-y divide-a-line rounded-lg border border-a-line text-xs">
          {info.links.map(l => (
            <li key={l.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-a-ink-2">
              <Link2 size={13} /><span>{l.by === 'course' ? t('Sent with a course') : t('Made by you')} · {fmtDay(l.createdAt)}</span>
              <span className="text-a-faint">{l.expiresAt ? t('valid until {date}', { date: fmtDay(l.expiresAt) }) : t('no expiry')}{l.lastUsedAt ? ` · ${t('used {when}', { when: fmtWhen(l.lastUsedAt) })}` : ''}</span>
              <button type="button" className="ms-auto grid h-8 w-8 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete link')} title={t('Delete link')} disabled={!!busy} onClick={() => remove(l.id)}><Trash2 size={13} /></button>
            </li>
          ))}
        </ul>
      )}
      {url && (
        <div className="mb-3 rounded-lg bg-a-soft p-3">
          <p className="mb-2 text-xs font-semibold text-a-ink-2">{t('New link (shown once — send it now):')}</p>
          <input className={`${input} !text-xs`} dir="ltr" readOnly value={url} onFocus={e => e.currentTarget.select()} aria-label={t('Portal link')} />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={btnGhost} onClick={copy}><Copy size={14} />{t('Copy')}</button>
            {wa && <a className={btnGhost} href={wa} target="_blank" rel="noreferrer"><MessageCircle size={14} />WhatsApp</a>}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <select className={`${input} !h-10 !min-h-10 !w-32`} value={lang} onChange={e => setLang(e.target.value as TLang)} aria-label={t('Portal language')}>
          <option value="en">English</option><option value="bn">বাংলা</option><option value="ar">العربية</option>
        </select>
        <button type="button" className={btnPrimary} disabled={!!busy} onClick={create}>{busy === 'create' ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}{t('New portal link')}</button>
        {student.email && mail && <button type="button" className={btnGhost} disabled={!!busy} onClick={email}>{busy === 'email' ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}{t('Email a link')}</button>}
        {info?.active && <button type="button" className={`${btnGhost} !text-rose-500`} disabled={!!busy} onClick={revoke}><ShieldOff size={14} />{t('Revoke access')}</button>}
      </div>
    </div>
  );
};

/** Shown in the Students editor while the portal part is on. */
export const StudentPortalBox = ({ student, doc, flash }: { student: Partial<Student>; doc?: PageProps['doc']; flash: Flash }) =>
  student.id && doc && featureOn(doc.settings, 'tutoring.portal')
    ? <div className="mt-4"><PortalAccessPanel student={{ id: student.id, name: student.name || '', email: student.email || '', phone: student.phone || '' }} flash={flash} /></div>
    : null;

/**
 * Tutoring → Fees: payments students sent from their portal ("I have paid"), waiting for the owner. Confirming
 * records the payment on that month (receipt through billing, emailed); rejecting tells the student in the portal.
 */
export const PortalFeeClaims = ({ doc, flash, onChanged }: { doc?: PageProps['doc']; flash: Flash; onChanged?: () => void }) => {
  const t = useT();
  const on = !!doc && featureOn(doc.settings, 'tutoring.portal') && featureOn(doc.settings, 'tutoring.fees');
  const [list, setList] = useState<FeeClaim[]>([]);
  const [busy, setBusy] = useState('');
  const load = useCallback(() => adminApi<{ claims: FeeClaim[] }>('portal_claims').then(r => setList(r.claims)).catch(() => setList([])), []);
  useEffect(() => { if (on) load(); }, [on, load]);
  const pending = list.filter(c => c.status === 'pending');
  if (!on || !pending.length) return null;
  const act = async (c: FeeClaim, ok: boolean) => {
    const reason = ok ? '' : prompt(t('Why could it not be confirmed? (the student sees this)')) ?? null;
    if (reason === null) return;
    if (ok && !confirm(t('Record {amount} from {name} for {month} ({method} {tx})? A receipt is made and emailed.', { amount: money(c.amount, c.currency), name: c.name, month: monthLabel(c.month), method: c.method, tx: c.txId }))) return;
    setBusy(c.id);
    try {
      if (ok) { const r = await adminApi<{ receipt: { number: string } }>('portal_claim_verify', { id: c.id }); flash('ok', t('Payment recorded — receipt {n}.', { n: r.receipt.number })); }
      else { await adminApi('portal_claim_reject', { id: c.id, reason }); flash('ok', t('Marked as not received.')); }
      await load(); onChanged?.();
    } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  return (
    <Card className="mb-6" title={<span className="flex items-center gap-2"><Wallet size={17} />{t('Payments sent from the student portal')} <Pill tone="amber">{pending.length}</Pill></span>}
      hint={t('Students said they paid. Check your account, then confirm (the payment is recorded with a receipt) or mark it as not received.')}>
      <ul className="divide-y divide-a-line">
        {pending.map(c => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-a-ink">{c.name} · {monthLabel(c.month)} · {money(c.amount, c.currency)}</div>
              <div className="text-xs text-a-faint">{c.method} · {t('Tx')} {c.txId}{c.sender ? ` · ${c.sender}` : ''} · {fmtWhen(c.submittedAt)}</div>
            </div>
            <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => act(c, true)}>{busy === c.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Payment received — confirm')}</button>
            <button type="button" className={btnGhost} disabled={!!busy} onClick={() => act(c, false)}><X size={14} />{t('Not received')}</button>
          </li>
        ))}
      </ul>
    </Card>
  );
};
