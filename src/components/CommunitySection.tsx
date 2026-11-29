import React, { useEffect, useState } from 'react';
import { ChevronRight, HandHeart } from 'lucide-react';
import { tl, type Lang } from '../i18n';
import { HOME_SECTION_RENDERERS } from './homeSections';
import { featureOn } from '../../shared/features';
import { FUNDS, progressSegments, t3, type Fund, type FundAmounts, type Tri } from '../../shared/community';
import { currencyOf } from '../../shared/billing';

/**
 * Home page section of Community work (Modules → Community → "Home page section"): running campaigns with their
 * progress, from /api/blog?action=com_home (checked money only). Each fund is its own bar segment and line — zakat is
 * never added to the other funds. Nothing is drawn while the part is off or no campaign is running.
 */
type HomeCampaign = { slug: string; title: Tri; summary: Tri; cover: string; goal: number; currency: string; endsOn: string; amounts: FundAmounts };
type HomeData = { campaigns: HomeCampaign[]; funds: Record<Fund, Tri>; donate: boolean };

const COLOR: Record<Fund, string> = { general: '#a855f7', sadaqah: '#38bdf8', zakat: '#10b981' };
const amt = (minor: number, code: string) => {
  const c = currencyOf(code);
  const major = minor / 10 ** c.decimals;
  return `${c.symbol === c.code ? `${c.code} ` : c.symbol}${new Intl.NumberFormat('en-US', { maximumFractionDigits: Number.isInteger(major) ? 0 : c.decimals }).format(major)}`;
};
const withLang = (path: string, lang: Lang) => (lang === 'en' ? path : `${path}${path.includes('?') ? '&' : '?'}lang=${lang}`);

export const CommunitySection = ({ lang, heading }: { lang: Lang; heading: React.ReactNode }) => {
  const [data, setData] = useState<HomeData | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/blog?action=com_home').then(r => (r.ok ? r.json() : null)).then(j => { if (live) setData(j); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  if (!data?.campaigns?.length) return null;
  return (
    <section id="community" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site gutter-x">
        {heading}
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.campaigns.map(c => {
            const segs = progressSegments(c.goal, c.amounts);
            const lines = FUNDS.filter(f => (c.amounts[f] || 0) > 0);
            return (
              <li key={c.slug} className="flex h-full flex-col overflow-hidden rounded-3xl border border-fuchsia-200 bg-white/80 shadow-lg shadow-fuchsia-900/5 backdrop-blur transition hover:-translate-y-1 hover:border-fuchsia-400 dark:border-fuchsia-500/20 dark:bg-[#12042b]/70">
                <a href={withLang(`/campaigns/${c.slug}`, lang)} className="block">
                  {c.cover ? <img src={c.cover} alt="" width={640} height={360} loading="lazy" className="aspect-video w-full object-cover" /> : <span className="flex aspect-video items-center justify-center bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white"><HandHeart size={40} /></span>}
                </a>
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white"><a href={withLang(`/campaigns/${c.slug}`, lang)} className="hover:text-fuchsia-600">{t3(c.title, lang)}</a></h3>
                  {t3(c.summary, lang) && <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t3(c.summary, lang)}</p>}
                  <div className="mt-auto">
                    <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="img" aria-label={lines.map(f => `${t3(data.funds[f], lang)}: ${amt(c.amounts[f]!, c.currency)}`).join(', ') || tl('No donations yet', 'এখনো অনুদান আসেনি', 'لا تبرعات بعد')}>
                      {segs.map(s => <span key={s.fund} style={{ width: `${s.pct}%`, background: COLOR[s.fund] }} />)}
                    </div>
                    <ul className="mt-2 grid gap-1 text-sm">
                      {lines.map(f => <li key={f} className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><span className="h-2 w-2 rounded-full" style={{ background: COLOR[f] }} />{t3(data.funds[f], lang)}<b className="ms-auto text-slate-900 dark:text-white">{amt(c.amounts[f]!, c.currency)}</b></li>)}
                    </ul>
                    {c.goal > 0 && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{tl('Goal', 'লক্ষ্য', 'الهدف')}: {amt(c.goal, c.currency)}</p>}
                  </div>
                  {data.donate && <a href={`${withLang(`/campaigns/${c.slug}`, lang)}#give`} className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-110">{tl('Donate', 'অনুদান দিন', 'تبرّع')}</a>}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-8 text-center">
          <a href={withLang('/campaigns', lang)} className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300 px-6 py-3 text-sm font-bold text-fuchsia-700 transition hover:bg-fuchsia-50 dark:border-fuchsia-500/40 dark:text-fuchsia-200 dark:hover:bg-fuchsia-500/10">
            {tl('All campaigns', 'সব কর্মসূচি', 'كل الحملات')}<ChevronRight size={16} className="rtl:rotate-180" />
          </a>
        </div>
      </div>
    </section>
  );
};

HOME_SECTION_RENDERERS.community = ({ lang, settings, heading }) => (featureOn(settings as any, 'community.home')
  ? <CommunitySection lang={lang} heading={heading(tl('Community work', 'সমাজসেবা', 'العمل الخيري'), tl('Campaigns you can join', 'চলমান কর্মসূচি', 'حملات يمكنك المشاركة فيها'))} />
  : null);
