/**
 * Markdown → safe HTML, shared by the browser (article pages) and the API (pre-rendered pages for search engines).
 * Everything is escaped; only known tags are produced.
 */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const safeUrl = (u: string) => (/^(https?:\/\/|\/(?!\/)|#|mailto:|tel:\+?\d)/i.test(u) && !/[\s"'<>`]/.test(u) ? u : '');
const ytId = (u: string) => u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&(?:amp;)?)?v=|shorts\/|embed\/|live\/))([\w-]{11})/)?.[1] || '';

const inline = (raw: string) =>
  raw.split(/(`[^`\n]+`)/).map(part => {
    if (/^`[^`]+`$/.test(part)) return `<code>${esc(part.slice(1, -1))}</code>`;
    return esc(part)
      .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, u) => (safeUrl(u) ? `<img src="${u}" alt="${alt}" loading="lazy" />` : alt))
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, u) => {
        const url = safeUrl(u);
        if (!url) return text;
        // External links open in a new tab; "noopener" only, so the site still sees where its visitors came from.
        return /^https?:/i.test(url) ? `<a href="${url}" target="_blank" rel="noopener">${text}</a>` : `<a href="${url}">${text}</a>`;
      })
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
      .replace(/~~([^~]+)~~/g, '<del>$1</del>');
  }).join('');

export const renderMarkdown = (md: string): string => {
  const ids = new Map<string, number>();
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let para: string[] = [];
  const flush = () => { if (para.length) { out.push(`<p>${para.map(inline).join('<br />')}</p>`); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trim();
    if (t.startsWith('```')) {
      flush();
      const code: string[] = [];
      while (++i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      continue;
    }
    if (!t) { flush(); continue; }
    const h = t.match(/^(#{1,4})\s+(.*)$/);
    if (h) { flush(); const n = Math.min(4, h[1].length + 1); out.push(`<h${n} id="${uniqueId(h[2], ids)}">${inline(h[2])}</h${n}>`); continue; }
    if (/^(-{3,}|\*{3,})$/.test(t)) { flush(); out.push('<hr />'); continue; }
    const yt = /^https?:\/\/\S+$/.test(t) ? ytId(t) : '';
    if (yt) { flush(); out.push(`<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/${yt}" title="YouTube video" loading="lazy" allowfullscreen allow="encrypted-media; picture-in-picture"></iframe></div>`); continue; }
    const img = t.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (img && safeUrl(img[2])) { flush(); out.push(`<figure><img src="${esc(img[2])}" alt="${esc(img[1])}" loading="lazy" />${img[1] ? `<figcaption>${esc(img[1])}</figcaption>` : ''}</figure>`); continue; }
    if (t.startsWith('>')) {
      flush();
      const q: string[] = [];
      for (; i < lines.length && lines[i].trim().startsWith('>'); i++) q.push(lines[i].trim().replace(/^>\s?/, ''));
      i--;
      out.push(`<blockquote>${q.map(inline).join('<br />')}</blockquote>`);
      continue;
    }
    // GitHub-style table: | a | b | followed by |---|---|
    if (t.startsWith('|') && /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test((lines[i + 1] || '').trim())) {
      flush();
      const cells = (row: string) => row.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const headRow = cells(t);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].trim().startsWith('|'); i++) rows.push(cells(lines[i]));
      i--;
      out.push(`<div class="table-wrap"><table><thead><tr>${headRow.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${headRow.map((_, k) => `<td>${inline(r[k] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    const ul = /^\s*[-*+]\s+/, ol = /^\s*\d+[.)]\s+/;
    if (ul.test(line) || ol.test(line)) {
      flush();
      const re = ul.test(line) ? ul : ol;
      const items: string[] = [];
      for (; i < lines.length && re.test(lines[i]); i++) items.push(`<li>${inline(lines[i].replace(re, ''))}</li>`);
      i--;
      out.push(re === ul ? `<ul>${items.join('')}</ul>` : `<ol>${items.join('')}</ol>`);
      continue;
    }
    para.push(t);
  }
  flush();
  return out.join('\n');
};

/** Plain heading text → stable anchor id (keeps Bangla letters). */
export const headingId = (text: string) =>
  text.replace(/[*_`~]|\[([^\]]+)\]\([^)]*\)/g, '$1').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'section';
const uniqueId = (text: string, seen: Map<string, number>) => {
  const base = headingId(text);
  const n = seen.get(base) || 0;
  seen.set(base, n + 1);
  return n ? `${base}-${n + 1}` : base;
};

/** The article's ## and ### headings, for a table of contents. Ids match renderMarkdown's. */
export const headingsOf = (md: string) => {
  const seen = new Map<string, number>();
  const out: { id: string; text: string; level: 2 | 3 }[] = [];
  let fence = false;
  for (const line of md.replace(/\r\n?/g, '\n').split('\n')) {
    const t = line.trim();
    if (t.startsWith('```')) { fence = !fence; continue; }
    const h = !fence && t.match(/^(#{1,4})\s+(.*)$/);
    if (!h) continue;
    const id = uniqueId(h[2], seen);
    const level = Math.min(4, h[1].length + 1);
    if (level <= 3) out.push({ id, text: h[2].replace(/[*_`~]/g, ''), level: level as 2 | 3 });
  }
  return out;
};
