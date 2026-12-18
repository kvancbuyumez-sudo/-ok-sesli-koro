import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Music2, Shield, User, X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { RepertoireListView } from './components/RepertoireListView';
import { SchoolLogo } from './components/SchoolLogo';
import { SongRehearsalView } from './components/SongRehearsalView';
import { StudentAuthView, StudentProfileView } from './components/StudentAuthView';
import { ChoirProvider, useChoir } from './context/ChoirContext';
import type { Song } from './types';

type AppTab = 'repertoire' | 'profile' | 'admin';

const PortalShell: React.FC = () => {
  const { studentSession, songs, cloudError, clearCloudError, toast, dismissToast } = useChoir();
  const [activeTab, setActiveTab] = useState<AppTab>('repertoire');
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [guestMode, setGuestMode] = useState<boolean>(false);

  const selectedSong: Song | null =
    selectedSongId ? songs.find((s) => s.id === selectedSongId) || null : null;

  const showStudentAuthGate =
    activeTab === 'repertoire' && !studentSession && !guestMode && !selectedSong;

  const navigateTab = (tab: AppTab) => {
    setActiveTab(tab);
    setSelectedSongId(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Navigation Bar */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30 no-print">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => navigateTab('repertoire')}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <SchoolLogo size="sm" />
            <span className="min-w-0">
              <span className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#C8102E] leading-none">
                TED Kayseri Koleji
              </span>
              <span className="block text-sm sm:text-base font-bold tracking-tight text-[#0B2545] font-display truncate leading-tight mt-0.5">
                İki Sesli Koro Portalı
              </span>
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => navigateTab('repertoire')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'repertoire'
                  ? 'text-[#0B2545] font-semibold underline underline-offset-8 decoration-2 decoration-[#C8102E]'
                  : 'hover:text-[#0B2545]'
              }`}
            >
              Repertuvar
            </button>
            <button
              type="button"
              onClick={() => navigateTab('profile')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'profile'
                  ? 'text-[#0B2545] font-semibold underline underline-offset-8 decoration-2 decoration-[#C8102E]'
                  : 'hover:text-[#0B2545]'
              }`}
            >
              {studentSession ? 'Profilim' : 'Öğrenci Girişi'}
            </button>
            <button
              type="button"
              onClick={() => navigateTab('admin')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'admin'
                  ? 'text-[#0B2545] font-semibold underline underline-offset-8 decoration-2 decoration-[#C8102E]'
                  : 'hover:text-[#0B2545]'
              }`}
            >
              Yönetici Paneli
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      {/* Global Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-md z-50 no-print"
        >
          <div
            className={`rounded-xl border px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : toast.type === 'warning'
                  ? 'border-amber-200 bg-amber-50 text-amber-950'
                  : 'border-rose-200 bg-rose-50 text-rose-950'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${
                    toast.type === 'warning' ? 'text-amber-600' : 'text-rose-600'
                  }`}
                />
              )}
              <span className="break-words">{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={dismissToast}
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-black/5 shrink-0"
              aria-label="Bildirimi kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Cloud error notification */}
      {cloudError && (
        <div className="max-w-5xl mx-auto w-full px-4 pt-4 no-print">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-3">
            <span className="break-words">{cloudError}</span>
            <button
              type="button"
              onClick={clearCloudError}
              className="font-semibold underline shrink-0"
            >
              Kapat
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'admin' ? (
          <AdminDashboard />
        ) : activeTab === 'profile' ? (
          studentSession ? (
            <StudentProfileView />
          ) : (
            <StudentAuthView
              onGuestBrowse={() => {
                setGuestMode(true);
                navigateTab('repertoire');
              }}
            />
          )
        ) : selectedSong ? (
          <SongRehearsalView
            song={selectedSong}
            studentVoiceGroup={studentSession?.voiceGroup}
            onBack={() => setSelectedSongId(null)}
            showPrintButton={true}
          />
        ) : showStudentAuthGate ? (
          <StudentAuthView
            onGuestBrowse={() => {
              setGuestMode(true);
            }}
          />
        ) : (
          <RepertoireListView
            songs={songs}
            studentVoiceGroup={studentSession?.voiceGroup}
            onSelectSong={(song) => setSelectedSongId(song.id)}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobil Gezinme"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe no-print"
      >
        <div className="grid grid-cols-3 h-16 items-center">
          <button
            type="button"
            onClick={() => navigateTab('repertoire')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition ${
              activeTab === 'repertoire' ? 'text-[#0B2545] font-semibold' : 'text-slate-500'
            }`}
          >
            <Music2 className={`w-5 h-5 ${activeTab === 'repertoire' ? 'text-[#C8102E]' : ''}`} />
            <span className="text-[11px] tracking-tight">Repertuvar</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('profile')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition ${
              activeTab === 'profile' ? 'text-[#0B2545] font-semibold' : 'text-slate-500'
            }`}
          >
            <User className={`w-5 h-5 ${activeTab === 'profile' ? 'text-[#C8102E]' : ''}`} />
            <span className="text-[11px] tracking-tight">
              {studentSession ? 'Profilim' : 'Giriş / Kayıt'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('admin')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition ${
              activeTab === 'admin' ? 'text-[#0B2545] font-semibold' : 'text-slate-500'
            }`}
          >
            <Shield className={`w-5 h-5 ${activeTab === 'admin' ? 'text-[#C8102E]' : ''}`} />
            <span className="text-[11px] tracking-tight">Yönetici</span>
          </button>
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ChoirProvider>
        <PortalShell />
      </ChoirProvider>
    </ErrorBoundary>
  );
}
