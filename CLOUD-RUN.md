# Google Cloud Run-এ টেস্ট কপি চালানো

**লাইভ সাইট শুধু Hostinger-এ।** Google Cloud-এ যেটা চালাবেন সেটা শুধু পরীক্ষার কপি: নতুন ফিচার আগে এখানে দেখে নিয়ে তারপর Hostinger-এ নেবেন।

একই কোড, একই `Dockerfile`। কোনো কোড বদলাতে হবে না, শুধু সেটিং (environment variable) আলাদা।

## তিনটি কঠিন নিয়ম

1. **লাইভ ডাটাবেস কখনো দেবেন না।** টেস্টের জন্য আলাদা ডাটাবেস (নিচে Supabase-এর ধাপ)।
2. **`TEST_COPY=1` সবসময় দেবেন।** এতে:
   - Google-এ সাইটটা উঠবে না (`noindex`, robots.txt বন্ধ), তাই ডুপ্লিকেট কনটেন্টে SEO ক্ষতি হবে না।
   - ব্যাকআপ Restore করলেও আসল ক্লায়েন্টকে ইমেইল যাবে না, Google Meet/Zoom মিটিং তৈরি হবে না।
   - লাইভ সাইটের Google Analytics-এ টেস্টের ভিজিট গোনা হবে না।
3. **ফাইল স্টোর (`file`) নয়।** Cloud Run রিস্টার্ট হলে ডিস্ক মুছে যায়, তাই ডাটাবেস (`postgres` বা `mysql`) লাগবে।

## ধাপ ১: টেস্ট ডাটাবেস (Supabase, ফ্রি)

1. https://supabase.com → New project। পাসওয়ার্ডে শুধু অক্ষর আর সংখ্যা রাখুন।
2. Project → **Connect** → *Session pooler*-এর connection string কপি করুন, দেখতে এরকম:
   `postgresql://postgres.xxxx:PASSWORD@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`
3. টেবিল কোড নিজেই বানায় (নিজস্ব schema-তে, row-level security চালু), কিছু করতে হবে না।

## ধাপ ২: Cloud Run-এ ডিপ্লয়

### সহজ পথ: ব্রাউজার থেকে (GitHub থেকে নিজে নিজে বিল্ড)

1. https://console.cloud.google.com → নতুন প্রজেক্ট → Billing যুক্ত করুন (Cloud Run-এর ফ্রি সীমায় টেস্ট সাইটে সাধারণত খরচ হয় না)।
2. **Cloud Run → Deploy container → Service → Continuously deploy from a repository** → GitHub যুক্ত করে `alaminbd7598/Portfolio` বাছুন।
3. Branch: যে ব্রাঞ্চ পরীক্ষা করবেন (যেমন `main` বা একটা ফিচার ব্রাঞ্চ)। Build type: **Dockerfile**।
4. Region: `asia-south1` (মুম্বাই, বাংলাদেশের কাছে)। Authentication: **Allow public access**।
5. **Variables & Secrets**-এ দিন:

   | নাম | মান |
   |---|---|
   | `TEST_COPY` | `1` |
   | `DB_DRIVER` | `postgres` |
   | `DATABASE_URL` | ধাপ ১-এর connection string |
   | `ADMIN_SETUP_KEY` | নিজের বানানো একটা লম্বা কী |
   | `SITE_URL` | প্রথম ডিপ্লয়ের পর Cloud Run যে `https://….run.app` ঠিকানা দেয় সেটা, তারপর Redeploy |

   `PORT` দেবেন না, Cloud Run নিজে দেয়।
6. Create চাপুন। কয়েক মিনিট পর ঠিকানা পাবেন।

### কমান্ড লাইন থেকে (gcloud থাকলে)

```bash
gcloud run deploy portfolio-test --source . --region asia-south1 --allow-unauthenticated --set-env-vars TEST_COPY=1,DB_DRIVER=postgres,ADMIN_SETUP_KEY=YOUR_KEY --set-secrets DATABASE_URL=portfolio-test-db:latest
```

(ডাটাবেসের ঠিকানাটা আগে Secret Manager-এ `portfolio-test-db` নামে রাখুন, কমান্ডে সরাসরি লিখবেন না।)

## ধাপ ৩: টেস্ট সাইটে ডেটা আনা

1. টেস্ট ঠিকানা`/#admin` → `ADMIN_SETUP_KEY` দিয়ে পাসওয়ার্ড সেট করুন।
2. চাইলে লাইভ সাইটের ড্যাশবোর্ড → **Backup → Download full backup**, তারপর টেস্ট সাইটে **Restore full backup**। `TEST_COPY=1` থাকায় এতে কোনো ক্লায়েন্টের কাছে কিছু যাবে না।
3. পরীক্ষা শেষ হলে টেস্ট সার্ভিস বন্ধ বা মুছে দিতে পারেন; লাইভ সাইটে কোনো প্রভাব পড়ে না।

## নিজের কম্পিউটারে Docker দিয়ে

```bash
docker build -t portfolio .
```

```bash
docker run -p 8080:8080 -e TEST_COPY=1 -e DB_DRIVER=postgres -e DATABASE_URL="postgresql://…" -e ADMIN_SETUP_KEY=test portfolio
```

তারপর http://localhost:8080 খুলুন।
