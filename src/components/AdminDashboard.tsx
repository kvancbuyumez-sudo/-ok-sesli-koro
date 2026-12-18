import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  CheckCircle2,
  CloudUpload,
  Edit3,
  FileText,
  Lock,
  Megaphone,
  Music,
  Pin,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useChoir } from '../context/ChoirContext';
import { getTodayIsoDate } from '../demoData';
import { BOOTSTRAPPED_ADMIN_EMAIL, isFirebaseConfigured } from '../firebase';
import type { Announcement, AttendanceStatus, Song, VoiceGroup } from '../types';
import { getSheetPreviewUrl, sanitizeMediaUrl } from '../utils/security';
import { AdminSongEditor } from './AdminSongEditor';
import { SchoolLogo } from './SchoolLogo';

type DeleteConfirmTarget =
  | { kind: 'song'; id: string; title: string }
  | { kind: 'announcement'; id: string; title: string };

export const AdminDashboard: React.FC = () => {
  const {
    isAdminUnlocked,
    isCloudAdmin,
    firebaseUser,
    hasAdminPinConfigured,
    setupAdminPin,
    unlockAdminWithPin,
    signInAdminWithGoogle,
    lockAdmin,
    songs,
    announcements,
    students,
    attendance,
    deleteSong,
    seedDemoSongsToCloud,
    saveAnnouncement,
    deleteAnnouncement,
    toggleAttendance,
    loadAttendanceForDate,
    getSongReadinessCounts,
    isCloudConnected,
  } = useChoir();

  // Auth Gate state
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [authErr, setAuthErr] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard tabs
  const [activeTab, setActiveTab] = useState<
    'repertoire' | 'attendance' | 'students' | 'announcements'
  >('repertoire');
  const [editingSong, setEditingSong] = useState<Song | null | undefined>(undefined);
  const [printingSong, setPrintingSong] = useState<Song | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIsoDate());
  const [studentSearch, setStudentSearch] = useState('');
  const [voiceFilter, setVoiceFilter] = useState<'all' | VoiceGroup>('all');
  const [seedingMsg, setSeedingMsg] = useState('');

  // In-app delete confirmation modal state (replaces window.confirm)
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmTarget | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Announcement form state
  const [editingAnn, setEditingAnn] = useState<Announcement | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(true);
  const [annPublished, setAnnPublished] = useState(true);
  const [annBusy, setAnnBusy] = useState(false);
  const [annErr, setAnnErr] = useState('');

  useEffect(() => {
    if (isAdminUnlocked) {
      loadAttendanceForDate(selectedDate);
    }
  }, [isAdminUnlocked, selectedDate, loadAttendanceForDate]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (voiceFilter !== 'all' && s.voiceGroup !== voiceFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.schoolNumber.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q)
      );
    });
  }, [students, studentSearch, voiceFilter]);

  // Trigger print when printingSong is chosen
  const handlePrintSongSheet = (song: Song) => {
    setPrintingSong(song);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  // --- ADMIN AUTH GATE ---
  if (!isAdminUnlocked) {
    const handlePinSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setAuthErr('');
      setAuthBusy(true);
      try {
        if (!hasAdminPinConfigured) {
          if (pinInput.trim().length < 4) {
            setAuthErr('PIN kodu en az 4 karakter olmalıdır.');
            setAuthBusy(false);
            return;
          }
          if (pinInput !== pinConfirm) {
            setAuthErr('PIN kodları eşleşmiyor.');
            setAuthBusy(false);
            return;
          }
          await setupAdminPin(pinInput);
        } else {
          const ok = await unlockAdminWithPin(pinInput);
          if (!ok) {
            setAuthErr('PIN kodu hatalı.');
          }
        }
      } catch (err) {
        setAuthErr(err instanceof Error ? err.message : 'Giriş yapılamadı.');
      } finally {
        setAuthBusy(false);
      }
    };

    const handleGoogleAdmin = async () => {
      setAuthErr('');
      setAuthBusy(true);
      try {
        await signInAdminWithGoogle();
      } catch (err) {
        setAuthErr(err instanceof Error ? err.message : 'Google girişi başarısız.');
      } finally {
        setAuthBusy(false);
      }
    };

    return (
      <div className="max-w-lg mx-auto px-4 py-10">
        <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#0B2545] text-white flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#0B2545] font-display">
                Yönetici (Öğretmen) Girişi
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Eser ekleme, yoklama alma ve koro listesi sadece yöneticiye açıktır.
              </p>
            </div>
          </div>

          {authErr && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {authErr}
            </div>
          )}

          {isCloudConnected && (
            <div className="rounded-xl border border-[#0B2545]/20 bg-[#0B2545]/[0.04] p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-[#0B2545]">
                    Bulut Senkronizasyonlu Yönetici Girişi
                  </h2>
                  <p className="text-xs text-slate-700 mt-0.5">
                    Öğrencilerin telefonlarına anlık eser, duyuru ve nota göndermek için yetkili
                    Google hesabınızla ({BOOTSTRAPPED_ADMIN_EMAIL}) giriş yapın.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleGoogleAdmin}
                disabled={authBusy}
                className="w-full min-h-[44px] rounded-xl bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#002855] transition disabled:opacity-50"
              >
                Google ile Yönetici Girişi Yap
              </button>
            </div>
          )}

          <div className="relative flex items-center justify-center">
            <div className="border-t border-slate-200 w-full" />
            <span className="bg-white px-3 text-xs text-slate-400 whitespace-nowrap">
              veya Yönetici PIN Kodu
            </span>
            <div className="border-t border-slate-200 w-full" />
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4">
            {!hasAdminPinConfigured && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
                İlk kez giriş yapıyorsunuz. Cihazınız için en az 4 haneli bir Yönetici PIN kodu
                belirleyin (Örneğin: 1923).
              </p>
            )}

            <div>
              <label htmlFor="admin-pin" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {hasAdminPinConfigured ? 'Yönetici PIN Kodu' : 'Yeni Yönetici PIN Kodu Belirle'}
              </label>
              <input
                id="admin-pin"
                type="password"
                inputMode="numeric"
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-center text-lg font-mono tracking-widest text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
              />
            </div>

            {!hasAdminPinConfigured && (
              <div>
                <label
                  htmlFor="admin-pin-confirm"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  PIN Kodu Tekrar
                </label>
                <input
                  id="admin-pin-confirm"
                  type="password"
                  inputMode="numeric"
                  required
                  value={pinConfirm}
                  onChange={(e) => setPinConfirm(e.target.value)}
                  placeholder="••••"
                  className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-center text-lg font-mono tracking-widest text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full min-h-[46px] rounded-xl bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#002855] transition disabled:opacity-50"
            >
              {hasAdminPinConfigured ? 'PIN ile Paneli Aç' : 'PIN Belirle ve Giriş Yap'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- LIVE STATS ---
  const totalStudents = students.length;
  const voice1Count = students.filter((s) => s.voiceGroup === '1. Ses').length;
  const voice2Count = students.filter((s) => s.voiceGroup === '2. Ses').length;
  const femaleCount = students.filter((s) => s.gender === 'Kız').length;
  const maleCount = students.filter((s) => s.gender === 'Erkek').length;

  const dateAttendance = attendance[selectedDate] || {};
  const voice1Students = students.filter((s) => s.voiceGroup === '1. Ses');
  const voice2Students = students.filter((s) => s.voiceGroup === '2. Ses');

  const presentCount = students.filter((s) => dateAttendance[s.id] === 'Var').length;
  const absentCount = students.filter((s) => dateAttendance[s.id] === 'Yok').length;

  const handleSeedCloud = async () => {
    setSeedingMsg('');
    try {
      await seedDemoSongsToCloud();
      setSeedingMsg('Örnek eserler buluta aktarıldı.');
    } catch (err) {
      setSeedingMsg(err instanceof Error ? err.message : 'Aktarım başarısız.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingBusy(true);
    try {
      if (deleteTarget.kind === 'song') {
        await deleteSong(deleteTarget.id);
      } else {
        await deleteAnnouncement(deleteTarget.id);
      }
      setDeleteTarget(null);
    } catch {
      // Context already shows toast warning/error; close modal so user sees toast & Google sign-in prompt
      setDeleteTarget(null);
    } finally {
      setDeletingBusy(false);
    }
  };

  const startEditAnnouncement = (ann: Announcement) => {
    setEditingAnn(ann);
    setAnnTitle(ann.title);
    setAnnBody(ann.body);
    setAnnPinned(ann.pinned);
    setAnnPublished(ann.published);
    setAnnErr('');
  };

  const resetAnnouncementForm = () => {
    setEditingAnn(null);
    setAnnTitle('');
    setAnnBody('');
    setAnnPinned(true);
    setAnnPublished(true);
    setAnnErr('');
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnnErr('');
    if (!annTitle.trim() || !annBody.trim()) {
      setAnnErr('Duyuru başlığı ve içeriği zorunludur.');
      return;
    }
    setAnnBusy(true);
    try {
      await saveAnnouncement(
        {
          title: annTitle,
          body: annBody,
          pinned: annPinned,
          published: annPublished,
        },
        editingAnn?.id
      );
      resetAnnouncementForm();
    } catch (err) {
      setAnnErr(err instanceof Error ? err.message : 'Duyuru kaydedilemedi.');
    } finally {
      setAnnBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 pb-24 md:pb-10 space-y-6">
      {/* Print-only dedicated sheet music container */}
      {printingSong && sanitizeMediaUrl(printingSong.sheetMusicUrl) && (
        <div className="hidden print-only print-sheet-container">
          <div className="border-b-2 border-[#0B2545] pb-3 mb-4">
            <div className="flex items-center gap-3">
              <SchoolLogo size="md" variant="print" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#0B2545]">
                  TED Kayseri Koleji - İki Sesli Koro Portalı
                </p>
                <h1 className="text-2xl font-bold text-black mt-0.5">{printingSong.title}</h1>
                <p className="text-sm text-slate-700">
                  {printingSong.composer}
                  {printingSong.tempoOrKey ? ` · ${printingSong.tempoOrKey}` : ''}
                </p>
              </div>
            </div>
          </div>
          {printingSong.sheetMusicType === 'image' ? (
            <img
              src={sanitizeMediaUrl(printingSong.sheetMusicUrl)}
              alt={`${printingSong.title} notası`}
              referrerPolicy="no-referrer"
              className="print-sheet-image"
            />
          ) : (
            <iframe
              src={getSheetPreviewUrl(printingSong.sheetMusicUrl, printingSong.sheetMusicType)}
              title={printingSong.title}
              className="w-full h-[920px]"
            />
          )}
        </div>
      )}

      {/* In-App Delete Confirmation Modal (replaces window.confirm) */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto sm:hidden" />
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 id="delete-modal-title" className="text-lg font-bold text-slate-900 font-display">
                  {deleteTarget.kind === 'song' ? 'Eseri Sil' : 'Duyuruyu Sil'}
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  <strong>“{deleteTarget.title}”</strong> kalıcı olarak silinecektir. Bu işlem geri
                  alınamaz.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingBusy}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingBusy}
                className="min-h-[44px] rounded-xl bg-[#C8102E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#A60D26] transition disabled:opacity-50"
              >
                {deletingBusy ? 'Siliniyor...' : 'Evet, Sil'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 no-print">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B2545] font-display">
            Koro Yönetici Paneli
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {isCloudAdmin ? (
              <span className="text-emerald-700 font-medium">
                Bulut Senkronizasyonu Aktif ({firebaseUser?.email})
              </span>
            ) : (
              <span>
                PIN ile Görüntüleme Modu · Bulut değişiklikleri için Google Yönetici girişi gerekir
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isCloudAdmin && isCloudConnected && (
            <button
              type="button"
              onClick={() => signInAdminWithGoogle().catch(() => {})}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] px-4 py-2 text-xs font-semibold text-white hover:bg-[#002855] transition"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Google ile Yönetici Girişi Yap</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => lockAdmin()}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
          >
            <Lock className="w-4 h-4" />
            <span>Paneli Kilitle</span>
          </button>
        </div>
      </div>

      {/* Cloud Admin Guard Notice */}
      {isFirebaseConfigured && !isCloudAdmin && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="text-xs text-amber-950">
            <strong>Bulut Yazma Koruması:</strong> Eser ekleme, düzenleme, silme, duyuru yayınlama
            ve Firebase Storage nota yükleme işlemleri için yetkili Google Yönetici hesabıyla (
            <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span>) giriş yapmanız gerekir.
          </div>
          <button
            type="button"
            onClick={() => signInAdminWithGoogle().catch(() => {})}
            className="min-h-[40px] shrink-0 rounded-xl bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 transition"
          >
            Google Yönetici Girişi
          </button>
        </div>
      )}

      {/* Live Choir Stats Row (5 KPIs) */}
      <section
        aria-label="Koro Özet İstatistikleri"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 no-print"
      >
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Toplam Öğrenci</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B2545] mt-1">
            {totalStudents}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#0B2545]/25 p-4">
          <p className="text-xs font-medium text-[#0B2545]">1. Ses Sayısı</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B2545] mt-1">
            {voice1Count}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#C8102E]/25 p-4">
          <p className="text-xs font-medium text-[#9B0D24]">2. Ses Sayısı</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#C8102E] mt-1">
            {voice2Count}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Kız Sayısı</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B2545] mt-1">
            {femaleCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 col-span-2 sm:col-span-1">
          <p className="text-xs font-medium text-slate-500">Erkek Sayısı</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B2545] mt-1">
            {maleCount}
          </p>
        </div>
      </section>

      {/* Admin Section Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full lg:w-fit overflow-x-auto no-print">
        <button
          type="button"
          onClick={() => setActiveTab('repertoire')}
          className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
            activeTab === 'repertoire'
              ? 'bg-[#0B2545] text-white shadow-sm'
              : 'text-slate-600 hover:text-[#0B2545]'
          }`}
        >
          <Music className="w-4 h-4" />
          <span>Eser & Söz Yönetimi</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('announcements')}
          className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
            activeTab === 'announcements'
              ? 'bg-[#0B2545] text-white shadow-sm'
              : 'text-slate-600 hover:text-[#0B2545]'
          }`}
        >
          <Megaphone className="w-4 h-4" />
          <span>Duyuru Panosu</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('attendance')}
          className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
            activeTab === 'attendance'
              ? 'bg-[#0B2545] text-white shadow-sm'
              : 'text-slate-600 hover:text-[#0B2545]'
          }`}
        >
          <CalendarCheck className="w-4 h-4" />
          <span>Yoklama</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('students')}
          className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
            activeTab === 'students'
              ? 'bg-[#0B2545] text-white shadow-sm'
              : 'text-slate-600 hover:text-[#0B2545]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Öğrenci Listesi</span>
        </button>
      </div>

      {/* TAB 1: REPERTOIRE & SHEET MUSIC MANAGEMENT */}
      {activeTab === 'repertoire' && (
        <div className="space-y-4 no-print">
          {editingSong !== undefined ? (
            <AdminSongEditor
              initialSong={editingSong}
              onClose={() => setEditingSong(undefined)}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0B2545]">
                    Repertuvar ({songs.length} Eser)
                  </h2>
                  {seedingMsg && <p className="text-xs text-emerald-700 mt-0.5">{seedingMsg}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isCloudAdmin && (
                    <button
                      type="button"
                      onClick={handleSeedCloud}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                    >
                      <CloudUpload className="w-4 h-4" />
                      <span>Örnek Eserleri Buluta Aktar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingSong(null)}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] px-4 py-2 text-sm font-semibold text-white hover:bg-[#002855] transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Yeni Eser Ekle</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {songs.map((song) => {
                  const hasSheet =
                    song.sheetMusicType !== 'none' && Boolean(sanitizeMediaUrl(song.sheetMusicUrl));
                  const readiness = getSongReadinessCounts(song.id);

                  return (
                    <div
                      key={song.id}
                      className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[#0B2545] font-display">
                            {song.title}
                          </h3>
                          {!song.published && (
                            <span className="text-xs font-semibold text-amber-800">· Taslak</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {song.composer || 'Besteci belirtilmemiş'}
                          {song.tempoOrKey ? ` · ${song.tempoOrKey}` : ''}
                          {` · ${song.lyricsBlocks.length} söz bloğu`}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-800 font-medium font-mono tabular-nums">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>
                            Hazır Öğrenci: {readiness.total} (1. Ses: {readiness.voice1} · 2. Ses:{' '}
                            {readiness.voice2})
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {hasSheet && (
                          <button
                            type="button"
                            onClick={() => handlePrintSongSheet(song)}
                            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#0B2545]/25 bg-[#0B2545]/5 px-3.5 py-2 text-xs font-semibold text-[#0B2545] hover:bg-[#0B2545]/10 transition"
                          >
                            <Printer className="w-4 h-4" />
                            <span>Notayı Yazdır / PDF Çıktısı Al</span>
                          </button>
                        )}
                        {!hasSheet && (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400 px-2">
                            <FileText className="w-3.5 h-3.5" />
                            Nota yok
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingSong(song)}
                          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                        >
                          <Edit3 className="w-4 h-4" />
                          <span>Düzenle</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ kind: 'song', id: song.id, title: song.title })
                          }
                          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Sil</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: ANNOUNCEMENTS (DUYURU PANOSU) */}
      {activeTab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 no-print">
          <form
            onSubmit={handleSaveAnnouncement}
            className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 h-fit"
          >
            <h2 className="text-lg font-bold text-[#0B2545] font-display">
              {editingAnn ? 'Duyuruyu Düzenle' : 'Yeni Duyuru Yayınla'}
            </h2>
            {annErr && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {annErr}
              </p>
            )}
            <div>
              <label htmlFor="ann-title" className="block text-xs font-semibold text-slate-700 mb-1">
                Duyuru Başlığı
              </label>
              <input
                id="ann-title"
                type="text"
                required
                maxLength={120}
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Örn: Ek Koro Provası — Cuma 15:00"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ann-body" className="block text-xs font-semibold text-slate-700 mb-1">
                Duyuru Metni
              </label>
              <textarea
                id="ann-body"
                rows={4}
                required
                maxLength={1000}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Prova saati, konser kıyafeti veya çalışma notu..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={annPinned}
                  onChange={(e) => setAnnPinned(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#0B2545] focus:ring-[#0B2545]"
                />
                <span>Üstte Sabitle (Öne Çıkar)</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={annPublished}
                  onChange={(e) => setAnnPublished(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#0B2545] focus:ring-[#0B2545]"
                />
                <span>Öğrencilere Göster</span>
              </label>
            </div>

            <div className="flex items-center gap-2 pt-2">
              {editingAnn && (
                <button
                  type="button"
                  onClick={resetAnnouncementForm}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  İptal
                </button>
              )}
              <button
                type="submit"
                disabled={annBusy}
                className="flex-1 min-h-[44px] rounded-xl bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#002855] transition disabled:opacity-50"
              >
                {annBusy ? 'Kaydediliyor...' : editingAnn ? 'Duyuruyu Güncelle' : 'Duyuru Yayınla'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <h2 className="text-lg font-bold text-[#0B2545]">
              Yayınlanan Duyurular ({announcements.length})
            </h2>
            {announcements.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
                Henüz duyuru eklenmemiş.
              </div>
            ) : (
              announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {ann.pinned && <Pin className="w-3.5 h-3.5 text-[#C8102E] shrink-0" />}
                      <h3 className="text-sm font-bold text-[#0B2545]">{ann.title}</h3>
                      {!ann.published && (
                        <span className="text-xs font-semibold text-amber-800">· Gizli</span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{ann.body}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditAnnouncement(ann)}
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Düzenle</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          kind: 'announcement',
                          id: ann.id,
                          title: ann.title,
                        })
                      }
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Sil</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ATTENDANCE (YOKLAMA) */}
      {activeTab === 'attendance' && (
        <div className="space-y-5 no-print">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="att-date" className="text-sm font-bold text-[#0B2545]">
                Prova Tarihi:
              </label>
              <input
                id="att-date"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-mono text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSelectedDate(getTodayIsoDate())}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Bugün
              </button>
            </div>

            <div className="flex items-center gap-4 text-sm font-mono tabular-nums">
              <span className="text-emerald-700 font-semibold">Var: {presentCount}</span>
              <span className="text-[#C8102E] font-semibold">Yok: {absentCount}</span>
              <span className="text-slate-500">
                Bekleyen: {Math.max(0, totalStudents - presentCount - absentCount)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {(
              [
                { title: '1. Ses Grubu', list: voice1Students, accent: 'navy' },
                { title: '2. Ses Grubu', list: voice2Students, accent: 'red' },
              ] as const
            ).map((group) => (
              <div
                key={group.title}
                className="rounded-2xl bg-white border border-slate-200 overflow-hidden"
              >
                <div
                  className={`px-5 py-3.5 border-b border-slate-200 flex items-center justify-between ${
                    group.accent === 'navy' ? 'bg-[#0B2545]/5' : 'bg-[#C8102E]/5'
                  }`}
                >
                  <h3
                    className={`text-sm font-bold ${
                      group.accent === 'navy' ? 'text-[#0B2545]' : 'text-[#9B0D24]'
                    }`}
                  >
                    {group.title}
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-600">
                    {group.list.length} Öğrenci
                  </span>
                </div>

                {group.list.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">
                    Bu ses grubunda kayıtlı öğrenci yok.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {group.list.map((stu) => {
                      const status: AttendanceStatus | undefined = dateAttendance[stu.id];
                      return (
                        <div
                          key={stu.id}
                          className="px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {stu.fullName}
                            </p>
                            <p className="text-xs text-slate-500 font-mono">
                              No: {stu.schoolNumber} · {stu.className}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                toggleAttendance(selectedDate, stu.id, stu.voiceGroup, 'Var')
                              }
                              className={`min-h-[42px] min-w-[68px] inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-bold transition ${
                                status === 'Var'
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Var</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                toggleAttendance(selectedDate, stu.id, stu.voiceGroup, 'Yok')
                              }
                              className={`min-h-[42px] min-w-[68px] inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-bold transition ${
                                status === 'Yok'
                                  ? 'border-[#C8102E] bg-[#C8102E] text-white'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Yok</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: STUDENT DIRECTORY (ADMIN ONLY) */}
      {activeTab === 'students' && (
        <div className="space-y-4 no-print">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Ad, okul no veya sınıf ara..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B2545] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
              {(['all', '1. Ses', '2. Ses'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setVoiceFilter(f)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition ${
                    voiceFilter === f
                      ? 'bg-[#0B2545] text-white shadow-sm'
                      : 'text-slate-600 hover:text-[#0B2545]'
                  }`}
                >
                  {f === 'all' ? 'Tümü' : f}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#0B2545]">
                    <th className="py-3 px-4">Ad Soyad</th>
                    <th className="py-3 px-4">Okul No</th>
                    <th className="py-3 px-4">Sınıf</th>
                    <th className="py-3 px-4">Telefon</th>
                    <th className="py-3 px-4">Cinsiyet</th>
                    <th className="py-3 px-4">Ses Grubu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        Kayıtlı öğrenci bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((stu) => (
                      <tr key={stu.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                          {stu.fullName}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {stu.schoolNumber}
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {stu.className}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {stu.phone}
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {stu.gender}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              stu.voiceGroup === '1. Ses' ? 'text-[#0B2545]' : 'text-[#C8102E]'
                            }`}
                          >
                            {stu.voiceGroup}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
