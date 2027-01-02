function createHttpError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualHex(a, b) {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export async function createRazorpayOrder(env, { amount, currency = 'INR', receipt } = {}) {
  if (!Number.isInteger(amount) || amount < 100) {
    throw createHttpError('Amount must be an integer of at least 100 paise.', 400);
  }

  const keyId = env?.RAZORPAY_KEY_ID;
  const keySecret = env?.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw createHttpError('Razorpay credentials are not configured on the server.', 503);
  }

  const auth = btoa(`${keyId}:${keySecret}`);
  const payload = { amount, currency };
  if (receipt !== undefined && receipt !== null && receipt !== '') {
    payload.receipt = String(receipt);
  }

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (res.status === 401) {
    throw createHttpError('Razorpay authentication failed.', 401);
  }
  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw createHttpError(
      errorText ? `Razorpay order creation failed: ${errorText}` : 'Razorpay order creation failed.',
      500
    );
  }

  const data = await res.json();
  return {
    order_id: data.id,
    amount: data.amount,
    currency: data.currency,
    key_id: keyId,
  };
}

export async function verifyRazorpaySignature(
  env,
  { razorpay_order_id, razorpay_payment_id, razorpay_signature } = {}
) {
  if (
    typeof razorpay_order_id !== 'string' ||
    !razorpay_order_id.trim() ||
    typeof razorpay_payment_id !== 'string' ||
    !razorpay_payment_id.trim() ||
    typeof razorpay_signature !== 'string' ||
    !razorpay_signature.trim()
  ) {
    throw createHttpError(
      'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required non-empty strings.',
      400
    );
  }

  const secret = env?.RAZORPAY_KEY_SECRET;
  if (!secret) {
    throw createHttpError('Razorpay credentials are not configured on the server.', 503);
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signatureBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`${razorpay_order_id}|${razorpay_payment_id}`)
  );

  const expectedHex = bytesToHex(new Uint8Array(signatureBuffer));
  const valid = timingSafeEqualHex(expectedHex, razorpay_signature.toLowerCase());

  return {
    valid,
    order_id: razorpay_order_id,
    payment_id: razorpay_payment_id,
  };
}

export async function verifyRazorpayWebhookSignature(env, rawBody, signatureHeader) {
  if (typeof rawBody !== 'string' || typeof signatureHeader !== 'string' || !signatureHeader.trim()) {
    throw createHttpError('Missing webhook signature header.', 400);
  }

  const secret = env?.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    throw createHttpError('Razorpay webhook secret is not configured on the server.', 503);
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signatureBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  const expectedHex = bytesToHex(new Uint8Array(signatureBuffer));
  const valid = timingSafeEqualHex(expectedHex, signatureHeader.trim().toLowerCase());

  return { valid };
}

