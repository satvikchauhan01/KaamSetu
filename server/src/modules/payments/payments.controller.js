import * as payments from './payments.service.js';
import { invoiceData } from './invoice.service.js';
import { writeInvoice } from './invoice.js';

const id = (req) => req.valid.params.bookingId;

export async function get(req, res) {
  res.json(await payments.getPayment(req.user, id(req)));
}

export async function order(req, res) {
  res.status(201).json(await payments.createOrder(req.user, id(req), req.now));
}

export async function verify(req, res) {
  res.json(await payments.verifyOnline(req.user, id(req), req.valid.body, req.now));
}

export async function mockCheckout(req, res) {
  res.json(await payments.mockCheckout(req.user, id(req), req.valid.body, req.now));
}

export async function recordCash(req, res) {
  res.json(await payments.recordCash(req.user, id(req), req.now));
}

export async function confirmCash(req, res) {
  res.json(await payments.confirmCash(req.user, id(req), req.now));
}

export async function denyCash(req, res) {
  res.json(await payments.denyCash(req.user, id(req), req.now));
}

export async function invoice(req, res) {
  const data = await invoiceData(req.user, id(req));
  res.type('application/pdf');
  res.set('Content-Disposition', `inline; filename="${data.payment.invoiceNo}.pdf"`);
  res.set('Cache-Control', 'private, no-store');
  writeInvoice(res, data);
}

export async function razorpayWebhook(req, res) {
  res.json(await payments.handleWebhook(req.rawBody, req.get('x-razorpay-signature'), req.body, req.now));
}
