# KaamSetu API

Base URL: `/api/v1`. JSON in and out. Auth uses an httpOnly cookie `ks_token` set by login and register. Evaluation scripts may send the same token as `Authorization: Bearer <token>`.

Every error has this shape (R5.3):

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Some fields are invalid", "details": {} } }
```

Common codes: `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `BAD_ORIGIN` (403, a write from a website that is not the app), `NOT_FOUND` (404), `DUPLICATE` (409), `RATE_LIMITED` (429), `INTERNAL` (500), `SERVICE_UNAVAILABLE` (503, database unreachable), `SERVICE_BUSY` (503, write conflict under load: try again). On top of the per-route limits below, every address may make at most 600 API calls a minute (payment webhooks excepted).

Every response has an `X-Request-Id` header. 5xx error bodies repeat it as `error.requestId`, so a user can quote it and the matching server log line can be found (EC-33).

Conventions:
- Money is in integer **paise** (`29900` = Rs. 299).
- Dates are `YYYY-MM-DD` in India time. A slot **unit** is `0..47`: minutes since midnight / 30, so unit 21 = 10:30.
- Ids are 24-character MongoDB ObjectIds; anything else gives `400 INVALID_ID` or `VALIDATION_ERROR`.
- Categories: `electrician, plumber, carpenter, ac_repair, appliance_repair, painter, home_cleaning, pest_control, salon_at_home, ro_service`.
- Phone numbers are accepted as `9876543210`, `+91 98765 43210`, `098765-43210` or `919876543210` and stored as the 10-digit number.
- Locations (`{ lat, lng }`) must be inside India (latitude 6.0 to 37.5, longitude 68.0 to 97.5). Anything else, including `0, 0` and swapped coordinates, is `400 VALIDATION_ERROR`.
- List endpoints that page take `page` (from 1) and return `hasMore`.

---

## Health and meta

| Method and path | Auth | Description |
|---|---|---|
| GET /api/v1/health | public | `{ ok, db, uptimeSeconds }`. `503` with `db: false` while the database is unreachable, so a load balancer can stop sending traffic |
| GET /api/v1/meta | public | `{ serverTime, timeZone, categories, paymentProvider, limits }`. The client uses `serverTime` to correct a wrong phone clock (EC-29) and `limits` to show the same numbers the server enforces |

## Auth

| Method and path | Auth | Description |
|---|---|---|
| POST /api/v1/auth/register | public, rate limited | Body `{ name, phone, password, role: "customer" or "provider", email?, language? }`. Creates the account (and an empty provider profile with default hours for providers), sets the cookie. `201 { user }`. `409 PHONE_TAKEN`, `409 EMAIL_TAKEN` |
| POST /api/v1/auth/login | public, rate limited | Body `{ phone, password }`. Sets the cookie. `200 { user }`. `401 INVALID_CREDENTIALS` (same message and similar time for unknown phone and wrong password). After 8 wrong passwords in a row the account is locked for 15 minutes: `429 ACCOUNT_LOCKED`. Suspended and deleted accounts get `401` |
| POST /api/v1/auth/logout | public | Clears the cookie. `204` |
| GET /api/v1/auth/me | any user | `{ user, providerId? }` |
| PATCH /api/v1/auth/me | any user | Any of `{ name, email, language }` (at least one). `200 { user }`. `409 EMAIL_TAKEN` |
| POST /api/v1/auth/change-password | any user, rate limited | Body `{ currentPassword, newPassword }`. Ends every other session; this one gets a fresh cookie. `400 WRONG_PASSWORD`, `400` if the new password is the same |
| POST /api/v1/auth/logout-all | any user | Ends every session on every device, including live socket connections. `204` |
| POST /api/v1/auth/forgot-password | public, rate limited | Body `{ phone }`. If the account has an e-mail address, sends a reset link valid for 30 minutes. Always answers `200 { message }` with the same text, so it cannot be used to find registered numbers |
| POST /api/v1/auth/reset-password | public, rate limited | Body `{ token, newPassword }`. Single use. Ends every session and clears a login lock. `400 RESET_TOKEN_INVALID` for a used, wrong or expired token |
| DELETE /api/v1/auth/me | any user except admin, rate limited | Body `{ password }`. Deletes the account: name becomes "Deleted user", phone and e-mail are removed (the phone can register again), a provider profile is switched off and its documents deleted. Past bookings and reviews stay for the other party. `409 ACCOUNT_HAS_OPEN_WORK` while bookings are active or payments unpaid. `204` |

