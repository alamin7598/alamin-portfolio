import React, { useEffect, useMemo, useState } from 'react';
import { fontClass, getLang, localeOf, pickL, tl } from '../i18n';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, ChevronRight, Clock, Copy, Facebook, FolderOpen, Hash, Linkedin, Link2, ListOrdered, MessageCircle, Newspaper, Search, Sparkles, Tag, Twitter } from 'lucide-react';
import type { Lang } from '../data/siteData';
import profileImg from '../profile.jpg';
import { categoryLabel, pick, readingMinutes, type BlogPost, type PostSummary } from '../../shared/blog';
import { AREAS, AREA_LABEL, areaOf, isArea } from '../../shared/areas';
import { tagLabel } from '../../shared/blogTags';
import { headingsOf, renderMarkdown } from '../../shared/markdown';
export { renderMarkdown };

/* ---------- in-app navigation between blog pages (links stay real URLs for search engines) ---------- */
export const navigate = (href: string) => {
  window.history.pushState(null, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo(0, 0);
};
const go = (e: React.MouseEvent<HTMLAnchorElement>) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const href = e.currentTarget.getAttribute('href') || '';
  if (!href.startsWith('/blog')) return;
  e.preventDefault();
  navigate(href);
};

/* ---------- data ---------- */
const getJson = async <T,>(url: string): Promise<T> => {
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((j as any).error || 'Request failed'), { status: r.status });
  return j as T;
};

// One request per page load, shared by every list on the page (blog section, related posts on service cards)
let listOnce: Promise<PostSummary[]> | null = null;
const loadList = () => (listOnce ??= getJson<{ posts: PostSummary[] }>('/api/blog?action=list').then(r => r.posts).catch(() => { listOnce = null; return []; }));
export const useBlogPosts = () => {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  useEffect(() => { let on = true; loadList().then(p => { if (on) setPosts(p); }); return () => { on = false; }; }, []);
  return posts;
};

