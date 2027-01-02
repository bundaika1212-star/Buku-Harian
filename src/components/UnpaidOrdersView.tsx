import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  CheckCircle2,
  Download,
  Loader2,
  MessageCircle,
  Printer,
  RefreshCw,
  Search,
} from 'lucide-react';
import { OrderRecord, SupabaseConnectionConfig } from '../types/order';
import {
  formatIndonesianDate,
  getDaysBetweenDates,
  getMonthStartJakarta,
  getTodayJakarta,
} from '../utils/dateUtils';
import {
  fetchAllUnpaidOrders,
  FetchProgressInfo,
  updateOrderStatusInSupabase,
} from '../services/supabaseService';
import { formatRupiah } from '../utils/currencyUtils';
import { exportUnpaidOrdersToCsv } from '../utils/exportUtils';

type DateRangeFilter = 'all' | 'month' | 'overdue7';
type SortOption = 'oldest' | 'newest' | 'amountDesc' | 'cupsDesc';

interface UnpaidOrdersViewProps {
  supabaseClient: SupabaseClient | null;
  config: SupabaseConnectionConfig;
  localOrders: OrderRecord[];
  refreshTick: number;
  onOpenDatePage: (dateStr: string) => void;
  onMarkLocalOrderPaid: (id: string | number) => void;
  onShowToast: (type: 'success' | 'error', text: string) => void;
}