## Providers

| Method and path | Auth | Description |
|---|---|---|
| GET /api/v1/providers/search | public, rate limited (60 per minute) | Query `category, lat, lng, limit?, urgent?` (`true`/`false`), `date?`, `startUnit?` (needs `date`). Two-stage ranking (paper VI-B, see below). `{ profile: "normal" or "urgent", results: [{ id, name, area, distanceKm, rating { average, count }, isNew, startingPricePaise, earliestSlot { date, startUnit, label }, score, factors { distance, rating, price, reliability, time, experience }, reasons: [{ factor, text }], services, documentsChecked }] }`. `400 TOO_SOON`, `TOO_FAR_AHEAD` for a requested date outside today to 30 days |
| GET /api/v1/providers/:providerId | public | Public profile of a **verified** provider (404 otherwise). Never includes the phone number |
| GET /api/v1/providers/me | provider | Own full profile: categories, location `{lat, lng}`, verification, services, availability |
| PATCH /api/v1/providers/me | provider | Any of `{ bio, categories, experienceYears, location: {lat, lng}, area, serviceRadiusKm, active }`. `409 CATEGORY_IN_USE` when removing a category that still has active services |
| GET /api/v1/providers/me/services | provider | `{ services }`, including switched-off ones |
| POST /api/v1/providers/me/services | provider | `{ category, title, pricingModel, durationMinutes, pricePaise?, visitChargePaise?, description?, warrantyDays? }`. FIXED and HOURLY need `pricePaise >= 100`; INSPECTION uses `visitChargePaise` and no price. `400 CATEGORY_NOT_IN_PROFILE` |
| PATCH /api/v1/providers/me/services/:serviceId | provider | Partial update, including `active`. Pricing rules are re-checked after merging |
| DELETE /api/v1/providers/me/services/:serviceId | provider | Switches the service off (`active: false`). Services are never hard-deleted because bookings refer to them |

### Ranking

**Stage 1 (filters):** verified, active provider and account, an active service in the category, the customer inside the provider's own radius, and a free start for the provider's shortest service in that category within 48 hours after the requested time (`urgent=true` or no `date` means now).

**Stage 2 (score):** `S = sum(w_i * f_i)` over six factors scaled to 0..1: distance `1 - d/R`; rating `R_B / 5` with the Bayesian average `R_B = (5m + sum r) / (5 + n)` (`m` = platform average; no rating points while the platform has no reviews); price `1 - (p - p_min)/(p_max - p_min)` over the candidates (1 if all equal; `p` is the starting price); reliability `a(1 - c)` over the last 30 decided requests (platform average below 5); earliest free slot `1 - min(t, 48)/48` hours; experience `min(years/10, 1)`. Weights come from the `normal` or `urgent` profile (paper Table V by default, editable by admins). Ties go to the nearer provider.

**Reasons:** the three largest weighted terms that have something true to say, as short labels ("1.2 km away", "4.6 / 5 from 38 reviews", "Free today at 16:00"). Providers with fewer than 5 reviews get "New" in place of the third label, and no rating label.

## Availability

| Method and path | Auth | Description |
|---|---|---|
| GET /api/v1/availability/me | provider | `{ weekly: [{ day, startUnit, endUnit }], travelBufferUnits }`. `day` 0 = Sunday; `endUnit` is exclusive |
| PUT /api/v1/availability/me | provider | Replaces the weekly hours. Windows on the same day must not overlap. `travelBufferUnits` is 0 or 1 |
| GET /api/v1/availability/blocks | provider | Query `from?` (date, default today). `{ blocks }` |
| POST /api/v1/availability/blocks | provider | Body `{ date, startUnit, endUnit, reason? }`. Locks those units as BLOCKED. `409 SLOT_TAKEN` if a booking or block is already there. `400 BAD_DATE` outside today to 30 days ahead |
| DELETE /api/v1/availability/blocks/:blockId | provider | Removes the block and frees its units. `204` |

