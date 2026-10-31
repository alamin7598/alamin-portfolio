import React, { useEffect, useMemo, useState } from 'react';
import { fontClass, getLang, localeOf, tl } from '../i18n';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, CalendarDays, Clock, Copy, Facebook, Link2, MessageCircle, Newspaper, Search, Sparkles, Tag } from 'lucide-react';
import type { Lang } from '../data/siteData';
import { pick, readingMinutes, type BlogPost, type PostSummary } from '../../shared/blog';

/* ---------- markdown → safe HTML (everything is escaped; only known tags are produced) ---------- */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const safeUrl = (u: string) => (/^(https?:\/\/|\/(?!\/)|#|mailto:)/i.test(u) && !/[\s"'<>`]/.test(u) ? u : '');
const ytId = (u: string) => u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&(?:amp;)?)?v=|shorts\/|embed\/|live\/))([\w-]{11})/)?.[1] || '';

const inline = (raw: string) =>
  raw.split(/(`[^`\n]+`)/).map(part => {
    if (/^`[^`]+`$/.test(part)) return `<code>${esc(part.slice(1, -1))}</code>`;
    return esc(part)
      .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, u) => (safeUrl(u) ? `<img src="${u}" alt="${alt}" loading="lazy" />` : alt))
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, u) => {
        const url = safeUrl(u);
        if (!url) return text;
        return /^https?:/i.test(url) ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>` : `<a href="${url}">${text}</a>`;
      })
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
      .replace(/~~([^~]+)~~/g, '<del>$1</del>');
  }).join('');

export const renderMarkdown = (md: string): string => {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let para: string[] = [];
  const flush = () => { if (para.length) { out.push(`<p>${para.map(inline).join('<br />')}</p>`); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trim();
    if (t.startsWith('```')) {
      flush();
      const code: string[] = [];
      while (++i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      continue;
    }
    if (!t) { flush(); continue; }
    const h = t.match(/^(#{1,4})\s+(.*)$/);
    if (h) { flush(); const n = Math.min(4, h[1].length + 1); out.push(`<h${n}>${inline(h[2])}</h${n}>`); continue; }
    if (/^(-{3,}|\*{3,})$/.test(t)) { flush(); out.push('<hr />'); continue; }
    const yt = /^https?:\/\/\S+$/.test(t) ? ytId(t) : '';
    if (yt) { flush(); out.push(`<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/${yt}" title="YouTube video" loading="lazy" allowfullscreen allow="encrypted-media; picture-in-picture"></iframe></div>`); continue; }
    const img = t.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (img && safeUrl(img[2])) { flush(); out.push(`<figure><img src="${esc(img[2])}" alt="${esc(img[1])}" loading="lazy" />${img[1] ? `<figcaption>${esc(img[1])}</figcaption>` : ''}</figure>`); continue; }
    if (t.startsWith('>')) {
      flush();
      const q: string[] = [];
      for (; i < lines.length && lines[i].trim().startsWith('>'); i++) q.push(lines[i].trim().replace(/^>\s?/, ''));
      i--;
      out.push(`<blockquote>${q.map(inline).join('<br />')}</blockquote>`);
      continue;
    }
    const ul = /^\s*[-*+]\s+/, ol = /^\s*\d+[.)]\s+/;
    if (ul.test(line) || ol.test(line)) {
      flush();
      const re = ul.test(line) ? ul : ol;
      const items: string[] = [];
      for (; i < lines.length && re.test(lines[i]); i++) items.push(`<li>${inline(lines[i].replace(re, ''))}</li>`);
      i--;
      out.push(re === ul ? `<ul>${items.join('')}</ul>` : `<ol>${items.join('')}</ol>`);
      continue;
    }
    para.push(t);
  }
  flush();
  return out.join('\n');
};

/* ---------- data ---------- */
const getJson = async <T,>(url: string): Promise<T> => {
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((j as any).error || 'Request failed'), { status: r.status });
  return j as T;
};

export const useBlogPosts = () => {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  useEffect(() => { getJson<{ posts: PostSummary[] }>('/api/blog?action=list').then(r => setPosts(r.posts)).catch(() => setPosts([])); }, []);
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
      ? <img src={post.cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
      : <div className="absolute inset-0" style={{ background: fallbackCover(post.slug) }}><Newspaper className="absolute bottom-4 right-4 h-10 w-10 text-white/30" /></div>}
  </div>
);

