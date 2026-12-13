import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#1B5E3A] bg-[#E8F3EC] hover:bg-[#D8EBDF] text-xs font-semibold text-[#14482C] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        title="Unduh dan pasang aplikasi ke layar utama HP / Laptop"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Unduh Aplikasi</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="w-full max-w-sm bg-[#FCFBF7] border border-[#C9D6CC] rounded-2xl shadow-2xl p-6"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Ikon Aplikasi Fresh Coconut"
                  className="w-12 h-12 rounded-xl border border-[#D4DFD6] bg-white object-contain p-1"
                />
                <div>
                  <h3
                    id="pwa-guide-title"
                    className="font-display text-lg font-semibold text-[#14482C]"
                  >
                    Pasang Aplikasi
                  </h3>
                  <p className="text-xs text-[#556B5D]">Fresh Coconut Buku Order</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#556B5D] hover:bg-[#EDF2EE] cursor-pointer"
                aria-label="Tutup panduan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-4 space-y-2 text-xs text-[#2E4235] leading-relaxed">
                <p>Untuk memasang aplikasi di iPhone / iPad (Safari):</p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    Ketuk ikon <strong>Bagikan (Share)</strong> di bilah Safari.
                  </li>
                  <li>
                    Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                  </li>
                  <li>
                    Ketuk <strong>Tambah</strong>. Logo Fresh Coconut akan muncul di layar utama.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="mt-4 space-y-2 text-xs text-[#2E4235] leading-relaxed">
                <div className="flex items-start gap-2">
                  <Smartphone className="w-4 h-4 text-[#1B5E3A] shrink-0 mt-0.5" />
                  <p>
                    Buka aplikasi langsung di tab browser (bukan di dalam frame preview), lalu ketuk menu browser <strong>(⋮)</strong> &rarr; pilih{' '}
                    <strong>Instal Aplikasi</strong> atau <strong>Tambahkan ke Layar Utama</strong>.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full min-h-[42px] rounded-xl bg-[#1B5E3A] hover:bg-[#14482C] text-white text-xs font-semibold cursor-pointer"
            >
              Mengerti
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
    <div
      role="status"
      className="no-print fixed bottom-20 sm:bottom-6 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#B45309] px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline — Perubahan ke Supabase menunggu koneksi internet</span>
    </div>
  );
};