## Documents

| Method and path | Auth | Description |
|---|---|---|
| POST /api/v1/documents | provider, rate limited (10 per 15 minutes) | `multipart/form-data` with `file` (JPG, PNG or PDF, up to 2 MB) and `docType` (`ID_PROOF`, `ADDRESS_PROOF`, `SKILL_CERTIFICATE`). The file's first bytes must match its type. Moves verification from UNSUBMITTED or REJECTED to PENDING. `201 { document, verificationStatus }`. `409 TOO_MANY_DOCUMENTS` after 10 |
| GET /api/v1/documents/me | provider | `{ documents }` (metadata only) |
| GET /api/v1/documents/:documentId/file | owner provider or admin | Streams the file. Other users get 404 |

## Bookings

A booking reserves `units = ceil(duration / 30) + travelBufferUnits` slot units inside one transaction (paper Algorithm 1). Status changes follow paper Table III; payment status is separate (Phase 5).

**Statuses:** `PENDING, ACCEPTED, REJECTED, EXPIRED, CANCELLED, ON_THE_WAY, QUOTED, IN_PROGRESS, COMPLETED`.

**Booking object** (returned by every booking endpoint): `id, status, service (snapshot taken at booking time), date, startUnit, workUnits, units, timeLabel, startsAt, endsAt, holdExpiresAt, urgent, notes, address, customer { name, phone? }, provider { id, name, phone? }, quote, cancel, history, rescheduleCount, workStartedAt, workEndedAt`.

**Contact masking (R6.4):** before acceptance the provider sees only `address.locality` and `address.city` and no customer phone, and the customer sees no provider phone. From ACCEPTED onwards (and after COMPLETED), the two parties see each other's phone and the full address.

| Method and path | Auth | Description |
|---|---|---|
| GET /api/v1/bookings/slots | public | Query `serviceId, date`. `{ date, workUnits, units, starts: [unit] }`. A hint for the slot picker only; the slot lock decides |
| POST /api/v1/bookings | customer, rate limited | Body `{ serviceId, date, startUnit, address: { line1, locality, city, pincode, location: { lat, lng }, landmark? }, notes?, urgent? }`. `201` booking in PENDING, held for 15 minutes. Errors: `409 SLOT_TAKEN` with `details.nextFreeSlot { date, startUnit, label }` or `null`; `400 TOO_SOON` (past, or under 30 minutes away), `TOO_FAR_AHEAD` (over 30 days), `BAD_DATE`, `OUTSIDE_HOURS`, `OUT_OF_AREA`; `404 SERVICE_UNAVAILABLE` (also when the provider is suspended or deleted); `409 TOO_MANY_PENDING` (5 unanswered requests in all) and `409 TOO_MANY_PENDING_WITH_PROVIDER` (2 with one provider) |
| GET /api/v1/bookings | customer, provider, admin | Query `scope?` (`upcoming`, `past`, `all`), `status?`, `page?`, `limit?`. Your own bookings (admins see all). `{ bookings, page, hasMore }` |
| GET /api/v1/bookings/:bookingId | party or admin | The booking. Non-parties get 404 |
| POST /api/v1/bookings/:bookingId/reschedule | customer, rate limited | Body `{ date, startUnit }`. Only in PENDING or ACCEPTED, and at least 2 hours before the job. Moves the locks in one transaction and returns to PENDING (the provider accepts again). `409 SLOT_TAKEN` leaves the booking unchanged. `409 TOO_LATE_TO_RESCHEDULE`. A booking can be moved 3 times (`409 RESCHEDULE_LIMIT`) |
| POST /api/v1/bookings/:bookingId/cancel | customer or provider | Body `{ reason }` (3 to 200 characters). Before IN_PROGRESS only. Frees the slot. `cancel.late` is true within 2 hours of the start, except for a customer cancelling after the start time has passed (the provider did not turn up) |
| POST /api/v1/bookings/:bookingId/accept | provider | PENDING to ACCEPTED, locks become CONFIRMED. `409 HOLD_EXPIRED` after the 15-minute hold |
| POST /api/v1/bookings/:bookingId/reject | provider | Body `{ reason? }`. PENDING to REJECTED, frees the slot |
| POST /api/v1/bookings/:bookingId/depart | provider | ACCEPTED to ON_THE_WAY, only on the booking date (`409 NOT_TODAY`) |
| POST /api/v1/bookings/:bookingId/quote | provider | Body `{ items: [{ label, amountPaise }] }` (1 to 10 items). Inspection jobs only (`400 NOT_INSPECTION`). ON_THE_WAY to QUOTED |
| POST /api/v1/bookings/:bookingId/quote/approve | customer | Marks the quote APPROVED. Status stays QUOTED until the start OTP. `409 QUOTE_ALREADY_DECIDED` |
| POST /api/v1/bookings/:bookingId/quote/reject | customer | QUOTED to COMPLETED with the visit charge only |
| GET /api/v1/bookings/:bookingId/otp | customer, rate limited | `{ purpose: "start" or "finish", otp }`. Start OTP in ACCEPTED, ON_THE_WAY and QUOTED; finish OTP in IN_PROGRESS. `409 NO_OTP` otherwise |
| POST /api/v1/bookings/:bookingId/start | provider, rate limited | Body `{ otp }`. To IN_PROGRESS. Inspection jobs need an approved quote (`409 QUOTE_REQUIRED`, `QUOTE_NOT_APPROVED`). `400 OTP_INVALID` with `details.attemptsLeft`; after 5 wrong tries `429 OTP_LOCKED` for 10 minutes |
| POST /api/v1/bookings/:bookingId/complete | provider, rate limited | Body `{ otp }` (the finish OTP). IN_PROGRESS to COMPLETED |

