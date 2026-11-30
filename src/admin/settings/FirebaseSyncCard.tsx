import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Cloud, CloudUpload, Database, Loader2, LogIn, LogOut, RefreshCw, RotateCcw, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { auth, firebaseProjectInfo, googleProvider } from '../../lib/firebase';
import {
  deleteCloudBackup,
  listCloudBackups,
  publishSiteToFirestore,
  saveCloudBackupToFirestore,
  type CloudBackupRecord,
} from '../../lib/firebaseSync';
import { Card, btnGhost, btnPrimary, input, label } from '../ui';
import { useT, type AdminLang } from '../i18n';
import { CURRENT_VERSION } from '../../../shared/changelog';
import type { SiteDocT } from '../pages';

type CopyKey =
  | 'title'
  | 'subtitle'
  | 'signIn'
  | 'signOut'
  | 'signedInAs'
  | 'notSignedIn'
  | 'publishLive'
  | 'publishHint'
  | 'snapshotLabel'
  | 'snapshotPlaceholder'
  | 'saveSnapshot'
  | 'snapshotsTitle'
  | 'refresh'
  | 'noSnapshots'
  | 'restore'
  | 'delete'
  | 'confirmDelete'
  | 'cancel'
  | 'publishedOk'
  | 'savedOk'
  | 'restoredOk'
  | 'deletedOk'
  | 'authHint';

const COPY: Record<CopyKey, Record<AdminLang, string>> = {
  title: {
    en: 'Google Cloud Sync (Firebase Firestore)',
    bn: 'Google Cloud Sync (Firebase Firestore)',
    ar: 'المزامنة السحابية (Firebase Firestore)',
  },
  subtitle: {
    en: 'Keep a live cloud copy of your portfolio configuration and versioned snapshots in Google Firebase Firestore. Works alongside Hostinger, Vercel, and local backups.',
    bn: 'আপনার পোর্টফোলিও কনফিগারেশনের লাইভ কপি এবং ক্লাউড ব্যাকআপ স্ন্যাপশট Google Firebase Firestore-এ সংরক্ষণ করুন। Hostinger, Vercel ও লোকাল ব্যাকআপের পাশাপাশি কাজ করে।',
    ar: 'احتفظ بنسخة سحابية حية من إعدادات موقعك ولقطات نسخ احتياطي في Google Firebase Firestore، بالتوازي مع Hostinger وVercel والنسخ المحلية.',
  },
  signIn: {
    en: 'Sign in with Google',
    bn: 'Google দিয়ে সাইন ইন করুন',
    ar: 'تسجيل الدخول عبر Google',
  },
  signOut: {
    en: 'Sign out',
    bn: 'সাইন আউট',
    ar: 'تسجيل الخروج',
  },
  signedInAs: {
    en: 'Connected as',
    bn: 'সংযুক্ত অ্যাকাউন্ট',
    ar: 'متصل بالحساب',
  },
  notSignedIn: {
    en: 'Sign in with your verified Google admin account to publish site configuration or manage Firestore cloud snapshots.',
    bn: 'Firestore-এ সাইট পাবলিশ করতে বা ক্লাউড স্ন্যাপশট ম্যানেজ করতে আপনার ভেরিফায়েড Google অ্যাডমিন অ্যাকাউন্ট দিয়ে সাইন ইন করুন।',
    ar: 'سجّل الدخول بحساب Google الإداري الموثق لنشر إعدادات الموقع أو إدارة النسخ السحابية في Firestore.',
  },
  publishLive: {
    en: 'Publish live config to Firestore',
    bn: 'Firestore-এ লাইভ কনফিগ পাবলিশ করুন',
    ar: 'نشر الإعدادات الحية إلى Firestore',
  },
  publishHint: {
    en: 'Writes sanitized public settings, projects, testimonials, categories, content and appointment types to /public_config/site.',
    bn: 'নিরাপদ পাবলিক সেটিংস, প্রজেক্ট, রিভিউ, ক্যাটাগরি, কনটেন্ট ও অ্যাপয়েন্টমেন্ট ধরন /public_config/site-এ সিঙ্ক করে।',
    ar: 'يحفظ الإعدادات العامة والمشاريع والتقييمات والمحتوى وأنواع المواعيد بعد تنقيتها في /public_config/site.',
  },
  snapshotLabel: {
    en: 'Snapshot label',
    bn: 'স্ন্যাপশটের নাম',
    ar: 'اسم النسخة الاحتياطية',
  },
  snapshotPlaceholder: {
    en: 'e.g. Before updating services',
    bn: 'যেমন: সার্ভিস আপডেটের আগে',
    ar: 'مثال: قبل تحديث الخدمات',
  },
  saveSnapshot: {
    en: 'Save cloud snapshot',
    bn: 'ক্লাউড স্ন্যাপশট সেভ করুন',
    ar: 'حفظ نسخة سحابية',
  },
  snapshotsTitle: {
    en: 'Saved Firestore snapshots',
    bn: 'সংরক্ষিত Firestore স্ন্যাপশটসমূহ',
    ar: 'النسخ السحابية المحفوظة في Firestore',
  },
  refresh: {
    en: 'Refresh',
    bn: 'রিফ্রেশ',
    ar: 'تحديث',
  },
  noSnapshots: {
    en: 'No cloud snapshots saved yet.',
    bn: 'এখনও কোনো ক্লাউড স্ন্যাপশট সেভ করা হয়নি।',
    ar: 'لا توجد نسخ سحابية محفوظة بعد.',
  },
  restore: {
    en: 'Load into editor',
    bn: 'এডিটরে রিস্টোর করুন',
    ar: 'استعادة في المحرر',
  },
  delete: {
    en: 'Delete',
    bn: 'মুছুন',
    ar: 'حذف',
  },
  confirmDelete: {
    en: 'Confirm delete',
    bn: 'নিশ্চিত করুন',
    ar: 'تأكيد الحذف',
  },
  cancel: {
    en: 'Cancel',
    bn: 'বাতিল',
    ar: 'إلغاء',
  },
  publishedOk: {
    en: 'Live portfolio config published to Firebase Firestore.',
    bn: 'পোর্টফোলিওর লাইভ কনফিগারেশন Firebase Firestore-এ পাবলিশ হয়েছে।',
    ar: 'تم نشر إعدادات الموقع الحية إلى Firebase Firestore بنجاح.',
  },
  savedOk: {
    en: 'Cloud snapshot saved in Firebase Firestore.',
    bn: 'ক্লাউড স্ন্যাপশট Firebase Firestore-এ সেভ হয়েছে।',
    ar: 'تم حفظ النسخة السحابية في Firebase Firestore.',
  },
  restoredOk: {
    en: 'Snapshot loaded into the dashboard. Click Save to apply changes.',
    bn: 'স্ন্যাপশট ড্যাশবোর্ডে লোড হয়েছে। পরিবর্তন স্থায়ী করতে Save বাটনে ক্লিক করুন।',
    ar: 'تم تحميل النسخة في لوحة التحكم. اضغط حفظ لتطبيق التغييرات.',
  },
  deletedOk: {
    en: 'Cloud snapshot deleted.',
    bn: 'ক্লাউড স্ন্যাপশট মুছে ফেলা হয়েছে।',
    ar: 'تم حذف النسخة السحابية.',
  },
  authHint: {
    en: 'Firestore database',
    bn: 'Firestore ডাটাবেস',
    ar: 'قاعدة بيانات Firestore',
  },
};

