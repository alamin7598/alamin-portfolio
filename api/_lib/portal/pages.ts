/**
 * Server-rendered pages of the online courses (/courses, /courses/<slug>, their Markdown twins) and the student portal
 * (/portal: sign-in, the student's page, a course and its lesson player). Same look as /programs
 * (api/_lib/tutoring/publicPages.ts CSS), one <h1> per page, everything escaped, Arabic right-to-left.
 * The portal is private: noindex, never cached, never in the sitemap.
 */
import { renderMarkdown } from '../../../shared/markdown.js';
import { price } from '../landingPage.js';
import { toMarkdown } from '../agent.js';
import { CSS, fonts } from '../tutoring/publicPages.js';
import { T_LANGS, certPath, l3, programPath, type TLang } from '../../../shared/tutoring.js';
import { coursePath, coursesPath, lessonsOf, neighbours, progressOf, videoEmbed, type Course, type CourseSummary, type Enrolment, type Lesson, type PayInfo } from '../../../shared/portal.js';
import type { PortalView } from './portalData.js';
import { LANG_NAME, LOCALE, NAME, UI, type U } from './ui.js';
import { esc } from './common.js';

const jsonLd = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
const abs = (origin: string, u: string) => (!u ? '' : /^https?:\/\//i.test(u) ? u : origin + (u.startsWith('/') ? u : '/' + u));
const when = (iso: string, tz: string, l: TLang, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) => {
  try { return new Intl.DateTimeFormat(LOCALE[l], { ...opts, timeZone: tz }).format(new Date(iso)); } catch { return iso.slice(0, 16).replace('T', ' '); }
};
const day = (ymd: string, l: TLang) => (ymd ? when(`${ymd.slice(0, 10)}T12:00:00Z`, 'UTC', l, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const monthName = (ym: string, l: TLang) => when(`${ym}-15T12:00:00Z`, 'UTC', l, { month: 'long', year: 'numeric' });
const md = (s: string) => renderMarkdown(s.replace(/^(#{1,4}) /gm, (_, h: string) => `${'#'.repeat(Math.min(6, h.length + 1))} `));
const plain = (s: string) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*_>`~]/g, ' ').replace(/\s+/g, ' ').trim();
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);
const priceOf = (c: Pick<Course, 'free' | 'price' | 'currency'>, u: U) => (c.free || c.price <= 0 ? u.free : price(c.price, c.currency));
const lengthOf = (minutes: number, u: U) => (minutes >= 90 ? `${Math.round(minutes / 6) / 10} ${u.hours}` : `${minutes} ${u.minutes}`);
const lq = (l: TLang, first = true) => (l === 'en' ? '' : `${first ? '?' : '&'}lang=${l}`);

const MORE_CSS = `.bar{height:10px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden}.bar i{display:block;height:100%;background:linear-gradient(90deg,var(--p),var(--f))}
.rows{list-style:none;margin:0;padding:0;display:grid;gap:.6rem}.rows li{display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;padding:.75rem 1rem;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.rows .grow{flex:1 1 13rem;min-width:0}.rows small{color:var(--muted)}.rows .ok{color:var(--ok)}.btn.sm{padding:.5rem .9rem;font-size:.88rem;border-radius:12px}
.player{position:relative;aspect-ratio:16/9;border-radius:var(--r);overflow:hidden;border:1px solid var(--line);background:#000;margin-bottom:1rem}.player iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
audio{width:100%;margin:.5rem 0 1rem}.chips{display:flex;flex-wrap:wrap;gap:.5rem;margin:1rem 0 0}.chips a{padding:.4rem .9rem;border-radius:999px;border:1px solid var(--line);color:var(--ink2);text-decoration:none;font-size:.9rem}.chips a:hover{border-color:var(--f)}
.qr img{width:200px;max-width:100%;height:auto;background:#fff;padding:8px;border-radius:12px;display:block}.pay p{margin:.3rem 0}.pay .acct{direction:ltr;unicode-bidi:isolate;font-weight:700;color:#fff}
.top .wrap{flex-wrap:wrap}.out{background:none;border:1px solid var(--line);color:var(--ink2);border-radius:999px;padding:.3rem .8rem;font:inherit;font-size:.85rem;cursor:pointer}
.kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:.8rem}.secs{display:grid;gap:1rem}.secs h3{margin:0 0 .5rem}.lock{color:var(--muted);font-size:.85rem}
.lesson-nav{display:flex;flex-wrap:wrap;gap:.6rem;justify-content:space-between;margin-top:1rem}.done-mark{display:inline-grid;place-items:center;width:1.6rem;height:1.6rem;border-radius:999px;border:1px solid var(--line);font-size:.8rem}.done-mark.y{background:var(--ok);color:#022;border-color:var(--ok)}
.rows a.cur{outline:2px solid var(--f)}details.prev summary{color:#f0abfc;font-weight:600}h2.sm{font-size:1.25rem}`;

const head = (o: { l: TLang; title: string; desc: string; canonical: string; origin: string; image?: string; noindex?: boolean; alternates?: (l: TLang) => string; md?: string; ld?: unknown }) => `<!doctype html>
<html lang="${o.l}"${o.l === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${esc(o.title)}</title><meta name="description" content="${esc(o.desc)}" /><meta name="robots" content="${o.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />
<meta name="theme-color" content="#030014" /><link rel="canonical" href="${esc(o.canonical)}" />
${!o.noindex && o.alternates ? [...T_LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${esc(o.origin + o.alternates!(x))}" />`), `<link rel="alternate" hreflang="x-default" href="${esc(o.origin + o.alternates('en'))}" />`].join('') : ''}
${o.md ? `<link rel="alternate" type="text/markdown" href="${esc(o.md)}" />` : ''}
<link rel="icon" href="/favicon.ico" sizes="any" /><meta property="og:type" content="website" /><meta property="og:title" content="${esc(o.title)}" /><meta property="og:description" content="${esc(o.desc)}" />
<meta property="og:url" content="${esc(o.canonical)}" /><meta property="og:image" content="${esc(o.image || `${o.origin}/og-image.jpg`)}" /><meta name="twitter:card" content="summary_large_image" />
${fonts(o.l)}<style>${(CSS + MORE_CSS).replace(/\n/g, '')}</style>${o.ld ? `<script type="application/ld+json">${jsonLd(o.ld)}</script>` : ''}</head>`;

const topBar = (l: TLang, u: U, path: (x: TLang) => string, extra = '') => `<a class="skip" href="#main">${esc(u.skip)}</a><header class="top"><div class="wrap">
<a class="brand" href="/${lq(l)}"><b>AA</b><span>${esc(NAME[l])}</span></a>
<nav class="langs" aria-label="${esc(u.menu)}">${T_LANGS.map(x => `<a href="${esc(path(x))}" hreflang="${x}" lang="${x}"${x === l ? ' aria-current="page"' : ''}>${esc(LANG_NAME[x])}</a>`).join('')}</nav>${extra}</div></header>`;
const foot = (l: TLang, u: U) => `<footer><div class="wrap">© ${new Date().getUTCFullYear()} ${esc(NAME[l])} · <a href="${esc(coursesPath(l))}">${esc(u.all)}</a> · <a href="/privacy">${esc(u.privacy)}</a></div></footer>`;

/* ------------------------------------------------------------------ payment details (Settings → Payments, Bangla QR) */

/** The payment methods, the Bangla QR and bank details, always shown; "Pay online" is added next to them elsewhere. */
export const payBlock = (p: PayInfo, u: U, note = '') => `<div class="pay"><h3>${esc(u.payTitle)}</h3><p class="muted">${esc(note || u.payNote)}</p>
${p.methods.map(m => `<p><b>${esc(m.label)}:</b> <span class="acct">${esc(m.account)}</span>${m.instructions ? `<br /><small class="muted">${esc(m.instructions)}</small>` : ''}</p>`).join('')}
${p.qr ? `<figure class="qr" style="margin:.8rem 0"><img src="${esc(p.qr.image)}" alt="${esc(p.qr.label)}" width="200" height="200" loading="lazy" /><figcaption class="muted">${esc(p.qr.caption || u.scan)}</figcaption></figure>` : ''}
${p.bank.length ? `<p><b>${esc(u.bank)}</b></p>${p.bank.map(r => `<p>${r.k ? `${esc(r.k)}: ` : ''}<span class="acct">${esc(r.v)}</span></p>`).join('')}` : ''}</div>`;
const paidForm = (choices: { id: string; label: string }[], u: U, attrs: string) => `<form class="paid" ${attrs}><label>${esc(u.method)}<select name="method">${choices.map(c => `<option value="${esc(c.id)}">${esc(c.id === 'bank' ? u.bank : c.label)}</option>`).join('')}</select></label>
<label>${esc(u.tx)}<input name="txId" required minlength="4" maxlength="40" autocomplete="off" /></label><label>${esc(u.sender)}<input name="sender" maxlength="40" /></label>
<button class="btn" type="submit" data-busy="${esc(u.sending)}">${esc(u.submit)}</button><div class="formmsg" role="status" aria-live="polite"></div></form>`;

/* ------------------------------------------------------------------ public: the list */

const levelOf = (c: Pick<Course, 'level'>, u: U) => u[`lv_${c.level}` as keyof U] || '';
const langOf = (c: Pick<Course, 'language'>, u: U) => u[`lg_${c.language}` as keyof U] || '';

export const renderCourseList = (list: CourseSummary[], origin: string, l: TLang) => {
  const u = UI[l];
  const cards = list.map(c => `<a class="card item" href="${esc(coursePath(c.slug, l))}">${c.cover ? `<img src="${esc(c.cover)}" alt="" loading="lazy" width="640" height="360" />` : ''}<div class="in">
<span class="eyebrow">${esc(levelOf(c, u))}</span><h2>${esc(l3(c.title, l))}</h2>${l3(c.summary, l) ? `<p class="muted" style="margin:0">${esc(l3(c.summary, l))}</p>` : ''}
<div class="muted">${c.lessons} ${esc(u.lessons)}${c.minutes ? ` · ${esc(lengthOf(c.minutes, u))}` : ''} · ${esc(langOf(c, u))} · <b style="color:#fff">${esc(priceOf(c, u))}</b></div></div></a>`).join('');
  const ld = { '@context': 'https://schema.org', '@type': 'ItemList', name: u.courses, itemListElement: list.map((c, i) => ({ '@type': 'ListItem', position: i + 1, url: `${origin}${coursePath(c.slug)}`, name: l3(c.title) })) };
  return `${head({ l, title: `${u.courses} | ${NAME[l]}`, desc: u.coursesSub, canonical: `${origin}${coursesPath(l)}`, origin, alternates: coursesPath, md: `${origin}/courses.md`, ld })}<body>${topBar(l, u, coursesPath)}
<main id="main" class="wrap"><section class="hero"><span class="eyebrow">${esc(NAME[l])}</span><h1>${esc(u.courses)}</h1><p class="sub">${esc(u.coursesSub)}</p></section>
${list.length ? `<div class="list">${cards}</div>` : `<div class="card"><p>${esc(u.none)}</p></div>`}</main>${foot(l, u)}</body></html>`;
};

export const courseListMarkdown = (list: CourseSummary[], origin: string) => toMarkdown(origin, '/courses', 'Online courses', list.length
  ? list.map(c => `- [${l3(c.title)}](${origin}/courses/${c.slug}.md) — ${c.lessons} lessons, ${UI.en[`lv_${c.level}` as keyof U]}, ${c.free || c.price <= 0 ? 'free' : price(c.price, c.currency)}: ${l3(c.summary)}`).join('\n')
  : 'No courses are open right now.');

/* ------------------------------------------------------------------ public: one course */

export const courseJsonLd = (c: Course, origin: string, l: TLang) => {
  const url = `${origin}${coursePath(c.slug)}`;
  const minutes = lessonsOf(c).reduce((a, x) => a + x.minutes, 0);
  return {
    '@context': 'https://schema.org', '@type': 'Course', name: l3(c.title, l), description: plain(l3(c.summary, l) || l3(c.description, l)).slice(0, 500), url,
    ...(c.cover ? { image: abs(origin, c.cover) } : {}), provider: { '@type': 'Person', name: NAME.en, url: `${origin}/` }, inLanguage: c.language === 'multi' ? undefined : c.language,
    educationalLevel: UI.en[`lv_${c.level}` as keyof U], isAccessibleForFree: c.free || c.price <= 0,
    offers: [{ '@type': 'Offer', category: c.free || c.price <= 0 ? 'Free' : 'Paid', price: c.free ? 0 : (c.price / 100).toFixed(2), priceCurrency: c.free ? 'BDT' : c.currency, url, availability: 'https://schema.org/InStock' }],
    hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'Online', ...(minutes ? { courseWorkload: `PT${minutes}M` } : {}), ...(l3(c.teacher, l) ? { instructor: { '@type': 'Person', name: l3(c.teacher, l) } } : {}) },
    syllabusSections: c.sections.map(sx => ({ '@type': 'Syllabus', name: l3(sx.title, l) || UI[l].section, ...(sx.lessons.reduce((a, x) => a + x.minutes, 0) ? { timeRequired: `PT${sx.lessons.reduce((a, x) => a + x.minutes, 0)}M` } : {}) })),
  };
};

/** One lesson's media (video player, audio). */
const media = (x: Lesson, u: U, lazy = false) => {
  const v = videoEmbed(x.video);
  return `${v ? `<div class="player"><iframe ${lazy ? 'data-src' : 'src'}="${esc(v.src)}" title="${esc(l3(x.title))}" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ''}
${x.audio ? `<audio controls preload="none" src="${esc(x.audio)}">${esc(u.audioNo)}</audio>` : ''}`;
};

export type CourseView = { preview?: boolean; pay: PayInfo | null; note: string };
export const renderCourse = (c: Course, origin: string, l: TLang, v: CourseView) => {
  const u = UI[l];
  const title = l3(c.title, l);
  const summary = l3(c.summary, l);
  const path = (x: TLang) => coursePath(c.slug, x);
  const all = lessonsOf(c);
  const minutes = all.reduce((a, x) => a + x.minutes, 0);
  const paid = !c.free && c.price > 0;
  const facts = [[u.lessons, String(all.length)], ...(minutes ? [[u.length, lengthOf(minutes, u)]] : []), [u.level, levelOf(c, u)], [u.language, langOf(c, u)], [u.price, priceOf(c, u)]];
  const curriculum = c.sections.filter(sx => sx.lessons.length).map((sx, si) => `<div><h3>${esc(l3(sx.title, l) || `${u.section} ${si + 1}`)}</h3><ul class="rows">${sx.lessons.map(x => `<li><span class="grow">${esc(l3(x.title, l))}${x.minutes ? ` <small>· ${x.minutes} ${esc(u.minutes)}</small>` : ''}</span>
${x.preview && (x.video || x.audio || l3(x.notes, l)) ? `<details class="prev" style="flex-basis:100%;margin:0"><summary>▶ ${esc(u.preview)}</summary>${media(x, u, true)}${l3(x.notes, l) ? `<div class="prose">${md(l3(x.notes, l))}</div>` : ''}</details>` : `<span class="lock">🔒 ${esc(u.locked)}</span>`}</li>`).join('')}</ul></div>`).join('');
  const form = `<form id="enrol" novalidate data-slug="${esc(c.slug)}" data-lang="${l}">
<p id="me" class="muted" hidden></p><div id="who"><label>${esc(u.name)}<input name="name" required maxlength="80" autocomplete="name" /></label>
<label>${esc(u.email)}<input name="email" type="email" required maxlength="120" autocomplete="email" /></label>
<label>${esc(u.phone)}<input name="phone" type="tel" maxlength="30" autocomplete="tel" /></label></div>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
<label class="chk"><input type="checkbox" name="consent" required /> <span>${esc(u.consent)}</span></label>
<button class="btn" type="submit" data-busy="${esc(u.sending)}">${esc(paid ? u.enrolPaid : u.enrolFree)}</button><div id="enrolmsg" role="status" aria-live="polite"></div></form>`;
  const labels = { status: u.status, active: u.st_active, pending_payment: u.st_pending_payment, revoked: u.st_revoked, okActive: u.okActive, okEmailed: u.okEmailed, okLater: u.okLater, okPending: u.okPending, already: u.already,
    method: u.method, tx: u.tx, sender: u.sender, submit: u.submit, submitted: u.submitted, payOnline: u.payOnline, or: u.or, receipt: u.receipt, openPortal: u.openPortal, signedAs: u.signedAs, fail: u.fail, bank: u.bank };
  return `${head({ l, title: `${clip(title, 60)} | ${NAME[l]}`, desc: clip(summary || plain(l3(c.description, l)) || title, 160), canonical: `${origin}${path(l)}`, origin, image: c.cover ? abs(origin, c.cover) : undefined, noindex: v.preview || c.status !== 'published', alternates: path, md: `${origin}/courses/${c.slug}.md`, ld: courseJsonLd(c, origin, l) })}
<body>${topBar(l, u, path)}<main id="main" class="wrap">
<section class="hero"><span class="eyebrow">${esc(u.courses)}</span><h1>${esc(title)}</h1>${summary ? `<p class="sub">${esc(summary)}</p>` : ''}
<div class="facts">${facts.map(([k, val]) => `<div class="fact"><span>${esc(k)}</span><b><bdi>${esc(val)}</bdi></b></div>`).join('')}</div><a class="btn" href="#enrol-box">${esc(paid ? u.enrolPaid : u.enrolFree)}</a></section>
<div class="grid"><div>
${c.cover ? `<div class="cover"><img src="${esc(c.cover)}" alt="${esc(title)}" width="1280" height="640" fetchpriority="high" /></div>` : ''}
<div id="mine" class="card" hidden data-labels="${esc(JSON.stringify(labels))}"></div>
${l3(c.description, l) ? `<article class="card prose"><h2>${esc(u.about)}</h2>${md(l3(c.description, l))}</article>` : ''}
${curriculum ? `<section class="card"><h2>${esc(u.curriculum)}</h2><div class="secs">${curriculum}</div></section>` : ''}
${l3(c.teacher, l) ? `<section class="card"><h3>${esc(u.teacher)}</h3><p>${esc(l3(c.teacher, l))}</p></section>` : ''}
</div><aside class="side" id="enrol-box"><div class="card"><h2>${esc(u.enrolTitle)}</h2><div class="price"><bdi>${esc(priceOf(c, u))}</bdi></div>${form}</div></aside></div></main>
${paid && v.pay ? `<template id="paytpl">${payBlock(v.pay, u, v.note)}</template><template id="paidtpl">${paidForm(payChoicesOf(v.pay), u, '')}</template>` : ''}
${foot(l, u)}<script>${COURSE_SCRIPT.replace(/\n\s*/g, '\n')}</script></body></html>`;
};
const payChoicesOf = (p: PayInfo) => [...p.methods.map(m => ({ id: m.id, label: m.label })), ...(p.qr ? [{ id: 'qr', label: p.qr.label }] : []), ...(p.bank.length ? [{ id: 'bank', label: 'Bank transfer' }] : [])];

/** The course page's script: preview players load only when opened; the form; the enrolling person's status (?e=). */
const COURSE_SCRIPT = `(function(){
var $=function(s,r){return (r||document).querySelector(s)};
document.querySelectorAll('details.prev').forEach(function(d){d.addEventListener('toggle',function(){var f=d.querySelector('iframe[data-src]');if(f&&d.open&&!f.src)f.src=f.getAttribute('data-src')})});
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var post=function(a,b){return fetch('/api/blog?action='+a,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'portal'},body:JSON.stringify(b)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Error');return j})})};
var mine=$('#mine');var L=JSON.parse(mine.getAttribute('data-labels'));var f=$('#enrol');var who=$('#who');var me=$('#me');
fetch('/api/blog?action=portal_me',{credentials:'same-origin'}).then(function(r){return r.ok?r.json():{}}).then(function(j){if(j&&j.name){me.textContent=L.signedAs+' '+j.name;me.hidden=false;who.hidden=true;who.querySelectorAll('input').forEach(function(i){i.required=false});f.setAttribute('data-me','1')}}).catch(function(){});
function show(tok){fetch('/api/blog?action=course_enrolment&token='+encodeURIComponent(tok)).then(function(r){return r.ok?r.json():null}).then(function(j){if(!j)return;var g=j.enrolment;var cls=g.status==='active'?'b-ok':g.status==='revoked'?'b-bad':'b-warn';
var h='<h2>'+esc(L.status)+'</h2><p><b>'+esc(g.name)+'</b> · <span class="badge '+cls+'">'+esc(L[g.status]||g.status)+'</span></p>';
if(g.status==='active'){h+=g.portal?'<p><a class="btn" href="'+esc(g.portal)+'">'+esc(L.openPortal)+'</a></p>':'<p class="msg ok">'+esc(g.emailed?L.okEmailed:L.okLater)+'</p>'}
if(g.payment){h+='<p class="muted">'+esc(g.payment.amount)+(g.payment.receipt?' · '+(g.payment.receiptLink?'<a href="'+esc(g.payment.receiptLink)+'" target="_blank" rel="noopener">'+esc(L.receipt)+' '+esc(g.payment.receipt)+'</a>':esc(L.receipt)+' '+esc(g.payment.receipt)):'')+'</p>'}
mine.innerHTML=h;
if(g.pay){var t=$('#paytpl');var p=$('#paidtpl');if(t)mine.appendChild(t.content.cloneNode(true));
if(g.pay.online){var b=document.createElement('p');b.innerHTML='<button class="btn" type="button" id="online">'+esc(L.payOnline)+'</button> <span class="muted">'+esc(L.or)+'</span>';mine.appendChild(b);$('#online').addEventListener('click',function(){post('course_checkout',{token:tok}).then(function(x){if(x.url)location.href=x.url}).catch(function(x){alert(x.message)})})}
if(p){mine.appendChild(p.content.cloneNode(true));var pf=mine.querySelector('form.paid');pf.addEventListener('submit',function(e){e.preventDefault();if(!pf.reportValidity())return;var d=Object.fromEntries(new FormData(pf));d.token=tok;post('course_pay',d).then(function(){show(tok)}).catch(function(x){pf.querySelector('.formmsg').innerHTML='<p class="msg bad">'+esc(x.message)+'</p>'})})}}
else if(g.status==='pending_payment'&&g.payment&&g.payment.txId)mine.insertAdjacentHTML('beforeend','<p class="msg ok">'+esc(L.submitted)+'</p>');
mine.hidden=false;if(location.hash!=='#enrol-box')mine.scrollIntoView({behavior:'smooth',block:'start'})})}
var token=new URLSearchParams(location.search).get('e');if(token)show(token);
f.addEventListener('submit',function(e){e.preventDefault();var m=$('#enrolmsg');if(!f.reportValidity())return;var b=f.querySelector('button');var label=b.textContent;b.disabled=true;b.textContent=b.getAttribute('data-busy');
var d=Object.fromEntries(new FormData(f));d.slug=f.getAttribute('data-slug');d.lang=f.getAttribute('data-lang');d.consent=!!d.consent;
post('course_enrol',d).then(function(j){m.innerHTML='<p class="msg '+(j.status==='active'?'ok':'warn')+'">'+esc(j.message)+'</p>';if(j.token){var u=new URL(location.href);u.searchParams.set('e',j.token);history.replaceState(null,'',u);show(j.token)}})
.catch(function(x){m.innerHTML='<p class="msg bad">'+esc(x.message||L.fail)+'</p>'}).finally(function(){b.disabled=false;b.textContent=label})});
})();`;

export const courseMarkdown = (c: Course, origin: string) => {
  const u = UI.en;
  const all = lessonsOf(c);
  const body = [
    l3(c.summary) ? `> ${l3(c.summary)}` : '',
    `- Fee: ${priceOf(c, u)}\n- Lessons: ${all.length}${all.some(x => x.minutes) ? `\n- Length: ${lengthOf(all.reduce((a, x) => a + x.minutes, 0), u)}` : ''}\n- Level: ${levelOf(c, u)}\n- Language: ${langOf(c, u)}${l3(c.teacher) ? `\n- Teacher: ${l3(c.teacher)}` : ''}`,
    l3(c.description) ? `## About\n\n${l3(c.description)}` : '',
    c.sections.length ? `## Curriculum\n\n${c.sections.map((sx, i) => `### ${l3(sx.title) || `Section ${i + 1}`}\n\n${sx.lessons.map(x => `- ${l3(x.title)}${x.minutes ? ` (${x.minutes} min)` : ''}${x.preview ? ' — free preview' : ''}`).join('\n')}`).join('\n\n')}` : '',
    `Enrol on the web page: ${origin}${coursePath(c.slug)}`,
  ].filter(Boolean).join('\n\n');
  return toMarkdown(origin, coursePath(c.slug), l3(c.title), body);
};

export const courseNotFound = (origin: string, l: TLang) => {
  const u = UI[l];
  return `${head({ l, title: `${u.notFound} | ${NAME[l]}`, desc: u.none, canonical: `${origin}/courses`, origin, noindex: true })}<body>${topBar(l, u, coursesPath)}
<main id="main" class="wrap"><section class="hero"><h1>${esc(u.courses)}</h1><p class="sub">${esc(u.notFound)}</p><a class="btn" href="${esc(coursesPath(l))}">${esc(u.all)}</a></section></main>${foot(l, u)}</body></html>`;
};

/* ------------------------------------------------------------------ the portal */

const portalPath = (l: TLang, q = '') => `/portal${q ? `?${q}${lq(l, false)}` : lq(l)}`;
const signOut = (u: U) => `<button class="out" type="button" data-signout>${esc(u.signOut)}</button>`;

/** The portal's script: sign-in by code, sign out, switching student, "I have paid", "Pay online", lesson progress. */
const PORTAL_SCRIPT = `(function(){
var $=function(s,r){return (r||document).querySelector(s)};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var post=function(a,b){return fetch('/api/blog?action='+a,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'portal'},body:JSON.stringify(b||{})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Error');return j})})};
var busy=function(b,on){if(!b)return;if(on){b.setAttribute('data-label',b.textContent);b.disabled=true;if(b.getAttribute('data-busy'))b.textContent=b.getAttribute('data-busy')}else{b.disabled=false;if(b.getAttribute('data-label'))b.textContent=b.getAttribute('data-label')}};
var msg=function(f,t,ok){var m=f.querySelector('.formmsg');if(m)m.innerHTML='<p class="msg '+(ok?'ok':'bad')+'">'+esc(t)+'</p>'};
document.querySelectorAll('[data-signout]').forEach(function(b){b.addEventListener('click',function(){post('portal_logout').then(function(){location.href=location.pathname+location.search.replace(/([?&])(c|l)=[^&]*/g,'$1')})})});
var sw=$('#switch');if(sw)sw.addEventListener('change',function(){post('portal_switch',{id:sw.value}).then(function(){location.reload()})});
var cf=$('#codeform');if(cf){var step2=$('#codestep');cf.addEventListener('submit',function(e){e.preventDefault();if(!cf.reportValidity())return;var b=cf.querySelector('button[type=submit]:not([hidden])');busy(b,true);var d=Object.fromEntries(new FormData(cf));d.lang=document.documentElement.lang;
if(step2.hidden){post('portal_code',d).then(function(j){msg(cf,j.message,true);step2.hidden=false;step2.querySelector('input').required=true;cf.querySelector('[name=email]').readOnly=true;cf.querySelector('#sendbtn').hidden=true;cf.querySelector('#verifybtn').hidden=false}).catch(function(x){msg(cf,x.message)}).finally(function(){busy(b,false)})}
else post('portal_login',d).then(function(){location.reload()}).catch(function(x){msg(cf,x.message);busy(b,false)})})}
document.querySelectorAll('form.paid[data-key]').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault();if(!f.reportValidity())return;var b=f.querySelector('button');busy(b,true);var d=Object.fromEntries(new FormData(f));d.key=f.getAttribute('data-key');
post('portal_fee_paid',d).then(function(){location.hash='fees';location.reload()}).catch(function(x){msg(f,x.message);busy(b,false)})})});
document.querySelectorAll('[data-online]').forEach(function(b){b.addEventListener('click',function(){busy(b,true);post('portal_fee_checkout',{key:b.getAttribute('data-online')}).then(function(j){if(j.url)location.href=j.url;else busy(b,false)}).catch(function(x){alert(x.message);busy(b,false)})})});
var ls=$('#lesson');if(ls){var c=ls.getAttribute('data-course'),l=ls.getAttribute('data-lesson');post('portal_progress',{courseId:c,lessonId:l}).catch(function(){});
var mk=$('#markdone');if(mk)mk.addEventListener('click',function(){var done=mk.getAttribute('data-done')!=='1';busy(mk,true);post('portal_progress',{courseId:c,lessonId:l,done:done}).then(function(){var n=mk.getAttribute('data-next');if(done&&n)location.href=n;else location.reload()}).catch(function(x){alert(x.message);busy(mk,false)})})}
})();`;

const portalShell = (l: TLang, title: string, origin: string, body: string, path: (x: TLang) => string, signedIn: boolean) => {
  const u = UI[l];
  return `${head({ l, title: `${title} | ${NAME[l]}`, desc: u.portalSub, canonical: `${origin}/portal`, origin, noindex: true })}<body>${topBar(l, u, path, signedIn ? signOut(u) : '')}
<main id="main" class="wrap">${body}</main>${foot(l, u)}<script>${PORTAL_SCRIPT.replace(/\n\s*/g, '\n')}</script></body></html>`;
};

export const renderPortalSignIn = (origin: string, l: TLang, o: { codes: boolean; badLink?: boolean }) => {
  const u = UI[l];
  const body = `<section class="hero"><span class="eyebrow">${esc(u.portal)}</span><h1>${esc(u.signInTitle)}</h1><p class="sub">${esc(u.portalSub)}</p></section>
${o.badLink ? `<p class="msg bad">${esc(u.badLink)}</p>` : ''}<div class="grid"><div class="card"><p>${esc(u.signInLink)}</p></div>
${o.codes ? `<div class="card"><h2 class="sm">${esc(u.signInCode)}</h2><form id="codeform" novalidate><label>${esc(u.email)}<input name="email" type="email" required maxlength="120" autocomplete="email" /></label>
<div id="codestep" hidden><label>${esc(u.code)}<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" /></label></div>
<button class="btn" type="submit" id="sendbtn" data-busy="${esc(u.sending)}">${esc(u.sendCode)}</button><button class="btn" type="submit" id="verifybtn" hidden data-busy="${esc(u.sending)}">${esc(u.verify)}</button>
<div class="formmsg" role="status" aria-live="polite"></div></form></div>` : ''}</div>`;
  return portalShell(l, u.signInTitle, origin, body, x => portalPath(x), false);
};

const FEE_TONE: Record<string, string> = { paid: 'b-ok', partial: 'b-warn', upcoming: 'b-warn', due: 'b-warn', overdue: 'b-bad' };

export const renderPortal = (v: PortalView, origin: string, l: TLang) => {
  const u = UI[l];
  const st = v.student;
  const money = (minor: number, cur: string) => `<bdi>${esc(price(minor, cur))}</bdi>`;
  const nav = [['profile', u.profile], ...(v.show.classes ? [['classes', u.classes]] : []), ...(v.show.courses ? [['courses', u.myCourses]] : []), ...(v.show.fees ? [['fees', u.fees]] : []),
    ...(v.show.attendance ? [['attendance', u.attendance]] : []), ...(v.show.certificates ? [['certificates', u.certificates]] : []), ...(v.show.programs ? [['programs', u.programs]] : [])];
  const status = st.status === 'paused' ? u.s_paused : st.status === 'left' || st.status === 'dropped' ? u.s_left : u.s_active;
  const sections: string[] = [];
  sections.push(`<section class="card" id="profile"><h2>${esc(u.profile)}</h2><div class="kv">${[[u.name, st.name], [u.email, st.email], [u.phone.replace(/ \(.*\)$/, ''), st.phone], [u.guardian, st.guardian || ''], [u.plan, st.plan], [u.studentStatus, status], [u.since, st.startedAt ? day(st.startedAt, l) : '']]
    .filter(([, x]) => x).map(([k, x]) => `<div class="fact"><span>${esc(k)}</span><b><bdi>${esc(x)}</bdi></b></div>`).join('')}</div></section>`);
  if (v.show.classes) sections.push(`<section class="card" id="classes"><h2>${esc(u.classes)}</h2>${v.classes.length ? `<ul class="rows">${v.classes.map(c => `<li><span class="grow"><b>${esc(when(c.start, v.tz, l))}</b><br /><small>${esc(typeof c.title === 'string' ? c.title : l3(c.title, l))} · ${esc(c.kind === 'class' ? u.regular : c.kind === 'booking' ? u.booked : u.session)} · ${c.minutes} ${esc(u.minutes)}</small></span>${c.link ? `<a class="btn sm" href="${esc(c.link)}" target="_blank" rel="noopener">${esc(u.join)}</a>` : ''}</li>`).join('')}</ul>` : `<p class="muted">${esc(u.noClasses)}</p>`}</section>`);
  if (v.show.courses) sections.push(`<section class="card" id="courses"><h2>${esc(u.myCourses)}</h2>${v.courses.length ? `<ul class="rows">${v.courses.map(c => `<li><span class="grow"><b>${esc(l3(c.title, l))}</b><br /><small>${c.status === 'pending_payment' ? esc(u.st_pending_payment) : `${c.done}/${c.total} ${esc(u.lessonsDone)}${c.completedAt ? ` · ${esc(u.completed)}` : ''}`}${c.receipt ? ` · ${c.receiptLink ? `<a href="${esc(c.receiptLink)}" target="_blank" rel="noopener">${esc(u.receipt)} ${esc(c.receipt)}</a>` : `${esc(u.receipt)} ${esc(c.receipt)}`}` : ''}</small>
${c.status === 'active' ? `<span class="bar" role="progressbar" aria-valuenow="${c.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(u.progress)}" style="display:block;margin-top:.5rem"><i style="width:${c.pct}%"></i></span>` : ''}</span>
${c.certNumber ? `<a class="btn sm ghost" href="${esc(certPath(c.certNumber))}${lq(l)}">${esc(u.certificate)}</a>` : ''}${c.status === 'active' ? `<a class="btn sm" href="${esc(portalPath(l, `c=${c.id}`))}">${esc(c.done ? u.continue : u.start)}</a>` : c.status === 'pending_payment' ? `<a class="btn sm ghost" href="${esc(coursePath(c.slug, l))}">${esc(u.payTitle)}</a>` : ''}</li>`).join('')}</ul>` : `<p class="muted">${esc(u.noCourses)}</p>`}<p><a href="${esc(coursesPath(l))}">${esc(u.browse)} →</a></p></section>`);
  if (v.show.fees) {
    const open = v.fees.filter(f => f.balance > 0);
    const rows = v.fees.map(f => `<li><span class="grow"><b>${esc(monthName(f.month, l))}</b> <span class="badge ${FEE_TONE[f.status] || 'b-warn'}">${esc(u[`f_${f.status}` as keyof U])}</span><br />
<small>${esc(u.due)} ${money(f.amount, f.currency)} · ${esc(u.paid)} ${money(f.paid, f.currency)}${f.balance > 0 ? ` · ${esc(u.balance)} ${money(f.balance, f.currency)} · ${esc(u.dueOn)} ${esc(day(f.dueDate, l))}` : ''}</small>
${f.receipts.length ? `<br /><small>${f.receipts.map(r => `<a href="${esc(r.link)}" target="_blank" rel="noopener">${esc(u.receipt)} ${esc(r.number)}</a>`).join(' · ')}${f.invoiceLink ? ` · <a href="${esc(f.invoiceLink)}" target="_blank" rel="noopener">${esc(u.invoice)}</a>` : ''}</small>` : ''}
${f.claim && f.balance > 0 && f.claim.status !== 'verified' ? `<br /><small class="${f.claim.status === 'rejected' ? '' : 'ok'}">${esc(f.claim.status === 'pending' ? u.claimPending : u.claimRejected)}${f.claim.reason ? `: ${esc(f.claim.reason)}` : ''} (${esc(f.claim.method)} · ${esc(f.claim.txId)})</small>` : ''}</span>
${f.balance > 0 && v.pay && f.claim?.status !== 'pending' ? `<span>${v.pay.online ? `<button class="btn sm" type="button" data-online="${esc(f.key)}" data-busy="${esc(u.sending)}">${esc(u.payOnline)}</button> ` : ''}</span>
<details style="flex-basis:100%;margin:0"><summary>${esc(u.submit)}</summary>${paidForm(v.pay.choices, u, `data-key="${esc(f.key)}"`)}</details>` : ''}</li>`).join('');
    sections.push(`<section class="card" id="fees"><h2>${esc(u.fees)}</h2>${v.fees.length ? `<ul class="rows">${rows}</ul>` : `<p class="muted">${esc(u.noFees)}</p>`}
${open.length && v.pay ? `<div style="margin-top:1rem">${payBlock(v.pay, u)}</div>` : ''}</section>`);
  }
  if (v.show.attendance) sections.push(`<section class="card" id="attendance"><h2>${esc(u.attendance)}</h2>${v.attendance.length ? `<ul class="rows">${v.attendance.map(a => `<li><span class="grow"><b>${esc(monthName(a.month, l))}</b><br /><small>${esc(u.present)} ${a.summary.present} · ${esc(u.late)} ${a.summary.late} · ${esc(u.absent)} ${a.summary.absent} · ${esc(u.excused)} ${a.summary.excused}</small></span><b>${a.summary.rate}%</b></li>`).join('')}</ul>` : `<p class="muted">${esc(u.noAttendance)}</p>`}</section>`);
  if (v.show.certificates) sections.push(`<section class="card" id="certificates"><h2>${esc(u.certificates)}</h2>${v.certificates.length ? `<ul class="rows">${v.certificates.map(c => `<li><span class="grow"><b>${esc(l3(c.course, l))}</b><br /><small><bdi>${esc(c.number)}</bdi> · ${esc(day(c.issuedOn, l))}</small></span><a class="btn sm ghost" href="${esc(certPath(c.number))}${lq(l)}">${esc(u.view)}</a></li>`).join('')}</ul>` : `<p class="muted">${esc(u.noCerts)}</p>`}</section>`);
  if (v.show.programs) sections.push(`<section class="card" id="programs"><h2>${esc(u.programs)}</h2>${v.programs.length ? `<ul class="rows">${v.programs.map(p => `<li><span class="grow"><a href="${esc(programPath(p.slug, l))}"><b>${esc(l3(p.title, l))}</b></a><br /><small>${esc(u[`p_${p.status}` as keyof U] || p.status)}${p.start ? ` · ${esc(u.starts)} ${esc(when(p.start, v.tz, l))}` : ''}${p.receipt ? ` · ${esc(u.receipt)} ${esc(p.receipt)}` : ''}</small></span>${p.join ? `<a class="btn sm" href="${esc(p.join)}" target="_blank" rel="noopener">${esc(u.join)}</a>` : ''}</li>`).join('')}</ul>` : `<p class="muted">${esc(u.noPrograms)}</p>`}</section>`);
  const switcher = v.others.length ? `<label style="max-width:20rem;margin-top:1rem">${esc(u.switchTo)}<select id="switch"><option value="${esc(st.id)}" selected>${esc(st.name)}</option>${v.others.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label>` : '';
  const body = `<section class="hero"><span class="eyebrow">${esc(u.portal)}</span><h1>${esc(u.hello)}, ${esc(st.name)}</h1><p class="sub">${esc(u.portalSub)}</p>${switcher}
<nav class="chips" aria-label="${esc(u.portal)}">${nav.map(([id, t]) => `<a href="#${id}">${esc(t)}</a>`).join('')}</nav></section><div style="display:grid;gap:1.5rem;padding-bottom:2rem">${sections.join('')}</div>`;
  return portalShell(l, u.portal, origin, body, x => portalPath(x), true);
};

/** A course inside the portal: its lessons with what is done, and the "Continue" button. */
export const renderPortalCourse = (c: Course, e: Enrolment, origin: string, l: TLang, resume: string) => {
  const u = UI[l];
  const p = progressOf(c, e);
  const done = new Set(e.done);
  const link = (id: string) => portalPath(l, `c=${c.id}&l=${id}`);
  const body = `<p style="margin-top:1.5rem"><a href="${esc(portalPath(l))}#courses">← ${esc(u.back)}</a></p><section class="hero" style="padding-top:1rem"><span class="eyebrow">${esc(u.myCourses)}</span><h1>${esc(l3(c.title, l))}</h1>
<p class="muted">${esc(u.progress)}: ${p.done}/${p.total} ${esc(u.lessonsDone)} (${p.pct}%)</p><span class="bar" role="progressbar" aria-valuenow="${p.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(u.progress)}" style="display:block;max-width:30rem"><i style="width:${p.pct}%"></i></span>
${e.completedAt ? `<p class="msg ok" style="margin-top:1rem">${esc(u.courseDone)}${e.certNumber ? ` <a href="${esc(certPath(e.certNumber))}${lq(l)}">${esc(u.certificate)} ${esc(e.certNumber)}</a>` : ''}</p>` : ''}
${resume ? `<p style="margin-top:1rem"><a class="btn" href="${esc(link(resume))}">${esc(p.done ? u.continue : u.start)}</a></p>` : ''}</section>
<section class="card"><h2>${esc(u.curriculum)}</h2><div class="secs">${c.sections.filter(sx => sx.lessons.length).map((sx, si) => `<div><h3>${esc(l3(sx.title, l) || `${u.section} ${si + 1}`)}</h3><ul class="rows">${sx.lessons.map(x => `<li><span class="done-mark${done.has(x.id) ? ' y' : ''}" aria-label="${esc(done.has(x.id) ? u.done : '')}">${done.has(x.id) ? '✓' : ''}</span><a class="grow" href="${esc(link(x.id))}">${esc(l3(x.title, l))}</a>${x.minutes ? `<small>${x.minutes} ${esc(u.minutes)}</small>` : ''}</li>`).join('')}</ul></div>`).join('')}</div></section><div style="height:2rem"></div>`;
  return portalShell(l, l3(c.title, l), origin, body, x => portalPath(x, `c=${c.id}`), true);
};

/** The lesson player: video or audio, notes, attachment, previous / next, mark as complete. */
export const renderLesson = (c: Course, e: Enrolment, x: Lesson, origin: string, l: TLang) => {
  const u = UI[l];
  const nb = neighbours(c, x.id);
  const isDone = e.done.includes(x.id);
  const link = (id: string) => portalPath(l, `c=${c.id}&l=${id}`);
  const notes = l3(x.notes, l);
  const body = `<p style="margin-top:1.5rem"><a href="${esc(portalPath(l, `c=${c.id}`))}">← ${esc(l3(c.title, l))}</a></p>
<section id="lesson" data-course="${esc(c.id)}" data-lesson="${esc(x.id)}" style="padding-top:.5rem"><span class="eyebrow">${esc(u.lessonOf)} ${nb.index + 1} ${esc(u.of)} ${nb.total}</span><h1>${esc(l3(x.title, l))}</h1>
${media(x, u)}${notes ? `<article class="card prose"><h2 class="sm">${esc(u.notes)}</h2>${md(notes)}</article>` : ''}
${x.attachment.url ? `<p style="margin-top:1rem">📎 ${esc(u.attachment)}: <a href="${esc(x.attachment.url)}" target="_blank" rel="noopener">${esc(x.attachment.label || u.download)}</a></p>` : ''}
<div class="lesson-nav">${nb.prev ? `<a class="btn ghost" href="${esc(link(nb.prev.id))}">← ${esc(u.prev)}</a>` : '<span></span>'}
<button class="btn${isDone ? ' ghost' : ''}" type="button" id="markdone" data-done="${isDone ? '1' : '0'}" data-next="${nb.next ? esc(link(nb.next.id)) : ''}" data-busy="${esc(u.sending)}">${esc(isDone ? `✓ ${u.done} · ${u.markUndone}` : u.markDone)}</button>
${nb.next ? `<a class="btn ghost" href="${esc(link(nb.next.id))}">${esc(u.next)} →</a>` : '<span></span>'}</div></section><div style="height:2rem"></div>`;
  return portalShell(l, l3(x.title, l), origin, body, y => portalPath(y, `c=${c.id}&l=${x.id}`), true);
};
