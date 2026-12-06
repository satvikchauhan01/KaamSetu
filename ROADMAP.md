# KaamSetu Roadmap

Phases run in order (Rule Book R9.2). Each phase closes with the Phase Gate from [RULEBOOK.md](RULEBOOK.md) section 10, recorded under the phase.

Status key: `[ ]` not started · `[~]` in progress · `[x]` done

Paper references point to sections of `KaamSetu_Research_Paper_v2.docx`.

---

## Phase 0: Foundations  `[x]`
Goal: a workspace where every later phase can be built, tested and rule-checked.

- [x] npm workspaces (`server` now, `client` is added in Phase 3), root scripts using Node built-ins only
- [x] `RULEBOOK.md`, `ROADMAP.md`, `CLAUDE.md`, `README.md`, `.gitignore`
- [x] `scripts/check-rules.js`: automated rule checks (12 checks)
- [x] `server/scripts/start-db.js`: local single-node replica set on port 27018, data in `.mongo-data/`
- [x] `scripts/dev.js`: run server and client together
- [x] Server skeleton: config, logger, error format, validation middleware, health route
- [x] Test harness: in-memory replica set using the installed `mongod`
- [x] `docs/API.md`, `docs/PAPER_SYNC.md`

## Phase 1: Accounts and Providers (paper V-A, V-D)  `[x]`
- [x] Register and log in (customer or provider) with phone and password, JWT cookie, logout, `me`
- [x] Role middleware, rate limiting on auth
- [x] Provider profile: categories, experience, GeoJSON location, service radius, bio
- [x] Services: FIXED / HOURLY / INSPECTION pricing in paise, duration, visit charge, warranty days
- [x] Weekly working hours and travel buffer
- [x] Provider document upload (ID proof, checked by file signature), admin verify or reject, audit log
- [x] Basic geo search: verified providers offering a category, inside their own service radius, nearest first
- [x] Seed script with clearly fake data (R8.4): 12 providers around Pune, no fake ratings
- Later: a `create-admin` script for production (Phase 9, deployment)

## Phase 2: Booking Engine (paper V-C, VI-A, Algorithm 1)  `[x]`
- [x] Time utilities: date + unit ↔ UTC, units for a duration plus buffer
- [x] `slot_locks` with a unique index `(providerId, date, unit)`, states HELD / CONFIRMED / BLOCKED
- [x] Reserve inside a transaction; 409 plus next free slot on conflict
- [x] Booking state machine (`booking.state.js`) with roles per transition (paper Table III)
- [x] Accept / reject / cancel / on-the-way / quote / approve / reject quote / start / complete
- [x] HMAC OTPs, 5 tries, then a 10-minute lock
- [x] Hold expiry scheduler (PENDING to EXPIRED after 15 minutes, locks released)
- [x] Reschedule as a single transaction
- [x] Provider blocked time (BLOCKED locks)
- [x] Free-slot listing for a service on a date
- [x] Contact masking in booking responses (R6.4)
- [x] Provider reliability counters (accepted, rejected, expired, cancelled) for Phase 6
- [x] **Concurrency tests**: many parallel requests for one slot give exactly one success; overlapping lengths too
- Not done, on purpose: when a job finishes early, its remaining units stay locked. Freeing them is a
  possible later improvement and does not affect correctness.

## Phase 3: Client Core (React)  `[x]`
- [x] Vite + React + Router + Tailwind, API client with cookies, auth context
- [x] Login and register (choose customer or provider)
- [x] Customer: search by category and location, provider page, slot picker, book, my bookings, booking detail with timeline and OTP
- [x] Provider: profile and location on a map, services, weekly hours, blocked time, requests, job actions (on the way, quote, start and finish with OTP)
- [x] Admin: pending providers, view document, verify or reject
- [x] Vitest for slot-grid and format helpers; client build passes
- Known limits, written down on purpose:
  - The weekly-hours editor shows one working window per day. The API accepts split shifts; the UI can add them later.
  - Booking pages refresh by polling every 10 seconds until Phase 4 adds live Socket.IO updates.
  - The login page does not redirect someone who is already logged in.

