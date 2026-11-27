import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, ImagePlus, Loader2, Mail, MessageCircle, Search, Trash2 } from 'lucide-react';
import { adminApi } from './api';
import { uploadPhoto } from './mediaAdmin';
import { BiField, BiLines, Card, Empty, Field, PageHead, Toggle, btnGhost, input } from './ui';
import { useT, dateLocale } from './i18n';
import type { LeadMagnet } from '../data/content';
import type { SiteDocT } from './pages';

type Lead = { id: string; name: string; email: string; whatsapp: string; guide: string; lang: string; createdAt: string; count: number };
type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: (k: 'ok' | 'err', t: string) => void };

const fmt = (iso: string) => new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
const csvCell = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;

/** Free guide settings (saved with the site) and the list of people who downloaded it. */
export const LeadsPage = ({ doc, update, flash }: P) => {
  const t = useT();
  const g = doc.content.leadMagnet;
  const set = (patch: Partial<LeadMagnet>) => update({ content: { ...doc.content, leadMagnet: { ...g, ...patch } } });
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [q, setQ] = useState('');
  const [uploading, setUploading] = useState(false);

  const load = useCallback(() => adminApi<{ leads: Lead[] }>('leads').then(r => setLeads(r.leads)).catch(e => { setLeads([]); flash('err', e.message); }), [flash]);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (leads || []).filter(l => !needle || `${l.name} ${l.email} ${l.whatsapp}`.toLowerCase().includes(needle));
  }, [leads, q]);

  const del = async (l: Lead) => {
    if (!confirm(t('Delete {name} ({email}) from the list?', { name: l.name, email: l.email }))) return;
    try { await adminApi('lead_delete', { id: l.id }); flash('ok', t('Deleted.')); load(); } catch (e: any) { flash('err', e.message); }
  };

  const exportCsv = () => {
    const rows = [['Name', 'Email', 'WhatsApp', 'Guide', 'Language', 'Date', 'Requests'], ...(leads || []).map(l => [l.name, l.email, l.whatsapp, l.guide, l.lang, l.createdAt, String(l.count || 1)])];
    const blob = new Blob(['﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `guide-leads-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click(); URL.revokeObjectURL(a.href);
  };

  const pickCover = async (f?: File) => {
    if (!f) return;
    setUploading(true);
    try { set({ cover: await uploadPhoto(f) }); } catch (e: any) { flash('err', e.message); } finally { setUploading(false); }
  };

  const ready = !!g.fileUrl.trim();
  return (
    <>
      <PageHead title={t('Free guide')} sub={t('Offer a free PDF on the home page. Visitors give their name, email and WhatsApp, then the download opens.')} />
      <div className="space-y-6">
        <Card title={t('Guide settings')} hint={t('Changes here are saved automatically, like the other website pages.')}>
          <div className="space-y-4">
            <Toggle checked={g.enabled} onChange={enabled => set({ enabled })}>{t('Show the free guide on the home page')}</Toggle>
            {g.enabled && !ready && <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">{t('Add the PDF link below — the section stays hidden from visitors until it has a file.')}</p>}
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
        </Card>

        <Card title={`${t('People who downloaded')}${leads ? ` (${leads.length})` : ''}`}
          action={<button type="button" className={btnGhost} disabled={!leads?.length} onClick={exportCsv}><Download size={14} />{t('Export CSV')}</button>}>
          {!leads ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-400" /></div>
            : !leads.length ? <Empty>{t('No downloads yet. They will appear here as soon as someone requests the guide.')}</Empty>
            : (<>
              <div className="relative mb-4 max-w-sm">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-a-faint" />
                <input className={`${input} pl-9`} placeholder={t('Search name, email or number')} value={q} onChange={e => setQ(e.target.value)} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wider text-a-faint"><tr><th className="py-2 pr-3">{t('Name')}</th><th className="py-2 pr-3">{t('Contact')}</th><th className="py-2 pr-3">{t('Guide')}</th><th className="py-2 pr-3">{t('Date')}</th><th /></tr></thead>
                  <tbody className="divide-y divide-a-line">
                    {shown.map(l => (
                      <tr key={l.id}>
                        <td className="py-2.5 pr-3 font-semibold text-a-ink">{l.name}{l.count > 1 && <span className="ml-2 text-xs text-a-faint">×{l.count}</span>}</td>
                        <td className="py-2.5 pr-3">
                          <div className="flex flex-col gap-1">
                            <a href={`mailto:${l.email}`} className="inline-flex items-center gap-1.5 text-a-ink-2 hover:text-fuchsia-300"><Mail size={13} />{l.email}</a>
                            <a href={`https://wa.me/${l.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-emerald-300 hover:underline"><MessageCircle size={13} />{l.whatsapp}</a>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-a-muted">{l.guide}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap text-a-muted">{fmt(l.createdAt)}</td>
                        <td className="py-2.5 text-right"><button type="button" aria-label={t('Delete')} onClick={() => del(l)} className="rounded p-1.5 text-a-faint hover:bg-a-hover hover:text-red-300"><Trash2 size={15} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>)}
        </Card>
      </div>
    </>
  );
};
