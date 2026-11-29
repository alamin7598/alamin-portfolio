import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, Eye, EyeOff, FileText, ImagePlus, Loader2, Menu as MenuIcon, PanelBottom, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { adminApi } from './api';
import { Card, Empty, Field, PageHead, Pill, Toggle, btnGhost, btnPrimary, input } from './ui';
import { MarkdownEditor } from './blogAdmin';
import { uploadPhoto } from './mediaAdmin';
import { dateLocale, useT } from './i18n';
import { confirmLeave, useLeaveGuard } from './leaveGuard';
import type { SiteDocT } from './pages';
import { featureOn } from '../../shared/features';
import { whatsNewOf } from '../../shared/promotions';
import {
  BUILTIN_PAGES, DEFAULT_MENUS, builtinOn, emptyTri, menusOf, pagePath, slugFrom, slugOk, txt,
  type BuiltinPage, type CustomPage, type MenuWhere, type Menus, type PageLang, type PageSummary, type PagesIndex,
} from '../../shared/pages';

/**
 * Dashboard → Marketing → Pages (part "marketing.pages"): the owner's own pages at /p/<slug> in English, Bangla and
 * Arabic (Markdown, like the blog), published or hidden, with SEO fields; the built-in pages with their switches;
 * and the order of the website's header menu and footer links (shared/pages.ts → menuPages()).
 */
type Flash = (k: 'ok' | 'err', t: string) => void;
type P = { doc?: SiteDocT | null; update?: (patch: Partial<SiteDocT>) => void; flash: Flash };
type Draft = Omit<CustomPage, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: string; updatedAt?: string };
const LANGS: { id: PageLang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'bn', label: 'বাংলা' }, { id: 'ar', label: 'العربية' }];

const blank = (): Draft => ({ slug: '', status: 'hidden', title: emptyTri(), body: emptyTri(), seo: { title: emptyTri(), description: emptyTri(), image: '', noindex: false } });
const fmt = (iso: string) => new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'medium' }).format(new Date(iso));
const iconBtn = 'flex h-9 w-9 items-center justify-center rounded-lg text-a-muted hover:bg-a-hover hover:text-a-ink disabled:opacity-30';

/* ---------------------------------------------------------------- editor */

