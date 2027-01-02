import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Printer, RefreshCw } from 'lucide-react';
import { SupabaseClient } from '@supabase/supabase-js';
import { DailyRecapItem, OrderRecord, SupabaseConnectionConfig } from '../types/order';
import {
  formatIndonesianDate,
  formatIndonesianDay,
  getMonthStartJakarta,
  getTodayJakarta,
  shiftDateString,
} from '../utils/dateUtils';
import { fetchOrdersByDateRange, FetchProgressInfo } from '../services/supabaseService';
import { exportRecapToCsv } from '../utils/exportUtils';
import { formatRupiah } from '../utils/currencyUtils';

interface RecapViewProps {
  supabaseClient: SupabaseClient | null;
  config: SupabaseConnectionConfig;
  localOrders: OrderRecord[];
  onOpenDatePage: (dateStr: string) => void;
}

export const RecapView: React.FC<RecapViewProps> = ({
  supabaseClient,
  config,
  localOrders,
  onOpenDatePage,
}) => {
  const today = getTodayJakarta();
  const [startDate, setStartDate] = useState(() => shiftDateString(today, -6));
  const [endDate, setEndDate] = useState(today);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState<FetchProgressInfo | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const presetRanges = useMemo(
    () => ({
      last7: { label: '7 Hari', start: shiftDateString(today, -6), end: today },
      last30: { label: '30 Hari', start: shiftDateString(today, -29), end: today },
      thisMonth: { label: 'Bulan Ini', start: getMonthStartJakarta(today), end: today },
    }),
    [today]
  );

  const loadRecap = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setErrorMsg(null);

    if (!supabaseClient) {
      setLoadProgress(null);
      setLoading(false);
      setOrders(
        localOrders.filter((o) => o.orderDate >= startDate && o.orderDate <= endDate)
      );
      return;
    }

    setLoading(true);
    setLoadProgress(null);
    try {
      const data = await fetchOrdersByDateRange(
        supabaseClient,
        config,
        startDate,
        endDate,
        {
          onProgress: (info) => {
            if (requestIdRef.current === requestId) {
              setLoadProgress(info);
            }
          },
          isCancelled: () => requestIdRef.current !== requestId,
        }
      );
      if (requestIdRef.current === requestId) {
        setOrders(data);
      }
    } catch (err) {
      if (requestIdRef.current === requestId) {
        setOrders([]);
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat rekap order.');
      }
    } finally {
      if (requestIdRef.current === requestId) {
        setLoading(false);
        setLoadProgress(null);
      }
    }
  }, [supabaseClient, config, startDate, endDate, localOrders]);

  useEffect(() => {
    void loadRecap();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadRecap]);

  const dailyRecaps = useMemo<DailyRecapItem[]>(() => {
    const map = new Map<string, DailyRecapItem>();
    for (const o of orders) {
      const amt = Number(o.amount) || 0;
      const existing = map.get(o.orderDate) ?? {
        date: o.orderDate,
        totalOrders: 0,
        totalCups: 0,
        belumBayarCount: 0,
        belumBayarAmount: 0,
        dpCount: 0,
        dpAmount: 0,
        lunasCount: 0,
        lunasAmount: 0,
        batalCount: 0,
        batalAmount: 0,
      };
      existing.totalOrders += 1;
      existing.totalCups += Number(o.cupCount) || 0;
      if (o.status === 'Belum Bayar') {
        existing.belumBayarCount += 1;
        existing.belumBayarAmount += amt;
      }
      if (o.status === 'DP') {
        existing.dpCount += 1;
        existing.dpAmount += amt;
      }
      if (o.status === 'Lunas') {
        existing.lunasCount += 1;
        existing.lunasAmount += amt;
      }
      if (o.status === 'Batal') {
        existing.batalCount += 1;
        existing.batalAmount += amt;
      }
      map.set(o.orderDate, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [orders]);

  const totals = useMemo(() => {
    return dailyRecaps.reduce(
      (acc, r) => ({
        orders: acc.orders + r.totalOrders,
        cups: acc.cups + r.totalCups,
        belumBayar: acc.belumBayar + r.belumBayarCount,
        belumBayarAmount: acc.belumBayarAmount + r.belumBayarAmount,
        dp: acc.dp + r.dpCount,
        dpAmount: acc.dpAmount + r.dpAmount,
        lunas: acc.lunas + r.lunasCount,
        lunasAmount: acc.lunasAmount + r.lunasAmount,
        batal: acc.batal + r.batalCount,
        batalAmount: acc.batalAmount + r.batalAmount,
      }),
      {
        orders: 0,
        cups: 0,
        belumBayar: 0,
        belumBayarAmount: 0,
        dp: 0,
        dpAmount: 0,
        lunas: 0,
        lunasAmount: 0,
        batal: 0,
        batalAmount: 0,
      }
    );
  }, [dailyRecaps]);

  return (
    <section className="max-w-6xl mx-auto bg-[#FCFBF7] border border-[#C9D6CC] rounded-2xl ledger-book-shadow overflow-hidden">
      <div className="p-5 sm:p-8 border-b border-[#DCE5DE] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#1B5E3A] uppercase">
            FRESH COCONUT · LAPORAN RINGKASAN
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#14482C] mt-1">
            Rekap Order &amp; Jumlah Cup per Tanggal
          </h1>
          <p className="text-sm text-[#556B5D] mt-1">
            Klik baris tanggal untuk langsung membuka halaman buku order tanggal tersebut.
          </p>
        </div>

        <div className="no-print flex flex-col items-start lg:items-end gap-2.5">
          <div
            className="flex items-center gap-1 p-1 bg-[#EFF4F0] rounded-xl"
            role="group"
            aria-label="Pintasan rentang tanggal rekap"
          >
            {(['last7', 'last30', 'thisMonth'] as const).map((key) => {
              const preset = presetRanges[key];
              const isActive = startDate === preset.start && endDate === preset.end;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setStartDate(preset.start);
                    setEndDate(preset.end);
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-white text-[#14482C] shadow-xs'
                      : 'text-[#556B5D] hover:text-[#17231C]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#556B5D] mb-1">
                Dari Tanggal
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs font-mono text-[#17231C]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#556B5D] mb-1">
                Sampai Tanggal
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs font-mono text-[#17231C]"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadRecap()}
              disabled={loading}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#CBD6CE] bg-white hover:bg-[#EDF2EE] text-xs font-semibold text-[#17231C] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => exportRecapToCsv(dailyRecaps, startDate, endDate)}
              disabled={dailyRecaps.length === 0 || loading}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#CBD6CE] bg-white hover:bg-[#EDF2EE] text-xs font-semibold text-[#17231C] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#1B5E3A] hover:bg-[#14482C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Period Summary KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#DCE5DE] bg-[#F3F7F4] border-b border-[#DCE5DE]">
        <div className="p-4 sm:px-6">
          <p className="text-xs font-medium text-[#556B5D]">Total Pesanan Periode</p>
          <p className="font-mono text-2xl font-semibold text-[#17231C] tabular-nums mt-1">
            {totals.orders}
          </p>
        </div>
        <div className="p-4 sm:px-6">
          <p className="text-xs font-medium text-[#556B5D]">Total Cup Terjual</p>
          <p className="font-mono text-2xl font-semibold text-[#14482C] tabular-nums mt-1">
            {totals.cups} <span className="text-sm font-sans font-normal text-[#556B5D]">cup</span>
          </p>
        </div>
        <div className="p-4 sm:px-6">
          <p className="text-xs font-medium text-[#556B5D]">Sudah Bayar / Lunas</p>
          <p className="font-mono text-lg sm:text-xl font-semibold text-[#15803D] tabular-nums mt-1 whitespace-nowrap">
            {formatRupiah(totals.lunasAmount)}
          </p>
          <p className="text-[11px] text-[#617368] mt-0.5 tabular-nums">
            {totals.lunas} pesanan
          </p>
        </div>
        <div className="p-4 sm:px-6">
          <p className="text-xs font-medium text-[#556B5D]">Belum Bayar / DP</p>
          <p className="font-mono text-lg sm:text-xl font-semibold text-[#B45309] tabular-nums mt-1 whitespace-nowrap">
            {formatRupiah(totals.belumBayarAmount + totals.dpAmount)}
          </p>
          <p className="text-[11px] text-[#617368] mt-0.5 tabular-nums">
            {totals.belumBayar + totals.dp} pesanan
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="m-5 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]">
          {errorMsg}
        </div>
      )}

      <div className="p-4 sm:p-6 overflow-x-auto">
        {loading ? (
          <div className="py-14 flex flex-col items-center justify-center gap-3 text-sm text-[#556B5D]">
            <div className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#1B5E3A]" />
              <span className="tabular-nums">
                {loadProgress &&
                (loadProgress.total === null
                  ? loadProgress.loaded > 0
                  : loadProgress.total > 1000 || loadProgress.loaded < loadProgress.total)
                  ? `Memuat ${loadProgress.loaded.toLocaleString('id-ID')}${
                      loadProgress.total !== null
                        ? ` / ${loadProgress.total.toLocaleString('id-ID')}`
                        : ''
                    } pesanan...`
                  : 'Memuat rekap order...'}
              </span>
            </div>
            {loadProgress &&
              loadProgress.total !== null &&
              loadProgress.total > 1000 && (
                <div className="w-full max-w-xs h-1.5 rounded-full bg-[#DCE5DE] overflow-hidden">
                  <div
                    className="h-full bg-[#1B5E3A] transition-all duration-200"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((loadProgress.loaded / Math.max(1, loadProgress.total)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              )}
          </div>
        ) : dailyRecaps.length === 0 ? (
          <div className="py-14 text-center">
            <p className="font-display text-lg font-semibold text-[#2E4235]">
              Belum ada catatan order pada rentang tanggal ini
            </p>
            <p className="text-xs text-[#617368] mt-1">
              Coba pilih rentang tanggal lain seperti 30 Hari atau Bulan Ini.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b-2 border-[#1B5E3A]/25 text-xs font-semibold text-[#425B4B]">
                <th className="py-3 px-3 whitespace-nowrap">Tanggal</th>
                <th className="py-3 px-3 whitespace-nowrap">Hari</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Total Pesanan</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Total Cup</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Belum Bayar (Rp)</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">DP</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Lunas (Rp)</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Batal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E9E3] text-sm">
              {dailyRecaps.map((row) => (
                <tr
                  key={row.date}
                  onClick={() => onOpenDatePage(row.date)}
                  className="hover:bg-[#EDF5EF] transition-colors cursor-pointer"
                >
                  <td className="py-3 px-3 font-medium text-[#14482C] whitespace-nowrap">
                    {formatIndonesianDate(row.date)}
                  </td>
                  <td className="py-3 px-3 text-[#425B4B] whitespace-nowrap">
                    {formatIndonesianDay(row.date)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-medium">
                    {row.totalOrders}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#14482C]">
                    {row.totalCups}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#B45309] whitespace-nowrap">
                    <div className="font-semibold">{formatRupiah(row.belumBayarAmount)}</div>
                    {row.belumBayarCount > 0 && (
                      <div className="text-[11px] font-sans font-normal text-[#8B6A3A]">
                        {row.belumBayarCount} pesanan
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0369A1]">
                    {row.dpCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#15803D] whitespace-nowrap">
                    <div className="font-semibold">{formatRupiah(row.lunasAmount)}</div>
                    {row.lunasCount > 0 && (
                      <div className="text-[11px] font-sans font-normal text-[#4F7B5E]">
                        {row.lunasCount} pesanan
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#B91C1C]">
                    {row.batalCount}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#1B5E3A]/25 bg-[#F3F7F4] text-sm font-semibold">
                <td colSpan={2} className="py-3 px-3 text-[#14482C]">
                  Total Periode
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#17231C]">
                  {totals.orders}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#14482C]">
                  {totals.cups}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#B45309] whitespace-nowrap">
                  {formatRupiah(totals.belumBayarAmount)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0369A1]">
                  {totals.dp}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#15803D] whitespace-nowrap">
                  {formatRupiah(totals.lunasAmount)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#B91C1C]">
                  {totals.batal}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </section>
  );
};
