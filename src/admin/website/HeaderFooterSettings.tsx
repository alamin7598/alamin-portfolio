import React from 'react';
import { CalendarCheck, Headset, Languages, LayoutPanelTop, Menu, MonitorSmartphone, PanelBottom, Plus, RotateCcw, Smartphone, Sun, Type } from 'lucide-react';
import { Card, Field, Toggle, btnGhost, input } from '../ui';
import { useT } from '../i18n';
import { BrandMark } from '../../components/Brand';
import { MOBILE_NAV_ITEMS } from '../../components/MobileNav';
import { MOBILE_NAV_KEYS, defaultMobileNav, type MobileNavKey } from '../../data/content';
import { ButtonEditor, LinksEditor, RowTools, TriField, moveIn, usePlaceNames, useLook, useActionDefaults, type SectionProps } from './shared';
import {
  CALL_MAX, CALL_TYPES, DEFAULT_SITE_LOOK, callHref, cleanCallMenu, linkHref, pickTri,
  type CallItem, type CallType, type MenuLink,
} from '../../../shared/siteLook';
import { identityOf } from '../../../shared/features';

/** Settings → Header & footer: menu, header buttons, floating Book button, phone bottom bar, call menu, footer. */

/** The names a visitor would see for these links (for the previews), in the dashboard's language. */
const useLinkNames = () => {
  const names = usePlaceNames();
  const t = useT();
  return (l: MenuLink) => pickTri(l.label, t.lang) || (l.kind === 'page' ? names.pages[l.value] : l.kind === 'section' ? names.sections[l.value] : l.value);
};

/** Header menu: Home and up to five links, their order and names, with a preview of the header. */
export const HeaderMenuCard = (props: SectionProps) => {
  const t = useT();
  const { look, set } = useLook(props);
  const name = useLinkNames();
  const h = look.header;
  const visible = h.links.filter(l => linkHref(l, props.doc.settings));
  return (
    <Card title={<span className="flex items-center gap-2"><Menu size={18} className="text-fuchsia-600" aria-hidden />{t('Header menu')}</span>}
      hint={t('The links at the top of every page (and in the phone menu). Up to five links after Home, in this order. A link to a switched-off module is hidden automatically.')}>
      <div className="mb-5 flex items-center gap-3 overflow-x-auto rounded-2xl border border-a-line bg-a-page px-4 py-3" data-testid="header-preview">
        <BrandMark b={props.doc.content.branding} size={32} status={false} />
        <span className="flex flex-1 items-center gap-4 whitespace-nowrap text-[11px] font-bold uppercase tracking-wider text-a-ink-2">
          {h.home && <span>{t('Home')}</span>}
          {visible.map(l => <span key={l.id}>{name(l)}</span>)}
        </span>
        {h.book.show && <span className="whitespace-nowrap rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-3 py-1 text-[11px] font-bold text-white">{pickTri(h.book.label, t.lang) || t('Book a Call')}</span>}
      </div>
      <Toggle checked={h.home} onChange={home => set(x => ({ ...x, header: { ...x.header, home } }))}>{t('Show “Home” first')}</Toggle>
      <div className="mt-4">
        <LinksEditor testId="header-links" links={h.links} settings={props.doc.settings} onChange={links => set(x => ({ ...x, header: { ...x.header, links } }))} />
      </div>
      <button type="button" className={`${btnGhost} mt-4`} onClick={() => set(x => ({ ...x, header: { ...x.header, home: true, links: DEFAULT_SITE_LOOK.header.links } }))}><RotateCcw size={14} />{t('Restore the default menu')}</button>
    </Card>
  );
};

