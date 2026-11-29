/**
 * Which business a blog post, a video or a photo belongs to, so the Tutoring and Services parts of the website can
 * show their own articles and media, and the blog can be filtered by it (/blog?area=tutoring).
 * Items saved before this have no area: it is worked out from the blog category (Quran & Tajweed → tutoring,
 * Web Development → service …), else "general". Nothing is rewritten in storage.
 */
export type Area = 'tutoring' | 'service' | 'portfolio' | 'general';
export const AREAS: Area[] = ['tutoring', 'service', 'portfolio', 'general'];
type Tri = { en: string; bn: string; ar: string };
export const AREA_LABEL: Record<Area, Tri> = {
  tutoring: { en: 'Tutoring', bn: 'শিক্ষা', ar: 'التدريس' },
  service: { en: 'Services', bn: 'সার্ভিস', ar: 'الخدمات' },
  portfolio: { en: 'Portfolio', bn: 'পোর্টফোলিও', ar: 'معرض الأعمال' },
  general: { en: 'General', bn: 'সাধারণ', ar: 'عام' },
};
export const isArea = (v: unknown): v is Area => typeof v === 'string' && (AREAS as string[]).includes(v);

/** Blog categories (stored in English) and the business they belong to. */
const CATEGORY_AREA: Record<string, Area> = {
  'quran & tajweed': 'tutoring', 'quran recitation': 'tutoring', 'islamic teaching': 'tutoring', 'quran learning': 'tutoring', 'tajweed': 'tutoring', 'arabic': 'tutoring',
  'web development': 'service', 'ai': 'service', 'digital marketing': 'service', 'graphic design': 'service', 'it support': 'service', 'operations': 'service', 'automation': 'service',
  'projects': 'portfolio', 'case study': 'portfolio', 'case studies': 'portfolio',
};
/** The area a category points to ('general' when unknown). */
export const inferArea = (category: unknown): Area => CATEGORY_AREA[String(category || '').trim().toLowerCase()] || 'general';

/** An item's area: its own when set, else from its category. */
export const areaOf = (x: { area?: unknown; category?: unknown } | null | undefined): Area => (isArea(x?.area) ? x!.area : inferArea(x?.category));

/** Posts of one business (any list of posts or summaries; order kept). 'general' posts are not mixed into the others. */
export const postsFor = <T extends { area?: unknown; category?: unknown }>(posts: T[], area: Area): T[] => posts.filter(p => areaOf(p) === area);

type MediaLike = { area?: unknown; category?: unknown };
/**
 * Videos and photos of one business from the site content's media block (src/data/content.ts → content.media).
 * Media categories are the owner's own groups, so only the item's own area counts here (missing = general).
 */
export const mediaFor = <V extends MediaLike, P extends MediaLike>(media: { items?: V[]; photos?: P[] } | null | undefined, area: Area) => ({
  videos: (media?.items || []).filter(v => (isArea(v.area) ? v.area : 'general') === area),
  photos: (media?.photos || []).filter(p => (isArea(p.area) ? p.area : 'general') === area),
});