A maintenance job runs every 60 seconds:
- unanswered PENDING bookings expire (PENDING to EXPIRED, slot freed);
- ACCEPTED or ON_THE_WAY bookings whose end time passed more than 2 hours ago without a start OTP are cancelled as a **no-show** (`cancel.by: "system"`), the customer is told and the provider's `stats.noShows` goes up;
- an unpaid completed job gets one payment reminder after 24 hours.

The system and admins can also end bookings: `cancel.by` is `customer`, `provider`, `system` or `admin`.

## Chat

Chat exists only inside a booking. It is open while the booking is active (PENDING to IN_PROGRESS) and for 7 days after COMPLETED. Rejected, expired and cancelled bookings keep their history but take no new messages.

| Method and path | Auth | Description |
|---|---|---|
| GET /api/v1/bookings/:bookingId/messages | party or admin | Query `before?` (message id), `limit?` (1 to 100, default 50). `{ messages (oldest first), hasMore, open }`. Each message: `{ id, bookingId, senderId, senderRole, text, redacted, createdAt }` |
| POST /api/v1/bookings/:bookingId/messages | customer or provider of the booking, rate limited (30 per minute) | Body `{ text }` (1 to 1000 characters, trimmed). `201` message. Before the provider accepts, phone numbers and e-mail addresses in the text are replaced and `redacted` is true (R6.4, EC-19). Admins get `403`; `409 CHAT_CLOSED` when the chat is closed |

## Notifications

In-app notifications are created for booking events (new request, accepted, declined, expired, cancelled, moved, on the way, quote sent/approved/rejected, started, completed) and for chat messages. Messages update one unread notice per booking instead of adding a line per message. The most important events are also e-mailed to users who gave an e-mail address, through the e-mail adapter (`EMAIL_PROVIDER=mock` by default, nothing leaves the server). E-mails are always in English; the in-app notice follows the reader's language.

| Method and path | Auth | Description |
|---|---|---|
| GET /api/v1/notifications | any user | Query `limit?`, `unreadOnly?` (`true`/`false`). `{ notifications, unread }`. Each: `{ id, type, title, body, link, bookingId, readAt, createdAt, updatedAt, i18n? }`. `title` and `body` are English text. `i18n` is `{ title, body, vars }`: the English templates with `{{name}}` placeholders and their values, so the client can show the notice in Hindi (`vars.date`, `vars.unit` and `vars.amountPaise` let it format the time and amount itself). Chat notices have no `i18n` body because the body is the message text |
| POST /api/v1/notifications/:notificationId/read | owner | Marks one as read. Other users get 404 |
| POST /api/v1/notifications/read-all | any user | `{ updated }` |

