import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModalFocus } from './useModalFocus';
import { arabize, fontClass, pickL, tl } from '../i18n';
import { bookService } from './HomeExtras';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ExternalLink, FolderGit2, Github, Globe,
  Code, Layers, Plane, ShoppingBag, Sparkles, Stamp, X, Star, Link2, Check
} from 'lucide-react';
import { categories as baseCategories, hasStory, type CategoryId, type Lang, type Project, type ProjectCategory } from '../data/siteData';
import { CategoryIcon } from './categoryIcon';

/** Categories come from the dashboard (with the built-in list as the fallback). */
const CatsCtx = React.createContext<ProjectCategory[]>(baseCategories);
const useCat = (id: CategoryId): ProjectCategory => {
  const list = React.useContext(CatsCtx);
  return list.find(c => c.id === id) || { id, label: { en: id, bn: id }, icon: 'sparkles' };
};
const labelOf = (c: ProjectCategory, lang: Lang) => c.label[lang] || c.label.en;

const catIcon = (c: ProjectCategory, size = 16) => <CategoryIcon name={c.icon} size={size} />;

const hostOf = (url: string) => {
  try { return new URL(url).host; } catch { return url.replace(/^https?:\/\//, ''); }
};

const hasLink = (u: string) => !!u && u !== '#';
/** Descriptive "tech" chips in the page language; product names (React, Vercel …) stay as written. Arabic: src/i18n/ar.ts. */
const TECH_BN: Record<string, string> = {
  'Admin Dashboard': 'অ্যাডমিন ড্যাশবোর্ড', 'Email Notifications': 'ইমেইল নোটিফিকেশন', 'PDF Generation': 'PDF তৈরি',
  'Multi-page Portal': 'মাল্টি-পেজ পোর্টাল', 'Bangla Typography': 'বাংলা টাইপোগ্রাফি', 'Presentation Design': 'প্রেজেন্টেশন ডিজাইন',
};
const techL = (x: string) => (TECH_BN[x] ? tl(x, TECH_BN[x]) : x);

/* ---------- 3D tilt wrapper ---------- */
const Tilt3D = ({ children, className = '', max = 9 }: { children: React.ReactNode; className?: string; max?: number }) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [style, setStyle] = useState<React.CSSProperties>({});

  const onMove = (e: React.PointerEvent) => {
    if (reduce || e.pointerType === 'touch' || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    setStyle({
      transform: `perspective(1000px) rotateX(${((0.5 - py) * max).toFixed(2)}deg) rotateY(${((px - 0.5) * max).toFixed(2)}deg) translateZ(0)`,
      ['--gx' as string]: `${(px * 100).toFixed(0)}%`,
      ['--gy' as string]: `${(py * 100).toFixed(0)}%`,
    });
  };
  const onLeave = () => setStyle({});

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={{ transformStyle: 'preserve-3d', transition: 'transform 0.25s ease-out', willChange: 'transform', ...style }}
      className={className}
    >
      {children}
    </div>
  );
};

/* ---------- Cover: real screenshot or generated 3D browser mockup ---------- */
const MockCover = ({ p, lang, big = false }: { p: Project; lang: Lang; big?: boolean }) => {
  const [c1, c2] = p.accent;
  const cat = useCat(p.category);
  const bars = useMemo(() => {
    let h = 0;
    for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return Array.from({ length: 6 }, (_, i) => 30 + ((h >> (i * 3)) % 60));
  }, [p.id]);

  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: `linear-gradient(135deg, ${c1}33, ${c2}22)` }}>
      <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full blur-3xl opacity-50" style={{ background: c1 }} />
      <div className="absolute -bottom-20 -left-10 w-64 h-64 rounded-full blur-3xl opacity-40" style={{ background: c2 }} />

      {/* browser window */}
      <div
        className="absolute left-[6%] right-[24%] top-[14%] bottom-[12%] rounded-xl bg-white dark:bg-[#0b0630] shadow-2xl border border-white/40 dark:border-white/10 overflow-hidden"
        style={{ transform: 'translateZ(30px) rotateY(-8deg) rotateX(4deg)' }}
      >
        <div className="flex items-center gap-1.5 px-3 h-6 bg-slate-100 dark:bg-[#130545] border-b border-slate-200 dark:border-white/10">
          <span className="w-2 h-2 rounded-full bg-red-400" /><span className="w-2 h-2 rounded-full bg-amber-400" /><span className="w-2 h-2 rounded-full bg-green-400" />
          <span className="ml-2 flex-1 truncate rounded bg-white dark:bg-[#05011a] text-[8px] leading-4 px-2 text-slate-500 dark:text-slate-400">{hostOf(p.live)}</span>
        </div>
        <div className="p-3 h-full" style={{ background: `linear-gradient(160deg, ${c1}, ${c2})` }}>
          <div className={`font-display font-bold text-white leading-tight drop-shadow ${big ? 'text-2xl' : 'text-sm'}`}>{p.title[lang]}</div>
          <div className={`mt-1 text-white/80 line-clamp-2 ${big ? 'text-sm' : 'text-[12.5px]'}`}>{p.tagline[lang]}</div>
          <div className="mt-3 flex items-end gap-1.5 h-[34%]">
            {bars.map((b, i) => (
              <div key={i} className="flex-1 rounded-t bg-white/70" style={{ height: `${b}%` }} />
            ))}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map(i => <div key={i} className="h-3 rounded bg-white/30" />)}
          </div>
        </div>
      </div>

      {/* floating layers */}
      <div className="absolute right-[5%] bottom-[8%] w-[22%] aspect-[9/16] rounded-xl bg-white dark:bg-[#0d0436] border border-white/50 dark:border-white/10 shadow-2xl overflow-hidden motion-safe:animate-[floaty_5s_ease-in-out_infinite]" style={{ transform: 'translateZ(70px)' }}>
        <div className="h-1/3" style={{ background: `linear-gradient(160deg, ${c2}, ${c1})` }} />
        <div className="p-1.5 space-y-1">
          <div className="h-1.5 rounded bg-slate-200 dark:bg-white/20" /><div className="h-1.5 w-2/3 rounded bg-slate-200 dark:bg-white/20" /><div className="h-4 rounded" style={{ background: c1 }} />
        </div>
      </div>
      <div className="absolute left-[3%] bottom-[6%] w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-xl motion-safe:animate-[floaty_6s_ease-in-out_infinite]" style={{ transform: 'translateZ(90px)', background: `linear-gradient(135deg, ${c1}, ${c2})` }}>
        {catIcon(cat, 20)}
      </div>
      <span className="sr-only">{labelOf(cat, lang)}</span>
    </div>
  );
};

