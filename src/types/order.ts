export type OrderStatus = 'Belum Bayar' | 'DP' | 'Lunas' | 'Batal';

export interface OrderRecord {
  /** Primary key from Supabase (or temporary session id when local preview is active) */
  id: string | number;
  /** Date string YYYY-MM-DD in Asia/Jakarta */
  orderDate: string;
  /** Number of cups */
  cupCount: number;
  /** Customer name */
  customerName: string;
  /** Phone number stored as string to preserve leading zeros */
  phone: string;
  /** Time in 24-hour HH:mm format */
  orderTime: string;
  /** Canonical payment status */
  status: OrderStatus;
  /** Raw payment status value from database */
  rawStatus?: string;
  /** Multi-line delivery address */
  address: string;
  /** Optional order total amount in Rupiah */
  amount?: number;
  /** Optional raw notes / packaging metadata */
  notes?: string;
  /** Optional timestamp metadata */
  createdAt?: string;
}

export interface OrderFormInput {
  orderDate: string;
  cupCount: number;
  customerName: string;
  phone: string;
  orderTime: string;
  status: OrderStatus;
  address: string;
  amount?: number;
  notes?: string;
}

export interface ColumnMapping {
  id: string;
  orderDate: string;
  cupCount: string;
  customerName: string;
  phone: string;
  orderTime: string;
  status: string;
  address: string;
  amount?: string;
  createdAt?: string;
}

export interface StatusValueMapping {
  'Belum Bayar': string;
  DP: string;
  Lunas: string;
  Batal: string;
}

export interface SupabaseConnectionConfig {
  url: string;
  anonKey: string;
  tableName: string;
  dateColumnType: 'date_string' | 'timestamp';
  columns: ColumnMapping;
  statusValues: StatusValueMapping;
}

export interface InspectedTableInfo {
  tableName: string;
  columns: Array<{
    name: string;
    format: string;
    type: string;
  }>;
  sampleRows: Record<string, unknown>[];
}

export interface DailyRecapItem {
  date: string;
  totalOrders: number;
  totalCups: number;
  belumBayarCount: number;
  belumBayarAmount: number;
  dpCount: number;
  dpAmount: number;
  lunasCount: number;
  lunasAmount: number;
  batalCount: number;
  batalAmount: number;
}
