import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Check, Eye, Loader2, Pencil, Plus, Save, Search, Trash2 } from 'lucide-react';
import { adminApi } from '../api';
import { BiField, Card, Empty, Field, PageHead, Pill, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { BOOK_ROLES, bookPath, e3, type Book, type BookRole, type BookSummary } from '../../../shared/knowledge';
import { ImageField, Segments, TagsInput, ViewLink, filled, useTx, type KPageProps } from './shared';

const blank = (): Partial<Book> => ({
  status: 'draft', order: 0, title: e3(), subtitle: e3(), description: e3(), cover: '', role: 'author', publisher: '', year: new Date().getFullYear(), pages: 0,
  isbn: '', language: '', categories: [], links: { buy: '', read: '', pdf: '' }, slug: '',
});

const useRoleName = () => {
  const t = useT();
  return (r: BookRole) => (r === 'translator' ? t('Translator') : r === 'editor' ? t('Editor') : t('Author'));
};

const BookEditor = ({ initial, onClose, onSaved, flash }: { initial: Partial<Book>; onClose: () => void; onSaved: (b: Book) => void; flash: KPageProps['flash'] }) => {
  const t = useT();
  const roleName = useRoleName();
  const [b, setB] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Book>) => setB(x => ({ ...x, ...patch }));
  const links = b.links || { buy: '', read: '', pdf: '' };
  const save = async (status?: Book['status']) => {
    setBusy(true);
    try {
      const r = await adminApi<{ book: Book }>('kn_book_save', { book: { ...b, ...(status ? { status } : {}) } });
      flash('ok', t('Saved.'));
      onSaved(r.book);
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHead title={b.id ? t('Edit book') : t('New book')} action={<>
        <button className={btnGhost} onClick={onClose}><ArrowLeft size={14} className="rtl:rotate-180" />{t('Back')}</button>
        <button className={btnGhost} disabled={busy} onClick={() => save()}><Save size={14} />{t('Save')}</button>
        {b.status !== 'published' && <button className={btnPrimary} disabled={busy} onClick={() => save('published')}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Publish')}</button>}
      </>} />
      <div className="space-y-6">
        <Card title={t('About the book')}>
          <div className="space-y-4">
            <Field label={t('My role')}><Segments label={t('My role')} value={(b.role || 'author') as BookRole} onChange={role => set({ role })} items={BOOK_ROLES.map(r => ({ id: r, label: roleName(r) }))} /></Field>
            <BiField label={t('Title')} value={filled(b.title)} onChange={v => set({ title: filled(v) })} />
            <BiField label={t('Subtitle')} value={filled(b.subtitle)} onChange={v => set({ subtitle: filled(v) })} />
            <BiField label={t('Description (Markdown)')} rows={6} value={filled(b.description)} onChange={v => set({ description: filled(v) })} />
            <Field label={t('Cover image')}><ImageField value={b.cover || ''} onChange={cover => set({ cover })} flash={flash} /></Field>
          </div>
        </Card>
        <Card title={t('Publication details')}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t('Publisher')}><input className={input} maxLength={120} value={b.publisher || ''} onChange={e => set({ publisher: e.target.value })} /></Field>
            <Field label={t('Year')}><input type="number" min={0} max={2200} className={input} value={b.year || ''} onChange={e => set({ year: Number(e.target.value) || 0 })} /></Field>
            <Field label={t('Pages')}><input type="number" min={0} className={input} value={b.pages || ''} onChange={e => set({ pages: Number(e.target.value) || 0 })} /></Field>
            <Field label="ISBN" hint={t('10 or 13 digits')}><input className={input} dir="ltr" maxLength={24} value={b.isbn || ''} onChange={e => set({ isbn: e.target.value })} /></Field>
            <Field label={t('Language of the book')}><input className={input} maxLength={40} placeholder={t('e.g. Bangla')} value={b.language || ''} onChange={e => set({ language: e.target.value })} /></Field>
            <Field label={t('Categories')} hint={t('Separate with commas')}><TagsInput label={t('Categories')} value={b.categories || []} onChange={categories => set({ categories })} /></Field>
          </div>
        </Card>
        <Card title={t('Links')} hint={t('Only https:// addresses are shown on the website.')}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('Buy the book')}><input className={input} dir="ltr" placeholder="https://…" value={links.buy} onChange={e => set({ links: { ...links, buy: e.target.value.trim() } })} /></Field>
            <Field label={t('Read online')}><input className={input} dir="ltr" placeholder="https://…" value={links.read} onChange={e => set({ links: { ...links, read: e.target.value.trim() } })} /></Field>
            <Field label={t('Free PDF')}><input className={input} dir="ltr" placeholder="https://…" value={links.pdf} onChange={e => set({ links: { ...links, pdf: e.target.value.trim() } })} /></Field>
          </div>
        </Card>
        <Card title={t('On the website')}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('Address (slug)')} hint={t('/books/{slug} — empty = made from the title.', { slug: b.slug || '…' })}><input className={input} dir="ltr" value={b.slug || ''} onChange={e => set({ slug: e.target.value })} /></Field>
            <Field label={t('Order')} hint={t('Smaller numbers come first.')}><input type="number" className={input} value={b.order ?? 0} onChange={e => set({ order: Number(e.target.value) || 0 })} /></Field>
            <Field label={t('Status')}><select className={input} value={b.status} onChange={e => set({ status: e.target.value as Book['status'] })}><option value="draft">{t('Draft')}</option><option value="published">{t('Published')}</option></select></Field>
          </div>
        </Card>
        <div className="flex flex-wrap gap-2 pb-6">
          <button className={btnPrimary} disabled={busy} onClick={() => save()}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button>
          <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
        </div>
      </div>
    </>
  );
};

