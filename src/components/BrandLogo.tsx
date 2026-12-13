import React, { useRef } from 'react';
import { Upload, RotateCcw } from 'lucide-react';

const DEFAULT_BRAND_LOGO_URL = '/assets/aistudio/1797143723644_168f8159.png';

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

  const activeLogoSrc = customLogoUrl || DEFAULT_BRAND_LOGO_URL;

  return (
    <div className="flex items-center gap-4">
      <div className="relative group shrink-0">
        <div className="h-16 sm:h-20 px-2 py-1 rounded-xl border border-[#D4DFD6] bg-white flex items-center justify-center">
          <img
            src={activeLogoSrc}
            alt="Logo Fresh Coconut"
            referrerPolicy="no-referrer"
            className="h-full w-auto max-w-[140px] sm:max-w-[170px] object-contain"
          />
        </div>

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
            <span>{customLogoUrl ? 'Ganti Logo' : 'Unggah Logo Lain'}</span>
          </button>
          {customLogoUrl && (
            <button
              type="button"
              onClick={onResetLogo}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#617368] hover:text-[#17231C] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Pakai Logo Default</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
