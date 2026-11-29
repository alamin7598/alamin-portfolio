import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, Award, CalendarDays, CalendarPlus, Check, CheckCheck, ClipboardList, Copy, Download, ExternalLink, Eye, ImagePlus, Loader2, Megaphone, MessageCircle,
  Pencil, Plus, Presentation, Save, Trash2, UserPlus, Users, Wallet, X,
} from 'lucide-react';
import { adminApi } from '../api';
import { BiField, Card, Empty, Field, ListEditor, PageHead, Pill, Stat, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { MoneyInput } from '../billing/shared';
import { uploadPhoto } from '../mediaAdmin';
import { currencyOf } from '../../../shared/billing';
import { featureOn } from '../../../shared/features';
import {
  ATT_STATUSES, addDays, autoCertTargets, enrolState, localDate, localTime, programPath, programRate, programStart, regEffective, sortedSessions, weekday, zonedToUtc,
  type AttMark, type AttStatus, type Certificate, type L3, type Program, type ProgramSummary, type Registration, type TutoringSettings,
} from '../../../shared/tutoring';
import { ATT_STYLE, CURRENCIES, Chips, ContactButtons, Modal, attLabel, downloadText, fmtDay, fmtWhen, money, regStatusLabel, regTone, shortDay, tx3, waLink, type PageProps } from './shared';
import { CertRow, templateLabel } from './certificates';

type Counts = Record<string, { taken: number; waitlist: number; toVerify: number }>;
const e3 = (): L3 => ({ en: '', bn: '', ar: '' });
const toInput = (iso: string, tz: string) => (iso ? `${localDate(Date.parse(iso), tz)}T${localTime(Date.parse(iso), tz)}` : '');
const fromInput = (v: string, tz: string) => (v ? new Date(zonedToUtc(v.slice(0, 10), v.slice(11, 16), tz)).toISOString() : '');
const rid = () => Math.random().toString(36).slice(2, 10);

const blankProgram = (s: TutoringSettings | null): Partial<Program> => ({
  kind: 'course', status: 'draft', title: e3(), summary: e3(), description: e3(), teacher: e3(), free: true, prices: [], promo: true,
  opensAt: '', closesAt: '', sessions: [], seats: s?.programs.seats ?? 30, waitlist: s?.programs.waitlist ?? true,
  location: { mode: 'meet', link: '', address: e3() }, cover: '', faq: [], community: false, certificate: { mode: 'off', threshold: 0, hours: 0 }, slug: '',
});

/* ------------------------------------------------------------------ editor */

const SessionsEditor = ({ value, onChange, tz }: { value: Program['sessions']; onChange: (v: Program['sessions']) => void; tz: string }) => {
  const t = useT();
  const [gen, setGen] = useState<null | { from: string; time: string; count: number; minutes: number; days: number[] }>(null);
  const list = sortedSessions({ sessions: value });
  const make = () => {
    if (!gen) return;
    const out: Program['sessions'] = [];
    for (let d = gen.from, guard = 0; out.length < gen.count && guard < 400; d = addDays(d, 1), guard++) {
      if (!gen.days.includes(weekday(d))) continue;
      out.push({ id: `s${rid()}`, start: new Date(zonedToUtc(d, gen.time, tz)).toISOString(), minutes: gen.minutes, title: e3() });
    }
    onChange([...value, ...out]);
    setGen(null);
  };
  return (
    <div className="space-y-2">
      {!list.length && <p className="text-sm text-a-faint">{t('No sessions yet. Add them one by one, or make a weekly series.')}</p>}
      {list.map((sx, i) => (
        <div key={sx.id} className="grid items-end gap-2 rounded-xl border border-a-line p-3 sm:grid-cols-[2rem_1fr_7rem_1fr_auto]">
          <span className="grid h-10 w-8 place-items-center text-sm font-bold text-a-faint">{i + 1}</span>
          <Field label={t('Date and time')}><input type="datetime-local" className={input} value={toInput(sx.start, tz)} onChange={e => onChange(value.map(x => (x.id === sx.id ? { ...x, start: fromInput(e.target.value, tz) } : x)))} /></Field>
          <Field label={t('Minutes')}><input type="number" min={10} max={600} className={input} value={sx.minutes} onChange={e => onChange(value.map(x => (x.id === sx.id ? { ...x, minutes: Number(e.target.value) } : x)))} /></Field>
          <Field label={t('Topic (optional)')}><input className={input} value={sx.title.en} onChange={e => onChange(value.map(x => (x.id === sx.id ? { ...x, title: { ...x.title, en: e.target.value } } : x)))} /></Field>
          <div className="flex items-center gap-1 pb-0.5">
            {sx.meeting?.joinUrl && <a className="grid h-10 w-10 place-items-center rounded-lg text-sky-600 hover:bg-a-hover" href={sx.meeting.hostUrl || sx.meeting.joinUrl} target="_blank" rel="noreferrer" title={t('Meeting link')}><ExternalLink size={15} /></a>}
            <button type="button" className="grid h-10 w-10 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => onChange(value.filter(x => x.id !== sx.id))}><Trash2 size={15} /></button>
          </div>
        </div>
      ))}
      {gen && (
        <div className="grid gap-3 rounded-xl bg-a-soft p-4 sm:grid-cols-2">
          <Field label={t('First date')}><input type="date" className={input} value={gen.from} onChange={e => setGen({ ...gen, from: e.target.value })} /></Field>
          <Field label={t('Time')}><input type="time" className={input} value={gen.time} onChange={e => setGen({ ...gen, time: e.target.value })} /></Field>
          <Field label={t('How many sessions')}><input type="number" min={1} max={100} className={input} value={gen.count} onChange={e => setGen({ ...gen, count: Number(e.target.value) })} /></Field>
          <Field label={t('Minutes')}><input type="number" min={10} max={600} className={input} value={gen.minutes} onChange={e => setGen({ ...gen, minutes: Number(e.target.value) })} /></Field>
          <div className="sm:col-span-2">
            <div className="mb-1.5 text-sm font-semibold text-a-ink-2">{t('On these days')}</div>
            <div className="flex flex-wrap gap-1.5">{[0, 1, 2, 3, 4, 5, 6].map(d => (
              <button key={d} type="button" aria-pressed={gen.days.includes(d)} onClick={() => setGen({ ...gen, days: gen.days.includes(d) ? gen.days.filter(x => x !== d) : [...gen.days, d] })}
                className={`h-9 min-w-12 rounded-lg px-2 text-xs font-bold ${gen.days.includes(d) ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white' : 'bg-a-surface text-a-muted'}`}>{shortDay(d)}</button>
            ))}</div>
          </div>
          <div className="flex gap-2 sm:col-span-2"><button type="button" className={btnPrimary} disabled={!gen.days.length || !gen.from} onClick={make}><CalendarPlus size={14} />{t('Add {n} sessions', { n: gen.count })}</button><button type="button" className={btnGhost} onClick={() => setGen(null)}>{t('Cancel')}</button></div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnGhost} onClick={() => { const last = list[list.length - 1]; onChange([...value, { id: `s${rid()}`, start: last ? new Date(Date.parse(last.start) + 7 * 86_400_000).toISOString() : new Date(zonedToUtc(addDays(new Date().toISOString().slice(0, 10), 7), '20:00', tz)).toISOString(), minutes: last?.minutes || 60, title: e3() }]); }}><Plus size={14} />{t('Add session')}</button>
        {!gen && <button type="button" className={btnGhost} onClick={() => setGen({ from: addDays(new Date().toISOString().slice(0, 10), 7), time: '20:00', count: 8, minutes: 60, days: [weekday(addDays(new Date().toISOString().slice(0, 10), 7))] })}><CalendarDays size={14} />{t('Weekly series…')}</button>}
      </div>
    </div>
  );
};

const ProgramEditor = ({ initial, tz, settings, doc, onClose, onSaved, flash }: { initial: Partial<Program>; tz: string; settings: TutoringSettings | null; doc: PageProps['doc']; onClose: () => void; onSaved: (p: Program) => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const [p, setP] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = (patch: Partial<Program>) => setP(x => ({ ...x, ...patch }));
  const certsOn = featureOn(doc.settings, 'tutoring.certificates');
  const save = async (status?: Program['status']) => {
    setBusy(true);
    try {
      const r = await adminApi<{ program: Program; meetings: { made: number; error: string } }>('tut_program_save', { program: { ...p, ...(status ? { status } : {}) } });
      flash('ok', r.meetings.made ? t('Saved. {n} meeting links made.', { n: r.meetings.made }) : t('Saved.'));
      if (r.meetings.error) flash('err', r.meetings.error);
      onSaved(r.program);
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const cover = async (f?: File) => {
    if (!f) return;
    setUploading(true);
    try { set({ cover: await uploadPhoto(f) }); } catch (e: any) { flash('err', e.message); } finally { setUploading(false); }
  };
  const loc = p.location || { mode: 'meet', link: '', address: e3() };
  return (
    <>
      <PageHead title={p.id ? t('Edit program') : t('New program')} sub={t('Times are in your timezone ({tz}).', { tz })} action={<>
        <button className={btnGhost} onClick={onClose}><ArrowLeft size={14} className="rtl:rotate-180" />{t('Back')}</button>
        <button className={btnGhost} disabled={busy} onClick={() => save()}><Save size={14} />{t('Save')}</button>
        {p.status !== 'published' && <button className={btnPrimary} disabled={busy} onClick={() => save('published')}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Publish')}</button>}
      </>} />
      <div className="space-y-6">
        <Card title={t('About the program')}>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(['course', 'seminar'] as const).map(k => (
                <button key={k} type="button" onClick={() => set({ kind: k })} className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold ${p.kind === k ? 'border-fuchsia-500 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-200' : 'border-a-line text-a-muted'}`}>
                  {k === 'course' ? <ClipboardList size={15} /> : <Presentation size={15} />}{k === 'course' ? t('Course batch') : t('Seminar / webinar')}
                </button>
              ))}
            </div>
            <BiField label={t('Title')} value={p.title as L3} onChange={title => set({ title: { ...e3(), ...title } })} />
            <BiField label={t('Short summary')} rows={2} value={p.summary as L3} onChange={summary => set({ summary: { ...e3(), ...summary } })} />
            <BiField label={t('Description (Markdown)')} rows={6} value={p.description as L3} onChange={description => set({ description: { ...e3(), ...description } })} />
            <BiField label={t('Teacher')} value={p.teacher as L3} onChange={teacher => set({ teacher: { ...e3(), ...teacher } })} />
            <div className="grid gap-4 sm:grid-cols-[1fr_16rem]">
              <Field label={t('Address (slug)')} hint={t('/programs/{slug} — empty = made from the title.', { slug: p.slug || '…' })}><input className={input} dir="ltr" value={p.slug || ''} onChange={e => set({ slug: e.target.value })} /></Field>
              <Field label={t('Cover image')}>
                <div className="flex items-center gap-2">
                  {p.cover ? <img src={p.cover} alt="" className="h-11 w-20 rounded-lg object-cover" /> : null}
                  <label className={`${btnGhost} cursor-pointer`}>{uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{t('Upload')}<input type="file" accept="image/*" className="hidden" onChange={e => cover(e.target.files?.[0])} /></label>
                  {p.cover && <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-a-hover" aria-label={t('Remove')} onClick={() => set({ cover: '' })}><X size={14} /></button>}
                </div>
              </Field>
            </div>
          </div>
        </Card>

        <Card title={t('Fee')}>
          <div className="space-y-4">
            <Toggle checked={!!p.free} onChange={free => set({ free, prices: free ? [] : p.prices?.length ? p.prices : [{ currency: settings?.currency || 'BDT', amount: 0 }] })}>{t('Free program')}</Toggle>
            {!p.free && <>
              {(p.prices || []).map((x, i) => (
                <div key={i} className="grid grid-cols-[7rem_1fr_auto] items-end gap-2 sm:max-w-md">
                  <Field label={t('Currency')}><select className={input} value={x.currency} onChange={e => set({ prices: (p.prices || []).map((y, j) => (j === i ? { ...y, currency: e.target.value } : y)) })}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select></Field>
                  <Field label={t('Price')}><MoneyInput value={x.amount || undefined} currency={currencyOf(x.currency)} onChange={amount => set({ prices: (p.prices || []).map((y, j) => (j === i ? { ...y, amount: amount || 0 } : y)) })} /></Field>
                  <button type="button" className="mb-0.5 grid h-10 w-10 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => set({ prices: (p.prices || []).filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
                </div>
              ))}
              <button type="button" className={btnGhost} onClick={() => set({ prices: [...(p.prices || []), { currency: CURRENCIES.find(c => !(p.prices || []).some(x => x.currency === c)) || 'USD', amount: 0 }] })}><Plus size={14} />{t('Price in another currency')}</button>
              <Toggle checked={p.promo !== false} onChange={promo => set({ promo })}>{t('Allow promo codes on the form')}</Toggle>
              <p className="text-xs text-a-faint">{t('Registrants pay with your payment methods (Settings → Payments) and submit the transaction ID. You verify it here; the receipt is made through billing.')}</p>
            </>}
          </div>
        </Card>

        <Card title={t('Enrolment and seats')}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t('Registration opens')} hint={t('Empty = now')}><input type="datetime-local" className={input} value={toInput(p.opensAt || '', tz)} onChange={e => set({ opensAt: fromInput(e.target.value, tz) })} /></Field>
            <Field label={t('Registration closes')} hint={t('Empty = when it starts')}><input type="datetime-local" className={input} value={toInput(p.closesAt || '', tz)} onChange={e => set({ closesAt: fromInput(e.target.value, tz) })} /></Field>
            <Field label={t('Seats')} hint={t('0 = no limit')}><input type="number" min={0} className={input} value={p.seats ?? 0} onChange={e => set({ seats: Number(e.target.value) })} /></Field>
            <div className="flex items-end pb-2"><Toggle checked={!!p.waitlist} onChange={waitlist => set({ waitlist })}>{t('Waitlist when full')}</Toggle></div>
          </div>
        </Card>

        <Card title={t('Schedule')} hint={t('Every session with its date and time. Reminders go the day before the start and before each session.')}>
          <SessionsEditor value={p.sessions || []} onChange={sessions => set({ sessions })} tz={tz} />
        </Card>

        <Card title={t('Where')}>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(['meet', 'zoom', 'link', 'in_person'] as const).map(m => (
                <button key={m} type="button" onClick={() => set({ location: { ...loc, mode: m } })} className={`rounded-xl border px-4 py-2 text-sm font-semibold ${loc.mode === m ? 'border-fuchsia-500 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-200' : 'border-a-line text-a-muted'}`}>
                  {m === 'meet' ? 'Google Meet' : m === 'zoom' ? 'Zoom' : m === 'link' ? t('Online link') : t('In person')}
                </button>
              ))}
            </div>
            {(loc.mode === 'meet' || loc.mode === 'zoom') && <p className="text-sm text-a-muted">{t('A meeting is made for each session when you save (when that service is connected in Settings → Integrations). Otherwise add a link below.')}</p>}
            {loc.mode !== 'in_person' && <Field label={t('Meeting link (used when no per-session meeting)')}><input className={input} dir="ltr" placeholder="https://…" value={loc.link} onChange={e => set({ location: { ...loc, link: e.target.value } })} /></Field>}
            {loc.mode === 'in_person' && <BiField label={t('Address')} rows={2} value={loc.address} onChange={address => set({ location: { ...loc, address: { ...e3(), ...address } } })} />}
          </div>
        </Card>

        <Card title={t('Frequently asked questions')}>
          <ListEditor items={p.faq || []} onChange={faq => set({ faq })} addLabel={t('Add question')} blank={() => ({ id: `f${rid()}`, q: e3(), a: e3() })} title={f => f.q.en || f.q.bn || t('New question')}
            render={(f, s) => <><BiField label={t('Question')} value={f.q} onChange={q => s({ ...f, q: { ...e3(), ...q } })} /><BiField label={t('Answer')} rows={3} value={f.a} onChange={a => s({ ...f, a: { ...e3(), ...a } })} /></>} />
        </Card>

        <Card title={t('More')}>
          <div className="space-y-4">
            {certsOn && (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={t('Certificates')}>
                  <select className={input} value={p.certificate?.mode || 'off'} onChange={e => set({ certificate: { ...(p.certificate || { threshold: 0, hours: 0 }), mode: e.target.value as any } })}>
                    <option value="off">{t('No certificate')}</option><option value="manual">{t('I issue them myself')}</option><option value="auto">{t('Automatic at the end (attendance)')}</option>
                  </select>
                </Field>
                <Field label={t('Attendance needed (%)')} hint={t('0 = the default in Settings ({n}%)', { n: settings?.certificates.threshold ?? 75 })}><input type="number" min={0} max={100} className={input} value={p.certificate?.threshold || 0} onChange={e => set({ certificate: { ...(p.certificate || { mode: 'off', hours: 0 }), threshold: Number(e.target.value) } })} /></Field>
                <Field label={t('Hours on the certificate')} hint={t('0 = the length of all sessions')}><input type="number" min={0} className={input} value={p.certificate?.hours || 0} onChange={e => set({ certificate: { ...(p.certificate || { mode: 'off', threshold: 0 }), hours: Number(e.target.value) } })} /></Field>
              </div>
            )}
            <Toggle checked={!!p.community} onChange={community => set({ community })}>{t('Also show in Community (when the Community module arrives)')}</Toggle>
            <Field label={t('Status')} className="sm:max-w-xs">
              <select className={input} value={p.status} onChange={e => set({ status: e.target.value as Program['status'] })}>
                <option value="draft">{t('Draft')}</option><option value="published">{t('Published')}</option><option value="archived">{t('Archived')}</option>
              </select>
            </Field>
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

/* ------------------------------------------------------------------ one program */

type Detail = { program: Program; regs: Registration[]; marks: AttMark[]; certs: Certificate[]; tz: string };
type DTab = 'people' | 'attendance' | 'certificates';

const AddRegistrant = ({ programId, onClose, onDone, flash }: { programId: string; onClose: () => void; onDone: () => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const [r, setR] = useState({ name: '', email: '', phone: '', guardian: '', note: '', notify: true });
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await adminApi('tut_reg_add', { programId, reg: r }); flash('ok', t('Added.')); onDone(); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={t('Add registrant')} onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Name')}><input className={input} value={r.name} onChange={e => setR({ ...r, name: e.target.value })} /></Field>
        <Field label={t('Parent / guardian')}><input className={input} value={r.guardian} onChange={e => setR({ ...r, guardian: e.target.value })} /></Field>
        <Field label={t('Phone / WhatsApp')}><input className={input} value={r.phone} onChange={e => setR({ ...r, phone: e.target.value })} /></Field>
        <Field label={t('Email')}><input className={input} type="email" value={r.email} onChange={e => setR({ ...r, email: e.target.value })} /></Field>
        <Field label={t('Notes')} className="sm:col-span-2"><input className={input} value={r.note} onChange={e => setR({ ...r, note: e.target.value })} /></Field>
        <div className="sm:col-span-2"><Toggle checked={r.notify} onChange={notify => setR({ ...r, notify })}>{t('Send the confirmation with the join link')}</Toggle></div>
      </div>
      <div className="mt-5 flex gap-2"><button className={btnPrimary} disabled={busy} onClick={go}>{busy ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}{t('Add')}</button><button className={btnGhost} onClick={onClose}>{t('Cancel')}</button></div>
    </Modal>
  );
};

const MessageAll = ({ d, onClose }: { d: Detail; onClose: () => void }) => {
  const t = useT();
  const p = d.program;
  const people = d.regs.filter(r => r.status === 'confirmed' && r.phone);
  const first = programStart(p);
  const join = sortedSessions(p).find(sx => Date.parse(sx.start) > Date.now())?.meeting?.joinUrl || p.location.link;
  const [text, setText] = useState(t('Assalamu alaikum. A reminder for {title}: {when}.', { title: tx3(p.title, 'en'), when: first ? fmtWhen(first, d.tz) : '' }) + (join ? ` ${t('Join: {link}', { link: join })}` : ''));
  const [done, setDone] = useState<string[]>([]);
  return (
    <Modal title={t('Message everyone on WhatsApp')} onClose={onClose} wide>
      <Field label={t('Message')}><textarea rows={3} className={input} value={text} onChange={e => setText(e.target.value)} /></Field>
      <p className="mt-2 text-xs text-a-faint">{t('Each button opens WhatsApp with the message ready for that person (click-to-chat, nothing needs to be set up).')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={btnGhost} onClick={() => navigator.clipboard.writeText(people.map(r => r.phone).join(', '))}><Copy size={14} />{t('Copy all numbers')}</button>
      </div>
      {!people.length ? <Empty>{t('Nobody with a phone number yet.')}</Empty> : (
        <ul className="mt-3 divide-y divide-a-line">
          {people.map(r => (
            <li key={r.id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 truncate text-sm text-a-ink">{r.name} <span className="text-xs text-a-faint" dir="ltr">{r.phone}</span></span>
              <a className={done.includes(r.id) ? btnGhost : btnPrimary} href={waLink(r.phone, text.replace(/\{name\}/g, r.name))} target="_blank" rel="noreferrer" onClick={() => setDone(x => [...x, r.id])}>{done.includes(r.id) ? <Check size={14} /> : <MessageCircle size={14} />}WhatsApp</a>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};

const AttendanceTab = ({ d, onSaved, flash }: { d: Detail; onSaved: () => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const sessions = sortedSessions(d.program);
  const next = sessions.findIndex(sx => Date.parse(sx.start) + sx.minutes * 60_000 > Date.now());
  const [sid, setSid] = useState(sessions[Math.max(0, next === -1 ? sessions.length - 1 : next > 0 && Date.parse(sessions[next].start) > Date.now() ? next - 1 : next)]?.id || '');
  const sx = sessions.find(x => x.id === sid);
  const people = d.regs.filter(r => r.status === 'confirmed');
  const marks = new Map(d.marks.filter(m => m.session === sid).map(m => [m.personId, m.status]));
  const [busy, setBusy] = useState(false);
  const mark = async (list: { r: Registration; status: AttStatus | '' }[]) => {
    if (!sx) return;
    setBusy(true);
    try {
      await adminApi('tut_attendance_save', { marks: list.map(({ r, status }) => ({ kind: 'program', ref: d.program.id, session: sx.id, date: localDate(Date.parse(sx.start), d.tz), personId: r.id, personName: r.name, status })) });
      onSaved();
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  if (!sessions.length) return <Empty>{t('Add sessions to the schedule first.')}</Empty>;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select className={`${input} !w-auto`} value={sid} onChange={e => setSid(e.target.value)} aria-label={t('Session')}>
          {sessions.map((x, i) => <option key={x.id} value={x.id}>{t('Session {n}', { n: i + 1 })} · {fmtWhen(x.start, d.tz)}</option>)}
        </select>
        <button className={btnGhost} disabled={busy || !people.length} onClick={() => mark(people.filter(r => !marks.has(r.id)).map(r => ({ r, status: 'present' })))}><CheckCheck size={14} />{t('Everyone else present')}</button>
        {busy && <Loader2 size={16} className="animate-spin text-fuchsia-500" />}
      </div>
      {!people.length ? <Empty>{t('No confirmed registrants yet.')}</Empty> : (
        <ul className="divide-y divide-a-line">
          {people.map(r => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-2.5">
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-a-ink">{r.name}<span className="ms-2 text-xs font-normal text-a-faint">{programRate(d.program, d.marks, r.id)}%</span></span>
              <div className="flex gap-1" role="group" aria-label={t('Attendance')}>
                {ATT_STATUSES.map(s => (
                  <button key={s} disabled={busy} aria-pressed={marks.get(r.id) === s} onClick={() => mark([{ r, status: marks.get(r.id) === s ? '' : s }])}
                    className={`h-8 rounded-lg px-2.5 text-xs font-bold transition ${marks.get(r.id) === s ? ATT_STYLE[s] : 'bg-a-soft text-a-muted hover:text-a-ink'}`}>{attLabel(t, s)}</button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const CertificatesTab = ({ d, settings, reload, flash }: { d: Detail; settings: TutoringSettings | null; reload: () => void; flash: PageProps['flash'] }) => {
  const t = useT();
  const p = d.program;
  const [certs, setCerts] = useState(d.certs);
  useEffect(() => setCerts(d.certs), [d.certs]);
  const has = new Set(certs.filter(c => c.status === 'valid').map(c => c.registrationId));
  const people = d.regs.filter(r => r.status === 'confirmed');
  const [pick, setPick] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const threshold = p.certificate.threshold || settings?.certificates.threshold || 75;
  const eligible = people.filter(r => !has.has(r.id) && programRate(p, d.marks, r.id) >= threshold).map(r => r.id);
  const issue = async (ids: string[]) => {
    setBusy(true);
    try { const r = await adminApi<{ certs: Certificate[] }>('tut_cert_issue', { programId: p.id, regIds: ids }); flash('ok', t('{n} certificates issued.', { n: r.certs.length })); setPick([]); reload(); }
    catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const auto = autoCertTargets(p, d.regs, d.marks, certs, threshold);
  return (
    <div className="space-y-5">
      <p className="text-sm text-a-muted">
        {p.certificate.mode === 'auto' ? t('Automatic: when the program ends, everyone with at least {n}% attendance gets a certificate.', { n: threshold })
          : p.certificate.mode === 'manual' ? t('You issue certificates yourself. Attendance needed for the suggestion: {n}%.', { n: threshold })
          : t('Certificates are off for this program (Edit → More). You can still issue them here.')}
        {auto.length > 0 && ` ${t('{n} waiting to be issued automatically.', { n: auto.length })}`}
      </p>
      {people.length > 0 && (
        <div>
          <div className="mb-2 flex flex-wrap gap-2">
            <button className={btnGhost} disabled={busy || !eligible.length} onClick={() => setPick(eligible)}><CheckCheck size={14} />{t('Select those with {n}%+', { n: threshold })}</button>
            <button className={btnPrimary} disabled={busy || !pick.length} onClick={() => issue(pick)}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Award size={14} />}{t('Issue {n} certificates', { n: pick.length })}</button>
          </div>
          <ul className="divide-y divide-a-line rounded-xl border border-a-line px-3">
            {people.map(r => (
              <li key={r.id} className="flex items-center gap-3 py-2">
                <input type="checkbox" className="h-4 w-4 accent-fuchsia-600" disabled={has.has(r.id)} checked={pick.includes(r.id)} onChange={e => setPick(x => (e.target.checked ? [...x, r.id] : x.filter(y => y !== r.id)))} aria-label={r.name} />
                <span className="min-w-0 flex-1 truncate text-sm text-a-ink">{r.name}</span>
                <span className={`text-xs font-bold ${programRate(p, d.marks, r.id) >= threshold ? 'text-emerald-600' : 'text-a-faint'}`}>{programRate(p, d.marks, r.id)}%</span>
                {has.has(r.id) && <Pill tone="green">{t('Issued')}</Pill>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {certs.length > 0 && <ul className="divide-y divide-a-line">{certs.map(c => <CertRow key={c.id} c={c} flash={flash} onChange={nc => setCerts(l => l.map(x => (x.id === nc.id ? nc : x)))} />)}</ul>}
      {settings && <p className="text-xs text-a-faint">{t('Design: {name} · change it in Settings → Tutoring → Certificates.', { name: templateLabel(t, settings.certificates.template) })}</p>}
    </div>
  );
};

const ProgramDetail = ({ id, settings, doc, onBack, onEdit, flash, go }: { id: string; settings: TutoringSettings | null; doc: PageProps['doc']; onBack: () => void; onEdit: (p: Program) => void; flash: PageProps['flash']; go?: (page: string) => void }) => {
  const t = useT();
  const [d, setD] = useState<Detail | null>(null);
  const [tab, setTab] = useState<DTab>('people');
  const [adding, setAdding] = useState(false);
  const [messaging, setMessaging] = useState(false);
  const [busy, setBusy] = useState('');
  const load = useCallback(() => adminApi<Detail>('tut_program', undefined, `&id=${id}`).then(setD).catch(e => flash('err', e.message)), [id, flash]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-500" /></div>;
  const p = d.program;
  const regs = d.regs.map(r => regEffective(r));
  const taken = regs.filter(r => r.status === 'confirmed' || r.status === 'pending_payment').length;
  const state = enrolState(p, taken);
  const toVerify = regs.filter(r => r.status === 'pending_payment' && r.payment?.txId);
  const received: Record<string, number> = {};
  for (const r of regs) if (r.payment?.verifiedAt) received[r.payment.currency] = (received[r.payment.currency] || 0) + r.payment.amount;
  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); flash('ok', ok); load(); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const csv = async () => { try { const r = await adminApi<{ name: string; csv: string }>('tut_program_csv', undefined, `&id=${p.id}`); downloadText(r.name, r.csv); } catch (e: any) { flash('err', e.message); } };
  const landing = async () => act('landing', () => adminApi('tut_program_landing', { id: p.id }), t('A draft landing page was made from this program (Marketing → Landing pages).'));
  const pageUrl = p.status === 'published' ? programPath(p.slug) : `/api/blog?action=program&slug=${p.slug}&preview=1`;
  const stateLabel = state === 'open' ? t('Registration open') : state === 'waitlist' ? t('Full — waitlist open') : state === 'full' ? t('Full') : state === 'not_open' ? t('Opens {date}', { date: fmtWhen(p.opensAt, d.tz) }) : t('Registration closed');
  const attOn = featureOn(doc.settings, 'tutoring.attendance');
  const certOn = featureOn(doc.settings, 'tutoring.certificates');

  return (
    <>
      <PageHead eyebrow={p.kind === 'seminar' ? t('Seminar / webinar') : t('Course batch')} title={tx3(p.title, t.lang)} sub={[programStart(p) ? fmtWhen(programStart(p), d.tz) : '', t('{n} sessions', { n: p.sessions.length })].filter(Boolean).join(' · ')} action={<>
        <button className={btnGhost} onClick={onBack}><ArrowLeft size={14} className="rtl:rotate-180" />{t('All programs')}</button>
        <a className={btnGhost} href={pageUrl} target="_blank" rel="noreferrer"><Eye size={14} />{t('View page')}</a>
        <button className={btnPrimary} onClick={() => onEdit(p)}><Pencil size={14} />{t('Edit')}</button>
      </>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Users size={17} />} label={t('Registered')} value={p.seats ? `${taken} / ${p.seats}` : taken} sub={stateLabel} accent="purple" />
        <Stat icon={<ClipboardList size={17} />} label={t('Waitlist')} value={regs.filter(r => r.status === 'waitlist').length} accent="sky" />
        <Stat icon={<Wallet size={17} />} label={t('Payments to verify')} value={toVerify.length} accent="amber" alert={toVerify.length > 0} />
        <Stat icon={<Award size={17} />} label={p.free ? t('Certificates') : t('Received')} value={p.free ? d.certs.filter(c => c.status === 'valid').length : Object.entries(received).map(([c, v]) => money(v, c)).join(' · ') || '—'} accent="green" />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <button className={btnGhost} onClick={() => setAdding(true)}><UserPlus size={14} />{t('Add registrant')}</button>
        <button className={btnGhost} onClick={() => setMessaging(true)}><MessageCircle size={14} />{t('Message all')}</button>
        <button className={btnGhost} onClick={csv}><Download size={14} />{t('Export CSV')}</button>
        {featureOn(doc.settings, 'marketing.landing') && <button className={btnGhost} disabled={busy === 'landing'} onClick={landing}>{busy === 'landing' ? <Loader2 size={14} className="animate-spin" /> : <Megaphone size={14} />}{t('Create landing page')}</button>}
        {go && featureOn(doc.settings, 'marketing.landing') && <button className={btnGhost} onClick={() => go('landing')}><ExternalLink size={14} />{t('Landing pages')}</button>}
      </div>
      <Card>
        <div className="mb-4"><Chips<DTab> value={tab} onChange={setTab} items={[{ id: 'people', label: t('Registrants'), n: regs.length }, ...(attOn ? [{ id: 'attendance' as DTab, label: t('Attendance') }] : []), ...(certOn ? [{ id: 'certificates' as DTab, label: t('Certificates'), n: d.certs.length }] : [])]} /></div>
        {tab === 'people' && (!regs.length ? <Empty>{t('No registrations yet. Share the page link: {url}', { url: `${location.origin}${programPath(p.slug)}` })}</Empty> : (
          <ul className="divide-y divide-a-line">
            {regs.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(r => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-a-ink">{r.name}</span>{r.guardian && <span className="text-xs text-a-faint">({t('guardian')}: {r.guardian})</span>}<Pill tone={regTone(r.status)}>{regStatusLabel(t, r.status)}</Pill></div>
                  <div className="mt-0.5 text-xs text-a-faint">{[r.email, r.phone, fmtDay(r.createdAt), r.note].filter(Boolean).join(' · ')}</div>
                  {r.payment && <div className="mt-1 text-xs text-a-ink-2">{money(r.payment.amount, r.payment.currency)}{r.payment.promo ? ` (${r.payment.promo.code})` : ''}{r.payment.txId ? ` · ${r.payment.method} · ${t('Tx')} ${r.payment.txId}` : r.status === 'pending_payment' ? ` · ${t('not paid yet')}` : ''}{r.payment.receipt ? ` · ${t('Receipt')} ${r.payment.receipt}` : ''}</div>}
                </div>
                <ContactButtons phone={r.phone} email={r.email} />
                {r.status === 'pending_payment' && r.payment?.txId && <button className={btnPrimary} disabled={!!busy} onClick={() => confirm(t('Mark {name}’s payment ({method} {tx}) as received? A receipt is made and the join link is sent.', { name: r.name, method: r.payment?.method || '', tx: r.payment?.txId || '' })) && act(r.id, () => adminApi('tut_reg_verify', { programId: p.id, id: r.id }), t('Payment verified — registration confirmed.'))}>{busy === r.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Payment received — confirm')}</button>}
                {r.status === 'waitlist' && <button className={btnGhost} disabled={!!busy} title={r.payment && r.payment.amount > 0 && !r.payment.verifiedAt ? t('The seat is held while they pay; they get their payment link.') : undefined} onClick={() => act(r.id, () => adminApi('tut_reg_status', { programId: p.id, id: r.id, status: 'confirmed' }), r.payment && r.payment.amount > 0 && !r.payment.verifiedAt ? t('Seat held — the payment link was sent.') : t('Confirmed.'))}><Check size={14} />{t('Give a seat')}</button>}
                {r.status !== 'cancelled' && <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" title={t('Cancel registration')} aria-label={t('Cancel registration')} disabled={!!busy} onClick={() => confirm(t('Cancel {name}’s registration?', { name: r.name })) && act(r.id, () => adminApi('tut_reg_status', { programId: p.id, id: r.id, status: 'cancelled' }), t('Cancelled.'))}><X size={15} /></button>}
              </li>
            ))}
          </ul>
        ))}
        {tab === 'attendance' && attOn && <AttendanceTab d={{ ...d, regs }} onSaved={load} flash={flash} />}
        {tab === 'certificates' && certOn && <CertificatesTab d={{ ...d, regs }} settings={settings} reload={load} flash={flash} />}
      </Card>
      {adding && <AddRegistrant programId={p.id} flash={flash} onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
      {messaging && <MessageAll d={{ ...d, regs }} onClose={() => setMessaging(false)} />}
    </>
  );
};

/* ------------------------------------------------------------------ the list */

type View = { kind: 'list' } | { kind: 'detail'; id: string } | { kind: 'edit'; program: Partial<Program>; back: View };

/** Tutoring → Programs & seminars (PageId 'programs'). */
export const ProgramsPage = ({ doc, flash, go }: PageProps) => {
  const t = useT();
  const [data, setData] = useState<{ programs: ProgramSummary[]; counts: Counts; settings: TutoringSettings; tz: string } | null>(null);
  const [view, setView] = useState<View>({ kind: 'list' });
  const [filter, setFilter] = useState<'current' | 'draft' | 'past' | 'all'>('current');
  const load = useCallback(() => adminApi<{ programs: ProgramSummary[]; counts: Counts; settings: TutoringSettings; tz: string }>('tut_programs').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { load(); }, [load]);
  const now = Date.now();
  const isPast = (p: ProgramSummary) => p.status === 'archived' || (!!p.endsAt && Date.parse(p.endsAt) < now);
  const rows = useMemo(() => (data?.programs || []).filter(p => filter === 'all' ? true : filter === 'draft' ? p.status === 'draft' : filter === 'past' ? isPast(p) : p.status === 'published' && !isPast(p)), [data, filter, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const tz = data?.tz || doc.appointments.timezone || 'Asia/Dhaka';
  const remove = async (p: ProgramSummary) => {
    if (!confirm(t('Delete “{title}”? This cannot be undone.', { title: tx3(p.title, t.lang) }))) return;
    try { await adminApi('tut_program_delete', { id: p.id }); flash('ok', t('Deleted.')); load(); } catch (e: any) { flash('err', e.message); }
  };
  const edit = async (id: string, back: View) => {
    try { const r = await adminApi<{ program: Program }>('tut_program', undefined, `&id=${id}`); setView({ kind: 'edit', program: r.program, back }); } catch (e: any) { flash('err', e.message); }
  };

  if (view.kind === 'edit') return <ProgramEditor initial={view.program} tz={tz} settings={data?.settings || null} doc={doc} flash={flash} onClose={() => setView(view.back)} onSaved={p => { load(); setView({ kind: 'detail', id: p.id }); }} />;
  if (view.kind === 'detail') return <ProgramDetail id={view.id} settings={data?.settings || null} doc={doc} flash={flash} go={go} onBack={() => { load(); setView({ kind: 'list' }); }} onEdit={p => setView({ kind: 'edit', program: p, back: view })} />;

  const list = data?.programs || [];
  const open = list.filter(p => p.status === 'published' && !isPast(p));
  const regsTotal = Object.values(data?.counts || {}).reduce((n, c) => n + c.taken, 0);
  const verify = Object.values(data?.counts || {}).reduce((n, c) => n + c.toVerify, 0);
  return (
    <>
      <PageHead title={t('Programs & seminars')} sub={t('Course batches and online seminars with an enrolment window, seats, a public registration page and reminders.')}
        action={<>
          <a className={btnGhost} href="/programs" target="_blank" rel="noreferrer"><Eye size={14} />{t('Public list')}</a>
          <button className={btnPrimary} onClick={() => setView({ kind: 'edit', program: blankProgram(data?.settings || null), back: { kind: 'list' } })}><Plus size={14} />{t('New program')}</button>
        </>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Presentation size={17} />} label={t('Running and upcoming')} value={open.length} accent="purple" onClick={() => setFilter('current')} />
        <Stat icon={<Users size={17} />} label={t('Registrations')} value={regsTotal} sub={t('seats taken')} accent="sky" />
        <Stat icon={<Wallet size={17} />} label={t('Payments to verify')} value={verify} accent="amber" alert={verify > 0} />
        <Stat icon={<ClipboardList size={17} />} label={t('Drafts')} value={list.filter(p => p.status === 'draft').length} accent="fuchsia" onClick={() => setFilter('draft')} />
      </div>
      <Card>
        <div className="mb-4"><Chips<'current' | 'draft' | 'past' | 'all'> value={filter} onChange={setFilter} items={[
          { id: 'current', label: t('Running and upcoming'), n: open.length }, { id: 'draft', label: t('Drafts'), n: list.filter(p => p.status === 'draft').length },
          { id: 'past', label: t('Past'), n: list.filter(isPast).length }, { id: 'all', label: t('All'), n: list.length },
        ]} /></div>
        {!data ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-500" /></div>
          : !rows.length ? <Empty>{list.length ? t('Nothing here.') : t('No programs yet. Make a course batch or a seminar — it gets its own registration page.')}</Empty> : (
            <ul className="grid gap-3 md:grid-cols-2">
              {rows.map(p => {
                const c = data.counts[p.id] || { taken: 0, waitlist: 0, toVerify: 0 };
                const st = enrolState({ ...p, sessions: p.startsAt ? [{ id: 'x', start: p.startsAt, minutes: 0, title: e3() }] : [], waitlist: true }, c.taken);
                return (
                  <li key={p.id} className="flex overflow-hidden rounded-2xl border border-a-line bg-a-surface">
                    {p.cover ? <img src={p.cover} alt="" className="hidden w-28 object-cover sm:block" /> : <div className="hidden w-28 place-items-center bg-gradient-to-br from-purple-600/20 to-fuchsia-500/20 sm:grid">{p.kind === 'seminar' ? <Presentation className="text-fuchsia-500" /> : <ClipboardList className="text-fuchsia-500" />}</div>}
                    <div className="min-w-0 flex-1 p-4">
                      <button className="block w-full text-start" onClick={() => setView({ kind: 'detail', id: p.id })}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Pill tone={p.status === 'published' ? 'green' : p.status === 'draft' ? 'slate' : 'red'}>{p.status === 'published' ? t('Published') : p.status === 'draft' ? t('Draft') : t('Archived')}</Pill>
                          <Pill tone="fuchsia">{p.kind === 'seminar' ? t('Seminar') : t('Course')}</Pill>
                          {p.status === 'published' && !isPast(p) && <Pill tone={st === 'open' ? 'green' : 'amber'}>{st === 'open' ? t('Open') : st === 'not_open' ? t('Not open yet') : st === 'closed' ? t('Closed') : t('Full')}</Pill>}
                          {c.toVerify > 0 && <Pill tone="amber">{t('{n} to verify', { n: c.toVerify })}</Pill>}
                        </div>
                        <div className="mt-2 truncate font-display text-base font-bold text-a-ink">{tx3(p.title, t.lang) || t('Untitled')}</div>
                        <div className="mt-0.5 text-xs text-a-faint">{[p.startsAt ? fmtWhen(p.startsAt, tz) : t('No sessions yet'), t('{n} sessions', { n: p.sessions }), p.free || !p.prices.length ? t('Free') : p.prices.map(x => money(x.amount, x.currency)).join(' · ')].join(' · ')}</div>
                        <div className="mt-2 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-a-track"><div className="h-full rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-500" style={{ width: `${p.seats ? Math.min(100, (c.taken / p.seats) * 100) : Math.min(100, c.taken * 5)}%` }} /></div>
                          <span className="text-xs font-semibold text-a-muted">{p.seats ? `${c.taken}/${p.seats}` : c.taken}{c.waitlist ? ` +${c.waitlist}` : ''}</span>
                        </div>
                      </button>
                      <div className="mt-3 flex gap-1">
                        <button className={btnGhost} onClick={() => setView({ kind: 'detail', id: p.id })}><Users size={14} />{t('Open')}</button>
                        <button className="grid h-10 w-10 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Edit')} onClick={() => edit(p.id, { kind: 'list' })}><Pencil size={15} /></button>
                        <button className="grid h-10 w-10 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => remove(p)}><Trash2 size={15} /></button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
      </Card>
    </>
  );
};
