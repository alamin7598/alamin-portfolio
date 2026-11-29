import { randomBytes } from 'node:crypto';
import { ConflictError, createDoc, deleteDoc, getDoc, getDocCached, getDocForUpdate, putDoc } from './store.js';
import { HttpError } from './http.js';
import {
  cleanMenus, menusOf, slugFrom, slugOk, emptyTri,
  type CustomPage, type Menus, type PageSummary, type PagesIndex, type Tri,
} from '../../shared/pages.js';

/**
 * Custom pages (Dashboard → Pages): a small index (summaries + the header / footer menus) that the website and the
 * dashboard read in one request, and one document per page with its Markdown in three languages.
 * Index updates are compare-and-set, so two saves at once never drop a page.
 */
const INDEX = 'pages/index.json';
const itemPath = (id: string) => `pages/items/${id}.json`;
const ID_RE = /^pg_[a-f0-9]{12}$/;
const MAX_PAGES = 100;

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
const tri = (v: any, max: number): Tri => ({ en: clean(v?.en, max), bn: clean(v?.bn, max), ar: clean(v?.ar, max) });
const okImage = (u: string) => !u || /^https:\/\/[^\s"'<>]+$/i.test(u) || /^\/api\/gallery\?id=[a-f0-9]{24}$/.test(u);
const summary = ({ body: _body, ...rest }: CustomPage): PageSummary => rest;

export const loadPagesIndex = async (): Promise<PagesIndex> => {
  const d = (await getDoc<PagesIndex>(INDEX))?.data;
  return { pages: Array.isArray(d?.pages) ? d!.pages : [], menus: menusOf(d) };
};
/** Visitor-facing reads (pages, menus, sitemap) share a short cache; the dashboard reads fresh. */
export const loadPublicPagesIndex = async (): Promise<PagesIndex> => {
  const d = (await getDocCached<PagesIndex>(INDEX, 15_000))?.data;
  return { pages: Array.isArray(d?.pages) ? d!.pages : [], menus: menusOf(d) };
};
export const loadPage = async (id: string): Promise<CustomPage | null> => (ID_RE.test(id) ? (await getDoc<CustomPage>(itemPath(id)))?.data || null : null);
export const loadPublicPage = async (id: string): Promise<CustomPage | null> => (ID_RE.test(id) ? (await getDocCached<CustomPage>(itemPath(id), 15_000))?.data || null : null);

/** A published page by its address (null when hidden or unknown). */
export const publishedBySlug = async (slug: string): Promise<CustomPage | null> => {
  const hit = (await loadPublicPagesIndex()).pages.find(p => p.slug === slug && p.status === 'published');
  const page = hit ? await loadPublicPage(hit.id) : null;
  return page && page.status === 'published' ? page : null;
};

const updateIndex = async (fn: (idx: { pages: PageSummary[]; menus: Menus }) => { pages: PageSummary[]; menus: Menus }) => {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cur = await getDocForUpdate<PagesIndex>(INDEX);
    const next = fn({ pages: Array.isArray(cur?.data.pages) ? cur!.data.pages : [], menus: menusOf(cur?.data) });
    const ids = new Set(next.pages.map(p => p.id));
    const doc: PagesIndex = { pages: next.pages.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), menus: cleanMenus(next.menus, ids) };
    try {
      if (cur) await putDoc(INDEX, doc, { ifMatch: cur.etag });
      else await createDoc(INDEX, doc);
      return doc;
    } catch (e) {
      if (e instanceof ConflictError) { await new Promise(r => setTimeout(r, 40 + Math.random() * 120)); continue; }
      throw e;
    }
  }
  throw new HttpError(409, 'Busy, please try again.', 'busy');
};

/** Validate a page from the dashboard. `taken`: the addresses other pages use. */
export const sanitizePage = (input: any, existing: CustomPage | null, taken: Set<string>, now = new Date().toISOString()): CustomPage => {
  const title = tri(input?.title, 120);
  if (!title.en && !title.bn && !title.ar) throw new HttpError(400, 'Give the page a title.', 'no_title');
  const wanted = slugFrom(clean(input?.slug, 80)) || slugFrom(title.en) || existing?.slug || '';
  if (!slugOk(wanted)) throw new HttpError(400, 'Choose a web address of 2–60 letters, numbers and dashes.', 'bad_slug');
  if (taken.has(wanted)) throw new HttpError(409, 'Another page already uses this web address.', 'slug_taken');
  const image = clean(input?.seo?.image, 400);
  if (!okImage(image)) throw new HttpError(400, 'The share image must be an uploaded image or an https link.', 'bad_image');
  return {
    id: existing?.id || `pg_${randomBytes(6).toString('hex')}`,
    slug: wanted,
    status: input?.status === 'published' ? 'published' : 'hidden',
    title,
    body: tri(input?.body, 60_000),
    seo: { title: tri(input?.seo?.title, 80), description: tri(input?.seo?.description, 200), image, noindex: input?.seo?.noindex === true },
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
};

/**
 * Save a page; `menu` (optional) puts it in or takes it out of the header menu and the footer (added at the end).
 * Returns the page and the menus as stored.
 */
export const savePage = async (input: any, menu?: { header?: unknown; footer?: unknown }) => {
  const existing = input?.id ? await loadPage(String(input.id)) : null;
  if (input?.id && !existing) throw new HttpError(404, 'Page not found', 'not_found');
  const idx = await loadPagesIndex();
  if (!existing && idx.pages.length >= MAX_PAGES) throw new HttpError(400, 'You have reached the limit of 100 pages.', 'too_many');
  const page = sanitizePage(input, existing, new Set(idx.pages.filter(p => p.id !== existing?.id).map(p => p.slug)));
  await putDoc(itemPath(page.id), page);
  const key = `c:${page.id}`;
  const place = (list: string[], on: unknown) => (on === true ? (list.includes(key) ? list : [...list, key]) : on === false ? list.filter(k => k !== key) : list);
  const stored = await updateIndex(i => {
    // The address must still be free now (another save may have taken it meanwhile).
    if (i.pages.some(p => p.id !== page.id && p.slug === page.slug)) throw new HttpError(409, 'Another page already uses this web address.', 'slug_taken');
    return { pages: [...i.pages.filter(p => p.id !== page.id), summary(page)], menus: { header: place(i.menus.header, menu?.header), footer: place(i.menus.footer, menu?.footer) } };
  });
  return { page, menus: stored.menus! };
};

export const removePage = async (id: string) => {
  const idx = await loadPagesIndex();
  if (!idx.pages.some(p => p.id === id) && !(await loadPage(id))) throw new HttpError(404, 'Page not found', 'not_found');
  // Off the list and the menus first: if deleting the file then fails, nothing visible is left behind.
  await updateIndex(i => ({ pages: i.pages.filter(p => p.id !== id), menus: { header: i.menus.header.filter(k => k !== `c:${id}`), footer: i.menus.footer.filter(k => k !== `c:${id}`) } }));
  await deleteDoc(itemPath(id));
};

/** Save the header and footer menus (order and which pages are in them). */
export const saveMenus = async (menus: unknown) => (await updateIndex(i => ({ pages: i.pages, menus: cleanMenus(menus, new Set(i.pages.map(p => p.id))) }))).menus!;

/** For the dashboard editor: a page, or (its file gone) its list entry with an empty body. */
export const loadPageForEdit = async (id: string): Promise<CustomPage | null> => {
  const p = await loadPage(id);
  if (p) return p;
  const hit = (await loadPagesIndex()).pages.find(x => x.id === id);
  return hit ? { ...hit, body: emptyTri() } : null;
};
