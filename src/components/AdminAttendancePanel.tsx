import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  FileWarning,
  MessageSquarePlus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useChoir } from '../context/ChoirContext';
import { getTodayIsoDate } from '../demoData';
import {
  ATTENDANCE_STATUS_META,
  type AttendanceRecord,
  type AttendanceStatus,
  type StudentRecord,
  type VoiceGroup,
} from '../types';

interface AdminAttendancePanelProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onRequestDeleteSession: (dateStr: string, title: string) => void;
}

function formatTurkishDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function csvCell(value: string | number): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (str.includes(';') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const STATUS_BUTTONS: { status: AttendanceStatus; label: string; icon: React.ReactNode }[] = [
  { status: 'present', label: 'Geldi', icon: <Check className="w-3.5 h-3.5 shrink-0" /> },
  { status: 'absent', label: 'Gelmedi', icon: <X className="w-3.5 h-3.5 shrink-0" /> },
  { status: 'excused', label: 'İzinli', icon: <FileWarning className="w-3.5 h-3.5 shrink-0" /> },
  { status: 'late', label: 'Geç', icon: <Clock className="w-3.5 h-3.5 shrink-0" /> },
];

export const AdminAttendancePanel: React.FC<AdminAttendancePanelProps> = ({
  selectedDate,
  onSelectDate,
  onRequestDeleteSession,
}) => {
  const { students, attendanceRecords, saveAttendanceSession, showToast } = useChoir();
  const topRef = useRef<HTMLDivElement | null>(null);

  const [sessionTitle, setSessionTitle] = useState('Haftalık Koro Provası');
  const [draftRecords, setDraftRecords] = useState<Record<string, AttendanceStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [openNoteIds, setOpenNoteIds] = useState<Record<string, boolean>>({});
  const [voiceFilter, setVoiceFilter] = useState<'all' | VoiceGroup>('all');
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadedRecord: AttendanceRecord | undefined = useMemo(
    () => attendanceRecords.find((r) => r.date === selectedDate),
    [attendanceRecords, selectedDate]
  );

  // Sync draft when date or saved record changes (while not actively editing unsaved changes)
  useEffect(() => {
    setSessionTitle(loadedRecord?.title || 'Haftalık Koro Provası');
    setDraftRecords(loadedRecord?.records ? { ...loadedRecord.records } : {});
    setDraftNotes(loadedRecord?.notes ? { ...loadedRecord.notes } : {});
    const initialOpen: Record<string, boolean> = {};
    if (loadedRecord?.notes) {
      Object.entries(loadedRecord.notes).forEach(([id, note]) => {
        if (note && note.trim()) initialOpen[id] = true;
      });
    }
    setOpenNoteIds(initialOpen);
    setIsDirty(false);
  }, [selectedDate, loadedRecord?.updatedAt, loadedRecord?.id]);

  const setStudentStatus = (studentId: string, status: AttendanceStatus) => {
    setDraftRecords((prev) => ({ ...prev, [studentId]: status }));
    setIsDirty(true);
  };

  const setStudentNote = (studentId: string, note: string) => {
    setDraftNotes((prev) => ({ ...prev, [studentId]: note.slice(0, 200) }));
    setIsDirty(true);
  };

  const toggleNoteField = (studentId: string) => {
    setOpenNoteIds((prev) => ({ ...prev, [studentId]: !prev[studentId] }));
  };

  const handleMarkAllPresent = () => {
    const next: Record<string, AttendanceStatus> = { ...draftRecords };
    students.forEach((stu) => {
      next[stu.id] = 'present';
    });
    setDraftRecords(next);
    setIsDirty(true);
    showToast('success', 'Tüm öğrenciler "Geldi" olarak işaretlendi. Kaydetmeyi unutmayın.');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveAttendanceSession({
        date: selectedDate,
        title: sessionTitle,
        records: draftRecords,
        notes: draftNotes,
      });
      setIsDirty(false);
    } catch {
      // ChoirContext displays toast feedback
    } finally {
      setSaving(false);
    }
  };

  const handleLoadPastDate = (dateStr: string) => {
    onSelectDate(dateStr);
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Summary counts for the active draft
  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let excused = 0;
    let late = 0;
    students.forEach((s) => {
      const st = draftRecords[s.id];
      if (st === 'present') present += 1;
      else if (st === 'absent') absent += 1;
      else if (st === 'excused') excused += 1;
      else if (st === 'late') late += 1;
    });
    const marked = present + absent + excused + late;
    return {
      total: students.length,
      present,
      absent,
      excused,
      late,
      pending: Math.max(0, students.length - marked),
    };
  }, [students, draftRecords]);

  // Grouped student lists
  const groups = useMemo(() => {
    const v1 = students.filter((s) => s.voiceGroup === '1. Ses');
    const v2 = students.filter((s) => s.voiceGroup === '2. Ses');
    const all: { key: VoiceGroup; title: string; list: StudentRecord[]; accent: 'navy' | 'red' }[] =
      [
        { key: '1. Ses', title: '1. Ses Grubu', list: v1, accent: 'navy' },
        { key: '2. Ses', title: '2. Ses Grubu', list: v2, accent: 'red' },
      ];
    return voiceFilter === 'all' ? all : all.filter((g) => g.key === voiceFilter);
  }, [students, voiceFilter]);

  // Student cumulative summary across all saved rehearsals
  const cumulativeRows = useMemo(() => {
    return students
      .map((stu) => {
        let total = 0;
        let present = 0;
        let absent = 0;
        let excused = 0;
        let late = 0;
        attendanceRecords.forEach((rec) => {
          const st = rec.records[stu.id];
          if (!st) return;
          total += 1;
          if (st === 'present') present += 1;
          else if (st === 'absent') absent += 1;
          else if (st === 'excused') excused += 1;
          else if (st === 'late') late += 1;
        });
        const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
        return { student: stu, total, present, absent, excused, late, rate };
      })
      .sort((a, b) => {
        if (a.student.voiceGroup !== b.student.voiceGroup) {
          return a.student.voiceGroup.localeCompare(b.student.voiceGroup);
        }
        return a.student.fullName.localeCompare(b.student.fullName, 'tr');
      });
  }, [students, attendanceRecords]);

  // CSV / Excel-compatible export (UTF-8 BOM, ';' delimiter for Turkish Excel)
  const handleExportCsv = () => {
    if (students.length === 0) {
      showToast('warning', 'Dışa aktarılacak öğrenci bulunamadı.');
      return;
    }

    const sortedDates = [...attendanceRecords].sort((a, b) => a.date.localeCompare(b.date));
    const header = [
      'Ad Soyad',
      'Okul No',
      'Sınıf',
      'Ses Grubu',
      'Toplam Prova',
      'Geldi',
      'Gelmedi',
      'İzinli',
      'Geç Kaldı',
      'Devam Oranı (%)',
      ...sortedDates.map((r) => `${r.date} (${r.title})`),
    ];

    const lines = [header.map(csvCell).join(';')];
    cumulativeRows.forEach((row) => {
      const cells: (string | number)[] = [
        row.student.fullName,
        row.student.schoolNumber,
        row.student.className,
        row.student.voiceGroup,
        row.total,
        row.present,
        row.absent,
        row.excused,
        row.late,
        row.rate,
        ...sortedDates.map((r) => {
          const st = r.records[row.student.id];
          if (!st) return '';
          const note = r.notes?.[row.student.id];
          const label = ATTENDANCE_STATUS_META[st].label;
          return note ? `${label} (${note})` : label;
        }),
      ];
      lines.push(cells.map(csvCell).join(';'));
    });

    const csvContent = `\uFEFF${lines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TED_Koro_Yoklama_Raporu_${getTodayIsoDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('success', 'Yoklama raporu CSV/Excel olarak indirildi.');
  };

  // Plain-text / WhatsApp copy summary for the selected rehearsal
  const handleCopySummary = async () => {
    const title = sessionTitle.trim() || 'Haftalık Koro Provası';
    const lines: string[] = [
      `TED Kayseri Koleji — ${title}`,
      `Tarih: ${formatTurkishDate(selectedDate)}`,
      `Özet: Geldi ${stats.present} | Gelmedi ${stats.absent} | İzinli ${stats.excused} | Geç ${stats.late} (Toplam ${stats.total})`,
    ];

    const absentList = students.filter((s) => draftRecords[s.id] === 'absent');
    const excusedList = students.filter((s) => draftRecords[s.id] === 'excused');
    const lateList = students.filter((s) => draftRecords[s.id] === 'late');

    if (absentList.length > 0) {
      lines.push('');
      lines.push('Gelmeyenler:');
      absentList.forEach((s) => {
        const note = draftNotes[s.id]?.trim();
        lines.push(`- ${s.fullName} (${s.className}, ${s.voiceGroup})${note ? ` — ${note}` : ''}`);
      });
    }
    if (excusedList.length > 0) {
      lines.push('');
      lines.push('İzinli Olanlar:');
      excusedList.forEach((s) => {
        const note = draftNotes[s.id]?.trim();
        lines.push(`- ${s.fullName} (${s.className}, ${s.voiceGroup})${note ? ` — ${note}` : ''}`);
      });
    }
    if (lateList.length > 0) {
      lines.push('');
      lines.push('Geç Kalanlar:');
      lateList.forEach((s) => {
        const note = draftNotes[s.id]?.trim();
        lines.push(`- ${s.fullName} (${s.className}, ${s.voiceGroup})${note ? ` — ${note}` : ''}`);
      });
    }

    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast('success', 'Yoklama özeti panoya kopyalandı (WhatsApp’ta paylaşabilirsiniz).');
    } catch {
      showToast('warning', 'Pano erişimi engellendi. Lütfen tarayıcı izinlerini kontrol edin.');
    }
  };

  return (
    <div ref={topRef} className="space-y-6 pb-20 md:pb-6 no-print">
      {/* Top Controls Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label htmlFor="att-date" className="block text-xs font-bold text-[#0B2545] mb-1.5">
              Prova Tarihi
            </label>
            <input
              id="att-date"
              type="date"
              value={selectedDate}
              onChange={(e) => onSelectDate(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm font-mono text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-5">
            <label htmlFor="att-title" className="block text-xs font-bold text-[#0B2545] mb-1.5">
              Prova Başlığı
            </label>
            <input
              id="att-title"
              type="text"
              maxLength={120}
              value={sessionTitle}
              onChange={(e) => {
                setSessionTitle(e.target.value);
                setIsDirty(true);
              }}
              placeholder="Örn: Haftalık Koro Provası, Ek Çalışma"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectDate(getTodayIsoDate())}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition whitespace-nowrap"
            >
              Bugün
            </button>
            <button
              type="button"
              onClick={handleMarkAllPresent}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 active:scale-[0.99] transition whitespace-nowrap"
            >
              <CheckCheck className="w-4 h-4 shrink-0" />
              <span>Tümünü Geldi İşaretle</span>
            </button>
          </div>
        </div>

        {/* Voice Filter + Status hint */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            {(['all', '1. Ses', '2. Ses'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setVoiceFilter(f)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition ${
                  voiceFilter === f
                    ? 'bg-[#0B2545] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0B2545]'
                }`}
              >
                {f === 'all' ? 'Tüm Sesler' : f}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>WhatsApp / Metin Kopyala</span>
            </button>
          </div>
        </div>
      </div>

      {/* 5 Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
          <p className="text-xs font-medium text-slate-500">Toplam Öğrenci</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B2545] mt-1">
            {stats.total}
          </p>
        </div>
        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-3.5">
          <p className="text-xs font-semibold text-emerald-800">Geldi</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {stats.present}
          </p>
        </div>
        <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-3.5">
          <p className="text-xs font-semibold text-[#9B0D24]">Gelmedi</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#C8102E] mt-1">
            {stats.absent}
          </p>
        </div>
        <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-3.5">
          <p className="text-xs font-semibold text-amber-900">İzinli</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {stats.excused}
          </p>
        </div>
        <div className="rounded-2xl bg-sky-50/70 border border-sky-200 p-3.5 col-span-2 sm:col-span-1">
          <p className="text-xs font-semibold text-sky-900">Geç Kaldı</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-sky-700 mt-1">
            {stats.late}
          </p>
        </div>
      </div>

      {/* Grouped Student Attendance Cards */}
      <div className={`grid grid-cols-1 ${groups.length > 1 ? 'xl:grid-cols-2' : ''} gap-5`}>
        {groups.map((group) => (
          <div
            key={group.key}
            className="rounded-2xl bg-white border border-slate-200 overflow-hidden"
          >
            <div
              className={`px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between ${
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
                  const status = draftRecords[stu.id];
                  const note = draftNotes[stu.id] || '';
                  const noteOpen = Boolean(openNoteIds[stu.id]);

                  return (
                    <div key={stu.id} className="p-3.5 sm:p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {stu.fullName}
                          </p>
                          <p className="text-xs text-slate-500 font-mono">
                            No: {stu.schoolNumber} · {stu.className}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleNoteField(stu.id)}
                          className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition shrink-0 ${
                            note || noteOpen
                              ? 'border-[#0B2545]/30 bg-[#0B2545]/5 text-[#0B2545]'
                              : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                          }`}
                          aria-label={`${stu.fullName} için not ekle`}
                          title="Kısa not ekle"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">{note ? 'Not Var' : 'Not'}</span>
                        </button>
                      </div>

                      {/* 4 Touch-friendly Status Buttons (>= 44px) */}
                      <div className="grid grid-cols-4 gap-1.5">
                        {STATUS_BUTTONS.map((btn) => {
                          const isActive = status === btn.status;
                          const meta = ATTENDANCE_STATUS_META[btn.status];
                          return (
                            <button
                              key={btn.status}
                              type="button"
                              onClick={() => setStudentStatus(stu.id, btn.status)}
                              className={`min-h-[44px] inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 rounded-xl border px-1.5 py-1.5 text-[11px] sm:text-xs font-bold transition active:scale-[0.98] ${
                                isActive
                                  ? meta.activeClass
                                  : 'border-slate-200 bg-[#F8FAFC] text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {btn.icon}
                              <span className="leading-none">{btn.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Optional Short Note Input */}
                      {noteOpen && (
                        <input
                          type="text"
                          maxLength={200}
                          value={note}
                          onChange={(e) => setStudentNote(stu.id, e.target.value)}
                          placeholder="Kısa not (ör. Raporlu, 10 dk geç kaldı)..."
                          className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B2545] focus:bg-white focus:outline-none"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Sticky Bottom Save Bar (stays cleanly above lifted mobile bottom nav) */}
      <div className="sticky mobile-sticky-bar-pos md:bottom-4 z-20">
        <div className="rounded-2xl border border-[#0B2545]/20 bg-white/95 backdrop-blur-md shadow-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm min-w-0">
            <p className="font-bold text-[#0B2545] truncate">
              {formatTurkishDate(selectedDate)} · {sessionTitle.trim() || 'Haftalık Koro Provası'}
            </p>
            <p className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
              {stats.pending > 0
                ? `${stats.pending} öğrenci henüz işaretlenmedi`
                : isDirty
                  ? 'Kaydedilmemiş değişiklikler var'
                  : loadedRecord
                    ? 'Tüm öğrenciler işaretli · Kayıtlı'
                    : 'Kaydetmeye hazır'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || students.length === 0}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2545] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#002855] active:scale-[0.99] transition disabled:opacity-50 w-full sm:w-auto"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{saving ? 'Kaydediliyor...' : 'Yoklamayı Kaydet'}</span>
          </button>
        </div>
      </div>

      {/* History & Reports Section */}
      <section className="space-y-6 pt-4 border-t border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0B2545] font-display flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-[#C8102E]" />
              <span>Geçmiş Yoklamalar &amp; Rapor</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Düzenlemek istediğiniz geçmiş provaya dokunun veya öğrenci devam özetini dışa aktarın.
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#0B2545] bg-white px-4 py-2 text-xs font-semibold text-[#0B2545] hover:bg-[#0B2545]/5 transition"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>CSV / Excel İndir</span>
          </button>
        </div>

        {/* Past Rehearsals List */}
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0B2545]">Kayıtlı Prova Tarihleri</h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {attendanceRecords.length} Prova
            </span>
          </div>

          {attendanceRecords.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">
              Henüz kaydedilmiş yoklama bulunmuyor.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {attendanceRecords.map((rec) => {
                const values = Object.values(rec.records);
                const p = values.filter((v) => v === 'present').length;
                const a = values.filter((v) => v === 'absent').length;
                const e = values.filter((v) => v === 'excused').length;
                const l = values.filter((v) => v === 'late').length;
                const isSelected = rec.date === selectedDate;

                return (
                  <div
                    key={rec.date}
                    className={`px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                      isSelected ? 'bg-[#0B2545]/[0.04]' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadPastDate(rec.date)}
                      className="text-left min-w-0 flex-1 space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#0B2545]">
                          {formatTurkishDate(rec.date)}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {rec.title}
                        </span>
                        {isSelected && (
                          <span className="text-[11px] font-bold text-[#C8102E]">· Seçili</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                        <span className="text-emerald-700 font-semibold">Geldi: {p}</span>
                        <span className="text-[#C8102E] font-semibold">Gelmedi: {a}</span>
                        <span className="text-amber-700 font-semibold">İzinli: {e}</span>
                        <span className="text-sky-700 font-semibold">Geç: {l}</span>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleLoadPastDate(rec.date)}
                        className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Aç / Düzenle
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteSession(rec.date, `${formatTurkishDate(rec.date)} — ${rec.title}`)}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                        aria-label={`${rec.date} yoklamasını sil`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Cumulative Student Attendance Summary Table */}
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0B2545]">Öğrenci Devam Özeti</h3>
            <span className="text-xs text-slate-500">Katılım % (Geldi + Geç)</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-[#0B2545]">
                  <th className="py-3 px-4 whitespace-nowrap">Ad Soyad</th>
                  <th className="py-3 px-3 whitespace-nowrap">Ses</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Prova</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap text-emerald-700">Geldi</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap text-[#C8102E]">Gelmedi</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap text-amber-700">İzinli</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap text-sky-700">Geç</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Katılım %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {cumulativeRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      Kayıtlı öğrenci bulunamadı.
                    </td>
                  </tr>
                ) : (
                  cumulativeRows.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-semibold text-slate-900">{row.student.fullName}</span>
                        <span className="ml-2 text-xs text-slate-400 font-mono">
                          {row.student.className}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-bold ${
                            row.student.voiceGroup === '1. Ses' ? 'text-[#0B2545]' : 'text-[#C8102E]'
                          }`}
                        >
                          {row.student.voiceGroup}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-700">
                        {row.total}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums font-semibold text-emerald-700">
                        {row.present}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums font-semibold text-[#C8102E]">
                        {row.absent}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums font-semibold text-amber-700">
                        {row.excused}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums font-semibold text-sky-700">
                        {row.late}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#0B2545]">
                        %{row.rate}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
