import React, { useEffect, useMemo, useState } from 'react';
import { Download, Loader2, Printer, RefreshCw } from 'lucide-react';
import { SupabaseClient } from '@supabase/supabase-js';
import { DailyRecapItem, OrderRecord, SupabaseConnectionConfig } from '../types/order';
import {
  formatIndonesianDate,
  formatIndonesianDay,
  getTodayJakarta,
  shiftDateString,
} from '../utils/dateUtils';
import { fetchOrdersByDateRange } from '../services/supabaseService';
import { exportRecapToCsv } from '../utils/exportUtils';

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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadRecap = async () => {
    setErrorMsg(null);
    if (!supabaseClient) {
      setOrders(
        localOrders.filter((o) => o.orderDate >= startDate && o.orderDate <= endDate)
      );
      return;
    }

    setLoading(true);
    try {
      const data = await fetchOrdersByDateRange(supabaseClient, config, startDate, endDate);
      setOrders(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat rekap order.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRecap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, supabaseClient, config.tableName, localOrders]);

  const dailyRecaps = useMemo<DailyRecapItem[]>(() => {
    const map = new Map<string, DailyRecapItem>();
    for (const o of orders) {
      const existing = map.get(o.orderDate) ?? {
        date: o.orderDate,
        totalOrders: 0,
        totalCups: 0,
        baruCount: 0,
        diprosesCount: 0,
        selesaiCount: 0,
        batalCount: 0,
      };
      existing.totalOrders += 1;
      existing.totalCups += Number(o.cupCount) || 0;
      if (o.status === 'Baru') existing.baruCount += 1;
      if (o.status === 'Diproses') existing.diprosesCount += 1;
      if (o.status === 'Selesai') existing.selesaiCount += 1;
      if (o.status === 'Batal') existing.batalCount += 1;
      map.set(o.orderDate, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [orders]);

  const totals = useMemo(() => {
    return dailyRecaps.reduce(
      (acc, r) => ({
        orders: acc.orders + r.totalOrders,
        cups: acc.cups + r.totalCups,
        baru: acc.baru + r.baruCount,
        diproses: acc.diproses + r.diprosesCount,
        selesai: acc.selesai + r.selesaiCount,
        batal: acc.batal + r.batalCount,
      }),
      { orders: 0, cups: 0, baru: 0, diproses: 0, selesai: 0, batal: 0 }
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

        <div className="no-print flex flex-wrap items-end gap-3">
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
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#CBD6CE] bg-white hover:bg-[#EDF2EE] text-xs font-semibold text-[#17231C] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => exportRecapToCsv(dailyRecaps, startDate, endDate)}
            disabled={dailyRecaps.length === 0}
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
          <p className="text-xs font-medium text-[#556B5D]">Order Selesai</p>
          <p className="font-mono text-2xl font-semibold text-[#15803D] tabular-nums mt-1">
            {totals.selesai}
          </p>
        </div>
        <div className="p-4 sm:px-6">
          <p className="text-xs font-medium text-[#556B5D]">Baru &amp; Diproses</p>
          <p className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums mt-1">
            {totals.baru + totals.diproses}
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
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#556B5D]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat rekap order...</span>
          </div>
        ) : dailyRecaps.length === 0 ? (
          <div className="py-14 text-center">
            <p className="font-display text-lg font-semibold text-[#2E4235]">
              Belum ada catatan order pada rentang tanggal ini
            </p>
            <p className="text-xs text-[#617368] mt-1">
              Ubah rentang tanggal atau tambahkan order pada halaman Buku Harian.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b-2 border-[#1B5E3A]/25 text-xs font-semibold text-[#425B4B]">
                <th className="py-3 px-3">Tanggal</th>
                <th className="py-3 px-3">Hari</th>
                <th className="py-3 px-3 text-right">Total Pesanan</th>
                <th className="py-3 px-3 text-right">Total Cup</th>
                <th className="py-3 px-3 text-right">Baru</th>
                <th className="py-3 px-3 text-right">Diproses</th>
                <th className="py-3 px-3 text-right">Selesai</th>
                <th className="py-3 px-3 text-right">Batal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E9E3] text-sm">
              {dailyRecaps.map((row) => (
                <tr
                  key={row.date}
                  onClick={() => onOpenDatePage(row.date)}
                  className="hover:bg-[#EDF5EF] transition-colors cursor-pointer"
                >
                  <td className="py-3 px-3 font-medium text-[#14482C]">
                    {formatIndonesianDate(row.date)}
                  </td>
                  <td className="py-3 px-3 text-[#425B4B]">{formatIndonesianDay(row.date)}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-medium">
                    {row.totalOrders}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#14482C]">
                    {row.totalCups}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0369A1]">
                    {row.baruCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#B45309]">
                    {row.diprosesCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#15803D]">
                    {row.selesaiCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#B91C1C]">
                    {row.batalCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
