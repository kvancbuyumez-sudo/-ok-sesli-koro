import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  checkFirebaseConnection,
  db,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  storage,
} from '../firebase';
import {
  DEMO_ANNOUNCEMENTS,
  DEMO_ATTENDANCE,
  DEMO_ATTENDANCE_RECORDS,
  DEMO_SONGS,
  DEMO_STUDENTS,
  getTodayIsoDate,
} from '../demoData';
import {
  normalizeAttendanceStatus,
  type Announcement,
  type AttendanceMap,
  type AttendanceRecord,
  type AttendanceStatus,
  type Gender,
  type LyricBlock,
  type SheetMusicType,
  type Song,
  type SongReadinessRecord,
  type StudentAttendanceEntry,
  type StudentAttendanceSummary,
  type StudentRecord,
  type StudentSession,
  type ToastMessage,
  type VoiceGroup,
} from '../types';
import {
  generateSalt,
  hashPassword,
  normalizePhone,
  sanitizeMediaUrl,
  verifyPassword,
} from '../utils/security';

const STORAGE_KEYS = {
  STUDENT_SESSION: 'koroportali_student_session_v1',
  LOCAL_STUDENTS: 'koroportali_students_local_v1',
  LOCAL_SONGS: 'koroportali_songs_local_v1',
  LOCAL_ANNOUNCEMENTS: 'koroportali_announcements_local_v1',
  LOCAL_READINESS: 'koroportali_readiness_local_v1',
  LOCAL_ATTENDANCE: 'koroportali_attendance_local_v1',
  LOCAL_ATTENDANCE_RECORDS: 'koroportali_attendance_records_v2',
  ADMIN_PIN_CRED: 'koroportali_admin_pin_v1',
  ADMIN_UNLOCKED: 'koroportali_admin_unlocked_v1',
  PENDING_REDIRECT_ROLE: 'koroportali_pending_google_redirect_v1',
};

export class GoogleAuthError extends Error {
  needsNewTab: boolean;
  constructor(message: string, needsNewTab = false) {
    super(message);
    this.name = 'GoogleAuthError';
    this.needsNewTab = needsNewTab;
  }
}

function isEmbeddedIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function isPopupBlockedOrUnsupported(error: unknown): boolean {
  const code = String((error as { code?: unknown })?.code || '').toLowerCase();
  const msg = String((error as { message?: unknown })?.message || '').toLowerCase();
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported' ||
    msg.includes('popup-blocked') ||
    msg.includes('blocked') ||
    msg.includes('cross-origin')
  );
}

function translateGoogleAuthError(error: unknown): GoogleAuthError {
  if (error instanceof GoogleAuthError) return error;
  const code = String((error as { code?: unknown })?.code || '').toLowerCase();
  const rawMsg = error instanceof Error ? error.message : String(error);

  if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
    return new GoogleAuthError(
      'Google ile giriş penceresi tarayıcı veya önizleme penceresi (iframe) tarafından engellendi. Google ile giriş için uygulamayı yeni sekmede açın.',
      true
    );
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new GoogleAuthError(
      'Google giriş penceresi tamamlanmadan kapatıldı. Önizleme penceresi engelliyorsa uygulamayı yeni sekmede açarak tekrar deneyin.',
      isEmbeddedIframe()
    );
  }
  if (code === 'auth/unauthorized-domain') {
    return new GoogleAuthError(
      `Bu alan adı (${window.location.hostname}) Firebase Authentication yetkili alan adları listesinde yok. Firebase Console > Authentication > Settings > Authorized domains bölümüne ekleyin.`,
      false
    );
  }
  if (code === 'auth/network-request-failed') {
    return new GoogleAuthError(
      'Ağ bağlantı hatası nedeniyle Google girişi yapılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
      false
    );
  }
  return new GoogleAuthError(
    rawMsg ? `Google ile giriş başarısız: ${rawMsg}` : 'Google ile giriş yapılamadı. Lütfen tekrar deneyin.',
    isEmbeddedIframe()
  );
}

interface AdminPinCredential {
  hash: string;
  salt: string;
}

export interface RegisterStudentInput {
  fullName: string;
  schoolNumber: string;
  phone: string;
  className: string;
  gender: Gender;
  voiceGroup: VoiceGroup;
  password: string;
}

export interface SongInput {
  title: string;
  composer: string;
  tempoOrKey: string;
  lyricsBlocks: LyricBlock[];
  voice1Url: string;
  voice2Url: string;
  karaokeUrl: string;
  sheetMusicUrl: string;
  sheetMusicType: SheetMusicType;
  sheetMusicName: string;
  published: boolean;
}

export interface AnnouncementInput {
  title: string;
  body: string;
  pinned: boolean;
  published: boolean;
}

export interface SaveAttendanceInput {
  date: string;
  title: string;
  records: Record<string, AttendanceStatus>;
  notes: Record<string, string>;
}

interface ChoirContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  isCloudConnected: boolean;
  isCloudAdmin: boolean;
  isAdminUnlocked: boolean;
  hasAdminPinConfigured: boolean;
  studentSession: StudentSession | null;
  songs: Song[];
  announcements: Announcement[];
  students: StudentRecord[];
  attendance: AttendanceMap;
  attendanceRecords: AttendanceRecord[];
  studentAttendanceEntries: StudentAttendanceEntry[];
  cloudError: string | null;
  toast: ToastMessage | null;

  // Auth & Role Actions
  registerStudent: (input: RegisterStudentInput) => Promise<void>;
  loginStudent: (identifier: string, password: string) => Promise<void>;
  logoutStudent: () => void;
  updateStudentProfile: (updates: {
    fullName: string;
    phone: string;
    className: string;
    voiceGroup: VoiceGroup;
  }) => Promise<void>;
  changeStudentPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  linkStudentWithGoogle: () => Promise<void>;

  setupAdminPin: (pin: string) => Promise<void>;
  unlockAdminWithPin: (pin: string) => Promise<boolean>;
  signInAdminWithGoogle: () => Promise<void>;
  lockAdmin: () => Promise<void>;

  // Admin Repertoire, Announcements & Attendance Actions
  saveSong: (input: SongInput, existingId?: string) => Promise<void>;
  deleteSong: (songId: string) => Promise<void>;
  seedDemoSongsToCloud: () => Promise<void>;
  uploadSheetMusicFile: (
    songId: string,
    file: File
  ) => Promise<{ url: string; type: SheetMusicType; name: string; storageWarning?: string }>;
  saveAnnouncement: (input: AnnouncementInput, existingId?: string) => Promise<void>;
  deleteAnnouncement: (announcementId: string) => Promise<void>;
  toggleAttendance: (
    dateStr: string,
    studentId: string,
    voiceGroup: VoiceGroup,
    status: AttendanceStatus
  ) => Promise<void>;
  saveAttendanceSession: (input: SaveAttendanceInput) => Promise<void>;
  deleteAttendanceSession: (dateStr: string) => Promise<void>;
  getStudentAttendanceSummary: (studentId: string) => StudentAttendanceSummary;
  loadAttendanceForDate: (dateStr: string) => void;

  // Readiness ("Çalıştım / Hazırım")
  toggleSongReady: (songId: string) => Promise<void>;
  isSongReadyForCurrentStudent: (songId: string) => boolean;
  getSongReadinessCounts: (songId: string) => {
    total: number;
    voice1: number;
    voice2: number;
  };

  showToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: () => void;
  clearCloudError: () => void;
}

const ChoirContext = createContext<ChoirContextValue | null>(null);

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function withTimeout<T>(promise: Promise<T>, ms = 8000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      const err = new Error('Firestore yanıt vermedi (zaman aşımı).');
      (err as { code?: string }).code = 'deadline-exceeded';
      reject(err);
    }, ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isFirestoreNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = String((error as { code?: unknown }).code || '').toLowerCase();
  const msg = String((error as { message?: unknown }).message || '').toLowerCase();
  return (
    code === 'not-found' ||
    msg.includes('no document to update') ||
    msg.includes('not-found') ||
    msg.includes('document was not found')
  );
}

