import React, { useEffect, useState } from 'react';
import { CreditCard, Loader2 } from 'lucide-react';

/**
 * "Pay online" on a payment screen (the client's invoice page, a booking awaiting payment). It is shown NEXT TO the
 * manual payment methods and Bangla QR, never instead of them, and only when the server says online payment is on
 * for this link (Settings → Payments → Online payment, with a provider set up). The amount and provider come from the
 * server; the button opens the provider's secure page (SSLCommerz for taka, Stripe for other currencies).
 */
type Offer = { on: boolean; amount?: string; label?: string; methods?: string; manual?: string; test?: boolean; test_note?: string; busy?: string };

export const PayOnline = ({ purpose, k, lang = 'en', tone = 'light', className = '' }: { purpose: 'invoice' | 'booking' | 'program'; k: string; lang?: 'en' | 'bn' | 'ar'; tone?: 'light' | 'dark'; className?: string }) => {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    fetch(`/api/blog?action=pay_offer&purpose=${purpose}&lang=${lang}&k=${encodeURIComponent(k)}`)
      .then(r => (r.ok ? r.json() : null)).then(j => { if (live) setOffer(j); }).catch(() => undefined);
    return () => { live = false; };
  }, [purpose, k, lang]);
  if (!offer?.on) return null;
  const go = async () => {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/blog?action=pay_start', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'portfolio-pay' }, body: JSON.stringify({ purpose, k, lang }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) throw new Error(j.error || 'Not possible right now.');
      window.location.href = j.url;
    } catch (e: any) { setErr(e.message); setBusy(false); }
  };
  const dark = tone === 'dark';
  return (
    <div dir={lang === 'ar' ? 'rtl' : undefined} className={`rounded-2xl border p-4 ${dark ? 'border-fuchsia-500/30 bg-white/5 text-slate-200' : 'border-fuchsia-200 bg-white text-slate-700 shadow-xl shadow-purple-900/10'} ${className}`}>
      <button type="button" onClick={go} disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-fuchsia-600/30 hover:brightness-110 disabled:opacity-70 sm:w-auto">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <CreditCard size={16} />}{busy ? offer.busy : `${offer.label} · ${offer.amount}`}
      </button>
      <p className={`mt-2 text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{offer.methods}{offer.test ? ` · ${offer.test_note}` : ''}</p>
      <p className={`mt-1 text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{offer.manual}</p>
      {err && <p className="mt-2 text-sm font-semibold text-rose-500">{err}</p>}
    </div>
  );
};
