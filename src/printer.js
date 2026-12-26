const net = require('net');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const db = require('./db');

const TICKETS_DIR = path.join(__dirname, '..', 'data', 'tickets');

function ensureTicketsDir() {
  if (!fs.existsSync(TICKETS_DIR)) fs.mkdirSync(TICKETS_DIR, { recursive: true });
}

function padLine(left, right, width = 42) {
  const l = String(left);
  const r = String(right);
  const space = Math.max(1, width - l.length - r.length);
  return l + ' '.repeat(space) + r;
}

function centerText(text, width = 42) {
  const t = String(text);
  const pad = Math.max(0, Math.floor((width - t.length) / 2));
  return ' '.repeat(pad) + t;
}

function buildPlainTicket(order, driverScanUrl, width = 42) {
  const sep = '='.repeat(width);
  const dash = '-'.repeat(width);
  const created = new Date(order.createdAt).toLocaleString('fr-FR');
  const lines = [
    sep,
    centerText('***   W S   ***', width),
    centerText(order.restaurantName.replace(/[^\x20-\x7EÀ-ÿ]/g, '').trim().toUpperCase() || 'ORIGINAL S', width),
    sep,
    '',
    centerText(`COMMANDE  ${order.orderNumber}`, width),
    order.scheduledFor
      ? centerText(`PLANIFIEE : ${new Date(order.scheduledFor).toLocaleString('fr-FR')}`, width)
      : centerText('PREPARATION IMMEDIATE', width),
    '',
    dash,
    padLine('DATE:', created, width),
    padLine('CLIENT:', order.customerName, width),
    padLine('TEL:', order.customerPhone, width),
    `ADRESSE: ${order.address}`,
    order.addressDetails ? `INFO: ${order.addressDetails}` : null,
    dash,
    padLine('QTE  ARTICLE', 'PRIX', width),
    dash
  ].filter(Boolean);

  for (const item of order.items) {
    const cleanName = item.name.replace(/[^\x20-\x7EÀ-ÿ]/g, '').trim();
    const priceStr = (Number(item.price) * Number(item.qty)).toFixed(2) + ' EUR';
    const label = `${item.qty}x ${cleanName}`;
    lines.push(padLine(label.slice(0, Math.max(10, width - priceStr.length - 1)), priceStr, width));
    if (item.instructions) {
      lines.push(`   >> ${item.instructions.toUpperCase()}`);
    }
  }

  if (order.generalNotes) {
    lines.push(dash);
    lines.push(`NOTE CLIENT: ${order.generalNotes}`);
  }

  const isCash = order.paymentStatus === 'CASH_ON_DELIVERY' || order.paymentChannel === 'cash';
  lines.push(dash);
  lines.push(padLine('SOUS-TOTAL', `${Number(order.subtotal).toFixed(2)} EUR`, width));
  lines.push(padLine('LIVRAISON', `${Number(order.deliveryFee).toFixed(2)} EUR`, width));
  if (isCash) {
    lines.push(padLine('A ENCAISSER ESPECES', `${Number(order.total).toFixed(2)} EUR`, width));
    if (Number(order.cashClientBill) > Number(order.total)) {
      lines.push(padLine('BILLET CLIENT', `${Number(order.cashClientBill).toFixed(2)} EUR`, width));
      lines.push(padLine('MONNAIE A PREVOIR', `${Number(order.cashChangeToPrepare || 0).toFixed(2)} EUR`, width));
    } else {
      lines.push(centerText('MONNAIE : COMPTE EXACT', width));
    }
    lines.push(sep);
    lines.push(centerText(`*** QR ESPECES CERTIFIE : ${Number(order.total).toFixed(2)} EUR ***`, width));
    if (order.cashQrSeal) lines.push(centerText(`SCEAU ANTI-VOL : ${order.cashQrSeal}`, width));
    lines.push(centerText('LIVREUR : SCANNER QR + PIN CLIENT', width));
  } else {
    lines.push(padLine('TOTAL DEJA PAYE', `${Number(order.total).toFixed(2)} EUR`, width));
    lines.push(sep);
    lines.push(centerText('*** QR PAYE EN LIGNE : 0.00 EUR ***', width));
    if (order.cashQrSeal) lines.push(centerText(`SCEAU : ${order.cashQrSeal}`, width));
    lines.push(centerText('LIVREUR : SCANNER CE QR POUR GPS', width));
  }
  lines.push(sep);
  return lines.join('\n');
}

