import React, { useRef, useState } from 'react';
import { BiField, BiLines, useDialog } from './ui';
import { translate, useT } from './i18n';
import { uiLang } from './api';
import { ImageIcon, Save, Upload, X } from 'lucide-react';
import { categories as defaultCategories, type CategoryId, type Project, type ProjectCategory, type Testimonial } from '../data/siteData';
import { REVIEW_SERVICES, SERVICE_LABEL } from '../../shared/reviews';

/* Dashboard form & button styles: 44px fields, labels above, pill buttons (one look everywhere). */
export const input = 'w-full min-h-11 rounded-lg border border-a-input-line bg-a-input px-3.5 py-2 text-[0.95rem] text-a-ink shadow-[0_1px_2px_rgb(27_11_58/0.04)] placeholder-a-faint transition focus:border-fuchsia-500 focus:outline-none focus:ring-3 focus:ring-fuchsia-500/20 disabled:opacity-60';
export const label = 'mb-1.5 block text-sm font-semibold text-a-ink-2';
export const btn = 'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50';
export const btnPrimary = `${btn} bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-[0_10px_30px_-12px_rgb(192_38_211/0.55)] hover:brightness-110`;
export const btnGhost = `${btn} border border-a-input-line bg-a-input text-a-ink-2 hover:border-fuchsia-400 hover:text-fuchsia-600`;

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';

export const blankProject = (): Project => ({
  id: 'new-project-' + Date.now().toString(36),
  visible: true,
  featured: false,
  category: 'saas-ai',
  title: { en: '', bn: '' },
  tagline: { en: '', bn: '' },
  desc: { en: '', bn: '' },
  highlights: { en: [], bn: [] },
  tech: [],
  live: '',
  github: '',
  image: '',
  accent: ['#7c3aed', '#ec4899'],
});

export const fileToDataUrl = (file: File, maxW = 1200): Promise<string> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxW / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(translate(uiLang(), 'This file could not be read as a picture. Use a JPG, PNG or WebP image.'))); };
    img.src = url;
  });

