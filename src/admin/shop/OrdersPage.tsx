import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2, ClipboardCopy, Download, ExternalLink, FileDown, Link2, Loader2, Mail, Package, Printer, RefreshCw, Save, Search, ShoppingBag, Truck, Wallet, XCircle,
} from 'lucide-react';
import { adminApi } from '../api';
import { useT } from '../i18n';
import { Card, Empty, Field, PageHead, Pill, Toggle, btnGhost, btnPrimary, input } from '../ui';
import { ContactButtons, Modal, downloadText } from '../tutoring/shared';
import { ORDER_STATUSES, type Order, type OrderStatus, type OrderSummary, type ShopProduct } from '../../../shared/shop';
import { ProductPanel } from './ProductPanel';
import { escHtml, fmtWhen, money, payModeLabel, statusLabel, statusTone, tx3, type Flash } from './shared';

type Filter = 'all' | 'to_check' | OrderStatus;
type Grant = Order['downloads'][number] & { url: string };
type Detail = { order: Omit<Order, 'downloads'> & { downloads: Grant[] }; statusUrl: string; next: OrderStatus[]; parts: { downloads: boolean; delivery: boolean } };

/** Dashboard → Store → Orders: the orders from the shop, and the shop details of the catalog's products. */
export const OrdersPage = ({ flash }: { flash: Flash }) => {
  const t = useT();
  const [tab, setTab] = useState<'orders' | 'products'>(() => { try { return localStorage.getItem('admin-shop-tab') === 'products' ? 'products' : 'orders'; } catch { return 'orders'; } });
  const pick = (x: 'orders' | 'products') => { setTab(x); try { localStorage.setItem('admin-shop-tab', x); } catch { /* private window */ } };
  return (
    <>
      <PageHead title={t('Orders')} sub={t('Orders from your shop: payments to check, what to send, and download links. Products and their shop details are under Products.')}
        action={<a className={btnGhost} href="/shop" target="_blank" rel="noreferrer"><ExternalLink size={14} />{t('Open the shop')}</a>} />
      <div className="mb-4 flex gap-1.5" role="tablist" aria-label={t('Orders')}>
        {(['orders', 'products'] as const).map(x => (
          <button key={x} type="button" role="tab" aria-selected={tab === x} onClick={() => pick(x)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-semibold ${tab === x ? 'border-transparent bg-[#1b0b3a] text-white' : 'border-a-line text-a-ink-2 hover:bg-a-hover'}`}>
            {x === 'orders' ? <ShoppingBag size={14} /> : <Package size={14} />}{x === 'orders' ? t('Orders') : t('Products')}
          </button>
        ))}
      </div>
      {tab === 'orders' ? <OrderList flash={flash} /> : <ProductList flash={flash} />}
    </>
  );
};

/* ------------------------------------------------------------------ orders */

const OrderList = ({ flash }: { flash: Flash }) => {
  const t = useT();
  const [list, setList] = useState<OrderSummary[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => adminApi<{ orders: OrderSummary[]; counts: Record<string, number> }>('shop_orders').then(r => { setList(r.orders); setCounts(r.counts); }).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { void load(); }, [load]);
  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => (list || []).filter(o => (filter === 'all' || (filter === 'to_check' ? o.toCheck : o.status === filter))
    && (!needle || `${o.number} ${o.name} ${o.phone} ${o.email}`.toLowerCase().includes(needle))), [list, filter, needle]);
  const csv = async () => {
    try { const r = await adminApi<{ name: string; csv: string }>('shop_orders_csv', undefined, `&status=${filter}&q=${encodeURIComponent(q)}`); downloadText(r.name, r.csv); }
    catch (e: any) { flash('err', e.message); }
  };
  if (!list) return <div className="flex justify-center py-16"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const chips: Filter[] = ['all', 'to_check', ...ORDER_STATUSES];
  const chipLabel = (f: Filter) => (f === 'all' ? t('All') : f === 'to_check' ? t('Payments to check') : statusLabel(f, t));
  return (
    <div className="space-y-4">
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t('Status')}>
        {chips.map(f => (
          <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-semibold ${filter === f ? 'border-fuchsia-500 bg-fuchsia-500/15 text-a-ink' : 'border-a-line text-a-muted hover:bg-a-hover'} ${f === 'to_check' && counts.to_check ? 'text-amber-700' : ''}`}>
            {chipLabel(f)}<span className="rounded-full bg-a-hover px-1.5 text-xs">{counts[f] ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1"><Search size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-a-faint" /><input className={`${input} ps-9`} placeholder={t('Search by number, name, phone or email')} aria-label={t('Search orders')} value={q} onChange={e => setQ(e.target.value)} /></div>
        <button type="button" className={btnGhost} onClick={() => void load()}><RefreshCw size={14} />{t('Refresh')}</button>
        <button type="button" className={btnGhost} onClick={csv}><Download size={14} />{t('Export CSV')}</button>
      </div>
      {!shown.length ? <Empty>{list.length ? t('Nothing matches.') : t('No orders yet. Publish products in Catalog (or under Products) and share your shop link.')}</Empty> : (
        <ul className="divide-y divide-a-line overflow-hidden rounded-2xl border border-a-line bg-a-surface" data-testid="shop-orders">
          {shown.map(o => (
            <li key={o.id}>
              <button type="button" className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-start hover:bg-a-hover" onClick={() => setOpen(o.id)}>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2"><b className="font-mono text-sm text-a-ink" dir="ltr">{o.number}</b><Pill tone={statusTone(o.status)}>{statusLabel(o.status, t)}</Pill>{o.toCheck && <Pill tone="amber"><Wallet size={11} />{t('Payment to check')}</Pill>}{o.mode === 'cod' && <Pill tone="slate">{t('Cash on delivery')}</Pill>}</span>
                  <span className="mt-0.5 block truncate text-sm text-a-ink-2">{o.name} · <span dir="ltr">{o.phone}</span></span>
                  <span className="block text-xs text-a-faint">{fmtWhen(o.createdAt)} · {t('{n} items', { n: o.items })}{o.area ? ` · ${o.area}` : ''}</span>
                </span>
                <span className="font-display text-base font-bold tabular-nums text-a-ink" dir="ltr">{money(o.total, o.currency)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <OrderModal id={open} flash={flash} onClose={() => setOpen(null)} onChanged={() => void load()} />}
    </div>
  );
};

const OrderModal = ({ id, flash, onClose, onChanged }: { id: string; flash: Flash; onClose: () => void; onChanged: () => void }) => {
  const t = useT();
  const [d, setD] = useState<Detail | null>(null);
  const [busy, setBusy] = useState('');
  const [to, setTo] = useState<OrderStatus | ''>('');
  const [note, setNote] = useState('');
  const [tracking, setTracking] = useState('');
  const [restock, setRestock] = useState(true);
  const [cash, setCash] = useState(true);
  const [notify, setNotify] = useState(true);
  const [own, setOwn] = useState({ ownerNote: '', tracking: '' });
  const [payMethod, setPayMethod] = useState('');
  const load = useCallback(() => adminApi<Detail>('shop_order', undefined, `&id=${encodeURIComponent(id)}`).then(r => { setD(r); setOwn({ ownerNote: r.order.ownerNote || '', tracking: r.order.tracking || '' }); setTo(''); }).catch(e => flash('err', e.message)), [id, flash]);
  useEffect(() => { void load(); }, [load]);
  const run = async (key: string, action: string, body: Record<string, unknown>, ok: string) => {
    setBusy(key);
    try { await adminApi(action, { id, ...body }); flash('ok', ok); await load(); onChanged(); } catch (e: any) { flash('err', e.message); }
    setBusy('');
  };
  if (!d) return <Modal title={t('Order')} onClose={onClose} wide><div className="flex justify-center py-10"><Loader2 className="animate-spin text-fuchsia-400" /></div></Modal>;
  const o = d.order;
  const cur = o.currency;
  const L = t.lang;
  const paid = !!o.payment.paidAt;
  const closed = o.status === 'cancelled' || o.status === 'refunded';
  const copy = (v: string) => { void navigator.clipboard?.writeText(v).then(() => flash('ok', t('Copied.')), () => undefined); };
  const slip = () => {
    const w = window.open('', '_blank', 'noopener=no,width=820,height=900');
    if (!w) return;
    const rows = o.lines.map(l => `<tr><td>${escHtml(tx3(l.title, L))}${l.size ? `<br><small>${escHtml(l.size)}</small>` : ''}</td><td style="text-align:center">${l.qty}</td><td style="text-align:end">${l.weight ? `${l.weight * l.qty} g` : ''}</td></tr>`).join('');
    w.document.write(`<!doctype html><html lang="${L}"${L === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8"><title>${escHtml(t('Packing slip'))} ${escHtml(o.number)}</title>
<style>body{font:14px/1.5 system-ui,sans-serif;color:#111;margin:32px}h1{font-size:22px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:start}.box{border:1px solid #ccc;border-radius:8px;padding:12px;margin-top:16px}small{color:#555}</style></head><body>
<h1>${escHtml(t('Packing slip'))} · ${escHtml(o.number)}</h1><div>${escHtml(fmtWhen(o.createdAt))}</div>
<div class="box"><b>${escHtml(o.buyer.name)}</b><br>${escHtml(o.buyer.phone)}${o.buyer.email ? ` · ${escHtml(o.buyer.email)}` : ''}<br>${escHtml(o.buyer.address).replace(/\n/g, '<br>')}${o.delivery ? `<br><b>${escHtml(tx3(o.delivery.name, L))}</b>` : ''}</div>
<table><thead><tr><th>${escHtml(t('Item'))}</th><th style="text-align:center">${escHtml(t('Qty'))}</th><th style="text-align:end">${escHtml(t('Weight'))}</th></tr></thead><tbody>${rows}</tbody></table>
<div class="box">${o.payment.mode === 'cod' && !paid ? `<b>${escHtml(t('Collect in cash'))}: ${escHtml(money(o.total, cur))}</b>` : `<b>${escHtml(t('Paid'))}</b>`}${o.note ? `<p>${escHtml(t('Buyer note'))}: ${escHtml(o.note)}</p>` : ''}${o.tracking ? `<p>${escHtml(t('Tracking number'))}: ${escHtml(o.tracking)}</p>` : ''}</div>
<script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
  };
  const statusIcon = (s: OrderStatus) => (s === 'shipped' ? <Truck size={14} /> : s === 'delivered' ? <CheckCircle2 size={14} /> : s === 'cancelled' || s === 'refunded' ? <XCircle size={14} /> : <Package size={14} />);
  return (
    <Modal title={<span className="flex flex-wrap items-center gap-2"><span dir="ltr">{o.number}</span><Pill tone={statusTone(o.status)}>{statusLabel(o.status, t)}</Pill></span>} onClose={onClose} wide>
      <div className="space-y-5" data-testid="shop-order">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={slip}><Printer size={14} />{t('Packing slip')}</button>
          <button type="button" className={btnGhost} onClick={() => copy(d.statusUrl)}><ClipboardCopy size={14} />{t('Copy buyer link')}</button>
          <a className={btnGhost} href={d.statusUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} />{t('Buyer page')}</a>
          {o.buyer.email && <button type="button" className={btnGhost} disabled={!!busy} onClick={() => run('mail', 'shop_order_resend', {}, t('Email sent.'))}><Mail size={14} />{t('Email the buyer')}</button>}
        </div>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-a-line p-3">
            <div className="mb-1 flex items-center justify-between gap-2"><b className="text-a-ink">{o.buyer.name}</b><ContactButtons phone={o.buyer.phone} email={o.buyer.email} text={`Assalamu alaikum ${o.buyer.name}. ${o.number}`} /></div>
            <div className="text-sm text-a-muted" dir="ltr">{o.buyer.phone}{o.buyer.email ? ` · ${o.buyer.email}` : ''}</div>
            {o.buyer.address && <p className="mt-2 whitespace-pre-line text-sm text-a-ink-2">{o.buyer.address}</p>}
            {o.delivery && <p className="mt-1 text-sm text-a-ink-2"><Truck size={13} className="me-1 inline" />{tx3(o.delivery.name, L)}{o.delivery.days ? ` · ${o.delivery.days}` : ''}</p>}
            {o.note && <p className="mt-2 rounded-lg bg-a-hover p-2 text-sm text-a-ink-2">{o.note}</p>}
            <p className="mt-2 text-xs text-a-faint">{fmtWhen(o.createdAt)} · {o.lang.toUpperCase()}</p>
          </div>
          <div className="rounded-xl border border-a-line p-3">
            <ul className="space-y-1 text-sm">
              {o.lines.map((l, i) => <li key={i} className="flex justify-between gap-3"><span className="min-w-0">{tx3(l.title, L)} <span className="text-a-faint">× {l.qty}</span>{l.kind === 'digital' && <FileDown size={12} className="ms-1 inline text-a-faint" />}</span><span className="tabular-nums" dir="ltr">{money(l.amount, cur)}</span></li>)}
            </ul>
            <div className="mt-2 space-y-0.5 border-t border-a-line pt-2 text-sm">
              <div className="flex justify-between"><span className="text-a-muted">{t('Subtotal')}</span><span dir="ltr">{money(o.subtotal, cur)}</span></div>
              {o.discount > 0 && <div className="flex justify-between"><span className="text-a-muted">{t('Discount')}{o.promo ? ` (${o.promo.code})` : ''}</span><span dir="ltr">−{money(o.discount, cur)}</span></div>}
              {o.delivery && <div className="flex justify-between"><span className="text-a-muted">{t('Delivery')}</span><span dir="ltr">{o.delivery.charge ? money(o.delivery.charge, cur) : t('Free')}</span></div>}
              <div className="flex justify-between font-bold text-a-ink"><span>{t('Total')}</span><span dir="ltr">{money(o.total, cur)}</span></div>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-a-line p-3">
          <h4 className="mb-2 flex items-center gap-2 text-sm font-bold text-a-ink"><Wallet size={15} />{t('Payment')}</h4>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Pill tone={paid ? 'green' : 'amber'}>{paid ? t('Paid') : t('Not paid')}</Pill>
            <span className="text-a-muted">{payModeLabel(o.payment.mode, t)}</span>
            {o.payment.method && <span>{o.payment.method}</span>}
            {o.payment.txId && <span className="font-mono" dir="ltr">{o.payment.txId}</span>}
            {o.payment.sender && <span className="text-a-muted" dir="ltr">({o.payment.sender})</span>}
            {o.payment.receiptLink && <a className="text-fuchsia-600 underline" href={o.payment.receiptLink} target="_blank" rel="noreferrer">{t('Receipt')} {o.payment.receipt}</a>}
            {(o.payment.refunded || 0) > 0 && <Pill tone="red">{t('Refunded')} {money(o.payment.refunded!, cur)}{o.payment.refundReceipt ? ` · ${o.payment.refundReceipt}` : ''}</Pill>}
          </div>
          {!paid && o.status === 'pending_payment' && o.expiresAt && <p className="mt-1 text-xs text-a-faint">{t('Cancelled automatically if unpaid by {when}.', { when: fmtWhen(o.expiresAt) })}</p>}
          {!paid && !closed && (
            <div className="mt-3 flex flex-wrap items-end gap-2">
              {o.payment.txId && o.status === 'pending_payment' && <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => run('verify', 'shop_order_verify', {}, t('Payment verified. The receipt was made.'))}>{busy === 'verify' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}{t('Verify payment')}</button>}
              <Field label={t('Paid by')}><input className={input} placeholder={o.payment.mode === 'cod' ? t('Cash on delivery') : t('Cash')} value={payMethod} onChange={e => setPayMethod(e.target.value)} /></Field>
              <button type="button" className={btnGhost} disabled={!!busy} onClick={() => confirm(t('Record that order {n} is paid in full ({amount})?', { n: o.number, amount: money(o.total, cur) })) && run('paid', 'shop_order_paid', { method: payMethod }, t('Payment recorded. The receipt was made.'))}>{t('Record payment')}</button>
            </div>
          )}
        </section>

        {d.next.length > 0 && (
          <section className="rounded-xl border border-a-line p-3">
            <h4 className="mb-2 text-sm font-bold text-a-ink">{t('Move the order on')}</h4>
            <div className="flex flex-wrap gap-2">
              {d.next.map(s => <button key={s} type="button" onClick={() => setTo(to === s ? '' : s)} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold ${to === s ? 'border-fuchsia-500 bg-fuchsia-500/15 text-a-ink' : 'border-a-line text-a-ink-2 hover:bg-a-hover'}`}>{statusIcon(s)}{statusLabel(s, t)}</button>)}
            </div>
            {to && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label={t('Note (in the history)')}><input className={input} maxLength={300} value={note} onChange={e => setNote(e.target.value)} /></Field>
                {(to === 'shipped' || to === 'processing') && <Field label={t('Tracking number')}><input className={input} maxLength={120} value={tracking} onChange={e => setTracking(e.target.value)} /></Field>}
                <div className="flex flex-col gap-2 sm:col-span-2">
                  {to === 'refunded' && o.stockHeld && <Toggle checked={restock} onChange={setRestock}>{t('Put the items back in stock')}</Toggle>}
                  {to === 'refunded' && <p className="text-xs text-a-muted">{t('The money given back ({amount}) is recorded on the order’s invoice and its download links stop.', { amount: money(Math.max(0, o.payment.amount - (o.payment.refunded || 0)), cur) })}</p>}
                  {to === 'cancelled' && <p className="text-xs text-a-muted">{t('The items go back in stock and a promo code use is given back.')}</p>}
                  {to === 'delivered' && o.payment.mode === 'cod' && !paid && <Toggle checked={cash} onChange={setCash}>{t('Cash received (records the payment and makes the receipt)')}</Toggle>}
                  <Toggle checked={notify} onChange={setNotify}>{t('Email the buyer')}</Toggle>
                </div>
                <div className="sm:col-span-2"><button type="button" className={btnPrimary} disabled={!!busy} onClick={() => run('status', 'shop_order_status', { status: to, note, tracking, restock, cash, notify }, t('Order updated.')).then(() => { setNote(''); setTracking(''); })}>{busy === 'status' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Change to “{s}”', { s: statusLabel(to, t) })}</button></div>
              </div>
            )}
          </section>
        )}

        {o.lines.some(l => l.kind === 'digital') && d.parts.downloads && (
          <section className="rounded-xl border border-a-line p-3">
            <h4 className="mb-2 flex items-center gap-2 text-sm font-bold text-a-ink"><Link2 size={15} />{t('Download links')}</h4>
            {!o.downloads.length ? <p className="text-sm text-a-muted">{paid ? t('No links yet (a product without a file gets none).') : t('Links are made when the order is paid.')}</p> : (
              <ul className="space-y-2">
                {o.downloads.map(g => {
                  const expired = Date.parse(g.expiresAt) <= Date.now();
                  return (
                    <li key={g.id} className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1">{tx3(g.title, L)} <span className="text-xs text-a-faint">· {t('{used} of {limit} used', { used: g.used, limit: g.limit })} · {t('until {when}', { when: fmtWhen(g.expiresAt) })}</span></span>
                      {g.revoked ? <Pill tone="red">{t('Switched off')}</Pill> : expired ? <Pill tone="amber">{t('Expired')}</Pill> : <Pill tone="green">{t('Works')}</Pill>}
                      <button type="button" className={btnGhost} onClick={() => copy(g.url)}><ClipboardCopy size={13} />{t('Copy')}</button>
                      {!g.revoked && <button type="button" className={btnGhost} disabled={!!busy} onClick={() => run('dl', 'shop_download', { grantId: g.id, what: 'revoke' }, t('Link switched off.'))}>{t('Switch off')}</button>}
                      {!closed && <button type="button" className={btnGhost} disabled={!!busy} onClick={() => run('dl', 'shop_download', { grantId: g.id, what: 'reset' }, t('Link renewed.'))}>{t('Renew')}</button>}
                    </li>
                  );
                })}
              </ul>
            )}
            {paid && !closed && <button type="button" className={`${btnGhost} mt-2`} disabled={!!busy} onClick={() => run('dl', 'shop_download', { what: 'add' }, t('Download links made.'))}>{t('Make missing links')}</button>}
          </section>
        )}

        <section className="grid gap-3 sm:grid-cols-2">
          <Field label={t('Tracking number')}><input className={input} maxLength={120} value={own.tracking} onChange={e => setOwn({ ...own, tracking: e.target.value })} /></Field>
          <Field label={t('Your note (only for you)')}><textarea rows={2} className={input} maxLength={1500} value={own.ownerNote} onChange={e => setOwn({ ...own, ownerNote: e.target.value })} /></Field>
          <div className="sm:col-span-2"><button type="button" className={btnGhost} disabled={!!busy} onClick={() => run('note', 'shop_order_note', own, t('Saved.'))}><Save size={14} />{t('Save note')}</button></div>
        </section>

        <section>
          <h4 className="mb-2 text-sm font-bold text-a-ink">{t('History')}</h4>
          <ol className="space-y-1 text-sm">
            {[...o.history].reverse().map((h, i) => (
              <li key={i} className="flex flex-wrap gap-x-3"><span className="w-40 shrink-0 text-xs text-a-faint">{fmtWhen(h.at)}</span><span className="text-a-ink-2">{h.status ? <b>{statusLabel(h.status, t)}</b> : null}{h.status && h.note ? ' · ' : ''}{h.note}</span><span className="text-xs text-a-faint">{h.by === 'buyer' ? t('buyer') : h.by === 'owner' ? t('you') : h.by === 'gateway' ? t('online payment') : t('automatic')}</span></li>
            ))}
          </ol>
        </section>
      </div>
    </Modal>
  );
};

/* ------------------------------------------------------------------ products */

type Row = { item: { id: string; title: string; titleAlt?: string; titleAr?: string; category: string; price: number; currency: string; prices?: Record<string, number>; active: boolean }; kind: 'physical' | 'digital'; product: ShopProduct | null; stock: number | null };

const ProductList = ({ flash }: { flash: Flash }) => {
  const t = useT();
  const [data, setData] = useState<{ rows: Row[]; currency: string; lowStock: number; parts: { physical: boolean; digital: boolean } } | null>(null);
  const [open, setOpen] = useState<Row | null>(null);
  const load = useCallback(() => adminApi<{ rows: Row[]; currency: string; lowStock: number; parts: { physical: boolean; digital: boolean } }>('shop_products').then(setData).catch(e => flash('err', e.message)), [flash]);
  useEffect(() => { void load(); }, [load]);
  if (!data) return <div className="flex justify-center py-16"><Loader2 className="animate-spin text-fuchsia-400" /></div>;
  const name = (r: Row) => (t.lang === 'bn' && r.item.titleAlt) || (t.lang === 'ar' && r.item.titleAr) || r.item.title;
  const priceIn = (r: Row) => r.item.prices?.[data.currency] ?? (r.item.currency === data.currency ? r.item.price : 0);
  return (
    <Card hint={t('Physical and digital products from your catalog. Add or rename them, and set prices, in Catalog; publish them in the shop here.')}>
      {!data.rows.length ? <Empty>{t('No physical or digital products in the catalog yet. Add them in Catalog.')}</Empty> : (
        <ul className="divide-y divide-a-line rounded-xl border border-a-line" data-testid="shop-products">
          {data.rows.map(r => {
            const p = r.product;
            const low = r.stock !== null && r.stock <= data.lowStock;
            return (
              <li key={r.item.id}>
                <button type="button" className="flex w-full flex-wrap items-center gap-3 p-3 text-start hover:bg-a-hover" onClick={() => setOpen(r)}>
                  <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-a-hover text-a-faint">{p?.images[0] ? <img src={p.images[0]} alt="" className="h-full w-full object-cover" /> : r.kind === 'digital' ? <FileDown size={18} /> : <Package size={18} />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-a-ink">{name(r)}</span>
                    <span className="flex flex-wrap items-center gap-1.5 text-xs text-a-muted">
                      {r.kind === 'digital' ? t('Digital') : t('Physical')} · <span dir="ltr">{priceIn(r) ? money(priceIn(r), data.currency) : t('no price in {c}', { c: data.currency })}</span>
                      {p?.slug && <span dir="ltr">· /shop/{p.slug}</span>}
                    </span>
                  </span>
                  {r.stock !== null && <Pill tone={r.stock === 0 ? 'red' : low ? 'amber' : 'slate'}>{t('{n} in stock', { n: r.stock })}</Pill>}
                  {p?.published && r.item.active ? <Pill tone="green">{t('Published')}</Pill> : <Pill tone="slate">{t('Not in the shop')}</Pill>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {open && <Modal title={name(open)} onClose={() => { setOpen(null); void load(); }} wide><ProductPanel itemId={open.item.id} title={open.item.title} flash={flash} compact onSaved={() => void load()} /></Modal>}
    </Card>
  );
};
