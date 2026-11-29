import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Bold, Copy, Eye, Heading2, Heading3, ImagePlus, Italic, KeyRound, Link2, List, ListOrdered, Loader2, Pencil, Plus, Quote, Search, Send, Star, Trash2, Youtube,
} from 'lucide-react';
import { adminApi } from './api';
import { Card, Empty, Field, PageHead, Pill, Toggle, btnGhost, btnPrimary, input } from './ui';
import { uploadPhoto } from './mediaAdmin';
import { useT, dateLocale } from './i18n';
import { confirmLeave, takeIntent, useLeaveGuard } from './leaveGuard';
import { renderMarkdown } from '../components/Blog';
import type { BlogPost, PostSummary } from '../../shared/blog';
import { AREAS, AREA_LABEL, areaOf, type Area } from '../../shared/areas';

type Flash = (k: 'ok' | 'err', t: string) => void;
type Draft = Omit<BlogPost, 'id' | 'createdAt' | 'updatedAt' | 'source'> & { id?: string };

const blank = (): Draft => ({
  slug: '', status: 'draft', publishAt: new Date().toISOString(), title: { en: '', bn: '' }, excerpt: { en: '', bn: '' }, body: { en: '', bn: '' },
  cover: '', category: '', tags: [], featured: false, author: 'Al Amin',
});

const stateOf = (p: Pick<PostSummary, 'status' | 'publishAt'>) =>
  p.status === 'draft' ? 'draft' : Date.parse(p.publishAt) > Date.now() ? 'scheduled' : 'live';
const StatePill = ({ p }: { p: Pick<PostSummary, 'status' | 'publishAt'> }) => {
  const t = useT();
  const s = stateOf(p);
  return s === 'live' ? <Pill tone="green">{t('published')}</Pill> : s === 'scheduled' ? <Pill tone="amber">{t('scheduled')}</Pill> : <Pill>{t('draft')}</Pill>;
};
const fmt = (iso: string) => new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
/** ISO <-> value for <input type="datetime-local"> in the browser's own timezone. */
const toLocal = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : new Date().toISOString());