function getTurkishDeleteError(error: unknown, itemName: string): string {
  const code = String((error as { code?: unknown })?.code || '').toLowerCase();
  const msg = String((error as { message?: unknown })?.message || '').toLowerCase();

  if (code === 'permission-denied' || msg.includes('permission-denied') || msg.includes('missing or insufficient permissions')) {
    return `${itemName} silinemedi: Yetki hatası (permission-denied). Google Yönetici hesabıyla (${BOOTSTRAPPED_ADMIN_EMAIL}) giriş yaptığınızdan ve firestore.rules kurallarının yayınlandığından emin olun.`;
  }
  if (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('zaman aşımı') ||
    msg.includes('unavailable')
  ) {
    return `${itemName} silinemedi: Sunucuya ulaşılamadı (ağ/bağlantı hatası). İnternet bağlantınızı ve Firebase yapılandırmasını kontrol edip tekrar deneyin.`;
  }
  return `${itemName} buluttan silinirken bir hata oluştu. Lütfen tekrar deneyin.`;
}

export const ChoirProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isCloudConnected, setIsCloudConnected] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [studentSession, setStudentSession] = useState<StudentSession | null>(() =>
    safeReadJson<StudentSession | null>(STORAGE_KEYS.STUDENT_SESSION, null)
  );

  const [localSongs, setLocalSongs] = useState<Song[]>(() =>
    safeReadJson<Song[]>(STORAGE_KEYS.LOCAL_SONGS, DEMO_SONGS)
  );
  const [cloudSongs, setCloudSongs] = useState<Song[] | null>(null);

  const [localAnnouncements, setLocalAnnouncements] = useState<Announcement[]>(() =>
    safeReadJson<Announcement[]>(STORAGE_KEYS.LOCAL_ANNOUNCEMENTS, DEMO_ANNOUNCEMENTS)
  );
  const [cloudAnnouncements, setCloudAnnouncements] = useState<Announcement[] | null>(null);

  const [localReadiness, setLocalReadiness] = useState<SongReadinessRecord[]>(() =>
    safeReadJson<SongReadinessRecord[]>(STORAGE_KEYS.LOCAL_READINESS, [])
  );
  const [cloudReadiness, setCloudReadiness] = useState<SongReadinessRecord[]>([]);

  const [localStudents, setLocalStudents] = useState<StudentRecord[]>(() =>
    safeReadJson<StudentRecord[]>(STORAGE_KEYS.LOCAL_STUDENTS, DEMO_STUDENTS)
  );
  const [cloudStudents, setCloudStudents] = useState<StudentRecord[]>([]);

  const [localAttendance, setLocalAttendance] = useState<AttendanceMap>(() =>
    safeReadJson<AttendanceMap>(STORAGE_KEYS.LOCAL_ATTENDANCE, DEMO_ATTENDANCE)
  );
  const [localAttendanceRecords, setLocalAttendanceRecords] = useState<AttendanceRecord[]>(() =>
    safeReadJson<AttendanceRecord[]>(STORAGE_KEYS.LOCAL_ATTENDANCE_RECORDS, DEMO_ATTENDANCE_RECORDS)
  );
  const [cloudAttendance, setCloudAttendance] = useState<AttendanceMap>({});
  const [cloudAttendanceRecords, setCloudAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [cloudAttendanceEntries, setCloudAttendanceEntries] = useState<StudentAttendanceEntry[]>([]);
  const [watchedAttendanceDate, setWatchedAttendanceDate] = useState<string>(getTodayIsoDate());

  const [adminPinCred, setAdminPinCred] = useState<AdminPinCredential | null>(() =>
    safeReadJson<AdminPinCredential | null>(STORAGE_KEYS.ADMIN_PIN_CRED, null)
  );
  const [pinUnlocked, setPinUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(STORAGE_KEYS.ADMIN_UNLOCKED) === 'true';
    } catch {
      return false;
    }
  });

  const isCloudAdmin = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );

  const isAdminUnlocked = pinUnlocked || isCloudAdmin;

  const showToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = Date.now();
    setToast({ id, type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, 4500);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  // Persist local fallback state
  useEffect(() => {
    try {
      if (studentSession) {
        localStorage.setItem(STORAGE_KEYS.STUDENT_SESSION, JSON.stringify(studentSession));
      } else {
        localStorage.removeItem(STORAGE_KEYS.STUDENT_SESSION);
      }
    } catch {
      // ignore
    }
  }, [studentSession]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LOCAL_SONGS, JSON.stringify(localSongs));
    } catch {
      // ignore
    }
  }, [localSongs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LOCAL_ANNOUNCEMENTS, JSON.stringify(localAnnouncements));
    } catch {
      // ignore
    }
  }, [localAnnouncements]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LOCAL_READINESS, JSON.stringify(localReadiness));
    } catch {
      // ignore
    }
  }, [localReadiness]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LOCAL_STUDENTS, JSON.stringify(localStudents));
    } catch {
      // ignore
    }
  }, [localStudents]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LOCAL_ATTENDANCE, JSON.stringify(localAttendance));
    } catch {
      // ignore
    }
  }, [localAttendance]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.LOCAL_ATTENDANCE_RECORDS,
        JSON.stringify(localAttendanceRecords)
      );
    } catch {
      // ignore
    }
  }, [localAttendanceRecords]);

  // Firebase Auth & Connectivity Init (also completes signInWithRedirect returns)
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      setIsCloudConnected(false);
      return;
    }

    let cancelled = false;
    checkFirebaseConnection().then((res) => {
      if (cancelled) return;
      setIsCloudConnected(res.ok);
      if (res.ok) {
        setCloudError(null);
      } else if (res.error) {
        setCloudError(res.error);
      }
    });

    getRedirectResult(auth)
      .then(async (result) => {
        if (cancelled || !result?.user) return;
        let pendingRole: string | null = null;
        try {
          pendingRole = sessionStorage.getItem(STORAGE_KEYS.PENDING_REDIRECT_ROLE);
          sessionStorage.removeItem(STORAGE_KEYS.PENDING_REDIRECT_ROLE);
        } catch {
          // ignore
        }

        if (pendingRole === 'admin') {
          if (
            !result.user.emailVerified ||
            result.user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
          ) {
            await signOut(auth);
            const msg = `Bu hesap (${result.user.email}) yetkili koro yöneticisi değil. Yetkili e-posta: ${BOOTSTRAPPED_ADMIN_EMAIL}`;
            setCloudError(msg);
            showToast('error', msg);
            return;
          }
          try {
            sessionStorage.setItem(STORAGE_KEYS.ADMIN_UNLOCKED, 'true');
          } catch {
            // ignore
          }
          setPinUnlocked(true);
          showToast('success', 'Google Yönetici oturumu açıldı. Bulut senkronizasyonu aktif.');
        } else if (pendingRole === 'student-link') {
          if (!result.user.emailVerified) {
            showToast('error', 'Google hesabınızın e-posta adresi doğrulanmamış.');
            return;
          }
          setStudentSession((prev) =>
            prev ? { ...prev, ownerUid: result.user.uid, syncedToCloud: true } : null
          );
          showToast('success', 'Google hesabınız bağlandı. Profiliniz senkronize edilmeye hazır.');
        }
      })
      .catch((error) => {
        if (cancelled) return;
        try {
          sessionStorage.removeItem(STORAGE_KEYS.PENDING_REDIRECT_ROLE);
        } catch {
          // ignore
        }
        const translated = translateGoogleAuthError(error);
        setCloudError(translated.message);
        showToast('error', translated.message);
      });

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [showToast]);

  // Real-time Songs Listener
  useEffect(() => {
    if (!authReady || !isFirebaseConfigured) return;

    const songsQuery = isCloudAdmin
      ? query(collection(db, 'songs'), limit(80))
      : query(collection(db, 'songs'), where('published', '==', true), limit(80));

    const unsubscribe = onSnapshot(
      songsQuery,
      (snapshot) => {
        const items: Song[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || ''),
            composer: String(data.composer || ''),
            tempoOrKey: String(data.tempoOrKey || ''),
            lyricsBlocks: Array.isArray(data.lyricsBlocks) ? data.lyricsBlocks : [],
            voice1Url: String(data.voice1Url || ''),
            voice2Url: String(data.voice2Url || ''),
            karaokeUrl: String(data.karaokeUrl || ''),
            sheetMusicUrl: String(data.sheetMusicUrl || ''),
            sheetMusicType: (data.sheetMusicType as SheetMusicType) || 'none',
            sheetMusicName: String(data.sheetMusicName || ''),
            published: Boolean(data.published),
            createdBy: String(data.createdBy || ''),
          };
        });
        setCloudSongs(items);
        setIsCloudConnected(true);
        setCloudError(null);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'songs');
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Şarkı listesi senkronize edilemedi.');
        }
      }
    );

    return () => unsubscribe();
  }, [authReady, isCloudAdmin]);

  // Real-time Announcements Listener
  useEffect(() => {
    if (!authReady || !isFirebaseConfigured) return;

    const annQuery = isCloudAdmin
      ? query(collection(db, 'announcements'), limit(30))
      : query(collection(db, 'announcements'), where('published', '==', true), limit(30));

    const unsubscribe = onSnapshot(
      annQuery,
      (snapshot) => {
        const items: Announcement[] = snapshot.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : undefined;
          return {
            id: d.id,
            title: String(data.title || ''),
            body: String(data.body || ''),
            pinned: Boolean(data.pinned),
            published: Boolean(data.published),
            createdBy: String(data.createdBy || ''),
            createdAt: ts,
          };
        });
        setCloudAnnouncements(items);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'announcements');
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Duyurular senkronize edilemedi.');
        }
      }
    );

    return () => unsubscribe();
  }, [authReady, isCloudAdmin]);

  // Real-time Song Readiness Listener
  useEffect(() => {
    if (!authReady || !isFirebaseConfigured || !firebaseUser || !firebaseUser.emailVerified) {
      setCloudReadiness([]);
      return;
    }

    const readinessQuery = isCloudAdmin
      ? query(collection(db, 'songReadiness'), limit(400))
      : query(
          collection(db, 'songReadiness'),
          where('ownerUid', '==', firebaseUser.uid),
          limit(100)
        );

    const unsubscribe = onSnapshot(
      readinessQuery,
      (snapshot) => {
        const items: SongReadinessRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            songId: String(data.songId || ''),
            studentId: String(data.studentId || ''),
            ownerUid: String(data.ownerUid || ''),
            voiceGroup: (data.voiceGroup as VoiceGroup) || '1. Ses',
            ready: Boolean(data.ready),
          };
        });
        setCloudReadiness(items);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'songReadiness');
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Hazırlık durumu okunamadı.');
        }
      }
    );

    return () => unsubscribe();
  }, [authReady, firebaseUser, isCloudAdmin]);

  // Real-time Students Listener (Strictly gated: Admin reads all, Student reads ONLY own doc)
  useEffect(() => {
    if (!authReady || !isFirebaseConfigured || !firebaseUser || !firebaseUser.emailVerified) {
      setCloudStudents([]);
      return;
    }

    const studentsQuery = isCloudAdmin
      ? query(collection(db, 'students'), limit(200))
      : query(
          collection(db, 'students'),
          where('ownerUid', '==', firebaseUser.uid),
          limit(1)
        );

    const unsubscribe = onSnapshot(
      studentsQuery,
      (snapshot) => {
        const items: StudentRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerUid: String(data.ownerUid || ''),
            fullName: String(data.fullName || ''),
            schoolNumber: String(data.schoolNumber || ''),
            phone: String(data.phone || ''),
            className: String(data.className || ''),
            gender: (data.gender as Gender) || 'Kız',
            voiceGroup: (data.voiceGroup as VoiceGroup) || '1. Ses',
            passwordHash: String(data.passwordHash || ''),
            passwordSalt: String(data.passwordSalt || ''),
          };
        });
        setCloudStudents(items);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'students');
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Öğrenci verileri okunamadı.');
        }
      }
    );

    return () => unsubscribe();
  }, [authReady, firebaseUser, isCloudAdmin]);

  // Real-time Attendance Records Listener (Admin Only - full rehearsal maps)
  useEffect(() => {
    if (!authReady || !isFirebaseConfigured || !isCloudAdmin) {
      setCloudAttendanceRecords([]);
      return;
    }

    const q = query(collection(db, 'attendance'), limit(60));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: AttendanceRecord[] = [];
        snapshot.docs.forEach((d) => {
          const data = d.data();
          const dateVal = String(data.date || d.id);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) return;

          const rawRecords = (data.records && typeof data.records === 'object'
            ? data.records
            : {}) as Record<string, unknown>;
          const normalizedRecords: Record<string, AttendanceStatus> = {};
          Object.entries(rawRecords).forEach(([stuId, val]) => {
            const st = normalizeAttendanceStatus(val);
            if (st) normalizedRecords[stuId] = st;
          });

          const rawNotes = (data.notes && typeof data.notes === 'object'
            ? data.notes
            : {}) as Record<string, unknown>;
          const normalizedNotes: Record<string, string> = {};
          Object.entries(rawNotes).forEach(([stuId, val]) => {
            if (typeof val === 'string' && val.trim()) {
              normalizedNotes[stuId] = val.trim();
            }
          });

          const updatedAt = data.updatedAt?.toDate
            ? data.updatedAt.toDate().toISOString()
            : undefined;

          items.push({
            id: d.id,
            date: dateVal,
            title: String(data.title || 'Haftalık Koro Provası'),
            records: normalizedRecords,
            notes: normalizedNotes,
            createdBy: String(data.createdBy || ''),
            updatedAt,
          });
        });

        items.sort((a, b) => b.date.localeCompare(a.date));
        setCloudAttendanceRecords(items);

        // Also keep legacy cloudAttendance map hydrated
        const nextMap: AttendanceMap = {};
        items.forEach((rec) => {
          nextMap[rec.date] = rec.records;
        });
        setCloudAttendance((prev) => ({ ...prev, ...nextMap }));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'attendance');
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Yoklama oturumları okunamadı.');
        }
      }
    );

    return () => unsubscribe();
  }, [authReady, isCloudAdmin]);

  // Real-time Legacy Attendance Entries Listener (Admin Only, fallback for older date docs)
  useEffect(() => {
    if (!authReady || !isFirebaseConfigured || !isCloudAdmin || !watchedAttendanceDate) {
      return;
    }

    const entriesPath = `attendance/${watchedAttendanceDate}/entries`;
    const q = query(collection(db, entriesPath), limit(250));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (snapshot.empty) return;
        const dayMap: Record<string, AttendanceStatus> = {};
        snapshot.docs.forEach((d) => {
          const data = d.data();
          const st = normalizeAttendanceStatus(data.status);
          if (st) dayMap[d.id] = st;
        });
        setCloudAttendance((prev) => ({
          ...prev,
          [watchedAttendanceDate]: {
            ...(prev[watchedAttendanceDate] || {}),
            ...dayMap,
          },
        }));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, entriesPath);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Yoklama verileri okunamadı.');
        }
      }
    );

    return () => unsubscribe();
  }, [authReady, isCloudAdmin, watchedAttendanceDate]);

  // Real-time Student Attendance Entries Listener (Read-isolated: Student reads ONLY own entries)
  useEffect(() => {
    if (!authReady || !isFirebaseConfigured || !firebaseUser || !firebaseUser.emailVerified) {
      setCloudAttendanceEntries([]);
      return;
    }

    const entriesQuery = isCloudAdmin
      ? query(collection(db, 'attendanceEntries'), limit(500))
      : query(
          collection(db, 'attendanceEntries'),
          where('ownerUid', '==', firebaseUser.uid),
          limit(80)
        );

    const unsubscribe = onSnapshot(
      entriesQuery,
      (snapshot) => {
        const items: StudentAttendanceEntry[] = [];
        snapshot.docs.forEach((d) => {
          const data = d.data();
          const st = normalizeAttendanceStatus(data.status);
          if (!st) return;
          items.push({
            id: d.id,
            date: String(data.date || ''),
            title: String(data.title || 'Haftalık Koro Provası'),
            studentId: String(data.studentId || ''),
            ownerUid: String(data.ownerUid || ''),
            voiceGroup: (data.voiceGroup as VoiceGroup) || '1. Ses',
            status: st,
            note: String(data.note || ''),
          });
        });
        items.sort((a, b) => b.date.localeCompare(a.date));
        setCloudAttendanceEntries(items);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'attendanceEntries');
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Yoklama geçmişi okunamadı.');
        }
      }
    );

    return () => unsubscribe();
  }, [authReady, firebaseUser, isCloudAdmin]);

  // Merged Songs
  const songs = useMemo(() => {
    if (cloudSongs !== null && cloudSongs.length > 0) {
      return cloudSongs;
    }
    return localSongs;
  }, [cloudSongs, localSongs]);

  // Merged Announcements (pinned first)
  const announcements = useMemo(() => {
    const source =
      cloudAnnouncements !== null && cloudAnnouncements.length > 0
        ? cloudAnnouncements
        : localAnnouncements;
    return [...source].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [cloudAnnouncements, localAnnouncements]);

  // Merged Readiness Records
  const mergedReadiness = useMemo(() => {
    const map = new Map<string, SongReadinessRecord>();
    localReadiness.forEach((r) => map.set(r.id, r));
    cloudReadiness.forEach((r) => map.set(r.id, r));
    return Array.from(map.values());
  }, [localReadiness, cloudReadiness]);

  // Merged Students (strictly ONLY exposed when Admin is unlocked)
  const students = useMemo(() => {
    if (!isAdminUnlocked) return [];
    const byId = new Map<string, StudentRecord>();
    localStudents.forEach((s) => byId.set(s.id, s));
    cloudStudents.forEach((s) => byId.set(s.id, s));
    return Array.from(byId.values());
  }, [isAdminUnlocked, localStudents, cloudStudents]);

  // Merged Attendance Records (Admin views cloud + local fallback sorted newest first)
  const attendanceRecords = useMemo<AttendanceRecord[]>(() => {
    const byDate = new Map<string, AttendanceRecord>();
    localAttendanceRecords.forEach((r) => {
      if (!r || !r.date) return;
      const cleanRecords: Record<string, AttendanceStatus> = {};
      Object.entries(r.records || {}).forEach(([k, v]) => {
        const st = normalizeAttendanceStatus(v);
        if (st) cleanRecords[k] = st;
      });
      byDate.set(r.date, {
        ...r,
        id: r.date,
        title: r.title || 'Haftalık Koro Provası',
        records: cleanRecords,
        notes: r.notes || {},
      });
    });
    cloudAttendanceRecords.forEach((r) => {
      byDate.set(r.date, r);
    });
    return Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [localAttendanceRecords, cloudAttendanceRecords]);

  const attendance = useMemo<AttendanceMap>(() => {
    const map: AttendanceMap = {};
    Object.entries(localAttendance).forEach(([dateStr, day]) => {
      const normalizedDay: Record<string, AttendanceStatus> = {};
      Object.entries(day || {}).forEach(([stuId, raw]) => {
        const st = normalizeAttendanceStatus(raw);
        if (st) normalizedDay[stuId] = st;
      });
      map[dateStr] = normalizedDay;
    });
    attendanceRecords.forEach((rec) => {
      map[rec.date] = { ...(map[rec.date] || {}), ...rec.records };
    });
    Object.entries(cloudAttendance).forEach(([dateStr, day]) => {
      map[dateStr] = { ...(map[dateStr] || {}), ...day };
    });
    return map;
  }, [localAttendance, attendanceRecords, cloudAttendance]);

  const registerStudent = useCallback(
    async (input: RegisterStudentInput) => {
      const cleanSchoolNo = input.schoolNumber.trim();
      const cleanPhone = input.phone.trim();
      const normalizedInputPhone = normalizePhone(cleanPhone);

      const duplicate = localStudents.find(
        (s) =>
          s.schoolNumber.trim().toLowerCase() === cleanSchoolNo.toLowerCase() ||
          (normalizedInputPhone.length >= 7 && normalizePhone(s.phone) === normalizedInputPhone)
      );
      if (duplicate) {
        throw new Error('Bu okul numarası veya telefon numarası ile kayıtlı bir öğrenci zaten var.');
      }

      const salt = generateSalt(16);
      const passwordHash = await hashPassword(input.password, salt);
      const studentId = makeDocId('stu');
      const ownerUid =
        firebaseUser && firebaseUser.emailVerified ? firebaseUser.uid : `local-${studentId}`;

      const newStudent: StudentRecord = {
        id: studentId,
        ownerUid,
        fullName: input.fullName.trim(),
        schoolNumber: cleanSchoolNo,
        phone: cleanPhone,
        className: input.className.trim().toUpperCase(),
        gender: input.gender,
        voiceGroup: input.voiceGroup,
        passwordHash,
        passwordSalt: salt,
      };

      setLocalStudents((prev) => [newStudent, ...prev]);

      let syncedToCloud = false;
      if (isFirebaseConfigured && firebaseUser && firebaseUser.emailVerified) {
        const path = `students/${studentId}`;
        try {
          await setDoc(doc(db, 'students', studentId), {
            ...newStudent,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          syncedToCloud = true;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }

      setStudentSession({
        id: newStudent.id,
        ownerUid: newStudent.ownerUid,
        fullName: newStudent.fullName,
        schoolNumber: newStudent.schoolNumber,
        phone: newStudent.phone,
        className: newStudent.className,
        gender: newStudent.gender,
        voiceGroup: newStudent.voiceGroup,
        syncedToCloud,
      });
      showToast('success', 'Kaydınız oluşturuldu. Hoş geldiniz!');
    },
    [firebaseUser, localStudents, showToast]
  );

  const loginStudent = useCallback(
    async (identifier: string, password: string) => {
      const cleanId = identifier.trim();
      const normalizedIdPhone = normalizePhone(cleanId);

      const pool = [...cloudStudents, ...localStudents];
      const matched = pool.find(
        (s) =>
          s.schoolNumber.trim().toLowerCase() === cleanId.toLowerCase() ||
          (normalizedIdPhone.length >= 7 && normalizePhone(s.phone) === normalizedIdPhone)
      );

      if (!matched) {
        throw new Error('Bu okul numarası veya telefon numarasına ait kayıt bulunamadı.');
      }

      if (matched.passwordHash.startsWith('demo_placeholder_')) {
        throw new Error(
          'Bu örnek öğrenci hesabıdır. Giriş yapmak için “Yeni Kayıt” sekmesinden kendi hesabınızı oluşturabilirsiniz.'
        );
      }

      const ok = await verifyPassword(password, matched.passwordSalt, matched.passwordHash);
      if (!ok) {
        throw new Error('Şifre hatalı. Lütfen kontrol edip tekrar deneyin.');
      }

      setStudentSession({
        id: matched.id,
        ownerUid: matched.ownerUid,
        fullName: matched.fullName,
        schoolNumber: matched.schoolNumber,
        phone: matched.phone,
        className: matched.className,
        gender: matched.gender,
        voiceGroup: matched.voiceGroup,
        syncedToCloud: Boolean(firebaseUser && matched.ownerUid === firebaseUser.uid),
      });
      showToast('success', `Tekrar hoş geldin, ${matched.fullName}!`);
    },
    [cloudStudents, firebaseUser, localStudents, showToast]
  );

  const logoutStudent = useCallback(() => {
    setStudentSession(null);
    showToast('success', 'Çıkış yapıldı.');
  }, [showToast]);

  const updateStudentProfile = useCallback(
    async (updates: {
      fullName: string;
      phone: string;
      className: string;
      voiceGroup: VoiceGroup;
    }) => {
      if (!studentSession) return;
      const clean = {
        fullName: updates.fullName.trim(),
        phone: updates.phone.trim(),
        className: updates.className.trim().toUpperCase(),
        voiceGroup: updates.voiceGroup,
      };

      setLocalStudents((prev) =>
        prev.map((s) => (s.id === studentSession.id ? { ...s, ...clean } : s))
      );

      setStudentSession((prev) => (prev ? { ...prev, ...clean } : null));

      if (
        isFirebaseConfigured &&
        firebaseUser &&
        firebaseUser.emailVerified &&
        studentSession.syncedToCloud
      ) {
        const path = `students/${studentSession.id}`;
        try {
          await updateDoc(doc(db, 'students', studentSession.id), {
            ...clean,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
      showToast('success', 'Profil bilgileriniz güncellendi.');
    },
    [firebaseUser, showToast, studentSession]
  );

  const changeStudentPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!studentSession) return;
      const currentRecord =
        cloudStudents.find((s) => s.id === studentSession.id) ||
        localStudents.find((s) => s.id === studentSession.id);

      if (!currentRecord) {
        throw new Error('Öğrenci kaydı bulunamadı.');
      }

      const valid = await verifyPassword(
        currentPassword,
        currentRecord.passwordSalt,
        currentRecord.passwordHash
      );
      if (!valid) {
        throw new Error('Mevcut şifreniz eşleşmiyor.');
      }

      const newSalt = generateSalt(16);
      const newHash = await hashPassword(newPassword, newSalt);

      setLocalStudents((prev) =>
        prev.map((s) =>
          s.id === studentSession.id
            ? { ...s, passwordHash: newHash, passwordSalt: newSalt }
            : s
        )
      );

      if (
        isFirebaseConfigured &&
        firebaseUser &&
        firebaseUser.emailVerified &&
        studentSession.syncedToCloud
      ) {
        const path = `students/${studentSession.id}`;
        try {
          await updateDoc(doc(db, 'students', studentSession.id), {
            passwordHash: newHash,
            passwordSalt: newSalt,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
      showToast('success', 'Şifreniz güncellendi.');
    },
    [cloudStudents, firebaseUser, localStudents, showToast, studentSession]
  );

  const linkStudentWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured) {
      throw new GoogleAuthError('Firebase yapılandırması bulunamadı.', false);
    }
    if (!studentSession) return;

    let user: User;
    try {
      const result = await signInWithPopup(auth, googleProvider);
      user = result.user;
    } catch (error) {
      if (isPopupBlockedOrUnsupported(error)) {
        if (isEmbeddedIframe()) {
          throw new GoogleAuthError(
            'Google ile giriş penceresi önizleme (iframe) içinde engellendi. Lütfen uygulamayı yeni sekmede açarak Google hesabınızı bağlayın.',
            true
          );
        }
        try {
          sessionStorage.setItem(STORAGE_KEYS.PENDING_REDIRECT_ROLE, 'student-link');
        } catch {
          // ignore
        }
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw translateGoogleAuthError(error);
    }

    if (!user.emailVerified) {
      throw new GoogleAuthError('Google hesabınızın e-posta adresi doğrulanmamış.', false);
    }

    const existingLocal = localStudents.find((s) => s.id === studentSession.id);
    if (!existingLocal) return;

    const updatedRecord: StudentRecord = {
      ...existingLocal,
      ownerUid: user.uid,
    };

    const path = `students/${studentSession.id}`;
    try {
      await setDoc(doc(db, 'students', studentSession.id), {
        ownerUid: updatedRecord.ownerUid,
        fullName: updatedRecord.fullName,
        schoolNumber: updatedRecord.schoolNumber,
        phone: updatedRecord.phone,
        className: updatedRecord.className,
        gender: updatedRecord.gender,
        voiceGroup: updatedRecord.voiceGroup,
        passwordHash: updatedRecord.passwordHash,
        passwordSalt: updatedRecord.passwordSalt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }

    setLocalStudents((prev) =>
      prev.map((s) => (s.id === studentSession.id ? updatedRecord : s))
    );
    setStudentSession((prev) =>
      prev ? { ...prev, ownerUid: user.uid, syncedToCloud: true } : null
    );
    showToast('success', 'Profiliniz Google ile buluta yedeklendi.');
  }, [localStudents, showToast, studentSession]);

  const setupAdminPin = useCallback(async (pin: string) => {
    const cleanPin = pin.trim();
    if (cleanPin.length < 4) {
      throw new Error('Yönetici PIN kodu en az 4 karakter olmalıdır.');
    }
    const salt = generateSalt(16);
    const hash = await hashPassword(cleanPin, salt);
    const cred: AdminPinCredential = { hash, salt };
    localStorage.setItem(STORAGE_KEYS.ADMIN_PIN_CRED, JSON.stringify(cred));
    sessionStorage.setItem(STORAGE_KEYS.ADMIN_UNLOCKED, 'true');
    setAdminPinCred(cred);
    setPinUnlocked(true);
  }, []);

  const unlockAdminWithPin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!adminPinCred) return false;
      const ok = await verifyPassword(pin.trim(), adminPinCred.salt, adminPinCred.hash);
      if (ok) {
        sessionStorage.setItem(STORAGE_KEYS.ADMIN_UNLOCKED, 'true');
        setPinUnlocked(true);
      }
      return ok;
    },
    [adminPinCred]
  );

  const signInAdminWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured) {
      throw new GoogleAuthError('Firebase yapılandırması bulunamadı.', false);
    }

    let user: User;
    try {
      const result = await signInWithPopup(auth, googleProvider);
      user = result.user;
    } catch (error) {
      if (isPopupBlockedOrUnsupported(error)) {
        if (isEmbeddedIframe()) {
          throw new GoogleAuthError(
            'Google ile giriş penceresi önizleme (iframe) içinde engellendi. Google ile giriş için uygulamayı yeni sekmede açın.',
            true
          );
        }
        try {
          sessionStorage.setItem(STORAGE_KEYS.PENDING_REDIRECT_ROLE, 'admin');
        } catch {
          // ignore
        }
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw translateGoogleAuthError(error);
    }

    if (
      !user.emailVerified ||
      user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
    ) {
      await signOut(auth);
      throw new GoogleAuthError(
        `Bu hesap (${user.email}) yetkili koro yöneticisi değil. Yetkili e-posta: ${BOOTSTRAPPED_ADMIN_EMAIL}`,
        false
      );
    }
    sessionStorage.setItem(STORAGE_KEYS.ADMIN_UNLOCKED, 'true');
    setPinUnlocked(true);
    showToast('success', 'Google Yönetici oturumu açıldı. Bulut senkronizasyonu aktif.');
  }, [showToast]);

  const lockAdmin = useCallback(async () => {
    sessionStorage.removeItem(STORAGE_KEYS.ADMIN_UNLOCKED);
    setPinUnlocked(false);
    if (isCloudAdmin) {
      await signOut(auth);
    }
    showToast('success', 'Yönetici paneli kilitlendi.');
  }, [isCloudAdmin, showToast]);

  const saveSong = useCallback(
    async (input: SongInput, existingId?: string) => {
      if (isFirebaseConfigured && !isCloudAdmin) {
        const msg = 'Buluta eser kaydetmek veya düzenlemek için Google Yönetici hesabıyla giriş yapmalısınız.';
        showToast('warning', msg);
        throw new Error(msg);
      }

      const id = existingId || makeDocId('song');
      const sanitizedSong: Song = {
        id,
        title: input.title.trim().slice(0, 160),
        composer: input.composer.trim().slice(0, 120),
        tempoOrKey: input.tempoOrKey.trim().slice(0, 80),
        lyricsBlocks: input.lyricsBlocks.slice(0, 120).map((b) => ({
          id: b.id.slice(0, 64),
          voicePart: b.voicePart,
          text: b.text.slice(0, 2000),
        })),
        voice1Url: sanitizeMediaUrl(input.voice1Url).slice(0, 1000),
        voice2Url: sanitizeMediaUrl(input.voice2Url).slice(0, 1000),
        karaokeUrl: sanitizeMediaUrl(input.karaokeUrl).slice(0, 1000),
        sheetMusicUrl: sanitizeMediaUrl(input.sheetMusicUrl),
        sheetMusicType: input.sheetMusicType,
        sheetMusicName: input.sheetMusicName.trim().slice(0, 160),
        published: input.published,
        createdBy: firebaseUser?.uid || 'local-admin',
      };

      if (sanitizedSong.sheetMusicUrl.length > 245000) {
        throw new Error(
          'Nota verisi Firestore sınırını aşıyor. Lütfen Firebase Storage yüklemesi veya URL bağlantısı kullanın.'
        );
      }

      if (isFirebaseConfigured && isCloudAdmin && firebaseUser) {
        const path = `songs/${id}`;
        try {
          if (existingId && cloudSongs?.some((s) => s.id === existingId)) {
            await updateDoc(doc(db, 'songs', id), {
              title: sanitizedSong.title,
              composer: sanitizedSong.composer,
              tempoOrKey: sanitizedSong.tempoOrKey,
              lyricsBlocks: sanitizedSong.lyricsBlocks,
              voice1Url: sanitizedSong.voice1Url,
              voice2Url: sanitizedSong.voice2Url,
              karaokeUrl: sanitizedSong.karaokeUrl,
              sheetMusicUrl: sanitizedSong.sheetMusicUrl,
              sheetMusicType: sanitizedSong.sheetMusicType,
              sheetMusicName: sanitizedSong.sheetMusicName,
              published: sanitizedSong.published,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, 'songs', id), {
              title: sanitizedSong.title,
              composer: sanitizedSong.composer,
              tempoOrKey: sanitizedSong.tempoOrKey,
              lyricsBlocks: sanitizedSong.lyricsBlocks,
              voice1Url: sanitizedSong.voice1Url,
              voice2Url: sanitizedSong.voice2Url,
              karaokeUrl: sanitizedSong.karaokeUrl,
              sheetMusicUrl: sanitizedSong.sheetMusicUrl,
              sheetMusicType: sanitizedSong.sheetMusicType,
              sheetMusicName: sanitizedSong.sheetMusicName,
              published: sanitizedSong.published,
              createdBy: firebaseUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          showToast('error', 'Eser buluta kaydedilirken hata oluştu.');
          handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
        }
      }

      setLocalSongs((prev) => {
        const exists = prev.some((s) => s.id === id);
        if (exists) {
          return prev.map((s) => (s.id === id ? sanitizedSong : s));
        }
        return [sanitizedSong, ...prev];
      });

      showToast('success', existingId ? 'Eser güncellendi.' : 'Yeni eser eklendi.');
    },
    [cloudSongs, firebaseUser, isCloudAdmin, showToast]
  );

  const deleteSong = useCallback(
    async (songId: string) => {
      const existsInCloud = cloudSongs === null || cloudSongs.some((s) => s.id === songId);
      const isLocalOnlySong = cloudSongs !== null && !existsInCloud;

      // Pure local/demo mode OR song doesn't exist in Firestore -> remove locally right away
      if (!isFirebaseConfigured || isLocalOnlySong) {
        setLocalSongs((prev) => prev.filter((s) => s.id !== songId));
        setCloudSongs((prev) => (prev ? prev.filter((s) => s.id !== songId) : prev));
        showToast('success', 'Eser silindi.');
        return;
      }

      if (!isCloudAdmin) {
        const msg = `Buluttan silmek için Google Yönetici hesabıyla (${BOOTSTRAPPED_ADMIN_EMAIL}) giriş yapmalısınız.`;
        showToast('warning', msg);
        throw new Error(msg);
      }

      try {
        await withTimeout(deleteDoc(doc(db, 'songs', songId)), 8000);
      } catch (error) {
        if (isFirestoreNotFoundError(error)) {
          // Document already removed on server -> clean up locally and close modal
          setLocalSongs((prev) => prev.filter((s) => s.id !== songId));
          setCloudSongs((prev) => (prev ? prev.filter((s) => s.id !== songId) : prev));
          showToast('success', 'Eser silindi.');
          return;
        }
        const friendlyMsg = getTurkishDeleteError(error, 'Eser');
        console.error('Eser silme hatası:', error);
        showToast('error', friendlyMsg);
        throw new Error(friendlyMsg);
      }

      setLocalSongs((prev) => prev.filter((s) => s.id !== songId));
      setCloudSongs((prev) => (prev ? prev.filter((s) => s.id !== songId) : prev));
      showToast('success', 'Eser silindi.');
    },
    [cloudSongs, isCloudAdmin, showToast]
  );

  const seedDemoSongsToCloud = useCallback(async () => {
    if (!isFirebaseConfigured || !isCloudAdmin || !firebaseUser) {
      throw new Error('Örnek eserleri buluta aktarmak için Google Yönetici hesabıyla giriş yapmalısınız.');
    }
    const batch = writeBatch(db);
    DEMO_SONGS.forEach((song) => {
      const refDoc = doc(db, 'songs', song.id);
      batch.set(refDoc, {
        title: song.title,
        composer: song.composer,
        tempoOrKey: song.tempoOrKey,
        lyricsBlocks: song.lyricsBlocks,
        voice1Url: song.voice1Url,
        voice2Url: song.voice2Url,
        karaokeUrl: song.karaokeUrl,
        sheetMusicUrl: song.sheetMusicUrl,
        sheetMusicType: song.sheetMusicType,
        sheetMusicName: song.sheetMusicName,
        published: true,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
      showToast('success', 'Örnek eserler ve notalar buluta aktarıldı.');
    } catch (error) {
      showToast('error', 'Örnek eserler buluta aktarılamadı.');
      handleFirestoreError(error, OperationType.WRITE, 'songs');
    }
  }, [firebaseUser, isCloudAdmin, showToast]);

  const uploadSheetMusicFile = useCallback(
    async (
      songId: string,
      file: File
    ): Promise<{ url: string; type: SheetMusicType; name: string; storageWarning?: string }> => {
      const isPdf = file.type === 'application/pdf';
      const isImg = file.type.startsWith('image/');
      if (!isPdf && !isImg) {
        throw new Error('Sadece PNG, JPG, WEBP görsel veya PDF nota dosyası yükleyebilirsiniz.');
      }
      if (file.size > 15 * 1024 * 1024) {
        throw new Error('Dosya boyutu 15 MB sınırını aşamaz.');
      }

      if (isFirebaseConfigured && !isCloudAdmin) {
        throw new Error(
          'Nota dosyasını Firebase Storage’a yüklemek için önce Google Yönetici hesabıyla giriş yapın veya Google Drive/PDF linki yapıştırın.'
        );
      }

      const detectedType: SheetMusicType = isPdf ? 'pdf' : 'image';
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

      if (isFirebaseConfigured && isCloudAdmin) {
        try {
          const storageRef = ref(storage, `sheet-music/${songId}/${Date.now()}_${safeName}`);
          await uploadBytes(storageRef, file, { contentType: file.type });
          const downloadUrl = await getDownloadURL(storageRef);
          showToast('success', 'Nota dosyası Firebase Storage’a yüklendi.');
          return { url: downloadUrl, type: detectedType, name: file.name };
        } catch (err) {
          console.warn('Firebase Storage yüklemesi başarısız:', err);
          if (file.size <= 160 * 1024) {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = () => reject(new Error('Dosya okunamadı.'));
              reader.readAsDataURL(file);
            });
            return {
              url: dataUrl,
              type: detectedType,
              name: file.name,
              storageWarning:
                'Firebase Storage kuralları henüz etkinleştirilmediği için küçük nota doğrudan kaydedildi. Büyük PDF dosyaları için Firebase Console > Storage kurallarını yayınlayın veya Google Drive bağlantısı yapıştırın.',
            };
          }
          throw new Error(
            'Firebase Storage yüklemesi yetki hatası verdi (storage.rules henüz Firebase Console’dan dağıtılmamış olabilir). Google Drive/PDF bağlantısı yapıştırabilir veya Storage kurallarını etkinleştirebilirsiniz.'
          );
        }
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Dosya okunamadı.'));
        reader.readAsDataURL(file);
      });

      return { url: dataUrl, type: detectedType, name: file.name };
    },
    [isCloudAdmin, showToast]
  );

  const saveAnnouncement = useCallback(
    async (input: AnnouncementInput, existingId?: string) => {
      if (isFirebaseConfigured && !isCloudAdmin) {
        const msg = 'Duyuru yayınlamak için Google Yönetici hesabıyla giriş yapmalısınız.';
        showToast('warning', msg);
        throw new Error(msg);
      }

      const id = existingId || makeDocId('ann');
      const item: Announcement = {
        id,
        title: input.title.trim().slice(0, 120),
        body: input.body.trim().slice(0, 1000),
        pinned: input.pinned,
        published: input.published,
        createdBy: firebaseUser?.uid || 'local-admin',
        createdAt: new Date().toISOString(),
      };

      if (isFirebaseConfigured && isCloudAdmin && firebaseUser) {
        const path = `announcements/${id}`;
        try {
          if (existingId && cloudAnnouncements?.some((a) => a.id === existingId)) {
            await updateDoc(doc(db, 'announcements', id), {
              title: item.title,
              body: item.body,
              pinned: item.pinned,
              published: item.published,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, 'announcements', id), {
              title: item.title,
              body: item.body,
              pinned: item.pinned,
              published: item.published,
              createdBy: firebaseUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          showToast('error', 'Duyuru kaydedilemedi.');
          handleFirestoreError(
            error,
            existingId ? OperationType.UPDATE : OperationType.CREATE,
            path
          );
        }
      }

      setLocalAnnouncements((prev) => {
        const exists = prev.some((a) => a.id === id);
        if (exists) return prev.map((a) => (a.id === id ? item : a));
        return [item, ...prev];
      });
      showToast('success', existingId ? 'Duyuru güncellendi.' : 'Duyuru yayınlandı.');
    },
    [cloudAnnouncements, firebaseUser, isCloudAdmin, showToast]
  );

  const deleteAnnouncement = useCallback(
    async (announcementId: string) => {
      const existsInCloud =
        cloudAnnouncements === null || cloudAnnouncements.some((a) => a.id === announcementId);
      const isLocalOnly = cloudAnnouncements !== null && !existsInCloud;

      if (!isFirebaseConfigured || isLocalOnly) {
        setLocalAnnouncements((prev) => prev.filter((a) => a.id !== announcementId));
        setCloudAnnouncements((prev) => (prev ? prev.filter((a) => a.id !== announcementId) : prev));
        showToast('success', 'Duyuru silindi.');
        return;
      }

      if (!isCloudAdmin) {
        const msg = `Duyuruyu buluttan silmek için Google Yönetici hesabıyla (${BOOTSTRAPPED_ADMIN_EMAIL}) giriş yapmalısınız.`;
        showToast('warning', msg);
        throw new Error(msg);
      }

      try {
        await withTimeout(deleteDoc(doc(db, 'announcements', announcementId)), 8000);
      } catch (error) {
        if (isFirestoreNotFoundError(error)) {
          setLocalAnnouncements((prev) => prev.filter((a) => a.id !== announcementId));
          setCloudAnnouncements((prev) => (prev ? prev.filter((a) => a.id !== announcementId) : prev));
          showToast('success', 'Duyuru silindi.');
          return;
        }
        const friendlyMsg = getTurkishDeleteError(error, 'Duyuru');
        console.error('Duyuru silme hatası:', error);
        showToast('error', friendlyMsg);
        throw new Error(friendlyMsg);
      }

      setLocalAnnouncements((prev) => prev.filter((a) => a.id !== announcementId));
      setCloudAnnouncements((prev) => (prev ? prev.filter((a) => a.id !== announcementId) : prev));
      showToast('success', 'Duyuru silindi.');
    },
    [cloudAnnouncements, isCloudAdmin, showToast]
  );

  const saveAttendanceSession = useCallback(
    async (input: SaveAttendanceInput) => {
      const dateStr = input.date.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        const msg = 'Lütfen geçerli bir prova tarihi seçin.';
        showToast('warning', msg);
        throw new Error(msg);
      }

      const cleanTitle = (input.title || '').trim().slice(0, 120) || 'Haftalık Koro Provası';
      const cleanRecords: Record<string, AttendanceStatus> = {};
      Object.entries(input.records || {}).forEach(([stuId, raw]) => {
        const st = normalizeAttendanceStatus(raw);
        if (st && stuId) cleanRecords[stuId] = st;
      });
      const cleanNotes: Record<string, string> = {};
      Object.entries(input.notes || {}).forEach(([stuId, note]) => {
        const trimmed = (note || '').trim().slice(0, 200);
        if (trimmed && cleanRecords[stuId]) {
          cleanNotes[stuId] = trimmed;
        }
      });

      const nextRecord: AttendanceRecord = {
        id: dateStr,
        date: dateStr,
        title: cleanTitle,
        records: cleanRecords,
        notes: cleanNotes,
        createdBy: firebaseUser?.uid || 'local-admin',
        updatedAt: new Date().toISOString(),
      };

      // Update local state right away
      setLocalAttendanceRecords((prev) => {
        const others = prev.filter((r) => r.date !== dateStr);
        return [nextRecord, ...others].sort((a, b) => b.date.localeCompare(a.date));
      });
      setLocalAttendance((prev) => ({
        ...prev,
        [dateStr]: cleanRecords,
      }));

      if (isFirebaseConfigured && isCloudAdmin && firebaseUser) {
        const path = `attendance/${dateStr}`;
        try {
          const existingEntriesSnap = await getDocs(
            query(
              collection(db, 'attendanceEntries'),
              where('date', '==', dateStr),
              limit(250)
            )
          );
          const existingEntryIds = new Set(existingEntriesSnap.docs.map((d) => d.id));

          const batch = writeBatch(db);
          const dateRef = doc(db, 'attendance', dateStr);
          const dateExists = cloudAttendanceRecords.some((r) => r.id === dateStr);

          if (dateExists) {
            batch.update(dateRef, {
              title: cleanTitle,
              records: cleanRecords,
              notes: cleanNotes,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(dateRef, {
              date: dateStr,
              title: cleanTitle,
              records: cleanRecords,
              notes: cleanNotes,
              createdBy: firebaseUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          // Mirror per-student read-isolated entries
          Object.entries(cleanRecords).forEach(([studentId, status]) => {
            const stu = students.find((s) => s.id === studentId);
            if (!stu) return;
            const entryId = `${dateStr}__${studentId}`;
            const entryRef = doc(db, 'attendanceEntries', entryId);
            const note = cleanNotes[studentId] || '';

            if (existingEntryIds.has(entryId)) {
              batch.update(entryRef, {
                title: cleanTitle,
                voiceGroup: stu.voiceGroup,
                status,
                note,
                updatedBy: firebaseUser.uid,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(entryRef, {
                date: dateStr,
                title: cleanTitle,
                studentId,
                ownerUid: stu.ownerUid || `local-${studentId}`,
                voiceGroup: stu.voiceGroup,
                status,
                note,
                updatedBy: firebaseUser.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          });

          await batch.commit();
          showToast('success', 'Yoklama buluta kaydedildi.');
        } catch (error) {
          showToast('error', 'Yoklama buluta kaydedilirken hata oluştu.');
          handleFirestoreError(error, OperationType.WRITE, path);
        }
      } else if (isFirebaseConfigured && !isCloudAdmin) {
        showToast(
          'warning',
          'Yoklama bu cihazda kaydedildi. Buluta kaydetmek için Google Yönetici hesabıyla giriş yapmalısınız.'
        );
      } else {
        showToast('success', 'Yoklama kaydedildi.');
      }
    },
    [cloudAttendanceRecords, firebaseUser, isCloudAdmin, showToast, students]
  );

  const deleteAttendanceSession = useCallback(
    async (dateStr: string) => {
      const existsInCloud = cloudAttendanceRecords.some((r) => r.date === dateStr);
      if (!isFirebaseConfigured || !existsInCloud) {
        setLocalAttendanceRecords((prev) => prev.filter((r) => r.date !== dateStr));
        setLocalAttendance((prev) => {
          const next = { ...prev };
          delete next[dateStr];
          return next;
        });
        showToast('success', 'Yoklama kaydı silindi.');
        return;
      }

      if (!isCloudAdmin) {
        const msg = `Yoklamayı buluttan silmek için Google Yönetici hesabıyla (${BOOTSTRAPPED_ADMIN_EMAIL}) giriş yapmalısınız.`;
        showToast('warning', msg);
        throw new Error(msg);
      }

      try {
        const entriesSnap = await withTimeout(
          getDocs(
            query(collection(db, 'attendanceEntries'), where('date', '==', dateStr), limit(250))
          ),
          8000
        );
        const batch = writeBatch(db);
        batch.delete(doc(db, 'attendance', dateStr));
        entriesSnap.docs.forEach((d) => batch.delete(d.ref));
        await withTimeout(batch.commit(), 8000);
      } catch (error) {
        if (!isFirestoreNotFoundError(error)) {
          const friendlyMsg = getTurkishDeleteError(error, 'Yoklama kaydı');
          console.error('Yoklama silme hatası:', error);
          showToast('error', friendlyMsg);
          throw new Error(friendlyMsg);
        }
      }

      setLocalAttendanceRecords((prev) => prev.filter((r) => r.date !== dateStr));
      setCloudAttendanceRecords((prev) => prev.filter((r) => r.date !== dateStr));
      setLocalAttendance((prev) => {
        const next = { ...prev };
        delete next[dateStr];
        return next;
      });
      setCloudAttendance((prev) => {
        const next = { ...prev };
        delete next[dateStr];
        return next;
      });
      showToast('success', 'Yoklama kaydı silindi.');
    },
    [cloudAttendanceRecords, isCloudAdmin, showToast]
  );

  const toggleAttendance = useCallback(
    async (
      dateStr: string,
      studentId: string,
      _voiceGroup: VoiceGroup,
      status: AttendanceStatus
    ) => {
      const existingRec = attendanceRecords.find((r) => r.date === dateStr);
      await saveAttendanceSession({
        date: dateStr,
        title: existingRec?.title || 'Haftalık Koro Provası',
        records: {
          ...(existingRec?.records || {}),
          [studentId]: status,
        },
        notes: existingRec?.notes || {},
      });
    },
    [attendanceRecords, saveAttendanceSession]
  );

  const getStudentAttendanceSummary = useCallback(
    (studentId: string): StudentAttendanceSummary => {
      const byDate = new Map<string, StudentAttendanceEntry>();

      // Local records (works offline and for demo/local-only accounts)
      attendanceRecords.forEach((rec) => {
        const st = rec.records[studentId];
        if (!st) return;
        byDate.set(rec.date, {
          id: `${rec.date}__${studentId}`,
          date: rec.date,
          title: rec.title || 'Haftalık Koro Provası',
          studentId,
          ownerUid: studentSession?.ownerUid || '',
          voiceGroup: studentSession?.voiceGroup || '1. Ses',
          status: st,
          note: rec.notes?.[studentId] || '',
        });
      });

      // Cloud read-isolated entries override local entries when present
      cloudAttendanceEntries.forEach((entry) => {
        if (entry.studentId === studentId) {
          byDate.set(entry.date, entry);
        }
      });

      const sorted = Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
      const total = sorted.length;
      const present = sorted.filter((e) => e.status === 'present').length;
      const absent = sorted.filter((e) => e.status === 'absent').length;
      const excused = sorted.filter((e) => e.status === 'excused').length;
      const late = sorted.filter((e) => e.status === 'late').length;
      const attendanceRate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

      return {
        total,
        present,
        absent,
        excused,
        late,
        attendanceRate,
        recentRecords: sorted.slice(0, 4),
      };
    },
    [attendanceRecords, cloudAttendanceEntries, studentSession]
  );

  const loadAttendanceForDate = useCallback((dateStr: string) => {
    setWatchedAttendanceDate(dateStr);
  }, []);

  const toggleSongReady = useCallback(
    async (songId: string) => {
      if (!studentSession) {
        showToast('warning', 'Hazırlık durumunu işaretlemek için öğrenci girişi yapmalısınız.');
        return;
      }

      const entryId = `${songId}__${studentSession.id}`;
      const existing = mergedReadiness.find((r) => r.id === entryId);
      const nextReady = !(existing?.ready ?? false);

      const record: SongReadinessRecord = {
        id: entryId,
        songId,
        studentId: studentSession.id,
        ownerUid: studentSession.ownerUid,
        voiceGroup: studentSession.voiceGroup,
        ready: nextReady,
      };

      setLocalReadiness((prev) => {
        const idx = prev.findIndex((r) => r.id === entryId);
        if (idx >= 0) {
          return prev.map((r) => (r.id === entryId ? record : r));
        }
        return [...prev, record];
      });

      if (
        isFirebaseConfigured &&
        firebaseUser &&
        firebaseUser.emailVerified &&
        studentSession.syncedToCloud
      ) {
        const path = `songReadiness/${entryId}`;
        try {
          if (cloudReadiness.some((r) => r.id === entryId)) {
            await updateDoc(doc(db, 'songReadiness', entryId), {
              ready: nextReady,
              voiceGroup: studentSession.voiceGroup,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, 'songReadiness', entryId), {
              songId,
              studentId: studentSession.id,
              ownerUid: firebaseUser.uid,
              voiceGroup: studentSession.voiceGroup,
              ready: nextReady,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          // Do not crash UX if song is a local-only demo song not yet seeded to Firestore
          console.warn('Hazırlık durumu buluta yazılamadı:', error);
        }
      }

      showToast(
        'success',
        nextReady ? 'Eser "Çalıştım / Hazırım" olarak işaretlendi.' : 'Hazır işareti kaldırıldı.'
      );
    },
    [cloudReadiness, firebaseUser, mergedReadiness, showToast, studentSession]
  );

  const isSongReadyForCurrentStudent = useCallback(
    (songId: string): boolean => {
      if (!studentSession) return false;
      const entryId = `${songId}__${studentSession.id}`;
      return Boolean(mergedReadiness.find((r) => r.id === entryId)?.ready);
    },
    [mergedReadiness, studentSession]
  );

  const getSongReadinessCounts = useCallback(
    (songId: string) => {
      const items = mergedReadiness.filter((r) => r.songId === songId && r.ready);
      return {
        total: items.length,
        voice1: items.filter((r) => r.voiceGroup === '1. Ses').length,
        voice2: items.filter((r) => r.voiceGroup === '2. Ses').length,
      };
    },
    [mergedReadiness]
  );

  const value: ChoirContextValue = {
    authReady,
    firebaseUser,
    isCloudConnected,
    isCloudAdmin,
    isAdminUnlocked,
    hasAdminPinConfigured: Boolean(adminPinCred),
    studentSession,
    songs,
    announcements,
    students,
    attendance,
    attendanceRecords,
    studentAttendanceEntries: cloudAttendanceEntries,
    cloudError,
    toast,
    registerStudent,
    loginStudent,
    logoutStudent,
    updateStudentProfile,
    changeStudentPassword,
    linkStudentWithGoogle,
    setupAdminPin,
    unlockAdminWithPin,
    signInAdminWithGoogle,
    lockAdmin,
    saveSong,
    deleteSong,
    seedDemoSongsToCloud,
    uploadSheetMusicFile,
    saveAnnouncement,
    deleteAnnouncement,
    toggleAttendance,
    saveAttendanceSession,
    deleteAttendanceSession,
    getStudentAttendanceSummary,
    loadAttendanceForDate,
    toggleSongReady,
    isSongReadyForCurrentStudent,
    getSongReadinessCounts,
    showToast,
    dismissToast,
    clearCloudError: () => setCloudError(null),
  };

  return <ChoirContext.Provider value={value}>{children}</ChoirContext.Provider>;
};

export function useChoir() {
  const ctx = useContext(ChoirContext);
  if (!ctx) {
    throw new Error('useChoir must be used inside ChoirProvider');
  }
  return ctx;
}
