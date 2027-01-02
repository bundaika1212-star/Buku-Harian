import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Session, SupabaseClient } from '@supabase/supabase-js';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Loader2,
  LogOut,
  Pencil,
  Printer,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  OrderFormInput,
  OrderRecord,
  OrderStatus,
  SupabaseConnectionConfig,
} from './types/order';
import {
  formatIndonesianDate,
  formatIndonesianDay,
  getPageNumberForDate,
  getTodayJakarta,
  shiftDateString,
} from './utils/dateUtils';
import {
  clearConnectionConfig,
  createSupabaseClientInstance,
  deleteOrderFromSupabase,
  fetchOrdersByDate,
  FetchProgressInfo,
  getDefaultConfig,
  insertOrderToSupabase,
  loadSavedLogo,
  saveConnectionConfig,
  saveCustomLogo,
  signOutSupabase,
  updateOrderInSupabase,
  updateOrderStatusInSupabase,
} from './services/supabaseService';
import { exportDailyOrdersToCsv } from './utils/exportUtils';
import { formatRupiah } from './utils/currencyUtils';
import { BrandLogo } from './components/BrandLogo';
import { StatusLabel } from './components/StatusBadge';
import { CalendarPopover } from './components/CalendarPopover';
import { OrderFormModal } from './components/OrderFormModal';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { RecapView } from './components/RecapView';
import { UnpaidOrdersView } from './components/UnpaidOrdersView';
import { SupabaseConfigView } from './components/SupabaseConfigModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { LoginPage } from './components/LoginPage';

type AppTab = 'ledger' | 'recap' | 'unpaid' | 'settings';

