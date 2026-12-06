import crypto from 'node:crypto';

// Every request gets an id, echoed in the X-Request-Id header and in 500
// responses, so a user's error report can be matched to the server log (EC-33).
// A well-formed id from a proxy in front of the API is kept.
export function requestId(req, res, next) {
  const incoming = req.get('x-request-id');
  req.id = incoming && /^[\w.-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.set('X-Request-Id', req.id);
  next();
}
