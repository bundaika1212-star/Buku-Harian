/**
 * Parses a currency value from Supabase (number or Indonesian/English formatted string) into a numeric Rupiah value.
 * Returns 0 when empty or invalid.
 */
export function parseRupiahAmount(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;

  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : 0;
  }

  let str = String(value).trim();
  if (!str) return 0;

  // Strip currency prefix/label like "Rp", "IDR", spaces
  str = str.replace(/rp\.?|idr/gi, '').replace(/\s+/g, '');

  // Keep only digits, dot, comma, and leading minus
  str = str.replace(/[^0-9.,-]/g, '');
  if (!str || str === '-') return 0;

  const hasDot = str.includes('.');
  const hasComma = str.includes(',');

  if (hasDot && hasComma) {
    // Whichever appears last is the decimal separator
    const lastDot = str.lastIndexOf('.');
    const lastComma = str.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Indonesian format: "1.250.000,50"
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // English format: "1,250,000.50"
      str = str.replace(/,/g, '');
    }
  } else if (hasDot) {
    // Multiple dots or single dot followed by 3 digits = thousands separator ("150.000", "1.500.000")
    const parts = str.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      str = str.replace(/\./g, '');
    }
  } else if (hasComma) {
    // Multiple commas or single comma followed by 3 digits = thousands separator ("150,000")
    const parts = str.split(',');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      str = str.replace(/,/g, '');
    } else {
      str = str.replace(',', '.');
    }
  }

  const num = Number(str);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : 0;
}

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formats a numeric amount into Indonesian Rupiah string (e.g. "Rp 150.000").
 */
export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return idrFormatter.format(safe);
}
