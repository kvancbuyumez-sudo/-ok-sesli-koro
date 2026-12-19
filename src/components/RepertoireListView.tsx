import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  FileText,
  Headphones,
  Megaphone,
  Mic2,
  Music2,
  Pin,
  Search,
  Volume2,
} from 'lucide-react';
import { useChoir } from '../context/ChoirContext';
import type { Song, VoiceGroup } from '../types';

interface RepertoireListViewProps {
  songs: Song[];
  studentVoiceGroup?: VoiceGroup;
  onSelectSong: (song: Song) => void;
}

export const RepertoireListView: React.FC<RepertoireListViewProps> = ({
  songs,
  studentVoiceGroup,
  onSelectSong,
}) => {
  const { announcements, studentSession, isSongReadyForCurrentStudent } = useChoir();
  const [search, setSearch] = useState('');
  const [showAllNotices, setShowAllNotices] = useState(false);

  const publishedAnnouncements = useMemo(
    () => announcements.filter((a) => a.published),
    [announcements]
  );

  const visibleAnnouncements = showAllNotices
    ? publishedAnnouncements
    : publishedAnnouncements.slice(0, 2);

  const filteredSongs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const published = songs.filter((s) => s.published);
    if (!q) return published;
    return published.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.composer.toLowerCase().includes(q) ||
        s.tempoOrKey.toLowerCase().includes(q)
    );
  }, [songs, search]);

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 pb-28 md:pb-10 space-y-6">
      {/* Announcements Board (Duyuru Panosu) */}
      {publishedAnnouncements.length > 0 && (
        <section
          aria-label="Koro Duyuruları"
          className="rounded-2xl border border-[#0B2545]/15 bg-white p-4 sm:p-5 space-y-3 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#0B2545]">
              <Megaphone className="w-4 h-4 text-[#C8102E] shrink-0" />
              <h2 className="text-sm font-bold">TED Kayseri Koro Duyuruları</h2>
            </div>
            {publishedAnnouncements.length > 2 && (
              <button
                type="button"
                onClick={() => setShowAllNotices((v) => !v)}
                className="text-xs font-semibold text-[#C8102E] underline underline-offset-2"
              >
                {showAllNotices
                  ? 'Daha Az Göster'
                  : `Tümünü Gör (${publishedAnnouncements.length})`}
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {visibleAnnouncements.map((ann) => (
              <div
                key={ann.id}
                className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3"
              >
                <div className="flex items-center gap-2">
                  {ann.pinned && <Pin className="w-3.5 h-3.5 text-[#C8102E] shrink-0" />}
                  <h3 className="text-sm font-bold text-[#0B2545]">{ann.title}</h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 mt-1 leading-relaxed">
                  {ann.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B2545] font-display">
            Koro Repertuvarı
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {studentVoiceGroup ? (
              <>
                Çalışmak istediğin eseri seç.{' '}
                <span
                  className={`font-bold ${
                    studentVoiceGroup === '1. Ses' ? 'text-[#0B2545]' : 'text-[#C8102E]'
                  }`}
                >
                  {studentVoiceGroup}
                </span>{' '}
                partin otomatik vurgulanacaktır.
              </>
            ) : (
              'Çalışmak istediğin esere dokunarak sözleri, ses kayıtlarını ve notayı açabilirsin.'
            )}
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Eser veya besteci ara..."
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B2545] focus:outline-none"
          />
        </div>
      </div>

      {filteredSongs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Music2 className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-[#0B2545]">Eser Bulunamadı</h2>
          <p className="text-sm text-slate-500 mt-1">
            {search
              ? 'Aramanızla eşleşen bir koro eseri bulunamadı.'
              : 'Öğretmeniniz henüz repertuvara eser eklememiş.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredSongs.map((song) => {
            const voice1Count = song.lyricsBlocks.filter((b) => b.voicePart === '1. Ses').length;
            const voice2Count = song.lyricsBlocks.filter((b) => b.voicePart === '2. Ses').length;
            const ortakCount = song.lyricsBlocks.filter((b) => b.voicePart === 'Ortak').length;
            const ready = studentSession ? isSongReadyForCurrentStudent(song.id) : false;

            return (
              <button
                key={song.id}
                type="button"
                onClick={() => onSelectSong(song)}
                className="group text-left w-full rounded-2xl border border-slate-200 bg-white p-5 hover:border-[#0B2545]/50 hover:shadow-sm active:scale-[0.99] transition flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-[#0B2545] font-display group-hover:text-[#002855] transition">
                        {song.title}
                      </h2>
                      {ready && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Hazırım</span>
                        </span>
                      )}
                    </div>
                    {(song.composer || song.tempoOrKey) && (
                      <p className="text-xs text-slate-500 mt-1 truncate">
                        {song.composer}
                        {song.composer && song.tempoOrKey ? ' · ' : ''}
                        {song.tempoOrKey}
                      </p>
                    )}
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#0B2545] group-hover:bg-[#0B2545] group-hover:text-white flex items-center justify-center shrink-0 transition">
                    <ChevronRight className="w-5 h-5" />
                  </div>
                </div>

                {/* Clean unboxed metadata summary */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <span className="text-[#0B2545] font-semibold">{voice1Count} bölüm 1. Ses</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#C8102E] font-semibold">{voice2Count} bölüm 2. Ses</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-800 font-semibold">{ortakCount} Ortak</span>
                  </div>

                  <div className="flex items-center gap-2.5 text-slate-500">
                    {song.voice1Url && (
                      <span title="1. Ses kaydı var">
                        <Volume2 className="w-3.5 h-3.5 text-[#0B2545]" />
                      </span>
                    )}
                    {song.voice2Url && (
                      <span title="2. Ses kaydı var">
                        <Headphones className="w-3.5 h-3.5 text-[#C8102E]" />
                      </span>
                    )}
                    {song.karaokeUrl && (
                      <span title="Karaoke eşlik var">
                        <Mic2 className="w-3.5 h-3.5 text-amber-700" />
                      </span>
                    )}
                    {song.sheetMusicType !== 'none' && song.sheetMusicUrl && (
                      <span title="Nota dosyası var">
                        <FileText className="w-3.5 h-3.5 text-[#0B2545]" />
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
