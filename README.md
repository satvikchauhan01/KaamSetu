# KaamSetu

A local services marketplace (final year project). Customers find nearby electricians, plumbers and other workers, book a time slot, and track the job from booking to payment. Built with the plain MERN stack: MongoDB, Express, React and Node.js.

- **Rules every change must follow:** [RULEBOOK.md](RULEBOOK.md)
- **What is built and what is next:** [ROADMAP.md](ROADMAP.md)
- **API reference:** [docs/API.md](docs/API.md)
- **Where the code differs from the paper:** [docs/PAPER_SYNC.md](docs/PAPER_SYNC.md)
- **Production edge cases and how each is handled:** [docs/EDGE_CASES.md](docs/EDGE_CASES.md)

## Requirements

- Node.js 22 or newer
- **Either** Docker Desktop (running) **or** MongoDB 8 installed with `mongod` on your PATH
- The tests do not need either: they download the official MongoDB binary once (about 100 MB) if `mongod` is not installed

## First-time setup

```
npm install
copy server\.env.example server\.env      (on macOS or Linux: cp server/.env.example server/.env)
```

Then open `server/.env` and replace `JWT_SECRET` and `OTP_SECRET` with long random strings.

## Running

KaamSetu needs MongoDB **transactions**, which only work on a replica set. `npm run db:start` starts a one-node replica set on port **27018**:

- with `mongod` installed, it runs it with its data in `.mongo-data/`;
- otherwise it uses Docker: a container named `kaamsetu-mongo` (image `mongo:8`, data in the Docker volume `kaamsetu-mongo-data`, reachable only from this computer). The container restarts with Docker Desktop, so later you only need `npm run db:start` if it was stopped.

It does not touch any MongoDB service you already have on port 27017.

Terminal 1, the database (with `mongod` keep it open; with Docker it returns once the container is up):

```
npm run db:start
```

Terminal 2, the app:

```
npm run dev
```

Open the app at **http://localhost:5173**. Booking pages, job lists and the notification bell update live over Socket.IO. E-mails are not really sent: with `EMAIL_PROVIDER=mock` they stay in memory, and with `log` they are printed in the server log. The API runs at http://localhost:5000; the React dev server forwards `/api` to it, so you only ever open port 5173. Health check: http://localhost:5000/api/v1/health.

**Forgot password** works for accounts that gave an e-mail address. In development the e-mail adapter is `log`, so the reset link appears in the server log in terminal 2.

## Admin accounts

Sign-up never creates admins. On a fresh database (or in production) create one with:

```
npm run create-admin -- --phone 9876543210 --name "Your Name"
```

It asks for a password of at least 12 characters (or reads it from the `ADMIN_PASSWORD` environment variable).

**Windows PowerShell** drops the `--` before passing the command to npm, so npm swallows `--phone` and
the script says "Give a 10-digit Indian mobile number". From the `server` folder, call the script with
node instead (the same works for the seed: `node src/seed/seed.js --reset --city lpu`):

```
node scripts/create-admin.js --phone 9876543210 --name "Your Name"
```

## Demo data

With the database running:

```
npm run seed               # only works on an empty database
npm run seed -- --reset    # wipes the KaamSetu dev database and seeds again
```

All demo accounts use the password `demo1234`. The data is fake on purpose: phone numbers start with 90000, there are no made-up ratings, and each demo provider's "ID proof" is a generated PDF that says it is not a real document.

| Role | Phone |
|---|---|
| Admin | 9000000001 |
| Customers | 9000000002, 9000000003 |
| Providers | 9000000100 to 9000000149 (50 providers across all 10 categories; 9000000111, 9000000120 and 9000000132 are waiting for the document check) |

The demo city is Pune. `--city lpu` places the same providers around Lovely Professional University,
Phagwara instead (cities live in `server/src/seed/seed.cities.js`); build the client with the same key
(`VITE_DEMO_CITY=lpu`) so the map and the "demo city" button open there.

Seeding a public site (for example the live Atlas database, from your PC with `MONGO_URI` pointing at it):

```
npm run seed -- --reset --city lpu --lock-demo-admin
npm run create-admin -- --phone 9xxxxxxxxx --name "Your Name"
```