/* ---------- project editor ---------- */
export const ProjectEditor = ({ initial, categories = defaultCategories, onSave, onCancel }: { initial: Project; categories?: ProjectCategory[]; onSave: (p: Project) => void; onCancel: () => void }) => {
  const t = useT();
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialog(true, onCancel, dialogRef);
  const [p, setP] = useState<Project>(initial);
  const [techText, setTechText] = useState(initial.tech.join(', '));
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP(prev => ({ ...prev, [k]: v }));
  const emptyBi = { en: '', bn: '' };
  const story = { problem: p.story?.problem ?? emptyBi, solution: p.story?.solution ?? emptyBi, result: p.story?.result ?? emptyBi };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!p.title.en.trim()) { setErr(t('English title is required.')); return; }
    if (p.live && p.live !== '#' && !/^https?:\/\//i.test(p.live)) { setErr(t('Live link must start with http:// or https://')); return; }
    if (p.github && p.github !== '#' && !/^https?:\/\//i.test(p.github)) { setErr(t('Source link must start with http:// or https://')); return; }
    const tri = (b: { en: string; bn: string; ar?: string }) => ({ en: b.en.trim(), bn: b.bn.trim() || b.en.trim(), ...(b.ar?.trim() ? { ar: b.ar.trim() } : {}) });
    const clean = (a: string[] = []) => a.map(x => x.trim()).filter(Boolean);
    const h = p.highlights;
    onSave({
      ...p,
      id: p.id.startsWith('new-project-') ? slug(p.title.en) : p.id,
      title: tri(p.title),
      tagline: tri(p.tagline),
      desc: tri(p.desc),
      tech: techText.split(',').map(x => x.trim()).filter(Boolean),
      highlights: { en: clean(h.en), bn: clean(h.bn).length ? clean(h.bn) : clean(h.en), ...(clean(h.ar).length ? { ar: clean(h.ar) } : {}) },
      story: [story.problem, story.solution, story.result].some(b => b.en.trim() || b.bn.trim())
        ? { problem: tri({ ...story.problem, en: story.problem.en || story.problem.bn }), solution: tri({ ...story.solution, en: story.solution.en || story.solution.bn }), result: tri({ ...story.result, en: story.result.en || story.result.bn }) } : undefined,
    });
  };

  const upload = async (f?: File) => {
    if (!f) return;
    try { set('image', await fileToDataUrl(f)); setErr(''); } catch { setErr(t('Could not read that image.')); }
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={initial.title.en ? t('Edit project') : t('New project')} className="fixed inset-0 z-[300] flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8">
      <form onSubmit={submit} className="w-full max-w-3xl rounded-2xl border border-fuchsia-900/40 bg-a-surface p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display text-xl font-bold text-a-ink">{initial.title.en ? t('Edit project') : t('New project')}</h2>
          <button type="button" onClick={onCancel} aria-label={t('Close')} className="-m-2 flex h-10 w-10 items-center justify-center rounded-full text-a-muted hover:bg-a-hover hover:text-a-ink"><X size={20} /></button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 space-y-4">
            <BiField label={t('Title * (English required)')} value={p.title} onChange={title => set('title', title)} />
            <BiField label={t('Tagline')} value={p.tagline} onChange={tagline => set('tagline', tagline)} />
            <BiField label={t('Description')} rows={4} value={p.desc} onChange={desc => set('desc', desc)} />
            <BiLines label={t('Highlights')} value={p.highlights} onChange={highlights => set('highlights', highlights)} />
            <div className="space-y-4 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.03] p-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-emerald-300">{t('Case story (optional)')}</div>
                <p className="mt-1 text-xs text-a-muted">{t('Write only what really happened. Filled parts appear in the project window with a “Case story” badge; leave all three empty to hide it.')}</p>
              </div>
              <BiField label={t('1 · The problem (what the client needed)')} rows={2} value={story.problem} onChange={problem => set('story', { ...story, problem })} />
              <BiField label={t('2 · What I did (the solution)')} rows={2} value={story.solution} onChange={solution => set('story', { ...story, solution })} />
              <BiField label={t('3 · The result (real numbers or feedback)')} rows={2} value={story.result} onChange={result => set('story', { ...story, result })} />
            </div>
          </div>
          <div>
            <label className={label}>{t('Category')}</label>
            <select className={input} value={p.category} onChange={e => set('category', e.target.value as CategoryId)}>
              {!categories.some(c => c.id === p.category) && <option value={p.category}>{p.category || t('— choose —')}</option>}
              {categories.map(c => <option key={c.id} value={c.id}>{c.label[t.lang] || c.label.en}</option>)}
            </select>
          </div>
          <div><label className={label}>{t('Tech stack — comma separated')}</label><input className={input} value={techText} onChange={e => setTechText(e.target.value)} placeholder="React, Tailwind CSS, Vercel" /></div>
          <div><label className={label}>{t('Live demo link')}</label><input className={input} value={p.live} onChange={e => set('live', e.target.value)} placeholder="https://…" /></div>
          <div><label className={label}>{t('Source code link (optional)')}</label><input className={input} value={p.github} onChange={e => set('github', e.target.value)} placeholder="https://github.com/…" /></div>
          <div className="sm:col-span-2">
            <label className={label}>{t('Cover image (optional — leave empty for the generated 3D mockup)')}</label>
            <div className="flex flex-wrap items-center gap-2">
              <input className={`${input} flex-1 min-w-[200px]`} value={p.image.startsWith('data:') ? t('(uploaded image)') : p.image} readOnly={p.image.startsWith('data:')} onChange={e => set('image', e.target.value)} placeholder={t('https://… or upload')} />
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => upload(e.target.files?.[0])} />
              <button type="button" className={btnGhost} onClick={() => fileRef.current?.click()}><Upload size={14} /> {t('Upload')}</button>
              <button type="button" className={btnGhost} disabled={!p.live} onClick={() => set('image', `https://s0.wp.com/mshots/v1/${encodeURIComponent(p.live)}?w=1200&h=750`)} title={t('Uses a public screenshot service')}><ImageIcon size={14} /> {t('Live screenshot')}</button>
              {p.image && <button type="button" className={btnGhost} onClick={() => set('image', '')}><X size={14} /> {t('Clear')}</button>}
            </div>
            {p.image && <img src={p.image} alt={t('cover preview')} className="mt-3 h-32 rounded-lg border border-a-input-line object-cover object-top" onError={e => ((e.target as HTMLImageElement).style.display = 'none')} />}
          </div>
          <div><label className={label}>{t('Accent colour 1')}</label><input type="color" value={p.accent[0]} onChange={e => set('accent', [e.target.value, p.accent[1]])} className="h-10 w-full rounded-lg bg-transparent" /></div>
          <div><label className={label}>{t('Accent colour 2')}</label><input type="color" value={p.accent[1]} onChange={e => set('accent', [p.accent[0], e.target.value])} className="h-10 w-full rounded-lg bg-transparent" /></div>
          <label className="flex items-center gap-2 text-sm text-a-ink-2"><input type="checkbox" checked={p.visible} onChange={e => set('visible', e.target.checked)} /> {t('Visible on the site')}</label>
          <label className="flex items-center gap-2 text-sm text-a-ink-2"><input type="checkbox" checked={p.featured} onChange={e => set('featured', e.target.checked)} /> {t('Mark as featured')}</label>
        </div>

        {err && <p role="alert" className="mt-4 text-xs text-red-400">{err}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} className={btnGhost}>{t('Cancel')}</button>
          <button type="submit" className={btnPrimary}><Save size={14} /> {t('Save project')}</button>
        </div>
      </form>
    </div>
  );
};

