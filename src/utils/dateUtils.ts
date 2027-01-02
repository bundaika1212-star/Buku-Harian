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
 * Returns the first day (YYYY-MM-01) of the month containing dateStr (or today in Asia/Jakarta).
 */
export function getMonthStartJakarta(dateStr: string = getTodayJakarta()): string {
  const [y, m] = dateStr.split('-');
  if (!y || !m) return getTodayJakarta();
  return `${y}-${m}-01`;
}

/**
 * Returns whole-day difference (toDate - fromDate) between two YYYY-MM-DD strings without DST drift.
 */
export function getDaysBetweenDates(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.floor((toUtc - fromUtc) / (24 * 60 * 60 * 1000));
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

export interface ExtractTimeOptions {
  allowBareHour?: boolean;
  ignoreUtcMidnightDate?: boolean;
}

const PRIORITY_TIME_OBJECT_KEY = /jam|waktu|time|jadwal|sesi|slot|pukul|hour|start/i;
const SKIP_OBJECT_KEY =
  /created|updated|deleted|tanggal|date|tgl|alamat|address|phone|hp|wa|kontak|cup|qty|total|harga|price|status/i;

/**
 * Extracts 24-hour HH:mm from a time string, number, JSON object/array, or ISO timestamp in Asia/Jakarta.
 * Returns null if the input is empty or a pure date with no time component.
 */
export function tryExtractTime24(
  value: unknown,
  options: ExtractTimeOptions = {}
): string | null {
  if (value === null || value === undefined) return null;

  if (typeof value === 'number') {
    if (options.allowBareHour && Number.isInteger(value) && value >= 0 && value <= 23) {
      return `${String(value).padStart(2, '0')}:00`;
    }
    return null;
  }

  if (typeof value === 'object') {
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = tryExtractTime24(item, options);
        if (found) return found;
      }
      return null;
    }
    const entries = Object.entries(value as Record<string, unknown>);
    const prioritized = entries.filter(([k]) => PRIORITY_TIME_OBJECT_KEY.test(k));
    const others = entries.filter(
      ([k]) => !PRIORITY_TIME_OBJECT_KEY.test(k) && !SKIP_OBJECT_KEY.test(k)
    );
    for (const [k, v] of [...prioritized, ...others]) {
      const isTimeKey = PRIORITY_TIME_OBJECT_KEY.test(k);
      const found = tryExtractTime24(v, {
        ...options,
        allowBareHour: options.allowBareHour || isTimeKey,
      });
      if (found) return found;
    }
    return null;
  }

  const str = String(value).trim();
  if (!str) return null;

  // Pure date strings (YYYY-MM-DD, YYYY/MM/DD, DD/MM/YYYY, DD.MM.YYYY, DD-MM-YYYY) have NO time component
  if (
    /^\d{4}[-/]\d{2}[-/]\d{2}$/.test(str) ||
    /^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$/.test(str)
  ) {
    return null;
  }

  // JSON string payload
  if (
    (str.startsWith('{') && str.endsWith('}')) ||
    (str.startsWith('[') && str.endsWith(']'))
  ) {
    try {
      const parsedJson = JSON.parse(str) as unknown;
      const fromJson = tryExtractTime24(parsedJson, options);
      if (fromJson) return fromJson;
    } catch {
      // Fall through to text parsing
    }
  }

  // 1. ISO / SQL timestamp WITH explicit timezone (Z, +HH:MM, -HH:MM, +HHMM, or +HH / -HH) -> convert to Asia/Jakarta
  const isDateTimeWithTz =
    /^\d{4}[-/]\d{2}[-/]\d{2}[T ]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(
      str
    );
  if (isDateTimeWithTz) {
    // Normalize space separator and 2-digit offset like "+00" -> "+00:00" for reliable Date parsing
    const normalizedIso = str
      .replace(/^(\d{4})\/(\d{2})\/(\d{2})/, '$1-$2-$3')
      .replace(' ', 'T')
      .replace(/([+-]\d{2})$/, '$1:00');
    const parsed = new Date(normalizedIso);
    if (!Number.isNaN(parsed.getTime())) {
      if (
        options.ignoreUtcMidnightDate &&
        parsed.getUTCHours() === 0 &&
        parsed.getUTCMinutes() === 0 &&
        parsed.getUTCSeconds() === 0
      ) {
        return null;
      }
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: JAKARTA_TZ,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(parsed);
      let hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
      if (hour === '24') hour = '00';
      const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
      return `${hour}:${minute}`;
    }
  }

  // 2. Naive datetime without timezone (e.g. "2026-12-17 14:30:00", "2026/12/17 14:30")
  const naiveDateTimeMatch = str.match(/^\d{4}[-/]\d{2}[-/]\d{2}[T ](\d{1,2}):(\d{2})/);
  if (naiveDateTimeMatch) {
    const h = Number(naiveDateTimeMatch[1]);
    const m = Number(naiveDateTimeMatch[2]);
    if (options.ignoreUtcMidnightDate && h === 0 && m === 0) {
      return null;
    }
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  // 3. Free-text or time-only formats: strip embedded dates first so day/month numbers don't collide
  const cleaned = str
    .replace(/\b\d{4}[-/]\d{2}[-/]\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{4}\b/g, ' ');

  // 3a. 12-hour AM/PM with minutes: "09:30 AM", "2.15 PM"
  const amPmWithMin = cleaned.match(
    /(?:^|[^\d])(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*(am|pm)(?:[^\p{L}\d]|$)/iu
  );
  if (amPmWithMin) {
    let h = Number(amPmWithMin[1]);
    const m = Number(amPmWithMin[2]);
    const mer = amPmWithMin[3].toLowerCase();
    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (mer === 'am' && h === 12) h = 0;
      else if (mer === 'pm' && h < 12) h += 12;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  // 3b. 12-hour AM/PM without minutes: "9 AM", "2 PM"
  const amPmHourOnly = cleaned.match(/(?:^|[^\d])(\d{1,2})\s*(am|pm)(?:[^\p{L}\d]|$)/iu);
  if (amPmHourOnly) {
    let h = Number(amPmHourOnly[1]);
    const mer = amPmHourOnly[2].toLowerCase();
    if (h >= 1 && h <= 12) {
      if (mer === 'am' && h === 12) h = 0;
      else if (mer === 'pm' && h < 12) h += 12;
      return `${String(h).padStart(2, '0')}:00`;
    }
  }

  // 3c. Standard 24h HH:mm or HH.mm (e.g. "09:30", "9.30", "14:30:00", "Jam 14.00", "09.00 - 11.00")
  const timeMatch = cleaned.match(/(?:^|[^\d])(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?(?!\d)/);
  if (timeMatch) {
    const h = Number(timeMatch[1]);
    const m = Number(timeMatch[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  // 3d. Explicit Indonesian hour words without minutes (e.g. "jam 9", "pukul 14", "10 WIB")
  const explicitHourPhrase =
    cleaned.match(
      /(?:^|[^\p{L}\d])(?:jam|pukul|pkl)\s*[:.=]?\s*(\d{1,2})(?!\s*(?:cup|pcs|pax|buah|botol|box|pack|rb|ribu|k|\d|:|\.))/iu
    ) || cleaned.match(/(?:^|[^\d])(\d{1,2})\s*(?:wib|wita|wit)(?:[^\p{L}\d]|$)/iu);
  if (explicitHourPhrase) {
    const h = Number(explicitHourPhrase[1]);
    if (h >= 0 && h <= 23) {
      return `${String(h).padStart(2, '0')}:00`;
    }
  }

  // 3e. Bare integer hour string on dedicated time column (e.g. "9" or "14")
  if (options.allowBareHour && /^\d{1,2}$/.test(cleaned.trim())) {
    const h = Number(cleaned.trim());
    if (h >= 0 && h <= 23) {
      return `${String(h).padStart(2, '0')}:00`;
    }
  }

  return null;
}

/**
 * Extracts 24-hour HH:mm or returns '-' if no time is available.
 */
export function normalizeTime24(value: unknown): string {
  return tryExtractTime24(value) ?? '-';
}

/**
 * Extracts order time display from structured [Jam: ...] tags (e.g. inside Supabase `notes` column),
 * supporting single times (`[Jam: 16.00]` -> `16:00`), ranges (`[Jam: 08.00 - 09.00]` -> `08:00 - 09:00`),
 * and descriptive labels (`[Jam: Sekarang]` -> `Sekarang`), while ignoring `[Packaging: ...]`
 * or accidental phone numbers inside `[Jam: +62 ...]`.
 */
export function extractOrderTimeDisplay(
  value: unknown,
  options: ExtractTimeOptions = {}
): string | null {
  if (value === null || value === undefined) return null;

  if (typeof value === 'string') {
    const jamBracketMatch = value.match(/\[Jam\s*:\s*([^\]]*)\]/i);
    if (jamBracketMatch) {
      const inner = jamBracketMatch[1].trim();
      if (!inner) return null;

      // Time range: "08.00 - 09.00", "7.30 - 8.30", "15:00 s/d 16:30"
      const rangeMatch = inner.match(
        /^(\d{1,2})[:.](\d{2})\s*(?:-|–|s\/d|sd|to)\s*(\d{1,2})[:.](\d{2})(?:\s*WIB)?$/i
      );
      if (rangeMatch) {
        const h1 = Number(rangeMatch[1]);
        const m1 = Number(rangeMatch[2]);
        const h2 = Number(rangeMatch[3]);
        const m2 = Number(rangeMatch[4]);
        if (
          h1 >= 0 &&
          h1 <= 23 &&
          m1 >= 0 &&
          m1 <= 59 &&
          h2 >= 0 &&
          h2 <= 23 &&
          m2 >= 0 &&
          m2 <= 59
        ) {
          return `${String(h1).padStart(2, '0')}:${String(m1).padStart(2, '0')} - ${String(
            h2
          ).padStart(2, '0')}:${String(m2).padStart(2, '0')}`;
        }
      }

      // Single time inside [Jam: ...]
      const single = tryExtractTime24(inner, { allowBareHour: true });
      if (single) return single;

      // Ignore mistyped phone numbers like "+62 815-1895-556" or "0812..."
      if (/^(?:\+?\d[\d\s-]{6,})$/.test(inner) || /^(?:\+62|08)\d*/.test(inner)) {
        return null;
      }

      // Descriptive labels like "Sekarang", "Pagi", "Siang"
      return inner;
    }

    // Strip [Packaging: ...] and other non-Jam bracket tags so cup numbers never leak
    if (/\[[^\]]+:[^\]]*\]/.test(value)) {
      const withoutBrackets = value.replace(/\[[^\]]*:[^\]]*\]/g, ' ').trim();
      if (!withoutBrackets) return null;
      return tryExtractTime24(withoutBrackets, options);
    }
  }

  return tryExtractTime24(value, options);
}

/**
 * Strips any `[Jam: ...]` bracket from a Supabase `notes` string, preserving `[Packaging: ...]` and custom notes.
 */
export function stripJamBracketFromNotes(notes?: string | null): string {
  if (!notes) return '';
  return notes.replace(/\[Jam\s*:[^\]]*\]\s*/gi, '').trim();
}

/**
 * Formats an orderTime (`16:00`, `08:00 - 09:00`, or `Sekarang`) into `[Jam: ...]` and merges with rest of notes.
 */
export function mergeJamIntoNotes(timeValue: string, restNotes?: string | null): string {
  const cleanRest = stripJamBracketFromNotes(restNotes);
  const trimmedTime = timeValue.trim();

  let jamTag = '';
  if (trimmedTime && trimmedTime !== '-') {
    const formattedForNotes = /^\d{2}:\d{2}(?:\s*-\s*\d{2}:\d{2})?$/.test(trimmedTime)
      ? trimmedTime.replace(/:/g, '.')
      : trimmedTime;
    jamTag = `[Jam: ${formattedForNotes}]`;
  }

  if (jamTag && cleanRest) return `${jamTag} ${cleanRest}`;
  return jamTag || cleanRest;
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
