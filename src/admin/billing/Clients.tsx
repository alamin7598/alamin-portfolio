import React, { useState } from 'react';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useT } from '../i18n';
import { Card, Empty, Field, btnGhost, btnPrimary, input } from '../ui';
import { PRINT_OPTIONS, billingApi, type Client, type Flash, type Summary } from './shared';

const COUNTRIES = ['Bangladesh', 'Qatar', 'Saudi Arabia', 'United Arab Emirates', 'Kuwait', 'Oman', 'Bahrain', 'Malaysia', 'United Kingdom', 'United States', 'Canada'];

export const ClientForm = ({ initial, flash, onSaved, onCancel }: { initial?: Partial<Client>; flash: Flash; onSaved: (c: Client, all: Client[]) => void; onCancel: () => void }) => {
  const t = useT();
  const [c, setC] = useState<Partial<Client>>(initial || { country: 'Bangladesh', currency: 'BDT' });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Client>) => setC(x => ({ ...x, ...p }));
  const save = async () => {
    setBusy(true);
    try {
      const { client } = await billingApi<{ client: Client }>('client_save', { client: c });
      const { clients } = await billingApi<{ clients: Client[] }>('clients');
      flash('ok', t('Client saved.'));
      onSaved(client, clients);
    } catch (e: any) { flash('err', e.message); }
    setBusy(false);
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('Name *')}><input className={input} value={c.name || ''} onChange={e => set({ name: e.target.value })} /></Field>
        <Field label={t('Company / institution')}><input className={input} value={c.company || ''} onChange={e => set({ company: e.target.value })} /></Field>
        <Field label={t('Phone / WhatsApp')}><input className={input} value={c.phone || ''} onChange={e => set({ phone: e.target.value })} /></Field>
        <Field label={t('Email')}><input className={input} value={c.email || ''} onChange={e => set({ email: e.target.value })} /></Field>
        <Field label={t('Address')}><input className={input} value={c.address || ''} onChange={e => set({ address: e.target.value })} /></Field>
        <Field label={t('Country')}><input className={input} list="bill-countries" value={c.country || ''} onChange={e => {
          const country = e.target.value;
          set({ country, ...(country === 'Qatar' ? { currency: 'QAR' } : country === 'Bangladesh' ? { currency: 'BDT' } : {}) });
        }} /><datalist id="bill-countries">{COUNTRIES.map(x => <option key={x} value={x} />)}</datalist></Field>
        <Field label={t('Usual currency')}><input className={input} value={c.currency || ''} onChange={e => set({ currency: e.target.value.toUpperCase().slice(0, 3) })} placeholder="BDT / QAR / USD" /></Field>
        <Field label={t('Document language')} hint={t('Default = the language set in Settings → Invoices & documents.')}>
          <select className={input} value={c.print || ''} onChange={e => set({ print: (e.target.value || undefined) as Client['print'] })}>
            <option value="">{t('Default (from Settings → Invoices & documents)')}</option>
            {PRINT_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </Field>
        <Field label={t('Private note')}><input className={input} value={c.notes || ''} onChange={e => set({ notes: e.target.value })} /></Field>
      </div>
      <div className="flex gap-2"><button className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}{t('Save client')}</button><button className={btnGhost} onClick={onCancel}>{t('Cancel')}</button></div>
    </div>
  );
};

export const ClientsTab = ({ clients, docs, flash, onClients, startNew }: { clients: Client[]; docs: Summary[]; flash: Flash; onClients: (c: Client[]) => void; startNew?: boolean }) => {
  const t = useT();
  const [edit, setEdit] = useState<Partial<Client> | null>(startNew ? { country: 'Bangladesh', currency: 'BDT' } : null);
  const del = async (c: Client) => {
    if (!confirm(t('Delete {name}?', { name: c.name }))) return;
    try { await billingApi('client_delete', { id: c.id }); onClients(clients.filter(x => x.id !== c.id)); flash('ok', t('Deleted.')); } catch (e: any) { flash('err', e.message); }
  };
  return (
    <div className="space-y-5">
      {edit ? <Card title={edit.id ? t('Edit {name}', { name: edit.name || '' }) : t('New client')}><ClientForm initial={edit} flash={flash} onCancel={() => setEdit(null)} onSaved={(_, all) => { onClients(all); setEdit(null); }} /></Card>
        : <button className={btnPrimary} onClick={() => setEdit({ country: 'Bangladesh', currency: 'BDT' })}><Plus size={14} />{t('New client')}</button>}
      <Card>
        {!clients.length ? <Empty>{t('No clients yet.')}</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-a-faint"><tr><th className="py-2 pr-3">{t('Client')}</th><th className="py-2 pr-3">{t('Contact')}</th><th className="py-2 pr-3">{t('Country · currency')}</th><th className="py-2 pr-3">{t('Documents')}</th><th /></tr></thead>
              <tbody className="divide-y divide-a-line">
                {clients.map(c => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3"><b className="text-a-ink">{c.company || c.name}</b>{c.company && <div className="text-xs text-a-muted">{c.name}</div>}</td>
                    <td className="py-2.5 pr-3 text-a-ink-2">{c.phone}<div className="text-xs text-a-muted">{c.email}</div></td>
                    <td className="py-2.5 pr-3 text-a-ink-2">{c.country || '—'} · {c.currency || 'BDT'}</td>
                    <td className="py-2.5 pr-3 text-a-ink-2">{docs.filter(d => d.clientId === c.id).length}</td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <button className="rounded p-1.5 text-a-muted hover:bg-a-hover" onClick={() => setEdit(c)} aria-label={t('Edit')}><Pencil size={15} /></button>
                      <button className="rounded p-1.5 text-a-muted hover:bg-a-hover hover:text-red-300" onClick={() => del(c)} aria-label={t('Delete')}><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
