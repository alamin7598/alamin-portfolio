/**
 * What's new: one entry per merged pull request, newest first. The dashboard shows it (sidebar → version);
 * package.json "version" is always the newest entry (tests/core.test.ts checks both).
 * feature / improved → next minor version, fix → next patch (0.x until the owner calls it 1.0).
 */
export type ChangeKind = 'feature' | 'improved' | 'fix';
type Bi = { en: string; bn: string };
export type Change = { version: string; date: string; pr?: number; kind: ChangeKind; title: Bi; points: { en: string[]; bn: string[] } };

export const CHANGELOG: Change[] = [
  {
    version: '0.4.0', date: '2026-11-29', pr: 62, kind: 'feature',
    title: { en: 'Modules and What’s new', bn: 'মডিউল আর নতুন কী এসেছে' },
    points: {
      en: [
        'Settings → Profile & business → Modules: switch off bookings, teaching, billing, blog, reviews, the free guide or media. They leave the dashboard menu and the website; nothing is deleted.',
        'This page: every update of the site, with its version.',
      ],
      bn: [
        'সেটিংস → প্রোফাইল ও ব্যবসা → মডিউল: বুকিং, শিক্ষা, বিলিং, ব্লগ, রিভিউ, ফ্রি গাইড বা মিডিয়া বন্ধ করা যায়। ড্যাশবোর্ডের মেনু আর ওয়েবসাইট থেকে সরে যায়; কিছুই মোছে না।',
        'এই পেজ: সাইটের প্রতিটি আপডেট, ভার্সনসহ।',
      ],
    },
  },
  {
    version: '0.3.0', date: '2026-11-29', pr: 61, kind: 'improved',
    title: { en: 'One Settings page and a shorter menu', bn: 'এক জায়গায় সেটিংস আর ছোট মেনু' },
    points: {
      en: [
        'Settings has tabs: Profile & business, Branding, Invoices & documents, Payments, Bookings, Reminders, Website & SEO, Integrations, Security & backup.',
        'Contact details, the logo and the payment methods are set once and used by the website, invoices and bookings.',
      ],
      bn: [
        'সেটিংসে ট্যাব: প্রোফাইল ও ব্যবসা, ব্র্যান্ডিং, ইনভয়েস ও ডকুমেন্ট, পেমেন্ট, বুকিং, রিমাইন্ডার, ওয়েবসাইট ও SEO, ইন্টিগ্রেশন, নিরাপত্তা ও ব্যাকআপ।',
        'যোগাযোগের তথ্য, লোগো আর পেমেন্ট মাধ্যম একবার দিলেই ওয়েবসাইট, ইনভয়েস আর বুকিং সবখানে ব্যবহার হয়।',
      ],
    },
  },
  {
    version: '0.2.0', date: '2026-11-29', pr: 60, kind: 'feature',
    title: { en: 'Invoice languages and pay-in-advance items', bn: 'ইনভয়েসের ভাষা আর অগ্রিম পরিশোধ' },
    points: {
      en: [
        'Invoices and quotations print in English by default; English + Bangla, Bangla, English + Arabic or Arabic can be chosen.',
        'Items marked “Pay in advance” get their own total; invoices list every payment; optional add-ons are marked only until chosen.',
      ],
      bn: [
        'ইনভয়েস ও কোটেশন ডিফল্টভাবে ইংরেজিতে; English + বাংলা, বাংলা, English + আরবি বা আরবি বাছা যায়।',
        '“অগ্রিম পরিশোধ” আইটেমের আলাদা হিসাব; ইনভয়েসে প্রতিটি পেমেন্টের তালিকা; ঐচ্ছিক আইটেম বাছাই না হওয়া পর্যন্তই চিহ্নিত।',
      ],
    },
  },
  {
    version: '0.1.0', date: '2026-11-29', pr: 59, kind: 'fix',
    title: { en: 'Safer billing, bookings and sign-in', bn: 'আরও নিরাপদ বিলিং, বুকিং ও লগইন' },
    points: {
      en: [
        'Issued invoices and answered quotations keep their amounts; payments and refunds follow stricter rules.',
        'No double bookings across midnight; guests cancel only before the session; the owner cannot be locked out by others’ failed logins.',
      ],
      bn: [
        'ইস্যু করা ইনভয়েস আর উত্তর পাওয়া কোটেশনের অঙ্ক লক থাকে; পেমেন্ট ও রিফান্ডের নিয়ম আরও কড়া।',
        'মাঝরাতে একই সময়ে দুটো বুকিং হয় না; গেস্ট শুধু সেশনের আগে বাতিল করতে পারে; অন্যদের ভুল লগইনে মালিক আটকে যান না।',
      ],
    },
  },
];

export const CURRENT_VERSION = CHANGELOG[0].version;