## Payments

Payment is separate from the booking (R4.4) and opens only when the booking is COMPLETED (`409 PAYMENT_NOT_OPEN` before that). Each completed booking has exactly one payment: `UNPAID`, then `PAID` (final) or `FAILED` (can be retried).

**Amounts** (integer paise): FIXED is the listed price. HOURLY is billed on the time between the start and finish OTPs, rounded up to 30 minutes, minimum 30. INSPECTION is the visit charge, plus the quote items if the customer approved the quote. A zero amount (free warranty revisit, free visit with a rejected quote) is recorded as `PAID` with method `NONE`.

**Payment object:** `{ id, bookingId, invoiceNo, lineItems: [{ label, amountPaise }], amountPaise, status, method (ONLINE, CASH, NONE), orderId, gatewayPaymentId, cashRecorded, paidAt, provider ("mock" or "razorpay"), lastEvent }`.

**Gateways:** `PAYMENT_PROVIDER=mock` (default) uses a built-in test checkout with no real money. `PAYMENT_PROVIDER=razorpay` uses Razorpay with the keys in `.env`. Both go through the same signature check on the server.

| Method and path | Auth | Description |
|---|---|---|
| GET /api/v1/payments/:bookingId | party or admin | The payment (created on first access if the completion event was missed) |
| POST /api/v1/payments/:bookingId/order | customer, rate limited | Creates a gateway order for the amount due. `201 { provider, keyId?, orderId, amountPaise, currency, invoiceNo }`. `409 ALREADY_PAID` |
| POST /api/v1/payments/:bookingId/mock-checkout | customer, mock gateway only, rate limited | Body `{ orderId, outcome: "success" or "failure" }`. Plays the hosted checkout: success returns `{ orderId, paymentId, signature }` to pass to `/verify`; failure marks the payment FAILED. `404` when a real gateway is configured |
| POST /api/v1/payments/:bookingId/verify | customer, rate limited | Body `{ orderId, paymentId, signature }` from the checkout. Marks PAID only if the signature is valid (`400 BAD_SIGNATURE`) and the order belongs to this booking. Repeating a successful verify is harmless |
| POST /api/v1/payments/:bookingId/cash | provider | Records that cash was received. Status stays UNPAID until the customer confirms |
| POST /api/v1/payments/:bookingId/cash/confirm | customer | Confirms the recorded cash: PAID, method CASH. `409 NO_CASH_RECORDED` |
| POST /api/v1/payments/:bookingId/cash/deny | customer | The customer says the recorded cash was never paid. Clears the cash record (still UNPAID), tells the provider and opens a COMPLAINT issue for the admins (one per booking). `409 NO_CASH_RECORDED` |
| GET /api/v1/payments/:bookingId/invoice | party or admin | PDF invoice: line items, total, payment status, warranty end date |
| POST /api/v1/payments/webhook/razorpay | public, signed | Razorpay webhook. Trusted only if `X-Razorpay-Signature` matches the HMAC of the raw body (R6.9). Handles `payment.captured` and `payment.failed`; a captured amount that differs from the payment is logged and ignored. Unknown orders and already-paid payments are acknowledged without changes, so Razorpay stops retrying |

Two simultaneous settlements of one payment cannot both succeed: the second gets `409 ALREADY_PAID` or `409 PAYMENT_CHANGED`.

## Reviews

| Method and path | Auth | Description |
|---|---|---|
| POST /api/v1/reviews | customer, rate limited | Body `{ bookingId, rating (1 to 5, whole number), comment? }`. Only for your own COMPLETED booking, within 30 days, once (`409 ALREADY_REVIEWED`, `NOT_COMPLETED`, `REVIEW_WINDOW_CLOSED`). Free warranty revisits cannot be reviewed (`409 REVISIT_NOT_REVIEWABLE`) |
| GET /api/v1/reviews/booking/:bookingId | party or admin | `{ review }` or `{ review: null }` |
| GET /api/v1/reviews/provider/:providerId | public | Verified providers only. `{ rating: { average, count }, reviews: [{ rating, comment, customer ("Asha K."), createdAt }] }` |

