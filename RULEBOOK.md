# KaamSetu Rule Book

Every phase in [ROADMAP.md](ROADMAP.md) must follow every rule in this file. A phase is **not done** until its Phase Gate (section 10) passes and is recorded in the roadmap.

If a rule has to change, change this file **first** and add a dated line to the Change Log at the bottom. Never break a rule silently and fix the rule book later.

Rules marked **[auto]** are checked by `npm run check:rules` (see `scripts/check-rules.js`). The rest are checked by hand at the Phase Gate.

---

## 1. Stack: plain MERN

- **R1.1** The stack is MongoDB, Express, React and Node.js only. **JavaScript only, no TypeScript.** **[auto]**
- **R1.2** No Next.js, no Python, no other backend framework, no GraphQL, and no ODM other than Mongoose.
- **R1.3** Every `package.json` uses ES modules (`"type": "module"`). **[auto]**
- **R1.4** Only dependencies listed in section 2 may be installed. To add one, first add it to the list with a reason and a Change Log entry. **[auto]**
- **R1.5** External services (payment gateway, LLM, e-mail) are **optional adapters**. With no API keys set, the app must still run and every test must still pass, using built-in mock adapters.

## 2. Allowed dependencies

The checker reads this block. Keep one package per line, with a reason after `#`.

```allowed-deps
[server]
express              # HTTP server (v5 handles async errors)
mongoose             # MongoDB ODM, transactions, schemas
bcryptjs             # password hashing (pure JS, no native build)
jsonwebtoken         # auth tokens
cookie-parser        # read the httpOnly auth cookie
cors                 # restrict API to the client origin
helmet               # secure HTTP headers
express-rate-limit   # brute-force protection on auth / OTP / booking
zod                  # request validation
dotenv               # load .env in development
multer               # provider document uploads
socket.io            # chat and live status (Phase 4)
pdfkit               # invoice PDF (Phase 5)
@anthropic-ai/sdk    # optional M3 classifier adapter (Phase 8); imported only when CLASSIFIER_LLM=anthropic

[server-dev]
supertest                    # API tests
mongodb-memory-server-core   # in-memory replica set for tests, uses installed mongod
socket.io-client             # tests for Socket.IO auth, rooms and live events (Phase 4)

[client]
react
react-dom
react-router-dom     # routing
leaflet              # maps (OpenStreetMap tiles)
react-leaflet        # React bindings for Leaflet
socket.io-client     # chat and live status (Phase 4)
i18next              # English / Hindi UI (Phase 8)
react-i18next        # English / Hindi UI (Phase 8)
lucide-react         # icon set for the Phase 9 design (tree-shaken SVG components)
@fontsource-variable/plus-jakarta-sans  # self-hosted UI font (Phase 9): no third-party font requests, works offline in the PWA

[client-dev]
vite
@vitejs/plugin-react
tailwindcss          # styling (as in the paper)
@tailwindcss/vite    # Tailwind v4 Vite plugin
vitest               # client unit tests
```

The root `package.json` has **no dependencies**. Root scripts use Node built-ins only.

## 3. Project structure

- **R3.1** Fixed layout:
  ```
  server/src/
    app.js            Express app (no listen, used by tests)
    server.js         HTTP server, Socket.IO, schedulers
    config/           env.js, db.js, constants.js
    middleware/       auth, validate, error, rate limits
    utils/            logger, errors, time, otp ...
    modules/<name>/   <name>.model.js, .service.js, .controller.js, .routes.js, .validation.js
  server/tests/       <module>.test.js, helpers/
  client/src/
    api/  components/  pages/  hooks/  lib/
  ```
