import test from 'node:test';
import assert from 'node:assert/strict';
import { createRazorpayOrder, verifyRazorpaySignature } from '../src/razorpay.js';

const TEST_ENV = {
  RAZORPAY_KEY_ID: 'rzp_test_placeholder',
  RAZORPAY_KEY_SECRET: 'test_secret_123',
};

async function computeHmacHex(secret, message) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

test('createRazorpayOrder rejects amount < 100 with status 400', async () => {
  await assert.rejects(
    () => createRazorpayOrder(TEST_ENV, { amount: 99, currency: 'INR', receipt: 'rcpt_1' }),
    (err) => {
      assert.equal(err.status, 400);
      return true;
    }
  );
});

test('verifyRazorpaySignature returns valid: true for valid HMAC-SHA256 signature', async () => {
  const orderId = 'order_test_001';
  const paymentId = 'pay_test_001';
  const signature = await computeHmacHex(TEST_ENV.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`);

  const result = await verifyRazorpaySignature(TEST_ENV, {
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: signature,
  });

  assert.equal(result.valid, true);
  assert.equal(result.order_id, orderId);
  assert.equal(result.payment_id, paymentId);
});

test('verifyRazorpaySignature returns valid: false for tampered signature', async () => {
  const orderId = 'order_test_001';
  const paymentId = 'pay_test_001';
  const signature = await computeHmacHex(TEST_ENV.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`);
  const tampered = signature.slice(0, -1) + (signature.endsWith('0') ? '1' : '0');

  const result = await verifyRazorpaySignature(TEST_ENV, {
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: tampered,
  });

  assert.equal(result.valid, false);
});

test('verifyRazorpaySignature throws status 400 when required fields are missing', async () => {
  await assert.rejects(
    () =>
      verifyRazorpaySignature(TEST_ENV, {
        razorpay_order_id: 'order_test_001',
        razorpay_payment_id: '',
        razorpay_signature: 'abc',
      }),
    (err) => {
      assert.equal(err.status, 400);
      return true;
    }
  );
});
