# Hostinger-এ ডিপ্লয় করার গাইড

এই সাইট Hostinger-এর **Node.js অ্যাপ** হিসেবে পুরোপুরি চলে: ওয়েবসাইট, অ্যাডমিন ড্যাশবোর্ড, বুকিং, ব্লগ, রিভিউ, লিড সব।
সব ডেটা সার্ভারের একটা ফোল্ডারে JSON ফাইল হিসেবে থাকে। Vercel Blob বা অন্য কোনো বাইরের স্টোরেজ লাগে না।

কাজের ধারা: **Claude দিয়ে কোড বদলানো → GitHub-এ `main` ব্রাঞ্চে merge → Hostinger নিজে থেকে বিল্ড করে লাইভ করে।**

> শুধু static হোস্টিং (`public_html`-এ ফাইল আপলোড) চলবে না। তাতে অ্যাডমিন, বুকিং আর ব্লগ কাজ করবে না।
> Node.js অ্যাপ চালানো যায় এমন প্ল্যান লাগবে।

---

## ধাপ ১: GitHub থেকে Node.js অ্যাপ বানান

hPanel-এ Node.js অ্যাপ যোগ করার অংশে যান (Websites → Add website → Node.js app)।
GitHub অ্যাকাউন্ট যুক্ত করে `alaminbd7598/Portfolio` রিপো বেছে নিন, তারপর **Build configuration**-এ এই সেটিংস দিন:

| সেটিং | মান |
|---|---|
| Framework preset | **Express** (Vite নয়: Vite দিলে শুধু static ফাইল চলবে, অ্যাডমিন আর বুকিং বন্ধ থাকবে) |
| Branch | `main` |
| Node version | 24.x বা 22.x (দুটোতেই পরীক্ষা করা) |
| Root directory | `./` |
| Package manager | `npm` |
| Entry file | `server.js` |

Express preset-এ আলাদা Build command-এর ঘর নেই, দরকারও নেই।
- `npm install`-এর পর সাইট নিজে থেকেই বিল্ড হয় (`scripts/postinstall.mjs`)।
- তারপর `server.js` সার্ভার চালু করে। বিল্ড না পেলে চালুর আগে নিজেই বিল্ড করে নেয়।
- প্রতিটা নতুন ডিপ্লয়ে আবার বিল্ড হয়, তাই পুরোনো ফাইল থেকে যায় না।

## ধাপ ২: Environment variables দিন

| নাম | মান | দরকার? |
|---|---|---|
| `SITE_URL` | `https://portfolio.alamin.us` | **হ্যাঁ।** ইমেইলের লিংক, Google লগইন আর SEO পেজে ঠিক ঠিকানা যায় |
| `ADMIN_SETUP_KEY` | নিজের বানানো লম্বা গোপন লেখা (২০+ অক্ষর) | **হ্যাঁ, প্রথমবার।** অ্যাডমিন পাসওয়ার্ড বানাতে লাগে; সেটআপের পর মুছে দিন |
| `LOCAL_STORE_DIR` | যেমন `/home/u123456789/portfolio-data` | ঐচ্ছিক। না দিলে `~/portfolio-data` ব্যবহার হয়, যা অ্যাপ ফোল্ডারের বাইরে। **কখনো অ্যাপের ফোল্ডারের ভেতরে দেবেন না**, নইলে নতুন ডিপ্লয়ে ডেটা মুছে যেতে পারে |

`PORT` দিতে হবে না, Hostinger নিজেই দেয়। `BLOB_READ_WRITE_TOKEN` **দেবেন না**: থাকলে কোড আবার Vercel Blob ব্যবহার করতে চাইবে।

## ধাপ ৩: চালু করে অ্যাডমিন সেটআপ

1. Deploy চাপুন। বিল্ড শেষ হলে Hostinger যে অস্থায়ী ঠিকানা দেয় সেটা খুলুন, হোমপেজ আসা উচিত।
2. `ঠিকানা/#admin` খুলুন → `ADMIN_SETUP_KEY` আর একটা নতুন পাসওয়ার্ড দিয়ে সেটআপ করুন।
3. শুরুতে সাইট কোডে রাখা কনটেন্ট দেখাবে। পুরোনো ব্লগ, রিভিউ, বুকিং ধাপ ৬-এ ফিরে আসবে।

## ধাপ ৪: ডোমেইন Hostinger-এর অ্যাপে আনুন

`alamin.us`-এর DNS আগে থেকেই Hostinger-এ আছে (nameserver `dns-parking.com`)। এখন `portfolio` সাবডোমেইনটা Vercel-এর দিকে একটা CNAME রেকর্ড দিয়ে যুক্ত।