const PageEditor = ({ initial, menus, onDone, flash }: { initial: Draft; menus: Menus; onDone: (changed: boolean) => void; flash: Flash }) => {
  const t = useT();
  const [d, setD] = useState<Draft>(initial);
  const [lang, setLang] = useState<PageLang>('en');
  const key = initial.id ? `c:${initial.id}` : '';
  const [inMenu, setInMenu] = useState({ header: !!key && menus.header.includes(key), footer: !!key && menus.footer.includes(key) });
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [imgBusy, setImgBusy] = useState(false);
  const imgRef = useRef<HTMLInputElement>(null);
  useLeaveGuard(touched);
  const set = (patch: Partial<Draft>) => { setTouched(true); setD(x => ({ ...x, ...patch })); };
  const setTri = (k: 'title' | 'body', v: string) => { setTouched(true); setD(x => ({ ...x, [k]: { ...x[k], [lang]: v } })); };
  const setSeo = (patch: Partial<Draft['seo']>) => { setTouched(true); setD(x => ({ ...x, seo: { ...x.seo, ...patch } })); };
  const autoSlug = slugFrom(d.title.en) || slugFrom(d.title.bn);
  const slugShown = d.slug || autoSlug;
  const slugBad = !!d.slug && !slugOk(slugFrom(d.slug));

  const save = async (status?: Draft['status']) => {
    setSaving(true);
    try {
      const r = await adminApi<{ page: CustomPage; menus: Menus }>('pages_save', { page: { ...d, status: status || d.status }, menu: inMenu });
      setD(r.page);
      setTouched(false);
      flash('ok', r.page.status === 'published' ? t('Page published — it is live on the website.') : t('Page saved (hidden from visitors).'));
      onDone(true);
    } catch (e: any) { flash('err', e.message); } finally { setSaving(false); }
  };
  const del = async () => {
    if (!d.id || !confirm(t('Delete this page permanently?'))) return;
    try { await adminApi('pages_delete', { id: d.id }); flash('ok', t('Page deleted.')); onDone(true); } catch (e: any) { flash('err', e.message); }
  };
  const onImage = async (f?: File) => {
    if (!f) return;
    setImgBusy(true);
    try { setSeo({ image: await uploadPhoto(f) }); } catch (e: any) { flash('err', e.message); } finally { setImgBusy(false); if (imgRef.current) imgRef.current.value = ''; }
  };

  return (
    <>
      <PageHead title={d.id ? t('Edit page') : t('New page')} sub={t('Write in English, Bangla and Arabic — an empty language shows the English text.')}
        action={<button className={btnGhost} onClick={() => { if (confirmLeave(touched)) onDone(false); }}><ArrowLeft size={14} />{t('All pages')}</button>} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <div className="inline-flex rounded-lg border border-a-input-line p-0.5" role="tablist" aria-label={t('Language')}>
            {LANGS.map(l => <button key={l.id} type="button" role="tab" aria-selected={lang === l.id} onClick={() => setLang(l.id)} className={`rounded-md px-4 py-1.5 text-xs font-bold ${lang === l.id ? 'bg-fuchsia-600 text-white' : 'text-a-ink-2'}`}>{l.label}</button>)}
          </div>
          <Field label={t('Title')}><input className={`${input} !text-lg font-bold`} dir="auto" lang={lang} value={d.title[lang]} onChange={e => setTri('title', e.target.value)} placeholder={lang === 'en' ? t('e.g. Our approach') : txt(d.title, 'en')} data-testid="page-title" /></Field>
          <Field label={t('Page text')}><MarkdownEditor value={d.body[lang]} onChange={v => setTri('body', v)} flash={flash} lang={lang} /></Field>
          <Card title={t('Search & sharing')} hint={t('Left empty, the title and the first lines of the page are used.')}>
            <div className="space-y-4">
              <Field label={t('Search title')} hint={t('{n} / 70 characters', { n: d.seo.title[lang].length })}><input className={input} dir="auto" lang={lang} maxLength={80} value={d.seo.title[lang]} onChange={e => setSeo({ title: { ...d.seo.title, [lang]: e.target.value } })} /></Field>
              <Field label={t('Search description')} hint={t('{n} / 160 characters', { n: d.seo.description[lang].length })}><textarea className={input} rows={2} dir="auto" lang={lang} maxLength={200} value={d.seo.description[lang]} onChange={e => setSeo({ description: { ...d.seo.description, [lang]: e.target.value } })} /></Field>
              <div>
                <span className="mb-1.5 block text-sm font-semibold text-a-ink-2">{t('Share image')}</span>
                {d.seo.image && <img src={d.seo.image} alt="" className="mb-3 aspect-[1200/630] w-full max-w-sm rounded-lg border border-a-line object-cover" />}
                <input ref={imgRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => onImage(e.target.files?.[0])} />
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btnGhost} disabled={imgBusy} onClick={() => imgRef.current?.click()}>{imgBusy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{d.seo.image ? t('Replace') : t('Upload')}</button>
                  {d.seo.image && <button type="button" className={`${btnGhost} !text-red-400`} onClick={() => setSeo({ image: '' })}>{t('Remove')}</button>}
                </div>
              </div>
              <Toggle checked={d.seo.noindex} onChange={noindex => setSeo({ noindex })}>{t('Hide from search engines (noindex)')}</Toggle>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title={t('Publish')}>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm text-a-ink-2">{t('Status')} {d.status === 'published' ? <Pill tone="green">{t('Published')}</Pill> : <Pill>{t('Hidden')}</Pill>}</div>
              <div className="flex flex-wrap gap-2">
                <button className={btnPrimary} disabled={saving} onClick={() => save('published')} data-testid="page-publish">{saving ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}{d.status === 'published' ? t('Update') : t('Publish')}</button>
                <button className={btnGhost} disabled={saving} onClick={() => save('hidden')}>{d.status === 'published' ? <><EyeOff size={14} />{t('Hide')}</> : <><Save size={14} />{t('Save hidden')}</>}</button>
              </div>
              {d.id && d.status === 'published' && <a className="inline-flex items-center gap-1 text-xs font-bold text-fuchsia-600 hover:underline" href={pagePath(d.slug)} target="_blank" rel="noopener">{t('View on website')} <ExternalLink size={12} /></a>}
            </div>
          </Card>
          <Card title={t('Address & menus')}>
            <div className="space-y-4">
              <Field label={t('Web address')} hint={slugBad ? t('Use 2–60 small letters, numbers and dashes.') : t('Made from the English title when empty.')}>
                <div className="flex items-center gap-1.5"><span className="text-sm text-a-faint" dir="ltr">/p/</span><input className={input} dir="ltr" value={d.slug} placeholder={autoSlug || 'my-page'} onChange={e => set({ slug: e.target.value.toLowerCase() })} /></div>
              </Field>
              {slugShown && <p className="-mt-2 truncate text-xs text-a-faint" dir="ltr">{pagePath(slugFrom(slugShown) || slugShown)}</p>}
              <Toggle checked={inMenu.header} onChange={header => { setTouched(true); setInMenu(m => ({ ...m, header })); }}>{t('Show in the header menu')}</Toggle>
              <Toggle checked={inMenu.footer} onChange={footer => { setTouched(true); setInMenu(m => ({ ...m, footer })); }}>{t('Show in the footer')}</Toggle>
              <p className="text-xs text-a-faint">{t('Change the order under Menus on the Pages list. Hidden pages never show in a menu.')}</p>
            </div>
          </Card>
          {d.id && <button className={`${btnGhost} w-full justify-center !text-red-400`} onClick={del}><Trash2 size={14} />{t('Delete page')}</button>}
        </div>
      </div>
    </>
  );
};

