import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowUp, Award, BookOpen, Check, Copy, ExternalLink, Eye, ImagePlus, KeyRound, Link2, Loader2, MonitorPlay, Pencil, Plus, Save, Trash2,
  UserPlus, Users, Wallet, X,
} from 'lucide-react';
import { adminApi } from '../api';
import { BiField, Card, Empty, Field, PageHead, Pill, Stat, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import { MoneyInput } from '../billing/shared';
import { uploadPhoto } from '../mediaAdmin';
import { currencyOf } from '../../../shared/billing';
import {
  COURSE_LANGUAGES, COURSE_LEVELS, coursePath, lessonsOf, okAudio, videoEmbed,
  type Course, type CourseLanguage, type CourseLevel, type CourseSection, type CourseSummary, type Enrolment, type L3, type Lesson,
} from '../../../shared/portal';
import { CURRENCIES, Chips, ContactButtons, Modal, fmtDay, fmtWhen, money, tx3, waLink, type Flash } from '../tutoring/shared';
import type { PageCtx } from '../Dashboard';

/**
 * Store → Online courses (PageId 'courses'): the courses with their sections and lessons, the learners of each
 * (payments to verify, add by hand, revoke) and every learner's progress. Learning itself happens in the student
 * portal (/portal); the public page is /courses/<slug>.
 */
type Counts = Record<string, { active: number; pending: number; toVerify: number; completed: number }>;
type Learner = Omit<Enrolment, 'token'> & { progress: { done: number; total: number; pct: number } };
type StudentLite = { id: string; name: string; email: string; phone: string };
const e3 = (): L3 => ({ en: '', bn: '', ar: '' });
const rid = (p: string) => `${p}${Math.random().toString(16).slice(2, 10).padEnd(8, '0')}`;
const blankLesson = (): Lesson => ({ id: rid('ls'), title: e3(), video: '', audio: '', notes: e3(), attachment: { url: '', label: '' }, preview: false, minutes: 0 });
const blankSection = (): CourseSection => ({ id: rid('sc'), title: e3(), lessons: [] });
const blankCourse = (): Partial<Course> => ({ status: 'draft', title: e3(), summary: e3(), description: e3(), teacher: e3(), cover: '', level: 'all', language: 'bn', free: true, price: 0, currency: 'BDT', sections: [blankSection()], slug: '' });
const bi = (v: { en: string; bn: string; ar?: string }): L3 => ({ en: v.en, bn: v.bn, ar: v.ar || '' });
const move = <T,>(list: T[], i: number, d: number) => { const j = i + d; if (j < 0 || j >= list.length) return list; const c = [...list]; [c[i], c[j]] = [c[j], c[i]]; return c; };

const useLabels = () => {
  const t = useT();
  return {
    level: (l: CourseLevel) => (l === 'beginner' ? t('Beginner') : l === 'intermediate' ? t('Intermediate') : l === 'advanced' ? t('Advanced') : t('All levels')),
    language: (l: CourseLanguage) => (l === 'bn' ? t('Bangla') : l === 'en' ? t('English') : l === 'ar' ? t('Arabic') : l === 'ur' ? t('Urdu') : t('Several languages')),
    status: (s: Course['status']) => (s === 'published' ? t('Published') : s === 'archived' ? t('Archived') : t('Draft')),
    enrol: (s: Enrolment['status']) => (s === 'active' ? t('Enrolled') : s === 'pending_payment' ? t('Awaiting payment') : t('Revoked')),
  };
};
const statusTone = (s: string) => (s === 'published' || s === 'active' ? 'green' : s === 'pending_payment' || s === 'draft' ? 'amber' : 'red') as 'green' | 'amber' | 'red';

/* ------------------------------------------------------------------ lesson editor */

const LessonModal = ({ initial, onSave, onClose }: { initial: Lesson; onSave: (l: Lesson) => void; onClose: () => void }) => {
  const t = useT();
  const [l, setL] = useState(initial);
  const set = (p: Partial<Lesson>) => setL(x => ({ ...x, ...p }));
  const videoBad = !!l.video.trim() && !videoEmbed(l.video.trim());
  const audioBad = !!l.audio.trim() && !okAudio(l.audio.trim());
  return (
    <Modal title={initial.title.en || initial.title.bn ? t('Edit lesson') : t('New lesson')} onClose={onClose} wide>
      <div className="space-y-4">
        <BiField label={t('Title')} value={l.title} onChange={v => set({ title: bi(v) })} />
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Field label={t('Video link (YouTube or Vimeo)')} hint={videoBad ? t('This is not a YouTube or Vimeo link.') : t('It plays privacy-friendly (youtube-nocookie, Vimeo without tracking).')}>
            <input className={`${input} ${videoBad ? '!border-rose-500' : ''}`} dir="ltr" placeholder="https://www.youtube.com/watch?v=…" value={l.video} onChange={e => set({ video: e.target.value })} />
          </Field>
          <Field label={t('Minutes')}><input type="number" min={0} max={600} className={input} value={l.minutes} onChange={e => set({ minutes: Number(e.target.value) })} /></Field>
        </div>
        <Field label={t('Audio link (optional)')} hint={audioBad ? t('Use an https link to an audio file.') : t('An https link to an mp3 or m4a file.')}>
          <input className={`${input} ${audioBad ? '!border-rose-500' : ''}`} dir="ltr" placeholder="https://…/lesson.mp3" value={l.audio} onChange={e => set({ audio: e.target.value })} />
        </Field>
        <BiField label={t('Notes (Markdown)')} rows={6} value={l.notes} onChange={v => set({ notes: bi(v) })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Attachment link (optional)')}><input className={input} dir="ltr" placeholder="https://…" value={l.attachment.url} onChange={e => set({ attachment: { ...l.attachment, url: e.target.value } })} /></Field>
          <Field label={t('Attachment name')}><input className={input} value={l.attachment.label} onChange={e => set({ attachment: { ...l.attachment, label: e.target.value } })} placeholder={t('e.g. Worksheet (PDF)')} /></Field>
        </div>
        <Toggle checked={l.preview} onChange={preview => set({ preview })}>{t('Free preview — anyone can watch it on the course page')}</Toggle>
        <div className="flex flex-wrap gap-2">
          <button className={btnPrimary} disabled={videoBad || audioBad || !(l.title.en || l.title.bn || l.title.ar)} onClick={() => onSave({ ...l, video: l.video.trim(), audio: l.audio.trim() })}><Check size={14} />{t('Done')}</button>
          <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
        </div>
      </div>
    </Modal>
  );
};

/* ------------------------------------------------------------------ course editor */

const CourseEditor = ({ initial, onClose, onSaved, flash }: { initial: Partial<Course>; onClose: () => void; onSaved: (c: Course) => void; flash: Flash }) => {
  const t = useT();
  const L = useLabels();
  const [c, setC] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<{ section: string; lesson: Lesson } | null>(null);
  const set = (p: Partial<Course>) => setC(x => ({ ...x, ...p }));
  const sections = c.sections || [];
  const setSections = (s: CourseSection[]) => set({ sections: s });
  const save = async (status?: Course['status']) => {
    setBusy(true);
    try { const r = await adminApi<{ course: Course }>('portal_course_save', { course: { ...c, ...(status ? { status } : {}) } }); flash('ok', t('Saved.')); onSaved(r.course); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  const cover = async (f?: File) => {
    if (!f) return;
    setUploading(true);
    try { set({ cover: await uploadPhoto(f) }); } catch (e: any) { flash('err', e.message); } finally { setUploading(false); }
  };
  const putLesson = (sectionId: string, lesson: Lesson) => setSections(sections.map(s => (s.id !== sectionId ? s : { ...s, lessons: s.lessons.some(x => x.id === lesson.id) ? s.lessons.map(x => (x.id === lesson.id ? lesson : x)) : [...s.lessons, lesson] })));
  const count = lessonsOf({ sections }).length;
  return (
    <>
      <PageHead title={c.id ? t('Edit course') : t('New course')} sub={t('{n} lessons', { n: count })} action={<>
        <button className={btnGhost} onClick={onClose}><ArrowLeft size={14} className="rtl:rotate-180" />{t('Back')}</button>
        <button className={btnGhost} disabled={busy} onClick={() => save()}><Save size={14} />{t('Save')}</button>
        {c.status !== 'published' && <button className={btnPrimary} disabled={busy} onClick={() => save('published')}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{t('Publish')}</button>}
      </>} />
      <div className="space-y-6">
        <Card title={t('About the course')}>
          <div className="space-y-4">
            <BiField label={t('Title')} value={c.title as L3} onChange={v => set({ title: bi(v) })} />
            <BiField label={t('Short summary')} rows={2} value={c.summary as L3} onChange={v => set({ summary: bi(v) })} />
            <BiField label={t('Description (Markdown)')} rows={6} value={c.description as L3} onChange={v => set({ description: bi(v) })} />
            <BiField label={t('Teacher')} value={c.teacher as L3} onChange={v => set({ teacher: bi(v) })} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t('Level')}><select className={input} value={c.level} onChange={e => set({ level: e.target.value as CourseLevel })}>{COURSE_LEVELS.map(x => <option key={x} value={x}>{L.level(x)}</option>)}</select></Field>
              <Field label={t('Language')}><select className={input} value={c.language} onChange={e => set({ language: e.target.value as CourseLanguage })}>{COURSE_LANGUAGES.map(x => <option key={x} value={x}>{L.language(x)}</option>)}</select></Field>
              <Field label={t('Status')}><select className={input} value={c.status} onChange={e => set({ status: e.target.value as Course['status'] })}>{(['draft', 'published', 'archived'] as const).map(x => <option key={x} value={x}>{L.status(x)}</option>)}</select></Field>
              <Field label={t('Address (slug)')} hint={t('/courses/{slug} — empty = made from the title.', { slug: c.slug || '…' })}><input className={input} dir="ltr" value={c.slug || ''} onChange={e => set({ slug: e.target.value })} /></Field>
            </div>
            <Field label={t('Cover image')}>
              <div className="flex flex-wrap items-center gap-2">
                {c.cover ? <img src={c.cover} alt="" className="h-11 w-20 rounded-lg object-cover" /> : null}
                <label className={`${btnGhost} cursor-pointer`}>{uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{t('Upload')}<input type="file" accept="image/*" className="hidden" onChange={e => cover(e.target.files?.[0])} /></label>
                {c.cover && <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-a-hover" aria-label={t('Remove')} onClick={() => set({ cover: '' })}><X size={14} /></button>}
              </div>
            </Field>
          </div>
        </Card>

        <Card title={t('Fee')}>
          <div className="space-y-4">
            <Toggle checked={!!c.free} onChange={free => set({ free, ...(free ? { price: 0 } : {}) })}>{t('Free course')}</Toggle>
            {!c.free && (
              <div className="grid grid-cols-[7rem_1fr] items-end gap-2 sm:max-w-md">
                <Field label={t('Currency')}><select className={input} value={c.currency} onChange={e => set({ currency: e.target.value })}>{CURRENCIES.map(x => <option key={x}>{x}</option>)}</select></Field>
                <Field label={t('Price')}><MoneyInput value={c.price || undefined} currency={currencyOf(c.currency || 'BDT')} onChange={price => set({ price: price || 0 })} /></Field>
              </div>
            )}
            {!c.free && <p className="text-xs text-a-faint">{t('Learners pay with your payment methods and Bangla QR (Settings → Payments) and send the transaction ID; you verify it under Learners. With a payment gateway set up they can also pay online.')}</p>}
          </div>
        </Card>

        <Card title={t('Curriculum')} hint={t('Sections hold the lessons, in order. Lessons marked “Free preview” play on the public course page; the rest only in the student portal.')}>
          <div className="space-y-4">
            {sections.map((s, si) => (
              <div key={s.id} className="rounded-xl border border-a-line p-4">
                <div className="mb-3 flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1"><BiField label={t('Section {n}', { n: si + 1 })} value={s.title} onChange={v => setSections(sections.map(x => (x.id === s.id ? { ...x, title: bi(v) } : x)))} /></div>
                  <div className="flex pt-6">
                    <button type="button" className="grid h-10 w-10 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Move up')} onClick={() => setSections(move(sections, si, -1))}><ArrowUp size={14} /></button>
                    <button type="button" className="grid h-10 w-10 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Move down')} onClick={() => setSections(move(sections, si, 1))}><ArrowDown size={14} /></button>
                    <button type="button" className="grid h-10 w-10 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete section')} onClick={() => (!s.lessons.length || confirm(t('Delete this section and its {n} lessons?', { n: s.lessons.length }))) && setSections(sections.filter(x => x.id !== s.id))}><Trash2 size={14} /></button>
                  </div>
                </div>
                {!s.lessons.length && <p className="mb-2 text-sm text-a-faint">{t('No lessons in this section yet.')}</p>}
                <ul className="space-y-1.5">
                  {s.lessons.map((l, li) => (
                    <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-a-soft px-3 py-2">
                      <span className="w-6 text-xs font-bold text-a-faint">{li + 1}</span>
                      <button type="button" className="min-w-0 flex-1 truncate text-start text-sm font-semibold text-a-ink" onClick={() => setEditing({ section: s.id, lesson: l })}>{tx3(l.title, t.lang) || t('Untitled lesson')}</button>
                      {l.video && <Pill tone="fuchsia">{t('Video')}</Pill>}{l.audio && <Pill tone="slate">{t('Audio')}</Pill>}{l.preview && <Pill tone="green">{t('Preview')}</Pill>}
                      {l.minutes > 0 && <span className="text-xs text-a-faint">{t('{n} min', { n: l.minutes })}</span>}
                      <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Move up')} onClick={() => setSections(sections.map(x => (x.id === s.id ? { ...x, lessons: move(x.lessons, li, -1) } : x)))}><ArrowUp size={13} /></button>
                      <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Move down')} onClick={() => setSections(sections.map(x => (x.id === s.id ? { ...x, lessons: move(x.lessons, li, 1) } : x)))}><ArrowDown size={13} /></button>
                      {si > 0 && <button type="button" className="hidden h-9 rounded-lg px-2 text-xs text-a-muted hover:bg-a-hover sm:block" onClick={() => setSections(sections.map((x, k) => (k === si ? { ...x, lessons: x.lessons.filter(y => y.id !== l.id) } : k === si - 1 ? { ...x, lessons: [...x.lessons, l] } : x)))}>{t('To section above')}</button>}
                      <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" aria-label={t('Edit')} onClick={() => setEditing({ section: s.id, lesson: l })}><Pencil size={13} /></button>
                      <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" aria-label={t('Delete')} onClick={() => confirm(t('Delete this lesson?')) && setSections(sections.map(x => (x.id === s.id ? { ...x, lessons: x.lessons.filter(y => y.id !== l.id) } : x)))}><Trash2 size={13} /></button>
                    </li>
                  ))}
                </ul>
                <button type="button" className={`${btnGhost} mt-3`} onClick={() => setEditing({ section: s.id, lesson: blankLesson() })}><Plus size={14} />{t('Add lesson')}</button>
              </div>
            ))}
            <button type="button" className={btnGhost} onClick={() => setSections([...sections, blankSection()])}><Plus size={14} />{t('Add section')}</button>
          </div>
        </Card>
        <div className="flex flex-wrap gap-2">
          <button className={btnGhost} disabled={busy} onClick={() => save()}><Save size={14} />{t('Save')}</button>
          {c.status !== 'published' && <button className={btnPrimary} disabled={busy} onClick={() => save('published')}><Check size={14} />{t('Publish')}</button>}
        </div>
      </div>
      {editing && <LessonModal initial={editing.lesson} onClose={() => setEditing(null)} onSave={l => { putLesson(editing.section, l); setEditing(null); }} />}
    </>
  );
};

/* ------------------------------------------------------------------ learners */

const AddLearner = ({ courseId, students, flash, onClose, onDone }: { courseId: string; students: StudentLite[]; flash: Flash; onClose: () => void; onDone: () => void }) => {
  const t = useT();
  const [mode, setMode] = useState<'existing' | 'new'>(students.length ? 'existing' : 'new');
  const [q, setQ] = useState('');
  const [sid, setSid] = useState('');
  const [p, setP] = useState({ name: '', email: '', phone: '', lang: 'en', notify: true });
  const [busy, setBusy] = useState(false);
  const hits = students.filter(s => !q || `${s.name} ${s.email} ${s.phone}`.toLowerCase().includes(q.toLowerCase())).slice(0, 50);
  const go = async () => {
    setBusy(true);
    try { await adminApi('portal_enrol_add', { courseId, learner: mode === 'existing' ? { studentId: sid, lang: p.lang, notify: p.notify } : p }); flash('ok', t('Learner added.')); onDone(); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={t('Add a learner')} onClose={onClose}>
      <div className="space-y-4">
        <Chips<'existing' | 'new'> value={mode} onChange={setMode} items={[{ id: 'existing', label: t('A student') }, { id: 'new', label: t('Someone new') }]} />
        {mode === 'existing' ? <>
          <Field label={t('Search students')}><input className={input} value={q} onChange={e => setQ(e.target.value)} /></Field>
          <Field label={t('Student')}><select className={input} value={sid} onChange={e => setSid(e.target.value)} size={Math.min(6, Math.max(2, hits.length))}>{hits.map(s => <option key={s.id} value={s.id}>{s.name}{s.email ? ` — ${s.email}` : ''}</option>)}</select></Field>
        </> : <>
          <Field label={t('Name')}><input className={input} value={p.name} onChange={e => setP({ ...p, name: e.target.value })} /></Field>
          <Field label={t('Email')}><input className={input} type="email" value={p.email} onChange={e => setP({ ...p, email: e.target.value })} /></Field>
          <Field label={t('Phone / WhatsApp')}><input className={input} inputMode="tel" value={p.phone} onChange={e => setP({ ...p, phone: e.target.value })} /></Field>
        </>}
        <Field label={t('Their language')}><select className={input} value={p.lang} onChange={e => setP({ ...p, lang: e.target.value })}><option value="en">English</option><option value="bn">বাংলা</option><option value="ar">العربية</option></select></Field>
        <Toggle checked={p.notify} onChange={notify => setP({ ...p, notify })}>{t('Email them the portal link')}</Toggle>
        <div className="flex gap-2"><button className={btnPrimary} disabled={busy || (mode === 'existing' ? !sid : p.name.trim().length < 2)} onClick={go}>{busy ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}{t('Add')}</button><button className={btnGhost} onClick={onClose}>{t('Cancel')}</button></div>
      </div>
    </Modal>
  );
};

const LinkModal = ({ url, phone, onClose, flash }: { url: string; phone: string; onClose: () => void; flash: Flash }) => {
  const t = useT();
  const wa = phone ? waLink(phone, `${t('Assalamu alaikum. Your student portal (classes, fees and courses):')} ${url}`) : '';
  return (
    <Modal title={t('Portal link')} onClose={onClose}>
      <p className="mb-2 text-sm text-a-muted">{t('New link (shown once — send it now):')}</p>
      <input className={`${input} !text-xs`} dir="ltr" readOnly value={url} onFocus={e => e.currentTarget.select()} aria-label={t('Portal link')} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={btnGhost} onClick={async () => { try { await navigator.clipboard.writeText(url); flash('ok', t('Link copied.')); } catch { flash('err', t('Copy failed. Select the link and copy it.')); } }}><Copy size={14} />{t('Copy')}</button>
        {wa && <a className={btnGhost} href={wa} target="_blank" rel="noreferrer">WhatsApp</a>}
        <button className={btnPrimary} onClick={onClose}>{t('Done')}</button>
      </div>
    </Modal>
  );
};

const CourseDetail = ({ id, onBack, onEdit, flash }: { id: string; onBack: () => void; onEdit: (c: Course) => void; flash: Flash }) => {
  const t = useT();
  const L = useLabels();
  const [d, setD] = useState<{ course: Course; enrolments: Learner[]; students: StudentLite[]; certsOn: boolean } | null>(null);
  const [tab, setTab] = useState<'learners' | 'progress'>('learners');
  const [busy, setBusy] = useState('');
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState<{ url: string; phone: string } | null>(null);
  const load = useCallback(() => adminApi<typeof d>('portal_course', undefined, `&id=${id}`).then(setD).catch(e => flash('err', e.message)), [id, flash]);
  useEffect(() => { load(); }, [load]);
  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => { setBusy(key); try { await fn(); flash('ok', ok); await load(); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); } };
  if (!d) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-fuchsia-500" /></div>;
  const c = d.course;
  const list = [...d.enrolments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const toVerify = list.filter(e => e.status === 'pending_payment' && e.payment?.txId).length;
  return (
    <>
      <PageHead title={tx3(c.title, t.lang)} sub={`${L.status(c.status)} · ${t('{n} lessons', { n: lessonsOf(c).length })} · ${c.free ? t('Free') : money(c.price, c.currency)}`} action={<>
        <button className={btnGhost} onClick={onBack}><ArrowLeft size={14} className="rtl:rotate-180" />{t('Back')}</button>
        <a className={btnGhost} href={`${coursePath(c.slug)}${c.status === 'published' ? '' : '?preview=1'}`} target="_blank" rel="noreferrer"><Eye size={14} />{t('View page')}</a>
        <button className={btnGhost} onClick={() => onEdit(c)}><Pencil size={14} />{t('Edit')}</button>
        <button className={btnPrimary} onClick={() => setAdding(true)}><UserPlus size={14} />{t('Add a learner')}</button>
      </>} />
      <Card>
        <div className="mb-4"><Chips<'learners' | 'progress'> value={tab} onChange={setTab} items={[{ id: 'learners', label: t('Learners'), n: list.length }, { id: 'progress', label: t('Progress') }]} /></div>
        {toVerify > 0 && tab === 'learners' && <p className="mb-3 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-200">{t('{n} payments to check.', { n: toVerify })}</p>}
        {!list.length ? <Empty>{t('No learners yet. Share the course page, or add a learner.')}</Empty> : tab === 'learners' ? (
          <ul className="divide-y divide-a-line">
            {list.map(e => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-a-ink">{e.name}</span><Pill tone={statusTone(e.status)}>{L.enrol(e.status)}</Pill>{e.completedAt && <Pill tone="fuchsia">{t('Completed')}</Pill>}</div>
                  <div className="mt-0.5 text-xs text-a-faint">{[e.email, e.phone, fmtDay(e.createdAt), e.source === 'manual' ? t('added by you') : ''].filter(Boolean).join(' · ')}</div>
                  {e.payment && <div className="mt-1 text-xs text-a-ink-2">{money(e.payment.amount, e.payment.currency)}{e.payment.txId ? ` · ${e.payment.method} · ${t('Tx')} ${e.payment.txId}${e.payment.sender ? ` (${e.payment.sender})` : ''}` : e.status === 'pending_payment' ? ` · ${t('not paid yet')}` : ''}{e.payment.receipt ? ` · ${t('Receipt')} ${e.payment.receipt}` : ''}</div>}
                </div>
                <ContactButtons phone={e.phone} email={e.email} />
                {e.status === 'pending_payment' && <button className={e.payment?.txId ? btnPrimary : btnGhost} disabled={!!busy} onClick={() => confirm(t('Mark {name}’s payment as received? They are enrolled, a receipt is made and they get their portal link.', { name: e.name })) && act(e.id, () => adminApi('portal_enrol_verify', { courseId: c.id, id: e.id }), t('Payment verified — learner enrolled.'))}>{busy === e.id ? <Loader2 size={14} className="animate-spin" /> : <Wallet size={14} />}{t('Payment received')}</button>}
                {e.status === 'active' && <button className="grid h-9 w-9 place-items-center rounded-lg text-sky-600 hover:bg-a-hover" title={t('New portal link')} aria-label={t('New portal link')} disabled={!!busy} onClick={async () => { try { const r = await adminApi<{ url: string }>('portal_enrol_link', { courseId: c.id, id: e.id }); setLink({ url: r.url, phone: e.phone }); } catch (x: any) { flash('err', x.message); } }}><KeyRound size={15} /></button>}
                {e.status === 'active' && d.certsOn && !e.certNumber && <button className="grid h-9 w-9 place-items-center rounded-lg text-amber-600 hover:bg-a-hover" title={t('Issue certificate')} aria-label={t('Issue certificate')} disabled={!!busy} onClick={() => confirm(t('Issue a certificate to {name}?', { name: e.name })) && act(`c${e.id}`, () => adminApi('portal_enrol_cert', { courseId: c.id, id: e.id }), t('Certificate issued.'))}><Award size={15} /></button>}
                {e.certNumber && <a className="text-xs font-semibold text-amber-600" href={`/certificates/${e.certNumber}`} target="_blank" rel="noreferrer">{e.certNumber}</a>}
                {e.status !== 'revoked'
                  ? <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" title={t('Revoke enrolment')} aria-label={t('Revoke enrolment')} disabled={!!busy} onClick={() => confirm(t('Revoke {name}’s enrolment? They lose access to the lessons; their progress is kept.', { name: e.name })) && act(e.id, () => adminApi('portal_enrol_status', { courseId: c.id, id: e.id, status: 'revoked' }), t('Enrolment revoked.'))}><X size={15} /></button>
                  : <button className={btnGhost} disabled={!!busy} onClick={() => act(e.id, () => adminApi('portal_enrol_status', { courseId: c.id, id: e.id, status: 'active' }), t('Enrolment restored.'))}><Check size={14} />{t('Restore')}</button>}
              </li>
            ))}
          </ul>
        ) : (
          <ul className="divide-y divide-a-line">
            {list.filter(e => e.status === 'active').map(e => (
              <li key={e.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_14rem_auto] sm:items-center">
                <div className="min-w-0"><div className="text-sm font-semibold text-a-ink">{e.name}</div><div className="text-xs text-a-faint">{e.lastAt ? t('Last active {when}', { when: fmtWhen(e.lastAt) }) : t('Not started yet')}{e.completedAt ? ` · ${t('Completed {date}', { date: fmtDay(e.completedAt) })}` : ''}</div></div>
                <div className="flex items-center gap-2"><div className="h-2.5 flex-1 overflow-hidden rounded-full bg-a-soft" role="progressbar" aria-valuenow={e.progress.pct} aria-valuemin={0} aria-valuemax={100} aria-label={t('Progress')}><div className="h-full rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600" style={{ width: `${e.progress.pct}%` }} /></div><span className="w-10 text-end text-xs font-bold text-a-ink-2">{e.progress.pct}%</span></div>
                <span className="text-xs text-a-muted">{t('{done} of {total} lessons', { done: e.progress.done, total: e.progress.total })}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {adding && <AddLearner courseId={c.id} students={d.students} flash={flash} onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
      {link && <LinkModal url={link.url} phone={link.phone} flash={flash} onClose={() => setLink(null)} />}
    </>
  );
};

/* ------------------------------------------------------------------ the page */

type View = { kind: 'list' } | { kind: 'detail'; id: string } | { kind: 'edit'; course: Partial<Course>; back: View };

export const CoursesPage = ({ flash, go }: Pick<PageCtx, 'flash' | 'go'>) => {
  const t = useT();
  const L = useLabels();
  const [view, setView] = useState<View>({ kind: 'list' });
  const [d, setD] = useState<{ courses: CourseSummary[]; counts: Counts } | null>(null);
  const [busy, setBusy] = useState('');
  const load = useCallback(() => adminApi<{ courses: CourseSummary[]; counts: Counts }>('portal_courses').then(setD).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { if (view.kind === 'list') load(); }, [view.kind, load]);
  const totals = useMemo(() => Object.values(d?.counts || {}).reduce((a, x) => ({ active: a.active + x.active, toVerify: a.toVerify + x.toVerify, completed: a.completed + x.completed }), { active: 0, toVerify: 0, completed: 0 }), [d]);
  const openEdit = async (id: string, back: View) => {
    setBusy(id);
    try { const r = await adminApi<{ course: Course }>('portal_course', undefined, `&id=${id}`); setView({ kind: 'edit', course: r.course, back }); } catch (e: any) { flash('err', e.message); } finally { setBusy(''); }
  };
  const del = async (c: CourseSummary) => {
    if (!confirm(t('Delete the course “{title}”?', { title: tx3(c.title, t.lang) }))) return;
    try { await adminApi('portal_course_delete', { id: c.id }); flash('ok', t('Deleted.')); load(); } catch (e: any) { flash('err', e.message); }
  };

  if (view.kind === 'edit') return <CourseEditor initial={view.course} flash={flash} onClose={() => setView(view.back)} onSaved={c => setView({ kind: 'detail', id: c.id })} />;
  if (view.kind === 'detail') return <CourseDetail id={view.id} flash={flash} onBack={() => setView({ kind: 'list' })} onEdit={c => setView({ kind: 'edit', course: c, back: view })} />;
  return (
    <>
      <PageHead title={t('Online courses')} sub={t('Self-paced courses with video lessons. Learners study in their student portal; free preview lessons play on the course page.')}
        action={<>
          <a className={btnGhost} href="/courses" target="_blank" rel="noreferrer"><ExternalLink size={14} />{t('Courses page')}</a>
          {go && <button className={btnGhost} onClick={() => go('settings', 'store')}>{t('Course settings')}</button>}
          <button className={btnPrimary} onClick={() => setView({ kind: 'edit', course: blankCourse(), back: { kind: 'list' } })}><Plus size={14} />{t('New course')}</button>
        </>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<MonitorPlay size={17} />} label={t('Published courses')} value={(d?.courses || []).filter(c => c.status === 'published').length} accent="purple" />
        <Stat icon={<Users size={17} />} label={t('Learners')} value={totals.active} accent="sky" />
        <Stat icon={<Wallet size={17} />} label={t('Payments to check')} value={totals.toVerify} accent="amber" alert={totals.toVerify > 0} />
        <Stat icon={<Award size={17} />} label={t('Completed')} value={totals.completed} accent="green" />
      </div>
      <Card>
        {!d ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-500" /></div>
          : !d.courses.length ? <Empty>{t('No courses yet. Make your first one with “New course”.')}</Empty> : (
            <ul className="divide-y divide-a-line">
              {d.courses.map(c => {
                const n = d.counts[c.id] || { active: 0, pending: 0, toVerify: 0, completed: 0 };
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5">
                    {c.cover ? <img src={c.cover} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" /> : <span className="grid h-12 w-20 shrink-0 place-items-center rounded-lg bg-a-soft text-a-faint"><BookOpen size={18} /></span>}
                    <button className="min-w-0 flex-1 text-start" onClick={() => setView({ kind: 'detail', id: c.id })}>
                      <div className="flex flex-wrap items-center gap-2"><span className="truncate text-sm font-semibold text-a-ink">{tx3(c.title, t.lang)}</span><Pill tone={statusTone(c.status)}>{L.status(c.status)}</Pill>{n.toVerify > 0 && <Pill tone="amber">{t('{n} to check', { n: n.toVerify })}</Pill>}</div>
                      <div className="mt-0.5 text-xs text-a-faint">{[t('{n} lessons', { n: c.lessons }), L.level(c.level), c.free ? t('Free') : money(c.price, c.currency), t('{n} learners', { n: n.active }), n.pending ? t('{n} awaiting payment', { n: n.pending }) : ''].filter(Boolean).join(' · ')}</div>
                    </button>
                    <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" title={t('Learners')} aria-label={t('Learners')} onClick={() => setView({ kind: 'detail', id: c.id })}><Users size={15} /></button>
                    <button className="grid h-9 w-9 place-items-center rounded-lg text-a-muted hover:bg-a-hover" title={t('Edit')} aria-label={t('Edit')} disabled={!!busy} onClick={() => openEdit(c.id, { kind: 'list' })}>{busy === c.id ? <Loader2 size={15} className="animate-spin" /> : <Pencil size={15} />}</button>
                    <a className="grid h-9 w-9 place-items-center rounded-lg text-sky-600 hover:bg-a-hover" title={t('View page')} aria-label={t('View page')} href={`${coursePath(c.slug)}${c.status === 'published' ? '' : '?preview=1'}`} target="_blank" rel="noreferrer"><Link2 size={15} /></a>
                    <button className="grid h-9 w-9 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10" title={t('Delete')} aria-label={t('Delete')} onClick={() => del(c)}><Trash2 size={15} /></button>
                  </li>
                );
              })}
            </ul>
          )}
      </Card>
    </>
  );
};
