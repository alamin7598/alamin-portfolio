import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowUp, Copy, Download, Eye, EyeOff, ImageIcon, KeyRound, Link2, LogOut, Pencil, Plus,
  RotateCcw, Save, Settings, ShieldCheck, Star, Trash2, Upload, X, FolderGit2, CheckCircle2, AlertTriangle, MessageSquareQuote, GraduationCap
} from 'lucide-react';
import { categories, defaultSiteData, mergeTeaching, type CategoryId, type Project, type SiteData, type SiteSettings, type TeachingCourse, type TeachingPlan, type TeachingSettings, type Testimonial } from '../data/siteData';

type Props = {
  data: SiteData;
  save: (d: SiteData) => boolean;
  reset: () => void;
  exit: () => void;
};

/* ---------- passcode (browser-local) ---------- */
const AUTH_KEY = 'portfolio-admin-auth-v1';
const SESSION_KEY = 'portfolio-admin-session';

const sha256 = async (s: string) => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
};
const readAuth = (): { salt: string; hash: string } | null => {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch { return null; }
};

const input = 'w-full rounded-lg border border-slate-700 bg-[#0d0436] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-fuchsia-500 focus:outline-none';
const label = 'block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5';
const btn = 'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold uppercase tracking-wider transition-colors';
const btnPrimary = `${btn} bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white hover:opacity-90`;
const btnGhost = `${btn} border border-slate-700 text-slate-300 hover:border-fuchsia-500 hover:text-fuchsia-400`;

const Login = ({ onOk, exit }: { onOk: () => void; exit: () => void }) => {
  const existing = readAuth();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const secure = typeof crypto !== 'undefined' && !!crypto.subtle;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!secure) { setErr('This browser context does not support secure hashing (use HTTPS or localhost).'); return; }
    if (existing) {
      const h = await sha256(existing.salt + pw);
      if (h === existing.hash) { sessionStorage.setItem(SESSION_KEY, '1'); onOk(); } else setErr('Wrong passcode.');
      return;
    }
    if (pw.length < 6) { setErr('Use at least 6 characters.'); return; }
    if (pw !== pw2) { setErr('Passcodes do not match.'); return; }
    const salt = crypto.getRandomValues(new Uint32Array(4)).join('-');
    localStorage.setItem(AUTH_KEY, JSON.stringify({ salt, hash: await sha256(salt + pw) }));
    sessionStorage.setItem(SESSION_KEY, '1');
    onOk();
  };

  const forget = () => {
    if (confirm('Remove the passcode stored in this browser? You can then set a new one. Saved site edits are kept.')) {
      localStorage.removeItem(AUTH_KEY);
      location.reload();
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#030014] text-slate-200">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-fuchsia-900/40 bg-[#090226] p-8 shadow-2xl">
        <div className="mx-auto mb-5 w-14 h-14 rounded-2xl bg-gradient-to-br from-fuchsia-500 to-purple-600 flex items-center justify-center"><KeyRound size={26} className="text-white" /></div>
        <h1 className="text-center font-display text-2xl font-bold text-white">{existing ? 'Admin Login' : 'Set Admin Passcode'}</h1>
        <p className="mt-2 text-center text-xs text-slate-400">{existing ? 'Enter your passcode to manage the portfolio.' : 'First time here: choose a passcode for this browser.'}</p>
        <div className="mt-6 space-y-4">
          <div><label className={label}>Passcode</label><input autoFocus type="password" className={input} value={pw} onChange={e => setPw(e.target.value)} autoComplete={existing ? 'current-password' : 'new-password'} /></div>
          {!existing && <div><label className={label}>Confirm passcode</label><input type="password" className={input} value={pw2} onChange={e => setPw2(e.target.value)} autoComplete="new-password" /></div>}
          {err && <p role="alert" className="text-xs text-red-400">{err}</p>}
          <button type="submit" className={`${btnPrimary} w-full justify-center py-3`}>{existing ? 'Sign in' : 'Create & sign in'}</button>
        </div>
        <div className="mt-5 flex items-center justify-between text-[11px] text-slate-500">
          <button type="button" onClick={exit} className="hover:text-fuchsia-400 inline-flex items-center gap-1"><ArrowLeft size={12} /> Back to site</button>
          {existing && <button type="button" onClick={forget} className="hover:text-fuchsia-400">Forgot passcode?</button>}
        </div>
        <p className="mt-5 rounded-lg bg-amber-500/10 border border-amber-500/20 p-3 text-[11px] leading-relaxed text-amber-300">
          This panel runs entirely in your browser. Changes are saved on this device only — use <b>Backup → Export</b> and commit the file to publish them for all visitors.
        </p>
      </form>
    </div>
  );
};

/* ---------- helpers ---------- */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';

const blankProject = (): Project => ({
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

const fileToDataUrl = (file: File, maxW = 1200): Promise<string> =>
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
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });

