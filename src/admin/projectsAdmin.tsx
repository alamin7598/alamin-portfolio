import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronsUp, ExternalLink, Eye, EyeOff, Pencil, Plus, Star, Tags, Trash2 } from 'lucide-react';
import { BiField, Card, Empty, PageHead, Pill, btnGhost, btnPrimary, input } from './ui';
import { ProjectEditor, blankProject, slug } from './editors';
import { CATEGORY_ICONS, type Project, type ProjectCategory } from '../data/siteData';
import { CategoryIcon } from '../components/categoryIcon';
import type { SiteDocT } from './pages';

type P = { doc: SiteDocT; update: (patch: Partial<SiteDocT>) => void; flash: (k: 'ok' | 'err', t: string) => void };

const iconBtn = 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-25';
const hostOf = (u: string) => { try { return new URL(u).host; } catch { return u.replace(/^https?:\/\//, ''); } };

/** Swap `id` with its neighbour among `shown` (the filtered view), keeping every other project where it is. */
const moveIn = (list: Project[], shown: Project[], id: string, dir: -1 | 1) => {
  const i = shown.findIndex(p => p.id === id);
  const other = shown[i + dir];
  if (!other) return list;
  const a = list.findIndex(p => p.id === id), b = list.findIndex(p => p.id === other.id);
  const c = [...list];
  [c[a], c[b]] = [c[b], c[a]];
  return c;
};

/* ---------- categories ---------- */
const CategoryManager = ({ cats, projects, onChange }: { cats: ProjectCategory[]; projects: Project[]; onChange: (c: ProjectCategory[]) => void }) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ProjectCategory | null>(null);
  const used = (id: string) => projects.filter(p => p.category === id).length;
  const set = (i: number, patch: Partial<ProjectCategory>) => onChange(cats.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= cats.length) return; const c = [...cats]; [c[i], c[j]] = [c[j], c[i]]; onChange(c); };
  const add = () => {
    if (!draft) return;
    const en = draft.label.en.trim();
    if (!en) return;
    let id = slug(en), n = 2;
    while (cats.some(c => c.id === id)) id = `${slug(en)}-${n++}`;
    onChange([...cats, { ...draft, id, label: { en, bn: draft.label.bn.trim() || en, ...(draft.label.ar?.trim() ? { ar: draft.label.ar.trim() } : {}) } }]);
    setDraft(null);
  };
  return (
    <Card>
      <button type="button" onClick={() => setOpen(o => !o)} className="flex w-full items-center gap-3 text-left">
        <Tags size={16} className="text-fuchsia-300" />
        <span className="font-display text-sm font-bold text-white">Categories</span>
        <span className="text-xs text-slate-500">{cats.length} · used for the filter tabs on the website</span>
        <ChevronDown size={16} className={`ml-auto text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-4 space-y-3">
          {cats.map((c, i) => (
            <div key={c.id} className="rounded-xl border border-white/10 bg-[#090226]/70 p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <select aria-label="Icon" className={`${input} !w-auto !py-1.5`} value={c.icon} onChange={e => set(i, { icon: e.target.value })}>
                  {CATEGORY_ICONS.map(x => <option key={x} value={x}>{x}</option>)}
                </select>
                <span className="text-fuchsia-300"><CategoryIcon name={c.icon} /></span>
                <span className="text-xs text-slate-500">{used(c.id)} project{used(c.id) === 1 ? '' : 's'}</span>
                <div className="ml-auto flex items-center gap-1">
                  <button type="button" className={iconBtn} title="Move up" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={15} /></button>
                  <button type="button" className={iconBtn} title="Move down" aria-label="Move down" disabled={i === cats.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></button>
                  <button type="button" className={`${iconBtn} hover:!text-red-300`} title={used(c.id) ? 'Move its projects to another category first' : 'Delete category'} aria-label="Delete category"
                    disabled={!!used(c.id) || cats.length <= 1} onClick={() => confirm(`Delete the category “${c.label.en}”?`) && onChange(cats.filter(x => x.id !== c.id))}><Trash2 size={15} /></button>
                </div>
              </div>
              <BiField label="Name" value={c.label} onChange={label => set(i, { label })} />
            </div>
          ))}
          {draft ? (
            <div className="rounded-xl border border-fuchsia-500/40 bg-[#090226]/70 p-3">
              <div className="mb-2 flex items-center gap-2">
                <select aria-label="Icon" className={`${input} !w-auto !py-1.5`} value={draft.icon} onChange={e => setDraft({ ...draft, icon: e.target.value })}>
                  {CATEGORY_ICONS.map(x => <option key={x} value={x}>{x}</option>)}
                </select>
                <span className="text-fuchsia-300"><CategoryIcon name={draft.icon} /></span>
              </div>
              <BiField label="Name (English required)" value={draft.label} onChange={label => setDraft({ ...draft, label })} />
              <div className="mt-3 flex gap-2">
                <button type="button" className={btnPrimary} disabled={!draft.label.en.trim()} onClick={add}><Plus size={14} />Add category</button>
                <button type="button" className={btnGhost} onClick={() => setDraft(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" className={btnGhost} onClick={() => setDraft({ id: '', icon: 'sparkles', label: { en: '', bn: '' } })}><Plus size={14} />New category</button>
          )}
        </div>
      )}
    </Card>
  );
};

/* ---------- projects ---------- */
export const ProjectsPage = ({ doc, update }: P) => {
  const [edit, setEdit] = useState<{ p: Project; isNew: boolean } | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const list = doc.projects;
  const cats = doc.categories;
  const catOf = (id: string) => cats.find(c => c.id === id);
  const shown = useMemo(() => (filter === 'all' ? list : list.filter(p => p.category === filter)), [list, filter]);
  const setList = (projects: Project[]) => update({ projects });
  const patch = (id: string, p: Partial<Project>) => setList(list.map(x => (x.id === id ? { ...x, ...p } : x)));

  const save = (p: Project) => {
    if (!edit) return;
    if (edit.isNew) {
      let id = p.id, n = 2;
      while (list.some(x => x.id === id)) id = `${p.id}-${n++}`;
      setList([{ ...p, id }, ...list]);
    } else {
      setList(list.map(x => (x.id === edit.p.id ? { ...p, id: edit.p.id } : x)));
    }
    setEdit(null);
  };

  const featured = list.filter(p => p.featured).length;
  const hidden = list.filter(p => !p.visible).length;

  return (
    <>
      <PageHead title="Projects" sub={`${list.length} projects · ${featured} featured${hidden ? ` · ${hidden} hidden` : ''}. The order here is the order on the website. Changes save automatically.`}
        action={<button className={btnPrimary} onClick={() => setEdit({ p: { ...blankProject(), category: cats[0]?.id || 'saas-ai' }, isNew: true })}><Plus size={14} />New project</button>} />
      <div className="space-y-4">
        <CategoryManager cats={cats} projects={list} onChange={categories => update({ categories })} />

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by category">
          {[{ id: 'all', name: 'All', n: list.length }, ...cats.map(c => ({ id: c.id, name: c.label.en, n: list.filter(p => p.category === c.id).length }))].map(t => (
            <button key={t.id} role="tab" aria-selected={filter === t.id} onClick={() => setFilter(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${filter === t.id ? 'bg-fuchsia-500/20 text-fuchsia-200' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
              {t.name} <span className="opacity-60">{t.n}</span>
            </button>
          ))}
        </div>

        {!shown.length ? <Empty>No projects in this category yet.</Empty> : (
          <ul className="space-y-2">
            {shown.map((p, i) => {
              const cat = catOf(p.category);
              return (
                <li key={p.id} className={`flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#0d0436]/70 p-2.5 pr-3 sm:flex-nowrap`}>
                  <span className="w-6 shrink-0 text-center text-xs font-semibold text-slate-500">{list.indexOf(p) + 1}</span>
                  <button type="button" onClick={() => setEdit({ p, isNew: false })} className={`h-11 w-16 shrink-0 overflow-hidden rounded-lg ${p.visible ? '' : 'opacity-40 grayscale'}`} aria-label={`Edit ${p.title.en}`}
                    style={{ backgroundImage: p.image ? undefined : `linear-gradient(135deg, ${p.accent[0]}, ${p.accent[1]})` }}>
                    {p.image && <img src={p.image} alt="" className="h-full w-full object-cover object-top" />}
                  </button>
                  <button type="button" onClick={() => setEdit({ p, isNew: false })} className="min-w-0 flex-1 text-left">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-white">{p.title.en || 'Untitled'}</span>
                      {!p.visible && <Pill tone="amber">Hidden</Pill>}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-400">
                      {cat ? <><CategoryIcon name={cat.icon} size={12} />{cat.label.en}</> : <span className="text-amber-300">No category</span>}
                      <span className="text-slate-600">·</span>
                      <span className="truncate">{p.live ? hostOf(p.live) : 'no link'}</span>
                    </div>
                  </button>
                  <div className="ml-auto flex shrink-0 items-center gap-0.5">
                    <button type="button" className={`${iconBtn} ${p.featured ? '!text-amber-300' : ''}`} title={p.featured ? 'Featured — click to remove' : 'Mark as featured'} aria-label="Featured" aria-pressed={p.featured}
                      onClick={() => patch(p.id, { featured: !p.featured })}><Star size={16} fill={p.featured ? 'currentColor' : 'none'} /></button>
                    <button type="button" className={`${iconBtn} ${p.visible ? '' : '!text-amber-300'}`} title={p.visible ? 'Visible — click to hide' : 'Hidden — click to show'} aria-label="Visible" aria-pressed={p.visible}
                      onClick={() => patch(p.id, { visible: !p.visible })}>{p.visible ? <Eye size={16} /> : <EyeOff size={16} />}</button>
                    <span className="mx-1 h-5 w-px bg-white/10" />
                    <button type="button" className={iconBtn} title="Move to top" aria-label="Move to top" disabled={i === 0}
                      onClick={() => setList([p, ...list.filter(x => x.id !== p.id)])}><ChevronsUp size={16} /></button>
                    <button type="button" className={iconBtn} title="Move up" aria-label="Up" disabled={i === 0} onClick={() => setList(moveIn(list, shown, p.id, -1))}><ArrowUp size={16} /></button>
                    <button type="button" className={iconBtn} title="Move down" aria-label="Down" disabled={i === shown.length - 1} onClick={() => setList(moveIn(list, shown, p.id, 1))}><ArrowDown size={16} /></button>
                    <span className="mx-1 h-5 w-px bg-white/10" />
                    {p.live && <a className={iconBtn} href={p.live} target="_blank" rel="noreferrer" title="Open live site" aria-label="Open live site"><ExternalLink size={15} /></a>}
                    <button type="button" className={iconBtn} title="Edit" aria-label="Edit" onClick={() => setEdit({ p, isNew: false })}><Pencil size={15} /></button>
                    <button type="button" className={`${iconBtn} hover:!bg-red-500/10 hover:!text-red-300`} title="Delete" aria-label="Delete"
                      onClick={() => confirm(`Delete “${p.title.en}”?`) && setList(list.filter(x => x.id !== p.id))}><Trash2 size={15} /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {edit && <ProjectEditor initial={edit.p} categories={cats} onSave={save} onCancel={() => setEdit(null)} />}
    </>
  );
};
