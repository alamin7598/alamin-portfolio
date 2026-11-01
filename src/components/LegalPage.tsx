import React, { useEffect } from 'react';
import { fontClass, tl } from '../i18n';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import type { Lang, SiteSettings } from '../data/siteData';

type Section = { h: [string, string]; p: [string[], string[]] };
export type LegalKind = 'terms' | 'privacy';

const UPDATED = '1 November 2026';
const UPDATED_BN = '১ নভেম্বর ২০২৬';

const TERMS: Section[] = [
  { h: ['About this website', 'এই ওয়েবসাইট সম্পর্কে'], p: [
    ['This website is the personal and professional portfolio of Al Amin (Dhaka, Bangladesh). It presents my work as a Quran reciter and instructor, IT & admin operations professional and web engineer, and lets visitors book appointments and contact me.'],
    ['এই ওয়েবসাইটটি আল আমিন (ঢাকা, বাংলাদেশ)-এর ব্যক্তিগত ও পেশাগত পোর্টফোলিও। এখানে কুরআন তিলাওয়াতকারী ও শিক্ষক, আইটি ও অ্যাডমিন অপারেশনস পেশাজীবী এবং ওয়েব ইঞ্জিনিয়ার হিসেবে আমার কাজ তুলে ধরা হয়েছে এবং ভিজিটররা অ্যাপয়েন্টমেন্ট বুক ও যোগাযোগ করতে পারেন।'] ] },
  { h: ['Acceptance of terms', 'শর্ত মেনে নেওয়া'], p: [
    ['By using this website or booking a session you agree to these terms. If you do not agree, please do not use the site or its booking features.'],
    ['এই ওয়েবসাইট ব্যবহার বা সেশন বুক করার মাধ্যমে আপনি এই শর্তাবলি মেনে নিচ্ছেন। সম্মত না হলে অনুগ্রহ করে সাইট বা বুকিং সুবিধা ব্যবহার করবেন না।'] ] },
  { h: ['Appointments & sessions', 'অ্যাপয়েন্টমেন্ট ও সেশন'], p: [
    ['Sessions (for example Quran & Tajweed lessons, consultations or IT/web discussions) are booked from the available time slots shown on the site. Times are shown in your local time and are held in the owner’s timezone (Asia/Dhaka).',
     'A booking is confirmed once you receive the confirmation message and meeting link. Please provide a correct name, email and (where asked) phone number so I can reach you.',
     'You can cancel from the “Manage / cancel” link in your confirmation. Please cancel as early as you can so the slot can be offered to someone else. I may reschedule or cancel a session if something unavoidable comes up, and will tell you as soon as possible.'],
    ['কুরআন ও তাজবীদ শিক্ষা, পরামর্শ বা আইটি/ওয়েব আলোচনার মতো সেশন সাইটে দেখানো খালি সময় থেকে বুক করা যায়। সময় আপনার স্থানীয় সময়ে দেখানো হয় এবং মালিকের টাইমজোন (এশিয়া/ঢাকা) অনুযায়ী সংরক্ষিত থাকে।',
     'নিশ্চিতকরণ বার্তা ও মিটিং লিংক পেলেই বুকিং নিশ্চিত হয়। আপনার সাথে যোগাযোগের জন্য সঠিক নাম, ইমেইল এবং (চাইলে) ফোন নম্বর দিন।',
     'নিশ্চিতকরণ বার্তার “পরিবর্তন / বাতিল” লিংক থেকে বাতিল করতে পারবেন। অন্য কেউ যেন সময়টি পায় সেজন্য যথাসম্ভব আগে জানান। অনিবার্য কারণে আমি সেশন পরিবর্তন বা বাতিল করতে পারি এবং দ্রুত জানাব।'] ] },
  { h: ['Fees & payment', 'ফি ও পেমেন্ট'], p: [
    ['Prices, where shown, are listed in the booking and teaching sections and may change. Fees and the payment method for paid sessions or monthly plans are agreed directly with me (for example over WhatsApp) before the session; this website does not process card payments.'],
    ['যেখানে মূল্য দেখানো আছে তা বুকিং ও শিক্ষাদান সেকশনে পাওয়া যাবে এবং পরিবর্তিত হতে পারে। পেইড সেশন বা মাসিক প্ল্যানের ফি ও পেমেন্ট পদ্ধতি সেশনের আগে সরাসরি (যেমন হোয়াটসঅ্যাপে) ঠিক করা হয়; এই ওয়েবসাইটে কার্ডের পেমেন্ট নেওয়া হয় না।'] ] },
  { h: ['Online meetings', 'অনলাইন মিটিং'], p: [
    ['Sessions take place on third-party video services (Jitsi, Google Meet or Zoom). Their own terms and privacy policies apply while you use them. Please do not record or share a session without the consent of everyone present.'],
    ['সেশন তৃতীয় পক্ষের ভিডিও সেবায় (জিৎসি, গুগল মিট বা জুম) অনুষ্ঠিত হয়। ব্যবহারের সময় তাদের নিজস্ব শর্ত ও গোপনীয়তা নীতি প্রযোজ্য। উপস্থিত সবার সম্মতি ছাড়া সেশন রেকর্ড বা শেয়ার করবেন না।'] ] },
  { h: ['Religious & educational content', 'ধর্মীয় ও শিক্ষামূলক কনটেন্ট'], p: [
    ['Salah teaching, recitations and class recordings are shared for learning and reflection. They are not a substitute for a qualified local scholar’s ruling (fatwa) on a specific personal matter. I do my best to be accurate; please tell me if you notice a mistake.'],
    ['নামাজ শিক্ষা, তিলাওয়াত ও ক্লাস রেকর্ডিং শেখা ও চিন্তার জন্য প্রকাশিত। এগুলো ব্যক্তিগত নির্দিষ্ট বিষয়ে যোগ্য স্থানীয় আলেমের ফতোয়ার বিকল্প নয়। নির্ভুল রাখার চেষ্টা করি; কোনো ভুল চোখে পড়লে জানাবেন।'] ] },
  { h: ['Projects, links & third-party content', 'প্রজেক্ট, লিংক ও তৃতীয় পক্ষের কনটেন্ট'], p: [
    ['Featured projects link to live sites that may belong to clients or third parties; their ownership, content and availability are outside this website. Videos are embedded from YouTube and external links may leave this site — I am not responsible for the content or practices of other websites.'],
    ['প্রদর্শিত প্রজেক্টের লিংক ক্লায়েন্ট বা তৃতীয় পক্ষের লাইভ সাইটে যেতে পারে; এগুলোর মালিকানা, কনটেন্ট ও সচলতা এই ওয়েবসাইটের বাইরে। ভিডিও ইউটিউব থেকে এমবেড করা এবং বাইরের লিংক অন্য সাইটে নিয়ে যেতে পারে — অন্য সাইটের কনটেন্ট বা নীতির দায় আমার নয়।'] ] },
  { h: ['Intellectual property', 'মেধাস্বত্ব'], p: [
    ['Unless stated otherwise, the text, design, photos, videos and recordings on this site are my work. Please do not copy, republish or sell them without written permission. Quran text and other third-party material remain the property of their respective owners.'],
    ['ভিন্নভাবে উল্লেখ না থাকলে এই সাইটের লেখা, ডিজাইন, ছবি, ভিডিও ও রেকর্ডিং আমার নিজস্ব কাজ। লিখিত অনুমতি ছাড়া কপি, পুনঃপ্রকাশ বা বিক্রি করবেন না। কুরআনের পাঠ ও অন্যান্য তৃতীয় পক্ষের উপকরণ সংশ্লিষ্ট মালিকের।'] ] },
  { h: ['Acceptable use', 'গ্রহণযোগ্য ব্যবহার'], p: [
    ['Please do not misuse the website: no spam or fake bookings, no attempts to break, overload or gain unauthorised access to the site or its admin area, and no abusive or unlawful messages. I may block access or cancel bookings that break these rules.'],
    ['ওয়েবসাইটের অপব্যবহার করবেন না: স্প্যাম বা ভুয়া বুকিং, সাইট বা অ্যাডমিন এলাকায় অননুমোদিত প্রবেশ/ক্ষতি/অতিরিক্ত চাপ সৃষ্টি, অশালীন বা বেআইনি বার্তা নিষিদ্ধ। নিয়ম ভাঙলে প্রবেশ বন্ধ বা বুকিং বাতিল করতে পারি।'] ] },
  { h: ['Disclaimer & limitation of liability', 'দায় অস্বীকার ও দায়ের সীমা'], p: [
    ['The website and its content are provided “as is”. I try to keep information accurate and the site available, but I cannot guarantee uninterrupted service. To the extent allowed by law, I am not liable for indirect or consequential loss arising from the use of the website or from technical problems with third-party services.'],
    ['ওয়েবসাইট ও কনটেন্ট “যেমন আছে” ভিত্তিতে দেওয়া। তথ্য সঠিক ও সাইট সচল রাখার চেষ্টা করি, তবে নিরবচ্ছিন্ন সেবার নিশ্চয়তা দিতে পারি না। আইন অনুমোদিত সীমায়, ওয়েবসাইট ব্যবহার বা তৃতীয় পক্ষের সেবার প্রযুক্তিগত সমস্যায় সৃষ্ট পরোক্ষ ক্ষতির দায় আমার নয়।'] ] },
  { h: ['Changes & governing law', 'পরিবর্তন ও প্রযোজ্য আইন'], p: [
    ['I may update these terms from time to time; the date at the top shows the latest version. They are governed by the laws of Bangladesh.'],
    ['এই শর্তাবলি সময়ে সময়ে হালনাগাদ হতে পারে; উপরের তারিখ সর্বশেষ সংস্করণ নির্দেশ করে। এগুলো বাংলাদেশের আইন দ্বারা পরিচালিত।'] ] },
];

