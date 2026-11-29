/**
 * Newsletter email: the HTML of every message (body, footer, unsubscribe link) and the send through Resend with the
 * List-Unsubscribe headers (one-click unsubscribe, RFC 8058) and an idempotency key, so a retried send of the same
 * issue to the same person is delivered once.
 */
import { renderMarkdown } from '../../../shared/markdown.js';
import { inLang, type OutLang, type Tri3 } from '../../../shared/outreach.js';
import { addressOf } from './common.js';

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const unsubUrl = (origin: string, token: string) => `${origin}/newsletter/unsubscribe?t=${encodeURIComponent(token)}`;
export const confirmUrl = (origin: string, token: string) => `${origin}/newsletter/confirm?t=${encodeURIComponent(token)}`;

const T = {
  en: { unsub: 'Unsubscribe', why: 'You get this email because you subscribed to the newsletter at', confirmTitle: 'Please confirm your subscription', confirmText: 'Tap the button to confirm that you want to get the newsletter. If you did not ask for it, ignore this email and nothing will happen.', confirmBtn: 'Yes, subscribe me', welcome: 'Welcome', test: 'Test email' },
  bn: { unsub: 'আনসাবস্ক্রাইব', why: 'আপনি এই ইমেইল পাচ্ছেন কারণ আপনি এই সাইটের নিউজলেটারে সাবস্ক্রাইব করেছেন:', confirmTitle: 'অনুগ্রহ করে সাবস্ক্রিপশন নিশ্চিত করুন', confirmText: 'নিউজলেটার পেতে চাইলে নিচের বোতামে চাপুন। আপনি অনুরোধ না করে থাকলে এই ইমেইলটি উপেক্ষা করুন, কিছুই হবে না।', confirmBtn: 'হ্যাঁ, সাবস্ক্রাইব করুন', welcome: 'স্বাগতম', test: 'পরীক্ষামূলক ইমেইল' },
  ar: { unsub: 'إلغاء الاشتراك', why: 'تصلك هذه الرسالة لأنك اشتركت في النشرة البريدية على', confirmTitle: 'يُرجى تأكيد اشتراكك', confirmText: 'اضغط الزر لتأكيد رغبتك في تلقي النشرة. إن لم تطلب ذلك فتجاهل هذه الرسالة ولن يحدث شيء.', confirmBtn: 'نعم، اشترك', welcome: 'أهلًا بك', test: 'رسالة تجريبية' },
} satisfies Record<OutLang, Record<string, string>>;
export const mailText = (l: OutLang) => T[l];

/** Markdown to email HTML: links and images made absolute, simple inline styles mail apps understand. */
export const emailBody = (md: string, origin: string) =>
  renderMarkdown(md)
    .replace(/(href|src)="\/(?!\/)/g, `$1="${origin}/`)
    .replace(/<img /g, '<img style="max-width:100%;height:auto;border-radius:8px" ')
    .replace(/<a /g, '<a style="color:#9333ea" ')
    .replace(/<h([1-4])>/g, '<h$1 style="color:#0f172a;line-height:1.25;margin:20px 0 8px">');

export const emailHtml = (o: { l: OutLang; site: string; origin: string; title: string; inner: string; footer?: Tri3; unsub?: string; preheader?: string }) => {
  const t = T[o.l];
  const rtl = o.l === 'ar';
  const foot = o.footer ? inLang(o.footer, o.l) : '';
  return `<!doctype html><html lang="${o.l}"${rtl ? ' dir="rtl"' : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:#f4f2fb">${o.preheader ? `<div style="display:none;max-height:0;overflow:hidden">${esc(o.preheader)}</div>` : ''}
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,'Segoe UI',sans-serif;color:#1e293b;font-size:16px;line-height:1.65;text-align:${rtl ? 'right' : 'left'}"${rtl ? ' dir="rtl"' : ''}>
<div style="padding:4px 0 16px;font-weight:700;font-size:15px;color:#7e22ce"><a href="${esc(o.origin)}" style="color:#7e22ce;text-decoration:none">${esc(o.site)}</a></div>
<div style="background:#ffffff;border:1px solid #e9e5f5;border-radius:14px;padding:24px">
<h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#0f172a">${esc(o.title)}</h1>
${o.inner}
</div>
<div style="padding:18px 4px 0;font-size:12.5px;line-height:1.6;color:#64748b">
${foot ? `<p style="margin:0 0 8px;white-space:pre-line">${esc(foot)}</p>` : ''}
${o.unsub ? `<p style="margin:0">${esc(t.why)} <a href="${esc(o.origin)}" style="color:#64748b">${esc(o.origin.replace(/^https?:\/\//, ''))}</a>.<br><a href="${esc(o.unsub)}" style="color:#7e22ce">${esc(t.unsub)}</a></p>` : ''}
</div></div></body></html>`;
};

export type MailSend = { ok: boolean; id?: string; error?: string; retry?: boolean };

/**
 * One email through Resend. `idempotencyKey`: the same key within 24 hours is delivered once (a retry after a crash
 * never sends twice). `unsub`: adds List-Unsubscribe and List-Unsubscribe-Post (one-click unsubscribe).
 */
export const sendNewsletterMail = async (cfg: { apiKey: string; from: string }, m: { to: string; subject: string; html: string; senderName?: string; unsub?: string; idempotencyKey?: string }): Promise<MailSend> => {
  const address = addressOf(cfg.from);
  const from = m.senderName ? `${m.senderName.replace(/[<>"\r\n]/g, '')} <${address}>` : cfg.from;
  const headers: Record<string, string> = {};
  if (m.unsub) {
    headers['List-Unsubscribe'] = `<${m.unsub}>, <mailto:${address}?subject=unsubscribe>`;
    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.apiKey}`, 'Content-Type': 'application/json', ...(m.idempotencyKey ? { 'Idempotency-Key': m.idempotencyKey.slice(0, 256) } : {}) },
      body: JSON.stringify({ from, to: [m.to], subject: m.subject, html: m.html, ...(Object.keys(headers).length ? { headers } : {}) }),
      signal: AbortSignal.timeout(15_000),
    });
    const j = await res.json().catch(() => ({} as any));
    if (res.ok) return { ok: true, id: String(j?.id || '') };
    // 429 (too fast / daily quota) and 5xx are worth another try later; the rest (a bad address…) is final.
    return { ok: false, error: String(j?.message || j?.name || `HTTP ${res.status}`).slice(0, 200), retry: res.status === 429 || res.status >= 500 };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || 'Network error').slice(0, 200), retry: true };
  }
};
