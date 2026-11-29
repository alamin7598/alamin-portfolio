import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Contact, Download, ExternalLink, ImagePlus, Loader2, Mail, MessageCircle, Plus, Search, StickyNote, Trash2, UserCheck, UserPlus } from 'lucide-react';
import { adminApi } from './api';
import { uploadPhoto } from './mediaAdmin';
import { BiField, BiLines, Card, Empty, Field, PageHead, Pill, Stat, Toggle, btnGhost, btnPrimary, input } from './ui';
import { useT, dateLocale, type T } from './i18n';
import type { LeadMagnet } from '../data/content';
import type { SiteDocT } from './pages';
import { featureOn } from '../../shared/features';
import { LEAD_SOURCES, LEAD_STATUSES, type LeadRow, type LeadSource, type LeadStatus } from '../../shared/services';
import { Drawer, adminGo, chipCls, countCls } from './services/shared';
import { openBilling } from './billing/BillingPage';

type Lead = LeadRow & { status: LeadStatus; source: LeadSource };
type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: (k: 'ok' | 'err', t: string) => void; go?: (page: string) => void };

const fmt = (iso: string) => new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
const csvCell = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export const leadStatusLabel = (s: LeadStatus, t: T) => ({ new: t('New'), contacted: t('Contacted'), qualified: t('Qualified'), client: t('Client'), lost: t('Lost') }[s]);
export const leadSourceLabel = (s: LeadSource, t: T) => ({ guide: t('Free guide'), landing: t('Landing page'), contact: t('Contact form'), booking: t('Service booking') }[s]);
const STATUS_TEXT: Record<LeadStatus, string> = { new: 'text-fuchsia-600', contacted: 'text-amber-700', qualified: 'text-sky-700', client: 'text-emerald-600', lost: 'text-rose-600' };

/** "Make client": the client's details, filled in from the lead, checked before saving. */
const MakeClient = ({ lead, onClose, onDone, flash }: { lead: Lead; onClose: () => void; onDone: (l: Lead) => void; flash: P['flash'] }) => {
  const t = useT();
  const [f, setF] = useState({ name: lead.name, company: '', email: lead.email, phone: lead.whatsapp, address: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const r = await adminApi<{ lead: Lead; existing: boolean }>('svc_lead_client', { id: lead.id, client: f });
      flash('ok', r.existing ? t('Linked to the client who has this email.') : t('Client created.'));
      onDone(r.lead);
    } catch (e: any) { flash('err', e.message); }
    setBusy(false);
  };
  return (
    <Drawer title={t('Make client')} onClose={onClose} footer={<>
      <button type="button" className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
      <button type="button" className={btnPrimary} disabled={busy || f.name.trim().length < 2} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : <UserCheck size={14} />}{t('Create client')}</button>
    </>}>
      <p className="text-sm text-a-muted">{t('The client is used for quotations, invoices, jobs and AMC plans. An existing client with the same email is linked instead of making a copy.')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')}><input className={input} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('Company (optional)')}><input className={input} value={f.company} onChange={e => setF({ ...f, company: e.target.value })} /></Field>
        <Field label={t('Email')}><input className={input} type="email" dir="ltr" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t('Phone / WhatsApp')}><input className={input} dir="ltr" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label={t('Address (optional)')} className="sm:col-span-2"><input className={input} value={f.address} onChange={e => setF({ ...f, address: e.target.value })} /></Field>
        <Field label={t('Notes (optional)')} className="sm:col-span-2"><textarea rows={2} className={input} value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} placeholder={t('Empty: where the lead came from')} /></Field>
      </div>
    </Drawer>
  );
};

