import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';
import {
  ColumnMapping,
  InspectedTableInfo,
  OrderFormInput,
  OrderRecord,
  OrderStatus,
  StatusValueMapping,
  SupabaseConnectionConfig,
} from '../types/order';
import {
  extractJakartaDate,
  extractOrderTimeDisplay,
  jakartaDateToUtcRange,
  mergeJamIntoNotes,
  tryExtractTime24,
} from '../utils/dateUtils';
import { parseRupiahAmount } from '../utils/currencyUtils';

const CONFIG_STORAGE_KEY = 'fc_supabase_connection_config_v1';
const LOGO_STORAGE_KEY = 'fc_custom_brand_logo_v1';

export const DEFAULT_COLUMNS: ColumnMapping = {
  id: 'id',
  orderDate: 'tanggal',
  cupCount: 'jumlah_cup',
  customerName: 'nama',
  phone: 'no_kontak',
  orderTime: 'jam',
  status: 'status_bayar',
  address: 'alamat',
  amount: '',
};

export const DEFAULT_STATUS_VALUES: StatusValueMapping = {
  'Belum Bayar': 'Belum Bayar',
  DP: 'DP',
  Lunas: 'Lunas',
  Batal: 'Batal',
};

function migrateStatusValues(
  rawValues?: Record<string, string>
): StatusValueMapping {
  if (!rawValues) return { ...DEFAULT_STATUS_VALUES };
  // If already using payment status keys, keep user's custom DB values
  if (
    'Belum Bayar' in rawValues ||
    'Lunas' in rawValues ||
    'DP' in rawValues
  ) {
    return {
      'Belum Bayar': rawValues['Belum Bayar'] || DEFAULT_STATUS_VALUES['Belum Bayar'],
      DP: rawValues.DP || DEFAULT_STATUS_VALUES.DP,
      Lunas: rawValues.Lunas || DEFAULT_STATUS_VALUES.Lunas,
      Batal: rawValues.Batal || DEFAULT_STATUS_VALUES.Batal,
    };
  }
  return { ...DEFAULT_STATUS_VALUES };
}

export function getDefaultConfig(): SupabaseConnectionConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';

  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConnectionConfig> & {
        statusValues?: Record<string, string>;
      };
      return {
        url: parsed.url || envUrl,
        anonKey: parsed.anonKey || envKey,
        tableName: parsed.tableName || 'orders',
        dateColumnType: parsed.dateColumnType || 'date_string',
        columns: { ...DEFAULT_COLUMNS, ...(parsed.columns || {}) },
        statusValues: migrateStatusValues(parsed.statusValues),
      };
    }
  } catch {
    // Ignore storage read error
  }

  return {
    url: envUrl,
    anonKey: envKey,
    tableName: 'orders',
    dateColumnType: 'date_string',
    columns: { ...DEFAULT_COLUMNS },
    statusValues: { ...DEFAULT_STATUS_VALUES },
  };
}

