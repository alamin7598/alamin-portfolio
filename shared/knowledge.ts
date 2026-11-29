/**
 * Knowledge (shared by the dashboard, the API and the public pages): books, lectures & talks in series, events &
 * speaking with invitation requests, and questions & answers. Types, cleaning and pure rules only — storage lives in
 * api/_lib/knowledge/*, screens in src/admin/knowledge/*.
 *
 * Texts that the public sees are in three languages (L3, an empty language shows English). Event moments are UTC ISO;
 * dates are 'YYYY-MM-DD'. Nothing private (names, phones, emails of people who ask or invite) is ever public, except
 * an asker's first name when they ticked the consent box.
 */

export type KLang = 'en' | 'bn' | 'ar';
export const K_LANGS: KLang[] = ['en', 'bn', 'ar'];
export type L3 = { en: string; bn: string; ar: string };
export const e3 = (): L3 => ({ en: '', bn: '', ar: '' });
/** Text in a language, else English, else whatever exists. */
export const t3 = (b: Partial<L3> | undefined, l: KLang = 'en') =>
  !b ? '' : (b[l] || '').trim() || (b.en || '').trim() || (b.bn || '').trim() || (b.ar || '').trim();
export const kLang = (v: unknown): KLang => (v === 'bn' || v === 'ar' ? v : 'en');

/* ------------------------------------------------------------------ cleaning */

/** One line of text: no control characters, single spaces, capped. */
export const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
/** Text that keeps its line breaks (Markdown). */
export const cleanText = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max);
export const cleanL3 = (v: any, max: number, lines = false): L3 => {
  const f = lines ? cleanText : clean;
  return { en: f(v?.en, max), bn: f(v?.bn, max), ar: f(v?.ar, max) };
};
export const hasL3 = (v: L3) => !!(v.en || v.bn || v.ar);
export const cleanEmail = (v: unknown) => { const e = clean(v, 120).toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : ''; };
export const cleanPhone = (v: unknown) => clean(v, 30).replace(/[^\d+\-() ]/g, '').trim();
export const isYmd = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
  && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const isoOrEmpty = (v: unknown) => (typeof v === 'string' && v && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : '');
