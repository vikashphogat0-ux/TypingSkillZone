const RAZORPAY_SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let scriptLoadPromise = null;

export function loadRazorpayScript() {
  if (typeof window !== 'undefined' && window.Razorpay) {
    return Promise.resolve(true);
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => {
        scriptLoadPromise = null;
        reject(new Error('Failed to load Razorpay Checkout script.'));
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error('Failed to load Razorpay Checkout script.'));
    };
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

export async function openRazorpayCheckout({
  amount,
  currency = 'INR',
  receipt,
  planCode,
  authToken,
  name = 'TypingSkillZone',
  description = 'Practice Plan',
  prefill = {},
  onSuccess,
  onError,
  onDismiss,
} = {}) {
  try {
    await loadRazorpayScript();

    const headers = { 'Content-Type': 'application/json' };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }

    const orderPayload = { amount, currency, receipt };
    if (planCode) {
      orderPayload.planCode = planCode;
    }

    const orderRes = await fetch('/api/create-order', {
      method: 'POST',
      headers,
      body: JSON.stringify(orderPayload),
    });

    const order = await orderRes.json().catch(() => ({}));
    if (!orderRes.ok || !order.order_id || !order.key_id) {
      const err = new Error(order.error || 'Failed to create Razorpay order.');
      if (typeof onError === 'function') onError(err);
      return null;
    }

    const rzp = new window.Razorpay({
      key: order.key_id,
      amount: order.amount,
      currency: order.currency,
      name,
      description,
      order_id: order.order_id,
      prefill,
      modal: {
        ondismiss: () => {
          if (typeof onDismiss === 'function') onDismiss();
        },
      },
      handler: async (response) => {
        try {
          const verifyPayload = {
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature,
          };
          if (planCode) {
            verifyPayload.planCode = planCode;
          }

          const verifyRes = await fetch('/api/verify-payment', {
            method: 'POST',
            headers,
            body: JSON.stringify(verifyPayload),
          });
          const data = await verifyRes.json().catch(() => ({}));
          if (verifyRes.ok && data.verified) {
            if (typeof onSuccess === 'function') onSuccess(data);
          } else {
            const err = new Error(data.error || 'Payment verification failed.');
            if (typeof onError === 'function') onError(err);
          }
        } catch (err) {
          if (typeof onError === 'function') onError(err);
        }
      },
    });

    rzp.on('payment.failed', (resp) => {
      if (typeof onError === 'function') {
        onError(resp?.error || new Error('Payment failed.'));
      }
    });

    rzp.open();
    return rzp;
  } catch (err) {
    if (typeof onError === 'function') onError(err);
    return null;
  }
}