/** Header buttons: Book (text, what it does), call menu, WhatsApp, and the language / text size / theme menus. */
export const HeaderButtonsCard = (props: SectionProps) => {
  const t = useT();
  const { look, set } = useLook(props);
  const h = look.header;
  const person = identityOf(props.doc.settings) === 'person';
  const setH = (patch: Partial<typeof h>) => set(x => ({ ...x, header: { ...x.header, ...patch } }));
  const tools: [keyof Pick<typeof h, 'language' | 'textSize' | 'theme' | 'whatsapp'>, React.ReactNode, string, string][] = [
    ['language', <Languages size={16} />, t('Language menu'), t('English · বাংলা · العربية (the languages switched on in Settings → Languages).')],
    ['textSize', <Type size={16} />, t('Text size menu'), t('Small · Normal · Large.')],
    ['theme', <Sun size={16} />, t('Theme menu'), t('Light · Dark · Same as device.')],
    ['whatsapp', <Smartphone size={16} />, t('WhatsApp button'), t('A green WhatsApp button next to the menu (needs your WhatsApp number in Profile).')],
  ];
  return (
    <Card title={<span className="flex items-center gap-2"><LayoutPanelTop size={18} className="text-fuchsia-600" aria-hidden />{t('Header buttons')}</span>}
      hint={t('The buttons on the right of the header. Language, text size and theme open a small menu when the mouse rests on them, on a tap, or with the keyboard.')}>
      <div className="space-y-6">
        <section className="rounded-2xl border border-a-line p-4">
          <h4 className="mb-3 flex items-center gap-2 font-bold text-a-ink"><CalendarCheck size={16} className="text-fuchsia-600" aria-hidden />{t('Book button')}</h4>
          <ButtonEditor testId="header-book" b={h.book} place="header" person={person} onChange={book => setH({ book })} />
        </section>
        <section className="rounded-2xl border border-a-line p-4">
          <h4 className="mb-3 flex items-center gap-2 font-bold text-a-ink"><Headset size={16} className="text-fuchsia-600" aria-hidden />{t('Call menu button')}</h4>
          <Toggle checked={h.call.show} onChange={show => setH({ call: { ...h.call, show } })}>{t('Show a call button that lists your numbers and apps')}</Toggle>
          <div className={`mt-3 ${h.call.show ? '' : 'opacity-50'}`}>
            <TriField label={t('Text on the button (optional)')} value={h.call.label} onChange={label => setH({ call: { ...h.call, label } })} hint={t('Empty = only the headset icon.')} />
          </div>
        </section>
        <div className="grid gap-3 sm:grid-cols-2">
          {tools.map(([k, icon, name, hint]) => (
            <div key={k} className="rounded-xl border border-a-line p-3.5">
              <Toggle checked={h[k].show} onChange={show => setH({ [k]: { show } } as Partial<typeof h>)}><span className="flex items-center gap-2 font-semibold text-a-ink"><span className="text-fuchsia-600">{icon}</span>{name}</span></Toggle>
              <p className="mt-1.5 ps-14 text-xs text-a-muted">{hint}</p>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
};

/** The floating "Book" button on computers (stored with the phone bar, content.mobileNav.desktopButton). */
export const FloatingBookCard = ({ doc, update }: SectionProps) => {
  const t = useT();
  const nav = doc.content.mobileNav;
  return (
    <Card title={<span className="flex items-center gap-2"><MonitorSmartphone size={18} className="text-fuchsia-600" aria-hidden />{t('Floating Book button')}</span>}
      hint={t('A small button at the bottom corner on laptops and desktops. It appears after the visitor scrolls past the top and opens the Tutoring / Service chooser.')}>
      <Toggle checked={nav.desktopButton !== false} onChange={desktopButton => update(d => ({ content: { ...d.content, mobileNav: { ...d.content.mobileNav, desktopButton } } }))}>{t('Show the floating Book button on computers')}</Toggle>
    </Card>
  );
};

/** Phone bottom bar: on/off and up to five buttons (the middle one raised). Same stored setting as before (content.mobileNav). */
export const PhoneBarCard = ({ doc, update, flash }: SectionProps) => {
  const t = useT();
  const nav = doc.content.mobileNav;
  const names: Record<MobileNavKey, string> = {
    home: t('Home'), classes: t('Classes (Teaching)'), book: t('Book (opens the chooser)'), blog: t('Blog'), contact: t('Contact'), services: t('Services'),
    projects: t('Projects'), media: t('Videos & photos'), reviews: t('Reviews'), profile: t('About / profile'), whatsapp: t('WhatsApp chat'), call: t('Call menu'),
  };
  const setNav = (patch: Partial<typeof nav>) => update(d => ({ content: { ...d.content, mobileNav: { ...d.content.mobileNav, ...patch } } }));
  const setSlot = (i: number, k: MobileNavKey | '') => {
    const next = [...nav.items];
    if (k) next[i] = k; else next.splice(i, 1);
    const clean = next.filter((v, j) => v && next.indexOf(v) === j).slice(0, 5);
    if (clean.length < 3) return flash('err', t('Keep at least 3 buttons.'));
    setNav({ items: clean });
  };
  const slots = nav.items.slice(0, 5);
  return (
    <Card title={<span className="flex items-center gap-2"><PanelBottom size={18} className="text-fuchsia-600" aria-hidden />{t('Phone bottom bar')}</span>}
      hint={t('A fixed bar at the bottom of the screen on phones, like an app. Three to five buttons; the middle one is raised and highlighted. Buttons of switched-off modules are left out.')}>
      <div className="space-y-5">
        <Toggle checked={nav.enabled} onChange={enabled => setNav({ enabled })}>{t('Show the bottom bar on phones')}</Toggle>
        <div className="grid gap-3 sm:grid-cols-5" data-testid="phone-bar-slots">
          {Array.from({ length: 5 }, (_, i) => (
            <Field key={i} label={i === Math.floor(Math.max(3, slots.length) / 2) ? t('Middle (highlighted)') : t('Button {n}', { n: i + 1 })}>
              <select className={input} value={nav.items[i] || ''} onChange={e => setSlot(i, e.target.value as MobileNavKey | '')}>
                {i >= 3 && <option value="">{t('— none —')}</option>}
                {MOBILE_NAV_KEYS.map(k => <option key={k} value={k}>{names[k]}</option>)}
              </select>
            </Field>
          ))}
        </div>
        <div className="mx-auto max-w-sm overflow-hidden rounded-2xl border border-a-line bg-a-page" aria-hidden>
          <div className="grid h-16 items-center" style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0,1fr))` }}>
            {slots.map((k, i) => { const it = MOBILE_NAV_ITEMS[k]; const Icon = it.icon; const mid = i === Math.floor(slots.length / 2); return (
              <span key={k} className={`flex flex-col items-center gap-1 text-[10.5px] font-bold ${mid ? 'text-fuchsia-600' : 'text-a-muted'}`}>
                <span className={mid ? 'flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white' : ''}><Icon size={mid ? 20 : 18} /></span>{names[k].split(' (')[0]}
              </span>
            ); })}
          </div>
        </div>
        <button type="button" className={btnGhost} onClick={() => setNav({ enabled: defaultMobileNav.enabled, items: defaultMobileNav.items })}><RotateCcw size={14} />{t('Restore default buttons')}</button>
      </div>
    </Card>
  );
};

/** Call menu: the numbers and apps the header, footer and phone bar call button list. Empty = Profile's phone, WhatsApp, email. */
export const CallMenuCard = ({ doc, update }: SectionProps) => {
  const t = useT();
  const items: CallItem[] = (doc.settings.callMenu?.items as CallItem[] | undefined) || [];
  const typeNames: Record<CallType, string> = { phone: t('Phone call'), whatsapp: 'WhatsApp', telegram: 'Telegram', viber: 'Viber', messenger: 'Messenger', email: t('Email') };
  const holders: Record<CallType, string> = { phone: '+8801XXXXXXXXX', whatsapp: '8801XXXXXXXXX', telegram: '@username', viber: '+8801XXXXXXXXX', messenger: 'page.name', email: 'name@example.com' };
  const setItems = (next: CallItem[]) => update(d => ({ settings: { ...d.settings, callMenu: { items: next } } }));
  const set = (i: number, patch: Partial<CallItem>) => setItems(items.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  const fromProfile = () => setItems(cleanCallMenu([{ type: 'whatsapp', value: doc.settings.whatsapp }, { type: 'phone', value: doc.settings.phone }, { type: 'email', value: doc.settings.email }]).items);
  return (
    <Card title={<span className="flex items-center gap-2"><Headset size={18} className="text-fuchsia-600" aria-hidden />{t('Call menu')}</span>}
      hint={t('Every way to reach you, in one small menu (header, footer and phone bar). WhatsApp and a phone call show as big tiles. Leave the list empty to use the phone, WhatsApp and email from Profile.')}>
      <div className="space-y-3" data-testid="call-menu-items">
        {items.length === 0 && <p className="rounded-xl border border-dashed border-a-line p-4 text-sm text-a-muted">{t('Using your Profile details: WhatsApp, phone and email.')}</p>}
        {items.map((c, i) => {
          const bad = !!c.value && !callHref(c.type, c.value);
          return (
            <div key={i} className="rounded-2xl border border-a-line p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <select className={`${input} !min-h-10 !w-auto`} aria-label={t('Type')} value={c.type} onChange={e => set(i, { type: e.target.value as CallType })}>
                  {CALL_TYPES.map(x => <option key={x} value={x}>{typeNames[x]}</option>)}
                </select>
                <input className={`${input} !min-h-10 min-w-0 flex-1`} dir="ltr" aria-label={t('Number or address')} placeholder={holders[c.type]} maxLength={120} value={c.value} onChange={e => set(i, { value: e.target.value })} />
                <RowTools i={i} count={items.length} onMove={(k, d) => setItems(moveIn(items, k, d))} onDelete={() => setItems(items.filter((_, k) => k !== i))} />
              </div>
              {bad && <p className="mt-2 text-xs font-semibold text-rose-600">{t('This does not look like a valid {type}. It is left out until it is fixed.', { type: typeNames[c.type] })}</p>}
              <div className="mt-3"><TriField label={t('Name (optional)')} value={c.label} onChange={label => set(i, { label })} placeholder={{ en: typeNames[c.type], bn: typeNames[c.type], ar: typeNames[c.type] }} /></div>
            </div>
          );
        })}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnGhost} disabled={items.length >= CALL_MAX} onClick={() => setItems([...items, { type: 'phone', value: '', label: { en: '', bn: '', ar: '' } }])}><Plus size={14} />{t('Add a number or app')}</button>
          {items.length === 0 && <button type="button" className={btnGhost} onClick={fromProfile}>{t('Start from my Profile details')}</button>}
        </div>
      </div>
    </Card>
  );
};

/** Footer: up to five links (beside the header menu), the contact column, social icons, call menu and the copyright line. */
export const FooterCard = (props: SectionProps) => {
  const t = useT();
  const { look, set } = useLook(props);
  const f = look.footer;
  const setF = (patch: Partial<typeof f>) => set(x => ({ ...x, footer: { ...x.footer, ...patch } }));
  return (
    <Card title={<span className="flex items-center gap-2"><PanelBottom size={18} className="text-fuchsia-600" aria-hidden />{t('Footer')}</span>}
      hint={t('The bottom of every page. The first column repeats the header menu; these links make the second column.')}>
      <div className="space-y-6">
        <LinksEditor testId="footer-links" links={f.links} settings={props.doc.settings} onChange={links => setF({ links })} />
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-a-line p-3.5"><Toggle checked={f.showContact} onChange={showContact => setF({ showContact })}>{t('Contact details')}</Toggle><p className="mt-1.5 ps-14 text-xs text-a-muted">{t('Phone, email and address from Profile.')}</p></div>
          <div className="rounded-xl border border-a-line p-3.5"><Toggle checked={f.showSocial} onChange={showSocial => setF({ showSocial })}>{t('Social icons')}</Toggle><p className="mt-1.5 ps-14 text-xs text-a-muted">{t('The social links from Profile.')}</p></div>
          <div className="rounded-xl border border-a-line p-3.5"><Toggle checked={f.showCallMenu} onChange={showCallMenu => setF({ showCallMenu })}>{t('Call menu')}</Toggle><p className="mt-1.5 ps-14 text-xs text-a-muted">{t('A button that opens your call menu.')}</p></div>
        </div>
        <TriField label={t('Copyright line')} max={160} value={f.copyright} onChange={copyright => setF({ copyright })}
          placeholder={{ en: '© {year} Al Amin • Designed with professional integrity' }} hint={t('Empty = the built-in line. {year} becomes the current year.')} />
        <button type="button" className={btnGhost} onClick={() => setF({ links: DEFAULT_SITE_LOOK.footer.links })}><RotateCcw size={14} />{t('Restore the default footer links')}</button>
      </div>
    </Card>
  );
};