## Phase 4: Communication (paper V-B)  `[x]`
- [x] Socket.IO with cookie auth, booking rooms
- [x] Chat inside a booking only, message history
- [x] Live booking-status events
- [x] In-app notifications plus an e-mail adapter (mock by default)
- Not done, on purpose: no real SMTP adapter (the adapter has `mock` and `log`; see PAPER_SYNC row 8),
  and no read receipts or typing indicators in chat.

## Phase 5: Payments, Invoice, Reviews, Issues (paper V-C)  `[x]`
- [x] Payment model and state (`payment.state.js`): UNPAID, PAID or FAILED, opening only after COMPLETED
- [x] Mock gateway adapter plus Razorpay test-mode adapter with webhook signature check
- [x] Cash payment: the provider records it, the customer confirms
- [x] PDF invoice with warranty period
- [x] Reviews, one per completed booking, updating the rating sums
- [x] Warranty issues within warranty days create a free revisit booking
- Not done, on purpose: refunds (PAID is final), and the Razorpay adapter has not been run against
  Razorpay's servers (owner chose the test checkout on 2026-12-06).

## Phase 6: Production Hardening (added 2026-12-06)  `[x]`
Goal: handle the edge cases a real deployment meets. Each case is listed with its handling in
[docs/EDGE_CASES.md](docs/EDGE_CASES.md); every server-side case gets a test.
- [x] Accounts: phone normalisation, per-account lockout, token versions (log out everywhere),
      change password, forgot/reset password by e-mail, profile edit, account deletion (anonymise)