function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.error === 'string') return parsed.error;
  } catch {
    // Plain error message
  }
  return raw;
}

export const FirebaseSyncCard = ({
  doc,
  update,
  flash,
}: {
  doc: SiteDocT;
  update: (patch: Partial<SiteDocT>) => void;
  flash: (k: 'ok' | 'err', t: string) => void;
}) => {
  const { lang } = useT();
  const tr = (k: CopyKey) => COPY[k][lang];

  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [busy, setBusy] = useState<'auth' | 'publish' | 'save' | 'list' | string | null>(null);
  const [snapLabel, setSnapLabel] = useState('');
  const [backups, setBackups] = useState<CloudBackupRecord[]>([]);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    if (!auth.currentUser) {
      setBackups([]);
      return;
    }
    setBusy('list');
    try {
      setBackups(await listCloudBackups());
    } catch (e) {
      flash('err', friendlyError(e));
    } finally {
      setBusy(null);
    }
  }, [flash]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        void listCloudBackups().then(setBackups).catch(() => setBackups([]));
      } else {
        setBackups([]);
      }
    });
    return unsub;
  }, []);

  const onSignIn = async () => {
    setBusy('auth');
    try {
      await signInWithPopup(auth, googleProvider);
      await loadList();
    } catch (e) {
      flash('err', friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const onSignOut = async () => {
    setBusy('auth');
    try {
      await signOut(auth);
      setBackups([]);
    } catch (e) {
      flash('err', friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const onPublish = async () => {
    setBusy('publish');
    try {
      await publishSiteToFirestore(doc as unknown as Record<string, unknown>);
      flash('ok', tr('publishedOk'));
    } catch (e) {
      flash('err', friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const onSaveSnapshot = async () => {
    setBusy('save');
    try {
      await saveCloudBackupToFirestore(
        snapLabel.trim() || `Backup ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
        CURRENT_VERSION,
        doc as unknown as Record<string, unknown>,
      );
      setSnapLabel('');
      flash('ok', tr('savedOk'));
      await loadList();
    } catch (e) {
      flash('err', friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const onRestore = (rec: CloudBackupRecord) => {
    const snap = rec.siteSnapshot;
    const patch: Partial<SiteDocT> = {};
    if (snap.settings) patch.settings = { ...doc.settings, ...(snap.settings as SiteDocT['settings']) };
    if (Array.isArray(snap.projects)) patch.projects = snap.projects as SiteDocT['projects'];
    if (Array.isArray(snap.testimonials)) patch.testimonials = snap.testimonials as SiteDocT['testimonials'];
    if (Array.isArray(snap.categories)) patch.categories = snap.categories as SiteDocT['categories'];
    if (snap.content) patch.content = { ...doc.content, ...(snap.content as SiteDocT['content']) };
    if (snap.appointments) patch.appointments = { ...doc.appointments, ...(snap.appointments as SiteDocT['appointments']) };
    update(patch);
    flash('ok', tr('restoredOk'));
  };

  const onDelete = async (id: string) => {
    setBusy(`del:${id}`);
    try {
      await deleteCloudBackup(id);
      setConfirmId(null);
      setBackups((prev) => prev.filter((b) => b.id !== id));
      flash('ok', tr('deletedOk'));
    } catch (e) {
      flash('err', friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-a-ink">
            <Cloud size={18} className="text-fuchsia-600" aria-hidden />
            {tr('title')}
          </h3>
          <p className="mt-1 max-w-2xl text-sm text-a-muted">{tr('subtitle')}</p>
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-a-faint">
            <Database size={13} aria-hidden />
            <span>{tr('authHint')}:</span>
            <code className="rounded bg-a-hover px-1.5 py-0.5 font-mono text-[11px] text-a-ink-2">
              {firebaseProjectInfo.projectId}
            </code>
          </p>
        </div>
        <div>
          {!authReady ? (
            <Loader2 size={18} className="animate-spin text-fuchsia-500" />
          ) : user ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={onSignOut}
              className={btnGhost}
            >
              <LogOut size={15} aria-hidden />
              {tr('signOut')}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={onSignIn}
              className={btnPrimary}
            >
              {busy === 'auth' ? <Loader2 size={15} className="animate-spin" /> : <LogIn size={15} aria-hidden />}
              {tr('signIn')}
            </button>
          )}
        </div>
      </div>

      {!user ? (
        <div className="mt-4 rounded-xl border border-dashed border-a-line bg-a-hover/40 px-4 py-3 text-sm text-a-muted">
          {tr('notSignedIn')}
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3">
            <div className="flex items-center gap-2 text-sm text-a-ink">
              <ShieldCheck size={16} className="text-emerald-600" aria-hidden />
              <span className="text-a-muted">{tr('signedInAs')}:</span>
              <span className="font-semibold">{user.email || user.uid}</span>
            </div>
            <button
              type="button"
              disabled={busy !== null}
              onClick={onPublish}
              className={btnPrimary}
            >
              {busy === 'publish' ? <Loader2 size={15} className="animate-spin" /> : <CloudUpload size={15} aria-hidden />}
              {tr('publishLive')}
            </button>
          </div>
          <p className="text-xs text-a-muted">{tr('publishHint')}</p>

          <div className="rounded-xl border border-a-line bg-a-surface p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <label className={label} htmlFor="fb-snap-label">
                  {tr('snapshotLabel')}
                </label>
                <input
                  id="fb-snap-label"
                  className={input}
                  maxLength={120}
                  value={snapLabel}
                  onChange={(e) => setSnapLabel(e.target.value)}
                  placeholder={tr('snapshotPlaceholder')}
                />
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={onSaveSnapshot}
                className={btnPrimary}
              >
                {busy === 'save' ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} aria-hidden />}
                {tr('saveSnapshot')}
              </button>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-a-ink">{tr('snapshotsTitle')}</h4>
              <button
                type="button"
                disabled={busy !== null}
                onClick={loadList}
                className={btnGhost}
              >
                <RefreshCw size={14} className={busy === 'list' ? 'animate-spin' : ''} aria-hidden />
                {tr('refresh')}
              </button>
            </div>
            {backups.length === 0 ? (
              <p className="rounded-xl border border-a-line px-4 py-3 text-sm text-a-muted">
                {tr('noSnapshots')}
              </p>
            ) : (
              <ul className="divide-y divide-a-line rounded-xl border border-a-line bg-a-surface">
                {backups.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-a-ink">{b.label}</p>
                      <p className="text-xs text-a-muted">
                        {b.createdAtIso ? new Date(b.createdAtIso).toLocaleString() : b.id}
                        {b.appVersion ? ` · v${b.appVersion}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => onRestore(b)}
                        className={btnGhost}
                      >
                        <RotateCcw size={14} aria-hidden />
                        {tr('restore')}
                      </button>
                      {confirmId === b.id ? (
                        <>
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => onDelete(b.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            {busy === `del:${b.id}` ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} aria-hidden />}
                            {tr('confirmDelete')}
                          </button>
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => setConfirmId(null)}
                            className={btnGhost}
                          >
                            {tr('cancel')}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => setConfirmId(b.id)}
                          className={btnGhost}
                        >
                          <Trash2 size={14} aria-hidden />
                          {tr('delete')}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Card>
  );
};