const Cover = ({ p, lang, big = false }: { p: Project; lang: Lang; big?: boolean }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [p.image]);
  if (p.image && !failed) {
    return (
      <div className="absolute inset-0 bg-slate-900">
        <img
          src={p.image}
          alt={`${p.title[lang]} screenshot`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
      </div>
    );
  }
  return <MockCover p={p} lang={lang} big={big} />;
};

/* ---------- Card ---------- */
const ProjectCard = ({ p, lang, onOpen, t, index }: { p: Project; lang: Lang; onOpen: () => void; t: Record<string, string>; index: number }) => {
  const cat = useCat(p.category);
  return (
    <motion.article
      initial={{ opacity: 0, y: 30, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, delay: Math.min(index, 6) * 0.05 }}
      style={{ perspective: 1000 }}
      className="h-full"
    >
      <Tilt3D className="h-full">
        <div className="group relative h-full flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 hover:border-fuchsia-400 dark:hover:border-fuchsia-500/60 shadow-sm hover:shadow-2xl hover:shadow-fuchsia-900/20 transition-colors">
          <div
            className="pointer-events-none absolute inset-0 z-20 opacity-0 group-hover:opacity-100 transition-opacity"
            style={{ background: 'radial-gradient(400px circle at var(--gx,50%) var(--gy,50%), rgba(217,70,239,0.14), transparent 45%)' }}
          />
          <button type="button" onClick={onOpen} aria-label={`${t.details}: ${p.title[lang]}`} className="relative block h-52 w-full text-left cursor-pointer" style={{ transformStyle: 'preserve-3d' }}>
            <Cover p={p} lang={lang} />
            <span className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-black/55 backdrop-blur px-2.5 py-1 text-[13px] font-bold uppercase tracking-wider text-white">
              {catIcon(cat, 12)} {labelOf(cat, lang)}
            </span>
            {p.featured && (
              <span className="absolute top-3 right-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-400 text-black px-2 py-1 text-[13px] font-bold uppercase tracking-wider">
                <Star size={10} fill="currentColor" /> {t.featured}
              </span>
            )}
          </button>
          {hasStory(p) && (
            <span className="absolute left-3 top-[11.25rem] z-10 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[12px] font-bold text-white shadow">
              {tl('Case story', 'কেস স্টোরি', 'قصة المشروع')}
            </span>
          )}

          <div className="flex flex-col flex-1 p-5">
            <h4 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-snug">{p.title[lang]}</h4>
            <p className="mt-1 text-xs font-semibold text-fuchsia-600 dark:text-fuchsia-400">{p.tagline[lang]}</p>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">{p.desc[lang]}</p>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {p.tech.slice(0, 4).map(x => (
                <span key={x} className="px-2 py-0.5 text-[13px] font-bold uppercase tracking-wider rounded bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800">{techL(x)}</span>
              ))}
              {p.tech.length > 4 && <span className="px-2 py-0.5 text-[13px] font-bold text-slate-500 dark:text-slate-400">+{p.tech.length - 4}</span>}
            </div>

            <div className="mt-auto pt-5 flex items-center gap-3">
              {hasLink(p.live) && (
                <a href={p.live} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-fuchsia-600 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white shadow hover:opacity-90 transition-opacity">
                  <ExternalLink size={13} /> {t.live}
                </a>
              )}
              <button type="button" onClick={onOpen} className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:text-fuchsia-500 transition-colors">
                {t.details} <ArrowRight size={13} />
              </button>
              {hasLink(p.github) && (
                <a href={p.github} target="_blank" rel="noreferrer" aria-label={t.source} className="ml-auto text-slate-500 hover:text-fuchsia-500 transition-colors"><Github size={16} /></a>
              )}
            </div>
          </div>
        </div>
      </Tilt3D>
    </motion.article>
  );
};

