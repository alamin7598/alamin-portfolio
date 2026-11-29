/**
 * The master prompt (Markdown) for a new client's site: the owner's project standard, the chosen modules with what
 * each part does, the identity wording, the look and layout of this site, booking, legal pages, versioning, the
 * settings template, environment variables, phases and the build / test checklist. No private data: the whole text
 * is scrubbed with the same rules as the template (shared/export.ts).
 */
import {
  PAGE_LABEL, PART_DETAILS, PLACEHOLDERS, briefFeatures, chosenModules, scrubText,
  type ClientBrief, type PrivateValue, type SiteTemplate,
} from '../../../shared/export.js';
import { PRESETS, type Tri } from '../../../shared/features.js';
import { categoryOn, homeSectionMeta, linkHref, lookColours, sectionFeatureOn, type ActionButton, type MenuLink } from '../../../shared/siteLook.js';
import type { FeatureSettings } from '../../../shared/features.js';
import { PROJECT_STANDARD } from './standard.js';

const SECTION_ABOUT: Record<string, string> = {
  hero: 'Hero: the one <h1>, photo or logo, roles, the two hero buttons',
  finder: '"What are you looking for?" finder (service choices that open the right page or booking)',
  glance: '"At a glance": short numbers and facts',
  services: 'Services cards',
  teaching: 'Classes: courses and plans',
  programs: 'Programs & seminars now open for enrolment',
  projects: 'Featured projects',
  about: 'About me / about us',
  journey: 'Journey & skills',
  platforms: 'Platforms and workflows',
  automations: 'Automations showcase',
  media: 'Videos and photos',
  reviews: 'Reviews (approved only, by the review display rules)',
  team: '"My team" (members chosen for the website)',
  community: 'Ongoing campaigns and totals',
  blog: 'Latest articles',
  faq: 'FAQ (FAQPage JSON-LD)',
  leadMagnet: 'Free guide offer (collects leads)',
  contact: 'Contact & booking (the booking chooser, contact form, call menu)',
};
const ACTION_ABOUT: Record<string, string> = {
  chooser: 'opens the booking chooser', tutoring: 'opens class booking', service: 'opens service booking', contact: 'goes to the contact section',
  whatsapp: 'opens WhatsApp (https://wa.me/<number>)', call: 'opens the call menu', link: 'opens a link',
};
const PAGE_URL: Record<string, string> = { home: '/', about: '/about', teaching: '/teaching', services: '/services', projects: '/projects', media: '/media', blog: '/blog', contact: '#contact', privacy: '/privacy', terms: '/terms' };

const en = (t: Partial<Tri> | undefined) => (t?.en || '').trim();
const linkLine = (l: MenuLink) => {
  const where = l.kind === 'page' ? `page ${PAGE_URL[l.value] || l.value}` : l.kind === 'section' ? `section #${l.value}` : `link ${l.value}`;
  return `${en(l.label) || '(built-in label)'} → ${where}`;
};
const buttonLine = (b: ActionButton, s: FeatureSettings) => {
  if (!b.show) return 'hidden';
  // Booking of a category that is not chosen: the site sends the visitor to what is left
  const off = (b.action === 'tutoring' || b.action === 'service') && !categoryOn(s, b.action);
  const what = off ? `${ACTION_ABOUT[b.action]} (not chosen for this client: use the booking chooser, or the contact section when no booking is chosen)` : ACTION_ABOUT[b.action] || b.action;
  return `${en(b.label) || '(built-in label)'}: ${what}${b.action === 'link' && b.href ? ` (${b.href})` : ''}`;
};
/** Links to pages and sections of modules that are off are left out (outside links stay, as placeholders). */
const shown = (links: MenuLink[], s: FeatureSettings) => links.filter(l => l.kind === 'url' || linkHref(l, s));
const yes = (v: boolean) => (v ? 'yes' : 'no');