/** A lead added by hand: a contact form message, a call, a service booking. */
const NewLead = ({ onClose, onDone, flash }: { onClose: () => void; onDone: (l: Lead) => void; flash: P['flash'] }) => {
  const t = useT();
  const [f, setF] = useState({ name: '', email: '', whatsapp: '', source: 'contact' as LeadSource, notes: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { const r = await adminApi<{ lead: Lead }>('svc_lead_save', { lead: f }); flash('ok', t('Lead added.')); onDone(r.lead); } catch (e: any) { flash('err', e.message); }
    setBusy(false);
  };
  return (
    <Drawer title={t('Add lead')} onClose={onClose} footer={<>
      <button type="button" className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
      <button type="button" className={btnPrimary} disabled={busy} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}{t('Add lead')}</button>
    </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')} className="sm:col-span-2"><input className={input} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('Email')}><input className={input} type="email" dir="ltr" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t('Phone / WhatsApp')}><input className={input} dir="ltr" value={f.whatsapp} onChange={e => setF({ ...f, whatsapp: e.target.value })} /></Field>
        <Field label={t('Source')}><select className={input} value={f.source} onChange={e => setF({ ...f, source: e.target.value as LeadSource })}>{LEAD_SOURCES.map(s => <option key={s} value={s}>{leadSourceLabel(s, t)}</option>)}</select></Field>
        <Field label={t('Notes (optional)')} className="sm:col-span-2"><textarea rows={3} className={input} value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} placeholder={t('What they asked for, budget, when to follow up …')} /></Field>
      </div>
    </Drawer>
  );
};

/** Notes of one lead, saved with their own button. */
const LeadNotes = ({ lead, onSave }: { lead: Lead; onSave: (notes: string) => Promise<void> }) => {
  const t = useT();
  const [v, setV] = useState(lead.notes || '');
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-2 rounded-xl border border-a-line bg-a-soft p-3">
      <label className="mb-1 block text-xs font-semibold text-a-muted" htmlFor={`ln-${lead.id}`}>{t('Notes (only you see them)')}</label>
      <textarea id={`ln-${lead.id}`} rows={2} className={input} value={v} onChange={e => setV(e.target.value)} />
      {lead.guide && <p className="mt-1.5 text-xs text-a-faint">{lead.guide}</p>}
      <button type="button" className={`${btnGhost} mt-2`} disabled={busy || v === (lead.notes || '')} onClick={async () => { setBusy(true); await onSave(v); setBusy(false); }}>{busy && <Loader2 size={14} className="animate-spin" />}{t('Save note')}</button>
    </div>
  );
};

/**
 * Services → Leads: everyone interested (free guide, landing pages, the contact form, service bookings) on their way to
 * becoming a client: status, notes, source and "Make client". The free guide's own settings are below the list.
 */
