import { listClients, listIndex } from './billing.js';
import { listStudents } from './students.js';
import { listLeads } from './leads.js';
import { loadIndex } from './blog.js';
import { readBookings } from './notifications.js';
import { HttpError } from './http.js';

/**
 * The dashboard search box (like the owner's other project): clients, quotations / invoices / receipts by number,
 * bookings, students, leads and blog posts. Each list is one small index document (bookings come from the short
 * cache shared with the bell), so a search costs a handful of reads. Matching: every word typed must appear.
 */
export type SearchKind = 'clients' | 'quotations' | 'invoices' | 'receipts' | 'bookings' | 'students' | 'leads' | 'blog';
export type SearchHit = { id: string; title: string; sub: string; status?: string; page: string; docId?: string };
export type SearchGroup = { kind: SearchKind; hits: SearchHit[] };

export const MIN_QUERY = 2;
const MAX_QUERY = 80;

/** Lower-case words of the query (null when too short to search). */
export const searchTerms = (q: unknown): string[] | null => {
  const s = String(q ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, MAX_QUERY).toLowerCase();
  if (s.length < MIN_QUERY) return null;
  const words = s.split(/\s+/).filter(Boolean).slice(0, 6);
  return words.length ? words : null;
};

const matches = (terms: string[], ...fields: (string | undefined | null)[]) => {
  const hay = fields.filter(Boolean).join(' ').toLowerCase();
  return terms.every(t => hay.includes(t));
};
const join = (...p: (string | undefined | null)[]) => p.map(x => String(x || '').trim()).filter(Boolean).join(' · ');

export const searchEverything = async (q: unknown, opts: { limit?: number } = {}): Promise<SearchGroup[]> => {
  const terms = searchTerms(q);
  if (!terms) throw new HttpError(400, `Type at least ${MIN_QUERY} characters.`, 'short_query');
  const limit = Math.min(Math.max(Number(opts.limit) || 6, 1), 25);
  const [clients, docs, bookings, students, leads, posts] = await Promise.all([
    listClients().catch(() => []), listIndex().catch(() => []), readBookings().catch(() => []),
    listStudents().catch(() => []), listLeads().catch(() => []), loadIndex().catch(() => []),
  ]);
  const groups: SearchGroup[] = [];
  const add = (kind: SearchKind, hits: SearchHit[]) => { if (hits.length) groups.push({ kind, hits: hits.slice(0, limit) }); };

  add('clients', clients.filter(c => matches(terms, c.name, c.company, c.email, c.phone))
    .map(c => ({ id: c.id, title: c.company || c.name, sub: join(c.company ? c.name : '', c.email, c.phone), page: 'clients' })));
  for (const kind of ['quotation', 'invoice'] as const) {
    add(kind === 'quotation' ? 'quotations' : 'invoices', docs.filter(d => d.kind === kind && matches(terms, d.number, d.clientName, d.title))
      .map(d => ({ id: d.id, title: d.number || d.title || d.clientName, sub: join(d.clientName, d.number ? d.title : ''), status: d.status, page: `${kind}s`, docId: d.id })));
  }
  add('receipts', docs.filter(d => d.kind === 'invoice').flatMap(d => (d.receiptList || [])
    .filter(p => matches(terms, p.number, d.clientName))
    .map(p => ({ id: `${d.id}:${p.number}`, title: p.number, sub: join(d.clientName, d.number, p.date), page: 'invoices', docId: d.id }))));
  add('bookings', bookings.filter(b => matches(terms, b.name, b.email, b.phone, b.typeTitle?.en, b.typeTitle?.bn))
    .sort((a, b) => b.start.localeCompare(a.start))
    .map(b => ({ id: b.id, title: b.name, sub: join(b.email, b.start.slice(0, 10), b.typeTitle?.en), status: b.status, page: 'appointments' })));
  add('students', students.filter(s => matches(terms, s.name, s.email, s.phone, s.plan))
    .map(s => ({ id: s.id, title: s.name, sub: join(s.email, s.phone, s.plan), status: s.status, page: 'students' })));
  add('leads', leads.filter(l => matches(terms, l.name, l.email, l.whatsapp))
    .map(l => ({ id: l.id, title: l.name, sub: join(l.email, l.whatsapp), page: 'leads' })));
  add('blog', posts.filter(p => matches(terms, p.title?.en, p.title?.bn, p.title?.ar, p.slug, p.category, (p.tags || []).join(' ')))
    .map(p => ({ id: p.id, title: p.title?.en || p.title?.bn || p.title?.ar || p.slug, sub: join(p.slug, p.category), status: p.status, page: 'blog' })));
  return groups;
};