/* ---------- project editor ---------- */
const ProjectEditor = ({ initial, onSave, onCancel }: { initial: Project; onSave: (p: Project) => void; onCancel: () => void }) => {
  const [p, setP] = useState<Project>(initial);
  const [techText, setTechText] = useState(initial.tech.join(', '));
  const [hlEn, setHlEn] = useState(initial.highlights.en.join('\n'));
  const [hlBn, setHlBn] = useState(initial.highlights.bn.join('\n'));
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP(prev => ({ ...prev, [k]: v }));
  const setBi = (k: 'title' | 'tagline' | 'desc', lang: 'en' | 'bn', v: string) => setP(prev => ({ ...prev, [k]: { ...prev[k], [lang]: v } }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!p.title.en.trim()) { setErr('English title is required.'); return; }
    if (p.live && p.live !== '#' && !/^https?:\/\//i.test(p.live)) { setErr('Live link must start with http:// or https://'); return; }
    if (p.github && p.github !== '#' && !/^https?:\/\//i.test(p.github)) { setErr('Source link must start with http:// or https://'); return; }
    const lines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean);
    onSave({
      ...p,
      id: slug(p.id),
      title: { en: p.title.en.trim(), bn: p.title.bn.trim() || p.title.en.trim() },
      tagline: { en: p.tagline.en.trim(), bn: p.tagline.bn.trim() || p.tagline.en.trim() },
      desc: { en: p.desc.en.trim(), bn: p.desc.bn.trim() || p.desc.en.trim() },
      tech: techText.split(',').map(x => x.trim()).filter(Boolean),
      highlights: { en: lines(hlEn), bn: lines(hlBn).length ? lines(hlBn) : lines(hlEn) },
    });
  };

  const upload = async (f?: File) => {
    if (!f) return;
    try { set('image', await fileToDataUrl(f)); setErr(''); } catch { setErr('Could not read that image.'); }
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8">
      <form onSubmit={submit} className="w-full max-w-3xl rounded-2xl border border-fuchsia-900/40 bg-[#090226] p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display text-xl font-bold text-white">{initial.title.en ? 'Edit project' : 'New project'}</h2>
          <button type="button" onClick={onCancel} aria-label="Close" className="text-slate-400 hover:text-white"><X size={20} /></button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className={label}>Title (English) *</label><input className={input} value={p.title.en} onChange={e => setBi('title', 'en', e.target.value)} /></div>
          <div><label className={label}>Title (বাংলা)</label><input className={input} value={p.title.bn} onChange={e => setBi('title', 'bn', e.target.value)} /></div>
          <div><label className={label}>Tagline (English)</label><input className={input} value={p.tagline.en} onChange={e => setBi('tagline', 'en', e.target.value)} /></div>
          <div><label className={label}>Tagline (বাংলা)</label><input className={input} value={p.tagline.bn} onChange={e => setBi('tagline', 'bn', e.target.value)} /></div>
          <div><label className={label}>Description (English)</label><textarea rows={4} className={input} value={p.desc.en} onChange={e => setBi('desc', 'en', e.target.value)} /></div>
          <div><label className={label}>Description (বাংলা)</label><textarea rows={4} className={input} value={p.desc.bn} onChange={e => setBi('desc', 'bn', e.target.value)} /></div>
          <div><label className={label}>Highlights (English) — one per line</label><textarea rows={4} className={input} value={hlEn} onChange={e => setHlEn(e.target.value)} /></div>
          <div><label className={label}>Highlights (বাংলা) — one per line</label><textarea rows={4} className={input} value={hlBn} onChange={e => setHlBn(e.target.value)} /></div>
          <div>
            <label className={label}>Category</label>
            <select className={input} value={p.category} onChange={e => set('category', e.target.value as CategoryId)}>
              {categories.map(c => <option key={c.id} value={c.id}>{c.label.en}</option>)}
            </select>
          </div>
          <div><label className={label}>Tech stack — comma separated</label><input className={input} value={techText} onChange={e => setTechText(e.target.value)} placeholder="React, Tailwind CSS, Vercel" /></div>
          <div><label className={label}>Live demo link</label><input className={input} value={p.live} onChange={e => set('live', e.target.value)} placeholder="https://…" /></div>
          <div><label className={label}>Source code link (optional)</label><input className={input} value={p.github} onChange={e => set('github', e.target.value)} placeholder="https://github.com/…" /></div>
          <div className="sm:col-span-2">
            <label className={label}>Cover image (optional — leave empty for the generated 3D mockup)</label>
            <div className="flex flex-wrap items-center gap-2">
              <input className={`${input} flex-1 min-w-[200px]`} value={p.image.startsWith('data:') ? '(uploaded image)' : p.image} readOnly={p.image.startsWith('data:')} onChange={e => set('image', e.target.value)} placeholder="https://… or upload" />
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => upload(e.target.files?.[0])} />
              <button type="button" className={btnGhost} onClick={() => fileRef.current?.click()}><Upload size={14} /> Upload</button>
              <button type="button" className={btnGhost} disabled={!p.live} onClick={() => set('image', `https://s0.wp.com/mshots/v1/${encodeURIComponent(p.live)}?w=1200&h=750`)} title="Uses a public screenshot service"><ImageIcon size={14} /> Live screenshot</button>
              {p.image && <button type="button" className={btnGhost} onClick={() => set('image', '')}><X size={14} /> Clear</button>}
            </div>
            {p.image && <img src={p.image} alt="cover preview" className="mt-3 h-32 rounded-lg border border-slate-700 object-cover object-top" onError={e => ((e.target as HTMLImageElement).style.display = 'none')} />}
          </div>
          <div><label className={label}>Accent colour 1</label><input type="color" value={p.accent[0]} onChange={e => set('accent', [e.target.value, p.accent[1]])} className="h-10 w-full rounded-lg bg-transparent" /></div>
          <div><label className={label}>Accent colour 2</label><input type="color" value={p.accent[1]} onChange={e => set('accent', [p.accent[0], e.target.value])} className="h-10 w-full rounded-lg bg-transparent" /></div>
          <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={p.visible} onChange={e => set('visible', e.target.checked)} /> Visible on the site</label>
          <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={p.featured} onChange={e => set('featured', e.target.checked)} /> Mark as featured</label>
        </div>

        {err && <p role="alert" className="mt-4 text-xs text-red-400">{err}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} className={btnGhost}>Cancel</button>
          <button type="submit" className={btnPrimary}><Save size={14} /> Save project</button>
        </div>
      </form>
    </div>
  );
};