/* ---------- Detail modal ---------- */
/** Shareable address of one project: opening it scrolls to Projects and opens that project's details. */
export const PROJECT_HASH = '#project-';
const projectUrl = (id: string) => `${window.location.origin}${window.location.pathname}${PROJECT_HASH}${id}`;

const copyText = async (value: string) => {
  try { await navigator.clipboard.writeText(value); return true; } catch { /* fall back below */ }
  const ta = document.createElement('textarea');
  ta.value = value; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
};

const CopyLinkButton = ({ id, t }: { id: string; t: Record<string, string> }) => {
  const [done, setDone] = useState(false);
  useEffect(() => { setDone(false); }, [id]);
  const onCopy = async () => {
    if (await copyText(projectUrl(id))) { setDone(true); window.setTimeout(() => setDone(false), 2000); }
  };
  return (
    <button type="button" onClick={onCopy} aria-live="polite" className={`inline-flex items-center gap-2 rounded-xl border px-5 py-3 text-xs font-bold uppercase tracking-widest transition-colors ${done ? 'border-green-500 text-green-600 dark:text-green-400' : 'border-slate-300 dark:border-slate-700 hover:border-fuchsia-500 hover:text-fuchsia-500'}`}>
      {done ? <Check size={15} /> : <Link2 size={15} />} {done ? t.copied : t.copy}
    </button>
  );
};