export const int = (v: unknown, min: number, max: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };
/** A link the public pages may show: https only (no http:, javascript:, //host). */
export const okUrl = (v: unknown, max = 500) => { const x = clean(v, max); return /^https:\/\/[^\s"'<>\\]{4,}$/i.test(x) ? x : ''; };
/** An image: an uploaded photo (/api/gallery?id=…) or an https address. */
export const okImage = (v: unknown) => { const x = clean(v, 500); return /^\/api\/gallery\?id=[a-f0-9]{24}$/.test(x) || /^https:\/\/[^\s"'<>\\]{4,490}$/i.test(x) ? x : ''; };
/** Short labels (categories, topics): trimmed, de-duplicated (case-insensitive), capped. */
export const cleanTags = (v: unknown, max = 12, len = 40) => {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of list) {
    const s = clean(x, len).replace(/[<>"]/g, '');
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
};

/* ------------------------------------------------------------------ addresses */

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** An address from a title: "Tafsir of Surah Al-Mulk" → "tafsir-of-surah-al-mulk" ('' for Bangla / Arabic-only text). */
export const slugFrom = (s: string) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
export const slugOk = (s: string) => s.length >= 2 && s.length <= 60 && SLUG_RE.test(s);
export const bookPath = (slug: string, l: KLang = 'en') => `/books/${slug}${l === 'en' ? '' : `?lang=${l}`}`;
export const lecturePath = (slug: string, l: KLang = 'en') => `/lectures/${slug}${l === 'en' ? '' : `?lang=${l}`}`;
export const questionPath = (slug: string, l: KLang = 'en') => `/questions/${slug}${l === 'en' ? '' : `?lang=${l}`}`;
export const listPath = (page: 'books' | 'lectures' | 'events' | 'questions', l: KLang = 'en') => `/${page}${l === 'en' ? '' : `?lang=${l}`}`;

/* ------------------------------------------------------------------ books */

export const BOOK_ROLES = ['author', 'translator', 'editor'] as const;
export type BookRole = typeof BOOK_ROLES[number];
export type BookStatus = 'draft' | 'published';
export type Book = {
  id: string;
  slug: string;
  status: BookStatus;
  /** Smaller first on the public page. */
  order: number;
  title: L3;
  subtitle: L3;
  /** Markdown. */
  description: L3;
  cover: string;
  role: BookRole;
  publisher: string;
  /** 0 = not given. */
  year: number;
  pages: number;
  isbn: string;
  /** The book's language as written, e.g. "Bangla". */
  language: string;
  categories: string[];
  links: { buy: string; read: string; pdf: string };
  createdAt: string;
  updatedAt: string;
};
export type BookSummary = Omit<Book, 'description'>;

/** ISBN-10 or ISBN-13 (digits, X and hyphens): '' when empty, null when given but wrong. */
export const cleanIsbn = (v: unknown): string | null => {
  const s = clean(v, 24).toUpperCase().replace(/[^0-9X-]/g, '');
  if (!s) return '';
  const digits = s.replace(/-/g, '');
  return /^(\d{9}[\dX]|\d{13})$/.test(digits) ? s : null;
};

/** A book's fields from the dashboard (id, slug and times are set by the server). */
export const cleanBookFields = (v: any) => ({
  status: (v?.status === 'published' ? 'published' : 'draft') as BookStatus,
  order: int(v?.order ?? 0, -9999, 9999),
  title: cleanL3(v?.title, 200),
  subtitle: cleanL3(v?.subtitle, 240),
  description: cleanL3(v?.description, 8000, true),
  cover: okImage(v?.cover),
  role: ((BOOK_ROLES as readonly string[]).includes(v?.role) ? v.role : 'author') as BookRole,
  publisher: clean(v?.publisher, 120),
  year: (() => { const y = int(v?.year ?? 0, 0, 2200); return y >= 600 ? y : 0; })(),
  pages: int(v?.pages ?? 0, 0, 20000),
  isbn: cleanIsbn(v?.isbn) ?? '',
  language: clean(v?.language, 40),
  categories: cleanTags(v?.categories, 8, 40),
  links: { buy: okUrl(v?.links?.buy), read: okUrl(v?.links?.read), pdf: okUrl(v?.links?.pdf) },
});

export const sortBooks = <T extends Pick<Book, 'order' | 'year' | 'createdAt'>>(list: T[]) =>
  [...list].sort((a, b) => a.order - b.order || b.year - a.year || b.createdAt.localeCompare(a.createdAt));

/* ------------------------------------------------------------------ lectures */

export type MediaKind = 'youtube' | 'vimeo' | 'audio' | 'none';
export type Media = { kind: MediaKind; url: string; /** YouTube or Vimeo video id. */ ref: string };
export const youtubeId = (u: string) => u.match(/^https:\/\/(?:www\.|m\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?:[?&#/].*)?$/)?.[1] || '';
export const vimeoId = (u: string) => u.match(/^https:\/\/(?:www\.)?(?:vimeo\.com\/(?:video\/)?|player\.vimeo\.com\/video\/)(\d{5,12})(?:[?#/].*)?$/)?.[1] || '';
/** What a pasted link is: a YouTube or Vimeo video, an audio file (https), or nothing. null when the link is not usable. */
export const mediaOf = (raw: unknown): Media | null => {
  const url = clean(raw, 500);
  if (!url) return { kind: 'none', url: '', ref: '' };
  if (!/^https:\/\/[^\s"'<>\\]{4,}$/i.test(url)) return null;
  const yt = youtubeId(url);
  if (yt) return { kind: 'youtube', url, ref: yt };
  const vm = vimeoId(url);
  if (vm) return { kind: 'vimeo', url, ref: vm };
  if (/youtu\.?be|vimeo\.com/i.test(url)) return null;
  return { kind: 'audio', url, ref: '' };
};
/** The privacy-friendly player address (YouTube without cookies, Vimeo with "do not track"). */
export const embedUrl = (m: Media) => (m.kind === 'youtube' ? `https://www.youtube-nocookie.com/embed/${m.ref}?rel=0`
  : m.kind === 'vimeo' ? `https://player.vimeo.com/video/${m.ref}?dnt=1` : '');

export type Series = {
  id: string;
  slug: string;
  published: boolean;
  order: number;
  title: L3;
  summary: L3;
  /** Markdown. */
  description: L3;
  cover: string;
  createdAt: string;
  updatedAt: string;
};

export type Lecture = {
  id: string;
  slug: string;
  published: boolean;
  /** '' = a single lecture (not in a series). */
  seriesId: string;
  /** Its number inside the series (1, 2, …); 0 = by date. */
  part: number;
  title: L3;
  summary: L3;
  date: string;
  place: L3;
  media: Media;
  /** Minutes (0 = not given). */
  minutes: number;
  topics: string[];
  /** Markdown. */
  notes: L3;
  createdAt: string;
  updatedAt: string;
};
export type LectureSummary = Omit<Lecture, 'notes'>;

export const cleanSeriesFields = (v: any) => ({
  published: v?.published === true,
  order: int(v?.order ?? 0, -9999, 9999),
  title: cleanL3(v?.title, 200),
  summary: cleanL3(v?.summary, 400),
  description: cleanL3(v?.description, 6000, true),
  cover: okImage(v?.cover),
});

/** A lecture's fields; throws the message key when the media link is not usable. */
export const cleanLectureFields = (v: any) => {
  const media = mediaOf(v?.media?.url ?? v?.mediaUrl ?? '');
  if (!media) throw new Error('bad_media');
  return {
    published: v?.published === true,
    seriesId: clean(v?.seriesId, 40).replace(/[^\w-]/g, ''),
    part: int(v?.part ?? 0, 0, 999),
    title: cleanL3(v?.title, 200),
    summary: cleanL3(v?.summary, 400),
    date: isYmd(v?.date) ? v.date as string : '',
    place: cleanL3(v?.place, 160),
    media,
    minutes: int(v?.minutes ?? 0, 0, 1440),
    topics: cleanTags(v?.topics, 10, 40),
    notes: cleanL3(v?.notes, 8000, true),
  };
};

/** Lectures of a series in order: by part number, then by date. */
export const sortInSeries = <T extends Pick<Lecture, 'part' | 'date' | 'createdAt'>>(list: T[]) =>
  [...list].sort((a, b) => (a.part || 9999) - (b.part || 9999) || (a.date || '9').localeCompare(b.date || '9') || a.createdAt.localeCompare(b.createdAt));
/** Newest first (by date, then when it was added). */
export const sortNewest = <T extends Pick<Lecture, 'date' | 'createdAt'>>(list: T[]) =>
  [...list].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt.localeCompare(a.createdAt));
/** "1 h 5 min" style, in the page's language. */
export const durationLabel = (min: number, l: KLang) => {
  if (!min) return '';
  const h = Math.floor(min / 60), m = min % 60;
  const u = l === 'bn' ? { h: 'ঘণ্টা', m: 'মিনিট' } : l === 'ar' ? { h: 'س', m: 'د' } : { h: 'h', m: 'min' };
  return [h ? `${h} ${u.h}` : '', m ? `${m} ${u.m}` : ''].filter(Boolean).join(' ');
};
export const isoDuration = (min: number) => (min ? `PT${Math.floor(min / 60) ? `${Math.floor(min / 60)}H` : ''}${min % 60 ? `${min % 60}M` : ''}` : '');

/* ------------------------------------------------------------------ events & invitations */

export type KEvent = {
  id: string;
  slug: string;
  /** Private events show only in the dashboard and its calendar. */
  visibility: 'public' | 'private';
  cancelled: boolean;
  title: L3;
  /** UTC ISO. */
  start: string;
  /** UTC ISO, '' = not given. */
  end: string;
  /** Venue name and address (lines). */
  venue: L3;
  /** Online link (live stream, Zoom …), https. */
  online: string;
  /** Map link, https. */
  mapUrl: string;
  /** Markdown. */
  description: L3;
  /** The invitation it came from. */
  invitationId: string;
  createdAt: string;
  updatedAt: string;
};
export type KEventSummary = Omit<KEvent, 'description'>;

export const cleanEventFields = (v: any) => {
  const start = isoOrEmpty(v?.start);
  let end = isoOrEmpty(v?.end);
  if (end && start && end <= start) end = '';
  return {
    visibility: (v?.visibility === 'private' ? 'private' : 'public') as KEvent['visibility'],
    cancelled: v?.cancelled === true,
    title: cleanL3(v?.title, 200),
    start,
    end,
    venue: cleanL3(v?.venue, 400, true),
    online: okUrl(v?.online),
    mapUrl: okUrl(v?.mapUrl),
    description: cleanL3(v?.description, 6000, true),
  };
};
/** When an event is over (its end, else three hours after its start). */
export const eventEndMs = (e: Pick<KEvent, 'start' | 'end'>) => (e.end ? Date.parse(e.end) : Date.parse(e.start) + 3 * 3_600_000);
/** Upcoming (soonest first) and past (newest first). */
export const splitEvents = <T extends Pick<KEvent, 'start' | 'end'>>(list: T[], now = Date.now()) => ({
  upcoming: list.filter(e => eventEndMs(e) >= now).sort((a, b) => a.start.localeCompare(b.start)),
  past: list.filter(e => eventEndMs(e) < now).sort((a, b) => b.start.localeCompare(a.start)),
});

export const INVITE_STATUSES = ['new', 'talking', 'accepted', 'declined', 'done'] as const;
export type InviteStatus = typeof INVITE_STATUSES[number];
export type Invitation = {
  id: string;
  status: InviteStatus;
  name: string;
  org: string;
  phone: string;
  email: string;
  preferredDate: string;
  topic: string;
  place: string;
  audience: number;
  message: string;
  lang: KLang;
  /** The owner's own notes (never shown to anyone else). */
  notes: string;
  /** The event made from it. */
  eventId: string;
  createdAt: string;
  updatedAt: string;
};

/** The public form → an invitation; throws a message key when something required is missing. */
export const cleanInviteForm = (v: any) => {
  const name = clean(v?.name, 80);
  const phone = cleanPhone(v?.phone);
  const email = cleanEmail(v?.email);
  const topic = clean(v?.topic, 200);
  if (name.length < 2) throw new Error('invite_name');
  if (phone.replace(/\D/g, '').length < 6 && !email) throw new Error('invite_contact');
  if (v?.email && String(v.email).trim() && !email) throw new Error('invite_email');
  if (topic.length < 2) throw new Error('invite_topic');
  return {
    name, phone, email, topic,
    org: clean(v?.org, 120),
    preferredDate: isYmd(v?.preferredDate) ? v.preferredDate as string : '',
    place: clean(v?.place, 200),
    audience: int(v?.audience ?? 0, 0, 1_000_000),
    message: cleanText(v?.message, 2000),
    lang: kLang(v?.lang),
  };
};

/* ------------------------------------------------------------------ questions & answers */

export const QA_STATUSES = ['new', 'answered', 'published', 'archived'] as const;
export type QaStatus = typeof QA_STATUSES[number];
export type Question = {
  id: string;
  /** Set when it is first published. */
  slug: string;
  status: QaStatus;
  /** As the person asked it (private until the owner publishes it). */
  question: string;
  lang: KLang;
  category: string;
  /** Optional; never public, except the first name when `consent` is true. */
  name: string;
  email: string;
  /** The person agreed that their first name may be shown with the published answer. */
  consent: boolean;
  /** The question as shown on the website (empty = the person's own words). */
  title: L3;
  /** Markdown. */
  answer: L3;
  /** The answer was sent to the person by email. */
  repliedAt: string;
  answeredAt: string;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
};
export type QuestionSummary = Omit<Question, 'answer' | 'question'> & { excerpt: string; keywords: string };

export const cleanAskForm = (v: any, categories: string[]) => {
  const question = cleanText(v?.question, 2000);
  if (question.replace(/\s/g, '').length < 10) throw new Error('ask_short');
  const email = cleanEmail(v?.email);
  if (v?.email && String(v.email).trim() && !email) throw new Error('invite_email');
  const name = clean(v?.name, 80);
  return {
    question, email, name,
    lang: kLang(v?.lang),
    category: categories.includes(String(v?.category)) ? String(v.category) : '',
    consent: v?.consent === true && !!name,
  };
};

const NAME_PREFIX = /^(md|mohd|mst|mr|mrs|ms|dr|prof|engr|sk|মোঃ|মো|মোছাঃ|মোসাঃ|মোসাম্মৎ|ডাঃ|ডা|জনাব|د|أ)[.:ঃ]?$/i;
/** The first name only (honorific abbreviations like "Md." are skipped). */
export const firstName = (name: string) => {
  const parts = clean(name, 80).split(' ').filter(Boolean);
  const hit = parts.find(p => !NAME_PREFIX.test(p)) || '';
  return hit.slice(0, 30);
};
/** What the website may say about who asked: the first name with consent, else nothing. */
export const publicAsker = (q: Pick<Question, 'name' | 'consent'>) => (q.consent ? firstName(q.name) : '');

/* ------------------------------------------------------------------ settings */

export type QaCategory = { id: string; name: L3 };
export type KnowledgeSettings = {
  /** The line under the title of each public page (empty = the built-in text). */
  intro: { books: L3; lectures: L3; events: L3; questions: L3 };
  /** The public "Ask a question" form is open. */
  qaOpen: boolean;
  /** Shown above the ask form (e.g. "Answers can take a few days"). */
  qaNote: L3;
  categories: QaCategory[];
  /** The public "Invite me" form is open. */
  inviteOpen: boolean;
  /** Shown above the invitation form. */
  inviteNote: L3;
};

const tri = (en: string, bn: string, ar: string): L3 => ({ en, bn, ar });
export const DEFAULT_QA_CATEGORIES: QaCategory[] = [
  { id: 'quran', name: tri('Quran & Tajweed', 'কুরআন ও তাজবিদ', 'القرآن والتجويد') },
  { id: 'worship', name: tri('Prayer & worship', 'নামাজ ও ইবাদত', 'الصلاة والعبادات') },
  { id: 'family', name: tri('Family & society', 'পরিবার ও সমাজ', 'الأسرة والمجتمع') },
  { id: 'general', name: tri('General', 'সাধারণ', 'عام') },
];
export const DEFAULT_KNOWLEDGE_SETTINGS: KnowledgeSettings = {
  intro: { books: e3(), lectures: e3(), events: e3(), questions: e3() },
  qaOpen: true,
  qaNote: e3(),
  categories: DEFAULT_QA_CATEGORIES,
  inviteOpen: true,
  inviteNote: e3(),
};

export const cleanKnowledgeSettings = (v: any): KnowledgeSettings => {
  const d = DEFAULT_KNOWLEDGE_SETTINGS;
  const seen = new Set<string>();
  const cats: QaCategory[] = [];
  for (const c of Array.isArray(v?.categories) ? v.categories.slice(0, 30) : d.categories) {
    const name = cleanL3(c?.name, 60);
    if (!hasL3(name)) continue;
    let id = clean(c?.id, 30).toLowerCase().replace(/[^a-z0-9-]/g, '') || slugFrom(name.en) || `c${cats.length + 1}`;
    while (seen.has(id)) id = `${id}-x`;
    seen.add(id);
    cats.push({ id: id.slice(0, 34), name });
  }
  return {
    intro: {
      books: cleanL3(v?.intro?.books, 400), lectures: cleanL3(v?.intro?.lectures, 400),
      events: cleanL3(v?.intro?.events, 400), questions: cleanL3(v?.intro?.questions, 400),
    },
    qaOpen: typeof v?.qaOpen === 'boolean' ? v.qaOpen : d.qaOpen,
    qaNote: cleanL3(v?.qaNote, 400),
    categories: cats,
    inviteOpen: typeof v?.inviteOpen === 'boolean' ? v.inviteOpen : d.inviteOpen,
    inviteNote: cleanL3(v?.inviteNote, 400),
  };
};
export const categoryName = (s: Pick<KnowledgeSettings, 'categories'>, id: string, l: KLang = 'en') => t3(s.categories.find(c => c.id === id)?.name, l);

/** The public pages of the module and the part each belongs to. */
export const KNOWLEDGE_PAGES = [
  { page: 'books', part: 'knowledge.books' },
  { page: 'lectures', part: 'knowledge.lectures' },
  { page: 'events', part: 'knowledge.events' },
  { page: 'questions', part: 'knowledge.qa' },
] as const;
export type KnowledgePage = typeof KNOWLEDGE_PAGES[number]['page'];
