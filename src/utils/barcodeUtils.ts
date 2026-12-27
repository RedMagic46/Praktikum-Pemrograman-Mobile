import { Product } from '../types/cashier';
import { formatCurrency } from './cashierUtils';

/**
 * Pure TypeScript Code 128 (Subset B) SVG barcode generator.
 * Works inside Expo Go (rendered via expo-print PDF or WebView) with zero native deps.
 */
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

const START_CODE_B = 104;
const STOP_CODE = 106;

function encodeCode128B(rawText: string): number[] {
  const sanitized = rawText.trim().replace(/[^\x20-\x7E]/g, '');
  const text = sanitized || '000000';
  const codes: number[] = [START_CODE_B];
  let checksum = START_CODE_B;

  for (let i = 0; i < text.length; i++) {
    const charCode = text.charCodeAt(i) - 32;
    codes.push(charCode);
    checksum += charCode * (i + 1);
  }

  codes.push(checksum % 103);
  codes.push(STOP_CODE);
  return codes;
}

export interface BarcodeBar {
  isBar: boolean;
  units: number;
}

export function getCode128Bars(value: string): BarcodeBar[] {
  const codes = encodeCode128B(value);
  let pattern = '';
  for (const code of codes) {
    pattern += CODE128_PATTERNS[code] ?? '';
  }

  const bars: BarcodeBar[] = [];
  for (let i = 0; i < pattern.length; i++) {
    bars.push({
      isBar: i % 2 === 0,
      units: Number(pattern[i]),
    });
  }
  return bars;
}

export function generateCode128Svg(
  value: string,
  options?: { height?: number; barWidth?: number; quietZone?: number }
): string {
  const height = options?.height ?? 80;
  const barWidth = options?.barWidth ?? 2;
  const quietZone = options?.quietZone ?? barWidth * 12;

  const codes = encodeCode128B(value);
  let pattern = '';
  for (const code of codes) {
    pattern += CODE128_PATTERNS[code] ?? '';
  }

  let x = quietZone;
  const rects: string[] = [];

  for (let i = 0; i < pattern.length; i++) {
    const width = Number(pattern[i]) * barWidth;
    if (i % 2 === 0) {
      rects.push(
        `<rect x="${x}" y="0" width="${width}" height="${height}" fill="#000000" />`
      );
    }
    x += width;
  }

  const totalWidth = x + quietZone;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${height}" width="${totalWidth}" height="${height}" shape-rendering="crispEdges" style="max-width:100%;height:auto;background:#ffffff;display:block;margin:0 auto;">` +
    `<rect x="0" y="0" width="${totalWidth}" height="${height}" fill="#ffffff" />` +
    `${rects.join('')}</svg>`;
}

export function generateBarcodeDataUri(
  value: string,
  options?: { height?: number; barWidth?: number; quietZone?: number }
): string {
  const svg = generateCode128Svg(value, options);
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function generateBarcodeValue(productId?: number): string {
  const idPart = (productId ?? Math.floor(Math.random() * 9999))
    .toString()
    .padStart(4, '0')
    .slice(-4);
  const randPart = Math.floor(10000 + Math.random() * 89999).toString();
  // Prefix 899 (Indonesia) + 4 digit ID + 5 digit acak = 12 digit (Code 128 friendly)
  return `899${idPart}${randPart}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildBarcodePreviewHtml(product: Product): string {
  const code = product.barcode?.trim() ?? '';
  const svg = generateCode128Svg(code, { height: 84, barWidth: 2, quietZone: 24 });
  return `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
      body {
        margin: 0;
        padding: 12px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        background: #ffffff;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      .code {
        margin-top: 6px;
        font-family: monospace;
        font-size: 14px;
        letter-spacing: 2px;
        font-weight: 700;
        color: #0f172a;
      }
    </style>
  </head>
  <body>
    ${svg}
    <div class="code">${escapeHtml(code)}</div>
  </body>
</html>`;
}

export function buildBarcodeLabelsPrintHtml(products: Product[]): string {
  const cards = products
    .filter((p) => Boolean(p.barcode?.trim()))
    .map((product) => {
      const code = product.barcode!.trim();
      const svg = generateCode128Svg(code, { height: 72, barWidth: 2, quietZone: 24 });
      return `
        <div class="label-card">
          <div class="product-name">${escapeHtml(product.name)}</div>
          <div class="product-price">${escapeHtml(formatCurrency(product.price))}</div>
          <div class="barcode-wrap">${svg}</div>
          <div class="barcode-text">${escapeHtml(code)}</div>
        </div>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <title>Label Barcode KasirKu</title>
    <style>
      @page { margin: 12mm; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color: #0f172a;
        margin: 0;
        padding: 0;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
      }
      .label-card {
        border: 1px dashed #64748b;
        border-radius: 8px;
        padding: 12px;
        text-align: center;
        page-break-inside: avoid;
      }
      .product-name {
        font-size: 13px;
        font-weight: 700;
        margin-bottom: 2px;
      }
      .product-price {
        font-size: 12px;
        color: #059669;
        font-weight: 700;
        margin-bottom: 8px;
      }
      .barcode-wrap {
        max-width: 240px;
        margin: 0 auto;
      }
      .barcode-text {
        font-family: monospace;
        font-size: 12px;
        letter-spacing: 2px;
        margin-top: 4px;
      }
    </style>
  </head>
  <body>
    <div class="grid">${cards}</div>
  </body>
</html>`;
}