/* ---------- review editor ---------- */
export const blankReview = (): Testimonial => ({ id: 'r' + Date.now().toString(36), visible: true, rating: 5, name: { en: '', bn: '' }, role: { en: '', bn: '' }, quote: { en: '', bn: '' } });

export const ReviewEditor = ({ initial, onSave, onCancel }: { initial: Testimonial; onSave: (t: Testimonial) => void; onCancel: () => void }) => {
  const t = useT();
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialog(true, onCancel, dialogRef);
  const [rv, setRv] = useState<Testimonial>(initial);
  const [err, setErr] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rv.name.en.trim() || !rv.quote.en.trim()) { setErr(t('English name and review text are required.')); return; }
    const tri = (b: { en: string; bn: string; ar?: string }) => ({ en: b.en.trim(), bn: b.bn.trim() || b.en.trim(), ...(b.ar?.trim() ? { ar: b.ar.trim() } : {}) });
    onSave({ ...rv, name: tri(rv.name), role: tri(rv.role), quote: tri(rv.quote) });
  };
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={initial.name.en ? t('Edit review') : t('New review')} className="fixed inset-0 z-[300] flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8">
      <form onSubmit={submit} className="w-full max-w-2xl rounded-2xl border border-fuchsia-900/40 bg-a-surface p-6 sm:p-8 shadow-2xl">
        <div className="mb-6 flex items-center justify-between"><h2 className="font-display text-xl font-bold text-a-ink">{initial.name.en ? t('Edit review') : t('New review')}</h2><button type="button" onClick={onCancel} aria-label={t('Close')} className="-m-2 flex h-10 w-10 items-center justify-center rounded-full text-a-muted hover:bg-a-hover hover:text-a-ink"><X size={20} /></button></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2 space-y-4">
            <BiField label={t('Name * (English required)')} value={rv.name} onChange={name => setRv({ ...rv, name })} />
            <BiField label={t('Role (Client, Student, Parent…)')} value={rv.role} onChange={role => setRv({ ...rv, role })} />
            <BiField label={t('Review * (English required)')} rows={3} value={rv.quote} onChange={quote => setRv({ ...rv, quote })} />
          </div>
          <div><label className={label}>{t('Rating')}</label><select className={input} value={rv.rating} onChange={e => setRv({ ...rv, rating: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} ★</option>)}</select></div>
          <div><label className={label}>{t('Service')}</label><select className={input} value={rv.service || ''} onChange={e => setRv({ ...rv, service: e.target.value || undefined })}><option value="">—</option>{REVIEW_SERVICES.map(sv => <option key={sv} value={sv}>{SERVICE_LABEL[sv][t.lang] || SERVICE_LABEL[sv].en}</option>)}</select></div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-a-ink-2"><input type="checkbox" checked={rv.visible} onChange={e => setRv({ ...rv, visible: e.target.checked })} /> {t('Visible on the site')}</label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-a-ink-2"><input type="checkbox" checked={!!rv.sample} onChange={e => setRv({ ...rv, sample: e.target.checked || undefined })} /> {t('Sample (shows a "Sample" tag)')}</label>
          {rv.photo && <div className="flex items-center gap-3 sm:col-span-2"><img src={rv.photo} alt="" className="h-12 w-12 rounded-full object-cover" /><button type="button" className="text-xs text-red-300 hover:underline" onClick={() => setRv({ ...rv, photo: undefined })}>{t('Remove photo')}</button></div>}
        </div>
        {err && <p role="alert" className="mt-4 text-xs text-red-400">{err}</p>}
        <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={onCancel} className={btnGhost}>{t('Cancel')}</button><button type="submit" className={btnPrimary}><Save size={14} /> {t('Save review')}</button></div>
      </form>
    </div>
  );
};

