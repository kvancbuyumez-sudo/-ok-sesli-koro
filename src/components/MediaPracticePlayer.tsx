import React, { useState } from 'react';
import { ExternalLink, Headphones, Mic2, Play, Square, Volume2 } from 'lucide-react';
import type { VoiceGroup } from '../types';
import { parseMediaLink } from '../utils/security';

interface TrackCardProps {
  label: string;
  subtitle: string;
  url: string;
  accent: 'navy' | 'red' | 'slate';
  isStudentVoice?: boolean;
  icon: React.ReactNode;
}

const TrackCard: React.FC<TrackCardProps> = ({
  label,
  subtitle,
  url,
  accent,
  isStudentVoice,
  icon,
}) => {
  const [expanded, setExpanded] = useState(false);
  const parsed = parseMediaLink(url);

  const surfaceStyles =
    accent === 'navy'
      ? isStudentVoice
        ? 'border-[#0B2545] bg-[#0B2545]/6 ring-2 ring-[#0B2545]/20'
        : 'border-[#0B2545]/25 bg-[#0B2545]/4'
      : accent === 'red'
        ? isStudentVoice
          ? 'border-[#C8102E] bg-[#C8102E]/6 ring-2 ring-[#C8102E]/20'
          : 'border-[#C8102E]/25 bg-[#C8102E]/4'
        : 'border-amber-200 bg-amber-50/50';

  const buttonStyles =
    accent === 'navy'
      ? 'bg-[#0B2545] hover:bg-[#002855] text-white'
      : accent === 'red'
        ? 'bg-[#C8102E] hover:bg-[#A60D26] text-white'
        : 'bg-[#0B2545] hover:bg-[#002855] text-white';

  return (
    <div className={`rounded-2xl border p-4 transition ${surfaceStyles}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              accent === 'navy'
                ? 'bg-[#0B2545]/10 text-[#0B2545]'
                : accent === 'red'
                  ? 'bg-[#C8102E]/10 text-[#C8102E]'
                  : 'bg-amber-100 text-amber-900'
            }`}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900">{label}</h3>
              {isStudentVoice && (
                <span className="text-xs font-bold text-[#C8102E]">· Senin Sesin</span>
              )}
            </div>
            <p className="text-xs text-slate-600 truncate mt-0.5">{subtitle}</p>
          </div>
        </div>
      </div>

      {parsed.kind === 'none' ? (
        <p className="mt-3 text-xs text-slate-500">Bu bölüm için henüz ses bağlantısı eklenmemiş.</p>
      ) : parsed.kind === 'audio' ? (
        <div className="mt-3 space-y-2">
          <audio controls preload="none" className="w-full h-10" src={parsed.embedUrl}>
            Tarayıcınız ses oynatıcıyı desteklemiyor.
          </audio>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {parsed.embedUrl && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${buttonStyles}`}
              >
                {expanded ? (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    <span>Oynatıcıyı Kapat</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Burada Dinle</span>
                  </>
                )}
              </button>
            )}

            <a
              href={parsed.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>
                {parsed.kind === 'youtube'
                  ? 'YouTube’da Aç'
                  : parsed.kind === 'drive'
                    ? 'Drive’da Aç'
                    : 'Bağlantıyı Aç'}
              </span>
            </a>
          </div>

          {expanded && parsed.embedUrl && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 aspect-video">
              <iframe
                src={parsed.embedUrl}
                title={label}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface MediaPracticePlayerProps {
  voice1Url: string;
  voice2Url: string;
  karaokeUrl: string;
  studentVoiceGroup?: VoiceGroup;
}

export const MediaPracticePlayer: React.FC<MediaPracticePlayerProps> = ({
  voice1Url,
  voice2Url,
  karaokeUrl,
  studentVoiceGroup,
}) => {
  return (
    <section aria-label="Evde Çalışma Kayıtları" className="space-y-3 no-print">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-[#0B2545]">Evde Çalışma Ses Kayıtları</h2>
        <span className="text-xs text-slate-500">Dinlemek için dokunun</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <TrackCard
          label="1. Ses Melodisi"
          subtitle="Üst parti / Soprano rehber kaydı"
          url={voice1Url}
          accent="navy"
          isStudentVoice={studentVoiceGroup === '1. Ses'}
          icon={<Volume2 className="w-5 h-5" />}
        />
        <TrackCard
          label="2. Ses Melodisi"
          subtitle="Alt parti / Alto armoni kaydı"
          url={voice2Url}
          accent="red"
          isStudentVoice={studentVoiceGroup === '2. Ses'}
          icon={<Headphones className="w-5 h-5" />}
        />
        <TrackCard
          label="Karaoke / Eşlik"
          subtitle="Sözsüz piyano veya orkestra eşliği"
          url={karaokeUrl}
          accent="slate"
          icon={<Mic2 className="w-5 h-5" />}
        />
      </div>
    </section>
  );
};