function normalizeWhatsAppPhone(phone: string): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 8) return null;
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (!digits.startsWith('62') && digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

function buildWhatsAppReminderUrl(order: OrderRecord): string | null {
  const waNumber = normalizeWhatsAppPhone(order.phone);
  if (!waNumber) return null;

  const amt = Number(order.amount) || 0;
  const dateLabel = formatIndonesianDate(order.orderDate);
  const amountPhrase = amt > 0 ? ` sebesar *${formatRupiah(amt)}*` : '';
  const message = [
    `Halo Kak ${order.customerName},`,
    `Kami dari *Fresh Coconut* ingin mengingatkan untuk pembayaran pesanan pada tanggal ${dateLabel} (${order.cupCount} cup)${amountPhrase} yang saat ini masih berstatus *Belum Bayar*.`,
    `Mohon konfirmasi apabila sudah melakukan pembayaran. Terima kasih.`,
  ].join('\n\n');

  return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
}

function formatAgingLabel(orderDate: string, today: string): { label: string; isOverdue: boolean } {
  const days = getDaysBetweenDates(orderDate, today);
  if (days <= 0) return { label: 'Hari ini', isOverdue: false };
  if (days === 1) return { label: '1 hari lalu', isOverdue: false };
  return { label: `${days} hari lalu`, isOverdue: days > 7 };
}

function formatOrderTimeDisplay(orderTime: string): string {
  if (!orderTime || orderTime === '-') return '-';
  return orderTime;
}

export const UnpaidOrdersView: React.FC<UnpaidOrdersViewProps> = ({
  supabaseClient,
  config,
  localOrders,
  refreshTick,
  onOpenDatePage,
  onMarkLocalOrderPaid,
  onShowToast,
}) => {
  const today = getTodayJakarta();
  const monthStart = getMonthStartJakarta(today);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState<FetchProgressInfo | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | number | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('oldest');

  const requestIdRef = useRef(0);

  const loadUnpaidOrders = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setErrorMsg(null);

    if (!supabaseClient) {
      setLoadProgress(null);
      setLoading(false);
      setOrders(localOrders.filter((o) => o.status === 'Belum Bayar'));
      return;
    }

    setLoading(true);
    setLoadProgress(null);
    try {
      const data = await fetchAllUnpaidOrders(supabaseClient, config, {
        onProgress: (info) => {
          if (requestIdRef.current === requestId) {
            setLoadProgress(info);
          }
        },
        isCancelled: () => requestIdRef.current !== requestId,
      });
      if (requestIdRef.current === requestId) {
        setOrders(data);
      }
    } catch (err) {
      if (requestIdRef.current === requestId) {
        setOrders([]);
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat daftar pesanan belum bayar.'
        );
      }
    } finally {
      if (requestIdRef.current === requestId) {
        setLoading(false);
        setLoadProgress(null);
      }
    }
  }, [supabaseClient, config, localOrders]);

  useEffect(() => {
    void loadUnpaidOrders();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadUnpaidOrders, refreshTick]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = orders.filter((order) => {
      if (dateFilter === 'month' && order.orderDate < monthStart) {
        return false;
      }
      if (dateFilter === 'overdue7' && getDaysBetweenDates(order.orderDate, today) <= 7) {
        return false;
      }
      if (!q) return true;
      return (
        order.customerName.toLowerCase().includes(q) ||
        order.phone.toLowerCase().includes(q) ||
        order.address.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'newest') {
        const cmp = b.orderDate.localeCompare(a.orderDate);
        return cmp !== 0 ? cmp : a.customerName.localeCompare(b.customerName);
      }
      if (sortBy === 'amountDesc') {
        const diff = (Number(b.amount) || 0) - (Number(a.amount) || 0);
        return diff !== 0 ? diff : a.orderDate.localeCompare(b.orderDate);
      }
      if (sortBy === 'cupsDesc') {
        const diff = (Number(b.cupCount) || 0) - (Number(a.cupCount) || 0);
        return diff !== 0 ? diff : a.orderDate.localeCompare(b.orderDate);
      }
      // oldest (default)
      const cmp = a.orderDate.localeCompare(b.orderDate);
      if (cmp !== 0) return cmp;
      return String(a.orderTime || '').localeCompare(String(b.orderTime || ''));
    });
  }, [orders, searchQuery, dateFilter, sortBy, monthStart, today]);

  const summary = useMemo(() => {
    let totalAmount = 0;
    let totalCups = 0;
    let oldestDate: string | null = null;

    for (const order of filteredOrders) {
      totalAmount += Number(order.amount) || 0;
      totalCups += Number(order.cupCount) || 0;
      if (!oldestDate || order.orderDate < oldestDate) {
        oldestDate = order.orderDate;
      }
    }

    return {
      count: filteredOrders.length,
      totalAllCount: orders.length,
      totalAmount,
      totalCups,
      oldestDate,
      oldestDays: oldestDate ? Math.max(0, getDaysBetweenDates(oldestDate, today)) : 0,
    };
  }, [filteredOrders, orders.length, today]);

  const handleMarkPaid = async (order: OrderRecord) => {
    setUpdatingId(order.id);
    try {
      if (supabaseClient) {
        await updateOrderStatusInSupabase(supabaseClient, config, order.id, 'Lunas');
        setOrders((prev) => prev.filter((item) => item.id !== order.id));
        const label = config.statusValues.Lunas || 'Lunas';
        onShowToast('success', `Pesanan "${order.customerName}" ditandai ${label}.`);
      } else {
        onMarkLocalOrderPaid(order.id);
        onShowToast('success', `Pesanan "${order.customerName}" ditandai Lunas (Mode Lokal).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui status pembayaran.';
      onShowToast('error', msg);
    } finally {
      setUpdatingId(null);
    }
  };

  const hasActiveFilter = dateFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <section className="max-w-6xl mx-auto bg-[#FCFBF7] border border-[#C9D6CC] rounded-2xl ledger-book-shadow overflow-hidden">
      {/* Header */}
      <div className="p-5 sm:p-8 border-b border-[#DCE5DE] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#B45309] uppercase">
            FRESH COCONUT · PENAGIHAN
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#14482C] mt-1">
            Daftar Pesanan Belum Bayar
          </h1>
          <p className="text-sm text-[#556B5D] mt-1">
            Menampilkan seluruh pesanan berstatus Belum Bayar tanpa batas tanggal. Klik tanggal untuk membuka buku order harian.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadUnpaidOrders()}
            disabled={loading}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#CBD6CE] bg-white hover:bg-[#EDF2EE] text-xs font-semibold text-[#17231C] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => exportUnpaidOrdersToCsv(filteredOrders, today)}
            disabled={filteredOrders.length === 0 || loading}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#CBD6CE] bg-white hover:bg-[#EDF2EE] text-xs font-semibold text-[#17231C] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#2E4235] hover:bg-[#17231C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak PDF (A4)</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#DCE5DE] border-b border-[#DCE5DE] bg-[#F3F7F4]">
        <div className="px-5 py-3.5 sm:px-6 sm:py-4">
          <p className="text-xs font-medium text-[#556B5D]">Total Nominal Belum Bayar</p>
          <p className="font-mono text-lg sm:text-xl font-bold text-[#B45309] tabular-nums mt-0.5 whitespace-nowrap">
            {formatRupiah(summary.totalAmount)}
          </p>
        </div>
        <div className="px-5 py-3.5 sm:px-6 sm:py-4">
          <p className="text-xs font-medium text-[#556B5D]">Jumlah Pesanan</p>
          <p className="font-mono text-lg sm:text-xl font-semibold text-[#17231C] tabular-nums mt-0.5">
            {summary.count.toLocaleString('id-ID')}{' '}
            <span className="text-xs font-sans font-normal text-[#617368]">
              {hasActiveFilter ? `dari ${summary.totalAllCount}` : 'pesanan'}
            </span>
          </p>
        </div>
        <div className="px-5 py-3.5 sm:px-6 sm:py-4">
          <p className="text-xs font-medium text-[#556B5D]">Total Cup</p>
          <p className="font-mono text-lg sm:text-xl font-semibold text-[#14482C] tabular-nums mt-0.5">
            {summary.totalCups.toLocaleString('id-ID')}{' '}
            <span className="text-xs font-sans font-normal text-[#617368]">cup</span>
          </p>
        </div>
        <div className="px-5 py-3.5 sm:px-6 sm:py-4">
          <p className="text-xs font-medium text-[#556B5D]">Tagihan Terlama</p>
          {summary.oldestDate ? (
            <>
              <p className="font-mono text-sm sm:text-base font-semibold text-[#17231C] tabular-nums mt-0.5 whitespace-nowrap">
                {formatIndonesianDate(summary.oldestDate)}
              </p>
              <p
                className={`text-[11px] mt-0.5 tabular-nums ${
                  summary.oldestDays > 7 ? 'text-[#B45309] font-semibold' : 'text-[#617368]'
                }`}
              >
                {summary.oldestDays === 0 ? 'Hari ini' : `${summary.oldestDays} hari lalu`}
              </p>
            </>
          ) : (
            <p className="font-mono text-lg font-semibold text-[#15803D] mt-0.5">-</p>
          )}
        </div>
      </div>

      {/* Controls Bar */}
      <div className="no-print px-4 sm:px-6 py-4 border-b border-[#E2E9E3] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#617368] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, no. kontak, atau alamat..."
              className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs sm:text-sm text-[#17231C] placeholder:text-[#809186] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/20 focus:border-[#1B5E3A]"
            />
          </div>

          <div
            className="flex items-center gap-1 p-1 bg-[#EFF4F0] rounded-xl overflow-x-auto"
            role="tablist"
            aria-label="Filter rentang waktu tagihan"
          >
            {(
              [
                { key: 'all', label: 'Semua Tanggal' },
                { key: 'month', label: 'Bulan Ini' },
                { key: 'overdue7', label: '> 7 Hari' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setDateFilter(tab.key)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  dateFilter === tab.key
                    ? 'bg-white text-[#14482C] shadow-xs'
                    : 'text-[#556B5D] hover:text-[#17231C]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="unpaid-sort" className="text-xs font-medium text-[#556B5D] whitespace-nowrap">
            Urutkan:
          </label>
          <select
            id="unpaid-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="min-h-[40px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs font-semibold text-[#17231C] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/20 focus:border-[#1B5E3A]"
          >
            <option value="oldest">Terlama Dulu</option>
            <option value="newest">Terbaru Dulu</option>
            <option value="amountDesc">Nominal Terbesar</option>
            <option value="cupsDesc">Cup Terbanyak</option>
          </select>
        </div>
      </div>

      {/* Error Notice */}
      {errorMsg && (
        <div className="m-5 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] flex flex-wrap items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void loadUnpaidOrders()}
            className="font-semibold underline cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Content Area */}
      <div className="min-h-[300px]">
        {loading ? (
          <div className="py-20 px-6 flex flex-col items-center justify-center gap-3 text-sm text-[#556B5D]">
            <Loader2 className="w-6 h-6 animate-spin text-[#1B5E3A]" />
            <span className="tabular-nums text-center">
              {loadProgress &&
              (loadProgress.total === null
                ? loadProgress.loaded > 0
                : loadProgress.total > 1000 || loadProgress.loaded < loadProgress.total)
                ? `Memuat ${loadProgress.loaded.toLocaleString('id-ID')}${
                    loadProgress.total !== null
                      ? ` / ${loadProgress.total.toLocaleString('id-ID')}`
                      : ''
                  } pesanan untuk menyaring tagihan belum bayar...`
                : 'Memuat seluruh pesanan belum bayar...'}
            </span>
            {loadProgress &&
              loadProgress.total !== null &&
              loadProgress.total > 1000 && (
                <div className="w-full max-w-xs h-1.5 rounded-full bg-[#DCE5DE] overflow-hidden">
                  <div
                    className="h-full bg-[#1B5E3A] transition-all duration-200"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (loadProgress.loaded / Math.max(1, loadProgress.total)) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
              )}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <p className="font-display text-lg font-semibold text-[#15803D]">
              {orders.length === 0
                ? 'Tidak ada pesanan yang Belum Bayar'
                : 'Tidak ada tagihan yang cocok dengan filter'}
            </p>
            <p className="text-xs text-[#617368] mt-1.5 max-w-md mx-auto">
              {orders.length === 0
                ? 'Semua pesanan tercatat sudah tertangani atau lunas.'
                : 'Coba ubah kata kunci pencarian atau pilih filter "Semua Tanggal".'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div
              className="hidden md:block print:block overflow-x-auto print-table-wrapper ledger-ruled-bg"
              data-horizontal-scroll="true"
            >
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b-2 border-[#1B5E3A]/25 bg-[#F6F9F6] text-xs font-semibold text-[#2E4235]">
                    <th className="py-3 px-3 w-12 text-center">No.</th>
                    <th className="py-3 px-4 min-w-[140px] whitespace-nowrap">Tanggal</th>
                    <th className="py-3 px-4 min-w-[165px]">Nama &amp; Kontak</th>
                    <th className="py-3 px-3 w-16 text-right">Cup</th>
                    <th className="py-3 px-4 min-w-[125px] text-right whitespace-nowrap">
                      Nominal (Rp)
                    </th>
                    <th className="py-3 px-4 min-w-[120px] text-center whitespace-nowrap">Jam</th>
                    <th className="py-3 px-4 min-w-[175px]">Alamat</th>
                    <th className="no-print py-3 px-4 w-[210px] text-right whitespace-nowrap">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E9E3] text-sm">
                  {filteredOrders.map((order, index) => {
                    const aging = formatAgingLabel(order.orderDate, today);
                    const waUrl = buildWhatsAppReminderUrl(order);
                    const isUpdating = updatingId === order.id;
                    const amt = Number(order.amount) || 0;

                    return (
                      <tr
                        key={String(order.id)}
                        className="hover:bg-[#EDF5EF]/70 transition-colors align-top"
                      >
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-xs font-semibold text-[#556B5D]">
                          {index + 1}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenDatePage(order.orderDate)}
                            className="font-semibold text-[#14482C] hover:text-[#1B5E3A] hover:underline underline-offset-2 text-left cursor-pointer text-xs sm:text-sm"
                          >
                            {formatIndonesianDate(order.orderDate)}
                          </button>
                          <p
                            className={`text-[11px] tabular-nums mt-0.5 ${
                              aging.isOverdue
                                ? 'text-[#B45309] font-semibold'
                                : 'text-[#617368]'
                            }`}
                          >
                            {aging.label}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#17231C]">{order.customerName}</p>
                          <p className="font-mono tabular-nums text-xs text-[#425B4B] whitespace-nowrap mt-0.5">
                            {order.phone || '-'}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#14482C]">
                          {order.cupCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#B45309] whitespace-nowrap">
                          {formatRupiah(amt)}
                        </td>
                        <td className="py-3 px-4 text-center font-mono tabular-nums text-xs text-[#425B4B] whitespace-nowrap">
                          {formatOrderTimeDisplay(order.orderTime)}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#35483C] whitespace-pre-line leading-relaxed">
                          {order.address || '-'}
                        </td>
                        <td className="no-print py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {waUrl ? (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#15803D]/35 bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#15803D] text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                                title={`Kirim pengingat WhatsApp ke ${order.customerName}`}
                              >
                                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>WA</span>
                              </a>
                            ) : (
                              <span
                                className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#DCE5DE] bg-[#F3F7F4] text-[#809186] text-xs font-medium inline-flex items-center gap-1 cursor-not-allowed"
                                title="Nomor WhatsApp belum valid"
                              >
                                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>WA</span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleMarkPaid(order)}
                              disabled={isUpdating}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1B5E3A] hover:bg-[#14482C] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 transition-colors"
                              title={`Tandai pesanan ${order.customerName} sebagai Lunas`}
                            >
                              {isUpdating ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>Lunas</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#1B5E3A]/25 bg-[#F3F7F4] text-xs sm:text-sm font-bold text-[#14482C]">
                    <td colSpan={3} className="py-3 px-4">
                      TOTAL ({filteredOrders.length.toLocaleString('id-ID')} pesanan belum bayar)
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {summary.totalCups.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#B45309] whitespace-nowrap">
                      {formatRupiah(summary.totalAmount)}
                    </td>
                    <td colSpan={3} className="no-print" />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Card View (< md) */}
            <div className="md:hidden print:hidden divide-y divide-[#DCE5DE]">
              {filteredOrders.map((order, index) => {
                const aging = formatAgingLabel(order.orderDate, today);
                const waUrl = buildWhatsAppReminderUrl(order);
                const isUpdating = updatingId === order.id;
                const amt = Number(order.amount) || 0;

                return (
                  <div key={String(order.id)} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => onOpenDatePage(order.orderDate)}
                          className="text-xs font-semibold text-[#14482C] underline underline-offset-2 cursor-pointer"
                        >
                          #{index + 1} · {formatIndonesianDate(order.orderDate)}
                        </button>
                        {order.orderTime && order.orderTime !== '-' && (
                          <span className="ml-2 text-xs font-mono text-[#556B5D]">
                            {order.orderTime}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                          aging.isOverdue ? 'text-[#B45309]' : 'text-[#617368]'
                        }`}
                      >
                        {aging.label}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-base font-semibold text-[#17231C]">
                        {order.customerName}
                      </h3>
                      <span className="font-mono tabular-nums text-sm font-bold text-[#14482C] shrink-0">
                        {order.cupCount} cup
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-mono text-[#2E4235]">{order.phone || '-'}</p>
                      <p className="font-mono tabular-nums text-sm font-bold text-[#B45309] whitespace-nowrap">
                        {formatRupiah(amt)}
                      </p>
                    </div>

                    {order.address && (
                      <p className="text-xs text-[#425B4B] whitespace-pre-line leading-relaxed">
                        {order.address}
                      </p>
                    )}

                    <div className="flex items-center gap-2 pt-1.5">
                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-[#15803D]/35 bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#15803D] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          <span>WhatsApp</span>
                        </a>
                      ) : (
                        <span className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-[#DCE5DE] bg-[#F3F7F4] text-[#809186] text-xs font-medium inline-flex items-center justify-center gap-1.5">
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          <span>No. Tidak Valid</span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleMarkPaid(order)}
                        disabled={isUpdating}
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#1B5E3A] hover:bg-[#14482C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                      >
                        {isUpdating ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        )}
                        <span>Tandai Lunas</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
};
