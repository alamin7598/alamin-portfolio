/**
 * Marketing → Assistant chats (PageId 'chats'): what visitors asked the website assistant. Read a conversation,
 * delete it, or make a lead from it (Services → Leads) when the visitor left their details.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Bot, Loader2, Magnet, MessageCircle, MessagesSquare, Search, Settings2, Trash2, User } from 'lucide-react';
import { adminApi } from '../api';
import { Card, Empty, Field, PageHead, Pill, Stat, btnGhost, btnPrimary, input } from '../ui';
import { useT, dateLocale } from '../i18n';
import { Modal } from '../tutoring/shared';
import type { AssistantSettings, Chat, ChatSummary } from '../../../shared/outreach';
import { LANG_LABEL, type Flash } from './shared';

type Overview = { settings: AssistantSettings; chats: ChatSummary[]; keySet: boolean; messagesToday: number };
type Props = { flash: Flash; go?: (id: string, tab?: any) => void };
const when = (iso?: string) => (iso ? new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : '—');

/** Details the visitor typed in the chat (an email, a phone number) to start the lead form with. */
const guess = (chat: Omit<Chat, 'ipHash'>) => {
  const text = chat.messages.filter(m => m.role === 'user').map(m => m.text).join('\n');
  const email = text.match(/[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}/i)?.[0] || '';
  const phone = text.match(/\+?\d[\d\s-]{7,16}\d/)?.[0]?.replace(/[\s-]/g, '') || '';
  return { email, phone };
};

const LeadForm = ({ chat, onClose, onDone, flash }: { chat: Omit<Chat, 'ipHash'>; onClose: () => void; onDone: () => void; flash: Flash }) => {
  const t = useT();
  const g = guess(chat);
  const [f, setF] = useState({ name: '', email: g.email, whatsapp: g.phone, note: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await adminApi('chat_lead', { id: chat.id, ...f }); flash('ok', t('Lead made. It is in Services → Leads with the conversation.')); onDone(); } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={t('Make a lead')} onClose={onClose}>
      <p className="mb-4 text-sm text-a-muted">{t('The conversation is saved with the lead as its note.')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')} className="sm:col-span-2"><input className={input} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('Email')}><input type="email" dir="ltr" className={input} value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t('WhatsApp')}><input inputMode="tel" dir="ltr" className={input} value={f.whatsapp} onChange={e => setF({ ...f, whatsapp: e.target.value })} /></Field>
        <Field label={t('Note (optional)')} className="sm:col-span-2"><input className={input} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Magnet size={14} />}{t('Make lead')}</button>
        <button className={btnGhost} onClick={onClose}>{t('Cancel')}</button>
      </div>
    </Modal>
  );
};

