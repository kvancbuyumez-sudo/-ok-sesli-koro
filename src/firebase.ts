import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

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
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'kvancbuyumez@gmail.com';

const hasValidAppIdFormat = Boolean(
  firebaseConfig?.appId &&
    /^1:\d+:web:[a-f0-9]+$/i.test(firebaseConfig.appId.trim())
);

export const isFirebaseConfigured = Boolean(
  firebaseConfig &&
    firebaseConfig.projectId &&
    firebaseConfig.projectId !== 'remixed-project-id' &&
    firebaseConfig.apiKey
);

let app: FirebaseApp;
let db: Firestore;
let auth: Auth;
let storage: FirebaseStorage;

app = initializeApp(firebaseConfig);
db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);
auth = getAuth(app);
storage = getStorage(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export { app, db, auth, storage };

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

export async function checkFirebaseConnection(): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (!isFirebaseConfigured) {
    return { ok: false };
  }

  if (!hasValidAppIdFormat) {
    const msg =
      'Firebase yapılandırmasındaki appId formatı geçersiz görünüyor. Lütfen firebase-applet-config.json dosyasını kontrol edin.';
    console.warn(msg);
    return { ok: false, error: msg };
  }

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    const lowerMsg = rawMsg.toLowerCase();

    if (lowerMsg.includes('api key not valid') || lowerMsg.includes('api_key_invalid')) {
      const msg =
        'Firebase API anahtarı geçersiz. Lütfen firebase-applet-config.json dosyasındaki apiKey değerini kontrol edin.';
      console.warn(msg, rawMsg);
      return { ok: false, error: msg };
    }

    if (lowerMsg.includes('the client is offline') || lowerMsg.includes('unavailable')) {
      console.warn('Firestore bağlantısı geçici olarak çevrimdışı; yeniden bağlanma bekleniyor.');
      return { ok: false };
    }

    // Any other response (e.g. permission-denied on test/connection) confirms Firestore server is reachable.
    return { ok: true };
  }
}

export async function testConnection(): Promise<boolean> {
  const result = await checkFirebaseConnection();
  return result.ok;
}
