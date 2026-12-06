import mongoose from 'mongoose';
import multer from 'multer';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `No route for ${req.method} ${req.path}` } });
}

const DB_DOWN = new Set([
  'MongoServerSelectionError', 'MongooseServerSelectionError', 'MongoNetworkError',
  'MongoNotConnectedError', 'MongoNetworkTimeoutError', 'MongoTopologyClosedError',
]);

const hasLabel = (err, label) => err?.hasErrorLabel?.(label) || err?.errorLabelSet?.has?.(label);

// The database being down or overloaded is not a bug in the request, so the
// client is told to retry (503) instead of getting a generic 500 (EC-21).
function databaseTrouble(err) {
  if (DB_DOWN.has(err?.name) || /buffering timed out/i.test(err?.message ?? '')) {
    return new AppError(503, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable. Please try again shortly.');
  }
  if (hasLabel(err, 'TransientTransactionError') || err?.code === 112) {
    return new AppError(503, 'SERVICE_BUSY', 'The system is busy right now. Please try again.');
  }
  return null;
}

function toAppError(err) {
  if (err instanceof AppError) return err;
  if (err instanceof mongoose.Error.ValidationError) {
    const fields = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, [v.message]]));
    return new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', { fields });
  }
  if (err instanceof mongoose.Error.CastError) {
    return new AppError(400, 'INVALID_ID', `Invalid value for ${err.path}`);
  }
  if (err?.code === 11000) {
    return new AppError(409, 'DUPLICATE', 'This record already exists', { keys: Object.keys(err.keyValue || {}) });
  }
  if (err instanceof multer.MulterError) {
    return new AppError(400, 'UPLOAD_ERROR', err.message);
  }
  if (err?.type === 'entity.parse.failed') {
    return new AppError(400, 'BAD_JSON', 'Request body is not valid JSON');
  }
  if (err?.type === 'entity.too.large') {
    return new AppError(413, 'TOO_LARGE', 'Request body is too large');
  }
  return databaseTrouble(err);
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const appErr = toAppError(err);
  if (!appErr) {
    logger.error(`Unhandled error on ${req.method} ${req.path} [${req.id}]`, err);
    return res.status(500).json({
      error: { code: 'INTERNAL', message: 'Something went wrong. Quote this reference if you contact support.', requestId: req.id },
    });
  }
  if (appErr.status >= 500) logger.warn(`${appErr.code} on ${req.method} ${req.path} [${req.id}]`, err.message);
  const body = { code: appErr.code, message: appErr.message };
  if (appErr.details !== undefined) body.details = appErr.details;
  if (appErr.status >= 500) body.requestId = req.id;
  res.status(appErr.status).json({ error: body });
}