export const LeadsPage = ({ doc, update, flash, go }: P) => {
  const t = useT();
  const g = doc.content.leadMagnet;
  const set = (patch: Partial<LeadMagnet>) => update({ content: { ...doc.content, leadMagnet: { ...g, ...patch } } });
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | LeadStatus>('all');
  const [source, setSource] = useState<'' | LeadSource>('');
  const [open, setOpen] = useState<string | null>(null);
  const [making, setMaking] = useState<Lead | null>(null);
  const [adding, setAdding] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const guideOn = featureOn(doc.settings, 'marketing.free-guide');

  const load = useCallback(() => adminApi<{ leads: Lead[] }>('svc_leads').then(r => setLeads(r.leads)).catch(e => { setLeads([]); flash('err', e.message); }), [flash]);
  useEffect(() => { load(); }, [load]);
  const replace = (l: Lead) => setLeads(list => (list || []).some(x => x.id === l.id) ? (list || []).map(x => (x.id === l.id ? l : x)) : [l, ...(list || [])]);

  const count = useMemo(() => Object.fromEntries(LEAD_STATUSES.map(s => [s, (leads || []).filter(l => l.status === s).length])) as Record<LeadStatus, number>, [leads]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (leads || []).filter(l => (status === 'all' || l.status === status) && (!source || l.source === source)
      && (!needle || `${l.name} ${l.email} ${l.whatsapp} ${l.notes || ''} ${l.guide}`.toLowerCase().includes(needle)));
  }, [leads, q, status, source]);

  const patch = async (l: Lead, p: Partial<Pick<Lead, 'status' | 'notes' | 'source'>>, ok?: string) => {
    try { const r = await adminApi<{ lead: Lead }>('svc_lead_save', { lead: { id: l.id, ...p } }); replace(r.lead); if (ok) flash('ok', ok); } catch (e: any) { flash('err', e.message); }
  };
  const del = async (l: Lead) => {
    if (!confirm(t('Delete {name} ({email}) from the list?', { name: l.name, email: l.email || l.whatsapp }))) return;
    try { await adminApi('lead_delete', { id: l.id }); flash('ok', t('Deleted.')); load(); } catch (e: any) { flash('err', e.message); }
  };
  const openClients = () => { openBilling('clients'); if (go) go('clients'); else adminGo('clients'); };

  const exportCsv = () => {
    const rows = [['Name', 'Email', 'WhatsApp', 'Status', 'Source', 'Notes', 'Guide', 'Language', 'Date', 'Requests'], ...(leads || []).map(l => [l.name, l.email, l.whatsapp, l.status, l.source, l.notes || '', l.guide, l.lang, l.createdAt, String(l.count || 1)])];
    const blob = new Blob(['﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `leads-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click(); URL.revokeObjectURL(a.href);
  };
  const pickCover = async (f?: File) => {
    if (!f) return;
    setUploading(true);
    try { set({ cover: await uploadPhoto(f) }); } catch (e: any) { flash('err', e.message); } finally { setUploading(false); }
  };
  const ready = !!g.fileUrl.trim();
  const total = leads?.length || 0;
  const won = count.client || 0;

  return (
    <>
      <PageHead title={t('Leads')} sub={t('Everyone who showed interest: from the free guide, landing pages, the contact form and service bookings. Follow up, then make them clients.')}
        action={<>
          <button type="button" className={btnGhost} disabled={!leads?.length} onClick={exportCsv}><Download size={14} />{t('Export CSV')}</button>
          <button type="button" className={btnPrimary} onClick={() => setAdding(true)} data-testid="lead-add"><UserPlus size={14} />{t('Add lead')}</button>
        </>} />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat icon={<UserPlus size={17} />} accent="fuchsia" label={t('New')} value={count.new || 0} sub={t('not contacted yet')} onClick={() => setStatus('new')} alert={(count.new || 0) > 0} />
        <Stat icon={<MessageCircle size={17} />} accent="amber" label={t('In follow-up')} value={(count.contacted || 0) + (count.qualified || 0)} sub={t('contacted or qualified')} onClick={() => setStatus('contacted')} />
        <Stat icon={<UserCheck size={17} />} accent="green" label={t('Became clients')} value={won} sub={total ? t('{p}% of all leads', { p: Math.round((won / total) * 100) }) : t('none yet')} onClick={() => setStatus('client')} />
        <Stat icon={<Contact size={17} />} accent="purple" label={t('All leads')} value={total} sub={t('{n} lost', { n: count.lost || 0 })} onClick={() => setStatus('all')} />
      </div>

      <Card>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t('Status')}>
            {(['all', ...LEAD_STATUSES] as const).map(s => (
              <button key={s} type="button" role="tab" aria-selected={status === s} className={chipCls(status === s)} onClick={() => setStatus(s)}>
                {s === 'all' ? t('All') : leadStatusLabel(s, t)}<span className={countCls(status === s)}>{s === 'all' ? total : count[s] || 0}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select className={`${input} !w-auto`} aria-label={t('Source')} value={source} onChange={e => setSource(e.target.value as LeadSource | '')}>
              <option value="">{t('Every source')}</option>
              {LEAD_SOURCES.map(s => <option key={s} value={s}>{leadSourceLabel(s, t)}</option>)}
            </select>
            <div className="relative min-w-[200px] flex-1"><Search size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} ps-9`} placeholder={t('Search name, email or number')} aria-label={t('Search name, email or number')} value={q} onChange={e => setQ(e.target.value)} /></div>
          </div>
        </div>

        {!leads ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-400" /></div>
          : !leads.length ? <Empty>{t('No leads yet. They appear here when someone downloads the free guide or sends a landing page form, or when you add one.')}</Empty>
          : !shown.length ? <Empty>{t('Nothing matches.')}</Empty>
          : (
            <ul className="divide-y divide-a-line" data-testid="lead-list">
              {shown.map(l => (
                <li key={l.id} className="py-3">
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-a-ink">{l.name}</span>
                        {l.count > 1 && <span className="text-xs text-a-faint">×{l.count}</span>}
                        <Pill tone="slate">{leadSourceLabel(l.source, t)}</Pill>
                        {l.clientId && <Pill tone="green"><UserCheck size={11} />{t('Client')}</Pill>}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                        {l.email && <a href={`mailto:${l.email}`} className="inline-flex items-center gap-1.5 text-a-ink-2 hover:text-fuchsia-600"><Mail size={13} /><bdi>{l.email}</bdi></a>}
                        {l.whatsapp && <a href={`https://wa.me/${l.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-emerald-600 hover:underline"><MessageCircle size={13} /><bdi dir="ltr">{l.whatsapp}</bdi></a>}
                        <span className="text-a-faint">{fmt(l.createdAt)}</span>
                      </div>
                      {l.notes && open !== l.id && <p className="mt-1 line-clamp-2 text-sm text-a-muted">{l.notes}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select className={`${input} !w-auto !py-1.5 text-sm font-semibold ${STATUS_TEXT[l.status]}`} aria-label={t('Status of {name}', { name: l.name })} value={l.status} onChange={e => patch(l, { status: e.target.value as LeadStatus }, t('Status saved.'))}>
                        {LEAD_STATUSES.map(s => <option key={s} value={s}>{leadStatusLabel(s, t)}</option>)}
                      </select>
                      {l.clientId
                        ? <button type="button" className={btnGhost} onClick={openClients}><Contact size={14} />{t('Open client')}</button>
                        : <button type="button" className={btnPrimary} onClick={() => setMaking(l)} data-testid="make-client"><UserCheck size={14} />{t('Make client')}</button>}
                      <button type="button" className="rounded p-2 text-a-muted hover:bg-a-hover" aria-expanded={open === l.id} aria-label={t('Notes')} onClick={() => setOpen(open === l.id ? null : l.id)}><StickyNote size={15} /></button>
                      <button type="button" aria-label={t('Delete')} onClick={() => del(l)} className="rounded p-2 text-a-faint hover:bg-a-hover hover:text-red-500"><Trash2 size={15} /></button>
                    </div>
                  </div>
                  {open === l.id && <LeadNotes lead={l} onSave={n => patch(l, { notes: n }, t('Notes saved.'))} />}
                </li>
              ))}
            </ul>
          )}
      </Card>

      {guideOn && (
        <Card className="mt-6" title={<button type="button" className="flex items-center gap-2" aria-expanded={guideOpen} onClick={() => setGuideOpen(!guideOpen)}><ChevronDown size={16} className={guideOpen ? '' : '-rotate-90 rtl:rotate-90'} />{t('Free guide')}</button>}
          hint={t('Offer a free PDF on the home page. Visitors give their name, email and WhatsApp, then the download opens.')}>
          {guideOpen && (
            <div className="space-y-4">
              <p className="text-xs text-a-faint">{t('Changes here are saved automatically, like the other website pages.')}</p>
              <Toggle checked={g.enabled} onChange={enabled => set({ enabled })}>{t('Show the free guide on the home page')}</Toggle>
              {g.enabled && !ready && <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700">{t('Add the PDF link below — the section stays hidden from visitors until it has a file.')}</p>}
              <Field label={t('PDF link')} hint={t('Upload the PDF to Google Drive (Anyone with the link → Viewer) or any file host, and paste the share link. It is only shown after someone fills in the form.')}>
                <div className="flex gap-2">
                  <input className={input} value={g.fileUrl} onChange={e => set({ fileUrl: e.target.value.trim() })} placeholder="https://drive.google.com/…" />
                  {ready && <a href={g.fileUrl} target="_blank" rel="noopener" className={btnGhost} title={t('Open')}><ExternalLink size={14} /></a>}
                </div>
              </Field>
              <BiField label={t('Title')} value={g.title} onChange={title => set({ title })} />
              <BiField label={t('Short description')} rows={2} value={g.desc} onChange={desc => set({ desc })} />
              <BiLines label={t("What's inside (optional)")} value={g.points} onChange={points => set({ points })} />
              <BiField label={t('Button text')} value={g.button} onChange={button => set({ button })} />
              <Field label={t('Cover image (optional)')}>
                <div className="flex flex-wrap items-center gap-3">
                  {g.cover && <img src={g.cover} alt="" className="h-20 w-16 rounded object-cover" />}
                  <label className={`${btnGhost} cursor-pointer`}>{uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{t('Upload')}
                    <input type="file" accept="image/*" className="hidden" onChange={e => pickCover(e.target.files?.[0])} /></label>
                  {g.cover && <button type="button" className={btnGhost} onClick={() => set({ cover: '' })}>{t('Remove')}</button>}
                </div>
              </Field>
            </div>
          )}
        </Card>
      )}

      {making && <MakeClient lead={making} flash={flash} onClose={() => setMaking(null)} onDone={l => { replace(l); setMaking(null); }} />}
      {adding && <NewLead flash={flash} onClose={() => setAdding(false)} onDone={l => { replace(l); setAdding(false); }} />}
    </>
  );
};
