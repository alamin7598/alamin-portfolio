# Blog posts to rewrite (lost with the old Vercel Blob)

**Status (27 Nov 2026):** done — all 26 were sent to the live blog as drafts (`docs/blog-posts/published-portfolio.alamin.us.log`); the owner reviews and publishes them in Dashboard → Publishing → Blog. All 26 are rewritten in English, Bangla and Arabic in `docs/blog-posts/<slug>.json`
(references checked, Quran and hadith verified with the Quran/hadith tools, covers in `public/blog/covers`).
Send them as drafts with `BLOG_API_KEY=… node scripts/publish-blog-posts.mjs` (the key is from Dashboard → Publishing → Blog →
Automatic posting). The script logs what it sent in `docs/blog-posts/published-<host>.log`, so a second run skips them.

Ask the owner before starting. Same slug, Bangla + English, verified references, free stock cover (licence noted),
Quran and hadith quotes checked with the Quran/hadith tools, never from memory. Publish through `POST /api/blog?action=publish`
without `status` so each post lands as a draft for the owner to review.

| Slug | Category |
|---|---|
| seo-basics-for-website-owners | Web Development |
| core-web-vitals-explained | Web Development |
| what-a-service-business-website-really-needs | Web Development |
| ai-images-copyright-licensing | Graphic Design |
| ai-social-media-graphics-workflow | Graphic Design |
| social-media-metrics-small-business | Digital Marketing |
| facebook-page-content-plan | Digital Marketing |
| ai-agent-security-checklist | AI |
| custom-gpt-instructions-template | AI |
| using-ai-for-content-without-losing-your-voice | AI |
| custom-gpts-give-your-business-its-own-ai-assistant | AI |
| ai-agents-for-small-businesses-where-to-start | AI |
| digital-records-management-small-organisations | Operations |
| effective-meetings-agenda-minutes | Operations |
| run-a-calmer-office-with-simple-sops | Operations |
| basic-it-security-for-small-offices-a-practical-checklist | IT Support |
| good-character-akhlaq-daily-life | Islamic Teaching |
| teaching-children-honesty-islam | Islamic Teaching |
| teaching-children-salah-at-home-gentle-practical-steps | Islamic Teaching |
| noon-sakinah-tanween-rules | Quran & Tajweed |
| common-tajweed-mistakes-bangla-speakers | Quran & Tajweed |
| learning-quran-online-how-to-make-it-work | Quran & Tajweed |
| building-a-daily-quran-habit-that-lasts | Quran & Tajweed |
| tajweed-for-beginners-where-to-start | Quran & Tajweed |
| improve-quran-recitation-voice | Quran Recitation |
| adab-of-quran-recitation | Quran Recitation |
