import { DailyRecapItem, OrderRecord } from '../types/order';
import { formatIndonesianDate, formatIndonesianDay } from './dateUtils';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports daily orders to Excel-compatible CSV (UTF-8 BOM, preserving leading zeros on phone numbers).
 */
export function exportDailyOrdersToCsv(dateStr: string, orders: OrderRecord[]): void {
  const headers = [
    'Nomor',
    'Tanggal',
    'Jumlah Order (Cup)',
    'Nama Pelanggan',
    'Nomor Kontak',
    'Jam',
    'Status',
    'Alamat',
    'ID Referensi',
  ];

  const rows = orders.map((order, idx) => [
    idx + 1,
    order.orderDate,
    order.cupCount,
    order.customerName,
    // Excel formula syntax preserves leading zero cleanly when opened in Excel
    `="${order.phone.replace(/"/g, '')}"`,
    order.orderTime,
    order.status,
    order.address.replace(/\r?\n/g, ' | '),
    order.id,
  ]);

  const totalCups = orders.reduce((acc, o) => acc + (Number(o.cupCount) || 0), 0);
  const summaryRow = ['', '', totalCups, `Total Order: ${orders.length}`, '', '', '', '', ''];

  const titleLines = [
    `FRESH COCONUT - BUKU LAPORAN ORDER HARIAN`,
    `Tanggal: ${formatIndonesianDay(dateStr)}, ${formatIndonesianDate(dateStr)}`,
    '',
  ];

  const csvBody = [
    ...titleLines,
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    summaryRow.map(escapeCsvCell).join(','),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `FreshCoconut-Order-${dateStr}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exports multi-day recap summary to CSV.
 */
export function exportRecapToCsv(recaps: DailyRecapItem[], startDate: string, endDate: string): void {
  const headers = [
    'Tanggal',
    'Hari',
    'Total Pesanan',
    'Total Cup',
    'Baru',
    'Diproses',
    'Selesai',
    'Batal',
  ];

  const rows = recaps.map((r) => [
    r.date,
    formatIndonesianDay(r.date),
    r.totalOrders,
    r.totalCups,
    r.baruCount,
    r.diprosesCount,
    r.selesaiCount,
    r.batalCount,
  ]);

  const csvBody = [
    `FRESH COCONUT - REKAP ORDER (${startDate} s/d ${endDate})`,
    '',
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `FreshCoconut-Rekap-${startDate}-sd-${endDate}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
