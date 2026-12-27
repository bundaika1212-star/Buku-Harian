import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { OrderFormInput, OrderRecord, OrderStatus } from '../types/order';
import {
  formatIndonesianDate,
  formatIndonesianDay,
  getCurrentTimeJakarta,
  stripJamBracketFromNotes,
  tryExtractTime24,
} from '../utils/dateUtils';

interface OrderFormModalProps {
  isOpen: boolean;
  activeDate: string;
  editingOrder: OrderRecord | null;
  isSaving: boolean;
  errorMessage: string | null;
  onSave: (input: OrderFormInput) => Promise<void>;
  onClose: () => void;
}

export const OrderFormModal: React.FC<OrderFormModalProps> = ({
  isOpen,
  activeDate,
  editingOrder,
  isSaving,
  errorMessage,
  onSave,
  onClose,
}) => {
  const [cupCount, setCupCount] = useState<string>('1');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [orderTime, setOrderTime] = useState('09:00');
  const [initialPickerTime, setInitialPickerTime] = useState('09:00');
  const [status, setStatus] = useState<OrderStatus>('Belum Bayar');
  const [amount, setAmount] = useState<string>('');
  const [address, setAddress] = useState('');
  const [notesRest, setNotesRest] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingOrder) {
      const extracted = tryExtractTime24(editingOrder.orderTime) ?? getCurrentTimeJakarta();
      setCupCount(String(editingOrder.cupCount));
      setCustomerName(editingOrder.customerName);
      setPhone(editingOrder.phone);
      setOrderTime(extracted);
      setInitialPickerTime(extracted);
      setStatus(editingOrder.status);
      setAmount(
        editingOrder.amount && editingOrder.amount > 0
          ? String(Math.round(editingOrder.amount))
          : ''
      );
      setAddress(editingOrder.address);
      setNotesRest(stripJamBracketFromNotes(editingOrder.notes));
    } else {
      const now = getCurrentTimeJakarta();
      setCupCount('1');
      setCustomerName('');
      setPhone('');
      setOrderTime(now);
      setInitialPickerTime(now);
      setStatus('Belum Bayar');
      setAmount('');
      setAddress('');
      setNotesRest('');
    }
    setLocalError(null);
  }, [isOpen, editingOrder]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCups = Number(cupCount);
    if (!Number.isFinite(parsedCups) || parsedCups < 1 || !Number.isInteger(parsedCups)) {
      setLocalError('Jumlah order cup harus berupa angka bulat minimal 1.');
      return;
    }
    if (!customerName.trim()) {
      setLocalError('Nama pelanggan wajib diisi.');
      return;
    }
    if (!phone.trim()) {
      setLocalError('Nomor kontak wajib diisi.');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(orderTime)) {
      setLocalError('Jam harus menggunakan format 24 jam (HH:MM).');
      return;
    }

    // If editing an existing order with a range/label (e.g. "08:00 - 09:00" or "Sekarang")
    // and the user did not change the time picker, preserve the original orderTime text.
    const preserveOriginalTime =
      editingOrder &&
      editingOrder.orderTime &&
      editingOrder.orderTime !== '-' &&
      orderTime === initialPickerTime;

    const parsedAmount = amount.trim() ? Number(amount.trim()) : undefined;

    setLocalError(null);
    await onSave({
      orderDate: editingOrder ? editingOrder.orderDate : activeDate,
      cupCount: parsedCups,
      customerName: customerName.trim(),
      phone: phone.trim(),
      orderTime: preserveOriginalTime ? editingOrder.orderTime : orderTime,
      status,
      amount:
        parsedAmount !== undefined && Number.isFinite(parsedAmount) && parsedAmount >= 0
          ? Math.round(parsedAmount)
          : undefined,
      address: address.trim(),
      notes: notesRest.trim() || undefined,
    });
  };

  const targetDate = editingOrder ? editingOrder.orderDate : activeDate;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[2px] sm:p-4"
      onClick={() => !isSaving && onClose()}
    >
      <div
        className="w-full sm:max-w-lg bg-[#FCFBF7] border border-[#C9D6CC] rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-form-title"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden w-10 h-1.5 bg-[#CBD6CE] rounded-full mx-auto mt-3" />

        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E9E3]">
          <div>
            <h2
              id="order-form-title"
              className="font-display text-xl font-semibold text-[#14482C]"
            >
              {editingOrder ? 'Edit Order' : 'Tambah Order Baru'}
            </h2>
            <p className="text-xs text-[#556B5D] mt-0.5">
              Halaman {formatIndonesianDay(targetDate)}, {formatIndonesianDate(targetDate)}
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#556B5D] hover:bg-[#EDF2EE] cursor-pointer disabled:opacity-50"
            aria-label="Tutup formulir"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {(localError || errorMessage) && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]">
              {localError || errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="cupCount"
                className="block text-xs font-semibold text-[#2E4235] mb-1.5"
              >
                Jumlah Order (Cup)
              </label>
              <input
                id="cupCount"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                required
                value={cupCount}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^\d]/g, '');
                  setCupCount(val);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBD6CE] bg-white text-sm font-mono tabular-nums text-[#17231C] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/25 focus:border-[#1B5E3A]"
                placeholder="Contoh: 10"
              />
            </div>

            <div>
              <label
                htmlFor="orderTime"
                className="block text-xs font-semibold text-[#2E4235] mb-1.5"
              >
                Jam (Format 24 Jam)
              </label>
              <input
                id="orderTime"
                type="time"
                required
                value={orderTime}
                onChange={(e) => setOrderTime(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBD6CE] bg-white text-sm font-mono tabular-nums text-[#17231C] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/25 focus:border-[#1B5E3A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="customerName"
                className="block text-xs font-semibold text-[#2E4235] mb-1.5"
              >
                Nama Pelanggan
              </label>
              <input
                id="customerName"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBD6CE] bg-white text-sm text-[#17231C] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/25 focus:border-[#1B5E3A]"
                placeholder="Nama lengkap pelanggan"
              />
            </div>

            <div>
              <label
                htmlFor="phone"
                className="block text-xs font-semibold text-[#2E4235] mb-1.5"
              >
                Nomor Kontak
              </label>
              <input
                id="phone"
                type="text"
                inputMode="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBD6CE] bg-white text-sm font-mono text-[#17231C] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/25 focus:border-[#1B5E3A]"
                placeholder="08xxxxxxxxxx"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="orderStatus"
                className="block text-xs font-semibold text-[#2E4235] mb-1.5"
              >
                Status Bayar
              </label>
              <select
                id="orderStatus"
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBD6CE] bg-white text-sm font-medium text-[#17231C] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/25 focus:border-[#1B5E3A]"
              >
                <option value="Belum Bayar">Belum Bayar</option>
                <option value="DP">DP</option>
                <option value="Lunas">Lunas</option>
                <option value="Batal">Batal</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="orderAmount"
                className="block text-xs font-semibold text-[#2E4235] mb-1.5"
              >
                Nominal Order (Rp)
              </label>
              <input
                id="orderAmount"
                type="number"
                min={0}
                step={1000}
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CBD6CE] bg-white text-sm font-mono tabular-nums text-[#17231C] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/25 focus:border-[#1B5E3A]"
                placeholder="Contoh: 150000"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="address"
              className="block text-xs font-semibold text-[#2E4235] mb-1.5"
            >
              Alamat Pengiriman
            </label>
            <textarea
              id="address"
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD6CE] bg-white text-sm text-[#17231C] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/25 focus:border-[#1B5E3A] resize-y"
              placeholder="Alamat lengkap (boleh lebih dari satu baris)"
            />
          </div>

          <div>
            <label
              htmlFor="orderNotes"
              className="block text-xs font-semibold text-[#2E4235] mb-1.5"
            >
              Catatan / Packaging (Opsional)
            </label>
            <input
              id="orderNotes"
              type="text"
              value={notesRest}
              onChange={(e) => setNotesRest(e.target.value)}
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#CBD6CE] bg-white text-sm text-[#17231C] focus:outline-none focus:ring-2 focus:ring-[#1B5E3A]/25 focus:border-[#1B5E3A]"
              placeholder="Contoh: [Packaging: 48cup]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E9E3]">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#CBD6CE] text-sm font-semibold text-[#2E4235] hover:bg-[#EDF2EE] transition-colors cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#1B5E3A] hover:bg-[#14482C] text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isSaving ? 'Menyimpan...' : 'Simpan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
