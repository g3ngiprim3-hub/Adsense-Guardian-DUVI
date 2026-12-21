import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { HistoryItem, Language, ManagedDomain } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_LANGS: Language[] = ['es', 'en', 'zh', 'ja', 'fil', 'hi', 'ms'];

const sanitizeDocId = (raw: string): string => {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned && VALID_ID_REGEX.test(cleaned) ? cleaned : `id-${Date.now()}`;
};

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  await ensureUserProfile(result.user);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(user: User, preferredLang: Language = 'es'): Promise<void> {
  if (!user.email || !user.emailVerified) {
    throw new Error('Tu cuenta de Google debe tener el correo verificado para sincronizar en la nube.');
  }
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email.split('@')[0] || 'Usuario').slice(0, 120);
    const lang = VALID_LANGS.includes(preferredLang) ? preferredLang : 'es';

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email.slice(0, 254),
        displayName,
        preferredLang: lang,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function fetchCloudDomains(uid: string): Promise<ManagedDomain[]> {
  const colPath = `users/${uid}/domains`;
  try {
    const q = query(collection(db, colPath), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as {
        url: string;
        label: string;
        lastAdsTxtStatus?: 'valid' | 'missing' | 'issues';
        lastPerformanceScore?: number;
        createdAt?: { toDate?: () => Date };
      };
      return {
        id: d.id,
        url: data.url,
        label: data.label,
        addedAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
        ...(data.lastAdsTxtStatus ? { lastAdsTxtStatus: data.lastAdsTxtStatus } : {}),
        ...(typeof data.lastPerformanceScore === 'number'
          ? { lastPerformanceScore: data.lastPerformanceScore }
          : {}),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCloudDomain(
  uid: string,
  domain: ManagedDomain
): Promise<void> {
  const docId = sanitizeDocId(domain.id);
  const docPath = `users/${uid}/domains/${docId}`;
  const safeUrl = domain.url.trim().slice(0, 300);
  if (!/^https?:\/\/.+/.test(safeUrl)) {
    throw new Error('La URL del dominio debe iniciar con https:// o http://');
  }
  const safeLabel = (domain.label || 'Sitio').trim().slice(0, 80);

  try {
    await setDoc(doc(db, 'users', uid, 'domains', docId), {
      ownerId: uid,
      url: safeUrl,
      label: safeLabel,
      ...(domain.lastAdsTxtStatus ? { lastAdsTxtStatus: domain.lastAdsTxtStatus } : {}),
      ...(typeof domain.lastPerformanceScore === 'number'
        ? { lastPerformanceScore: Math.max(0, Math.min(100, domain.lastPerformanceScore)) }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateCloudDomainStatus(
  uid: string,
  domainId: string,
  patch: Partial<Pick<ManagedDomain, 'lastAdsTxtStatus' | 'lastPerformanceScore'>>
): Promise<void> {
  const docId = sanitizeDocId(domainId);
  const docPath = `users/${uid}/domains/${docId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.lastAdsTxtStatus && ['valid', 'missing', 'issues'].includes(patch.lastAdsTxtStatus)) {
    payload.lastAdsTxtStatus = patch.lastAdsTxtStatus;
  }
  if (typeof patch.lastPerformanceScore === 'number') {
    payload.lastPerformanceScore = Math.max(0, Math.min(100, patch.lastPerformanceScore));
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'domains', docId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteCloudDomain(uid: string, domainId: string): Promise<void> {
  const docId = sanitizeDocId(domainId);
  const docPath = `users/${uid}/domains/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'domains', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchCloudReports(uid: string): Promise<HistoryItem[]> {
  const colPath = `users/${uid}/reports`;
  try {
    const q = query(collection(db, colPath), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as {
        kind: 'audit' | 'ad-analysis';
        promptTitle: string;
        url: string;
        summary: string;
        createdAt?: { toMillis?: () => number };
      };
      return {
        id: d.id,
        kind: data.kind,
        promptTitle: data.promptTitle,
        url: data.url,
        response: data.summary,
        timestamp: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCloudReport(uid: string, item: HistoryItem): Promise<void> {
  const docId = sanitizeDocId(item.id);
  const docPath = `users/${uid}/reports/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'reports', docId), {
      ownerId: uid,
      kind: item.kind === 'ad-analysis' ? 'ad-analysis' : 'audit',
      promptTitle: (item.promptTitle || 'Análisis').slice(0, 160),
      url: (item.url || 'N/D').slice(0, 300),
      summary: (item.response || '').slice(0, 12000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteCloudReport(uid: string, reportId: string): Promise<void> {
  const docId = sanitizeDocId(reportId);
  const docPath = `users/${uid}/reports/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reports', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