`--lock-demo-admin` creates the demo admin switched off, because its password is in this repository;
`create-admin` then adds your own admin (it asks for the password). The other demo accounts stay usable
by anyone who reads this README. The demo "ID proof" files are written to the machine that runs the
seed, so on a hosted server the admin cannot open them.

## Problem classifier

The "describe your problem" box suggests a category with a small model built into the server
(TF-IDF on character n-grams + logistic regression, paper Section VI-C). It works in English,
Hinglish and Hindi with no API key. The trained model is `server/src/modules/classifier/model/m2.json`.

```
node evaluation/classifier/train.js   # retrain after changing the data; raw output goes to evaluation/classifier/results/
```

The starter data in `evaluation/classifier/data/` was **written by the developer**, not collected from
users (see the README there). Every description typed in the app is stored with the category the
customer finally chose, so it can replace the starter data later.

Optional M3 (off by default): when the built-in model is unsure, ask Claude before showing the top 3.
Set `CLASSIFIER_LLM=anthropic` in `server/.env` and give the Anthropic SDK credentials:

```
ant auth login        # or set ANTHROPIC_API_KEY in server/.env
```

Server-side fallback models are enabled for these calls. Any failure (no credentials, timeout, an
answer outside the ten categories) simply shows the top 3 instead.

## Languages

Customer and provider screens are available in English and Hindi (the language button in the
header, which shows "हिन्दी" or "English", or Settings, Language). The choice is saved to the account, so it follows the user to another
device. In-app notifications are shown in the reader's language; e-mails stay in English. The admin
console is English only.

The Hindi text lives in `client/src/i18n/hi/`, one file per area. The English text in the code is the
key, so a missing entry falls back to English; `npm test` fails if any customer or provider string or
server notification template has no Hindi entry.

## Tests and rule checks

```
npm test              # server tests (own in-memory replica set) + client unit tests
npm run check:rules   # automated Rule Book checks
npm run build         # production build of the React client
```

## Evaluation (Phase 10)

All evaluation scripts use plain Node.js and save raw JSON outputs under `evaluation/results/` (see [evaluation/README.md](evaluation/README.md) and [evaluation/results/SUMMARY.md](evaluation/results/SUMMARY.md)):

```
node evaluation/concurrency.js --trials 50 --requests 100   # naive vs slot_locks
node evaluation/latency.js --concurrency 50 --requests 200  # p50 / p95 on 4 endpoints
node evaluation/classifier/evaluate.js                      # M1 & M2 on held-out test split
node evaluation/ranking/ndcg.js --self-test                 # NDCG@5 tool (study template in evaluation/ranking/)
node evaluation/sus/calculate.js --self-test                # SUS calculator (forms in evaluation/sus/)
```

## Deploying (Vercel + Render)

The API runs on Render and the React app on Vercel. Vercel forwards `/api` and `/socket.io`
to Render (`client/vercel.json`), so the browser only talks to the Vercel address and the login
cookie stays first-party (it works in Safari, on iPhones and in private windows).

1. In `client/vercel.json`, replace `YOUR-SERVICE.onrender.com` with your Render address.
2. Render environment: `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `OTP_SECRET`,
   `CLIENT_URL=https://your-app.vercel.app`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax`,
   `TRUST_PROXY=2`.
3. Vercel project: Root Directory `client`, framework Vite, build `npm run build`, output `dist`.
   Do **not** set `VITE_API_URL`. If the install step fails, set the Install Command to `cd .. && npm ci`.
4. Check: `https://your-app.vercel.app/api/v1/health` answers like the Render health URL; after a
   log in and a page reload you are still logged in.

Vercel cannot forward WebSockets, so live updates run on Socket.IO long-polling through the rewrite.
On Render's free plan the service sleeps after 15 idle minutes (open the health URL before a demo),
and uploaded documents are lost on every redeploy or restart.

## Project layout

```
server/            Express + Mongoose API
  src/config/      environment, database, business constants
  src/modules/     one folder per feature (model, service, controller, routes, validation)
  tests/           node:test + supertest
client/            React app (Vite, React Router, Tailwind, Leaflet)
  src/pages/       customer, provider and admin screens
  src/components/  shared UI, slot picker, map, booking actions
scripts/           rule checker and dev runner (Node built-ins only)
docs/              API reference, paper sync notes, edge-case catalogue
evaluation/        experiment scripts and raw results (Phase 10)
```
