import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  signInWithEmailAndPassword,
  signInAnonymously,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import {
  getFirestore,
  Firestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from 'firebase/firestore';
import { ArchiveRecord, Student } from './types.ts';

// Independent Firestore collections so Misbehavior never collides with other apps
export const MISBEHAVIOR_COLLECTION = 'misbehavior_records';
export const MISBEHAVIOR_STUDENTS_COLLECTION = 'misbehavior_custom_students';
export const MISBEHAVIOR_DELETED_STUDENTS_COLLECTION =
  'misbehavior_deleted_students';

const RUNTIME_CONFIG_STORAGE_KEY = 'misbehavior_firebase_config_v1';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

function loadRuntimeConfig(): Partial<FirebaseWebConfig> {
  try {
    const raw = localStorage.getItem(RUNTIME_CONFIG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export function saveRuntimeFirebaseConfig(cfg: FirebaseWebConfig): void {
  localStorage.setItem(RUNTIME_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
}

const storedCfg = loadRuntimeConfig();

const firebaseConfig: FirebaseWebConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    storedCfg.apiKey ||
    'AIzaSyCV8w_wi1kuoqcKNKVSIueTEapsYsl_29w',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    storedCfg.authDomain ||
    'school-tracker-app-13434.firebaseapp.com',
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID ||
    storedCfg.projectId ||
    'school-tracker-app-13434',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    storedCfg.storageBucket ||
    'school-tracker-app-13434.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    storedCfg.messagingSenderId ||
    '946662984101',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    storedCfg.appId ||
    '1:946662984101:web:d2c0d7c7bc78feacc5404c'
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    !firebaseConfig.apiKey.includes('YOUR_') &&
    !firebaseConfig.projectId.includes('YOUR_')
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (err) {
    console.warn('تعذر تهيئة Firebase، سيعمل النظام بالحفظ المحلي الآمن:', err);
    app = null;
    auth = null;
    db = null;
  }
}

export { app, auth, db };

function sanitizeDocId(id: string): string {
  return String(id || `rec_${Date.now()}`)
    .trim()
    .replace(/\//g, '_')
    .replace(/\s+/g, '_');
}

function normalizeRecordFromCloud(
  id: string,
  data: Record<string, unknown>
): ArchiveRecord {
  return {
    id: typeof data.id === 'string' && data.id ? data.id : id,
    date:
      typeof data.date === 'string' && data.date
        ? data.date
        : new Date().toLocaleDateString('ar-SA'),
    timestamp:
      typeof data.timestamp === 'number' && data.timestamp > 0
        ? data.timestamp
        : Date.now(),
    name: typeof data.name === 'string' ? data.name : '',
    cls: typeof data.cls === 'string' ? data.cls : 'غير محدد',
    problem: typeof data.problem === 'string' ? data.problem : '',
    degree: typeof data.degree === 'string' ? data.degree : 'الدرجة الأولى',
    count: typeof data.count === 'number' ? data.count : 1,
    procedures: Array.isArray(data.procedures)
      ? data.procedures.map(String)
      : [],
    phone: typeof data.phone === 'string' ? data.phone : ''
  };
}

export function subscribeMisbehaviorRecords(
  onRecords: (records: ArchiveRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!isFirebaseConfigured || !db) {
    return () => undefined;
  }

  const q = query(
    collection(db, MISBEHAVIOR_COLLECTION),
    orderBy('timestamp', 'desc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const records = snapshot.docs
        .map((docSnap) =>
          normalizeRecordFromCloud(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          )
        )
        .filter((r) => Boolean(r.name && r.problem));
      onRecords(records);
    },
    (error) => {
      console.warn('Firestore onSnapshot warning:', error);
      onError?.(error);
    }
  );
}

export function subscribeCustomStudents(
  onStudents: (students: Student[]) => void
): () => void {
  if (!isFirebaseConfigured || !db) {
    return () => undefined;
  }

  return onSnapshot(
    collection(db, MISBEHAVIOR_STUDENTS_COLLECTION),
    (snapshot) => {
      const list: Student[] = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            name: typeof data.name === 'string' ? data.name : '',
            class: typeof data.class === 'string' ? data.class : '',
            normalizedClass:
              typeof data.normalizedClass === 'string'
                ? data.normalizedClass
                : '',
            phone: typeof data.phone === 'string' ? data.phone : ''
          };
        })
        .filter((s) => Boolean(s.name && s.class));
      onStudents(list);
    },
    (err) => {
      console.warn('تعذر مزامنة الطلاب المضافين سحابياً:', err);
    }
  );
}

export async function uploadRecordsToFirestore(
  records: ArchiveRecord[]
): Promise<number> {
  if (!isFirebaseConfigured || !db || records.length === 0) {
    return 0;
  }

  const BATCH_SIZE = 400;
  let uploaded = 0;

  for (let i = 0; i < records.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    const slice = records.slice(i, i + BATCH_SIZE);
    slice.forEach((rec) => {
      const docId = sanitizeDocId(rec.id);
      batch.set(
        doc(db!, MISBEHAVIOR_COLLECTION, docId),
        {
          id: rec.id,
          date: rec.date,
          timestamp: rec.timestamp || Date.now(),
          name: rec.name,
          cls: rec.cls,
          problem: rec.problem,
          degree: rec.degree,
          count: rec.count || 1,
          procedures: rec.procedures || [],
          phone: rec.phone || '',
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      uploaded += 1;
    });
    await batch.commit();
  }

  return uploaded;
}

export async function deleteRecordFromFirestore(recordId: string): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const docId = sanitizeDocId(recordId);
  await deleteDoc(doc(db, MISBEHAVIOR_COLLECTION, docId));
}

export async function saveCustomStudentToFirestore(
  student: Student
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const docId = sanitizeDocId(student.name);
  await setDoc(
    doc(db, MISBEHAVIOR_STUDENTS_COLLECTION, docId),
    {
      ...student,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

export async function deleteCustomStudentFromFirestore(
  studentName: string
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const docId = sanitizeDocId(studentName);
  await deleteDoc(doc(db, MISBEHAVIOR_STUDENTS_COLLECTION, docId));
}

export function subscribeDeletedStudents(
  onDeletedNames: (names: string[]) => void
): () => void {
  if (!isFirebaseConfigured || !db) {
    return () => undefined;
  }

  return onSnapshot(
    collection(db, MISBEHAVIOR_DELETED_STUDENTS_COLLECTION),
    (snapshot) => {
      const names = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return typeof data.name === 'string' ? data.name.trim() : '';
        })
        .filter((name) => Boolean(name));
      onDeletedNames(names);
    },
    (err) => {
      console.warn('Deleted students sync warning:', err);
    }
  );
}

export async function saveDeletedStudentToFirestore(
  studentName: string
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const trimmed = studentName.trim();
  if (!trimmed) return;
  const docId = sanitizeDocId(trimmed);
  await setDoc(
    doc(db, MISBEHAVIOR_DELETED_STUDENTS_COLLECTION, docId),
    {
      name: trimmed,
      deletedAt: serverTimestamp()
    },
    { merge: true }
  );
}

export async function restoreDeletedStudentInFirestore(
  studentName: string
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const trimmed = studentName.trim();
  if (!trimmed) return;
  const docId = sanitizeDocId(trimmed);
  await deleteDoc(doc(db, MISBEHAVIOR_DELETED_STUDENTS_COLLECTION, docId));
}

export {
  signInWithEmailAndPassword,
  signInAnonymously,
  signOut,
  onAuthStateChanged
};
export type { User };
