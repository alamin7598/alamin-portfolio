import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Eye, Headphones, Layers, Loader2, Pencil, Plus, Save, Search, Trash2, Video } from 'lucide-react';
import { adminApi } from '../api';
import { BiField, Card, Empty, Field, PageHead, Pill, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { e3, lecturePath, mediaOf, sortInSeries, sortNewest, type Lecture, type LectureSummary, type Series } from '../../../shared/knowledge';
import { ImageField, TagsInput, ViewLink, fmtDate, filled, useTx, type KPageProps } from './shared';

type Data = { series: Series[]; lectures: LectureSummary[] };

const blankLecture = (seriesId = ''): Partial<Lecture> & { mediaUrl: string } => ({
  published: false, seriesId, part: 0, title: e3(), summary: e3(), date: new Date().toISOString().slice(0, 10), place: e3(), mediaUrl: '', minutes: 0, topics: [], notes: e3(), slug: '',
});
const blankSeries = (): Partial<Series> => ({ published: false, order: 0, title: e3(), summary: e3(), description: e3(), cover: '', slug: '' });

const MediaNote = ({ url }: { url: string }) => {
  const t = useT();
  const m = mediaOf(url);
  if (!url) return <p className="mt-1.5 text-xs text-a-faint">{t('Paste a YouTube or Vimeo link, or an https link to an audio file (MP3).')}</p>;
  if (!m) return <p className="mt-1.5 text-xs font-semibold text-rose-600">{t('This link cannot be played. Use a YouTube or Vimeo link, or an https link to an audio file.')}</p>;
  return <p className="mt-1.5 text-xs font-semibold text-emerald-600">{m.kind === 'youtube' ? t('YouTube video (shown with the privacy-friendly player)') : m.kind === 'vimeo' ? t('Vimeo video (shown with “do not track”)') : t('Audio file')}</p>;
};

const LectureEditor = ({ initial, series, onClose, onSaved, flash }: { initial: Partial<Lecture> & { mediaUrl?: string }; series: Series[]; onClose: () => void; onSaved: (l: Lecture) => void; flash: KPageProps['flash'] }) => {
  const t = useT();
  const tx = useTx();
  const [l, setL] = useState({ ...initial, mediaUrl: initial.mediaUrl ?? initial.media?.url ?? '' });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof l>) => setL(x => ({ ...x, ...patch }));
  const save = async (publish?: boolean) => {
    setBusy(true);
    try {
      const r = await adminApi<{ lecture: Lecture }>('kn_lecture_save', { lecture: { ...l, media: { url: l.mediaUrl }, ...(publish ? { published: true } : {}) } });
      flash('ok', t('Saved.'));
      onSaved(r.lecture);
      setL({ ...r.lecture, mediaUrl: r.lecture.media.url });
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHead title={l.id ? t('Edit lecture') : t('New lecture')} action={<>
        <button className={btnGhost} onClick={onClose}><ArrowLeft size={14} className="rtl:rotate-180" />{t('Back')}</button>
        <button className={btnGhost} disabled={busy} onClick={() => save()}><Save size={14} />{t('Save')}</button>
        {!l.published && <button className={btnPrimary} disabled={busy} onClick={() => save(true)}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Publish')}</button>}
      </>} />
      <div className="space-y-6">
        <Card title={t('The lecture')}>
          <div className="space-y-4">
            <BiField label={t('Title')} value={filled(l.title)} onChange={v => set({ title: filled(v) })} />
            <BiField label={t('Short summary')} rows={2} value={filled(l.summary)} onChange={v => set({ summary: filled(v) })} />
            <Field label={t('Video or audio link')}>
              <input className={input} dir="ltr" placeholder="https://www.youtube.com/watch?v=…" value={l.mediaUrl} onChange={e => set({ mediaUrl: e.target.value.trim() })} />
              <MediaNote url={l.mediaUrl} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t('Date')}><input type="date" className={input} value={l.date || ''} onChange={e => set({ date: e.target.value })} /></Field>
              <Field label={t('Length (minutes)')}><input type="number" min={0} max={1440} className={input} value={l.minutes || ''} onChange={e => set({ minutes: Number(e.target.value) || 0 })} /></Field>
              <Field label={t('Topics')} hint={t('Separate with commas')}><TagsInput label={t('Topics')} value={l.topics || []} onChange={topics => set({ topics })} /></Field>
            </div>
            <BiField label={t('Place')} value={filled(l.place)} onChange={v => set({ place: filled(v) })} />
            <BiField label={t('Notes (Markdown)')} rows={6} value={filled(l.notes)} onChange={v => set({ notes: filled(v) })} />
          </div>
        </Card>
        <Card title={t('Series and website')}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('Series')}><select className={input} value={l.seriesId || ''} onChange={e => set({ seriesId: e.target.value })}><option value="">{t('No series (a single lecture)')}</option>{series.map(s => <option key={s.id} value={s.id}>{tx(s.title)}</option>)}</select></Field>
            <Field label={t('Part number')} hint={t('0 = in date order')}><input type="number" min={0} max={999} className={input} value={l.part || 0} disabled={!l.seriesId} onChange={e => set({ part: Number(e.target.value) || 0 })} /></Field>
            <Field label={t('Address (slug)')} hint={t('/lectures/{slug} — empty = made from the title.', { slug: l.slug || '…' })}><input className={input} dir="ltr" value={l.slug || ''} onChange={e => set({ slug: e.target.value })} /></Field>
          </div>
          <div className="mt-4"><Toggle checked={!!l.published} onChange={published => set({ published })}>{l.published ? t('Published on the website') : t('Hidden (draft)')}</Toggle></div>
        </Card>
        <div className="flex flex-wrap gap-2 pb-6"><button className={btnPrimary} disabled={busy} onClick={() => save()}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button><button className={btnGhost} onClick={onClose}>{t('Cancel')}</button></div>
      </div>
    </>
  );
};