/* ---------- review editor ---------- */
const blankReview = (): Testimonial => ({ id: 'r' + Date.now().toString(36), visible: true, rating: 5, name: { en: '', bn: '' }, role: { en: '', bn: '' }, quote: { en: '', bn: '' } });

const ReviewEditor = ({ initial, onSave, onCancel }: { initial: Testimonial; onSave: (t: Testimonial) => void; onCancel: () => void }) => {
  const [t, setT] = useState<Testimonial>(initial);
  const [err, setErr] = useState('');
  const setBi = (k: 'name' | 'role' | 'quote', l: 'en' | 'bn', v: string) => setT(p => ({ ...p, [k]: { ...p[k], [l]: v } }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!t.name.en.trim() || !t.quote.en.trim()) { setErr('English name and review text are required.'); return; }
    onSave({ ...t, name: { en: t.name.en.trim(), bn: t.name.bn.trim() || t.name.en.trim() }, role: { en: t.role.en.trim(), bn: t.role.bn.trim() || t.role.en.trim() }, quote: { en: t.quote.en.trim(), bn: t.quote.bn.trim() || t.quote.en.trim() } });
  };
  return (
    <div className="fixed inset-0 z-[300] flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8">
      <form onSubmit={submit} className="w-full max-w-2xl rounded-2xl border border-fuchsia-900/40 bg-[#090226] p-6 sm:p-8 shadow-2xl">
        <div className="mb-6 flex items-center justify-between"><h2 className="font-display text-xl font-bold text-white">{initial.name.en ? 'Edit review' : 'New review'}</h2><button type="button" onClick={onCancel} aria-label="Close" className="text-slate-400 hover:text-white"><X size={20} /></button></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className={label}>Name (English) *</label><input className={input} value={t.name.en} onChange={e => setBi('name', 'en', e.target.value)} /></div>
          <div><label className={label}>Name (বাংলা)</label><input className={input} value={t.name.bn} onChange={e => setBi('name', 'bn', e.target.value)} /></div>
          <div><label className={label}>Role (English)</label><input className={input} value={t.role.en} onChange={e => setBi('role', 'en', e.target.value)} placeholder="Client, Student, Parent…" /></div>
          <div><label className={label}>Role (বাংলা)</label><input className={input} value={t.role.bn} onChange={e => setBi('role', 'bn', e.target.value)} /></div>
          <div className="sm:col-span-2"><label className={label}>Review (English) *</label><textarea rows={3} className={input} value={t.quote.en} onChange={e => setBi('quote', 'en', e.target.value)} /></div>
          <div className="sm:col-span-2"><label className={label}>Review (বাংলা)</label><textarea rows={3} className={input} value={t.quote.bn} onChange={e => setBi('quote', 'bn', e.target.value)} /></div>
          <div><label className={label}>Rating</label><select className={input} value={t.rating} onChange={e => setT({ ...t, rating: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} ★</option>)}</select></div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-300"><input type="checkbox" checked={t.visible} onChange={e => setT({ ...t, visible: e.target.checked })} /> Visible on the site</label>
        </div>
        {err && <p role="alert" className="mt-4 text-xs text-red-400">{err}</p>}
        <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={onCancel} className={btnGhost}>Cancel</button><button type="submit" className={btnPrimary}><Save size={14} /> Save review</button></div>
      </form>
    </div>
  );
};

/* ---------- teaching editors ---------- */
const lines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean);

const CourseEditor = ({ initial, onSave, onCancel }: { initial: TeachingCourse; onSave: (c: TeachingCourse) => void; onCancel: () => void }) => {
  const [c, setC] = useState<TeachingCourse>(initial);
  const [en, setEn] = useState(initial.points.en.join('\n'));
  const [bn, setBn] = useState(initial.points.bn.join('\n'));
  const [err, setErr] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!c.name.trim()) { setErr('Course name is required.'); return; }
    onSave({ ...c, name: c.name.trim(), level: { en: c.level.en.trim(), bn: c.level.bn.trim() || c.level.en.trim() }, points: { en: lines(en), bn: lines(bn).length ? lines(bn) : lines(en) } });
  };
  return (
    <div className="fixed inset-0 z-[300] flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8">
      <form onSubmit={submit} className="w-full max-w-2xl rounded-2xl border border-fuchsia-900/40 bg-[#090226] p-6 sm:p-8 shadow-2xl">
        <div className="mb-6 flex items-center justify-between"><h2 className="font-display text-xl font-bold text-white">{initial.name ? 'Edit course' : 'New course'}</h2><button type="button" onClick={onCancel} aria-label="Close" className="text-slate-400 hover:text-white"><X size={20} /></button></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><label className={label}>Course name *</label><input className={input} value={c.name} onChange={e => setC({ ...c, name: e.target.value })} /></div>
          <div><label className={label}>Level badge (English)</label><input className={input} value={c.level.en} onChange={e => setC({ ...c, level: { ...c.level, en: e.target.value } })} placeholder="Basic" /></div>
          <div><label className={label}>Level badge (বাংলা)</label><input className={input} value={c.level.bn} onChange={e => setC({ ...c, level: { ...c.level, bn: e.target.value } })} placeholder="বেসিক" /></div>
          <div><label className={label}>What it covers (English) — one per line</label><textarea rows={5} className={input} value={en} onChange={e => setEn(e.target.value)} /></div>
          <div><label className={label}>What it covers (বাংলা) — one per line</label><textarea rows={5} className={input} value={bn} onChange={e => setBn(e.target.value)} /></div>
          <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={c.visible} onChange={e => setC({ ...c, visible: e.target.checked })} /> Visible on the site</label>
          <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={c.popular} onChange={e => setC({ ...c, popular: e.target.checked })} /> Highlight as popular</label>
        </div>
        {err && <p role="alert" className="mt-4 text-xs text-red-400">{err}</p>}
        <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={onCancel} className={btnGhost}>Cancel</button><button type="submit" className={btnPrimary}><Save size={14} /> Save course</button></div>
      </form>
    </div>
  );
};

