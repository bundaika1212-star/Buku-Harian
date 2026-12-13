import React from 'react';
import { CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import { OrderStatus } from '../types/order';

interface StatusBadgeProps {
  status: OrderStatus;
  onChange?: (next: OrderStatus) => void;
  disabled?: boolean;
}

const STATUS_META: Record<
  OrderStatus,
  {
    textClass: string;
    borderClass: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  Baru: {
    textClass: 'text-[#0369A1]',
    borderClass: 'border-[#BAE6FD]',
    icon: Clock,
  },
  Diproses: {
    textClass: 'text-[#B45309]',
    borderClass: 'border-[#FDE68A]',
    icon: RefreshCw,
  },
  Selesai: {
    textClass: 'text-[#15803D]',
    borderClass: 'border-[#BBF7D0]',
    icon: CheckCircle2,
  },
  Batal: {
    textClass: 'text-[#B91C1C]',
    borderClass: 'border-[#FECACA]',
    icon: XCircle,
  },
};

export const StatusLabel: React.FC<StatusBadgeProps> = ({
  status,
  onChange,
  disabled,
}) => {
  const meta = STATUS_META[status] || STATUS_META.Baru;
  const Icon = meta.icon;

  if (onChange) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <Icon className={`w-3.5 h-3.5 shrink-0 ${meta.textClass}`} />
        <select
          value={status}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value as OrderStatus)}
          aria-label={`Ubah status pesanan (${status})`}
          className={`bg-transparent text-xs font-semibold ${meta.textClass} border-b ${meta.borderClass} focus:outline-none focus:border-[#1B5E3A] py-0.5 pr-1 cursor-pointer disabled:opacity-50`}
        >
          <option value="Baru">Baru</option>
          <option value="Diproses">Diproses</option>
          <option value="Selesai">Selesai</option>
          <option value="Batal">Batal</option>
        </select>
      </div>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
};
