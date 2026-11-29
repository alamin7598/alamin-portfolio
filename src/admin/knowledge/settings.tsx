import React, { useEffect, useState } from 'react';
import { ExternalLink, Loader2, Save } from 'lucide-react';
import { adminApi } from '../api';
import { BiField, Card, ListEditor, Toggle, btnPrimary } from '../ui';
import { useT } from '../i18n';
import { featureOn } from '../../../shared/features';
import { e3, type KnowledgeSettings, type QaCategory } from '../../../shared/knowledge';
import type { SectionProps } from '../settings/registry';
import { filled, useTx } from './shared';

/**
 * Settings → Knowledge. Each section has its own Save and sends only its own keys (the server merges them), so saving
 * one section never undoes another one's changes.
 */
const useKs = (flash: SectionProps['flash']) => {
  const [s, setS] = useState<KnowledgeSettings | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { adminApi<{ settings: KnowledgeSettings }>('kn_settings').then(r => setS(r.settings)).catch(e => flash('err', e.message)); }, [flash]);
  const set = (fn: (x: KnowledgeSettings) => KnowledgeSettings) => { setS(x => (x ? fn(x) : x)); setDirty(true); };
  const save = async (keys: (keyof KnowledgeSettings)[], ok: string) => {
    if (!s) return;
    setBusy(true);
    try {
      const patch = Object.fromEntries(keys.map(k => [k, s[k]]));
      const r = await adminApi<{ settings: KnowledgeSettings }>('kn_settings_save', { patch });
      setS(r.settings); setDirty(false); flash('ok', ok);
    } catch (e: any) { flash('err', e.message); } finally { setBusy(false); }
  };
  return { s, set, save, dirty, busy };
};

const SaveRow = ({ busy, dirty, onSave }: { busy: boolean; dirty: boolean; onSave: () => void }) => {
  const t = useT();
  return <div className="mt-5"><button className={btnPrimary} disabled={busy || !dirty} onClick={onSave}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('Save')}</button></div>;
};
const Loading = () => <Card><Loader2 className="animate-spin text-fuchsia-500" /></Card>;

/** The line under the title of each public page. */
export const KnowledgePagesSection = ({ doc, flash }: SectionProps) => {
  const t = useT();
  const { s, set, save, dirty, busy } = useKs(flash);
  if (!s) return <Loading />;
  const rows: { key: keyof KnowledgeSettings['intro']; part: string; label: string; path: string }[] = [
    { key: 'books', part: 'knowledge.books', label: t('Books page'), path: '/books' },
    { key: 'lectures', part: 'knowledge.lectures', label: t('Lectures page'), path: '/lectures' },
    { key: 'events', part: 'knowledge.events', label: t('Events page'), path: '/events' },
    { key: 'questions', part: 'knowledge.qa', label: t('Questions page'), path: '/questions' },
  ];
  const on = rows.filter(r => featureOn(doc.settings, r.part));
  return (
    <Card title={t('Page introductions')} hint={t('The line under the title of each public page. Empty = the built-in text.')}>
      <div className="space-y-5">
        {on.map(r => (
          <div key={r.key}>
            <BiField label={r.label} rows={2} value={filled(s.intro[r.key])} onChange={v => set(x => ({ ...x, intro: { ...x.intro, [r.key]: filled(v) } }))} />
            <a className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-fuchsia-600" href={r.path} target="_blank" rel="noreferrer"><ExternalLink size={12} />{r.path}</a>
          </div>
        ))}
        {!on.length && <p className="text-sm text-a-muted">{t('Switch on a part of Knowledge in the Modules Store first.')}</p>}
      </div>
      <SaveRow busy={busy} dirty={dirty} onSave={() => save(['intro'], t('Saved.'))} />
    </Card>
  );
};

/** The public "Ask a question" form and the Q&A categories. */
export const KnowledgeQaSection = ({ flash }: SectionProps) => {
  const t = useT();
  const tx = useTx();
  const { s, set, save, dirty, busy } = useKs(flash);
  if (!s) return <Loading />;
  return (
    <Card title={t('Questions & answers')} hint={t('Questions arrive privately in Knowledge → Q&A. Only the answers you publish are public, without the person’s name unless they agreed.')}>
      <div className="space-y-5">
        <Toggle checked={s.qaOpen} onChange={qaOpen => set(x => ({ ...x, qaOpen }))}>{s.qaOpen ? t('The question form is open') : t('The question form is closed')}</Toggle>
        <BiField label={t('Note above the form')} rows={2} value={filled(s.qaNote)} onChange={v => set(x => ({ ...x, qaNote: filled(v) }))} />
        <div>
          <div className="mb-2 text-sm font-semibold text-a-ink-2">{t('Categories')}</div>
          <ListEditor<QaCategory> items={s.categories} onChange={categories => set(x => ({ ...x, categories }))} addLabel={t('Add category')}
            blank={() => ({ id: '', name: e3() })} title={c => tx(c.name) || t('New category')}
            render={(c, setC) => <BiField label={t('Name')} value={filled(c.name)} onChange={v => setC({ ...c, name: filled(v) })} />} />
        </div>
      </div>
      <SaveRow busy={busy} dirty={dirty} onSave={() => save(['qaOpen', 'qaNote', 'categories'], t('Saved.'))} />
    </Card>
  );
};

/** The public "Invite me" form on /events. */
export const KnowledgeInviteSection = ({ flash }: SectionProps) => {
  const t = useT();
  const { s, set, save, dirty, busy } = useKs(flash);
  if (!s) return <Loading />;
  return (
    <Card title={t('Invitations')} hint={t('People invite you to speak with the form on /events. Requests arrive in Knowledge → Events & speaking.')}>
      <div className="space-y-5">
        <Toggle checked={s.inviteOpen} onChange={inviteOpen => set(x => ({ ...x, inviteOpen }))}>{s.inviteOpen ? t('The invitation form is open') : t('The invitation form is closed')}</Toggle>
        <BiField label={t('Note above the form')} rows={2} value={filled(s.inviteNote)} onChange={v => set(x => ({ ...x, inviteNote: filled(v) }))} />
      </div>
      <SaveRow busy={busy} dirty={dirty} onSave={() => save(['inviteOpen', 'inviteNote'], t('Saved.'))} />
    </Card>
  );
};