/* ---------- markdown editor with toolbar + preview ---------- */
export const MarkdownEditor = ({ value, onChange, flash, lang }: { value: string; onChange: (v: string) => void; flash: Flash; lang: 'en' | 'bn' | 'ar' }) => {
  const t = useT();
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const apply = (before: string, after = '', placeholder = '') => {
    const el = ref.current; if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const sel = value.slice(a, b) || placeholder;
    const next = value.slice(0, a) + before + sel + after + value.slice(b);
    onChange(next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + before.length, a + before.length + sel.length); });
  };
  const line = (prefix: string) => {
    const el = ref.current; if (!el) return;
    const a = value.lastIndexOf('\n', el.selectionStart - 1) + 1;
    onChange(value.slice(0, a) + prefix + value.slice(a));
    requestAnimationFrame(() => el.focus());
  };
  const tools: { icon: React.ReactNode; title: string; run: () => void }[] = [
    { icon: <Heading2 size={15} />, title: t('Heading'), run: () => line('## ') },
    { icon: <Heading3 size={15} />, title: t('Sub-heading'), run: () => line('### ') },
    { icon: <Bold size={15} />, title: t('Bold'), run: () => apply('**', '**', t('bold text')) },
    { icon: <Italic size={15} />, title: t('Italic'), run: () => apply('*', '*', t('italic text')) },
    { icon: <Link2 size={15} />, title: t('Link'), run: () => apply('[', '](https://)', t('link text')) },
    { icon: <List size={15} />, title: t('Bullet list'), run: () => line('- ') },
    { icon: <ListOrdered size={15} />, title: t('Numbered list'), run: () => line('1. ') },
    { icon: <Quote size={15} />, title: t('Quote'), run: () => line('> ') },
    { icon: <Youtube size={15} />, title: t('YouTube video (paste the link on its own line)'), run: () => apply('\n\nhttps://www.youtube.com/watch?v=', '\n\n', '') },
    { icon: busy ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />, title: t('Upload image'), run: () => fileRef.current?.click() },
  ];
  const onImage = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { const url = await uploadPhoto(f); apply(`\n\n![${f.name.replace(/\.[^.]+$/, '')}](${url})\n\n`); }
    catch (e: any) { flash('err', e.message || t('Upload failed')); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };
  return (
    <div className="overflow-hidden rounded-xl border border-a-input-line">
      <div className="flex flex-wrap items-center gap-1 border-b border-a-input-line bg-a-surface px-2 py-1.5">
        {tools.map(tool => <button key={tool.title} type="button" title={tool.title} aria-label={tool.title} disabled={preview} onClick={tool.run} className="rounded p-1.5 text-a-ink-2 hover:bg-a-hover hover:text-a-ink disabled:opacity-30">{tool.icon}</button>)}
        <button type="button" onClick={() => setPreview(p => !p)} className={`ml-auto inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-bold ${preview ? 'bg-fuchsia-500/20 text-fuchsia-200' : 'text-a-ink-2 hover:bg-a-hover'}`}><Eye size={14} />{preview ? t('Back to writing') : t('Preview')}</button>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => onImage(e.target.files?.[0])} />
      </div>
      {preview
        ? <div className="max-h-[36rem] min-h-[22rem] overflow-y-auto bg-a-surface p-6"><div className="prose-blog dark" dangerouslySetInnerHTML={{ __html: renderMarkdown(value) || `<p>${t('Nothing to preview yet.')}</p>` }} /></div>
        : <textarea ref={ref} value={value} onChange={e => onChange(e.target.value)} dir="auto" lang={lang}
            placeholder={t('Write with Markdown:\n## Heading\n**bold**, *italic*, [link](https://…)\n- list item\n> quote\nPaste a YouTube link on its own line to embed it.')}
            className="block min-h-[22rem] w-full resize-y bg-a-input p-4 font-mono text-sm leading-relaxed text-a-ink placeholder-a-faint outline-none" />}
      <div className="border-t border-a-input-line bg-a-surface px-3 py-1.5 text-[0.72rem] text-a-faint">{t('{n} words · about {m} min read', { n: value.trim() ? value.trim().split(/\s+/).length : 0, m: Math.max(1, Math.round((value.trim().split(/\s+/).length || 0) / 200)) })}</div>
    </div>
  );
};

