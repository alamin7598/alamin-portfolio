import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { adminApi } from '../api';
import { billingApi, type Client } from '../billing/shared';
import { useDialog } from '../ui';
import { useT } from '../i18n';

export type Flash = (k: 'ok' | 'err', t: string) => void;
/** Opens a dashboard page from anywhere (a quotation, the Renewals list). The shell listens for this event. */
export const ADMIN_GO_EVENT = 'admin:go';
export const adminGo = (page: string, detail: Record<string, string> = {}) => window.dispatchEvent(new CustomEvent(ADMIN_GO_EVENT, { detail: { page, ...detail } }));

/** What a Services page should open first (set before going there, read once). */
const INTENT = 'services-intent';
export const setServicesIntent = (v: string) => { try { sessionStorage.setItem(INTENT, v); } catch { /* ignore */ } };
export const takeServicesIntent = (prefix: string) => {
  try { const v = sessionStorage.getItem(INTENT); if (v?.startsWith(prefix)) { sessionStorage.removeItem(INTENT); return v.slice(prefix.length); } } catch { /* ignore */ }
  return '';
};

/** The billing clients (for the client pickers). */
export const useClients = (flash?: Flash) => {
  const [clients, setClients] = useState<Client[] | null>(null);
  useEffect(() => { billingApi<{ clients: Client[] }>('clients').then(r => setClients(r.clients)).catch(e => { setClients([]); flash?.('err', e.message); }); }, [flash]);
  return [clients, setClients] as const;
};

/**
 * Team members for the "Assigned to" field, when the Team module is there (another part of the dashboard).
 * Without it (or when it answers with an error) the field is a plain name box.
 */
export type Member = { id: string; name: string };
export const useTeamMembers = () => {
  const [members, setMembers] = useState<Member[]>([]);
  useEffect(() => {
    let on = true;
    adminApi<{ members?: { id: string; name?: string; active?: boolean }[] }>('team_list')
      .then(r => { if (on) setMembers((r.members || []).filter(m => m && m.id && m.active !== false).map(m => ({ id: String(m.id), name: String(m.name || m.id) }))); })
      .catch(() => { /* no Team module: the name is typed */ });
    return () => { on = false; };
  }, []);
  return members;
};

export const svcApi = <T = any,>(action: string, body?: unknown, query = '') => adminApi<T>(action, body, query);

/** A side panel (phones: full screen) for an editor. */
export const Drawer = ({ title, onClose, children, footer, wide }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) => {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useDialog(true, onClose, ref);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} className={`flex h-full w-full flex-col bg-a-page shadow-2xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-xl'}`}>
        <header className="flex items-center justify-between gap-3 border-b border-a-line px-5 py-4">
          <h3 className="min-w-0 truncate font-display text-lg font-bold text-a-ink">{title}</h3>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="rounded-lg p-2 text-a-muted hover:bg-a-hover"><X size={18} /></button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-a-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
};

/** Filter chip like the billing lists. */
export const chipCls = (on: boolean) => `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${on ? 'border-transparent bg-[#1b0b3a] text-white' : 'border-a-line text-a-ink-2 hover:bg-a-hover'}`;
export const countCls = (on: boolean) => `rounded-full px-1.5 text-xs ${on ? 'bg-white/15' : 'bg-a-hover'}`;
