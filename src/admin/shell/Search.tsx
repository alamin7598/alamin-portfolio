import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarCheck, Contact, CornerDownLeft, FileText, Gift, GraduationCap, LayoutDashboard, Loader2, Newspaper, Receipt, Search, Wallet, type LucideIcon } from 'lucide-react';
import { adminApi } from '../api';
import { useT, type T } from '../i18n';
import { Card, Empty, PageHead, Pill } from '../ui';

/**
 * Search (like the owner's other project): a box in the top bar — "/" or Ctrl/Cmd+K jumps to it — that finds
 * dashboard pages and settings tabs as you type, plus clients, quotations, invoices, receipts, bookings, students,
 * leads and blog posts from the server (api/_lib/search.ts). ↑ ↓ choose, Enter opens; "See all results" opens the
 * Search page with longer lists.
 */
export type SearchKind = 'clients' | 'quotations' | 'invoices' | 'receipts' | 'bookings' | 'students' | 'leads' | 'blog';
export type SearchHit = { id: string; title: string; sub: string; status?: string; page: string; docId?: string };
type Group = { kind: SearchKind | 'pages'; hits: SearchHit[] };
/** A dashboard page or settings tab the box can jump to (labels already translated). */
export type PageEntry = { key: string; label: string; en: string; group: string; icon: React.ReactNode; open: () => void };

const KIND: Record<Group['kind'], [string, LucideIcon]> = {
  pages: ['Pages', LayoutDashboard], clients: ['Clients', Contact], quotations: ['Quotations', FileText], invoices: ['Invoices', Receipt],
  receipts: ['Receipts', Wallet], bookings: ['Bookings', CalendarCheck], students: ['Students', GraduationCap], leads: ['Free guide & leads', Gift], blog: ['Blog', Newspaper],
};
const STATUS: Record<string, [string, 'slate' | 'green' | 'red' | 'amber' | 'fuchsia']> = {
  draft: ['Draft', 'slate'], sent: ['Sent', 'fuchsia'], accepted: ['Accepted', 'green'], converted: ['Converted', 'green'], rejected: ['Rejected', 'red'],
  issued: ['Unpaid', 'amber'], partially_paid: ['Partly paid', 'amber'], paid: ['Paid', 'green'], void: ['Void', 'slate'],
  confirmed: ['Confirmed', 'green'], pending_payment: ['Waiting for payment', 'amber'], cancelled: ['Cancelled', 'slate'],
  published: ['Published', 'green'], new: ['New', 'fuchsia'], trial_done: ['Trial done', 'amber'], enrolled: ['Enrolled', 'green'], dropped: ['Dropped', 'slate'],
};
const statusPill = (s: string | undefined, t: T) => (s && STATUS[s] ? <Pill tone={STATUS[s][1]}>{t(STATUS[s][0])}</Pill> : null);

const norm = (s: string) => s.toLowerCase().normalize('NFC');
export const matchPages = (pages: PageEntry[], q: string, max = 6) => {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return pages.filter(p => words.every(w => norm(`${p.label} ${p.en} ${p.group}`).includes(w))).slice(0, max);
};