const PRIVACY: Section[] = [
  { h: ['Who I am', 'আমি কে'], p: [
    ['This website is run by Al Amin, Dhaka, Bangladesh. I am the person responsible for the personal information described below. You can reach me using the contact details at the bottom of this page.'],
    ['এই ওয়েবসাইট পরিচালনা করেন আল আমিন, ঢাকা, বাংলাদেশ। নিচে বর্ণিত ব্যক্তিগত তথ্যের দায়িত্বে আমি। এই পাতার শেষে দেওয়া যোগাযোগের মাধ্যমে আমাকে পাবেন।'] ] },
  { h: ['What I collect', 'যা সংগ্রহ করি'], p: [
    ['Booking details: when you book a session I store your name, email, optional phone/WhatsApp number, the session type, the chosen time, your timezone and any note you write, together with the meeting link and a private management token.',
     'Messages: if you contact me by email or WhatsApp, I receive what you send and your contact details.',
     'Reviews: if you send a review through the review link, I store your name, the role and service you choose, your rating, your text and your photo if you add one. Nothing is published until I approve it, and I delete reviews I do not publish. Ask me any time to change or remove a published review.',
     'Free guide: if you request a free guide (PDF), I store your name, email address and WhatsApp number, the guide you asked for and the date. With your consent I may contact you about that guide and related lessons; ask me any time to stop and to delete these details.',
     'Visit statistics: I use Vercel Web Analytics to count page views. It does not use cookies, does not identify you and does not follow you across other websites; it only gives me totals such as the number of visits, pages viewed, country and device type.',
     'Nothing else: the public pages have no advertising or tracking cookies, and the quick-help chat assistant answers from fixed built-in replies inside your browser — your questions are not sent anywhere.'],
    ['বুকিংয়ের তথ্য: সেশন বুক করলে আপনার নাম, ইমেইল, ঐচ্ছিক ফোন/হোয়াটসঅ্যাপ নম্বর, সেশনের ধরন, নির্বাচিত সময়, টাইমজোন, আপনার লেখা নোট, মিটিং লিংক এবং একটি গোপন ম্যানেজমেন্ট টোকেন সংরক্ষণ করি।',
     'বার্তা: ইমেইল বা হোয়াটসঅ্যাপে যোগাযোগ করলে আপনার পাঠানো বার্তা ও যোগাযোগের তথ্য আমি পাই।',
     'রিভিউ: রিভিউ লিংক থেকে রিভিউ পাঠালে আপনার নাম, বেছে নেওয়া পরিচয় ও সার্ভিস, রেটিং, লেখা এবং (দিলে) ছবি সংরক্ষণ করি। আমি অনুমোদন না করা পর্যন্ত কিছুই প্রকাশ হয় না, আর যে রিভিউ প্রকাশ করি না তা মুছে ফেলি। প্রকাশিত রিভিউ পরিবর্তন বা মুছে ফেলতে যেকোনো সময় আমাকে বলুন।',
     'ফ্রি গাইড: ফ্রি গাইড (PDF) চাইলে আপনার নাম, ইমেইল ঠিকানা, হোয়াটসঅ্যাপ নম্বর, কোন গাইড চেয়েছেন এবং তারিখ সংরক্ষণ করি। আপনার সম্মতিতে ওই গাইড ও সংশ্লিষ্ট ক্লাস নিয়ে আপনার সাথে যোগাযোগ করতে পারি; যেকোনো সময় বন্ধ করতে ও এই তথ্য মুছে ফেলতে বলতে পারেন।',
     'ভিজিটের পরিসংখ্যান: পেজ ভিউ গোনার জন্য Vercel Web Analytics ব্যবহার করি। এটি কুকি ব্যবহার করে না, আপনাকে শনাক্ত করে না এবং অন্য ওয়েবসাইটে আপনাকে অনুসরণ করে না; শুধু মোট সংখ্যা দেখায়, যেমন ভিজিট, দেখা পাতা, দেশ ও ডিভাইসের ধরন।',
     'এর বাইরে কিছু নয়: পাবলিক পাতায় বিজ্ঞাপন বা ট্র্যাকিং কুকি নেই, এবং দ্রুত-সহায়তা চ্যাট সহকারী আপনার ব্রাউজারের ভেতরের নির্ধারিত উত্তর দেয় — আপনার প্রশ্ন কোথাও পাঠানো হয় না।'] ] },
  { h: ['How I use it', 'কীভাবে ব্যবহার করি'], p: [
    ['I use your details only to run your appointment: to create the meeting, send confirmation emails, let you manage or cancel the booking, and to reply to you; and, if you requested a free guide and agreed, to follow up about it. I do not sell your information and do not use it for marketing without asking you.'],
    ['আপনার তথ্য শুধু অ্যাপয়েন্টমেন্ট পরিচালনায় ব্যবহার করি: মিটিং তৈরি, নিশ্চিতকরণ ইমেইল পাঠানো, বুকিং পরিবর্তন/বাতিলের সুযোগ দেওয়া এবং আপনাকে উত্তর দেওয়া; আর ফ্রি গাইড চেয়ে সম্মতি দিলে সে বিষয়ে ফলো-আপ করা। আপনার তথ্য বিক্রি করি না এবং জিজ্ঞাসা ছাড়া মার্কেটিংয়ে ব্যবহার করি না।'] ] },
  { h: ['Services that process data for me', 'যেসব সেবা আমার হয়ে তথ্য প্রক্রিয়া করে'], p: [
    ['To run the site I rely on trusted providers, which may process data only as needed for their service:',
     '• Vercel — hosting, private storage (Vercel Blob) for site content, bookings and guide requests, and cookie-free visit statistics (Web Analytics).',
     '• Jitsi, Google Meet / Google Calendar or Zoom — to create and host your meeting.',
     '• Resend (or a similar email provider) — to send confirmation emails.',
     '• YouTube (privacy-enhanced embeds) and Google Fonts — to show videos and fonts; these providers may receive your IP address when the content loads.',
     '• WhatsApp — only if you choose to message me there.'],
    ['সাইট চালাতে আমি বিশ্বস্ত সেবাদাতার ওপর নির্ভর করি; তারা শুধু নিজ সেবার প্রয়োজনে তথ্য প্রক্রিয়া করতে পারে:',
     '• Vercel — হোস্টিং, সাইট কনটেন্ট, বুকিং ও গাইড অনুরোধের প্রাইভেট স্টোরেজ (Vercel Blob) এবং কুকি-ছাড়া ভিজিট পরিসংখ্যান (Web Analytics)।',
     '• জিৎসি, গুগল মিট / গুগল ক্যালেন্ডার বা জুম — আপনার মিটিং তৈরি ও পরিচালনা।',
     '• Resend (বা অনুরূপ ইমেইল সেবা) — নিশ্চিতকরণ ইমেইল পাঠানো।',
     '• ইউটিউব (প্রাইভেসি-বর্ধিত এমবেড) ও গুগল ফন্টস — ভিডিও ও ফন্ট দেখানো; কনটেন্ট লোডের সময় এরা আপনার আইপি ঠিকানা পেতে পারে।',
     '• হোয়াটসঅ্যাপ — শুধু আপনি সেখানে বার্তা পাঠালে।'] ] },
  { h: ['Cookies & local storage', 'কুকি ও লোকাল স্টোরেজ'], p: [
    ['Visitors: the site does not set tracking or advertising cookies. Your language, theme and text-size choices live only in your browser and are not sent to me.',
     'Owner area: the admin login uses one secure, HttpOnly session cookie that is used only to keep the owner signed in.'],
    ['ভিজিটর: সাইট ট্র্যাকিং বা বিজ্ঞাপনের কুকি সেট করে না। আপনার ভাষা, থিম ও লেখার আকারের পছন্দ শুধু আপনার ব্রাউজারে থাকে, আমার কাছে পাঠানো হয় না।',
     'মালিকের এলাকা: অ্যাডমিন লগইনে একটি নিরাপদ, HttpOnly সেশন কুকি ব্যবহৃত হয়, যা শুধু মালিককে সাইন-ইন রাখার জন্য।'] ] },
  { h: ['Retention & security', 'সংরক্ষণের সময় ও নিরাপত্তা'], p: [
    ['Booking records are kept while they are needed to run and follow up on your sessions, and for my basic records; you can ask me to delete them at any time. Data is stored in private storage, transferred over HTTPS, and the admin area is protected by a password and rate-limited sign-in. No system is perfectly secure, but I take reasonable care.'],
    ['বুকিংয়ের তথ্য আপনার সেশন পরিচালনা, ফলো-আপ ও আমার প্রাথমিক রেকর্ডের জন্য যতদিন দরকার ততদিন রাখা হয়; যেকোনো সময় মুছে ফেলতে বলতে পারেন। তথ্য প্রাইভেট স্টোরেজে থাকে, HTTPS-এ স্থানান্তরিত হয় এবং অ্যাডমিন এলাকা পাসওয়ার্ড ও সীমিত-চেষ্টার সাইন-ইনে সুরক্ষিত। কোনো ব্যবস্থাই পুরোপুরি নিরাপদ নয়, তবে আমি যুক্তিসঙ্গত যত্ন নিই।'] ] },
  { h: ['Your choices', 'আপনার সিদ্ধান্ত'], p: [
    ['You may ask to see, correct or delete the information I hold about you, or to cancel a booking, by contacting me. You can cancel any booking yourself from the link in your confirmation email.'],
    ['আমার কাছে থাকা আপনার তথ্য দেখতে, সংশোধন বা মুছতে অথবা বুকিং বাতিল করতে চাইলে যোগাযোগ করুন। নিশ্চিতকরণ ইমেইলের লিংক থেকে নিজেই বুকিং বাতিল করতে পারবেন।'] ] },
  { h: ['Children', 'শিশুদের তথ্য'], p: [
    ['Quran lessons may be for children. Bookings for a child should be made by a parent or guardian, who is responsible for the details provided.'],
    ['কুরআন শিক্ষা শিশুদের জন্যও হতে পারে। শিশুর বুকিং অভিভাবক করবেন এবং দেওয়া তথ্যের দায়িত্ব তাঁর।'] ] },
  { h: ['Changes to this policy', 'এই নীতির পরিবর্তন'], p: [
    ['If I change how I handle information, I will update this page and the date above.'],
    ['তথ্য পরিচালনার পদ্ধতি বদলালে এই পাতা ও উপরের তারিখ হালনাগাদ করব।'] ] },
];

