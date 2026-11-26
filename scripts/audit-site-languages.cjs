const { chromium } = require('playwright');
const SP = process.argv[2]; const BASE = process.env.BASE || 'https://portfolio.alamin.us';
const PAGES = ['/', '/about', '/teaching', '/services', '/projects', '/media', '/blog', '/contact', '/privacy', '/terms'];
const AR = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]+(?:[\s؀-ۿﭐ-﷿ﹰ-﻿]+)*/g;
const BN = /[ঀ-৿]+(?:[\sঀ-৿]+)*/g;
const LAT = /[A-Za-z][A-Za-z'’.-]*(?:\s+[A-Za-z][A-Za-z'’.-]*)*/g;
const OK = /^(PDF|QR|VAT|WhatsApp|Google|Meet|Zoom|Jitsi|SEO|AI|URL|API|Al Amin|Facebook|LinkedIn|GitHub|YouTube|Instagram|X|React|Next\.js|TypeScript|Tailwind CSS|Node\.js|MongoDB|Vercel|Hostinger|Canva|Adobe CC|eSkooly|n8n|Google Workspace|Office 365|IP-PBX|GPT|ChatGPT|LMS|IT|SaaS|BDT|USD|Email|Uttara|Dhaka|Bangladesh)$/i;
(async () => {
  const b = await chromium.launch(); const out = {};
  for (const lang of ['en', 'bn', 'ar']) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(l => { try { localStorage.setItem('site-lang', l); } catch {} }, lang);
    const p = await ctx.newPage(); out[lang] = {};
    for (const path of PAGES) {
      try { await p.goto(BASE + path, { waitUntil: 'networkidle', timeout: 45000 }); } catch { }
      await p.waitForTimeout(1500);
      // scroll to load lazy sections
      for (let y = 0; y < 12; y++) { await p.mouse.wheel(0, 1600); await p.waitForTimeout(150); }
      const text = await p.evaluate(() => document.body.innerText);
      const find = (re) => [...new Set((text.match(re) || []).map(s => s.trim()).filter(s => s.length > 1))];
      let issues = [];
      if (lang !== 'ar') issues.push(...find(AR).map(s => 'AR: ' + s));
      if (lang !== 'bn') issues.push(...find(BN).map(s => 'BN: ' + s));
      if (lang !== 'en') issues.push(...find(LAT).filter(s => !OK.test(s) && !/^(https?|www)/.test(s)).map(s => 'EN: ' + s));
      out[lang][path] = issues.slice(0, 80);
    }
    await ctx.close();
  }
  require('fs').writeFileSync((SP || '.') + '/audit-languages.json', JSON.stringify(out, null, 1));
  for (const l of Object.keys(out)) for (const pth of Object.keys(out[l])) console.log(l, pth, out[l][pth].length);
  await b.close();
})();
