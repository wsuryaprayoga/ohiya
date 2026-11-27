// A scannable, non-payment QR for the explicitly requested subscription demo.
const fs = require('node:fs');
const path = require('node:path');
const qrcode = require('qrcode-generator');
const qr = qrcode(0, 'M');
qr.addData('OHIYA DEMO | BUKAN PEMBAYARAN | JANGAN TRANSFER | SIMULASI IDR 30000 PER BULAN');
qr.make();
fs.writeFileSync(
  path.join(__dirname, '../assets/photos/duta-payment-demo.svg'),
  qr.createSvgTag({ cellSize: 5, margin: 20, scalable: true }),
);
