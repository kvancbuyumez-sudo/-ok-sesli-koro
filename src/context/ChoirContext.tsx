import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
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
  db,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  storage,
  testConnection,
} from '../firebase';
import {
  DEMO_ANNOUNCEMENTS,
  DEMO_ATTENDANCE,
  DEMO_SONGS,
  DEMO_STUDENTS,
  getTodayIsoDate,
} from '../demoData';
import type {
  Announcement,
  AttendanceMap,
  AttendanceStatus,
  Gender,
  LyricBlock,
  SheetMusicType,
  Song,
  SongReadinessRecord,
  StudentRecord,
  StudentSession,
  ToastMessage,
  VoiceGroup,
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
  ADMIN_PIN_CRED: 'koroportali_admin_pin_v1',
  ADMIN_UNLOCKED: 'koroportali_admin_unlocked_v1',
};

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
  const [cloudAttendance, setCloudAttendance] = useState<AttendanceMap>({});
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

  // Firebase Auth & Connectivity Init
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      setIsCloudConnected(false);
      return;
    }

    testConnection().then((ok) => setIsCloudConnected(ok));

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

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

  // Real-time Attendance Listener (Strictly Admin Only)
  useEffect(() => {
    if (!authReady || !isFirebaseConfigured || !isCloudAdmin || !watchedAttendanceDate) {
      return;
    }

    const entriesPath = `attendance/${watchedAttendanceDate}/entries`;
    const q = query(collection(db, entriesPath), limit(250));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const dayMap: Record<string, AttendanceStatus> = {};
        snapshot.docs.forEach((d) => {
          const data = d.data();
          const st = data.status === 'Yok' ? 'Yok' : 'Var';
          dayMap[d.id] = st;
        });
        setCloudAttendance((prev) => ({
          ...prev,
          [watchedAttendanceDate]: dayMap,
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

  const attendance = useMemo(() => {
    return {
      ...localAttendance,
      ...cloudAttendance,
    };
  }, [localAttendance, cloudAttendance]);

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
    if (!isFirebaseConfigured || !studentSession) return;
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    if (!user.emailVerified) {
      throw new Error('Google hesabınızın e-posta adresi doğrulanmamış.');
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
      throw new Error('Firebase yapılandırması bulunamadı.');
    }
    const result = await signInWithPopup(auth, googleProvider);
    if (
      !result.user.emailVerified ||
      result.user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
    ) {
      await signOut(auth);
      throw new Error(
        `Bu hesap (${result.user.email}) yetkili koro yöneticisi değil. Yetkili e-posta: ${BOOTSTRAPPED_ADMIN_EMAIL}`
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
      if (isFirebaseConfigured && !isCloudAdmin) {
        const msg = 'Buluttan silmek için Google Yönetici hesabıyla giriş yapmalısınız.';
        showToast('warning', msg);
        throw new Error(msg);
      }

      if (isFirebaseConfigured && isCloudAdmin) {
        const path = `songs/${songId}`;
        try {
          await deleteDoc(doc(db, 'songs', songId));
        } catch (error) {
          showToast('error', 'Eser buluttan silinirken hata oluştu.');
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      }

      setLocalSongs((prev) => prev.filter((s) => s.id !== songId));
      showToast('success', 'Eser silindi.');
    },
    [isCloudAdmin, showToast]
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
      if (isFirebaseConfigured && !isCloudAdmin) {
        const msg = 'Duyuruyu buluttan silmek için Google Yönetici hesabıyla giriş yapmalısınız.';
        showToast('warning', msg);
        throw new Error(msg);
      }

      if (isFirebaseConfigured && isCloudAdmin) {
        const path = `announcements/${announcementId}`;
        try {
          await deleteDoc(doc(db, 'announcements', announcementId));
        } catch (error) {
          showToast('error', 'Duyuru silinemedi.');
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      }

      setLocalAnnouncements((prev) => prev.filter((a) => a.id !== announcementId));
      showToast('success', 'Duyuru silindi.');
    },
    [isCloudAdmin, showToast]
  );

  const toggleAttendance = useCallback(
    async (
      dateStr: string,
      studentId: string,
      voiceGroup: VoiceGroup,
      status: AttendanceStatus
    ) => {
      setLocalAttendance((prev) => ({
        ...prev,
        [dateStr]: {
          ...(prev[dateStr] || {}),
          [studentId]: status,
        },
      }));

      if (isFirebaseConfigured && isCloudAdmin && firebaseUser) {
        const dateDocPath = `attendance/${dateStr}`;
        const entryPath = `attendance/${dateStr}/entries/${studentId}`;
        try {
          await setDoc(
            doc(db, 'attendance', dateStr),
            {
              date: dateStr,
              createdBy: firebaseUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          await setDoc(doc(db, 'attendance', dateStr, 'entries', studentId), {
            date: dateStr,
            studentId,
            voiceGroup,
            status,
            updatedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          showToast('error', 'Yoklama buluta kaydedilemedi.');
          handleFirestoreError(error, OperationType.WRITE, `${dateDocPath} | ${entryPath}`);
        }
      }
    },
    [firebaseUser, isCloudAdmin, showToast]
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