const Meta = ({ post, bn }: { post: PostSummary; bn: boolean }) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] font-semibold text-slate-500 dark:text-slate-400">
    {post.category && <span className="rounded-full bg-fuchsia-500/10 px-2.5 py-0.5 text-fuchsia-600 dark:text-fuchsia-300">{tl(post.category, post.category)}</span>}
    <span className="inline-flex items-center gap-1"><CalendarDays size={12} />{fmtDate(post.publishAt, bn)}</span>
    <span className="inline-flex items-center gap-1"><Clock size={12} />{readLabel(post.readMin, bn)}</span>
  </div>
);

const PostCard = ({ post, lang }: { post: PostSummary; lang: Lang }) => {
  const bn = lang === 'bn';
  return (
    <a href={`#blog/${post.slug}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/80 shadow-sm transition-all hover:-translate-y-1 hover:border-fuchsia-300 hover:shadow-xl hover:shadow-fuchsia-900/10 dark:border-white/10 dark:bg-[#12042b]/70 dark:hover:border-fuchsia-500/40">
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
            <motion.a initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} href={`#blog/${featured.slug}`}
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
              <a href="#blog/all" className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300 px-5 py-2.5 text-sm font-bold text-fuchsia-700 transition hover:bg-fuchsia-50 dark:border-fuchsia-500/40 dark:text-fuchsia-200 dark:hover:bg-fuchsia-500/10">
                <Newspaper size={16} />{tl('View all articles', 'সব লেখা দেখুন')}
              </a>
            </div>
          </>
        )}
      </div>
    </section>
  );
};

/* ---------- full-page views: #blog/all and #blog/<slug> ---------- */
const Shell = ({ lang, exit, tools, children }: { lang: Lang; exit: () => void; tools: React.ReactNode; children: React.ReactNode }) => (
  <div className={`min-h-screen ${fontClass(lang)}`}>
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-white/10 dark:bg-[#07011a]/85">
      <div className="container-site gutter-x !max-w-[calc(var(--container)_+_2_*_var(--gutter))] flex h-16 items-center justify-between gap-3">
        <button type="button" onClick={exit} className="inline-flex items-center gap-2 text-sm font-bold text-fuchsia-700 hover:underline dark:text-fuchsia-300"><ArrowLeft size={16} />{tl('Back to home', 'হোমে ফিরুন')}</button>
        <a href="#blog/all" className="font-display text-lg font-bold text-slate-900 dark:text-white">{tl('Al Amin · Blog', 'আল আমিন · ব্লগ')}</a>
        {tools}
      </div>
    </header>
    <main className="gutter-x py-10 sm:py-14">{children}</main>
  </div>
);

const Archive = ({ lang }: { lang: Lang }) => {
  const bn = lang === 'bn';
  const posts = useBlogPosts();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const cats = useMemo(() => [...new Set((posts || []).map(p => p.category).filter(Boolean))], [posts]);
  const list = (posts || []).filter(p => (!cat || p.category === cat) && (!q || `${p.title.en} ${p.title.bn} ${p.excerpt.en} ${p.excerpt.bn} ${p.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="container-site">
      <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">{tl('All articles', 'সব লেখা')}</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">{tl('Writing on Quran learning, technology, AI and experience.', 'কুরআন শিক্ষা, প্রযুক্তি, এআই ও অভিজ্ঞতা নিয়ে লেখা।')}</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder={tl('Search articles…', 'খুঁজুন…')} className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-fuchsia-400 dark:border-white/10 dark:bg-white/5 dark:text-white" />
        </label>
        {cats.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {['', ...cats].map(c => (
              <button key={c || 'all'} type="button" onClick={() => setCat(c)} className={`rounded-full px-3.5 py-1.5 text-[13px] font-bold transition ${cat === c ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white' : 'border border-slate-200 text-slate-600 hover:border-fuchsia-400 dark:border-white/10 dark:text-slate-300'}`}>{c ? tl(c, c) : tl('All', 'সব')}</button>
            ))}
          </div>
        )}
      </div>
      {!posts ? <p className="mt-10 text-slate-500">{tl('Loading…', 'লোড হচ্ছে…')}</p>
        : list.length ? <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{list.map(p => <PostCard key={p.id} post={p} lang={lang} />)}</div>
        : <p className="mt-10 text-slate-500 dark:text-slate-400">{tl('No articles found.', 'কোনো লেখা পাওয়া যায়নি।')}</p>}
    </div>
  );
};