const PlanEditor = ({ initial, currency, onSave, onCancel }: { initial: TeachingPlan; currency: string; onSave: (p: TeachingPlan) => void; onCancel: () => void }) => {
  const [p, setP] = useState<TeachingPlan>(initial);
  const [err, setErr] = useState('');
  const num = (v: string) => Math.max(0, Number(v) || 0);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!p.name.trim()) { setErr('Plan name is required.'); return; }
    if (p.lessons < 1 || p.days < 1) { setErr('Days per week and lessons per month must be at least 1.'); return; }
    onSave({ ...p, name: p.name.trim() });
  };
  return (
    <div className="fixed inset-0 z-[300] flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8">
      <form onSubmit={submit} className="w-full max-w-lg rounded-2xl border border-fuchsia-900/40 bg-[#090226] p-6 sm:p-8 shadow-2xl">
        <div className="mb-6 flex items-center justify-between"><h2 className="font-display text-xl font-bold text-white">{initial.name ? 'Edit 1-to-1 plan' : 'New 1-to-1 plan'}</h2><button type="button" onClick={onCancel} aria-label="Close" className="text-slate-400 hover:text-white"><X size={20} /></button></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><label className={label}>Plan name *</label><input className={input} value={p.name} onChange={e => setP({ ...p, name: e.target.value })} placeholder="Silver" /></div>
          <div><label className={label}>Price per month ({currency})</label><input type="number" min={0} className={input} value={p.price} onChange={e => setP({ ...p, price: num(e.target.value) })} /></div>
          <div><label className={label}>Days per week</label><input type="number" min={1} max={7} className={input} value={p.days} onChange={e => setP({ ...p, days: num(e.target.value) })} /></div>
          <div><label className={label}>Lessons per month</label><input type="number" min={1} className={input} value={p.lessons} onChange={e => setP({ ...p, lessons: num(e.target.value) })} /></div>
          <div />
          <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={p.visible} onChange={e => setP({ ...p, visible: e.target.checked })} /> Visible on the site</label>
          <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={p.popular} onChange={e => setP({ ...p, popular: e.target.checked })} /> Highlight as popular</label>
        </div>
        {err && <p role="alert" className="mt-4 text-xs text-red-400">{err}</p>}
        <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={onCancel} className={btnGhost}>Cancel</button><button type="submit" className={btnPrimary}><Save size={14} /> Save plan</button></div>
      </form>
    </div>
  );
};

/* ---------- dashboard ---------- */
type Tab = 'projects' | 'teaching' | 'reviews' | 'contact' | 'backup';