const ProjectModal = ({ list, index, lang, t, onClose, onNav }: { list: Project[]; index: number; lang: Lang; t: Record<string, string>; onClose: () => void; onNav: (i: number) => void }) => {
  const p = list[index];
  const cat = useCat(p.category);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, true, undefined, false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onNav((index + 1) % list.length);
      if (e.key === 'ArrowLeft') onNav((index - 1 + list.length) % list.length);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [index, list.length, onClose, onNav]);

  return createPortal(
    <div ref={dialogRef} className={`fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-6 ${fontClass(lang)} ${document.documentElement.classList.contains('dark') ? 'dark' : ''}`} role="dialog" aria-modal="true" aria-label={p.title[lang]}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        key={p.id}
        initial={{ opacity: 0, y: 30, rotateX: 8, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
        transition={{ duration: 0.35 }}
        className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#090226] border border-slate-200 dark:border-fuchsia-900/40 shadow-2xl text-slate-800 dark:text-slate-200"
      >
        <button onClick={onClose} aria-label={tl('Close', 'বন্ধ করুন', 'إغلاق')} className="absolute top-3 right-3 z-30 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"><X size={18} /></button>

        <div className="relative h-56 sm:h-72 w-full" style={{ perspective: 1000 }}>
          <Cover p={p} lang={lang} big />
        </div>

        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400 px-3 py-1 text-[12.5px] font-bold uppercase tracking-wider">{catIcon(cat, 13)} {labelOf(cat, lang)}</span>
            {p.featured && <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 text-black px-2.5 py-1 text-[12.5px] font-bold uppercase tracking-wider"><Star size={11} fill="currentColor" /> {t.featured}</span>}
          </div>
          <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">{p.title[lang]}</h3>
          <p className="mt-1 text-sm font-semibold text-fuchsia-600 dark:text-fuchsia-400">{p.tagline[lang]}</p>
          <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">{p.desc[lang]}</p>

          {hasStory(p) && p.story && (
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {([
                ['problem', tl('The problem', 'সমস্যা', 'المشكلة'), 'border-rose-400/40 bg-rose-500/5', 'text-rose-600 dark:text-rose-300', '1'],
                ['solution', tl('What I did', 'সমাধান', 'الحل'), 'border-sky-400/40 bg-sky-500/5', 'text-sky-600 dark:text-sky-300', '2'],
                ['result', tl('The result', 'ফলাফল', 'النتيجة'), 'border-emerald-400/40 bg-emerald-500/5', 'text-emerald-600 dark:text-emerald-300', '3'],
              ] as const).map(([k, title, box, head, n]) => {
                const v = pickL(p.story![k], lang);
                return v?.trim() ? (
                  <div key={k} className={`rounded-2xl border p-4 ${box}`}>
                    <div className={`mb-1.5 flex items-center gap-2 text-[12.5px] font-bold uppercase tracking-widest ${head}`}><span className="flex h-5 w-5 items-center justify-center rounded-full bg-current/10 text-[11px]">{n}</span>{title}</div>
                    <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{v}</p>
                  </div>
                ) : null;
              })}
            </div>
          )}

          <div className="mt-6 grid sm:grid-cols-2 gap-6">
            <div>
              <h5 className="text-[12.5px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-3">{t.highlights}</h5>
              <ul className="space-y-2.5">
                {p.highlights[lang].map((h, i) => (
                  <li key={i} className="flex gap-2.5 text-sm"><CheckCircle2 size={16} className="text-fuchsia-500 shrink-0 mt-0.5" />{h}</li>
                ))}
              </ul>
            </div>
            <div>
              <h5 className="text-[12.5px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-3">{t.stack}</h5>
              <div className="flex flex-wrap gap-2">
                {p.tech.map(x => <span key={x} className="px-2.5 py-1 text-[12.5px] font-bold uppercase tracking-wider rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">{techL(x)}</span>)}
              </div>
              {hasLink(p.live) && (
                <div className="mt-5 flex items-center gap-2 text-xs text-slate-500"><Globe size={14} /> <span className="truncate">{hostOf(p.live)}</span></div>
              )}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {hasLink(p.live) ? (
              <a href={p.live} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-3 text-xs font-bold uppercase tracking-widest text-white shadow-lg hover:opacity-90"><ExternalLink size={15} /> {t.live}</a>
            ) : (
              <span className="text-xs font-bold uppercase tracking-widest text-slate-500">{t.soon}</span>
            )}
            {hasLink(p.github) && (
              <a href={p.github} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-3 text-xs font-bold uppercase tracking-widest hover:border-fuchsia-500 hover:text-fuchsia-500"><Github size={15} /> {t.source}</a>
            )}
            <button type="button" onClick={() => { onClose(); setTimeout(() => bookService('web-consultation'), 50); }}
              className="inline-flex items-center gap-2 rounded-xl border border-fuchsia-400/60 px-5 py-3 text-xs font-bold uppercase tracking-widest text-fuchsia-600 hover:bg-fuchsia-500/10 dark:text-fuchsia-300">
              <Sparkles size={15} /> {tl('I want one like this', 'এমন একটা চাই', 'أريد مثله')}</button>
            <CopyLinkButton id={p.id} t={t} />
            <div className="ml-auto flex items-center gap-2">
              <button onClick={() => onNav((index - 1 + list.length) % list.length)} aria-label={tl('Previous', 'আগেরটি', 'السابق')} className="w-10 h-10 rounded-full border border-slate-300 dark:border-slate-700 flex items-center justify-center hover:border-fuchsia-500 hover:text-fuchsia-500"><ArrowLeft size={16} /></button>
              <span className="text-xs font-bold text-slate-500 tabular-nums">{index + 1} / {list.length}</span>
              <button onClick={() => onNav((index + 1) % list.length)} aria-label={tl('Next', 'পরেরটি', 'التالي')} className="w-10 h-10 rounded-full border border-slate-300 dark:border-slate-700 flex items-center justify-center hover:border-fuchsia-500 hover:text-fuchsia-500"><ArrowRight size={16} /></button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>,
    document.body
  );
};

/* ---------- Section ---------- */
const text = {
  en: {
    all: 'All', live: 'Live Demo', details: 'Details', source: 'Source Code', featured: 'Featured', highlights: 'Key Highlights', stack: 'Tech Stack',
    soon: 'Live link coming soon', projects: 'Live Projects', cats: 'Categories', techs: 'Technologies', empty: 'No projects in this category yet.',
    copy: 'Copy link', copied: 'Link copied',
  },
  bn: {
    all: 'সবগুলো', live: 'লাইভ ডেমো', details: 'বিস্তারিত', source: 'সোর্স কোড', featured: 'ফিচার্ড', highlights: 'মূল হাইলাইটস', stack: 'টেক স্ট্যাক',
    soon: 'লাইভ লিংক শীঘ্রই আসছে', projects: 'লাইভ প্রজেক্ট', cats: 'ক্যাটাগরি', techs: 'প্রযুক্তি', empty: 'এই ক্যাটাগরিতে এখনো কোনো প্রজেক্ট নেই।',
    copy: 'লিংক কপি', copied: 'লিংক কপি হয়েছে',
  },
};

/** `limit` = a short preview (featured first, no stats or filters), used on the home page. */
export const ProjectsGallery = ({ projects, lang, categories = baseCategories, limit }: { projects: Project[]; lang: Lang; categories?: ProjectCategory[]; limit?: number }) => {
  const t = lang === 'ar' ? arabize(text.en) : text[lang];
  const visible = useMemo(() => projects.filter(p => p.visible), [projects]);
  const [filter, setFilter] = useState<CategoryId | 'all'>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  // Deep links: #project-<id> opens that project; opening/closing keeps the address bar shareable.
  useEffect(() => {
    const fromHash = () => {
      const h = decodeURIComponent(window.location.hash);
      if (!h.startsWith(PROJECT_HASH)) return;
      const id = h.slice(PROJECT_HASH.length);
      if (visible.some(p => p.id === id)) { setFilter('all'); setOpenId(id); }
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [visible]);
  // Only react to an actual open/close (not to the first render, nor React re-running effects).
  const lastOpen = useRef(openId);
  useEffect(() => {
    if (lastOpen.current === openId) return;
    lastOpen.current = openId;
    const want = openId ? PROJECT_HASH + openId : '#projects';
    if (window.location.hash !== want) window.history.replaceState(null, '', want);
  }, [openId]);

  const shown = limit ? [...visible].sort((a, b) => Number(!!b.featured) - Number(!!a.featured)).slice(0, limit) : filter === 'all' ? visible : visible.filter(p => p.category === filter);
  const usedCats = categories.filter(c => visible.some(p => p.category === c.id));
  const techCount = new Set(visible.flatMap(p => p.tech)).size;
  const openIndex = openId ? shown.findIndex(p => p.id === openId) : -1;

  const stats = [
    { icon: <FolderGit2 size={24} className="text-fuchsia-500" />, value: visible.length, label: t.projects },
    { icon: <Layers size={24} className="text-fuchsia-500" />, value: usedCats.length, label: t.cats },
    { icon: <Code size={24} className="text-fuchsia-500" />, value: techCount, label: t.techs },
  ];

  return (
    <CatsCtx.Provider value={categories}>
      {!limit && <><div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
        {stats.map((s, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-5 rounded-2xl flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-fuchsia-900/20 border border-fuchsia-200 dark:border-fuchsia-900/30 flex items-center justify-center shrink-0">{s.icon}</div>
            <div>
              <div className="text-3xl font-display font-bold text-slate-900 dark:text-white">{s.value}</div>
              <div className="text-[13px] text-slate-500 uppercase tracking-widest font-bold mt-0.5">{s.label}</div>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-8" role="tablist" aria-label={tl('Project categories', 'প্রজেক্টের ধরন', 'فئات المشاريع')}>
        {[{ id: 'all' as const, label: t.all, icon: <Layers size={14} />, count: visible.length }, ...usedCats.map(c => ({ id: c.id, label: labelOf(c, lang), icon: catIcon(c, 14), count: visible.filter(p => p.category === c.id).length }))].map(tab => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={filter === tab.id}
            onClick={() => setFilter(tab.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg border transition-all ${
              filter === tab.id
                ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white border-transparent shadow-lg shadow-fuchsia-900/30 scale-105'
                : 'bg-white dark:bg-[#090226] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-fuchsia-500/50 hover:text-fuchsia-500'
            }`}
          >
            {tab.icon} {tab.label}
            <span className={`rounded-full px-1.5 text-[13px] ${filter === tab.id ? 'bg-white/25' : 'bg-slate-100 dark:bg-slate-800'}`}>{tab.count}</span>
          </button>
        ))}
      </div></>}

      <div key={filter} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
        {shown.map((p, i) => <ProjectCard key={p.id} p={p} lang={lang} t={t} index={i} onOpen={() => setOpenId(p.id)} />)}
      </div>
      {shown.length === 0 && <p className="text-center text-sm text-slate-500 py-12">{t.empty}</p>}

      <AnimatePresence>
        {openIndex >= 0 && (
          <ProjectModal list={shown} index={openIndex} lang={lang} t={t} onClose={() => setOpenId(null)} onNav={i => setOpenId(shown[i].id)} />
        )}
      </AnimatePresence>
    </CatsCtx.Provider>
  );
};
