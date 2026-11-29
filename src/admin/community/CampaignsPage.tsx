import React, { useMemo, useState } from 'react';
import { ArrowLeft, CalendarDays, Check, ExternalLink, Eye, HandHeart, ImagePlus, Loader2, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { adminApi } from '../api';
import { BiField, Card, Empty, Field, PageHead, Pill, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { MoneyInput } from '../billing/shared';
import { uploadPhoto } from '../mediaAdmin';
import { Chips } from '../tutoring/shared';
import { DEFAULT_CURRENCIES, currencyOf } from '../../../shared/billing';
import { featureOn } from '../../../shared/features';
import { CAMPAIGN_STATUSES, FUNDS, campaignPath, emptyTri, type Campaign, type CampaignStatus, type CampaignSummary, type Fund, type Tri } from '../../../shared/community';
import { FundBar, FundLines, Spinner, campaignStatusLabel, campaignTone, fmtDay, fundLabel, money, tx, useOverview, type PageProps } from './shared';

const CURRENCIES = DEFAULT_CURRENCIES.map(c => c.code);
const blank = (currency: string): Partial<Campaign> => ({
  status: 'draft', title: emptyTri(), summary: emptyTri(), story: emptyTri(), cover: '', gallery: [], goal: 0, currency, startsOn: '', endsOn: '',
  funds: ['general', 'sadaqah'], volunteers: true, slug: '',
});

/** A photo field: upload, or paste an https link. */
export const PhotoInput = ({ value, onChange, flash, label }: { value: string; onChange: (v: string) => void; flash: PageProps['flash']; label: string }) => {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const up = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { onChange(await uploadPhoto(f)); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <Field label={label}>
      <div className="flex flex-wrap items-center gap-2">
        {value ? <img src={value} alt="" className="h-11 w-20 rounded-lg object-cover" /> : null}
        <input className={`${input} min-w-0 flex-1`} dir="ltr" placeholder="https://…" value={value} onChange={e => onChange(e.target.value)} aria-label={label} />
        <label className={`${btnGhost} cursor-pointer`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{t('Upload')}<input type="file" accept="image/*" className="hidden" onChange={e => up(e.target.files?.[0])} /></label>
        {value && <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-a-hover" aria-label={t('Remove')} onClick={() => onChange('')}><X size={14} /></button>}
      </div>
    </Field>
  );
};

/** Several photos (gallery, distribution photos): thumbnails, add by upload or link. */
export const PhotoList = ({ value, onChange, flash, label, max = 24 }: { value: string[]; onChange: (v: string[]) => void; flash: PageProps['flash']; label: string; max?: number }) => {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  const up = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const out = [...value];
    try { for (const f of Array.from(files).slice(0, max - out.length)) out.push(await uploadPhoto(f)); } catch (e: any) { flash('err', e.message); } finally { onChange(out); setBusy(false); }
  };
  return (
    <div>
      <div className="mb-1.5 text-sm font-semibold text-a-ink-2">{label} <span className="text-xs font-normal text-a-faint">{value.length}/{max}</span></div>
      {value.length > 0 && (
        <ul className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
          {value.map((u, i) => (
            <li key={u + i} className="group relative overflow-hidden rounded-lg border border-a-line">
              <img src={u} alt="" className="aspect-[4/3] w-full object-cover" />
              <button type="button" className="absolute end-1 top-1 grid h-7 w-7 place-items-center rounded-md bg-black/60 text-white" aria-label={t('Remove')} onClick={() => onChange(value.filter((_, j) => j !== i))}><X size={13} /></button>
            </li>
          ))}
        </ul>
      )}
      {value.length < max && (
        <div className="flex flex-wrap items-center gap-2">
          <label className={`${btnGhost} cursor-pointer`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{t('Upload photos')}<input type="file" accept="image/*" multiple className="hidden" onChange={e => up(e.target.files)} /></label>
          <input className={`${input} min-w-0 flex-1 sm:max-w-sm`} dir="ltr" placeholder="https://…" value={link} onChange={e => setLink(e.target.value)} aria-label={t('Photo link')} />
          <button type="button" className={btnGhost} disabled={!/^https:\/\//.test(link)} onClick={() => { onChange([...value, link.trim()]); setLink(''); }}><Plus size={14} />{t('Add link')}</button>
        </div>
      )}
    </div>
  );
};

const Editor = ({ initial, locked, doc, onClose, onSaved, flash }: { initial: Partial<Campaign>; locked: boolean; doc: PageProps['doc']; onClose: () => void; onSaved: () => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const [c, setC] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Campaign>) => setC(x => ({ ...x, ...patch }));
  const zakatOn = featureOn(doc.settings, 'community.zakat');
  const volOn = featureOn(doc.settings, 'community.volunteers');
  const tri = (v: { en: string; bn: string; ar?: string }): Tri => ({ ...emptyTri(), ...v, ar: v.ar || '' });
  const save = async (status?: CampaignStatus) => {
    setBusy(true);
    try {
      await adminApi<{ campaign: Campaign }>('com_campaign_save', { campaign: { ...c, ...(status ? { status } : {}) } });
      flash('ok', t('Saved.'));
      onSaved();
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const toggleFund = (f: Fund) => set({ funds: (c.funds || []).includes(f) ? (c.funds || []).filter(x => x !== f) : FUNDS.filter(x => x === f || (c.funds || []).includes(x)) });
  return (
    <>
      <PageHead title={c.id ? t('Edit campaign') : t('New campaign')} action={<>
        <button className={btnGhost} onClick={onClose}><ArrowLeft size={14} className="rtl:rotate-180" />{t('Back')}</button>
        <button className={btnGhost} disabled={busy} onClick={() => save()}><Save size={14} />{t('Save')}</button>
        {c.status !== 'running' && <button className={btnPrimary} disabled={busy} onClick={() => save('running')}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Save and start')}</button>}
      </>} />
      <div className="space-y-6">
        <Card title={t('About the campaign')}>
          <div className="space-y-4">
            <BiField label={t('Title')} value={c.title as Tri} onChange={v => set({ title: tri(v) })} />
            <BiField label={t('Short summary')} rows={2} value={c.summary as Tri} onChange={v => set({ summary: tri(v) })} />
            <BiField label={t('Story (Markdown)')} rows={8} value={c.story as Tri} onChange={v => set({ story: tri(v) })} />
            <Field label={t('Address (slug)')} hint={t('/campaigns/{slug} — empty = made from the title.', { slug: c.slug || '…' })}><input className={input} dir="ltr" value={c.slug || ''} onChange={e => set({ slug: e.target.value })} /></Field>
            <PhotoInput label={t('Cover image')} value={c.cover || ''} onChange={cover => set({ cover })} flash={flash} />
            <PhotoList label={t('Gallery')} value={c.gallery || []} onChange={gallery => set({ gallery })} flash={flash} />
          </div>
        </Card>
        <Card title={t('Goal and dates')}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t('Currency')} hint={locked ? t('Fixed: this campaign has donations.') : undefined}>
              <select className={input} value={c.currency} disabled={locked} onChange={e => set({ currency: e.target.value })}>{[...new Set([...CURRENCIES, c.currency || 'BDT'])].map(x => <option key={x}>{x}</option>)}</select>
            </Field>
            <Field label={t('Goal')} hint={t('0 = no fixed goal')}><MoneyInput value={c.goal || undefined} currency={currencyOf(c.currency || 'BDT')} onChange={goal => set({ goal: goal || 0 })} /></Field>
            <Field label={t('Starts')}><input type="date" className={input} value={c.startsOn || ''} onChange={e => set({ startsOn: e.target.value })} /></Field>
            <Field label={t('Ends')}><input type="date" className={input} value={c.endsOn || ''} onChange={e => set({ endsOn: e.target.value })} /></Field>
          </div>
        </Card>
        <Card title={t('Funds it accepts')} hint={t('Zakat is always kept apart: its money, spending and balance are never added to the other funds.')}>
          <div className="grid gap-2 sm:grid-cols-3">
            {FUNDS.map(f => {
              const off = f === 'zakat' && !zakatOn;
              return (
                <label key={f} className={`flex items-start gap-3 rounded-xl border p-3 ${(c.funds || []).includes(f) ? 'border-fuchsia-500 bg-fuchsia-500/5' : 'border-a-line'} ${off ? 'opacity-60' : 'cursor-pointer'}`}>
                  <input type="checkbox" className="mt-1 h-4 w-4 accent-fuchsia-600" checked={(c.funds || []).includes(f)} disabled={off && !(c.funds || []).includes(f)} onChange={() => toggleFund(f)} />
                  <span><b className="block text-sm text-a-ink">{fundLabel(t, f)}</b>{off && <span className="text-xs text-a-faint">{t('Turn on “Separate zakat fund” in Settings → Modules.')}</span>}</span>
                </label>
              );
            })}
          </div>
        </Card>
        <Card title={t('More')}>
          <div className="space-y-4">
            {volOn && <Toggle checked={c.volunteers !== false} onChange={volunteers => set({ volunteers })}>{t('Volunteers can sign up for this campaign')}</Toggle>}
            <Field label={t('Status')} className="sm:max-w-xs">
              <select className={input} value={c.status} onChange={e => set({ status: e.target.value as CampaignStatus })}>{CAMPAIGN_STATUSES.map(s => <option key={s} value={s}>{campaignStatusLabel(t, s)}</option>)}</select>
            </Field>
            <p className="text-xs text-a-faint">{t('Running and completed campaigns show on the website; drafts and archived ones do not.')}</p>
          </div>
        </Card>
        <div className="flex flex-wrap gap-2 pb-6">
          <button className={btnPrimary} disabled={busy} onClick={() => save()}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button>
          <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
        </div>
      </div>
    </>
  );
};

type Filter = 'all' | CampaignStatus;

/** Community → Campaigns: the list with verified money per fund, and the editor. */
export const CampaignsPage = ({ doc, flash, go }: PageProps) => {
  const t = useT();
  const { data, load } = useOverview(flash);
  const [edit, setEdit] = useState<{ c: Partial<Campaign>; locked: boolean } | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState('');
  const list = useMemo(() => (data?.campaigns || []).filter(c => filter === 'all' || c.status === filter), [data, filter]);
  if (!data) return <Spinner />;
  const open = async (s?: CampaignSummary) => {
    if (!s) return setEdit({ c: blank(data.currency || 'BDT'), locked: false });
    setBusy(s.id);
    try { const r = await adminApi<{ campaign: Campaign; hasDonations: boolean }>('com_campaign', undefined, `&id=${s.id}`); setEdit({ c: r.campaign, locked: r.hasDonations }); }
    catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const remove = async (s: CampaignSummary) => {
    if (!confirm(t('Delete this campaign? This cannot be undone.'))) return;
    try { await adminApi('com_campaign_delete', { id: s.id }); flash('ok', t('Deleted.')); load(); } catch (e: any) { flash('err', e.message); }
  };
  if (edit) return <Editor initial={edit.c} locked={edit.locked} doc={doc} flash={flash} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />;
  const count = (s: CampaignStatus) => data.campaigns.filter(c => c.status === s).length;
  const donationsOn = featureOn(doc.settings, 'community.donations');
  return (
    <>
      <PageHead title={t('Campaigns')} sub={t('Iftar, qurbani, winter clothes, relief: the story, goal and dates of each. Money shown is verified only, fund by fund.')} action={<>
        <a className={btnGhost} href="/campaigns" target="_blank" rel="noreferrer"><ExternalLink size={14} />{t('Campaigns page')}</a>
        {donationsOn && <a className={btnGhost} href="/donate" target="_blank" rel="noreferrer"><HandHeart size={14} />{t('Donate page')}</a>}
        <button className={btnPrimary} onClick={() => open()}><Plus size={14} />{t('New campaign')}</button>
      </>} />
      <div className="mb-4"><Chips<Filter> value={filter} onChange={setFilter} items={[{ id: 'all', label: t('All'), n: data.campaigns.length }, ...CAMPAIGN_STATUSES.map(s => ({ id: s, label: campaignStatusLabel(t, s), n: count(s) }))]} /></div>
      {!list.length ? <Empty>{data.campaigns.length ? t('Nothing here.') : t('No campaigns yet. Start with “New campaign”.')}</Empty> : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {list.map(c => {
            const amounts = data.totals[c.id]?.[c.currency] || {};
            const view = c.status === 'running' || c.status === 'completed' ? campaignPath(c.slug) : `/api/blog?action=campaign&slug=${c.slug}&preview=1`;
            return (
              <li key={c.id} className="flex flex-col overflow-hidden rounded-2xl border border-a-line bg-a-surface shadow-[var(--a-shadow)]">
                <div className="flex gap-3 p-4">
                  {c.cover ? <img src={c.cover} alt="" className="h-16 w-24 shrink-0 rounded-lg object-cover" /> : <span className="grid h-16 w-24 shrink-0 place-items-center rounded-lg bg-a-soft text-fuchsia-500"><HandHeart size={22} /></span>}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><h3 className="truncate font-display text-base font-bold text-a-ink">{tx(c.title, t.lang) || c.slug}</h3><Pill tone={campaignTone(c.status)}>{campaignStatusLabel(t, c.status)}</Pill></div>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-a-faint"><CalendarDays size={12} />{c.startsOn ? fmtDay(c.startsOn) : '—'} → {c.endsOn ? fmtDay(c.endsOn) : '—'}</p>
                  </div>
                </div>
                <div className="space-y-2 px-4 pb-3 text-sm">
                  <FundBar goal={c.goal} amounts={amounts} />
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-[12rem] flex-1"><FundLines amounts={amounts} currency={c.currency} empty={<span className="text-a-faint">{t('No verified money yet.')}</span>} /></div>
                    <span className="text-xs text-a-muted">{c.goal ? t('Goal {amount}', { amount: money(c.goal, c.currency) }) : t('No fixed goal')}</span>
                  </div>
                  <p className="text-xs text-a-faint">{t('Funds')}: {c.funds.map(f => fundLabel(t, f)).join(' · ')}</p>
                </div>
                <div className="mt-auto flex flex-wrap gap-1 border-t border-a-line px-3 py-2">
                  <button className={btnGhost} disabled={busy === c.id} onClick={() => open(c)}>{busy === c.id ? <Loader2 size={14} className="animate-spin" /> : <Pencil size={14} />}{t('Edit')}</button>
                  <a className={btnGhost} href={view} target="_blank" rel="noreferrer"><Eye size={14} />{t('View page')}</a>
                  {donationsOn && go && <button className={btnGhost} onClick={() => go('donations')}><HandHeart size={14} />{t('Donations')}</button>}
                  <button className="ms-auto grid h-10 w-10 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => remove(c)}><Trash2 size={15} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
};
