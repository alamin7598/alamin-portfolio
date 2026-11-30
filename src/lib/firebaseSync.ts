import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  buildCloudBackupPayload,
  makeBackupDocId,
  sanitizePublicSitePayload,
  type SiteLikeDoc,
} from './firebasePayload';

const PUBLIC_SITE_COLLECTION = 'public_config';
const PUBLIC_SITE_DOC = 'site';
const BACKUPS_COLLECTION = 'cloud_backups';

export interface CloudBackupRecord {
  id: string;
  ownerId: string;
  label: string;
  appVersion: string;
  createdAtIso: string;
  siteSnapshot: SiteLikeDoc;
}

function timestampToIso(ts: unknown): string {
  if (ts && typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate().toISOString();
  }
  if (typeof ts === 'string') return ts;
  return '';
}

/**
 * Loads the published public portfolio configuration from Firestore (/public_config/site).
 * Returns null if no site configuration has been published yet.
 */
export async function fetchPublicSiteFromFirestore(): Promise<SiteLikeDoc | null> {
  const path = `${PUBLIC_SITE_COLLECTION}/${PUBLIC_SITE_DOC}`;
  try {
    const snap = await getDoc(doc(db, PUBLIC_SITE_COLLECTION, PUBLIC_SITE_DOC));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      version: 1,
      settings: (data.settings as Record<string, unknown>) || {},
      projects: Array.isArray(data.projects) ? data.projects : [],
      testimonials: Array.isArray(data.testimonials) ? data.testimonials : [],
      categories: Array.isArray(data.categories) ? data.categories : [],
      content: (data.content as Record<string, unknown>) || {},
      appointments: (data.appointments as Record<string, unknown>) || {},
    };
  } catch (error) {
    // Public fallback read should not crash anonymous visitors when offline
    if (error instanceof Error && error.message.includes('the client is offline')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Publishes the sanitized portfolio site configuration to Firestore (/public_config/site).
 * Requires an authenticated, verified admin user via Firebase Auth.
 */
export async function publishSiteToFirestore(siteDoc: SiteLikeDoc): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google first to publish to Firestore.');
  const path = `${PUBLIC_SITE_COLLECTION}/${PUBLIC_SITE_DOC}`;
  const payload = sanitizePublicSitePayload(siteDoc, user.uid);
  try {
    await setDoc(doc(db, PUBLIC_SITE_COLLECTION, PUBLIC_SITE_DOC), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Saves an owner-private cloud backup snapshot in Firestore (/cloud_backups/{backupId}).
 */
export async function saveCloudBackupToFirestore(
  label: string,
  appVersion: string,
  siteDoc: SiteLikeDoc,
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google first to save a cloud backup.');
  const backupId = makeBackupDocId();
  const path = `${BACKUPS_COLLECTION}/${backupId}`;
  const payload = buildCloudBackupPayload(label, appVersion, siteDoc, user.uid);
  try {
    await setDoc(doc(db, BACKUPS_COLLECTION, backupId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return backupId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Lists cloud backups owned by the currently authenticated administrator.
 * Query strictly filters by ownerId == auth.currentUser.uid to satisfy Firestore rules.
 */
export async function listCloudBackups(): Promise<CloudBackupRecord[]> {
  const user = auth.currentUser;
  if (!user) return [];
  try {
    const q = query(
      collection(db, BACKUPS_COLLECTION),
      where('ownerId', '==', user.uid),
      limit(30),
    );
    const snap = await getDocs(q);
    const rows: CloudBackupRecord[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        ownerId: String(data.ownerId || ''),
        label: String(data.label || d.id),
        appVersion: String(data.appVersion || ''),
        createdAtIso: timestampToIso(data.createdAt),
        siteSnapshot: (data.siteSnapshot as SiteLikeDoc) || {},
      };
    });
    return rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, BACKUPS_COLLECTION);
  }
}

/**
 * Deletes a cloud backup snapshot owned by the authenticated administrator.
 */
export async function deleteCloudBackup(backupId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google first to delete a cloud backup.');
  const path = `${BACKUPS_COLLECTION}/${backupId}`;
  try {
    await deleteDoc(doc(db, BACKUPS_COLLECTION, backupId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
