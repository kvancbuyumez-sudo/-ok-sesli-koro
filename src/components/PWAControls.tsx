import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg bg-[#0B2545] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#002855] active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{compact ? 'Yükle' : 'Ana Ekrana Ekle'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B2545]/20 bg-white px-3 py-2 text-xs font-semibold text-[#0B2545] hover:bg-[#0B2545]/5 active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Smartphone className="w-4 h-4 shrink-0 text-[#C8102E]" />
        <span>{compact ? 'Uygulama' : 'Ana Ekrana Ekle'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B2545]/50 backdrop-blur-sm p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="pwa-guide-title" className="text-lg font-bold text-[#0B2545] font-display">
                  Ana Ekrana Ekle
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  TED Kayseri Koleji Koro Portalı’nı telefonunuza uygulama gibi kurarak tek dokunuşla açabilirsiniz.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-3 text-sm text-slate-700 bg-[#F8FAFC] p-4 rounded-xl border border-slate-200/80">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-[#0B2545]">1.</span>
                  <span>
                    Safari alt menüsündeki <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5" /> Paylaş</strong> simgesine dokunun.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-[#0B2545]">2.</span>
                  <span>
                    Aşağı kaydırıp <strong>“Ana Ekrana Ekle”</strong> seçeneğine dokunun.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-[#0B2545]">3.</span>
                  <span>Sağ üstten <strong>Ekle</strong> butonuna basarak tamamlayın.</span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-3 text-sm text-slate-700 bg-[#F8FAFC] p-4 rounded-xl border border-slate-200/80">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-[#0B2545]">1.</span>
                  <span>Tarayıcınızın sağ üst köşesindeki <strong>menü (⋮)</strong> simgesine dokunun.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-[#0B2545]">2.</span>
                  <span><strong>“Ana ekrana ekle”</strong> veya <strong>“Uygulamayı yükle”</strong> seçeneğini seçin.</span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#002855] transition"
            >
              Anladım
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed mobile-sticky-bar-pos md:bottom-4 left-4 right-4 md:right-auto z-50 flex items-center gap-2.5 rounded-xl bg-[#C8102E] px-4 py-2.5 text-xs font-medium text-white shadow-lg no-print">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Çevrimdışı Mod — Önbellekteki repertuvar verileri kullanılıyor.</span>
    </div>
  );
};
