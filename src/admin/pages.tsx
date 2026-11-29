import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck, CalendarX2, Check, Copy, Download, Eye, EyeOff, FolderGit2, Loader2, MessageSquareQuote, Pencil, Plus, Star, Trash2, Unplug, Upload, Video, Plus as PlusIcon, FileText, FilePlus2, Receipt, Users, GraduationCap, Newspaper, Wallet,
} from 'lucide-react';
import { adminApi } from './api';
import { BiField, BiLines, Card, Empty, Field, ListEditor, PageHead, Pill, Stat, Toggle, btnGhost, btnPrimary, input, label } from './ui';
import { ProjectEditor, ReviewEditor, blankProject, blankReview } from './editors';
import { iconOptions, defaultContent, defaultGlance, mergeContent, withServiceExtras, type Glance, type SiteContent, type TeachingData } from '../data/content';
import { defaultSiteData, type Project, type ProjectCategory, type SiteSettings, type Testimonial } from '../data/siteData';
import { BOOKING_CATEGORIES, bookingCategory, typeCategory, type AppointmentSettings, type AppointmentType, type Booking, type BookingCategory, type PaymentMethod, type Provider } from '../../shared/appointments';
import { SERVICE_LABEL, reviewAudience, type ReviewAudience, type ReviewService } from '../../shared/reviews';
import { currencyOf, money } from '../../shared/billing';
import { billingApi, isOverdue, type Summary as BillingSummary } from './billing/shared';
import { openBilling } from './billing/BillingPage';
import { useT, type T, dateLocale } from './i18n';
import { MODULES, moduleOn, type ModuleId } from '../../shared/modules';
import { DashboardSky } from './sky';

export type SiteDocT = {
  version: 1;
  settings: SiteSettings;
  projects: Project[];
  testimonials: Testimonial[];
  categories: ProjectCategory[];
  content: SiteContent;
  appointments: AppointmentSettings;
  /** Server revision this copy is based on (see site_save). */
  rev: number;
  seeds: string[];
};
type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: (k: 'ok' | 'err', t: string) => void };
type Flash = { flash: P['flash'] };

const providers = (t: T): { id: Provider; label: string; note: string }[] => [
  { id: 'jitsi', label: t('Jitsi video call (works now)'), note: t('Instant, no account needed.') },
  { id: 'google_meet', label: 'Google Meet', note: t('Needs Google connected in Settings → Integrations.') },
  { id: 'zoom', label: 'Zoom', note: t('Needs Zoom credentials in Settings → Integrations.') },
  { id: 'static', label: t('My own fixed link'), note: t('Same link for everyone (e.g. a personal Zoom room).') },
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const fmtDT = (iso: string, tz: string) => new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'medium', timeStyle: 'short', timeZone: tz }).format(new Date(iso));
/** Puts JSX into a translated sentence: rich(t(…'Press {btn} now.'), { btn: <b>…</b> }) keeps each language's word order. */
const rich = (s: string, parts: Record<string, React.ReactNode>) =>
  s.split(/(\{\w+\})/).map((p, i) => { const m = /^\{(\w+)\}$/.exec(p); return m && m[1] in parts ? <React.Fragment key={i}>{parts[m[1]]}</React.Fragment> : p; });

/* ============ Overview ============ */
const greet = (t: T) => {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Dhaka' }).format(new Date()));
  return h < 5 ? t('Assalamu alaikum') : h < 12 ? t('Good morning') : h < 17 ? t('Good afternoon') : t('Good evening');
};