- [x] Admin: suspend/reactivate users (sessions and sockets cut, provider's future bookings cancelled)
- [x] Location sanity: coordinates must be inside India for providers, bookings and search
- [x] Booking abuse limits: at most 5 unanswered requests per customer and 2 per provider, reschedule cap of 3
- [x] No-show sweep, admin cancel/complete for stuck jobs, "needs attention" list
- [x] Chat redacts phone numbers and e-mails until the booking is accepted
- [x] Payments: webhook amount check, customer can dispute a recorded cash payment, unpaid reminder
- [x] Review moderation (hide/unhide with rating sums kept exact)
- [x] Platform: request ids, origin check on writes, 503 for database trouble, crash handlers,
      graceful shutdown, notification TTL, pagination, /meta endpoint with server time, create-admin script
- [x] Also done: production start-up refuses contradictory settings (EC-34); sockets are cut whenever
      sessions are revoked, not only on suspension
- Not done, on purpose: a real SMTP adapter (production logs a warning instead), refunds, and the
  client side of these cases (EC-44 to EC-48), which comes with the Phase 9 UI.

## Phase 7: Matching and Ranking (paper VI-B)  `[x]`
- [x] Hard filters plus a weighted score with six factors
- [x] Bayesian rating; reliability from the last 30 decided requests, no-shows included (platform average from the Phase 2 counters)
- [x] Normal and urgent weight profiles in constants, editable by admin (audit logged)
- [x] Reason labels taken from the largest weighted terms, plus a "New" label
- [x] Ranked search endpoint (the UI cards come with the Phase 9 redesign)
- Choices the paper leaves open are listed in docs/PAPER_SYNC.md row 15. The ranking study that tunes
  the weights against human judgement is Phase 10 (NDCG@5); until then the weights are Table V.

## Phase 8: Problem Classifier (paper VI-C)  `[x]`
- [x] Dataset format and loader (`evaluation/classifier/data/`), with a starter set written by the
      developer and clearly labelled as such (real user descriptions must replace it before the
      paper reports numbers)
- [x] M1 keyword baseline (English, Hinglish, Hindi)
- [x] M2 TF-IDF on character n-grams plus logistic regression, in plain JavaScript
- [x] M3 LLM adapter: built but switched off (owner chose built-in only on 2026-12-06)
- [x] Confidence threshold, then fallback, then top 3 to choose from
- [x] Voice input with the Web Speech API: the API takes the recognised text like typed text; the
      microphone button itself is built with the Phase 9 screens (listed there)
- Every classified description is stored with the customer's final choice (180 days), so real
  labelled data builds up. Test-set numbers are Phase 10; details in docs/PAPER_SYNC.md rows 16 to 19.

## Phase 9: Product UI and Polish  `[x]`
- [x] New design system: tokens, components, light and dark themes with a toggle, no flash on load
- [x] Rebuild every screen (customer, provider, admin) in the new design
- [x] Client edge cases: session expiry, offline banner, error boundary, server-time offset
- [x] English and Hindi UI (i18next) for customer and provider screens; admin stays in English
- [x] PWA manifest and service worker
- [x] Admin analytics (counts only from real data), users, reviews, stuck bookings, ranking weights
- [x] Security review against the OWASP Top 10, rate-limit review
- [x] Seed about 50 providers for the demo city
- [x] "Describe your problem" box: classifier suggestions, top-3 choice, voice input (Web Speech API)

## Phase 10: Evaluation (paper VIII)  `[x]`
- [x] Concurrency experiment: naive check-then-insert compared with slot locks (raw output saved)
- [x] Latency script for the four endpoints in paper Table VIII (plain Node instead of k6)
- [x] Classifier evaluation script: accuracy and macro-F1 per language
- [x] NDCG@5 tool for the ranking study, SUS form and calculator
- [x] Results summary written only from saved outputs (R8.1)

## Phase 11: Deployment (later, when the owner asks)
- [ ] Deployment guide (Atlas, Render, Vercel), production env checklist

---

## Gate records

(Each phase's gate is pasted here when it closes.)

```
Gate for Phase 0, closed 2026-10-19
[x] npm run check:rules passes (12/12)
[x] npm test passes (server: 4 tests, including a real transaction on the in-memory replica set)
[x] docs/API.md lists every new endpoint (GET /api/v1/health)
[x] docs/PAPER_SYNC.md records every deviation from the paper (5 items so far)
[x] server/.env.example has every new variable
[x] Manual smoke test: `npm run db:start` initiated replica set rs0 on 27018; API started,
    connected as "replica set rs0", GET /api/v1/health returned {"ok":true,"db":true}
[x] Roadmap tasks ticked; nothing left open
[x] No git commands run
Notes: R4.3 checker was narrowed to server/src/modules after it flagged the HTTP status
on AppError (a false positive, not a rule change).
```

```
Gate for Phase 1, closed 2026-10-19
[x] npm run check:rules passes (12/12)
[x] npm test passes (29 tests: auth, providers, availability, documents, admin, health)
[x] docs/API.md lists every new endpoint (19 routes)
[x] docs/PAPER_SYNC.md: no new deviations in this phase
[x] server/.env.example has every new variable (UPLOAD_DIR, RATE_LIMIT_ENABLED)
[x] Manual smoke test on the seeded dev database: customer login; electrician search near
    Pune centre returned 3 verified providers nearest first (1.4, 4.9, 8.3 km) and left out the
    unverified one; admin pending queue showed that provider; customer got 403 on an admin route;
    re-running the seed without --reset refused to touch existing data
[x] Roadmap tasks ticked; create-admin script moved to Phase 9 and written down above
[x] No git commands run
```

```
Gate for Phase 2, closed 2026-10-19
[x] npm run check:rules passes (12/12); it first failed on 18 undocumented routes, which were then documented
[x] npm test passes (54 tests), including 4 concurrency tests:
    - 40 simultaneous requests for one slot, 5 rounds: exactly 1 success each round
    - overlapping 90-min and 60-min jobs: exactly 1 of 30 wins; a separate slot is booked once
    - accept vs. expiry racing, 8 rounds: API answer always matches the saved state
    - reschedule vs. new booking for the same slot, 3 rounds: exactly 1 wins
    Every booking test ends with an invariant check: active bookings own exactly their units,
    finished bookings own none.
[x] Sensitivity check (one-off, not a paper result): with the unique index dropped, 40 of 40
    simultaneous requests succeeded, so the concurrency test does catch double booking.
    The paper's numbers will come from the Phase 9 experiment script (R8.1).
[x] docs/API.md lists every new endpoint (18 routes)
[x] docs/PAPER_SYNC.md: rows 6 (reschedule transition) and 7 (lead time, HOLD_EXPIRED) added
[x] server/.env.example: no new variables in this phase
[x] Manual smoke test against the seeded dev DB with the real clock: customer booked Sunil P.'s
    fan installation; a second customer got 409 SLOT_TAKEN with next free slot 10:00; the provider
    saw only locality/city before accepting and the full address and phone after; wrong OTP gave
    400; correct OTPs moved the job to IN_PROGRESS and COMPLETED; history:
    create > accept > depart > start > complete
[x] Roadmap tasks ticked; the early-finish unit release is written down as not done
[x] No git commands run
```

```
Gate for Phase 3, closed 2026-10-19
[x] npm run check:rules passes (12/12)
[x] npm test passes: server 54, client 12 (format and slot helpers); npm run build passes
[x] docs/API.md: no new endpoints in this phase
[x] docs/PAPER_SYNC.md: no new deviations in this phase
[x] server/.env.example: no new variables
[x] Manual smoke test in the browser against the seeded dev DB:
    - customer set a location on the map, searched electricians (3 verified, nearest first,
      "New" instead of a rating), logged in through ?next= back to the results, picked
      tomorrow 11:00 with Ramesh K., filled the address, booked; detail page showed
      "Waiting for provider", provider phone hidden, hold time shown
    - provider (Ramesh K.) saw the request on the dashboard; before accepting only
      "Shivajinagar, Pune" and no phone; after accepting the full address and phone;
      "I am on my way" disabled with a reason because the job is tomorrow
    - provider Profile, Services and Schedule pages rendered; fresh tab had a clean console
    - admin queue showed the pending demo provider; the document link served the demo PDF
      (200, application/pdf, Cache-Control private, no-store)
[x] Bugs found by the smoke test and fixed:
    - scripts/dev.js passed a tool-set PORT=5173 to the API; the API now ignores an outer PORT in dev
    - client showed "Something went wrong" when the proxy could not reach the API; now says
      the server is not responding
    - seed marked providers verified without any document, so "Documents checked by admin" was
      untrue for demo data (R8.2); each demo provider now gets a generated PDF that states it is
      not a real ID and goes through submit, then approve
    - root `npm run seed -- --reset` did not forward --reset; fixed
[x] Roadmap tasks ticked; known limits written down above
[x] No git commands run
```

```
Gate for Phase 4, closed 2026-10-19
[x] npm run check:rules passes (13/13; R3.2 is now checked automatically, see Rule Book change log)
[x] npm test passes: server 69 (15 new: chat 6, notifications 5, realtime 4), client 12; build passes
[x] docs/API.md: 5 new routes plus the Socket.IO events table
[x] docs/PAPER_SYNC.md: rows 8 (e-mail adapter instead of SMTP) and 9 (sockets announce, REST reads)
[x] server/.env.example: EMAIL_PROVIDER, EMAIL_FROM added
[x] Rule book change made before the code: socket.io-client added to [server-dev] (tests only)
[x] Manual smoke test in the browser against the seeded dev DB:
    - customer logged in and opened a PENDING booking; a script acting as the provider sent a chat
      message and accepted; within about 1.5 s and with no reload the page showed Confirmed, the
      provider's phone, the start OTP and the chat message; the bell showed 2 unread
    - customer replied through the chat box; the message showed once (POST reply and socket event
      are de-duplicated)
    - bell dropdown listed "Booking confirmed" and "New message from Ramesh K."; Mark all read -> 0
[x] Problems found and fixed during the phase:
    - an inline handler and schema were written in notifications.routes.js (breaks R3.2); split into
      controller and validation files, and the checker now catches this
    - the header rendered two bells (desktop and mobile), doubling fetches and listeners; now one
    - homeFor lived in a hook file, which broke React fast refresh in dev; moved to lib/roles.js
[x] No git commands run
```

```
Gate for Phase 5, closed 2026-12-06
[x] npm run check:rules passes (13/13)
[x] npm test passes: server 93 (24 new: payments 11, Razorpay adapter 4, reviews 4, issues 5),
    client 15; npm run build passes
[x] docs/API.md: 17 new routes, payment/issue socket events
[x] docs/PAPER_SYNC.md: rows 10 (mock gateway, Razorpay untested live), 11 (hourly billing rule),
    12 (two-step warranty revisit)
[x] server/.env.example: PAYMENT_PROVIDER, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET
[x] Manual smoke test in the browser (2026-10-19): a completed booking showed UNPAID Rs. 299; the
    test checkout ("no real money moves") paid it; the invoice PDF rendered with line items, PAID
    (Online) and the warranty end date (year added after this check); a 5-star review appeared on
    the public profile as "Demo C."; a warranty issue booked a Rs. 0 revisit at the same address
[x] Problems found and fixed: invoice dates lacked the year; two test jobs collided on one slot
    (completed jobs keep their locks), fixed with explicit start units; a non-warranty revisit
    reserved a slot before being refused, now checked first
[x] No git commands run
Notes: the gate run was interrupted on 2026-10-19 and completed on 2026-12-06, after MongoDB was
removed from the dev machine; tests now use the downloaded official binary (R7.1 change log).
```

```
Gate for Phase 6, closed 2026-12-06
[x] npm run check:rules passes (13/13); it first failed on R5.6 (the new routes were undocumented) and
    R7.2 (no meta test); both fixed
[x] npm test passes: server 130 (37 new: account 8, admin tools 6, booking hardening 8,
    payment hardening 4, meta 5, config 2, plus chat, documents, realtime and notification
    additions), client 15
[x] docs/EDGE_CASES.md: 48 cases, each with its handling and its test (or "checked by hand"
    for crash handling, shutdown, rate limits and create-admin)
[x] docs/API.md: 17 new routes, conventions for phone formats, India bounds and paging,
    503 codes and request ids
[x] docs/PAPER_SYNC.md: rows 13 (system and admin transitions) and 14 (production readiness);
    duplicate rows 10-12 from an earlier restore removed
[x] server/.env.example: COOKIE_SAMESITE; EMAIL_PROVIDER default documented
[x] Manual smoke test against the seeded dev DB on Docker MongoDB (2026-12-06), through the
    Vite proxy: /health and /meta answered with request ids; login with "+91 90000 00002"
    worked; /bookings returned page and hasMore; profile e-mail set; log out everywhere ended
    the session (401 after); forgot-password printed the link in the server log; the token
    reset the password once and a second use gave RESET_TOKEN_INVALID; search at 0,0 gave
    VALIDATION_ERROR; admin users (12 providers), attention and reviews lists answered.
    create-admin was run on a throwaway database: refused a short password and a duplicate
    phone, normalised "+91 90000 99999", and the database was dropped afterwards
[x] Problems found and fixed: the "log" e-mail adapter printed only the subject, so reset links
    could not be followed in development (it now prints the text); the concurrency test hit the
    new pending limit (fresh customers per round, assertion unchanged); the Docker database had
    never been seeded (seeded)
[x] No git commands run
```

```
Gate for Phase 7, closed 2026-12-06
[x] npm run check:rules passes (13/13)
[x] npm test passes: server 141 (11 new in ranking.test.js: the paper's Bayesian example
    4.33, every factor formula, urgent vs normal order, reason labels and "New", the 48-hour
    free-time filter, requested time and urgent, reliability with a no-show, admin weights with
    audit and validation, ratings changing the order, honest price labels), client 15
[x] docs/API.md: search query and result fields, a "Ranking" section with every formula,
    2 new admin routes (GET and PUT /admin/ranking-weights)
[x] docs/PAPER_SYNC.md: row 15 (ranking details the paper leaves open)
[x] server/.env.example: no new variables (weights live in the database, defaults in constants)
[x] Manual smoke test on the seeded dev DB (Sunday, so every provider is free Monday 09:00):
    normal search ranked Sunil P. (1.4 km) 0.51, Ramesh K. (4.9 km) 0.47, Imran S. (8.3 km) 0.47;
    urgent search kept the order with a wider gap (0.58 / 0.48 / 0.44) and put
    "Free tomorrow at 09:00" before distance in the labels for the farther two
[x] Problem found and fixed: with equal prices every provider was labelled "Lowest price here";
    the label now needs a real price difference (test added)
[x] No git commands run
```

```
Gate for Phase 8, closed 2026-12-06
[x] npm run check:rules passes (13/13)
[x] npm test passes: server 153 (12 new in classifier.test.js: normalisation, char_wb n-grams
    matching scikit-learn, M1 in three languages and whole-word short keywords, TF-IDF norms,
    M2 training and save/load, the shipped model, M3 request shape and every failure path with
    a fake client, the M2 -> M3 -> top 3 flow, the API, contact redaction, the choice once /
    owner / 60-minute rules, a double click), client 15
[x] Dependency: @anthropic-ai/sdk added to the allow-list with a change-log entry before install
    (R1.4); imported only when CLASSIFIER_LLM=anthropic, so no key is needed (R1.5)
[x] docs/API.md: "Problem classifier" section, 2 new routes (POST /classify, POST /classify/:id/choice)
[x] docs/PAPER_SYNC.md: rows 16 to 19 (JavaScript M2 details, developer-written starter set,
    M3 provider and settings, flow details)
[x] docs/EDGE_CASES.md: EC-49 to EC-56
[x] server/.env.example: CLASSIFIER_LLM, CLASSIFIER_LLM_MODEL (and a commented ANTHROPIC_API_KEY)
[x] Training: node evaluation/classifier/train.js on the developer-written starter set (480 rows,
    split 360 / 60 / 60 by category and language, test held out). Validation accuracy 78.3%,
    macro-F1 78.1% (raw output: evaluation/classifier/results/train-2026-12-06.json). These are
    developer-written data, not a result about real users
[x] Problem found and fixed: with 240 rows M2 reached 46.7% on validation; a learning curve showed
    the data size was the limit, so the starter set was doubled to 480 rows and min_df set to 1
    (scikit-learn's default)
[x] Problem found and fixed: the "[number hidden ...]" marker drowned short descriptions; the
    models now see the words only, while the stored text keeps the marker (test added)
[x] Manual smoke test on the dev server: "bathroom ka nal tapak raha hai" -> plumber 0.917 (M2),
    a Hindi AC description -> ac_repair 0.922, "help me please" -> top 3 to choose from,
    "12345" -> method none with no suggestions, choice saved once then 409 ALREADY_CHOSEN
[x] Known limit recorded: a short word sharing letters with a category ("acid" -> AC repair, EC-56)
[x] No git commands run
```

```
Gate for Phase 9, closed 2026-12-06
[x] npm run check:rules passes (13/13)
[x] npm test passes: server 158, client 52 (12 files, including i18n/hi.test.js checking every
    customer/provider string and server notification template has a Hindi entry); npm run build passes
[x] docs/API.md matches every route, including rate limits (global 600/min, search, upload,
    reviews and mock-checkout limits verified)
[x] docs/PAPER_SYNC.md: row 20 records English/Hindi UI scope and unreviewed translation limit
[x] docs/EDGE_CASES.md: EC-09 updated for new rate limits; EC-44 to EC-48 document client edge cases
[x] server/.env.example has every variable read in env.js (verified by R3.6)
[x] Security pass: `npm audit` reports 0 vulnerabilities; OWASP/rate-limit caps reviewed in
    server/src/middleware/rateLimit.js, origin.js, auth.js and helmet
[x] Manual smoke test of the phase's main flow in a live browser: completed full E2E walkthrough on
    http://localhost:5173 in Chrome across light/dark themes, English/Hindi (admin English-only),
    and 390x844 mobile width covering customer (search, Fixed & Inspection bookings, pre-acceptance
    chat redaction, test checkout, PDF invoice, review, warranty issue, cash confirm), provider
    (accept, depart, quote, OTP, complete, cash), and admin (verify provider, resolve issue).
    Fixes applied and re-verified live in Chrome: mobile logged-out header overflow (Header.jsx),
    demo-city quick pick & ?lat=&lng= BookingForm pin (LocationDialog/ProviderCard/SearchResults/
    ProviderPage), /provider/profile button a11y (Form.jsx/Profile.jsx), role-specific QuoteView &
    approveQuote timeline copy, ChatPanel Hindi redaction markers, Provider Hindi hint match,
    skip-link translation, and form name/aria-label attributes across parts.jsx/ProblemBox.jsx
    (0 runtime console errors and 0 failed app requests; minor DevTools autofill label hints on
    earlier multi-modal flow noted).
[x] Roadmap tasks ticked; browser walkthrough verified above
[x] No git commands run
```

```
Gate for Phase 10, closed 2026-12-06
[x] npm run check:rules passes (13/13)
[x] npm test passes: server 158, client 52; npm run build passes
[x] docs/API.md: no new API endpoints added in this phase
[x] docs/PAPER_SYNC.md: row 2 updated (plain Node evaluation scripts instead of k6); row 21 added
    (NDCG@5 and SUS tools built and self-tested; human participant studies not fabricated, R8.1)
[x] server/.env.example: no new variables added
[x] Manual / automated evaluation runs on Docker MongoDB 8.3.17 (`kaamsetu_eval`, M3 off):
    - Concurrency (`evaluation/concurrency.js`, 50 trials x 100 parallel requests): Naive
      check-then-insert averaged 94.26 bookings/trial with 50/50 double-booking trials;
      KaamSetu `slot_locks` averaged 1 booking/trial with 0/50 double bookings for both
      same-unit and overlapping-length races (`allSlotLockInvariantsHeld: true`).
      Raw output: `evaluation/results/concurrency.json`.
    - Latency (`evaluation/latency.js`, 50 concurrent workers, 200 requests/endpoint,
      47 verified providers): Search p50=429.16 ms / p95=809.62 ms; Create booking
      p50=1166.43 ms / p95=2643.42 ms; Accept p50=1068.68 ms / p95=2682.11 ms; Classify
      p50=162.08 ms / p95=228.05 ms (0% error rate across all 4).
      Raw output: `evaluation/results/latency.json`.
    - Classifier (`evaluation/classifier/evaluate.js`, 60-row held-out test split of
      developer-written `starter.developer.jsonl`, M3 off): M1 80.0% acc / 82.0% macro-F1
      (en 61.3%, hinglish 91.3%, hi 88.3%); M2 81.7% acc / 81.4% macro-F1 (en 70.7%,
      hinglish 81.3%, hi 84.3%, top-3 95.0%). Raw output: `evaluation/results/classifier.json`.
    - Ranking NDCG@5 (`evaluation/ranking/scenarios.js`, `ndcg.js`) & SUS (`evaluation/sus/`):
      forms, templates and calculators built and mathematically self-tested
      (`ranking-selftest.json`, `sus-selftest.json`); `ranking.json` and `sus.json` record
      0 human participants (`awaiting_human_judgments` / `awaiting_human_participants`, R8.1).
    - Summary written strictly from saved JSON outputs: `evaluation/results/SUMMARY.md`.
[x] Roadmap tasks ticked; pending human studies (NDCG@5, SUS) and M3 off state written down honestly
[x] No git commands run
```