const SeriesEditor = ({ initial, onClose, onSaved, flash }: { initial: Partial<Series>; onClose: () => void; onSaved: (s: Series) => void; flash: KPageProps['flash'] }) => {
  const t = useT();
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Series>) => setS(x => ({ ...x, ...patch }));
  const save = async () => {
    setBusy(true);
    try { const r = await adminApi<{ series: Series }>('kn_series_save', { series: s }); flash('ok', t('Saved.')); onSaved(r.series); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHead title={s.id ? t('Edit series') : t('New series')} action={<button className={btnGhost} onClick={onClose}><ArrowLeft size={14} className="rtl:rotate-180" />{t('Back')}</button>} />
      <div className="space-y-6">
        <Card title={t('The series')}>
          <div className="space-y-4">
            <BiField label={t('Title')} value={filled(s.title)} onChange={v => set({ title: filled(v) })} />
            <BiField label={t('Short summary')} rows={2} value={filled(s.summary)} onChange={v => set({ summary: filled(v) })} />
            <BiField label={t('Description (Markdown)')} rows={5} value={filled(s.description)} onChange={v => set({ description: filled(v) })} />
            <Field label={t('Cover image')}><ImageField wide value={s.cover || ''} onChange={cover => set({ cover })} flash={flash} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Address (slug)')} hint={t('/lectures/{slug} — empty = made from the title.', { slug: s.slug || '…' })}><input className={input} dir="ltr" value={s.slug || ''} onChange={e => set({ slug: e.target.value })} /></Field>
              <Field label={t('Order')} hint={t('Smaller numbers come first.')}><input type="number" className={input} value={s.order ?? 0} onChange={e => set({ order: Number(e.target.value) || 0 })} /></Field>
            </div>
            <Toggle checked={!!s.published} onChange={published => set({ published })}>{s.published ? t('Published on the website') : t('Hidden (draft)')}</Toggle>
          </div>
        </Card>
        <div className="flex flex-wrap gap-2 pb-6"><button className={btnPrimary} disabled={busy} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button><button className={btnGhost} onClick={onClose}>{t('Cancel')}</button></div>
      </div>
    </>
  );
};