export const buildPrompt = (o: { brief: ClientBrief; template: SiteTemplate; version: string; date: string; priv: PrivateValue[] }): string => {
  const { brief: b, template: tpl } = o;
  const s = briefFeatures(b);
  const mods = chosenModules(s);
  const org = b.identity === 'organization';
  const name = b.name || 'the client';
  const preset = PRESETS.find(p => p.id === b.preset);
  const langs = ['English', ...(b.langs.bn ? ['Bangla'] : []), ...(b.langs.ar ? ['Arabic (right to left)'] : [])];
  const L: string[] = [];
  const h = (n: number, t: string) => L.push('', `${'#'.repeat(n)} ${t}`, '');
  const p = (...t: string[]) => L.push(...t);

  p(`# Master prompt: website for ${name}`, '');
  p(`> Made with Settings → Design export on ${o.date} (platform v${o.version}). Give this whole file to the AI coding agent`,
    '> (for example Claude Code) at the start of the new project, together with the settings template (.json) exported with it.',
    '> It contains no private data: names, contacts, keys and payment details are placeholders such as {{EMAIL}}.');

  h(2, '1. Your task');
  p('Build a new website with an admin dashboard for the client below, as one codebase that runs on Hostinger and on Vercel.',
    'Follow the project rules in section 3 exactly, build only the modules in section 4, and give the site the look in section 6.',
    'Work in the phases of section 13 and finish each with the checklist in section 14. Ask the owner only when something here is unclear.');

  h(2, '2. The client');
  p(`1. Name: ${b.name || '{{NAME}} (not given yet)'}`,
    `2. Who the site is for: ${org ? 'an organisation' : 'a person'}`,
    `3. Kind of site: ${preset ? `${preset.name.en} (${preset.what.en})` : 'custom choice of modules'}`,
    `4. Languages: ${langs.join(', ')}`,
    `5. Domain: ${b.domain || 'not chosen yet (use SITE_URL; never write the domain in code)'}`,
    `6. Hosting: ${b.host === 'vercel' ? 'Vercel, with DB_DRIVER=postgres (Supabase). Must still run unchanged on Hostinger.' : 'Hostinger (Node.js app, Express preset, entry server.js) with DB_DRIVER=mysql. Must still run unchanged on Vercel.'}`);
  if (b.notes) p('', '**Notes from the owner:**', '', ...b.notes.split('\n').map(x => `> ${x}`));

  h(2, '3. Project rules (the owner\'s standard)');
  p('Save the block below, unchanged, as CLAUDE.md at the root of the new repository and follow it in every session.', '');
  // Fenced with four backticks (the text itself only uses single ones), so it is copied exactly
  p('````markdown', PROJECT_STANDARD, '````');

  h(2, '4. Modules to build');
  const nParts = mods.reduce((n, x) => n + x.parts.length, 0);
  p(`Build exactly these ${mods.length} modules and ${nParts} parts, and no others. Each part has its own switch in Settings → Modules Store`,
    '(required parts are always on while their module is on; a part that needs another is off while that one is off).',
    'A part that is off hides its dashboard pages, website sections, pages and forms and leaves the sitemap and llms.txt; nothing is deleted.', '',
    '| Module | Parts |', '|---|---|',
    ...mods.map(x => `| ${x.m.name.en} | ${x.parts.map(pt => `${pt.name.en}${pt.required ? ' (required)' : ''}`).join(', ')} |`));
  for (const x of mods) {
    h(3, `Module: ${x.m.name.en}`);
    p(x.m.what.en);
    for (const pt of x.parts) {
      const key = `${x.m.id}.${pt.id}`;
      const d = PART_DETAILS[key] || { data: 'See the purpose.' };
      h(4, `Part: ${pt.name.en} (\`${key}\`)`);
      p(`- Purpose: ${pt.what.en}`,
        `- Switch: ${pt.required ? 'required (on while the module is on)' : 'optional'}${pt.needs?.length ? `; needs ${pt.needs.map(n => `\`${n}\``).join(', ')}` : ''}`,
        `- Data it stores: ${d.data}`,
        `- Dashboard pages: ${pt.pages?.length ? pt.pages.map(pg => PAGE_LABEL[pg] || pg).join(', ') : 'none of its own (lives inside other pages or Settings)'}`,
        `- Public pages and forms: ${d.public?.length ? d.public.join('; ') : 'none (dashboard only, never public)'}`,
        `- Settings: ${d.settings || 'none of its own'}`,
        `- Integrations: ${d.integrations?.length ? d.integrations.join('; ') : 'none'}`);
    }
  }

  h(2, '5. Identity and wording');
  p(org
    ? '- An organisation: say "we" and "us", "Company profile", "Company dashboard", role "Admin". JSON-LD: Organization (LocalBusiness when it has an address), with sameAs and services.'
    : '- A person: say "I" and "me", "My profile", "Owner dashboard", role "Owner". JSON-LD: Person, with sameAs, jobTitle and services.',
  '- The dashboard follows the same switch (Settings → My profile → Identity type) everywhere, in all languages.',
  '- The name, title, contact details, call menu and social links come from Settings → My profile; nothing personal is written in code.');

  h(2, '6. Look and layout');
  const look = tpl.look;
  const c = lookColours(look);
  const y = tpl.layout;
  p('### Colours, theme and fonts', '',
    `1. Colour preset: ${look.palette}; main colour ${c.primary}, second colour ${c.secondary} (gradients go from the main to the second colour).`,
    '2. Build a full 50–950 scale from each colour with these contrast rules: white text on 500 at least 3:1 (bold), on 600 and 700 at least 4.5:1; 300 and 400 text on the dark page at least 4.5:1.',
    `3. Theme: ${look.theme} by default, with a light / dark / system switch for visitors.`,
    `4. Background: ${look.background} (aurora = soft moving 3D background, plain = one colour, soft = calm gradient, pattern = soft gradient with dots).`,
    '5. Fonts (Google Fonts, preconnect + one stylesheet): headings "Outfit", text "Plus Jakarta Sans", Bangla "Hind Siliguri", Arabic "Noto Kufi Arabic" (Quran text "Amiri").',
    '6. The owner changes colours, theme and background in Settings → Site look; the defaults are the values above.');
  p('', '### Header', '',
    `1. Logo / photo: ${y.branding.mark} in a ${y.branding.shape} frame, ${y.branding.size}px; ring ${yes(y.branding.ring)}, online dot ${yes(y.branding.status)}, name next to it ${yes(y.branding.showName)}.`,
    `2. "Home" link first: ${yes(y.header.home)}. Menu links (at most 5):`,
    ...(shown(y.header.links, s).length ? shown(y.header.links, s).map(l => `   - ${linkLine(l)}`) : ['   - (none)']),
    `3. Book button: ${buttonLine(y.header.book, s)}.`,
    `4. Call button: ${y.header.call.show ? 'shown (opens the call menu)' : 'hidden'}; WhatsApp button: ${y.header.whatsapp.show ? 'shown' : 'hidden'}.`,
    `5. Language menu: ${yes(y.header.language.show)}; theme menu: ${yes(y.header.theme.show)}; text size: ${yes(y.header.textSize.show)}.`,
    `6. Phone bottom bar: ${y.mobileNav.enabled ? `on, items ${y.mobileNav.items.join(', ')} (the middle one raised)` : 'off'}; floating "Book" button on larger screens: ${yes(y.mobileNav.desktopButton)}.`,
    '7. A link whose module is off is left out by itself (those are not listed here). Everything here is editable in Settings → Header & footer.');
  p('', '### Footer', '',
    '1. Links (at most 5):', ...(shown(y.footer.links, s).length ? shown(y.footer.links, s).map(l => `   - ${linkLine(l)}`) : ['   - (none)']),
    `2. Copyright line: ${en(y.footer.copyright) || 'built-in "© {year} {{NAME}}"'}.`,
    `3. Contact details: ${yes(y.footer.showContact)}; social links: ${yes(y.footer.showSocial)}; call menu: ${yes(y.footer.showCallMenu)}.`,
    '4. Always: links to /privacy and /terms, and the version badge (section 10).');
  const secs = y.sections.filter(x => x.on && sectionFeatureOn(x.key, s) && homeSectionMeta(x.key));
  p('', '### Home page', '',
    'Sections in this order (each can be switched off and moved in Settings → Home & portfolio):',
    ...secs.map((x, i) => `${i + 1}. ${SECTION_ABOUT[x.key] || x.key}`),
    '', 'Hero buttons:', ...y.heroButtons.map((bt, i) => `${i + 1}. ${buttonLine(bt, s)}`));
  p('', '### Languages', '',
    `1. Website and dashboard in ${langs.join(', ')}. Every visible dashboard string goes through t('English'), with dictionaries per area and a check that fails on a missing translation.`,
    '2. Content fields are stored in every language ({ en, bn, ar }) and fall back to English. Public pages take ?lang=; Arabic pages use dir="rtl".',
    '3. Names, amounts and the client\'s own text are never translated; digits stay Latin.');

  h(2, '7. Booking');
  const cats = tpl.bookingCategories.filter(x => x.on);
  if (!cats.length) p('No online booking module is chosen: the site has a contact form and the call menu instead of a booking flow.');
  else {
    const card = (id: 'tutoring' | 'service') => `${id === 'tutoring' ? 'Classes (tutoring)' : 'Services (consultations)'}${en(y.chooser[id].title) ? `, card title "${en(y.chooser[id].title)}"` : ''}${en(y.chooser[id].desc) ? `, text "${en(y.chooser[id].desc)}"` : ''}`;
    p(`1. The booking chooser shows one card per category that is on and has an active session type: ${cats.map(x => card(x.id)).join('; ')}.`,
      `2. ${cats.length > 1 ? `The "${y.bookingFirst}" card comes first and is highlighted.` : 'With one category the booking list opens straight away (no chooser).'}`,
      '3. Each session type has a category, duration, price (0 = free), meeting provider (Jitsi by default; Google Meet or Zoom when connected) and colour.',
      '4. Weekly hours, minimum notice, days ahead, buffer and blocked dates are set in Settings; two people can never book the same slot (compare-and-set lock).',
      '5. Paid sessions hold the slot for a set number of hours while the guest pays by a method from Settings → Payments and sends the transaction id; the owner verifies it.');
  }

  h(2, '8. Pages, SEO and AI agents');
  p('1. Server-rendered public pages: / (home), /about, /contact, /privacy, /terms, /whats-new, plus the module pages of section 4. One <h1> per page, title, description, canonical, Open Graph tags and JSON-LD.',
    '2. Every public page also answers as Markdown (/page.md and Accept: text/markdown, with Vary: Accept) and HEAD like GET.',
    `3. robots.txt with Content-Signal (AI training ${tpl.agents.aiTrain ? 'allowed' : 'not allowed'} by default), /sitemap.xml, /llms.txt (${tpl.agents.llms ? 'on' : 'off'}), a read-only MCP server at /mcp with /.well-known/mcp/server-card.json (${tpl.agents.mcp ? 'on' : 'off'}), Link headers and WebMCP tools.`,
    '4. Agents and public pages never see private data: bookings, leads, students, clients, donors (unless they agreed), keys.',
    '5. Maintenance mode: a polite "Back soon" page (503 with Retry-After) for visitors while the signed-in owner sees the site.');

  h(2, '9. Legal pages');
  const lg = tpl.legal;
  p(`1. /privacy and /terms are built in, in every site language, worded for ${org ? 'an organisation ("we")' : 'a person ("I")'}, and the owner can replace each with their own text in Settings → Legal pages.`,
    `2. Built-in privacy policy sections: ${lg.privacy.sections.join('; ')}.`,
    `3. Built-in terms sections: ${lg.terms.sections.join('; ')}.`,
    '4. The privacy policy names the tracking tags that are switched on (and only those), and the "last updated" date.');

  h(2, '10. What\'s new and versioning');
  p('1. Every merged pull request is one version (Semantic Versioning): a feature or improvement raises the middle number, a fix or internal change the last one; 0.x until the owner calls 1.0.0.',
    '2. A changelog file lists the versions newest first, with title and summary in every site language; `public: true` entries also appear on the website.',
    `3. The website has /whats-new and a "v0.x · What's new" badge in the footer (${tpl.whatsNew.website ? 'on' : 'off'} by default; badge ${tpl.whatsNew.badge ? 'on' : 'off'}); the dashboard shows a timeline by day with the moment each version went live (recorded by the server on its first start of a new version).`,
    '4. package.json "version" always equals the newest changelog entry (a test checks it).');

  h(2, '11. The settings template');
  p('The .json file exported with this prompt holds the look, layout, modules, identity and languages above, without private data.',
    '1. Build the same Settings → Design export page in the new site (or import the file with a one-off script through the storage door).',
    '2. On the new site: Settings → Design export → Start from a template → choose the file → check the preview → Apply. It never changes contact details, keys or content.',
    '3. Then fill in the placeholders below in the dashboard (never in code):');
  p(...(tpl.placeholders.length ? tpl.placeholders.map(x => `   - ${x.token}: ${x.fill}`) : ['   - (none in this template)']));

  h(2, '12. Environment variables');
  const ids = new Set(mods.flatMap(x => x.parts.map(pt => `${x.m.id}.${pt.id}`)));
  const any = (...k: string[]) => k.some(x => ids.has(x));
  p('Settings live only in environment variables; keep .env.example complete. Optional integrations switch off silently without their keys.', '',
    '| Variable | Needed for |', '|---|---|',
    '| SITE_URL | Public address (emails, sign-in callbacks, SEO pages) |',
    `| DB_DRIVER | ${b.host === 'vercel' ? 'postgres (Supabase)' : 'mysql (Hostinger MySQL)'}; file for tiny sites and tests |`,
    '| DATABASE_URL | mysql:// or postgresql:// connection string |',
    '| LOCAL_STORE_DIR | DB_DRIVER=file only: a folder outside the app folder |',
    '| ADMIN_SETUP_KEY | One-time key for the first admin password |',
    '| CRON_SECRET | Optional daily jobs (reminders) |',
    '| TEST_COPY | 1 on a test copy: noindex, no emails, no meetings, no tracking |',
    ...(any('communication.whatsapp-automation', 'communication.notifications', 'team.assignments') ? ['| WA_TOKEN, WA_PHONE_ID, WA_VERIFY_TOKEN, WA_APP_SECRET | Automatic WhatsApp messages and the signed webhook |'] : []),
    ...(any('communication.assistant') ? ['| ANTHROPIC_API_KEY / OPENAI_API_KEY / GEMINI_API_KEY | Website assistant (one is enough) |'] : []),
    ...(any('marketing.blog') ? ['| META_PAGE_TOKEN, FB_PAGE_ID | Optional: share new articles to a Facebook Page |'] : []),
    '', 'Email (Resend), Google Meet and Zoom keys are entered in Settings → Integrations, kept on the server and never shown again.');

  h(2, '13. Phases');
  p('1. **Set-up.** New repository, CLAUDE.md from section 3, Vite + React, api/*.ts handlers, server.js + server/index.mjs reading vercel.json, the storage door with all four DB_DRIVER backends and compare-and-set, .env.example.',
    '2. **Core site and dashboard.** Admin login (scrypt, HttpOnly SameSite=Strict cookie, CSRF header, lockout), the dashboard shell with menu by business, Settings (My profile, Modules Store, Site look, Header & footer, Home sections, Search & languages, Legal pages, Version, Maintenance, Security & backup with full backup and restore), the public home page and core pages.',
    `3. **Modules.** Build the modules of section 4 in this order, each with its dashboard pages, public pages, settings, switch and tests: ${mods.map(x => x.m.name.en).join(' → ')}.`,
    '4. **Integrations.** Email, meetings, WhatsApp, payments and the others the modules list; each off without its keys, with the manual path always working.',
    '5. **SEO and agents.** JSON-LD, Markdown versions, sitemap, llms.txt, robots.txt, MCP server and WebMCP tools; check that no private data is reachable.',
    '6. **Template and content.** Apply the settings template, fill in the placeholders, add the client\'s real content, legal pages and the first changelog entry.',
    '7. **Launch.** Pull request → review bots → test on the host\'s preview → merge → auto-deploy; download a full backup.');

  h(2, '14. Build and test checklist');
  p('Before every push and at the end of each phase:', '',
    '1. `npm run lint` (tsc --noEmit) passes.',
    '2. `npm test` passes; storage changes are tested on file, mysql and postgres.',
    '3. `npm run build` passes and `npm start` serves the built site; the entry file loads with require() (no top-level await).',
    '4. Every public page: one <h1>, Markdown version, HEAD like GET, maintenance mode respected, module switch respected (off → 404, not in sitemap or llms.txt).',
    '5. Every form: validation and size limits, honeypot and per-IP rate limit, no private data shown back, HTML escaped.',
    '6. Walk every page in English' + (b.langs.bn ? ', Bangla' : '') + (b.langs.ar ? ', Arabic (RTL)' : '') + ' on desktop and at 390px: no console errors, no horizontal overflow, light and dark themes readable.',
    '7. The dashboard translation check reports 0 missing strings.',
    '8. Full backup downloads and restores on an empty store; switching DB_DRIVER after a restore keeps everything.',
    '9. No secrets in code, logs, responses or commits; /llms.txt, /mcp and Markdown pages show no private data.');

  if (tpl.sample && (tpl.sample.services.length || tpl.sample.faqs.length)) {
    h(2, '15. Sample public content');
    p('Starting texts from the owner\'s own public site, to be rewritten for this client (never publish them unchanged).');
    if (tpl.sample.services.length) {
      p('', '### Services', '');
      tpl.sample.services.forEach((x, i) => {
        p(`${i + 1}. **${en(x.title) || 'Service'}**${en(x.desc) ? ` — ${en(x.desc)}` : ''}`);
        x.points.en.filter(Boolean).forEach(pt => p(`   - ${pt}`));
      });
    }
    if (tpl.sample.faqs.length) {
      p('', '### FAQ', '');
      tpl.sample.faqs.forEach((x, i) => p(`${i + 1}. **${en(x.q)}**`, `   ${en(x.a)}`));
    }
  }

  h(2, `${tpl.sample && (tpl.sample.services.length || tpl.sample.faqs.length) ? '16' : '15'}. Private data`);
  p('This prompt and the template were made without any private data of the site they came from. Placeholders:',
    ...Object.entries(PLACEHOLDERS).map(([k, v]) => `- ${k}: ${v}`));
  return scrubText(L.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n', o.priv);
};
