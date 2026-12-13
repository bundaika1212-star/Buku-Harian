const JAKARTA_TZ = 'Asia/Jakarta';

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const INDONESIAN_DAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

/**
 * Returns today's date in YYYY-MM-DD strictly in Asia/Jakarta timezone.
 */
export function getTodayJakarta(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Returns current time HH:mm strictly in Asia/Jakarta timezone.
 */
export function getCurrentTimeJakarta(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const hour = parts.find((p) => p.type === 'hour')?.value ?? '09';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

/**
 * Adds or subtracts days from a YYYY-MM-DD date string safely without timezone drift.
 */
export function shiftDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const year = utcDate.getUTCFullYear();
  const month = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats YYYY-MM-DD as "13 Desember 2026"
 */
export function formatIndonesianDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${d} ${INDONESIAN_MONTHS[m - 1] ?? ''} ${y}`;
}

/**
 * Formats YYYY-MM-DD day of week e.g. "Minggu"
 */
export function formatIndonesianDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return '';
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  return INDONESIAN_DAYS[utcDate.getUTCDay()] ?? '';
}

/**
 * Returns day number (1-31) for "Halaman X"
 */
export function getPageNumberForDate(dateStr: string): number {
  const [, , d] = dateStr.split('-').map(Number);
  return d || 1;
}

/**
 * Returns month & year label e.g. "Desember 2026"
 */
export function formatMonthYear(dateStr: string): string {
  const [y, m] = dateStr.split('-').map(Number);
  if (!y || !m) return dateStr;
  return `${INDONESIAN_MONTHS[m - 1] ?? ''} ${y}`;
}

/**
 * Converts a YYYY-MM-DD date in Asia/Jakarta (UTC+7) to UTC ISO range [startUtc, endUtc].
 */
export function jakartaDateToUtcRange(dateStr: string): { startIso: string; endIso: string } {
  const start = new Date(`${dateStr}T00:00:00+07:00`);
  const end = new Date(`${dateStr}T23:59:59.999+07:00`);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

/**
 * Converts an ISO timestamp or date string from Supabase into YYYY-MM-DD in Asia/Jakarta.
 */
export function extractJakartaDate(value: unknown): string {
  if (!value) return getTodayJakarta();
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) {
    const match = str.match(/\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : getTodayJakarta();
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Extracts 24-hour HH:mm from a time string or ISO timestamp in Asia/Jakarta.
 */
export function normalizeTime24(value: unknown): string {
  if (!value) return '09:00';
  const str = String(value).trim();
  const hhmm = str.match(/^(\d{1,2})[:.](\d{2})/);
  if (hhmm) {
    return `${hhmm[1].padStart(2, '0')}:${hhmm[2]}`;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: JAKARTA_TZ,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(parsed);
    const hour = parts.find((p) => p.type === 'hour')?.value ?? '09';
    const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${hour}:${minute}`;
  }
  return '09:00';
}

/**
 * Builds calendar grid days for a given YYYY-MM month.
 */
export function getCalendarDays(year: number, monthIndex0: number): Array<{ dateStr: string; day: number; inMonth: boolean }> {
  const firstDay = new Date(Date.UTC(year, monthIndex0, 1));
  const startDow = firstDay.getUTCDay(); // 0 = Sun
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const result: Array<{ dateStr: string; day: number; inMonth: boolean }> = [];

  for (let i = startDow - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(year, monthIndex0, -i));
    result.push({
      dateStr: d.toISOString().slice(0, 10),
      day: d.getUTCDate(),
      inMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(Date.UTC(year, monthIndex0, d));
    result.push({
      dateStr: dateObj.toISOString().slice(0, 10),
      day: d,
      inMonth: true,
    });
  }

  const remaining = (7 - (result.length % 7)) % 7;
  for (let i = 1; i <= remaining; i++) {
    const d = new Date(Date.UTC(year, monthIndex0 + 1, i));
    result.push({
      dateStr: d.toISOString().slice(0, 10),
      day: d.getUTCDate(),
      inMonth: false,
    });
  }

  return result;
}