/** Knowledge → Lectures & talks (PageId 'lectures'): series and their lectures, single lectures, video or audio. */
export const LecturesPage = ({ flash }: KPageProps) => {
  const t = useT();
  const tx = useTx();
  const [data, setData] = useState<Data | null>(null);
  const [lec, setLec] = useState<(Partial<Lecture> & { mediaUrl?: string }) | null>(null);
  const [ser, setSer] = useState<Partial<Series> | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [q, setQ] = useState('');
  const load = useCallback(() => adminApi<Data>('kn_lectures').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { void load(); }, [load]);
  const series = useMemo(() => [...(data?.series || [])].sort((a, b) => a.order - b.order || b.createdAt.localeCompare(a.createdAt)), [data]);
  const shown = useMemo(() => {
    const all = (data?.lectures || []).filter(l => !q || [l.title.en, l.title.bn, l.title.ar, ...l.topics].join(' ').toLowerCase().includes(q.toLowerCase()));
    if (filter === 'all') return sortNewest(all);
    if (filter === 'single') return sortNewest(all.filter(l => !l.seriesId));
    return sortInSeries(all.filter(l => l.seriesId === filter));
  }, [data, filter, q]);
  const sName = (id: string) => tx(series.find(s => s.id === id)?.title);
  const openLecture = async (id: string) => { try { setLec((await adminApi<{ lecture: Lecture }>('kn_lecture', undefined, `&id=${id}`)).lecture); } catch (e: any) { flash('err', e.message); } };
  const del = async (action: string, id: string, name: string) => {
    if (!confirm(t('Delete “{name}”? This cannot be undone.', { name }))) return;
    try { await adminApi(action, { id }); flash('ok', t('Deleted.')); if (filter === id) setFilter('all'); void load(); } catch (e: any) { flash('err', e.message); }
  };

  if (lec) return <LectureEditor initial={lec} series={series} flash={flash} onClose={() => setLec(null)} onSaved={() => void load()} />;
  if (ser) return <SeriesEditor initial={ser} flash={flash} onClose={() => setSer(null)} onSaved={s => { setSer(s); void load(); }} />;
  return (
    <>
      <PageHead title={t('Lectures & talks')} sub={t('Video and audio lectures, in series or on their own. Published ones are on /lectures.')} action={<>
        <a className={btnGhost} href="/lectures" target="_blank" rel="noreferrer"><Eye size={14} />{t('View page')}</a>
        <button className={btnGhost} onClick={() => setSer(blankSeries())}><Layers size={14} />{t('New series')}</button>
        <button className={btnPrimary} onClick={() => setLec(blankLecture(filter !== 'all' && filter !== 'single' ? filter : ''))}><Plus size={14} />{t('New lecture')}</button>
      </>} />
      {!data ? <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card> : (
        <div className="space-y-6">
          <Card title={t('Series')}>
            {!series.length ? <p className="text-sm text-a-muted">{t('No series yet. A series groups lectures in order (e.g. a tafsir course).')}</p> : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {series.map(s => (
                  <div key={s.id} className={`rounded-xl border p-3 ${filter === s.id ? 'border-fuchsia-500 bg-fuchsia-500/[0.04]' : 'border-a-line'}`}>
                    <button className="block w-full text-start" onClick={() => setFilter(s.id)}>
                      <span className="block truncate font-semibold text-a-ink">{tx(s.title)}</span>
                      <span className="text-xs text-a-muted">{t('{n} lectures', { n: data.lectures.filter(l => l.seriesId === s.id).length })}</span>
                    </button>
                    <div className="mt-2 flex items-center gap-1">
                      <Pill tone={s.published ? 'green' : 'slate'}>{s.published ? t('Published') : t('Draft')}</Pill>
                      <span className="flex-1" />
                      {s.published && <ViewLink href={lecturePath(s.slug)} />}
                      <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Edit')} onClick={() => setSer(s)}><Pencil size={15} /></button>
                      <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => del('kn_series_delete', s.id, tx(s.title))}><Trash2 size={15} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {series.length > 0 && <p className="mt-3 text-xs text-a-faint">{t('Deleting a series keeps its lectures as single lectures.')}</p>}
          </Card>
          <Card title={t('Lectures')}>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <select className={`${input} !w-auto`} aria-label={t('Show')} value={filter} onChange={e => setFilter(e.target.value)}>
                <option value="all">{t('All lectures')}</option><option value="single">{t('Single lectures')}</option>
                {series.map(s => <option key={s.id} value={s.id}>{tx(s.title)}</option>)}
              </select>
              <div className="relative min-w-0 flex-1 sm:max-w-xs"><Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !ps-9`} placeholder={t('Search')} aria-label={t('Search')} value={q} onChange={e => setQ(e.target.value)} /></div>
            </div>
            {!shown.length ? <Empty>{t('No lectures here yet.')}</Empty> : (
              <ul className="divide-y divide-a-line" data-testid="kn-lectures">
                {shown.map(l => (
                  <li key={l.id} className="flex items-center gap-3 py-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-a-soft text-a-muted">{l.media.kind === 'audio' ? <Headphones size={16} /> : <Video size={16} />}</span>
                    <button className="min-w-0 flex-1 text-start" onClick={() => openLecture(l.id)}>
                      <span className="block truncate font-semibold text-a-ink">{l.seriesId && l.part ? `${l.part}. ` : ''}{tx(l.title)}</span>
                      <span className="block truncate text-xs text-a-muted">{[l.date ? fmtDate(l.date) : '', l.seriesId ? sName(l.seriesId) : '', l.minutes ? t('{n} min', { n: l.minutes }) : ''].filter(Boolean).join(' · ')}</span>
                    </button>
                    <Pill tone={l.published ? 'green' : 'slate'}>{l.published ? t('Published') : t('Draft')}</Pill>
                    <ViewLink href={l.published ? lecturePath(l.slug) : `${lecturePath(l.slug)}?preview=1`} />
                    <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Edit')} onClick={() => openLecture(l.id)}><Pencil size={15} /></button>
                    <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => del('kn_lecture_delete', l.id, tx(l.title))}><Trash2 size={15} /></button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
};
