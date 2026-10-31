import React, { useEffect, useRef, useState } from 'react';
import { fontClass, tl } from '../i18n';
import { ArrowLeft, Camera, CheckCircle2, Loader2, MessageSquareHeart, Send, Star, X } from 'lucide-react';
import type { Lang } from '../data/siteData';
import { REVIEW_LIMITS, REVIEW_ROLES, REVIEW_SERVICES, ROLE_LABEL, SERVICE_LABEL, type ReviewRole, type ReviewService } from '../../shared/reviews';

/** Shrink a chosen photo to a small square-ish JPEG in the browser, so uploads stay light. */
const shrinkPhoto = (file: File, max = 320): Promise<string> => new Promise((resolve, reject) => {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { reject(new Error('type')); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) { URL.revokeObjectURL(url); reject(new Error('canvas')); return; }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    resolve(c.toDataURL('image/jpeg', 0.85));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('load')); };
  img.src = url;
});

const field = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-fuchsia-500 focus:ring-2 focus:ring-fuchsia-500/20 dark:border-white/15 dark:bg-white/[0.04] dark:text-white';
const labelCls = 'mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200';

/** Public review page (#review): no sign-in; the review waits for the owner's approval. */
export const ReviewFormPage = ({ lang, exit, tools }: { lang: Lang; exit: () => void; tools?: React.ReactNode }) => {
  const pick = (t: { en: string; bn: string; ar: string }) => t[lang];
  const [name, setName] = useState('');
  const [role, setRole] = useState<ReviewRole>('student');
  const [service, setService] = useState<ReviewService | ''>('');
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(''); // honeypot: people never see or fill this
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const title = tl('Share your feedback', 'আপনার মতামত দিন', 'شاركنا رأيك');
  useEffect(() => {
    const prev = document.title;
    document.title = `${title} | Al Amin`;
    window.scrollTo(0, 0);
    return () => { document.title = prev; };
  }, [title]);

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try { setPhoto(await shrinkPhoto(f)); setErr(''); }
    catch { setErr(tl('Please choose a JPG, PNG or WebP photo.', 'অনুগ্রহ করে JPG, PNG বা WebP ছবি বেছে নিন।', 'يرجى اختيار صورة بصيغة JPG أو PNG أو WebP.')); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (name.trim().length < 2) return setErr(tl('Please enter your name.', 'অনুগ্রহ করে আপনার নাম লিখুন।', 'يرجى إدخال اسمك.'));
    if (!rating) return setErr(tl('Please choose a star rating.', 'অনুগ্রহ করে তারকা রেটিং দিন।', 'يرجى اختيار التقييم بالنجوم.'));
    if (text.trim().length < REVIEW_LIMITS.textMin) return setErr(tl('Please write a few words about your experience.', 'আপনার অভিজ্ঞতা নিয়ে কয়েকটি কথা লিখুন।', 'يرجى كتابة بضع كلمات عن تجربتك.'));
    if (!consent) return setErr(tl('Please tick the box to allow your review to be shown.', 'রিভিউ প্রকাশের অনুমতি দিতে বাক্সে টিক দিন।', 'يرجى التأشير على المربع للسماح بعرض مراجعتك.'));
    setBusy(true);
    try {
      const r = await fetch('/api/reviews?action=submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, role, roleText: ROLE_LABEL[role].en, service, rating, text, lang, photo: photo || undefined, consent, website }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(r.status === 429
          ? tl('Too many reviews from this connection. Please try again later.', 'এই সংযোগ থেকে অনেকবার পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।', 'تم إرسال مراجعات كثيرة من هذا الاتصال. يرجى المحاولة لاحقًا.')
          : j.error || tl('Could not send your review. Please try again.', 'রিভিউ পাঠানো যায়নি। আবার চেষ্টা করুন।', 'تعذّر إرسال مراجعتك. يرجى المحاولة مرة أخرى.'));
      }
      setDone(true);
      window.scrollTo(0, 0);
    } catch (ex: any) {
      setErr(ex?.message || tl('Could not send your review. Please try again.', 'রিভিউ পাঠানো যায়নি। আবার চেষ্টা করুন।', 'تعذّر إرسال مراجعتك. يرجى المحاولة مرة أخرى.'));
    } finally { setBusy(false); }
  };

  const shown = hover || rating;
  const rateWords = [
    '',
    tl('Poor', 'খারাপ', 'ضعيف'),
    tl('Fair', 'মোটামুটি', 'مقبول'),
    tl('Good', 'ভালো', 'جيد'),
    tl('Very good', 'খুব ভালো', 'جيد جدًا'),
    tl('Excellent', 'চমৎকার', 'ممتاز'),
  ];

  return (
    <main className={`min-h-screen px-4 py-8 sm:px-6 sm:py-14 ${fontClass(lang)}`}>
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between gap-3">
          <button type="button" onClick={exit} className="inline-flex items-center gap-2 text-sm font-bold text-fuchsia-600 hover:underline dark:text-fuchsia-300"><ArrowLeft size={16} />{tl('Back to site', 'সাইটে ফিরুন', 'العودة إلى الموقع')}</button>
          {tools}
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white/85 p-6 shadow-xl backdrop-blur dark:border-fuchsia-500/20 dark:bg-[#12042b]/85 sm:p-10">
          {done ? (
            <div className="py-6 text-center" role="status">
              <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-green-500/15 text-green-500"><CheckCircle2 size={34} /></span>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">{tl('Thank you, Jazakallah khair!', 'ধন্যবাদ, জাযাকাল্লাহু খাইরান!', 'شكرًا لك، جزاك الله خيرًا!')}</h1>
              <p className="mx-auto mt-3 max-w-md text-slate-600 dark:text-slate-300">{tl('Your review has been received. It will appear on the website once it has been checked.', 'আপনার রিভিউ পৌঁছেছে। যাচাইয়ের পর এটি ওয়েবসাইটে দেখা যাবে।', 'وصلت مراجعتك، وستظهر على الموقع بعد مراجعتها.')}</p>
              <button type="button" onClick={exit} className="mt-8 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-6 py-3 text-sm font-bold text-white shadow-lg hover:opacity-90">{tl('Visit the website', 'ওয়েবসাইট দেখুন', 'زيارة الموقع')}</button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/40"><MessageSquareHeart size={22} /></span>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">{title}</h1>
              <p className="mt-2 text-slate-600 dark:text-slate-300">{tl('How was your experience with Al Amin? Your honest words help others decide. No sign-in needed.', 'আল আমিনের সাথে আপনার অভিজ্ঞতা কেমন ছিল? আপনার সৎ মতামত অন্যদের সিদ্ধান্ত নিতে সাহায্য করবে। কোনো সাইন ইন লাগবে না।', 'كيف كانت تجربتك مع الأمين؟ كلماتك الصادقة تساعد الآخرين على القرار. لا حاجة لتسجيل الدخول.')}</p>

              {/* photo */}
              <div className="mt-8 flex items-center gap-4">
                <button type="button" onClick={() => fileRef.current?.click()} className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-fuchsia-400/60 bg-fuchsia-500/5 text-fuchsia-500 transition hover:border-fuchsia-500" aria-label={tl('Add your photo', 'আপনার ছবি দিন', 'أضف صورتك')}>
                  {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <Camera size={26} />}
                </button>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">{tl('Your photo (optional)', 'আপনার ছবি (ঐচ্ছিক)', 'صورتك (اختياري)')}</div>
                  <div className="mt-1 flex flex-wrap gap-3 text-sm">
                    <button type="button" onClick={() => fileRef.current?.click()} className="font-semibold text-fuchsia-600 hover:underline dark:text-fuchsia-300">{photo ? tl('Change', 'পরিবর্তন', 'تغيير') : tl('Choose photo', 'ছবি বেছে নিন', 'اختر صورة')}</button>
                    {photo && <button type="button" onClick={() => setPhoto('')} className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-red-500"><X size={14} />{tl('Remove', 'সরান', 'إزالة')}</button>}
                  </div>
                </div>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onPhoto} />
              </div>

              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="rv-name" className={labelCls}>{tl('Your name', 'আপনার নাম', 'اسمك')} *</label>
                  <input id="rv-name" className={field} value={name} maxLength={REVIEW_LIMITS.name} onChange={e => setName(e.target.value)} autoComplete="name" required />
                </div>
                <div>
                  <label htmlFor="rv-role" className={labelCls}>{tl('I am a', 'আমি একজন', 'أنا')}</label>
                  <select id="rv-role" className={field} value={role} onChange={e => setRole(e.target.value as ReviewRole)}>
                    {REVIEW_ROLES.map(r => <option key={r} value={r}>{pick(ROLE_LABEL[r])}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="rv-service" className={labelCls}>{tl('Service', 'সার্ভিস', 'الخدمة')}</label>
                  <select id="rv-service" className={field} value={service} onChange={e => setService(e.target.value as ReviewService | '')}>
                    <option value="">{tl('Choose…', 'বেছে নিন…', 'اختر…')}</option>
                    {REVIEW_SERVICES.map(s => <option key={s} value={s}>{pick(SERVICE_LABEL[s])}</option>)}
                  </select>
                </div>
              </div>

              <fieldset className="mt-6">
                <legend className={labelCls}>{tl('Your rating', 'আপনার রেটিং', 'تقييمك')} *</legend>
                <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)} dir="ltr">
                  {[1, 2, 3, 4, 5].map(n => (
                    <button key={n} type="button" onClick={() => setRating(n)} onMouseEnter={() => setHover(n)} aria-label={`${n} / 5`} aria-pressed={rating === n} className="rounded-lg p-1 transition hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-400">
                      <Star size={32} className={n <= shown ? 'text-amber-400' : 'text-slate-300 dark:text-white/20'} fill={n <= shown ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                  <span className="ms-3 text-sm font-semibold text-slate-600 dark:text-slate-300">{rateWords[shown]}</span>
                </div>
              </fieldset>

              <div className="mt-6">
                <label htmlFor="rv-text" className={labelCls}>{tl('Your review', 'আপনার মতামত', 'مراجعتك')} *</label>
                <textarea id="rv-text" rows={5} className={field} value={text} maxLength={REVIEW_LIMITS.text} onChange={e => setText(e.target.value)} placeholder={tl('What did you learn or achieve? What was it like working together?', 'কী শিখেছেন বা অর্জন করেছেন? একসাথে কাজের অভিজ্ঞতা কেমন ছিল?', 'ماذا تعلّمت أو حقّقت؟ كيف كانت تجربة العمل معًا؟')} required />
                <div className="mt-1 text-end text-xs text-slate-400">{text.length} / {REVIEW_LIMITS.text}</div>
              </div>

              {/* honeypot */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} /></label>
              </div>

              <label className="mt-4 flex items-start gap-3 text-sm text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 h-4 w-4 accent-fuchsia-600" />
                <span>{tl('I agree that my name, photo and review may be shown on this website.', 'আমার নাম, ছবি ও রিভিউ এই ওয়েবসাইটে দেখানো যাবে, এতে আমি সম্মত।', 'أوافق على عرض اسمي وصورتي ومراجعتي على هذا الموقع.')}</span>
              </label>

              {err && <p role="alert" className="mt-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-600 dark:text-red-300">{err}</p>}

              <button type="submit" disabled={busy} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-6 py-3.5 text-sm font-bold uppercase tracking-widest text-white shadow-lg shadow-fuchsia-900/30 transition hover:opacity-90 disabled:opacity-60">
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}{tl('Submit review', 'রিভিউ পাঠান', 'إرسال المراجعة')}
              </button>
              <p className="mt-3 text-center text-xs text-slate-500">{tl('Reviews are checked before they appear on the site.', 'প্রকাশের আগে রিভিউ যাচাই করা হয়।', 'تتم مراجعة التعليقات قبل ظهورها على الموقع.')}</p>
            </form>
          )}
        </div>
      </div>
    </main>
  );
};
