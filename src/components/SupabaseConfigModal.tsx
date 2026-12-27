import React, { useState } from 'react';
import { Session } from '@supabase/supabase-js';
import {
  CheckCircle2,
  Database,
  KeyRound,
  Loader2,
  LogOut,
  Search,
  ShieldAlert,
  Table2,
  Unplug,
} from 'lucide-react';
import {
  InspectedTableInfo,
  SupabaseConnectionConfig,
} from '../types/order';
import {
  autoDetectColumnMapping,
  autoDetectStatusValues,
  createSupabaseClientInstance,
  fetchSampleRows,
  inspectSupabaseTables,
  isServiceRoleKey,
  resolveOrderAmountFromRow,
  resolveOrderTimeFromRow,
  signInSupabase,
  signOutSupabase,
} from '../services/supabaseService';
import { formatRupiah } from '../utils/currencyUtils';

interface SupabaseConfigModalProps {
  currentConfig: SupabaseConnectionConfig;
  isConnected: boolean;
  session: Session | null;
  onSaveConfig: (config: SupabaseConnectionConfig) => void;
  onDisconnect: () => void;
  onSessionChange: (session: Session | null) => void;
}

export const SupabaseConfigView: React.FC<SupabaseConfigModalProps> = ({
  currentConfig,
  isConnected,
  session,
  onSaveConfig,
  onDisconnect,
  onSessionChange,
}) => {
  const [draft, setDraft] = useState<SupabaseConnectionConfig>(() => ({
    ...currentConfig,
    columns: { ...currentConfig.columns },
    statusValues: { ...currentConfig.statusValues },
  }));

  const [inspecting, setInspecting] = useState(false);
  const [inspectedTables, setInspectedTables] = useState<InspectedTableInfo[]>([]);
  const [sampleRows, setSampleRows] = useState<Record<string, unknown>[]>([]);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Auth form state
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const selectedTableMeta = inspectedTables.find((t) => t.tableName === draft.tableName);

  const handleInspectSchema = async () => {
    setStatusMessage(null);
    if (!draft.url.trim() || !draft.anonKey.trim()) {
      setStatusMessage({
        type: 'error',
        text: 'Isi Supabase Project URL dan Anon/Publishable Key terlebih dahulu.',
      });
      return;
    }
    if (isServiceRoleKey(draft.anonKey)) {
      setStatusMessage({
        type: 'error',
        text: 'Ditolak demi keamanan: Jangan gunakan service_role key di frontend! Gunakan Anon / Publishable Key.',
      });
      return;
    }

    setInspecting(true);
    try {
      const tables = await inspectSupabaseTables(
        draft.url,
        draft.anonKey,
        session?.access_token,
        draft.tableName
      );
      setInspectedTables(tables);

      if (tables.length === 0) {
        setStatusMessage({
          type: 'info',
          text: 'Koneksi berhasil, namun daftar tabel tidak terekspos atau kosong. Jika menggunakan RLS, silakan login terlebih dahulu atau isi nama tabel secara manual.',
        });
      } else {
        const existingMatch = tables.find(
          (t) => t.tableName.toLowerCase() === draft.tableName.toLowerCase()
        );
        const orderGuess =
          existingMatch ||
          tables.find((t) =>
            ['order', 'pesanan', 'transaksi'].some((kw) =>
              t.tableName.toLowerCase().includes(kw)
            )
          ) ||
          tables[0];

        let rows = orderGuess.sampleRows;
        if (rows.length === 0) {
          const client = createSupabaseClientInstance(draft.url, draft.anonKey);
          if (client) {
            try {
              rows = await fetchSampleRows(client, orderGuess.tableName);
            } catch {
              rows = [];
            }
          }
        }
        setSampleRows(rows);

        if (orderGuess.columns.length > 0) {
          const detected = autoDetectColumnMapping(orderGuess.columns, rows);
          const colNames = new Set(orderGuess.columns.map((c) => c.name));
          const detectedStatusValues =
            rows.length > 0
              ? autoDetectStatusValues(rows, detected.columns.status, draft.statusValues)
              : draft.statusValues;

          setDraft((prev) => {
            const keepExistingOrderTime =
              !colNames.has(detected.columns.orderTime) &&
              prev.columns.orderTime &&
              colNames.has(prev.columns.orderTime);
            const keepExistingAmount =
              (!detected.columns.amount || !colNames.has(detected.columns.amount)) &&
              prev.columns.amount &&
              colNames.has(prev.columns.amount);
            return {
              ...prev,
              tableName: orderGuess.tableName,
              dateColumnType: detected.dateColumnType,
              columns: {
                ...detected.columns,
                orderTime: keepExistingOrderTime
                  ? prev.columns.orderTime
                  : detected.columns.orderTime,
                amount: keepExistingAmount
                  ? prev.columns.amount
                  : detected.columns.amount,
              },
              statusValues: detectedStatusValues,
            };
          });

          setStatusMessage({
            type: 'success',
            text: `Berhasil memeriksa struktur Supabase! Ditemukan ${tables.length} tabel. Tabel "${orderGuess.tableName}" (${orderGuess.columns.length} kolom) dipilih dan dipetakan otomatis.`,
          });
        } else {
          setDraft((prev) => ({
            ...prev,
            tableName: orderGuess.tableName,
          }));
          setStatusMessage({
            type: 'info',
            text: `Tabel "${orderGuess.tableName}" berhasil terhubung dan dapat diakses, namun saat ini masih kosong (0 baris) dan OpenAPI schema dibatasi Supabase. Silakan pastikan nama kolom di bawah sudah sesuai dengan tabel Admin Anda.`,
          });
        }
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memeriksa struktur Supabase.',
      });
    } finally {
      setInspecting(false);
    }
  };

  const handleSelectTable = async (tableName: string) => {
    const found = inspectedTables.find((t) => t.tableName === tableName);
    let rows = found?.sampleRows ?? [];
    if (rows.length === 0) {
      try {
        const client = createSupabaseClientInstance(draft.url, draft.anonKey);
        if (client) {
          rows = await fetchSampleRows(client, tableName);
        }
      } catch {
        rows = [];
      }
    }
    setSampleRows(rows);

    if (found) {
      const detected = autoDetectColumnMapping(found.columns, rows);
      const detectedStatusValues =
        rows.length > 0
          ? autoDetectStatusValues(rows, detected.columns.status, draft.statusValues)
          : draft.statusValues;
      setDraft((prev) => ({
        ...prev,
        tableName,
        dateColumnType: detected.dateColumnType,
        columns: detected.columns,
        statusValues: detectedStatusValues,
      }));
    } else {
      setDraft((prev) => ({ ...prev, tableName }));
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    if (!draft.url.trim() || !draft.anonKey.trim()) {
      setStatusMessage({
        type: 'error',
        text: 'Masukkan Supabase URL dan Anon Key sebelum login.',
      });
      return;
    }

    setAuthLoading(true);
    try {
      const client = createSupabaseClientInstance(draft.url, draft.anonKey);
      if (!client) throw new Error('Konfigurasi Supabase belum lengkap.');
      const newSession = await signInSupabase(client, authEmail.trim(), authPassword);
      onSessionChange(newSession);
      setAuthPassword('');
      setStatusMessage({
        type: 'success',
        text: `Berhasil login sebagai ${newSession?.user?.email || authEmail}.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal login ke Supabase Auth.',
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    setAuthLoading(true);
    try {
      const client = createSupabaseClientInstance(draft.url, draft.anonKey);
      if (client) {
        await signOutSupabase(client);
      }
      onSessionChange(null);
      setStatusMessage({ type: 'info', text: 'Anda telah keluar dari akun Supabase.' });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal logout.',
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    if (!draft.url.trim() || !draft.anonKey.trim() || !draft.tableName.trim()) {
      setStatusMessage({
        type: 'error',
        text: 'URL Supabase, Anon Key, dan Nama Tabel Order wajib diisi.',
      });
      return;
    }
    if (isServiceRoleKey(draft.anonKey)) {
      setStatusMessage({
        type: 'error',
        text: 'Ditolak: Jangan pernah memasukkan service_role key ke aplikasi frontend.',
      });
      return;
    }

    onSaveConfig({
      ...draft,
      url: draft.url.trim().replace(/\/+$/, ''),
      anonKey: draft.anonKey.trim(),
      tableName: draft.tableName.trim(),
    });
    setStatusMessage({
      type: 'success',
      text: 'Konfigurasi Supabase tersimpan dan aktif. Buku Order Harian kini tersinkron langsung dengan database Admin.',
    });
  };

  const columnOptions = selectedTableMeta?.columns.map((c) => c.name) ?? [];

  const renderColumnInput = (
    label: string,
    fieldKey: keyof SupabaseConnectionConfig['columns'],
    hint?: string
  ) => (
    <div>
      <label className="block text-xs font-semibold text-[#2E4235] mb-1">
        {label}
      </label>
      {columnOptions.length > 0 ? (
        <select
          value={draft.columns[fieldKey] || ''}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              columns: { ...prev.columns, [fieldKey]: e.target.value },
            }))
          }
          className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs font-mono text-[#17231C]"
        >
          {!columnOptions.includes(draft.columns[fieldKey] || '') && (
            <option value={draft.columns[fieldKey] || ''}>
              {draft.columns[fieldKey] || (fieldKey === 'amount' ? '-- Deteksi otomatis --' : '-- Pilih kolom --')}
            </option>
          )}
          {fieldKey === 'amount' && (
            <option value="">-- Deteksi otomatis --</option>
          )}
          {columnOptions.map((col) => (
            <option key={col} value={col}>
              {col}
            </option>
          ))}
        </select>
      ) : (
        <input
          type="text"
          value={draft.columns[fieldKey] || ''}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              columns: { ...prev.columns, [fieldKey]: e.target.value },
            }))
          }
          placeholder={hint}
          className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs font-mono text-[#17231C]"
        />
      )}
    </div>
  );

  return (
    <section className="max-w-5xl mx-auto bg-[#FCFBF7] border border-[#C9D6CC] rounded-2xl ledger-book-shadow overflow-hidden">
      <div className="p-5 sm:p-8 border-b border-[#DCE5DE] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#1B5E3A] uppercase">
            INTEGRASI DATABASE WEBAPP ADMIN
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#14482C] mt-1">
            Koneksi Supabase &amp; Pemetaan Tabel
          </h1>
          <p className="text-sm text-[#556B5D] mt-1 max-w-2xl">
            Hubungkan Buku Order Harian ke proyek Supabase yang sama dengan WebApp Admin Input Order tanpa mengubah struktur tabel maupun membuat tabel duplikat.
          </p>
        </div>

        <div className="shrink-0">
          {isConnected ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
              <CheckCircle2 className="w-4 h-4" />
              <span>Terhubung ke Supabase</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309]">
              <Database className="w-4 h-4" />
              <span>Belum Terhubung (Mode Lokal)</span>
            </span>
          )}
        </div>
      </div>

      <div className="p-5 sm:p-8 space-y-8">
        {statusMessage && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-medium leading-relaxed ${
              statusMessage.type === 'success'
                ? 'bg-[#ECFDF3] border-[#BBF7D0] text-[#15803D]'
                : statusMessage.type === 'error'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                : 'bg-[#F0F9FF] border-[#BAE6FD] text-[#0369A1]'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Security Note */}
        <div className="flex items-start gap-3 p-4 rounded-xl bg-[#F3F7F4] border border-[#DCE5DE] text-xs text-[#425B4B]">
          <ShieldAlert className="w-4 h-4 text-[#1B5E3A] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Gunakan hanya <strong>Supabase Project URL</strong> dan{' '}
            <strong>Anon / Publishable Key</strong>. Jangan pernah memasukkan{' '}
            <code className="font-mono text-[#17231C]">service_role</code> key ke frontend. Kebijakan Row Level Security (RLS) di proyek Admin Anda tetap dihormati sepenuhnya.
          </p>
        </div>

        {/* Step 1: Credentials & Schema Inspector */}
        <form onSubmit={handleSave} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#2E4235] mb-1.5">
                Supabase Project URL
              </label>
              <input
                type="url"
                value={draft.url}
                onChange={(e) => setDraft((prev) => ({ ...prev, url: e.target.value }))}
                placeholder="https://xxxxx.supabase.co"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBD6CE] bg-white text-sm font-mono text-[#17231C]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2E4235] mb-1.5">
                Supabase Anon / Publishable Key
              </label>
              <input
                type="password"
                value={draft.anonKey}
                onChange={(e) => setDraft((prev) => ({ ...prev, anonKey: e.target.value }))}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBD6CE] bg-white text-sm font-mono text-[#17231C]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleInspectSchema()}
              disabled={inspecting}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#1B5E3A] text-[#1B5E3A] hover:bg-[#E8F3EC] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {inspecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>Periksa Struktur Tabel Supabase</span>
            </button>

            {inspectedTables.length > 0 && (
              <div className="flex items-center gap-2">
                <Table2 className="w-4 h-4 text-[#556B5D]" />
                <select
                  value={draft.tableName}
                  onChange={(e) => void handleSelectTable(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs font-mono font-semibold text-[#14482C]"
                >
                  {inspectedTables.map((t) => (
                    <option key={t.tableName} value={t.tableName}>
                      Tabel: {t.tableName}
                      {t.columns.length > 0 ? ` (${t.columns.length} kolom)` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Schema Report Preview if inspected */}
          {selectedTableMeta && (
            <div className="p-4 rounded-xl bg-white border border-[#DCE5DE] space-y-2">
              <p className="text-xs font-semibold text-[#14482C]">
                Hasil Pemeriksaan Struktur Tabel:{' '}
                <span className="font-mono">{selectedTableMeta.tableName}</span>
              </p>
              {selectedTableMeta.columns.length > 0 ? (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-[#425B4B]">
                  {selectedTableMeta.columns.map((c) => (
                    <span key={c.name}>
                      {c.name} <span className="text-[#809186]">({c.format || c.type})</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#556B5D]">
                  Tabel dapat diakses, namun belum ada data baris untuk mendeteksi nama kolom secara otomatis.
                </p>
              )}
              {sampleRows.length > 0 && (
                <div className="pt-2 border-t border-[#E2E9E3] space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-[#14482C]">
                      Contoh Data Baris Pertama ({sampleRows.length} sampel terbaca):
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#1B5E3A] font-semibold">
                      <span>
                        Jam Order terbaca:{' '}
                        {resolveOrderTimeFromRow(sampleRows[0], draft.columns)}
                      </span>
                      <span aria-hidden="true" className="text-[#9AA89F]">
                        ·
                      </span>
                      <span>
                        Nominal terbaca:{' '}
                        {formatRupiah(
                          resolveOrderAmountFromRow(
                            sampleRows[0],
                            draft.columns,
                            Number(sampleRows[0][draft.columns.cupCount]) || 0
                          )
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] font-mono text-[#35483C] bg-[#F6F9F6] p-2.5 rounded-lg">
                    {Object.entries(sampleRows[0]).map(([k, v]) => (
                      <div key={k} className="truncate">
                        <span className="text-[#1B5E3A] font-semibold">{k}:</span>{' '}
                        <span>
                          {v === null
                            ? 'null'
                            : typeof v === 'object'
                            ? JSON.stringify(v)
                            : String(v)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 2: Table & Column Mapping */}
          <div className="pt-4 border-t border-[#E2E9E3] space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#14482C]">
              Pemetaan Nama Tabel &amp; Kolom Order
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#2E4235] mb-1">
                  Nama Tabel Order di Supabase
                </label>
                <input
                  type="text"
                  value={draft.tableName}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, tableName: e.target.value }))
                  }
                  placeholder="orders"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs font-mono text-[#17231C]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2E4235] mb-1">
                  Tipe Kolom Tanggal Order
                </label>
                <select
                  value={draft.dateColumnType}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      dateColumnType: e.target.value as 'date_string' | 'timestamp',
                    }))
                  }
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs text-[#17231C]"
                >
                  <option value="date_string">Tanggal Teks / Date (YYYY-MM-DD)</option>
                  <option value="timestamp">Timestamp / Created At (ISO UTC → WIB)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {renderColumnInput('Kolom Primary Key (ID)', 'id', 'id')}
              {renderColumnInput('Kolom Tanggal Order', 'orderDate', 'tanggal')}
              {renderColumnInput('Kolom Jumlah Cup', 'cupCount', 'jumlah_cup')}
              {renderColumnInput('Kolom Nama Pelanggan', 'customerName', 'nama')}
              {renderColumnInput('Kolom Nomor Kontak', 'phone', 'no_kontak')}
              {renderColumnInput('Kolom Jam Order', 'orderTime', 'jam')}
              {renderColumnInput('Kolom Status Bayar', 'status', 'status_bayar')}
              {renderColumnInput('Kolom Alamat', 'address', 'alamat')}
              {renderColumnInput('Kolom Nominal (Rp)', 'amount', 'total_harga (opsional)')}
            </div>
          </div>

          {/* Payment Status Value Mapping */}
          <div className="pt-4 border-t border-[#E2E9E3] space-y-3">
            <h3 className="text-xs font-semibold text-[#2E4235]">
              Nilai Status Bayar di Database WebApp Admin (Contoh: &quot;Lunas&quot;, &quot;Sudah Bayar&quot;, &quot;Belum Bayar&quot;, &quot;DP&quot;)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(['Belum Bayar', 'DP', 'Lunas', 'Batal'] as const).map((key) => (
                <div key={key}>
                  <label className="block text-[11px] font-medium text-[#556B5D] mb-1">
                    Label &ldquo;{key}&rdquo; di DB
                  </label>
                  <input
                    type="text"
                    value={draft.statusValues[key]}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        statusValues: {
                          ...prev.statusValues,
                          [key]: e.target.value,
                        },
                      }))
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#CBD6CE] bg-white text-xs font-mono text-[#17231C]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E9E3]">
            {isConnected ? (
              <button
                type="button"
                onClick={onDisconnect}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Unplug className="w-4 h-4" />
                <span>Putuskan Koneksi</span>
              </button>
            ) : (
              <span className="text-xs text-[#617368]">
                Setelah terhubung, seluruh CRUD langsung tersinkron dengan WebApp Admin.
              </span>
            )}

            <button
              type="submit"
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#1B5E3A] hover:bg-[#14482C] text-white text-sm font-semibold cursor-pointer"
            >
              Simpan &amp; Hubungkan Supabase
            </button>
          </div>
        </form>

        {/* Optional Supabase Auth Login for RLS */}
        <div className="pt-6 border-t border-[#DCE5DE] space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#1B5E3A]" />
            <h2 className="font-display text-lg font-semibold text-[#14482C]">
              Autentikasi Pengguna Supabase (Opsional jika RLS aktif)
            </h2>
          </div>

          {session ? (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#ECFDF3] border border-[#BBF7D0]">
              <div className="text-xs text-[#14482C]">
                Login aktif sebagai:{' '}
                <strong className="font-mono">{session.user.email || session.user.id}</strong>
              </div>
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleLogout()}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#15803D]/30 bg-white text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-[#2E4235] mb-1">
                  Email Akun Admin
                </label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="admin@freshcoconut.id"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs text-[#17231C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2E4235] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs text-[#17231C]"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2E4235] hover:bg-[#17231C] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {authLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Masuk ke Supabase</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