const bnDigits = (s: string) => s.replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const fmtDate = (iso: string, bn: boolean) => new Intl.DateTimeFormat(localeOf(getLang()), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
const readLabel = (n: number, bn: boolean) => (tl(`${n} min read`, `${bnDigits(String(n))} মিনিট পড়া`, `${n === 1 ? "دقيقة" : n + " دقائق"} قراءة`));
// Posts without a cover get a gradient from the site palette, picked by slug so it stays the same
const PALETTE: [string, string][] = [['#7c3aed', '#c026d3'], ['#4f46e5', '#7c3aed'], ['#c026d3', '#f59e0b'], ['#6d28d9', '#0ea5e9'], ['#9333ea', '#ec4899']];
const fallbackCover = (seed: string) => {
  const [a, b] = PALETTE[[...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTE.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
};

const Cover = ({ post, className = '' }: { post: PostSummary; className?: string }) => (
  <div className={`relative overflow-hidden bg-slate-200 dark:bg-white/5 ${className}`}>
    {post.cover
      ? <img src={post.cover} alt={pick(post.title, getLang())} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
      : <div className="absolute inset-0" style={{ background: fallbackCover(post.slug) }}><Newspaper className="absolute bottom-4 right-4 h-10 w-10 text-white/30" /></div>}
  </div>
);

const Meta = ({ post, bn }: { post: PostSummary; bn: boolean }) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] font-semibold text-slate-500 dark:text-slate-400">
    {post.category && <span className="rounded-full bg-fuchsia-500/10 px-2.5 py-0.5 text-fuchsia-600 dark:text-fuchsia-300">{categoryLabel(post.category, getLang())}</span>}
    <span className="inline-flex items-center gap-1"><CalendarDays size={12} />{fmtDate(post.publishAt, bn)}</span>
    <span className="inline-flex items-center gap-1"><Clock size={12} />{readLabel(post.readMin, bn)}</span>
  </div>
);

const PostCard = ({ post, lang }: { post: PostSummary; lang: Lang }) => {
  const bn = lang === 'bn';
  return (
    <a href={`/blog/${post.slug}`} onClick={go} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/80 shadow-sm transition-all hover:-translate-y-1 hover:border-fuchsia-300 hover:shadow-xl hover:shadow-fuchsia-900/10 dark:border-white/10 dark:bg-[#12042b]/70 dark:hover:border-fuchsia-500/40">
      <Cover post={post} className="aspect-[16/9]" />
      <div className="flex flex-1 flex-col gap-2.5 p-5">
        <Meta post={post} bn={bn} />
        <h3 className="font-display text-lg font-bold leading-snug text-slate-900 group-hover:text-fuchsia-600 dark:text-white dark:group-hover:text-fuchsia-300">{pick(post.title, lang)}</h3>
        <p className="line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{pick(post.excerpt, lang)}</p>
        <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-[13px] font-bold text-fuchsia-600 dark:text-fuchsia-300">{tl('Read article', 'পড়ুন')}<ArrowRight size={14} className="transition-transform group-hover:translate-x-1" /></span>
      </div>
    </a>
  );
};

/* ---------- home page section ---------- */
export const BlogSection = ({ lang, heading }: { lang: Lang; heading: React.ReactNode }) => {
  const bn = lang === 'bn';
  const posts = useBlogPosts();
  if (!posts) return <section id="blog" className="section-pad" />;
  const featured = posts.find(p => p.featured) || posts[0];
  const rest = posts.filter(p => p !== featured).slice(0, 3);
  return (
    <section id="blog" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site">
        {heading}
        {!featured ? (
          <div className="rounded-3xl border border-dashed border-fuchsia-300/60 bg-white/50 p-10 text-center dark:border-fuchsia-500/20 dark:bg-white/[0.03]">
            <Sparkles className="mx-auto mb-3 text-fuchsia-500" />
            <p className="font-display text-lg font-bold text-slate-900 dark:text-white">{tl('New articles are on the way', 'শীঘ্রই নতুন লেখা আসছে')}</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{tl('Regular writing on Quran learning, technology and AI will appear here.', 'কুরআন শিক্ষা, প্রযুক্তি ও এআই নিয়ে নিয়মিত লেখা এখানে প্রকাশ হবে।')}</p>
          </div>
        ) : (
          <>
            <motion.a initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} href={`/blog/${featured.slug}`} onClick={go}
              className="group grid overflow-hidden rounded-3xl border border-slate-200 bg-white/80 shadow-lg transition-all hover:border-fuchsia-300 dark:border-white/10 dark:bg-[#12042b]/70 dark:hover:border-fuchsia-500/40 lg:grid-cols-2">
              <Cover post={featured} className="aspect-[16/9] lg:aspect-auto lg:min-h-[20rem]" />
              <div className="flex flex-col justify-center gap-3 p-6 sm:p-8">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1 text-[12.5px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300"><Sparkles size={13} />{tl('Featured', 'বিশেষ লেখা')}</span>
                <h3 className="font-display text-2xl font-bold leading-tight text-slate-900 group-hover:text-fuchsia-600 dark:text-white dark:group-hover:text-fuchsia-300 sm:text-3xl">{pick(featured.title, lang)}</h3>
                <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300">{pick(featured.excerpt, lang)}</p>
                <Meta post={featured} bn={bn} />
              </div>
            </motion.a>
            {rest.length > 0 && <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{rest.map(p => <PostCard key={p.id} post={p} lang={lang} />)}</div>}
            <div className="mt-8 text-center">
              <a href="/blog" onClick={go} className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300 px-5 py-2.5 text-sm font-bold text-fuchsia-700 transition hover:bg-fuchsia-50 dark:border-fuchsia-500/40 dark:text-fuchsia-200 dark:hover:bg-fuchsia-500/10">
                <Newspaper size={16} />{tl('View all articles', 'সব লেখা দেখুন')}
              </a>
            </div>
          </>
        )}
      </div>
    </section>
  );
};

/* ---------- full-page views: /blog and /blog/<slug> ---------- */
const BlogLink = ({ href, className, children, title }: { href: string; className?: string; children: React.ReactNode; title?: string }) =>
  <a href={href} onClick={go} className={className} title={title}>{children}</a>;

const card = 'rounded-2xl border border-slate-200 bg-white/80 p-5 dark:border-white/10 dark:bg-[#12042b]/70';
const widgetTitle = 'mb-4 flex items-center gap-2 font-display text-[15px] font-bold uppercase tracking-wider text-slate-900 dark:text-white';
const chip = 'inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-[12.5px] font-semibold text-slate-600 transition hover:border-fuchsia-400 hover:text-fuchsia-600 dark:border-white/10 dark:text-slate-300 dark:hover:text-fuchsia-300';

const Shell = ({ lang, exit, tools, children, nav }: { lang: Lang; exit: () => void; tools: React.ReactNode; children: React.ReactNode; nav?: React.ReactNode }) => (
  <div className={`min-h-screen ${fontClass(lang)} ${nav ? 'pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0' : ''}`}>
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-white/10 dark:bg-[#07011a]/85">
      <div className="container-site gutter-x !max-w-[calc(var(--container)_+_2_*_var(--gutter))] flex h-16 items-center justify-between gap-3">
        <button type="button" onClick={exit} aria-label={tl('Back to home', 'হোমে ফিরুন', 'العودة إلى الرئيسية')} className="inline-flex h-10 items-center gap-2 text-sm font-bold text-fuchsia-700 hover:underline dark:text-fuchsia-300"><ArrowLeft size={16} /><span className="hidden sm:inline">{tl('Back to home', 'হোমে ফিরুন')}</span></button>
        <BlogLink href="/blog" className="font-display text-lg font-bold text-slate-900 dark:text-white">{tl('Al Amin · Blog', 'আল আমিন · ব্লগ')}</BlogLink>
        {tools}
      </div>
    </header>
    <main className="gutter-x py-8 sm:py-12">{children}</main>
    <footer className="gutter-x border-t border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
      <div className="container-site flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
        <span>© {new Date().getFullYear()} Al Amin</span>
        <BlogLink href="/blog" className="hover:text-fuchsia-500">{tl('All articles', 'সব লেখা')}</BlogLink>
        <a href="/rss.xml" className="hover:text-fuchsia-500">RSS</a>
        <a href="/#contact" className="hover:text-fuchsia-500">{tl('Contact', 'যোগাযোগ')}</a>
      </div>
    </footer>
    {nav}
  </div>
);

const useQuery = () => {
  const read = () => new URLSearchParams(window.location.search);
  const [q, setQ] = useState(read);
  useEffect(() => { const on = () => setQ(read()); window.addEventListener('popstate', on); return () => window.removeEventListener('popstate', on); }, []);
  return q;
};

const counts = (posts: PostSummary[], key: (p: PostSummary) => string[]) => {
  const m = new Map<string, number>();
  posts.forEach(p => key(p).forEach(k => k && m.set(k, (m.get(k) || 0) + 1)));
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

/* ---------- sidebar widgets ---------- */
const AuthorCard = ({ compact = false }: { compact?: boolean }) => (
  <div className={`${card} overflow-hidden !p-0`}>
    <div className="h-16 bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-500" />
    <div className="-mt-9 px-5 pb-5">
      <img src={profileImg} alt={tl('Al Amin', 'আল আমিন', 'الأمين')} className="h-[4.5rem] w-[4.5rem] rounded-2xl border-4 border-white object-cover shadow-lg dark:border-[#12042b]" />
      <p className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">{tl('Al Amin', 'আল আমিন', 'الأمين')}</p>
      <p className="text-[13px] font-semibold text-fuchsia-600 dark:text-fuchsia-300">{tl('Hafez · Quran & Tajweed instructor · AI technologist', 'হাফেজ · কুরআন ও তাজবীদ শিক্ষক · এআই টেকনোলজিস্ট')}</p>
      {!compact && <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{tl('I teach Quran and Tajweed, and build websites, AI assistants and office systems. Here I write about what I have learned doing both.', 'আমি কুরআন ও তাজবীদ শেখাই, আর ওয়েবসাইট, এআই সহকারী ও অফিস সিস্টেম তৈরি করি। দুই কাজ থেকে যা শিখেছি, এখানে সেটাই লিখি।')}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <a href="/#teaching" className="rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-2 text-[13px] font-bold text-white shadow hover:opacity-90">{tl('Book a class', 'ক্লাস বুক করুন')}</a>
        <a href="/#contact" className="rounded-full border border-slate-200 px-4 py-2 text-[13px] font-bold text-slate-700 hover:border-fuchsia-400 dark:border-white/15 dark:text-slate-200">{tl('Work with me', 'কাজের জন্য যোগাযোগ')}</a>
      </div>
    </div>
  </div>
);

const SearchBox = ({ initial = '' }: { initial?: string }) => {
  const [v, setV] = useState(initial);
  useEffect(() => setV(initial), [initial]);
  return (
    <form role="search" onSubmit={e => { e.preventDefault(); navigate(v.trim() ? `/blog?q=${encodeURIComponent(v.trim())}` : '/blog'); }} className="relative">
      <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
      <input value={v} onChange={e => setV(e.target.value)} aria-label={tl('Search articles', 'লেখা খুঁজুন')} placeholder={tl('Search articles…', 'লেখা খুঁজুন…')} className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-fuchsia-400 dark:border-white/10 dark:bg-white/5 dark:text-white" />
    </form>
  );
};

const Recent = ({ posts, lang, exclude }: { posts: PostSummary[]; lang: Lang; exclude?: string }) => (
  <div className={card}>
    <h2 className={widgetTitle}><Clock size={15} className="text-fuchsia-500" />{tl('Recent posts', 'সাম্প্রতিক লেখা')}</h2>
    <ul className="space-y-4">
      {posts.filter(p => p.id !== exclude).slice(0, 5).map(p => (
        <li key={p.id}>
          <BlogLink href={`/blog/${p.slug}`} className="group flex gap-3">
            <Cover post={p} className="h-14 w-20 shrink-0 rounded-lg" />
            <span className="min-w-0">
              <span className="line-clamp-2 text-[13.5px] font-bold leading-snug text-slate-800 group-hover:text-fuchsia-600 dark:text-slate-100 dark:group-hover:text-fuchsia-300">{pick(p.title, lang)}</span>
              <span className="mt-1 block text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">{fmtDate(p.publishAt, lang === 'bn')}</span>
            </span>
          </BlogLink>
        </li>
      ))}
    </ul>
  </div>
);

const Categories = ({ posts, active }: { posts: PostSummary[]; active?: string }) => (
  <div className={card}>
    <h2 className={widgetTitle}><FolderOpen size={15} className="text-fuchsia-500" />{tl('Categories', 'ক্যাটাগরি')}</h2>
    <ul className="divide-y divide-slate-100 dark:divide-white/5">
      {counts(posts, p => [p.category]).map(([c, n]) => (
        <li key={c}>
          <BlogLink href={`/blog?category=${encodeURIComponent(c)}`} className={`group flex items-center justify-between py-2.5 text-sm font-semibold ${active === c ? 'text-fuchsia-600 dark:text-fuchsia-300' : 'text-slate-700 hover:text-fuchsia-600 dark:text-slate-200 dark:hover:text-fuchsia-300'}`}>
            <span className="inline-flex items-center gap-2"><ChevronRight size={14} className="text-fuchsia-400 transition-transform group-hover:translate-x-0.5" />{categoryLabel(c, getLang())}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11.5px] font-bold text-slate-500 dark:bg-white/5 dark:text-slate-400">{n}</span>
          </BlogLink>
        </li>
      ))}
    </ul>
  </div>
);

const Tags = ({ posts, active }: { posts: PostSummary[]; active?: string }) => (
  <div className={card}>
    <h2 className={widgetTitle}><Hash size={15} className="text-fuchsia-500" />{tl('Popular tags', 'জনপ্রিয় ট্যাগ')}</h2>
    <div className="flex flex-wrap gap-2">
      {counts(posts, p => p.tags).slice(0, 18).map(([t]) => (
        <BlogLink key={t} href={`/blog?tag=${encodeURIComponent(t)}`} className={`${chip} ${active === t ? '!border-fuchsia-400 !text-fuchsia-600 dark:!text-fuchsia-300' : ''}`}>#{tagLabel(t, getLang())}</BlogLink>
      ))}
    </div>
  </div>
);

const Toc = ({ items, active }: { items: { id: string; text: string; level: 2 | 3 }[]; active: string }) => (
  <nav aria-label={tl('On this page', 'এই লেখায়')}>
    <ul className="space-y-1 border-l border-slate-200 dark:border-white/10">
      {items.map(h => (
        <li key={h.id}>
          <a href={`#${h.id}`} onClick={e => { e.preventDefault(); document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); history.replaceState(null, '', `#${h.id}`); }}
            className={`-ml-px block border-l-2 py-1 text-[13.5px] leading-snug transition ${h.level === 3 ? 'pl-6' : 'pl-3.5'} ${active === h.id ? 'border-fuchsia-500 font-bold text-fuchsia-600 dark:text-fuchsia-300' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'}`}>{h.text}</a>
        </li>
      ))}
    </ul>
  </nav>
);

/** `top` comes first; `sticky` stays in view while the reader scrolls past the other widgets. */
const Sidebar = ({ posts, lang, exclude, category, tag, top, sticky }: { posts: PostSummary[]; lang: Lang; exclude?: string; category?: string; tag?: string; top?: React.ReactNode; sticky?: React.ReactNode }) => (
  <aside className="flex flex-col gap-6">
    {top}
    <Recent posts={posts} lang={lang} exclude={exclude} />
    <Categories posts={posts} active={category} />
    <Tags posts={posts} active={tag} />
    {sticky && <div className="hidden lg:sticky lg:top-24 lg:block">{sticky}</div>}
  </aside>
);

/* ---------- archive ---------- */
const PAGE = 8;
const Archive = ({ lang }: { lang: Lang }) => {
  const posts = useBlogPosts();
  const query = useQuery();
  const cat = query.get('category') || '';
  const tag = query.get('tag') || '';
  const q = (query.get('q') || '').toLowerCase();
  // Blog by business (?area=tutoring|service|portfolio|general, shared/areas.ts)
  const rawArea = query.get('area');
  const area = isArea(rawArea) ? rawArea : '';
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [cat, tag, q, area]);
  useEffect(() => {
    const prev = document.title;
    document.title = `${cat || tag ? `${cat ? categoryLabel(cat, getLang()) : '#' + tagLabel(tag, getLang())} · ` : ''}${tl('Blog', 'ব্লগ')} | ${tl('Al Amin', 'আল আমিন', 'الأمين')}`;
    return () => { document.title = prev; };
  }, [cat, tag, lang]);
  const all = posts || [];
  const filtered = all.filter(p => (!cat || p.category === cat) && (!tag || p.tags.includes(tag)) && (!area || areaOf(p) === area) &&
    (!q || `${p.title.en} ${p.title.bn} ${p.excerpt.en} ${p.excerpt.bn} ${p.tags.join(' ')} ${p.category}`.toLowerCase().includes(q)));
  const filtering = !!(cat || tag || q || area);
  const areas = AREAS.filter(a => all.some(p => areaOf(p) === a));
  const featured = !filtering ? (all.find(p => p.featured) || all[0]) : undefined;
  const list = filtered.filter(p => p !== featured);
  const cats = counts(all, p => [p.category]).map(([c]) => c);
  const heading = (area && !cat && !tag && !q && pickL(AREA_LABEL[area])) || (cat && categoryLabel(cat, getLang())) || (tag ? `#${tagLabel(tag, getLang())}` : q ? `${tl('Search', 'খোঁজ')}: “${query.get('q')}”` : tl('Blog', 'ব্লগ'));

  return (
    <div className="container-site">
      <nav aria-label={tl('Breadcrumb', 'পথনির্দেশ', 'مسار التنقل')} className="mb-4 flex items-center gap-1.5 text-[13px] font-semibold text-slate-500 dark:text-slate-400">
        <a href="/" className="hover:text-fuchsia-500">{tl('Home', 'হোম')}</a><ChevronRight size={13} />
        <BlogLink href="/blog" className="hover:text-fuchsia-500">{tl('Blog', 'ব্লগ')}</BlogLink>
        {filtering && <><ChevronRight size={13} /><span className="text-slate-700 dark:text-slate-200">{heading}</span></>}
      </nav>
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-8 dark:border-white/10 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-[clamp(2rem,1.5rem+2vw,3rem)] font-bold leading-tight text-slate-900 dark:text-white">{heading}</h1>
          <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">{filtering
            ? tl(`${filtered.length} article${filtered.length === 1 ? '' : 's'}`, `${bnDigits(String(filtered.length))}টি লেখা`, `عدد المقالات: ${filtered.length}`)
            : tl('Practical writing on Quran and Tajweed, Islamic teaching, AI, web development, marketing and office operations.', 'কুরআন ও তাজবীদ, ইসলামী শিক্ষা, এআই, ওয়েব ডেভেলপমেন্ট, মার্কেটিং আর অফিস পরিচালনা নিয়ে কাজের লেখা।')}</p>
        </div>
        <div className="w-full lg:w-80"><SearchBox initial={query.get('q') || ''} /></div>
      </div>
      {areas.length > 1 && (
        <div className="-mx-1 mt-6 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={tl('Business', 'বিভাগ', 'المجال')} data-testid="blog-areas">
          {(['', ...areas] as const).map(a => (
            <BlogLink key={a || 'every'} href={a ? `/blog?area=${a}` : '/blog'}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-bold uppercase tracking-wider transition ${area === a ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-500 hover:text-fuchsia-600 dark:text-slate-400 dark:hover:text-fuchsia-300'}`}>{a ? pickL(AREA_LABEL[a]) : tl('Every business', 'সব বিভাগ', 'كل المجالات')}</BlogLink>
          ))}
        </div>
      )}
      {cats.length > 0 && (
        <div className="-mx-1 mt-6 flex gap-2 overflow-x-auto px-1 pb-1">
          {['', ...cats].map(c => (
            <BlogLink key={c || 'all'} href={c ? `/blog?category=${encodeURIComponent(c)}` : '/blog'}
              className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-bold transition ${cat === c && !tag && !q ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow' : 'border border-slate-200 text-slate-600 hover:border-fuchsia-400 dark:border-white/10 dark:text-slate-300'}`}>{c ? categoryLabel(c, getLang()) : tl('All', 'সব')}</BlogLink>
          ))}
        </div>
      )}

      {!posts ? <p className="mt-10 text-slate-500">{tl('Loading…', 'লোড হচ্ছে…')}</p> : (
        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div>
            {featured && (
              <BlogLink href={`/blog/${featured.slug}`} className="group mb-8 grid overflow-hidden rounded-3xl border border-slate-200 bg-white/80 shadow-lg transition-all hover:border-fuchsia-300 dark:border-white/10 dark:bg-[#12042b]/70 dark:hover:border-fuchsia-500/40 md:grid-cols-[1.15fr_1fr]">
                <Cover post={featured} className="aspect-[16/9] md:aspect-auto md:min-h-[17rem]" />
                <div className="flex flex-col justify-center gap-3 p-6 sm:p-7">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1 text-[12px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300"><Sparkles size={13} />{tl('Featured', 'বিশেষ লেখা')}</span>
                  <h2 className="font-display text-2xl font-bold leading-tight text-slate-900 group-hover:text-fuchsia-600 dark:text-white dark:group-hover:text-fuchsia-300">{pick(featured.title, lang)}</h2>
                  <p className="line-clamp-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">{pick(featured.excerpt, lang)}</p>
                  <Meta post={featured} bn={lang === 'bn'} />
                </div>
              </BlogLink>
            )}
            {list.length ? (
              <>
                <div className="grid gap-6 sm:grid-cols-2">{list.slice(0, shown).map(p => <PostCard key={p.id} post={p} lang={lang} />)}</div>
                {list.length > shown && (
                  <div className="mt-8 text-center">
                    <button type="button" onClick={() => setShown(n => n + PAGE)} className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300 px-6 py-2.5 text-sm font-bold text-fuchsia-700 transition hover:bg-fuchsia-50 dark:border-fuchsia-500/40 dark:text-fuchsia-200 dark:hover:bg-fuchsia-500/10">{tl('Load more articles', 'আরও লেখা দেখুন')}</button>
                  </div>
                )}
              </>
            ) : !featured && <p className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500 dark:border-white/10 dark:text-slate-400">{tl('No articles found.', 'কোনো লেখা পাওয়া যায়নি।')} <BlogLink href="/blog" className="font-bold text-fuchsia-600 hover:underline">{tl('See all', 'সব দেখুন')}</BlogLink></p>}
          </div>
          <Sidebar posts={all} lang={lang} category={cat} tag={tag} top={<AuthorCard />} />
        </div>
      )}
    </div>
  );
};

/* ---------- article ---------- */
const useActiveHeading = (ids: string[]) => {
  const [active, setActive] = useState('');
  useEffect(() => {
    if (!ids.length) return;
    const els = ids.map(id => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(entries => {
      const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis) setActive(vis.target.id);
    }, { rootMargin: '-80px 0px -70% 0px' });
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [ids.join('|')]);
  return active;
};

const Progress = () => {
  const [p, setP] = useState(0);
  useEffect(() => {
    const on = () => { const el = document.getElementById('article-body'); if (!el) return; const r = el.getBoundingClientRect(); const total = r.height - window.innerHeight * 0.6; setP(Math.max(0, Math.min(1, -r.top / Math.max(1, total)))); };
    on(); window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
  }, []);
  return <div className="fixed inset-x-0 top-0 z-50 h-1 bg-transparent"><div className="h-full bg-gradient-to-r from-purple-600 via-fuchsia-500 to-pink-500 transition-[width] duration-150" style={{ width: `${p * 100}%` }} /></div>;
};

const setMeta = (name: string, content: string) => {
  let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) { el = document.createElement('meta'); el.name = name; document.head.appendChild(el); }
  el.content = content;
};

const Article = ({ slug, lang }: { slug: string; lang: Lang }) => {
  const bn = lang === 'bn';
  const [post, setPost] = useState<BlogPost | null | 'missing'>(null);
  const all = useBlogPosts();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setPost(null);
    getJson<{ post: BlogPost }>(`/api/blog?action=post&slug=${encodeURIComponent(slug)}`).then(r => setPost(r.post)).catch(() => setPost('missing'));
  }, [slug]);
  useEffect(() => {
    if (!post || post === 'missing') return;
    const prev = document.title;
    document.title = `${pick(post.title, lang)} | ${tl('Al Amin', 'আল আমিন', 'الأمين')}`;
    setMeta('description', pick(post.excerpt, lang));
    return () => { document.title = prev; };
  }, [post, lang]);
  const body = post && post !== 'missing' ? pick(post.body, lang) : '';
  const toc = useMemo(() => headingsOf(body), [body]);
  const active = useActiveHeading(toc.map(t => t.id));
  // After the article renders, honour a #section in the address
  useEffect(() => { if (body && window.location.hash) setTimeout(() => document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView(), 50); }, [body]);

  if (post === null) return (
    <div className="container-site animate-pulse space-y-4">
      <div className="h-4 w-40 rounded bg-slate-200 dark:bg-white/10" /><div className="h-10 w-3/4 rounded bg-slate-200 dark:bg-white/10" /><div className="aspect-[16/9] w-full max-w-3xl rounded-3xl bg-slate-200 dark:bg-white/10" />
    </div>
  );
  if (post === 'missing') return (
    <div className="container-site py-10 text-center">
      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{tl('Article not found', 'লেখাটি পাওয়া যায়নি')}</h1>
      <BlogLink href="/blog" className="mt-4 inline-block font-bold text-fuchsia-600 hover:underline">{tl('See all articles', 'সব লেখা দেখুন')}</BlogLink>
    </div>
  );
  // The article may fall back to another language: keep its own reading direction
  const shown = post.body[lang]?.trim() ? lang : lang === 'ar' ? (post.body.en?.trim() ? 'en' : 'bn') : lang === 'en' ? 'bn' : 'en';
  const url = `${window.location.origin}/blog/${post.slug}`;
  const posts = all || [];
  const idx = posts.findIndex(p => p.id === post.id);
  const newer = idx > 0 ? posts[idx - 1] : undefined;
  const older = idx >= 0 && idx < posts.length - 1 ? posts[idx + 1] : undefined;
  const related = posts.filter(p => p.id !== post.id)
    .map(p => ({ p, score: (p.category === post.category ? 3 : 0) + p.tags.filter(t => post.tags.includes(t)).length }))
    .filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map(x => x.p);
  const title = pick(post.title, lang);
  const share = [
    { label: 'WhatsApp', icon: <MessageCircle size={15} />, href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}` },
    { label: 'Facebook', icon: <Facebook size={15} />, href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
    { label: 'LinkedIn', icon: <Linkedin size={15} />, href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}` },
    { label: 'X', icon: <Twitter size={15} />, href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}` },
  ];
  const updated = post.updatedAt && post.updatedAt.slice(0, 10) > post.publishAt.slice(0, 10);

  return (
    <>
      <Progress />
      <div className="container-site">
        <nav aria-label={tl('Breadcrumb', 'পথনির্দেশ', 'مسار التنقل')} className="mb-6 flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-slate-500 dark:text-slate-400">
          <a href="/" className="hover:text-fuchsia-500">{tl('Home', 'হোম')}</a><ChevronRight size={13} />
          <BlogLink href="/blog" className="hover:text-fuchsia-500">{tl('Blog', 'ব্লগ')}</BlogLink>
          {post.category && <><ChevronRight size={13} /><BlogLink href={`/blog?category=${encodeURIComponent(post.category)}`} className="hover:text-fuchsia-500">{categoryLabel(post.category, getLang())}</BlogLink></>}
        </nav>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <article className="min-w-0" dir={shown === 'ar' ? 'rtl' : 'ltr'} lang={shown}>
            <header>
              {post.category && <BlogLink href={`/blog?category=${encodeURIComponent(post.category)}`} className="inline-block rounded-full bg-fuchsia-500/10 px-3 py-1 text-[12.5px] font-bold uppercase tracking-wider text-fuchsia-600 dark:text-fuchsia-300">{categoryLabel(post.category, getLang())}</BlogLink>}
              <h1 className="mt-4 font-display text-[clamp(1.9rem,1.35rem+2.2vw,3rem)] font-bold leading-[1.15] text-slate-900 dark:text-white">{title}</h1>
              {pick(post.excerpt, lang) && <p className="mt-4 text-lg leading-relaxed text-slate-600 dark:text-slate-300">{pick(post.excerpt, lang)}</p>}
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-slate-200 py-4 text-[13px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                <span className="flex items-center gap-2.5"><img src={profileImg} alt="" className="h-9 w-9 rounded-full object-cover" /><span><span className="block font-bold text-slate-800 dark:text-slate-100">{post.author}</span><span>{tl('Hafez · Educator · AI technologist', 'হাফেজ · শিক্ষক · এআই টেকনোলজিস্ট')}</span></span></span>
                <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />{fmtDate(post.publishAt, bn)}</span>
                {updated && <span className="inline-flex items-center gap-1.5">{tl('Updated', 'হালনাগাদ')} {fmtDate(post.updatedAt, bn)}</span>}
                <span className="inline-flex items-center gap-1.5"><Clock size={14} />{readLabel(readingMinutes(body), bn)}</span>
              </div>
            </header>
            {post.cover && <img src={post.cover} alt={title} className="mt-8 aspect-[1200/630] w-full rounded-3xl border border-slate-200 object-cover dark:border-white/10" />}
            {toc.length > 2 && (
              <details className="mt-8 rounded-2xl border border-slate-200 bg-white/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                <summary className="flex cursor-pointer items-center gap-2 font-bold text-slate-800 dark:text-slate-100"><ListOrdered size={16} className="text-fuchsia-500" />{tl('In this article', 'এই লেখায় যা আছে')}</summary>
                <div className="mt-3"><Toc items={toc} active={active} /></div>
              </details>
            )}
            <div id="article-body" className="prose-blog mt-10 [&_h2]:scroll-mt-24 [&_h3]:scroll-mt-24" dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }} />
            {post.tags.length > 0 && <div className="mt-10 flex flex-wrap items-center gap-2"><Tag size={14} className="text-slate-400" />{post.tags.map(t => <BlogLink key={t} href={`/blog?tag=${encodeURIComponent(t)}`} className={chip}>#{tagLabel(t, getLang())}</BlogLink>)}</div>}
            <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-6 dark:border-white/10">
              <span className="mr-1 text-sm font-bold text-slate-700 dark:text-slate-200">{tl('Share:', 'শেয়ার করুন:')}</span>
              {share.map(s => <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-[13px] font-semibold text-slate-600 hover:border-fuchsia-400 dark:border-white/10 dark:text-slate-300">{s.icon}{s.label}</a>)}
              <button type="button" onClick={() => navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-[13px] font-semibold text-slate-600 hover:border-fuchsia-400 dark:border-white/10 dark:text-slate-300">{copied ? <Copy size={15} /> : <Link2 size={15} />}{copied ? tl('Copied', 'কপি হয়েছে') : tl('Copy link', 'লিংক কপি')}</button>
            </div>
            <div className="mt-10"><AuthorCard /></div>
            {(newer || older) && (
              <nav className="mt-10 grid gap-4 sm:grid-cols-2" aria-label={tl('More articles', 'আরও লেখা')}>
                {older ? <BlogLink href={`/blog/${older.slug}`} className={`${card} group block`}><span className="text-[12px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">← {tl('Previous', 'আগের লেখা')}</span><span className="mt-1.5 block font-bold leading-snug text-slate-800 group-hover:text-fuchsia-600 dark:text-slate-100 dark:group-hover:text-fuchsia-300">{pick(older.title, lang)}</span></BlogLink> : <span />}
                {newer && <BlogLink href={`/blog/${newer.slug}`} className={`${card} group block text-right`}><span className="text-[12px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tl('Next', 'পরের লেখা')} →</span><span className="mt-1.5 block font-bold leading-snug text-slate-800 group-hover:text-fuchsia-600 dark:text-slate-100 dark:group-hover:text-fuchsia-300">{pick(newer.title, lang)}</span></BlogLink>}
              </nav>
            )}
          </article>
          <Sidebar posts={posts} lang={lang} exclude={post.id} category={post.category}
            sticky={toc.length > 2 ? <div className={card}><h2 className={widgetTitle}><BookOpen size={15} className="text-fuchsia-500" />{tl('On this page', 'এই লেখায়')}</h2><Toc items={toc} active={active} /><a href="/#contact" className="mt-5 block rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-3 text-center text-[13px] font-bold text-white shadow hover:opacity-90">{tl('Have a question? Get in touch', 'প্রশ্ন আছে? যোগাযোগ করুন')}</a></div> : undefined} />
        </div>
        {related.length > 0 && (
          <section className="mt-16 border-t border-slate-200 pt-10 dark:border-white/10">
            <h2 className="mb-6 font-display text-2xl font-bold text-slate-900 dark:text-white">{tl('Keep reading', 'আরও পড়ুন')}</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{related.map(p => <PostCard key={p.id} post={p} lang={lang} />)}</div>
          </section>
        )}
      </div>
    </>
  );
};

export const BlogPage = ({ route, lang, exit, tools, nav }: { route: string; lang: Lang; exit: () => void; tools: React.ReactNode; nav?: React.ReactNode }) => {
  const slug = decodeURIComponent(route.replace(/^#blog\/?/, '')).toLowerCase();
  return <Shell lang={lang} exit={exit} tools={tools} nav={nav}>{!slug || slug === 'all' ? <Archive lang={lang} /> : <Article key={slug} slug={slug} lang={lang} />}</Shell>;
};