1. Node.js অ্যাপের সেটিংসে `portfolio.alamin.us` ডোমেইন যোগ করুন।
2. hPanel → Domains → `alamin.us` → **DNS / Nameservers**-এ `portfolio` নামের পুরোনো CNAME রেকর্ড (`…vercel-dns…`) মুছে দিন। তারপর Hostinger যে রেকর্ড বলে সেটা বসান; অনেক সময় অ্যাপে ডোমেইন যোগ করলে এটা নিজে থেকেই হয়।
3. SSL (https) চালু আছে কি না দেখুন। Hostinger সাধারণত নিজে থেকেই দেয়।
4. DNS বদলাতে কয়েক মিনিট থেকে কয়েক ঘণ্টা লাগতে পারে।

## ধাপ ৫: Vercel বন্ধ করুন

ডোমেইন Hostinger-এ চলে আসার পর:
- Vercel প্রজেক্ট থেকে `portfolio.alamin.us` ডোমেইনটা সরিয়ে দিন।
- Vercel প্রজেক্টের **Settings → Git**-এ রিপোর সংযোগ বিচ্ছিন্ন (Disconnect) করুন, যাতে প্রতিটা পুশে Vercel-এও অকারণে ডিপ্লয় না হয়।
- **Vercel প্রজেক্ট বা Blob স্টোর এখনই মুছবেন না।** পুরোনো ডেটা ওখানেই আছে (ধাপ ৬)।

## ধাপ ৬: ১ ডিসেম্বর ২০২৬-এর পর পুরোনো ডেটা ফেরত আনা

Vercel Blob স্টোরটা ফ্রি প্ল্যানের সীমা পার হওয়ায় ১ ডিসেম্বর ২০২৬ পর্যন্ত আটকে আছে। খোলার পর:

1. Vercel-এর পুরোনো ঠিকানায় (যেমন `https://alamin-portfolio-alaminbd7598.vercel.app/#admin`) পুরোনো পাসওয়ার্ড দিয়ে লগইন করুন।
2. **Backup → Download full backup** চাপুন।
3. Hostinger-এর সাইটে `/#admin` → **Backup → Restore full backup** → ফাইলটা দিন → `RESTORE` লিখে নিশ্চিত করুন।
4. পেজ রিলোড হবে। এরপর থেকে পুরোনো (Vercel-এর) পাসওয়ার্ড দিয়ে লগইন করবেন। Restore-এ নাম মিললে আগের জিনিস ফাইলের কপি দিয়ে বদলে যায়। তাই মাঝে Hostinger-এ নতুন কিছু লিখে থাকলে, Restore-এর আগে Hostinger থেকেও একটা ব্যাকআপ নিয়ে রাখুন।
5. সব ঠিক থাকলে Vercel প্রজেক্ট আর Blob স্টোর মুছে দিতে পারেন।

## নিয়মিত কাজ

- `ADMIN_SETUP_KEY` সেটআপের পর মুছে দিন।
- সপ্তাহে একবার **Download full backup** নিয়ে নিরাপদ জায়গায় রাখুন। Hostinger-এর ব্যাকআপেও `portfolio-data` ফোল্ডার থাকে কি না দেখে নিন।
- Google Meet ব্যবহার করলে: ডোমেইন একই থাকলে কিছু করতে হবে না। ডোমেইন বদলালে Google Cloud Console-এ নতুন redirect URI দিন (ড্যাশবোর্ডের "Meet / Zoom / Email" পেজে লেখা থাকে)।

## জেনে রাখুন

- অ্যাপটা **একটাই প্রসেসে** চালাবেন (cluster বা একাধিক instance নয়)। ডেটা ফাইলে লেখার সুরক্ষা এক প্রসেসের ভেতরেই কাজ করে।
- Vercel-এর মতো প্রতিটা PR-এর আলাদা টেস্ট লিংক (preview) Hostinger-এ নেই। `main`-এ merge করলেই লাইভ হয়, তাই merge-এর আগে Claude-কে দিয়ে লোকালে টেস্ট করিয়ে নিন।
- Vercel Analytics শুধু Vercel-এ চলে; Hostinger-এ ভিজিটর গোনা দেখা যাবে না। দরকার হলে Google Analytics যোগ করা যাবে।
- নিজের কম্পিউটারে একই সার্ভার চালিয়ে দেখতে চাইলে:

```bash
npm install            # বিল্ডও করে দেয়
SITE_URL=http://localhost:3000 LOCAL_STORE_DIR=./.local-store ADMIN_SETUP_KEY=test INSECURE_COOKIES=1 npm start
```
