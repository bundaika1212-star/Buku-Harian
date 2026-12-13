import React, { useState } from 'react';
import { Session } from '@supabase/supabase-js';
import {
  ChevronDown,
  ChevronUp,
  Database,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
} from 'lucide-react';
import { SupabaseConnectionConfig } from '../types/order';
import {
  createSupabaseClientInstance,
  isServiceRoleKey,
  signInSupabase,
} from '../services/supabaseService';
import { PWAInstallButton } from './PWAInstallButton';

const BRAND_LOGO_URL = '/assets/aistudio/1797143723644_168f8159.png';

interface LoginPageProps {
  config: SupabaseConnectionConfig;
  customLogoUrl: string | null;
  onLoginSuccess: (nextConfig: SupabaseConnectionConfig, session: Session | null) => void;
  onEnterLocalMode: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  config,
  customLogoUrl,
  onLoginSuccess,
  onEnterLocalMode,
}) => {
  const hasSavedConnection = Boolean(config.url.trim() && config.anonKey.trim());

  const [url, setUrl] = useState(config.url);
  const [anonKey, setAnonKey] = useState(config.anonKey);
  const [showConnectionFields, setShowConnectionFields] = useState(!hasSavedConnection);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeLogoSrc = customLogoUrl || BRAND_LOGO_URL;

  const getHostLabel = (rawUrl: string) => {
    try {
      return new URL(rawUrl).hostname;
    } catch {
      return rawUrl;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanUrl = url.trim().replace(/\/+$/, '');
    const cleanKey = anonKey.trim();

    if (!cleanUrl || !cleanKey) {
      setShowConnectionFields(true);
      setErrorMsg('Masukkan Supabase Project URL dan Anon / Publishable Key terlebih dahulu.');
      return;
    }

    if (isServiceRoleKey(cleanKey)) {
      setShowConnectionFields(true);
      setErrorMsg(
        'Keamanan: Jangan gunakan service_role key di frontend. Gunakan Anon / Publishable Key.'
      );
      return;
    }

    if (!email.trim() || !password) {
      setErrorMsg('Email dan password wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const client = createSupabaseClientInstance(cleanUrl, cleanKey);
      if (!client) {
        throw new Error('Konfigurasi Supabase belum valid.');
      }
      const session = await signInSupabase(client, email.trim(), password);
      onLoginSuccess(
        {
          ...config,
          url: cleanUrl,
          anonKey: cleanKey,
        },
        session
      );
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : 'Gagal masuk ke sistem.';
      if (rawMessage.toLowerCase().includes('invalid login credentials')) {
        setErrorMsg(
          'Email atau password tidak sesuai. Pastikan akun sudah terdaftar di Supabase Authentication.'
        );
      } else {
        setErrorMsg(rawMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#E6ECE7] px-4 py-8 text-[#17231C]">
      <div className="w-full max-w-md bg-[#FCFBF7] border border-[#C9D6CC] rounded-2xl ledger-book-shadow overflow-hidden">
        {/* Header Brand */}
        <div className="px-6 pt-8 pb-6 border-b border-[#DCE5DE] text-center bg-white/70">
          <div className="inline-flex items-center justify-center p-2 rounded-2xl border border-[#D4DFD6] bg-white mb-4">
            <img
              src={activeLogoSrc}
              alt="Logo Fresh Coconut"
              referrerPolicy="no-referrer"
              className="h-20 w-auto max-w-[200px] object-contain"
            />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#14482C] tracking-tight">
            FRESH COCONUT
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[#556B5D] mt-1">
            Buku Laporan Order Harian · Masuk Akun Admin
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C] leading-relaxed">
              {errorMsg}
            </div>
          )}

          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-semibold text-[#2E4235] mb-1.5"
            >
              Email Admin
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#617368] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@freshcoconut.id"
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl border border-[#CBD6CE] bg-white text-sm text-[#17231C] placeholder:text-[#809186] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/25 focus:border-[#1B5E3A]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-[#2E4235] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#617368] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl border border-[#CBD6CE] bg-white text-sm text-[#17231C] placeholder:text-[#809186] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/25 focus:border-[#1B5E3A]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#617368] hover:bg-[#EDF2EE] cursor-pointer"
                aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Collapsible Supabase Connection Settings */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowConnectionFields((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-[#425B4B] hover:text-[#14482C] py-1.5 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Database className="w-3.5 h-3.5 text-[#1B5E3A] shrink-0" />
                <span className="truncate">
                  {url.trim()
                    ? `Server: ${getHostLabel(url.trim())}`
                    : 'Atur Koneksi Supabase Admin'}
                </span>
              </span>
              {showConnectionFields ? (
                <ChevronUp className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" />
              )}
            </button>

            {showConnectionFields && (
              <div className="mt-2 p-3.5 rounded-xl bg-[#F3F7F4] border border-[#DCE5DE] space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#2E4235] mb-1">
                    Supabase Project URL
                  </label>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://xxxxx.supabase.co"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs font-mono text-[#17231C]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#2E4235] mb-1">
                    Supabase Anon / Publishable Key
                  </label>
                  <input
                    type="password"
                    value={anonKey}
                    onChange={(e) => setAnonKey(e.target.value)}
                    placeholder="sb_publishable_... atau eyJ..."
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs font-mono text-[#17231C]"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1B5E3A] hover:bg-[#14482C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            <span>{loading ? 'Memeriksa Akun...' : 'Masuk ke Buku Order'}</span>
          </button>

          {!hasSavedConnection && (
            <div className="pt-2 border-t border-[#E2E9E3] text-center">
              <button
                type="button"
                onClick={onEnterLocalMode}
                className="text-xs font-medium text-[#556B5D] hover:text-[#14482C] underline underline-offset-2 cursor-pointer py-1"
              >
                Lanjutkan Mode Lokal Sementara (Tanpa Supabase)
              </button>
            </div>
          )}
        </form>
      </div>

      <div className="mt-5 flex items-center justify-center">
        <PWAInstallButton />
      </div>
    </div>
  );
};
