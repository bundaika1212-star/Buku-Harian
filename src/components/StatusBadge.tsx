import React from 'react';
import { CheckCircle2, Clock, Coins, XCircle } from 'lucide-react';
import { OrderStatus, StatusValueMapping } from '../types/order';

interface StatusBadgeProps {
  status: OrderStatus;
  rawStatus?: string;
  statusValues?: StatusValueMapping;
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
  'Belum Bayar': {
    textClass: 'text-[#B45309]',
    borderClass: 'border-[#FDE68A]',
    icon: Clock,
  },
  DP: {
    textClass: 'text-[#0369A1]',
    borderClass: 'border-[#BAE6FD]',
    icon: Coins,
  },
  Lunas: {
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
  rawStatus,
  statusValues,
  onChange,
  disabled,
}) => {
  const meta = STATUS_META[status] || STATUS_META['Belum Bayar'];
  const Icon = meta.icon;

  const getOptionLabel = (key: OrderStatus) => {
    const dbVal = statusValues?.[key];
    if (dbVal && dbVal.toLowerCase() !== key.toLowerCase()) {
      return dbVal;
    }
    return key;
  };

  if (onChange) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <Icon className={`w-3.5 h-3.5 shrink-0 ${meta.textClass}`} />
        <select
          value={status}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value as OrderStatus)}
          aria-label={`Ubah status bayar (${rawStatus || status})`}
          className={`bg-transparent text-xs font-semibold ${meta.textClass} border-b ${meta.borderClass} focus:outline-none focus:border-[#1B5E3A] py-0.5 pr-1 cursor-pointer disabled:opacity-50`}
        >
          <option value="Belum Bayar">{getOptionLabel('Belum Bayar')}</option>
          <option value="DP">{getOptionLabel('DP')}</option>
          <option value="Lunas">{getOptionLabel('Lunas')}</option>
          <option value="Batal">{getOptionLabel('Batal')}</option>
        </select>
      </div>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{rawStatus || getOptionLabel(status)}</span>
    </span>
  );
};