- **R3.2** Business logic lives in `*.service.js`. Controllers only read the request and send the response. Routes only wire middleware and controllers. **[auto: no inline `(req, res)` handlers or zod schemas in `*.routes.js`]**
- **R3.3** No source file over **300 lines** in `server/src` or `client/src`. Split it. **[auto]**
- **R3.4** No `console.log` in `server/src`. Use `utils/logger.js`. **[auto]**
- **R3.5** `process.env` is read **only** in `server/src/config/env.js`. **[auto]**
- **R3.6** Every variable read in `config/env.js` is listed in `server/.env.example`. **[auto]**
- **R3.7** No magic numbers for business rules. The slot length (30 min), hold time (15 min), ranking weights, OTP attempts and so on live in `config/constants.js`.
- **R3.8** Comments explain *why*, not *what*. Match the style of the surrounding code.

## 4. Data and correctness (the core research claims)

- **R4.1** Every write that touches `slot_locks` runs **inside a MongoDB transaction** together with the matching booking change.
- **R4.2** Never "check, then insert" for slots. The unique index on `slot_locks (providerId, date, unit)` is the **only** source of truth for who owns a slot. Free-slot listings are only a hint for the UI.
- **R4.3** A booking's `status` changes **only** through the state machine in `modules/bookings/booking.state.js`. The same goes for any other `status` field: it is assigned only in a `*.state.js` file. **[auto]**
- **R4.4** Payment status is separate from booking status. Payment can start only after the booking is `COMPLETED`.
- **R4.5** Slot dates are stored as `YYYY-MM-DD` strings in platform time (Asia/Kolkata, UTC+5:30). A unit is an integer `0..47` (minutes since midnight / 30). Timestamps are stored as UTC `Date`.
- **R4.6** Money is stored as **integer paise**, never as floating-point rupees.
- **R4.7** Indexes are declared in the model file, next to the schema.

## 5. API

