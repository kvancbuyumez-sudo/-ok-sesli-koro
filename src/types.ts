export type VoicePart = '1. Ses' | '2. Ses' | 'Ortak';
export type VoiceGroup = '1. Ses' | '2. Ses';
export type Gender = 'Kız' | 'Erkek';
export type SheetMusicType = 'none' | 'image' | 'pdf' | 'link';
export type AttendanceStatus = 'Var' | 'Yok';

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
