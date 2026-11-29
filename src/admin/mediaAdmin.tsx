import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, FolderPlus, Image as ImageIcon, ImagePlus, Loader2, PlayCircle, Plus, Trash2, Type } from 'lucide-react';
import { adminApi, uiLang } from './api';
import { BiField, Card, Field, PageHead, Pill, btnGhost, input } from './ui';
import { fileToDataUrl } from './editors';
import { translate, useT } from './i18n';
import { defaultContent, type MediaCategory, type MediaItem, type PhotoItem, type SiteContent } from '../data/content';
import type { SiteDocT } from './pages';
import { AREAS, AREA_LABEL, isArea, type Area } from '../../shared/areas';

type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT> | ((d: SiteDocT) => Partial<SiteDocT>)) => void; flash: (k: 'ok' | 'err', t: string) => void };
const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const iconBtn = 'rounded p-1.5 text-a-muted hover:bg-a-hover hover:text-a-ink disabled:opacity-30';

/** Move `id` one step up/down among the items that share its category (other categories keep their slots). */
const moveIn = <T extends { id: string; category: string }>(all: T[], id: string, dir: -1 | 1): T[] => {
  const me = all.find(x => x.id === id);
  if (!me) return all;
  const idx = all.map((x, i) => (x.category === me.category ? i : -1)).filter(i => i >= 0);
  const pos = idx.findIndex(i => all[i].id === id);
  const target = idx[pos + dir];
  if (target === undefined) return all;
  const out = [...all];
  [out[idx[pos]], out[target]] = [out[target], out[idx[pos]]];
  return out;
};

const reorder = <T,>(arr: T[], i: number, dir: -1 | 1): T[] => {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return arr;
  const out = [...arr];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
};

type Kind = 'video' | 'photo';
type Item = { id: string; category: string };

