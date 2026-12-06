# Edge cases met in production

Phase 6 (added 2026-12-06). Each row is a situation a real deployment of KaamSetu will meet, what goes
wrong if nothing handles it, what the app does now, and where that is tested. Code comments point back
here with the id (`EC-07`).

"Earlier phase" means the case was already handled before Phase 6 and is listed so the catalogue is
complete. Client-side cases (EC-44 to EC-48) were built in Phase 9 with the new UI. Classifier cases
(EC-49 to EC-56) were added with Phase 8.

## Accounts and security

| Id | Situation | Risk without handling | Handling | Test |
|---|---|---|---|---|
| EC-01 | A phone number typed as `+91 98765 43210`, `098765-43210` or `919876543210` | The same person gets two accounts, or cannot log in with the format they used at sign-up | `normalizePhone` in `utils/zod.js` strips spaces, dashes, brackets and the 91 / 0 prefixes, and stores the 10-digit number | `auth.account.test.js` |
| EC-02 | Someone guesses passwords for one account from many IP addresses | The per-IP rate limit does not stop a spread-out attack | After 8 wrong passwords in a row the account is locked for 15 minutes (`429 ACCOUNT_LOCKED`). Unknown phones are checked against a dummy hash, so response time does not reveal which numbers are registered | `auth.account.test.js` |
| EC-03 | A phone is lost or a password leaks, and old sessions stay valid | Logging out on one device does nothing to a stolen cookie | Each token carries the user's `tokenVersion`. Change password, reset password and "log out everywhere" increase it, so every older token fails, and live sockets are disconnected | `auth.account.test.js`, `realtime.test.js` |
| EC-04 | Two accounts use the same e-mail address | Reset links and notices go to the wrong person | `409 EMAIL_TAKEN` on register and on profile edit (compared in lower case) | `auth.account.test.js` |
| EC-05 | A user forgets their password | Support has to reset it by hand; a naive reset form tells attackers which numbers exist | Reset link by e-mail: 32 random bytes, only the SHA-256 hash is stored, valid 30 minutes, single use. The answer is the same for every phone number | `auth.account.test.js` |
| EC-06 | A user asks for their account to be deleted (India's DPDP Act) | Deleting the row breaks the other party's bookings, reviews and invoices | The account is anonymised ("Deleted user", phone and e-mail removed, password check first). Refused with `409 ACCOUNT_HAS_OPEN_WORK` while bookings are active or payments unpaid. A provider profile is switched off and its documents deleted | `auth.account.test.js` |
| EC-07 | A provider or customer is found to be fraudulent or abusive | They keep using the app, and customers keep booking them | Admin suspension: sessions and sockets cut, login refused, provider hidden from search and profile, open bookings cancelled by the system with both sides told. Admins cannot be suspended this way. Audit logged | `admin.tools.test.js`, `bookings.hardening.test.js` |
| EC-08 | Another website makes a logged-in user's browser send a write request (CSRF) | Bookings cancelled or messages sent in the user's name | `SameSite=Lax` cookie (configurable) plus an Origin check: a non-GET request whose `Origin` is not the app is refused with `403 BAD_ORIGIN` | `meta.test.js` |
| EC-09 | Floods of requests on the API, search, uploads, reviews, auth, OTP, booking, chat or payment endpoints | Brute force, spam, disk exhaustion and heavy geo queries | Per-IP rate limits in `middleware/rateLimit.js`: global cap `600/min` on `/api/v1` (webhooks excepted), search `60/min`, document uploads `10/15min` (before reading the file), auth `20/15min`, OTP `15/10min`, booking/reschedule/revisit/reviews `30/10min`, chat `30/min`, payments `30/10min`, classify `30/min`. Switched off in tests and local load scripts via `RATE_LIMIT_ENABLED=false` | Checked by hand |

## Providers and locations

| Id | Situation | Risk without handling | Handling | Test |
|---|---|---|---|---|
| EC-10 | A location of `0, 0` (GPS not ready), swapped latitude and longitude, or a point outside India | Providers appear in the sea; distance and radius checks give nonsense | Every location (provider profile, booking address, search) must be inside India's bounding box; otherwise `400 VALIDATION_ERROR` | `bookings.hardening.test.js` |
| EC-11 | A provider uploads files again and again | The upload folder fills the disk | At most 10 documents per provider (`409 TOO_MANY_DOCUMENTS`, the refused file is deleted). Files are limited to 2 MB and their first bytes must match the type (earlier phase) | `documents.test.js` |
| EC-12 | An admin revokes a verified provider who has open bookings | Customers wait for someone the platform no longer trusts | Revoking cancels the provider's open bookings with the reason "no longer verified" | `admin.tools.test.js` |
| EC-13 | A provider switches a service or the whole profile off while a customer is on the booking page | The booking goes through for a service that no longer exists | Booking re-checks the service, the provider profile and the owner's account inside the request: `404 SERVICE_UNAVAILABLE` | `bookings.test.js`, `bookings.hardening.test.js` |

## Bookings

| Id | Situation | Risk without handling | Handling | Test |
|---|---|---|---|---|
| EC-14 | One customer sends many requests and never follows up | A provider's calendar is blocked by holds that never become jobs | At most 5 unanswered requests per customer and 2 per customer-provider pair (`409 TOO_MANY_PENDING`, `TOO_MANY_PENDING_WITH_PROVIDER`). The 15-minute hold still applies | `bookings.hardening.test.js` |
| EC-15 | A customer keeps moving the same booking | The provider re-accepts the same job over and over | At most 3 reschedules per booking (`409 RESCHEDULE_LIMIT`) | `bookings.hardening.test.js` |
| EC-16 | The provider accepts and never turns up | The booking sits in ACCEPTED forever and the customer is charged a "late" cancellation | A sweep cancels ACCEPTED or ON_THE_WAY bookings 2 hours after their end time (`noShow`, by the system), tells the customer and counts a no-show for ranking. A customer cancelling after the start time is never marked late | `bookings.hardening.test.js` |
| EC-17 | The customer and provider disagree about whether the work was done, so the finish OTP is never given | The job cannot be paid or closed | An admin can complete (`adminComplete`) or cancel (`adminCancel`) the booking with a reason. Audit logged | `admin.tools.test.js` |
| EC-18 | A job is stuck: IN_PROGRESS long after its end, or a quote nobody answers | Nobody notices until the customer complains | Admin "needs attention" list: IN_PROGRESS 12 hours past the end, quotes unanswered for 24 hours, each with a reason label | `admin.tools.test.js` |
| EC-19 | Users swap phone numbers in chat before the provider accepts | Contact masking (R6.4) is bypassed, and the platform loses the booking | Phone numbers (also with spaces, dots, dashes, +91) and e-mails are replaced in chat until the booking is ACCEPTED; the message is marked `redacted` | `chat.test.js` |
| EC-20 | Two customers book the same slot at the same moment | Double booking | Unique index on `(providerId, date, unit)` inside a transaction (earlier phase, paper Algorithm 1) | `bookings.concurrency.test.js` |

## Payments and reviews

| Id | Situation | Risk without handling | Handling | Test |
|---|---|---|---|---|
| EC-21 | The database is down or overloaded during a request | Users see a generic 500 and think the app is broken | Connection errors become `503 SERVICE_UNAVAILABLE`, write conflicts `503 SERVICE_BUSY` ("try again") | `meta.test.js` |
| EC-22 | A payment webhook arrives for an unknown order, an already-paid payment, an unrelated event, or with a different amount | A tampered or mistaken amount marks a job as paid | Each webhook is checked (`webhookDecision`): only a known, open order with the exact amount is applied; the rest are acknowledged and logged, so the gateway stops retrying | `payments.hardening.test.js` |
| EC-23 | A provider records cash that the customer says was never paid | The customer is stuck with a false record and no way to object | The customer can dispute it: the cash record is cleared, the provider is told, and a COMPLAINT issue is opened for the admins (one per booking) | `payments.hardening.test.js` |
| EC-24 | A customer forgets to pay after the job | The provider is not paid and has to chase the customer | One reminder notification 24 hours after completion, claimed with a conditional update so it is sent once | `payments.hardening.test.js` |
| EC-25 | A review contains abuse, personal details or is fake | It harms the provider's rating and the platform's trust | Admins can hide and unhide reviews with a reason; the provider's rating sums change in the same transaction and a double click cannot subtract twice. Audit logged | `admin.tools.test.js` |
| EC-26 | A user double-clicks Accept, Pay or Confirm, or two tabs act at once | The same action runs twice | Every status change re-reads the record inside a transaction; the second request gets `409 INVALID_TRANSITION` or `ALREADY_PAID` (earlier phases) | `payments.test.js`, `bookings.hardening.test.js` |

## Platform and operations

| Id | Situation | Risk without handling | Handling | Test |
|---|---|---|---|---|
| EC-27 | A bug throws outside a request, or a promise is rejected and never handled | The process keeps running in a broken state, or dies with no log | `unhandledRejection` is logged; `uncaughtException` is logged and the server shuts down cleanly so the process manager restarts it | Checked by hand |
| EC-28 | The server is restarted or redeployed while requests are running | Half-finished requests and a dirty database connection | Graceful shutdown on SIGINT and SIGTERM: stop the scheduler, stop accepting connections, close sockets, disconnect the database, force exit after 10 seconds. Request and header timeouts are set | Checked by hand |
| EC-29 | A user's phone has the wrong date or time | The slot picker shows the wrong "today", OTP and hold timers look wrong | `GET /meta` returns the server time; the client works out the offset, uses it for "today" and timers, and shows a banner when it is over 5 minutes (`lib/clock.js`, `StatusBanners.jsx`) | `meta.test.js`, `clock.test.js` |
| EC-30 | Notifications pile up for years | The collection grows forever | Read notifications are deleted after 90 days by a TTL index | `notifications.test.js` |
| EC-31 | A busy user or admin opens a long list | Slow responses and huge pages | Lists are paged (`page`, `hasMore`) | `bookings.hardening.test.js`, `chat.test.js` |
| EC-32 | A server instance loses its database connection | A load balancer keeps sending it traffic | `GET /health` returns `503` with `db: false` until the connection is back | `meta.test.js` |
| EC-33 | A user reports "it showed an error" | Nobody can find the matching log line | Every response has an `X-Request-Id`; 5xx bodies repeat it; a sane incoming id from a proxy is kept | `meta.test.js` |
| EC-34 | Production starts with a missing or contradictory setting | The app runs but logins, cookies or payments silently fail | Start-up refuses: missing secrets or `CLIENT_URL`, `COOKIE_SAMESITE=none` without `COOKIE_SECURE`, an unknown payment provider, Razorpay without all three keys. Test-only e-mail and payment adapters in production are logged as warnings | `config.test.js` |
| EC-35 | A fresh production database has no admin, and sign-up cannot create one | Nobody can verify providers | `npm run create-admin -- --phone ... --name ...` asks for a password of at least 12 characters | Checked by hand |
| EC-36 | Two server instances run the background sweeps at the same time | A booking expires twice, a reminder is sent twice | Each sweep claims its item with a conditional update or a transaction that re-checks the status | `payments.hardening.test.js` (reminder sent once) |

## Earlier-phase protections, for completeness

| Id | Situation | Handling | Test |
|---|---|---|---|
| EC-37 | A provider never answers a request | The 15-minute hold expires and the slot is freed | `bookings.timing.test.js` |
| EC-38 | A booking in the past, too soon, too far ahead, outside hours or outside the provider's area | `400 TOO_SOON`, `TOO_FAR_AHEAD`, `OUTSIDE_HOURS`, `OUT_OF_AREA` | `bookings.test.js` |
| EC-39 | Someone guesses the start or finish OTP | 5 wrong tries lock it for 10 minutes | `bookings.timing.test.js` |
| EC-40 | The completion event is lost (crash between commit and handler) | The payment record is created on first access | `payments.hardening.test.js` |
| EC-41 | A forged or replayed payment confirmation | HMAC signature check; repeating a successful verify is harmless | `payments.test.js`, `payments.gateway.test.js` |
| EC-42 | A program renamed to `.png` is uploaded | The file's first bytes must match its type; it is deleted otherwise | `documents.test.js` |
| EC-43 | A message is sent to a chat after the job is closed | `409 CHAT_CLOSED`, history kept | `chat.test.js` |

## Client side (Phase 9)

| Id | Situation | Handling | Where |
|---|---|---|---|
| EC-44 | The session expires while the user is on a page | Any `401` on an ordinary call fires `ks:session-expired`; the auth provider clears the user and the route guard sends them to `/login?next=...` with a "your session ended" note, then back after login. `safeNext` refuses `//host`, `/\host` and login loops | `api/client.js`, `hooks/useAuth.jsx`, `lib/roles.js` (`password.test.js`) |
| EC-45 | The network drops or is slow | Offline banner while `navigator.onLine` is false; a failed fetch becomes a readable `NETWORK` error with a retry button; submit buttons are disabled while their request runs | `hooks/useOnline.js`, `layout/StatusBanners.jsx`, `ui/Feedback.jsx` |
| EC-46 | A screen throws an error | Error boundary around the routes with a reload button and the request id when the error came from the API; it clears itself when the user navigates | `components/ErrorBoundary.jsx` |
| EC-47 | A logged-in user opens `/login` or `/register` | Redirected to their home screen (or the safe `next` path) | `pages/Login.jsx`, `pages/Register.jsx` |
| EC-48 | The server disconnects the socket after a session was revoked | The client calls `/auth/me` and reconnects only if the same user is still logged in | `hooks/useRealtime.jsx` |

## Problem classifier (Phase 8)

| Id | Situation | Risk without handling | Handling | Test |
|---|---|---|---|---|
| EC-49 | Every description a customer types is stored | The collection grows forever and keeps personal text | Stored descriptions are deleted after 180 days by a TTL index | `classifier.test.js` (stored fields) |
| EC-50 | A customer types a phone number or e-mail in the description | Contact details sit in the database, or are sent to an outside LLM | The same redaction as chat (EC-19) runs before the text is stored or sent to M3 | `classifier.test.js` |
| EC-51 | The text is vague ("help me"), unrelated, emoji only or numbers only | A confident wrong category, or a crash on an empty vector | Below θ = 0.6 the customer picks from the top 3; with no letters at all classification is skipped and every category is shown | `classifier.test.js` |
| EC-52 | The model file is missing, damaged or trained for an older list of categories | The server fails to start, or predicts the wrong labels | The server starts, logs a warning and uses M1 keywords; a model for a different category list is refused | `classifier.test.js` |
| EC-53 | M3 is on and the LLM is down, slow, cut off, answers outside the list, or the text tries to give it instructions | Long waits, crashes, or a category that does not exist | 8-second timeout and one retry; server-side fallback models; the answer is forced into a JSON schema with the ten categories; the text is sent inside tags as data; any failure gives the top 3 | `classifier.test.js` (fake client) |
| EC-54 | The choice is sent twice, sent for someone else's description, or sent much later | Wrong labels in the data that will train the next model | Saved once with a conditional update; a logged-in customer's record only by them; within 60 minutes | `classifier.test.js` |
| EC-55 | A script floods the classify endpoint | Load, and LLM costs if M3 is on | 30 requests per minute per address, text at most 500 characters, and M3 is only asked when M2 is unsure | Rate limit as in EC-09 (checked by hand) |
| EC-56 | A short word shares letters with a category ("acid" looks like "AC") | A confident wrong suggestion | Known limit of character n-grams with little data. The customer can always change the category, and that choice is stored to improve the next model | Listed for the Phase 10 error analysis |
