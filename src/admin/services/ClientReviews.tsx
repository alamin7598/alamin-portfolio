import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Eye, EyeOff, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Empty, PageHead, Pill, btnGhost, btnPrimary } from '../ui';
import { ReviewEditor, blankReview } from '../editors';
import { useT } from '../i18n';
import { SERVICE_LABEL, type ReviewService } from '../../../shared/reviews';
import { isClientReview } from '../../../shared/services';
import type { Testimonial } from '../../data/siteData';
import type { SiteDocT } from '../pages';

type PendingRow = { id: string; createdAt: string; name: string; role?: string; roleText: string; service: string; rating: number; text: string; lang: string; photo: string };
type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: (k: 'ok' | 'err', t: string) => void };

/**
 * Services → Client reviews: the reviews from clients (not from students or parents), the ones waiting for approval
 * first. Same review link and approval as the other reviews; only the list is narrowed to clients.
 */
export const ClientReviewsPage = ({ doc, update, flash }: P) => {
  const t = useT();
  const [edit, setEdit] = useState<Testimonial | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [pending, setPending] = useState<PendingRow[] | null>(null);
  const [busy, setBusy] = useState('');
  const all = doc.testimonials;
  const list = all.filter(r => isClientReview(r));
  const link = `${window.location.origin}/#review`;

  const loadPending = useCallback(() => {
    adminApi<{ reviews: PendingRow[] }>('reviews_pending').then(r => setPending(r.reviews.filter(x => isClientReview({ role: x.role || x.roleText, service: x.service })))).catch(() => setPending([]));
  }, []);
  useEffect(() => { loadPending(); }, [loadPending]);

  const approve = async (r: PendingRow) => {
    setBusy(r.id);
    try {
      const { testimonial } = await adminApi<{ testimonial: Testimonial }>('review_approve', { id: r.id });
      if (!all.some(x => x.id === testimonial.id)) update({ testimonials: [testimonial, ...all] });
      setPending(p => (p || []).filter(x => x.id !== r.id));
      flash('ok', t('Approved — the review is now on the site.'));
    } catch (e: any) { flash('err', e.message); loadPending(); } finally { setBusy(''); }
  };
  const reject = async (r: PendingRow) => {
    if (!confirm(t('Delete the review from {name}? This cannot be undone.', { name: r.name }))) return;
    setBusy(r.id);
    try { await adminApi('review_reject', { id: r.id }); setPending(p => (p || []).filter(x => x.id !== r.id)); flash('ok', t('Review deleted.')); }
    catch (e: any) { flash('err', e.message); loadPending(); } finally { setBusy(''); }
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(link); flash('ok', t('Review link copied. Send it to a client or student.')); }
    catch { prompt(t('Copy this review link:'), link); }
  };
  const fresh = (): Testimonial => ({ ...blankReview(), role: { en: 'Client', bn: 'ক্লায়েন্ট', ar: 'عميل' } as Testimonial['role'] });

  return (
    <>
      <PageHead title={t('Client reviews')} sub={t('Reviews from your clients. Send them the review link after a job; new reviews wait here for your approval.')} action={
        <div className="flex flex-wrap gap-2">
          <button className={btnGhost} onClick={copyLink}><Copy size={14} />{t('Copy review link')}</button>
          <button className={btnPrimary} onClick={() => { setIsNew(true); setEdit(fresh()); }}><Plus size={14} />{t('New review')}</button>
        </div>
      } />
      <Card title={<span className="flex items-center gap-2">{t('Waiting for approval')} {pending && pending.length > 0 && <Pill>{pending.length}</Pill>}</span>} className="mb-6">
        {pending === null ? <div className="flex justify-center py-6"><Loader2 className="animate-spin text-fuchsia-400" /></div>
          : !pending.length ? <Empty>{t('No new reviews right now.')}</Empty>
          : (
            <div className="space-y-3">
              {pending.map(r => (
                <div key={r.id} className="rounded-2xl border border-amber-400/30 bg-amber-400/[0.04] p-4">
                  <div className="flex flex-wrap items-start gap-3">
                    {r.photo ? <img src={r.photo} alt="" className="h-12 w-12 rounded-full object-cover" /> : <span className="flex h-12 w-12 items-center justify-center rounded-full bg-fuchsia-600 font-bold text-white">{r.name.charAt(0)}</span>}
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-a-ink">{r.name} <span className="text-xs font-normal text-a-muted">{r.roleText}{r.service ? ` · ${SERVICE_LABEL[r.service as ReviewService]?.[t.lang] || r.service}` : ''}</span></div>
                      <div className="text-xs text-amber-500">{'★'.repeat(r.rating)}<span className="text-a-faint">{'★'.repeat(5 - r.rating)}</span></div>
                      <p className="mt-2 whitespace-pre-line text-sm text-a-ink-2">“{r.text}”</p>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end gap-2">
                    <button className={btnGhost} disabled={busy === r.id} onClick={() => reject(r)}><Trash2 size={14} />{t('Reject')}</button>
                    <button className={btnPrimary} disabled={busy === r.id} onClick={() => approve(r)}>{busy === r.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Approve')}</button>
                  </div>
                </div>
              ))}
            </div>
          )}
      </Card>
      <h2 className="mb-3 font-display text-lg font-bold text-a-ink">{t('On the site')} <span className="text-sm font-normal text-a-faint">({t('{n} shown', { n: list.filter(x => x.visible).length })})</span></h2>
      <div className="space-y-3">
        {!list.length && <Empty>{t('No client reviews yet.')}</Empty>}
        {list.map(rv => (
          <div key={rv.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-a-line bg-a-surface p-4">
            {rv.photo && <img src={rv.photo} alt="" className="h-9 w-9 rounded-full object-cover" />}
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-a-ink">{rv.name.en} <span className="text-xs font-normal text-a-faint">{rv.role.en}</span>{rv.sample && <span className="ms-2 rounded-full border border-a-line px-2 py-0.5 text-[10px] uppercase tracking-wider text-a-muted">{t('Sample')}</span>}</div>
              <div className="truncate text-xs text-a-muted">“{rv.quote.en}”</div>
            </div>
            <span className="text-xs text-amber-500">{'★'.repeat(rv.rating)}</span>
            <button className="rounded p-2 text-a-muted hover:bg-a-hover" aria-label={t('Show or hide')} onClick={() => update({ testimonials: all.map(x => (x.id === rv.id ? { ...x, visible: !x.visible } : x)) })}>{rv.visible ? <Eye size={16} /> : <EyeOff size={16} className="text-amber-500" />}</button>
            <button className="rounded p-2 text-a-ink-2 hover:bg-a-hover" aria-label={t('Edit')} onClick={() => { setIsNew(false); setEdit(rv); }}><Pencil size={16} /></button>
            <button className="rounded p-2 text-red-400 hover:bg-red-500/10" aria-label={t('Delete')} onClick={() => confirm(t('Delete this review?')) && update({ testimonials: all.filter(x => x.id !== rv.id) })}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
      {edit && <ReviewEditor initial={edit} onSave={rv => { update({ testimonials: isNew ? [rv, ...all] : all.map(x => (x.id === edit.id ? rv : x)) }); setEdit(null); }} onCancel={() => setEdit(null)} />}
    </>
  );
};
