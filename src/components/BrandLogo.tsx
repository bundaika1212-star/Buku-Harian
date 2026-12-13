import React, { useRef } from 'react';
import { Upload, RotateCcw } from 'lucide-react';

interface BrandLogoProps {
  customLogoUrl: string | null;
  onUploadLogo: (dataUrl: string) => void;
  onResetLogo: () => void;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  customLogoUrl,
  onUploadLogo,
  onResetLogo,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadLogo(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="flex items-center gap-3.5">
      <div className="relative group shrink-0">
        {customLogoUrl ? (
          <img
            src={customLogoUrl}
            alt="Logo Fresh Coconut"
            referrerPolicy="no-referrer"
            className="w-14 h-14 sm:w-16 sm:h-16 object-contain rounded-xl border border-[#D4DFD6] bg-white p-1"
          />
        ) : (
          <div
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-[#1B5E3A] text-[#FCFBF7] flex items-center justify-center border border-[#14482C]"
            aria-label="Logo Default Fresh Coconut"
          >
            <svg
              viewBox="0 0 64 64"
              className="w-10 h-10"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Coconut outer shell */}
              <circle
                cx="32"
                cy="36"
                r="17"
                fill="#FCFBF7"
                fillOpacity="0.14"
                stroke="#FCFBF7"
                strokeWidth="2.5"
              />
              {/* Coconut inner flesh ring */}
              <circle
                cx="32"
                cy="36"
                r="11.5"
                stroke="#9ED6B5"
                strokeWidth="2"
              />
              {/* Straw */}
              <path
                d="M36 33L44 13L50 11"
                stroke="#FCFBF7"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Palm leaf crest */}
              <path
                d="M32 19C26 12 18 11 13 15C18 17 24 19 32 19Z"
                fill="#9ED6B5"
              />
              <path
                d="M32 19C29 10 23 6 18 7C22 11 27 15 32 19Z"
                fill="#FCFBF7"
                fillOpacity="0.85"
              />
            </svg>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Unggah logo baru"
        />
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#14482C] leading-none">
            FRESH COCONUT
          </span>
        </div>
        <p className="text-xs sm:text-sm font-semibold tracking-wide text-[#425B4B] mt-1">
          BUKU LAPORAN ORDER HARIAN
        </p>

        <div className="no-print flex items-center gap-3 mt-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1B5E3A] hover:text-[#14482C] underline underline-offset-2 cursor-pointer"
          >
            <Upload className="w-3 h-3" />
            <span>{customLogoUrl ? 'Ganti Logo' : 'Unggah Logo'}</span>
          </button>
          {customLogoUrl && (
            <button
              type="button"
              onClick={onResetLogo}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#617368] hover:text-[#17231C] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