// Commande ESC/POS native GS ( k pour imprimer un VRAI QR Code sur imprimante thermique
function buildEscPosQr(data) {
  const payload = Buffer.from(String(data), 'utf8');
  const len = payload.length + 3;
  const pL = len & 0xff;
  const pH = (len >> 8) & 0xff;
  return Buffer.concat([
    Buffer.from([0x1b, 0x61, 0x01]), // Center
    Buffer.from([0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]), // Model 2
    Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x06]),       // Module size 6
    Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31]),       // Error correction M
    Buffer.from([0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30]),           // Store QR data
    payload,
    Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30]),       // Print QR
    Buffer.from('\n\n\n', 'latin1')
  ]);
}

function buildEscPosBuffer(order, driverScanUrl, width = 42) {
  const ESC = 0x1b;
  const GS = 0x1d;
  const chunks = [
    Buffer.from([ESC, 0x40]),         // Init
    Buffer.from([ESC, 0x74, 0x10]),   // Codepage WPC1252 (accents français)
    Buffer.from([ESC, 0x61, 0x01]),   // Center
    Buffer.from([GS, 0x21, 0x11]),    // Double height/width
    Buffer.from('WS\n', 'latin1'),
    Buffer.from([GS, 0x21, 0x00]),    // Normal
    Buffer.from([ESC, 0x61, 0x00]),   // Left
    Buffer.from(buildPlainTicket(order, driverScanUrl, width) + '\n', 'latin1'),
    driverScanUrl ? buildEscPosQr(driverScanUrl) : Buffer.from('\n\n\n', 'latin1'),
    Buffer.from([GS, 0x56, 0x41, 0x03]) // Partial cut
  ];
  return Buffer.concat(chunks);
}

function sendToNetworkPrinter(host, port, buffer) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    socket.setTimeout(3500);
    socket.connect(port, host, () => {
      socket.write(buffer, () => {
        socket.end();
        resolve({ printed: true, mode: 'network', host, port });
      });
    });
    socket.on('timeout', () => { socket.destroy(); reject(new Error(`Timeout imprimante ${host}:${port}`)); });
    socket.on('error', reject);
  });
}

async function printKitchenTicket(order, driverScanUrl) {
  const store = await db.getStore();
  const settings = store.printer || { mode: 'browser_auto', paperWidth: 42 };
  const width = settings.paperWidth || 42;
  const plainText = buildPlainTicket(order, driverScanUrl, width);
  let ticketFile = null;
  try {
    ensureTicketsDir();
    ticketFile = path.join(TICKETS_DIR, `${order.orderNumber}.txt`);
    fs.writeFileSync(ticketFile, plainText, 'utf8');
  } catch {}

  let result = { printed: true, mode: settings.mode, ticketFile };

  if (settings.mode === 'network' && settings.host) {
    try {
      const escpos = buildEscPosBuffer(order, driverScanUrl, width);
      result = await sendToNetworkPrinter(settings.host, Number(settings.port) || 9100, escpos);
    } catch (err) {
      result = { printed: false, mode: 'network', error: err.message, ticketFile };
    }
  } else if (settings.mode === 'windows' && settings.windowsPrinterName) {
    try {
      await new Promise((resolve, reject) => {
        execFile('notepad.exe', ['/pt', ticketFile, settings.windowsPrinterName], { timeout: 8000 }, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
      result = { printed: true, mode: 'windows', printer: settings.windowsPrinterName, ticketFile };
    } catch (err) {
      result = { printed: false, mode: 'windows', error: err.message, ticketFile };
    }
  }

  // Ne marque imprimé QUE si l'impression a réellement réussi
  if (result.printed) {
    await db.updateOrderFields(order.id, { printed: true, printedAt: new Date().toISOString() });
  }
  return result;
}

module.exports = { buildPlainTicket, printKitchenTicket };
