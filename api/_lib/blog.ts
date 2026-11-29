import { queueSocialPost } from './social.js';
import { createHash, randomBytes } from 'node:crypto';
import { ConflictError, createDoc, deleteDoc, getDoc, getDocCached, getDocForUpdate, putDoc } from './store.js';
import { HttpError } from './http.js';
import { safeEqual } from './auth.js';
import { readingMinutes, type BlogPost, type PostSummary } from '../../shared/blog.js';
import { BLOG_AR } from './blog-ar.js';
import { inferArea, isArea } from '../../shared/areas.js';

/**
 * Posts are stored one per document (posts can be long), plus a small index of summaries
 * that the public list and the dashboard read in a single request.
 */
const INDEX = 'blog/index.json';
const postPath = (id: string) => `blog/posts/${id}.json`;
const KEY = 'private/blog-key.json';
type Index = { posts: PostSummary[] };

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
const bi = (v: any, max: number) => {
  const ar = clean(v?.ar, max);
  return { en: clean(v?.en, max), bn: clean(v?.bn, max), ...(ar ? { ar } : {}) };
};
export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ঀ-৿]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const okUrl = (u: string) => !u || /^https:\/\//i.test(u) || /^\/api\/gallery\?id=[a-f0-9]{24}$/.test(u);

