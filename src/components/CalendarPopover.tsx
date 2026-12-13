import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { formatMonthYear, getCalendarDays, getTodayJakarta } from '../utils/dateUtils';

interface CalendarPopoverProps {
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  onClose: () => void;
}

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export const CalendarPopover: React.FC<CalendarPopoverProps> = ({
  selectedDate,
  onSelectDate,
  onClose,
}) => {
  const [initialYear, initialMonth] = selectedDate.split('-').map(Number);
  const [viewYear, setViewYear] = useState(initialYear || 2026);
  const [viewMonth0, setViewMonth0] = useState((initialMonth || 1) - 1);

  const today = getTodayJakarta();

  const days = useMemo(
    () => getCalendarDays(viewYear, viewMonth0),
    [viewYear, viewMonth0]
  );

  const handlePrevMonth = () => {
    if (viewMonth0 === 0) {
      setViewYear((y) => y - 1);
      setViewMonth0(11);
    } else {
      setViewMonth0((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth0 === 11) {
      setViewYear((y) => y + 1);
      setViewMonth0(0);
    } else {
      setViewMonth0((m) => m + 1);
    }
  };

  const viewDateStr = `${viewYear}-${String(viewMonth0 + 1).padStart(2, '0')}-01`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-[#FCFBF7] border border-[#C9D6CC] rounded-2xl shadow-xl p-5"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Pilih Tanggal Buku Order"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E2E9E3]">
          <h3 className="font-display text-lg font-semibold text-[#14482C]">
            Pilih Tanggal Halaman
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#556B5D] hover:bg-[#EDF2EE] cursor-pointer"
            aria-label="Tutup kalender"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between my-3">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#D4DFD6] hover:bg-[#EDF2EE] text-[#17231C] cursor-pointer"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-semibold text-sm text-[#17231C]">
            {formatMonthYear(viewDateStr)}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#D4DFD6] hover:bg-[#EDF2EE] text-[#17231C] cursor-pointer"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center mb-1">
          {WEEKDAYS.map((wd) => (
            <div
              key={wd}
              className="text-[11px] font-semibold text-[#617368] py-1"
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {days.map((item) => {
            const isSelected = item.dateStr === selectedDate;
            const isToday = item.dateStr === today;
            return (
              <button
                key={item.dateStr}
                type="button"
                onClick={() => {
                  onSelectDate(item.dateStr);
                  onClose();
                }}
                className={`min-h-[40px] rounded-lg text-xs font-mono tabular-nums transition-colors cursor-pointer flex flex-col items-center justify-center ${
                  isSelected
                    ? 'bg-[#1B5E3A] text-white font-semibold'
                    : isToday
                    ? 'bg-[#DDF0E4] text-[#14482C] font-semibold border border-[#1B5E3A]/30'
                    : item.inMonth
                    ? 'text-[#17231C] hover:bg-[#EDF2EE]'
                    : 'text-[#9AA89F] hover:bg-[#EDF2EE]/60'
                }`}
              >
                <span>{item.day}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-4 mt-3 border-t border-[#E2E9E3]">
          <button
            type="button"
            onClick={() => {
              onSelectDate(today);
              onClose();
            }}
            className="px-3.5 py-2 text-xs font-semibold text-[#1B5E3A] bg-[#E8F3EC] hover:bg-[#D8EBDF] rounded-lg cursor-pointer"
          >
            Buka Hari Ini
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) {
                onSelectDate(e.target.value);
                onClose();
              }
            }}
            className="text-xs font-mono border border-[#D4DFD6] rounded-lg px-2.5 py-1.5 bg-white text-[#17231C]"
            aria-label="Input tanggal langsung"
          />
        </div>
      </div>
    </div>
  );
};
