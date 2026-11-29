import React, { useEffect } from 'react';
import { ArrowLeft, ChevronRight, UsersRound } from 'lucide-react';
import { fontClass, tl } from '../i18n';
import type { Lang } from '../data/siteData';
import { identityOf } from '../../shared/features';
import { triText, type PublicMember } from '../../shared/team';

/**
 * "My team" on the website (Modules → Team → "My team on the website", off until the owner turns it on):
 * a home page section and the /team page. The members come from /api/site, which sends only public fields
 * (name, photo, role, bio) and nothing at all while the part is off, so both render nothing then.
 */
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
export const teamTitle = (settings: { identity?: unknown }) => (identityOf(settings) === 'organization' ? tl('Our team', 'আমাদের টিম', 'فريقنا') : tl('My team', 'আমার টিম', 'فريقي'));

const MemberCard = ({ m, lang }: { m: PublicMember; lang: Lang }) => {
  const role = triText(m.role, lang);
  const bio = triText(m.bio, lang);
  return (
    <li className="group flex h-full flex-col items-center rounded-3xl border border-fuchsia-200 bg-white/80 p-6 text-center shadow-lg shadow-fuchsia-900/5 backdrop-blur transition hover:-translate-y-1 hover:border-fuchsia-400 dark:border-fuchsia-500/20 dark:bg-[#12042b]/70">
      <span className="mb-4 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-purple-600 to-fuchsia-600 text-2xl font-bold text-white ring-4 ring-fuchsia-500/20">
        {m.photo ? <img src={m.photo} alt="" width={96} height={96} loading="lazy" className="h-full w-full object-cover" /> : initials(m.name)}
      </span>
      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{m.name}</h3>
      {role && <p className="mt-1 text-sm font-semibold text-fuchsia-700 dark:text-fuchsia-300">{role}</p>}
      {bio && <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{bio}</p>}
    </li>
  );
};

/** Home page section: up to six members and a link to /team when there are more (or always, to the full page). */
export const TeamSection = ({ members, lang, heading }: { members?: PublicMember[]; lang: Lang; heading: React.ReactNode }) => {
  if (!members?.length) return null;
  const shown = members.slice(0, 6);
  return (
    <section id="team" className="section-pad border-t border-fuchsia-200 dark:border-fuchsia-900/30">
      <div className="container-site gutter-x">
        {heading}
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{shown.map(m => <MemberCard key={m.id} m={m} lang={lang} />)}</ul>
        <div className="mt-8 text-center">
          <a href={lang === 'en' ? '/team' : `/team?lang=${lang}`} className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300 px-6 py-3 text-sm font-bold text-fuchsia-700 transition hover:bg-fuchsia-50 dark:border-fuchsia-500/40 dark:text-fuchsia-200 dark:hover:bg-fuchsia-500/10">
            {tl('Meet the whole team', 'পুরো টিম দেখুন', 'تعرّف على الفريق كاملاً')}<ChevronRight size={16} className="rtl:rotate-180" />
          </a>
        </div>
      </div>
    </section>
  );
};

/** /team: every member shown on the website. With the part off the server answers 404 and this shows a short note. */
export const TeamPage = ({ members, lang, settings, exit }: { members?: PublicMember[]; lang: Lang; settings: { identity?: unknown }; exit: () => void }) => {
  const title = teamTitle(settings);
  useEffect(() => {
    const prev = document.title;
    document.title = `${title} | ${tl('Al Amin', 'আল আমিন', 'الأمين')}`;
    return () => { document.title = prev; };
  }, [title]);
  return (
    <main className={`min-h-screen px-6 py-12 sm:py-16 ${fontClass(lang)}`}>
      <div className="mx-auto max-w-5xl">
        <button type="button" onClick={exit} className="mb-8 inline-flex items-center gap-2 text-sm font-bold text-fuchsia-600 hover:underline dark:text-fuchsia-300"><ArrowLeft size={16} className="rtl:rotate-180" />{tl('Back to site', 'সাইটে ফিরে যান', 'العودة إلى الموقع')}</button>
        <header className="mb-10">
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/40"><UsersRound size={22} /></span>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">{title}</h1>
          <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">{tl('The people I work with, and what each of them does.', 'যাঁদের সাথে কাজ করি, আর কে কী দায়িত্বে আছেন।', 'من أعمل معهم، وما يقوم به كلٌّ منهم.')}</p>
        </header>
        {members?.length
          ? <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{members.map(m => <MemberCard key={m.id} m={m} lang={lang} />)}</ul>
          : <p className="rounded-2xl border border-dashed border-fuchsia-300 p-8 text-center text-slate-500 dark:border-fuchsia-500/30 dark:text-slate-400">{tl('No team members are shown yet.', 'এখনো কোনো সদস্য দেখানো হয়নি।', 'لا يوجد أعضاء معروضون بعد.')}</p>}
      </div>
    </main>
  );
};