// Plain-text summary from the first lines of the article (links keep their text; urls, images, code and tags dropped)
const auto = (md: string) => md
  .replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/<[^>]*>/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '').replace(/[*_`~]/g, '')
  .replace(/\s+/g, ' ').trim().slice(0, 220);

const summary = (p: BlogPost): PostSummary => {
  const { body, ...rest } = p;
  const arEx = p.excerpt.ar || (body.ar ? auto(body.ar) : '');
  const excerpt = { en: p.excerpt.en || auto(body.en), bn: p.excerpt.bn || auto(body.bn), ...(arEx ? { ar: arEx } : {}) };
  return { ...rest, excerpt, readMin: readingMinutes(body.en || body.bn) };
};

/** Adds the bundled Arabic (see blog-ar.ts) to a post that has no Arabic of its own. */
const withAr = <T extends { slug: string; title: BlogPost['title']; excerpt: BlogPost['excerpt']; body?: BlogPost['body'] }>(p: T): T => {
  const t = BLOG_AR[p.slug];
  if (!t || p.title.ar?.trim()) return p;
  return {
    ...p,
    title: { ...p.title, ar: t.title },
    excerpt: { ...p.excerpt, ar: p.excerpt.ar || t.excerpt },
    ...(p.body ? { body: { ...p.body, ar: p.body.ar || t.body } } : {}),
  };
};

export const loadIndex = async (): Promise<PostSummary[]> => ((await getDoc<Index>(INDEX))?.data.posts || []).map(withAr);
export const loadPost = async (id: string) => {
  if (!/^p_[a-z0-9]{8,20}$/.test(id)) return null;
  const post = (await getDoc<BlogPost>(postPath(id)))?.data;
  return post ? withAr(post) : null;
};
/** Visitor-facing reads (blog pages, sitemap, RSS) share a short cache; the dashboard uses the fresh ones above. */
export const loadPublicIndex = async (): Promise<PostSummary[]> => ((await getDocCached<Index>(INDEX, 15_000))?.data.posts || []).map(withAr);
export const loadPublicPost = async (id: string) => {
  if (!/^p_[a-z0-9]{8,20}$/.test(id)) return null;
  const post = (await getDocCached<BlogPost>(postPath(id), 15_000))?.data;
  return post ? withAr(post) : null;
};

/**
 * For the dashboard: the stored post, or, if only its list entry survived (its file is gone),
 * that entry with an empty body, so the owner can still open, re-save or delete it.
 */
export const loadPostForEdit = async (id: string): Promise<BlogPost | null> => {
  const post = await loadPost(id);
  if (post) return post;
  const hit = (await loadIndex()).find(p => p.id === id);
  if (!hit) return null;
  const { readMin: _readMin, ...rest } = hit;
  return { ...rest, body: { en: '', bn: '' } };
};

/** Compare-and-set update of the index so two saves at once never drop a post. */
const updateIndex = async (fn: (posts: PostSummary[]) => PostSummary[]) => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<Index>(INDEX);
    const posts = fn(cur?.data.posts || []).sort((a, b) => b.publishAt.localeCompare(a.publishAt));
    try {
      if (cur) await putDoc(INDEX, { posts }, { ifMatch: cur.etag });
      else await createDoc(INDEX, { posts });
      return;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 40 + Math.random() * 120)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/** Validate and store a post. `input.id` updates an existing post; otherwise a new one is created. */
export const savePost = async (input: any, source: BlogPost['source']): Promise<BlogPost> => {
  const now = new Date().toISOString();
  const existing = input?.id ? await loadPostForEdit(String(input.id)) : null;
  if (input?.id && !existing) throw new HttpError(404, 'Post not found', 'not_found');

  const title = bi(input?.title, 160);
  if (!title.en && !title.bn && !title.ar) throw new HttpError(400, 'Give the post a title.', 'no_title');
  const body = bi(input?.body, 60_000);
  const excerptIn = bi(input?.excerpt, 320);
  const excerpt = excerptIn; // left empty, lists fill it from the article (see summary)
  const cover = clean(input?.cover, 400);
  if (!okUrl(cover)) throw new HttpError(400, 'Cover must be an uploaded image or an https link.', 'bad_cover');
  const publishAt = Date.parse(String(input?.publishAt || '')) ? new Date(String(input.publishAt)).toISOString() : existing?.publishAt || now;

  const index = await loadIndex();
  let slug = slugify(clean(input?.slug, 80) || title.en || title.bn) || 'post';
  const taken = new Set(index.filter(p => p.id !== existing?.id).map(p => p.slug));
  for (let n = 2; taken.has(slug); n++) slug = `${slug.replace(/-\d+$/, '')}-${n}`;

  const post: BlogPost = {
    id: existing?.id || 'p_' + randomBytes(6).toString('hex'),
    slug,
    status: input?.status === 'published' ? 'published' : 'draft',
    publishAt,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    title, excerpt, body, cover,
    category: clean(input?.category, 40),
    tags: (Array.isArray(input?.tags) ? input.tags : String(input?.tags || '').split(','))
      .map((t: unknown) => clean(t, 30)).filter(Boolean).slice(0, 12),
    featured: !!input?.featured,
    author: clean(input?.author, 60) || existing?.author || 'Al Amin',
    source: existing?.source || source,
    // Blog & media by business (shared/areas.ts): chosen in the editor, else worked out from the category.
    area: isArea(input?.area) ? input.area : inferArea(input?.category),
  };
  await putDoc(postPath(post.id), post);
  await updateIndex(posts => [...posts.filter(p => p.id !== post.id), summary(post)]);
  // Settings → Integrations → Social posting: a newly published article goes to the Facebook Page once (off unless set up)
  if (post.status === 'published' && existing?.status !== 'published') queueSocialPost(post);
  return post;
};

export const removePost = async (id: string) => {
  if (!(await loadPostForEdit(id))) throw new HttpError(404, 'Post not found', 'not_found');
  // Take it off the list first: if deleting the file then fails, nothing visible is left behind.
  await updateIndex(posts => posts.filter(p => p.id !== id));
  await deleteDoc(postPath(id));
};

/* ---------- API key for automated posting (stored as a hash; the key is shown once) ---------- */
const hash = (k: string) => createHash('sha256').update(k).digest('hex');

export const newApiKey = async () => {
  const key = 'blog_' + randomBytes(24).toString('base64url');
  await putDoc(KEY, { hash: hash(key), createdAt: new Date().toISOString() });
  return key;
};
export const revokeApiKey = () => deleteDoc(KEY);
export const apiKeyInfo = async () => {
  const d = (await getDoc<{ createdAt: string }>(KEY))?.data;
  return d ? { active: true, createdAt: d.createdAt } : { active: false, createdAt: '' };
};
export const checkApiKey = async (header: string) => {
  const key = String(header || '').replace(/^Bearer\s+/i, '').trim();
  const d = (await getDoc<{ hash: string }>(KEY))?.data;
  if (!key || !d || !safeEqual(hash(key), d.hash)) throw new HttpError(401, 'Invalid API key', 'bad_key');
};
