# Hostinger-এ ডিপ্লয় করার গাইড

এই সাইট Hostinger-এর **Node.js অ্যাপ** হিসেবে পুরোপুরি চলে: ওয়েবসাইট, অ্যাডমিন ড্যাশবোর্ড, বুকিং, ব্লগ, রিভিউ, লিড সব।
সব ডেটা সার্ভারের একটা ফোল্ডারে JSON ফাইল হিসেবে থাকে (Vercel Blob লাগে না)।

> **শুধু static হোস্টিং (public_html-এ ফাইল আপলোড) চলবে না।** তাতে অ্যাডমিন, বুকিং, ব্লগ কাজ করবে না।
> Node.js অ্যাপ চালানো যায় এমন প্ল্যান লাগবে (Hostinger-এর Business বা Cloud প্ল্যানে সাধারণত থাকে; কেনার আগে hPanel-এ "Node.js" অপশন আছে কি না দেখে নিন)।

---

## ধাপ ০: আগে পুরোনো সাইট থেকে ব্যাকআপ নিন

1. এখনকার সাইটে `/#admin` খুলে লগইন করুন।
2. **Backup → Download full backup** চাপুন। একটা `portfolio-full-backup-তারিখ.json` ফাইল নামবে।
3. ফাইলটা নিরাপদ জায়গায় রাখুন। এতে আপনার পাসওয়ার্ডের হ্যাশ আর API key আছে, কাউকে দেবেন না।

> Vercel Blob স্টোর এখন `403 Forbidden` দিচ্ছে (১ নভেম্বর ২০২৬ থেকে)। সেটা ঠিক না হওয়া পর্যন্ত ব্যাকআপ নামবে না।
> আগে Vercel → **Storage** → আপনার Blob store → **Usage** দেখুন। ফ্রি সীমা শেষ হলে সীমা রিসেট হওয়া পর্যন্ত অপেক্ষা করুন বা প্ল্যান বাড়ান, তারপর ব্যাকআপ নিন।

## ধাপ ১: Hostinger-এ Node.js অ্যাপ বানান

hPanel-এ Node.js অ্যাপ যোগ করার অংশে যান (Websites → Add website → Node.js app; মেনুর নাম একটু আলাদা হতে পারে)।
GitHub থেকে `alaminbd7598/Portfolio` রিপো আর `main` ব্রাঞ্চ বেছে নিন, তারপর এই সেটিংস দিন:

| সেটিং | মান |
|---|---|
| Node.js version | 20 বা 22 |
| Build command | `npm run build:hostinger` |
| Start command | `npm start` (entry file: `server/index.mjs`) |
| Install command | `npm install` (ডিফল্ট) |

## ধাপ ২: Environment variables দিন

| নাম | মান | কেন |
|---|---|---|
| `SITE_URL` | `https://portfolio.alamin.us` | ইমেইলের লিংক, Google লগইন আর SEO পেজে ঠিক ঠিকানা যায় |
| `LOCAL_STORE_DIR` | যেমন `/home/u123456789/portfolio-data` | **ডেটার ফোল্ডার। অবশ্যই অ্যাপের ফোল্ডারের বাইরে রাখুন**, নইলে নতুন ডিপ্লয়ে ডেটা মুছে যেতে পারে। আপনার হোম ফোল্ডারের পথ hPanel-এর File Manager-এ দেখা যায়। না দিলে ডিফল্ট `~/portfolio-data` |
| `ADMIN_SETUP_KEY` | নিজের বানানো লম্বা গোপন লেখা | প্রথমবার অ্যাডমিন পাসওয়ার্ড বানাতে লাগে; সেটআপের পর মুছে দিন |

`PORT` দিতে হবে না, Hostinger নিজেই দেয়।

## ধাপ ৩: ডিপ্লয় করুন আর ডেটা ফেরত আনুন

1. Deploy চাপুন। বিল্ড শেষ হলে Hostinger যে অস্থায়ী ঠিকানা দেয় সেটা খুলুন, হোমপেজ আসা উচিত।
2. `ঠিকানা/#admin` খুলুন → `ADMIN_SETUP_KEY` আর একটা নতুন পাসওয়ার্ড দিয়ে সেটআপ করুন।
3. **Backup → Restore full backup** → ধাপ ০-এর ফাইলটা দিন → `RESTORE` লিখে নিশ্চিত করুন।
4. পেজ রিলোড হবে। এখন থেকে **পুরোনো পাসওয়ার্ড** দিয়ে লগইন করবেন (ব্যাকআপের পাসওয়ার্ডটাই ফিরে আসে)।
5. ব্লগ, প্রজেক্ট, বুকিং, রিভিউ সব আছে কি না দেখে নিন।

## ধাপ ৪: ডোমেইন Hostinger-এ আনুন

1. hPanel-এ Node.js অ্যাপের সেটিংসে `portfolio.alamin.us` ডোমেইন যোগ করুন।
2. Hostinger যে DNS রেকর্ড বলে (সাধারণত A বা CNAME), সেটা ডোমেইনের DNS-এ বসান। এখন এই সাবডোমেইন Vercel-এ আছে, তাই Vercel-এর রেকর্ডটা বদলাতে হবে।
3. Vercel প্রজেক্ট থেকে ডোমেইনটা সরিয়ে দিন, যাতে দুই জায়গায় দুই রকম সাইট না চলে।
4. SSL (https) চালু আছে কি না দেখুন। Hostinger সাধারণত নিজে থেকেই দেয়।

## ধাপ ৫: শেষ কাজ

- `ADMIN_SETUP_KEY` মুছে দিন।
- Google Meet ব্যবহার করলে: ডোমেইন একই থাকলে কিছু করতে হবে না। ডোমেইন বদলালে Google Cloud Console-এ নতুন redirect URI দিন (ড্যাশবোর্ডের "Meet / Zoom / Email" পেজে লেখা থাকে)।
- নিয়মিত (যেমন সপ্তাহে একবার) **Download full backup** করে রাখুন। চাইলে hPanel-এর ব্যাকআপেও `portfolio-data` ফোল্ডারটা যেন থাকে দেখে নিন।

## জেনে রাখুন

- অ্যাপটা **একটাই প্রসেসে** চালাবেন (cluster বা একাধিক instance নয়)। ডেটা ফাইলে লেখার সুরক্ষা এক প্রসেসের ভেতরেই কাজ করে।
- Vercel Analytics শুধু Vercel-এ চলে; Hostinger-এ ভিজিটর গোনা দেখা যাবে না। দরকার হলে Google Analytics বা Hostinger-এর নিজস্ব পরিসংখ্যান ব্যবহার করুন।
- কোড বদলালে `main`-এ পুশ করে Hostinger-এ আবার Deploy করুন। ডেটা ফোল্ডার অ্যাপের বাইরে থাকায় কিছু হারাবে না।
- নিজের কম্পিউটারে একই সার্ভার চালিয়ে দেখতে চাইলে:

```bash
npm install
npm run build:hostinger
SITE_URL=http://localhost:3000 LOCAL_STORE_DIR=./.local-store ADMIN_SETUP_KEY=test INSECURE_COOKIES=1 npm start
```
