import React, { useEffect, useState } from 'react';
import { Building2, CalendarClock, CreditCard, FileText, Globe, Loader2, Palette, Plug, ShieldCheck, BellRing } from 'lucide-react';
import type { BillingConfig } from '../../shared/billing';
import { BrandingPage } from './brandingAdmin';
import { SeoPage } from './seoAdmin';
import { AvailabilityPage, BackupPage, IntegrationsPage, PaymentMethodsCard, ProfileSettingsPage, SecurityPage, TypesPage, type SiteDocT } from './pages';
import { BillingSettings, type BillingSection } from './billing/Settings';
import { billingApi } from './billing/shared';
import { useT } from './i18n';
import { SkySettingsCard } from './sky';

/**
 * Settings: one place, in tabs, for everything you set once (the way the owner's other project groups them).
 * Each tab shows the screens that used to be separate menu items, so nothing was rewritten or lost; contact details,
 * the logo and the payment methods each have one home here and the website, invoices and bookings read from it.
 */
export type SettingsTab = 'profile' | 'branding' | 'documents' | 'payments' | 'bookings' | 'reminders' | 'website' | 'integrations' | 'security';

export const SETTINGS_TABS: { id: SettingsTab; label: string; icon: React.ReactNode; site: boolean }[] = [
  { id: 'profile', label: 'Profile & business', icon: <Building2 size={15} />, site: true },
  { id: 'branding', label: 'Branding', icon: <Palette size={15} />, site: true },
  { id: 'documents', label: 'Invoices & documents', icon: <FileText size={15} />, site: false },
  { id: 'payments', label: 'Payments', icon: <CreditCard size={15} />, site: true },
  { id: 'bookings', label: 'Bookings', icon: <CalendarClock size={15} />, site: true },
  { id: 'reminders', label: 'Reminders', icon: <BellRing size={15} />, site: false },
  { id: 'website', label: 'Website & SEO', icon: <Globe size={15} />, site: true },
  { id: 'integrations', label: 'Integrations', icon: <Plug size={15} />, site: false },
  { id: 'security', label: 'Security & backup', icon: <ShieldCheck size={15} />, site: true },
];
export const isSettingsTab = (v: unknown): v is SettingsTab => SETTINGS_TABS.some(x => x.id === v);

/** Old menu entries → the Settings tab that now holds them (bookmarks, saved last page, links inside pages). */
export const OLD_PAGE_TAB: Record<string, SettingsTab> = {
  branding: 'branding', seo: 'website', availability: 'bookings', types: 'bookings', 'billing-settings': 'documents',
  integrations: 'integrations', security: 'security', backup: 'security',
};

type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: (k: 'ok' | 'err', t: string) => void };

/** A part of the billing settings, loaded on its own (it saves with its own button). */
const BillingPart = ({ section, doc, flash }: { section: BillingSection; doc: SiteDocT; flash: P['flash'] }) => {
  const [cfg, setCfg] = useState<BillingConfig | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { billingApi<{ config: BillingConfig }>('config').then(r => setCfg(r.config)).catch(e => setErr(e.message)); }, []);
  if (err) return <p className="text-sm text-red-400">{err}</p>;
  if (!cfg) return <div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const s = doc.settings;
  return <BillingSettings section={section} cfg={cfg} onSaved={setCfg} flash={flash} site={{ email: s.email || '', phone: s.phone || '', address: s.address || '', website: s.website || '' }} />;
};

export const SettingsPage = ({ tab, onTab, onLogout, ...p }: P & { tab: SettingsTab; onTab: (t: SettingsTab) => void; onLogout: () => void }) => {
  const t = useT();
  const body = () => {
    switch (tab) {
      case 'profile': return <div className="space-y-6"><ProfileSettingsPage {...p} /><SkySettingsCard doc={p.doc} update={p.update} /></div>;
      case 'branding': return <BrandingPage {...p} />;
      case 'documents': return <BillingPart section="documents" doc={p.doc} flash={p.flash} />;
      case 'payments': return <div className="space-y-6"><PaymentMethodsCard doc={p.doc} update={p.update} /><BillingPart section="payments" doc={p.doc} flash={p.flash} /></div>;
      case 'bookings': return <div className="space-y-10"><AvailabilityPage {...p} /><TypesPage {...p} /></div>;
      case 'reminders': return <BillingPart section="reminders" doc={p.doc} flash={p.flash} />;
      case 'website': return <SeoPage {...p} />;
      case 'integrations': return <IntegrationsPage flash={p.flash} />;
      case 'security': return <div className="space-y-10"><SecurityPage flash={p.flash} onLogout={onLogout} /><BackupPage {...p} /></div>;
    }
  };
  return (
    <div>
      <div className="-mx-1 mb-6 overflow-x-auto pb-1">
        <div role="tablist" aria-label={t('Settings')} className="flex w-max gap-1.5 px-1 lg:w-auto lg:flex-wrap">
          {SETTINGS_TABS.map(x => (
            <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => onTab(x.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${tab === x.id ? 'border-fuchsia-500 bg-fuchsia-500/15 text-a-ink' : 'border-a-line bg-a-surface text-a-muted hover:bg-a-hover hover:text-a-ink'}`}>
              {x.icon}{t(x.label)}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" key={tab}>{body()}</div>
    </div>
  );
};
