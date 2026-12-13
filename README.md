# Incident Tracker

A full-stack (MERN) incident-tracking app: record incidents against services, work them through a strict status lifecycle (open → investigating → resolved, with reopen), keep a timeline of updates on each incident, and see at a glance how many incidents you have, how severe they are, and how long they typically take to resolve.

The codebase is split into two independently runnable packages:

- **`server/`** — Express + Mongoose API (CommonJS), with Zod request validation, a central error handler, a `$facet` stats aggregation, and a Jest + Supertest + in-memory-MongoDB test suite.
- **`client/`** — Vite + React SPA (ESM) with React Router, a single Axios layer with an error-normalizing interceptor, reusable badges/loader/error components, and pages for Dashboard, Incidents list, Create incident, Incident detail, Login, Register, and Access log.

**Authentication is OTP-based** (login ID + 6-digit one-time code → JWT), stored in separate `LoginAccount`/`OtpRequest` collections. The web UI requires login (route guard) and attaches the token to API calls. **Important:** the server does not yet enforce the token on incident/stats routes — anyone who can reach the API directly can still read and modify incidents until server-side enforcement lands (see [Authentication](#authentication) and [Known limitations](#known-limitations)). There is also no email/SMS provider yet: in development mode the code is shown on screen instead (see the dev-mode note below).

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, React Router 6, Axios 1 (plain CSS, no UI library) |
| Backend | Node/Express 4, Mongoose 8, Zod 3, jsonwebtoken 9 (OTP auth) |
| Database | MongoDB (Atlas or local `mongod`); tests use `mongodb-memory-server` |
| Tests | Jest 29 + Supertest 7 (backend only) |

## Prerequisites

- Node.js 18+ and npm
- A reachable MongoDB:
  - **Atlas:** a free cluster, a database user, and your IP allowlisted under *Network Access*, or
  - **Local:** MongoDB Community Server running on `mongodb://localhost:27017`

## Setup

```bash
# 1. Install dependencies (separate packages)
cd server && npm install
cd ../client && npm install

# 2. Configure environment (see below)
cp server/.env.example server/.env    # then edit server/.env (MONGO_URI, PORT, CLIENT_URL)
cp client/.env.example client/.env    # then edit client/.env (VITE_API_URL)

# 3. (Optional) Seed 4 deterministic incidents for /api/stats checks
cd server && node seed.js

# 4. Run the API (terminal 1) — http://localhost:5000 by default
npm run dev          # nodemon; or: npm start

# 5. Run the web app (terminal 2) — http://localhost:5173
cd ../client && npm run dev
```

Open http://localhost:5173 in the browser. Useful checks:

- `GET http://localhost:5000/api/health` → `{ success: true, data: { status: "ok", db: "connected", ... } }`
- After seeding, `GET http://localhost:5000/api/stats` → `byStatus {open:1, investigating:1, resolved:2}`, `bySeverity {P1:2, P2:2, P3:0, P4:0}`, `avgTimeToResolveMinutes: 37.5`
- Stop the API server and reload the web page → every page shows a "Cannot reach the server — is the backend running?" banner instead of breaking.

### Client production build

```bash
cd client && npm run build   # outputs client/dist/
```

## Environment variables

Server (`server/.env`):

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `MONGO_URI` | Yes — the server exits immediately if missing | — | MongoDB connection string (Atlas `mongodb+srv://…` or local) |
| `PORT` | No | `5000` | Port the API listens on. If 5000 is busy, set `PORT=5001` and update `VITE_API_URL` to match |
| `CLIENT_URL` | No | `*` (any origin) when unset | Origin allowed by CORS. Set to `http://localhost:5173` for local dev |
| `NODE_ENV` | No | `development` | `production` omits the `errors` array from error responses and never leaks stack traces |
| `OTP_SECRET` | Yes for real auth use | — (dev fallback exists) | HMAC-SHA256 secret used to hash OTP codes before storage. Set a long random value |
| `JWT_SECRET` | Yes for real auth use | — (dev fallback exists) | Secret used to sign/verify session JWTs (HS256, 1h expiry). Set a long random value |
| `OTP_TTL_SECONDS` | No | `120` | OTP lifetime in seconds (the server checks expiry in code; the TTL index only cleans up). Keep at 120 unless you have a reason to change it |
| `OTP_DEV_MODE` | No | `false` | **Development only.** When `true` *and* `NODE_ENV=development`, the OTP is printed to the server console and returned as `devOtp` — a stand-in for email/SMS. Never enable outside local development |

Client (`client/.env`):

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `VITE_API_URL` | No | `http://localhost:5000/api` | Base URL of the API, including the `/api` prefix. Set this when the server runs on a non-default port |

> Never commit a real `.env`. Both `.env` files are git-ignored; the checked-in `.env.example` files contain placeholders only.

## Features

- **Incident lifecycle with enforced transitions:** `open → investigating`, `open → resolved`, `investigating → resolved`, `resolved → investigating` (reopen). Everything else (e.g. `investigating → open`, `resolved → open`, no-ops) is rejected with 400. Resolving requires a resolution note; reopening clears `resolvedAt` and the note.
- **Timeline per incident:** every status change auto-appends an entry; manual updates (optionally carrying a valid status change) append too.
- **Filtering + pagination:** list by `status`, `severity`, `service`; newest first; `page`/`limit` with `total`/`totalPages` in the response.
- **Reliability stats:** one `$facet` aggregation returns counts by status, counts by severity, and average time-to-resolve in minutes (resolved incidents only, `null` when none).
- **Dashboard:** stat cards for the above plus the currently open incidents.
- **Two-layer validation:** Zod at the HTTP boundary (friendly per-field 400s) and Mongoose at the schema level (storage integrity), normalized to one error shape by the central error handler; the frontend mirrors the Zod rules for instant feedback and shows server errors when they still occur.
- **Backend-down handling:** the Axios interceptor detects network failures and every page shows a clear "is the backend running?" message.
- **DB-aware health check:** `GET /api/health` reports real connection state (200 when connected, 503 when not).
- **OTP login:** register a login ID + email, receive a 6-digit one-time code (2-minute validity, 3 attempts max, 30s resend cooldown, single-use), exchange it for a 1-hour JWT. The UI guards its pages and attaches the token automatically; server-side enforcement on incident routes is pending (see [Authentication](#authentication)).

## Authentication

Login is passwordless and OTP-based. Codes are generated server-side (`crypto.randomInt`, 6 digits), stored **only as HMAC-SHA256 hashes** (`HMAC(otp, OTP_SECRET)`) in the separate `OtpRequest` collection, compared with `crypto.timingSafeEqual`, valid for **2 minutes** (`OTP_TTL_SECONDS=120`), single-use, with a **maximum of 3 wrong attempts** and a **30s resend cooldown** (a new code invalidates the previous one). A failed attempt, an expired/locked code, and an unknown login ID all produce the same generic messages, so accounts cannot be enumerated. Accounts live in their own `LoginAccount` collection — incident data is untouched by auth.

```
REGISTER                 REQUEST OTP                  VERIFY OTP
POST /api/auth/          POST /api/auth/              POST /api/auth/
  register                 request-otp                  verify-otp
    │                        │                            │
    │  { loginId, email }   │  { loginId }               │  { loginId, otp }
    ▼                        ▼                            ▼
 LoginAccount created     OtpRequest created           hash match? ── no ──► 401 "Invalid OTP"
 (isVerified=false)       (hash only, expiresAt,       │              attempts++ (max 3, then locked)
                          attempts=0, consumed=false)  │ yes
                                                       ▼
                          delivery: dev-mode only      consumed=true, isVerified=true,
                          print + devOtp returned      lastLoginAt=now
                          (email/SMS stand-in)         │
                                                       ▼
                                                JWT (HS256, 1h) ──► client stores token
                                                       │
  subsequent API calls:  Authorization: Bearer <token>  (Axios request interceptor)
```

| Method & path | Description |
|---|---|
| `POST /api/auth/register` | Body `{ loginId (3–40, lowercase alnum), email }` → 201 account (`isVerified: false`). Registration alone does not log you in |
| `POST /api/auth/request-otp` | Body `{ loginId }` → 200. Unknown login IDs get the identical generic response (`If the account exists, an OTP was sent`) with no `devOtp`, so probing cannot enumerate accounts. Known accounts: previous codes invalidated, new code stored hashed; a second request within 30s → 429 |
| `POST /api/auth/verify-otp` | Body `{ loginId, otp }` → on success `{ token, loginId, isVerified: true, lastLoginAt }` (JWT, HS256, 1h). Wrong code → 401 with attempts remaining; 3 wrong → locked; expired → 401 `OTP expired`; consumed codes cannot be reused |
| `GET /api/auth/login-log` | Lists `{ loginId, isVerified, lastLoginAt, createdAt }` for every account — **never** OTPs or hashes. Currently public (see limitations) |

**Delivery stand-in (dev mode):** no email/SMS provider is configured. When `NODE_ENV=development` **and** `OTP_DEV_MODE=true`, the plain OTP is printed to the server console (`[DEV OTP] loginId=… otp=…`) and included as `devOtp` in the `request-otp` response, where the login page displays it in a clearly labelled hint. In every other configuration the OTP is **never** exposed. This is a development stand-in for real email/SMS delivery — do not enable it outside local development.

**Token storage (browser):** the SPA keeps the JWT in memory, mirrored to `sessionStorage`. Trade-off: memory-only loses the session on reload; `localStorage` survives forever but any injected script (XSS) can steal the token permanently; `sessionStorage` survives reloads within the tab and dies with the tab, bounding XSS exposure to the tab's lifetime. It is still JS-readable — this app has no httpOnly-cookie session.

**Current enforcement state:** the `requireAuth` middleware exists (Bearer-only, HS256 pinned, re-checks the account still exists and is verified, uniform 401 messages) but is **not yet applied to any route**. The UI route guard is therefore UX only — the incident/stats/login-log endpoints remain callable without a token until server-side enforcement lands.

## API summary

All responses use the envelope `{ success, data }` on success and `{ success: false, message, errors? }` on failure, where `errors` (validation failures only, omitted in production) is `[{ field: "<dot.path>", message: "<reason>" }]`.

| Method & path | Description |
|---|---|
| `GET /api/health` (also `/health`) | Server + database status; 200 `ok`/`connected` or 503 `degraded` |
| `POST /api/incidents` | Create. Body: `title` (required, 5–120 chars), `description` (optional, ≤2000), `service` (required), `severity` (`P1`–`P4`, required), optional `status` (default `open`) and `resolutionNote` (required when `status` is `resolved`). → 201 with the incident |
| `GET /api/incidents?status=&severity=&service=&page=&limit=` | Paginated list, newest first. → `{ incidents, pagination: { page, limit, total, totalPages } }` |
| `GET /api/incidents/:id` | One incident. Malformed or unknown id → 404 |
| `PATCH /api/incidents/:id` | Edit `title` / `description` / `service` / `severity` (at least one field; other keys ignored) |
| `PATCH /api/incidents/:id/status` | Body `{ status, resolutionNote? }`. Only the valid transitions above; resolving requires a non-empty `resolutionNote`. Sets/clears `resolvedAt`, auto-appends a timeline entry |
| `POST /api/incidents/:id/updates` | Body `{ message (1–1000 chars), statusChange?, resolutionNote? }`. Appends a timeline entry; a `statusChange` must be a valid transition (and resolving via update requires `resolutionNote`) |
| `DELETE /api/incidents/:id` | Deletes the incident → `{ id, deleted: true }` |
| `GET /api/stats` | `{ byStatus: {open, investigating, resolved}, bySeverity: {P1, P2, P3, P4}, avgTimeToResolveMinutes }` (average `null` when nothing is resolved) |
| `POST /api/auth/register` / `request-otp` / `verify-otp`, `GET /api/auth/login-log` | OTP auth endpoints — see [Authentication](#authentication) |

Unknown routes return 404 `{ success: false, message: "Route not found: <METHOD> <path>" }`. Validation failures return 400 `"Validation failed"` with the `errors` list. Invalid transitions return 400 with a message naming the valid next statuses.

## Tests

Backend suite (Jest + Supertest against an in-memory MongoDB — never touches your Atlas/local database):

```bash
cd server && npm test
```

**Latest result: 53/53 passing** (6 suites — 39 incident/stats/filter/transition/update tests, unchanged, plus 14 auth tests):

- `tests/incidents.test.js` — create valid/invalid (missing/short title, bad severity, resolved-without-note), get-by-id, malformed id 404, unknown id 404, edit, delete, empty-list pagination, and the Mongoose-`ValidationError` handler mapping (400 with `{field, message}` errors) driven through the model directly
- `tests/transitions.test.js` — every valid transition (incl. reopen clearing `resolvedAt`/note), invalid transitions → 400, resolve without/blank note → 400
- `tests/updates.test.js` — append, empty/missing/over-long message → 400, valid/invalid `statusChange`
- `tests/filtering.test.js` — status/severity/service filters, combined filters, newest-first, pagination
- `tests/stats.test.js` — known data → counts + `37.5` average; zero-resolved → `null`; empty DB → zeroed counts
- `tests/auth.test.js` — register normalization/400s; OTP issued as a 6-digit code with only its HMAC stored; identical generic response for unknown login IDs; 30s resend cooldown → 429; new OTP invalidates the previous one; successful verify → HS256-verifiable JWT + verified account; wrong OTP → 401; lockout after 3 wrong attempts (correct code still refused); expired OTP rejected via backdated `expiresAt` (no sleeping); consumed-OTP reuse rejected; `login-log` payload scanned to prove no `otpHash`/`devOtp`/plain OTP ever leaks

The first run downloads a `mongod` binary for `mongodb-memory-server` (needs network; can take a minute). There is no frontend test runner in this project — the client is verified by `npm run build` plus manual browser checks.

## Known limitations

- **Incident routes are not yet protected server-side.** OTP login exists and the UI guards its pages, but `requireAuth` is not mounted on the incident/stats/login-log routes, so the API is still directly callable without a token. Server-side enforcement is the next planned step; until then, treat the guard as UX, not security.
- **No real email/SMS delivery.** Codes reach the user only via the dev-mode stand-in (`OTP_DEV_MODE=true`: server console + `devOtp` in the response). Without an email provider, OTP login cannot work for real users.
- **No account recovery.** There is no password (OTP is the credential), no recovery flow, and no way to change an account's email. Losing access to the registered login ID means registering a new one.
- **No server-side logout invalidation.** A JWT stays valid until its 1h expiry (deleting/unverifying the account is the only early kill, via `requireAuth`'s re-check — once enforcement lands).
- **Per-account throttling only (so far).** The 30s resend cooldown and 3-attempt cap are per-loginId; there is no per-IP rate limiting yet, so distributed probing across many loginIds is not yet throttled.
- **No authorization granularity.** Every logged-in user can do everything (read/write/delete all incidents). There are no roles or per-user data ownership.
- **CORS falls back to `*` when `CLIENT_URL` is unset.** Set `CLIENT_URL` in `server/.env` for anything beyond throwaway local use.
- **List filters live in React state, not the URL** — refreshing or sharing the page loses the current filters/page.
- **The frontend keeps its own copy of the transition rules** (`client/src/utils/constants.js`) mirroring the server's map; if they drift, the server's 400 message is shown, but the buttons could mispredict. Keep the two in sync.
- **`avgTimeToResolveMinutes` is rounded to 2 decimals** and derived from stored timestamps; incidents created with a past `resolvedAt` via seed/test data skew it (by design, for hand-checkable fixtures).
- **No frontend automated tests** (see above); no pagination page-size control in the UI (API defaults to 20 per page, max 100 via query).
- The seed script (`server/seed.js`) wipes the `incidents` collection before inserting its 4 fixture documents — never run it against data you care about.

## Key design decisions

- **`app.js` / `server.js` split** — `app.js` builds and exports the Express app (routes, middleware, error handlers) without listening; `server.js` connects the DB and listens. Tests can therefore drive the app with Supertest without opening a port.
- **Two validation layers** — Zod validates at the request boundary (shape, lengths, cross-field rules like "note required when resolving") and produces friendly 400s before controllers run; Mongoose validates at the schema level so storage invariants hold no matter the entry point. The central `errorHandler` normalizes both (plus `AppError`, cast, duplicate-key, malformed-JSON) into one response shape. (This split is also why a missing `ZodError` branch once turned every validation failure into a 500 — caught by the Phase 5 tests and fixed.)
- **Transition map over if-chains** — allowed next statuses live in one lookup (`ALLOWED_TRANSITIONS`); controllers, error messages, and the frontend mirror all read the same idea.
- **Embedded `updates` subdocuments** — a single-document timeline keeps reads/writes atomic for this scope; entries are append-only and status changes auto-append.
- **One `$facet` aggregation for stats** — counts and the average are computed in a single database round-trip; zero-count buckets are zero-filled in JS so the shape is stable.
- **Shared DB connection for scripts** — `seed.js` connects through `src/config/db.js` (never `mongoose.connect` directly) so the SRV-DNS workaround (`dns.setServers` to public resolvers) lives in exactly one place. This fixed `querySrv ECONNREFUSED` seed failures on machines whose configured DNS is unreachable from Node.
- **Axios interceptor normalization** — one place converts Axios' varied failures into `{ message, errors?, isNetworkError }`, including a distinct backend-down state; pages never inspect raw Axios errors.
- **Plain CSS, no component library** — spec-driven; styling is one `index.css` with reusable classes (badges, cards, tables, timeline), themed with CSS variables (ocean-blue palette; severity/status badge colours kept distinct and accessible).
- **OTP auth in separate collections** — `LoginAccount` and `OtpRequest` are fully separate from `Incident`; codes are stored only as HMAC-SHA256 hashes and compared in constant time, expiry is enforced in code (the MongoDB TTL index is cleanup only), and unknown accounts get response-identical treatment to prevent enumeration. The `requireAuth` middleware exists but is mounted on no route yet — enforcement is a deliberate follow-up so existing behaviour/tests stayed intact while auth landed.
- **Conventional commits per task** — the history reads phase-by-phase; `CODE0_LOG.md` is the narrative log behind it.

## Project structure

```
server/
  server.js               entrypoint: connect DB, listen
  seed.js                 deterministic 4-incident fixture for /api/stats
  src/
    app.js                app factory (no listen) — CORS, routes, 404 + error handlers
    config/db.js          shared connectDB() (incl. DNS workaround)
    models/Incident.js    schema + embedded updates + indexes
    models/LoginAccount.js, models/OtpRequest.js   (auth collections)
    validators/           Zod schemas (create/edit/status/add-update, auth)
    middleware/           validate(), validateAuth(), requireAuth, errorHandler, notFoundHandler
    controllers/          incident, stats, health, auth
    routes/               incident, stats, health, auth
    utils/                AppError, asyncHandler, allowedTransitions
  tests/                  Jest suites (in-memory MongoDB)
client/
  index.html, vite.config.js
  src/
    main.jsx, App.jsx     router root + shell/routes
    api/                  axios instance + interceptors, incident + auth API functions
    auth/                 tokenStore (memory + sessionStorage), RequireAuth guard
    components/           SeverityBadge, StatusBadge, Loader, ErrorMessage
    pages/                Dashboard, Incidents (list), CreateIncident, IncidentDetail, Login, Register, AccessLog
    utils/constants.js    severities/statuses + transition mirror for the UI
```

## Development log

`CODE0_LOG.md` records every phase: goal, what was produced, key logic, risks, how it was verified, and the commits — including the bugs the test suite caught along the way.