/** The first thing on the dashboard: greeting, today's summary and the everyday jobs as big buttons. */
const OverviewHero = ({ go, docs, upcoming, sky }: { go: (id: string) => void; docs: BillingSummary[] | null; upcoming: number; sky?: SiteSettings['sky'] }) => {
  const t = useT();
  const to = (intent: Parameters<typeof openBilling>[0], page: string) => { openBilling(intent); go(page); };
  const accepted = (docs || []).filter(d => d.kind === 'quotation' && d.status === 'accepted').length;
  const unpaid = (docs || []).filter(d => d.kind === 'invoice' && (d.status === 'issued' || d.status === 'partially_paid')).length;
  const date = new Intl.DateTimeFormat(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dhaka' }).format(new Date());
  const summary = [
    upcoming === 1 ? t('{n} upcoming booking', { n: upcoming }) : t('{n} upcoming bookings', { n: upcoming }),
    unpaid === 1 ? t('{n} unpaid invoice', { n: unpaid }) : t('{n} unpaid invoices', { n: unpaid }),
    ...(accepted ? [accepted === 1 ? t('{n} quotation accepted', { n: accepted }) : t('{n} quotations accepted', { n: accepted })] : []),
  ].join(' · ');
  const chips: [string, React.ReactNode, () => void][] = [
    [t('New quotation'), <FileText size={17} />, () => to('new-quotation', 'quotations')],
    [t('New invoice'), <FilePlus2 size={17} />, () => to('new-invoice', 'invoices')],
    [t('Receipts'), <Receipt size={17} />, () => go('receipts')],
    [t('Clients'), <Users size={17} />, () => go('clients')],
    [t('Students'), <GraduationCap size={17} />, () => go('students')],
    [t('Blog post'), <Newspaper size={17} />, () => go('blog')],
  ];
  return (
    <section className="admin-hero relative mb-4 overflow-hidden rounded-[1.5rem] p-5 text-white sm:p-7">
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
      <div className="relative">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
        <div className="text-xs font-semibold text-white/70 sm:text-sm">{date}</div>
        <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{t('{greeting}, {name}', { greeting: greet(t), name: 'Al Amin' })}</h2>
        <p className="mt-1 text-sm text-white/75 sm:text-[0.95rem]">{docs ? summary : t('Loading today…')}</p>
          </div>
          <DashboardSky sky={sky} className="lg:w-[26rem] lg:shrink-0" />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {chips.map(([l, icon, on]) => (
            <button key={l} onClick={on} className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-left text-sm font-semibold backdrop-blur-md transition hover:bg-white/20">
              <span className="text-[#fde68a]">{icon}</span>{l}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

export const OverviewPage = ({ doc, go }: P & { go: (id: string) => void }) => {
  const t = useT();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [bill, setBill] = useState<BillingSummary[] | null>(null);
  useEffect(() => { billingApi<{ docs: BillingSummary[] }>('list').then(r => setBill(r.docs)).catch(() => setBill([])); }, []);
  const openInv = (bill || []).filter(d => d.kind === 'invoice' && (d.status === 'issued' || d.status === 'partially_paid'));
  const overdueInv = openInv.filter(d => isOverdue(d));
  const acceptedQ = (bill || []).filter(d => d.kind === 'quotation' && d.status === 'accepted');
  const sumBy = (list: BillingSummary[], f: (d: BillingSummary) => number) => {
    const by: Record<string, number> = {};
    list.forEach(d => { by[d.currency] = (by[d.currency] || 0) + f(d); });
    return Object.entries(by).map(([c, v]) => money(v, currencyOf(c))).join(' · ') || money(0, currencyOf('BDT'));
  };
  const [integ, setInteg] = useState<any>(null);
  const [pendingReviews, setPendingReviews] = useState(0);
  useEffect(() => {
    adminApi<{ bookings: Booking[] }>('bookings').then(r => setBookings(r.bookings)).catch(() => setBookings([]));
    adminApi<{ reviews: unknown[] }>('reviews_pending').then(r => setPendingReviews(r.reviews.length)).catch(() => undefined);
    adminApi<{ integrations: any }>('integrations').then(r => setInteg(r.integrations)).catch(() => undefined);
  }, []);
  const backup = useBackupAge();
  const backupLate = backup.meta !== undefined && (backup.days === null || backup.days > BACKUP_EVERY_DAYS);
  const now = Date.now();
  const upcoming = (bookings || []).filter(b => b.status === 'confirmed' && new Date(b.end).getTime() > now).sort((a, b) => a.start.localeCompare(b.start));
  const tz = doc.appointments.timezone;
  const liveProjects = doc.projects.filter(p => p.visible).length;
  const toVerify = (bookings || []).filter(b => b.status === 'pending_payment' && b.payment?.txId).length;
  const checks = [
    ...(toVerify ? [{ ok: false, text: t('{n} booking payment(s) to check', { n: toVerify }), to: 'appointments' }] : []),
    ...(pendingReviews ? [{ ok: false, text: t('{n} new review(s) to approve', { n: pendingReviews }), to: 'reviews' }] : []),
    ...(acceptedQ.length ? [{ ok: false, text: acceptedQ.length === 1 ? t('{n} accepted quotation: make the invoice', { n: acceptedQ.length }) : t('{n} accepted quotations: make the invoice', { n: acceptedQ.length }), to: 'quotations' }] : []),
    ...(overdueInv.length ? [{ ok: false, text: overdueInv.length === 1 ? t('{n} invoice overdue', { n: overdueInv.length }) : t('{n} invoices overdue', { n: overdueInv.length }), to: 'invoices' }] : []),
    { ok: doc.appointments.enabled, text: doc.appointments.enabled ? t('Online booking is open') : t('Online booking is closed'), to: 'availability' },
    { ok: !!integ?.google?.connected, text: integ?.google?.connected ? t('Google Meet connected ({email})', { email: integ.google.email || t('account') }) : t('Google Meet not connected — bookings use Jitsi links'), to: 'integrations' },
    { ok: !!integ?.zoom?.hasSecret, text: integ?.zoom?.hasSecret ? t('Zoom credentials saved') : t('Zoom not connected (optional)'), to: 'integrations' },
    { ok: !!integ?.resend?.hasKey, text: integ?.resend?.hasKey ? t('Confirmation emails on') : t('Email notifications off — guests see the link on screen only'), to: 'integrations' },
    ...(backup.meta === undefined ? [] : [{ ok: !backupLate, text: backup.meta ? (backup.days === 0 ? t('Last full backup today') : backup.days === 1 ? t('Last full backup {n} day ago', { n: 1 }) : t('Last full backup {n} days ago', { n: backup.days ?? 0 })) : t('No full backup downloaded yet'), to: 'backup' }]),
  ];
  return (
    <>
      <OverviewHero go={go} docs={bill} upcoming={upcoming.length} sky={doc.settings.sky} />
      {backupLate && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <span>⚠️ {backup.meta ? t('Your last full backup was {n} days ago.', { n: backup.days ?? 0 }) : t('You have not downloaded a full backup yet.')} {t('Download one every week so nothing is ever lost.')}</span>
          <button className={btnPrimary} onClick={() => go('backup')}><Download size={14} />{t('Back up now')}</button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Wallet size={17} />} accent="fuchsia" label={t('Outstanding')} value={bill ? sumBy(openInv, d => d.total - d.paid) : '…'} sub={openInv.length === 1 ? t('{n} unpaid invoice', { n: 1 }) : t('{n} unpaid invoices', { n: openInv.length })} onClick={() => go('invoices')} alert={overdueInv.length > 0} />
        <Stat icon={<FileText size={17} />} accent="green" label={t('Accepted quotations')} value={bill ? acceptedQ.length : '…'} sub={acceptedQ.length ? t('ready to invoice') : t('nothing waiting')} onClick={() => go('quotations')} />
        <Stat icon={<CalendarCheck size={17} />} accent="sky" label={t('Upcoming bookings')} value={bookings ? upcoming.length : '…'} sub={bookings ? t('{n} in total', { n: bookings.length }) : ''} onClick={() => go('appointments')} />
        <Stat icon={<MessageSquareQuote size={17} />} accent="amber" label={t('Reviews')} value={doc.testimonials.filter(x => x.visible).length} sub={liveProjects === 1 ? t('{n} project live', { n: 1 }) : t('{n} projects live', { n: liveProjects })} onClick={() => go('reviews')} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title={t('Latest documents')} action={<button className="text-sm font-semibold text-fuchsia-600 hover:underline" onClick={() => go('quotations')}>{t('See all')}</button>}>
          {!bill ? <Loader2 className="animate-spin text-fuchsia-400" /> : bill.length ? (
            <ul className="-my-1 divide-y divide-a-line">
              {bill.slice(0, 5).map(d => (
                <li key={d.id}><button className="flex w-full items-center justify-between gap-3 py-2.5 text-left" onClick={() => go(d.kind === 'quotation' ? 'quotations' : 'invoices')}>
                  <div className="min-w-0"><div className="truncate text-[0.92rem] font-semibold text-a-ink">{d.clientName}</div><div className="truncate text-xs text-a-muted">{d.number || t('Draft')} · {d.title || (d.kind === 'quotation' ? t('Quotation') : t('Invoice'))}</div></div>
                  <div className="shrink-0 text-right text-sm font-bold tabular-nums text-a-ink">{money(d.total, currencyOf(d.currency))}</div>
                </button></li>
              ))}
            </ul>
          ) : <Empty>{t('No quotations or invoices yet.')}</Empty>}
        </Card>
        <Card title={t('Next appointments')} action={<button className="text-sm font-semibold text-fuchsia-600 hover:underline" onClick={() => go('appointments')}>{t('See all')}</button>}>
          {!bookings ? <Loader2 className="animate-spin text-fuchsia-400" /> : upcoming.length ? (
            <ul className="divide-y divide-a-line">
              {upcoming.slice(0, 5).map(b => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div><div className="font-semibold text-a-ink">{b.name}</div><div className="text-xs text-a-muted">{b.typeTitle.en} · {fmtDT(b.start, tz)}</div></div>
                  <a href={b.meeting.hostUrl || b.meeting.joinUrl} target="_blank" rel="noreferrer" className={btnGhost}><Video size={14} />{t('Join')}</a>
                </li>
              ))}
            </ul>
          ) : <Empty>{t('No upcoming appointments yet.')}</Empty>}
        </Card>
        <Card title={t('Needs attention')}>
          <ul className="space-y-3">
            {checks.map(c => (
              <li key={c.text} className="flex items-start gap-3 text-sm">
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${c.ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>{c.ok ? <Check size={12} /> : '!'}</span>
                <button className="text-left text-a-ink-2 hover:text-a-ink" onClick={() => go(c.to)}>{c.text}</button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
};

/* ============ Bookings ============ */
/** `category`: only that side's bookings (Tutoring → Class bookings, Services → Service bookings); `title` replaces the heading. */
export const AppointmentsPage = ({ flash, category, title }: Flash & { category?: BookingCategory; title?: string }) => {
  const t = useT();
  const [list, setList] = useState<Booking[] | null>(null);
  const [tz, setTz] = useState('Asia/Dhaka');
  const [types, setTypes] = useState<AppointmentType[]>([]);
  const [filter, setFilter] = useState<'payments' | 'upcoming' | 'past' | 'cancelled' | 'all'>('upcoming');
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => {
    adminApi<{ bookings: Booking[] }>('bookings').then(r => setList(r.bookings)).catch(e => flash('err', e.message));
    adminApi<{ site: any }>('site').then(r => { if (r.site?.appointments?.timezone) setTz(r.site.appointments.timezone); setTypes(r.site?.appointments?.types || []); }).catch(() => undefined);
  }, [flash]);
  useEffect(load, [load]);
  const now = Date.now();
  const rows = useMemo(() => (list || []).filter(b => !category || bookingCategory(b, types) === category).filter(b => {
    const over = new Date(b.end).getTime() < now;
    if (filter === 'payments') return b.status === 'pending_payment';
    return filter === 'all' ? true : filter === 'cancelled' ? b.status === 'cancelled' : filter === 'past' ? b.status === 'confirmed' && over : b.status !== 'cancelled' && !over;
  }).sort((a, b) => (filter === 'upcoming' ? a.start.localeCompare(b.start) : b.start.localeCompare(a.start))), [list, filter, now, category, types]);

  const cancel = async (b: Booking) => {
    if (!confirm(t("Cancel {name}'s appointment? They will be notified if email is set up.", { name: b.name }))) return;
    try { await adminApi('booking_update', { id: b.id, action: 'cancel' }); flash('ok', t('Appointment cancelled.')); load(); } catch (e: any) { flash('err', e.message); }
  };
  const verify = async (b: Booking) => {
    if (!confirm(t("Mark {name}'s payment ({method} {tx}) as received? The meeting link is then emailed to them.", { name: b.name, method: b.payment?.method ?? '', tx: b.payment?.txId ?? '' }))) return;
    try { await adminApi('booking_update', { id: b.id, action: 'verify_payment' }); flash('ok', t('Payment verified — booking confirmed.')); load(); } catch (e: any) { flash('err', e.message); }
  };
  const pendingCount = (list || []).filter(b => b.status === 'pending_payment' && (!category || bookingCategory(b, types) === category)).length;
  const saveNotes = async (b: Booking, adminNotes: string) => { try { await adminApi('booking_update', { id: b.id, action: 'notes', adminNotes }); flash('ok', t('Notes saved.')); load(); } catch (e: any) { flash('err', e.message); } };
  const filterLabel = { payments: t('Awaiting payment') + (pendingCount ? ` (${pendingCount})` : ''), upcoming: t('Upcoming'), past: t('Past'), cancelled: t('Cancelled'), all: t('All') };
  const statusLabel = (b: Booking) => b.status === 'pending_payment' ? (b.payment?.txId ? t('verify payment') : t('awaiting payment'))
    : b.cancelledBy === 'expired' ? t('expired') : b.status === 'confirmed' ? t('confirmed') : b.status === 'cancelled' ? t('cancelled') : b.status;

  return (
    <>
      <PageHead title={title || t('Bookings')} sub={t('Times are shown in your timezone ({tz}).', { tz })} />
      <div className="mb-4 flex flex-wrap gap-2">
        {(['payments', 'upcoming', 'past', 'cancelled', 'all'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-1.5 text-xs font-bold capitalize ${filter === f ? 'bg-fuchsia-500/20 text-fuchsia-200' : 'bg-a-soft text-a-muted hover:text-a-ink'}`}>{filterLabel[f]}</button>
        ))}
      </div>
      {!list ? <Loader2 className="animate-spin text-fuchsia-400" /> : !rows.length ? <Empty>{t('Nothing here.')}</Empty> : (
        <div className="space-y-3">
          {rows.map(b => (
            <div key={b.id} className="rounded-2xl border border-a-line bg-a-surface">
              <button className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left" onClick={() => setOpen(open === b.id ? null : b.id)}>
                <div>
                  <div className="font-semibold text-a-ink">{b.name} <span className="ml-1 text-xs font-normal text-a-faint">{b.email}</span></div>
                  <div className="mt-0.5 text-xs text-a-muted">{b.typeTitle.en} · {fmtDT(b.start, tz)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Pill tone="fuchsia">{b.meeting.provider.replace('_', ' ')}</Pill>
                  <Pill tone={b.status === 'confirmed' ? 'green' : b.status === 'pending_payment' ? 'amber' : 'red'}>{statusLabel(b)}</Pill>
                </div>
              </button>
              {open === b.id && (
                <div className="space-y-3 border-t border-a-line p-4 text-sm">
                  <div className="grid gap-2 sm:grid-cols-2 text-a-ink-2">
                    <div>{t('Phone')}: {b.phone || '—'}</div>
                    <div>{t('Guest timezone')}: {b.timezone}</div>
                    <div className="sm:col-span-2">{t('Guest note')}: {b.notes || '—'}</div>
                    {b.payment && (
                      <div className="sm:col-span-2 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-amber-100">
                        {t('Fee')} <b>{b.payment.amount}</b>{b.payment.txId
                          ? <> · {b.payment.method} · {t('Tx')} <b className="font-mono">{b.payment.txId}</b>{b.payment.sender ? <> {t('from {sender}', { sender: b.payment.sender })}</> : null} · {t('submitted {date}', { date: fmtDT(b.payment.submittedAt, tz) })}</>
                          : <> · {t('not paid yet')} · {t('hold ends {date}', { date: fmtDT(b.payment.expiresAt, tz) })}</>}
                        {b.payment.verifiedAt && <> · {t('verified {date}', { date: fmtDT(b.payment.verifiedAt, tz) })}</>}
                      </div>
                    )}
                    {b.meeting.fallback && <div className="sm:col-span-2 text-amber-300">{t('Preferred service failed ({error}), so a backup Jitsi link was used.', { error: b.meeting.error || t('unknown') })}</div>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a href={b.meeting.hostUrl || b.meeting.joinUrl} target="_blank" rel="noreferrer" className={btnPrimary}><Video size={14} />{t('Start / join')}</a>
                    <button className={btnGhost} onClick={() => navigator.clipboard.writeText(b.meeting.joinUrl).then(() => flash('ok', t('Guest link copied')))}><Copy size={14} />{t('Copy guest link')}</button>
                    {b.status === 'pending_payment' && <button className={btnPrimary} onClick={() => verify(b)}><Check size={14} />{t('Payment received — confirm')}</button>}
                    {b.status !== 'cancelled' && <button className={`${btnGhost} !border-red-500/40 !text-red-300`} onClick={() => cancel(b)}><CalendarX2 size={14} />{t('Cancel')}</button>}
                  </div>
                  <Notes b={b} onSave={saveNotes} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
};
const Notes = ({ b, onSave }: { b: Booking; onSave: (b: Booking, n: string) => void }) => {
  const t = useT();
  const [v, setV] = useState(b.adminNotes || '');
  return (
    <div>
      <label className={label}>{t('Private notes (only you see this)')}</label>
      <textarea rows={2} className={input} value={v} onChange={e => setV(e.target.value)} />
      <button className={`${btnGhost} mt-2`} onClick={() => onSave(b, v)}>{t('Save note')}</button>
    </div>
  );
};

/* ============ Availability ============ */
export const AvailabilityPage = ({ doc, update }: P) => {
  const t = useT();
  const dayNames = [t('Sunday'), t('Monday'), t('Tuesday'), t('Wednesday'), t('Thursday'), t('Friday'), t('Saturday')];
  const a = doc.appointments;
  const set = (patch: Partial<AppointmentSettings>) => update({ appointments: { ...a, ...patch } });
  const num = (k: keyof AppointmentSettings, label_: string, hint?: string) => (
    <Field label={label_} hint={hint}><input type="number" min={0} className={input} value={a[k] as number} onChange={e => set({ [k]: Number(e.target.value) } as any)} /></Field>
  );
  const [blk, setBlk] = useState('');
  return (
    <>
      <PageHead title={t('Availability')} sub={t('When people can book. Times are in your own timezone; guests see them converted to theirs.')} />
      <div className="space-y-6">
        <Card title={t('Booking status')}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Toggle checked={a.enabled} onChange={v => set({ enabled: v })}>{t('Accept online bookings')}</Toggle>
            <Toggle checked={a.requirePhone} onChange={v => set({ requirePhone: v })}>{t('Require phone number')}</Toggle>
          </div>
          <div className="mt-5"><BiField label={t('Intro text above the booking form')} rows={2} value={a.intro} onChange={intro => set({ intro })} /></div>
        </Card>
        <Card title={t('Payments for paid sessions')}>
          <p className="text-sm text-a-muted">{t('Payment methods and the payment rules for paid sessions are now in Settings → Payments.')}</p>
        </Card>
        <Card title={t('Weekly hours')} hint={t('Add one or more time windows per day. Leave a day empty to mark it as off.')}>
          <div className="space-y-4">
            {DAYS.map((d, i) => {
              const wins = a.weekly[String(i)] || [];
              const setWins = (w: typeof wins) => set({ weekly: { ...a.weekly, [String(i)]: w } });
              return (
                <div key={d} className="grid items-start gap-2 sm:grid-cols-[120px_1fr]">
                  <div className="pt-2 text-sm font-semibold text-a-ink-2">{dayNames[i]}</div>
                  <div className="space-y-2">
                    {wins.length === 0 && <div className="pt-2 text-xs text-a-faint">{t('Off')}</div>}
                    {wins.map((w, k) => (
                      <div key={k} className="flex flex-wrap items-center gap-2">
                        <input type="time" className={`${input} !w-32`} value={w.start} onChange={e => setWins(wins.map((x, j) => (j === k ? { ...x, start: e.target.value } : x)))} />
                        <span className="text-a-faint">{t('to')}</span>
                        <input type="time" className={`${input} !w-32`} value={w.end} onChange={e => setWins(wins.map((x, j) => (j === k ? { ...x, end: e.target.value } : x)))} />
                        <button className="rounded p-2 text-red-400 hover:bg-red-500/10" aria-label={t('Remove window')} onClick={() => setWins(wins.filter((_, j) => j !== k))}><Trash2 size={14} /></button>
                      </div>
                    ))}
                    <button className="text-xs font-bold text-fuchsia-300 hover:underline" onClick={() => setWins([...wins, { start: '10:00', end: '13:00' }])}>{t('+ Add hours')}</button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
        <Card title={t('Rules')}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t('Your timezone')} hint={t('IANA name, e.g. Asia/Dhaka')}><input className={input} value={a.timezone} onChange={e => set({ timezone: e.target.value })} /></Field>
            {num('minNoticeHours', t('Minimum notice (hours)'))}
            {num('maxDaysAhead', t('Bookable up to (days ahead)'))}
            {num('bufferMinutes', t('Break after each meeting (min)'))}
            {num('slotStepMinutes', t('Start-time interval (min)'), t('e.g. 30 = 10:00, 10:30, 11:00'))}
          </div>
        </Card>
        <Card title={t('Days off')} hint={t('Block specific dates (holidays, travel).')}>
          <div className="flex flex-wrap items-center gap-2">
            <input type="date" className={`${input} !w-48`} value={blk} onChange={e => setBlk(e.target.value)} />
            <button className={btnGhost} disabled={!blk} onClick={() => { set({ blockedDates: [...new Set([...a.blockedDates, blk])].sort() }); setBlk(''); }}><Plus size={14} />{t('Block date')}</button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {a.blockedDates.length === 0 && <span className="text-xs text-a-faint">{t('No blocked dates.')}</span>}
            {a.blockedDates.map(d => <button key={d} onClick={() => set({ blockedDates: a.blockedDates.filter(x => x !== d) })} className="rounded-full bg-a-hover px-3 py-1 text-xs text-a-ink-2 hover:bg-red-500/20">{d} ✕</button>)}
          </div>
        </Card>
      </div>
    </>
  );
};

/* ============ Session types ============ */
/** `category`: show and add only that side's session types (Tutoring → Class types); the others stay as they are. */
export const TypesPage = ({ doc, update, category }: P & { category?: BookingCategory }) => {
  const t = useT();
  const PROVIDERS = providers(t);
  const a = doc.appointments;
  const blank = (): AppointmentType => ({ id: 'session-' + Date.now().toString(36), active: true, title: { en: 'New session', bn: 'নতুন সেশন' }, desc: { en: '', bn: '' }, duration: 30, price: 0, provider: 'jitsi', staticLink: '', color: '#d946ef', category: category || 'service' });
  const mine = category ? a.types.filter(x => typeCategory(x) === category) : a.types;
  /** The edited part goes back where it was: the other side's types keep their places. */
  const setMine = (next: AppointmentType[]) => {
    if (!category) return update({ appointments: { ...a, types: next } });
    const out: AppointmentType[] = [];
    let placed = false;
    for (const x of a.types) {
      if (typeCategory(x) !== category) { out.push(x); continue; }
      if (!placed) { out.push(...next); placed = true; }
    }
    if (!placed) out.push(...next);
    update({ appointments: { ...a, types: out } });
  };
  const catLabel = (c: BookingCategory) => (c === 'tutoring' ? t('Tutoring') : t('Services'));
  return (
    <>
      <PageHead title={t('Session types')} sub={t('The kinds of appointments people can book, and which meeting service each one uses.')} />
      <Card>
        <ListEditor items={mine} onChange={setMine} blank={blank} addLabel={t('Add session type')}
          title={ty => `${ty.title.en || t('Untitled')} · ${t('{n} min', { n: ty.duration })} · ${ty.priceText?.en || (ty.price ? '৳' + ty.price : t('Free'))} · ${ty.provider.replace('_', ' ')}${ty.trial ? ` · ${t('trial')}` : ''}${ty.active ? '' : ` (${t('hidden')})`}`}
          render={(ty, set) => (
            <>
              <BiField label={t('Title')} value={ty.title} onChange={title => set({ ...ty, title })} />
              <BiField label={t('Description')} rows={2} value={ty.desc} onChange={desc => set({ ...ty, desc })} />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label={t('Duration (minutes)')}><input type="number" min={5} className={input} value={ty.duration} onChange={e => set({ ...ty, duration: Number(e.target.value) })} /></Field>
                <Field label={t('Fee (৳ BDT)')} hint={t('0 = free')}><input type="number" min={0} className={input} value={ty.price ?? 0} onChange={e => set({ ...ty, price: Number(e.target.value) })} /></Field>
                <Field label={t('Meeting service')}>
                  <select className={input} value={ty.provider} onChange={e => set({ ...ty, provider: e.target.value as Provider })}>
                    {PROVIDERS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                </Field>
                <Field label={t('Colour')}><input type="color" className="h-10 w-full rounded-lg border border-a-input-line bg-transparent" value={ty.color} onChange={e => set({ ...ty, color: e.target.value })} /></Field>
                <Field label={t('Category')} hint={t('Tutoring types show under Tutoring (class bookings); service types under Services.')}>
                  <select className={input} value={typeCategory(ty)} onChange={e => set({ ...ty, category: e.target.value as BookingCategory })}>
                    {BOOKING_CATEGORIES.map(c => <option key={c} value={c}>{catLabel(c)}</option>)}
                  </select>
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <BiField label={t('Group in dropdown (optional)')} value={ty.group || { en: '', bn: '' }} onChange={group => set({ ...ty, group })} />
                <BiField label={t('Price label (optional)')} value={ty.priceText || { en: '', bn: '' }} onChange={priceText => set({ ...ty, priceText })} />
                <BiField label={t('Badge (optional)')} value={ty.badge || { en: '', bn: '' }} onChange={badge => set({ ...ty, badge })} />
              </div>
              <p className="text-xs text-a-faint">{PROVIDERS.find(p => p.id === ty.provider)?.note}</p>
              {ty.provider === 'static' && <Field label={t('Fixed meeting link')}><input className={input} placeholder="https://…" value={ty.staticLink} onChange={e => set({ ...ty, staticLink: e.target.value })} /></Field>}
              <Toggle checked={ty.active} onChange={v => set({ ...ty, active: v })}>{t('Visible for booking')}</Toggle>
              <Toggle checked={!!ty.trial} onChange={v => set({ ...ty, trial: v || undefined, ...(v ? { category: 'tutoring' as const } : {}) })}>{t('Free trial class — the guest becomes an enquiry (Tutoring → Enquiries)')}</Toggle>
            </>
          )} />
      </Card>
    </>
  );
};

/* ============ Projects ============ */
/* ============ Reviews ============ */
type PendingRow = { id: string; createdAt: string; name: string; role?: string; roleText: string; service: string; rating: number; text: string; lang: string; photo: string };

/** `audience`: only student reviews (Tutoring → Student reviews) or client reviews (Services → Client reviews). */
export const ReviewsPage = ({ doc, update, flash, audience, title }: P & { audience?: ReviewAudience; title?: string }) => {
  const t = useT();
  const [edit, setEdit] = useState<Testimonial | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [pendingAll, setPending] = useState<PendingRow[] | null>(null);
  const [busy, setBusy] = useState('');
  const all = doc.testimonials;
  const list = audience ? all.filter(x => reviewAudience(x) === audience) : all;
  const pending = pendingAll && audience ? pendingAll.filter(x => reviewAudience(x) === audience) : pendingAll;
  const samples = list.filter(x => x.sample).length;
  const link = `${window.location.origin}/#review`;

  const loadPending = useCallback(() => {
    adminApi<{ reviews: PendingRow[] }>('reviews_pending').then(r => setPending(r.reviews)).catch(() => setPending([]));
  }, []);
  useEffect(() => { loadPending(); }, [loadPending]);

  const approve = async (r: PendingRow) => {
    setBusy(r.id);
    try {
      const { testimonial } = await adminApi<{ testimonial: Testimonial }>('review_approve', { id: r.id });
      if (!all.some(x => x.id === testimonial.id)) update({ testimonials: [testimonial, ...all] });
      setPending(p => (p || []).filter(x => x.id !== r.id));
      flash('ok', t('Approved — the review is now on the site.'));
    } catch (e: any) { flash('err', e.message); loadPending(); } finally { setBusy(''); }
  };
  const reject = async (r: PendingRow) => {
    if (!confirm(t('Delete the review from {name}? This cannot be undone.', { name: r.name }))) return;
    setBusy(r.id);
    try { await adminApi('review_reject', { id: r.id }); setPending(p => (p || []).filter(x => x.id !== r.id)); flash('ok', t('Review deleted.')); }
    catch (e: any) { flash('err', e.message); loadPending(); } finally { setBusy(''); }
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(link); flash('ok', t('Review link copied. Send it to a client or student.')); }
    catch { prompt(t('Copy this review link:'), link); }
  };

  return (
    <>
      <PageHead title={title || t('Reviews')} sub={t('Send the review link to clients and students. New reviews wait here for your approval.')} action={
        <div className="flex flex-wrap gap-2">
          <button className={btnGhost} onClick={copyLink}><Copy size={14} />{t('Copy review link')}</button>
          <button className={btnPrimary} onClick={() => { setIsNew(true); setEdit(blankReview()); }}><Plus size={14} />{t('New review')}</button>
        </div>
      } />

      <Card title={<span className="flex items-center gap-2">{t('Waiting for approval')} {pending && pending.length > 0 && <Pill>{pending.length}</Pill>}</span>} hint={<span className="break-all">{t('Review link:')} <a href={link} target="_blank" rel="noreferrer" className="text-fuchsia-300 hover:underline">{link}</a></span>} className="mb-6">
        {pending === null ? <div className="flex justify-center py-6"><Loader2 className="animate-spin text-fuchsia-400" /></div>
          : !pending.length ? <Empty>{t('No new reviews right now.')}</Empty>
          : (
            <div className="space-y-3">
              {pending.map(r => (
                <div key={r.id} className="rounded-2xl border border-amber-400/30 bg-amber-400/[0.04] p-4">
                  <div className="flex flex-wrap items-start gap-3">
                    {r.photo ? <img src={r.photo} alt="" className="h-12 w-12 rounded-full object-cover" /> : <span className="flex h-12 w-12 items-center justify-center rounded-full bg-fuchsia-600 font-bold text-white">{r.name.charAt(0)}</span>}
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-a-ink">{r.name} <span className="text-xs font-normal text-a-muted">{r.roleText}{r.service ? ` · ${SERVICE_LABEL[r.service as ReviewService]?.[t.lang] || r.service}` : ''}</span></div>
                      <div className="text-xs text-amber-300">{'★'.repeat(r.rating)}<span className="text-a-faint">{'★'.repeat(5 - r.rating)}</span> <span className="ml-2 text-a-faint">{new Date(r.createdAt).toLocaleString()} · {r.lang.toUpperCase()}</span></div>
                      <p className="mt-2 whitespace-pre-line text-sm text-a-ink-2">“{r.text}”</p>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end gap-2">
                    <button className={btnGhost} disabled={busy === r.id} onClick={() => reject(r)}><Trash2 size={14} />{t('Reject')}</button>
                    <button className={btnPrimary} disabled={busy === r.id} onClick={() => approve(r)}>{busy === r.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Approve')}</button>
                  </div>
                </div>
              ))}
            </div>
          )}
      </Card>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-a-ink">{t('On the site')} <span className="text-sm font-normal text-a-faint">({t('{n} shown', { n: list.filter(x => x.visible).length })})</span></h2>
        {samples > 0 && <button className={btnGhost} onClick={() => confirm(t('Remove all {n} sample reviews? Your real reviews stay.', { n: samples })) && update({ testimonials: all.filter(x => !x.sample || !list.includes(x)) })}><Trash2 size={14} />{t('Remove {n} sample reviews', { n: samples })}</button>}
      </div>
      <div className="space-y-3">
        {!list.length && <Empty>{t('No reviews yet.')}</Empty>}
        {list.map(rv => (
          <div key={rv.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-a-line bg-a-surface p-4">
            {rv.photo && <img src={rv.photo} alt="" className="h-9 w-9 rounded-full object-cover" />}
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-a-ink">{rv.name.en} <span className="text-xs font-normal text-a-faint">{rv.role.en}</span>{rv.sample && <span className="ml-2 rounded-full border border-a-line px-2 py-0.5 text-[10px] uppercase tracking-wider text-a-muted">{t('Sample')}</span>}</div>
              <div className="truncate text-xs text-a-muted">“{rv.quote.en}”</div>
            </div>
            <span className="text-xs text-amber-300">{'★'.repeat(rv.rating)}</span>
            {audience && <button className="rounded-full border border-a-line px-2.5 py-1 text-[11px] font-bold text-a-muted hover:text-a-ink" title={t('Move to the other list')} onClick={() => update({ testimonials: all.map(x => (x.id === rv.id ? { ...x, audience: audience === 'student' ? 'client' as const : 'student' as const } : x)) })}>{audience === 'student' ? t('Move to client reviews') : t('Move to student reviews')}</button>}
            <button className="rounded p-2 text-a-muted hover:bg-a-hover" aria-label={t('Show or hide')} onClick={() => update({ testimonials: all.map(x => (x.id === rv.id ? { ...x, visible: !x.visible } : x)) })}>{rv.visible ? <Eye size={16} /> : <EyeOff size={16} className="text-amber-300" />}</button>
            <button className="rounded p-2 text-a-ink-2 hover:bg-a-hover" aria-label={t('Edit')} onClick={() => { setIsNew(false); setEdit(rv); }}><Pencil size={16} /></button>
            <button className="rounded p-2 text-red-400 hover:bg-red-500/10" aria-label={t('Delete')} onClick={() => confirm(t('Delete this review?')) && update({ testimonials: all.filter(x => x.id !== rv.id) })}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
      {edit && <ReviewEditor initial={edit} onSave={rv => { const r = audience && isNew ? { ...rv, audience } : rv; update({ testimonials: isNew ? [r, ...all] : all.map(x => (x.id === edit.id ? r : x)) }); setEdit(null); }} onCancel={() => setEdit(null)} />}
    </>
  );
};

/* ============ Content editors ============ */
const IconSelect = ({ value, onChange }: { value: string; onChange: (v: any) => void }) => {
  const t = useT();
  return <Field label={t('Icon')}><select className={input} value={value} onChange={e => onChange(e.target.value)}>{iconOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>;
};
const setContent = (doc: SiteDocT, update: P['update'], patch: Partial<SiteContent>) => update({ content: { ...doc.content, ...patch } });
const ResetBtn = ({ onClick }: { onClick: () => void }) => {
  const t = useT();
  return <button className={btnGhost} onClick={() => confirm(t('Restore the original text for this section?')) && onClick()}>{t('Restore defaults')}</button>;
};

/**
 * New or updated built-in services (e.g. a service added in a later version) that the saved list does not
 * have yet. Nothing changes until the owner taps Add / Update, so their own edits are never overwritten.
 */
const SuggestedServices = ({ doc, update }: Pick<P, "doc" | "update">) => {
  const t = useT();
  const saved = doc.content.services;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const missing = defaultContent.services.filter(d => !saved.some(s => s.id === d.id));
  const changed = defaultContent.services.filter(d => { const s = saved.find(x => x.id === d.id); return s && (!same(s.points, d.points) || !same(s.desc, d.desc)); });
  if (!missing.length && !changed.length) return null;
  const add = (d: typeof missing[number]) => {
    // Put it after the service it follows in the built-in list
    const at = defaultContent.services.findIndex(x => x.id === d.id);
    const prev = defaultContent.services.slice(0, at).reverse().find(x => saved.some(s => s.id === x.id));
    const i = prev ? saved.findIndex(s => s.id === prev.id) + 1 : saved.length;
    setContent(doc, update, { services: [...saved.slice(0, i), d, ...saved.slice(i)] });
  };
  return (
    <Card className="mb-5" title={t('Suggested from the latest version')} hint={t('Nothing changes until you tap a button, then Save.')}>
      <ul className="divide-y divide-a-line">
        {missing.map(d => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
            <div><b className="text-a-ink">{d.title.en}</b> <span className="text-a-muted">· {t('new service')}</span><div className="text-xs text-a-muted">{d.points.en.join(' · ')}</div></div>
            <button className={btnPrimary} onClick={() => add(d)}>{t('Add')}</button>
          </li>
        ))}
        {changed.map(d => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
            <div><b className="text-a-ink">{d.title.en}</b> <span className="text-a-muted">· {t('updated description and points')}</span><div className="text-xs text-a-muted">{d.points.en.join(' · ')}</div></div>
            <button className={btnGhost} onClick={() => confirm(t('Replace the description and bullet points of “{title}” with the new text? Title, buttons and colour stay as they are.', { title: d.title.en })) && setContent(doc, update, { services: saved.map(s => (s.id === d.id ? { ...s, desc: d.desc, points: d.points } : s)) })}>{t('Use new text')}</button>
          </li>
        ))}
      </ul>
    </Card>
  );
};

export const ServicesPage = ({ doc, update }: P) => {
  const t = useT();
  return (
  <>
    <PageHead title={t('Services')} sub={t('Cards in the Services section (also used by the quick-enquiry builder).')} action={<ResetBtn onClick={() => setContent(doc, update, { services: defaultContent.services })} />} />
    <SuggestedServices doc={doc} update={update} />
    <Card>
      <ListEditor items={doc.content.services} onChange={services => setContent(doc, update, { services })} addLabel={t('Add service')}
        blank={() => ({ id: 's' + Date.now().toString(36), icon: 'sparkles' as const, accent: 'from-fuchsia-500 to-purple-600', title: { en: '', bn: '' }, desc: { en: '', bn: '' }, points: { en: [], bn: [] } })}
        title={s => s.title.en || t('New service')}
        render={(s, set) => (<>
          <BiField label={t('Title')} value={s.title} onChange={title => set({ ...s, title })} />
          <BiField label={t('Description')} rows={3} value={s.desc} onChange={desc => set({ ...s, desc })} />
          <BiLines label={t('Bullet points')} value={s.points} onChange={points => set({ ...s, points })} />
          {(() => { const x = withServiceExtras(s); return (
          <div className="space-y-4 rounded-xl border border-a-line bg-a-soft p-4">
            <div className="text-xs font-bold uppercase tracking-widest text-fuchsia-300">{t('Buttons on the card')}</div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t('“Book a session” opens')} hint={t('Price on the card comes from this booking type. None = no Book button.')}>
                <select className={input} value={x.bookType} onChange={e => set({ ...s, bookType: e.target.value })}>
                  <option value="">{t('— no Book button —')}</option>
                  {doc.appointments.types.map(ty => <option key={ty.id} value={ty.id}>{ty.title.en}{ty.active ? '' : ` (${t('inactive')})`}</option>)}
                </select></Field>
              <Field label={t('“See details” link')} hint={t('e.g. /teaching, /projects, /services#automations. Empty = hidden.')}>
                <input className={input} value={x.link} onChange={e => set({ ...s, link: e.target.value })} placeholder="/services" /></Field>
              <Field label={t('Related blog category')} hint={t('2 latest posts from this category show on the card.')}>
                <input className={input} list="blog-cats" value={x.blogCategory} onChange={e => set({ ...s, blogCategory: e.target.value })} placeholder="Web Development" /></Field>
            </div>
            <div className="text-xs font-bold uppercase tracking-widest text-fuchsia-300">{t('“What are you looking for?” chip (home page)')}</div>
            <Toggle checked={x.finder.show} onChange={show => set({ ...s, finder: { ...x.finder, show } })}>{t('Show this service as a chip and in the 3-question finder')}</Toggle>
            {x.finder.show && <div className="grid gap-4 sm:grid-cols-[6rem_1fr]">
              <Field label={t('Emoji')}><input className={input} value={x.finder.emoji} onChange={e => set({ ...s, finder: { ...x.finder, emoji: e.target.value } })} /></Field>
              <BiField label={t('Chip text')} value={x.finder.label} onChange={label => set({ ...s, finder: { ...x.finder, label } })} />
            </div>}
          </div>); })()}
          <div className="grid gap-4 sm:grid-cols-2">
            <IconSelect value={s.icon} onChange={icon => set({ ...s, icon })} />
            <Field label={t('Colour')}><select className={input} value={s.accent} onChange={e => set({ ...s, accent: e.target.value })}>
              {['from-emerald-500 to-teal-500', 'from-fuchsia-500 to-purple-600', 'from-sky-500 to-indigo-500', 'from-amber-500 to-orange-500', 'from-pink-500 to-rose-500', 'from-violet-500 to-fuchsia-500'].map(c => <option key={c} value={c}>{c.replace('from-', '').replace(' to-', ' → ')}</option>)}
            </select></Field>
          </div>
        </>)} />
      <datalist id="blog-cats">{['Quran & Tajweed', 'Quran Recitation', 'Islamic Teaching', 'Web Development', 'AI', 'Operations', 'IT Support', 'Graphic Design', 'Digital Marketing'].map(c => <option key={c} value={c} />)}</datalist>
    </Card>
  </>
  );
};

export const TeachingPage = ({ doc, update }: P) => {
  const t = useT();
  const tc = doc.content.teaching;
  const set = (patch: Partial<TeachingData>) => setContent(doc, update, { teaching: { ...tc, ...patch } });
  const st = tc.settings;
  const setSt = (patch: Partial<typeof st>) => set({ settings: { ...st, ...patch } });
  const num = (v: string) => Math.max(0, Number(v) || 0);
  return (
    <>
      <PageHead title={t('Teaching')} sub={t('The “Teaching Experience” section: your Quran courses and 1-to-1 session plans.')} action={<ResetBtn onClick={() => setContent(doc, update, { teaching: defaultContent.teaching })} />} />
      <Card title={t('Settings')}>
        <div className="space-y-4">
          <Toggle checked={st.open} onChange={open => setSt({ open })}>{t('Accepting new students')} <span className="text-a-faint">{t('(off = the class page says enrolment is paused and its buttons become “Join the waitlist” on WhatsApp)')}</span></Toggle>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('TeacherOn (or booking) profile link')} className="sm:col-span-2"><input className={input} value={st.profileUrl} onChange={e => setSt({ profileUrl: e.target.value })} placeholder="https://…" /></Field>
            <Field label={t('Currency symbol')}><input className={input} value={st.currency} onChange={e => setSt({ currency: e.target.value })} placeholder="$" /></Field>
          </div>
          <BiField label={t('Line under the courses heading')} value={st.courseNote} onChange={courseNote => setSt({ courseNote })} />
          <BiField label={t('Line under the plans heading')} value={st.planSubNote} onChange={planSubNote => setSt({ planSubNote })} />
          <BiField label={t('Note under the plans (e.g. discount)')} value={st.planNote} onChange={planNote => setSt({ planNote })} />
          <p className="text-xs text-a-faint">{t('Leave a line empty to hide it.')}</p>
        </div>
      </Card>
      <Card className="mt-6" title={t('Courses')} hint={t('Group courses such as Quran Revolution.')}>
        <ListEditor items={tc.courses} onChange={courses => set({ courses })} addLabel={t('Add course')}
          blank={() => ({ id: 'c' + Date.now().toString(36), visible: true, popular: false, name: '', level: { en: '', bn: '' }, points: { en: [], bn: [] } })}
          title={c => `${c.name || t('New course')}${c.visible ? '' : ` (${t('hidden')})`}`}
          render={(c, s) => (<>
            <Field label={t('Course name')}><input className={input} value={c.name} onChange={e => s({ ...c, name: e.target.value })} /></Field>
            <BiField label={t('Level badge')} value={c.level} onChange={level => s({ ...c, level })} />
            <BiLines label={t('What it covers')} value={c.points} onChange={points => s({ ...c, points })} />
            <div className="flex flex-wrap gap-6"><Toggle checked={c.visible} onChange={visible => s({ ...c, visible })}>{t('Visible on the site')}</Toggle><Toggle checked={c.popular} onChange={popular => s({ ...c, popular })}>{t('Highlight as popular')}</Toggle></div>
          </>)} />
      </Card>
      <Card className="mt-6" title={t('1-to-1 live plans')} hint={t('Monthly one-to-one session packages.')}>
        <ListEditor items={tc.plans} onChange={plans => set({ plans })} addLabel={t('Add plan')}
          blank={() => ({ id: 'p' + Date.now().toString(36), visible: true, popular: false, name: '', price: 0, days: 1, lessons: 4 })}
          title={p => `${p.name || t('New plan')} — ${t('{price}/month', { price: st.currency + p.price })}${p.visible ? '' : ` (${t('hidden')})`}`}
          render={(p, s) => (<>
            <Field label={t('Plan name')}><input className={input} value={p.name} onChange={e => s({ ...p, name: e.target.value })} placeholder="Silver" /></Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t('Price per month ({currency})', { currency: st.currency })}><input type="number" min={0} className={input} value={p.price} onChange={e => s({ ...p, price: num(e.target.value) })} /></Field>
              <Field label={t('Days per week')}><input type="number" min={1} max={7} className={input} value={p.days} onChange={e => s({ ...p, days: num(e.target.value) })} /></Field>
              <Field label={t('Lessons per month')}><input type="number" min={1} className={input} value={p.lessons} onChange={e => s({ ...p, lessons: num(e.target.value) })} /></Field>
            </div>
            <div className="flex flex-wrap gap-6"><Toggle checked={p.visible} onChange={visible => s({ ...p, visible })}>{t('Visible on the site')}</Toggle><Toggle checked={p.popular} onChange={popular => s({ ...p, popular })}>{t('Highlight as popular')}</Toggle></div>
          </>)} />
      </Card>
    </>
  );
};

export const FaqPage = ({ doc, update }: P) => {
  const t = useT();
  return (
  <>
    <PageHead title={t('FAQ')} sub={t('Questions and answers shown on the site.')} action={<ResetBtn onClick={() => setContent(doc, update, { faqs: defaultContent.faqs })} />} />
    <Card>
      <ListEditor items={doc.content.faqs} onChange={faqs => setContent(doc, update, { faqs })} addLabel={t('Add question')}
        blank={() => ({ id: 'f' + Date.now().toString(36), q: { en: '', bn: '' }, a: { en: '', bn: '' } })} title={f => f.q.en || t('New question')}
        render={(f, set) => (<><BiField label={t('Question')} value={f.q} onChange={q => set({ ...f, q })} /><BiField label={t('Answer')} rows={3} value={f.a} onChange={a => set({ ...f, a })} /></>)} />
    </Card>
  </>
  );
};

export const PlatformsPage = ({ doc, update }: P) => {
  const t = useT();
  return (
  <>
    <PageHead title={t('Platforms & workflows')} sub={t('The five cards under “Platforms & Workflows”.')} action={<ResetBtn onClick={() => setContent(doc, update, { platforms: defaultContent.platforms })} />} />
    <Card>
      <ListEditor items={doc.content.platforms} onChange={platforms => setContent(doc, update, { platforms })} addLabel={t('Add card')}
        blank={() => ({ id: 'p' + Date.now().toString(36), icon: 'sparkles' as const, href: '#projects', title: { en: '', bn: '' }, desc: { en: '', bn: '' } })} title={p => p.title.en || t('New card')}
        render={(p, set) => (<>
          <BiField label={t('Title')} value={p.title} onChange={title => set({ ...p, title })} />
          <BiField label={t('Description')} rows={3} value={p.desc} onChange={desc => set({ ...p, desc })} />
          <div className="grid gap-4 sm:grid-cols-2"><IconSelect value={p.icon} onChange={icon => set({ ...p, icon })} />
            <Field label={t('Link')} hint={t('e.g. #projects, #services or https://…')}><input className={input} value={p.href} onChange={e => set({ ...p, href: e.target.value })} /></Field></div>
        </>)} />
    </Card>
  </>
  );
};

export const AutomationsPage = ({ doc, update }: P) => {
  const t = useT();
  const au = doc.content.automations;
  const setA = (patch: Partial<typeof au>) => setContent(doc, update, { automations: { ...au, ...patch } });
  return (
    <>
      <PageHead title={t('Automations')} action={<ResetBtn onClick={() => setContent(doc, update, { automations: defaultContent.automations })} />} />
      <div className="space-y-6">
        <Card title={t('Section text')}><div className="space-y-4"><BiField label={t('Heading')} value={au.heading} onChange={heading => setA({ heading })} /><BiField label={t('Intro')} rows={2} value={au.text} onChange={text => setA({ text })} /></div></Card>
        <Card title={t('Items')}>
          <ListEditor items={au.items} onChange={items => setA({ items })} addLabel={t('Add item')} blank={() => ({ id: 'a' + Date.now().toString(36), title: { en: '', bn: '' }, desc: { en: '', bn: '' } })} title={i => i.title.en || t('New item')}
            render={(i, set) => (<><BiField label={t('Title')} value={i.title} onChange={title => set({ ...i, title })} /><BiField label={t('Description')} rows={3} value={i.desc} onChange={desc => set({ ...i, desc })} /></>)} />
        </Card>
      </div>
    </>
  );
};

export const JourneyPage = ({ doc, update }: P) => {
  const t = useT();
  const j = doc.content.journey;
  const setJ = (patch: Partial<typeof j>) => setContent(doc, update, { journey: { ...j, ...patch } });
  const stateLabel: Record<string, string> = { done: t('Done'), doing: t('In progress'), next: t('Next') };
  return (
    <>
      <PageHead title={t('Current focus')} sub={t('Your learning / bootcamp progress section.')} action={<ResetBtn onClick={() => setContent(doc, update, { journey: defaultContent.journey })} />} />
      <div className="space-y-6">
        <Card title={t('Overall progress')}>
          <div className="flex items-center gap-4"><input type="range" min={0} max={100} value={j.progress} onChange={e => setJ({ progress: Number(e.target.value) })} className="flex-1 accent-fuchsia-500" /><span className="w-14 text-right font-display text-2xl font-bold text-a-ink">{j.progress}%</span></div>
        </Card>
        <Card title={t('Skill bars')}>
          <ListEditor items={j.skills} onChange={skills => setJ({ skills })} addLabel={t('Add skill')} blank={() => ({ id: 'j' + Date.now().toString(36), icon: 'code' as const, color: '#a78bfa', pct: 50, name: { en: '', bn: '' }, stack: { en: '', bn: '' } })} title={s => `${s.name.en || t('New skill')} · ${s.pct}%`}
            render={(s, set) => (<>
              <BiField label={t('Name')} value={s.name} onChange={name => set({ ...s, name })} />
              <BiField label={t('Stack / note')} value={s.stack} onChange={stack => set({ ...s, stack })} />
              <div className="grid gap-4 sm:grid-cols-3"><IconSelect value={s.icon} onChange={icon => set({ ...s, icon })} />
                <Field label={t('Progress {n}%', { n: s.pct })}><input type="range" min={0} max={100} className="w-full accent-fuchsia-500" value={s.pct} onChange={e => set({ ...s, pct: Number(e.target.value) })} /></Field>
                <Field label={t('Colour')}><input type="color" className="h-10 w-full rounded-lg border border-a-input-line bg-transparent" value={s.color} onChange={e => set({ ...s, color: e.target.value })} /></Field></div>
            </>)} />
        </Card>
        <Card title={t('Roadmap phases')}>
          <ListEditor items={j.phases} onChange={phases => setJ({ phases })} addLabel={t('Add phase')} blank={() => ({ id: 'ph' + Date.now().toString(36), state: 'next' as const, title: { en: '', bn: '' } })} title={p => `${p.title.en || t('New phase')} · ${stateLabel[p.state] ?? p.state}`}
            render={(p, set) => (<><BiField label={t('Title')} value={p.title} onChange={title => set({ ...p, title })} />
              <Field label={t('Status')}><select className={input} value={p.state} onChange={e => set({ ...p, state: e.target.value as any })}><option value="done">{t('Done')}</option><option value="doing">{t('In progress')}</option><option value="next">{t('Next')}</option></select></Field></>)} />
        </Card>
      </div>
    </>
  );
};

/** The “At a glance” block on the home page. {projects} and {services} fill in live counts. */
const GlanceEditor = ({ doc, update }: Pick<P, 'doc' | 'update'>) => {
  const t = useT();
  const g = doc.content.glance;
  const set = (patch: Partial<Glance>) => setContent(doc, update, { glance: { ...g, ...patch } });
  return (
    <Card title={t('Home: “At a glance”')} action={<ResetBtn onClick={() => setContent(doc, update, { glance: defaultGlance })} />}>
      <div className="space-y-4">
        <BiField label={t('Heading')} value={g.heading} onChange={heading => set({ heading })} />
        <BiField label={t('Short introduction')} rows={3} value={g.intro} onChange={intro => set({ intro })} />
        <div>
          <label className={label}>{t('Numbers')} <span className="normal-case tracking-normal text-a-faint">{t('— write {projects} or {services} to show the live count')}</span></label>
          <ListEditor items={g.stats} onChange={stats => set({ stats })} addLabel={t('Add number')}
            blank={() => ({ id: 'g' + Date.now().toString(36), value: '', label: { en: '', bn: '' } })}
            title={x => `${x.value} ${x.label.en}`.trim() || t('New number')}
            render={(x, setX) => (<div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
              <Field label={t('Value')}><input className={input} value={x.value} onChange={e => setX({ ...x, value: e.target.value })} placeholder="8+" /></Field>
              <BiField label={t('Label')} value={x.label} onChange={l => setX({ ...x, label: l })} />
            </div>)} />
        </div>
        <div>
          <label className={label}>{t('Quick facts')}</label>
          <ListEditor items={g.facts} onChange={facts => set({ facts })} addLabel={t('Add fact')}
            blank={() => ({ id: 'f' + Date.now().toString(36), emoji: '⭐', text: { en: '', bn: '' } })}
            title={x => `${x.emoji} ${x.text.en}`.trim() || t('New fact')}
            render={(x, setX) => (<div className="grid gap-4 sm:grid-cols-[6rem_1fr]">
              <Field label={t('Emoji')}><input className={input} value={x.emoji} onChange={e => setX({ ...x, emoji: e.target.value })} /></Field>
              <BiField label={t('Text')} value={x.text} onChange={text => setX({ ...x, text })} />
            </div>)} />
        </div>
      </div>
    </Card>
  );
};

/* ============ Settings → Payments: one list of payment methods (bookings + invoices) ============ */
export const PaymentMethodsCard = ({ doc, update }: Pick<P, 'doc' | 'update'>) => {
  const t = useT();
  const a = doc.appointments;
  const set = (patch: Partial<AppointmentSettings>) => update({ appointments: { ...a, ...patch } });
  return (
    <Card title={t('How people pay you')} hint={t('One list for bookings and invoices. Paid sessions show the methods marked for bookings; invoices print the accounts marked for invoices. Methods with an empty account are hidden everywhere.')}>
          <div className="flex flex-wrap items-end gap-6">
            <Toggle checked={a.payment.enabled} onChange={v => set({ payment: { ...a.payment, enabled: v } })}>{t('Ask for payment before releasing the meeting link')}</Toggle>
            <Field label={t('Hold unpaid slots for (hours)')} className="w-48"><input type="number" min={1} max={168} className={input} value={a.payment.holdHours} onChange={e => set({ payment: { ...a.payment, holdHours: Number(e.target.value) } })} /></Field>
          </div>
          <div className="mt-5"><BiField label={t('Message shown with the payment details')} rows={2} value={a.payment.note} onChange={note => set({ payment: { ...a.payment, note } })} /></div>
          <div className="mt-5">
            <ListEditor items={a.payment.methods} onChange={methods => set({ payment: { ...a.payment, methods } })} addLabel={t('Add payment method')}
              blank={(): PaymentMethod => ({ id: 'm' + Date.now().toString(36), label: '', account: '', instructions: { en: '', bn: '' } })}
              title={m => `${m.label || t('New method')}${m.account ? ` · ${m.account}` : ` (${t('hidden — no account')})`}${m.account && m.forBookings === false ? ` · ${t('not for bookings')}` : ''}${m.account && m.onInvoices === false ? ` · ${t('not on invoices')}` : ''}`}
              render={(m, setM) => (<>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('Name')}><input className={input} placeholder="bKash (Send Money)" value={m.label} onChange={e => setM({ ...m, label: e.target.value })} /></Field>
                  <Field label={t('Number / account')}><input className={input} placeholder="01XXXXXXXXX" value={m.account} onChange={e => setM({ ...m, account: e.target.value })} /></Field>
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  <Toggle checked={m.forBookings !== false} onChange={v => setM({ ...m, forBookings: v ? undefined : false })}>{t('Show for paid bookings')}</Toggle>
                  <Toggle checked={m.onInvoices !== false} onChange={v => setM({ ...m, onInvoices: v ? undefined : false })}>{t('Print on invoices')}</Toggle>
                </div>
                <BiField label={t('Instructions')} rows={2} value={m.instructions} onChange={instructions => setM({ ...m, instructions })} />
              </>)} />
          </div>
        </Card>
  );
};

export const HeroContactPage = ({ doc, update }: P) => {
  const t = useT();
  return (
    <>
      <PageHead title={t('Hero')} sub={t('Rotating job titles and the at-a-glance numbers at the top of the home page. Contact details and social links are in Settings → Profile & business.')} />
      <div className="space-y-6">
        <Card title={t('Hero rotating titles')}><BiLines label={t('Titles')} value={doc.content.heroRoles} onChange={heroRoles => setContent(doc, update, { heroRoles })} /></Card>
        <GlanceEditor doc={doc} update={update} />
      </div>
    </>
  );
};

/**
 * Settings → Profile & business → Modules: switch whole parts of the site off and on (shared/modules.ts).
 * Off hides the dashboard pages, the website sections, links and pages, and stops their forms; no data is deleted.
 */
export const ModulesCard = ({ doc, update }: Pick<P, 'doc' | 'update'>) => {
  const t = useT();
  const lang = t.lang;
  const off = doc.settings.modulesOff || [];
  const set = (id: ModuleId, on: boolean) => {
    if (!on && !confirm(t('Switch off “{name}”? Its dashboard pages and its parts of the website are hidden, and its forms stop taking entries. Nothing is deleted: switch it on again to bring everything back.', { name: MODULES.find(m => m.id === id)!.name[lang] }))) return;
    update({ settings: { ...doc.settings, modulesOff: on ? off.filter(x => x !== id) : [...off.filter(x => x !== id), id] } });
  };
  return (
    <Card title={t('Modules')} hint={t('Switch off what you do not use. It disappears from the dashboard menu and from the website; nothing is deleted.')}>
      <div className="grid gap-3 md:grid-cols-2">
        {MODULES.map(m => {
          const on = moduleOn(doc.settings, m.id);
          return (
            <div key={m.id} className={`rounded-xl border p-3.5 ${on ? 'border-a-line' : 'border-dashed border-a-line opacity-70'}`}>
              <Toggle checked={on} onChange={v => set(m.id, v)}><span className="font-semibold text-a-ink">{m.name[lang]}</span></Toggle>
              <p className="mt-1.5 pl-14 text-sm text-a-muted">{m.what[lang]}</p>
            </div>
          );
        })}
      </div>
    </Card>
  );
};

type TextKey = { [K in keyof SiteSettings]-?: SiteSettings[K] extends string | undefined ? K : never }[keyof SiteSettings];
const settingField = (doc: SiteDocT, update: P['update']) => (k: TextKey, l: string, ph = '', extra: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
  <Field label={l}><input className={input} placeholder={ph} {...extra} value={doc.settings[k] || ''} onChange={e => update({ settings: { ...doc.settings, [k]: e.target.value } })} /></Field>;

/** Settings → Profile & business → Contact details: the website, invoices, quotations and emails all use these. */
export const ContactCard = ({ doc, update }: Pick<P, 'doc' | 'update'>) => {
  const t = useT();
  const f = settingField(doc, update);
  return (
    <Card title={t('Contact details')}><div className="grid gap-4 sm:grid-cols-2">
      {f('email', t('Email'))}{f('phone', t('Phone'))}{f('whatsapp', t('WhatsApp number'), t('8801XXXXXXXXX (digits only)'))}{f('address', t('Address'))}{f('website', t('Website'))}
      {f('addressBn', t('Address in Bangla'), t('Empty = the English address is shown'), { lang: 'bn' })}{f('addressAr', t('Address in Arabic'), t('Empty = the English address is shown'), { lang: 'ar', dir: 'rtl' })}
    </div></Card>
  );
};

/** Settings → Profile & business → Social links (header, footer, the "sameAs" links search engines read). */
export const SocialLinksCard = ({ doc, update }: Pick<P, 'doc' | 'update'>) => {
  const t = useT();
  const f = settingField(doc, update);
  return (
    <Card title={t('Social links')}><div className="grid gap-4 sm:grid-cols-2">
      {f('facebook', 'Facebook', 'https://…')}{f('linkedin', 'LinkedIn', 'https://…')}{f('github', 'GitHub', 'https://…')}{f('youtube', 'YouTube', 'https://…')}{f('instagram', 'Instagram', 'https://…')}{f('twitter', 'X / Twitter', 'https://…')}
    </div></Card>
  );
};

/** Settings → Profile & business: the one place for contact details and social links (website, invoices, emails). */
export const ProfileSettingsPage = ({ doc, update }: P) => {
  const t = useT();
  return (
    <>
      <PageHead title={t('Profile & business')} sub={t('Your contact details and social links: the website, invoices, quotations and emails all use these.')} />
      <div className="space-y-6">
        <ModulesCard doc={doc} update={update} />
        <ContactCard doc={doc} update={update} />
        <SocialLinksCard doc={doc} update={update} />
      </div>
    </>
  );
};

export { MediaPage } from './mediaAdmin';

/* ============ Integrations ============ */
export const IntegrationsPage = ({ flash, only }: Flash & { only?: 'meet' | 'email' }) => {
  const t = useT();
  const [data, setData] = useState<any>(null);
  const [redirectUri, setRedirectUri] = useState('');
  const [g, setG] = useState({ clientId: '', clientSecret: '' });
  const [z, setZ] = useState({ accountId: '', clientId: '', clientSecret: '' });
  const [r, setR] = useState({ from: '', apiKey: '' });
  const [busy, setBusy] = useState('');
  const load = useCallback(() => adminApi<{ integrations: any; redirectUri: string }>('integrations').then(x => {
    setData(x.integrations); setRedirectUri(x.redirectUri);
    setG(p => ({ ...p, clientId: x.integrations.google.clientId, clientSecret: '' }));
    setZ(p => ({ ...p, accountId: x.integrations.zoom.accountId, clientId: x.integrations.zoom.clientId, clientSecret: '' }));
    setR(p => ({ ...p, from: x.integrations.resend.from, apiKey: '' }));
  }).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const q = new URLSearchParams(window.location.search).get('google'); if (q) { flash(q === 'connected' ? 'ok' : 'err', q === 'connected' ? t('Google account connected.') : t('Google connection was not completed.')); window.history.replaceState({}, '', '/#admin'); } }, [flash]);

  const save = async (which: 'google' | 'zoom' | 'resend') => {
    setBusy(which);
    try { await adminApi('integrations_save', { [which]: which === 'google' ? g : which === 'zoom' ? z : r }); flash('ok', t('Saved.')); await load(); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const test = async (which: 'google' | 'zoom') => {
    setBusy('t' + which);
    try { const x = await adminApi<{ ok: boolean; error?: string }>('integrations_test', { which }); flash(x.ok ? 'ok' : 'err', x.ok ? t('Connection works.') : t('Test failed: {error}', { error: x.error ?? '' })); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  if (!data) return <Loader2 className="animate-spin text-fuchsia-400" />;
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => flash('ok', t('Copied')));
  const code = (c: string) => <code className="rounded bg-a-hover px-1">{c}</code>;
  return (
    <>
      <PageHead title={t('Meet, Zoom & email')} sub={t('Connect the services that create meeting links and send confirmations. Secrets are stored privately on the server and are never shown again.')} />
      <div className="space-y-6">
        {only !== 'email' && <Card title={<span className="flex items-center gap-2">Google Meet {data.google.connected ? <Pill tone="green">{t('connected')}</Pill> : <Pill tone="amber">{t('not connected')}</Pill>}</span>}
          hint={t('Every booking creates a Google Calendar event with a Meet link and emails the guest an invitation.')}>
          <ol className="mb-4 list-decimal space-y-1 pl-5 text-xs text-a-muted">
            <li>{rich(t('Google Cloud Console → create a project → enable {api}.'), { api: <b>Google Calendar API</b> })}</li>
            <li>{t('OAuth consent screen → External → add yourself as a test user (or publish).')}</li>
            <li>{rich(t('Credentials → {client} (Web application). Add this redirect URI:'), { client: <b>OAuth client ID</b> })}
              <button onClick={() => copy(redirectUri)} className="ml-1 break-all rounded bg-a-hover px-1.5 py-0.5 text-left text-fuchsia-200">{redirectUri}</button></li>
            <li>{rich(t('Paste the Client ID and secret below, Save, then press {connect}.'), { connect: <b>{t('Connect Google account')}</b> })}</li>
          </ol>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Client ID"><input className={input} value={g.clientId} onChange={e => setG({ ...g, clientId: e.target.value })} /></Field>
            <Field label="Client secret" hint={data.google.hasSecret ? t('A secret is saved. Leave blank to keep it.') : ''}><input className={input} type="password" autoComplete="off" value={g.clientSecret} onChange={e => setG({ ...g, clientSecret: e.target.value })} /></Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className={btnPrimary} disabled={busy === 'google'} onClick={() => save('google')}>{t('Save')}</button>
            <a className={`${btnGhost} ${data.google.hasSecret ? '' : 'pointer-events-none opacity-40'}`} href="/api/admin?action=google_connect">{t('Connect Google account')}</a>
            {data.google.connected && <button className={btnGhost} onClick={() => test('google')} disabled={busy === 'tgoogle'}>{t('Test')}</button>}
            {data.google.connected && <button className={`${btnGhost} !text-red-300`} onClick={async () => { if (!confirm(t('Disconnect Google? New bookings will use Jitsi links until you connect it again.'))) return; try { await adminApi('google_disconnect', {}); load(); } catch (x: any) { flash('err', x.message); } }}><Unplug size={14} />{t('Disconnect')}</button>}
          </div>
          {data.google.connected && <p className="mt-3 text-xs text-a-muted">{t('Connected as {email}.', { email: data.google.email || t('your account') })}</p>}
        </Card>}

        {only !== 'email' && <Card title={<span className="flex items-center gap-2">Zoom {data.zoom.hasSecret ? <Pill tone="green">{t('saved')}</Pill> : <Pill>{t('optional')}</Pill>}</span>} hint={t('Creates a Zoom meeting for each booking that uses the Zoom service.')}>
          <ol className="mb-4 list-decimal space-y-1 pl-5 text-xs text-a-muted">
            <li>{rich(t('Zoom App Marketplace → Develop → {build} → {s2s}.'), { build: <b>Build App</b>, s2s: <b>Server-to-Server OAuth</b> })}</li>
            <li>{rich(t('Add scopes {scope} (or {scope2}) and activate the app.'), { scope: code('meeting:write:meeting:admin'), scope2: code('meeting:write:admin') })}</li>
            <li>{t('Copy Account ID, Client ID and Client secret here.')}</li>
          </ol>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Account ID"><input className={input} value={z.accountId} onChange={e => setZ({ ...z, accountId: e.target.value })} /></Field>
            <Field label="Client ID"><input className={input} value={z.clientId} onChange={e => setZ({ ...z, clientId: e.target.value })} /></Field>
            <Field label="Client secret" hint={data.zoom.hasSecret ? t('Saved. Leave blank to keep.') : ''}><input className={input} type="password" autoComplete="off" value={z.clientSecret} onChange={e => setZ({ ...z, clientSecret: e.target.value })} /></Field>
          </div>
          <div className="mt-4 flex gap-2"><button className={btnPrimary} disabled={busy === 'zoom'} onClick={() => save('zoom')}>{t('Save')}</button>{data.zoom.hasSecret && <button className={btnGhost} onClick={() => test('zoom')} disabled={busy === 'tzoom'}>{t('Test')}</button>}</div>
        </Card>}

        {only !== 'meet' && <Card title={<span className="flex items-center gap-2">{t('Confirmation emails (Resend)')} {data.resend.hasKey ? <Pill tone="green">{t('on')}</Pill> : <Pill>{t('optional')}</Pill>}</span>} hint={t('Sends the guest a confirmation with the join link, and notifies you of each new booking. Without this, guests still see the link on screen.')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('From address')} hint={t('Must be on a domain verified in Resend, e.g. Al Amin <book@alamin.us>')}><input className={input} value={r.from} onChange={e => setR({ ...r, from: e.target.value })} /></Field>
            <Field label={t('API key')} hint={data.resend.hasKey ? t('Saved. Leave blank to keep.') : ''}><input className={input} type="password" autoComplete="off" value={r.apiKey} onChange={e => setR({ ...r, apiKey: e.target.value })} /></Field>
          </div>
          <div className="mt-4"><button className={btnPrimary} disabled={busy === 'resend'} onClick={() => save('resend')}>{t('Save')}</button></div>
        </Card>}
      </div>
    </>
  );
};

/* ============ Security ============ */
export const SecurityPage = ({ flash, onLogout }: Flash & { onLogout: () => void }) => {
  const t = useT();
  const [cur, setCur] = useState(''); const [n1, setN1] = useState(''); const [n2, setN2] = useState('');
  const [busy, setBusy] = useState(false);
  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (n1.length < 10) return flash('err', t('Use a password of at least 10 characters.'));
    if (n1 !== n2) return flash('err', t('The new passwords do not match.'));
    setBusy(true);
    try { await adminApi('password_change', { current: cur, password: n1 }); setCur(''); setN1(''); setN2(''); flash('ok', t('Password changed. Other devices were signed out.')); } catch (x: any) { flash('err', x.message); }
    finally { setBusy(false); }
  };
  return (
    <>
      <PageHead title={t('Security')} sub={t('Only you can open this dashboard. Sign-in is protected by a password, a secure cookie and login lockout.')} />
      <div className="space-y-6">
        <Card title={t('Change password')}>
          <form onSubmit={change} className="grid gap-4 sm:grid-cols-3">
            <Field label={t('Current password')}><input type="password" className={input} value={cur} onChange={e => setCur(e.target.value)} required autoComplete="current-password" /></Field>
            <Field label={t('New password (min 10)')}><input type="password" className={input} value={n1} onChange={e => setN1(e.target.value)} required autoComplete="new-password" /></Field>
            <Field label={t('Repeat new password')}><input type="password" className={input} value={n2} onChange={e => setN2(e.target.value)} required autoComplete="new-password" /></Field>
            <div className="sm:col-span-3"><button className={btnPrimary} type="submit" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" />}{t('Update password')}</button></div>
          </form>
        </Card>
        <Card title={t('Sign out everywhere')} hint={t('Ends every active session on every device, including this one if you wish.')}>
          <button className={`${btnGhost} !border-red-500/40 !text-red-300`} onClick={async () => { if (!confirm(t('Sign out all devices?'))) return; try { await adminApi('sessions_revoke', {}); flash('ok', t('All other sessions ended.')); } catch (x: any) { flash('err', x.message); } }}>{t('Sign out other devices')}</button>
          <button className={`${btnGhost} ml-2`} onClick={onLogout}>{t('Sign out here')}</button>
        </Card>
        <Card title={t('After first setup')} hint={t('Once your password is created, delete the ADMIN_SETUP_KEY environment variable on your host (Hostinger: Websites → Node.js app → Environment variables). Setup can never run twice, but removing the key is good hygiene.')} children={null} />
      </div>
    </>
  );
};

/* ============ Backup ============ */
export const BackupPage = ({ doc, update, flash }: P) => {
  const t = useT();
  const download = () => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  const restore = async (input: HTMLInputElement) => {
    const f = input.files?.[0];
    input.value = ''; // the same file can be chosen again
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j?.version !== 1 || !Array.isArray(j.projects)) throw new Error(t('Not a valid backup'));
      const msg = t('Replace the whole site content with this backup? Projects: {p} → {np}, reviews: {r} → {nr}. This cannot be undone (download a backup first if unsure).', { p: String(doc.projects.length), np: String(j.projects.length), r: String((doc.testimonials || []).length), nr: String((j.testimonials || []).length) });
      if (!window.confirm(msg)) return;
      update({ settings: { ...defaultSiteData.settings, ...j.settings }, projects: j.projects, testimonials: j.testimonials || [], categories: Array.isArray(j.categories) && j.categories.length ? j.categories : doc.categories, content: mergeContent(j.content), appointments: j.appointments || doc.appointments });
      flash('ok', t('Backup loaded. Saving…')); // the autosave and the status at the top show when it is stored
    } catch (e: any) { flash('err', e.message); }
  };
  return (
    <>
      <PageHead title={t('Backup')} sub={t('Keep a copy of your data on your own computer, and restore it if anything goes wrong.')} />
      <div className="space-y-6">
        <FullBackupCard flash={flash} />
        <Card title={t('Site content only')} hint={t('Projects, reviews, texts, contact links and booking settings (what the editor pages above change). Restoring it is saved like a normal edit.')}>
          <div className="flex flex-wrap gap-3">
            <button className={btnGhost} onClick={download}><Download size={14} />{t('Download content')}</button>
            <label className={`${btnGhost} cursor-pointer`}><Upload size={14} />{t('Restore content')}<input type="file" accept="application/json" hidden onChange={e => restore(e.currentTarget)} /></label>
          </div>
        </Card>
      </div>
    </>
  );
};

/* Full backup: every stored document, fetched and restored in small batches (see api/_lib/backup.ts). */
type FullBackup = { format: 'portfolio-full-backup'; version: 1; createdAt: string; docs: Record<string, unknown> };
const AUTH_DOC = 'private/auth.json';
/** Largest single restore request the server accepts (RESTORE_MAX_BYTES in api/admin.ts). */
const RESTORE_MAX_BYTES = 4_000_000;
const heavy = (p: string) => p.startsWith('gallery/') || p.startsWith('reviews/');

/** Days since the last full backup the owner downloaded (null = never). */
export const useBackupAge = () => {
  const [meta, setMeta] = useState<{ lastAt: string; items: number } | null | undefined>(undefined);
  const load = useCallback(() => { adminApi<{ meta: { lastAt: string; items: number } | null }>('backup_meta').then(r => setMeta(r.meta)).catch(() => setMeta(undefined)); }, []);
  useEffect(() => { load(); }, [load]);
  const days = meta ? Math.floor((Date.now() - Date.parse(meta.lastAt)) / 86_400_000) : null;
  return { meta, days, reload: load };
};
export const BACKUP_EVERY_DAYS = 7;

const FullBackupCard = ({ flash }: Flash) => {
  const t = useT();
  const [busy, setBusy] = useState('');
  const age = useBackupAge();

  const download = async () => {
    setBusy(t('Reading the list…'));
    try {
      const { paths } = await adminApi<{ paths: string[] }>('backup_list');
      const docs: Record<string, unknown> = {};
      // Photos are large: one per request. Everything else 20 at a time.
      const batches: string[][] = [];
      let cur: string[] = [];
      for (const p of paths) {
        if (heavy(p)) { batches.push([p]); continue; }
        cur.push(p);
        if (cur.length === 20) { batches.push(cur); cur = []; }
      }
      if (cur.length) batches.push(cur);
      for (let i = 0; i < batches.length; i++) {
        setBusy(t('Downloading {i} / {n}…', { i: i + 1, n: batches.length }));
        Object.assign(docs, (await adminApi<{ docs: Record<string, unknown> }>('backup_read', { paths: batches[i] })).docs);
      }
      const file: FullBackup = { format: 'portfolio-full-backup', version: 1, createdAt: new Date().toISOString(), docs };
      const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `portfolio-full-backup-${file.createdAt.slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
      flash('ok', t('Backup saved: {n} items.', { n: Object.keys(docs).length }));
      await adminApi('backup_done', { items: Object.keys(docs).length }).catch(() => undefined);
      age.reload();
    } catch (e: any) { flash('err', t('Backup failed: {error}', { error: e.message })); }
    setBusy('');
  };

  const restore = async (f?: File) => {
    if (!f) return;
    try {
      const j = JSON.parse(await f.text()) as FullBackup;
      if (j?.format !== 'portfolio-full-backup' || j.version !== 1 || !j.docs || typeof j.docs !== 'object') throw new Error(t('This is not a full backup file.'));
      const paths = Object.keys(j.docs);
      const count = (pre: string) => paths.filter(p => p.startsWith(pre)).length;
      const summary = t('{bookings} bookings, {posts} blog posts, {photos} photos, {total} items in total, from {date}', { bookings: count('bookings/'), posts: count('blog/posts/'), photos: count('gallery/'), total: paths.length, date: new Date(j.createdAt).toLocaleString() });
      const typed = window.prompt(`${t('Restore {summary}?', { summary })}\n\n${t('Items with the same name are replaced by the copy in the file. Your password becomes the one you had when this backup was made.')}\n\n${t('Type RESTORE to continue.')}`);
      if (typed?.trim().toUpperCase() !== 'RESTORE') return;
      // Batches of up to ~800 KB as sent (UTF-8 bytes: a Bangla or Arabic letter is 2-3 bytes); the login goes
      // last, on its own. Every size is checked before anything is written, so a restore never stops half-way.
      const order = paths.filter(p => p !== AUTH_DOC).concat(paths.includes(AUTH_DOC) ? [AUTH_DOC] : []);
      const utf8 = new TextEncoder();
      const bytesOf = (p: string) => utf8.encode(JSON.stringify({ [p]: j.docs[p] })).length;
      const tooBig = order.find(p => bytesOf(p) > RESTORE_MAX_BYTES - 1_000);
      if (tooBig) throw new Error(t('"{name}" is larger than one upload can carry ({mb} MB). Nothing was restored.', { name: tooBig, mb: Math.round(RESTORE_MAX_BYTES / 1e6) }));
      setBusy(t('Restoring…'));
      const batches: Record<string, unknown>[] = [];
      let cur: Record<string, unknown> = {}; let size = 0;
      for (const p of order) {
        const n = bytesOf(p);
        if (Object.keys(cur).length && (size + n > 800_000 || Object.keys(cur).length >= 20 || p === AUTH_DOC)) { batches.push(cur); cur = {}; size = 0; }
        cur[p] = j.docs[p]; size += n;
      }
      if (Object.keys(cur).length) batches.push(cur);
      for (let i = 0; i < batches.length; i++) {
        setBusy(t('Restoring {i} / {n}…', { i: i + 1, n: batches.length }));
        await adminApi('backup_write', { docs: batches[i] });
      }
      flash('ok', t('Restore finished. Reloading…'));
      setTimeout(() => window.location.reload(), 1200);
    } catch (e: any) {
      // A restored login can end this session: that is expected, sign in again with the backup's password.
      if (e?.status === 401) { flash('ok', t('Restore finished. Sign in with the password from the backup.')); setTimeout(() => window.location.reload(), 1500); }
      else flash('err', t('Restore failed: {error}', { error: e.message }));
    }
    setBusy('');
  };
  const ago = age.days === 0 ? t('today') : age.days === 1 ? t('{n} day ago', { n: 1 }) : t('{n} days ago', { n: age.days ?? 0 });

  return (
    <Card title={t('Full backup (recommended)')} hint={t('Everything: site content, blog posts, bookings, students, leads, pending reviews, uploaded photos, your login and integration keys. Download one regularly and keep it somewhere safe. The file contains your API keys and password hash, so do not share it.')}>
      <div className="flex flex-wrap items-center gap-3">
        <button className={btnPrimary} onClick={download} disabled={!!busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}{t('Download full backup')}</button>
        <label className={`${btnGhost} cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}><Upload size={14} />{t('Restore full backup')}<input type="file" accept="application/json" hidden onChange={e => { restore(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {busy && <span className="text-xs text-a-muted">{busy}</span>}
      </div>
      {age.meta !== undefined && (
        <p className={`mt-4 text-sm ${age.days === null || age.days > BACKUP_EVERY_DAYS ? 'text-amber-300' : 'text-emerald-300'}`}>
          {age.meta ? t('Last full backup: {date} ({ago}, {n} items).', { date: new Date(age.meta.lastAt).toLocaleString(), ago, n: age.meta.items }) : t('No full backup has been downloaded from this site yet.')}
          {(age.days === null || age.days > BACKUP_EVERY_DAYS) && ' ' + t('Please download one now and keep it in a safe place (Google Drive, a USB drive).')}
        </p>
      )}
    </Card>
  );
};
