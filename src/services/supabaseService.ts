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
  jakartaDateToUtcRange,
  normalizeTime24,
} from '../utils/dateUtils';

const CONFIG_STORAGE_KEY = 'fc_supabase_connection_config_v1';
const LOGO_STORAGE_KEY = 'fc_custom_brand_logo_v1';

export const DEFAULT_COLUMNS: ColumnMapping = {
  id: 'id',
  orderDate: 'tanggal',
  cupCount: 'jumlah_cup',
  customerName: 'nama',
  phone: 'no_kontak',
  orderTime: 'jam',
  status: 'status',
  address: 'alamat',
};

export const DEFAULT_STATUS_VALUES: StatusValueMapping = {
  Baru: 'Baru',
  Diproses: 'Diproses',
  Selesai: 'Selesai',
  Batal: 'Batal',
};

export function getDefaultConfig(): SupabaseConnectionConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';

  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConnectionConfig>;
      return {
        url: parsed.url || envUrl,
        anonKey: parsed.anonKey || envKey,
        tableName: parsed.tableName || 'orders',
        dateColumnType: parsed.dateColumnType || 'date_string',
        columns: { ...DEFAULT_COLUMNS, ...(parsed.columns || {}) },
        statusValues: { ...DEFAULT_STATUS_VALUES, ...(parsed.statusValues || {}) },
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
 * Normalizes any status value from existing WebApp Admin DB into canonical status.
 */
export function normalizeStatus(
  rawValue: unknown,
  statusValues: StatusValueMapping
): OrderStatus {
  const raw = String(rawValue ?? '').trim();
  const lower = raw.toLowerCase();

  if (lower === statusValues.Baru.toLowerCase()) return 'Baru';
  if (lower === statusValues.Diproses.toLowerCase()) return 'Diproses';
  if (lower === statusValues.Selesai.toLowerCase()) return 'Selesai';
  if (lower === statusValues.Batal.toLowerCase()) return 'Batal';

  if (['baru', 'new', 'open', 'masuk', 'antri', 'menunggu'].includes(lower)) return 'Baru';
  if (['proses', 'diproses', 'processing', 'in_progress', 'on_process', 'dikirim'].includes(lower)) {
    return 'Diproses';
  }
  if (['selesai', 'done', 'completed', 'complete', 'terkirim', 'lunas'].includes(lower)) {
    return 'Selesai';
  }
  if (['batal', 'dibatalkan', 'cancel', 'canceled', 'cancelled'].includes(lower)) {
    return 'Batal';
  }

  return 'Baru';
}

function mapRowToOrder(
  row: Record<string, unknown>,
  config: SupabaseConnectionConfig
): OrderRecord {
  const cols = config.columns;
  const rawId = row[cols.id];
  const rawDate = row[cols.orderDate];
  const rawTime = cols.orderTime ? row[cols.orderTime] : rawDate;
  const rawCup = row[cols.cupCount];
  const rawName = row[cols.customerName];
  const rawPhone = row[cols.phone];
  const rawStatus = row[cols.status];
  const rawAddress = row[cols.address];

  const cupNum = Number(rawCup);

  return {
    id: (rawId as string | number) ?? '',
    orderDate: extractJakartaDate(rawDate),
    cupCount: Number.isFinite(cupNum) ? cupNum : 0,
    customerName: String(rawName ?? ''),
    phone: rawPhone != null ? String(rawPhone) : '',
    orderTime: normalizeTime24(rawTime || rawDate),
    status: normalizeStatus(rawStatus, config.statusValues),
    rawStatus: rawStatus != null ? String(rawStatus) : undefined,
    address: rawAddress != null ? String(rawAddress) : '',
    createdAt: cols.createdAt && row[cols.createdAt] ? String(row[cols.createdAt]) : undefined,
  };
}

function mapInputToRow(
  input: OrderFormInput,
  config: SupabaseConnectionConfig,
  isInsert: boolean
): Record<string, unknown> {
  const cols = config.columns;
  const payload: Record<string, unknown> = {};

  if (config.dateColumnType === 'timestamp') {
    const timePart = /^\d{2}:\d{2}$/.test(input.orderTime) ? `${input.orderTime}:00` : '09:00:00';
    payload[cols.orderDate] = new Date(`${input.orderDate}T${timePart}+07:00`).toISOString();
  } else {
    payload[cols.orderDate] = input.orderDate;
  }

  payload[cols.cupCount] = Math.max(1, Math.floor(Number(input.cupCount) || 1));
  payload[cols.customerName] = input.customerName.trim();
  payload[cols.phone] = input.phone.trim();

  if (cols.orderTime && cols.orderTime !== cols.orderDate) {
    payload[cols.orderTime] = input.orderTime;
  }

  payload[cols.status] = config.statusValues[input.status] || input.status;
  payload[cols.address] = input.address.trim();

  if (isInsert && cols.createdAt && cols.createdAt !== cols.orderDate) {
    // Only set if column is mapped separately and not server-defaulted? Actually avoid overriding DB default created_at unless needed.
  }

  return payload;
}

function inferColumnsFromRow(
  row: Record<string, unknown>
): Array<{ name: string; format: string; type: string }> {
  return Object.entries(row).map(([name, val]) => {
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
      if (/^\d{4}-\d{2}-\d{2}T/.test(val)) {
        return { name, format: 'timestamp with time zone', type: 'string' };
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
        return { name, format: 'date', type: 'string' };
      }
      return { name, format: 'text', type: 'string' };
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

  // 1. Try OpenAPI introspection first (works on standard legacy anon keys)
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

  // 2. Fallback: probe tables directly using Supabase client (works with sb_publishable_* & restricted OpenAPI)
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
    const { data, error } = await client.from(candidate).select('*').limit(3);
    if (!error) {
      const rows = (data ?? []) as Record<string, unknown>[];
      const columns = rows.length > 0 ? inferColumnsFromRow(rows[0]) : [];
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
  const { data, error } = await client.from(tableName).select('*').limit(3);
  if (error) {
    throw new Error(`Tidak bisa membaca tabel "${tableName}": ${error.message}`);
  }
  return (data ?? []) as Record<string, unknown>[];
}

/**
 * Heuristic column mapper based on inspected column names.
 */
export function autoDetectColumnMapping(
  columns: Array<{ name: string; format: string; type: string }>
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
  const orderTime = findCol(
    ['jam', 'jam_order', 'order_time', 'waktu', 'time'],
    orderDate
  );
  const status = findCol(['status', 'status_order', 'state'], 'status');
  const address = findCol(['alamat', 'address', 'alamat_pengiriman', 'lokasi'], 'alamat');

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
    },
    dateColumnType,
  };
}

export async function fetchOrdersByDate(
  client: SupabaseClient,
  config: SupabaseConnectionConfig,
  dateStr: string
): Promise<OrderRecord[]> {
  const { tableName, columns, dateColumnType } = config;
  let query = client.from(tableName).select('*');

  if (dateColumnType === 'timestamp') {
    const { startIso, endIso } = jakartaDateToUtcRange(dateStr);
    query = query.gte(columns.orderDate, startIso).lte(columns.orderDate, endIso);
  } else {
    query = query.eq(columns.orderDate, dateStr);
  }

  const orderCol = columns.orderTime || columns.id;
  const { data, error } = await query.order(orderCol, { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat order: ${error.message}`);
  }

  const mapped = ((data ?? []) as Record<string, unknown>[]).map((row) =>
    mapRowToOrder(row, config)
  );

  // Secondary sort by orderTime then id for deterministic numbering
  return mapped.sort((a, b) => {
    const timeCmp = a.orderTime.localeCompare(b.orderTime);
    if (timeCmp !== 0) return timeCmp;
    return String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
  });
}

export async function fetchOrdersByDateRange(
  client: SupabaseClient,
  config: SupabaseConnectionConfig,
  startDate: string,
  endDate: string
): Promise<OrderRecord[]> {
  const { tableName, columns, dateColumnType } = config;
  let query = client.from(tableName).select('*');

  if (dateColumnType === 'timestamp') {
    const startUtc = jakartaDateToUtcRange(startDate).startIso;
    const endUtc = jakartaDateToUtcRange(endDate).endIso;
    query = query.gte(columns.orderDate, startUtc).lte(columns.orderDate, endUtc);
  } else {
    query = query.gte(columns.orderDate, startDate).lte(columns.orderDate, endDate);
  }

  const { data, error } = await query.order(columns.orderDate, { ascending: false });
  if (error) {
    throw new Error(`Gagal memuat rekap order: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).map((row) =>
    mapRowToOrder(row, config)
  );
}

export async function insertOrderToSupabase(
  client: SupabaseClient,
  config: SupabaseConnectionConfig,
  input: OrderFormInput
): Promise<OrderRecord> {
  const payload = mapInputToRow(input, config, true);
  const { data, error } = await client
    .from(config.tableName)
    .insert([payload])
    .select('*')
    .single();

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
  const payload = mapInputToRow(input, config, false);
  const { data, error } = await client
    .from(config.tableName)
    .update(payload)
    .eq(config.columns.id, id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Gagal memperbarui order di Supabase: ${error?.message || 'Akses ditolak / data tidak ditemukan'}`);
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