/* ---------------------------------------------------------------- menus */

type Entry = { key: string; name: string; href: string; on: boolean; note?: string };

const MenuList = ({ where, list, all, onChange }: { where: MenuWhere; list: string[]; all: Map<string, Entry>; onChange: (l: string[]) => void }) => {
  const t = useT();
  const [add, setAdd] = useState('');
  const free = [...all.values()].filter(e => !list.includes(e.key));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= list.length) return; const c = [...list]; [c[i], c[j]] = [c[j], c[i]]; onChange(c); };
  return (
    <div className="rounded-xl border border-a-line p-3.5" data-testid={`menu-${where}`}>
      <p className="mb-2 flex items-center gap-2 text-sm font-bold text-a-ink">{where === 'header' ? <MenuIcon size={15} className="text-fuchsia-600" /> : <PanelBottom size={15} className="text-fuchsia-600" />}{where === 'header' ? t('Header menu') : t('Footer links')}<Pill>{list.length}</Pill></p>
      {!list.length ? <p className="rounded-lg border border-dashed border-a-line p-3 text-center text-xs text-a-faint">{t('Nothing in this menu yet.')}</p> : (
        <ol className="space-y-1">
          {list.map((k, i) => {
            const e = all.get(k);
            return (
              <li key={k} className="flex items-center gap-1 rounded-lg bg-a-soft px-2 py-1">
                <span className="w-5 text-center text-xs tabular-nums text-a-faint">{i + 1}</span>
                <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${e?.on ? 'text-a-ink' : 'text-a-faint line-through'}`}>{e?.name || k}</span>
                {e && !e.on && <Pill tone="amber">{e.note || t('off')}</Pill>}
                <button type="button" className={iconBtn} aria-label={t('Move up')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></button>
                <button type="button" className={iconBtn} aria-label={t('Move down')} disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></button>
                <button type="button" className={`${iconBtn} !text-red-400`} aria-label={t('Remove from menu')} onClick={() => onChange(list.filter(x => x !== k))}><X size={14} /></button>
              </li>
            );
          })}
        </ol>
      )}
      {free.length > 0 && (
        <div className="mt-2.5 flex gap-2">
          <select className={input} value={add} onChange={e => setAdd(e.target.value)} aria-label={t('Add a page to this menu')}>
            <option value="">{t('Add a page…')}</option>
            {free.map(e => <option key={e.key} value={e.key}>{e.name}</option>)}
          </select>
          <button type="button" className={btnGhost} disabled={!add} onClick={() => { onChange([...list, add]); setAdd(''); }}><Plus size={14} />{t('Add')}</button>
        </div>
      )}
    </div>
  );
};

/* ---------------------------------------------------------------- page */

export const PagesManagerPage = ({ doc, update, flash }: P) => {
  const t = useT();
  const [idx, setIdx] = useState<PagesIndex | null>(null);
  const [menus, setMenus] = useState<Menus>(DEFAULT_MENUS);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Draft | null>(null);
  const load = useCallback(() => adminApi<PagesIndex>('pages_list').then(r => { setIdx(r); setMenus(menusOf(r)); setDirty(false); }).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  useLeaveGuard(dirty);
  const settings = doc?.settings;
  const customOn = featureOn(settings, 'marketing.pages');

  const statusOf = (b: BuiltinPage): { on: boolean; note?: string } => builtinOn(settings, b.id) ? { on: true }
    : { on: false, note: b.ownSwitch ? t('switched off') : t('module off') };
  const entries = useMemo(() => {
    const m = new Map<string, Entry>();
    for (const b of BUILTIN_PAGES) if (b.linkable) { const s = statusOf(b); m.set(`b:${b.id}`, { key: `b:${b.id}`, name: txt(b.name, t.lang), href: b.path, on: s.on, note: s.note }); }
    for (const p of idx?.pages || []) m.set(`c:${p.id}`, { key: `c:${p.id}`, name: txt(p.title, t.lang) || p.slug, href: pagePath(p.slug), on: customOn && p.status === 'published', note: !customOn ? t('module off') : t('hidden') });
    return m;
  }, [idx, settings, t.lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const setMenu = (where: MenuWhere, list: string[]) => { setMenus(m => ({ ...m, [where]: list })); setDirty(true); };
  const toggleIn = (where: MenuWhere, key: string, on: boolean) => setMenu(where, on ? (menus[where].includes(key) ? menus[where] : [...menus[where], key]) : menus[where].filter(k => k !== key));
  const saveMenus = async () => {
    setSaving(true);
    try { const r = await adminApi<{ menus: Menus }>('pages_menus', { menus }); setMenus(r.menus); setDirty(false); flash('ok', t('Menus saved.')); }
    catch (e: any) { flash('err', e.message); } finally { setSaving(false); }
  };
  const open = async (id: string) => {
    if (!confirmLeave(dirty)) return;
    try { const r = await adminApi<{ page: CustomPage }>('pages_get', undefined, `&id=${encodeURIComponent(id)}`); setEditing(r.page); } catch (e: any) { flash('err', e.message); }
  };

  if (editing) return <PageEditor initial={editing} menus={menus} flash={flash} onDone={changed => { setEditing(null); if (changed) load(); }} />;
  if (!idx) return <Loader2 className="animate-spin text-fuchsia-400" />;
  const pages: PageSummary[] = idx.pages;
  const wn = whatsNewOf(settings);

  return (
    <>
      <PageHead title={t('Pages')} sub={t('Your own pages in three languages, the built-in pages, and the order of the website’s header menu and footer links.')}
        action={<button className={btnPrimary} onClick={() => { if (confirmLeave(dirty)) setEditing(blank()); }} data-testid="page-new"><Plus size={14} />{t('New page')}</button>} />
      <div className="space-y-6">
        {!customOn && <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3.5 text-sm text-amber-800 dark:text-amber-200">{t('Pages is switched off in Settings → Modules: your own pages are not shown on the website until you switch it on.')}</div>}
        <Card title={<span className="flex items-center gap-2"><FileText size={18} className="text-fuchsia-600" aria-hidden />{t('Your pages')} <Pill>{pages.length}</Pill></span>}>
          {!pages.length ? <Empty>{t('No pages yet — press “New page” to write your first one.')}</Empty> : (
            <ul className="divide-y divide-a-line" data-testid="pages-list">
              {pages.map(p => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                  <button type="button" className="min-w-0 flex-1 text-start" onClick={() => open(p.id)}>
                    <div className="truncate text-sm font-semibold text-a-ink">{txt(p.title, t.lang) || p.slug}</div>
                    <div className="mt-0.5 truncate text-xs text-a-faint"><span dir="ltr">{pagePath(p.slug)}</span> · {t('Updated {date}', { date: fmt(p.updatedAt) })}</div>
                  </button>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {menus.header.includes(`c:${p.id}`) && <Pill tone="fuchsia">{t('Header')}</Pill>}
                    {menus.footer.includes(`c:${p.id}`) && <Pill tone="fuchsia">{t('Footer')}</Pill>}
                    {p.status === 'published' ? <Pill tone="green">{t('Published')}</Pill> : <Pill>{t('Hidden')}</Pill>}
                  </div>
                  {p.status === 'published' && <a className={iconBtn} href={pagePath(p.slug)} target="_blank" rel="noopener" aria-label={t('View on website')}><ExternalLink size={14} /></a>}
                  <button type="button" className={iconBtn} aria-label={t('Edit')} onClick={() => open(p.id)}><Pencil size={14} /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t('Menus')} hint={t('The links in the website’s header menu and footer, in this order. Pages whose module is off, or that are hidden, are skipped on the website.')}
          action={<button type="button" className={btnPrimary} disabled={!dirty || saving} onClick={saveMenus} data-testid="menus-save">{saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save menus')}</button>}>
          <div className="grid gap-3 md:grid-cols-2">
            <MenuList where="header" list={menus.header} all={entries} onChange={l => setMenu('header', l)} />
            <MenuList where="footer" list={menus.footer} all={entries} onChange={l => setMenu('footer', l)} />
          </div>
        </Card>

        <Card title={t('Built-in pages')} hint={t('Pages that come with the site. A page whose module is off (Settings → Modules) is not shown on the website.')}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead><tr className="border-b border-a-line text-start text-xs uppercase tracking-wider text-a-faint">
                <th className="py-2 text-start font-semibold">{t('Page')}</th><th className="py-2 text-start font-semibold">{t('Status')}</th>
                <th className="py-2 text-center font-semibold">{t('Header')}</th><th className="py-2 text-center font-semibold">{t('Footer')}</th>
              </tr></thead>
              <tbody className="divide-y divide-a-line">
                {BUILTIN_PAGES.map(b => {
                  const s = statusOf(b);
                  const key = `b:${b.id}`;
                  return (
                    <tr key={b.id} data-testid={`builtin-${b.id}`}>
                      <td className="py-2.5"><div className="font-semibold text-a-ink">{txt(b.name, t.lang)}</div><div className="text-xs text-a-faint" dir="ltr">{b.path || '/lp/…'}</div></td>
                      <td className="py-2.5">
                        {b.ownSwitch && doc && update
                          ? <Toggle checked={wn.website} onChange={website => update({ settings: { ...doc.settings, whatsNew: { ...wn, website } } })}>{wn.website ? t('On') : t('Off')}</Toggle>
                          : s.on ? <Pill tone="green">{t('On')}</Pill> : <Pill tone="amber">{s.note}</Pill>}
                      </td>
                      {(['header', 'footer'] as const).map(w => (
                        <td key={w} className="py-2.5 text-center">
                          {b.linkable
                            ? <input type="checkbox" className="h-4 w-4 accent-fuchsia-600" checked={menus[w].includes(key)} onChange={e => toggleIn(w, key, e.target.checked)} aria-label={`${txt(b.name, t.lang)} — ${w === 'header' ? t('Header') : t('Footer')}`} />
                            : <span className="text-xs text-a-faint">—</span>}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {dirty && <p className="mt-3 text-xs font-semibold text-amber-700 dark:text-amber-300">{t('Menu changes are not saved yet — press “Save menus”.')}</p>}
        </Card>
      </div>
    </>
  );
};
