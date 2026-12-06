import { api } from './client.js';
import { apiPath } from '../lib/config.js';

export const auth = {
  me: () => api.get('/auth/me'),
  login: (body) => api.post('/auth/login', body),
  register: (body) => api.post('/auth/register', body),
  logout: () => api.post('/auth/logout'),
  updateMe: (body) => api.patch('/auth/me', body),
  changePassword: (body) => api.post('/auth/change-password', body),
  logoutAll: () => api.post('/auth/logout-all'),
  forgotPassword: (phone) => api.post('/auth/forgot-password', { phone }),
  resetPassword: (body) => api.post('/auth/reset-password', body),
  deleteAccount: (password) => api.del('/auth/me', { password }),
};

export const classifier = {
  classify: (text) => api.post('/classify', { text }),
  choose: (id, category) => api.post(`/classify/${id}/choice`, { category }),
};

export const providers = {
  search: (params) => api.get('/providers/search', params),
  get: (id) => api.get(`/providers/${id}`),
  me: () => api.get('/providers/me'),
  updateMe: (body) => api.patch('/providers/me', body),
  createService: (body) => api.post('/providers/me/services', body),
  updateService: (id, body) => api.patch(`/providers/me/services/${id}`, body),
  removeService: (id) => api.del(`/providers/me/services/${id}`),
};

export const availability = {
  me: () => api.get('/availability/me'),
  replace: (body) => api.put('/availability/me', body),
  blocks: (params) => api.get('/availability/blocks', params),
  addBlock: (body) => api.post('/availability/blocks', body),
  removeBlock: (id) => api.del(`/availability/blocks/${id}`),
};

export const documents = {
  mine: () => api.get('/documents/me'),
  upload: (file, docType) => {
    const form = new FormData();
    form.append('docType', docType);
    form.append('file', file);
    return api.upload('/documents', form);
  },
  fileUrl: (id) => apiPath(`/documents/${id}/file`),
};

export const bookings = {
  slots: (serviceId, date) => api.get('/bookings/slots', { serviceId, date }),
  create: (body) => api.post('/bookings', body),
  list: (params) => api.get('/bookings', params),
  get: (id) => api.get(`/bookings/${id}`),
  otp: (id) => api.get(`/bookings/${id}/otp`),
  act: (id, action, body) => api.post(`/bookings/${id}/${action}`, body),
};

export const chat = {
  list: (bookingId, params) => api.get(`/bookings/${bookingId}/messages`, params),
  send: (bookingId, text) => api.post(`/bookings/${bookingId}/messages`, { text }),
};

export const notifications = {
  list: (params) => api.get('/notifications', params),
  read: (id) => api.post(`/notifications/${id}/read`),
  readAll: () => api.post('/notifications/read-all'),
};

export const payments = {
  get: (bookingId) => api.get(`/payments/${bookingId}`),
  order: (bookingId) => api.post(`/payments/${bookingId}/order`),
  mockCheckout: (bookingId, orderId, outcome) => api.post(`/payments/${bookingId}/mock-checkout`, { orderId, outcome }),
  verify: (bookingId, body) => api.post(`/payments/${bookingId}/verify`, body),
  recordCash: (bookingId) => api.post(`/payments/${bookingId}/cash`),
  confirmCash: (bookingId) => api.post(`/payments/${bookingId}/cash/confirm`),
  denyCash: (bookingId) => api.post(`/payments/${bookingId}/cash/deny`),
  invoiceUrl: (bookingId) => apiPath(`/payments/${bookingId}/invoice`),
};

export const reviews = {
  create: (body) => api.post('/reviews', body),
  forBooking: (bookingId) => api.get(`/reviews/booking/${bookingId}`),
  forProvider: (providerId) => api.get(`/reviews/provider/${providerId}`),
};

export const issues = {
  list: (params) => api.get('/issues', params),
  raise: (body) => api.post('/issues', body),
  revisit: (id, slot) => api.post(`/issues/${id}/revisit`, slot),
  resolve: (id, note) => api.post(`/issues/${id}/resolve`, { note }),
  reject: (id, note) => api.post(`/issues/${id}/reject`, { note }),
};

export const admin = {
  stats: () => api.get('/admin/stats'),
  providers: (params) => api.get('/admin/providers', params),
  verify: (id, note) => api.post(`/admin/providers/${id}/verify`, { note }),
  reject: (id, note) => api.post(`/admin/providers/${id}/reject`, { note }),
  auditLogs: (params) => api.get('/admin/audit-logs', params),
  users: (params) => api.get('/admin/users', params),
  suspend: (id, reason) => api.post(`/admin/users/${id}/suspend`, { reason }),
  reactivate: (id, note) => api.post(`/admin/users/${id}/reactivate`, { note }),
  bookings: (params) => api.get('/admin/bookings', params),
  cancelBooking: (id, reason) => api.post(`/admin/bookings/${id}/cancel`, { reason }),
  completeBooking: (id, reason) => api.post(`/admin/bookings/${id}/complete`, { reason }),
  rankingWeights: () => api.get('/admin/ranking-weights'),
  updateRankingWeights: (body) => api.put('/admin/ranking-weights', body),
  reviews: (params) => api.get('/admin/reviews', params),
  hideReview: (id, reason) => api.post(`/admin/reviews/${id}/hide`, { reason }),
  unhideReview: (id, reason) => api.post(`/admin/reviews/${id}/unhide`, { reason }),
};