export default function App() {
  const today = getTodayJakarta();
  const [activeTab, setActiveTab] = useState<AppTab>('ledger');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [pageDirection, setPageDirection] = useState<number>(1);

  // Brand logo
  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(() => loadSavedLogo());

  // Supabase connection & auth state
  const [config, setConfig] = useState<SupabaseConnectionConfig>(() => getDefaultConfig());
  const [session, setSession] = useState<Session | null>(null);
  const [supabaseClient, setSupabaseClient] = useState<SupabaseClient | null>(() => {
    const initial = getDefaultConfig();
    if (initial.url && initial.anonKey) {
      try {
        return createSupabaseClientInstance(initial.url, initial.anonKey);
      } catch {
        return null;
      }
    }
    return null;
  });
  const [authChecked, setAuthChecked] = useState<boolean>(() => {
    const initial = getDefaultConfig();
    return !(initial.url && initial.anonKey);
  });
  const [localModeActive, setLocalModeActive] = useState<boolean>(false);

  // Orders state: when Supabase is connected, sourced 100% from Supabase;
  // when not connected yet, kept in session memory (no permanent dummy data or localStorage shadow).
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [sessionFallbackOrders, setSessionFallbackOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [loadProgress, setLoadProgress] = useState<FetchProgressInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [realtimeTick, setRealtimeTick] = useState(0);
  const dailyRequestIdRef = useRef(0);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | OrderStatus>('Semua');

  // Modals
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deletingOrder, setDeletingOrder] = useState<OrderRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Touch swipe tracking
  const touchStartRef = useRef<{ x: number; y: number; insideHorizontalScroll: boolean } | null>(
    null
  );

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }, []);

  // Keep Supabase auth session synced
  useEffect(() => {
    if (!supabaseClient) {
      setSession(null);
      setAuthChecked(true);
      return;
    }
    let mounted = true;
    supabaseClient.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session);
        setAuthChecked(true);
      }
    });
    const {
      data: { subscription },
    } = supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) {
        setSession(nextSession);
        setAuthChecked(true);
      }
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabaseClient]);

  // Fetch orders for active date
  const refreshDailyOrders = useCallback(async () => {
    const requestId = ++dailyRequestIdRef.current;
    setLoadError(null);
    if (!supabaseClient) {
      setLoadProgress(null);
      setLoadingOrders(false);
      const filtered = sessionFallbackOrders
        .filter((o) => o.orderDate === selectedDate)
        .sort((a, b) => a.orderTime.localeCompare(b.orderTime));
      setOrders(filtered);
      return;
    }

    setLoadingOrders(true);
    setLoadProgress(null);
    try {
      const data = await fetchOrdersByDate(supabaseClient, config, selectedDate, {
        onProgress: (info) => {
          if (dailyRequestIdRef.current === requestId) {
            setLoadProgress(info);
          }
        },
        isCancelled: () => dailyRequestIdRef.current !== requestId,
      });
      if (dailyRequestIdRef.current === requestId) {
        setOrders(data);
      }
    } catch (err) {
      if (dailyRequestIdRef.current === requestId) {
        const msg = err instanceof Error ? err.message : 'Gagal mengambil data dari Supabase.';
        setLoadError(msg);
        setOrders([]);
      }
    } finally {
      if (dailyRequestIdRef.current === requestId) {
        setLoadingOrders(false);
        setLoadProgress(null);
      }
    }
  }, [supabaseClient, config, selectedDate, sessionFallbackOrders]);

  useEffect(() => {
    if (activeTab === 'ledger') {
      void refreshDailyOrders();
    }
    return () => {
      dailyRequestIdRef.current += 1;
    };
  }, [activeTab, refreshDailyOrders]);

  // Supabase Realtime subscription so WebApp Admin edits reflect immediately
  useEffect(() => {
    if (!supabaseClient || !config.tableName) return;
    const channel = supabaseClient
      .channel(`fc-orders-${config.tableName}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: config.tableName },
        () => {
          void refreshDailyOrders();
          setRealtimeTick((prev) => prev + 1);
        }
      )
      .subscribe();

    return () => {
      void supabaseClient.removeChannel(channel);
    };
  }, [supabaseClient, config.tableName, refreshDailyOrders]);

  // Date navigation
  const navigateToDate = useCallback(
    (nextDate: string) => {
      if (nextDate === selectedDate) return;
      setPageDirection(nextDate > selectedDate ? 1 : -1);
      setSelectedDate(nextDate);
    },
    [selectedDate]
  );

  const goPrevDay = useCallback(() => {
    navigateToDate(shiftDateString(selectedDate, -1));
  }, [navigateToDate, selectedDate]);

  const goNextDay = useCallback(() => {
    navigateToDate(shiftDateString(selectedDate, 1));
  }, [navigateToDate, selectedDate]);

  // Keyboard arrow navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeTab !== 'ledger' || formOpen || calendarOpen || deletingOrder) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        goPrevDay();
      } else if (e.key === 'ArrowRight') {
        goNextDay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, formOpen, calendarOpen, deletingOrder, goPrevDay, goNextDay]);

  // Touch swipe gestures for mobile & touch laptops
  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    const target = e.target as HTMLElement | null;
    const insideHorizontalScroll = Boolean(target?.closest('[data-horizontal-scroll="true"]'));
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      insideHorizontalScroll,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.insideHorizontalScroll) return;

    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    // Require clear horizontal swipe (> 65px and > 1.5x vertical movement)
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) {
        goNextDay(); // Swipe left -> next date page
      } else {
        goPrevDay(); // Swipe right -> previous date page
      }
    }
  };

  // Daily summary metrics (computed across ALL orders for the day, before search filter)
  const dailySummary = useMemo(() => {
    return orders.reduce(
      (acc, o) => {
        const amt = Number(o.amount) || 0;
        acc.totalOrders += 1;
        acc.totalCups += Number(o.cupCount) || 0;
        if (o.status === 'Belum Bayar' || o.status === 'DP') {
          acc.belumBayar += 1;
          acc.belumBayarAmount += amt;
        }
        if (o.status === 'Lunas') {
          acc.lunas += 1;
          acc.lunasAmount += amt;
        }
        return acc;
      },
      {
        totalOrders: 0,
        totalCups: 0,
        belumBayar: 0,
        belumBayarAmount: 0,
        lunas: 0,
        lunasAmount: 0,
      }
    );
  }, [orders]);

  // Filtered orders for display
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'Semua' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.customerName.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        o.address.toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, statusFilter]);

  // CRUD handlers
  const handleSaveOrder = async (input: OrderFormInput) => {
    setFormError(null);
    setSavingOrder(true);
    try {
      if (supabaseClient) {
        if (editingOrder) {
          await updateOrderInSupabase(supabaseClient, config, editingOrder.id, input);
          showToast('success', 'Order berhasil diperbarui di Supabase Admin.');
        } else {
          await insertOrderToSupabase(supabaseClient, config, input);
          showToast('success', 'Order baru berhasil disimpan ke Supabase Admin.');
        }
        await refreshDailyOrders();
      } else {
        if (editingOrder) {
          setSessionFallbackOrders((prev) =>
            prev.map((item) =>
              item.id === editingOrder.id
                ? { ...item, ...input }
                : item
            )
          );
          showToast('success', 'Order diperbarui (Mode Lokal Sementara).');
        } else {
          const newRecord: OrderRecord = {
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            ...input,
          };
          setSessionFallbackOrders((prev) => [...prev, newRecord]);
          showToast('success', 'Order ditambahkan (Mode Lokal Sementara).');
        }
      }
      setFormOpen(false);
      setEditingOrder(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan perubahan.';
      setFormError(msg);
      showToast('error', msg);
    } finally {
      setSavingOrder(false);
    }
  };

  const handleQuickStatusChange = async (order: OrderRecord, nextStatus: OrderStatus) => {
    if (order.status === nextStatus) return;

    try {
      const displayLabel = config.statusValues[nextStatus] || nextStatus;
      if (supabaseClient) {
        await updateOrderStatusInSupabase(supabaseClient, config, order.id, nextStatus);
        await refreshDailyOrders();
        showToast('success', `Status bayar "${order.customerName}" diubah menjadi ${displayLabel}.`);
      } else {
        setSessionFallbackOrders((prev) =>
          prev.map((item) =>
            item.id === order.id ? { ...item, status: nextStatus, rawStatus: nextStatus } : item
          )
        );
        showToast('success', `Status bayar diubah menjadi ${nextStatus} (Mode Lokal).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengubah status bayar di Supabase.';
      showToast('error', msg);
    }
  };

  const handleMarkLocalOrderPaid = useCallback((orderId: string | number) => {
    setSessionFallbackOrders((prev) =>
      prev.map((item) =>
        item.id === orderId ? { ...item, status: 'Lunas', rawStatus: 'Lunas' } : item
      )
    );
  }, []);

  const handleConfirmDelete = async () => {
    if (!deletingOrder) return;
    setIsDeleting(true);
    try {
      if (supabaseClient) {
        await deleteOrderFromSupabase(supabaseClient, config, deletingOrder.id);
        await refreshDailyOrders();
        showToast('success', `Order "${deletingOrder.customerName}" dihapus dari Supabase.`);
      } else {
        setSessionFallbackOrders((prev) =>
          prev.filter((item) => item.id !== deletingOrder.id)
        );
        showToast('success', `Order "${deletingOrder.customerName}" dihapus (Mode Lokal).`);
      }
      setDeletingOrder(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus order dari Supabase.';
      showToast('error', msg);
    } finally {
      setIsDeleting(false);
    }
  };

  // Config handlers
  const handleSaveSupabaseConfig = (nextConfig: SupabaseConnectionConfig) => {
    try {
      const client = createSupabaseClientInstance(nextConfig.url, nextConfig.anonKey);
      saveConnectionConfig(nextConfig);
      setConfig(nextConfig);
      setSupabaseClient(client);
      showToast('success', 'Terhubung ke database Supabase Admin.');
      setActiveTab('ledger');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Konfigurasi Supabase tidak valid.');
    }
  };

  const handleDisconnectSupabase = () => {
    clearConnectionConfig();
    setSupabaseClient(null);
    setSession(null);
    setConfig((prev) => ({ ...prev, url: '', anonKey: '' }));
    showToast('success', 'Koneksi Supabase diputuskan.');
  };

  const handleUploadLogo = (dataUrl: string) => {
    setCustomLogoUrl(dataUrl);
    saveCustomLogo(dataUrl);
    showToast('success', 'Logo Fresh Coconut diperbarui.');
  };

  const handleResetLogo = () => {
    setCustomLogoUrl(null);
    saveCustomLogo(null);
  };

  const handleLoginSuccess = (
    nextConfig: SupabaseConnectionConfig,
    nextSession: Session | null
  ) => {
    try {
      const client = createSupabaseClientInstance(nextConfig.url, nextConfig.anonKey);
      saveConnectionConfig(nextConfig);
      setConfig(nextConfig);
      setSupabaseClient(client);
      setSession(nextSession);
      setAuthChecked(true);
      setActiveTab('ledger');
      showToast('success', 'Berhasil masuk ke Buku Order Harian Fresh Coconut.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menghubungkan sesi.');
    }
  };

  const handleLogout = async () => {
    try {
      if (supabaseClient) {
        await signOutSupabase(supabaseClient);
      }
      setSession(null);
      setLocalModeActive(false);
      setOrders([]);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal keluar dari akun.');
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#E6ECE7] text-[#14482C]">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Memeriksa sesi login...</span>
        </div>
      </div>
    );
  }

  const requiresLogin = supabaseClient ? !session : !localModeActive;
  if (requiresLogin) {
    return (
      <>
        <LoginPage
          config={config}
          customLogoUrl={customLogoUrl}
          onLoginSuccess={handleLoginSuccess}
          onEnterLocalMode={() => setLocalModeActive(true)}
        />
        <OfflineIndicator />
      </>
    );
  }

  const pageNumber = getPageNumberForDate(selectedDate);
  const fullIndonesianDate = formatIndonesianDate(selectedDate).toUpperCase();
  const indonesianDay = formatIndonesianDay(selectedDate);

  return (
    <div className="min-h-screen flex flex-col bg-[#E6ECE7] text-[#17231C]">
      {/* Top Bar Contract: 3 zones, clean single-row */}
      <header className="no-print sticky top-0 z-30 bg-[#FCFBF7]/95 backdrop-blur-md border-b border-[#C9D6CC]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-[#14482C] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Fresh Coconut
          </button>

          <nav className="flex items-center gap-2.5 sm:gap-6 text-xs sm:text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
                activeTab === 'ledger'
                  ? 'text-[#14482C] font-semibold border-[#1B5E3A]'
                  : 'text-[#556B5D] border-transparent hover:text-[#17231C]'
              }`}
            >
              <span className="hidden sm:inline">Buku Harian</span>
              <span className="sm:hidden">Buku</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('recap')}
              className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
                activeTab === 'recap'
                  ? 'text-[#14482C] font-semibold border-[#1B5E3A]'
                  : 'text-[#556B5D] border-transparent hover:text-[#17231C]'
              }`}
            >
              <span className="hidden sm:inline">Rekap Order</span>
              <span className="sm:hidden">Rekap</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('unpaid')}
              className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
                activeTab === 'unpaid'
                  ? 'text-[#B45309] font-semibold border-[#B45309]'
                  : 'text-[#556B5D] border-transparent hover:text-[#17231C]'
              }`}
            >
              <span className="hidden sm:inline">Belum Bayar</span>
              <span className="sm:hidden">Tagihan</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
                activeTab === 'settings'
                  ? 'text-[#14482C] font-semibold border-[#1B5E3A]'
                  : 'text-[#556B5D] border-transparent hover:text-[#17231C]'
              }`}
            >
              <span className="hidden sm:inline">Koneksi Admin</span>
              <span className="sm:hidden">Admin</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="py-1 px-1 sm:px-0 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 border-transparent text-[#B91C1C] hover:text-[#991B1B] inline-flex items-center gap-1"
              title="Keluar dari akun"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 py-4 sm:py-7 px-3 sm:px-6 pb-8 sm:pb-10">
        {activeTab === 'settings' && (
          <SupabaseConfigView
            currentConfig={config}
            isConnected={Boolean(supabaseClient)}
            session={session}
            onSaveConfig={handleSaveSupabaseConfig}
            onDisconnect={handleDisconnectSupabase}
            onSessionChange={setSession}
          />
        )}

        {activeTab === 'recap' && (
          <RecapView
            supabaseClient={supabaseClient}
            config={config}
            localOrders={sessionFallbackOrders}
            onOpenDatePage={(dateStr) => {
              navigateToDate(dateStr);
              setActiveTab('ledger');
            }}
          />
        )}

        {activeTab === 'unpaid' && (
          <UnpaidOrdersView
            supabaseClient={supabaseClient}
            config={config}
            localOrders={sessionFallbackOrders}
            refreshTick={realtimeTick}
            onOpenDatePage={(dateStr) => {
              navigateToDate(dateStr);
              setActiveTab('ledger');
            }}
            onMarkLocalOrderPaid={handleMarkLocalOrderPaid}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'ledger' && (
          <div className="max-w-6xl mx-auto">
            {/* Subtle connection banner if Supabase isn't linked yet */}
            {!supabaseClient && (
              <div className="no-print mb-4 px-4 py-3 rounded-xl bg-[#FCFBF7] border border-[#C9D6CC] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-[#425B4B]">
                  <Database className="w-4 h-4 text-[#B45309] shrink-0" />
                  <span>
                    Mode lokal sementara aktif. Hubungkan proyek{' '}
                    <strong className="text-[#17231C]">Supabase WebApp Admin</strong> agar seluruh pesanan tersinkron otomatis lintas perangkat.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="font-semibold text-[#1B5E3A] hover:text-[#14482C] underline underline-offset-2 whitespace-nowrap cursor-pointer"
                >
                  Hubungkan Supabase &rarr;
                </button>
              </div>
            )}

            {/* Physical Book Page Container with Swipe & Book Turn Transition */}
            <div
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className="relative overflow-hidden rounded-2xl"
              style={{ perspective: 1400 }}
            >
              <AnimatePresence mode="wait" custom={pageDirection}>
                <motion.article
                  key={selectedDate}
                  custom={pageDirection}
                  initial={{
                    opacity: 0,
                    x: pageDirection > 0 ? 36 : -36,
                    rotateY: pageDirection > 0 ? 4 : -4,
                  }}
                  animate={{
                    opacity: 1,
                    x: 0,
                    rotateY: 0,
                  }}
                  exit={{
                    opacity: 0,
                    x: pageDirection > 0 ? -36 : 36,
                    rotateY: pageDirection > 0 ? -4 : 4,
                  }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="bg-[#FCFBF7] border border-[#C9D6CC] rounded-2xl ledger-book-shadow overflow-hidden"
                >
                  {/* Ledger Page Header */}
                  <div className="p-5 sm:p-8 border-b-2 border-[#1B5E3A]/20 flex flex-col md:flex-row md:items-start justify-between gap-5">
                    <BrandLogo
                      customLogoUrl={customLogoUrl}
                      onUploadLogo={handleUploadLogo}
                      onResetLogo={handleResetLogo}
                    />

                    <div className="md:text-right flex flex-row md:flex-col items-baseline md:items-end justify-between gap-2 border-t md:border-t-0 pt-3 md:pt-0 border-[#E2E9E3]">
                      <div>
                        <p className="font-display text-xl sm:text-2xl font-bold text-[#14482C] tracking-tight">
                          {fullIndonesianDate}
                        </p>
                        <div className="flex items-center md:justify-end gap-2 text-xs sm:text-sm text-[#425B4B] mt-0.5">
                          <span className="font-semibold text-[#1B5E3A]">{indonesianDay}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Halaman {pageNumber}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Book Page Navigation Bar */}
                  <div className="no-print px-4 sm:px-8 py-3 bg-[#F3F7F4] border-b border-[#DCE5DE] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onClick={goPrevDay}
                        className="min-h-[42px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white hover:bg-[#EDF2EE] text-xs font-semibold text-[#17231C] inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Sebelumnya</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCalendarOpen(true)}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#1B5E3A]/35 bg-white hover:bg-[#E8F3EC] text-xs font-semibold text-[#14482C] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Calendar className="w-4 h-4 text-[#1B5E3A]" />
                        <span>Kalender</span>
                      </button>

                      {selectedDate !== today && (
                        <button
                          type="button"
                          onClick={() => navigateToDate(today)}
                          className="min-h-[42px] px-3 py-2 rounded-xl bg-[#E8F3EC] hover:bg-[#D8EBDF] text-xs font-semibold text-[#14482C] cursor-pointer transition-colors"
                        >
                          Hari Ini
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={goNextDay}
                        className="min-h-[42px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white hover:bg-[#EDF2EE] text-xs font-semibold text-[#17231C] inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>Berikutnya</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <p className="hidden lg:block text-xs text-[#617368]">
                        Geser kiri / kanan untuk membalik halaman
                      </p>
                      <PWAInstallButton />
                    </div>
                  </div>

                  {/* Daily Summary KPI Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#DCE5DE] border-b border-[#DCE5DE] bg-[#FCFBF7]">
                    <div className="px-5 py-3.5 sm:px-8 sm:py-4">
                      <p className="text-xs font-medium text-[#556B5D]">Total Pesanan</p>
                      <p className="font-mono text-xl sm:text-2xl font-semibold text-[#17231C] tabular-nums mt-0.5">
                        {dailySummary.totalOrders}{' '}
                        <span className="text-xs font-sans font-normal text-[#617368]">
                          pesanan
                        </span>
                      </p>
                    </div>
                    <div className="px-5 py-3.5 sm:px-8 sm:py-4">
                      <p className="text-xs font-medium text-[#556B5D]">Total Seluruh Cup</p>
                      <p className="font-mono text-xl sm:text-2xl font-semibold text-[#14482C] tabular-nums mt-0.5">
                        {dailySummary.totalCups}{' '}
                        <span className="text-xs font-sans font-normal text-[#617368]">cup</span>
                      </p>
                    </div>
                    <div className="px-5 py-3.5 sm:px-8 sm:py-4">
                      <p className="text-xs font-medium text-[#556B5D]">Belum Lunas / DP</p>
                      <p className="font-mono text-lg sm:text-xl font-semibold text-[#B45309] tabular-nums mt-0.5 whitespace-nowrap">
                        {formatRupiah(dailySummary.belumBayarAmount)}
                      </p>
                      <p className="text-[11px] text-[#617368] mt-0.5 tabular-nums">
                        {dailySummary.belumBayar} pesanan
                      </p>
                    </div>
                    <div className="px-5 py-3.5 sm:px-8 sm:py-4">
                      <p className="text-xs font-medium text-[#556B5D]">Sudah Lunas</p>
                      <p className="font-mono text-lg sm:text-xl font-semibold text-[#15803D] tabular-nums mt-0.5 whitespace-nowrap">
                        {formatRupiah(dailySummary.lunasAmount)}
                      </p>
                      <p className="text-[11px] text-[#617368] mt-0.5 tabular-nums">
                        {dailySummary.lunas} pesanan
                      </p>
                    </div>
                  </div>

                  {/* Search, Status Filter, and Export Bar */}
                  <div className="no-print px-4 sm:px-8 py-4 border-b border-[#E2E9E3] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
                      <div className="relative flex-1 max-w-sm">
                        <Search className="w-4 h-4 text-[#617368] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nama pelanggan atau no. kontak..."
                          className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-[#CBD6CE] bg-white text-xs sm:text-sm text-[#17231C] placeholder:text-[#809186] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/20 focus:border-[#1B5E3A]"
                        />
                      </div>

                      <div
                        className="flex items-center gap-1 p-1 bg-[#EFF4F0] rounded-xl overflow-x-auto"
                        role="tablist"
                        aria-label="Filter status bayar pesanan"
                      >
                        {(['Semua', 'Belum Bayar', 'DP', 'Lunas', 'Batal'] as const).map(
                          (st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setStatusFilter(st)}
                              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                                statusFilter === st
                                  ? 'bg-white text-[#14482C] shadow-xs'
                                  : 'text-[#556B5D] hover:text-[#17231C]'
                              }`}
                            >
                              {st}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void refreshDailyOrders()}
                        disabled={loadingOrders}
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white hover:bg-[#EDF2EE] text-xs font-semibold text-[#17231C] inline-flex items-center gap-1.5 cursor-pointer"
                        title="Sinkronkan ulang dari Supabase"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${loadingOrders ? 'animate-spin' : ''}`}
                        />
                        <span>Refresh</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => exportDailyOrdersToCsv(selectedDate, filteredOrders)}
                        disabled={filteredOrders.length === 0}
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-[#CBD6CE] bg-white hover:bg-[#EDF2EE] text-xs font-semibold text-[#17231C] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Ekspor CSV</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#2E4235] hover:bg-[#17231C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Cetak PDF (A4)</span>
                      </button>
                    </div>
                  </div>

                  {/* Error Notice */}
                  {loadError && (
                    <div className="m-5 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] flex flex-wrap items-center justify-between gap-3">
                      <span>{loadError}</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('settings')}
                        className="font-semibold underline cursor-pointer"
                      >
                        Periksa Koneksi &amp; Pemetaan Kolom
                      </button>
                    </div>
                  )}

                  {/* Content Area: Loading / Empty / Table + Mobile Cards */}
                  <div className="min-h-[320px]">
                    {loadingOrders ? (
                      <div className="py-20 flex flex-col items-center justify-center gap-3 text-sm text-[#556B5D]">
                        <Loader2 className="w-6 h-6 animate-spin text-[#1B5E3A]" />
                        <span className="tabular-nums">
                          {loadProgress &&
                          (loadProgress.total === null
                            ? loadProgress.loaded > 0
                            : loadProgress.total > 1000 ||
                              loadProgress.loaded < loadProgress.total)
                            ? `Memuat ${loadProgress.loaded.toLocaleString('id-ID')}${
                                loadProgress.total !== null
                                  ? ` / ${loadProgress.total.toLocaleString('id-ID')}`
                                  : ''
                              } pesanan (${formatIndonesianDate(selectedDate)})...`
                            : `Memuat halaman order ${formatIndonesianDate(selectedDate)}...`}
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
                                      (loadProgress.loaded /
                                        Math.max(1, loadProgress.total)) *
                                        100
                                    )
                                  )}%`,
                                }}
                              />
                            </div>
                          )}
                      </div>
                    ) : filteredOrders.length === 0 ? (
                      <div className="py-16 px-6 text-center">
                        <p className="font-display text-lg font-semibold text-[#2E4235]">
                          {orders.length === 0
                            ? `Belum ada pesanan pada ${formatIndonesianDate(selectedDate)}`
                            : 'Tidak ada pesanan yang cocok dengan pencarian/filter'}
                        </p>
                        <p className="text-xs text-[#617368] mt-1.5 max-w-md mx-auto">
                          {orders.length === 0
                            ? 'Belum ada data pesanan dari sistem Admin pada tanggal ini. Geser halaman ke tanggal lain untuk melihat order lainnya.'
                            : 'Coba ubah kata kunci pencarian atau pilih filter status "Semua".'}
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Desktop & Tablet Ledger Table (also used for A4 Landscape Print) */}
                        <div
                          className="hidden md:block print:block overflow-x-auto print-table-wrapper ledger-ruled-bg"
                          data-horizontal-scroll="true"
                        >
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b-2 border-[#1B5E3A]/25 bg-[#F6F9F6] text-xs font-semibold text-[#2E4235]">
                                <th className="py-3 px-3 w-12 text-center">No.</th>
                                <th className="py-3 px-3 w-16 text-right">Cup</th>
                                <th className="py-3 px-4 min-w-[140px]">Nama</th>
                                <th className="py-3 px-4 min-w-[135px] whitespace-nowrap">Nomor Kontak</th>
                                <th className="py-3 px-4 min-w-[125px] text-center whitespace-nowrap">Jam</th>
                                <th className="py-3 px-4 w-36 whitespace-nowrap">Status Bayar</th>
                                <th className="py-3 px-4 min-w-[200px]">Alamat</th>
                                <th className="no-print py-3 px-4 w-24 text-right whitespace-nowrap">Aksi</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E9E3] text-sm">
                              {filteredOrders.map((order, index) => (
                                <tr
                                  key={String(order.id)}
                                  className="hover:bg-[#EDF5EF]/70 transition-colors align-top"
                                >
                                  <td className="py-3 px-3 text-center font-mono tabular-nums text-xs font-semibold text-[#556B5D]">
                                    {index + 1}
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#14482C]">
                                    {order.cupCount}
                                  </td>
                                  <td className="py-3 px-4 font-semibold text-[#17231C]">
                                    {order.customerName}
                                  </td>
                                  <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#2E4235] whitespace-nowrap">
                                    {order.phone}
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono tabular-nums text-xs text-[#425B4B] whitespace-nowrap">
                                    {order.orderTime}
                                  </td>
                                  <td className="py-3 px-4">
                                    <span className="no-print">
                                      <StatusLabel
                                        status={order.status}
                                        rawStatus={order.rawStatus}
                                        statusValues={config.statusValues}
                                        onChange={(next) =>
                                          void handleQuickStatusChange(order, next)
                                        }
                                      />
                                    </span>
                                    <span className="hidden print:inline">
                                      <StatusLabel
                                        status={order.status}
                                        rawStatus={order.rawStatus}
                                        statusValues={config.statusValues}
                                      />
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-xs sm:text-sm text-[#35483C] whitespace-pre-line leading-relaxed">
                                    {order.address || '-'}
                                  </td>
                                  <td className="no-print py-2 px-4 text-right">
                                    <div className="inline-flex items-center justify-end gap-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingOrder(order);
                                          setFormError(null);
                                          setFormOpen(true);
                                        }}
                                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-[#1B5E3A] hover:bg-[#E2EFE6] cursor-pointer"
                                        title="Edit order"
                                        aria-label={`Edit order ${order.customerName}`}
                                      >
                                        <Pencil className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeletingOrder(order)}
                                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                                        title="Hapus order"
                                        aria-label={`Hapus order ${order.customerName}`}
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile Card View (< md) */}
                        <div className="md:hidden print:hidden divide-y divide-[#DCE5DE]">
                          {filteredOrders.map((order, index) => (
                            <div key={String(order.id)} className="p-4 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs text-[#556B5D] font-mono tabular-nums">
                                  <span className="font-semibold text-[#14482C]">
                                    #{index + 1}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {order.orderTime && order.orderTime !== '-'
                                      ? /^\d{2}:\d{2}(?:\s*-\s*\d{2}:\d{2})?$/.test(
                                          order.orderTime
                                        )
                                        ? `${order.orderTime} WIB`
                                        : order.orderTime
                                      : 'Jam -'}
                                  </span>
                                </div>
                                <StatusLabel
                                  status={order.status}
                                  rawStatus={order.rawStatus}
                                  statusValues={config.statusValues}
                                  onChange={(next) => void handleQuickStatusChange(order, next)}
                                />
                              </div>

                              <div className="flex items-baseline justify-between gap-3">
                                <h3 className="text-base font-semibold text-[#17231C]">
                                  {order.customerName}
                                </h3>
                                <span className="font-mono tabular-nums text-base font-bold text-[#14482C] shrink-0">
                                  {order.cupCount} cup
                                </span>
                              </div>

                              <p className="text-xs font-mono text-[#2E4235]">{order.phone}</p>

                              {order.address && (
                                <p className="text-xs text-[#425B4B] whitespace-pre-line leading-relaxed">
                                  {order.address}
                                </p>
                              )}

                              <div className="flex items-center justify-end gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingOrder(order);
                                    setFormError(null);
                                    setFormOpen(true);
                                  }}
                                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#CBD6CE] text-xs font-semibold text-[#1B5E3A] inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingOrder(order)}
                                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#FECACA] text-xs font-semibold text-[#B91C1C] inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Ledger Footer */}
                  <div className="px-5 sm:px-8 py-4 bg-[#F3F7F4] border-t border-[#DCE5DE] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#425B4B]">
                    <div className="flex flex-wrap items-center gap-4 font-semibold text-[#14482C]">
                      <span>
                        Total order:{' '}
                        <span className="font-mono tabular-nums">{dailySummary.totalOrders}</span>{' '}
                        pesanan
                      </span>
                      <span aria-hidden="true" className="text-[#9AA89F]">
                        ·
                      </span>
                      <span>
                        Total cup:{' '}
                        <span className="font-mono tabular-nums">{dailySummary.totalCups}</span>{' '}
                        cup
                      </span>
                    </div>
                    <p className="no-print text-[#617368]">
                      Geser kiri / kanan untuk pindah halaman tanggal
                    </p>
                  </div>
                </motion.article>
              </AnimatePresence>
            </div>
          </div>
        )}
      </main>

      {/* Calendar Picker Modal */}
      {calendarOpen && (
        <CalendarPopover
          selectedDate={selectedDate}
          onSelectDate={navigateToDate}
          onClose={() => setCalendarOpen(false)}
        />
      )}

      {/* Add / Edit Order Modal */}
      <OrderFormModal
        isOpen={formOpen}
        activeDate={selectedDate}
        editingOrder={editingOrder}
        isSaving={savingOrder}
        errorMessage={formError}
        onSave={handleSaveOrder}
        onClose={() => {
          setFormOpen(false);
          setEditingOrder(null);
          setFormError(null);
        }}
      />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        order={deletingOrder}
        isDeleting={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingOrder(null)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold ${
            toast.type === 'success'
              ? 'bg-[#14482C] border-[#1B5E3A] text-white'
              : 'bg-[#991B1B] border-[#B91C1C] text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