/** Server results for a query, with a short pause after typing; older answers never overwrite newer ones. */
const useServerSearch = (q: string, limit: number, show: (page: string) => boolean) => {
  const [state, setState] = useState<{ q: string; groups: Group[]; loading: boolean; error: string }>({ q: '', groups: [], loading: false, error: '' });
  const seq = useRef(0);
  useEffect(() => {
    const query = q.trim();
    const n = ++seq.current;
    if (query.length < 2) { setState({ q: query, groups: [], loading: false, error: '' }); return; }
    setState(s => ({ ...s, loading: true }));
    const timer = setTimeout(async () => {
      try {
        const r = await adminApi<{ groups: Group[] }>('search', undefined, `&q=${encodeURIComponent(query)}&limit=${limit}`);
        if (n === seq.current) setState({ q: query, groups: r.groups.map(g => ({ ...g, hits: g.hits.filter(h => show(h.page)) })).filter(g => g.hits.length), loading: false, error: '' });
      } catch (e: any) { if (n === seq.current) setState({ q: query, groups: [], loading: false, error: e.message }); }
    }, 220);
    return () => clearTimeout(timer);
  }, [q, limit]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
};

const HitRow = ({ kind, hit, t }: { kind: Group['kind']; hit: SearchHit; t: T }) => {
  const Icon = KIND[kind][1];
  return (
    <>
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-fuchsia-500/10 text-fuchsia-600"><Icon size={15} aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-a-ink" dir="auto">{hit.title}</span>
        {hit.sub && <span className="block truncate text-xs text-a-muted" dir="auto">{hit.sub}</span>}
      </span>
      {statusPill(hit.status, t)}
    </>
  );
};

/** The top-bar search box with its drop-down of results. */
export const SearchBox = ({ pages, show, onHit, onSeeAll, inputRef }: {
  pages: PageEntry[]; show: (page: string) => boolean; onHit: (h: SearchHit) => void; onSeeAll: (q: string) => void; inputRef: React.RefObject<HTMLInputElement | null>;
}) => {
  const t = useT();
  const id = useId();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const server = useServerSearch(q, 5, show);
  const pageHits = useMemo(() => matchPages(pages, q), [pages, q]);
  type Row = { key: string; kind: Group['kind']; hit?: SearchHit; page?: PageEntry; all?: true };
  const rows: Row[] = [
    ...pageHits.map(p => ({ key: `p:${p.key}`, kind: 'pages' as const, page: p })),
    ...(server.q === q.trim() ? server.groups : []).flatMap(g => g.hits.map(h => ({ key: `${g.kind}:${h.id}`, kind: g.kind, hit: h }))),
    ...(q.trim().length >= 2 ? [{ key: 'all', kind: 'pages' as const, all: true as const }] : []),
  ];
  useEffect(() => setActive(0), [q, server.groups]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [open]);

  const choose = (r: Row | undefined) => {
    if (!r) { if (q.trim().length >= 2) { onSeeAll(q.trim()); finish(); } return; }
    if (r.all) onSeeAll(q.trim()); else if (r.page) r.page.open(); else if (r.hit) onHit(r.hit);
    finish();
  };
  const finish = () => { setOpen(false); setQ(''); inputRef.current?.blur(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(a => Math.min(a + 1, rows.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(rows[active]); }
    else if (e.key === 'Escape') { if (q) setQ(''); else { setOpen(false); inputRef.current?.blur(); } }
  };

  const showPanel = open && q.trim().length > 0;
  let groupShown = '';
  return (
    <div ref={box} role="search" className="relative ms-1 hidden w-full max-w-xs md:block lg:ms-4 lg:max-w-sm">
      <label htmlFor={`${id}-q`} className="sr-only">{t('Search')}</label>
      <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" aria-hidden />
      <input ref={inputRef} id={`${id}-q`} type="search" value={q} autoComplete="off" spellCheck={false}
        role="combobox" aria-expanded={showPanel} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={showPanel && rows[active] ? `${id}-${active}` : undefined}
        placeholder={t('Search pages, clients, invoices…')} onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
        className="h-10 w-full rounded-full border border-a-line bg-a-surface ps-9 pe-14 text-sm text-a-ink outline-none transition placeholder:text-a-faint focus:border-fuchsia-400 focus:ring-2 focus:ring-fuchsia-500/25 [&::-webkit-search-cancel-button]:hidden" />
      <kbd className="pointer-events-none absolute end-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-a-line px-1.5 text-[0.65rem] font-semibold text-a-faint lg:block" aria-hidden>/ · Ctrl K</kbd>
      {showPanel && (
        <div className="absolute inset-x-0 top-full z-50 pt-2 lg:-end-24">
          <ul id={`${id}-list`} role="listbox" aria-label={t('Search results')} className="max-h-[min(70vh,32rem)] overflow-y-auto rounded-2xl border border-a-line bg-a-surface-2 p-1.5 shadow-xl shadow-[#1b0b3a]/15">
            {rows.map((r, i) => {
              const heading = !r.all && r.kind !== groupShown ? (groupShown = r.kind, t(KIND[r.kind][0])) : '';
              return (
                <React.Fragment key={r.key}>
                  {heading && <li role="presentation" className="px-2.5 pb-1 pt-2 text-[0.66rem] font-bold uppercase tracking-[0.12em] text-a-faint">{heading}</li>}
                  <li id={`${id}-${i}`} role="option" aria-selected={i === active} onPointerMove={() => setActive(i)} onClick={() => choose(r)}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 ${i === active ? 'bg-a-hover' : ''} ${r.all ? 'mt-1 border-t border-a-line pt-2.5' : ''}`}>
                    {r.all ? <>
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-a-hover text-a-muted"><Search size={15} /></span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fuchsia-600">{t('See all results for “{q}”', { q: q.trim() })}</span>
                    </> : r.page ? <>
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-purple-500/10 text-purple-600">{r.page.icon}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-a-ink">{r.page.label}</span>{r.page.group && <span className="block truncate text-xs text-a-muted">{r.page.group}</span>}</span>
                    </> : <HitRow kind={r.kind} hit={r.hit!} t={t} />}
                    {i === active && <CornerDownLeft size={14} className="shrink-0 text-a-faint rtl:-scale-x-100" aria-hidden />}
                  </li>
                </React.Fragment>
              );
            })}
            {q.trim().length < 2 && !pageHits.length && <li className="px-3 py-3 text-sm text-a-muted">{t('Type at least 2 characters.')}</li>}
            {server.loading && <li className="flex items-center gap-2 px-3 py-2 text-xs text-a-muted"><Loader2 size={13} className="animate-spin" />{t('Searching…')}</li>}
            {!server.loading && server.q === q.trim() && q.trim().length >= 2 && !server.groups.length && !pageHits.length && <li className="px-3 py-2 text-sm text-a-muted">{t('Nothing found.')}</li>}
          </ul>
        </div>
      )}
    </div>
  );
};

/** Dashboard → Search: the full results (more per kind), the same box at the top. */
export const SearchPage = ({ initial, pages, show, onHit }: { initial: string; pages: PageEntry[]; show: (page: string) => boolean; onHit: (h: SearchHit) => void }) => {
  const t = useT();
  const [q, setQ] = useState(initial);
  useEffect(() => setQ(initial), [initial]);
  const server = useServerSearch(q, 25, show);
  const pageHits = matchPages(pages, q, 12);
  const total = pageHits.length + server.groups.reduce((n, g) => n + g.hits.length, 0);
  const valid = q.trim().length >= 2;
  const groups: Group[] = [...(pageHits.length ? [{ kind: 'pages' as const, hits: [] }] : []), ...server.groups];
  return (
    <div className="mx-auto max-w-4xl">
      <PageHead title={t('Search')} sub={valid ? (server.loading ? t('Searching…') : (total === 1 ? t('1 result for “{q}”', { q: q.trim() }) : t('{n} results for “{q}”', { n: total, q: q.trim() }))) : t('Find a page, a client, a document number, a booking, a student or a blog post.')} />
      <div role="search" className="relative mb-6">
        <label htmlFor="admin-search-page" className="sr-only">{t('Search')}</label>
        <Search size={18} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-a-faint" aria-hidden />
        <input id="admin-search-page" type="search" value={q} autoFocus={!valid} onChange={e => setQ(e.target.value)} placeholder={t('Search pages, clients, invoices…')}
          className="h-12 w-full rounded-2xl border border-a-line bg-a-surface ps-11 pe-4 text-a-ink outline-none placeholder:text-a-faint focus:border-fuchsia-400 focus:ring-2 focus:ring-fuchsia-500/25" />
      </div>
      {server.error && <p className="mb-4 text-sm text-rose-600">{server.error}</p>}
      {valid && !server.loading && !total && <Empty>{t('Nothing found for “{q}”. Try a name, an email or a document number.', { q: q.trim() })}</Empty>}
      <div className="space-y-6">
        {groups.map(g => {
          const [name, Icon] = KIND[g.kind];
          const count = g.kind === 'pages' ? pageHits.length : g.hits.length;
          return (
            <Card key={g.kind} className="!p-0 overflow-hidden">
              <h2 className="flex items-center gap-2 border-b border-a-line px-5 py-3 font-display text-base font-bold text-a-ink"><Icon size={17} className="text-fuchsia-600" aria-hidden />{t(name)}<span className="text-sm font-semibold text-a-muted">({count})</span></h2>
              <ul className="divide-y divide-[var(--a-line)]">
                {g.kind === 'pages' ? pageHits.map(p => (
                  <li key={p.key}><button type="button" onClick={p.open} className="flex w-full items-center gap-3 px-5 py-3 text-start hover:bg-a-hover">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-purple-500/10 text-purple-600">{p.icon}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-a-ink">{p.label}</span>{p.group && <span className="block truncate text-xs text-a-muted">{p.group}</span>}</span>
                  </button></li>
                )) : g.hits.map(h => (
                  <li key={h.id}><button type="button" onClick={() => onHit(h)} className="flex w-full items-center gap-3 px-5 py-3 text-start hover:bg-a-hover"><HitRow kind={g.kind} hit={h} t={t} /></button></li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
};