const ChatView = ({ id, onClose, onChanged, flash, go }: { id: string; onClose: () => void; onChanged: () => void; flash: Flash; go?: Props['go'] }) => {
  const t = useT();
  const [chat, setChat] = useState<Omit<Chat, 'ipHash'> | null>(null);
  const [leading, setLeading] = useState(false);
  const load = useCallback(() => adminApi<{ chat: Omit<Chat, 'ipHash'> }>('chat_get', undefined, `&id=${encodeURIComponent(id)}`).then(r => setChat(r.chat)).catch(e => flash('err', e.message)), [id, flash]);
  useEffect(() => { void load(); }, [load]);
  const del = async () => {
    if (!confirm(t('Delete this conversation?'))) return;
    try { await adminApi('chat_delete', { id }); flash('ok', t('Deleted.')); onChanged(); onClose(); } catch (e: any) { flash('err', e.message); }
  };
  return (
    <Modal title={t('Conversation')} onClose={onClose} wide>
      {!chat ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-fuchsia-500" /></div> : (
        <>
          <p className="mb-3 text-xs text-a-faint">{when(chat.startedAt)} · {LANG_LABEL[chat.lang]}{chat.page ? ` · ${chat.page}` : ''}</p>
          <ol className="max-h-[55vh] space-y-3 overflow-y-auto rounded-xl bg-a-soft p-3" dir="auto">
            {chat.messages.map((m, k) => (
              <li key={k} className={`flex gap-2 ${m.role === 'user' ? '' : 'flex-row-reverse text-end'}`}>
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${m.role === 'user' ? 'bg-sky-500/15 text-sky-600' : 'bg-fuchsia-500/15 text-fuchsia-600'}`} aria-label={m.role === 'user' ? t('Visitor') : t('Assistant')}>
                  {m.role === 'user' ? <User size={14} /> : <Bot size={14} />}
                </span>
                <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-start text-sm ${m.role === 'user' ? 'bg-a-surface text-a-ink' : 'bg-fuchsia-500/10 text-a-ink-2'}`} dir="auto">{m.text}</div>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap gap-2">
            {chat.leadId
              ? <button className={btnGhost} onClick={() => go?.('leads')}><Magnet size={14} />{t('Open the lead')}</button>
              : <button className={btnPrimary} onClick={() => setLeading(true)}><Magnet size={14} />{t('Make a lead')}</button>}
            <button className={btnGhost} onClick={del}><Trash2 size={14} />{t('Delete')}</button>
          </div>
          {leading && <LeadForm chat={chat} flash={flash} onClose={() => setLeading(false)} onDone={() => { setLeading(false); load(); onChanged(); }} />}
        </>
      )}
    </Modal>
  );
};

export const ChatsPage = ({ flash, go }: Props) => {
  const t = useT();
  const [data, setData] = useState<Overview | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => adminApi<Overview>('chat_overview').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { void load(); }, [load]);
  const rows = useMemo(() => (data?.chats || []).filter(c => !q || c.first.toLowerCase().includes(q.toLowerCase())), [data, q]);
  const week = Date.now() - 7 * 86_400_000;
  return (
    <>
      <PageHead title={t('Assistant chats')} sub={t('What visitors asked the website assistant. It answers only from your public pages and the facts you give it in Settings.')}
        action={go && <button className={btnGhost} onClick={() => go('settings', 'assistant')}><Settings2 size={14} />{t('Assistant settings')}</button>} />
      {data && (!data.keySet || !data.settings.on) && (
        <div className="mb-6 flex flex-wrap items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p className="min-w-0 flex-1">{!data.keySet
            ? t('The chat is hidden on the website: the Claude key is not set. Add ANTHROPIC_API_KEY to the server’s environment variables (Settings → Integrations → AI keys shows whether it is set).')
            : t('The chat is switched off in the assistant settings, so it is hidden on the website.')}</p>
        </div>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<MessagesSquare size={17} />} label={t('Conversations')} value={data?.chats.length ?? '—'} accent="purple" />
        <Stat icon={<MessageCircle size={17} />} label={t('This week')} value={data ? data.chats.filter(c => Date.parse(c.updatedAt) > week).length : '—'} accent="sky" />
        <Stat icon={<Bot size={17} />} label={t('Messages today')} value={data ? `${data.messagesToday} / ${data.settings.dailyLimit}` : '—'} accent="fuchsia" />
        <Stat icon={<Magnet size={17} />} label={t('Leads made')} value={data ? data.chats.filter(c => c.leadId).length : '—'} accent="green" onClick={go ? () => go('leads') : undefined} />
      </div>
      <Card>
        <label className="relative mb-4 block sm:w-72"><Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} !ps-9`} placeholder={t('Search conversations')} value={q} onChange={e => setQ(e.target.value)} /></label>
        {!data ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-500" /></div>
          : !rows.length ? <Empty>{data.chats.length ? t('Nobody here.') : t('No conversations yet.')}</Empty> : (
            <ul className="divide-y divide-a-line">
              {rows.map(c => (
                <li key={c.id}>
                  <button className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 py-3 text-start" onClick={() => setOpen(c.id)}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-a-ink" dir="auto">{c.first || '—'}</span>
                      <span className="text-xs text-a-faint">{when(c.updatedAt)} · {t('{n} messages', { n: c.count })} · {LANG_LABEL[c.lang]}</span>
                    </span>
                    {c.leadId && <Pill tone="green">{t('Lead')}</Pill>}
                  </button>
                </li>
              ))}
            </ul>
          )}
      </Card>
      {open && <ChatView id={open} flash={flash} go={go} onClose={() => setOpen(null)} onChanged={load} />}
    </>
  );
};
