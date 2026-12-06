// Opens Razorpay's hosted checkout. Only used when the server runs with
// PAYMENT_PROVIDER=razorpay; the default mock gateway never loads this script.
// Whatever the checkout returns is verified on the server before anything is marked paid.
const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

function loadScript() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Could not load the Razorpay checkout'));
    document.body.appendChild(s);
  });
}

export async function openRazorpay(order) {
  await loadScript();
  return new Promise((resolve, reject) => {
    const checkout = new window.Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'KaamSetu',
      description: order.invoiceNo,
      handler: (r) => resolve({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
      modal: { ondismiss: () => reject(new Error('Payment window closed')) },
    });
    checkout.open();
  });
}
