import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Plus,
  Printer,
  Smartphone,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useChoir } from '../context/ChoirContext';
import type { LyricBlock, Song, VoiceGroup, VoicePart } from '../types';
import { getSheetPreviewUrl, sanitizeMediaUrl } from '../utils/security';
import { MediaPracticePlayer } from './MediaPracticePlayer';
import { SchoolLogo } from './SchoolLogo';

interface SongRehearsalViewProps {
  song: Song;
  studentVoiceGroup?: VoiceGroup;
  onBack: () => void;
  showPrintButton?: boolean;
}

type LyricDisplayItem =
  | { kind: 'duet'; key: string; voice1: LyricBlock; voice2: LyricBlock }
  | { kind: 'single'; key: string; block: LyricBlock };

const FONT_STEPS = [15, 17, 20, 23, 26];

export const SongRehearsalView: React.FC<SongRehearsalViewProps> = ({
  song,
  studentVoiceGroup,
  onBack,
  showPrintButton = true,
}) => {
  const { studentSession, isSongReadyForCurrentStudent, toggleSongReady } = useChoir();

  const [fontIdx, setFontIdx] = useState(1);
  const [emphasisMode, setEmphasisMode] = useState<'equal' | 'highlight'>(
    studentVoiceGroup ? 'highlight' : 'equal'
  );
  const [sheetZoom, setSheetZoom] = useState(false);

  // Stage / Dark Mode for rehearsal halls & concerts
  const [stageMode, setStageMode] = useState(false);

  // Fullscreen Lyrics Mode ("Sözlerin üzerine basınca tam ekran")
  const [lyricsFullscreen, setLyricsFullscreen] = useState(false);
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const enteredNativeFullscreenRef = useRef(false);

  // Screen Wake Lock ("Ekranı Açık Tut")
  const [wakeLockEnabled, setWakeLockEnabled] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockSupported] = useState<boolean>(
    typeof navigator !== 'undefined' && 'wakeLock' in navigator
  );
  const wakeLockSentinelRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    setEmphasisMode(studentVoiceGroup ? 'highlight' : 'equal');
  }, [studentVoiceGroup]);

  useEffect(() => {
    if (!lyricsFullscreen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLyricsFullscreen(false);
        enteredNativeFullscreenRef.current = false;
      }
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && enteredNativeFullscreenRef.current) {
        enteredNativeFullscreenRef.current = false;
        setLyricsFullscreen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [lyricsFullscreen]);

  const openLyricsFullscreen = () => {
    const selectedText = window.getSelection?.()?.toString();
    if (selectedText && selectedText.trim().length > 0) return;

    setLyricsFullscreen(true);
    try {
      const target = document.documentElement;
      if (target && typeof target.requestFullscreen === 'function' && !document.fullscreenElement) {
        target
          .requestFullscreen()
          .then(() => {
            enteredNativeFullscreenRef.current = true;
          })
          .catch(() => {
            enteredNativeFullscreenRef.current = false;
          });
      }
    } catch {
      enteredNativeFullscreenRef.current = false;
    }
  };

  const closeLyricsFullscreen = () => {
    enteredNativeFullscreenRef.current = false;
    setLyricsFullscreen(false);
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        document.exitFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    let cancelled = false;

    const acquire = async () => {
      if (!wakeLockEnabled || !wakeLockSupported) return;
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) {
          await sentinel.release();
          return;
        }
        wakeLockSentinelRef.current = sentinel;
        setWakeLockActive(true);
        sentinel.addEventListener('release', () => {
          setWakeLockActive(false);
        });
      } catch {
        setWakeLockActive(false);
      }
    };

    const release = async () => {
      if (wakeLockSentinelRef.current) {
        try {
          await wakeLockSentinelRef.current.release();
        } catch {
          // ignore
        }
        wakeLockSentinelRef.current = null;
      }
      setWakeLockActive(false);
    };

    if (wakeLockEnabled) {
      acquire();
    } else {
      release();
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && wakeLockEnabled) {
        acquire();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      release();
    };
  }, [wakeLockEnabled, wakeLockSupported]);

  const fontSize = FONT_STEPS[fontIdx];
  const cleanSheetUrl = sanitizeMediaUrl(song.sheetMusicUrl);
  const previewSheetUrl = getSheetPreviewUrl(song.sheetMusicUrl, song.sheetMusicType);
  const isReady = isSongReadyForCurrentStudent(song.id);

  // Group consecutive (1. Ses -> 2. Ses) blocks into stacked choir score rows; keep both voices always visible
  const displayItems = useMemo<LyricDisplayItem[]>(() => {
    const items: LyricDisplayItem[] = [];
    const blocks = song.lyricsBlocks;
    let i = 0;

    while (i < blocks.length) {
      const curr = blocks[i];
      const next = blocks[i + 1];
      if (curr.voicePart === '1. Ses' && next && next.voicePart === '2. Ses') {
        items.push({
          kind: 'duet',
          key: `${curr.id}__${next.id}`,
          voice1: curr,
          voice2: next,
        });
        i += 2;
      } else {
        items.push({
          kind: 'single',
          key: curr.id,
          block: curr,
        });
        i += 1;
      }
    }

    return items;
  }, [song.lyricsBlocks]);

  const getVoiceRowClasses = (part: VoicePart) => {
    const isHighlightActive = Boolean(studentVoiceGroup && emphasisMode === 'highlight');
    const isMyVoice = Boolean(
      isHighlightActive && studentVoiceGroup && part === studentVoiceGroup
    );
    const isOtherVoiceWhileHighlighting = Boolean(
      isHighlightActive && studentVoiceGroup && part !== studentVoiceGroup && part !== 'Ortak'
    );

    if (stageMode) {
      if (part === '1. Ses') {
        return {
          rowBg: isMyVoice
            ? 'border-l-4 border-l-sky-400 bg-sky-950/65'
            : isOtherVoiceWhileHighlighting
              ? 'border-l-4 border-l-sky-400/75 bg-zinc-950'
              : 'border-l-4 border-l-sky-400 bg-sky-950/35',
          badge: 'bg-sky-400 text-slate-950',
          labelText: 'text-sky-300',
          lyricText: isOtherVoiceWhileHighlighting ? 'text-sky-100/90' : 'text-sky-100',
          hintText: 'text-sky-300',
          isMyVoice,
        };
      }
      if (part === '2. Ses') {
        return {
          rowBg: isMyVoice
            ? 'border-l-4 border-l-rose-500 bg-rose-950/65'
            : isOtherVoiceWhileHighlighting
              ? 'border-l-4 border-l-rose-500/75 bg-zinc-950'
              : 'border-l-4 border-l-rose-500 bg-rose-950/35',
          badge: 'bg-rose-500 text-white',
          labelText: 'text-rose-300',
          lyricText: isOtherVoiceWhileHighlighting ? 'text-rose-100/90' : 'text-rose-100',
          hintText: 'text-rose-300',
          isMyVoice,
        };
      }
      return {
        rowBg: 'border-l-4 border-l-amber-400 bg-zinc-950',
        badge: 'bg-amber-400 text-slate-950',
        labelText: 'text-amber-300',
        lyricText: 'text-white',
        hintText: 'text-amber-300',
        isMyVoice: false,
      };
    }

    if (part === '1. Ses') {
      return {
        rowBg: isMyVoice
          ? 'border-l-4 border-l-[#0B2545] bg-[#0B2545]/[0.09]'
          : isOtherVoiceWhileHighlighting
            ? 'border-l-4 border-l-[#0B2545]/75 bg-white'
            : 'border-l-4 border-l-[#0B2545] bg-[#0B2545]/[0.035]',
        badge: 'bg-[#0B2545] text-white',
        labelText: 'text-[#0B2545]',
        lyricText: 'text-[#0B2545]',
        hintText: 'text-[#0B2545]',
        isMyVoice,
      };
    }

    if (part === '2. Ses') {
      return {
        rowBg: isMyVoice
          ? 'border-l-4 border-l-[#C8102E] bg-[#C8102E]/[0.09]'
          : isOtherVoiceWhileHighlighting
            ? 'border-l-4 border-l-[#C8102E]/75 bg-white'
            : 'border-l-4 border-l-[#C8102E] bg-[#C8102E]/[0.035]',
        badge: 'bg-[#C8102E] text-white',
        labelText: 'text-[#C8102E]',
        lyricText: 'text-[#B00E28]',
        hintText: 'text-[#C8102E]',
        isMyVoice,
      };
    }

    return {
      rowBg: 'border-l-4 border-l-amber-500 bg-amber-50/45',
      badge: 'bg-amber-100 text-amber-950 border border-amber-300/80',
      labelText: 'text-amber-950',
      lyricText: 'text-slate-900',
      hintText: 'text-amber-900',
      isMyVoice: false,
    };
  };

  const handlePrintSheet = () => {
    window.print();
  };

  const activeFontSize = stageMode ? Math.max(fontSize, 20) : fontSize;

  const renderMonospaceScoreLine = (
    part: '1. Ses' | '2. Ses',
    lineText: string
  ) => {
    const style = getVoiceRowClasses(part);

    return (
      <div className={`flex items-baseline gap-3 px-3.5 py-2 transition-colors ${style.rowBg}`}>
        <span
          className={`inline-flex items-center justify-center rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tracking-tight shrink-0 w-[4.85rem] ${style.badge}`}
        >
          {part}:
        </span>
        <span
          className={`font-mono font-medium whitespace-pre leading-relaxed ${style.lyricText}`}
          style={{ fontSize: `${activeFontSize}px` }}
        >
          {lineText.length > 0 ? lineText : ' '}
        </span>
        {style.isMyVoice && (
          <span
            className={`ml-auto pl-3 text-[11px] font-bold uppercase tracking-wide shrink-0 ${style.hintText}`}
          >
            Senin Partin
          </span>
        )}
      </div>
    );
  };

  const renderDuetScoreCard = (voice1: LyricBlock, voice2: LyricBlock) => {
    const v1Lines = voice1.text.split('\n');
    const v2Lines = voice2.text.split('\n');
    const maxLen = Math.max(v1Lines.length, v2Lines.length);
    const pairs = Array.from({ length: maxLen }, (_, idx) => ({
      v1: v1Lines[idx],
      v2: v2Lines[idx],
    }));

    return (
      <div
        className={`rounded-xl border overflow-hidden ${
          stageMode ? 'border-zinc-800 bg-zinc-950' : 'border-slate-200 bg-white shadow-2xs'
        }`}
      >
        <div className="overflow-x-auto">
          <div
            className={`min-w-full w-max divide-y ${
              stageMode ? 'divide-zinc-800/90' : 'divide-slate-200/75'
            }`}
          >
            {pairs.map((pair, idx) => (
              <div
                key={idx}
                className={`py-1.5 space-y-1 ${
                  stageMode ? 'bg-zinc-950' : 'bg-white'
                }`}
              >
                {pair.v1 !== undefined && renderMonospaceScoreLine('1. Ses', pair.v1)}
                {pair.v2 !== undefined && renderMonospaceScoreLine('2. Ses', pair.v2)}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderSingleBlock = (block: LyricBlock) => {
    const style = getVoiceRowClasses(block.voicePart);

    if (block.voicePart === '1. Ses' || block.voicePart === '2. Ses') {
      const lines = block.text.split('\n');
      return (
        <div
          className={`rounded-xl border overflow-hidden ${
            stageMode ? 'border-zinc-800 bg-zinc-950' : 'border-slate-200 bg-white shadow-2xs'
          }`}
        >
          <div className="overflow-x-auto">
            <div className="min-w-full w-max py-1.5 space-y-1">
              {lines.map((line, idx) => (
                <React.Fragment key={idx}>
                  {renderMonospaceScoreLine(block.voicePart as '1. Ses' | '2. Ses', line)}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        className={`rounded-xl border overflow-hidden ${
          stageMode ? 'border-zinc-800 bg-zinc-950' : 'border-slate-200 bg-white shadow-2xs'
        }`}
      >
        <div className={`p-4 transition-colors ${style.rowBg}`}>
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold tracking-tight ${style.badge}`}
              >
                Ortak
              </span>
              <span
                className={`text-xs font-medium ${
                  stageMode ? 'text-zinc-400' : 'text-slate-500'
                }`}
              >
                1. ve 2. Ses Birlikte
              </span>
            </div>
          </div>

          <p
            className={`whitespace-pre-line font-medium leading-relaxed ${style.lyricText}`}
            style={{ fontSize: `${activeFontSize}px` }}
          >
            {block.text}
          </p>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`min-h-[calc(100vh-3.5rem)] transition-colors ${
        stageMode ? 'bg-black text-white' : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      <div className="max-w-5xl mx-auto px-4 py-5 pb-24 md:pb-10 space-y-6">
        {/* Top Action Header */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 border-b pb-4 no-print ${
            stageMode ? 'border-zinc-800' : 'border-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={onBack}
            className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
              stageMode
                ? 'border-zinc-700 bg-zinc-900 text-white hover:bg-zinc-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Repertuvara Dön</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {/* Screen Wake Lock Toggle */}
            <button
              type="button"
              onClick={() => setWakeLockEnabled((v) => !v)}
              disabled={!wakeLockSupported}
              title={
                wakeLockSupported
                  ? 'Şarkı söylerken ekranın kararmasını önler'
                  : 'Bu tarayıcı Ekranı Açık Tut özelliğini desteklemiyor'
              }
              className={`min-h-[42px] inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
                !wakeLockSupported
                  ? 'opacity-50 cursor-not-allowed border-slate-200 bg-slate-100 text-slate-500'
                  : wakeLockEnabled
                    ? 'border-emerald-500 bg-emerald-600 text-white'
                    : stageMode
                      ? 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>
                {!wakeLockSupported
                  ? 'Ekran Kilidi (Destek Yok)'
                  : wakeLockEnabled
                    ? wakeLockActive
                      ? 'Ekran Açık Tutuluyor'
                      : 'Ekran Açık Modu Açık'
                    : 'Ekranı Açık Tut'}
              </span>
            </button>

            {/* Dark / Stage Mode Toggle */}
            <button
              type="button"
              onClick={() => setStageMode((v) => !v)}
              className={`min-h-[42px] inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
                stageMode
                  ? 'border-amber-400 bg-amber-500 text-black hover:bg-amber-400'
                  : 'border-[#0B2545] bg-[#0B2545] text-white hover:bg-[#002855]'
              }`}
            >
              {stageMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{stageMode ? 'Normal Görünüm' : 'Sahne Modu'}</span>
            </button>

            {/* Practiced / Ready Button */}
            {studentSession && (
              <button
                type="button"
                onClick={() => toggleSongReady(song.id)}
                className={`min-h-[42px] inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap ${
                  isReady
                    ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                    : stageMode
                      ? 'border-zinc-700 bg-zinc-900 text-white hover:bg-zinc-800'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100'
                }`}
              >
                {isReady ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                <span>{isReady ? 'Hazırım ✓' : 'Çalıştım / Hazırım'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Song Title & Metadata */}
        <div className="no-print flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1
              className={`text-2xl sm:text-3xl font-bold font-display leading-tight ${
                stageMode ? 'text-white' : 'text-[#0B2545]'
              }`}
            >
              {song.title}
            </h1>
            {(song.composer || song.tempoOrKey) && (
              <div
                className={`mt-1.5 flex flex-wrap items-center gap-2 text-sm ${
                  stageMode ? 'text-zinc-300' : 'text-slate-500'
                }`}
              >
                {song.composer && <span>{song.composer}</span>}
                {song.composer && song.tempoOrKey && <span aria-hidden="true">·</span>}
                {song.tempoOrKey && <span>{song.tempoOrKey}</span>}
              </div>
            )}
          </div>

          {studentVoiceGroup && (
            <div
              className={`text-xs font-medium ${stageMode ? 'text-zinc-300' : 'text-slate-600'}`}
            >
              Aktif Partin:{' '}
              <span
                className={`font-bold ${
                  stageMode
                    ? studentVoiceGroup === '1. Ses'
                      ? 'text-sky-300'
                      : 'text-rose-300'
                    : studentVoiceGroup === '1. Ses'
                      ? 'text-[#0B2545]'
                      : 'text-[#C8102E]'
                }`}
              >
                {studentVoiceGroup}
              </span>
            </div>
          )}
        </div>

        {/* Practice Audio Buttons */}
        {!stageMode && (
          <MediaPracticePlayer
            voice1Url={song.voice1Url}
            voice2Url={song.voice2Url}
            karaokeUrl={song.karaokeUrl}
            studentVoiceGroup={studentVoiceGroup}
          />
        )}

        {/* Stacked Choir Score Lyrics Reader Section */}
        <section
          className={`rounded-2xl border p-4 sm:p-6 space-y-4 no-print ${
            stageMode ? 'bg-black border-zinc-800' : 'bg-white border-slate-200'
          }`}
        >
          <div
            className={`flex flex-wrap items-center justify-between gap-3 border-b pb-4 ${
              stageMode ? 'border-zinc-800' : 'border-slate-100'
            }`}
          >
            <div>
              <h2
                className={`text-base font-bold ${stageMode ? 'text-white' : 'text-[#0B2545]'}`}
              >
                Şarkı Sözleri ve Ses Partileri (Alt Alta)
              </h2>
              <p className={`text-xs mt-0.5 ${stageMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                {stageMode
                  ? 'Mavi: 1. Ses · Kırmızı: 2. Ses · Altın: Ortak · Tam ekran için sözlere dokunun'
                  : 'Lacivert: 1. Ses · Kırmızı: 2. Ses · Altın: Ortak · Tam ekran için sözlere dokunun'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Compact Equal vs Highlight Toggle */}
              {studentVoiceGroup && (
                <div
                  className={`inline-flex items-center rounded-xl border p-0.5 ${
                    stageMode ? 'border-zinc-700 bg-zinc-900' : 'border-slate-200 bg-slate-100'
                  }`}
                  role="group"
                  aria-label="Parti görünüm modu"
                >
                  <button
                    type="button"
                    onClick={() => setEmphasisMode('equal')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                      emphasisMode === 'equal'
                        ? stageMode
                          ? 'bg-zinc-800 text-white shadow-sm'
                          : 'bg-[#0B2545] text-white shadow-sm'
                        : stageMode
                          ? 'text-zinc-400 hover:text-white'
                          : 'text-slate-600 hover:text-[#0B2545]'
                    }`}
                  >
                    Eşit Görünüm
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmphasisMode('highlight')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                      emphasisMode === 'highlight'
                        ? stageMode
                          ? 'bg-zinc-800 text-white shadow-sm'
                          : 'bg-[#0B2545] text-white shadow-sm'
                        : stageMode
                          ? 'text-zinc-400 hover:text-white'
                          : 'text-slate-600 hover:text-[#0B2545]'
                    }`}
                  >
                    Sesimi Vurgula
                  </button>
                </div>
              )}

              {/* Font size controls */}
              <div
                className={`inline-flex items-center rounded-xl border p-0.5 ${
                  stageMode ? 'border-zinc-700 bg-zinc-900' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setFontIdx((i) => Math.max(0, i - 1))}
                  disabled={fontIdx === 0}
                  className={`min-h-[38px] min-w-[44px] flex items-center justify-center rounded-lg text-sm font-bold disabled:opacity-40 transition ${
                    stageMode
                      ? 'text-white hover:bg-zinc-800'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                  aria-label="Yazıyı küçült"
                  title="Yazıyı küçült"
                >
                  <span className="inline-flex items-center gap-0.5">
                    A<Minus className="w-3 h-3" />
                  </span>
                </button>
                <span
                  className={`px-2 text-xs font-mono tabular-nums ${
                    stageMode ? 'text-zinc-300' : 'text-slate-500'
                  }`}
                >
                  {fontSize}px
                </span>
                <button
                  type="button"
                  onClick={() => setFontIdx((i) => Math.min(FONT_STEPS.length - 1, i + 1))}
                  disabled={fontIdx === FONT_STEPS.length - 1}
                  className={`min-h-[38px] min-w-[44px] flex items-center justify-center rounded-lg text-sm font-bold disabled:opacity-40 transition ${
                    stageMode
                      ? 'text-white hover:bg-zinc-800'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                  aria-label="Yazıyı büyüt"
                  title="Yazıyı büyüt"
                >
                  <span className="inline-flex items-center gap-0.5">
                    A<Plus className="w-3 h-3" />
                  </span>
                </button>
              </div>

              {displayItems.length > 0 && (
                <button
                  type="button"
                  onClick={openLyricsFullscreen}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                    stageMode
                      ? 'border-zinc-700 bg-zinc-900 text-white hover:bg-zinc-800'
                      : 'border-[#0B2545]/25 bg-[#0B2545]/5 text-[#0B2545] hover:bg-[#0B2545]/10'
                  }`}
                  aria-label="Sözleri tam ekran aç"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Tam Ekran</span>
                </button>
              )}
            </div>
          </div>

          {/* Sequential Stacked Score Blocks (tap/click to enter Fullscreen) */}
          {displayItems.length === 0 ? (
            <p
              className={`text-sm py-6 text-center ${
                stageMode ? 'text-zinc-400' : 'text-slate-500'
              }`}
            >
              Bu eser için henüz söz bloğu eklenmemiş.
            </p>
          ) : (
            <div
              onClick={openLyricsFullscreen}
              title="Tam ekran görünüm için tıklayın / dokunun"
              className="space-y-4 cursor-pointer rounded-xl transition hover:ring-2 hover:ring-[#0B2545]/15"
            >
              {displayItems.map((item) => (
                <React.Fragment key={item.key}>
                  {item.kind === 'duet'
                    ? renderDuetScoreCard(item.voice1, item.voice2)
                    : renderSingleBlock(item.block)}
                </React.Fragment>
              ))}
            </div>
          )}
        </section>

        {/* Sheet Music (Nota) Section */}
        {cleanSheetUrl && song.sheetMusicType !== 'none' && (
          <section
            className={`rounded-2xl border p-4 sm:p-6 space-y-4 print-sheet-container ${
              stageMode ? 'bg-zinc-950 border-zinc-800 text-white' : 'bg-white border-slate-200'
            }`}
          >
            <div
              className={`flex flex-wrap items-center justify-between gap-3 border-b pb-4 no-print ${
                stageMode ? 'border-zinc-800' : 'border-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <FileText className={`w-5 h-5 ${stageMode ? 'text-zinc-200' : 'text-[#0B2545]'}`} />
                <div>
                  <h2 className={`text-base font-bold ${stageMode ? 'text-white' : 'text-[#0B2545]'}`}>
                    Eser Notası
                  </h2>
                  <p className={`text-xs ${stageMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                    {song.sheetMusicName || 'Koro çalışma notası'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {song.sheetMusicType === 'image' && (
                  <button
                    type="button"
                    onClick={() => setSheetZoom((z) => !z)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                  >
                    {sheetZoom ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                    <span>{sheetZoom ? 'Normal Boyut' : 'Notayı Yakınlaştır'}</span>
                  </button>
                )}

                {showPrintButton && (
                  <button
                    type="button"
                    onClick={handlePrintSheet}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B2545] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#002855] transition"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Notayı Yazdır / PDF Çıktısı Al</span>
                  </button>
                )}

                <a
                  href={cleanSheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={song.sheetMusicName || 'nota'}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>İndir / Aç</span>
                </a>
              </div>
            </div>

            {/* Print Header (visible only when printing) */}
            <div className="hidden print-only mb-4 border-b-2 border-[#0B2545] pb-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <SchoolLogo size="md" variant="print" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0B2545]">
                      TED Kayseri Koleji - İki Sesli Koro Portalı
                    </p>
                    <h1 className="text-xl font-bold text-black mt-0.5">{song.title}</h1>
                    <p className="text-xs text-slate-700">
                      {song.composer} {song.tempoOrKey ? `· ${song.tempoOrKey}` : ''}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {song.sheetMusicType === 'image' ? (
              <div className="overflow-auto rounded-xl border border-slate-200 bg-white p-2">
                <img
                  src={cleanSheetUrl}
                  alt={`${song.title} notası`}
                  referrerPolicy="no-referrer"
                  className={`mx-auto transition-transform print-sheet-image ${
                    sheetZoom ? 'w-[150%] max-w-none' : 'w-full max-w-3xl'
                  }`}
                />
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                <iframe
                  src={previewSheetUrl}
                  title={`${song.title} PDF Notası`}
                  className="w-full h-[520px] sm:h-[680px]"
                />
              </div>
            )}
          </section>
        )}
      </div>

      {/* Fullscreen Lyrics Reader Overlay */}
      {lyricsFullscreen && (
        <div
          ref={fullscreenContainerRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${song.title} tam ekran sözler`}
          className={`fixed inset-0 z-50 flex flex-col no-print ${
            stageMode ? 'bg-black text-white' : 'bg-[#F8FAFC] text-slate-900'
          }`}
        >
          {/* Compact Fullscreen Top Bar */}
          <div
            className={`shrink-0 border-b px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
              stageMode ? 'border-zinc-800 bg-zinc-950' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="min-w-0 flex items-center gap-2.5">
              <h2
                className={`text-sm sm:text-base font-bold font-display truncate ${
                  stageMode ? 'text-white' : 'text-[#0B2545]'
                }`}
              >
                {song.title}
              </h2>
              {studentVoiceGroup && (
                <span
                  className={`hidden sm:inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold shrink-0 ${
                    studentVoiceGroup === '1. Ses'
                      ? 'bg-[#0B2545] text-white'
                      : 'bg-[#C8102E] text-white'
                  }`}
                >
                  {studentVoiceGroup}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {studentVoiceGroup && (
                <div
                  className={`inline-flex items-center rounded-xl border p-0.5 ${
                    stageMode ? 'border-zinc-700 bg-zinc-900' : 'border-slate-200 bg-slate-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setEmphasisMode('equal')}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                      emphasisMode === 'equal'
                        ? stageMode
                          ? 'bg-zinc-800 text-white shadow-sm'
                          : 'bg-[#0B2545] text-white shadow-sm'
                        : stageMode
                          ? 'text-zinc-400 hover:text-white'
                          : 'text-slate-600 hover:text-[#0B2545]'
                    }`}
                  >
                    Eşit
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmphasisMode('highlight')}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                      emphasisMode === 'highlight'
                        ? stageMode
                          ? 'bg-zinc-800 text-white shadow-sm'
                          : 'bg-[#0B2545] text-white shadow-sm'
                        : stageMode
                          ? 'text-zinc-400 hover:text-white'
                          : 'text-slate-600 hover:text-[#0B2545]'
                    }`}
                  >
                    Sesimi Vurgula
                  </button>
                </div>
              )}

              <div
                className={`inline-flex items-center rounded-xl border p-0.5 ${
                  stageMode ? 'border-zinc-700 bg-zinc-900' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setFontIdx((i) => Math.max(0, i - 1))}
                  disabled={fontIdx === 0}
                  className={`min-h-[36px] min-w-[38px] flex items-center justify-center rounded-lg text-xs font-bold disabled:opacity-40 transition ${
                    stageMode ? 'text-white hover:bg-zinc-800' : 'text-slate-700 hover:bg-white'
                  }`}
                  aria-label="Yazıyı küçült"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setFontIdx((i) => Math.min(FONT_STEPS.length - 1, i + 1))}
                  disabled={fontIdx === FONT_STEPS.length - 1}
                  className={`min-h-[36px] min-w-[38px] flex items-center justify-center rounded-lg text-xs font-bold disabled:opacity-40 transition ${
                    stageMode ? 'text-white hover:bg-zinc-800' : 'text-slate-700 hover:bg-white'
                  }`}
                  aria-label="Yazıyı büyüt"
                >
                  A+
                </button>
              </div>

              <button
                type="button"
                onClick={() => setStageMode((v) => !v)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                  stageMode
                    ? 'border-amber-400 bg-amber-500 text-black hover:bg-amber-400'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
                aria-label={stageMode ? 'Normal Görünüm' : 'Sahne Modu'}
              >
                {stageMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span className="hidden sm:inline">{stageMode ? 'Normal' : 'Sahne'}</span>
              </button>

              {wakeLockSupported && (
                <button
                  type="button"
                  onClick={() => setWakeLockEnabled((v) => !v)}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                    wakeLockEnabled
                      ? 'border-emerald-500 bg-emerald-600 text-white'
                      : stageMode
                        ? 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                  title="Ekranı Açık Tut"
                >
                  <Smartphone className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={closeLyricsFullscreen}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#C8102E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#A60D26] transition whitespace-nowrap"
              >
                <Minimize2 className="w-4 h-4" />
                <span>Tam Ekrandan Çık</span>
              </button>
            </div>
          </div>

          {/* Scrollable Fullscreen Lyrics Body */}
          <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 pb-safe">
            <div className="max-w-6xl mx-auto space-y-4">
              {displayItems.map((item) => (
                <React.Fragment key={item.key}>
                  {item.kind === 'duet'
                    ? renderDuetScoreCard(item.voice1, item.voice2)
                    : renderSingleBlock(item.block)}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
