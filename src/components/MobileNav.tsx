import React, { useEffect, useState } from 'react';
import { CalendarCheck, FolderGit2, GraduationCap, Headset, Home, Layers, MessageCircle, Newspaper, PlayCircle, Phone, Star, UserRound, type LucideIcon } from 'lucide-react';
import { openBookChooser, openCallMenu } from './SiteChrome';
import type { MobileNav as MobileNavCfg, MobileNavKey } from '../data/content';
import { tl } from '../i18n';

type Item = { icon: LucideIcon; label: () => string; section?: string; page?: string; href?: (whatsapp: string) => string };

/**
 * Everything the bar can show. `page` = a page address; `section` = a part of the page that every
 * page has (booking, contact) or that lives on the home page (reviews); `href` = an outside link.
 */
export const MOBILE_NAV_ITEMS: Record<MobileNavKey, Item> = {
  home: { icon: Home, label: () => tl('Home', 'হোম', 'الرئيسية'), page: '/' },
  classes: { icon: GraduationCap, label: () => tl('Classes', 'ক্লাস', 'الدروس'), page: '/teaching' },
  book: { icon: CalendarCheck, label: () => tl('Book', 'বুক করুন', 'احجز'), section: 'appointment' },
  blog: { icon: Newspaper, label: () => tl('Blog', 'ব্লগ', 'المدونة'), page: '/blog' },
  contact: { icon: Phone, label: () => tl('Contact', 'যোগাযোগ', 'تواصل'), section: 'contact' },
  services: { icon: Layers, label: () => tl('Services', 'সার্ভিস', 'الخدمات'), page: '/services' },
  projects: { icon: FolderGit2, label: () => tl('Projects', 'প্রজেক্ট', 'المشاريع'), page: '/projects' },
  media: { icon: PlayCircle, label: () => tl('Media', 'মিডিয়া', 'الوسائط'), page: '/media' },
  reviews: { icon: Star, label: () => tl('Reviews', 'রিভিউ', 'التقييمات'), section: 'testimonials' },
  profile: { icon: UserRound, label: () => tl('About', 'পরিচিতি', 'نبذة'), page: '/about' },
  whatsapp: { icon: MessageCircle, label: () => 'WhatsApp', href: w => `https://wa.me/${w.replace(/\D/g, '')}` },
  call: { icon: Headset, label: () => tl('Call', 'কল', 'اتصال'), section: 'contact' },
};

/** Labels for the dashboard's item picker. */
export const MOBILE_NAV_LABELS: Record<MobileNavKey, string> = {
  home: 'Home', classes: 'Classes (Teaching)', book: 'Book a session', blog: 'Blog', contact: 'Contact', services: 'Services',
  projects: 'Projects', media: 'Videos & photos', reviews: 'Reviews', profile: 'About / profile', whatsapp: 'WhatsApp chat',
  call: 'Call menu',
};

/** Which home-page section is on screen, for the highlighted tab. */
const useActiveSection = (ids: string[], enabled: boolean) => {
  const [active, setActive] = useState('');
  useEffect(() => {
    if (!enabled) return;
    const on = () => {
      const line = window.innerHeight * 0.35;
      let cur = '';
      const doc = document.documentElement;
      if (window.scrollY + window.innerHeight >= doc.scrollHeight - 4) {
        // At the very bottom, the last section in the list wins
        const last = [...ids].reverse().find(id => document.getElementById(id));
        setActive(last || ''); return;
      }
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= line && r.bottom > line) cur = id;
      }
      setActive(cur);
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
  }, [ids.join('|'), enabled]);
  return active;
};

/**
 * Phone-only bottom navigation. `onHome` = one of the main site pages (they all end with the
 * booking and contact sections, so those scroll in place); blog pages link back to the site.
 */
export const MobileNav = ({ cfg, whatsapp, onHome, activeKey }: { cfg: MobileNavCfg; whatsapp: string; onHome: boolean; activeKey?: MobileNavKey }) => {
  const items = cfg.items.map(k => ({ key: k, ...MOBILE_NAV_ITEMS[k] }));
  const sections = items.map(i => i.section).filter(Boolean) as string[];
  const activeSection = useActiveSection(sections, onHome && cfg.enabled);
  if (!cfg.enabled || items.length < 3) return null;
  const mid = Math.floor(items.length / 2);

  const here = window.location.pathname.replace(/\/+$/, '') || '/';
  const go = (e: React.MouseEvent<HTMLAnchorElement>, section?: string, page?: string, key?: MobileNavKey) => {
    // "Book" opens the Tutoring / Service chooser and "Call" the call menu on the main pages (the blog links back to them).
    if (key === 'book' && onHome) { e.preventDefault(); openBookChooser(); return; }
    if (key === 'call' && onHome) { e.preventDefault(); openCallMenu(); return; }
    // Tapping the page you are on goes back to its top
    if (page && page === here && !activeSection) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (!onHome || !section) return;
    const el = document.getElementById(section);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    history.replaceState(null, '', `#${section}`);
  };

  return (
    <nav aria-label={tl('Quick navigation', 'দ্রুত নেভিগেশন')}
      className="fixed inset-x-0 bottom-0 z-[95] border-t border-fuchsia-200/70 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgba(76,29,149,0.12)] dark:border-fuchsia-500/15 dark:bg-[#07011a] md:hidden">
      <ul className="mx-auto grid h-16 max-w-md" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((it, i) => {
          const Icon = it.icon;
          const href = it.href ? it.href(whatsapp) : it.page ? it.page : onHome ? `#${it.section}` : `/#${it.section}`;
          const external = /^https?:/.test(href);
          const isActive = activeKey ? activeKey === it.key : activeSection ? it.section === activeSection : it.page === here;
          const label = it.label();
          if (i === mid) return (
            <li key={it.key} className="relative flex justify-center">
              <a href={href} onClick={e => go(e, it.section, it.page, it.key)} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className="absolute -top-5 flex flex-col items-center gap-1" aria-label={label}>
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 via-fuchsia-600 to-pink-500 text-white shadow-lg shadow-fuchsia-600/40 ring-4 ring-white transition active:scale-95 dark:ring-[#07011a]">
                  <Icon size={24} strokeWidth={2.2} />
                </span>
                <span className="text-[10.5px] font-bold leading-none text-fuchsia-700 dark:text-fuchsia-300">{label}</span>
              </a>
            </li>
          );
          return (
            <li key={it.key} className="flex">
              <a href={href} onClick={e => go(e, it.section, it.page, it.key)} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-bold leading-none transition active:scale-95 ${isActive ? 'text-fuchsia-600 dark:text-fuchsia-300' : 'text-slate-500 dark:text-slate-400'}`}>
                {isActive && <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-gradient-to-r from-purple-600 to-fuchsia-500" />}
                <Icon size={21} strokeWidth={isActive ? 2.4 : 2} />
                <span className="max-w-full truncate px-0.5">{label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

/** Bottom padding the page needs on phones so the bar never covers content. */
export const mobileNavPad = 'pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0';
