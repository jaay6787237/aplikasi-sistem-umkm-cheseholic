import { DirectOrder } from './orderManager';
import { formatRupiah } from './orderCalculator';

export interface ReceiptLineItem {
  label: string;
  subtotalText: string;
}

export interface ReceiptData {
  orderCode: string;
  outletName: string;
  createdAt: string;
  customerLabel: string;
  deliveryLabel: string;
  address?: string;
  paymentLabel: string;
  items: ReceiptLineItem[];
  totalQty: number;
  totalPriceText: string;
  statusLabel: string;
}

export function getReceiptFilename(orderCode: string): string {
  const safeCode = (orderCode || 'PESANAN')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '-');
  return `Struk-Cheeseholic-${safeCode}.png`;
}

export function buildReceiptData(order: DirectOrder): ReceiptData {
  const orderCode = (order.orderCode || order.id || 'CH-ORDER').trim();
  const deliveryLabel =
    order.deliveryMode === 'delivery' ? 'Antar dengan Ojol' : 'Ambil di Outlet';

  return {
    orderCode,
    outletName: order.outletName || 'Outlet Cheeseholic',
    createdAt: order.createdAt || 'Hari ini',
    customerLabel: `${order.customerName || 'Pelanggan Online'} (${order.customerPhone || '-'})`,
    deliveryLabel,
    address: order.deliveryMode === 'delivery' && order.address ? order.address : undefined,
    paymentLabel: `${order.paymentMethod || 'QRIS'} • ${order.paymentStatus || 'Menunggu Verifikasi'}`,
    items: (order.items || []).map((item) => ({
      label: `${item.qty}× ${item.productName}`,
      subtotalText: formatRupiah(item.subtotal),
    })),
    totalQty: order.totalQty || 0,
    totalPriceText: formatRupiah(order.totalPrice || 0),
    statusLabel: 'MENUNGGU VERIFIKASI OUTLET',
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0 || (words.length === 1 && !words[0])) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

export function renderReceiptToCanvas(order: DirectOrder): HTMLCanvasElement {
  const receipt = buildReceiptData(order);
  const width = 840;
  const paddingX = 56;
  const contentWidth = width - paddingX * 2;

  // Pre-measure wrapped lines using a scratch canvas
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Canvas 2D tidak didukung di browser ini.');
  }

  mCtx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
  const addressLines = receipt.address
    ? wrapTextLines(mCtx, receipt.address, contentWidth - 180)
    : [];

  // Calculate dynamic canvas height
  const headerHeight = 168;
  const codeBoxHeight = 178;
  const detailRowsCount = 5 + (addressLines.length > 0 ? 1 : 0);
  const detailRowHeight = 46;
  const extraAddressHeight = Math.max(0, addressLines.length - 1) * 30;
  const itemsHeight = Math.max(1, receipt.items.length) * 44 + 74;
  const totalHeight = 96;
  const footerHeight = 152;
  const height =
    headerHeight +
    40 +
    codeBoxHeight +
    36 +
    detailRowsCount * detailRowHeight +
    extraAddressHeight +
    28 +
    itemsHeight +
    totalHeight +
    footerHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal membuat konteks gambar struk.');
  }

  // Outer warm cream receipt card background
  ctx.fillStyle = '#FFFDF5';
  ctx.fillRect(0, 0, width, height);

  // Top Header Banner (#311309 with #FFCC00 bottom border)
  ctx.fillStyle = '#311309';
  ctx.fillRect(0, 0, width, headerHeight);
  ctx.fillStyle = '#FFCC00';
  ctx.fillRect(0, headerHeight - 8, width, 8);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFCC00';
  ctx.font = '900 42px "Outfit", system-ui, sans-serif';
  ctx.fillText('CHEESEHOLIC', width / 2, 68);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('BUKTI PEMESANAN RESMI', width / 2, 104);

  ctx.fillStyle = '#FDE68A';
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(receipt.statusLabel, width / 2, 136);

  // Order Code Card
  let y = headerHeight + 40;
  drawRoundedRect(ctx, paddingX, y, contentWidth, codeBoxHeight, 24);
  ctx.fillStyle = '#311309';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#FFCC00';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFCC00';
  ctx.font = '800 18px "Outfit", system-ui, sans-serif';
  ctx.fillText('KODE PESANAN ANDA', width / 2, y + 48);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 54px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(receipt.orderCode, width / 2, y + 114);

  ctx.fillStyle = '#FCD34D';
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Tunjukkan kode ini ke kasir ${receipt.outletName}`, width / 2, y + 152);

  y += codeBoxHeight + 42;

  // Order Metadata Rows
  const drawMetaRow = (label: string, value: string, valueColor = '#311309') => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6B4F43';
    ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(label, paddingX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = valueColor;
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(value, width - paddingX, y);
    y += detailRowHeight;
  };

  drawMetaRow('Cabang Tujuan', receipt.outletName);
  drawMetaRow('Waktu Pesan', receipt.createdAt);
  drawMetaRow('Pemesan', receipt.customerLabel);
  drawMetaRow('Pengambilan', receipt.deliveryLabel);
  if (addressLines.length > 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6B4F43';
    ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Alamat Antar', paddingX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#311309';
    ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
    addressLines.forEach((line, idx) => {
      ctx.fillText(line, width - paddingX, y + idx * 30);
    });
    y += detailRowHeight + extraAddressHeight;
  }
  drawMetaRow('Pembayaran', receipt.paymentLabel, '#047857');

  // Dashed divider
  y += 4;
  ctx.save();
  ctx.strokeStyle = 'rgba(49, 19, 9, 0.22)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(paddingX, y);
  ctx.lineTo(width - paddingX, y);
  ctx.stroke();
  ctx.restore();
  y += 40;

  // Menu Items Section
  ctx.textAlign = 'left';
  ctx.fillStyle = '#311309';
  ctx.font = '800 22px "Outfit", system-ui, sans-serif';
  ctx.fillText(`RINCIAN MENU (${receipt.totalQty} BOX)`, paddingX, y);
  y += 42;

  for (const item of receipt.items) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4B3228';
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(item.label, paddingX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#311309';
    ctx.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(item.subtotalText, width - paddingX, y);
    y += 44;
  }

  // Total Bar
  y += 8;
  drawRoundedRect(ctx, paddingX, y, contentWidth, 72, 16);
  ctx.fillStyle = '#FFF3C4';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#FFCC00';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#311309';
  ctx.font = '900 26px "Outfit", system-ui, sans-serif';
  ctx.fillText('TOTAL BAYAR', paddingX + 24, y + 45);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#EA580C';
  ctx.font = '900 30px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(receipt.totalPriceText, width - paddingX - 24, y + 46);

  // Footer Branding
  y += 120;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6B4F43';
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Simpan struk ini sebagai bukti sah pengambilan/pengantaran pesanan.', width / 2, y);
  ctx.fillStyle = '#8C6E60';
  ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Halal Indonesia ID18110036353041225 • Cheeseholic Bandar Lampung', width / 2, y + 32);

  return canvas;
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Gagal mengonversi struk ke file gambar PNG.'));
    }, 'image/png');
  });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveReceiptToGallery(
  order: DirectOrder
): Promise<{ method: 'share' | 'download'; filename: string }> {
  const filename = getReceiptFilename(order.orderCode || order.id);
  const canvas = renderReceiptToCanvas(order);
  const blob = await canvasToPngBlob(canvas);

  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  if (
    isTouchDevice &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Struk Cheeseholic ${order.orderCode || order.id}`,
          text: `Bukti pemesanan Cheeseholic (${order.outletName})`,
        });
        return { method: 'share', filename };
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { method: 'share', filename };
      }
      // Fall through to standard image download
    }
  }

  triggerBlobDownload(blob, filename);
  return { method: 'download', filename };
}