/** Knowledge → Books (PageId 'books'): the owner's books, their details and where to buy or read them. */
export const BooksPage = ({ flash }: KPageProps) => {
  const t = useT();
  const tx = useTx();
  const roleName = useRoleName();
  const [list, setList] = useState<BookSummary[] | null>(null);
  const [edit, setEdit] = useState<Partial<Book> | null>(null);
  const [q, setQ] = useState('');
  const load = useCallback(() => adminApi<{ books: BookSummary[] }>('kn_books').then(r => setList(r.books)).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { void load(); }, [load]);
  const shown = useMemo(() => (list || []).filter(b => !q || [b.title.en, b.title.bn, b.title.ar, b.publisher, ...b.categories].join(' ').toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.order - b.order || b.year - a.year), [list, q]);
  const open = async (id: string) => { try { setEdit((await adminApi<{ book: Book }>('kn_book', undefined, `&id=${id}`)).book); } catch (e: any) { flash('err', e.message); } };
  const remove = async (b: BookSummary) => {
    if (!confirm(t('Delete “{name}”? This cannot be undone.', { name: tx(b.title) }))) return;
    try { await adminApi('kn_book_delete', { id: b.id }); flash('ok', t('Deleted.')); void load(); } catch (e: any) { flash('err', e.message); }
  };
  if (edit) return <BookEditor initial={edit} flash={flash} onClose={() => setEdit(null)} onSaved={b => { setEdit(b); void load(); }} />;
  return (
    <>
      <PageHead title={t('Books')} sub={t('Books you wrote, translated or edited. Published ones are on /books.')} action={<>
        <a className={btnGhost} href="/books" target="_blank" rel="noreferrer"><Eye size={14} />{t('View page')}</a>
        <button className={btnPrimary} onClick={() => setEdit(blank())}><Plus size={14} />{t('New book')}</button>
      </>} />
      {list === null ? <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card> : !list.length ? <Empty>{t('No books yet. Add your first book.')}</Empty> : (
        <Card>
          <div className="relative mb-4 max-w-sm"><Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !ps-9`} placeholder={t('Search')} aria-label={t('Search')} value={q} onChange={e => setQ(e.target.value)} /></div>
          <ul className="divide-y divide-a-line" data-testid="kn-books">
            {shown.map(b => (
              <li key={b.id} className="flex items-center gap-3 py-3">
                {b.cover ? <img src={b.cover} alt="" className="h-14 w-10 shrink-0 rounded border border-a-line object-cover" /> : <span className="grid h-14 w-10 shrink-0 place-items-center rounded bg-a-soft text-a-faint"><BookOpen size={16} /></span>}
                <button className="min-w-0 flex-1 text-start" onClick={() => open(b.id)}>
                  <span className="block truncate font-semibold text-a-ink">{tx(b.title)}</span>
                  <span className="block truncate text-xs text-a-muted">{[roleName(b.role), b.publisher, b.year || ''].filter(Boolean).join(' · ')}</span>
                </button>
                <Pill tone={b.status === 'published' ? 'green' : 'slate'}>{b.status === 'published' ? t('Published') : t('Draft')}</Pill>
                <ViewLink href={b.status === 'published' ? bookPath(b.slug) : `${bookPath(b.slug)}?preview=1`} />
                <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Edit')} onClick={() => open(b.id)}><Pencil size={15} /></button>
                <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => remove(b)}><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
};