export const LegalPage = ({ kind, lang, settings, exit, other }: { kind: LegalKind; lang: Lang; settings: SiteSettings; exit: () => void; other: () => void }) => {
  const bn = lang === 'bn';
  const sections = kind === 'terms' ? TERMS : PRIVACY;
  const Icon = kind === 'terms' ? FileText : ShieldCheck;
  const title = kind === 'terms' ? (tl('Terms & Conditions', 'শর্তাবলি')) : (tl('Privacy Policy', 'গোপনীয়তা নীতি'));
  const otherTitle = kind === 'terms' ? (tl('Privacy Policy', 'গোপনীয়তা নীতি')) : (tl('Terms & Conditions', 'শর্তাবলি'));

  useEffect(() => {
    const prev = document.title;
    document.title = `${title} | AL AMIN`;
    window.scrollTo(0, 0);
    return () => { document.title = prev; };
  }, [title]);

  return (
    <main className={`min-h-screen px-6 py-12 sm:py-16 ${fontClass(lang)}`}>
      <div className="mx-auto max-w-3xl">
        <button type="button" onClick={exit} className="mb-8 inline-flex items-center gap-2 text-sm font-bold text-fuchsia-600 hover:underline dark:text-fuchsia-300"><ArrowLeft size={16} />{tl('Back to site', 'সাইটে ফিরে যান')}</button>
        <div className="rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-xl backdrop-blur dark:border-fuchsia-500/20 dark:bg-[#12042b]/80 sm:p-10">
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-900/40"><Icon size={22} /></span>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{tl(`Last updated: ${UPDATED}`, `সর্বশেষ হালনাগাদ: ${UPDATED_BN}`, `آخر تحديث: ${UPDATED}`)}</p>

          <nav aria-label="Contents" className="mt-6 rounded-2xl border border-slate-200 p-4 dark:border-white/10">
            <ol className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              {sections.map((s, i) => (
                <li key={i}><a href={`#${kind}-${i}`} onClick={e => { e.preventDefault(); document.getElementById(`${kind}-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="text-slate-700 hover:text-fuchsia-500 dark:text-slate-300">{i + 1}. {bn ? s.h[1] : tl(s.h[0], s.h[1])}</a></li>
              ))}
            </ol>
          </nav>

          <div className="mt-8 space-y-8">
            {sections.map((s, i) => (
              <section key={i} id={`${kind}-${i}`} className="scroll-mt-24">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white"><span className="mr-2 text-fuchsia-500">{i + 1}.</span>{bn ? s.h[1] : tl(s.h[0], s.h[1])}</h2>
                <div className="mt-3 space-y-3 text-base leading-[1.8] text-slate-700 dark:text-slate-200">
                  {(bn ? s.p[1] : s.p[0].map(x => tl(x, x))).map((t, k) => <p key={k}>{t}</p>)}
                </div>
              </section>
            ))}
          </div>

          <section className="mt-10 rounded-2xl bg-fuchsia-500/10 p-5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            <h2 className="mb-1 font-display text-lg font-bold text-slate-900 dark:text-white">{tl('Questions?', 'প্রশ্ন থাকলে')}</h2>
            {tl('If anything on this page is unclear, contact me:', 'এই পাতা নিয়ে কিছু জানার থাকলে যোগাযোগ করুন:')}{' '}
            <a className="font-semibold text-fuchsia-600 hover:underline dark:text-fuchsia-300" href={`mailto:${settings.email}`}>{settings.email}</a>
            {settings.phone ? <> · <a className="font-semibold text-fuchsia-600 hover:underline dark:text-fuchsia-300" href={`tel:${settings.phone.replace(/[^\d+]/g, '')}`}>{settings.phone}</a></> : null}
          </section>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6 text-sm dark:border-white/10">
            <button type="button" onClick={other} className="font-bold text-fuchsia-600 hover:underline dark:text-fuchsia-300">{otherTitle} →</button>
            <button type="button" onClick={exit} className="rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-2 text-xs font-bold text-white hover:opacity-90">{tl('Back to home', 'হোমে ফিরুন')}</button>
          </div>
        </div>
      </div>
    </main>
  );
};
