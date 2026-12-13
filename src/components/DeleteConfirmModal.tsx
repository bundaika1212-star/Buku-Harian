import React from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { OrderRecord } from '../types/order';

interface DeleteConfirmModalProps {
  order: OrderRecord | null;
  isDeleting: boolean;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  order,
  isDeleting,
  onConfirm,
  onCancel,
}) => {
  if (!order) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
      onClick={() => !isDeleting && onCancel()}
    >
      <div
        className="w-full max-w-md bg-[#FCFBF7] border border-[#C9D6CC] rounded-2xl shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-confirm-title"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center shrink-0 text-[#B91C1C]">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3
              id="delete-confirm-title"
              className="font-display text-lg font-semibold text-[#17231C]"
            >
              Hapus Pesanan Ini?
            </h3>
            <p className="text-sm text-[#425B4B] mt-1 leading-relaxed">
              Pesanan atas nama <strong className="text-[#17231C]">{order.customerName}</strong>{' '}
              (<span className="font-mono tabular-nums">{order.cupCount} cup</span> ·{' '}
              <span className="font-mono">{order.phone}</span>) akan dihapus permanen.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-[#E2E9E3]">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD6CE] text-sm font-semibold text-[#2E4235] hover:bg-[#EDF2EE] cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isDeleting ? 'Menghapus...' : 'Ya, Hapus'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
