export type VoicePart = '1. Ses' | '2. Ses' | 'Ortak';
export type VoiceGroup = '1. Ses' | '2. Ses';
export type Gender = 'Kız' | 'Erkek';
export type SheetMusicType = 'none' | 'image' | 'pdf' | 'link';
export type AttendanceStatus = 'present' | 'absent' | 'excused' | 'late';

export const ATTENDANCE_STATUS_META: Record<
  AttendanceStatus,
  {
    label: string;
    shortLabel: string;
    activeClass: string;
    badgeClass: string;
    textClass: string;
    dotClass: string;
  }
> = {
  present: {
    label: 'Geldi',
    shortLabel: 'Geldi',
    activeClass: 'border-emerald-600 bg-emerald-600 text-white shadow-xs',
    badgeClass: 'border border-emerald-200 bg-emerald-50 text-emerald-800',
    textClass: 'text-emerald-700',
    dotClass: 'bg-emerald-600',
  },
  absent: {
    label: 'Gelmedi',
    shortLabel: 'Gelmedi',
    activeClass: 'border-[#C8102E] bg-[#C8102E] text-white shadow-xs',
    badgeClass: 'border border-rose-200 bg-rose-50 text-[#9B0D24]',
    textClass: 'text-[#C8102E]',
    dotClass: 'bg-[#C8102E]',
  },
  excused: {
    label: 'İzinli',
    shortLabel: 'İzinli',
    activeClass: 'border-amber-500 bg-amber-500 text-white shadow-xs',
    badgeClass: 'border border-amber-200 bg-amber-50 text-amber-900',
    textClass: 'text-amber-700',
    dotClass: 'bg-amber-500',
  },
  late: {
    label: 'Geç Kaldı',
    shortLabel: 'Geç',
    activeClass: 'border-sky-600 bg-sky-600 text-white shadow-xs',
    badgeClass: 'border border-sky-200 bg-sky-50 text-sky-900',
    textClass: 'text-sky-700',
    dotClass: 'bg-sky-600',
  },
};

export function normalizeAttendanceStatus(raw: unknown): AttendanceStatus | undefined {
  if (raw === 'present' || raw === 'Var') return 'present';
  if (raw === 'absent' || raw === 'Yok') return 'absent';
  if (raw === 'excused') return 'excused';
  if (raw === 'late') return 'late';
  return undefined;
}

export interface LyricBlock {
  id: string;
  voicePart: VoicePart;
  text: string;
}

export interface Song {
  id: string;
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
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  published: boolean;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SongReadinessRecord {
  id: string;
  songId: string;
  studentId: string;
  ownerUid: string;
  voiceGroup: VoiceGroup;
  ready: boolean;
}

export interface StudentRecord {
  id: string;
  ownerUid: string;
  fullName: string;
  schoolNumber: string;
  phone: string;
  className: string;
  gender: Gender;
  voiceGroup: VoiceGroup;
  passwordHash: string;
  passwordSalt: string;
  createdAt?: string;
  updatedAt?: string;
}

/** Public-safe student session persisted in localStorage (never contains passwordHash/salt) */
export interface StudentSession {
  id: string;
  ownerUid: string;
  fullName: string;
  schoolNumber: string;
  phone: string;
  className: string;
  gender: Gender;
  voiceGroup: VoiceGroup;
  syncedToCloud: boolean;
}

export interface AttendanceRecord {
  id: string; // YYYY-MM-DD
  date: string; // YYYY-MM-DD
  title: string;
  records: Record<string, AttendanceStatus>;
  notes: Record<string, string>;
  createdBy?: string;
  updatedAt?: string;
}

export interface StudentAttendanceEntry {
  id: string; // `${date}__${studentId}`
  date: string;
  title: string;
  studentId: string;
  ownerUid: string;
  voiceGroup: VoiceGroup;
  status: AttendanceStatus;
  note: string;
}

export interface StudentAttendanceSummary {
  total: number;
  present: number;
  absent: number;
  excused: number;
  late: number;
  attendanceRate: number;
  recentRecords: StudentAttendanceEntry[];
}

export interface AttendanceMap {
  [dateStr: string]: {
    [studentId: string]: AttendanceStatus;
  };
}

export interface ToastMessage {
  id: number;
  type: 'success' | 'warning' | 'error';
  text: string;
}