/** Collapsible, reorderable categories, each holding its own reorderable items. */
function CategoryManager<T extends Item>({ kind, cats, items, setCats, setItems, blank, itemTitle, renderItem, extraAdd }: {
  kind: Kind; cats: MediaCategory[]; items: T[]; setCats: (c: MediaCategory[]) => void; setItems: (i: T[]) => void;
  blank: (cat: string) => T; itemTitle: (i: T) => string;
  renderItem: (item: T, set: (v: T) => void, cats: MediaCategory[]) => React.ReactNode;
  extraAdd?: (cat: string) => React.ReactNode;
}) {
  const [open, setOpen] = useState<string | null>(cats[0]?.id ?? null);
  const [openItem, setOpenItem] = useState<string | null>(null);
  const t = useT();
  const video = kind === 'video';

  const addCat = () => {
    const c: MediaCategory = { id: uid('c'), name: { en: 'New category', bn: 'নতুন ক্যাটাগরি' } };
    setCats([...cats, c]); setOpen(c.id);
  };
  const delCat = (c: MediaCategory) => {
    const mine = items.filter(i => i.category === c.id);
    const rest = cats.filter(x => x.id !== c.id);
    if (mine.length && !rest.length) { alert(video ? t('Add another category first — this one still has {n} video(s).', { n: mine.length }) : t('Add another category first — this one still has {n} photo(s).', { n: mine.length })); return; }
    const vars = { name: c.name.en, n: mine.length, to: rest[0]?.name.en ?? '' };
    const msg = !mine.length ? t('Delete “{name}”?', vars)
      : video ? t('Delete “{name}”? Its {n} video(s) will move to “{to}”.', vars) : t('Delete “{name}”? Its {n} photo(s) will move to “{to}”.', vars);
    if (!confirm(msg)) return;
    setItems(items.map(i => (i.category === c.id ? { ...i, category: rest[0].id } : i)));
    setCats(rest);
    if (open === c.id) setOpen(null);
  };

  return (
    <div className="space-y-3">
      {cats.map((c, ci) => {
        const mine = items.filter(i => i.category === c.id);
        const isOpen = open === c.id;
        return (
          <div key={c.id} className="rounded-xl border border-fuchsia-500/20 bg-a-surface">
            <div className="flex items-center gap-2 px-3 py-2.5">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                {isOpen ? <ChevronDown size={16} className="text-fuchsia-300" /> : <ChevronRight size={16} className="text-a-muted" />}
                <span className="truncate text-sm font-bold text-a-ink">{c.name.en || t('Untitled')}</span>
                <span className="truncate text-xs text-a-faint">{c.name.bn}</span>
                <Pill tone={mine.length ? 'fuchsia' : 'slate'}>{mine.length}</Pill>
              </button>
              <button type="button" aria-label={t('Move category up')} disabled={ci === 0} onClick={() => setCats(reorder(cats, ci, -1))} className={iconBtn}><ArrowUp size={14} /></button>
              <button type="button" aria-label={t('Move category down')} disabled={ci === cats.length - 1} onClick={() => setCats(reorder(cats, ci, 1))} className={iconBtn}><ArrowDown size={14} /></button>
              <button type="button" aria-label={t('Delete category')} onClick={() => delCat(c)} className="rounded p-1.5 text-red-400 hover:bg-red-500/10"><Trash2 size={14} /></button>
            </div>
            {isOpen && (
              <div className="space-y-3 border-t border-a-line p-4">
                <BiField label={t('Category name')} value={c.name} onChange={name => setCats(cats.map(x => (x.id === c.id ? { ...x, name } : x)))} />
                {mine.length === 0 && <p className="rounded-lg border border-dashed border-a-line p-4 text-center text-xs text-a-faint">{video ? t('No videos here yet.') : t('No photos here yet.')}</p>}
                {mine.map((it, k) => {
                  const on = openItem === it.id;
                  return (
                    <div key={it.id} className="rounded-lg border border-a-line bg-a-surface">
                      <div className="flex items-center gap-2 px-3 py-2">
                        <button type="button" onClick={() => setOpenItem(on ? null : it.id)} className="min-w-0 flex-1 truncate text-left text-sm text-a-ink-2"><span className="mr-2 text-xs text-a-faint">{k + 1}.</span>{itemTitle(it)}</button>
                        <button type="button" aria-label={t('Move up')} disabled={k === 0} onClick={() => setItems(moveIn(items, it.id, -1))} className={iconBtn}><ArrowUp size={14} /></button>
                        <button type="button" aria-label={t('Move down')} disabled={k === mine.length - 1} onClick={() => setItems(moveIn(items, it.id, 1))} className={iconBtn}><ArrowDown size={14} /></button>
                        <button type="button" aria-label={t('Delete')} onClick={() => { if (confirm(video ? t('Delete this video?') : t('Delete this photo?'))) setItems(items.filter(x => x.id !== it.id)); }} className="rounded p-1.5 text-red-400 hover:bg-red-500/10"><Trash2 size={14} /></button>
                      </div>
                      {on && <div className="space-y-4 border-t border-a-line p-4">{renderItem(it, v => setItems(items.map(x => (x.id === it.id ? v : x))), cats)}</div>}
                    </div>
                  );
                })}
                <div className="flex flex-wrap gap-2">
                  {extraAdd ? extraAdd(c.id) : (
                    <button type="button" className={btnGhost} onClick={() => { const n = blank(c.id); setItems([...items, n]); setOpenItem(n.id); }}><Plus size={14} />{video ? t('Add video') : t('Add photo')}</button>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
      <button type="button" className={btnGhost} onClick={addCat}><FolderPlus size={14} />{t('Add category')}</button>
    </div>
  );
}

/** Which business the item belongs to (shared/areas.ts → mediaFor): the Tutoring or Services part of the website shows its own. */
const AreaSelect = ({ value, onChange }: { value: unknown; onChange: (v: Area) => void }) => {
  const t = useT();
  return <Field label={t('Business')}><select className={input} value={isArea(value) ? value : 'general'} onChange={e => onChange(e.target.value as Area)}>{AREAS.map(a => <option key={a} value={a}>{AREA_LABEL[a][t.lang]}</option>)}</select></Field>;
};

const CatSelect = ({ value, cats, onChange }: { value: string; cats: MediaCategory[]; onChange: (v: string) => void }) => {
  const t = useT();
  return <Field label={t('Category')}><select className={input} value={value} onChange={e => onChange(e.target.value)}>{cats.map(c => <option key={c.id} value={c.id}>{c.name.en}</option>)}</select></Field>;
};

/** Resize in the browser, then store the image on the server; only its URL goes into the site data. */
export const uploadPhoto = async (file: File): Promise<string> => {
  let url = await fileToDataUrl(file, 1600);
  if (url.length > 1_050_000) url = await fileToDataUrl(file, 1100);
  if (url.length > 1_050_000) throw new Error(translate(uiLang(), 'Image is too large even after resizing.'));
  return (await adminApi<{ url: string }>('photo_upload', { dataUrl: url })).url;
};

type MediaTab = 'videos' | 'photos' | 'text';
const MEDIA_TAB_KEY = 'admin-media-tab';

/** Media showcase: the website's videos and photos (and the text around them), one tab each. */
export const MediaPage = ({ doc, update, flash }: P) => {
  const t = useT();
  const m = doc.content.media;
  const setM = (patch: Partial<typeof m>) => update({ content: { ...doc.content, media: { ...m, ...patch } } as SiteContent });
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState('');
  const [tab, setTab] = useState<MediaTab>(() => { try { const v = localStorage.getItem(MEDIA_TAB_KEY); return v === 'photos' || v === 'text' ? v : 'videos'; } catch { return 'videos'; } });

  const pick = (cat: string) => { setTarget(cat); fileRef.current?.click(); };
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const added: PhotoItem[] = [];
    try {
      for (const f of Array.from(files)) {
        try { added.push({ id: uid('p'), category: target, title: { en: '', bn: '' }, src: await uploadPhoto(f) }); }
        catch (e: any) { flash('err', `${f.name}: ${e.message || t('upload failed')}`); }
      }
      // Added to the photos as they are now: titles may have been edited while the files uploaded.
      if (added.length) { update(d => ({ content: { ...d.content, media: { ...d.content.media, photos: [...d.content.media.photos, ...added] } } as SiteContent })); flash('ok', t('{n} photo(s) added.', { n: added.length })); }
    } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  const counts = { videos: m.items.length, photos: m.photos.length };
  const tabs: { id: MediaTab; label: string; icon: React.ReactNode; n?: number }[] = [
    { id: 'videos', label: t('Videos'), icon: <PlayCircle size={15} />, n: counts.videos },
    { id: 'photos', label: t('Photos'), icon: <ImageIcon size={15} />, n: counts.photos },
    { id: 'text', label: t('Section text'), icon: <Type size={15} /> },
  ];
  const pickTab = (id: MediaTab) => { setTab(id); try { localStorage.setItem(MEDIA_TAB_KEY, id); } catch { /* ignore */ } };

  return (
    <>
      <PageHead title={t('Media showcase')} sub={t('Everything in the “Watch & Listen” part of the website: videos, photos and the text around them, each in its own tab. Expand a category to edit it, add items, or reorder with the arrows. Changes save automatically.')}
        action={<button className={btnGhost} onClick={() => confirm(t('Restore the original videos, categories and text? Uploaded photos will be removed from the list.')) && setM(defaultContent.media)}>{t('Restore defaults')}</button>} />
      <div role="tablist" aria-label={t('Media showcase')} className="mb-6 flex flex-wrap gap-1.5">
        {tabs.map(x => (
          <button key={x.id} type="button" role="tab" id={`media-tab-${x.id}`} aria-controls="media-panel" aria-selected={tab === x.id} onClick={() => pickTab(x.id)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${tab === x.id ? 'border-fuchsia-500 bg-fuchsia-500/15 text-a-ink' : 'border-a-line bg-a-surface text-a-muted hover:bg-a-hover hover:text-a-ink'}`}>
            {x.icon}{x.label}{x.n !== undefined && <Pill tone={tab === x.id ? 'fuchsia' : 'slate'}>{x.n}</Pill>}
          </button>
        ))}
      </div>
      <div id="media-panel" role="tabpanel" aria-labelledby={`media-tab-${tab}`} className="space-y-6">
        {tab === 'text' && <Card title={t('Section text')}><div className="space-y-4">
          <BiField label={t('Heading')} value={m.heading} onChange={heading => setM({ heading })} />
          <BiField label={t('Intro')} rows={2} value={m.text} onChange={text => setM({ text })} />
          <BiField label={t('Photo gallery heading')} value={m.photoHeading} onChange={photoHeading => setM({ photoHeading })} />
        </div><p className="mt-3 text-xs text-a-faint">{t('The “YouTube channel” button uses the link in Settings → Profile & business → YouTube.')}</p></Card>}

        {tab === 'videos' && <Card title={t('Video categories')} hint={t('Paste a YouTube link on each video; until then a demo cover is shown.')}>
          <CategoryManager<MediaItem> kind="video" cats={m.categories} items={m.items} setCats={categories => setM({ categories })} setItems={items => setM({ items })}
            blank={cat => ({ id: uid('m'), category: cat, url: '', duration: '', title: { en: '', bn: '' }, desc: { en: '', bn: '' } })}
            itemTitle={i => `${i.title.en || t('New video')}${i.url ? '' : ` ${t('(demo)')}`}`}
            renderItem={(i, set, cats) => (<>
              <BiField label={t('Title')} value={i.title} onChange={title => set({ ...i, title })} />
              <BiField label={t('Description')} rows={2} value={i.desc} onChange={desc => set({ ...i, desc })} />
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <CatSelect value={i.category} cats={cats} onChange={category => set({ ...i, category })} />
                <AreaSelect value={i.area} onChange={area => set({ ...i, area })} />
                <Field label={t('YouTube link')} hint={t('watch, youtu.be, shorts or embed link')}><input className={input} placeholder="https://www.youtube.com/watch?v=…" value={i.url} onChange={e => set({ ...i, url: e.target.value })} /></Field>
                <Field label={t('Length')} hint={t('e.g. 12:30')}><input className={input} value={i.duration} onChange={e => set({ ...i, duration: e.target.value })} /></Field>
              </div>
            </>)} />
        </Card>}

        {tab === 'photos' && <Card title={t('Photo categories')} hint={t('Upload JPG / PNG / WebP. Photos are resized automatically; you can pick several at once.')}>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={e => onFiles(e.target.files)} />
          {busy && <p className="mb-3 flex items-center gap-2 text-xs text-fuchsia-300"><Loader2 size={14} className="animate-spin" />{t('Uploading…')}</p>}
          <CategoryManager<PhotoItem> kind="photo" cats={m.photoCategories} items={m.photos} setCats={photoCategories => setM({ photoCategories })} setItems={photos => setM({ photos })}
            blank={cat => ({ id: uid('p'), category: cat, title: { en: '', bn: '' }, src: '' })}
            itemTitle={i => i.title.en || i.title.bn || t('Photo')}
            extraAdd={cat => <button type="button" disabled={busy} className={btnGhost} onClick={() => pick(cat)}><ImagePlus size={14} />{t('Upload photos')}</button>}
            renderItem={(i, set, cats) => (<>
              <div className="flex gap-4">
                {i.src && <img src={i.src} alt="" className="h-24 w-32 shrink-0 rounded-lg border border-a-line object-cover" />}
                <div className="min-w-0 flex-1"><BiField label={t('Caption (optional)')} value={i.title} onChange={title => set({ ...i, title })} /></div>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <CatSelect value={i.category} cats={cats} onChange={category => set({ ...i, category })} />
                <AreaSelect value={i.area} onChange={area => set({ ...i, area })} />
                <Field label={t('Image link')} hint={t('Set automatically on upload; you can also paste an https image link.')}><input className={input} value={i.src} onChange={e => set({ ...i, src: e.target.value })} /></Field>
              </div>
            </>)} />
        </Card>}
      </div>
    </>
  );
};