const Dashboard = ({ data, save, reset, exit }: Props) => {
  const [tab, setTab] = useState<Tab>('projects');
  const [editing, setEditing] = useState<Project | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [editingReview, setEditingReview] = useState<Testimonial | null>(null);
  const [isNewReview, setIsNewReview] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; msg: string } | null>(null);
  const [settings, setSettings] = useState<SiteSettings>(data.settings);
  const importRef = useRef<HTMLInputElement>(null);
  const teaching = data.teaching;
  const [tset, setTset] = useState<TeachingSettings>(teaching.settings);
  const [editCourse, setEditCourse] = useState<TeachingCourse | null>(null);
  const [newCourse, setNewCourse] = useState(false);
  const [editPlan, setEditPlan] = useState<TeachingPlan | null>(null);
  const [newPlan, setNewPlan] = useState(false);
  const setTeaching = (part: Partial<typeof teaching>, msg: string) => commit({ ...data, teaching: { ...teaching, ...part } }, msg);
  const moveIn = <T,>(arr: T[], i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= arr.length) return arr; const a = [...arr]; [a[i], a[j]] = [a[j], a[i]]; return a; };
  const uniqueId = (base: string, taken: string[]) => { let id = slug(base), n = 2; while (taken.includes(id)) id = `${slug(base)}-${n++}`; return id; };

  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t); } }, [toast]);

  const commit = (next: SiteData, msg = 'Saved') => {
    const ok = save(next);
    setToast(ok ? { ok: true, msg } : { ok: false, msg: 'Browser storage is full — remove uploaded images or use image URLs.' });
  };

  const projects = data.projects;
  const stats = useMemo(() => ({
    total: projects.length,
    visible: projects.filter(p => p.visible).length,
    featured: projects.filter(p => p.featured).length,
    noLink: projects.filter(p => !p.live || p.live === '#').length,
  }), [projects]);

  const move = (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= projects.length) return;
    const arr = [...projects]; [arr[i], arr[j]] = [arr[j], arr[i]];
    commit({ ...data, projects: arr }, 'Order updated');
  };
  const patch = (id: string, part: Partial<Project>, msg?: string) => commit({ ...data, projects: projects.map(p => p.id === id ? { ...p, ...part } : p) }, msg);
  const remove = (p: Project) => { if (confirm(`Delete "${p.title.en}"? This cannot be undone.`)) commit({ ...data, projects: projects.filter(x => x.id !== p.id) }, 'Project deleted'); };
  const onSaveProject = (p: Project) => {
    const exists = projects.some(x => x.id === p.id) && !isNew;
    let next = projects;
    if (isNew) {
      let id = p.id, n = 2; while (projects.some(x => x.id === id)) id = `${p.id}-${n++}`;
      next = [...projects, { ...p, id }];
    } else {
      next = projects.map(x => x.id === (editing as Project).id ? p : x);
    }
    commit({ ...data, projects: next }, exists || !isNew ? 'Project updated' : 'Project added');
    setEditing(null);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'portfolio-site-data.json'; a.click(); URL.revokeObjectURL(a.href);
  };
  const importJson = async (f?: File) => {
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text()) as SiteData;
      if (parsed.version !== 1 || !Array.isArray(parsed.projects)) throw new Error();
      commit({ ...defaultSiteData, ...parsed, settings: { ...defaultSiteData.settings, ...parsed.settings }, testimonials: Array.isArray(parsed.testimonials) ? parsed.testimonials : defaultSiteData.testimonials, teaching: mergeTeaching(parsed.teaching) }, 'Backup imported');
    } catch { setToast({ ok: false, msg: 'That file is not a valid portfolio backup.' }); }
  };

  const cats = (id: CategoryId) => categories.find(c => c.id === id)?.label.en;
  const tabs: { id: Tab; icon: React.ReactNode; name: string }[] = [
    { id: 'projects', icon: <FolderGit2 size={15} />, name: 'Projects' },
    { id: 'teaching', icon: <GraduationCap size={15} />, name: 'Teaching' },
    { id: 'reviews', icon: <MessageSquareQuote size={15} />, name: 'Reviews' },
    { id: 'contact', icon: <Settings size={15} />, name: 'Contact & Social' },
    { id: 'backup', icon: <Download size={15} />, name: 'Backup' },
  ];
  const settingFields: [keyof SiteSettings, string, string][] = [
    ['email', 'Email', 'name@example.com'], ['phone', 'Phone (with country code)', '+8801…'], ['whatsapp', 'WhatsApp number (digits only)', '8801…'],
    ['website', 'Website', 'https://…'], ['address', 'Address', ''], ['facebook', 'Facebook URL', 'https://facebook.com/…'], ['linkedin', 'LinkedIn URL', 'https://linkedin.com/in/…'],
    ['github', 'GitHub URL', 'https://github.com/…'], ['youtube', 'YouTube URL', 'https://youtube.com/@…'], ['instagram', 'Instagram URL', 'https://instagram.com/…'], ['twitter', 'X / Twitter URL', 'https://x.com/…'],
  ];

  return (
    <div className="min-h-screen bg-[#030014] text-slate-200">
      <header className="sticky top-0 z-40 border-b border-fuchsia-900/30 bg-[#05011a]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <ShieldCheck className="text-fuchsia-500" size={22} />
          <h1 className="font-display text-lg font-bold text-white">Admin Panel</h1>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={exit} className={btnGhost}><Eye size={14} /> View site</button>
            <button onClick={() => { sessionStorage.removeItem(SESSION_KEY); exit(); }} className={btnGhost}><LogOut size={14} /> Sign out</button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 px-4" role="tablist">
          {tabs.map(t => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider ${tab === t.id ? 'border-fuchsia-500 text-fuchsia-400' : 'border-transparent text-slate-400 hover:text-white'}`}>{t.icon} {t.name}</button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {tab === 'projects' && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-6">
              {[['Total', stats.total], ['Visible', stats.visible], ['Featured', stats.featured], ['Missing live link', stats.noLink]].map(([k, v]) => (
                <div key={k as string} className="rounded-xl border border-slate-800 bg-[#090226] p-4"><div className="text-2xl font-display font-bold text-white">{v}</div><div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{k}</div></div>
              ))}
            </div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Projects</h2>
              <button className={btnPrimary} onClick={() => { setIsNew(true); setEditing(blankProject()); }}><Plus size={14} /> Add project</button>
            </div>
            <ul className="space-y-3">
              {projects.map((p, i) => (
                <li key={p.id} className={`flex flex-wrap items-center gap-3 rounded-xl border bg-[#090226] p-4 ${p.visible ? 'border-slate-800' : 'border-slate-800 opacity-60'}`}>
                  <div className="h-12 w-16 shrink-0 rounded-lg" style={{ background: `linear-gradient(135deg, ${p.accent[0]}, ${p.accent[1]})` }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-bold text-white">{p.title.en}{p.featured && <Star size={13} className="text-amber-400" fill="currentColor" />}</div>
                    <div className="text-[11px] text-slate-400">{cats(p.category)}</div>
                    {p.live && p.live !== '#'
                      ? <a href={p.live} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 truncate text-[11px] text-fuchsia-400 hover:underline"><Link2 size={11} /> {p.live}</a>
                      : <span className="inline-flex items-center gap-1 text-[11px] text-amber-400"><AlertTriangle size={11} /> No live link</span>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button title="Move up" disabled={i === 0} onClick={() => move(i, -1)} className={`${btnGhost} px-2 disabled:opacity-30`}><ArrowUp size={14} /></button>
                    <button title="Move down" disabled={i === projects.length - 1} onClick={() => move(i, 1)} className={`${btnGhost} px-2 disabled:opacity-30`}><ArrowDown size={14} /></button>
                    <button title={p.featured ? 'Unfeature' : 'Feature'} onClick={() => patch(p.id, { featured: !p.featured })} className={`${btnGhost} px-2`}><Star size={14} className={p.featured ? 'text-amber-400' : ''} fill={p.featured ? 'currentColor' : 'none'} /></button>
                    <button title={p.visible ? 'Hide' : 'Show'} onClick={() => patch(p.id, { visible: !p.visible })} className={`${btnGhost} px-2`}>{p.visible ? <Eye size={14} /> : <EyeOff size={14} />}</button>
                    <button title="Edit" onClick={() => { setIsNew(false); setEditing(p); }} className={`${btnGhost} px-2`}><Pencil size={14} /></button>
                    <button title="Duplicate" onClick={() => { setIsNew(true); setEditing({ ...p, id: p.id + '-copy', title: { en: p.title.en + ' (copy)', bn: p.title.bn + ' (কপি)' } }); }} className={`${btnGhost} px-2`}><Copy size={14} /></button>
                    <button title="Delete" onClick={() => remove(p)} className={`${btnGhost} px-2 hover:!border-red-500 hover:!text-red-400`}><Trash2 size={14} /></button>
                  </div>
                </li>
              ))}
              {projects.length === 0 && <li className="rounded-xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">No projects yet. Click “Add project”.</li>}
            </ul>
          </>
        )}

        {tab === 'teaching' && (
          <div className="space-y-10">
            <form onSubmit={e => { e.preventDefault(); commit({ ...data, teaching: { ...teaching, settings: tset } }, 'Teaching settings saved'); }} className="max-w-3xl">
              <h2 className="mb-1 font-display text-xl font-bold text-white">Teaching settings</h2>
              <p className="mb-5 text-xs text-slate-400">Controls the “Teaching Experience” section on the site.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex items-center gap-2 text-sm text-slate-300 sm:col-span-2"><input type="checkbox" checked={tset.open} onChange={e => setTset({ ...tset, open: e.target.checked })} /> Accepting new students (off = “enrolment paused” notice and “Request a slot” buttons)</label>
                <div className="sm:col-span-2"><label className={label}>TeacherOn (or booking) profile link</label><input className={input} value={tset.profileUrl} onChange={e => setTset({ ...tset, profileUrl: e.target.value })} placeholder="https://…" /></div>
                <div><label className={label}>Currency symbol</label><input className={input} value={tset.currency} onChange={e => setTset({ ...tset, currency: e.target.value })} placeholder="$" /></div>
                <div />
                <div><label className={label}>Under courses (English)</label><input className={input} value={tset.courseNote.en} onChange={e => setTset({ ...tset, courseNote: { ...tset.courseNote, en: e.target.value } })} /></div>
                <div><label className={label}>Under courses (বাংলা)</label><input className={input} value={tset.courseNote.bn} onChange={e => setTset({ ...tset, courseNote: { ...tset.courseNote, bn: e.target.value } })} /></div>
                <div><label className={label}>Under plan title (English)</label><input className={input} value={tset.planSubNote.en} onChange={e => setTset({ ...tset, planSubNote: { ...tset.planSubNote, en: e.target.value } })} /></div>
                <div><label className={label}>Under plan title (বাংলা)</label><input className={input} value={tset.planSubNote.bn} onChange={e => setTset({ ...tset, planSubNote: { ...tset.planSubNote, bn: e.target.value } })} /></div>
                <div><label className={label}>Note under plans, e.g. discount (English)</label><input className={input} value={tset.planNote.en} onChange={e => setTset({ ...tset, planNote: { ...tset.planNote, en: e.target.value } })} /></div>
                <div><label className={label}>Note under plans (বাংলা)</label><input className={input} value={tset.planNote.bn} onChange={e => setTset({ ...tset, planNote: { ...tset.planNote, bn: e.target.value } })} /></div>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">Leave a note empty to hide it.</p>
              <div className="mt-5"><button className={btnPrimary} type="submit"><Save size={14} /> Save settings</button></div>
            </form>

            <section>
              <div className="mb-4 flex items-center justify-between">
                <div><h2 className="font-display text-xl font-bold text-white">Courses</h2><p className="text-xs text-slate-400">Group courses such as Quran Revolution.</p></div>
                <button className={btnPrimary} onClick={() => { setNewCourse(true); setEditCourse({ id: 'new-course-' + Date.now().toString(36), visible: true, popular: false, name: '', level: { en: '', bn: '' }, points: { en: [], bn: [] } }); }}><Plus size={14} /> Add course</button>
              </div>
              <ul className="space-y-3">
                {teaching.courses.map((c, i) => (
                  <li key={c.id} className={`flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-[#090226] p-4 ${c.visible ? '' : 'opacity-60'}`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-bold text-white">{c.name}{c.popular && <Star size={13} className="text-amber-400" fill="currentColor" />}{c.level.en && <span className="rounded-full bg-fuchsia-500/20 px-2 py-0.5 text-[10px] font-bold text-fuchsia-300">{c.level.en}</span>}</div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-400">{c.points.en.join(' · ')}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button title="Move up" disabled={i === 0} onClick={() => setTeaching({ courses: moveIn(teaching.courses, i, -1) }, 'Order updated')} className={`${btnGhost} px-2 disabled:opacity-30`}><ArrowUp size={14} /></button>
                      <button title="Move down" disabled={i === teaching.courses.length - 1} onClick={() => setTeaching({ courses: moveIn(teaching.courses, i, 1) }, 'Order updated')} className={`${btnGhost} px-2 disabled:opacity-30`}><ArrowDown size={14} /></button>
                      <button title={c.visible ? 'Hide' : 'Show'} onClick={() => setTeaching({ courses: teaching.courses.map(x => x.id === c.id ? { ...x, visible: !x.visible } : x) }, c.visible ? 'Course hidden' : 'Course shown')} className={`${btnGhost} px-2`}>{c.visible ? <Eye size={14} /> : <EyeOff size={14} />}</button>
                      <button title="Edit" onClick={() => { setNewCourse(false); setEditCourse(c); }} className={`${btnGhost} px-2`}><Pencil size={14} /></button>
                      <button title="Delete" onClick={() => { if (confirm(`Delete the course "${c.name}"?`)) setTeaching({ courses: teaching.courses.filter(x => x.id !== c.id) }, 'Course deleted'); }} className={`${btnGhost} px-2 hover:!border-red-500 hover:!text-red-400`}><Trash2 size={14} /></button>
                    </div>
                  </li>
                ))}
                {teaching.courses.length === 0 && <li className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">No courses. The courses block is hidden on the site.</li>}
              </ul>
            </section>

            <section>
              <div className="mb-4 flex items-center justify-between">
                <div><h2 className="font-display text-xl font-bold text-white">1-to-1 live plans</h2><p className="text-xs text-slate-400">Monthly one-to-one session packages.</p></div>
                <button className={btnPrimary} onClick={() => { setNewPlan(true); setEditPlan({ id: 'new-plan-' + Date.now().toString(36), visible: true, popular: false, name: '', price: 0, days: 1, lessons: 4 }); }}><Plus size={14} /> Add plan</button>
              </div>
              <ul className="space-y-3">
                {teaching.plans.map((p, i) => (
                  <li key={p.id} className={`flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-[#090226] p-4 ${p.visible ? '' : 'opacity-60'}`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-bold text-white">{p.name}{p.popular && <Star size={13} className="text-amber-400" fill="currentColor" />}<span className="text-sm font-normal text-fuchsia-300">{teaching.settings.currency}{p.price}/month</span></div>
                      <p className="mt-1 text-xs text-slate-400">{p.days} day{p.days > 1 ? 's' : ''}/week · {p.lessons} lessons/month</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button title="Move up" disabled={i === 0} onClick={() => setTeaching({ plans: moveIn(teaching.plans, i, -1) }, 'Order updated')} className={`${btnGhost} px-2 disabled:opacity-30`}><ArrowUp size={14} /></button>
                      <button title="Move down" disabled={i === teaching.plans.length - 1} onClick={() => setTeaching({ plans: moveIn(teaching.plans, i, 1) }, 'Order updated')} className={`${btnGhost} px-2 disabled:opacity-30`}><ArrowDown size={14} /></button>
                      <button title={p.visible ? 'Hide' : 'Show'} onClick={() => setTeaching({ plans: teaching.plans.map(x => x.id === p.id ? { ...x, visible: !x.visible } : x) }, p.visible ? 'Plan hidden' : 'Plan shown')} className={`${btnGhost} px-2`}>{p.visible ? <Eye size={14} /> : <EyeOff size={14} />}</button>
                      <button title="Edit" onClick={() => { setNewPlan(false); setEditPlan(p); }} className={`${btnGhost} px-2`}><Pencil size={14} /></button>
                      <button title="Delete" onClick={() => { if (confirm(`Delete the plan "${p.name}"?`)) setTeaching({ plans: teaching.plans.filter(x => x.id !== p.id) }, 'Plan deleted'); }} className={`${btnGhost} px-2 hover:!border-red-500 hover:!text-red-400`}><Trash2 size={14} /></button>
                    </div>
                  </li>
                ))}
                {teaching.plans.length === 0 && <li className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">No plans. The plans block is hidden on the site.</li>}
              </ul>
            </section>
          </div>
        )}

        {tab === 'reviews' && (
          <>
            <div className="mb-4 flex items-center justify-between">
              <div><h2 className="font-display text-xl font-bold text-white">Client & Student Reviews</h2><p className="text-xs text-slate-400">The current three are samples — replace them with real reviews.</p></div>
              <button className={btnPrimary} onClick={() => { setIsNewReview(true); setEditingReview(blankReview()); }}><Plus size={14} /> Add review</button>
            </div>
            <ul className="space-y-3">
              {data.testimonials.map((t, i) => (
                <li key={t.id} className={`flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-[#090226] p-4 ${t.visible ? '' : 'opacity-60'}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-bold text-white">{t.name.en}<span className="text-[11px] font-normal text-amber-400">{'★'.repeat(t.rating)}</span></div>
                    <div className="text-[11px] text-slate-400">{t.role.en}</div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-300">{t.quote.en}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button title="Move up" disabled={i === 0} onClick={() => { const a = [...data.testimonials]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; commit({ ...data, testimonials: a }, 'Order updated'); }} className={`${btnGhost} px-2 disabled:opacity-30`}><ArrowUp size={14} /></button>
                    <button title="Move down" disabled={i === data.testimonials.length - 1} onClick={() => { const a = [...data.testimonials]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; commit({ ...data, testimonials: a }, 'Order updated'); }} className={`${btnGhost} px-2 disabled:opacity-30`}><ArrowDown size={14} /></button>
                    <button title={t.visible ? 'Hide' : 'Show'} onClick={() => commit({ ...data, testimonials: data.testimonials.map(x => x.id === t.id ? { ...x, visible: !x.visible } : x) })} className={`${btnGhost} px-2`}>{t.visible ? <Eye size={14} /> : <EyeOff size={14} />}</button>
                    <button title="Edit" onClick={() => { setIsNewReview(false); setEditingReview(t); }} className={`${btnGhost} px-2`}><Pencil size={14} /></button>
                    <button title="Delete" onClick={() => { if (confirm(`Delete the review by "${t.name.en}"?`)) commit({ ...data, testimonials: data.testimonials.filter(x => x.id !== t.id) }, 'Review deleted'); }} className={`${btnGhost} px-2 hover:!border-red-500 hover:!text-red-400`}><Trash2 size={14} /></button>
                  </div>
                </li>
              ))}
              {data.testimonials.length === 0 && <li className="rounded-xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">No reviews yet. The section will show a “be the first” message.</li>}
            </ul>
          </>
        )}

        {tab === 'contact' && (
          <form onSubmit={e => { e.preventDefault(); commit({ ...data, settings }, 'Contact details saved'); }} className="max-w-2xl">
            <h2 className="mb-1 font-display text-xl font-bold text-white">Contact & Social</h2>
            <p className="mb-6 text-xs text-slate-400">Social icons with an empty URL are hidden automatically on the site.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {settingFields.map(([k, name, ph]) => (
                <div key={k} className={k === 'address' ? 'sm:col-span-2' : ''}><label className={label}>{name}</label><input className={input} value={settings[k]} placeholder={ph} onChange={e => setSettings({ ...settings, [k]: e.target.value })} /></div>
              ))}
            </div>
            <div className="mt-6"><button className={btnPrimary} type="submit"><Save size={14} /> Save details</button></div>
          </form>
        )}

        {tab === 'backup' && (
          <div className="max-w-2xl space-y-6">
            <h2 className="font-display text-xl font-bold text-white">Backup & Publishing</h2>
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-200">
              Edits are stored in <b>this browser only</b>. To make them visible to every visitor: click <b>Export</b>, then replace the values in <code>src/data/siteData.ts</code> (or ask Claude to import the JSON), commit and redeploy on Vercel.
            </div>
            <div className="flex flex-wrap gap-3">
              <button className={btnPrimary} onClick={exportJson}><Download size={14} /> Export JSON</button>
              <input ref={importRef} hidden type="file" accept="application/json" onChange={e => importJson(e.target.files?.[0])} />
              <button className={btnGhost} onClick={() => importRef.current?.click()}><Upload size={14} /> Import JSON</button>
              <button className={`${btnGhost} hover:!border-red-500 hover:!text-red-400`} onClick={() => { if (confirm('Reset all projects, teaching details and contact details to the built-in defaults?')) { reset(); setSettings(defaultSiteData.settings); setTset(defaultSiteData.teaching.settings); setToast({ ok: true, msg: 'Reset to defaults' }); } }}><RotateCcw size={14} /> Reset to defaults</button>
            </div>
          </div>
        )}
      </main>

      {editCourse && <CourseEditor key={editCourse.id + newCourse} initial={editCourse} onCancel={() => setEditCourse(null)} onSave={c => {
        const list = teaching.courses;
        const id = newCourse ? uniqueId(c.name, list.map(x => x.id)) : editCourse.id;
        setTeaching({ courses: newCourse ? [...list, { ...c, id }] : list.map(x => x.id === editCourse.id ? { ...c, id } : x) }, newCourse ? 'Course added' : 'Course updated');
        setEditCourse(null);
      }} />}
      {editPlan && <PlanEditor key={editPlan.id + newPlan} initial={editPlan} currency={teaching.settings.currency} onCancel={() => setEditPlan(null)} onSave={p => {
        const list = teaching.plans;
        const id = newPlan ? uniqueId(p.name, list.map(x => x.id)) : editPlan.id;
        setTeaching({ plans: newPlan ? [...list, { ...p, id }] : list.map(x => x.id === editPlan.id ? { ...p, id } : x) }, newPlan ? 'Plan added' : 'Plan updated');
        setEditPlan(null);
      }} />}
      {editingReview && <ReviewEditor key={editingReview.id + isNewReview} initial={editingReview} onCancel={() => setEditingReview(null)} onSave={t => {
        const list = data.testimonials;
        let id = t.id; let n = 2; while (isNewReview && list.some(x => x.id === id)) id = `${t.id}-${n++}`;
        commit({ ...data, testimonials: isNewReview ? [...list, { ...t, id }] : list.map(x => x.id === editingReview.id ? t : x) }, isNewReview ? 'Review added' : 'Review updated');
        setEditingReview(null);
      }} />}
      {editing && <ProjectEditor key={editing.id + isNew} initial={editing} onSave={onSaveProject} onCancel={() => setEditing(null)} />}
      {toast && (
        <div role="status" className={`fixed bottom-6 left-1/2 z-[400] -translate-x-1/2 inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium shadow-2xl ${toast.ok ? 'bg-slate-900 text-white border border-slate-700' : 'bg-red-600 text-white'}`}>
          {toast.ok ? <CheckCircle2 size={16} className="text-green-500" /> : <AlertTriangle size={16} />} {toast.msg}
        </div>
      )}
    </div>
  );
};

export const AdminPanel = (props: Props) => {
  const [authed, setAuthed] = useState(() => { try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch { return false; } });
  return authed ? <Dashboard {...props} /> : <Login onOk={() => setAuthed(true)} exit={props.exit} />;
};