export function saveConnectionConfig(config: SupabaseConnectionConfig): void {
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export function clearConnectionConfig(): void {
  localStorage.removeItem(CONFIG_STORAGE_KEY);
}

export function loadSavedLogo(): string | null {
  try {
    return localStorage.getItem(LOGO_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveCustomLogo(dataUrl: string | null): void {
  try {
    if (dataUrl) {
      localStorage.setItem(LOGO_STORAGE_KEY, dataUrl);
    } else {
      localStorage.removeItem(LOGO_STORAGE_KEY);
    }
  } catch {
    // Ignore quota errors
  }
}

/**
 * Checks whether a JWT key accidentally carries the privileged `service_role` claim.
 */
export function isServiceRoleKey(key: string): boolean {
  const trimmed = key.trim();
  if (trimmed.startsWith('sb_secret_')) return true;
  const parts = trimmed.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const payload = JSON.parse(json) as { role?: string };
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}

export function createSupabaseClientInstance(
  url: string,
  anonKey: string
): SupabaseClient | null {
  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = anonKey.trim();
  if (!cleanUrl || !cleanKey) return null;
  if (isServiceRoleKey(cleanKey)) {
    throw new Error(
      'Keamanan: Jangan gunakan service_role / secret key di frontend. Gunakan Anon / Publishable Key.'
    );
  }
  return createClient(cleanUrl, cleanKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

/**
 * Normalizes any payment status value from existing WebApp Admin DB into canonical payment status.
 */
export function normalizeStatus(
  rawValue: unknown,
  statusValues: StatusValueMapping
): OrderStatus {
  const raw = String(rawValue ?? '').trim();
  const lower = raw.toLowerCase();

  if (lower === statusValues['Belum Bayar'].toLowerCase()) return 'Belum Bayar';
  if (lower === statusValues.DP.toLowerCase()) return 'DP';
  if (lower === statusValues.Lunas.toLowerCase()) return 'Lunas';
  if (lower === statusValues.Batal.toLowerCase()) return 'Batal';

  if (
    [
      'belum bayar',
      'belum_bayar',
      'belum lunas',
      'belum_lunas',
      'belum',
      'unpaid',
      'pending',
      'menunggu pembayaran',
      'menunggu',
      'not_paid',
      'baru',
      'open',
    ].includes(lower)
  ) {
    return 'Belum Bayar';
  }
  if (
    [
      'dp',
      'uang muka',
      'sebagian',
      'partial',
      'cicil',
      'cicilan',
      'verifikasi',
      'diproses',
      'proses',
    ].includes(lower)
  ) {
    return 'DP';
  }
  if (
    [
      'lunas',
      'sudah bayar',
      'sudah_bayar',
      'dibayar',
      'terbayar',
      'paid',
      'settled',
      'selesai',
      'done',
      'completed',
      'complete',
      'success',
      'cash',
      'tunai',
      'transfer',
      'qris',
    ].includes(lower)
  ) {
    return 'Lunas';
  }
  if (
    ['batal', 'dibatalkan', 'cancel', 'canceled', 'cancelled', 'refund', 'gagal', 'void'].includes(
      lower
    )
  ) {
    return 'Batal';
  }

  return 'Belum Bayar';
}

const ORDER_TIME_KEYS = [
  'jam',
  'jam_order',
  'jam_pengiriman',
  'jam_kirim',
  'jam_antar',
  'jam_ambil',
  'jam_pickup',
  'jam_acara',
  'waktu',
  'waktu_order',
  'waktu_kirim',
  'waktu_pengiriman',
  'waktu_antar',
  'order_time',
  'delivery_time',
  'pickup_time',
  'schedule_time',
  'slot_jam',
  'slot_waktu',
  'jadwal',
  'jadwal_kirim',
  'jadwal_pengiriman',
  'jadwal_antar',
  'schedule',
  'sesi',
  'slot',
  'estimasi',
  'estimasi_jam',
  'pukul',
  'hour',
  'time',
];

const ORDER_NOTES_KEYS = [
  'catatan',
  'notes',
  'note',
  'keterangan',
  'ket',
  'deskripsi',
  'description',
  'detail',
  'details',
  'items',
  'order_items',
  'info',
  'tambahan',
  'pesan',
  'remarks',
];

function isRecordedAuditColumn(colName: string): boolean {
  const lower = colName.toLowerCase();
  return (
    lower === 'created_at' ||
    lower === 'updated_at' ||
    lower === 'deleted_at' ||
    lower.includes('created') ||
    lower.includes('updated') ||
    lower.includes('deleted')
  );
}

function isNotesColumnName(colName: string): boolean {
  const lower = colName.toLowerCase();
  return (
    lower === 'notes' ||
    lower === 'note' ||
    lower === 'catatan' ||
    lower === 'keterangan' ||
    lower === 'ket' ||
    lower === 'deskripsi' ||
    lower === 'description' ||
    lower === 'detail' ||
    lower === 'details' ||
    lower === 'info' ||
    lower === 'remarks'
  );
}

function isPureDateValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  const s = String(value).trim();
  return /^\d{4}[-/]\d{2}[-/]\d{2}$/.test(s) || /^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$/.test(s);
}

export function resolveOrderTimeFromRow(
  row: Record<string, unknown>,
  cols: ColumnMapping
): string {
  // 1. Prefer explicitly mapped orderTime column when it's a genuine order-time column (not created_at or pure orderDate)
  if (
    cols.orderTime &&
    cols.orderTime !== cols.orderDate &&
    !isRecordedAuditColumn(cols.orderTime) &&
    cols.orderTime in row
  ) {
    const rawVal = row[cols.orderTime];
    const primary = extractOrderTimeDisplay(rawVal, { allowBareHour: true });
    if (primary) return primary;

    if (
      !isNotesColumnName(cols.orderTime) &&
      (typeof rawVal === 'string' || typeof rawVal === 'number') &&
      !isPureDateValue(rawVal)
    ) {
      const trimmed = String(rawVal).trim();
      if (trimmed && !/\[[^\]]+:[^\]]*\]/.test(trimmed)) {
        return trimmed;
      }
    }
  }

  // 2. Check known Indonesian/English order-time columns present on the row
  for (const key of ORDER_TIME_KEYS) {
    if (key in row && key !== cols.orderDate && !isRecordedAuditColumn(key)) {
      const candidate = extractOrderTimeDisplay(row[key], { allowBareHour: true });
      if (candidate) return candidate;
    }
  }

  // 3. Scan any column whose name indicates order time/schedule, excluding audit timestamps and orderDate
  for (const key of Object.keys(row)) {
    const lower = key.toLowerCase();
    if (
      key !== cols.orderDate &&
      !isRecordedAuditColumn(key) &&
      (lower.includes('jam') ||
        lower.includes('waktu') ||
        lower.includes('time') ||
        lower.includes('jadwal') ||
        lower.includes('schedule') ||
        lower.includes('sesi') ||
        lower.includes('slot') ||
        lower.includes('pukul') ||
        lower.includes('hour'))
    ) {
      const candidate = extractOrderTimeDisplay(row[key], { allowBareHour: true });
      if (candidate) return candidate;
    }
  }

  // 4. Check order notes/details/items JSON/text columns (without bare-hour matching so cup qty never collides)
  for (const key of ORDER_NOTES_KEYS) {
    if (key in row) {
      const candidate = extractOrderTimeDisplay(row[key], { allowBareHour: false });
      if (candidate) return candidate;
    }
  }
  for (const key of Object.keys(row)) {
    const lower = key.toLowerCase();
    if (
      !isRecordedAuditColumn(key) &&
      key !== cols.orderDate &&
      key !== cols.phone &&
      key !== cols.address &&
      key !== cols.customerName &&
      key !== cols.cupCount &&
      key !== cols.status &&
      (lower.includes('catatan') ||
        lower.includes('note') ||
        lower.includes('keterangan') ||
        lower.includes('detail') ||
        lower.includes('item') ||
        lower.includes('pesan') ||
        lower.includes('info'))
    ) {
      const candidate = extractOrderTimeDisplay(row[key], { allowBareHour: false });
      if (candidate) return candidate;
    }
  }

  // 5. Only if orderDate itself carries a real non-midnight order timestamp (not created_at)
  if (cols.orderDate && !isRecordedAuditColumn(cols.orderDate) && cols.orderDate in row) {
    const fromDate = tryExtractTime24(row[cols.orderDate], {
      ignoreUtcMidnightDate: true,
    });
    if (fromDate) return fromDate;
  }

  return '-';
}

const ORDER_TOTAL_KEYS = [
  'total_harga',
  'total_bayar',
  'total_pembayaran',
  'total_amount',
  'total_price',
  'total_tagihan',
  'grand_total',
  'harga_total',
  'total_rupiah',
  'subtotal',
  'sub_total',
  'total',
  'nominal',
  'nominal_bayar',
  'jumlah_bayar',
  'jumlah_harga',
  'tagihan',
  'nilai_order',
  'biaya_total',
  'total_cost',
  'amount',
];

const ORDER_UNIT_PRICE_KEYS = [
  'harga_satuan',
  'harga_cup',
  'harga_per_cup',
  'unit_price',
  'price_per_cup',
  'harga_unit',
  'harga',
  'price',
];

const STRICT_UNIT_PRICE_KEYS = new Set([
  'harga_satuan',
  'harga_cup',
  'harga_per_cup',
  'unit_price',
  'price_per_cup',
  'harga_unit',
]);

function isExcludedAmountColumn(colName: string, cols: ColumnMapping): boolean {
  if (
    colName === cols.id ||
    colName === cols.orderDate ||
    colName === cols.cupCount ||
    colName === cols.customerName ||
    colName === cols.phone ||
    colName === cols.orderTime ||
    colName === cols.status ||
    colName === cols.address
  ) {
    return true;
  }
  const lower = colName.toLowerCase();
  if (isRecordedAuditColumn(colName)) return true;
  return (
    lower.includes('status') ||
    lower.includes('metode') ||
    lower.includes('method') ||
    lower.includes('bukti') ||
    lower.includes('proof') ||
    lower.includes('tanggal') ||
    lower.includes('tgl') ||
    lower.includes('date') ||
    lower.includes('qty') ||
    lower.includes('quantity') ||
    lower.includes('cup') && !lower.includes('harga') && !lower.includes('price') ||
    lower.includes('count') ||
    lower.includes('phone') ||
    lower.includes('kontak') ||
    lower.includes('number') ||
    lower.includes('nomor') ||
    lower.includes('diskon') ||
    lower.includes('discount') ||
    lower.includes('ongkir') ||
    lower.includes('shipping') ||
    lower.includes('delivery_fee') ||
    lower.includes('kembalian') ||
    lower.includes('sisa') ||
    lower.includes('uang_muka') ||
    lower === 'dp' ||
    lower.includes('jumlah_dp') ||
    lower.includes('dp_amount')
  );
}

export function resolveOrderAmountFromRow(
  row: Record<string, unknown>,
  cols: ColumnMapping,
  cupCount = 0
): number {
  const safeCups = Number.isFinite(cupCount) && cupCount > 0 ? cupCount : 1;

  // 1. Explicitly mapped amount column
  if (
    cols.amount &&
    cols.amount.trim() &&
    cols.amount in row &&
    !isRecordedAuditColumn(cols.amount)
  ) {
    const rawVal = row[cols.amount];
    if (rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== '') {
      const parsed = parseRupiahAmount(rawVal);
      if (STRICT_UNIT_PRICE_KEYS.has(cols.amount.toLowerCase())) {
        return Math.round(parsed * safeCups);
      }
      return parsed;
    }
  }

  // 2. Exact match on known order-total columns (prefer > 0)
  let zeroFallback: number | null = null;
  for (const key of ORDER_TOTAL_KEYS) {
    if (key in row && !isExcludedAmountColumn(key, cols)) {
      const rawVal = row[key];
      if (rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== '') {
        const parsed = parseRupiahAmount(rawVal);
        if (parsed > 0) return parsed;
        zeroFallback = 0;
      }
    }
  }

  // 3. Partial match on any column clearly representing order total / nominal
  for (const key of Object.keys(row)) {
    if (isExcludedAmountColumn(key, cols)) continue;
    const lower = key.toLowerCase();
    if (
      lower.includes('total') ||
      lower.includes('nominal') ||
      lower.includes('tagihan') ||
      lower.includes('amount') ||
      lower.includes('rupiah') ||
      lower.includes('subtotal') ||
      lower.includes('harga_total') ||
      lower.includes('biaya')
    ) {
      const rawVal = row[key];
      if (rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== '') {
        const parsed = parseRupiahAmount(rawVal);
        if (parsed > 0) return parsed;
        zeroFallback = 0;
      }
    }
  }

  // 4. Unit price fallback multiplied by cupCount
  for (const key of ORDER_UNIT_PRICE_KEYS) {
    if (key in row && !isExcludedAmountColumn(key, cols)) {
      const rawVal = row[key];
      if (rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== '') {
        const parsed = parseRupiahAmount(rawVal);
        if (parsed > 0) {
          return Math.round(parsed * safeCups);
        }
        zeroFallback = 0;
      }
    }
  }

  return zeroFallback ?? 0;
}

function mapRowToOrder(
  row: Record<string, unknown>,
  config: SupabaseConnectionConfig
): OrderRecord {
  const cols = config.columns;
  const rawId = row[cols.id];
  const rawDate = row[cols.orderDate];
  const rawCup = row[cols.cupCount];
  const rawName = row[cols.customerName];
  const rawPhone = row[cols.phone];
  const rawStatus = row[cols.status];
  const rawAddress = row[cols.address];

  const cupNum = Number(rawCup);
  const safeCups = Number.isFinite(cupNum) ? cupNum : 0;
  const rawNotes =
    row.notes != null
      ? String(row.notes)
      : cols.orderTime && isNotesColumnName(cols.orderTime) && row[cols.orderTime] != null
      ? String(row[cols.orderTime])
      : row.catatan != null
      ? String(row.catatan)
      : undefined;

  return {
    id: (rawId as string | number) ?? '',
    orderDate: extractJakartaDate(rawDate),
    cupCount: safeCups,
    customerName: String(rawName ?? ''),
    phone: rawPhone != null ? String(rawPhone) : '',
    orderTime: resolveOrderTimeFromRow(row, cols),
    status: normalizeStatus(rawStatus, config.statusValues),
    rawStatus: rawStatus != null ? String(rawStatus) : undefined,
    address: rawAddress != null ? String(rawAddress) : '',
    amount: resolveOrderAmountFromRow(row, cols, safeCups),
    notes: rawNotes,
    createdAt:
      (cols.createdAt && row[cols.createdAt]
        ? String(row[cols.createdAt])
        : row.created_at
        ? String(row.created_at)
        : undefined),
  };
}

function isTimestampColumnName(colName: string): boolean {
  const lower = colName.toLowerCase();
  return (
    lower.endsWith('_at') ||
    lower.includes('timestamp') ||
    lower === 'waktu_input'
  );
}

function mapInputToRow(
  input: OrderFormInput,
  config: SupabaseConnectionConfig
): Record<string, unknown> {
  const cols = config.columns;
  const payload: Record<string, unknown> = {};
  const validTime = tryExtractTime24(input.orderTime) ?? '09:00';

  if (config.dateColumnType === 'timestamp') {
    payload[cols.orderDate] = new Date(`${input.orderDate}T${validTime}:00+07:00`).toISOString();
  } else {
    payload[cols.orderDate] = input.orderDate;
  }

  payload[cols.cupCount] = Math.max(1, Math.floor(Number(input.cupCount) || 1));
  payload[cols.customerName] = input.customerName.trim();
  payload[cols.phone] = input.phone.trim();

  if (cols.orderTime && cols.orderTime !== cols.orderDate) {
    if (isNotesColumnName(cols.orderTime)) {
      payload[cols.orderTime] = mergeJamIntoNotes(input.orderTime || validTime, input.notes);
    } else if (isTimestampColumnName(cols.orderTime)) {
      payload[cols.orderTime] = new Date(`${input.orderDate}T${validTime}:00+07:00`).toISOString();
    } else {
      payload[cols.orderTime] = input.orderTime.trim() || validTime;
    }
  }

  payload[cols.status] = config.statusValues[input.status] || input.status;
  payload[cols.address] = input.address.trim();

  if (
    cols.amount &&
    cols.amount.trim() &&
    input.amount !== undefined &&
    Number.isFinite(input.amount) &&
    input.amount >= 0
  ) {
    const cleanAmountCol = cols.amount.trim();
    if (!STRICT_UNIT_PRICE_KEYS.has(cleanAmountCol.toLowerCase())) {
      payload[cleanAmountCol] = Math.round(input.amount);
    }
  }

  return payload;
}

function inferColumnsFromRows(
  rows: Record<string, unknown>[]
): Array<{ name: string; format: string; type: string }> {
  if (rows.length === 0) return [];
  const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  return keys.map((name) => {
    const nonNullVals = rows
      .map((r) => r[name])
      .filter((v) => v !== null && v !== undefined);
    const val = nonNullVals[0];
    if (typeof val === 'number') {
      return {
        name,
        format: Number.isInteger(val) ? 'integer' : 'numeric',
        type: 'number',
      };
    }
    if (typeof val === 'boolean') {
      return { name, format: 'boolean', type: 'boolean' };
    }
    if (typeof val === 'string') {
      if (/^\d{4}-\d{2}-\d{2}[T ]/.test(val)) {
        return { name, format: 'timestamp with time zone', type: 'string' };
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
        return { name, format: 'date', type: 'string' };
      }
      return { name, format: 'text', type: 'string' };
    }
    if (typeof val === 'object' && val !== undefined) {
      return { name, format: 'jsonb', type: 'object' };
    }
    return { name, format: 'text', type: 'string' };
  });
}

/**
 * Inspects exposed tables & columns via OpenAPI spec, falling back to direct
 * table probing via Supabase client when OpenAPI introspection requires a secret key
 * or uses sb_publishable_* keys.
 */
export async function inspectSupabaseTables(
  url: string,
  anonKey: string,
  accessToken?: string,
  preferredTable?: string
): Promise<InspectedTableInfo[]> {
  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = anonKey.trim();

  if (!cleanUrl || !cleanKey) {
    throw new Error('Masukkan Supabase Project URL dan Anon/Publishable Key terlebih dahulu.');
  }
  if (isServiceRoleKey(cleanKey)) {
    throw new Error('Jangan gunakan service_role key! Gunakan Anon/Publishable Key.');
  }

  const isJwtKey = cleanKey.split('.').length === 3;
  const headers: Record<string, string> = {
    apikey: cleanKey,
    Accept: 'application/openapi+json, application/json',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (isJwtKey) {
    headers.Authorization = `Bearer ${cleanKey}`;
  }

  try {
    const response = await fetch(`${cleanUrl}/rest/v1/`, { headers });
    if (response.ok) {
      const spec = (await response.json()) as {
        definitions?: Record<
          string,
          {
            properties?: Record<string, { format?: string; type?: string }>;
          }
        >;
      };

      const definitions = spec.definitions ?? {};
      const tables: InspectedTableInfo[] = [];

      for (const [tableName, def] of Object.entries(definitions)) {
        const props = def.properties ?? {};
        const columns = Object.entries(props).map(([name, info]) => ({
          name,
          format: info.format ?? '',
          type: info.type ?? 'string',
        }));

        tables.push({
          tableName,
          columns,
          sampleRows: [],
        });
      }

      if (tables.length > 0) {
        return tables;
      }
    }
  } catch {
    // Proceed to direct table probing fallback
  }

  const client = createSupabaseClientInstance(cleanUrl, cleanKey);
  if (!client) {
    throw new Error('Gagal membuat koneksi Supabase.');
  }

  const candidates = Array.from(
    new Set(
      [
        preferredTable?.trim(),
        'orders',
        'order',
        'pesanan',
        'daily_orders',
        'fresh_coconut_orders',
        'transaksi',
      ].filter((t): t is string => Boolean(t))
    )
  );

  const foundTables: InspectedTableInfo[] = [];
  let lastPermissionError: string | null = null;

  for (const candidate of candidates) {
    const { data, error } = await client.from(candidate).select('*').limit(5);
    if (!error) {
      const rows = (data ?? []) as Record<string, unknown>[];
      const columns = rows.length > 0 ? inferColumnsFromRows(rows) : [];
      foundTables.push({
        tableName: candidate,
        columns,
        sampleRows: rows,
      });
    } else if (
      error.code === '42501' ||
      error.message.toLowerCase().includes('permission') ||
      error.message.toLowerCase().includes('rls') ||
      error.message.toLowerCase().includes('jwt')
    ) {
      lastPermissionError = error.message;
    }
  }

  if (foundTables.length === 0) {
    if (lastPermissionError) {
      throw new Error(
        `Akses tabel dibatasi oleh kebijakan keamanan (RLS): ${lastPermissionError}. Silakan login terlebih dahulu di bagian Autentikasi Pengguna Supabase di bawah.`
      );
    }
    throw new Error(
      `Tidak dapat menemukan tabel "${preferredTable || 'orders'}" secara otomatis. Pastikan nama tabel di kolom "Nama Tabel Order di Supabase" sudah benar atau login terlebih dahulu jika tabel memakai RLS.`
    );
  }

  return foundTables;
}

export async function fetchSampleRows(
  client: SupabaseClient,
  tableName: string
): Promise<Record<string, unknown>[]> {
  const { data, error } = await client.from(tableName).select('*').limit(5);
  if (error) {
    throw new Error(`Tidak bisa membaca tabel "${tableName}": ${error.message}`);
  }
  return (data ?? []) as Record<string, unknown>[];
}

/**
 * Heuristic column mapper prioritizing payment status (status_bayar) over generic status.
 */
export function autoDetectColumnMapping(
  columns: Array<{ name: string; format: string; type: string }>,
  sampleRows: Record<string, unknown>[] = []
): {
  columns: ColumnMapping;
  dateColumnType: 'date_string' | 'timestamp';
} {
  const names = columns.map((c) => c.name);
  const findCol = (candidates: string[], fallback: string): string => {
    for (const cand of candidates) {
      const exact = names.find((n) => n.toLowerCase() === cand.toLowerCase());
      if (exact) return exact;
    }
    for (const cand of candidates) {
      const partial = names.find((n) => n.toLowerCase().includes(cand.toLowerCase()));
      if (partial) return partial;
    }
    return fallback;
  };

  const id = findCol(['id', 'order_id', 'uuid'], names[0] || 'id');
  const orderDate = findCol(
    ['order_date', 'tanggal_order', 'tanggal', 'tgl', 'date', 'created_at'],
    'tanggal'
  );
  const cupCount = findCol(
    ['jumlah_cup', 'cup_count', 'cups', 'cup', 'qty', 'quantity', 'jumlah_order', 'jumlah'],
    'jumlah_cup'
  );
  const customerName = findCol(
    ['customer_name', 'nama_pelanggan', 'nama_pemesan', 'nama', 'name', 'pelanggan'],
    'nama'
  );
  const phone = findCol(
    ['no_kontak', 'nomor_kontak', 'kontak', 'no_hp', 'no_wa', 'whatsapp', 'phone', 'telepon', 'hp'],
    'no_kontak'
  );
  const status = findCol(
    [
      'status_bayar',
      'status_pembayaran',
      'payment_status',
      'status_lunas',
      'bayar',
      'pembayaran',
      'status',
      'status_order',
      'state',
    ],
    'status_bayar'
  );
  const address = findCol(['alamat', 'address', 'alamat_pengiriman', 'lokasi'], 'alamat');

  const detectedTimeCol = (() => {
    for (const cand of ORDER_TIME_KEYS) {
      const exact = names.find((n) => n.toLowerCase() === cand.toLowerCase());
      if (exact && !isRecordedAuditColumn(exact) && exact !== orderDate) return exact;
    }
    const partial = names.find((n) => {
      const lower = n.toLowerCase();
      return (
        n !== orderDate &&
        !isRecordedAuditColumn(n) &&
        (lower.includes('jam') ||
          lower.includes('waktu') ||
          lower.includes('time') ||
          lower.includes('jadwal') ||
          lower.includes('schedule') ||
          lower.includes('sesi') ||
          lower.includes('slot') ||
          lower.includes('pukul') ||
          lower.includes('hour'))
      );
    });
    if (partial) return partial;

    // Inspect sample row values to spot any non-audit column (e.g. notes/catatan/detail) carrying [Jam: ...] or time
    if (sampleRows.length > 0) {
      const excluded = new Set([id, orderDate, cupCount, customerName, phone, status, address]);
      for (const colName of names) {
        if (excluded.has(colName) || isRecordedAuditColumn(colName)) continue;
        const hasTime = sampleRows.some((row) =>
          Boolean(extractOrderTimeDisplay(row[colName], { allowBareHour: false }))
        );
        if (hasTime) return colName;
      }
    }

    // Fallback to notes/catatan/keterangan if table has no dedicated jam/waktu column
    for (const notesCand of ['notes', 'catatan', 'keterangan', 'note']) {
      const exactNotes = names.find((n) => n.toLowerCase() === notesCand);
      if (exactNotes) return exactNotes;
    }

    return 'jam';
  })();
  const orderTime = detectedTimeCol;

  const amount = (() => {
    const tempCols: ColumnMapping = {
      id,
      orderDate,
      cupCount,
      customerName,
      phone,
      orderTime,
      status,
      address,
    };
    for (const cand of ORDER_TOTAL_KEYS) {
      const exact = names.find((n) => n.toLowerCase() === cand.toLowerCase());
      if (exact && !isExcludedAmountColumn(exact, tempCols)) return exact;
    }
    const partial = names.find((n) => {
      if (isExcludedAmountColumn(n, tempCols)) return false;
      const lower = n.toLowerCase();
      return (
        lower.includes('total') ||
        lower.includes('nominal') ||
        lower.includes('tagihan') ||
        lower.includes('amount') ||
        lower.includes('rupiah') ||
        lower.includes('subtotal') ||
        lower.includes('biaya')
      );
    });
    if (partial) return partial;
    for (const cand of ORDER_UNIT_PRICE_KEYS) {
      const exact = names.find((n) => n.toLowerCase() === cand.toLowerCase());
      if (exact && !isExcludedAmountColumn(exact, tempCols)) return exact;
    }
    return '';
  })();

  const dateColMeta = columns.find((c) => c.name === orderDate);
  const dateColumnType =
    dateColMeta &&
    (dateColMeta.format.includes('timestamp') ||
      dateColMeta.type.includes('timestamp') ||
      orderDate.toLowerCase().includes('created_at'))
      ? 'timestamp'
      : 'date_string';

  return {
    columns: {
      id,
      orderDate,
      cupCount,
      customerName,
      phone,
      orderTime,
      status,
      address,
      amount,
    },
    dateColumnType,
  };
}

/**
 * Inspects sample rows to automatically detect actual DB payment status strings.
 */
export function autoDetectStatusValues(
  rows: Record<string, unknown>[],
  statusCol: string,
  fallback: StatusValueMapping = DEFAULT_STATUS_VALUES
): StatusValueMapping {
  const result = { ...fallback };
  const seen = new Set<string>();
  for (const row of rows) {
    const val = row[statusCol];
    if (val != null && String(val).trim()) {
      seen.add(String(val).trim());
    }
  }
  for (const raw of seen) {
    const canonical = normalizeStatus(raw, fallback);
    result[canonical] = raw;
  }
  return result;
}

export interface FetchProgressInfo {
  loaded: number;
  total: number | null;
}

export interface FetchOrdersOptions {
  onProgress?: (info: FetchProgressInfo) => void;
  isCancelled?: () => boolean;
}

const SUPABASE_FETCH_BATCH_SIZE = 1000;
const SUPABASE_MAX_BATCHES = 500;

interface PaginatedQueryParams {
  client: SupabaseClient;
  config: SupabaseConnectionConfig;
  applyFilters: (query: ReturnType<ReturnType<SupabaseClient['from']>['select']>) => ReturnType<ReturnType<SupabaseClient['from']>['select']>;
  primaryOrderCol: string;
  primaryAscending: boolean;
  errorLabel: string;
  options?: FetchOrdersOptions;
}

async function fetchAllRowsPaginated({
  client,
  config,
  applyFilters,
  primaryOrderCol,
  primaryAscending,
  errorLabel,
  options,
}: PaginatedQueryParams): Promise<{ rows: Record<string, unknown>[]; cancelled: boolean }> {
  const { tableName, columns } = config;
  const idCol = columns.id || primaryOrderCol;

  const allRows: Record<string, unknown>[] = [];
  const seenIds = new Set<string>();
  let totalCount: number | null = null;
  let offset = 0;

  for (let batchIndex = 0; batchIndex < SUPABASE_MAX_BATCHES; batchIndex++) {
    if (options?.isCancelled?.()) {
      return { rows: [], cancelled: true };
    }

    const baseSelect =
      batchIndex === 0
        ? client.from(tableName).select('*', { count: 'exact' })
        : client.from(tableName).select('*');

    let query = applyFilters(baseSelect).order(primaryOrderCol, {
      ascending: primaryAscending,
    });
    if (idCol && idCol !== primaryOrderCol) {
      query = query.order(idCol, { ascending: true });
    }

    const { data, error, count } = await query.range(
      offset,
      offset + SUPABASE_FETCH_BATCH_SIZE - 1
    );

    if (options?.isCancelled?.()) {
      return { rows: [], cancelled: true };
    }

    if (error) {
      const progressNote =
        allRows.length > 0 ? ` (${allRows.length} data pertama sempat terbaca)` : '';
      throw new Error(`${errorLabel}${progressNote}: ${error.message}`);
    }

    if (batchIndex === 0 && typeof count === 'number') {
      totalCount = count;
    }

    const batch = (data ?? []) as Record<string, unknown>[];
    if (batch.length === 0) {
      break;
    }

    for (const row of batch) {
      const rawId = columns.id ? row[columns.id] : undefined;
      if (rawId !== undefined && rawId !== null && String(rawId) !== '') {
        const key = String(rawId);
        if (seenIds.has(key)) continue;
        seenIds.add(key);
      }
      allRows.push(row);
    }

    offset += batch.length;
    options?.onProgress?.({ loaded: allRows.length, total: totalCount });

    if (totalCount !== null) {
      if (offset >= totalCount) {
        break;
      }
    } else if (batch.length < SUPABASE_FETCH_BATCH_SIZE) {
      break;
    }
  }

  return { rows: allRows, cancelled: false };
}

export async function fetchOrdersByDate(
  client: SupabaseClient,
  config: SupabaseConnectionConfig,
  dateStr: string,
  options?: FetchOrdersOptions
): Promise<OrderRecord[]> {
  const { columns, dateColumnType } = config;
  const orderCol = columns.id || columns.orderDate;

  const { rows, cancelled } = await fetchAllRowsPaginated({
    client,
    config,
    applyFilters: (query) => {
      if (dateColumnType === 'timestamp') {
        const { startIso, endIso } = jakartaDateToUtcRange(dateStr);
        return query.gte(columns.orderDate, startIso).lte(columns.orderDate, endIso);
      }
      return query.eq(columns.orderDate, dateStr);
    },
    primaryOrderCol: orderCol,
    primaryAscending: true,
    errorLabel: 'Gagal memuat order',
    options,
  });

  if (cancelled) {
    return [];
  }

  const mapped = rows.map((row) => mapRowToOrder(row, config));

  return mapped.sort((a, b) => {
    const aMissing = !a.orderTime || a.orderTime === '-';
    const bMissing = !b.orderTime || b.orderTime === '-';
    if (aMissing && !bMissing) return 1;
    if (!aMissing && bMissing) return -1;
    const timeCmp = a.orderTime.localeCompare(b.orderTime);
    if (timeCmp !== 0) return timeCmp;
    return String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
  });
}

export async function fetchOrdersByDateRange(
  client: SupabaseClient,
  config: SupabaseConnectionConfig,
  startDate: string,
  endDate: string,
  options?: FetchOrdersOptions
): Promise<OrderRecord[]> {
  const { columns, dateColumnType } = config;

  const { rows, cancelled } = await fetchAllRowsPaginated({
    client,
    config,
    applyFilters: (query) => {
      if (dateColumnType === 'timestamp') {
        const startUtc = jakartaDateToUtcRange(startDate).startIso;
        const endUtc = jakartaDateToUtcRange(endDate).endIso;
        return query.gte(columns.orderDate, startUtc).lte(columns.orderDate, endUtc);
      }
      return query.gte(columns.orderDate, startDate).lte(columns.orderDate, endDate);
    },
    primaryOrderCol: columns.orderDate,
    primaryAscending: false,
    errorLabel: 'Gagal memuat rekap order',
    options,
  });

  if (cancelled) {
    return [];
  }

  return rows.map((row) => mapRowToOrder(row, config));
}

export async function fetchAllUnpaidOrders(
  client: SupabaseClient,
  config: SupabaseConnectionConfig,
  options?: FetchOrdersOptions
): Promise<OrderRecord[]> {
  const { columns } = config;

  const { rows, cancelled } = await fetchAllRowsPaginated({
    client,
    config,
    applyFilters: (query) => query,
    primaryOrderCol: columns.orderDate,
    primaryAscending: true,
    errorLabel: 'Gagal memuat pesanan belum bayar',
    options,
  });

  if (cancelled) {
    return [];
  }

  return rows
    .map((row) => mapRowToOrder(row, config))
    .filter((order) => order.status === 'Belum Bayar');
}

function isMissingColumnError(message: string, colName: string): boolean {
  const lower = message.toLowerCase();
  const target = colName.toLowerCase();
  return (
    (lower.includes('could not find') && lower.includes(`'${target}'`)) ||
    (lower.includes('column') && lower.includes(target) && lower.includes('does not exist'))
  );
}

export async function insertOrderToSupabase(
  client: SupabaseClient,
  config: SupabaseConnectionConfig,
  input: OrderFormInput
): Promise<OrderRecord> {
  const payload = mapInputToRow(input, config);
  let { data, error } = await client
    .from(config.tableName)
    .insert([payload])
    .select('*')
    .single();

  // If mapped optional amount column doesn't exist in table, retry without it
  if (
    error &&
    config.columns.amount &&
    config.columns.amount in payload &&
    isMissingColumnError(error.message, config.columns.amount)
  ) {
    const cleanPayload = { ...payload };
    delete cleanPayload[config.columns.amount];
    const retry = await client
      .from(config.tableName)
      .insert([cleanPayload])
      .select('*')
      .single();
    data = retry.data;
    error = retry.error;
  }

  // If mapped orderTime column (e.g. 'jam') doesn't exist in table, fallback to writing [Jam: ...] in 'notes'
  if (
    error &&
    config.columns.orderTime &&
    !isNotesColumnName(config.columns.orderTime) &&
    isMissingColumnError(error.message, config.columns.orderTime)
  ) {
    const fallbackPayload = { ...payload };
    delete fallbackPayload[config.columns.orderTime];
    if (
      config.columns.amount &&
      config.columns.amount in fallbackPayload &&
      isMissingColumnError(error.message, config.columns.amount)
    ) {
      delete fallbackPayload[config.columns.amount];
    }
    fallbackPayload.notes = mergeJamIntoNotes(input.orderTime, input.notes);
    const retry = await client
      .from(config.tableName)
      .insert([fallbackPayload])
      .select('*')
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new Error(`Gagal menyimpan order ke Supabase: ${error?.message || 'Tidak ada respons'}`);
  }

  return mapRowToOrder(data as Record<string, unknown>, config);
}

export async function updateOrderInSupabase(
  client: SupabaseClient,
  config: SupabaseConnectionConfig,
  id: string | number,
  input: OrderFormInput
): Promise<OrderRecord> {
  const payload = mapInputToRow(input, config);
  let { data, error } = await client
    .from(config.tableName)
    .update(payload)
    .eq(config.columns.id, id)
    .select('*')
    .single();

  // If mapped optional amount column doesn't exist in table, retry without it
  if (
    error &&
    config.columns.amount &&
    config.columns.amount in payload &&
    isMissingColumnError(error.message, config.columns.amount)
  ) {
    const cleanPayload = { ...payload };
    delete cleanPayload[config.columns.amount];
    const retry = await client
      .from(config.tableName)
      .update(cleanPayload)
      .eq(config.columns.id, id)
      .select('*')
      .single();
    data = retry.data;
    error = retry.error;
  }

  // If mapped orderTime column (e.g. 'jam') doesn't exist in table, preserve existing notes & update [Jam: ...] in 'notes'
  if (
    error &&
    config.columns.orderTime &&
    !isNotesColumnName(config.columns.orderTime) &&
    isMissingColumnError(error.message, config.columns.orderTime)
  ) {
    let baseNotes = input.notes;
    if (baseNotes === undefined) {
      const existing = await client
        .from(config.tableName)
        .select('notes')
        .eq(config.columns.id, id)
        .maybeSingle();
      baseNotes = (existing.data as { notes?: string } | null)?.notes;
    }
    const fallbackPayload = { ...payload };
    delete fallbackPayload[config.columns.orderTime];
    if (
      config.columns.amount &&
      config.columns.amount in fallbackPayload &&
      isMissingColumnError(error.message, config.columns.amount)
    ) {
      delete fallbackPayload[config.columns.amount];
    }
    fallbackPayload.notes = mergeJamIntoNotes(input.orderTime, baseNotes);
    const retry = await client
      .from(config.tableName)
      .update(fallbackPayload)
      .eq(config.columns.id, id)
      .select('*')
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new Error(`Gagal memperbarui order di Supabase: ${error?.message || 'Akses ditolak / data tidak ditemukan'}`);
  }

  return mapRowToOrder(data as Record<string, unknown>, config);
}

export async function updateOrderStatusInSupabase(
  client: SupabaseClient,
  config: SupabaseConnectionConfig,
  id: string | number,
  nextStatus: OrderStatus
): Promise<OrderRecord> {
  const statusVal = config.statusValues[nextStatus] || nextStatus;
  const { data, error } = await client
    .from(config.tableName)
    .update({ [config.columns.status]: statusVal })
    .eq(config.columns.id, id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Gagal memperbarui status bayar di Supabase: ${error?.message || 'Akses ditolak / data tidak ditemukan'}`);
  }

  return mapRowToOrder(data as Record<string, unknown>, config);
}

export async function deleteOrderFromSupabase(
  client: SupabaseClient,
  config: SupabaseConnectionConfig,
  id: string | number
): Promise<void> {
  const { error } = await client
    .from(config.tableName)
    .delete()
    .eq(config.columns.id, id);

  if (error) {
    throw new Error(`Gagal menghapus order dari Supabase: ${error.message}`);
  }
}

export async function signInSupabase(
  client: SupabaseClient,
  email: string,
  password: string
): Promise<Session | null> {
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) {
    throw new Error(`Login gagal: ${error.message}`);
  }
  return data.session;
}

export async function signOutSupabase(client: SupabaseClient): Promise<void> {
  const { error } = await client.auth.signOut();
  if (error) {
    throw new Error(`Logout gagal: ${error.message}`);
  }
}