- **R5.1** REST under `/api/v1`, JSON only.
- **R5.2** Every body, query and params is validated with zod **before** the controller runs. Controllers read validated data from `req.valid`.
- **R5.3** Errors always look like `{ "error": { "code": "SOME_CODE", "message": "...", "details": ... } }`, with the correct HTTP status: 400 validation, 401 not logged in, 403 wrong role or not owner, 404, 409 conflict, 429 rate limit, 500.
- **R5.4** Every non-public route uses `requireAuth` and, where relevant, `requireRole(...)`. Ownership (for example "is this my booking?") is checked in the service.
- **R5.5** Responses never include `passwordHash`, OTP values (except the customer's own OTP), or the other party's phone or exact address before acceptance (R6.4).
- **R5.6** Every endpoint is listed in [docs/API.md](docs/API.md) in the same phase it is added, as `METHOD /api/v1/path`. **[auto]**

## 6. Security and privacy

- **R6.1** Passwords are hashed with bcrypt, cost ≥ 10.
- **R6.2** The JWT lives in an `httpOnly`, `sameSite=lax` cookie. The client never stores tokens in `localStorage`. **[auto]**
- **R6.3** Secrets live only in `.env`, which is git-ignored. `.env.example` uses dummy values. **[auto, .gitignore]**
- **R6.4** **Contact masking.** The provider's phone number and the customer's exact address are shown only after the booking is accepted, and only to the two parties in it.
- **R6.5** **OTPs** are 4 digits and derived with HMAC from a server secret and the booking id. They are never stored and are shown only to the customer. A booking gets at most 5 wrong tries, then a 10-minute lock.
- **R6.6** Auth, OTP and booking endpoints are rate limited.
- **R6.7** Use `helmet`, and limit CORS to `CLIENT_URL`.
- **R6.8** Uploads are type-checked and size-limited, and stored outside any public folder. Verification documents are readable by admins only.
- **R6.9** Payment webhooks are trusted only after the signature is verified.
- **R6.10** Every admin action is written to the audit log.

## 7. Testing

- **R7.1** Server tests use `node:test` and `supertest` against an in-memory MongoDB **replica set** (`mongodb-memory-server-core`). It uses the installed `mongod` if there is one, otherwise the official binary it downloads once and caches.
- **R7.2** Every server module has tests for the happy path, a validation failure and an auth or role failure. The booking engine also has a **concurrency test**. **[auto: each module has a test file]**
- **R7.3** `npm test` passes with zero failures before a phase is closed. A skipped test needs a written reason in the roadmap.
- **R7.4** **Never weaken or delete a test to make it pass.** Fix the code, or record the problem in the roadmap.
- **R7.5** From Phase 3, `npm run build -w client` must succeed, and client logic outside components (slot grids, formatting) has vitest tests.

## 8. Honesty and research integrity

- **R8.1** No invented numbers anywhere: docs, UI, seed data or the paper. Evaluation numbers come only from scripts in `evaluation/`, with the raw output saved next to them.
- **R8.2** The UI never claims more verification than the admin actually did. Say "Documents checked by admin", never "Police verified".
- **R8.3** Any way the code differs from the research paper is recorded in [docs/PAPER_SYNC.md](docs/PAPER_SYNC.md), so the paper can be updated.
- **R8.4** Seed data is obviously fake: names from a fixed list, phone numbers `90000xxxxx`, and the password documented in the README.

## 9. Process

- **R9.1** **No git commits.** Never run `git init`, `git add`, `git commit`, `git push` or any command that changes git history. The project owner commits.
- **R9.2** Phases run **in roadmap order**. A phase starts only after the previous phase's gate is recorded. Any scope change goes into the roadmap before the code.
- **R9.3** API docs and paper-sync notes are updated in the same phase as the code they describe.
- **R9.4** The README run instructions must work at the end of every phase.

## 10. Phase Gate (copy into the roadmap when closing a phase)

```
Gate for Phase N, closed YYYY-MM-DD
[ ] npm run check:rules passes
[ ] npm test passes (server), with client build + tests from Phase 3
[ ] docs/API.md lists every new endpoint
[ ] docs/PAPER_SYNC.md records every deviation from the paper
[ ] server/.env.example has every new variable
[ ] Manual smoke test of the phase's main flow done (write what was tried)
[ ] Roadmap tasks ticked; anything not done is written down, not hidden
[ ] No git commands run
```

---

## Change Log

- 2026-10-19: Rule book created (Phase 0).
- 2026-10-19: Added `socket.io-client` to `[server-dev]` so the server can test socket auth, rooms and events end to end (Phase 4). Test-only; not shipped with the server.
- 2026-12-06: R7.1 updated: MongoDB is no longer installed on the dev machine, so tests fall back to the official binary that mongodb-memory-server downloads once. The app's database runs in Docker (see README).
- 2026-10-19: R3.2 is now partly checked automatically, after an inline handler slipped into a routes file during Phase 4 (fixed before the gate).
- 2026-12-06: Added `@anthropic-ai/sdk` to `[server]` for the M3 classifier adapter of paper VI-C (Phase 8). The owner chose built-in classification only, so the adapter is off by default and the SDK is loaded only when `CLASSIFIER_LLM=anthropic` is set (R1.5 still holds: no key needed to run or test).
- 2026-12-06: Added `lucide-react` and `@fontsource-variable/plus-jakarta-sans` to `[client]` for the Phase 9 redesign. Icons as React components instead of hand-drawn SVG; the font is bundled with the app, so no request goes to a font CDN (privacy, offline PWA).
- 2026-12-06: Installed `i18next` and `react-i18next` (on the `[client]` list since Phase 8) for the English / Hindi UI of Phase 9. The English text is the key, so a string without a Hindi entry still shows in English; `client/src/i18n/hi.test.js` fails when a customer or provider string has no Hindi entry.
- 2026-12-06: Security pass before release: `npm audit` reported 12 high-severity advisories. Fixed by in-range updates (mongoose 9.13, multer 2.5, engine.io 6.6.13, react-router 7.18.7), by moving `zod` from 3.25 to 4.6.7 (the only fixed line; validation errors now use `z.flattenError`), and by a root `overrides` entry that lifts `ws` to ^8.23.1 under socket.io-client. `npm audit` now finds 0. No package was added.
