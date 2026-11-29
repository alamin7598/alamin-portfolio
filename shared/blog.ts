/** Blog types shared by the browser app and the serverless API. */
import type { Area } from './areas.js';
export type Bi<T = string> = { en: T; bn: T; ar?: T };

export type PostStatus = 'draft' | 'published';
export type PostSource = 'manual' | 'api';

export type BlogPost = {
  id: string;
  slug: string;
  status: PostStatus;
  /** ISO time the post goes live. A published post with a future time is "scheduled". */
  publishAt: string;
  createdAt: string;
  updatedAt: string;
  title: Bi;
  excerpt: Bi;
  /** Markdown. */
  body: Bi;
  cover: string;
  category: string;
  tags: string[];
  featured: boolean;
  author: string;
  source: PostSource;
  /** The business it belongs to (shared/areas.ts); missing on older posts = worked out from the category. */
  area?: Area;
};

/** What lists return: everything but the body, plus reading time. */
export type PostSummary = Omit<BlogPost, 'body'> & { readMin: number };

export const readingMinutes = (text: string) => Math.max(1, Math.round(text.trim().split(/\s+/).filter(Boolean).length / 200));

/** Text for a language; blog posts are usually written in Bangla first, so missing languages fall back sensibly. */
export const pick = (b: Bi, lang: 'en' | 'bn' | 'ar') =>
  b[lang]?.trim() ? (b[lang] as string) : lang === 'bn' ? b.en : lang === 'en' ? (b.bn?.trim() ? b.bn : b.ar || '') : (b.en?.trim() ? b.en : b.bn);

export const isLive = (p: Pick<BlogPost, 'status' | 'publishAt'>, now = Date.now()) => p.status === 'published' && Date.parse(p.publishAt) <= now;

/** Category names are stored in English (they are part of the URL); show them in the page's language. Unknown ones stay as typed. */
const CATEGORY_LABEL: Record<string, { bn: string; ar: string }> = {
  'Web Development': { bn: 'ওয়েব ডেভেলপমেন্ট', ar: 'تطوير المواقع' },
  'Graphic Design': { bn: 'গ্রাফিক ডিজাইন', ar: 'التصميم الجرافيكي' },
  'Digital Marketing': { bn: 'ডিজিটাল মার্কেটিং', ar: 'التسويق الرقمي' },
  'AI': { bn: 'এআই', ar: 'الذكاء الاصطناعي' },
  'Operations': { bn: 'অফিস পরিচালনা', ar: 'إدارة العمليات' },
  'IT Support': { bn: 'আইটি সাপোর্ট', ar: 'الدعم التقني' },
  'Islamic Teaching': { bn: 'ইসলামি শিক্ষা', ar: 'التعليم الإسلامي' },
  'Quran & Tajweed': { bn: 'কুরআন ও তাজবীদ', ar: 'القرآن والتجويد' },
  'Quran Recitation': { bn: 'কুরআন তিলাওয়াত', ar: 'تلاوة القرآن' },
};
export const categoryLabel = (c: string, lang: 'en' | 'bn' | 'ar') => (lang === 'en' ? c : CATEGORY_LABEL[c]?.[lang] || c);
