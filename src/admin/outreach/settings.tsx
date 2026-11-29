/**
 * Settings sections of this area (saved in outreach/settings.json with their own Save button):
 *   Marketing → Newsletter: sender name, footer and address, welcome text, daily limit, batch size, auto-send.
 *   Assistant & WhatsApp → Website assistant: on/off, greeting, facts for the assistant, limits, model, a test box.
 */
import React, { useEffect, useState } from 'react';
import { Bot, CheckCircle2, Loader2, Save, Send, XCircle } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Field, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { useT } from '../i18n';
import type { SectionProps } from '../settings/registry';
import { DEFAULT_MODEL, OUT_LANGS, type AssistantSettings, type NewsletterSettings, type OutLang } from '../../../shared/outreach';
import { LANG_LABEL, TriField } from './shared';

const useOwnSettings = <S,>(load: string, save: string, flash: SectionProps['flash']) => {
  const [s, setS] = useState<S | null>(null);
  const [extra, setExtra] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { adminApi<{ settings: S } & Record<string, unknown>>(load).then(r => { setS(r.settings); setExtra(r); }).catch(e => flash('err', e.message)); }, [load, flash]);
  const set = (patch: Partial<S>) => { setS(x => (x ? { ...x, ...patch } : x)); setDirty(true); };
  const commit = async (ok: string) => {
    if (!s) return;
    setBusy(true);
    try { const r = await adminApi<{ settings: S }>(save, { settings: s }); setS(r.settings); setDirty(false); flash('ok', ok); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return { s, set, commit, busy, dirty, extra };
};
const num = (v: string) => Math.max(0, Math.round(Number(v) || 0));

export const NewsletterSettingsSection = ({ flash }: SectionProps) => {
  const t = useT();
  const { s, set, commit, busy, dirty, extra } = useOwnSettings<NewsletterSettings>('nl_settings', 'nl_settings_save', flash);
  if (!s) return <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card>;
  return (
    <Card title={t('Newsletter')} hint={t('How newsletter emails look and how many go out a day. The sending address is the one in Settings → Integrations → Email.')}>
      {!extra.mailReady && <p className="mb-4 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700 ring-1 ring-inset ring-amber-500/25 dark:text-amber-300">{t('Email is not set up yet: the signup form stays hidden on the website until it is.')}</p>}
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Sender name')} hint={t('Shown as who the email is from. Empty: the name in your From address.')}><input className={input} maxLength={60} value={s.senderName} onChange={e => set({ senderName: e.target.value })} /></Field>
          <Field label={t('Emails a day at most')} hint={t('Your email plan’s limit (Resend free: 100). 0 = no limit.')}><input type="number" min={0} className={input} value={s.dailyLimit} onChange={e => set({ dailyLimit: num(e.target.value) })} /></Field>
          <Field label={t('Emails per batch')} hint={t('1–50. Smaller batches suit slow hosting.')}><input type="number" min={1} max={50} className={input} value={s.batchSize} onChange={e => set({ batchSize: Math.min(50, Math.max(1, num(e.target.value))) })} /></Field>
        </div>
        <TriField label={t('Footer of every email (who you are and your postal address)')} value={s.footer} onChange={footer => set({ footer })} rows={3} />
        <TriField label={t('Welcome text (confirmation page and welcome email)')} value={s.welcome} onChange={welcome => set({ welcome })} rows={3} />
        <div>
          <Toggle checked={s.autoSend} onChange={autoSend => set({ autoSend })}>{t('Send new blog posts automatically')}</Toggle>
          <p className="mt-1.5 text-[0.8rem] text-a-faint">{t('Each article published after you turn this on is emailed to all confirmed subscribers once. It goes out when you open the Newsletter page, or on a schedule with the cron job (/api/blog?action=newsletter_cron, header Authorization: Bearer CRON_SECRET).')}</p>
        </div>
      </div>
      <div className="mt-5"><button className={btnPrimary} disabled={busy || !dirty} onClick={() => commit(t('Saved.'))}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button></div>
    </Card>
  );
};

export const AssistantSettingsSection = ({ flash }: SectionProps) => {
  const t = useT();
  const { s, set, commit, busy, dirty, extra } = useOwnSettings<AssistantSettings>('chat_settings', 'chat_settings_save', flash);
  const [q, setQ] = useState('');
  const [lang, setLang] = useState<OutLang>('en');
  const [reply, setReply] = useState('');
  const [trying, setTrying] = useState(false);
  if (!s) return <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card>;
  const keySet = !!extra.keySet;
  const ask = async () => {
    if (!q.trim()) return;
    setTrying(true); setReply('');
    try { const r = await adminApi<{ reply: string }>('chat_try', { message: q, lang }); setReply(r.reply); } catch (e: any) { flash('err', e.message); } finally { setTrying(false); }
  };
  return (
    <Card title={t('Website assistant')} hint={t('A chat on your website that answers visitors from your public pages (services, FAQ, courses, programs, contact) and the facts below. It never sees bookings, students, clients or leads.')}>
      <p className={`mb-4 flex items-center gap-2 text-sm ${keySet ? 'text-emerald-600' : 'text-amber-700 dark:text-amber-300'}`}>
        {keySet ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
        {keySet ? t('Claude key is set on the server.') : t('Claude key is not set: add ANTHROPIC_API_KEY to the server’s environment variables. Until then the chat is hidden.')}
      </p>
      <div className="space-y-4">
        <Toggle checked={s.on} onChange={on => set({ on })}>{s.on ? t('Show the chat on the website') : t('Chat hidden on the website')}</Toggle>
        <TriField label={t('Greeting')} value={s.greeting} onChange={greeting => set({ greeting })} rows={2} />
        <TriField label={t('Facts and instructions for the assistant (opening hours, policies, what to recommend…)')} value={s.facts} onChange={facts => set({ facts })} rows={5} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Messages a day (whole site)')} hint={t('Keeps the AI cost in check.')}><input type="number" min={1} className={input} value={s.dailyLimit} onChange={e => set({ dailyLimit: Math.max(1, num(e.target.value)) })} /></Field>
          <Field label={t('Messages a day per visitor')}><input type="number" min={1} className={input} value={s.perVisitor} onChange={e => set({ perVisitor: Math.max(1, num(e.target.value)) })} /></Field>
          <Field label={t('Model')} hint={t('Default: {model}', { model: DEFAULT_MODEL })}><input className={input} dir="ltr" value={s.model} onChange={e => set({ model: e.target.value.trim() })} placeholder={DEFAULT_MODEL} /></Field>
        </div>
      </div>
      <div className="mt-5"><button className={btnPrimary} disabled={busy || !dirty} onClick={() => commit(t('Saved.'))}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button></div>
      {keySet && (
        <div className="mt-6 border-t border-a-line pt-5">
          <h4 className="mb-2 flex items-center gap-2 text-sm font-bold text-a-ink"><Bot size={16} className="text-fuchsia-500" />{t('Try the assistant')}</h4>
          <p className="mb-3 text-[0.8rem] text-a-faint">{t('Uses the saved settings (save first). Counts towards the daily limit; not stored.')}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select aria-label={t('Language')} className={`${input} sm:!w-36`} value={lang} onChange={e => setLang(e.target.value as OutLang)}>{OUT_LANGS.map(l => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}</select>
            <input className={`${input} min-w-0 flex-1`} maxLength={600} value={q} placeholder={t('e.g. Do you have classes for children?')} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void ask(); }} />
            <button className={btnGhost} disabled={trying || !q.trim()} onClick={ask}>{trying ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}{t('Ask')}</button>
          </div>
          {reply && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-a-soft p-3 text-sm text-a-ink-2" dir="auto">{reply}</p>}
        </div>
      )}
    </Card>
  );
};