const Article = ({ slug, lang }: { slug: string; lang: Lang }) => {
  const bn = lang === 'bn';
  const [post, setPost] = useState<BlogPost | null | 'missing'>(null);
  const all = useBlogPosts();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setPost(null);
    getJson<{ post: BlogPost }>(`/api/blog?action=post&slug=${encodeURIComponent(slug)}`).then(r => setPost(r.post)).catch(() => setPost('missing'));
    window.scrollTo(0, 0);
  }, [slug]);
  useEffect(() => {
    if (!post || post === 'missing') return;
    const prev = document.title;
    document.title = `${pick(post.title, lang)} | Al Amin`;
    return () => { document.title = prev; };
  }, [post, lang]);

  if (post === null) return <p className="container-site text-slate-500">{tl('Loading…', 'লোড হচ্ছে…')}</p>;
  if (post === 'missing') return (
    <div className="container-site text-center">
      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{tl('Article not found', 'লেখাটি পাওয়া যায়নি')}</h1>
      <a href="#blog/all" className="mt-4 inline-block font-bold text-fuchsia-600 hover:underline">{tl('See all articles', 'সব লেখা দেখুন')}</a>
    </div>
  );
  const body = pick(post.body, lang);
  // The article may fall back to another language: keep its own reading direction
  const shown = post.body[lang]?.trim() ? lang : lang === 'ar' ? (post.body.en?.trim() ? 'en' : 'bn') : lang === 'en' ? 'bn' : 'en';
  const url = `${window.location.origin}/#blog/${post.slug}`;
  const related = (all || []).filter(p => p.id !== post.id && (p.category === post.category || p.tags.some(t => post.tags.includes(t)))).slice(0, 3);
  const share = [
    { label: 'WhatsApp', icon: <MessageCircle size={15} />, href: `https://wa.me/?text=${encodeURIComponent(`${pick(post.title, lang)} ${url}`)}` },
    { label: 'Facebook', icon: <Facebook size={15} />, href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
  ];
  return (
    <article className="mx-auto max-w-3xl" dir={shown === 'ar' ? 'rtl' : 'ltr'} lang={shown}>
      <div className="mb-4"><Meta post={{ ...post, readMin: readingMinutes(body) }} bn={bn} /></div>
      <h1 className="font-display text-[clamp(1.9rem,1.4rem+2vw,2.9rem)] font-bold leading-tight text-slate-900 dark:text-white">{pick(post.title, lang)}</h1>
      {pick(post.excerpt, lang) && <p className="mt-4 text-lg leading-relaxed text-slate-600 dark:text-slate-300">{pick(post.excerpt, lang)}</p>}
      <div className="mt-5 flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400"><span className="font-semibold text-slate-700 dark:text-slate-200">{post.author}</span></div>
      {post.cover && <img src={post.cover} alt="" className="mt-8 w-full rounded-3xl border border-slate-200 object-cover dark:border-white/10" />}
      <div className="prose-blog mt-10" dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }} />
      {post.tags.length > 0 && <div className="mt-10 flex flex-wrap items-center gap-2">{post.tags.map(t => <span key={t} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-[12.5px] font-semibold text-slate-600 dark:bg-white/5 dark:text-slate-300"><Tag size={11} />{t}</span>)}</div>}
      <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-6 dark:border-white/10">
        <span className="mr-1 text-sm font-bold text-slate-700 dark:text-slate-200">{tl('Share:', 'শেয়ার করুন:')}</span>
        {share.map(s => <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-[13px] font-semibold text-slate-600 hover:border-fuchsia-400 dark:border-white/10 dark:text-slate-300">{s.icon}{s.label}</a>)}
        <button type="button" onClick={() => navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-[13px] font-semibold text-slate-600 hover:border-fuchsia-400 dark:border-white/10 dark:text-slate-300">{copied ? <Copy size={15} /> : <Link2 size={15} />}{copied ? (tl('Copied', 'কপি হয়েছে')) : (tl('Copy link', 'লিংক কপি'))}</button>
      </div>
      {related.length > 0 && (
        <div className="mt-14">
          <h2 className="mb-5 font-display text-xl font-bold text-slate-900 dark:text-white">{tl('Keep reading', 'আরও পড়ুন')}</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{related.map(p => <PostCard key={p.id} post={p} lang={lang} />)}</div>
        </div>
      )}
    </article>
  );
};

export const BlogPage = ({ route, lang, exit, tools }: { route: string; lang: Lang; exit: () => void; tools: React.ReactNode }) => {
  const slug = decodeURIComponent(route.replace(/^#blog\/?/, ''));
  return <Shell lang={lang} exit={exit} tools={tools}>{!slug || slug === 'all' ? <Archive lang={lang} /> : <Article slug={slug} lang={lang} />}</Shell>;
};