## Issues

A customer can raise an issue on a COMPLETED booking. **WARRANTY** issues (within the service's warranty days) can be fixed with a **free revisit**: a new booking with the same provider, same address and length, price 0, going through the same slot locking. **COMPLAINT** issues (within 30 days) are handled by an admin. One open issue per booking.

**Statuses:** `OPEN, REVISIT_BOOKED, RESOLVED, REJECTED`. The revisit booking drives the issue: completed means RESOLVED; rejected, expired or cancelled means back to OPEN so another time can be picked.

| Method and path | Auth | Description |
|---|---|---|
| POST /api/v1/issues | customer | Body `{ bookingId, type: "WARRANTY" or "COMPLAINT", description (10 to 1000 characters) }`. `409 NOT_COMPLETED`, `NO_WARRANTY`, `WARRANTY_EXPIRED`, `COMPLAINT_WINDOW_CLOSED`, `ISSUE_ALREADY_OPEN` |
| GET /api/v1/issues | customer, provider, admin | Query `status?`, `limit?`. Own issues (admins see all), with `job`, `jobDate`, `customerName`, `providerName` |
| GET /api/v1/issues/:issueId | party or admin | The issue with its history |
| POST /api/v1/issues/:issueId/revisit | customer, rate limited | Body `{ date, startUnit }`. WARRANTY and OPEN only (`400 NOT_WARRANTY`). `201 { issue, revisitBookingId }`. `409 SLOT_TAKEN` (issue stays OPEN), `409 PROVIDER_UNAVAILABLE` |
| POST /api/v1/issues/:issueId/resolve | admin | Body `{ note }` (at least 5 characters). Audit logged |
| POST /api/v1/issues/:issueId/reject | admin | Body `{ note }`. Audit logged |

## Problem classifier

The customer describes the problem in their own words (English, Hindi or Hinglish) and the app suggests the service category (paper Section VI-C). Order: the built-in **M2** model (TF-IDF on character n-grams + logistic regression); if its confidence is below θ = 0.6 and **M3** is switched on (`CLASSIFIER_LLM=anthropic`, off by default), Claude is asked; if still below θ, the customer picks from the top 3. **M1** keywords are used only when the M2 model file is missing or the text has nothing M2 has seen. Phone numbers and e-mail addresses are removed from the text before it is stored or sent anywhere. Stored descriptions are deleted after 180 days.

| Method and path | Auth | Description |
|---|---|---|
| POST /api/v1/classify | public (remembers the user if logged in), rate limited 30 per minute | Body `{ text }` (3 to 500 characters). `{ id, category, confidence, method, needsChoice, suggestions }`. `method` is `M2`, `M1`, `M3` or `none` (no letters in the text). `category` is `null` when `needsChoice` is true. `suggestions` is up to 3 `{ category, probability }`, best first; it is empty when there is nothing to go on, and the app then shows every category |
| POST /api/v1/classify/:id/choice | same as above | Body `{ category }` (any of the ten categories). Records the category the customer settled on, whether they confirmed the suggestion or chose another. Once per description (`409 ALREADY_CHOSEN`), within 60 minutes (`409 CHOICE_EXPIRED`). A logged-in customer's description can only be answered by that customer (`404` for anyone else). `{ id, category, chosenCategory }` |

## Live updates (Socket.IO)

Connect to the API origin with Socket.IO (path `/socket.io`). The connection is authenticated with the same `ks_token` cookie; without a valid session the connection fails with `UNAUTHORIZED`. Each user automatically joins a personal room.

Sockets only announce that something changed. The client then reads the booking over REST, so contact masking (R6.4) is always applied by the API.

| Direction | Event | Payload | Notes |
|---|---|---|---|
| client to server | `booking:join` | `bookingId`, ack `{ ok, error? }` | Allowed for the booking's parties and admins (`NOT_FOUND`, `INVALID_ID` otherwise) |
| client to server | `booking:leave` | `bookingId` | |
| server to client | `booking:updated` | `{ id, status, action }` | Sent to the booking room and to both parties' personal rooms |
| server to client | `chat:message` | message object | Sent to the booking room |
| server to client | `notification` | notification object | Sent to the recipient's personal room |
| server to client | `payment:updated` | `{ bookingId, status }` | Sent to the booking room |
| server to client | `issue:updated` | `{ id, bookingId, status }` | Sent to the customer's and provider's personal rooms |

When a user's sessions are revoked (suspension, deletion, password change or reset, log out everywhere) the server disconnects their sockets with reason `io server disconnect`. The client then checks `/auth/me` and reconnects only if it is still logged in.

## Admin

| Method and path | Auth | Description |
|---|---|---|
| GET /api/v1/admin/stats | admin | Overview counts, all read from the database at request time: `{ generatedAt, users: { role: n }, providers: { verificationStatus: n }, bookings: { byStatus, perDay: [{ date, count, today }] (14 days by job date in India time: the last 7 including today, then the next 7), byCategory: [{ category, count }] }, payments: { paidCount, paidPaise, byMethod }, issues: { status: n }, reviews: { count, average }, classifier: { method: { requests, chosen, agreed } } }`. `agreed` counts choices that matched the classifier's own answer. Deleted users are not counted |
| GET /api/v1/admin/providers | admin | Query `status?` (`UNSUBMITTED, PENDING, VERIFIED, REJECTED`), `limit?`. Providers with name, phone and documents |
| POST /api/v1/admin/providers/:providerId/verify | admin | Body `{ note? }`. PENDING to VERIFIED. Audit logged. `409 INVALID_TRANSITION` from other states |
| POST /api/v1/admin/providers/:providerId/reject | admin | Body `{ note }` (at least 5 characters). PENDING or VERIFIED to REJECTED. Audit logged |
| GET /api/v1/admin/audit-logs | admin | Query `limit?`. Newest first |
| GET /api/v1/admin/users | admin | Query `role?`, `status?` (`active`, `suspended`), `q?` (name or phone), `page?`. `{ users, page, hasMore }` |
| POST /api/v1/admin/users/:userId/suspend | admin | Body `{ reason }`. Ends the user's sessions and live connections, hides a provider from search, and cancels their open bookings (the other party is told). `{ user, cancelledBookings }`. `403 CANNOT_SUSPEND_ADMIN`, `409 ALREADY_SUSPENDED`. Audit logged |
| POST /api/v1/admin/users/:userId/reactivate | admin | Body `{ note? }`. `409 NOT_SUSPENDED`. Audit logged |
| GET /api/v1/admin/bookings | admin | Query `view?` (`attention` or `all`), `status?`, `page?`. `attention` lists stuck jobs: IN_PROGRESS 12 hours past the end time, quotes unanswered for 24 hours, with an `attention` label each. `{ bookings, page, hasMore }` |
| POST /api/v1/admin/bookings/:bookingId/cancel | admin | Body `{ reason }`. Any booking before COMPLETED. Frees the slot, `cancel.by: "admin"`. Audit logged |
| POST /api/v1/admin/bookings/:bookingId/complete | admin | Body `{ reason }`. QUOTED or IN_PROGRESS to COMPLETED when the provider cannot finish in the app (an unanswered quote counts as rejected). Payment opens as usual. Audit logged |
| GET /api/v1/admin/ranking-weights | admin | `{ weights: { normal, urgent }, defaults: { normal, urgent }, factors, updatedAt }`. Each profile has `distance, rating, price, reliability, time, experience` |
| PUT /api/v1/admin/ranking-weights | admin | Body `{ profile: "normal" or "urgent", weights: { six factors } }`. Each weight 0 to 1; together they must add up to 1 (within 0.001). Changes one profile; search uses it at once. Audit logged with old and new values. Returns the same shape as GET |
| GET /api/v1/admin/reviews | admin | Query `hidden?` (`true`/`false`), `page?`. Reviews with customer and provider names. `{ reviews, page, hasMore }` |
| POST /api/v1/admin/reviews/:reviewId/hide | admin | Body `{ reason }`. Hides an abusive review: removed from the public list and from the provider's rating. `409 ALREADY_HIDDEN`. Audit logged |
| POST /api/v1/admin/reviews/:reviewId/unhide | admin | Body `{ reason }`. Puts it back. `409 NOT_HIDDEN`. Audit logged |
