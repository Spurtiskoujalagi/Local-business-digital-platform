const crypto = require('crypto');
const QRCode = require('qrcode');

function isRazorpayConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function isRazorpayTestMode() {
  return String(process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_');
}

function buildUpiUri({ upiId, payeeName, amount, paymentRef, note }) {
  const params = new URLSearchParams({
    pa: upiId,
    pn: payeeName || 'LocalBiz Merchant',
    am: Number(amount).toFixed(2),
    cu: 'INR',
    tr: paymentRef,
    tn: note || `LocalBiz Payment ${paymentRef}`
  });
  return `upi://pay?${params.toString()}`;
}

async function generateQrDataUrl(upiUri) {
  return QRCode.toDataURL(upiUri, {
    width: 240,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });
}

async function createRazorpayOrder({ amount, receipt }) {
  if (!isRazorpayConfigured()) {
    throw Object.assign(
      new Error('Razorpay test/live keys are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.'),
      { statusCode: 503 }
    );
  }
  const credentials = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      amount: Math.round(Number(amount) * 100),
      currency: 'INR',
      receipt
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data?.error?.description || 'Failed to create Razorpay order.'), { statusCode: 502 });
  }
  return data;
}

function verifyRazorpaySignature({ orderId, paymentId, signature }) {
  if (!isRazorpayConfigured() || !orderId || !paymentId || !signature) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  const expectedBuf = Buffer.from(expected);
  const sigBuf = Buffer.from(String(signature));
  if (expectedBuf.length !== sigBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, sigBuf);
}

module.exports = {
  isRazorpayConfigured,
  isRazorpayTestMode,
  buildUpiUri,
  generateQrDataUrl,
  createRazorpayOrder,
  verifyRazorpaySignature
};
