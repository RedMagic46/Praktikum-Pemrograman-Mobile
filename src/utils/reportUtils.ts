import { Transaction } from '../types/cashier';
import { formatCurrency } from './cashierUtils';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildSalesReportCsv(transactions: Transaction[]): string {
  const header = [
    'No. Faktur',
    'Waktu',
    'Cabang',
    'Kasir',
    'Pelanggan',
    'Meja',
    'Metode',
    'Status',
    'Subtotal',
    'Diskon',
    'Kode Promo',
    'PPN',
    'Total',
  ].join(',');

  const rows = transactions.map((tx) =>
    [
      escapeCsvCell(tx.invoiceNumber),
      escapeCsvCell(tx.date),
      escapeCsvCell(tx.branchName ?? '-'),
      escapeCsvCell(tx.cashierName),
      escapeCsvCell(tx.customerName ?? ''),
      escapeCsvCell(tx.tableNumber ?? ''),
      escapeCsvCell(tx.paymentMethod),
      escapeCsvCell(tx.status ?? 'PAID'),
      escapeCsvCell(tx.subtotal),
      escapeCsvCell(tx.discountAmount ?? 0),
      escapeCsvCell(tx.promoCode ?? ''),
      escapeCsvCell(tx.tax),
      escapeCsvCell(tx.total),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

export function buildSalesReportHtml(
  transactions: Transaction[],
  scopeLabel: string
): string {
  const paidTx = transactions.filter((t) => t.status !== 'VOIDED');
  const totalRevenue = paidTx.reduce((sum, t) => sum + t.total, 0);
  const totalDiscount = paidTx.reduce((sum, t) => sum + (t.discountAmount ?? 0), 0);

  const tableRows = transactions
    .map(
      (tx) => `
        <tr class="${tx.status === 'VOIDED' ? 'voided' : ''}">
          <td>${escapeHtml(tx.invoiceNumber)}</td>
          <td>${escapeHtml(tx.date)}</td>
          <td>${escapeHtml(tx.branchName ?? '-')}</td>
          <td>${escapeHtml(tx.cashierName)}</td>
          <td>${escapeHtml(tx.paymentMethod)}</td>
          <td>${escapeHtml(tx.status ?? 'PAID')}</td>
          <td class="num">${escapeHtml(formatCurrency(tx.discountAmount ?? 0))}</td>
          <td class="num">${escapeHtml(formatCurrency(tx.total))}</td>
        </tr>
      `
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 24px; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    .sub { color: #64748b; font-size: 12px; margin-bottom: 16px; }
    .summary { display: flex; gap: 16px; margin-bottom: 18px; }
    .card { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
    .card-label { font-size: 11px; color: #64748b; }
    .card-val { font-size: 18px; font-weight: 800; margin-top: 4px; color: #059669; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    .num { text-align: right; white-space: nowrap; }
    .voided td { color: #94a3b8; text-decoration: line-through; }
  </style>
</head>
<body>
  <h1>Laporan Penjualan KasirKu</h1>
  <div class="sub">Cakupan: ${escapeHtml(scopeLabel)} · Dicetak: ${escapeHtml(new Date().toLocaleString('id-ID'))}</div>
  <div class="summary">
    <div class="card">
      <div class="card-label">Total Omzet (Lunas)</div>
      <div class="card-val">${escapeHtml(formatCurrency(totalRevenue))}</div>
    </div>
    <div class="card">
      <div class="card-label">Transaksi Lunas</div>
      <div class="card-val">${paidTx.length}</div>
    </div>
    <div class="card">
      <div class="card-label">Total Diskon Promo</div>
      <div class="card-val">${escapeHtml(formatCurrency(totalDiscount))}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Faktur</th>
        <th>Waktu</th>
        <th>Cabang</th>
        <th>Kasir</th>
        <th>Metode</th>
        <th>Status</th>
        <th class="num">Diskon</th>
        <th class="num">Total</th>
      </tr>
    </thead>
    <tbody>${tableRows}</tbody>
  </table>
</body>
</html>`;
}