/* ---------- post editor ---------- */
const Editor = ({ initial, categories, onDone, flash }: { initial: Draft; categories: string[]; onDone: (changed: boolean) => void; flash: Flash }) => {
  const t = useT();
  const [d, setD] = useState<Draft>(initial);
  // Articles are usually written in Bangla first, so the editor opens on Bangla unless only another language has text
  const [lang, setLang] = useState<'en' | 'bn' | 'ar'>(initial.body.bn || initial.title.bn || !(initial.body.en || initial.body.ar) ? 'bn' : initial.body.en ? 'en' : 'ar');
  const [saving, setSaving] = useState('');
  const [coverBusy, setCoverBusy] = useState(false);
  const coverRef = useRef<HTMLInputElement>(null);
  const [touched, setTouched] = useState(false);
  useLeaveGuard(touched);
  const set = (patch: Partial<Draft>) => { setTouched(true); setD(x => ({ ...x, ...patch })); };
  const setBi = (k: 'title' | 'excerpt' | 'body', v: string) => { setTouched(true); setD(x => ({ ...x, [k]: { ...x[k], [lang]: v } })); };

  const save = async (mode: 'draft' | 'publish' | 'keep') => {
    setSaving(mode);
    const status = mode === 'keep' ? d.status : mode === 'publish' ? 'published' : 'draft';
    try {
      const r = await adminApi<{ post: BlogPost }>('blog_save', { post: { ...d, status } });
      setD({ ...r.post });
      setTouched(false);
      flash('ok', status === 'draft' ? t('Draft saved.') : stateOf(r.post) === 'scheduled' ? t('Scheduled for {date}.', { date: fmt(r.post.publishAt) }) : t('Published — it is live on the website.'));
      if (mode !== 'keep') onDone(true);
    } catch (e: any) { flash('err', e.message); } finally { setSaving(''); }
  };
  const del = async () => {
    if (!d.id || !confirm(t('Delete this post permanently?'))) return;
    try { await adminApi('blog_delete', { id: d.id }); flash('ok', t('Post deleted.')); onDone(true); } catch (e: any) { flash('err', e.message); }
  };
  const onCover = async (f?: File) => {
    if (!f) return;
    setCoverBusy(true);
    try { set({ cover: await uploadPhoto(f) }); } catch (e: any) { flash('err', e.message); } finally { setCoverBusy(false); if (coverRef.current) coverRef.current.value = ''; }
  };

  return (
    <>
      <PageHead title={d.id ? t('Edit post') : t('New post')} sub={t('Write in English, Bangla or both — visitors see their language and fall back to the other.')}
        action={<button className={btnGhost} onClick={() => { if (confirmLeave(touched)) onDone(false); }}><ArrowLeft size={14} />{t('All posts')}</button>} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <div className="inline-flex rounded-lg border border-a-input-line p-0.5">
            {(['bn', 'en', 'ar'] as const).map(l => <button key={l} type="button" onClick={() => setLang(l)} className={`rounded-md px-4 py-1.5 text-xs font-bold ${lang === l ? 'bg-fuchsia-600 text-white' : 'text-a-ink-2'}`}>{l === 'en' ? 'English' : l === 'bn' ? 'বাংলা' : 'العربية'}{(d.body[l] || d.title[l]) ? ' •' : ''}</button>)}
          </div>
          <Field label={t('Title')}><input className={`${input} !text-lg font-bold`} dir="auto" value={d.title[lang] || ''} onChange={e => setBi('title', e.target.value)} placeholder={t('A clear, inviting headline')} /></Field>
          <Field label={t('Summary')} hint={t('Shown on cards and when shared. Left empty, the first lines of the article are used.')}><textarea className={input} rows={2} dir="auto" value={d.excerpt[lang] || ''} onChange={e => setBi('excerpt', e.target.value)} /></Field>
          <Field label={t('Article')}><MarkdownEditor value={d.body[lang] || ''} onChange={v => setBi('body', v)} flash={flash} lang={lang} /></Field>
        </div>

        <div className="space-y-5">
          <Card title={t('Publish settings')}>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm text-a-ink-2">{t('Status')} {d.id ? <StatePill p={d} /> : <Pill>{t('new')}</Pill>}</div>
              <Field label={t('Publish date & time')} hint={t('Pick a future time to schedule the post.')}><input type="datetime-local" className={input} value={toLocal(d.publishAt)} onChange={e => set({ publishAt: fromLocal(e.target.value) })} /></Field>
              <div className="flex flex-wrap gap-2">
                <button className={btnPrimary} disabled={!!saving} onClick={() => save('publish')}>{saving === 'publish' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}{Date.parse(d.publishAt) > Date.now() ? t('Schedule') : d.status === 'published' ? t('Update') : t('Publish')}</button>
                <button className={btnGhost} disabled={!!saving} onClick={() => save('draft')}>{saving === 'draft' ? <Loader2 size={14} className="animate-spin" /> : null}{d.status === 'published' ? t('Unpublish') : t('Save draft')}</button>
              </div>
              {d.id && d.status === 'published' && <a className="block text-xs font-bold text-fuchsia-300 hover:underline" href={`/blog/${d.slug}`} target="_blank" rel="noreferrer">{t('View on website ↗')}</a>}
            </div>
          </Card>
          <Card title={t('Cover image')}>
            {d.cover && <img src={d.cover} alt="" className="mb-3 aspect-video w-full rounded-lg border border-a-line object-cover" />}
            <input ref={coverRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => onCover(e.target.files?.[0])} />
            <div className="flex flex-wrap gap-2">
              <button className={btnGhost} onClick={() => coverRef.current?.click()} disabled={coverBusy}>{coverBusy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{d.cover ? t('Replace') : t('Upload')}</button>
              {d.cover && <button className={`${btnGhost} !text-red-300`} onClick={() => set({ cover: '' })}>{t('Remove')}</button>}
            </div>
          </Card>
          <Card title={t('Details')}>
            <div className="space-y-4">
              <Field label={t('Business')} hint={t('Where the post also shows: the Tutoring or Services part of the website, and the blog’s filter.')}>
                <select className={input} value={areaOf(d)} onChange={e => set({ area: e.target.value as Area })} data-testid="blog-area">
                  {AREAS.map(a => <option key={a} value={a}>{AREA_LABEL[a][t.lang]}</option>)}
                </select>
              </Field>
              <Field label={t('Category')}>
                <input className={input} list="blog-cats" value={d.category} onChange={e => set({ category: e.target.value })} placeholder={t('e.g. Quran learning')} />
                <datalist id="blog-cats">{categories.map(c => <option key={c} value={c} />)}</datalist>
              </Field>
              <Field label={t('Tags')} hint={t('Separate with commas.')}><input className={input} value={d.tags.join(', ')} onChange={e => set({ tags: e.target.value.split(',').map(tag => tag.trim()).filter(Boolean) })} /></Field>
              <Field label={t('Web address')} hint={t('Made from the title when empty.')}><input className={input} value={d.slug} onChange={e => set({ slug: e.target.value })} placeholder="my-article" /></Field>
              <Field label={t('Author')}><input className={input} value={d.author} onChange={e => set({ author: e.target.value })} /></Field>
              <Toggle checked={d.featured} onChange={featured => set({ featured })}>{t('Feature on the home page')}</Toggle>
            </div>
          </Card>
          {d.id && <button className={`${btnGhost} w-full justify-center !text-red-300`} onClick={del}><Trash2 size={14} />{t('Delete post')}</button>}
        </div>
      </div>
    </>
  );
};

/* ---------- automation: API key for AI / Make / Zapier / n8n ---------- */
const Automation = ({ info, flash, reload }: { info: { active: boolean; createdAt: string }; flash: Flash; reload: () => void }) => {
  const t = useT();
  const [key, setKey] = useState('');
  const endpoint = `${window.location.origin}/api/blog?action=publish`;
  const make = async (revoke = false) => {
    if (info.active && !confirm(revoke ? t('Revoke the key? Automations using it will stop.') : t('Create a new key? The old key stops working.'))) return;
    try { const r = await adminApi<{ key: string }>('blog_key', { revoke }); setKey(r.key); reload(); flash('ok', revoke ? t('Key revoked.') : t('New key created — copy it now.')); } catch (e: any) { flash('err', e.message); }
  };
  const example = `curl -X POST "${endpoint}" \\
  -H "Authorization: Bearer ${key || 'YOUR_KEY'}" \\
  -H "Content-Type: application/json" \\
  -d '{"title":{"bn":"আমার লেখা","en":"My article","ar":"مقالتي"},"body":{"bn":"## সালাম","en":"## Hello","ar":"## السلام عليكم"},"category":"AI","tags":["ai"],"status":"draft"}'`;
  return (
    <Card title={<span className="flex items-center gap-2"><KeyRound size={16} />{t('Automatic posting')} {info.active ? <Pill tone="green">{t('key active')}</Pill> : <Pill>{t('off')}</Pill>}</span>}
      hint={t('Let an AI agent, ChatGPT action, Make, Zapier or n8n post articles for you. Posts sent without status “published” arrive as drafts so you can review them first.')}>
      <div className="flex flex-wrap gap-2">
        <button className={btnPrimary} onClick={() => make()}><KeyRound size={14} />{info.active ? t('Create new key') : t('Create key')}</button>
        {info.active && <button className={`${btnGhost} !text-red-300`} onClick={() => make(true)}>{t('Revoke')}</button>}
      </div>
      {key && (
        <div className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-100">
          {t('Copy this key now — it is not shown again:')}
          <button className="mt-1.5 flex w-full items-center gap-2 break-all rounded bg-black/30 px-2 py-1.5 text-left font-mono text-[0.72rem]" onClick={() => navigator.clipboard.writeText(key).then(() => flash('ok', t('Copied')))}><Copy size={13} className="shrink-0" />{key}</button>
        </div>
      )}
      <pre className="mt-3 overflow-x-auto rounded-lg bg-black/40 p-3 text-[0.72rem] leading-relaxed text-a-ink-2">{example}</pre>
      <p className="mt-2 text-xs text-a-faint">{t('Fields: title, body (Markdown), excerpt — each as {obj} (Bangla first; write all three for every language to read it natively); cover (https image link), category, tags, featured, publishAt (ISO time), status (“draft” or “published”).', { obj: '{bn, en, ar}' })}</p>
    </Card>
  );
};

/* ---------- page ---------- */
export const BlogAdminPage = ({ flash }: { flash: Flash }) => {
  const t = useT();
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [keyInfo, setKeyInfo] = useState({ active: false, createdAt: '' });
  const [editing, setEditing] = useState<Draft | null>(() => (takeIntent('new-post') ? blank() : null));
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'all' | 'live' | 'scheduled' | 'draft'>('all');
  const [area, setArea] = useState<Area | ''>('');
  const load = useCallback(() => adminApi<{ posts: PostSummary[]; apiKey: { active: boolean; createdAt: string } }>('blog_list')
    .then(r => { setPosts(r.posts); setKeyInfo(r.apiKey); }).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  const categories = useMemo(() => [...new Set((posts || []).map(p => p.category).filter(Boolean))], [posts]);

  const open = async (id: string) => {
    try { const r = await adminApi<{ post: BlogPost }>('blog_get', undefined, `&id=${id}`); setEditing(r.post); } catch (e: any) { flash('err', e.message); }
  };
  if (editing) return <Editor initial={editing} categories={categories} flash={flash} onDone={changed => { setEditing(null); if (changed) load(); }} />;
  if (!posts) return <Loader2 className="animate-spin text-fuchsia-400" />;

  const count = (s: string) => posts.filter(p => s === 'all' || stateOf(p) === s).length;
  const list = posts.filter(p => (tab === 'all' || stateOf(p) === tab) && (!area || areaOf(p) === area) && (!q || `${p.title.en} ${p.title.bn} ${p.category} ${p.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <PageHead title={t('Blog')} sub={t('Write, schedule and publish articles. Saving here updates the website straight away.')}
        action={<button className={btnPrimary} onClick={() => setEditing(blank())}><Plus size={14} />{t('New post')}</button>} />
      <div className="space-y-6">
        <Card>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-1">
              {(['all', 'live', 'scheduled', 'draft'] as const).map(s => (
                <button key={s} onClick={() => setTab(s)} className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize ${tab === s ? 'bg-fuchsia-500/20 text-fuchsia-200' : 'text-a-muted hover:text-a-ink'}`}>{s === 'all' ? t('All') : s === 'live' ? t('Published') : s === 'scheduled' ? t('Scheduled') : t('Draft')} ({count(s)})</button>
              ))}
            </div>
            <select className={`${input} sm:ms-auto sm:w-44`} value={area} onChange={e => setArea(e.target.value as Area | '')} aria-label={t('Business')}>
              <option value="">{t('Every business')}</option>
              {AREAS.map(a => <option key={a} value={a}>{AREA_LABEL[a][t.lang]}</option>)}
            </select>
            <label className="relative sm:w-64"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !pl-9`} placeholder={t('Search posts')} value={q} onChange={e => setQ(e.target.value)} /></label>
          </div>
          {!list.length ? <Empty>{posts.length ? t('No posts match.') : t('No posts yet — press “New post” to write your first article.')}</Empty> : (
            <ul className="divide-y divide-a-line">
              {list.map(p => (
                <li key={p.id} className="flex items-center gap-4 py-3">
                  <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-a-soft">{p.cover && <img src={p.cover} alt="" className="h-full w-full object-cover" />}</div>
                  <button className="min-w-0 flex-1 text-left" onClick={() => open(p.id)}>
                    <div className="flex items-center gap-2 truncate text-sm font-semibold text-a-ink">{p.featured && <Star size={13} className="shrink-0 fill-amber-300 text-amber-300" />}{p.title.en || p.title.bn}</div>
                    <div className="mt-0.5 text-xs text-a-faint">{fmt(p.publishAt)} · {AREA_LABEL[areaOf(p)][t.lang]}{p.category ? ` · ${p.category}` : ''} · {t('{n} min', { n: p.readMin })}{p.source === 'api' ? ` · ${t('via automation')}` : ''}</div>
                  </button>
                  <StatePill p={p} />
                  <button className="rounded p-1.5 text-a-muted hover:bg-a-hover hover:text-a-ink" aria-label={t('Edit')} onClick={() => open(p.id)}><Pencil size={14} /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Automation info={keyInfo} flash={flash} reload={load} />
      </div>
    </>
  );
};
